import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Visits, validVisit } from '../visits.js';

function storage() {
  let total = 0;
  const recent = new Map();
  return {
    transactionSync(fn) {
      return fn();
    },
    sql: {
      exec(query, ...args) {
        if (query.startsWith('DELETE FROM recent')) {
          for (const [id, expires] of recent) if (expires <= args[0]) recent.delete(id);
        } else if (query.startsWith('INSERT OR IGNORE INTO recent')) {
          if (recent.has(args[0])) return { toArray: () => [] };
          recent.set(args[0], args[1]);
          return { toArray: () => [{ id: args[0] }] };
        } else if (query.startsWith('UPDATE counter')) total++;
        else if (query.startsWith('SELECT total')) return { one: () => ({ total }) };
        return {};
      }
    }
  };
}

test('Visits increase once per token and survive object recreation', () => {
  const store = storage();
  const a = new Visits({ storage: store });
  assert.equal(a.total(), 0);
  assert.equal(a.record('a', 100), 1);
  assert.equal(a.record('a', 200), 1);
  assert.equal(a.record('b', 300), 2);
  const b = new Visits({ storage: store });
  assert.equal(b.total(), 2);
  assert.equal(b.record('b', 400), 2);
  assert.equal(b.record('c', 500), 3);
  assert.equal(b.record('a', 86400101), 4);
});

test('Visit tokens must be random UUID-shaped strings', () => {
  assert.equal(validVisit('12345678-1234-4abc-8abc-123456789abc'), true);
  assert.equal(validVisit('bad'), false);
  assert.equal(validVisit(null), false);
  assert.equal(validVisit('12345678-1234-1abc-8abc-123456789abc'), false);
});
