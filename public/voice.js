(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const dialog = $('voiceDialog');
  const status = $('voiceStatus');
  const members = $('voiceMembers');
  const code = $('voiceCode');
  const join = $('voiceJoin');
  const micButton = $('voiceMic');
  const leaveButton = $('voiceLeave');
  const inviteButton = $('voiceInvite');
  const mini = $('voiceMini');
  const roomPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const peers = new Map();
  let socket = null,
    self = '',
    room = '',
    microphone = null,
    micBusy = false,
    generation = 0;

  function note(message) {
    status.textContent = message;
  }
  function send(data) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
  }
  function label(id) {
    return id === self ? 'You' : 'Guest ' + id.slice(0, 4);
  }
  function render() {
    const connected = Boolean(socket && self);
    join.disabled = Boolean(socket);
    $('voiceNew').disabled = Boolean(socket);
    code.disabled = Boolean(socket);
    micButton.disabled = !connected || micBusy;
    micButton.textContent = microphone ? 'Mute mic' : 'Enable mic';
    micButton.setAttribute('aria-pressed', String(Boolean(microphone)));
    leaveButton.disabled = !socket;
    inviteButton.disabled = !room;
    mini.hidden = !socket;
    mini.textContent = 'voice · ' + (connected ? peers.size + 1 : 'connecting');
    members.replaceChildren();
    const add = (id, muted, state, peer) => {
      const row = document.createElement('div');
      row.className = 'voice-member';
      const text = document.createElement('span');
      text.textContent =
        label(id) + ' · ' + (muted ? 'muted' : 'mic on') + (state ? ' · ' + state : '');
      row.append(text);
      if (peer) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn ghost';
        button.textContent = peer.audio.muted ? 'Unmute sound' : 'Mute sound';
        button.addEventListener('click', () => {
          peer.audio.muted = !peer.audio.muted;
          render();
        });
        row.append(button);
      }
      members.append(row);
    };
    if (connected) add(self, !microphone, '', null);
    for (const [id, peer] of peers) add(id, peer.muted, peer.pc.connectionState, peer);
  }

  function removePeer(id) {
    const peer = peers.get(id);
    if (!peer) return;
    peer.pc.close();
    peer.audio.pause();
    peer.audio.srcObject = null;
    peer.audio.remove();
    peers.delete(id);
    render();
  }

  function makePeer(id, muted = true) {
    if (peers.has(id)) return peers.get(id);
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    const audio = document.createElement('audio');
    audio.autoplay = true;
    audio.playsInline = true;
    $('voiceAudio').append(audio);
    const peer = { pc, audio, muted, candidates: [], sender: null };
    peers.set(id, peer);
    pc.onicecandidate = (e) => {
      if (e.candidate) send({ type: 'signal', to: id, candidate: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => {
      audio.srcObject = e.streams[0] || new MediaStream([e.track]);
      audio.play().catch(() => {
        $('voiceSound').hidden = false;
      });
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed')
        note('A peer could not connect. Try another network or rejoin.');
      render();
    };
    render();
    return peer;
  }

  async function offer(id, muted) {
    const peer = makePeer(id, muted);
    const transceiver = peer.pc.addTransceiver('audio', { direction: 'sendrecv' });
    peer.sender = transceiver.sender;
    if (microphone) await peer.sender.replaceTrack(microphone);
    await peer.pc.setLocalDescription(await peer.pc.createOffer());
    send({ type: 'signal', to: id, description: peer.pc.localDescription.toJSON() });
  }

  async function signal(data) {
    const peer = makePeer(data.from);
    const pc = peer.pc;
    if (data.description) {
      await pc.setRemoteDescription(data.description);
      if (data.description.type === 'offer') {
        const t = pc.getTransceivers().find((t) => t.receiver.track.kind === 'audio');
        if (!t) throw Error('Audio unavailable');
        t.direction = 'sendrecv';
        peer.sender = t.sender;
        if (microphone) await peer.sender.replaceTrack(microphone);
        await pc.setLocalDescription(await pc.createAnswer());
        send({ type: 'signal', to: data.from, description: pc.localDescription.toJSON() });
      }
      for (const candidate of peer.candidates.splice(0)) await pc.addIceCandidate(candidate);
    } else if (data.candidate) {
      if (pc.remoteDescription) await pc.addIceCandidate(data.candidate);
      else if (peer.candidates.length < 128) peer.candidates.push(data.candidate);
    }
  }

  async function message(data) {
    if (data.type === 'welcome') {
      self = data.id;
      note('Connected. Your microphone is off until you enable it.');
      render();
      for (const p of data.peers) await offer(p.id, p.muted);
    } else if (data.type === 'joined') {
      makePeer(data.id, data.muted);
    } else if (data.type === 'left') {
      removePeer(data.id);
    } else if (data.type === 'mute') {
      const peer = peers.get(data.id);
      if (peer) {
        peer.muted = data.muted;
        render();
      }
    } else if (data.type === 'signal') {
      await signal(data);
    } else if (data.type === 'error') {
      note(data.message);
    }
  }

  function leave(text = 'Not in a room.') {
    generation++;
    const old = socket;
    socket = null;
    self = '';
    if (old) old.close();
    if (microphone) microphone.stop();
    microphone = null;
    micBusy = false;
    for (const id of [...peers.keys()]) removePeer(id);
    $('voiceSound').hidden = true;
    note(text);
    render();
  }

  function parseRoom(value) {
    const raw = value.trim();
    if (roomPattern.test(raw)) return raw;
    try {
      const url = new URL(raw);
      const id = new URLSearchParams(url.hash.slice(1)).get('voice');
      return url.origin === location.origin && roomPattern.test(id || '') ? id : '';
    } catch {
      return '';
    }
  }
  function connect(id) {
    if (socket) return;
    if (!id) {
      note('Enter a valid room code or invite link.');
      return;
    }
    if (!window.RTCPeerConnection || !window.isSecureContext) {
      note('Voice rooms need HTTPS and a browser with WebRTC.');
      return;
    }
    room = id;
    code.value = id;
    let ws;
    try {
      ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/api/voice/' + id);
    } catch {
      note('Could not open voice service.');
      return;
    }
    socket = ws;
    const attempt = ++generation;
    let queue = Promise.resolve();
    let error = '';
    note('Connecting…');
    render();
    const timeout = setTimeout(() => {
      if (socket === ws && !self) leave('Voice service did not respond.');
    }, 10000);
    ws.onmessage = (e) => {
      queue = queue
        .then(async () => {
          if (socket !== ws || generation !== attempt) return;
          const data = JSON.parse(e.data);
          if (data.type === 'error') error = data.message;
          if (data.type === 'welcome') clearTimeout(timeout);
          await message(data);
        })
        .catch(() => {
          if (socket === ws) note('A peer connection failed. Try rejoining.');
        });
    };
    ws.onclose = () => {
      clearTimeout(timeout);
      if (socket === ws) leave(error || 'Disconnected from voice room.');
    };
    ws.onerror = () => {
      if (socket === ws) note('Voice service unavailable.');
    };
  }

  async function toggleMic() {
    if (!socket || !self || micBusy) return;
    micBusy = true;
    render();
    const attempt = generation;
    try {
      if (microphone) {
        microphone.stop();
        microphone = null;
        await Promise.allSettled([...peers.values()].map((p) => p.sender?.replaceTrack(null)));
        if (attempt === generation) {
          send({ type: 'mute', muted: true });
          note('Microphone off.');
        }
      } else {
        if (!navigator.mediaDevices?.getUserMedia) throw Error('Microphone unavailable.');
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          },
          video: false
        });
        if (attempt !== generation || !socket) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        microphone = stream.getAudioTracks()[0];
        if (!microphone) throw Error('No microphone found.');
        const track = microphone;
        track.onended = () => {
          if (microphone === track) {
            microphone = null;
            send({ type: 'mute', muted: true });
            render();
          }
        };
        await Promise.allSettled([...peers.values()].map((p) => p.sender?.replaceTrack(track)));
        if (attempt === generation) {
          send({ type: 'mute', muted: false });
          note('Microphone on.');
        }
      }
    } catch (e) {
      if (attempt === generation)
        note(
          e?.name === 'NotAllowedError'
            ? 'Microphone permission denied.'
            : 'Could not enable the microphone.'
        );
    } finally {
      if (attempt === generation) {
        micBusy = false;
        render();
      }
    }
  }

  function open() {
    if (!dialog.open) dialog.showModal();
  }
  $('openVoice').addEventListener('click', open);
  $('navVoice').addEventListener('click', open);
  mini.addEventListener('click', open);
  $('voiceClose').addEventListener('click', () => dialog.close());
  $('voiceNew').addEventListener('click', () => {
    const id = globalThis.crypto?.randomUUID?.();
    if (id) connect(id);
    else note('Secure room creation unavailable.');
  });
  join.addEventListener('click', () => connect(parseRoom(code.value)));
  micButton.addEventListener('click', toggleMic);
  leaveButton.addEventListener('click', () => leave());
  inviteButton.addEventListener('click', async () => {
    const link = location.origin + '/#voice=' + room;
    try {
      await navigator.clipboard.writeText(link);
      note('Invite copied. Share it only with people you trust.');
    } catch {
      code.value = link;
      code.disabled = false;
      code.select();
      note('Copy the invite from the room field.');
    }
  });
  $('voiceSound').addEventListener('click', () => {
    for (const p of peers.values()) p.audio.play().catch(() => {});
    $('voiceSound').hidden = true;
  });
  window.addEventListener('pagehide', () => leave());
  const invite = new URLSearchParams(location.hash.slice(1)).get('voice');
  if (invite && roomPattern.test(invite)) {
    code.value = invite;
    const entry = $('enterScreen');
    const show = () => {
      if (entry.hidden) {
        observer.disconnect();
        open();
      }
    };
    const observer = new MutationObserver(show);
    observer.observe(entry, { attributes: true, attributeFilter: ['hidden'] });
    show();
  }
  render();
})();
