const TAU = Math.PI * 2;

// Cipher's presence: a liquid core suspended in cold water, held in glass.
// Not a face. A volume of moving water with a light in it.
//
// Every state drives the same physics with different constants:
//   currents  — angular speed of the interior swirl
//   surge     — amplitude of the radial tide
//   breath    — idle pulse rate
//   glow      — how far the light reaches
//   mouth     — the liquid expression: 0 closed, 1 fully open
//   clarity   — interior definition (higher = more caustic structure)

export const STATES = {
  idle:       { currents: 0.10, surge: 0.030, breath: 0.42, glow: 0.55, mouth: 0.00, clarity: 0.55, hue: 194, ring: 0.00 },
  listening:  { currents: 0.26, surge: 0.070, breath: 1.05, glow: 0.95, mouth: 0.00, clarity: 0.78, hue: 189, ring: 1.00 },
  thinking:   { currents: 0.46, surge: 0.055, breath: 0.72, glow: 0.80, mouth: 0.00, clarity: 0.72, hue: 272, ring: 0.45 },
  speaking:   { currents: 0.34, surge: 0.085, breath: 1.35, glow: 1.00, mouth: 0.00, clarity: 0.85, hue: 186, ring: 0.30 },
  working:    { currents: 0.30, surge: 0.060, breath: 0.60, glow: 0.78, mouth: 0.00, clarity: 0.68, hue: 258, ring: 0.85 },
  concerned:  { currents: 0.14, surge: 0.045, breath: 0.34, glow: 0.48, mouth: 0.00, clarity: 0.50, hue: 26,  ring: 0.00 },
  curious:    { currents: 0.22, surge: 0.055, breath: 0.80, glow: 0.72, mouth: 0.00, clarity: 0.66, hue: 176, ring: 0.20 },
  amused:     { currents: 0.24, surge: 0.065, breath: 0.95, glow: 0.80, mouth: 0.00, clarity: 0.72, hue: 172, ring: 0.10 },
  observant:  { currents: 0.16, surge: 0.042, breath: 0.55, glow: 0.66, mouth: 0.00, clarity: 0.62, hue: 152, ring: 0.00 },
  sleeping:   { currents: 0.035, surge: 0.018, breath: 0.20, glow: 0.30, mouth: 0.00, clarity: 0.34, hue: 205, ring: 0.00 },
  thinking2:  { currents: 0.46, surge: 0.055, breath: 0.72, glow: 0.80, mouth: 0.00, clarity: 0.72, hue: 272, ring: 0.45 },
};

export function stateFor(name) {
  return STATES[name] || STATES.idle;
}

export function createOrb(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, devicePixelRatio || 1);
  let size = 0;
  let raf = 0;
  let state = 'idle';
  let p = stateFor('idle');
  let target = p;
  let voice = 0;
  let voiceTarget = 0;
  let pulse = 0;
  let pulseAt = 0;
  let reduced = false;
  let time = 0;
  // The cadence: how hard the model is working RIGHT NOW. It is driven from
  // the measured arrival rate of the draft, so the orb breathes at the
  // machine's real rhythm instead of at an arbitrary animation speed.
  let cadence = 0;
  let frozenAt = null;
  let cadenceTarget = 0;

  const motes = [];
  for (let i = 0; i < 34; i++) {
    motes.push({
      a: Math.random() * TAU,
      r: 0.18 + Math.random() * 0.72,
      z: 0.25 + Math.random() * 0.75,
      drift: (Math.random() - 0.5) * 0.0016,
      rise: 0.00006 + Math.random() * 0.00022,
      size: 0.6 + Math.random() * 1.9,
    });
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    size = Math.max(120, Math.min(rect.width, rect.height));
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const rgba = (h, s, l, a) => `hsla(${h}, ${s}%, ${l}%, ${a})`;

  // The liquid body: layered domain-warped currents, drawn as translucent
  // ribbons inside a circular clip. It reads as suspended water, not a face.
  function drawCore(cx, cy, R, t) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.clip();

    const g = ctx.createRadialGradient(cx - R * 0.22, cy - R * 0.28, R * 0.05, cx, cy, R * 1.12);
    g.addColorStop(0, rgba(p.hue, 62, 30 + p.glow * 12, 0.95));
    g.addColorStop(0.42, rgba(p.hue + 8, 58, 15 + p.glow * 6, 0.92));
    g.addColorStop(0.78, rgba(p.hue + 16, 52, 8, 0.94));
    g.addColorStop(1, rgba(212, 58, 6, 0.96));
    ctx.fillStyle = g;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    const bands = 9;
    for (let i = 0; i < bands; i++) {
      const f = i / (bands - 1);
      const yBase = cy - R + f * 2 * R;
      const norm = (yBase - cy) / R;
      const amp = R * (0.05 + p.surge * (1.4 - Math.abs(norm) * 0.7));
      const swirl = t * 0.00042 * p.currents * (i % 2 === 0 ? 1 : -1);
      const alpha = (0.05 + p.clarity * 0.14) * (1 - Math.abs(norm) * 0.55);
      ctx.beginPath();
      for (let s = 0; s <= 48; s++) {
        const u = s / 48;
        const x = cx - R + u * 2 * R;
        const wave =
          Math.sin(u * 5.1 + swirl * 6 + i * 0.9) * amp +
          Math.sin(u * 11.3 - swirl * 3.4 + i * 1.7) * amp * 0.42;
        const y = yBase + wave + Math.sin(swirl * 2 + i) * R * 0.02;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const lg = ctx.createLinearGradient(cx - R, 0, cx + R, 0);
      lg.addColorStop(0, rgba(p.hue - 6, 70, 62, alpha * 0.25));
      lg.addColorStop(0.5, rgba(p.hue + 6, 78, 74, alpha));
      lg.addColorStop(1, rgba(p.hue + 14, 66, 58, alpha * 0.2));
      ctx.strokeStyle = lg;
      ctx.lineWidth = 1 + p.clarity * 1.4;
      ctx.stroke();
    }

    // Caustic highlights — the light bending through the surface.
    const caustics = 3;
    for (let i = 0; i < caustics; i++) {
      const ph = t * 0.00035 * p.currents * (i + 1) + i * 2.1;
      const ox = cx + Math.cos(ph) * R * 0.3;
      const oy = cy + Math.sin(ph * 1.3) * R * 0.26;
      const rr = R * (0.24 + i * 0.1);
      const cg = ctx.createRadialGradient(ox, oy, 0, ox, oy, rr);
      cg.addColorStop(0, rgba(p.hue + 10, 90, 82, 0.16 * p.clarity + 0.04));
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(ox, oy, rr, 0, TAU);
      ctx.fill();
    }

    // Glacial motes drifting up inside the volume.
    for (const m of motes) {
      m.a += m.drift * (0.4 + p.currents * 2.2);
      m.r -= m.rise * (0.4 + p.currents * 2);
      if (m.r < 0.12) {
        m.r = 0.86;
        m.a = Math.random() * TAU;
      }
      const x = cx + Math.cos(m.a) * m.r * R;
      const y = cy - m.r * R * 0.92;
      const depth = 0.25 + m.z * 0.75;
      ctx.fillStyle = rgba(p.hue + 12, 84, 88, 0.42 * depth * (0.4 + p.clarity));
      ctx.beginPath();
      ctx.arc(x, y, m.size * m.z, 0, TAU);
      ctx.fill();
    }

    ctx.restore();
  }

  // The liquid mouth: a horizontal tension band that opens, ripples and
  // reshapes. It is water under pressure, not lips.
  function drawMouth(cx, cy, R, t) {
    const open = p.mouth * (0.35 + voice * 0.65);
    const w = R * (0.44 + p.mouth * 0.14);
    const y = cy + R * 0.30;
    const thick = R * (0.012 + open * 0.085);
    const ripple = Math.sin(t * 0.006) * 0.5 + 0.5;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    const band = ctx.createLinearGradient(cx - w, 0, cx + w, 0);
    band.addColorStop(0, rgba(p.hue + 8, 80, 70, 0));
    band.addColorStop(0.2, rgba(p.hue + 4, 92, 82, 0.5 + open * 0.4));
    band.addColorStop(0.5, rgba(p.hue - 4, 96, 92, 0.75 + open * 0.25));
    band.addColorStop(0.8, rgba(p.hue + 4, 92, 82, 0.5 + open * 0.4));
    band.addColorStop(1, rgba(p.hue + 8, 80, 70, 0));
    ctx.fillStyle = band;

    ctx.beginPath();
    const steps = 56;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = cx - w + u * 2 * w;
      const env = Math.sin(u * Math.PI);
      const wob =
        Math.sin(u * 13.0 + t * 0.0045 * (0.4 + p.currents * 3)) * 0.5 +
        Math.sin(u * 27.0 - t * 0.0031 * (0.4 + p.currents * 3)) * 0.28;
      const yOff = wob * thick * (0.5 + open) * env;
      const yTop = y - thick * 0.5 * env - yOff * 0.5;
      if (i === 0) ctx.moveTo(x, yTop);
      else ctx.lineTo(x, yTop);
    }
    for (let i = steps; i >= 0; i--) {
      const u = i / steps;
      const x = cx - w + u * 2 * w;
      const env = Math.sin(u * Math.PI);
      const wob =
        Math.sin(u * 13.0 + t * 0.0045 * (0.4 + p.currents * 3)) * 0.5 +
        Math.sin(u * 27.0 - t * 0.0031 * (0.4 + p.currents * 3)) * 0.28;
      const yOff = wob * thick * (0.5 + open) * env;
      ctx.lineTo(x, y + thick * 0.5 * env + yOff * 0.5);
    }
    ctx.closePath();
    ctx.fill();

    // The waterline itself — a bright filament where the surface is torn.
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = cx - w + u * 2 * w;
      const env = Math.sin(u * Math.PI);
      const wob =
        Math.sin(u * 13.0 + t * 0.0045 * (0.4 + p.currents * 3)) * 0.5 +
        Math.sin(u * 27.0 - t * 0.0031 * (0.4 + p.currants * 3)) * 0.28;
      const yOff = wob * thick * (0.5 + open) * env;
      const yy = y - thick * 0.5 * env - yOff * 0.5;
      if (i === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.strokeStyle = rgba(p.hue - 6, 100, 92, 0.35 + open * 0.45 + ripple * 0.1);
    ctx.lineWidth = 0.8 + open * 1.2;
    ctx.stroke();
    ctx.restore();
  }

  // Outer shell: glass rim, internal reflection, and the halo the light casts
  // into the surrounding water.
  function drawShell(cx, cy, R, t) {
    // The breath rate follows the model's real cadence while a turn is
    // streaming, so the presence looks like work rather than an animation.
    const rate = p.breath * (1 + cadence * 1.7);
    const breath = 1 + Math.sin(t * 0.001 * rate * Math.PI * 2) * (0.012 + p.surge * 0.16 + cadence * 0.05);
    const r = R * breath;

    const halo = ctx.createRadialGradient(cx, cy, r * 0.82, cx, cy, r * (1.55 + p.glow * 0.65));
    halo.addColorStop(0, rgba(p.hue, 80, 55, 0.24 * p.glow * (1 + cadence * 0.5)));
    halo.addColorStop(0.4, rgba(p.hue + 10, 70, 40, 0.09 * p.glow * (1 + cadence * 0.4)));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, r * (1.55 + p.glow * 0.65), 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.clip();

    const glass = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.38, r * 0.04, cx, cy, r * 1.06);
    glass.addColorStop(0, 'rgba(226, 248, 255, 0.16)');
    glass.addColorStop(0.35, 'rgba(150, 205, 230, 0.05)');
    glass.addColorStop(1, 'rgba(10, 40, 60, 0.16)');
    ctx.fillStyle = glass;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    // A slow specular arc travelling the rim.
    const sa = t * 0.00022;
    const sg = ctx.createRadialGradient(
      cx + Math.cos(sa) * r * 0.72, cy + Math.sin(sa) * r * 0.72, 0,
      cx, cy, r,
    );
    sg.addColorStop(0, 'rgba(235, 252, 255, 0.20)');
    sg.addColorStop(0.42, 'rgba(235, 252, 255, 0.03)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.strokeStyle = rgba(p.hue + 6, 80, 76, 0.30 + p.glow * 0.22);
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.985, 0, TAU);
    ctx.strokeStyle = 'rgba(210, 240, 252, 0.10)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // Sonar-like response: expanding rings when listening, current-arcs when
  // working. Purposeful, never a generic spinner.
  function drawRings(cx, cy, R, t) {
    if (p.ring <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    if (p.ring > 0.6) {
      for (let i = 0; i < 3; i++) {
        const ph = ((t * 0.00042 + i / 3) % 1);
        const rr = R * (0.98 + ph * 0.42);
        const a = (1 - ph) * 0.30 * p.ring;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, TAU);
        ctx.strokeStyle = rgba(p.hue + 4, 84, 78, a);
        ctx.lineWidth = 1.4 * (1 - ph) + 0.3;
        ctx.stroke();
      }
    } else {
      const sweep = (t * 0.0009) % 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.12, sweep * TAU, sweep * TAU + Math.PI * 0.85);
      ctx.strokeStyle = rgba(p.hue + 4, 84, 78, 0.30 * p.ring);
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.17, sweep * TAU + Math.PI, sweep * TAU + Math.PI * 1.5);
      ctx.strokeStyle = rgba(p.hue - 4, 84, 78, 0.16 * p.ring);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // An event ripple — fired when Cipher answers, so the volume visibly reacts.
  function triggerPulse(strength = 1) {
    pulse = strength;
    pulseAt = time;
  }

  function frame(t) {
    time = t;
    const dt = Math.min(64, t - (frame.last || t));
    frame.last = t;

    // Ease the state constants so transitions are liquid, not stepped.
    const k = 1 - Math.pow(0.001, dt / 1000);
    p.currents += (target.currents - p.currents) * k;
    p.surge += (target.surge - p.surge) * k;
    p.breath += (target.breath - p.breath) * k;
    p.glow += (target.glow - p.glow) * k;
    p.mouth += (target.mouth - p.mouth) * k;
    p.clarity += (target.clarity - p.clarity) * k;
    p.hue += (target.hue - p.hue) * k;
    p.ring += (target.ring - p.ring) * k;

    voice += (voiceTarget - voice) * (1 - Math.pow(0.002, dt / 1000));
    cadence += (cadenceTarget - cadence) * (1 - Math.pow(0.004, dt / 1000));

    const size2 = size;
    ctx.clearRect(0, 0, size2, size2);
    const cx = size2 / 2;
    const cy = size2 / 2;
    const R = size2 * 0.36;

    const age = t - pulseAt;
    const pulseWave = age >= 0 && age < 900 ? Math.sin((age / 900) * Math.PI) * pulse * 0.06 : 0;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1 + pulseWave, 1 + pulseWave);
    ctx.translate(-cx, -cy);

    drawShell(cx, cy, R, t);
    drawCore(cx, cy, R, t);
    drawRings(cx, cy, R, t);
    ctx.restore();

    // UI LAB ONLY: the outer loop owns the single animation frame schedule.
  }

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  reduced = mq.matches;

  function loop(t) {
    if (reduced) {
      time = t;
      p = { ...target };
      const size2 = size;
      ctx.clearRect(0, 0, size2, size2);
      drawShell(size2 / 2, size2 / 2, size2 * 0.36, t);
      drawCore(size2 / 2, size2 / 2, size2 * 0.36, t);
      drawMouth(size2 / 2, size2 / 2, size2 * 0.36, t);
      return;
    }
    raf = requestAnimationFrame(loop);
    if (frozenAt != null) return;
    frame(t);
  }
  raf = requestAnimationFrame(loop);

  return {
    setState(name) {
      state = name;
      target = stateFor(name);
      document.documentElement.style.setProperty('--orb-hue', String(target.hue));
    },
    setVoice(level) {
      voiceTarget = Math.max(0, Math.min(1, level));
    },
    setFrozen(v) { frozenAt = v ? (frozenAt == null ? performance.now() : frozenAt) : null; },
    setCadence(level) {
      // 0..1 - how hard the model is working right now.
      cadenceTarget = Math.max(0, Math.min(1, Number(level) || 0));
    },
    pulse: triggerPulse,
    get state() {
      return state;
    },
  };
}
