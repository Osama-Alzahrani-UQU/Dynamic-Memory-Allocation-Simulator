/* =====================================================================
   app.js — UI & visualization layer for MemoryManager.js
   Dynamic Memory Allocation: First-Fit, Best-Fit and Worst-Fit simulator

   Binds the interface to MemoryManager's public API only:
     new MemoryManager(totalSize) · reset(size) · allocateFirstFit /
     allocateBestFit / allocateWorstFit(id, size) · deallocate(id) ·
     blocks · getStats()
   MemoryManager.js is never modified.
   ===================================================================== */
(() => {
  'use strict';

  /* ------------------------------------------------------------------
     1. Configuration
     ------------------------------------------------------------------ */
  const DEFAULT_TOTAL = 128;
  const MIN_TOTAL = 8;
  const MAX_TOTAL = 4096;
  const MAX_ID_LENGTH = 12;
  const MAX_LOG_ENTRIES = 120;
  const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
  const VIEWS = ['simulator', 'guide', 'credits'];
  const MAX_DOTS = 10;

  // Distinct neon accents, assigned per live process.
  const PALETTE = [
    '#22D3EE', '#E879F9', '#A3E635', '#FBBF24', '#8B5CF6', '#FB7185',
    '#2DD4BF', '#FB923C', '#38BDF8', '#4ADE80', '#F472B6', '#818CF8'
  ];

  const STRATEGIES = {
    first: { label: 'First-Fit', method: 'allocateFirstFit' },
    best: { label: 'Best-Fit', method: 'allocateBestFit' },
    worst: { label: 'Worst-Fit', method: 'allocateWorstFit' }
  };

  // Textbook example: holes 8K, 16K, 12K, 20K, 4K, 29K separated by allocated blocks.
  // The textbook figure does not state the allocated sizes; these follow its proportions.
  const TEXTBOOK = {
    holes: [8, 16, 12, 20, 4, 29],
    allocated: [9, 16, 12, 5, 6],
    request: 14,
    // Textbook result for a 14K request: hole size and leftover per strategy.
    slide: {
      first: { hole: 20, left: 6 },
      best: { hole: 16, left: 2 },
      worst: { hole: 29, left: 15 }
    }
  };

  const ICONS = {
    success: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="8"/><path d="M6.5 10.5l2.5 2.5 4.5-5"/></svg>',
    error: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="8"/><path d="M7 7l6 6M13 7l-6 6"/></svg>',
    info: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="8"/><path d="M10 9v5M10 6.5v.01"/></svg>',
    warn: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3l8 14H2z"/><path d="M10 8v4M10 14.5v.01"/></svg>'
  };

  /* ------------------------------------------------------------------
     2. Helpers
     ------------------------------------------------------------------ */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => reduceMotionQuery.matches;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function cloneBlocks(blocks) {
    return blocks.map((b) => ({ ...b }));
  }

  function setText(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  /* ------------------------------------------------------------------
     3. State
     ------------------------------------------------------------------ */
  let mm = null; // MemoryManager instance
  const ui = {}; // cached DOM references

  const state = {
    strategy: 'first',
    view: 'simulator',
    colors: new Map(), // processId -> neon color
    prevSig: new Set(), // block signatures from the previous paint
    prevPids: new Set(),
    idEdited: false,
    raf: 0,
    mergeTimer: 0,
    viewTimer: 0
  };

  /* ------------------------------------------------------------------
     4. Boot
     ------------------------------------------------------------------ */
  function boot() {
    cacheUI();

    if (typeof MemoryManager === 'undefined') {
      fatal('Error: MemoryManager.js could not be loaded. Keep it in the same folder as index.html.');
      return;
    }

    mm = new MemoryManager(DEFAULT_TOTAL);
    buildHoleDots();
    bindEvents();
    renderGuide();

    ui.totalInput.value = String(DEFAULT_TOTAL);
    ui.idInput.value = suggestNextId();
    log(
      'info',
      `Memory pool initialized: ${DEFAULT_TOTAL} KB as one contiguous free hole.`,
      'Pick a strategy and allocate a process, or open the Guide to load the textbook example.'
    );
    paint({});

    const hashView = viewFromHash();
    if (hashView && hashView !== 'simulator') showView(hashView, true);

    runPreloader().then(revealApp);
  }

  function cacheUI() {
    ui.app = $('#app');
    ui.preloader = $('#preloader');
    ui.plFill = $('#plFill');
    ui.plPct = $('#plPct');
    ui.plStatus = $('#plStatus');
    ui.plBar = $('#plBar');

    ui.nav = $('#nav');
    ui.tabs = $$('.nav__btn', ui.nav);

    ui.resetForm = $('#resetForm');
    ui.totalInput = $('#totalSize');
    ui.totalErr = $('#totalErr');
    ui.strategyGroup = $('#strategyGroup');
    ui.allocForm = $('#allocForm');
    ui.idInput = $('#procId');
    ui.idErr = $('#procIdErr');
    ui.sizeInput = $('#procSize');
    ui.sizeErr = $('#procSizeErr');
    ui.allocBtn = $('#allocBtn');
    ui.procList = $('#procList');
    ui.procCount = $('#procCount');

    ui.sTotal = $('#sTotal'); ui.sTotalNote = $('#sTotalNote');
    ui.sUsed = $('#sUsed'); ui.gUsed = $('#gUsed'); ui.sUsedNote = $('#sUsedNote');
    ui.sFree = $('#sFree'); ui.gFree = $('#gFree'); ui.sFreeNote = $('#sFreeNote');
    ui.sLargest = $('#sLargest'); ui.gLargest = $('#gLargest'); ui.sLargestNote = $('#sLargestNote');
    ui.sHoles = $('#sHoles'); ui.sHolesNote = $('#sHolesNote'); ui.holeDots = $('#holeDots');
    ui.fragStat = $('#fragStat'); ui.sFrag = $('#sFrag'); ui.needle = $('#needle'); ui.sFragLevel = $('#sFragLevel');

    ui.strategyChip = $('#strategyChip');
    ui.poolChip = $('#poolChip');
    ui.strip = $('#strip');
    ui.axis = $('#axis');
    ui.ledger = $('#ledger');
    ui.log = $('#log');
    ui.toasts = $('#toasts');
    ui.miniStack = $('#miniStack');
    ui.predBody = $('#predBody');
    ui.credits = $('#view-credits');
  }

  function fatal(message) {
    ui.plStatus.textContent = message;
    ui.plFill.classList.add('is-error');
    ui.plFill.style.transform = 'scaleX(1)';
    ui.plPct.textContent = '';
  }

  /* ------------------------------------------------------------------
     5. Preloader (rAF-driven progress, then clean fade-out)
     ------------------------------------------------------------------ */
  function runPreloader() {
    const steps = [
      [0, 'Booting memory subsystem…'],
      [28, 'Binding MemoryManager API…'],
      [56, 'Building hole & partition tables…'],
      [82, 'Rendering the memory map…'],
      [100, 'Ready.']
    ];
    const duration = reduced() ? 700 : 2900;
    let lastPct = -1;
    let stepIdx = -1;

    return new Promise((resolve) => {
      const t0 = performance.now();
      const frame = (now) => {
        const k = clamp((now - t0) / duration, 0, 1);
        const eased = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        ui.plFill.style.transform = `scaleX(${eased.toFixed(4)})`;
        const pct = Math.round(eased * 100);
        if (pct !== lastPct) {
          lastPct = pct;
          ui.plPct.textContent = `${pct}%`;
          if (pct % 5 === 0) ui.plBar.setAttribute('aria-valuenow', String(pct));
          let s = 0;
          for (let i = 0; i < steps.length; i++) if (pct >= steps[i][0]) s = i;
          if (s !== stepIdx) { stepIdx = s; ui.plStatus.textContent = steps[s][1]; }
        }
        if (k < 1) requestAnimationFrame(frame);
        else setTimeout(resolve, 280);
      };
      requestAnimationFrame(frame);
    });
  }

  function revealApp() {
    ui.app.removeAttribute('inert');
    ui.app.classList.add('is-ready');
    ui.preloader.classList.add('is-done');
    let removed = false;
    const remove = () => {
      if (removed) return;
      removed = true;
      ui.preloader.remove();
    };
    ui.preloader.addEventListener('transitionend', remove, { once: true });
    setTimeout(remove, 1100);
  }

  /* ------------------------------------------------------------------
     6. Events (delegated)
     ------------------------------------------------------------------ */
  function bindEvents() {
    document.addEventListener('click', onClick);
    document.addEventListener('pointerdown', onRipple, { passive: true });
    document.addEventListener('pointerover', onLinkOver);
    document.addEventListener('pointerout', onLinkOut);

    ui.resetForm.addEventListener('submit', onReset);
    ui.allocForm.addEventListener('submit', onAllocate);
    ui.strategyGroup.addEventListener('change', onStrategyChange);

    ui.idInput.addEventListener('input', () => {
      state.idEdited = true;
      clearFieldError(ui.idInput, ui.idErr);
    });
    ui.sizeInput.addEventListener('input', () => clearFieldError(ui.sizeInput, ui.sizeErr));
    ui.totalInput.addEventListener('input', () => clearFieldError(ui.totalInput, ui.totalErr));

    ui.nav.addEventListener('keydown', onNavKey);
    window.addEventListener('hashchange', () => {
      const v = viewFromHash();
      if (v) showView(v);
    });

    bindTilt();
  }

  function onClick(e) {
    const target = e.target.closest('[data-action], [data-view-link], [data-size]');
    if (!target) return;

    if (target.dataset.viewLink) {
      navigateTo(target.dataset.viewLink);
      return;
    }
    if (target.dataset.size) {
      ui.sizeInput.value = target.dataset.size;
      clearFieldError(ui.sizeInput, ui.sizeErr);
      return;
    }
    switch (target.dataset.action) {
      case 'dealloc': onDealloc(target.dataset.pid); break;
      case 'load-textbook': loadTextbook(); break;
      case 'clear-log': ui.log.replaceChildren(); break;
      default: break;
    }
  }

  // Ripple feedback (transform + opacity animation, removed on end)
  function onRipple(e) {
    const btn = e.target.closest('.btn');
    if (!btn || btn.disabled || reduced()) return;
    const fx = btn.querySelector('.btn__fx');
    if (!fx) return;
    const r = btn.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const reach = 2 * Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
    const ripple = el('span', 'ripple');
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    ripple.style.setProperty('--rs', (reach / 24).toFixed(2));
    fx.appendChild(ripple);
    ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
  }

  // Hover cross-highlighting between map segments, ledger rows and process pills
  function onLinkOver(e) {
    const t = e.target.closest ? e.target.closest('[data-bid]') : null;
    if (t) setLinked(t.dataset.bid, true);
  }
  function onLinkOut(e) {
    const t = e.target.closest ? e.target.closest('[data-bid]') : null;
    if (!t) return;
    if (e.relatedTarget && t.contains(e.relatedTarget)) return;
    setLinked(t.dataset.bid, false);
  }
  function setLinked(bid, on) {
    $$(`[data-bid="${bid}"]`).forEach((n) => n.classList.toggle('is-linked', on));
  }

  function onStrategyChange(e) {
    if (!e.target || e.target.name !== 'strategy') return;
    state.strategy = e.target.value;
    setText(ui.strategyChip, `Strategy · ${STRATEGIES[state.strategy].label}`);
  }

  /* ------------------------------------------------------------------
     7. Navigation & view transitions (opacity + translateY)
     ------------------------------------------------------------------ */
  function viewFromHash() {
    const h = location.hash.replace('#', '');
    return VIEWS.includes(h) ? h : null;
  }

  function navigateTo(name) {
    if (!VIEWS.includes(name)) return;
    if (location.hash === `#${name}`) showView(name);
    else location.hash = `#${name}`;
  }

  function onNavKey(e) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const i = VIEWS.indexOf(state.view);
    let n = i;
    if (e.key === 'ArrowRight') n = (i + 1) % VIEWS.length;
    if (e.key === 'ArrowLeft') n = (i - 1 + VIEWS.length) % VIEWS.length;
    if (e.key === 'Home') n = 0;
    if (e.key === 'End') n = VIEWS.length - 1;
    navigateTo(VIEWS[n]);
    ui.tabs[n].focus();
  }

  function showView(name, instant = false) {
    if (!VIEWS.includes(name) || name === state.view) return;

    const prev = $(`#view-${state.view}`);
    const next = $(`#view-${name}`);
    state.view = name;

    ui.tabs.forEach((tab) => {
      const on = tab.dataset.viewLink === name;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
    });
    ui.nav.style.setProperty('--idx', String(VIEWS.indexOf(name)));

    clearTimeout(state.viewTimer);
    $$('.view').forEach((v) => {
      if (v !== prev && v !== next) v.classList.remove('is-shown', 'is-active', 'is-leaving');
    });

    const enter = () => {
      next.classList.add('is-shown');
      void next.offsetWidth; // flush so the opacity/translateY transition runs
      next.classList.add('is-active');
      window.scrollTo({ top: 0, behavior: instant || reduced() ? 'auto' : 'smooth' });
    };

    if (instant || reduced()) {
      prev.classList.remove('is-shown', 'is-active', 'is-leaving');
      enter();
      return;
    }
    prev.classList.add('is-leaving');
    state.viewTimer = setTimeout(() => {
      prev.classList.remove('is-shown', 'is-active', 'is-leaving');
      enter();
    }, 190);
  }

  /* ------------------------------------------------------------------
     8. Process ID suggestion, validation helpers
     ------------------------------------------------------------------ */
  function suggestNextId() {
    const used = new Set(mm.blocks.filter((b) => !b.isFree).map((b) => b.processId));
    let n = 1;
    while (used.has(`P${n}`)) n++;
    return `P${n}`;
  }

  function fieldError(input, errNode, message) {
    input.setAttribute('aria-invalid', 'true');
    errNode.textContent = message;
    shake(input);
  }

  function clearFieldError(input, errNode) {
    input.removeAttribute('aria-invalid');
    errNode.textContent = '';
  }

  function shake(node) {
    node.classList.remove('shake');
    void node.offsetWidth;
    node.classList.add('shake');
    node.addEventListener('animationend', () => node.classList.remove('shake'), { once: true });
  }

  /* ------------------------------------------------------------------
     9. Actions bound to MemoryManager
     ------------------------------------------------------------------ */
  function clearPending() {
    const had = state.mergeTimer !== 0;
    if (had) {
      clearTimeout(state.mergeTimer);
      state.mergeTimer = 0;
    }
    return had;
  }

  function onReset(e) {
    e.preventDefault();
    clearFieldError(ui.totalInput, ui.totalErr);
    const raw = ui.totalInput.value.trim();
    const total = Number(raw);
    if (!raw || !Number.isInteger(total) || total < MIN_TOTAL || total > MAX_TOTAL) {
      fieldError(ui.totalInput, ui.totalErr, `Enter a whole number between ${MIN_TOTAL} and ${MAX_TOTAL} KB.`);
      return;
    }

    clearPending();
    mm.reset(total);
    state.colors.clear();
    state.prevSig = new Set();
    state.prevPids = new Set();

    clearFieldError(ui.idInput, ui.idErr);
    clearFieldError(ui.sizeInput, ui.sizeErr);
    ui.idInput.value = suggestNextId();
    state.idEdited = false;

    log('info', `Memory re-initialized: ${total} KB as one contiguous free hole.`, 'All processes were cleared.');
    toast(`Memory reset to ${total} KB`, 'info');
    paint({});
  }

  function onAllocate(e) {
    e.preventDefault();
    clearFieldError(ui.idInput, ui.idErr);
    clearFieldError(ui.sizeInput, ui.sizeErr);

    const pid = ui.idInput.value.trim();
    const sizeRaw = ui.sizeInput.value.trim();
    const size = Number(sizeRaw);
    let valid = true;

    if (!pid) {
      fieldError(ui.idInput, ui.idErr, 'Enter a process ID, e.g. P1.');
      valid = false;
    } else if (pid.length > MAX_ID_LENGTH || !ID_PATTERN.test(pid)) {
      fieldError(ui.idInput, ui.idErr, `Letters, digits, “-” or “_” only (max ${MAX_ID_LENGTH}).`);
      valid = false;
    }

    if (!sizeRaw || !Number.isInteger(size) || size < 1) {
      fieldError(ui.sizeInput, ui.sizeErr, 'Enter a whole number of KB (1 or more).');
      valid = false;
    } else if (size > mm.totalSize) {
      fieldError(ui.sizeInput, ui.sizeErr, `Cannot exceed total memory (${mm.totalSize} KB).`);
      valid = false;
    }
    if (!valid) return;

    const strategy = STRATEGIES[state.strategy];
    const duplicate = mm.blocks.some((b) => b.processId === pid);
    const hadPending = clearPending();

    const result = mm[strategy.method](pid, size);

    if (result.success) {
      colorFor(pid);
      const idx = mm.blocks.findIndex((b) => b.processId === pid);
      const blk = mm.blocks[idx];
      const next = mm.blocks[idx + 1];
      const leftover = next && next.isFree && next.start === blk.start + blk.size ? next.size : 0;
      const end = blk.start + blk.size - 1;
      const detail = leftover > 0
        ? `Placed at ${blk.start}–${end} in a ${blk.size + leftover} KB hole; ${leftover} KB remains as a new hole.`
        : `Placed at ${blk.start}–${end}; an exact fit consumed the whole hole.`;
      log('success', result.message, detail);
      toast(result.message, 'success');
      paint({ effect: 'flash', range: { start: blk.start, end } });

      ui.idInput.value = suggestNextId();
      state.idEdited = false;
      return;
    }

    const stats = mm.getStats();
    let detail;
    if (duplicate) {
      detail = 'Process IDs must be unique while a process is in memory.';
      fieldError(ui.idInput, ui.idErr, 'This ID is already in use.');
    } else if (stats.freeMemory >= size) {
      detail = `External fragmentation: ${stats.freeMemory} KB is free in total, but the largest hole is only ${stats.largestFreeBlock} KB.`;
    } else {
      detail = `Only ${stats.freeMemory} KB is free in total.`;
    }
    log('error', result.message, detail);
    toast(result.message, 'error');
    shake(ui.allocBtn);
    if (hadPending) paint({});
  }

  function onDealloc(pid) {
    if (!pid) return;
    const hadPending = clearPending();
    const before = cloneBlocks(mm.blocks);
    const idx = before.findIndex((b) => b.processId === pid);

    const result = mm.deallocate(pid);
    if (!result.success) {
      log('error', result.message);
      toast(result.message, 'error');
      paint({});
      return;
    }

    // Describe what coalescing did, using the pre-deallocation snapshot.
    const target = before[idx];
    const left = before[idx - 1] && before[idx - 1].isFree ? before[idx - 1] : null;
    const right = before[idx + 1] && before[idx + 1].isFree ? before[idx + 1] : null;
    const parts = [left, target, right].filter(Boolean);
    const mergedStart = parts[0].start;
    const last = parts[parts.length - 1];
    const mergedEnd = last.start + last.size - 1;
    const mergedSize = mergedEnd - mergedStart + 1;
    const merged = parts.length > 1;

    const detail = merged
      ? `Coalesced ${parts.map((p) => `${p.size}K`).join(' + ')} into one ${mergedSize} KB hole at ${mergedStart}–${mergedEnd}.`
      : `Freed ${target.size} KB at ${mergedStart}–${mergedEnd}; no adjacent hole to merge.`;
    log('success', result.message, detail);
    toast(`${pid} deallocated${merged ? ' · holes coalesced' : ''}`, 'success');

    if (!state.idEdited) ui.idInput.value = suggestNextId();
    const range = { start: mergedStart, end: mergedEnd };

    if (merged && !reduced()) {
      // Phase 1: show the freed partition as a separate hole, then
      // Phase 2: reveal the coalesced hole with a merge sweep.
      renderProcesses();
      const pre = before.map((b, i) => (i === idx ? { ...b, isFree: true, processId: null } : b));
      paint({
        blocks: pre,
        effect: 'freeing',
        range: { start: target.start, end: target.start + target.size - 1 },
        stats: false
      });
      state.mergeTimer = setTimeout(() => {
        state.mergeTimer = 0;
        paint({ effect: 'merge', range });
      }, 650);
    } else {
      paint({ effect: merged ? 'merge' : 'flash', range });
    }
    void hadPending;
  }

  /* ------------------------------------------------------------------
     10. Textbook example
     ------------------------------------------------------------------ */
  // Builds the layout through MemoryManager's public API only: every region
  // (hole placeholders and real processes) is allocated in address order, then
  // the placeholders are freed. Holes stay separate because allocated blocks
  // sit between them, so coalescing never merges them.
  function layoutTextbook(manager) {
    const { holes, allocated } = TEXTBOOK;
    const total = holes.reduce((a, b) => a + b, 0) + allocated.reduce((a, b) => a + b, 0);
    manager.reset(total);
    const placeholders = [];
    holes.forEach((holeSize, i) => {
      const hid = `__HOLE_${i + 1}`;
      const r = manager.allocateFirstFit(hid, holeSize);
      if (!r.success) throw new Error(`Textbook layout failed: ${r.message}`);
      placeholders.push(hid);
      if (i < allocated.length) {
        const p = manager.allocateFirstFit(`P${i + 1}`, allocated[i]);
        if (!p.success) throw new Error(`Textbook layout failed: ${p.message}`);
      }
    });
    placeholders.forEach((hid) => manager.deallocate(hid));
    return total;
  }

  function loadTextbook() {
    clearPending();
    const total = layoutTextbook(mm);
    state.colors.clear();
    state.prevSig = new Set();
    state.prevPids = new Set();

    ui.totalInput.value = String(total);
    clearFieldError(ui.totalInput, ui.totalErr);
    clearFieldError(ui.idInput, ui.idErr);
    clearFieldError(ui.sizeInput, ui.sizeErr);
    ui.sizeInput.value = String(TEXTBOOK.request);
    ui.idInput.value = suggestNextId();
    state.idEdited = false;

    log(
      'info',
      `Loaded textbook example: ${total} KB pool with holes ${TEXTBOOK.holes.map((h) => `${h}K`).join(', ')}.`,
      `Allocated blocks P1–P5 sit between the holes. Choose a strategy and allocate ${ui.idInput.value} (${TEXTBOOK.request} KB) to compare placements.`
    );
    toast('Textbook example loaded · allocate 14 KB', 'info');
    paint({});
    navigateTo('simulator');
  }

  /* ------------------------------------------------------------------
     11. Rendering
     ------------------------------------------------------------------ */
  function colorFor(pid) {
    let c = state.colors.get(pid);
    if (c) return c;
    const used = new Set(state.colors.values());
    c = PALETTE.find((p) => !used.has(p)) || PALETTE[state.colors.size % PALETTE.length];
    state.colors.set(pid, c);
    return c;
  }

  function pruneColors() {
    const live = new Set(mm.blocks.filter((b) => !b.isFree).map((b) => b.processId));
    for (const key of Array.from(state.colors.keys())) {
      if (!live.has(key)) state.colors.delete(key);
    }
  }

  // Batches DOM writes into a single animation frame.
  function paint({ blocks = null, effect = null, range = null, stats = true } = {}) {
    cancelAnimationFrame(state.raf);
    state.raf = requestAnimationFrame(() => {
      const isFinal = blocks === null;
      if (isFinal) pruneColors();
      renderMap(isFinal ? mm.blocks : blocks, effect, range);
      if (stats) {
        renderStats();
        renderProcesses();
      }
    });
  }

  function renderMap(blocks, effect, range) {
    const total = mm.totalSize;
    const stripFrag = document.createDocumentFragment();
    const ledgerFrag = document.createDocumentFragment();
    const nextSig = new Set();
    const summary = [];
    let order = 0;

    const overlaps = (b) => range && b.start <= range.end && b.start + b.size - 1 >= range.start;

    for (const b of blocks) {
      const end = b.start + b.size - 1;
      const sig = `${b.id}:${b.start}:${b.size}:${b.isFree ? 'F' : b.processId}`;
      nextSig.add(sig);
      const fresh = !state.prevSig.has(sig);
      const pct = (b.size / total) * 100;
      const name = b.isFree ? 'Free hole' : b.processId;
      const color = b.isFree ? null : colorFor(b.processId);
      const tier = pct >= 12 ? 'lg' : pct >= 6 ? 'md' : pct >= 2.5 ? 'sm' : 'xs';
      summary.push(`${name} ${b.start} to ${end}`);

      // --- proportional strip segment ---
      const seg = el('div', `seg ${b.isFree ? 'seg--free' : 'seg--proc'} seg--${tier}`);
      seg.style.setProperty('--size', String(b.size));
      if (color) seg.style.setProperty('--c', color);
      seg.dataset.bid = String(b.id);
      seg.title = `${name} · ${b.start}–${end} · ${b.size} KB`;
      seg.append(el('span', 'seg__id', b.isFree ? 'FREE' : b.processId), el('span', 'seg__sz', `${b.size} KB`));
      if (fresh) {
        seg.classList.add('is-new');
        seg.style.setProperty('--k', String(order));
      }
      if (overlaps(b) && effect) {
        seg.classList.add(effect === 'freeing' ? 'is-freeing' : effect === 'merge' ? 'is-merge' : 'is-flash');
      }
      stripFrag.appendChild(seg);

      // --- block table row ---
      const row = el('li', `row ${b.isFree ? 'row--free' : 'row--proc'}`);
      if (color) row.style.setProperty('--c', color);
      row.dataset.bid = String(b.id);
      row.append(
        el('span', 'row__swatch'),
        el('span', 'row__name', name),
        el('span', 'row__range mono', `${b.start} → ${end}`),
        el('span', 'row__size mono', `${b.size} KB`)
      );
      const bar = el('span', 'row__bar');
      const fill = el('span', 'row__fill');
      fill.style.left = `${(b.start / total) * 100}%`;
      fill.style.width = `${Math.max(pct, 0.5)}%`;
      bar.appendChild(fill);
      row.appendChild(bar);
      if (fresh) {
        row.classList.add('is-new');
        row.style.setProperty('--k', String(order));
      }
      ledgerFrag.appendChild(row);
      order++;
    }

    ui.strip.replaceChildren(stripFrag);
    ui.ledger.replaceChildren(ledgerFrag);
    ui.strip.setAttribute('aria-label', `Memory map of ${total} KB with ${blocks.length} blocks: ${summary.join('; ')}`);
    renderAxis(total);
    setText(ui.poolChip, `${total} KB · ${blocks.length} ${blocks.length === 1 ? 'block' : 'blocks'}`);
    state.prevSig = nextSig;
  }

  function renderAxis(total) {
    const frag = document.createDocumentFragment();
    [0, 0.25, 0.5, 0.75, 1].forEach((p, i, arr) => {
      const tick = el('span', `tick${i === 0 ? ' tick--first' : i === arr.length - 1 ? ' tick--last' : ''}`);
      tick.style.left = `${p * 100}%`;
      tick.textContent = p === 1 ? `${total} KB` : String(Math.round(total * p));
      frag.appendChild(tick);
    });
    ui.axis.replaceChildren(frag);
  }

  function buildHoleDots() {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < MAX_DOTS; i++) frag.appendChild(el('span', 'dot'));
    const more = el('span', 'dots__more');
    more.hidden = true;
    frag.appendChild(more);
    ui.holeDots.replaceChildren(frag);
    ui.holeMore = more;
  }

  // Animated number (rAF ease-out; instant when motion is reduced)
  function tween(node, to, decimals = 0) {
    const fmt = (v) => (decimals ? v.toFixed(decimals) : String(Math.round(v)));
    const from = typeof node._val === 'number' ? node._val : 0;
    if (node._raf) cancelAnimationFrame(node._raf);
    if (reduced() || from === to) {
      node._val = to;
      setText(node, fmt(to));
      return;
    }
    const t0 = performance.now();
    const duration = 560;
    const step = (now) => {
      const k = clamp((now - t0) / duration, 0, 1);
      const v = from + (to - from) * (1 - Math.pow(1 - k, 3));
      node._val = v;
      node.textContent = fmt(v);
      if (k < 1) node._raf = requestAnimationFrame(step);
      else { node._val = to; node.textContent = fmt(to); node._raf = 0; }
    };
    node._raf = requestAnimationFrame(step);
  }

  function setGauge(node, ratio) {
    node.style.transform = `scaleX(${clamp(ratio, 0, 1).toFixed(4)})`;
  }

  function fragLevel(pct, free) {
    if (free === 0 || pct === 0) return ['none', 'None'];
    if (pct <= 15) return ['low', 'Low'];
    if (pct <= 40) return ['mod', 'Moderate'];
    return ['high', 'High'];
  }

  function renderStats() {
    const s = mm.getStats();
    const total = s.totalSize || 1;

    tween(ui.sTotal, s.totalSize);
    setText(ui.sTotalNote, `Address space 0 – ${s.totalSize - 1}`);

    tween(ui.sUsed, s.usedMemory);
    setGauge(ui.gUsed, s.usedMemory / total);
    setText(ui.sUsedNote, `${((s.usedMemory / total) * 100).toFixed(1)}% of total`);

    tween(ui.sFree, s.freeMemory);
    setGauge(ui.gFree, s.freeMemory / total);
    setText(ui.sFreeNote, `${((s.freeMemory / total) * 100).toFixed(1)}% of total`);

    tween(ui.sLargest, s.largestFreeBlock);
    setGauge(ui.gLargest, s.largestFreeBlock / total);
    setText(
      ui.sLargestNote,
      s.freeMemory > 0 ? `${Math.round((s.largestFreeBlock / s.freeMemory) * 100)}% of free memory` : 'No free memory'
    );

    tween(ui.sHoles, s.freeBlocksCount);
    setText(
      ui.sHolesNote,
      s.freeBlocksCount === 0 ? 'Memory is full' : s.freeBlocksCount === 1 ? 'One contiguous hole' : 'Free space is scattered'
    );
    const dots = ui.holeDots.children;
    for (let i = 0; i < MAX_DOTS; i++) dots[i].classList.toggle('is-on', i < s.freeBlocksCount);
    ui.holeMore.hidden = s.freeBlocksCount <= MAX_DOTS;
    if (!ui.holeMore.hidden) ui.holeMore.textContent = `+${s.freeBlocksCount - MAX_DOTS}`;

    const frag = s.externalFragmentation;
    const [level, label] = fragLevel(frag, s.freeMemory);
    ui.fragStat.dataset.level = level;
    tween(ui.sFrag, frag, 1);
    setText(ui.sFragLevel, label);
    ui.needle.style.transform = `rotate(${(-90 + clamp(frag, 0, 100) * 1.8).toFixed(2)}deg)`;
  }

  function renderProcesses() {
    const procs = mm.blocks.filter((b) => !b.isFree).sort((a, b) => a.start - b.start);
    const frag = document.createDocumentFragment();
    const pids = new Set();

    for (const b of procs) {
      pids.add(b.processId);
      const color = colorFor(b.processId);
      const li = el('li', 'proc');
      li.style.setProperty('--c', color);
      li.dataset.bid = String(b.id);
      if (!state.prevPids.has(b.processId)) li.classList.add('is-new');

      const info = el('div', 'proc__info');
      info.append(
        el('strong', 'proc__id', b.processId),
        el('span', 'proc__meta mono', `${b.size} KB · ${b.start}–${b.start + b.size - 1}`)
      );

      const btn = el('button', 'btn btn--danger btn--sm');
      btn.type = 'button';
      btn.dataset.action = 'dealloc';
      btn.dataset.pid = b.processId;
      btn.setAttribute('aria-label', `Deallocate ${b.processId}`);
      const fx = el('span', 'btn__fx');
      fx.setAttribute('aria-hidden', 'true');
      btn.append(fx, el('span', 'btn__label', 'Deallocate'));

      li.append(el('span', 'proc__dot'), info, btn);
      frag.appendChild(li);
    }

    ui.procList.replaceChildren(frag);
    setText(ui.procCount, String(procs.length));
    state.prevPids = pids;
  }

  /* ------------------------------------------------------------------
     12. Execution log & toasts
     ------------------------------------------------------------------ */
  function log(type, message, detail) {
    const li = el('li', `log__item log__item--${type} is-new`);
    const time = el('span', 'log__time', new Date().toLocaleTimeString('en-GB', { hour12: false }));
    const icon = el('span', 'log__icon');
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = ICONS[type] || ICONS.info; // static, trusted markup
    const body = el('div', 'log__msg');
    body.appendChild(el('div', '', message));
    if (detail) body.appendChild(el('div', 'log__detail', detail));
    li.append(time, icon, body);

    ui.log.prepend(li);
    while (ui.log.children.length > MAX_LOG_ENTRIES) ui.log.lastElementChild.remove();
  }

  function toast(message, type = 'info') {
    const node = el('div', `toast toast--${type}`, message);
    ui.toasts.appendChild(node);
    while (ui.toasts.children.length > 3) ui.toasts.firstElementChild.remove();
    node.addEventListener('animationend', (e) => {
      if (e.animationName === 'toast-out') node.remove();
    });
    setTimeout(() => node.remove(), 4400);
  }

  /* ------------------------------------------------------------------
     13. Guide: live textbook preview + prediction table
     ------------------------------------------------------------------ */
  function renderGuide() {
    // Mini layout preview built on a scratch MemoryManager.
    const scratch = new MemoryManager(1);
    layoutTextbook(scratch);
    renderMiniStack(scratch.blocks);

    // Predicted placement of the 14K request per strategy (scratch instances).
    const frag = document.createDocumentFragment();
    for (const key of ['first', 'best', 'worst']) {
      const m = new MemoryManager(1);
      layoutTextbook(m);
      const res = m[STRATEGIES[key].method]('REQ', TEXTBOOK.request);
      const tr = el('tr');
      tr.appendChild(el('td', '', STRATEGIES[key].label));

      if (!res.success) {
        tr.append(el('td', '', 'No hole fits'), el('td', '', '—'), el('td', '', '—'));
        frag.appendChild(tr);
        continue;
      }
      const idx = m.blocks.findIndex((b) => b.processId === 'REQ');
      const blk = m.blocks[idx];
      const next = m.blocks[idx + 1];
      const left = next && next.isFree && next.start === blk.start + blk.size ? next.size : 0;
      const hole = blk.size + left;
      const slide = TEXTBOOK.slide[key];
      const same = slide.hole === hole && slide.left === left;

      const simCell = el('td', 'mono', `${hole}K hole @ ${blk.start}`);
      const leftCell = el('td', 'mono', `${left}K`);
      const slideCell = el('td', 'mono', `${slide.hole}K → ${slide.left}K left`);
      slideCell.appendChild(el('span', `tag ${same ? 'tag--ok' : 'tag--diff'}`, same ? '✓ match' : '≠ see note'));
      tr.append(simCell, leftCell, slideCell);
      frag.appendChild(tr);
    }
    ui.predBody.replaceChildren(frag);
  }

  function renderMiniStack(blocks) {
    const frag = document.createDocumentFragment();
    for (const b of blocks) {
      const row = el('div', `mini__blk ${b.isFree ? 'mini__blk--free' : 'mini__blk--used'}`);
      row.style.height = `${Math.max(28, b.size * 3.2)}px`;
      const label = el('span', 'mini__label', b.isFree ? `${b.size}K free` : `${b.processId} · ${b.size}K`);
      if (b.processId === 'P3') label.appendChild(el('span', 'mini__tag', '◀ textbook’s “last allocated block”'));
      row.append(label, el('span', 'mini__range mono', `${b.start}–${b.start + b.size - 1}`));
      frag.appendChild(row);
    }
    ui.miniStack.replaceChildren(frag);
  }

  /* ------------------------------------------------------------------
     14. Credits: pointer tilt + spotlight (rAF-throttled, transform only)
     ------------------------------------------------------------------ */
  function bindTilt() {
    let frame = 0;
    let card = null;
    let px = 0;
    let py = 0;
    let w = 1;
    let h = 1;

    const apply = () => {
      frame = 0;
      if (!card) return;
      card.style.setProperty('--ry', `${((px / w - 0.5) * 12).toFixed(2)}deg`);
      card.style.setProperty('--rx', `${((0.5 - py / h) * 10).toFixed(2)}deg`);
      card.style.setProperty('--sx', `${px.toFixed(0)}px`);
      card.style.setProperty('--sy', `${py.toFixed(0)}px`);
    };

    ui.credits.addEventListener('pointermove', (e) => {
      if (reduced() || e.pointerType === 'touch') return;
      const t = e.target.closest('.profile__tilt');
      if (!t) return;
      const r = t.getBoundingClientRect();
      card = t;
      w = r.width || 1;
      h = r.height || 1;
      px = e.clientX - r.left;
      py = e.clientY - r.top;
      if (!frame) frame = requestAnimationFrame(apply);
    });

    ui.credits.addEventListener('pointerout', (e) => {
      const t = e.target.closest('.profile__tilt');
      if (!t || (e.relatedTarget && t.contains(e.relatedTarget))) return;
      t.style.setProperty('--rx', '0deg');
      t.style.setProperty('--ry', '0deg');
    });
  }

  /* ------------------------------------------------------------------
     Start
     ------------------------------------------------------------------ */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
