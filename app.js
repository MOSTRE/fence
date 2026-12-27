(function () {
  'use strict';

  const F = window.Fence;
  const SIZES = [5, 7, 9];
  const EMPTY = 0;
  const LINE = 1;
  const CROSS = 2;
  const HELP = 'Every number shows how many of its four sides are lines. Tap an edge to draw, tap again to cross it out, tap again to clear. Right-click crosses out in one go.';

  const canvas = document.getElementById('board');
  const ctx = canvas.getContext('2d');
  const timerEl = document.getElementById('timer');
  const bestEl = document.getElementById('best');
  const statusEl = document.getElementById('status');
  const undoBtn = document.getElementById('undo');
  const clearBtn = document.getElementById('clear');
  const shareBtn = document.getElementById('share');
  const newBtn = document.getElementById('new');
  const sizeButtons = Array.from(document.querySelectorAll('[data-size]'));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let state = null;
  let view = { pad: 0, cell: 0, width: 0 };

  function fmtTime(total) {
    const m = Math.floor(total / 60);
    const s = total % 60;
    return m + ':' + String(s).padStart(2, '0');
  }

  function bestKey(n) {
    return 'fence.best.' + n;
  }

  function progressKey(n, seed) {
    return 'fence.progress.' + n + '.' + seed;
  }

  function readBest(n) {
    const raw = localStorage.getItem(bestKey(n));
    const value = raw === null ? NaN : Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
  }

  function buildPuzzle(n, seed) {
    let s = seed;
    for (let i = 0; i < 6; i++) {
      try {
        return F.generate(n, s);
      } catch (err) {
        s = ((s * 7919 + 104729) % 999983) + 1;
      }
    }
    return F.generate(n, 7);
  }

  function parseHash() {
    const m = /^#\/(\d+)\/(\d+)$/.exec(location.hash);
    if (!m) return null;
    const n = Number(m[1]);
    const seed = Number(m[2]);
    if (SIZES.indexOf(n) === -1 || !Number.isInteger(seed) || seed < 1 || seed > 9999999) return null;
    return { n: n, seed: seed };
  }

  function setHash(n, seed) {
    const hash = '#/' + n + '/' + seed;
    if (location.hash !== hash) history.replaceState(null, '', hash);
  }

  function loadProgress(n, seed, edgeTotal) {
    try {
      const raw = localStorage.getItem(progressKey(n, seed));
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.edges) || data.edges.length !== edgeTotal) return null;
      return data;
    } catch (err) {
      return null;
    }
  }

  function saveProgress() {
    if (!state) return;
    try {
      localStorage.setItem(progressKey(state.n, state.seed), JSON.stringify({
        edges: Array.from(state.edges),
        seconds: state.seconds,
        solved: state.solved
      }));
    } catch (err) {
      // storage may be off; the game still works without saving
    }
  }

  function startPuzzle(n, seed) {
    const puzzle = buildPuzzle(n, seed);
    const edgeTotal = F.edgeCount(n);
    const saved = loadProgress(n, seed, edgeTotal);
    const edges = new Uint8Array(edgeTotal);
    let seconds = 0;
    let solved = false;
    if (saved) {
      for (let e = 0; e < edgeTotal; e++) {
        const v = saved.edges[e];
        edges[e] = v === 1 || v === 2 ? v : 0;
      }
      seconds = Number.isFinite(saved.seconds) ? Math.max(0, Math.floor(saved.seconds)) : 0;
      solved = Boolean(saved.solved);
    }
    state = {
      n: n,
      seed: seed,
      puzzle: puzzle,
      edges: edges,
      stack: [],
      seconds: seconds,
      running: !solved && edges.some(function (v) { return v !== EMPTY; }),
      solved: solved,
      hover: -1,
      pulse: 0
    };
    sizeButtons.forEach(function (btn) {
      btn.classList.toggle('on', Number(btn.dataset.size) === n);
      btn.setAttribute('aria-pressed', Number(btn.dataset.size) === n ? 'true' : 'false');
    });
    updateReadouts();
    if (solved) {
      statusEl.classList.add('win');
      statusEl.textContent = 'Loop closed in ' + fmtTime(state.seconds) + '. This one is finished.';
    } else {
      statusEl.classList.remove('win');
      statusEl.textContent = HELP;
    }
    setHash(n, seed);
    draw();
  }

  function updateReadouts() {
    timerEl.textContent = fmtTime(state.seconds);
    const best = readBest(state.n);
    bestEl.textContent = 'best ' + (best === null ? '—' : fmtTime(best));
    undoBtn.disabled = state.stack.length === 0;
    clearBtn.disabled = state.solved || !state.edges.some(function (v) { return v !== EMPTY; });
  }

  function saveCurrentPuzzle() {
    saveProgress();
  }

  // ---- drawing ------------------------------------------------------------

  function layout() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const dpr = window.devicePixelRatio || 1;
    const px = Math.round(w * dpr);
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pad = w * (state.n === 9 ? 0.075 : 0.09);
    const cell = (w - pad * 2) / state.n;
    view = { pad: pad, cell: cell, width: w, height: rect.height || w };
    return view;
  }

  function pointAt(r, c) {
    return { x: view.pad + c * view.cell, y: view.pad + r * view.cell };
  }

  function draw() {
    if (!state) return;
    layout();
    const n = state.n;
    const cell = view.cell;
    const ink = '#23303a';
    const accent = '#b8432a';
    const serif = 'Georgia, "Iowan Old Style", "Times New Roman", serif';

    ctx.clearRect(0, 0, view.width, view.height);

    // soft dots on every grid point
    ctx.fillStyle = '#c3b79f';
    for (let r = 0; r <= n; r++) {
      for (let c = 0; c <= n; c++) {
        const p = pointAt(r, c);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1.1, cell * 0.035), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // numbers
    ctx.fillStyle = state.solved ? '#2f5d50' : '#3a4650';
    ctx.font = '600 ' + Math.round(cell * 0.46) + 'px ' + serif;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const clue = state.puzzle.clues[r * n + c];
        if (clue < 0) continue;
        const p = pointAt(r + 0.5, c + 0.5);
        ctx.fillText(String(clue), p.x, p.y + cell * 0.03);
      }
    }

    // hover hint
    if (state.hover >= 0 && !state.solved && state.edges[state.hover] === EMPTY) {
      const g = F.edgeGeometry(n, state.hover);
      const a = pointAt(g.r1, g.c1);
      const b = pointAt(g.r2, g.c2);
      ctx.strokeStyle = 'rgba(35, 48, 58, 0.16)';
      ctx.lineWidth = Math.max(3, cell * 0.1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // crosses
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.6, cell * 0.07);
    ctx.lineCap = 'round';
    const crossHalf = cell * 0.16;
    for (let e = 0; e < state.edges.length; e++) {
      if (state.edges[e] !== CROSS) continue;
      const g = F.edgeGeometry(n, e);
      const a = pointAt(g.r1, g.c1);
      const b = pointAt(g.r2, g.c2);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      ctx.beginPath();
      ctx.moveTo(mx - crossHalf, my - crossHalf);
      ctx.lineTo(mx + crossHalf, my + crossHalf);
      ctx.moveTo(mx + crossHalf, my - crossHalf);
      ctx.lineTo(mx - crossHalf, my + crossHalf);
      ctx.stroke();
    }

    // lines
    ctx.strokeStyle = state.solved ? '#27564a' : ink;
    ctx.lineWidth = Math.max(3, cell * 0.115);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let e = 0; e < state.edges.length; e++) {
      if (state.edges[e] !== LINE) continue;
      const g = F.edgeGeometry(n, e);
      const a = pointAt(g.r1, g.c1);
      const b = pointAt(g.r2, g.c2);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    if (state.pulse > 0) {
      const t = state.pulse;
      ctx.strokeStyle = 'rgba(184, 67, 42, ' + (0.5 * t).toFixed(3) + ')';
      ctx.lineWidth = Math.max(2, cell * 0.11);
      ctx.lineCap = 'round';
      for (let e = 0; e < state.edges.length; e++) {
        if (state.edges[e] !== LINE) continue;
        const g = F.edgeGeometry(n, e);
        const a = pointAt(g.r1, g.c1);
        const b = pointAt(g.r2, g.c2);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }

  function animateWin() {
    if (reducedMotion) return;
    const start = performance.now();
    function step(now) {
      if (!state || !state.solved) return;
      const t = 1 - (now - start) / 700;
      state.pulse = Math.max(0, t);
      draw();
      if (t > 0) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  // ---- input --------------------------------------------------------------

  function distToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const qx = ax + t * dx;
    const qy = ay + t * dy;
    return Math.hypot(px - qx, py - qy);
  }

  function edgeAt(x, y) {
    if (!state) return -1;
    const n = state.n;
    let best = -1;
    let bestDist = Infinity;
    for (let e = 0; e < state.edges.length; e++) {
      const g = F.edgeGeometry(n, e);
      const a = pointAt(g.r1, g.c1);
      const b = pointAt(g.r2, g.c2);
      const d = distToSegment(x, y, a.x, a.y, b.x, b.y);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return bestDist <= view.cell * 0.43 ? best : -1;
  }

  function eventPoint(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  function applyEdge(e, value, fromStack) {
    if (!state || state.solved) return;
    if (e < 0 || e >= state.edges.length) return;
    if (state.edges[e] === value) return;
    if (!fromStack) state.stack.push({ e: e, previous: state.edges[e] });
    state.edges[e] = value;
    if (!state.running) state.running = true;
    afterChange();
  }

  function afterChange() {
    if (!state.solved && F.checkProgress(state.n, state.puzzle.clues, state.edges)) {
      state.solved = true;
      state.running = false;
      const previousBest = readBest(state.n);
      const isBest = previousBest === null || state.seconds < previousBest;
      if (isBest) {
        try {
          localStorage.setItem(bestKey(state.n), String(state.seconds));
        } catch (err) {
          // ignore storage errors
        }
      }
      statusEl.classList.add('win');
      statusEl.textContent = 'Loop closed in ' + fmtTime(state.seconds) + '. ' +
        (isBest ? 'New best for ' + state.n + '×' + state.n + '.' : 'Best for ' + state.n + '×' + state.n + ' is ' + fmtTime(previousBest) + '.');
      animateWin();
    }
    updateReadouts();
    draw();
    saveCurrentPuzzle();
  }

  canvas.addEventListener('pointerdown', function (ev) {
    if (!state || state.solved) return;
    const p = eventPoint(ev);
    const e = edgeAt(p.x, p.y);
    if (e < 0) return;
    ev.preventDefault();
    if (ev.button === 2) {
      applyEdge(e, state.edges[e] === CROSS ? EMPTY : CROSS);
    } else if (ev.button === 0) {
      const cur = state.edges[e];
      applyEdge(e, cur === EMPTY ? LINE : cur === LINE ? CROSS : EMPTY);
    }
  });

  canvas.addEventListener('contextmenu', function (ev) {
    ev.preventDefault();
  });

  canvas.addEventListener('pointermove', function (ev) {
    if (!state || state.solved || ev.pointerType === 'touch') return;
    const p = eventPoint(ev);
    const e = edgeAt(p.x, p.y);
    if (e !== state.hover) {
      state.hover = e;
      draw();
    }
  });

  canvas.addEventListener('pointerleave', function () {
    if (state && state.hover !== -1) {
      state.hover = -1;
      draw();
    }
  });

  undoBtn.addEventListener('click', function () {
    if (!state || !state.stack.length) return;
    const last = state.stack.pop();
    if (last.e === -1) {
      state.edges = last.previous;
    } else {
      state.edges[last.e] = last.previous;
    }
    if (state.solved) {
      state.solved = false;
      state.running = true;
      statusEl.classList.remove('win');
      statusEl.textContent = HELP;
    }
    updateReadouts();
    draw();
    saveCurrentPuzzle();
  });

  clearBtn.addEventListener('click', function () {
    if (!state || state.solved) return;
    if (!state.edges.some(function (v) { return v !== EMPTY; })) return;
    state.stack.push({ e: -1, previous: state.edges.slice() });
    state.edges = new Uint8Array(state.edges.length);
    updateReadouts();
    draw();
    saveCurrentPuzzle();
  });

  function updateShareLabel(text) {
    shareBtn.textContent = text;
    setTimeout(function () {
      shareBtn.textContent = 'Share';
    }, 1600);
  }

  shareBtn.addEventListener('click', function () {
    if (!state) return;
    const url = location.href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        updateShareLabel('Link copied');
      }, function () {
        updateShareLabel('Copy the address bar');
      });
    } else {
      updateShareLabel('Copy the address bar');
    }
  });

  newBtn.addEventListener('click', function () {
    if (!state) return;
    const n = state.n;
    const seed = Math.floor(Math.random() * 999999) + 1;
    startPuzzle(n, seed);
  });

  sizeButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      const n = Number(btn.dataset.size);
      if (!state || state.n === n) return;
      startPuzzle(n, Math.floor(Math.random() * 999999) + 1);
    });
  });

  window.addEventListener('resize', function () {
    draw();
  });

  window.addEventListener('hashchange', function () {
    const parsed = parseHash();
    if (parsed && (!state || state.n !== parsed.n || state.seed !== parsed.seed)) {
      startPuzzle(parsed.n, parsed.seed);
    }
  });

  window.addEventListener('beforeunload', saveCurrentPuzzle);

  setInterval(function () {
    if (!state || !state.running || state.solved) return;
    state.seconds++;
    timerEl.textContent = fmtTime(state.seconds);
    if (state.seconds % 5 === 0) saveCurrentPuzzle();
  }, 1000);

  const initial = parseHash();
  if (initial) {
    startPuzzle(initial.n, initial.seed);
  } else {
    startPuzzle(7, Math.floor(Math.random() * 999999) + 1);
  }
})();
