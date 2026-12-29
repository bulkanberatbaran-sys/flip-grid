// FLIP GRID — High-Craft Full-Screen Canvas VFX (Shards, Shockwaves, Eclipse Beams, Floating Popups)
(function () {
  window.FlipGrid = window.FlipGrid || {};

  let canvas = null;
  let ctx = null;
  let dpr = 1;
  let particles = [];
  let rings = [];
  let popups = [];
  let running = false;

  function resize() {
    if (!canvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function loop() {
    if (!ctx) return;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    // Shockwave rings
    rings = rings.filter(r => r.life > 0);
    for (const r of rings) {
      r.radius += r.speed;
      r.life -= r.decay;
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.life);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * r.life;
      ctx.shadowColor = r.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles / crystal shards
    particles = particles.filter(p => p.life > 0);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= 0.975;
      p.rot += p.vrot;
      p.life -= p.decay;

      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.7, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.7, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'square') {
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating score / combo popups
    popups = popups.filter(p => p.life > 0);
    for (const p of popups) {
      p.y += p.vy;
      p.vy *= 0.95;
      p.life -= p.decay;
      const scale = p.life > 0.8 ? 1 + (1 - p.life) * 0.6 : 1;

      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life * 1.6);
      ctx.translate(p.x, p.y);
      ctx.scale(scale, scale);
      ctx.font = `800 ${p.size}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }

    if (particles.length || rings.length || popups.length) {
      requestAnimationFrame(loop);
    } else {
      running = false;
    }
  }

  function kick() {
    if (!running) {
      running = true;
      requestAnimationFrame(loop);
    }
  }

  window.FlipGrid.vfx = {
    init(canvasEl) {
      canvas = canvasEl;
      ctx = canvas.getContext('2d');
      resize();
      window.addEventListener('resize', resize);
    },

    burstCell(x, y, colors, count = 10, shape = 'square') {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1.8 + Math.random() * 5.2;
        particles.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 1.2,
          gravity: 0.16,
          size: 3.5 + Math.random() * 5,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 0.28,
          color: colors[Math.floor(Math.random() * colors.length)],
          shape,
          life: 1,
          decay: 0.022 + Math.random() * 0.018
        });
      }
      kick();
    },

    shatterLock(x, y) {
      this.burstCell(x, y, ['#f8fafc', '#fbbf24', '#94a3b8', '#fde68a'], 18, 'diamond');
      this.shockwave(x, y, '#fbbf24', 5.5, 4.5);
    },

    shockwave(x, y, color = '#fbbf24', speed = 6.5, width = 5) {
      rings.push({ x, y, radius: 10, speed, width, color, life: 1, decay: 0.032 });
      kick();
    },

    popup(x, y, text, color = '#fde047', size = 20) {
      popups.push({
        x, y, text, color, size,
        vy: -2.2,
        life: 1.0,
        decay: 0.016
      });
      kick();
    },

    celebrate(x, y) {
      const palette = ['#f97316', '#facc15', '#22d3ee', '#a855f7', '#10b981', '#f43f5e'];
      this.burstCell(x, y, palette, 55, 'diamond');
      this.shockwave(x, y, '#facc15', 8, 6);
      setTimeout(() => this.shockwave(x, y, '#22d3ee', 7, 5), 120);
    }
  };
})();
