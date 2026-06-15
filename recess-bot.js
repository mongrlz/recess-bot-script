(() => {
  // ===== RECESS BOT v5.1 🦉 — FIXED WAKE LOCK =====
  if (window.__recessBotCleanup) window.__recessBotCleanup();
  const canvas = document.querySelector('canvas[data-recess-control="surface"]');

  // ===== ANTI-BACKGROUND-THROTTLING =====
  let isHidden = document.hidden;
  document.addEventListener('visibilitychange', () => {
    isHidden = document.hidden;
    if (!isHidden) requestWakeLock(); // Try again when visible
  });

  // Wake lock - only request when visible
  let wakeLock = null;
  async function requestWakeLock() {
    if (!document.hidden && 'wakeLock' in navigator) {
      try {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => requestWakeLock());
      } catch (err) {
        // Silently fail - not critical
      }
    }
  }
  // Only try wake lock if page is visible
  if (!document.hidden) requestWakeLock();

  // Keep audio context alive (prevents throttling)
  let audioContext, oscillator, gainNode;
  try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    oscillator = audioContext.createOscillator();
    gainNode = audioContext.createGain();
    gainNode.gain.value = 0;
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    oscillator.start();
    oscillator.frequency.value = 0.01;
  } catch(e) { /* ignore audio errors */ }

  // ===== TOKEN PERSISTENCE =====
  const TOKEN_KEYS = ['token', 'auth', 'session', 'jwt', 'access_token', 'recess_token'];
  let tokenBackup = {};

  function backupTokens() {
    TOKEN_KEYS.forEach(key => {
      const val = localStorage.getItem(key) || sessionStorage.getItem(key);
      if (val) tokenBackup[key] = { local: val, session: sessionStorage.getItem(key), timestamp: Date.now() };
    });
    tokenBackup.cookies = document.cookie;
  }

  function restoreTokens() {
    TOKEN_KEYS.forEach(key => {
      if (tokenBackup[key]) {
        if (tokenBackup[key].local) localStorage.setItem(key, tokenBackup[key].local);
        if (tokenBackup[key].session) sessionStorage.setItem(key, tokenBackup[key].session);
      }
    });
    if (tokenBackup.cookies) document.cookie = tokenBackup.cookies;
  }

  const tokenBackupInterval = setInterval(backupTokens, 30000);
  backupTokens();

  const originalSetItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function(key, value) {
    const result = originalSetItem.call(this, key, value);
    if (TOKEN_KEYS.some(tk => key.toLowerCase().includes(tk.toLowerCase()))) backupTokens();
    return result;
  };

  const bot = window.bot = { on: true, lead: 0.18, duckLead: 0.16 };

  const SPRITE = /\/game\/recess\/(hero(?:-jump|-slide)?|lion|suitcase|letter|dean)\.webp/;
  let frame = [], snap = [], lastRender = 0, raf;
  const draw0 = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (img, ...a) {
    const m = SPRITE.exec(img?.src || '');
    if (m && this.canvas === canvas && a.length >= 4) frame.push({ kind: m[1], x: a[0], y: a[1], w: a[2], h: a[3] });
    return draw0.call(this, img, ...a);
  };
  const clear0 = CanvasRenderingContext2D.prototype.clearRect;
  CanvasRenderingContext2D.prototype.clearRect = function (...a) {
    if (this.canvas === canvas) { lastRender = performance.now(); if (frame.length) { snap = frame; frame = []; } }
    return clear0.apply(this, a);
  };

  const key = (t, k, c, kc) => window.dispatchEvent(new KeyboardEvent(t, { key: k, code: c, keyCode: kc, which: kc, bubbles: true, cancelable: true }));
  const jump = () => { key('keydown', ' ', 'Space', 32); setTimeout(() => key('keyup', ' ', 'Space', 32), 40); };
  let sliding = false;
  const slideDown = () => { sliding = true; key('keydown', 'ArrowDown', 'ArrowDown', 40); };
  const slideUp = () => { sliding = false; key('keyup', 'ArrowDown', 'ArrowDown', 40); };

  let lastScore = -1, lastTick = 0;
  const playing = (now) => {
    const m = (document.querySelector('span[aria-live="polite"]')?.textContent || '').match(/SCORE\s+(\d+)/);
    if (m && +m[1] !== lastScore) { lastScore = +m[1]; lastTick = now; }
    const maxIdle = isHidden ? 2000 : 400;
    return now - lastTick < maxIdle && lastScore > 0;
  };

  const hud = document.createElement('div');
  Object.assign(hud.style, { position: 'fixed', top: '10px', left: '10px', zIndex: 999999,
    background: 'rgba(0,0,0,.85)', color: '#3f6', font: 'bold 13px monospace',
    padding: '8px 12px', borderRadius: '8px', whiteSpace: 'pre' });
  document.body.appendChild(hud);
  const ov = document.createElement('canvas');
  Object.assign(ov.style, { position: 'fixed', pointerEvents: 'none', zIndex: 999998 });
  document.body.appendChild(ov);
  const octx = ov.getContext('2d');

  window.__recessBotCleanup = () => {
    cancelAnimationFrame(raf);
    clearInterval(tokenBackupInterval);
    clearInterval(tokenRestoreInterval);
    CanvasRenderingContext2D.prototype.drawImage = draw0;
    CanvasRenderingContext2D.prototype.clearRect = clear0;
    hud.remove(); ov.remove();
    if (wakeLock) wakeLock.release();
    if (oscillator) oscillator.stop();
  };

  let v = 380, prev = null, lastJump = 0, msg = '—';
  let lastLoopTime = performance.now();

  (function loop() {
    const now = performance.now();
    const delta = now - lastLoopTime;

    if (isHidden) {
      raf = setTimeout(loop, 8);
    } else {
      raf = requestAnimationFrame(loop);
    }

    lastLoopTime = now;

    const objs = now - lastRender < 200 ? snap : [];
    const hero = objs.find(o => o.kind.startsWith('hero'));
    const grounded = hero?.kind === 'hero';
    const obstacles = objs.filter(o => !o.kind.startsWith('hero') && o.x + o.w > 150).sort((a, b) => a.x - b.x);
    const next = obstacles[0] || null;
    if (next && prev && prev.kind === next.kind) {
      const dx = prev.x - next.x, dt = (now - prev.t) / 1000;
      if (dx > 0 && dx < 90 && dt > 0) v = v * 0.7 + (dx / dt) * 0.3;
    }
    prev = next ? { kind: next.kind, x: next.x, t: now } : null;
    const live = playing(now);
    if (bot.on && live && next) {
      const D = next.x - 164;
      if (next.kind === 'letter') {
        if (D <= v * bot.duckLead && grounded && !sliding && now - lastJump > 300) { slideDown(); msg = '🦆 DUCK letter'; }
      } else if (D <= v * bot.lead && D > -40 && grounded && !sliding && now - lastJump > 300) {
        jump(); lastJump = now; msg = `⬆ JUMP ${next.kind}`;
      }
    }
    if (sliding && (!live || !objs.some(o => o.kind === 'letter' && o.x + o.w > 90))) slideUp();

    const rc = canvas.getBoundingClientRect(), fx = rc.width / 900, fy = rc.height / 300;
    Object.assign(ov.style, { left: rc.left + 'px', top: rc.top + 'px' });
    ov.width = rc.width; ov.height = rc.height;
    octx.lineWidth = 2; octx.font = 'bold 11px monospace';
    for (const o of obstacles) {
      octx.strokeStyle = o.kind === 'letter' ? '#fa0' : '#f33';
      octx.strokeRect(o.x * fx, o.y * fy, o.w * fx, o.h * fy);
      octx.fillStyle = octx.strokeStyle;
      octx.fillText(o.kind.toUpperCase(), o.x * fx, o.y * fy - 4);
    }
    octx.strokeStyle = '#3f6';
    octx.beginPath(); octx.moveTo(164 * fx, 150 * fy); octx.lineTo(164 * fx, 250 * fy); octx.stroke();
    hud.textContent =
`🤖 RECESS BOT v5.1 — ANTI-AFK + TOKEN PERSISTENCE
next: ${next ? next.kind.toUpperCase() + ' ' + ((next.x - 164) | 0) + 'px' : '—'}   speed: ${v | 0}px/s   ${grounded ? 'grounded' : sliding ? 'sliding' : 'airborne'}   ${live ? '▶ LIVE' : '⏸ idle'}
tab: ${isHidden ? '🔒 HIDDEN' : '👁 VISIBLE'}   score: ${lastScore}   ${wakeLock ? '🔓 wake lock' : 'no wake lock'}
last: ${msg}`;
  })();

  const tokenRestoreInterval = setInterval(() => {
    if (isHidden) {
      restoreTokens();
      document.title = document.title;
    }
  }, 5000);

  console.log('🦉 v5.1 armed — ANTI-AFK + TOKEN PERSISTENCE ACTIVE', bot);
})();
