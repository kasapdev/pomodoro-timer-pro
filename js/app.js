/* =====================================================================
   Pomodoro Timer Pro — app.js (classic script, no modules)
   - Timestamp-based countdown (accurate under tab throttling)
   - Modes, auto-cycle, long-break interval
   - WebAudio chime, desktop notifications, toasts
   - Today / all-time stats, session history, daily streak
   - Settings modal + keyboard shortcuts + help modal
   ===================================================================== */
(function () {
  'use strict';

  var W = window.WUS;
  var RING_CIRCUMFERENCE = 2 * Math.PI * 108; /* matches r=108 in the SVG */

  /* ---------------------- Persistence keys ---------------------- */
  var K = {
    settings: 'pomodoro.settings',
    stats: 'pomodoro.stats',
    history: 'pomodoro.history',
    streak: 'pomodoro.streak'
  };

  var DEFAULT_SETTINGS = {
    focus: 25,        // minutes
    short: 5,
    long: 15,
    longInterval: 4,  // long break after every N focus sessions
    autoStart: false,
    sound: true,
    notify: false
  };

  var MODES = {
    focus: { label: 'Focus',       sub: 'Ready to focus',  bodyClass: 'mode-focus' },
    short: { label: 'Short Break', sub: 'Take a breather', bodyClass: 'mode-short' },
    long:  { label: 'Long Break',  sub: 'Recharge',        bodyClass: 'mode-long'  }
  };

  /* ---------------------------- State ---------------------------- */
  var settings = loadSettings();
  var stats = W.store.get(K.stats, { allSessions: 0, allMinutes: 0 });
  var history = W.store.get(K.history, []);

  var state = {
    mode: 'focus',
    durationMs: settings.focus * 60000,
    remainingMs: settings.focus * 60000, // remaining when paused
    endTime: 0,        // absolute ms timestamp when running
    running: false,
    focusCount: 0      // focus sessions completed toward the long-break cycle
  };

  var rafId = null;
  var audioCtx = null;

  /* ----------------------- DOM references ----------------------- */
  var $ = function (id) { return document.getElementById(id); };
  var timeDisplay = $('timeDisplay');
  var modeLabel = $('modeLabel');
  var ringSub = $('ringSub');
  var ringProgress = document.querySelector('.ring-progress');
  var dotsEl = $('dots');
  var toggleBtn = $('btnToggle');
  var toggleLabel = $('toggleLabel');
  var autoStartChk = $('autoStart');
  var modeButtons = document.querySelectorAll('.mode-switch button');

  /* ====================================================================
     Settings handling
     ==================================================================== */
  function loadSettings() {
    var s = W.store.get(K.settings, null);
    if (!s) return Object.assign({}, DEFAULT_SETTINGS);
    // merge with defaults so missing keys (older saves) are filled in
    return Object.assign({}, DEFAULT_SETTINGS, s);
  }
  function saveSettings() { W.store.set(K.settings, settings); }

  function modeDurationMs(mode) {
    var mins = mode === 'short' ? settings.short : mode === 'long' ? settings.long : settings.focus;
    return Math.max(1, mins) * 60000;
  }

  /* ====================================================================
     Time formatting + rendering
     ==================================================================== */
  function fmt(ms) {
    var total = Math.max(0, Math.round(ms / 1000));
    var m = Math.floor(total / 60);
    var s = total % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function currentRemaining() {
    if (state.running) return Math.max(0, state.endTime - Date.now());
    return state.remainingMs;
  }

  function render() {
    var rem = currentRemaining();
    var info = MODES[state.mode];

    timeDisplay.textContent = fmt(rem);
    modeLabel.textContent = info.label;

    // Ring: deplete as time counts down
    var frac = state.durationMs > 0 ? rem / state.durationMs : 0;
    frac = W.clamp(frac, 0, 1);
    ringProgress.style.strokeDasharray = RING_CIRCUMFERENCE.toFixed(2);
    ringProgress.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - frac)).toFixed(2);

    // Sub-label + document title
    if (state.running) {
      ringSub.textContent = info.label + ' in progress';
      document.title = fmt(rem) + ' · ' + info.label + ' — Pomodoro Timer';
    } else {
      ringSub.textContent = rem < state.durationMs ? 'Paused' : info.sub;
      document.title = 'Pomodoro Timer Pro — Web Utility Suite';
    }
  }

  function renderDots() {
    dotsEl.innerHTML = '';
    var n = Math.max(2, settings.longInterval);
    for (var i = 0; i < n; i++) {
      var d = W.el('span', { class: 'dot' + (i < state.focusCount ? ' filled' : '') });
      dotsEl.appendChild(d);
    }
    dotsEl.setAttribute('aria-label', state.focusCount + ' of ' + n + ' pomodoros until a long break');
  }

  /* ====================================================================
     Mode switching
     ==================================================================== */
  function setMode(mode, opts) {
    opts = opts || {};
    state.mode = mode;
    state.durationMs = modeDurationMs(mode);
    state.remainingMs = state.durationMs;
    state.running = false;
    state.endTime = 0;
    stopLoop();

    // body class drives the accent color
    document.body.classList.remove('mode-focus', 'mode-short', 'mode-long', 'running');
    document.body.classList.add(MODES[mode].bodyClass);

    // sync segmented control
    modeButtons.forEach(function (b) {
      var sel = b.getAttribute('data-mode') === mode;
      b.setAttribute('aria-selected', sel ? 'true' : 'false');
      b.classList.toggle('is-active', sel);
    });

    toggleLabel.textContent = 'Start';
    render();
    renderDots();

    if (opts.autoStart) start();
  }

  /* ====================================================================
     Timer engine (timestamp-based)
     ==================================================================== */
  function start() {
    if (state.running) return;
    state.endTime = Date.now() + state.remainingMs;
    state.running = true;
    document.body.classList.add('running');
    toggleLabel.textContent = 'Pause';

    ensureNotifyPermission();
    runLoop();
    render();
  }

  function pause() {
    if (!state.running) return;
    state.remainingMs = Math.max(0, state.endTime - Date.now());
    state.running = false;
    document.body.classList.remove('running');
    toggleLabel.textContent = 'Resume';
    stopLoop();
    render();
  }

  function toggle() {
    if (state.running) pause(); else start();
  }

  function reset() {
    state.running = false;
    state.remainingMs = state.durationMs;
    state.endTime = 0;
    document.body.classList.remove('running');
    toggleLabel.textContent = 'Start';
    stopLoop();
    render();
  }

  function skip() {
    // Skipping does NOT count as a completed session.
    stopLoop();
    advance(false);
  }

  function runLoop() {
    stopLoop();
    var tick = function () {
      if (!state.running) return;
      if (Date.now() >= state.endTime) {
        complete();
        return;
      }
      render();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }
  function stopLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  }

  /* Called when the timer reaches zero naturally. */
  function complete() {
    state.running = false;
    document.body.classList.remove('running');
    stopLoop();

    var info = MODES[state.mode];
    var minutes = Math.round(state.durationMs / 60000);

    // Record completed session
    recordHistory(state.mode, minutes);

    if (state.mode === 'focus') {
      stats.allSessions += 1;
      stats.allMinutes += minutes;
      W.store.set(K.stats, stats);
      bumpStreak();
      state.focusCount += 1;
    }

    chime(state.mode);
    notify(info.label + ' complete', nextMessage());
    W.toast(info.label + ' complete — ' + nextMessage());

    refreshStatsUI();
    advance(true);
  }

  function nextMessage() {
    if (state.mode === 'focus') {
      var isLong = state.focusCount >= settings.longInterval;
      return isLong ? 'Time for a long break.' : 'Time for a short break.';
    }
    return 'Back to focus.';
  }

  /* Decide and switch to the next mode. `completed` true => natural finish. */
  function advance(completed) {
    var next;
    if (state.mode === 'focus') {
      if (state.focusCount >= settings.longInterval) {
        next = 'long';
        state.focusCount = 0; // reset the cycle after a long break is queued
      } else {
        next = 'short';
      }
    } else {
      next = 'focus';
    }
    // Auto-start the next session only after a natural completion + toggle on.
    setMode(next, { autoStart: completed && settings.autoStart });
  }

  /* ====================================================================
     History + stats + streak
     ==================================================================== */
  function recordHistory(mode, minutes) {
    history.unshift({ id: W.uid(), mode: mode, minutes: minutes, ts: Date.now() });
    if (history.length > 100) history = history.slice(0, 100);
    W.store.set(K.history, history);
    renderHistory();
  }

  function dayKey(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  function bumpStreak() {
    var s = W.store.get(K.streak, { count: 0, lastDate: null });
    var today = dayKey(Date.now());
    if (s.lastDate === today) return; // already counted today

    if (s.lastDate) {
      var yesterday = dayKey(Date.now() - 86400000);
      if (s.lastDate === yesterday) s.count += 1; // consecutive day
      else s.count = 1;                            // a day was skipped -> reset
    } else {
      s.count = 1; // first ever
    }
    s.lastDate = today;
    W.store.set(K.streak, s);
  }

  function currentStreak() {
    var s = W.store.get(K.streak, { count: 0, lastDate: null });
    if (!s.lastDate) return 0;
    var today = dayKey(Date.now());
    var yesterday = dayKey(Date.now() - 86400000);
    // Streak only valid if active today or yesterday; otherwise it's broken.
    if (s.lastDate === today || s.lastDate === yesterday) return s.count;
    return 0;
  }

  function todayTotals() {
    var today = dayKey(Date.now());
    var sessions = 0, minutes = 0;
    history.forEach(function (h) {
      if (h.mode === 'focus' && dayKey(h.ts) === today) {
        sessions += 1; minutes += h.minutes;
      }
    });
    return { sessions: sessions, minutes: minutes };
  }

  function refreshStatsUI() {
    var t = todayTotals();
    $('todaySessions').textContent = t.sessions;
    $('todayMinutes').textContent = t.minutes;
    $('allSessions').textContent = stats.allSessions;
    $('allMinutes').textContent = stats.allMinutes;

    var streak = currentStreak();
    $('streakNum').textContent = streak;
    var flame = $('flameWrap');
    flame.classList.toggle('active', streak > 0);
    var hint = $('streakHint');
    if (streak === 0) hint.textContent = 'Start your streak';
    else if (streak === 1) hint.textContent = 'Day 1 — keep going';
    else hint.textContent = streak + ' days strong';

    renderDots();
  }

  function renderHistory() {
    var list = $('historyList');
    var empty = $('historyEmpty');
    list.innerHTML = '';
    if (!history.length) { empty.hidden = false; return; }
    empty.hidden = true;

    var icons = {
      focus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>',
      short: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/></svg>',
      long:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/></svg>'
    };

    history.forEach(function (h) {
      var li = W.el('li', { class: 'history-item' });
      var icon = W.el('span', { class: 'hi-icon ' + h.mode, html: icons[h.mode] || icons.focus });
      var main = W.el('div', { class: 'hi-main' }, [
        W.el('span', { class: 'hi-title', text: MODES[h.mode].label }),
        W.el('span', { class: 'hi-sub', text: W.formatDate(h.ts) })
      ]);
      var dur = W.el('span', { class: 'hi-dur', text: h.minutes + ' min' });
      li.appendChild(icon); li.appendChild(main); li.appendChild(dur);
      list.appendChild(li);
    });
  }

  function clearHistory() {
    history = [];
    W.store.set(K.history, history);
    renderHistory();
    refreshStatsUI();
    W.toast('History cleared');
  }

  /* ====================================================================
     WebAudio chime (no audio files)
     ==================================================================== */
  function getAudio() {
    if (!audioCtx) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      } catch (e) { audioCtx = null; }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (e) {}
    }
    return audioCtx;
  }

  function chime(mode) {
    if (!settings.sound || document.body.classList.contains('muted')) return;
    var ctx = getAudio();
    if (!ctx) return;
    try {
      // A short pleasant arpeggio; focus end vs break end use different tones.
      var notes = mode === 'focus' ? [523.25, 659.25, 783.99] : [659.25, 523.25, 392.00];
      var t0 = ctx.currentTime;
      notes.forEach(function (freq, i) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        var start = t0 + i * 0.16;
        var stop = start + 0.5;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.32, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, stop);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(stop + 0.02);
      });
    } catch (e) { /* audio is best-effort */ }
  }

  /* ====================================================================
     Notifications
     ==================================================================== */
  var notifyAsked = false;
  function ensureNotifyPermission() {
    if (!settings.notify) return;
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default' && !notifyAsked) {
      notifyAsked = true;
      try { Notification.requestPermission(); } catch (e) {}
    }
  }
  function notify(title, body) {
    if (!settings.notify) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try { new Notification(title, { body: body, silent: true }); } catch (e) {}
  }

  /* ====================================================================
     Mute toggle (persisted via settings.sound)
     ==================================================================== */
  function applyMuteClass() {
    document.body.classList.toggle('muted', !settings.sound);
    $('btnMute').setAttribute('aria-pressed', settings.sound ? 'false' : 'true');
  }
  function toggleMute() {
    settings.sound = !settings.sound;
    saveSettings();
    applyMuteClass();
    W.toast(settings.sound ? 'Sound on' : 'Muted');
  }

  /* ====================================================================
     Modals (settings + help)
     ==================================================================== */
  function openModal(backdrop) {
    backdrop.hidden = false;
    var focusable = backdrop.querySelector('input, button');
    if (focusable) setTimeout(function () { focusable.focus(); }, 30);
  }
  function closeModal(backdrop) { backdrop.hidden = true; }

  function wireModal(backdrop, closeBtn) {
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeModal(backdrop);
    });
    if (closeBtn) closeBtn.addEventListener('click', function () { closeModal(backdrop); });
  }

  function openSettings() {
    $('durFocus').value = settings.focus;
    $('durShort').value = settings.short;
    $('durLong').value = settings.long;
    $('longInterval').value = settings.longInterval;
    $('setAuto').checked = settings.autoStart;
    $('setSound').checked = settings.sound;
    $('setNotify').checked = settings.notify;
    openModal($('settingsBackdrop'));
  }

  function saveSettingsFromModal() {
    try {
      var focus = W.clamp(parseInt($('durFocus').value, 10) || DEFAULT_SETTINGS.focus, 1, 180);
      var short = W.clamp(parseInt($('durShort').value, 10) || DEFAULT_SETTINGS.short, 1, 60);
      var long = W.clamp(parseInt($('durLong').value, 10) || DEFAULT_SETTINGS.long, 1, 120);
      var interval = W.clamp(parseInt($('longInterval').value, 10) || DEFAULT_SETTINGS.longInterval, 2, 12);

      settings.focus = focus;
      settings.short = short;
      settings.long = long;
      settings.longInterval = interval;
      settings.autoStart = $('setAuto').checked;
      settings.sound = $('setSound').checked;
      settings.notify = $('setNotify').checked;
      saveSettings();

      // Reflect into UI immediately
      autoStartChk.checked = settings.autoStart;
      applyMuteClass();
      if (settings.notify) ensureNotifyPermission();

      // If not running, recompute the current mode duration.
      if (!state.running) {
        state.durationMs = modeDurationMs(state.mode);
        state.remainingMs = state.durationMs;
      }
      render();
      renderDots();
      closeModal($('settingsBackdrop'));
      W.toast('Settings saved');
    } catch (e) {
      W.toast('Could not save settings', 'error');
    }
  }

  function resetSettingsDefaults() {
    $('durFocus').value = DEFAULT_SETTINGS.focus;
    $('durShort').value = DEFAULT_SETTINGS.short;
    $('durLong').value = DEFAULT_SETTINGS.long;
    $('longInterval').value = DEFAULT_SETTINGS.longInterval;
    $('setAuto').checked = DEFAULT_SETTINGS.autoStart;
    $('setSound').checked = DEFAULT_SETTINGS.sound;
    $('setNotify').checked = DEFAULT_SETTINGS.notify;
  }

  function openHelp() { openModal($('helpBackdrop')); }

  /* ====================================================================
     Event wiring
     ==================================================================== */
  function wireEvents() {
    toggleBtn.addEventListener('click', toggle);
    $('btnReset').addEventListener('click', reset);
    $('btnSkip').addEventListener('click', skip);

    modeButtons.forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
    });

    autoStartChk.addEventListener('change', function () {
      settings.autoStart = autoStartChk.checked;
      saveSettings();
    });

    $('btnMute').addEventListener('click', toggleMute);
    $('btnSettings').addEventListener('click', openSettings);
    $('btnHelp').addEventListener('click', openHelp);
    $('btnClearHistory').addEventListener('click', clearHistory);

    // Settings modal
    wireModal($('settingsBackdrop'), $('settingsClose'));
    $('settingsSave').addEventListener('click', saveSettingsFromModal);
    $('settingsReset').addEventListener('click', resetSettingsDefaults);

    // Help modal
    wireModal($('helpBackdrop'), $('helpClose'));

    // ESC closes any open modal
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeModal($('settingsBackdrop'));
        closeModal($('helpBackdrop'));
      }
    });

    // Keep ring accurate when tab returns to foreground after throttling.
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && state.running) {
        if (Date.now() >= state.endTime) complete();
        else { render(); runLoop(); }
      }
    });
  }

  // True while the settings or help modal is open. Global shortcuts must not
  // reach the timer while a modal has focus (e.g. pressing Space to activate
  // a focused button inside a modal should not also start/pause the timer).
  function anyModalOpen() {
    return !$('settingsBackdrop').hidden || !$('helpBackdrop').hidden;
  }

  function wireShortcuts() {
    W.registerShortcut('space', function () { if (!anyModalOpen()) toggle(); }, 'Start / pause the timer');
    W.registerShortcut('r', function () { if (!anyModalOpen()) reset(); }, 'Reset the current timer');
    W.registerShortcut('s', function () { if (!anyModalOpen()) skip(); }, 'Skip to the next session');
    W.registerShortcut('m', function () { if (!anyModalOpen()) toggleMute(); }, 'Mute / unmute chime');
    W.registerShortcut('mod+,', function () { if (!anyModalOpen()) openSettings(); }, 'Open settings');
    W.registerShortcut('?', function () { if (!anyModalOpen()) openHelp(); }, 'Show keyboard shortcuts');
  }

  /* ----------------------------- Init ----------------------------- */
  function init() {
    autoStartChk.checked = settings.autoStart;
    applyMuteClass();
    setMode('focus');
    renderHistory();
    refreshStatsUI();
    wireEvents();
    wireShortcuts();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
