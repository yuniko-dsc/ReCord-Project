/* Re:Cord, moteur sonore des démonstrations.
   Les formules viennent de crates/record-audio (drive, space, twin, timbre, effect), réécrites
   en JavaScript. Le volume envoyé aux enceintes reste fixe : +100 dB ne sort jamais de la page. */
window.Son = (() => {
  'use strict';
  const RATE = 48000;
  const TAU = Math.PI * 2;
  const VOLUME = 0.2; // plafond de sortie, quel que soit le réglage montré

  /* ---------- Voix de synthèse ---------- */
  const VOYELLES = {
    a: [750, 1250, 2550, 3500], o: [420, 850, 2400, 3400], e: [420, 2000, 2650, 3600],
    i: [290, 2250, 3000, 3700], u: [310, 780, 2250, 3300],
  };
  const LARGEURS = [80, 95, 140, 220];
  // [voyelle, début, durée, hauteur en Hz, force]
  const PHRASE = [
    ['e', 0.05, 0.2, 128, 0.8], ['o', 0.32, 0.26, 136, 1], ['a', 0.66, 0.3, 124, 0.95],
    ['i', 1.12, 0.17, 142, 0.75], ['a', 1.34, 0.22, 132, 1], ['u', 1.64, 0.2, 118, 0.8],
    ['a', 1.9, 0.34, 104, 0.85],
  ];
  const DUREE = 2.4;

  /** Une phrase chantonnée. `st` : hauteur, `gorge` : taille de la gorge, en demi-tons. */
  function synthese(st = 0, gorge = 0) {
    const n = Math.round(DUREE * RATE), out = new Float32Array(n);
    const kf = 2 ** (gorge / 12), kp = 2 ** (st / 12);
    const y1 = [0, 0, 0, 0], y2 = [0, 0, 0, 0], f = VOYELLES.e.slice();
    const co = [[], [], [], []];
    let phase = 0, amp = 0, hz = 128, slow = 0, seed = 7;
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      if (i % 96 === 0) {
        const s = PHRASE.find((p) => t < p[1] + p[2]) || PHRASE[PHRASE.length - 1];
        const goal = VOYELLES[s[0]];
        hz += (s[3] - hz) * 0.05;
        for (let k = 0; k < 4; k++) {
          f[k] += (goal[k] - f[k]) * 0.06;
          const r = Math.exp(-Math.PI * LARGEURS[k] * Math.sqrt(kf) / RATE);
          const c = -r * r, b = 2 * r * Math.cos(TAU * Math.min(f[k] * kf, RATE * 0.45) / RATE);
          co[k] = [1 - b - c, b, c];
        }
      }
      const s = PHRASE.find((p) => t >= p[1] && t < p[1] + p[2]);
      const env = s ? Math.sin(Math.PI * (t - s[1]) / s[2]) ** 0.55 * s[4] : 0;
      amp += (env - amp) * 0.002;
      phase += hz * kp * (1 + 0.008 * Math.sin(TAU * 5.2 * t)) / RATE;
      if (phase >= 1) phase -= 1;
      seed = (seed * 16807) % 2147483647;
      const glotte = phase < 0.6 ? Math.sin(Math.PI * phase / 0.6) ** 2 : 0;
      const pousse = glotte - slow; slow = glotte;
      let x = pousse * 14 + (seed / 2147483647 - 0.5) * 0.03;
      x *= amp;
      for (let k = 0; k < 4; k++) {
        const y = co[k][0] * x + co[k][1] * y1[k] + co[k][2] * y2[k];
        y2[k] = y1[k]; y1[k] = y; x = y;
      }
      out[i] = x;
    }
    return normalise(out, 0.5);
  }

  function crete(x) { let p = 0; for (const s of x) p = Math.max(p, Math.abs(s)); return p; }
  function normalise(x, to) { const p = crete(x); if (p > 0) for (let i = 0; i < x.length; i++) x[i] *= to / p; return x; }
  const lin = (db) => 10 ** (db / 20);
  const enDb = (x) => 20 * Math.log10(Math.max(x, 1e-9));

  /* ---------- Gain : drive.rs ---------- */
  function amplifie(src, entreeDb, gainDb, reel) {
    const k = lin(entreeDb) / (crete(src) || 1), out = new Float32Array(src.length), g = lin(gainDb);
    if (reel) {
      for (let i = 0; i < src.length; i++) out[i] = Math.max(-1, Math.min(1, src[i] * k * g));
      return out;
    }
    const FALL = 1 / (0.06 * RATE), GLIDE = 1 / (0.002 * RATE), top0 = lin(-1);
    let env = 0, noise = 0, voice = 0, held = null;
    for (let i = 0; i < src.length; i++) {
      const s = src[i] * k, peak = Math.abs(s);
      env = Math.max(peak, env * (1 - FALL));
      if (env < 3e-8) continue;
      noise = noise === 0 ? env : Math.min(noise * 1.0000036, env);
      if (env > noise * 4) voice = Math.max(env, voice * 0.9999928);
      const over = Math.max(0, 20 * Math.log10(g * env / top0));
      const quiet = Math.max(voice * 0.1, noise * 5, env) / env;
      const base = env * quiet ** (over / (over + 20));
      const d = over / (over + 40);
      const wanted = Math.min(1, top0 * (1 + 1.3 * d * d) / base / g);
      held = held === null || wanted < held ? wanted : held + (wanted - held) * GLIDE;
      const loud = peak * g * held, free = top0 * (1 - 0.35 * d);
      const kept = d === 0 || loud <= free ? loud : free + (top0 - free) * Math.tanh((loud - free) / (top0 - free));
      out[i] = Math.sign(s) * Math.min(1, kept);
    }
    return out;
  }

  /* ---------- Filtres : biquad.rs ---------- */
  function plateau(hz, db) {
    const a = 10 ** (db / 40), w = TAU * hz / RATE, c = Math.cos(w), al = Math.sin(w) / 2 * Math.SQRT2, r = 2 * Math.sqrt(a) * al;
    return norme([a * (a + 1 + (a - 1) * c + r), -2 * a * (a - 1 + (a + 1) * c), a * (a + 1 + (a - 1) * c - r)],
      [a + 1 - (a - 1) * c + r, 2 * (a - 1 - (a + 1) * c), a + 1 - (a - 1) * c - r]);
  }
  function cloche(hz, q, db) {
    const a = 10 ** (db / 40), w = TAU * hz / RATE, al = Math.sin(w) / (2 * q), c = -2 * Math.cos(w);
    return norme([1 + al * a, c, 1 - al * a], [1 + al / a, c, 1 - al / a]);
  }
  function passe(hz, haut) {
    const w = TAU * hz / RATE, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2;
    return norme(haut ? [(1 + c) / 2, -1 - c, (1 + c) / 2] : [(1 - c) / 2, 1 - c, (1 - c) / 2], [1 + al, -2 * c, 1 - al]);
  }
  const norme = (b, a) => [b[0] / a[0], b[1] / a[0], b[2] / a[0], a[1] / a[0], a[2] / a[0]];
  function filtre([b0, b1, b2, a1, a2]) {
    let z1 = 0, z2 = 0;
    return (x) => { const y = b0 * x + z1; z1 = b1 * x - a1 * y + z2; z2 = b2 * x - a2 * y; return y; };
  }
  /** Force d'un filtre à cette fréquence, en dB. */
  function reponse([b0, b1, b2, a1, a2], hz) {
    const w = TAU * hz / RATE, c = Math.cos(w), s = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
    const n = Math.hypot(b0 + b1 * c + b2 * c2, b1 * s + b2 * s2), d = Math.hypot(1 + a1 * c + a2 * c2, a1 * s + a2 * s2);
    return enDb(n / d);
  }

  /* ---------- Hauteur d'un enregistrement : deux têtes de lecture ---------- */
  function hauteur(x, st) {
    if (!st) return Float32Array.from(x);
    const W = 1536, k = 2 ** (st / 12), out = new Float32Array(x.length);
    let ph = 0;
    const lit = (p) => { if (p < 0 || p >= x.length - 1) return 0; const i = p | 0; return x[i] + (x[i + 1] - x[i]) * (p - i); };
    for (let i = 0; i < x.length; i++) {
      ph = (ph + (1 - k) / W + 1) % 1;
      const p2 = (ph + 0.5) % 1;
      out[i] = lit(i - ph * W) * Math.sin(Math.PI * ph) ** 2 + lit(i - p2 * W) * Math.sin(Math.PI * p2) ** 2;
    }
    return out;
  }

  /* ---------- Voix : timbre.rs puis effect.rs ---------- */
  function transforme(source, v) {
    const x = source ? hauteur(source, v.hauteur) : synthese(v.hauteur, v.hauteur + v.gorge);
    const shelf = filtre(plateau(2200, v.ton)), peak = filtre(cloche(2600, 1.1, v.couleur));
    const d = v.grain, k = 1 + d * 8, norm = d > 0 ? 1 / Math.tanh(k) : 1;
    for (let i = 0; i < x.length; i++) {
      let s = peak(shelf(x[i]));
      if (d > 0) s += (Math.tanh(s * k) * norm - s) * d;
      x[i] = s;
    }
    return normalise(effet(x, v.effet), 0.8);
  }

  function effet(x, nom) {
    if (!nom) return x;
    const queue = nom === 'grotte' ? RATE : 0, out = new Float32Array(x.length + queue), past = new Float32Array(16384), M = 16383;
    const bas = filtre(passe(nom === 'grotte' ? 3500 : 3000, false)), haut = filtre(passe(420, true));
    let level = 0;
    for (let i = 0; i < out.length; i++) {
      const dry = x[i] || 0, t = i / RATE, wave = (hz) => Math.sin(TAU * hz * t);
      const late = (r) => { const w = r | 0, a = past[(i - w) & M]; return a + (past[(i - w - 1) & M] - a) * (r - w); };
      level = Math.max(Math.abs(dry), level * 0.9998);
      if (nom === 'robot') {
        const y = dry + 0.72 * past[(i - 432) & M]; past[i & M] = y;
        out[i] = y * (0.55 + 0.45 * wave(52)) * 0.8;
      } else if (nom === 'telephone') {
        const top = Math.max(level, 1e-12);
        out[i] = Math.tanh(bas(haut(dry)) / top * 5) * top * 0.7;
      } else if (nom === 'tremble') {
        past[i & M] = dry;
        out[i] = late(170 + 95 * wave(5.6) + 30 * wave(9.1)) * (0.8 + 0.2 * wave(6.3));
      } else if (nom === 'alien') {
        past[i & M] = dry;
        const y = late(200 + 150 * wave(3.2)); out[i] = 0.55 * y + 0.75 * y * wave(140);
      } else {
        const echo = bas((past[(i - 3001) & M] + past[(i - 4507) & M] + past[(i - 6011) & M] + past[(i - 7703) & M]) * 0.25);
        past[i & M] = dry + echo * 0.72; out[i] = 0.8 * dry + 1.5 * echo;
      }
    }
    return out;
  }

  /* ---------- Lecture ---------- */
  let ctx = null, sortie = null, lu = null;
  const base = synthese();
  let perso = null;
  const source = () => perso || base;

  function ouvre() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: RATE });
      sortie = ctx.createGain(); sortie.gain.value = VOLUME; sortie.connect(ctx.destination);
    }
    ctx.resume();
    return ctx;
  }
  function boucle(data) {
    const b = ctx.createBuffer(1, data.length, RATE); b.copyToChannel(data, 0);
    const n = ctx.createBufferSource(); n.buffer = b; n.loop = true;
    return n;
  }
  function stop() {
    if (!lu) return;
    const old = lu; lu = null;
    old.volume.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
    setTimeout(() => { old.node.stop(); old.volume.disconnect(); }, 120);
    old.fini();
  }
  /** Lit `data` en boucle, à travers `graphe` s'il est donné. */
  function joue(data, fini, graphe) {
    ouvre(); stop();
    const node = boucle(data), volume = ctx.createGain();
    volume.gain.value = 0; volume.gain.setTargetAtTime(1, ctx.currentTime, 0.02);
    volume.connect(sortie);
    lu = { node, volume, fini };
    if (graphe) graphe(node, volume); else node.connect(volume);
    node.start();
  }
  /** Remplace le son en cours sans l'arrêter. */
  function change(data) {
    if (!lu) return;
    const node = boucle(data), old = lu.node;
    node.connect(lu.volume); node.start(); old.stop(); old.disconnect(); lu.node = node;
  }

  /** Deux points autour de la tête : space.rs et twin.rs. */
  function place(node, dest) {
    const tete = ctx.createChannelMerger(2); tete.connect(dest);
    const point = (force, retard) => {
      const pre = ctx.createDelay(0.1); pre.delayTime.value = retard; node.connect(pre);
      const face = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 3600, Q: 0.9 });
      const dos = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 5000 });
      const buste = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 1100, Q: 1 });
      pre.connect(face).connect(dos).connect(buste);
      const cote = [0, 1].map((i) => {
        const oreille = ctx.createDelay(0.01), vol = ctx.createGain(), piece = ctx.createDelay(0.1);
        const sourd = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2400 }), echo = ctx.createGain();
        piece.delayTime.value = [624, 912][i] / RATE; vol.gain.value = 0; echo.gain.value = 0;
        buste.connect(oreille).connect(vol).connect(tete, 0, i);
        buste.connect(piece).connect(sourd).connect(echo).connect(vol);
        return { oreille, vol, echo };
      });
      return (p) => {
        const T = ctx.currentTime, va = (a, v) => a.setTargetAtTime(v, T, 0.03);
        const [x, y] = p || [0, 0], front = Math.max(y, 0), back = Math.max(-y, 0);
        va(face.gain, 5 * front - 5 * back); va(dos.gain, 3 * front - 15 * back); va(buste.gain, 4 * back - 2 * front);
        cote.forEach((c, i) => {
          va(c.oreille.delayTime, Math.max(i ? -x : x, 0) * 0.00065);
          va(c.vol.gain, p ? Math.min(1, i ? 1 + x : 1 - x) * force : 0);
          va(c.echo.gain, 0.3 * back);
        });
      };
    };
    const un = point(1, 0), deux = point(0.7, 0.015);
    return (p, q) => { un(p); deux(q); };
  }

  /** Quatre secondes de micro, gardées dans la page. */
  async function enregistre(secondes, avance) {
    ouvre(); stop();
    const flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
    try {
      const rec = new MediaRecorder(flux), bouts = [];
      rec.ondataavailable = (e) => bouts.push(e.data);
      const fin = new Promise((ok) => { rec.onstop = ok; });
      rec.start();
      for (let s = secondes; s > 0; s--) { avance(s); await new Promise((ok) => setTimeout(ok, 1000)); }
      rec.stop(); await fin;
      const son = await ctx.decodeAudioData(await new Blob(bouts, { type: rec.mimeType }).arrayBuffer());
      const x = Float32Array.from(son.getChannelData(0));
      if (crete(x) < 0.001) throw new Error('silence');
      perso = normalise(x, 0.5);
    } finally { flux.getTracks().forEach((t) => t.stop()); }
  }

  return {
    RATE, VOYELLES, LARGEURS, source, joue, change, stop, place, enregistre, amplifie, transforme, plateau, cloche, reponse,
    crete, lin, enDb, normalise, estPerso: () => !!perso, oublie: () => { stop(); perso = null; },
  };
})();
