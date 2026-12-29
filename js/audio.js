// FLIP GRID — Rich Procedural Web Audio Engine (Multi-Layer Day/Night Music + Escalating Combo SFX)
(function () {
  window.FlipGrid = window.FlipGrid || {};

  let ctx = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;

  let sfxEnabled = true;
  let musicEnabled = true; // Auto-starts seamlessly on first user click/key!
  let musicStarted = false;
  let currentSide = 'day';
  let currentCombo = 0;
  let musicTimer = null;
  let step = 0;

  try {
    const s = localStorage.getItem('flipgrid_sfx');
    if (s !== null) sfxEnabled = s === '1';
    const m = localStorage.getItem('flipgrid_music');
    if (m !== null) musicEnabled = m === '1';
  } catch {}

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();

      masterGain = ctx.createGain();
      masterGain.gain.value = 0.9;
      masterGain.connect(ctx.destination);

      musicGain = ctx.createGain();
      musicGain.gain.value = musicEnabled ? 0.55 : 0.0001;
      musicGain.connect(masterGain);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = sfxEnabled ? 0.95 : 0.0001;
      sfxGain.connect(masterGain);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (musicEnabled && !musicStarted) {
      startMusicLoop();
    }
    return ctx;
  }

  function playOsc(freq, opts = {}) {
    const isMusic = !!opts.isMusic;
    if (isMusic && !musicEnabled) return;
    if (!isMusic && !sfxEnabled) return;

    const c = ensureCtx();
    if (!c) return;

    const now = c.currentTime + (opts.delay || 0);
    const dur = opts.dur || 0.14;
    const vol = opts.vol || 0.18;
    const attack = opts.attack || 0.008;

    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (opts.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), now + dur);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const target = isMusic ? musicGain : sfxGain;
    if (opts.filterFreq) {
      const f = c.createBiquadFilter();
      f.type = opts.filterType || 'lowpass';
      f.frequency.setValueAtTime(opts.filterFreq, now);
      if (opts.filterEnd) {
        f.frequency.exponentialRampToValueAtTime(opts.filterEnd, now + dur);
      }
      osc.connect(f);
      f.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(target);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  function playNoise(opts = {}) {
    const isMusic = !!opts.isMusic;
    if (isMusic && !musicEnabled) return;
    if (!isMusic && !sfxEnabled) return;

    const c = ensureCtx();
    if (!c) return;

    const dur = opts.dur || 0.1;
    const vol = opts.vol || 0.1;
    const delay = opts.delay || 0;
    const now = c.currentTime + delay;

    const bufSize = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * (opts.decay || 0.3)));
    }

    const src = c.createBufferSource();
    src.buffer = buf;

    const filter = c.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(opts.freq || 1800, now);
    filter.Q.setValueAtTime(opts.q || 1.2, now);

    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(isMusic ? musicGain : sfxGain);
    src.start(now);
  }

  // ========== MULTI-LAYER DYNAMIC SOUNDTRACK (112 BPM, 16-STEP GROOVE) ==========
  // Chord progression: Cmaj7 -> Am7 -> Fmaj7 -> G6 (Day) / Cm9 -> Abmaj7 -> Fm7 -> G7sus4 (Night)
  const DAY_CHORDS = [
    [261.63, 329.63, 392.00, 493.88],
    [220.00, 261.63, 329.63, 392.00],
    [174.61, 220.00, 261.63, 329.63],
    [196.00, 246.94, 293.66, 392.00]
  ];
  const NIGHT_CHORDS = [
    [261.63, 311.13, 392.00, 466.16],
    [207.65, 261.63, 311.13, 392.00],
    [174.61, 207.65, 261.63, 311.13],
    [196.00, 261.63, 293.66, 349.23]
  ];

  const DAY_MELODY = [523.25, 0, 659.25, 587.33, 523.25, 0, 392.0, 440.0, 523.25, 0, 659.25, 783.99, 659.25, 587.33, 523.25, 0];
  const NIGHT_MELODY = [392.0, 466.16, 0, 523.25, 466.16, 392.0, 311.13, 0, 349.23, 392.0, 0, 466.16, 523.25, 0, 392.0, 311.13];

  function musicTick() {
    if (!musicEnabled || !ctx || ctx.state !== 'running') return;

    const isDay = currentSide === 'day';
    const bar = Math.floor(step / 16) % 4;
    const beat16 = step % 16;
    const chords = isDay ? DAY_CHORDS : NIGHT_CHORDS;
    const chord = chords[bar];

    // 1. Warm Chord Pad on beat 1 (step 0) and gentle pulse on beat 3 (step 8)
    if (beat16 === 0 || beat16 === 8) {
      const vol = beat16 === 0 ? 0.085 : 0.048;
      chord.forEach((f, idx) => {
        playOsc(f, {
          isMusic: true,
          type: isDay ? 'triangle' : 'sine',
          dur: beat16 === 0 ? 1.05 : 0.72,
          vol,
          attack: isDay ? 0.025 : 0.06,
          delay: idx * 0.015,
          filterFreq: isDay ? 1700 : 950
        });
      });
    }

    // 2. Deep Groove Bassline on steps 0, 6, 10, 14
    if (beat16 === 0 || beat16 === 6 || beat16 === 10 || beat16 === 14) {
      const bassRoot = chord[0] * 0.5;
      const bassNote = beat16 === 10 ? bassRoot * 1.5 : bassRoot;
      playOsc(bassNote, {
        isMusic: true,
        type: isDay ? 'triangle' : 'sine',
        dur: 0.36,
        vol: isDay ? 0.16 : 0.21,
        attack: 0.01,
        filterFreq: isDay ? 420 : 320
      });
    }

    // 3. Soft Percussive Pulse (Warm Kick on 0 & 8, Crisp Shaker/Hi-hat on off-beats)
    if (beat16 === 0 || beat16 === 8) {
      playOsc(isDay ? 118 : 96, {
        isMusic: true,
        type: 'sine',
        endFreq: 42,
        dur: 0.14,
        vol: 0.17,
        attack: 0.004
      });
    }
    if (beat16 % 4 === 2) {
      playNoise({
        isMusic: true,
        dur: 0.045,
        vol: isDay ? 0.04 : 0.032,
        freq: isDay ? 5200 : 3600,
        filterType: 'highpass'
      });
    }
    if (beat16 === 4 || beat16 === 12) {
      // Soft lo-fi rim/clap pulse
      playNoise({
        isMusic: true,
        dur: 0.06,
        vol: 0.045,
        freq: isDay ? 1900 : 1200,
        q: 2.2
      });
    }

    // 4. Melodic Pluck (Day Marimba / Night Bell Arp)
    const mel = (isDay ? DAY_MELODY : NIGHT_MELODY)[beat16];
    if (mel > 0) {
      playOsc(mel, {
        isMusic: true,
        type: isDay ? 'triangle' : 'sine',
        dur: isDay ? 0.28 : 0.42,
        vol: isDay ? 0.095 : 0.09,
        attack: 0.008,
        filterFreq: isDay ? 2400 : 1600
      });
      // Combo Hype Layer! When combo >= 2, add sparkling octave shimmer!
      if (currentCombo >= 2) {
        playOsc(mel * 2, {
          isMusic: true,
          type: 'sine',
          dur: 0.22,
          vol: Math.min(0.085, 0.03 + currentCombo * 0.012),
          delay: 0.03,
          filterFreq: 3200
        });
      }
    }

    step++;
  }

  function startMusicLoop() {
    if (musicTimer) clearInterval(musicTimer);
    musicStarted = true;
    // 112 BPM 16th-note step = ~134ms; use 8th-note groove = 268ms for lush relaxed pace
    musicTick();
    musicTimer = setInterval(musicTick, 265);
  }

  function stopMusicLoop() {
    musicStarted = false;
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  // Auto-unlock audio & start music on very first user gesture anywhere on page
  function bindFirstGesture() {
    const wake = () => {
      ensureCtx();
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('keydown', wake, { passive: true });
  }
  bindFirstGesture();

  // Musical pentatonic pitch ladder for escalating consecutive combos!
  const COMBO_SCALE = [
    261.63, // C4 (x1)
    293.66, // D4 (x2)
    329.63, // E4 (x3)
    392.00, // G4 (x4)
    440.00, // A4 (x5)
    523.25, // C5 (x6)
    587.33, // D5 (x7)
    659.25, // E5 (x8)
    783.99  // G5 (x9+)
  ];

  window.FlipGrid.audio = {
    unlock: ensureCtx,
    isSfxOn: () => sfxEnabled,
    isMusicOn: () => musicEnabled,
    setSide: (side) => { currentSide = side; },
    setCombo: (combo) => { currentCombo = combo || 0; },

    toggleSfx: () => {
      sfxEnabled = !sfxEnabled;
      try { localStorage.setItem('flipgrid_sfx', sfxEnabled ? '1' : '0'); } catch {}
      const c = ensureCtx();
      if (c && sfxGain) sfxGain.gain.setValueAtTime(sfxEnabled ? 0.95 : 0.0001, c.currentTime);
      if (sfxEnabled) playOsc(587.33, { type: 'triangle', dur: 0.1, vol: 0.22 });
      return sfxEnabled;
    },

    toggleMusic: () => {
      musicEnabled = !musicEnabled;
      try { localStorage.setItem('flipgrid_music', musicEnabled ? '1' : '0'); } catch {}
      const c = ensureCtx();
      if (c && musicGain) musicGain.gain.setValueAtTime(musicEnabled ? 0.55 : 0.0001, c.currentTime);
      if (musicEnabled) {
        if (!musicStarted) startMusicLoop();
      } else {
        stopMusicLoop();
      }
      return musicEnabled;
    },

    playSelect: () => {
      playOsc(currentSide === 'day' ? 580 : 460, { type: 'sine', endFreq: 720, dur: 0.065, vol: 0.16 });
    },

    playPlace: (side) => {
      if (side === 'day') {
        // Punchy warm wooden marimba + crisp pop
        playOsc(210, { type: 'triangle', endFreq: 115, dur: 0.09, vol: 0.28 });
        playOsc(520, { type: 'sine', endFreq: 680, dur: 0.07, vol: 0.18 });
      } else {
        // Glossy crystal tap + deep obsidian thump
        playOsc(180, { type: 'sine', endFreq: 92, dur: 0.11, vol: 0.28 });
        playOsc(760, { type: 'triangle', endFreq: 980, dur: 0.075, vol: 0.17 });
      }
    },

    playInvalid: () => {
      playOsc(165, { type: 'sawtooth', endFreq: 115, dur: 0.11, vol: 0.16, filterFreq: 520 });
    },

    playFlip: (toSide) => {
      playNoise({ dur: 0.18, vol: 0.12, freq: toSide === 'night' ? 950 : 1900, q: 1.5 });
      if (toSide === 'night') {
        playOsc(493.88, { type: 'sine', endFreq: 261.63, dur: 0.22, vol: 0.2 });
        playOsc(392.0, { type: 'triangle', dur: 0.18, delay: 0.06, vol: 0.12 });
      } else {
        playOsc(261.63, { type: 'sine', endFreq: 523.25, dur: 0.22, vol: 0.2 });
        playOsc(659.25, { type: 'triangle', dur: 0.18, delay: 0.06, vol: 0.12 });
      }
    },

    // Escalating Block-Blast style combo fanfare!
    playClear: (combo = 1, isEclipse = false, lineCount = 1) => {
      const idx = Math.min(COMBO_SCALE.length - 1, Math.max(0, combo - 1));
      const root = COMBO_SCALE[idx];

      // Bass punch
      playOsc(130, { type: 'sine', endFreq: 55, dur: 0.18, vol: 0.26 });

      // Rising harmonic chord notes (more notes as combo or lines increase!)
      const intervals = isEclipse
        ? [1, 1.25, 1.5, 2, 2.5, 3]
        : combo >= 4 || lineCount >= 2
          ? [1, 1.25, 1.5, 2, 2.5]
          : [1, 1.25, 1.5, 2];

      intervals.forEach((mult, i) => {
        playOsc(root * mult, {
          type: i % 2 === 0 ? 'triangle' : 'sine',
          dur: isEclipse ? 0.34 : 0.24,
          delay: i * 0.045,
          vol: Math.min(0.26, 0.17 + combo * 0.014)
        });
      });

      // High sparkle shimmer on Combo x3+
      if (combo >= 3 || isEclipse) {
        playNoise({ dur: 0.16, vol: 0.09, freq: 4200, filterType: 'highpass', delay: 0.05 });
      }
    },

    playLockBreak: () => {
      playNoise({ dur: 0.18, vol: 0.19, freq: 2900, q: 1.8 });
      playOsc(1046.5, { type: 'triangle', endFreq: 1567.98, dur: 0.14, vol: 0.2 });
      playOsc(1318.5, { type: 'sine', dur: 0.2, delay: 0.05, vol: 0.16 });
    },

    playNova: () => {
      playNoise({ dur: 0.34, vol: 0.24, freq: 850, q: 0.9 });
      playOsc(210, { type: 'sawtooth', endFreq: 48, dur: 0.42, vol: 0.24, filterFreq: 720 });
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        playOsc(f, { type: 'triangle', dur: 0.32, delay: 0.04 + i * 0.04, vol: 0.2 });
      });
    },

    playComboDrop: () => {
      playOsc(240, { type: 'sine', endFreq: 170, dur: 0.15, vol: 0.11 });
    },

    playWin: () => {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
        playOsc(f, { type: 'triangle', dur: 0.34, delay: i * 0.07, vol: 0.22 });
      });
    },

    playGameOver: () => {
      [392.0, 349.23, 311.13, 261.63, 196.0].forEach((f, i) => {
        playOsc(f, { type: 'triangle', dur: 0.3, delay: i * 0.11, vol: 0.2 });
      });
    }
  };
})();
