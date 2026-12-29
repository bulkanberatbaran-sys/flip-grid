// FLIP GRID — Core 8x8 Dual-Sided Game Engine
(function () {
  const FG = window.FlipGrid;
  const N = 8;

  // Color palettes for canvas particles matching CSS block themes
  const DAY_PARTICLE_COLORS = {
    1: ['#f97316', '#ef4444', '#fed7aa'],
    2: ['#f59e0b', '#eab308', '#fef08a'],
    3: ['#14b8a6', '#0d9488', '#99f6e4'],
    4: ['#8b5cf6', '#6d28d9', '#ddd6fe']
  };
  const NIGHT_PARTICLE_COLORS = {
    1: ['#22d3ee', '#0284c7', '#bae6fd'],
    2: ['#a855f7', '#7c3aed', '#e9d5ff'],
    3: ['#34d399', '#059669', '#a7f3d0'],
    4: ['#f472b6', '#db2777', '#fbcfe8']
  };

  // Persistent storage helpers
  function loadJSON(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch { return fallback; }
  }
  function saveJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  // Global Game State
  const state = {
    screen: 'menu',          // 'menu' | 'levels' | 'play'
    mode: 'endless',         // 'endless' | 'puzzle'
    levelId: 1,
    levelData: null,
    side: 'day',             // 'day' | 'night'
    boards: { day: [], night: [] },
    tray: [null, null, null],
    selectedIdx: 0,
    score: 0,
    bestScore: Number(localStorage.getItem('flipgrid_best') || 0),
    combo: 0,
    comboGrace: 0,           // 3-move Block Blast streak window!
    lastMoveCleared: false,
    maxCombo: 0,
    eclipseCharge: 0,        // 0..100
    novaTargeting: false,
    xrayOn: false,
    moves: 0,
    totalLines: 0,
    totalLocks: 0,
    totalEclipse: 0,
    linesSinceLock: 0,
    gameOver: false,
    levelWon: false,
    progress: loadJSON('flipgrid_puzzle_stars', {}), // { levelId: stars(1..3) }
    dragging: false,
    dragPointerType: 'mouse',
    cellEls: { day: [], night: [] }
  };

  // Cached DOM references
  let dom = {};

  function t(key) { return FG.i18n.t(key); }
  function otherSide(s) { return s === 'day' ? 'night' : 'day'; }
  function mirrorCol(c) { return N - 1 - c; }

  function emptyGrid() {
    return Array.from({ length: N }, () => Array(N).fill(0));
  }

  function countLocks(s) {
    let n = 0;
    for (let r = 0; r < N; r++)
      for (let c = 0; c < N; c++)
        if (state.boards[s][r][c] === 9) n++;
    return n;
  }

  function totalLocksRemaining() {
    return countLocks('day') + countLocks('night');
  }

  function canPlace(s, piece, br, bc) {
    if (!piece) return false;
    for (const [dr, dc] of piece.cells) {
      const r = br + dr, c = bc + dc;
      if (r < 0 || r >= N || c < 0 || c >= N) return false;
      if (state.boards[s][r][c] !== 0) return false;
    }
    return true;
  }

  function canPlaceAnywhere(s, piece) {
    if (!piece) return false;
    for (let r = 0; r < N; r++)
      for (let c = 0; c < N; c++)
        if (canPlace(s, piece, r, c)) return true;
    return false;
  }

  function hasAnyMoveOnSide(s) {
    return state.tray.some(p => p && canPlaceAnywhere(s, p));
  }

  // Smart Magnet Snap: feels effortless with mouse or touch
  function findSmartAnchor(s, piece, hr, hc) {
    if (!piece) return null;
    const maxR = Math.max(...piece.cells.map(x => x[0]));
    const maxC = Math.max(...piece.cells.map(x => x[1]));
    const idealR = hr - Math.floor(maxR / 2);
    const idealC = hc - Math.floor(maxC / 2);

    if (canPlace(s, piece, idealR, idealC)) return [idealR, idealC];

    let best = null;
    let bestScore = Infinity;
    for (let br = -1; br < N; br++) {
      for (let bc = -1; bc < N; bc++) {
        if (!canPlace(s, piece, br, bc)) continue;
        const covers = piece.cells.some(([dr, dc]) => br + dr === hr && bc + dc === hc);
        const dist = Math.hypot(br - idealR, bc - idealC);
        if (covers || dist <= 1.45) {
          const score = dist - (covers ? 10 : 0);
          if (score < bestScore) {
            bestScore = score;
            best = [br, bc];
          }
        }
      }
    }
    return best;
  }

  // Predict which rows/cols would clear if piece is placed at (br, bc)
  function predictClearLines(s, piece, br, bc) {
    const temp = state.boards[s].map(r => [...r]);
    for (const [dr, dc] of piece.cells) {
      temp[br + dr][bc + dc] = piece.color;
    }
    const rows = [];
    const cols = [];
    for (let r = 0; r < N; r++) {
      if (temp[r].every(v => v >= 1 && v <= 4)) rows.push(r);
    }
    for (let c = 0; c < N; c++) {
      let ok = true;
      for (let r = 0; r < N; r++) {
        if (temp[r][c] < 1 || temp[r][c] > 4) { ok = false; break; }
      }
      if (ok) cols.push(c);
    }
    return { rows, cols };
  }

  // Weighted random piece with Fair-Bag guarantee across Day & Night
  function randomShape(isPuzzle) {
    const pool = FG.levels.SHAPES.filter(sh => !(isPuzzle && sh.id === 'sq3'));
    const totalW = pool.reduce((a, b) => a + b.weight, 0);
    let r = Math.random() * totalW;
    for (const sh of pool) {
      r -= sh.weight;
      if (r <= 0) return FG.levels.makePiece(sh.id);
    }
    return FG.levels.makePiece(pool[0].id);
  }

  function dealFairTray() {
    const isPuzzle = state.mode === 'puzzle';
    let bestTray = [randomShape(isPuzzle), randomShape(isPuzzle), randomShape(isPuzzle)];

    // Try up to 14 rolls to ensure at least 1 piece fits comfortably on Day or Night
    for (let attempt = 0; attempt < 14; attempt++) {
      const fitCount = bestTray.filter(p => canPlaceAnywhere('day', p) || canPlaceAnywhere('night', p)).length;
      if (fitCount >= 2 || (attempt > 6 && fitCount >= 1)) break;
      bestTray = [randomShape(isPuzzle), randomShape(isPuzzle), randomShape(isPuzzle)];
    }

    // If board is super tight and still none fit, try smaller helpful shapes (fairness!)
    const anyFit = bestTray.some(p => canPlaceAnywhere('day', p) || canPlaceAnywhere('night', p));
    if (!anyFit) {
      const smalls = ['h2', 'v2', 'dot', 'l2a', 'h3', 'v3'];
      for (const sid of smalls) {
        const candidate = FG.levels.makePiece(sid);
        if (canPlaceAnywhere('day', candidate) || canPlaceAnywhere('night', candidate)) {
          bestTray[0] = candidate;
          break;
        }
      }
    }

    state.tray = bestTray;
    state.selectedIdx = 0;
  }

  function spawnOppositeLock() {
    const opp = otherSide(state.side);
    if (countLocks(opp) >= 4) return;
    const empties = [];
    for (let r = 1; r < N - 1; r++) {
      for (let c = 1; c < N - 1; c++) {
        if (state.boards[opp][r][c] === 0) empties.push([r, c]);
      }
    }
    if (!empties.length) return;
    const [r, c] = empties[Math.floor(Math.random() * empties.length)];
    state.boards[opp][r][c] = 9;
    showBannerToast(`🔒 ${t('toastNewLock')}`);
  }

  // ========== VISUAL FEEDBACK HELPERS ==========
  function getCellCenter(faceSide, r, c) {
    const el = state.cellEls[faceSide][r][c];
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  function shakeBoard(intensity = 'sm') {
    dom.boardWrap.classList.remove('shake-sm', 'shake-lg');
    void dom.boardWrap.offsetWidth;
    dom.boardWrap.classList.add(intensity === 'lg' ? 'shake-lg' : 'shake-sm');
  }

  function showBannerToast(text) {
    dom.toast.textContent = text;
    dom.toast.classList.remove('hidden', 'toast-pop');
    void dom.toast.offsetWidth;
    dom.toast.classList.add('toast-pop');
  }

  function setStatus(text, tone = 'normal') {
    dom.statusText.textContent = text;
    dom.statusBar.dataset.tone = tone;
  }

  // ========== BOARD DOM BUILD & RENDER ==========
  function buildBoardDOM() {
    ['day', 'night'].forEach(faceSide => {
      const faceEl = faceSide === 'day' ? dom.faceDay : dom.faceNight;
      faceEl.innerHTML = '';
      state.cellEls[faceSide] = [];

      for (let r = 0; r < N; r++) {
        state.cellEls[faceSide][r] = [];
        for (let c = 0; c < N; c++) {
          const cell = document.createElement('div');
          cell.className = 'cell cell-empty';
          cell.dataset.r = r;
          cell.dataset.c = c;

          cell.addEventListener('pointerenter', () => {
            if (state.side !== faceSide || state.gameOver || state.levelWon) return;
            if (state.novaTargeting) showNovaPreview(r, c);
            else showPlacementPreview(r, c);
          });

          cell.addEventListener('pointerdown', (e) => {
            if (state.side !== faceSide || state.gameOver || state.levelWon) return;
            e.preventDefault();
            FG.audio.unlock();
            if (state.novaTargeting) {
              triggerEclipseNovaAt(r, c);
            } else {
              tryPlaceAt(r, c);
            }
          });

          faceEl.appendChild(cell);
          state.cellEls[faceSide][r][c] = cell;
        }
      }

      faceEl.addEventListener('pointerleave', () => clearAllPreviews(faceSide));
    });
  }

  function clearAllPreviews(faceSide) {
    const els = state.cellEls[faceSide];
    if (!els || !els.length) return;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        els[r][c].classList.remove(
          'preview-ok', 'preview-bad', 'preview-will-clear', 'preview-will-shatter', 'preview-nova'
        );
      }
    }
  }

  function showNovaPreview(hr, hc) {
    clearAllPreviews(state.side);
    for (let r = Math.max(0, hr - 1); r <= Math.min(N - 1, hr + 1); r++) {
      for (let c = Math.max(0, hc - 1); c <= Math.min(N - 1, hc + 1); c++) {
        state.cellEls[state.side][r][c].classList.add('preview-nova');
      }
    }
  }

  function showPlacementPreview(hr, hc) {
    clearAllPreviews(state.side);
    const piece = state.tray[state.selectedIdx];
    if (!piece) return;

    const anchor = findSmartAnchor(state.side, piece, hr, hc);
    if (anchor) {
      const [br, bc] = anchor;
      piece.cells.forEach(([dr, dc]) => {
        state.cellEls[state.side][br + dr][bc + dc].classList.add('preview-ok');
      });

      // Highlight full rows/cols that WOULD blast + opposite-side locks that WOULD shatter!
      const { rows, cols } = predictClearLines(state.side, piece, br, bc);
      const opp = otherSide(state.side);
      const lineCells = new Set();
      rows.forEach(r => { for (let c = 0; c < N; c++) lineCells.add(`${r},${c}`); });
      cols.forEach(c => { for (let r = 0; r < N; r++) lineCells.add(`${r},${c}`); });

      lineCells.forEach(key => {
        const [r, c] = key.split(',').map(Number);
        const el = state.cellEls[state.side][r][c];
        el.classList.add('preview-will-clear');
        if (state.boards[opp][r][mirrorCol(c)] === 9) {
          el.classList.add('preview-will-shatter');
        }
      });
    } else {
      const maxR = Math.max(...piece.cells.map(x => x[0]));
      const maxC = Math.max(...piece.cells.map(x => x[1]));
      const br = hr - Math.floor(maxR / 2);
      const bc = hc - Math.floor(maxC / 2);
      piece.cells.forEach(([dr, dc]) => {
        const r = br + dr, c = bc + dc;
        if (r >= 0 && r < N && c >= 0 && c < N) {
          state.cellEls[state.side][r][c].classList.add('preview-bad');
        }
      });
    }
  }

  function renderBoards() {
    ['day', 'night'].forEach(faceSide => {
      const opp = otherSide(faceSide);
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const val = state.boards[faceSide][r][c];
          const oppVal = state.boards[opp][r][mirrorCol(c)];
          const cell = state.cellEls[faceSide][r][c];

          cell.className = 'cell';
          cell.innerHTML = '';

          if (val === 0) {
            cell.classList.add('cell-empty');
            if (oppVal >= 1 && oppVal <= 4) {
              const dot = document.createElement('span');
              dot.className = 'back-dot';
              cell.appendChild(dot);
            } else if (oppVal === 9) {
              const sq = document.createElement('span');
              sq.className = 'back-lock';
              cell.appendChild(sq);
            }
          } else if (val === 9) {
            cell.classList.add('cell-lock');
            cell.innerHTML = '<span class="lock-glyph">🔒</span>';
          } else {
            cell.classList.add('cell-block', `c-${val}`);
            if (oppVal === 9) {
              const corner = document.createElement('span');
              corner.className = 'under-lock-pip';
              cell.appendChild(corner);
            } else if (oppVal >= 1 && oppVal <= 4) {
              const corner = document.createElement('span');
              corner.className = 'eclipse-aligned-pip';
              cell.appendChild(corner);
            }
          }
        }
      }
    });
  }

  function buildMiniPieceGrid(piece, px) {
    const maxR = Math.max(...piece.cells.map(x => x[0])) + 1;
    const maxC = Math.max(...piece.cells.map(x => x[1])) + 1;
    const grid = document.createElement('div');
    grid.className = 'mini-grid';
    grid.style.gridTemplateColumns = `repeat(${maxC}, ${px}px)`;
    grid.style.gridTemplateRows = `repeat(${maxR}, ${px}px)`;

    const set = new Set(piece.cells.map(x => `${x[0]},${x[1]}`));
    for (let r = 0; r < maxR; r++) {
      for (let c = 0; c < maxC; c++) {
        const sq = document.createElement('div');
        if (set.has(`${r},${c}`)) {
          sq.className = `mini-sq c-${piece.color}`;
        }
        grid.appendChild(sq);
      }
    }
    return grid;
  }

  function renderTray() {
    dom.tray.innerHTML = '';
    const opp = otherSide(state.side);

    state.tray.forEach((piece, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'piece-slot';

      if (!piece) {
        card.classList.add('is-empty');
        card.disabled = true;
      } else {
        const fitsHere = canPlaceAnywhere(state.side, piece);
        const fitsOpp = canPlaceAnywhere(opp, piece);
        if (idx === state.selectedIdx && !state.novaTargeting) card.classList.add('is-selected');
        if (!fitsHere) card.classList.add('is-unfit');

        card.appendChild(buildMiniPieceGrid(piece, 15));

        if (!fitsHere && fitsOpp) {
          const badge = document.createElement('span');
          badge.className = 'flip-fit-badge';
          badge.textContent = '🔄';
          card.appendChild(badge);
        }

        card.addEventListener('pointerdown', (e) => {
          if (state.gameOver || state.levelWon) return;
          FG.audio.unlock();
          if (state.novaTargeting) toggleNovaTargeting(false);
          state.selectedIdx = idx;
          FG.audio.playSelect();
          renderTray();
          startDrag(e, piece);
        });
      }
      dom.tray.appendChild(card);
    });
  }

  // ========== DRAG AND DROP ==========
  function startDrag(e, piece) {
    state.dragging = true;
    state.dragPointerType = e.pointerType || 'mouse';
    const cellRect = state.cellEls[state.side][0][0].getBoundingClientRect();
    const cellPx = Math.max(24, Math.round(cellRect.width));

    dom.dragGhost.innerHTML = '';
    dom.dragGhost.appendChild(buildMiniPieceGrid(piece, cellPx));
    dom.dragGhost.style.display = 'block';
    updateDragPos(e.clientX, e.clientY);
  }

  function updateDragPos(clientX, clientY) {
    const yOffset = state.dragPointerType === 'touch' ? -48 : 0;
    dom.dragGhost.style.left = clientX + 'px';
    dom.dragGhost.style.top = (clientY + yOffset) + 'px';
    return { x: clientX, y: clientY + yOffset };
  }

  function getCellFromPoint(x, y) {
    const faceEl = state.side === 'day' ? dom.faceDay : dom.faceNight;
    const rect = faceEl.getBoundingClientRect();
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null;
    const c = Math.floor(((x - rect.left) / rect.width) * N);
    const r = Math.floor(((y - rect.top) / rect.height) * N);
    if (r < 0 || r >= N || c < 0 || c >= N) return null;
    return [r, c];
  }

  function handlePointerMove(e) {
    if (!state.dragging) return;
    const pos = updateDragPos(e.clientX, e.clientY);
    const rc = getCellFromPoint(pos.x, pos.y);
    if (rc) showPlacementPreview(rc[0], rc[1]);
    else clearAllPreviews(state.side);
  }

  function handlePointerUp(e) {
    if (!state.dragging) return;
    state.dragging = false;
    dom.dragGhost.style.display = 'none';
    const pos = updateDragPos(e.clientX, e.clientY);
    const rc = getCellFromPoint(pos.x, pos.y);
    clearAllPreviews(state.side);
    if (rc) tryPlaceAt(rc[0], rc[1]);
  }

  // ========== CORE GAMEPLAY ACTIONS ==========
  function tryPlaceAt(hr, hc) {
    if (state.gameOver || state.levelWon) return false;
    const piece = state.tray[state.selectedIdx];
    const anchor = findSmartAnchor(state.side, piece, hr, hc);
    if (!anchor) {
      FG.audio.playInvalid();
      return false;
    }

    const [br, bc] = anchor;
    for (const [dr, dc] of piece.cells) {
      state.boards[state.side][br + dr][bc + dc] = piece.color;
    }

    state.moves++;
    state.score += piece.cells.length * 10;
    state.tray[state.selectedIdx] = null;
    FG.audio.playPlace(state.side);

    // Subtle pop animation on newly placed cells
    piece.cells.forEach(([dr, dc]) => {
      const el = state.cellEls[state.side][br + dr][bc + dc];
      el.classList.add('just-placed');
      setTimeout(() => el.classList.remove('just-placed'), 220);
    });

    // Detect completed rows & columns
    const fullRows = [];
    const fullCols = [];
    for (let r = 0; r < N; r++) {
      if (state.boards[state.side][r].every(v => v >= 1 && v <= 4)) fullRows.push(r);
    }
    for (let c = 0; c < N; c++) {
      let ok = true;
      for (let r = 0; r < N; r++) {
        if (state.boards[state.side][r][c] < 1 || state.boards[state.side][r][c] > 4) { ok = false; break; }
      }
      if (ok) fullCols.push(c);
    }

    const cleared = new Set();
    fullRows.forEach(r => { for (let c = 0; c < N; c++) cleared.add(`${r},${c}`); });
    fullCols.forEach(c => { for (let r = 0; r < N; r++) cleared.add(`${r},${c}`); });

    if (cleared.size > 0) {
      const wasBackToBack = state.lastMoveCleared;
      state.combo = state.comboGrace > 0 ? state.combo + 1 : 1;
      state.comboGrace = 3; // 3 placements to keep streak alive!
      state.lastMoveCleared = true;
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      FG.audio.setCombo(state.combo);

      const opp = otherSide(state.side);
      const lineCount = fullRows.length + fullCols.length;
      const isCross = fullRows.length > 0 && fullCols.length > 0;
      let locksBroken = 0;
      let eclipseHits = 0;
      let sumX = 0, sumY = 0;

      const paletteMap = state.side === 'day' ? DAY_PARTICLE_COLORS : NIGHT_PARTICLE_COLORS;
      const particleCount = Math.min(16, 7 + state.combo * 2);

      cleared.forEach(key => {
        const [r, c] = key.split(',').map(Number);
        const colVal = state.boards[state.side][r][c];
        const pt = getCellCenter(state.side, r, c);
        sumX += pt.x; sumY += pt.y;

        FG.vfx.burstCell(pt.x, pt.y, paletteMap[colVal] || ['#fbbf24'], particleCount, state.combo >= 3 ? 'diamond' : 'square');
        state.boards[state.side][r][c] = 0;

        const mc = mirrorCol(c);
        const oppVal = state.boards[opp][r][mc];
        if (oppVal === 9) {
          state.boards[opp][r][mc] = 0;
          locksBroken++;
          FG.vfx.shatterLock(pt.x, pt.y);
        } else if (oppVal >= 1 && oppVal <= 4) {
          eclipseHits++;
        }
      });

      const cx = sumX / cleared.size;
      const cy = sumY / cleared.size;

      state.totalLines += lineCount;
      state.totalLocks += locksBroken;
      state.linesSinceLock += lineCount;

      const isEclipse = eclipseHits >= 2;
      const comboMult = 1 + (state.combo - 1) * 0.5; // x1.0, x1.5, x2.0, x2.5, x3.0...
      let gained = lineCount * 120 + (lineCount > 1 ? lineCount * 80 : 0) + locksBroken * 100;
      gained = Math.round(gained * comboMult);
      if (wasBackToBack && state.combo >= 2) gained += 60 * state.combo;
      if (isEclipse) {
        state.totalEclipse++;
        gained *= 2;
      }
      state.score += gained;

      // Charge Eclipse Nova Meter faster on higher combos!
      const chargeAdd = lineCount * 12 + locksBroken * 18 + (isEclipse ? 22 : 0) + (state.combo >= 2 ? state.combo * 4 : 0);
      state.eclipseCharge = Math.min(100, state.eclipseCharge + chargeAdd);

      // Audio + Escalating Combo VFX celebration
      FG.audio.playClear(state.combo, isEclipse, lineCount);
      if (locksBroken > 0) FG.audio.playLockBreak();

      const comboTierWord = state.combo >= 6 ? t('comboTier6')
        : state.combo === 5 ? t('comboTier5')
        : state.combo === 4 ? t('comboTier4')
        : state.combo === 3 ? t('comboTier3')
        : state.combo === 2 ? t('comboTier2')
        : '';

      if (state.combo >= 2) {
        const ringColor = state.combo >= 5 ? '#f472b6' : state.combo >= 3 ? '#fde047' : '#fb923c';
        FG.vfx.shockwave(cx, cy, ringColor, 7 + Math.min(4, state.combo * 0.6), 5 + Math.min(3, state.combo * 0.5));
        if (state.combo >= 4) {
          setTimeout(() => FG.vfx.shockwave(cx, cy, '#22d3ee', 8.5, 5), 90);
        }
        shakeBoard(state.combo >= 3 || isEclipse ? 'lg' : 'sm');
        const b2bTag = wasBackToBack ? `⚡ ${t('comboBackToBack')} ` : '';
        FG.vfx.popup(cx, cy - 30, `🔥 ${t('comboLabel')} ×${state.combo} • ${comboTierWord}`, ringColor, Math.min(28, 20 + state.combo));
        FG.vfx.popup(cx, cy - 2, `${b2bTag}+${gained}${isEclipse ? ' ✨' : ''}`, '#ffffff', 19);
        if (locksBroken > 0) showBannerToast(`🔓 ${locksBroken} ${t('toastLock')}`);
      } else if (isEclipse) {
        FG.vfx.shockwave(cx, cy, '#fbbf24', 8, 6);
        shakeBoard('lg');
        FG.vfx.popup(cx, cy - 18, `✨ ${t('toastEclipse')}! +${gained}`, '#fde047', 22);
        if (locksBroken > 0) showBannerToast(`🔓 ${locksBroken} ${t('toastLock')}`);
      } else if (isCross) {
        FG.vfx.shockwave(cx, cy, '#38bdf8', 7, 5);
        shakeBoard('lg');
        FG.vfx.popup(cx, cy - 16, `✦ ${t('toastCross')} +${gained}`, '#7dd3fc', 21);
      } else if (locksBroken > 0) {
        shakeBoard('lg');
        FG.vfx.popup(cx, cy - 16, `🔓 ${locksBroken} ${t('toastLock')} +${gained}`, '#fde68a', 20);
      } else {
        shakeBoard('sm');
        FG.vfx.popup(cx, cy - 14, `+${gained}`, '#ffffff', 19);
      }

      // Trigger Combo Banner Pop animation
      if (dom.comboBanner) {
        dom.comboBanner.classList.remove('combo-pop');
        void dom.comboBanner.offsetWidth;
        dom.comboBanner.classList.add('combo-pop');
      }

      // Endless Mode dynamic lock crystallization every 4 cleared lines
      if (state.mode === 'endless' && state.linesSinceLock >= 4) {
        state.linesSinceLock = 0;
        spawnOppositeLock();
      }
    } else {
      state.lastMoveCleared = false;
      if (state.comboGrace > 0) {
        state.comboGrace--;
        if (state.comboGrace === 0) {
          if (state.combo >= 2) FG.audio.playComboDrop();
          state.combo = 0;
          FG.audio.setCombo(0);
        }
      }
    }

    // Refill tray if all 3 placed
    if (state.tray.every(p => p === null)) {
      dealFairTray();
    } else if (!state.tray[state.selectedIdx]) {
      state.selectedIdx = state.tray.findIndex(p => p !== null);
    }

    // Update high score live in Endless Mode
    if (state.mode === 'endless' && state.score > state.bestScore) {
      state.bestScore = state.score;
      try { localStorage.setItem('flipgrid_best', String(state.bestScore)); } catch {}
    }

    renderAll();

    // Check Puzzle Victory first!
    if (state.mode === 'puzzle' && totalLocksRemaining() === 0) {
      triggerLevelWin();
      return true;
    }

    evaluateMoveAvailability();
    return true;
  }

  // ⚡ ECLIPSE NOVA — Vaporize 3x3 on BOTH sides!
  function toggleNovaTargeting(forceVal) {
    if (state.eclipseCharge < 100 && forceVal !== false) return;
    state.novaTargeting = typeof forceVal === 'boolean' ? forceVal : !state.novaTargeting;
    clearAllPreviews(state.side);
    dom.boardWrap.classList.toggle('nova-mode', state.novaTargeting);
    if (state.novaTargeting) {
      setStatus(`⚡ ${t('eclipseActive')}`, 'eclipse');
    } else {
      evaluateMoveAvailability();
    }
    updateHUD();
  }

  function triggerEclipseNovaAt(hr, hc) {
    if (state.eclipseCharge < 100) return;
    state.eclipseCharge = 0;
    state.novaTargeting = false;
    dom.boardWrap.classList.remove('nova-mode');
    clearAllPreviews(state.side);

    const opp = otherSide(state.side);
    const centerPt = getCellCenter(state.side, hr, hc);
    let locksBroken = 0;
    let cellsCleared = 0;

    for (let r = Math.max(0, hr - 1); r <= Math.min(N - 1, hr + 1); r++) {
      for (let c = Math.max(0, hc - 1); c <= Math.min(N - 1, hc + 1); c++) {
        if (state.boards[state.side][r][c] !== 0) {
          if (state.boards[state.side][r][c] === 9) locksBroken++;
          state.boards[state.side][r][c] = 0;
          cellsCleared++;
        }
        const mc = mirrorCol(c);
        if (state.boards[opp][r][mc] !== 0) {
          if (state.boards[opp][r][mc] === 9) locksBroken++;
          state.boards[opp][r][mc] = 0;
          cellsCleared++;
        }
        const pt = getCellCenter(state.side, r, c);
        FG.vfx.burstCell(pt.x, pt.y, ['#fde047', '#f97316', '#22d3ee', '#ffffff'], 8, 'diamond');
      }
    }

    state.totalLocks += locksBroken;
    state.score += 250 + cellsCleared * 25;
    FG.audio.playNova();
    FG.vfx.shockwave(centerPt.x, centerPt.y, '#fde047', 9.5, 7);
    FG.vfx.shockwave(centerPt.x, centerPt.y, '#22d3ee', 7.5, 5);
    FG.vfx.popup(centerPt.x, centerPt.y - 20, `⚡ ${t('toastNova')}`, '#fde047', 24);
    shakeBoard('lg');

    // Also refresh any completely stuck tray pieces after Nova
    if (!hasAnyMoveOnSide('day') && !hasAnyMoveOnSide('night')) {
      dealFairTray();
    }

    renderAll();
    if (state.mode === 'puzzle' && totalLocksRemaining() === 0) {
      triggerLevelWin();
      return;
    }
    evaluateMoveAvailability();
  }

  function flipBoard() {
    if (state.screen !== 'play' || state.gameOver || state.levelWon) return;
    FG.audio.unlock();
    clearAllPreviews(state.side);
    state.side = otherSide(state.side);
    FG.audio.setSide(state.side);
    FG.audio.playFlip(state.side);

    applyThemeSide();
    renderAll();
    evaluateMoveAvailability();
  }

  function applyThemeSide() {
    const isNight = state.side === 'night';
    document.documentElement.classList.toggle('theme-night', isNight);
    document.documentElement.classList.toggle('theme-day', !isNight);
    document.body.classList.toggle('theme-night', isNight);
    document.body.classList.toggle('theme-day', !isNight);
    dom.board3d.classList.toggle('is-night', isNight);
    const meta = document.getElementById('theme-color-meta');
    if (meta) meta.setAttribute('content', isNight ? '#070b16' : '#f7f2e8');
  }

  function evaluateMoveAvailability() {
    if (state.gameOver || state.levelWon) return;
    const curCan = hasAnyMoveOnSide(state.side);
    const oppCan = hasAnyMoveOnSide(otherSide(state.side));

    dom.flipBtn.classList.remove('btn-urgent');
    dom.eclipseBtn.classList.remove('btn-urgent');

    if (!curCan && !oppCan) {
      // Can Eclipse Nova save the player?
      if (state.eclipseCharge >= 100) {
        dom.eclipseBtn.classList.add('btn-urgent');
        setStatus(t('warnEclipse'), 'eclipse');
        showBannerToast(`⚡ ${t('eclipseReady')}`);
        return;
      }
      triggerGameOver();
      return;
    }

    if (!curCan && oppCan) {
      dom.flipBtn.classList.add('btn-urgent');
      setStatus(`⚠️ ${t('warnFlip')}`, 'warn');
      showBannerToast(`🔄 ${t('warnFlipToast')}`);
    } else {
      if (state.mode === 'puzzle' && state.levelData) {
        const tip = state.levelData.tip[FG.i18n.getLang()] || state.levelData.tip.tr;
        setStatus(tip, 'normal');
      } else {
        setStatus(t('statusStartEndless'), 'normal');
      }
    }
  }

  // ========== GAME OVER & PUZZLE WIN ==========
  function triggerGameOver() {
    state.gameOver = true;
    const prevBest = Number(localStorage.getItem('flipgrid_best_prev') || 0);
    const isNew = state.mode === 'endless' && state.score > 0 && state.score >= state.bestScore && state.score > prevBest;
    if (state.mode === 'endless') {
      try { localStorage.setItem('flipgrid_best_prev', String(state.bestScore)); } catch {}
    }

    FG.audio.playGameOver();

    dom.modalRecord.classList.toggle('hidden', !isNew);
    dom.modalTitle.textContent = t('gameOver');
    dom.modalSub.textContent = t('gameOverSub');
    dom.modalStars.classList.add('hidden');
    dom.modalNextBtn.classList.add('hidden');

    dom.mStatScore.textContent = state.score.toLocaleString();
    dom.mStatBest.textContent = state.bestScore.toLocaleString();
    dom.mStatLines.textContent = state.totalLines;
    dom.mStatLocks.textContent = state.totalLocks;
    dom.mStatEclipse.textContent = state.totalEclipse;
    dom.mStatMaxCombo.textContent = `×${state.maxCombo}`;

    dom.modalOverlay.classList.remove('hidden');
  }

  function triggerLevelWin() {
    state.levelWon = true;
    const par = state.levelData.par;
    const stars = state.moves <= par ? 3 : state.moves <= par + 2 ? 2 : 1;

    const prev = state.progress[state.levelId] || 0;
    if (stars > prev) {
      state.progress[state.levelId] = stars;
      saveJSON('flipgrid_puzzle_stars', state.progress);
    }

    FG.audio.playWin();
    const rect = dom.boardWrap.getBoundingClientRect();
    FG.vfx.celebrate(rect.left + rect.width / 2, rect.top + rect.height / 2);

    const hasNext = state.levelId < FG.levels.LEVELS.length;
    dom.modalRecord.classList.add('hidden');
    dom.modalTitle.textContent = hasNext ? t('levelComplete') : t('allLevelsDone');
    dom.modalSub.textContent = `${t('levelCompleteSub')} (${t('moves')}: ${state.moves} / ${t('parMoves')}: ${par})`;
    dom.modalStars.classList.remove('hidden');
    dom.modalStars.textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);

    dom.mStatScore.textContent = state.score.toLocaleString();
    dom.mStatBest.textContent = `${stars}/3 ⭐`;
    dom.mStatLines.textContent = state.totalLines;
    dom.mStatLocks.textContent = state.totalLocks;
    dom.mStatEclipse.textContent = state.totalEclipse;
    dom.mStatMaxCombo.textContent = `×${state.maxCombo}`;

    dom.modalNextBtn.classList.toggle('hidden', !hasNext);
    dom.modalOverlay.classList.remove('hidden');
  }

  // ========== MODE STARTERS ==========
  function startEndless() {
    state.mode = 'endless';
    state.levelData = null;
    state.side = 'day';
    state.score = 0;
    state.combo = 0;
    state.comboGrace = 0;
    state.lastMoveCleared = false;
    state.maxCombo = 0;
    FG.audio.setCombo(0);
    state.eclipseCharge = 25;
    state.novaTargeting = false;
    state.moves = 0;
    state.totalLines = 0;
    state.totalLocks = 0;
    state.totalEclipse = 0;
    state.linesSinceLock = 0;
    state.gameOver = false;
    state.levelWon = false;

    state.boards.day = emptyGrid();
    state.boards.night = emptyGrid();

    // Seed 2 starter locks (1 Day, 1 Night) + a welcoming Day partial row so dual-sided play shines immediately!
    state.boards.day[3][1] = 1;
    state.boards.day[3][2] = 2;
    state.boards.day[3][6] = 3;
    state.boards.day[5][4] = 9; // Day lock

    state.boards.night[3][3] = 9; // Night lock behind Day Row 3!
    state.boards.night[5][1] = 1;
    state.boards.night[5][2] = 2;

    try { localStorage.setItem('flipgrid_best_prev', String(state.bestScore)); } catch {}

    dealFairTray();
    FG.audio.setSide('day');
    applyThemeSide();
    showScreen('play');
    dom.toast.classList.add('hidden');
    dom.modalOverlay.classList.add('hidden');
    renderAll();
    evaluateMoveAvailability();
  }

  function startPuzzle(levelId) {
    const lvl = FG.levels.cloneLevel(levelId);
    state.mode = 'puzzle';
    state.levelId = lvl.id;
    state.levelData = lvl;
    state.side = 'day';
    state.score = 0;
    state.combo = 0;
    state.comboGrace = 0;
    state.lastMoveCleared = false;
    state.maxCombo = 0;
    FG.audio.setCombo(0);
    state.eclipseCharge = 0;
    state.novaTargeting = false;
    state.moves = 0;
    state.totalLines = 0;
    state.totalLocks = 0;
    state.totalEclipse = 0;
    state.gameOver = false;
    state.levelWon = false;

    state.boards.day = lvl.day;
    state.boards.night = lvl.night;
    state.tray = lvl.openingTray;
    state.selectedIdx = 0;

    FG.audio.setSide('day');
    applyThemeSide();
    showScreen('play');
    dom.toast.classList.add('hidden');
    dom.modalOverlay.classList.add('hidden');
    renderAll();
    evaluateMoveAvailability();
  }

  // ========== HUD & SCREEN RENDERING ==========
  function updateHUD() {
    dom.sideLabel.textContent = state.side === 'day' ? `☀️ ${t('daySide')}` : `🌙 ${t('nightSide')}`;
    dom.scoreVal.textContent = state.score.toLocaleString();

    if (state.mode === 'puzzle') {
      dom.modePill.textContent = `${t('level')} ${state.levelId} • ${state.levelData.name[FG.i18n.getLang()]}`;
      dom.metric2Label.textContent = t('locksLeft');
      dom.metric2Val.textContent = `🔒 ${totalLocksRemaining()}`;
      dom.metric3Wrap.classList.remove('hidden');
      dom.metric3Label.textContent = t('moves');
      dom.metric3Val.textContent = `${state.moves}/${state.levelData.par}`;
    } else {
      dom.modePill.textContent = `♾️ ${t('playEndless')}`;
      dom.metric2Label.textContent = t('best');
      dom.metric2Val.textContent = state.bestScore.toLocaleString();
      dom.metric3Wrap.classList.remove('hidden');
      dom.metric3Label.textContent = t('locksLeft');
      dom.metric3Val.textContent = `🔒 ${totalLocksRemaining()}`;
    }

    // Combo Streak Banner HUD
    if (state.combo >= 1 && state.comboGrace > 0) {
      dom.comboBanner.classList.remove('is-idle');
      const tier = Math.min(5, state.combo);
      dom.comboBanner.dataset.tier = String(tier);
      const mult = (1 + (state.combo - 1) * 0.5).toFixed(1);
      const tierWord = state.combo >= 6 ? t('comboTier6')
        : state.combo === 5 ? t('comboTier5')
        : state.combo === 4 ? t('comboTier4')
        : state.combo === 3 ? t('comboTier3')
        : state.combo === 2 ? t('comboTier2')
        : '';
      dom.comboCountText.textContent = `🔥 ${t('comboLabel')} ×${state.combo}${tierWord ? ` • ${tierWord}` : ''}`;
      dom.comboMultText.textContent = `×${mult}`;
      dom.comboPips.forEach((pip, i) => {
        pip.classList.toggle('is-lit', i < state.comboGrace);
      });
    } else {
      dom.comboBanner.classList.add('is-idle');
      dom.comboBanner.dataset.tier = '0';
    }

    // Eclipse Meter
    dom.eclipseFill.style.width = `${state.eclipseCharge}%`;
    const ready = state.eclipseCharge >= 100;
    dom.eclipseBtn.disabled = !ready;
    dom.eclipseBtn.classList.toggle('is-ready', ready);
    dom.eclipseBtn.classList.toggle('is-targeting', state.novaTargeting);
    dom.eclipseLabel.textContent = state.novaTargeting
      ? `✕ ${t('cancel')}`
      : ready
        ? `⚡ ${t('eclipseReady')}`
        : `⚡ ${t('eclipseBtn')} (${state.eclipseCharge}%)`;

    // X-Ray toggle state
    dom.xrayBtn.classList.toggle('is-active', state.xrayOn);
    dom.board3d.classList.toggle('xray-on', state.xrayOn);

    // Audio & Lang button states
    dom.sfxBtn.textContent = FG.audio.isSfxOn() ? '🔊' : '🔇';
    dom.sfxBtn.title = FG.audio.isSfxOn() ? t('sfxOn') : t('sfxOff');
    dom.musicBtn.textContent = FG.audio.isMusicOn() ? '🎵' : '🎶';
    dom.musicBtn.classList.toggle('is-active', FG.audio.isMusicOn());
    dom.musicBtn.title = FG.audio.isMusicOn() ? t('musicOn') : t('musicOff');
    dom.langBtn.textContent = FG.i18n.getLang().toUpperCase();
  }

  function renderLevelsGrid() {
    dom.levelsGrid.innerHTML = '';
    const lang = FG.i18n.getLang();
    FG.levels.LEVELS.forEach(lvl => {
      const stars = state.progress[lvl.id] || 0;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `level-card ${stars > 0 ? 'is-cleared' : ''}`;
      card.innerHTML = `
        <div class="level-num">${lvl.id}</div>
        <div class="level-name">${lvl.name[lang]}</div>
        <div class="level-stars">${stars > 0 ? '⭐'.repeat(stars) + '☆'.repeat(3 - stars) : '☆☆☆'}</div>
      `;
      card.addEventListener('click', () => {
        FG.audio.unlock();
        FG.audio.playSelect();
        startPuzzle(lvl.id);
      });
      dom.levelsGrid.appendChild(card);
    });
  }

  function applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
      el.textContent = t(el.dataset.i18n);
    });
    // Menu stats badges
    const totalStars = Object.values(state.progress).reduce((a, b) => a + b, 0);
    dom.menuBestBadge.textContent = `🏆 ${t('best')}: ${state.bestScore.toLocaleString()}`;
    dom.menuStarsBadge.textContent = `⭐ ${totalStars}/${FG.levels.LEVELS.length * 3}`;

    if (state.screen === 'levels') renderLevelsGrid();
    if (state.screen === 'play') {
      updateHUD();
      evaluateMoveAvailability();
    }
  }

  function showScreen(name) {
    state.screen = name;
    dom.screenMenu.classList.toggle('hidden', name !== 'menu');
    dom.screenLevels.classList.toggle('hidden', name !== 'levels');
    dom.screenPlay.classList.toggle('hidden', name !== 'play');

    if (name === 'menu') {
      document.documentElement.classList.remove('theme-night');
      document.documentElement.classList.add('theme-day');
      document.body.classList.remove('theme-night');
      document.body.classList.add('theme-day');
      const meta = document.getElementById('theme-color-meta');
      if (meta) meta.setAttribute('content', '#f7f2e8');
      dom.toast.classList.add('hidden');
      applyTranslations();
    } else if (name === 'levels') {
      document.documentElement.classList.remove('theme-night');
      document.documentElement.classList.add('theme-day');
      document.body.classList.remove('theme-night');
      document.body.classList.add('theme-day');
      const meta = document.getElementById('theme-color-meta');
      if (meta) meta.setAttribute('content', '#f7f2e8');
      dom.toast.classList.add('hidden');
      renderLevelsGrid();
      applyTranslations();
    }
  }

  function renderAll() {
    renderBoards();
    renderTray();
    updateHUD();
  }

  // ========== INIT & EVENTS ==========
  function init() {
    dom = {
      screenMenu: document.getElementById('screen-menu'),
      screenLevels: document.getElementById('screen-levels'),
      screenPlay: document.getElementById('screen-play'),
      levelsGrid: document.getElementById('levels-grid'),
      menuBestBadge: document.getElementById('menu-best-badge'),
      menuStarsBadge: document.getElementById('menu-stars-badge'),
      boardWrap: document.getElementById('board-wrap'),
      board3d: document.getElementById('board-3d'),
      faceDay: document.getElementById('face-day'),
      faceNight: document.getElementById('face-night'),
      tray: document.getElementById('tray'),
      dragGhost: document.getElementById('drag-ghost'),
      toast: document.getElementById('banner-toast'),
      statusBar: document.getElementById('status-bar'),
      statusText: document.getElementById('status-text'),
      sideLabel: document.getElementById('side-label'),
      modePill: document.getElementById('mode-pill'),
      scoreVal: document.getElementById('score-val'),
      metric2Label: document.getElementById('metric2-label'),
      metric2Val: document.getElementById('metric2-val'),
      metric3Wrap: document.getElementById('metric3-wrap'),
      metric3Label: document.getElementById('metric3-label'),
      metric3Val: document.getElementById('metric3-val'),
      flipBtn: document.getElementById('flip-btn'),
      xrayBtn: document.getElementById('xray-btn'),
      eclipseBtn: document.getElementById('eclipse-btn'),
      eclipseFill: document.getElementById('eclipse-fill'),
      eclipseLabel: document.getElementById('eclipse-label'),
      sfxBtn: document.getElementById('sfx-btn'),
      musicBtn: document.getElementById('music-btn'),
      langBtn: document.getElementById('lang-btn'),
      modalOverlay: document.getElementById('modal-overlay'),
      modalRecord: document.getElementById('modal-record'),
      modalTitle: document.getElementById('modal-title'),
      modalSub: document.getElementById('modal-sub'),
      modalStars: document.getElementById('modal-stars'),
      mStatScore: document.getElementById('m-stat-score'),
      mStatBest: document.getElementById('m-stat-best'),
      mStatLines: document.getElementById('m-stat-lines'),
      mStatLocks: document.getElementById('m-stat-locks'),
      mStatEclipse: document.getElementById('m-stat-eclipse'),
      mStatMaxCombo: document.getElementById('m-stat-maxcombo'),
      comboBanner: document.getElementById('combo-banner'),
      comboCountText: document.getElementById('combo-count-text'),
      comboMultText: document.getElementById('combo-mult-text'),
      comboPips: Array.from(document.querySelectorAll('#combo-pips .combo-pip')),
      modalNextBtn: document.getElementById('modal-next-btn')
    };

    FG.vfx.init(document.getElementById('vfx-canvas'));
    buildBoardDOM();

    // Navigation buttons
    document.getElementById('btn-play-endless').addEventListener('click', () => {
      FG.audio.unlock(); FG.audio.playSelect(); startEndless();
    });
    document.getElementById('btn-play-puzzle').addEventListener('click', () => {
      FG.audio.unlock(); FG.audio.playSelect(); showScreen('levels');
    });
    document.getElementById('btn-levels-back').addEventListener('click', () => {
      FG.audio.playSelect(); showScreen('menu');
    });
    document.getElementById('btn-home').addEventListener('click', () => {
      FG.audio.playSelect(); showScreen('menu');
    });
    document.getElementById('btn-restart').addEventListener('click', () => {
      FG.audio.playSelect();
      if (state.mode === 'puzzle') startPuzzle(state.levelId);
      else startEndless();
    });

    // Gameplay actions
    dom.flipBtn.addEventListener('click', flipBoard);
    dom.xrayBtn.addEventListener('click', () => {
      state.xrayOn = !state.xrayOn;
      FG.audio.playSelect();
      updateHUD();
    });
    dom.eclipseBtn.addEventListener('click', () => {
      FG.audio.unlock();
      FG.audio.playSelect();
      toggleNovaTargeting();
    });

    // Top global controls
    dom.sfxBtn.addEventListener('click', () => { FG.audio.toggleSfx(); updateHUD(); });
    dom.musicBtn.addEventListener('click', () => { FG.audio.toggleMusic(); updateHUD(); });
    dom.langBtn.addEventListener('click', () => { FG.i18n.toggleLang(); applyTranslations(); });

    // Modal buttons
    document.getElementById('modal-retry-btn').addEventListener('click', () => {
      FG.audio.playSelect();
      if (state.mode === 'puzzle') startPuzzle(state.levelId);
      else startEndless();
    });
    document.getElementById('modal-menu-btn').addEventListener('click', () => {
      FG.audio.playSelect();
      dom.modalOverlay.classList.add('hidden');
      showScreen('menu');
    });
    dom.modalNextBtn.addEventListener('click', () => {
      FG.audio.playSelect();
      if (state.levelId < FG.levels.LEVELS.length) startPuzzle(state.levelId + 1);
      else showScreen('levels');
    });

    // Pointer drag listeners
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    // Keyboard shortcuts: Space = Flip, Shift = Hold X-Ray, 1/2/3 = Select Piece, R = Restart, E = Eclipse Nova
    window.addEventListener('keydown', (e) => {
      if (state.screen !== 'play') return;
      if (e.code === 'Space') { e.preventDefault(); flipBoard(); }
      else if (e.key === '1' && state.tray[0]) { state.selectedIdx = 0; renderTray(); }
      else if (e.key === '2' && state.tray[1]) { state.selectedIdx = 1; renderTray(); }
      else if (e.key === '3' && state.tray[2]) { state.selectedIdx = 2; renderTray(); }
      else if (e.key === 'e' || e.key === 'E') { if (state.eclipseCharge >= 100) toggleNovaTargeting(); }
      else if (e.key === 'Shift') { state.xrayOn = true; updateHUD(); }
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === 'Shift' && state.screen === 'play') {
        state.xrayOn = false;
        updateHUD();
      }
    });

    applyTranslations();
    showScreen('menu');
    // Sync header audio/music/lang buttons immediately on Menu load
    dom.sfxBtn.textContent = FG.audio.isSfxOn() ? '🔊' : '🔇';
    dom.musicBtn.textContent = FG.audio.isMusicOn() ? '🎵' : '🎶';
    dom.musicBtn.classList.toggle('is-active', FG.audio.isMusicOn());
    dom.langBtn.textContent = FG.i18n.getLang().toUpperCase();
  }

  window.addEventListener('DOMContentLoaded', init);
})();
