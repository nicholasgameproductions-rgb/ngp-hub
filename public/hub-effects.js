(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const shells = ['home', 'dock'].map((prefix) => {
    const shell = $(prefix + 'VolumeShell'),
      trigger = $(prefix + 'VolToggle'),
      slider = $(prefix + 'Volume');
    return { shell, trigger, slider };
  });
  function setOpen(entry, open) {
    entry.shell.dataset.open = String(open);
    entry.trigger.setAttribute('aria-expanded', String(open));
    const panel = document.getElementById(entry.trigger.getAttribute('aria-controls'));
    if (panel) panel.inert = !open;
  }
  function open(entry) {
    for (const other of shells) setOpen(other, other === entry);
  }
  for (const entry of shells) {
    const { shell, trigger, slider } = entry;
    setOpen(entry, false);
    shell.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') open(entry);
    });
    shell.addEventListener('pointerleave', (e) => {
      if (
        e.pointerType === 'mouse' &&
        (!shell.contains(document.activeElement) || document.activeElement === trigger)
      )
        setOpen(entry, false);
    });
    shell.addEventListener('focusin', (e) => {
      if (e.target !== trigger || trigger.matches(':focus-visible')) open(entry);
    });
    shell.addEventListener('focusout', (e) => {
      if (!shell.contains(e.relatedTarget)) setOpen(entry, false);
    });
    trigger.addEventListener('click', (e) => {
      if (e.detail === 0) {
        open(entry);
        slider.focus();
      } else if (shell.dataset.open === 'true') setOpen(entry, false);
      else open(entry);
    });
    shell.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        trigger.focus();
        setOpen(entry, false);
      }
    });
  }
  $('homeVolumeShortcut').onclick = () => {
    const entry = shells[0];
    open(entry);
    entry.slider.focus();
  };
  document.addEventListener('pointerdown', (e) => {
    for (const entry of shells) if (!entry.shell.contains(e.target)) setOpen(entry, false);
  });
  window.addEventListener('ngp:route', () => {
    for (const entry of shells) setOpen(entry, false);
  });
  function visibility() {
    document.documentElement.dataset.weatherPaused = String(document.hidden);
  }
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pageshow', visibility);
  window.addEventListener('focus', visibility);
  visibility();
})();
