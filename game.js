(() => {
  const SAVE_KEY = 'sparkle-stickers-v1';
  const W = 1000, H = 625;

  // ---------- Saved data ----------
  let data = { rooms: {}, sound: true };
  // The app can be open twice (home screen icon and a browser tab), and each copy
  // keeps the rooms in memory. Always read the newest save before changing it, so
  // an old copy can't save over newer rooms.
  function load() {
    DollStudio.refresh(); // first, so stickers of new dolls are known
    let raw = null;
    try {
      raw = localStorage.getItem(SAVE_KEY);
      const d = JSON.parse(raw);
      if (d && d.rooms) Object.assign(data, d);
    } catch (e) {
      try { if (raw) localStorage.setItem(SAVE_KEY + '-unreadable', raw); } catch (err) { }
    }
  }
  const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { } };

  // One backup of all rooms per day, for the last 7 days it was played.
  // Each day keeps its fullest version, so an emptied room can't replace a full one.
  const BACKUP_KEY = 'sparkle-stickers-backup-v1';
  const countAll = rooms => Object.values(rooms).reduce((n, r) => n + r.length, 0);
  function backup() {
    try {
      if (!countAll(data.rooms)) return;
      let list = [];
      try { list = JSON.parse(localStorage.getItem(BACKUP_KEY)) || []; } catch (e) { }
      const d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-');
      const same = list.find(b => b.day === day);
      if (same && countAll(same.rooms) > countAll(data.rooms)) return;
      list = list.filter(b => b !== same).concat({ day, rooms: data.rooms }).slice(-7);
      localStorage.setItem(BACKUP_KEY, JSON.stringify(list));
    } catch (e) { }
  }
  load();
  backup();

  const $ = s => document.querySelector(s);
  const home = $('#home'), play = $('#play'), wrap = $('#wrap'), stage = $('#stage'), layer = $('#layer');
  const selbox = $('#selbox'), backBtn = $('.h-back'), fx = $('#fx'), hint = $('#hint'), sheet = $('#sheet'), subs = $('#subs');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  let room = null, items = [], sel = null, scale = 1, nextId = 1, tab = CATEGORIES[0].id;
  const groupOf = {}; // the open group in each tab that has groups
  const els = new Map();

  const svgOf = k => `<svg viewBox="0 0 100 100"><g filter="url(#stk)">${STICKERS[k].svg}</g></svg>`;
  const stkStyle = i => `left:${i.x}px;top:${i.y}px;width:${i.s}px;height:${i.s}px;` +
    `transform:translate(-50%,-50%) rotate(${i.r}deg) scaleX(${i.f ? -1 : 1})`;
  // New stickers come in a bit smaller than their drawn size, so rooms fit more.
  const startSize = k => Math.round((STICKERS[k].size || 150) * .7);
  const known = list => (list || []).filter(i => STICKERS[i.k]);
  const roomItems = id => known(data.rooms[id]);

  // ---------- Sounds (made on the fly, no files) ----------
  let ac = null;
  function audio() {
    if (!data.sound) return null;
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(f, dur, { type = 'sine', vol = .18, to = null, at = 0 } = {}) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + .01);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + dur + .05);
  }
  const sfx = {
    tap: () => tone(660, .08, { type: 'triangle', vol: .12 }),
    pop: () => { tone(380, .14, { to: 900, vol: .22 }); [1320, 1760, 2093].forEach((f, i) => tone(f, .12, { type: 'triangle', vol: .06, at: .08 + i * .05 })); },
    grab: () => tone(520, .07, { to: 700, type: 'triangle', vol: .1 }),
    drop: () => tone(300, .09, { to: 200, vol: .15 }),
    trash: () => tone(600, .25, { to: 150, type: 'triangle', vol: .18 }),
    flip: () => { tone(500, .07, { type: 'triangle', vol: .1 }); tone(750, .07, { type: 'triangle', vol: .1, at: .07 }); },
    back: () => tone(620, .16, { to: 330, type: 'triangle', vol: .14 }),
    front: () => tone(330, .16, { to: 620, type: 'triangle', vol: .14 }),
    undo: () => [392, 523, 659].forEach((f, i) => tone(f, .16, { type: 'triangle', vol: .14, at: i * .08 })),
    tada: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .3, { type: 'triangle', vol: .14, at: i * .09 })),
  };

  // ---------- Home ----------
  const COLORS = ['#ff6fae', '#c77dff', '#ff9f43', '#4dabf7', '#38c98b', '#a66cff'];
  $('#title').innerHTML = [...'Sparkle Sticker Rooms'].map((ch, i) => ch === ' ' ? ' '
    : `<span style="color:${COLORS[i % COLORS.length]};animation-delay:${i * .08}s">${ch}</span>`).join('');

  const sceneOf = (r, list) => `<div class="scene" style="background:${r.bgCss}"><div class="bgfill">${r.svg}</div>` +
    list.map(i => `<div class="stk" style="${stkStyle(i)}"><div class="in">${svgOf(i.k)}</div></div>`).join('') + '</div>';
  function renderHome() {
    const box = $('#rooms');
    box.innerHTML = '';
    ROOMS.forEach(r => {
      const card = document.createElement('button');
      card.className = 'room-card';
      card.innerHTML = `<div class="prev">${sceneOf(r, roomItems(r.id))}</div><div class="label">${r.name}</div>`;
      card.onclick = () => { sfx.tap(); openRoom(r.id); };
      box.appendChild(card);
    });
    const sc = document.createElement('button');
    sc.className = 'room-card studio-card';
    sc.innerHTML = `<div class="prev"></div><div class="label">Doll Studio</div>`;
    sc.firstChild.appendChild(DollStudio.preview(150));
    sc.onclick = () => { sfx.tap(); home.classList.add('hidden'); DollStudio.open({ tone, onHome: showHome }); };
    box.insertBefore(sc, box.children[4] || null); // keeps its old place, after the first four rooms
    fitPreviews();
  }
  function fitPreviews() {
    document.querySelectorAll('.room-card:not(.studio-card) .prev').forEach(p => {
      p.firstChild.style.transform = `scale(${p.clientWidth / W})`;
    });
  }
  function showHome() {
    select(null);
    play.classList.add('hidden');
    home.classList.remove('hidden');
    load();
    backup();
    renderHome();
  }

  // ---------- Room ----------
  function openRoom(id) {
    load();
    room = ROOMS.find(r => r.id === id);
    items = roomItems(id).map(i => ({ ...i }));
    nextId = items.reduce((m, i) => Math.max(m, i.id), 0) + 1;
    stage.style.background = room.bgCss;
    $('#bg').innerHTML = room.svg;
    $('#roomName').textContent = room.name;
    layer.innerHTML = '';
    els.clear();
    items.forEach(i => layer.appendChild(makeEl(i)));
    sel = null;
    updateSel();
    home.classList.add('hidden');
    play.classList.remove('hidden');
    renderTabs();
    fit();
    updateHint();
  }
  function fit() {
    const w = wrap.clientWidth, h = wrap.clientHeight, pad = 10;
    scale = Math.min((w - pad * 2) / W, (h - pad * 2) / H);
    stage.style.transform = `translate(${(w - W * scale) / 2}px, ${(h - H * scale) / 2}px) scale(${scale})`;
    updateSel();
  }
  function makeEl(i) {
    const el = document.createElement('div');
    el.className = 'stk';
    el.dataset.id = i.id;
    el.innerHTML = `<div class="in">${svgOf(i.k)}</div>`;
    el.style.cssText = stkStyle(i);
    els.set(i.id, el);
    return el;
  }
  function apply(i) {
    els.get(i.id).style.cssText = stkStyle(i);
    if (i === sel) updateSel();
  }
  function save() {
    load();
    data.rooms[room.id] = items.map(({ id, k, x, y, s, r, f, b }) =>
      ({ id, k, x: Math.round(x), y: Math.round(y), s: Math.round(s), r: Math.round(r), f, ...(b && { b }) }));
    persist();
  }
  function updateHint() { hint.classList.toggle('hidden', items.length > 0); updateUndo(); }

  function select(i) {
    sel = i || null;
    if (sel && !sel.b) toFront(sel); // stickers sent to the back (b) stay there
    updateSel();
  }
  function toFront(i) {
    items = items.filter(x => x !== i).concat(i);
    layer.appendChild(els.get(i.id));
  }
  function toggleBack() {
    sel.b = !sel.b;
    if (sel.b) {
      items = [sel].concat(items.filter(x => x !== sel));
      layer.prepend(els.get(sel.id));
    } else toFront(sel);
    updateSel();
    sfx[sel.b ? 'back' : 'front']();
    save();
  }
  function updateSel() {
    if (!sel) { selbox.style.display = 'none'; return; }
    if (!backBtn) return; // older page still cached: keep saving, skip the new button
    const b = Math.max(sel.s * .92, 120 / scale);
    selbox.style.cssText = `display:block;left:${sel.x}px;top:${sel.y}px;width:${b}px;height:${b}px;` +
      `transform:translate(-50%,-50%) rotate(${sel.r}deg);--h:${Math.round(54 / scale)}px`;
    placeBackBtn(b, 54 / scale);
    const act = sel.b ? 'Bring to front' : 'Send to back';
    if (backBtn.getAttribute('aria-label') !== act || !backBtn.firstChild) {
      backBtn.setAttribute('aria-label', act);
      backBtn.innerHTML = stackIcon(sel.b);
    }
  }
  // Two overlapping cards; the yellow one shows where the sticker will go.
  const stackIcon = front => {
    const card = (p, on) => `<rect x="${p}" y="${p}" width="13" height="13" rx="3" fill="${on ? '#ffe066' : '#fff'}" stroke="#5a3a6e" stroke-width="2"/>`;
    return `<svg viewBox="0 0 24 24">${card(2, !front)}${card(9, front)}</svg>`;
  };
  // The room hides anything past its edges, so keep this button inside it
  // and off the other three. It sits at the bottom-left corner when that fits.
  function placeBackBtn(b, h) {
    const a = sel.r * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a), q = b / 2, m = h / 2 + 4;
    let best = null;
    for (const [cx, cy] of [[-q, q], [-q, 0], [0, q], [q, 0], [0, -q], [0, 0]]) {
      const rx = clamp(sel.x + cx * cos - cy * sin, m, W - m) - sel.x;
      const ry = clamp(sel.y + cx * sin + cy * cos, m, H - m) - sel.y;
      const x = rx * cos + ry * sin, y = ry * cos - rx * sin;
      const gap = Math.min(...[[-q, -q], [q, -q], [q, q]].map(([ox, oy]) => Math.hypot(x - ox, y - oy)));
      if (!best || gap > best.gap) best = { x, y, gap };
      if (gap >= h) break;
    }
    backBtn.style.left = best.x + q + 'px';
    backBtn.style.top = best.y + q + 'px';
  }

  function addSticker(k, x, y) {
    const i = { id: nextId++, k, x: clamp(x, 0, W), y: clamp(y, 0, H), s: startSize(k), r: Math.round(Math.random() * 16 - 8), f: false };
    items.push(i);
    const el = makeEl(i);
    el.classList.add('pop');
    layer.appendChild(el);
    setTimeout(() => el.classList.remove('pop'), 550);
    select(i);
    sparkles(i.x, i.y);
    sfx.pop();
    save();
    updateHint();
  }
  function removeSel() {
    const i = sel, el = els.get(i.id);
    items = items.filter(x => x !== i);
    els.delete(i.id);
    select(null);
    el.classList.add('bye');
    setTimeout(() => el.remove(), 320);
    sfx.trash();
    save();
    updateHint();
  }

  // ---------- Undo for Clear ----------
  // Clearing puts the room's stickers away in data.cleared (newest last), in the same
  // save as the rooms, so undo still works after the app is closed. Undo swaps: stickers
  // added since the clear are put away in turn, so another tap brings them back.
  const KEEP_CLEARED = 5;
  const undoBtn = $('#btnUndo'), undoCard = $('#undoCard');
  let lastSwap = 0;
  const cleared = id => (data.cleared && data.cleared[id]) || [];
  const undoIndex = () => cleared(room.id).map(v => known(v).length > 0).lastIndexOf(true);
  function clearRoom() {
    load();
    const now = data.rooms[room.id] || [];
    if (now.length) {
      const list = cleared(room.id).concat([now]);
      if (list.length > KEEP_CLEARED) { // let go of the emptiest older one, never a full room for a single sticker
        const old = list.slice(0, -1).map(v => v.length);
        list.splice(old.indexOf(Math.min(...old)), 1);
      }
      data.cleared = { ...data.cleared, [room.id]: list };
    }
    data.rooms[room.id] = [];
    persist();
    lastSwap = Date.now();
    openRoom(room.id);
  }
  function undoClear() {
    if (Date.now() - lastSwap < 700) return; // the second half of a double tap
    load();
    const n = undoIndex();
    if (n < 0) return updateUndo();
    const list = cleared(room.id).slice(), [back] = list.splice(n, 1), now = data.rooms[room.id] || [];
    if (now.length) list.unshift(now);
    data.cleared = { ...data.cleared, [room.id]: list };
    data.rooms[room.id] = back;
    persist();
    lastSwap = Date.now();
    openRoom(room.id);
    sfx.undo();
    sparkles(W / 2, H / 2);
  }
  // An empty room shows a big picture of what will come back; otherwise a small button in the bar.
  function updateUndo() {
    if (!undoBtn || !undoCard) return; // older page still cached
    const n = undoIndex(), big = n >= 0 && !items.length;
    undoBtn.classList.toggle('hidden', n < 0 || big);
    undoCard.classList.toggle('hidden', !big);
    undoCard.firstElementChild.innerHTML = big ? sceneOf(room, known(cleared(room.id)[n])) : '';
  }
  if (undoBtn && undoCard) undoBtn.onclick = undoCard.onclick = undoClear;

  // ---------- Effects ----------
  function sparkles(x, y) {
    for (let n = 0; n < 8; n++) {
      const s = document.createElement('div'), a = n / 8 * Math.PI * 2, d = 70 + Math.random() * 50;
      s.className = 'spark';
      s.textContent = pick(['✦', '★', '♥']);
      s.style.cssText = `left:${x}px;top:${y}px;color:${pick(COLORS)};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px`;
      fx.appendChild(s);
      setTimeout(() => s.remove(), 750);
    }
  }
  function tada() {
    select(null);
    sfx.tada();
    for (let n = 0; n < 40; n++) {
      const c = document.createElement('div'), dur = 1.4 + Math.random() * 1.2;
      c.className = 'confetti';
      c.textContent = pick(['★', '♥', '✦', '●']);
      c.style.cssText = `left:${Math.random() * W}px;color:${pick(COLORS)};animation-duration:${dur}s;` +
        `animation-delay:${Math.random() * .5}s;--spin:${Math.random() * 720 - 360}deg`;
      fx.appendChild(c);
      setTimeout(() => c.remove(), (dur + .6) * 1000);
    }
    const cheer = $('#cheer');
    cheer.textContent = pick(['So pretty!', 'Wow!', 'Great job!', 'I love it!', 'Super!']);
    cheer.classList.remove('show');
    void cheer.offsetWidth;
    cheer.classList.add('show');
  }

  // ---------- Touch on the room: move, turn, size ----------
  const pts = new Map();
  let mode = null, g = null;
  const toStage = e => {
    const b = stage.getBoundingClientRect();
    return { x: (e.clientX - b.left) / scale, y: (e.clientY - b.top) / scale };
  };
  const twoPts = () => { const [a, b] = [...pts.values()]; return { a, b }; };
  function startPinch() {
    const { a, b } = twoPts();
    return {
      d0: Math.max(20, Math.hypot(b.x - a.x, b.y - a.y)), a0: Math.atan2(b.y - a.y, b.x - a.x),
      m0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, s0: sel.s, r0: sel.r, x0: sel.x, y0: sel.y,
    };
  }
  function liftOff() { layer.querySelectorAll('.lift').forEach(e => e.classList.remove('lift')); }

  stage.addEventListener('pointerdown', e => {
    audio();
    const p = toStage(e);
    pts.set(e.pointerId, p);
    try { stage.setPointerCapture(e.pointerId); } catch (err) { }
    const t = e.target;

    if (pts.size === 2 && sel && mode !== 'none') { mode = 'pinch'; g = startPinch(); return; }
    if (pts.size > 1) return;

    if (sel && t.closest('.h-del')) { removeSel(); mode = 'none'; return; }
    if (sel && t.closest('.h-flip')) { sel.f = !sel.f; apply(sel); sfx.flip(); save(); mode = 'none'; return; }
    if (sel && t.closest('.h-back')) { toggleBack(); mode = 'none'; return; }
    if (sel && t.closest('.h-rot')) {
      mode = 'rot';
      g = { a0: Math.atan2(p.y - sel.y, p.x - sel.x), d0: Math.max(20, Math.hypot(p.x - sel.x, p.y - sel.y)), s0: sel.s, r0: sel.r };
      sfx.grab();
      return;
    }
    const el = t.closest('.stk');
    if (el) {
      const i = items.find(x => x.id == el.dataset.id);
      select(i);
      mode = 'drag';
      g = { dx: i.x - p.x, dy: i.y - p.y };
      el.classList.add('lift');
      sfx.grab();
      return;
    }
    select(null);
    mode = null;
  });

  stage.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    const p = toStage(e);
    pts.set(e.pointerId, p);
    if (!sel) return;
    if (mode === 'drag') {
      sel.x = clamp(p.x + g.dx, 0, W);
      sel.y = clamp(p.y + g.dy, 0, H);
    } else if (mode === 'rot') {
      const a = Math.atan2(p.y - sel.y, p.x - sel.x), d = Math.hypot(p.x - sel.x, p.y - sel.y);
      sel.s = clamp(g.s0 * d / g.d0, 30, 620);
      sel.r = g.r0 + (a - g.a0) * 180 / Math.PI;
    } else if (mode === 'pinch' && pts.size >= 2) {
      const { a, b } = twoPts();
      const d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
      sel.s = clamp(g.s0 * d / g.d0, 30, 620);
      sel.r = g.r0 + (ang - g.a0) * 180 / Math.PI;
      sel.x = clamp(g.x0 + (a.x + b.x) / 2 - g.m0.x, 0, W);
      sel.y = clamp(g.y0 + (a.y + b.y) / 2 - g.m0.y, 0, H);
    } else return;
    apply(sel);
  });

  function endPointer(e) {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (mode === 'pinch' && pts.size === 1 && sel) {
      const p = [...pts.values()][0];
      mode = 'drag';
      g = { dx: sel.x - p.x, dy: sel.y - p.y };
      return;
    }
    if (pts.size === 0) {
      if (mode === 'drag' || mode === 'rot' || mode === 'pinch') { sfx.drop(); save(); }
      liftOff();
      mode = null;
    }
  }
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);

  // ---------- Sticker tray ----------
  function renderTabs() {
    const box = $('#tabs');
    box.innerHTML = '';
    CATEGORIES.forEach(c => {
      const b = document.createElement('button');
      b.className = 'tab' + (c.id === tab ? ' on' : '');
      b.innerHTML = svgOf(c.icon) + `<span>${c.name}</span>`;
      b.onclick = () => { sfx.tap(); tab = c.id; renderTabs(); };
      box.appendChild(b);
    });
    const cat = CATEGORIES.find(c => c.id === tab);
    const group = cat.groups && (cat.groups.find(g => g.id === groupOf[tab]) || cat.groups[0]);
    subs.innerHTML = '';
    (cat.groups || []).forEach(g => {
      const b = document.createElement('button');
      b.className = 'group' + (g === group ? ' on' : '');
      b.innerHTML = svgOf(g.icon) + `<span>${g.name}</span>`;
      b.onclick = () => { sfx.tap(); groupOf[tab] = g.id; renderTabs(); };
      subs.appendChild(b);
    });
    sheet.innerHTML = (group || cat).items
      .map(k => `<div class="item" data-k="${k}">${svgOf(k)}</div>`).join('');
    sheet.scrollLeft = 0;
  }

  // Tap a sticker to add it, or pull it up into the room.
  let td = null;
  sheet.addEventListener('pointerdown', e => {
    const it = e.target.closest('.item');
    if (!it || td) return;
    audio();
    td = { k: it.dataset.k, x0: e.clientX, y0: e.clientY, id: e.pointerId, drag: false, ghost: null, el: it };
    it.classList.add('press');
  });
  window.addEventListener('pointermove', e => {
    if (!td || e.pointerId !== td.id) return;
    const dx = e.clientX - td.x0, dy = e.clientY - td.y0;
    if (!td.drag) {
      if (dy < -14 && Math.abs(dy) > Math.abs(dx)) {
        td.drag = true;
        const size = startSize(td.k) * scale;
        td.ghost = document.createElement('div');
        td.ghost.className = 'ghost';
        td.ghost.style.width = td.ghost.style.height = size + 'px';
        td.ghost.innerHTML = svgOf(td.k);
        document.body.appendChild(td.ghost);
        td.el.classList.remove('press');
        sfx.grab();
      } else if (Math.abs(dx) > 12) {
        td.el.classList.remove('press');
        td = null; // the tray is scrolling
        return;
      }
    }
    if (td.drag) {
      const s = td.ghost.offsetWidth;
      td.ghost.style.transform = `translate(${e.clientX - s / 2}px, ${e.clientY - s / 2}px)`;
    }
  });
  function endTray(e, cancelled) {
    if (!td || e.pointerId !== td.id) return;
    const d = td;
    td = null;
    d.el.classList.remove('press');
    if (d.drag) {
      d.ghost.remove();
      const b = stage.getBoundingClientRect();
      if (!cancelled && e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom) {
        addSticker(d.k, (e.clientX - b.left) / scale, (e.clientY - b.top) / scale);
      }
    } else if (!cancelled) {
      addSticker(d.k, W / 2 + (Math.random() - .5) * 300, H / 2 + (Math.random() - .5) * 160);
    }
  }
  window.addEventListener('pointerup', e => endTray(e, false));
  window.addEventListener('pointercancel', e => endTray(e, true));

  // ---------- Buttons ----------
  $('#btnHome').onclick = () => { sfx.tap(); showHome(); };
  $('#btnTada').onclick = tada;
  const soundBtn = $('#btnSound');
  const showSound = () => { soundBtn.textContent = data.sound ? '🔊' : '🔇'; };
  soundBtn.onclick = () => { const on = !data.sound; load(); data.sound = on; persist(); showSound(); sfx.tap(); };
  showSound();
  const modal = $('#modal');
  $('#btnClear').onclick = () => { sfx.tap(); select(null); modal.classList.remove('hidden'); };
  $('#no').onclick = () => { sfx.tap(); modal.classList.add('hidden'); };
  $('#yes').onclick = () => {
    clearRoom();
    sfx.trash();
    modal.classList.add('hidden');
  };

  window.addEventListener('resize', () => { if (play.classList.contains('hidden')) fitPreviews(); else fit(); });
  if (window.ResizeObserver) new ResizeObserver(() => { if (!play.classList.contains('hidden')) fit(); }).observe(wrap);
  // Another copy saved, or this one is being looked at again: show the newest rooms.
  function sync() {
    if (document.hidden || pts.size || td) return;
    if (!home.classList.contains('hidden')) { load(); renderHome(); }
    else if (!play.classList.contains('hidden')) {
      const was = JSON.stringify(data.rooms[room.id]);
      load();
      if (JSON.stringify(data.rooms[room.id]) !== was) openRoom(room.id);
    }
  }
  window.addEventListener('storage', e => { if (!e.key || !e.key.includes('backup')) sync(); });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pageshow', e => { if (e.persisted) sync(); });

  document.addEventListener('contextmenu', e => e.preventDefault());

  renderHome();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }
})();
