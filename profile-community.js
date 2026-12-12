const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  });
const one = (db, sql, ...args) => db.exec(sql, ...args).toArray()[0];
const rows = (db, sql, ...args) => db.exec(sql, ...args).toArray();
const slug = /^[a-z0-9][a-z0-9_-]{2,23}$/;
const pair = (a, b) => (a < b ? [a, b] : [b, a]);
const day = 86400000;

export function setupCommunity(db) {
  for (const sql of [
    'CREATE TABLE IF NOT EXISTS profile_widgets (slug TEXT PRIMARY KEY, data TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS comment_settings (slug TEXT PRIMARY KEY, enabled INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS profile_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, profile TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL)',
    'CREATE INDEX IF NOT EXISTS profile_comments_page ON profile_comments(profile,id DESC)',
    'CREATE TABLE IF NOT EXISTS community_blocks (owner TEXT NOT NULL, target TEXT NOT NULL, PRIMARY KEY(owner,target))',
    'CREATE TABLE IF NOT EXISTS direct_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT NOT NULL, b TEXT NOT NULL, sender TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0)',
    'CREATE INDEX IF NOT EXISTS direct_messages_thread ON direct_messages(a,b,id DESC)',
    'CREATE TABLE IF NOT EXISTS comment_reports (comment_id INTEGER NOT NULL, reporter TEXT NOT NULL, PRIMARY KEY(comment_id,reporter))'
  ])
    db.exec(sql);
}

export function cleanText(value, max) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (
    !text ||
    text.length > max ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(text)
  )
    return null;
  return text;
}

export function validateWidgets(input) {
  if (!Array.isArray(input) || input.length > 3) return null;
  const result = [];
  for (const widget of input) {
    if (
      !widget ||
      !['clock', 'countdown', 'favorite'].includes(widget.type) ||
      result.some((x) => x.type === widget.type)
    )
      return null;
    const label = cleanText(widget.label, 40);
    if (!label) return null;
    if (widget.type === 'clock') {
      if (typeof widget.zone !== 'string' || widget.zone.length > 64) return null;
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: widget.zone });
      } catch {
        return null;
      }
      result.push({ type: 'clock', label, zone: widget.zone });
    } else if (widget.type === 'countdown') {
      if (!Number.isSafeInteger(widget.at) || widget.at < 0 || widget.at > 4102444800000)
        return null;
      result.push({ type: 'countdown', label, at: widget.at });
    } else {
      const value = cleanText(widget.value, 100);
      if (!value) return null;
      result.push({ type: 'favorite', label, value });
    }
  }
  return result;
}

export function blocked(db, a, b) {
  return Boolean(
    one(
      db,
      'SELECT owner FROM community_blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)',
      a,
      b,
      b,
      a
    )
  );
}
function friends(db, a, b) {
  return (
    !blocked(db, a, b) &&
    one(db, 'SELECT state FROM friendships WHERE a=? AND b=?', ...pair(a, b))?.state === 'accepted'
  );
}
function widgets(db, id) {
  const row = one(db, 'SELECT data FROM profile_widgets WHERE slug=?', id);
  return row ? JSON.parse(row.data) : [];
}
function commentsEnabled(db, id) {
  return one(db, 'SELECT enabled FROM comment_settings WHERE slug=?', id)?.enabled !== 0;
}
function commentList(db, id, viewer) {
  const list = rows(
    db,
    'SELECT id,author,body,created FROM profile_comments WHERE profile=? ORDER BY id DESC LIMIT 50',
    id
  );
  return list
    .filter((x) => !blocked(db, id, x.author) && (!viewer || !blocked(db, viewer, x.author)))
    .map((x) => ({
      ...x,
      canDelete: viewer === id || viewer === x.author,
      canReport: Boolean(viewer && viewer !== x.author)
    }));
}

export async function communityProfile(ctx, req, id, op, session, payload) {
  const db = ctx.sql,
    me = session?.slug;
  if (!ctx.row(id)) return json({ error: 'Profile not found' }, 404);
  if (req.method === 'GET') {
    if (op === 'widgets') return json({ widgets: widgets(db, id) });
    return json({
      enabled: commentsEnabled(db, id),
      canPost: Boolean(me && commentsEnabled(db, id) && !blocked(db, me, id)),
      comments: commentsEnabled(db, id) ? commentList(db, id, me) : []
    });
  }
  if (
    op !== 'comments' ||
    req.method !== 'POST' ||
    req.headers.get('Origin') !== new URL(req.url).origin
  )
    return json({ error: 'Not allowed' }, 403);
  if (!me) return json({ error: 'Sign in first' }, 401);
  if (!ctx.permit(req, 'comments', 60)) return json({ error: 'Try again later' }, 429);
  let x;
  try {
    x = await payload(req);
  } catch {
    return json({ error: 'Invalid request' }, 400);
  }
  if ((await ctx.session(req))?.token !== session.token)
    return json({ error: 'Session expired' }, 401);
  if (!ctx.row(id)) return json({ error: 'Profile not found' }, 404);
  if (x.action === 'post') {
    const body = cleanText(x.body, 500);
    if (!body) return json({ error: 'Write a comment of 1–500 characters.' }, 400);
    if (!commentsEnabled(db, id) || blocked(db, me, id))
      return json({ error: 'Comments are unavailable' }, 403);
    if (!ctx.permitAccount(me, 'comment-post'))
      return json({ error: 'Comment rate limit reached' }, 429);
    if (one(db, 'SELECT COUNT(*) AS n FROM profile_comments WHERE profile=?', id).n >= 500)
      return json({ error: 'This profile has reached its comment limit' }, 409);
    db.exec(
      'INSERT INTO profile_comments(profile,author,body,created) VALUES (?,?,?,?)',
      id,
      me,
      body,
      Date.now()
    );
    return json({ ok: true, comments: commentList(db, id, me) });
  }
  if (!Number.isSafeInteger(x.id) || x.id < 1) return json({ error: 'Invalid comment' }, 400);
  const comment = one(db, 'SELECT * FROM profile_comments WHERE profile=? AND id=?', id, x.id);
  if (!comment) return json({ error: 'Comment not found' }, 404);
  if (x.action === 'delete' && (me === id || me === comment.author)) {
    db.exec('DELETE FROM comment_reports WHERE comment_id=?', x.id);
    db.exec('DELETE FROM profile_comments WHERE id=?', x.id);
    return json({ ok: true });
  }
  if (x.action === 'report' && me !== comment.author) {
    if (!ctx.permitAccount(me, 'comment-report')) return json({ error: 'Try again later' }, 429);
    db.exec('INSERT OR IGNORE INTO comment_reports VALUES (?,?)', x.id, me);
    return json({ ok: true });
  }
  return json({ error: 'Not allowed' }, 403);
}

export async function communityAccount(ctx, req, session, op, payload) {
  const db = ctx.sql,
    me = session.slug,
    method = req.method;
  if (method === 'GET') {
    if (op === 'widgets') return json({ widgets: widgets(db, me) });
    if (op === 'comment-settings') return json({ enabled: commentsEnabled(db, me) });
    if (op === 'blocks')
      return json({
        blocked: rows(
          db,
          'SELECT target FROM community_blocks WHERE owner=? ORDER BY target',
          me
        ).map((x) => x.target)
      });
    if (op === 'inbox') {
      const accepted = rows(
        db,
        "SELECT a,b FROM friendships WHERE (a=? OR b=?) AND state='accepted'",
        me,
        me
      );
      return json({
        friends: accepted
          .map((x) => (x.a === me ? x.b : x.a))
          .filter((x) => !blocked(db, me, x))
          .map((username) => {
            const [a, b] = pair(me, username);
            const cutoff = Date.now() - 30 * day;
            const last = one(
              db,
              'SELECT created FROM direct_messages WHERE a=? AND b=? AND created>=? ORDER BY id DESC LIMIT 1',
              a,
              b,
              cutoff
            );
            const unread = one(
              db,
              'SELECT COUNT(*) AS n FROM direct_messages WHERE a=? AND b=? AND sender<>? AND seen=0 AND created>=?',
              a,
              b,
              me,
              cutoff
            ).n;
            return { username, unread, last: last?.created || 0 };
          })
          .sort((a, b) => b.last - a.last || a.username.localeCompare(b.username))
      });
    }
    if (op === 'messages') {
      const other = new URL(req.url).searchParams.get('with') || '';
      if (!slug.test(other) || other === me || !friends(db, me, other))
        return json({ error: 'Messages are limited to accepted friends' }, 403);
      const [a, b] = pair(me, other);
      const before = new URL(req.url).searchParams.get('before');
      const limit = before ? Number(before) : Number.MAX_SAFE_INTEGER;
      if (!Number.isSafeInteger(limit) || limit < 1) return json({ error: 'Invalid cursor' }, 400);
      return json({
        messages: rows(
          db,
          'SELECT id,sender,body,created,seen FROM direct_messages WHERE a=? AND b=? AND id<? AND created>=? ORDER BY id DESC LIMIT 50',
          a,
          b,
          limit,
          Date.now() - 30 * day
        ).reverse()
      });
    }
    return json({ error: 'Not found' }, 404);
  }
  if (method !== 'POST' || req.headers.get('Origin') !== new URL(req.url).origin)
    return json({ error: 'Not allowed' }, 403);
  if (!ctx.permit(req, 'community:' + op, 120)) return json({ error: 'Try again later' }, 429);
  let x;
  try {
    x = await payload(req);
  } catch {
    return json({ error: 'Invalid input' }, 400);
  }
  if ((await ctx.session(req))?.token !== session.token)
    return json({ error: 'Session expired' }, 401);
  if (op === 'widgets') {
    const list = validateWidgets(x.widgets);
    if (!list) return json({ error: 'Invalid widgets' }, 400);
    db.exec(
      'INSERT INTO profile_widgets VALUES (?,?) ON CONFLICT(slug) DO UPDATE SET data=excluded.data',
      me,
      JSON.stringify(list)
    );
    return json({ ok: true });
  }
  if (op === 'comment-settings') {
    if (typeof x.enabled !== 'boolean') return json({ error: 'Invalid settings' }, 400);
    db.exec(
      'INSERT INTO comment_settings VALUES (?,?) ON CONFLICT(slug) DO UPDATE SET enabled=excluded.enabled',
      me,
      +x.enabled
    );
    return json({ ok: true });
  }
  const other = x.username;
  if (typeof other !== 'string' || !slug.test(other) || other === me || !ctx.account(other))
    return json({ error: 'Account not found' }, 404);
  if (op === 'blocks') {
    if (x.action === 'remove')
      db.exec('DELETE FROM community_blocks WHERE owner=? AND target=?', me, other);
    else if (x.action === 'add') {
      if (one(db, 'SELECT COUNT(*) AS n FROM community_blocks WHERE owner=?', me).n >= 200)
        return json({ error: 'Block limit reached' }, 409);
      db.exec('INSERT OR IGNORE INTO community_blocks VALUES (?,?)', me, other);
      db.exec('DELETE FROM friendships WHERE a=? AND b=?', ...pair(me, other));
    } else return json({ error: 'Invalid action' }, 400);
    return json({ ok: true });
  }
  if (!friends(db, me, other))
    return json({ error: 'Messages are limited to accepted friends' }, 403);
  const [a, b] = pair(me, other);
  if (op === 'messages') {
    if (x.action === 'read') {
      if (!Number.isSafeInteger(x.through) || x.through < 1)
        return json({ error: 'Invalid cursor' }, 400);
      db.exec(
        'UPDATE direct_messages SET seen=1 WHERE a=? AND b=? AND sender<>? AND id<=?',
        a,
        b,
        me,
        x.through
      );
      return json({ ok: true });
    }
    const body = cleanText(x.body, 1000);
    if (x.action !== 'send' || !body)
      return json({ error: 'Write a message of 1–1000 characters.' }, 400);
    if (!ctx.permitAccount(me, 'dm-send'))
      return json({ error: 'Message rate limit reached' }, 429);
    const now = Date.now();
    db.exec('DELETE FROM direct_messages WHERE created<?', now - 30 * day);
    if (one(db, 'SELECT COUNT(*) AS n FROM direct_messages WHERE a=? AND b=?', a, b).n >= 2000)
      return json({ error: 'Conversation limit reached' }, 409);
    db.exec(
      'INSERT INTO direct_messages(a,b,sender,body,created) VALUES (?,?,?,?,?)',
      a,
      b,
      me,
      body,
      now
    );
    return json({ ok: true });
  }
  return json({ error: 'Not found' }, 404);
}

export async function communityAdmin(ctx, req, op, payload) {
  const db = ctx.sql;
  if (op === 'comment-reports' && req.method === 'GET')
    return json({
      reports: rows(
        db,
        'SELECT c.id,c.profile,c.author,c.body,c.created,COUNT(r.reporter) AS reports FROM comment_reports r JOIN profile_comments c ON c.id=r.comment_id GROUP BY c.id ORDER BY reports DESC,c.id DESC LIMIT 100'
      )
    });
  if (op === 'comment-reports' && req.method === 'POST') {
    let x;
    try {
      x = await payload(req);
    } catch {
      return json({ error: 'Invalid input' }, 400);
    }
    if (!Number.isSafeInteger(x.id) || !['dismiss', 'remove'].includes(x.action))
      return json({ error: 'Invalid action' }, 400);
    db.exec('DELETE FROM comment_reports WHERE comment_id=?', x.id);
    if (x.action === 'remove') db.exec('DELETE FROM profile_comments WHERE id=?', x.id);
    return json({ ok: true });
  }
  return json({ error: 'Not found' }, 404);
}
