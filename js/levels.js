// FLIP GRID — Polyomino Shapes & 12 Handcrafted Dual-Sided 8x8 Puzzle Stages
(function () {
  window.FlipGrid = window.FlipGrid || {};

  // 18 well-balanced Block Blast style shapes with color indices (1..4)
  const SHAPES = [
    { id: 'dot',    cells: [[0,0]], weight: 4 },
    { id: 'h2',     cells: [[0,0],[0,1]], weight: 8 },
    { id: 'v2',     cells: [[0,0],[1,0]], weight: 8 },
    { id: 'h3',     cells: [[0,0],[0,1],[0,2]], weight: 10 },
    { id: 'v3',     cells: [[0,0],[1,0],[2,0]], weight: 10 },
    { id: 'h4',     cells: [[0,0],[0,1],[0,2],[0,3]], weight: 7 },
    { id: 'v4',     cells: [[0,0],[1,0],[2,0],[3,0]], weight: 7 },
    { id: 'sq2',    cells: [[0,0],[0,1],[1,0],[1,1]], weight: 10 },
    { id: 'sq3',    cells: [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2],[2,0],[2,1],[2,2]], weight: 3 },
    { id: 'l2a',    cells: [[0,0],[1,0],[1,1]], weight: 9 },
    { id: 'l2b',    cells: [[0,1],[1,0],[1,1]], weight: 9 },
    { id: 'l2c',    cells: [[0,0],[0,1],[1,0]], weight: 9 },
    { id: 'l2d',    cells: [[0,0],[0,1],[1,1]], weight: 9 },
    { id: 'l3a',    cells: [[0,0],[1,0],[2,0],[2,1]], weight: 6 },
    { id: 'l3b',    cells: [[0,0],[0,1],[0,2],[1,0]], weight: 6 },
    { id: 't1',     cells: [[0,0],[0,1],[0,2],[1,1]], weight: 7 },
    { id: 't2',     cells: [[0,1],[1,0],[1,1],[1,2]], weight: 7 },
    { id: 'z1',     cells: [[0,0],[0,1],[1,1],[1,2]], weight: 5 }
  ];

  const SHAPE_MAP = {};
  SHAPES.forEach(s => { SHAPE_MAP[s.id] = s; });

  function makePiece(shapeId, color) {
    const s = SHAPE_MAP[shapeId] || SHAPES[0];
    return {
      id: s.id,
      cells: s.cells.map(([r, c]) => [r, c]),
      color: color || (1 + Math.floor(Math.random() * 4))
    };
  }

  // Helper to parse compact 8-line string maps into 8x8 number arrays
  // '.' = empty (0), '1'..'4' = colored block, 'L' = lock stone (9)
  function parseGrid(rows) {
    return rows.map(row =>
      row.split('').map(ch => {
        if (ch === 'L') return 9;
        if (ch >= '1' && ch <= '4') return Number(ch);
        return 0;
      })
    );
  }

  // NOTE: Physical mirror horizontally -> Day(r, c) aligns with Night(r, 7 - c)!
  // Clearing Row r on one side shatters ALL locks in Row r on the opposite side.
  // Clearing Col c on one side shatters ALL locks in Col (7 - c) on the opposite side.
  const LEVELS = [
    {
      id: 1,
      par: 1,
      name: { tr: 'İlk Işık', en: 'First Light' },
      tip: {
        tr: 'Gündüzde 4. satırı tamamla — ışık karşıya geçip Gece kilitlerini kırar!',
        en: 'Complete Row 4 on Day — light pierces through to shatter Night locks!'
      },
      day: parseGrid([
        '........',
        '........',
        '..1..2..',
        '12...341',
        '..2..1..',
        '........',
        '........',
        '........'
      ]),
      night: parseGrid([
        '........',
        '........',
        '........',
        '.1.LL.2.',
        '........',
        '........',
        '........',
        '........'
      ]),
      openingTray: [makePiece('h3', 1), makePiece('sq2', 2), makePiece('h2', 3)]
    },
    {
      id: 2,
      par: 2,
      name: { tr: 'İki Yüz', en: 'Two Faces' },
      tip: {
        tr: 'Önce Gündüzde 3. satırı patlat, sonra ÇEVİR (Space) ve Gecede 6. satırı kapat!',
        en: 'Clear Row 3 on Day, then FLIP (Space) and complete Row 6 on Night!'
      },
      day: parseGrid([
        '........',
        '........',
        '123..412',
        '........',
        '........',
        '..L..L..',
        '........',
        '........'
      ]),
      night: parseGrid([
        '........',
        '........',
        '..L..L..',
        '........',
        '........',
        '23...142',
        '........',
        '........'
      ]),
      openingTray: [makePiece('h2', 1), makePiece('h3', 3), makePiece('l2a', 2)]
    },
    {
      id: 3,
      par: 2,
      name: { tr: 'Ayna Sütunu', en: 'Mirror Column' },
      tip: {
        tr: 'Dikey sütunlar ayna gibi yansır! Gündüz 3. sütunu patlat → Gece 6. sütun kırılır.',
        en: 'Columns mirror across the slab! Clearing Col 3 on Day shatters Col 6 on Night.'
      },
      day: parseGrid([
        '..1.....',
        '..2.....',
        '........',
        '........',
        '.....L..',
        '..4.....',
        '..1.....',
        '..3.....'
      ]),
      night: parseGrid([
        '.....L..',
        '........',
        '........',
        '........',
        '1234..12',
        '.....L..',
        '........',
        '........'
      ]),
      openingTray: [makePiece('v3', 2), makePiece('h2', 4), makePiece('dot', 1)]
    },
    {
      id: 4,
      par: 1,
      name: { tr: 'Artı Tutulma', en: 'Cross Eclipse' },
      tip: {
        tr: 'Tek hamlede kesişim noktasına koyup hem satır hem sütun kapat — 4 kilidi birden parçala!',
        en: 'Drop on the intersection to clear Row + Column at once — shatter 4 locks!'
      },
      day: parseGrid([
        '....1...',
        '....2...',
        '....3...',
        '1234.123',
        '....1...',
        '....2...',
        '....3...',
        '....4...'
      ]),
      night: parseGrid([
        '...L....',
        '........',
        '........',
        '.L.2..L.',
        '........',
        '...L....',
        '........',
        '........'
      ]),
      openingTray: [makePiece('dot', 2), makePiece('h3', 1), makePiece('v2', 3)]
    },
    {
      id: 5,
      par: 3,
      name: { tr: 'Kilitli Kapı', en: 'Locked Gate' },
      tip: {
        tr: 'Gündüzdeki 5. sütun kilitli! Önce GECEYE ÇEVİR, 4. satırı patlatıp kilidi kır, sonra Gündüze dön!',
        en: 'Day Col 5 is locked! FLIP to Night first, clear Row 4 to unlock Day, then return!'
      },
      day: parseGrid([
        '....1...',
        '....2...',
        '........',
        '....L...',
        '........',
        '....3...',
        '....4...',
        '....1...'
      ]),
      night: parseGrid([
        '...L....',
        '........',
        '........',
        '341..231',
        '........',
        '...L....',
        '........',
        '........'
      ]),
      openingTray: [makePiece('h2', 3), makePiece('v3', 1), makePiece('h2', 2)]
    },
    {
      id: 6,
      par: 3,
      name: { tr: 'Çift Kule', en: 'Twin Towers' },
      tip: {
        tr: 'Gündüzdeki iki sütunu tamamlayarak Gecedeki ikiz kilit kulelerini yık!',
        en: 'Complete both outer columns on Day to collapse the twin lock towers on Night!'
      },
      day: parseGrid([
        '.1....2.',
        '.2....3.',
        '......4.',
        '........',
        '.3....1.',
        '.4....2.',
        '.1....3.',
        '.2..L.4.'
      ]),
      night: parseGrid([
        '.L....L.',
        '........',
        '.L....L.',
        '........',
        '........',
        '........',
        '........',
        '123..412'
      ]),
      openingTray: [makePiece('v2', 1), makePiece('dot', 2), makePiece('h2', 4)]
    },
    {
      id: 7,
      par: 4,
      name: { tr: 'Çapraz Yankı', en: 'Diagonal Echo' },
      tip: {
        tr: 'İki yüz arasında sırayla satır ve sütun temizleyerek 4 kilidi zincirle!',
        en: 'Alternate rows and columns across both sides to chain all 4 locks!'
      },
      day: parseGrid([
        '........',
        '1234..12',
        '........',
        '..L.....',
        '........',
        '.....L..',
        '34..1234',
        '........'
      ]),
      night: parseGrid([
        '.....1..',
        '..L.....',
        '.....2..',
        '123..412',
        '.....3..',
        '412..341',
        '.....4..',
        '.....L..'
      ]),
      openingTray: [makePiece('h2', 1), makePiece('h2', 2), makePiece('h2', 3)]
    },
    {
      id: 8,
      par: 4,
      name: { tr: 'Gölge Çerçeve', en: 'Shadow Frame' },
      tip: {
        tr: 'Tahtanın en üst ve en alt kenarlarını kullanarak iki yüzdeki çerçeve kilitlerini kır.',
        en: 'Use top and bottom edges to shatter frame locks on both sides.'
      },
      day: parseGrid([
        '123...12',
        '........',
        '.L....L.',
        '........',
        '........',
        '........',
        '........',
        '43...214'
      ]),
      night: parseGrid([
        '.L....L.',
        '........',
        '21..3412',
        '........',
        '........',
        '........',
        '........',
        '..L..L..'
      ]),
      openingTray: [makePiece('h3', 1), makePiece('h3', 2), makePiece('h2', 4)]
    },
    {
      id: 9,
      par: 5,
      name: { tr: 'Ayna Labirenti', en: 'Mirror Maze' },
      tip: {
        tr: 'Doğru sırayla yüz değiştir: Gecedeki yatay hat Gündüz sütununu özgür bırakır!',
        en: 'Flip in the right order: clearing Night unlocks the vertical path on Day!'
      },
      day: parseGrid([
        '...1....',
        '...2....',
        '...L....',
        '...3....',
        '...4....',
        '12...341',
        '...1....',
        '...2....'
      ]),
      night: parseGrid([
        '....L...',
        '........',
        '123..412',
        '....L...',
        '........',
        '.L....L.',
        '........',
        '....L...'
      ]),
      openingTray: [makePiece('h2', 3), makePiece('h3', 1), makePiece('dot', 2)]
    },
    {
      id: 10,
      par: 5,
      name: { tr: 'Altın Kesişim', en: 'Golden Nexus' },
      tip: {
        tr: 'Yüksek yoğunluklu Tutulma tahtası! 2×2 ve L parçalarıyla iki yüzü birden aç.',
        en: 'High-density Eclipse board! Use 2x2 and L pieces to open both sides.'
      },
      day: parseGrid([
        '........',
        '123..412',
        '....1...',
        '..L.2.L.',
        '....3...',
        '341..234',
        '....4...',
        '....1...'
      ]),
      night: parseGrid([
        '...L....',
        '.L....L.',
        '........',
        '12...341',
        '........',
        '..L..L..',
        '........',
        '...L....'
      ]),
      openingTray: [makePiece('h2', 1), makePiece('h2', 2), makePiece('h3', 4)]
    },
    {
      id: 11,
      par: 6,
      name: { tr: 'Güneş ve Ay', en: 'Sun & Moon' },
      tip: {
        tr: 'Simetrik kilitleri kırmak için hem yatay hem dikey kombinasyonlar kur.',
        en: 'Combine horizontal and vertical clears to break the symmetric lock ring.'
      },
      day: parseGrid([
        '..1..2..',
        '12...341',
        '..3..4..',
        '..L..L..',
        '..1..2..',
        '..2..3..',
        '43...124',
        '..4..1..'
      ]),
      night: parseGrid([
        '..L..L..',
        '..L..L..',
        '........',
        '123..412',
        '........',
        '........',
        '..L..L..',
        '........'
      ]),
      openingTray: [makePiece('h3', 1), makePiece('h3', 2), makePiece('h2', 3)]
    },
    {
      id: 12,
      par: 7,
      name: { tr: 'Büyük Tutulma', en: 'Grand Eclipse' },
      tip: {
        tr: 'Final testi! İki yüzdeki 8 kilidi kırmak için tüm Flip Grid ustalığını kullan.',
        en: 'Final test! Use full Flip Grid mastery to shatter all 8 interwoven locks.'
      },
      day: parseGrid([
        '12...341',
        '.L....L.',
        '...1....',
        '...2....',
        '34.L.123',
        '...3....',
        '.L....L.',
        '21...432'
      ]),
      night: parseGrid([
        '.L....L.',
        '123..412',
        '....L...',
        '........',
        '23...142',
        '....L...',
        '432..143',
        '.L....L.'
      ]),
      openingTray: [makePiece('h3', 1), makePiece('h2', 2), makePiece('h3', 3)]
    }
  ];

  window.FlipGrid.levels = {
    SHAPES,
    SHAPE_MAP,
    makePiece,
    LEVELS,
    cloneLevel(levelId) {
      const lvl = LEVELS.find(l => l.id === levelId) || LEVELS[0];
      return {
        ...lvl,
        day: lvl.day.map(r => [...r]),
        night: lvl.night.map(r => [...r]),
        openingTray: lvl.openingTray.map(p => ({
          id: p.id,
          cells: p.cells.map(([r, c]) => [r, c]),
          color: p.color
        }))
      };
    }
  };
})();
