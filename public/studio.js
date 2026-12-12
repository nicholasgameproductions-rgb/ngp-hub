(function () {
  'use strict';
  const $ = (id) => document.getElementById(id),
    read = (k, d) => {
      try {
        return JSON.parse(localStorage.getItem(k)) ?? d;
      } catch {
        return d;
      }
    },
    store = (k, v) => {
      try {
        localStorage.setItem(k, JSON.stringify(v));
        return true;
      } catch {
        return false;
      }
    };
  const address = 'nicholasgp.englishisfun.site';
  $('copyHomeIP').onclick = () => copy(address);
  function wasmGC() {
    try {
      return (
        typeof WebAssembly !== 'undefined' &&
        WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 3, 1, 95, 0]))
      );
    } catch {
      return false;
    }
  }
  function device() {
    const lines = [
      'Browser: ' + navigator.userAgent,
      'Platform: ' + (navigator.userAgentData?.platform || navigator.platform || 'Unknown'),
      'Screen: ' + screen.width + ' × ' + screen.height,
      'Viewport: ' + innerWidth + ' × ' + innerHeight,
      'Pixel ratio: ' + devicePixelRatio,
      'Logical processors: ' + (navigator.hardwareConcurrency || 'Unknown'),
      'Approx. memory (GB): ' + (navigator.deviceMemory || 'Not reported'),
      'WebAssembly GC: ' + (wasmGC() ? 'Detected' : 'Not detected'),
      'WebGL 2: ' + webgl(),
      'Secure context: ' + (isSecureContext ? 'Yes' : 'No')
    ];
    $('deviceOutput').textContent = lines.join('\n');
  }
  function webgl() {
    try {
      const c = document.createElement('canvas'),
        g = c.getContext('webgl2');
      if (g) {
        g.getExtension('WEBGL_lose_context')?.loseContext();
        return 'Available';
      }
      return 'Unavailable';
    } catch {
      return 'Unavailable';
    }
  }
  $('deviceRefresh').onclick = device;
  $('deviceCopy').onclick = () => copy($('deviceOutput').textContent);
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-tool=device]')) device();
  });
  device();
  let tasks = read('ngp-tasks', []);
  tasks = Array.isArray(tasks)
    ? tasks.filter((t) => t && typeof t.text === 'string').slice(0, 200)
    : [];
  function drawTasks() {
    const root = $('taskList');
    root.replaceChildren();
    for (const [i, t] of tasks.entries()) {
      const row = document.createElement('div');
      row.className = 'task-row' + (t.done ? ' done' : '');
      const c = document.createElement('input');
      c.type = 'checkbox';
      c.checked = !!t.done;
      c.setAttribute('aria-label', 'Complete ' + t.text);
      c.onchange = () => {
        t.done = c.checked;
        saveTasks();
      };
      const s = document.createElement('span');
      s.textContent = t.text;
      const b = document.createElement('button');
      b.className = 'btn ghost';
      b.textContent = '×';
      b.setAttribute('aria-label', 'Remove ' + t.text);
      b.onclick = () => {
        tasks.splice(i, 1);
        saveTasks();
      };
      row.append(c, s, b);
      root.append(row);
    }
    $('taskCount').textContent =
      tasks.filter((t) => !t.done).length + ' remaining · ' + tasks.length + ' total';
  }
  function saveTasks() {
    if (!store('ngp-tasks', tasks)) toast('Local storage unavailable.');
    drawTasks();
  }
  $('taskForm').onsubmit = (e) => {
    e.preventDefault();
    const t = $('taskInput').value.trim();
    if (t && tasks.length < 200) {
      tasks.push({ text: t, done: false });
      $('taskInput').value = '';
      saveTasks();
    }
  };
  $('clearDone').onclick = () => {
    tasks = tasks.filter((t) => !t.done);
    saveTasks();
  };
  drawTasks();
  let remaining = 25 * 60 * 1000,
    deadline = 0;
  function timerText() {
    const secs = Math.ceil(Math.max(0, deadline ? deadline - Date.now() : remaining) / 1000);
    $('timerDisplay').textContent =
      String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0');
    if (deadline && secs === 0) {
      deadline = 0;
      remaining = 0;
      $('timerStart').textContent = 'Start';
      $('timerNote').textContent = 'Time is up.';
      toast('Focus timer finished.');
    }
  }
  function resetTimer() {
    deadline = 0;
    remaining =
      Math.max(1, Math.min(180, Math.trunc(Number($('timerMinutes').value) || 25))) * 60000;
    $('timerMinutes').value = remaining / 60000;
    $('timerStart').textContent = 'Start';
    $('timerNote').textContent = 'Ready.';
    timerText();
  }
  $('timerMinutes').onchange = resetTimer;
  $('timerReset').onclick = resetTimer;
  $('timerStart').onclick = () => {
    if (deadline) {
      remaining = Math.max(0, deadline - Date.now());
      deadline = 0;
      $('timerStart').textContent = 'Resume';
      $('timerNote').textContent = 'Paused.';
    } else {
      if (!remaining) resetTimer();
      deadline = Date.now() + remaining;
      $('timerStart').textContent = 'Pause';
      $('timerNote').textContent = 'Running.';
    }
    timerText();
  };
  setInterval(timerText, 250);
  timerText();
  const mcColor = {
    white: '#fff',
    gold: '#ffaa00',
    aqua: '#55ffff',
    green: '#55ff55',
    red: '#ff5555',
    yellow: '#ffff55',
    gray: '#aaa',
    dark_purple: '#aa00aa',
    blue: '#5555ff'
  };
  function tell() {
    const t = $('tellTarget').value.trim(),
      msg = $('tellText').value,
      color = $('tellColor').value,
      bold = $('tellBold').checked,
      p = $('tellPreview');
    p.textContent = msg;
    p.style.color = mcColor[color] || '#fff';
    p.style.fontWeight = bold ? 'bold' : 'normal';
    const valid = /^(?:@[apres](?:\[[a-zA-Z0-9_=,!.-]+\])?|[a-zA-Z0-9_]{1,16})$/.test(t);
    $('tellOutput').value = valid
      ? '/tellraw ' + t + ' ' + JSON.stringify({ text: msg, color, bold })
      : '';
    $('tellNote').textContent = valid
      ? 'Minecraft Java 1.12.2 command. Run with appropriate permissions.'
      : 'Enter a valid selector or username.';
  }
  for (const id of ['tellTarget', 'tellText', 'tellColor', 'tellBold'])
    $(id).addEventListener('input', tell);
  tell();
  let sourceImage = null,
    loadId = 0,
    fileName = 'ngp-image',
    imageURL = null;
  const canvas = $('imageCanvas'),
    w = $('imageWidth'),
    h = $('imageHeight');
  const dim = (v) => Math.max(1, Math.min(4096, Math.trunc(Number(v) || 1)));
  function renderImage() {
    if (!sourceImage) return false;
    const ww = dim(w.value),
      hh = dim(h.value);
    if (ww * hh > 16777216) {
      $('imageNote').textContent = 'Image is too large.';
      return false;
    }
    canvas.width = ww;
    canvas.height = hh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.clearRect(0, 0, ww, hh);
    if ($('imageFormat').value === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, ww, hh);
    }
    ctx.drawImage(sourceImage, 0, 0, ww, hh);
    canvas.hidden = false;
    $('imageNote').textContent =
      sourceImage.naturalWidth +
      ' × ' +
      sourceImage.naturalHeight +
      ' → ' +
      ww +
      ' × ' +
      hh +
      ' px';
    return true;
  }
  $('imageFile').onchange = () => {
    const file = $('imageFile').files[0],
      id = ++loadId;
    sourceImage = null;
    $('imageDownload').disabled = true;
    canvas.hidden = true;
    if (imageURL) {
      URL.revokeObjectURL(imageURL);
      imageURL = null;
    }
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      $('imageNote').textContent = 'Choose an image under 20 MB.';
      return;
    }
    const url = URL.createObjectURL(file);
    imageURL = url;
    const img = new Image();
    img.onload = () => {
      if (id !== loadId) return;
      if (
        !img.naturalWidth ||
        !img.naturalHeight ||
        img.naturalWidth * img.naturalHeight > 60000000
      ) {
        $('imageNote').textContent = 'Image dimensions exceed the limit.';
        URL.revokeObjectURL(url);
        imageURL = null;
        return;
      }
      sourceImage = img;
      fileName = file.name.replace(/\.[^.]+$/, '') || 'ngp-image';
      const scale = Math.min(1, 4096 / Math.max(img.naturalWidth, img.naturalHeight));
      w.value = Math.max(1, Math.round(img.naturalWidth * scale));
      h.value = Math.max(1, Math.round(img.naturalHeight * scale));
      $('imageDownload').disabled = !renderImage();
      URL.revokeObjectURL(url);
      imageURL = null;
    };
    img.onerror = () => {
      if (id === loadId) {
        $('imageNote').textContent = 'Could not decode image.';
        URL.revokeObjectURL(url);
        imageURL = null;
      }
    };
    img.src = url;
  };
  function resize(which) {
    if (!sourceImage) return;
    const ratio = sourceImage.naturalWidth / sourceImage.naturalHeight;
    if (which === 'width') {
      w.value = dim(w.value);
      if ($('imageLock').checked) {
        w.value = Math.min(Number(w.value), Math.max(1, Math.floor(4096 * ratio)));
        h.value = dim(Number(w.value) / ratio);
      }
    } else {
      h.value = dim(h.value);
      if ($('imageLock').checked) {
        h.value = Math.min(Number(h.value), Math.max(1, Math.floor(4096 / ratio)));
        w.value = dim(Number(h.value) * ratio);
      }
    }
    renderImage();
  }
  w.onchange = () => resize('width');
  h.onchange = () => resize('height');
  $('imageFormat').onchange = renderImage;
  $('imageLock').onchange = () => resize('width');
  $('imageDownload').onclick = () => {
    if (!renderImage()) return;
    const type = $('imageFormat').value;
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          $('imageNote').textContent = 'Conversion failed.';
          return;
        }
        const ext =
          blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/webp' ? 'webp' : 'png';
        const url = URL.createObjectURL(blob),
          a = document.createElement('a');
        a.href = url;
        a.download = fileName + '-' + canvas.width + 'x' + canvas.height + '.' + ext;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        $('imageNote').textContent =
          'Exported ' + ext.toUpperCase() + ' · ' + Math.round(blob.size / 1024) + ' KB';
      },
      type,
      Number($('imageQuality').value) / 100
    );
  };
})();
