/* Re:Cord, site : la fenêtre d'essai, les trois essais de son, les plugins et les thèmes. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const NS = 'http://www.w3.org/2000/svg';
  const calme = matchMedia('(prefers-reduced-motion: reduce)');
  const borne = (x, a, b) => Math.min(b, Math.max(a, x));
  const signe = (n) => (n > 0 ? '+' : '') + n;
  const fr = (n, d = 0) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

  /** Crée un élément. Les textes passent toujours par textContent. */
  function el(nom, attrs = {}, ...enfants) {
    const e = document.createElement(nom);
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k.startsWith('aria-')) e.setAttribute(k, v);
      else if (v === true) e.setAttribute(k, '');
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    e.append(...enfants.filter((x) => x != null));
    return e;
  }
  function icone(nom) {
    const s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use');
    s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#i-' + nom);
    s.append(u); return s;
  }
  function radios(hote, nom, liste, choisi, change, contenu) {
    hote.replaceChildren(...liste.map(([v, t, ic]) => {
      const i = el('input', { type: 'radio', name: nom, value: v, checked: v === choisi });
      i.addEventListener('change', () => change(v));
      return el('label', {}, i, contenu ? contenu(v, t) : el('span', {}, ic ? icone(ic) : null, t));
    }));
  }

  /* ---------- Ni clic droit ni sélection (la sélection se coupe dans style.css) ---------- */
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  /* ---------- Téléchargement : le .exe de la dernière version publiée sur GitHub ---------- */
  {
    const DEPOT = 'yuniko-dsc/ReCord-Project', IMPOSSIBLE = 'Le téléchargement est impossible pour le moment.';
    const exe = (v) => {
      const f = (v.assets || []).filter((a) => /\.exe$/i.test(a.name) && a.browser_download_url.startsWith(`https://github.com/${DEPOT}/releases/download/`));
      return f.find((a) => /^re.?cord/i.test(a.name)) || f[0];
    };
    /** Cherche le .exe dans les versions publiées. Rend null s'il n'y en a pas ou si GitHub ne répond pas. */
    async function chercheExe() {
      try {
        const rep = await fetch(`https://api.github.com/repos/${DEPOT}/releases?per_page=20`, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10000) });
        if (!rep.ok) return null;
        const toutes = (await rep.json()).filter((v) => !v.draft);
        // Une version stable passe avant un essai, même plus récent.
        const v = [...toutes.filter((x) => !x.prerelease), ...toutes.filter((x) => x.prerelease)].find(exe);
        return v ? { nom: v.tag_name.replace(/^v(?=\d)/i, ''), taille: exe(v).size, url: exe(v).browser_download_url } : null;
      } catch { return null; }
    }
    function ditVersion(f) {
      const t = f ? `Version ${f.nom} pour Windows, ${fr(f.taille / 1048576, 1)} Mo.` : IMPOSSIBLE;
      $$('[data-version]').forEach((e) => { e.textContent = t; });
    }
    let finAvis;
    function avis(t) {
      const a = $('#avis'); a.textContent = t; a.classList.add('montre');
      clearTimeout(finAvis); finAvis = setTimeout(() => a.classList.remove('montre'), 5000);
    }
    let trouve = chercheExe();
    trouve.then(ditVersion);
    const boutons = $$('[data-telecharger]');
    boutons.forEach((b) => b.addEventListener('click', async () => {
      if (b.getAttribute('aria-busy') === 'true') return;
      boutons.forEach((x) => x.setAttribute('aria-busy', 'true'));
      // Après un échec, chaque clic interroge GitHub à nouveau.
      const f = (await trouve) || (await (trouve = chercheExe()));
      boutons.forEach((x) => x.removeAttribute('aria-busy'));
      ditVersion(f);
      if (!f) { avis(IMPOSSIBLE); return; }
      avis(`Téléchargement de Re:Cord ${f.nom}.`);
      location.assign(f.url);
    }));
  }

  /* ---------- Menu mobile ---------- */
  const menuBtn = $('.menu-btn'), nav = $('#menu');
  const menu = (o) => { nav.classList.toggle('ouvert', o); menuBtn.setAttribute('aria-expanded', o); };
  menuBtn.addEventListener('click', () => menu(!nav.classList.contains('ouvert')));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) menu(false); });

  /* ---------- État partagé ---------- */
  const etat = { gain: 45, reel: true, micro: -55, stereo: true, auto: false, vocal: true, muet: false, sourd: false, p1: [0, 0], p2: null };
  const abonnes = [];
  let prevu = 0;
  function maj() {
    if (prevu) return;
    prevu = requestAnimationFrame(() => { prevu = 0; abonnes.forEach((f) => f()); });
  }

  /* ---------- Gain ---------- */
  const curseurs = $$('[data-gain-in]'), sorties = $$('[data-gain]');
  curseurs.forEach((c) => c.addEventListener('input', () => { etat.gain = +c.value; maj(); }));
  $$('[name=mode]').forEach((r) => r.addEventListener('change', () => { etat.reel = r.value === 'reel'; maj(); }));
  $$('[name=micro]').forEach((r) => r.addEventListener('change', () => { etat.micro = +r.value; maj(); }));
  // Le navigateur garde parfois les anciens choix après un rechargement.
  etat.reel = $('[name=mode]:checked').value === 'reel'; etat.micro = +$('[name=micro]:checked').value;

  function onde(x, ech) {
    const N = 320, pas = x.length / N; let haut = '', bas = '';
    for (let i = 0; i < N; i++) {
      let p = 0;
      for (let j = (i * pas) | 0; j < (i + 1) * pas; j += 3) p = Math.max(p, Math.abs(x[j] || 0));
      const y = Math.max(0.6, p * ech * 94), X = i * 2;
      haut += `${i ? 'L' : 'M'}${X} ${(100 - y).toFixed(1)}`; bas = `L${X} ${(100 + y).toFixed(1)}` + bas;
    }
    return haut + bas + 'Z';
  }
  let gainSon = null, vuGain = '';
  abonnes.push(() => {
    curseurs.forEach((c) => { c.value = etat.gain; c.style.setProperty('--p', (etat.gain + 60) / 1.6 + '%'); });
    sorties.forEach((o) => { o.textContent = signe(etat.gain); });
    const cle = [etat.gain, etat.reel, etat.micro, Son.estPerso()].join();
    if (cle === vuGain) return;
    vuGain = cle;
    const src = Son.source();
    gainSon = Son.amplifie(src, etat.micro, etat.gain, etat.reel);
    const veut = etat.micro + etat.gain, over = Math.max(0, veut);
    $('#avant').setAttribute('d', onde(src, Son.lin(etat.micro) / (Son.crete(src) || 1)));
    $('#apres').setAttribute('d', onde(gainSon, 1));
    $('#apres').classList.toggle('coupe', etat.reel && over > 0);
    const k = Son.lin(etat.gain);
    $('#m-in').textContent = fr(etat.micro) + ' dBFS';
    $('#m-x').textContent = k >= 100 ? fr(Math.round(k)) : fr(k, k < 1 ? 3 : 2);
    $('#m-out').textContent = fr(Math.min(0, Son.enDb(Son.crete(gainSon))), 1) + ' dBFS';
    $('#m-cut').textContent = !over ? 'Rien' : etat.reel ? fr(over) + ' dB coupés' : fr(over) + ' dB retenus';
    if (joue === 'gain') Son.change(gainSon);
  });

  /* ---------- Boutons d'écoute ---------- */
  let joue = null, tourne = null;
  const boutons = $$('[data-ecoute]');
  function dessineBoutons() {
    boutons.forEach((b) => {
      const on = b.dataset.ecoute === joue;
      b.setAttribute('aria-pressed', on);
      b.replaceChildren(icone(on ? 'pause' : 'play'), on ? 'Arrêter' : 'Écouter');
    });
  }
  const fini = () => { joue = null; tourne = null; dessineBoutons(); };
  boutons.forEach((b) => b.addEventListener('click', () => {
    const quoi = b.dataset.ecoute;
    if (joue === quoi) { Son.stop(); return; }
    if (quoi === 'gain') Son.joue(gainSon, fini);
    if (quoi === 'voix') Son.joue(voixSon(), fini);
    if (quoi === 'place') {
      const x = Son.normalise(Float32Array.from(Son.source()), 0.8);
      Son.joue(x, fini, (n, v) => { tourne = Son.place(n, v); tourne(etat.p1, etat.p2); });
    }
    joue = quoi; dessineBoutons();
  }));
  dessineBoutons();

  const enreg = $('#enreg'), srcEtat = $('#src-etat'), oublie = $('#oublie');
  function nouvelleSource(t) { srcEtat.textContent = t; oublie.hidden = !Son.estPerso(); maj(); }
  enreg.addEventListener('click', async () => {
    enreg.disabled = true;
    try {
      if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('absent');
      await Son.enregistre(4, (s) => { srcEtat.textContent = `Parle, encore ${s} s.`; });
      nouvelleSource('Source : ta voix.');
    } catch (e) {
      nouvelleSource(e.name === 'NotAllowedError' ? "Le navigateur n'a pas l'accès au micro. Autorise-le dans la barre d'adresse, puis réessaie."
        : e.message === 'silence' ? "Rien n'a été entendu. Vérifie le micro choisi, puis réessaie."
          : "Ce navigateur n'a pas pu enregistrer. La voix de synthèse reste disponible.");
    }
    enreg.disabled = false;
  });
  oublie.addEventListener('click', () => { Son.oublie(); nouvelleSource('Source : une voix de synthèse.'); });

  /* ---------- Place ---------- */
  const pad = $('#pad'), P = { p1: $('#p1'), p2: $('#p2') }, deux = $('#deux');
  function ou([x, y]) {
    const v = y > 0.2 ? 'Devant' : y < -0.2 ? 'Derrière' : '', h = x > 0.2 ? 'à droite' : x < -0.2 ? 'à gauche' : '';
    return v && h ? `${v}, ${h}` : v || (h ? h[0].toUpperCase() + h.slice(1) : 'Au milieu');
  }
  abonnes.push(() => {
    for (const k of ['p1', 'p2']) {
      const p = etat[k], g = P[k], r = $(k === 'p1' ? '#rayon-1' : '#rayon-2');
      g.style.display = r.style.display = p ? '' : 'none';
      if (!p) continue;
      const X = (p[0] * 92).toFixed(1), Y = (-p[1] * 92).toFixed(1);
      g.setAttribute('transform', `translate(${X} ${Y})`); r.setAttribute('d', `M0 0L${X} ${Y}`);
      g.setAttribute('aria-valuenow', Math.round(p[0] * 100)); g.setAttribute('aria-valuetext', ou(p));
    }
    const [x] = etat.p1, q = etat.p2;
    $('#ou').textContent = ou(etat.p1) + (q ? `, puis ${ou(q).toLowerCase()}` : '');
    [['g', 1 - x, x, q && 1 - q[0]], ['d', 1 + x, -x, q && 1 + q[0]]].forEach(([c, f, loin, s]) => {
      f = borne(f, 0, 1); s = q ? borne(s, 0, 1) * 0.7 : 0;
      const tot = Math.min(1, Math.hypot(f, s)), db = Son.enDb(tot);
      $('#o-' + c).style.setProperty('--v', borne(1 + db / 40, 0, 1));
      $('#v-' + c).textContent = tot < 0.002 ? 'Silence' : `${fr(Math.min(0, db), 1)} dB, ${fr(Math.max(0, loin) * 0.65, 2)} ms plus tard`;
    });
    deux.checked = !!q;
    if (tourne) tourne(etat.p1, etat.p2);
  });
  const lieu = (e) => {
    const m = pad.getScreenCTM(), x = (e.clientX - m.e) / m.a, y = (e.clientY - m.f) / m.d;
    return [borne(x / 92, -1, 1), borne(-y / 92, -1, 1)];
  };
  let tenu = null;
  pad.addEventListener('pointerdown', (e) => {
    const p = lieu(e), d = (q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
    tenu = etat.p2 && d(etat.p2) < d(etat.p1) ? 'p2' : 'p1';
    pad.setPointerCapture(e.pointerId); etat[tenu] = p; maj();
  });
  pad.addEventListener('pointermove', (e) => { if (tenu) { etat[tenu] = lieu(e); maj(); } });
  ['pointerup', 'pointercancel'].forEach((n) => pad.addEventListener(n, () => { tenu = null; }));
  for (const k of ['p1', 'p2']) P[k].addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
    if (!d) return;
    e.preventDefault(); etat[k] = etat[k].map((v, i) => borne(Math.round((v + d[i]) * 10) / 10, -1, 1)); maj();
  });
  deux.addEventListener('change', () => { etat.p2 = deux.checked ? [-0.6, -0.6] : null; maj(); });
  $('#centre').addEventListener('click', () => { etat.p1 = [0, 0]; etat.p2 = null; maj(); });
  etat.p1 = [0.7, 0.4];

  /* ---------- Voix : valeurs de Voice::fixed, dans settings.rs ---------- */
  const VOIX = [
    ['Ma vraie voix', 'user-round', 0, 0, 0, 0, 0], ['Homme', 'mars', -4, 1, -4, -2, 0.08], ['Femme', 'venus', 6, -3, 2, 2, 0],
    ['Bébé', 'baby', 12, -2, 3, 4, 0], ['Enfant', 'lollipop', 8.5, -2.5, 3, 2, 0], ['Vieillard', 'glasses', -1.5, 0.5, -3, 3, 0.12, 'tremble'],
    ['Géant', 'mountain', -9, 1, -3, 3, 0.15], ['Robot', 'bot', 0, 0, 2, 2, 0.1, 'robot'], ['Téléphone', 'phone-call', 0, 0, 0, 0, 0, 'telephone'],
    ['Alien', 'orbit', 3, -5, 0, 3, 0, 'alien'], ['Grotte', 'waves', 0, 0, 0, 0, 0, 'grotte'], ['Omen', 'voice-omen', -6, 1, -6, 1, 0.28],
    ['Jett', 'voice-jett', 4, -2, 4, 2, 0.05], ['Séraphine', 'voice-sera', 5, -2, 3, 4, 0], ['Jinx', 'voice-jinx', 6, -2, 6, 3, 0.3],
    ['Samira', 'voice-samira', 1, 0, 1, 5, 0.15], ['Sur mesure', 'voice-custom'],
  ];
  const CLES = ['hauteur', 'gorge', 'ton', 'couleur', 'grain'];
  const REGL = [['hauteur', 'Hauteur', -12, 12, 0.5, ' demi-tons'], ['gorge', 'Gorge', -12, 12, 0.5, ' demi-tons'], ['ton', 'Aigus', -18, 18, 0.5, ' dB'], ['couleur', 'Présence', -18, 18, 0.5, ' dB'], ['grain', 'Grain', 0, 1, 0.01, '']];
  let voix = { hauteur: 6, gorge: -3, ton: 2, couleur: 2, grain: 0, effet: undefined }, montre = { ...voix };
  const champs = {};
  const liste = $('#voix-liste');
  radios(liste, 'voix', VOIX.map((v) => [v[0], v[0], v[1]]), 'Femme', (nom) => {
    const v = VOIX.find((x) => x[0] === nom);
    voix = nom === 'Sur mesure' ? { ...voix, effet: undefined } : Object.fromEntries([...CLES.map((c, i) => [c, v[i + 2]]), ['effet', v[7]]]);
    voixChange();
  });
  $('[value="Femme"]', liste).checked = true;
  $('#reglages').append(...REGL.map(([c, nom, min, max, step]) => {
    const o = el('output'), i = el('input', { type: 'range', min, max, step, 'aria-label': nom });
    i.addEventListener('input', () => { voix = { ...voix, [c]: +i.value, effet: undefined }; $('[value="Sur mesure"]', liste).checked = true; voixChange(); });
    champs[c] = [i, o];
    return el('label', {}, nom, o, i);
  }));
  const voixSon = () => Son.transforme(Son.estPerso() ? Son.source() : null, voix);
  let retard = 0, anime = 0;
  function voixChange() {
    REGL.forEach(([c, , min, max, , unite]) => {
      const [i, o] = champs[c]; i.value = voix[c]; i.style.setProperty('--p', (voix[c] - min) / (max - min) * 100 + '%');
      o.textContent = c === 'grain' ? Math.round(voix[c] * 100) + ' %' : signe(voix[c]).replace('.', ',') + unite;
    });
    $('#note-voix').textContent = voix.effet ? "Cette voix ajoute un effet que le dessin ne montre pas. Écoute-la."
      : Son.estPerso() ? "Sur ton enregistrement, la page change la hauteur et le timbre. L'app règle aussi la gorge."
        : 'Traits : la note et ses harmoniques. Courbe : la gorge et le timbre.';
    if (!anime) anime = requestAnimationFrame(glisse);
    clearTimeout(retard);
    if (joue === 'voix') retard = setTimeout(() => { if (joue === 'voix') Son.change(voixSon()); }, 140);
  }
  const harm = Array.from({ length: 48 }, () => { const l = document.createElementNS(NS, 'line'); $('#harm').append(l); return l; });
  const enX = (hz) => Math.log(hz / 80) / Math.log(100) * 900;
  function spectre() {
    const kf = 2 ** ((montre.hauteur + montre.gorge) / 12), a = Son.plateau(2200, montre.ton), b = Son.cloche(2600, 1.1, montre.couleur);
    const force = (hz) => {
      let db = 0;
      Son.VOYELLES.a.forEach((f, i) => { const F = f * kf, B = Son.LARGEURS[i] * 1.6 * Math.sqrt(kf); db += Son.enDb(F * F / Math.hypot(F * F - hz * hz, B * hz)); });
      // Les aigus sont remontés pour que les quatre bosses se voient.
      return db + 6 * Math.log2(Math.max(hz, 700) / 700) + Son.reponse(a, hz) + Son.reponse(b, hz);
    };
    const enY = (hz) => borne(120 - force(hz) * 2.6, 8, 229);
    let d = 'M0 230';
    for (let x = 0; x <= 900; x += 5) d += `L${x} ${enY(80 * 100 ** (x / 900)).toFixed(1)}`;
    $('#enveloppe').setAttribute('d', d + 'L900 230Z');
    const f0 = 120 * 2 ** (montre.hauteur / 12);
    harm.forEach((l, i) => {
      const hz = f0 * (i + 1), x = enX(hz), ok = hz >= 80 && hz <= 8000;
      l.style.display = ok ? '' : 'none'; if (!ok) return;
      l.setAttribute('x1', x); l.setAttribute('x2', x); l.setAttribute('y1', 228); l.setAttribute('y2', Math.min(226, enY(hz)));
    });
  }
  function glisse() {
    let loin = false;
    CLES.forEach((c) => { const e = voix[c] - montre[c]; if (Math.abs(e) > 0.01 && !calme.matches) { montre[c] += e * 0.2; loin = true; } else montre[c] = voix[c]; });
    spectre(); anime = loin ? requestAnimationFrame(glisse) : 0;
  }
  let source = false;
  abonnes.push(() => { if (source !== Son.estPerso()) { source = Son.estPerso(); voixChange(); } });
  voixChange();

  /* ---------- Conversation ---------- */
  const GENS = {
    Alice: { av: 'av-a', user: 'alice', roi: true, tag: 'Admin', teinte: '#ff8fb8' }, Bob: { av: 'av-b', user: 'bob.wav', tag: 'Modo', teinte: '#8fb8ff' },
    Moi: { av: 'av-c', user: 'moi', teinte: '#8fe0a8' }, 'Zoé': { av: 'av-d', user: 'zoe_k', teinte: '#ffb27a' }, Platine: { av: 'av-p', user: 'platine', app: true, teinte: '#8fd3ff' },
  };
  const heure = () => new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  /** m : {qui, t, texte, vieux, mort, cite, reac, info} ; plus : ajouts des plugins */
  function message(m, actif = {}, ouvre) {
    if (m.info) return el('p', { class: 'info' }, m.info);
    const g = GENS[m.qui], b = el('span', {}, m.qui);
    if (actif.IrcColors) b.style.color = g.teinte;
    const qui = el('div', { class: 'qui' }, b, g.app ? el('span', { class: 'tag app-tag' }, 'APP') : null);
    if (actif.ForceOwnerCrown && g.roi) { const c = icone('crown'); c.style.color = 'var(--accent)'; qui.append(c); }
    if (actif.MoreUserTags && g.tag) qui.append(el('span', { class: 'tag' }, g.tag));
    if (actif.ShowMeYourName) qui.append(el('small', {}, '@' + g.user));
    qui.append(el('small', {}, m.t));
    if (m.mort) qui.append(el('small', {}, 'supprimé'));
    const corps = el('div', { class: 'corps' }, qui, ...(m.vieux || []).map((v) => el('p', { class: 'vieux' }, v)), el('p', {}, m.texte));
    if (m.reac) { const r = el('span', { class: 'reac' }, icone('smile'), '1'); corps.append(r); }
    const li = el('div', { class: 'msg' + (m.mort ? ' mort' : '') }, m.cite ? el('div', { class: 'cite' }, 'Réponse à ' + m.cite) : null,
      el('span', { class: 'av ' + g.av, 'aria-hidden': 'true' }), corps);
    if (ouvre && !m.mort) {
      const plus = el('button', { type: 'button', class: 'ico plus', 'aria-label': 'Actions du message de ' + m.qui }, icone('ellipsis'));
      plus.addEventListener('click', () => { const r = plus.getBoundingClientRect(); ouvre(m, r.right - 230, r.bottom + 4, plus); });
      li.append(plus);
      li.addEventListener('contextmenu', (e) => { e.preventDefault(); ouvre(m, e.clientX, e.clientY, plus); });
    }
    return li;
  }

  const SALONS = {
    'général': ['Le salon où on parle de tout', [
      { info: 'Zoé vient d’arriver. Faites de la place.' },
      { qui: 'Alice', t: '14:21', texte: "On t'entend enfin ! Ton micro passe super bien maintenant." },
      { qui: 'Bob', t: '14:26', cite: 'Alice', texte: "Et la stéréo marche, j'ai la guitare à gauche et ta voix à droite." },
      { qui: 'Platine', t: '14:36', texte: 'Lecture en cours : Face B, piste 3. 4:12 restantes.' },
      { qui: 'Moi', t: '14:51', texte: 'Attends, je pousse encore un peu le gain.' }]],
    matos: ['Micros, casques et préamplis', [
      { qui: 'Zoé', t: '11:02', texte: 'Quel préampli pour la voix, sans se ruiner ?' },
      { qui: 'Bob', t: '11:09', texte: 'Essaie déjà +40 dB en mode Propre avant de sortir la carte.' }]],
    annonces: ['Les nouvelles du studio', [{ qui: 'Alice', t: '09:00', texte: 'Scène ouverte dimanche, 18 h, dans la Salle d’écoute.' }]],
  };
  let salon = 'général';
  const lus = new Set([salon]), fil = $('#fil'), texte = $('#texte');
  function dessineSalons() {
    $('#salons').replaceChildren(...Object.keys(SALONS).map((n) => el('button', {
      type: 'button', class: 'salon' + (lus.has(n) ? '' : ' neuf'), 'aria-pressed': n === salon,
      onclick: () => { salon = n; lus.add(n); reponse = null; dessineSalons(); dessineFil(); $$('#salons .salon')[Object.keys(SALONS).indexOf(n)].focus(); },
    }, icone('hash'), n)));
    $('#conv-nom').textContent = salon; $('#conv-sujet').textContent = SALONS[salon][0];
  }
  let reponse = null, modifie = null;
  function dessineFil() {
    fil.replaceChildren(...SALONS[salon][1].map((m) => message(m, {}, ouvreMenu))); fil.scrollTop = fil.scrollHeight;
    texte.placeholder = modifie ? 'Modifier ton message' : reponse ? 'Répondre à ' + reponse : 'Écrire, ou / pour une commande';
  }

  /* Menu clic droit */
  const ctx = $('#ctx'); let retour = null;
  const fermeCtx = (rend) => { if (ctx.hidden) return; ctx.hidden = true; if (rend && retour?.isConnected) retour.focus(); };
  function ouvreMenu(m, x, y, bouton) {
    const mien = m.qui === 'Moi';
    const choix = [
      ['reply', 'Répondre', () => { reponse = m.qui; modifie = null; dessineFil(); texte.focus(); }],
      ['react', m.reac ? 'Retirer la réaction' : 'Ajouter une réaction', () => { m.reac = !m.reac; dessineFil(); }],
      ['copy', 'Copier le texte', () => { navigator.clipboard?.writeText(m.texte).catch(() => {}); }],
      mien && ['edit', 'Modifier', () => { modifie = m; reponse = null; dessineFil(); texte.value = m.texte; texte.focus(); }],
      mien && ['trash', 'Supprimer', () => { const l = SALONS[salon][1]; l.splice(l.indexOf(m), 1); dessineFil(); texte.focus(); }, 'mal'],
    ].filter(Boolean);
    ctx.replaceChildren(...choix.map(([i, t, f, c]) => el('button', { type: 'button', role: 'menuitem', class: c, onclick: () => { fermeCtx(true); f(); } }, icone(i), t)));
    ctx.hidden = false; retour = bouton;
    ctx.style.left = borne(x, 8, innerWidth - ctx.offsetWidth - 8) + 'px'; ctx.style.top = borne(y, 8, innerHeight - ctx.offsetHeight - 8) + 'px';
    ctx.firstChild.focus({ preventScroll: true });
  }
  document.addEventListener('pointerdown', (e) => { if (!ctx.contains(e.target)) fermeCtx(false); });
  addEventListener('scroll', () => fermeCtx(false), { passive: true });
  ctx.addEventListener('keydown', (e) => {
    const l = $$('button', ctx), i = l.indexOf(document.activeElement);
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); fermeCtx(true); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus(); }
  });

  /* Commandes */
  const CMDS = [['/derank', '@membre [raison]', 'Retire ses rôles'], ['/kick', '@membre [raison]', 'Expulse du serveur'], ['/ban', '@membre [raison] [1h, 7d]', 'Bannit, et efface ses messages récents'],
    ['/mute', '@membre [10m] [raison]', 'Le rend muet pour un temps'], ['/userinfo', '@membre', 'Montre sa fiche, à toi seul'], ['/antilink', 'on ou off', 'Bloque les liens dans le serveur']];
  const cmds = $('#cmds'); let vise = 0;
  const trouve = () => (/^\/\S*$/.test(texte.value) ? CMDS.filter((c) => c[0].startsWith(texte.value.toLowerCase())) : []);
  function prend(c) { texte.value = c[0] + ' '; texte.focus(); dessineCmds(); }
  function dessineCmds() {
    const l = trouve(); cmds.hidden = !l.length; vise = borne(vise, 0, Math.max(0, l.length - 1));
    cmds.replaceChildren(...l.map((c, i) => el('button', { type: 'button', role: 'option', tabindex: -1, 'aria-selected': i === vise, onclick: () => prend(c) }, el('b', {}, c[0]), el('span', {}, c[1]), el('small', {}, c[2]))));
  }
  texte.addEventListener('input', () => { vise = 0; dessineCmds(); });
  texte.addEventListener('keydown', (e) => {
    const l = trouve();
    if (e.key === 'Escape') { reponse = modifie = null; texte.value = ''; dessineCmds(); dessineFil(); }
    if (!l.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); vise = (vise + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length; dessineCmds(); }
    if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); prend(l[vise]); }
  });
  $('#saisie').addEventListener('submit', (e) => {
    e.preventDefault();
    const t = texte.value.trim(); if (!t) return;
    const l = SALONS[salon][1], c = CMDS.find((x) => t.split(' ')[0] === x[0]);
    if (c) l.push({ info: `${c[0]} : ${c[2].toLowerCase()}. Rien n’est envoyé depuis cette page.` });
    else if (modifie) modifie.texte = t;
    else l.push({ qui: 'Moi', t: heure(), texte: t, cite: reponse });
    reponse = modifie = null; texte.value = ''; dessineCmds(); dessineFil();
  });
  dessineSalons(); dessineFil();

  /* ---------- Vocal ---------- */
  const amis = { Alice: { db: 0, ph: 0 }, Bob: { db: 0, ph: 4.2 }, Moi: { ph: 1 } };
  let ouvert = null;
  function dessineGens() {
    const hote = $('#gens'); hote.replaceChildren();
    if (!etat.vocal) return;
    for (const [n, a] of Object.entries(amis)) {
      const dedans = [el('span', { class: 'av ' + GENS[n].av }), n, n === 'Moi' && etat.muet ? icone('mic-off') : null, el('i')];
      a.el = n === 'Moi' ? el('div', { class: 'gens' }, el('span', {}, ...dedans.filter(Boolean)))
        : el('button', { type: 'button', class: 'gens', 'aria-expanded': ouvert === n, title: 'Volume de ' + n, onclick: () => { ouvert = ouvert === n ? null : n; dessineGens(); a.el.focus(); } }, el('span', {}, ...dedans.filter(Boolean)));
      hote.append(a.el);
      if (ouvert === n) {
        const o = el('span', {}, `Volume de ${n} : ${signe(a.db)} dB`), i = el('input', { type: 'range', min: -60, max: 20, value: a.db, 'aria-label': 'Volume de ' + n });
        const peint = () => { i.style.setProperty('--p', (a.db + 60) / 0.8 + '%'); o.textContent = `Volume de ${n} : ${signe(a.db)} dB`; };
        i.addEventListener('input', () => { a.db = +i.value; peint(); }); peint();
        hote.append(el('label', { class: 'vol' }, o, i));
      }
    }
  }
  const bascule = (sel, cle, apres) => $(sel).addEventListener('click', () => { etat[cle] = !etat[cle]; $(sel).setAttribute('aria-pressed', etat[cle]); apres?.(); vus(performance.now(), true); });
  bascule('#vocal', 'vocal', () => { $('#etat').textContent = etat.vocal ? 'En vocal' : 'En ligne'; dessineGens(); });
  bascule('#muet', 'muet', dessineGens); bascule('#sourd', 'sourd', dessineGens);
  bascule('#b-stereo', 'stereo'); bascule('#b-auto', 'auto');
  dessineGens();

  /* Niveaux : une voix qui parle par phrases. */
  const parle = (t, ph) => { const s = t / 1000 + ph; return Math.max(0, Math.sin(s * 0.7)) ** 0.4 * (0.55 + 0.45 * Math.abs(Math.sin(s * 5.3) * Math.sin(s * 3.1 + 1))); };
  const vuG = $('[data-vu=g]'), vuD = $('[data-vu=d]'), niveau = $('#niveau'); let dernier = 0, vieux = '';
  function niveauTexte(pic) {
    if (!etat.vocal) return 'Hors appel';
    if (etat.muet) return 'Micro coupé';
    if (pic > 0) return etat.reel ? 'Au plafond, la voix se déforme' : 'Au plafond, les mots restent nets';
    return pic < -45 ? 'Presque inaudible' : pic < -24 ? 'Trop faible' : 'Bon niveau';
  }
  function vus(t, force) {
    if (!force && t - dernier < 50) return; dernier = t;
    const pic = etat.auto ? Math.max(-6, etat.micro + etat.gain) : etat.micro + etat.gain;
    const jeu = etat.vocal && !etat.muet, v = calme.matches ? 0.9 : parle(t, amis.Moi.ph);
    [[vuG, 1 - etat.p1[0], 0], [vuD, 1 + etat.p1[0], 0.25]].forEach(([e, cote, dec]) => {
      const w = calme.matches ? v : parle(t + dec * 200, amis.Moi.ph), bal = etat.stereo ? borne(cote, 0, 1) : 1;
      const db = Math.min(0, pic + (w - 1) * 26) + Son.enDb(bal);
      e.style.setProperty('--v', jeu && w > 0 ? borne(1 + db / 60, 0, 1).toFixed(3) : 0); e.classList.toggle('plein', pic > -4);
    });
    const n = niveauTexte(pic); if (n !== vieux) niveau.textContent = vieux = n;
    if (etat.vocal) for (const [n, a] of Object.entries(amis)) {
      const f = n === 'Moi' ? (etat.muet ? 0 : v) : etat.sourd ? 0 : parle(t, a.ph);
      const db = n === 'Moi' ? Math.min(0, pic) : a.db - 14;
      a.el.style.setProperty('--v', f > 0 ? borne(1 + (db + (f - 1) * 20) / 60, 0, 1).toFixed(3) : 0);
      a.el.classList.toggle('parle', f > 0.05);
    }
  }
  abonnes.push(() => vus(performance.now(), true));

  /* Ondes derrière le logo : elles suivent le gain. */
  const ondes = $('#ondes'), traits = Array.from({ length: 40 }, (_, i) => {
    const r = document.createElementNS(NS, 'rect'); r.setAttribute('x', 12 + i * 37); r.setAttribute('width', 9); r.setAttribute('rx', 4.5); ondes.append(r); return r;
  });
  function dessineOndes(t) {
    const f = 0.35 + (etat.gain + 60) / 160 * 1.1;
    traits.forEach((r, i) => {
      const e = Math.sin((i + 0.5) / 40 * Math.PI) ** 0.7, m = 0.35 + 0.65 * Math.abs(Math.sin(t / 620 + i * 0.55) * Math.sin(t / 1130 + i * 0.21));
      const h = Math.min(940, 40 + e * m * f * 560); r.setAttribute('height', h.toFixed(1)); r.setAttribute('y', (460 - h / 2).toFixed(1));
    });
  }
  abonnes.push(() => { if (calme.matches) dessineOndes(900); });
  const visibles = new Set();
  new IntersectionObserver((l) => l.forEach((e) => (e.isIntersecting ? visibles.add(e.target) : visibles.delete(e.target)))).observe($('.grand-logo'));
  const io2 = new IntersectionObserver((l) => l.forEach((e) => (e.isIntersecting ? visibles.add(e.target) : visibles.delete(e.target)))); io2.observe($('#app'));
  let cadre = 0;
  (function boucle(t) {
    if (!calme.matches && !document.hidden && t - cadre > 40) { cadre = t; if (visibles.has($('.grand-logo'))) dessineOndes(t); if (visibles.has($('#app'))) vus(t); }
    requestAnimationFrame(boucle);
  })(0);

  /* ---------- Plugins ---------- */
  const actif = { MessageLogger: true, IrcColors: true };
  const ESSAI = new Set(['MessageLogger', 'IrcColors', 'ForceOwnerCrown', 'MoreUserTags', 'ShowMeYourName', 'BlockKeywords', 'CharacterCounter', 'TalkInReverse', 'WriteUpperCase', 'ClearURLs', 'Signature', 'SendTimestamps', 'Snowfall']);
  const depart = () => [
    { qui: 'Alice', t: '18:02', texte: 'Quelqu’un a vu la fin de la série ?' },
    { qui: 'Zoé', t: '18:03', texte: 'Oui ! Spoiler : le chat avait raison depuis le début.' },
    { qui: 'Bob', t: '18:04', texte: 'Oups, mauvaise fenêtre.' }];
  let essais = depart(), filtre = 'Essai';
  const ordre = [...PLUGINS].sort((a, b) => ESSAI.has(b[0]) - ESSAI.has(a[0]));
  const aFil = $('#a-fil'), aTexte = $('#a-saisie input');
  function dessineEssais(bas = true) {
    const y = aFil.scrollTop;
    aFil.replaceChildren(...essais.filter((m) => (!m.mort || actif.MessageLogger) && !(actif.BlockKeywords && /spoiler/i.test(m.texte)))
      .map((m) => message(actif.MessageLogger ? m : { ...m, vieux: null }, actif)));
    aFil.scrollTop = bas ? aFil.scrollHeight : y;
    const bob = essais.find((m) => m.qui === 'Bob'), zoe = essais.find((m) => m.qui === 'Zoé');
    $('#a-suppr').disabled = !!bob.mort; $('#a-modif').disabled = !!zoe.vieux;
    $('#a-info').textContent = actif.BlockKeywords ? 'Mot caché : spoiler' : '';
    compte();
    const n = $('#neige');
    if (!actif.Snowfall) n.replaceChildren();
    else if (!n.children.length) n.append(...Array.from({ length: 34 }, () => { const i = el('i'); i.style.cssText = `left:${Math.random() * 100}%;animation-duration:${5 + Math.random() * 6}s;animation-delay:${-Math.random() * 10}s;scale:${0.5 + Math.random()}`; return i; }));
  }
  function compte() { const c = $('#a-compteur'); c.hidden = !actif.CharacterCounter; c.textContent = `${[...aTexte.value].length}/2000`; }
  function envoi(t) {
    if (actif.ClearURLs) t = t.replace(/https?:\/\/\S+/g, (u) => { try { const x = new URL(u); [...x.searchParams.keys()].forEach((k) => { if (/^(utm_.*|fbclid|gclid|si)$/i.test(k)) x.searchParams.delete(k); }); return x.href; } catch { return u; } });
    if (actif.SendTimestamps) t = t.replace(/`(\d{1,2}):(\d{2})`/g, (s, h, m) => (h < 24 && m < 60 ? `${h} h ${m}, heure locale` : s));
    if (actif.WriteUpperCase) t = t.replace(/(^|[.!?]\s+)(\p{Ll})/gu, (s, a, b) => a + b.toUpperCase());
    if (actif.TalkInReverse) t = [...t].reverse().join('');
    return actif.Signature ? t + ' (Moi, depuis le studio)' : t;
  }
  aTexte.addEventListener('input', compte);
  $('#a-saisie').addEventListener('submit', (e) => { e.preventDefault(); const t = aTexte.value.trim(); if (!t) return; essais.push({ qui: 'Moi', t: heure(), texte: envoi(t) }); aTexte.value = ''; dessineEssais(); });
  $('#a-suppr').addEventListener('click', () => { essais.find((m) => m.qui === 'Bob').mort = true; dessineEssais(); });
  $('#a-modif').addEventListener('click', () => { const z = essais.find((m) => m.qui === 'Zoé'); z.vieux = [z.texte]; z.texte = 'Oui, mais je ne dirai rien.'; dessineEssais(); });
  $('#a-zero').addEventListener('click', () => { essais = depart(); dessineEssais(); });

  const cherche = $('#p-cherche');
  function dessineCompte(n) { const on = Object.values(actif).filter(Boolean).length; $('#p-compte').textContent = `${n} affiché${n > 1 ? 's' : ''}, ${on} allumé${on > 1 ? 's' : ''} sur ${PLUGINS.length}`; }
  function dessinePlugins() {
    const q = cherche.value.trim().toLowerCase();
    const l = ordre.filter(([n, s, , a]) => (q || filtre === 'Tous' || filtre === s || (filtre === 'Essai' && ESSAI.has(n))) && (!q || (n + ' ' + a).toLowerCase().includes(q)));
    $('#p-ul').replaceChildren(...l.map(([n, s, ic, a]) => {
      const i = el('input', { type: 'checkbox', role: 'switch', 'aria-label': n, checked: !!actif[n] });
      i.addEventListener('change', () => { actif[n] = i.checked; dessineCompte(l.length); dessineEssais(false); });
      return el('li', {}, el('label', { class: 'p-ligne' }, icone(ic), el('span', {}, el('b', {}, n), ESSAI.has(n) && (q || filtre !== 'Essai') ? el('em', {}, 'à essayer') : null, el('small', {}, a)), i));
    }), ...(l.length ? [] : [el('li', { class: 'compte' }, 'Aucun plugin ne correspond. Essaie un mot plus court.')]));
    $('#p-ul').scrollTop = 0; dessineCompte(l.length);
  }
  radios($('#p-filtres'), 'origine', [['Essai', 'À essayer'], ['Tous', 'Tous'], ['Vencord', 'Vencord'], ['Equicord', 'Equicord'], ['Nightcord', 'Nightcord'], ['Re:Cord', 'Re:Cord']], filtre, (v) => { filtre = v; cherche.value = ''; dessinePlugins(); });
  cherche.addEventListener('input', dessinePlugins);
  dessinePlugins(); dessineEssais();

  /* ---------- Thèmes : valeurs de theme.rs ---------- */
  const T = (deep, base, panel, lift, line, text, soft, accent, on, ok, hot, fade, angle) => ({ deep, base, panel, lift, line, text, soft, accent, on, ok, hot, fade, angle });
  const F = (deep, panel, lift, soft, accent, on, fade, angle) => T(deep, deep, panel, lift, null, '#f6f4fa', soft, accent, on, '#86dcaa', '#ff8376', fade, angle);
  const THEMES = {
    OLED: T('#000', '#000', '#000', '#1a1a1a', '#3d3d3d', '#f5f5f5', '#9b9ba7', '#f4bd52', '#201802', '#7fd1a0', '#ff7a6b'),
    Lampe: T('#10201f', '#172b2c', '#1e3637', '#2a4647', '#3a5a5b', '#eaf2ec', '#a5bdb6', '#f4bd52', '#2a1d02', '#7fd1a0', '#ff7a6b'),
    Cassis: T('#1c1424', '#271c32', '#32253f', '#443456', '#58456d', '#f5edf7', '#bda9c8', '#f5a3bf', '#3a1022', '#7fd1a0', '#ff7a6b'),
    Jour: T('#e9f0f1', '#f5f9f9', '#e2ebec', '#cfdddf', '#a9bdc1', '#16282d', '#4a636a', '#176a80', '#fff', '#2b8a5c', '#c23b2c'),
    Aurore: F('#07141a', '#0d2027', '#1c3a42', '#a9c6c6', '#7df0c0', '#04281c', ['#0b3b4a', '#12806f', '#4b3a8f'], 120),
    'Crépuscule': F('#160d1c', '#22142a', '#3d2747', '#ccb3cf', '#ffb27a', '#371504', ['#2a1750', '#8c2f63', '#d0683f'], 160),
    Abysse: F('#060d1c', '#0b152a', '#1a2a4a', '#a6b6d4', '#76b8ff', '#04203c', ['#050b1f', '#123c7a', '#1b7f9e'], 200),
    Braise: F('#150a09', '#21100e', '#40211d', '#d0b1a8', '#ffc857', '#2f1d00', ['#1c0a0a', '#7d1f22', '#c2571b'], 135),
    Glycine: F('#120e20', '#1b1530', '#322a52', '#c0b6dc', '#d7a6ff', '#2a0b45', ['#2b1f66', '#7a4fb5', '#b7588f', '#2f6aa8'], 45),
  };
  function theme(nom) {
    const t = THEMES[nom], s = document.documentElement.style, voile = (c) => (t.fade ? `color-mix(in srgb,${c} 74%,transparent)` : c);
    const v = { deep: t.deep, base: voile(t.base), panel: voile(t.panel), lift: t.lift, line: t.line || `color-mix(in srgb,${t.lift} 72%,#fff)`, text: t.text, soft: t.soft, accent: t.accent, on: t.on, ok: t.ok, hot: t.hot,
      // Un voile sombre garde les textes lisibles hors des panneaux.
      page: t.fade ? `linear-gradient(${t.deep}c4,${t.deep}c4),linear-gradient(${t.angle}deg,${t.fade.join(',')})` : t.base };
    for (const k in v) s.setProperty('--' + k, v[k]);
    const jour = nom === 'Jour';
    s.setProperty('--logo-1', jour ? '#a06bff' : '#fff'); s.setProperty('--logo-2', jour ? '#8a4cf0' : '#c9a2ff'); s.setProperty('--violet', jour ? '#7430e0' : '#a675ff');
    s.colorScheme = jour ? 'light' : 'dark';
    $('meta[name=theme-color]').content = t.deep;
  }
  function vignette(nom) {
    const t = THEMES[nom], id = 'f' + Object.keys(THEMES).indexOf(nom), a = (t.angle || 0) * Math.PI / 180, x = Math.sin(a) / 2, y = -Math.cos(a) / 2;
    const p = el('span');
    const fond = t.fade ? `<defs><linearGradient id="${id}" x1="${0.5 - x}" y1="${0.5 - y}" x2="${0.5 + x}" y2="${0.5 + y}">${t.fade.map((c, i) => `<stop offset="${i / (t.fade.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient></defs>` : '';
    // Seules des couleurs écrites ci-dessus entrent dans ce dessin.
    p.innerHTML = `<svg viewBox="0 0 160 100" aria-hidden="true">${fond}<rect width="160" height="100" fill="${t.fade ? `url(#${id})` : t.base}"/><rect width="18" height="100" fill="${t.deep}" opacity=".7"/><rect x="18" width="40" height="100" fill="${t.panel}" opacity=".6"/><g fill="${t.soft}"><rect x="24" y="24" width="24" height="4" rx="2"/><rect x="24" y="34" width="18" height="4" rx="2"/></g><rect x="22" y="12" width="32" height="7" rx="3" fill="${t.lift}"/><rect x="68" y="14" width="34" height="5" rx="2.5" fill="${t.text}"/><rect x="68" y="25" width="70" height="4" rx="2" fill="${t.soft}"/><rect x="68" y="35" width="52" height="4" rx="2" fill="${t.soft}"/><rect y="78" width="160" height="22" fill="${t.deep}"/><rect x="10" y="87" width="90" height="4" rx="2" fill="${t.accent}"/><rect x="98" y="83" width="5" height="12" rx="2" fill="${t.text}"/><rect x="116" y="87" width="34" height="4" rx="2" fill="${t.ok}"/></svg>`;
    return p;
  }
  radios($('#pastilles'), 'theme', Object.keys(THEMES).map((n) => [n, n]), 'OLED', theme, vignette);
  $$('#pastilles label').forEach((l, i) => l.append(el('b', {}, Object.keys(THEMES)[i])));
  $('#pastilles input').checked = true;

  maj();
})();
