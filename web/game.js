/* Type of the Undead: a first-person typing rail shooter.
 * Pseudo-3D canvas renderer: the camera rides a rail down a foggy road,
 * zombies shamble toward you, and typing the word over a zombie's head shoots it.
 */
(() => {
  "use strict";

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const app = $("app"), canvas = $("game"), ctx = canvas.getContext("2d");
  const input = $("type-input"), typeBar = $("type-bar"), hud = $("hud");
  const menu = $("menu"), pauseEl = $("pause"), overEl = $("over"), banner = $("banner");

  // ---------- Settings ----------
  const DIFF = {
    easy:   { speed: 0.7, spawn: 1.35, hearts: 6 },
    normal: { speed: 1.0, spawn: 1.0,  hearts: 5 },
    hard:   { speed: 1.35, spawn: 0.75, hearts: 4 },
  };
  let difficulty = "normal";
  const SPAWN_DIST = 24, ATTACK_DIST = 1.6, CAM_H = 1.6;

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };

  // ---------- Canvas sizing (keyboard aware) ----------
  let W = 0, H = 0, DPR = 1, F = 1, HORIZON = 0, PLAY_BOTTOM = 0;
  function resize() {
    const vv = window.visualViewport;
    const h = vv ? vv.height : window.innerHeight;
    const w = vv ? vv.width : window.innerWidth;
    app.style.height = h + "px";
    app.style.width = w + "px";
    if (vv) app.style.transform = `translate(${vv.offsetLeft}px, ${vv.offsetTop}px)`;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = w; H = h;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    PLAY_BOTTOM = H - (typeBar.classList.contains("hidden") ? 0 : typeBar.offsetHeight);
    HORIZON = PLAY_BOTTOM * 0.42;
    F = Math.min(W * 1.1, PLAY_BOTTOM * 1.0);
    buildSkyline();
  }
  window.addEventListener("resize", resize);
  if (window.visualViewport) {
    visualViewport.addEventListener("resize", resize);
    visualViewport.addEventListener("scroll", resize);
  }

  // ---------- Audio (synthesized, no assets) ----------
  let actx = null, master = null, noiseBuf = null;
  function initAudio() {
    if (actx) { if (actx.state === "suspended") actx.resume(); return; }
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      master = actx.createGain(); master.gain.value = 0.5; master.connect(actx.destination);
      noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.5, actx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch { actx = null; }
  }
  function sfxShot() {
    if (!actx) return;
    const t = actx.currentTime;
    const src = actx.createBufferSource(); src.buffer = noiseBuf;
    const f = actx.createBiquadFilter(); f.type = "lowpass";
    f.frequency.setValueAtTime(4000, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.18);
    const g = actx.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    src.connect(f).connect(g).connect(master); src.start(t); src.stop(t + 0.3);
    const o = actx.createOscillator(); o.type = "sine";
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    const og = actx.createGain(); og.gain.setValueAtTime(0.8, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(og).connect(master); o.start(t); o.stop(t + 0.2);
  }
  function sfxTone(freq, dur, type = "square", vol = 0.08, slide = 0) {
    if (!actx) return;
    const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function sfxGroan(pitch = 1) {
    if (!actx) return;
    const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
    const f = actx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 600;
    const lfo = actx.createOscillator(), lg = actx.createGain();
    o.type = "sawtooth"; o.frequency.setValueAtTime(95 * pitch, t);
    o.frequency.linearRampToValueAtTime(70 * pitch, t + 0.9);
    lfo.frequency.value = 7; lg.gain.value = 8; lfo.connect(lg).connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    o.connect(f).connect(g).connect(master); o.start(t); lfo.start(t); o.stop(t + 1.05); lfo.stop(t + 1.05);
  }
  const sfxKey = () => sfxTone(1400 + Math.random() * 300, 0.03, "square", 0.02);
  const sfxErr = () => sfxTone(160, 0.12, "square", 0.06, -60);
  const sfxHurt = () => { sfxTone(90, 0.35, "sawtooth", 0.25, -50); vibrate(120); };
  const sfxWave = () => { sfxTone(440, 0.12, "triangle", 0.1); setTimeout(() => sfxTone(660, 0.2, "triangle", 0.1), 120); };
  function vibrate(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* unsupported */ } }

  // ---------- Game state ----------
  let state = "menu"; // menu | play | pause | over
  let G = null;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function newGame() {
    const d = DIFF[difficulty];
    G = {
      hearts: d.hearts, maxHearts: d.hearts, score: 0, wave: 0, combo: 0, bestCombo: 0,
      zombies: [], particles: [], tracers: [], camZ: 0, camSpeed: 0, time: 0,
      toSpawn: 0, spawnTimer: 0, betweenWaves: 0, recoil: 0, hurtFlash: 0, shake: 0,
      typedChars: 0, errorChars: 0, wordChars: 0, kills: 0, playTime: 0,
      missed: new Set(), lastInput: "", aimX: 0, laneCursor: 0,
    };
    input.value = ""; input.className = "";
    startWave();
  }

  function startWave() {
    G.wave++;
    const d = DIFF[difficulty];
    G.toSpawn = 4 + G.wave * 2;
    G.bossPending = G.wave % 5 === 0;
    G.spawnTimer = 1.2;
    G.spawnGap = Math.max(1.0, 3.4 - G.wave * 0.18) * d.spawn;
    G.betweenWaves = 0;
    showBanner(G.bossPending ? `WAVE ${G.wave} · BOSS` : `WAVE ${G.wave}`);
    $("wave-label").textContent = `WAVE ${G.wave}`;
    sfxWave();
  }

  let bannerTimer = 0;
  function showBanner(text, ms = 1600) {
    banner.textContent = text;
    banner.classList.remove("hidden");
    banner.style.animation = "none"; void banner.offsetWidth; banner.style.animation = "";
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => banner.classList.add("hidden"), ms);
  }

  // Pick a word that no active zombie uses and (preferably) with a unique first letter.
  function pickWord(minLen, maxLen) {
    const active = new Set(G.zombies.filter(z => !z.dying).map(z => z.words[0]));
    const firsts = new Set([...active].map(w => w[0]));
    let pool = WORD_BANK.filter(w => w.length >= minLen && w.length <= maxLen && !active.has(w));
    const uniq = pool.filter(w => !firsts.has(w[0]));
    if (uniq.length) pool = uniq;
    return pool.length ? pick(pool) : pick(WORD_BANK);
  }

  function wordRange() {
    const w = G.wave;
    if (w <= 1) return [3, 5];
    if (w <= 2) return [3, 6];
    if (w <= 4) return [4, 7];
    if (w <= 7) return [4, 8];
    return [5, 10];
  }

  function nextLane() {
    // Spread zombies across the road so labels don't overlap.
    const lanes = [-0.75, 0.25, -0.25, 0.75, 0, -0.5, 0.5];
    G.laneCursor = (G.laneCursor + 1) % lanes.length;
    return lanes[G.laneCursor] + rand(-0.08, 0.08);
  }

  function spawnZombie(kind) {
    const d = DIFF[difficulty];
    const base = (0.85 + G.wave * 0.07) * d.speed;
    const [mn, mx] = wordRange();
    const z = {
      kind, lane: nextLane(), dist: SPAWN_DIST + rand(0, 3), phase: rand(0, 6.28),
      dying: 0, hit: 0, typedLen: 0, damage: 1, scale: 1,
      hue: rand(80, 130), shirt: pick(["#5a3b2e", "#2f4058", "#4b4b2a", "#5b2a3a", "#3a3a3a", "#6b5a3a"]),
    };
    if (kind === "runner") { z.speed = base * 1.9; z.words = [pickWord(3, 5)]; z.scale = 0.9; }
    else if (kind === "brute") { z.speed = base * 0.55; z.words = [pickWord(8, 12)]; z.scale = 1.3; z.damage = 2; }
    else if (kind === "boss") {
      z.speed = base * 0.4; z.words = pick(BOSS_PHRASES).split(" "); z.scale = 1.7; z.damage = 3;
      z.lane = 0; z.maxWords = z.words.length; z.shirt = "#2a1010";
    } else { z.speed = base * rand(0.85, 1.15); z.words = [pickWord(mn, mx)]; }
    G.zombies.push(z);
    if (Math.random() < 0.5 || kind !== "walker") sfxGroan(kind === "boss" ? 0.6 : rand(0.85, 1.2));
  }

  function chooseKind() {
    const r = Math.random();
    if (G.wave >= 4 && r < 0.15) return "brute";
    if (G.wave >= 3 && r < 0.38) return "runner";
    return "walker";
  }

  // ---------- Typing ----------
  function typedText() { return input.value.toLowerCase().replace(/^\s+/, ""); }

  function matchingZombies(t) {
    const tt = t.trimEnd();
    return G.zombies.filter(z => !z.dying && (z.words[0].startsWith(t) || z.words[0] === tt));
  }

  function onInput() {
    if (state !== "play") return;
    const raw = typedText();
    const prev = G.lastInput;
    const added = raw.length - prev.length;
    const t = raw.trimEnd();

    if (added > 0) { G.typedChars += added; sfxKey(); }

    // Exact match: fire at the nearest zombie with that word.
    const exact = G.zombies.filter(z => !z.dying && z.words[0] === t).sort((a, b) => a.dist - b.dist)[0];
    if (t && exact) { shoot(exact); return; }

    const matches = raw ? matchingZombies(raw) : [];
    if (raw && !matches.length) {
      if (added > 0) {
        G.errorChars += added;
        // Remember which word was being attempted, for the practice list.
        const target = prev ? matchingZombies(prev).sort((a, b) => a.dist - b.dist)[0] : null;
        if (target) G.missed.add(target.words[0]);
        sfxErr(); vibrate(25);
      }
      // A finished but wrong word (space typed, or swipe-typed word + space) clears the bar.
      if (/\s$/.test(input.value)) { input.value = ""; G.combo = 0; }
    }
    G.lastInput = typedText();
    refreshInputStyle();
  }

  function refreshInputStyle() {
    const raw = typedText();
    const ok = !raw || matchingZombies(raw).length > 0;
    input.classList.toggle("wrong", !ok);
    input.classList.toggle("match", !!raw && ok);
    const tt = raw.trimEnd();
    for (const z of G.zombies) z.typedLen = tt && z.words.length && z.words[0].startsWith(tt) ? tt.length : 0;
  }

  function onKeyDown(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (state === "play" && input.value) {
        const t = typedText().trimEnd();
        if (!G.zombies.some(z => !z.dying && z.words[0] === t)) { input.value = ""; G.combo = 0; G.lastInput = ""; refreshInputStyle(); }
      }
    }
  }

  function shoot(z) {
    const word = z.words.shift();
    G.wordChars += word.length + 1; // +1 for the implied space, standard WPM convention
    G.combo++; G.bestCombo = Math.max(G.bestCombo, G.combo);
    const mult = 1 + Math.floor(G.combo / 5) * 0.5;
    const distBonus = 1 + z.dist / SPAWN_DIST;
    G.score += Math.round(word.length * 10 * mult * distBonus);
    G.recoil = 1; G.shake = Math.max(G.shake, 0.25);
    const head = zombieScreen(z);
    G.tracers.push({ x: head.x, y: head.headY, t: 0.12 });
    G.aimX = head.x;
    spawnBlood(head.x, head.headY + head.s * 0.2, head.s, z.words.length ? 10 : 22);
    sfxShot();
    if (z.words.length) {
      z.hit = 0.25; z.dist += 1.2; // bosses stagger back
    } else {
      z.dying = 0.0001; G.kills++;
    }
    input.value = ""; G.lastInput = "";
    refreshInputStyle();
  }

  function spawnBlood(x, y, s, n) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), sp = rand(40, 220) * clamp(s / 60, 0.4, 2);
      G.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, life: rand(0.4, 0.9), r: rand(1.5, 4) * clamp(s / 60, 0.5, 2.5) });
    }
  }

  // ---------- Update ----------
  function update(dt) {
    G.time += dt; G.playTime += dt;
    G.recoil = Math.max(0, G.recoil - dt * 6);
    G.hurtFlash = Math.max(0, G.hurtFlash - dt * 2);
    G.shake = Math.max(0, G.shake - dt * 2);

    // Rail movement: creep during a wave, cruise between waves.
    const alive = G.zombies.filter(z => !z.dying).length;
    const target = G.betweenWaves > 0 ? 6 : (alive ? 0.6 : 2.5);
    G.camSpeed += (target - G.camSpeed) * Math.min(1, dt * 1.5);
    G.camZ += G.camSpeed * dt;

    // Spawning
    if (G.betweenWaves > 0) {
      G.betweenWaves -= dt;
      if (G.betweenWaves <= 0) startWave();
    } else if (G.toSpawn > 0 || G.bossPending) {
      G.spawnTimer -= dt;
      if (G.spawnTimer <= 0) {
        if (G.toSpawn > 0) { spawnZombie(chooseKind()); G.toSpawn--; }
        else if (G.bossPending && alive === 0) { spawnZombie("boss"); G.bossPending = false; showBanner("BOSS!", 1200); }
        G.spawnTimer = G.spawnGap * rand(0.7, 1.3);
      }
    } else if (alive === 0 && G.zombies.length === 0) {
      G.betweenWaves = 3.2;
      G.hearts = Math.min(G.maxHearts, G.hearts + (G.wave % 3 === 0 ? 1 : 0));
      showBanner("WAVE CLEARED", 1800);
    }

    for (const z of G.zombies) {
      z.phase += dt * (z.kind === "runner" ? 9 : 4.5);
      if (z.dying) { z.dying += dt; continue; }
      z.hit = Math.max(0, z.hit - dt);
      // Zombies walk toward you; your own movement also closes distance.
      z.dist -= (z.hit ? 0 : z.speed) * dt + G.camSpeed * dt * 0.5;
      if (z.dist <= ATTACK_DIST) {
        z.dying = 0.0001; z.bit = true;
        G.missed.add(z.words[0]);
        G.hearts -= z.damage; G.combo = 0; G.hurtFlash = 1; G.shake = 0.8;
        sfxHurt();
        if (G.hearts <= 0) { G.hearts = 0; gameOver(); return; }
        refreshInputStyle();
      }
    }
    G.zombies = G.zombies.filter(z => !z.dying || z.dying < (z.bit ? 0.35 : 0.8));

    for (const p of G.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt; p.life -= dt; }
    G.particles = G.particles.filter(p => p.life > 0);
    for (const t of G.tracers) t.t -= dt;
    G.tracers = G.tracers.filter(t => t.t > 0);

    updateHud();
  }

  let hudCache = "";
  function updateHud() {
    const minutes = Math.max(G.playTime, 1) / 60;
    const wpm = Math.round(G.wordChars / 5 / minutes);
    const key = `${G.hearts}|${G.score}|${G.combo}|${wpm}`;
    if (key === hudCache) return;
    hudCache = key;
    $("hearts").textContent = "♥".repeat(G.hearts) + "♡".repeat(Math.max(0, G.maxHearts - G.hearts));
    $("score").textContent = G.score.toLocaleString();
    $("combo").textContent = G.combo >= 3 ? `COMBO ×${G.combo}` : "";
    $("wpm").textContent = `${wpm} WPM`;
  }

  // ---------- Rendering ----------
  let skyline = [];
  function buildSkyline() {
    skyline = [];
    let x = -20;
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    while (x < W + 20) {
      const w = 20 + rnd() * 50, h = 15 + rnd() * 70;
      const lit = [];
      for (let i = 0; i < 3; i++) if (rnd() < 0.5) lit.push([rnd() * (w - 6), rnd() * (h - 6)]);
      skyline.push({ x, w, h, lit }); x += w + rnd() * 6;
    }
  }

  // Zombies spread out across the road as they approach.
  function zombieScreen(z) {
    const d = Math.max(z.dist, 0.5);
    const s = F / d; // pixels per metre at this distance
    const spread = W * 0.36 * (0.35 + 0.65 * (1 - clamp(d / SPAWN_DIST, 0, 1)));
    const bob = Math.sin(z.phase) * 0.04 * s;
    const x = W / 2 + z.lane * spread + Math.sin(z.phase * 0.5) * 0.08 * s;
    const footY = HORIZON + CAM_H * s + bob * 0.2;
    const height = 1.75 * z.scale * s;
    const headY = footY - height + Math.abs(bob);
    return { x, footY, headY, s: s * z.scale, height, d };
  }

  function draw() {
    const t = performance.now() / 1000;
    ctx.save();
    if (G && G.shake > 0) ctx.translate(rand(-1, 1) * G.shake * 10, rand(-1, 1) * G.shake * 10);
    drawWorld(t);
    if (G) {
      const sorted = [...G.zombies].sort((a, b) => b.dist - a.dist);
      for (const z of sorted) drawZombie(z);
      drawParticles();
      drawTracers();
      drawLabels(sorted);
      drawGun();
      if (G.hurtFlash > 0) {
        const g = ctx.createRadialGradient(W / 2, PLAY_BOTTOM / 2, PLAY_BOTTOM * 0.2, W / 2, PLAY_BOTTOM / 2, Math.max(W, PLAY_BOTTOM) * 0.8);
        g.addColorStop(0, "rgba(255,0,0,0)");
        g.addColorStop(1, `rgba(200,0,0,${0.7 * G.hurtFlash})`);
        ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);
      }
    }
    ctx.restore();
  }

  function drawWorld(t) {
    const camZ = G ? G.camZ : t * 1.5;
    const bobY = G ? Math.sin(camZ * 2.2) * Math.min(G.camSpeed, 3) * 0.8 : Math.sin(camZ * 2.2) * 1.2;
    const hz = HORIZON + bobY;

    // Sky
    const sky = ctx.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, "#070a12"); sky.addColorStop(1, "#1d2a2a");
    ctx.fillStyle = sky; ctx.fillRect(-20, -20, W + 40, hz + 20);
    // Moon
    ctx.fillStyle = "#e8f1d8"; ctx.shadowColor = "#cfe8b0"; ctx.shadowBlur = 30;
    ctx.beginPath(); ctx.arc(W * 0.78, hz * 0.35, Math.max(12, W * 0.04), 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    // Skyline silhouettes
    ctx.fillStyle = "#0e1416";
    for (const b of skyline) {
      ctx.fillRect(b.x, hz - b.h, b.w, b.h);
    }
    ctx.fillStyle = "#c9a54a55";
    for (const b of skyline) for (const [lx, ly] of b.lit) ctx.fillRect(b.x + lx, hz - b.h + ly, 3, 4);

    // Ground
    const ground = ctx.createLinearGradient(0, hz, 0, PLAY_BOTTOM);
    ground.addColorStop(0, "#1c2620"); ground.addColorStop(1, "#0d130f");
    ctx.fillStyle = ground; ctx.fillRect(-20, hz, W + 40, H - hz + 20);

    // Road (trapezoid to vanishing point)
    const roadHalf = 3.2;
    const near = 0.6, farD = 60;
    const proj = (x, d) => [W / 2 + x * F / d, hz + CAM_H * F / d];
    const [lnx, ny] = proj(-roadHalf, near), [rnx] = proj(roadHalf, near);
    const [lfx, fy] = proj(-roadHalf, farD), [rfx] = proj(roadHalf, farD);
    ctx.fillStyle = "#23282a";
    ctx.beginPath(); ctx.moveTo(lfx, fy); ctx.lineTo(rfx, fy); ctx.lineTo(rnx, ny); ctx.lineTo(lnx, ny); ctx.fill();

    // Dashes scroll with camera position — this sells the rail movement.
    const dashLen = 2, gap = 3, period = dashLen + gap;
    const off = camZ % period;
    ctx.fillStyle = "#b8b08a";
    for (let z0 = period - off; z0 < farD; z0 += period) {
      const z1 = z0 + dashLen;
      if (z1 < near) continue;
      const a = Math.max(z0, near);
      const [ax, ay] = proj(0.08, a), [bx, by] = proj(0.08, z1);
      const [cx] = proj(-0.08, z1), [dx] = proj(-0.08, a);
      ctx.globalAlpha = clamp(1 - z0 / farD, 0, 1) * 0.8;
      ctx.beginPath(); ctx.moveTo(dx, ay); ctx.lineTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, by); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Roadside lamp posts and dead trees
    const propGap = 9;
    const pOff = camZ % propGap;
    for (let z0 = farD - ((farD + pOff) % propGap); z0 > 1; z0 -= propGap) {
      const idx = Math.round((camZ + z0) / propGap);
      for (const side of [-1, 1]) {
        const isLamp = (idx + (side > 0 ? 1 : 0)) % 2 === 0;
        drawProp(side * (roadHalf + 1.4), z0, hz, isLamp, idx * side);
      }
    }

    // Fog band over the horizon
    const fog = ctx.createLinearGradient(0, hz - 60, 0, hz + 50);
    fog.addColorStop(0, "rgba(40,60,55,0)");
    fog.addColorStop(0.5, "rgba(40,60,55,0.55)");
    fog.addColorStop(1, "rgba(40,60,55,0)");
    ctx.fillStyle = fog; ctx.fillRect(-20, hz - 60, W + 40, 110);
  }

  function drawProp(x, d, hz, isLamp, seed) {
    const s = F / d, bx = W / 2 + x * s, by = hz + CAM_H * s;
    if (bx < -200 || bx > W + 200) return;
    ctx.globalAlpha = clamp(1.3 - d / 60, 0, 1);
    if (isLamp) {
      const h = 4.5 * s;
      ctx.fillStyle = "#151a1c"; ctx.fillRect(bx - 0.06 * s, by - h, 0.12 * s, h);
      const dir = x < 0 ? 1 : -1;
      ctx.fillRect(bx, by - h, dir * 0.9 * s, 0.08 * s);
      const lx = bx + dir * 0.9 * s, ly = by - h + 0.12 * s;
      const flicker = (Math.sin(performance.now() / 70 + seed) > 0.95) ? 0.3 : 1;
      const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 2.2 * s);
      g.addColorStop(0, `rgba(255,220,140,${0.35 * flicker})`); g.addColorStop(1, "rgba(255,220,140,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly, 2.2 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,230,170,${flicker})`; ctx.fillRect(lx - 0.15 * s, ly - 0.05 * s, 0.3 * s, 0.1 * s);
    } else {
      const h = 3.6 * s;
      ctx.strokeStyle = "#101413"; ctx.lineCap = "round";
      ctx.lineWidth = 0.18 * s;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - h); ctx.stroke();
      ctx.lineWidth = 0.07 * s;
      const r = (n) => Math.sin(seed * 12.9898 + n * 78.233) * 0.5 + 0.5;
      for (let i = 0; i < 4; i++) {
        const yy = by - h * (0.5 + i * 0.13), dir = i % 2 ? 1 : -1;
        ctx.beginPath(); ctx.moveTo(bx, yy);
        ctx.lineTo(bx + dir * (0.6 + r(i)) * s, yy - (0.5 + r(i + 5) * 0.6) * s); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawZombie(z) {
    const p = zombieScreen(z);
    const s = p.s;
    if (p.x < -s * 2 || p.x > W + s * 2) return;
    const fade = clamp(1.25 - p.d / SPAWN_DIST, 0.15, 1);
    let alpha = fade;
    ctx.save();
    ctx.translate(p.x, p.footY);
    if (z.dying) {
      if (z.bit) { alpha *= 1 - z.dying / 0.35; ctx.scale(1 + z.dying * 2, 1 + z.dying * 2); }
      else { alpha *= clamp(1 - (z.dying - 0.3) / 0.5, 0, 1); ctx.rotate(-Math.min(z.dying * 3, 1.4) * (z.lane >= 0 ? -1 : 1)); }
    }
    if (z.hit) ctx.translate(0, -Math.sin(z.hit * 30) * 0.05 * s);
    ctx.globalAlpha = alpha;

    const skin = `hsl(${z.hue}, 25%, ${z.hit ? 70 : 38}%)`;
    const skinDark = `hsl(${z.hue}, 25%, 24%)`;
    const step = Math.sin(z.phase);
    const H1 = p.height / z.scale * z.scale; // total height in px

    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath(); ctx.ellipse(0, 0, 0.35 * s, 0.07 * s, 0, 0, Math.PI * 2); ctx.fill();

    // Legs
    ctx.strokeStyle = "#2a2622"; ctx.lineCap = "round"; ctx.lineWidth = 0.13 * s;
    const hipY = -H1 * 0.48;
    ctx.beginPath(); ctx.moveTo(-0.1 * s, hipY); ctx.lineTo(-0.13 * s + step * 0.06 * s, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.1 * s, hipY); ctx.lineTo(0.13 * s - step * 0.06 * s, 0); ctx.stroke();

    // Torso
    const shY = -H1 * 0.8;
    ctx.fillStyle = z.shirt;
    ctx.beginPath();
    ctx.moveTo(-0.2 * s, shY); ctx.lineTo(0.2 * s, shY);
    ctx.lineTo(0.17 * s, hipY); ctx.lineTo(-0.17 * s, hipY); ctx.closePath(); ctx.fill();
    // Torn shirt detail
    ctx.fillStyle = skinDark;
    ctx.beginPath(); ctx.moveTo(-0.05 * s, hipY); ctx.lineTo(0.02 * s, hipY - 0.12 * s); ctx.lineTo(0.08 * s, hipY); ctx.fill();

    // Arms reaching toward the camera
    ctx.strokeStyle = skin; ctx.lineWidth = 0.09 * s;
    const reach = 0.06 * s * Math.sin(z.phase * 1.3);
    ctx.beginPath(); ctx.moveTo(-0.18 * s, shY + 0.05 * s); ctx.lineTo(-0.26 * s, shY + 0.18 * s + reach); ctx.lineTo(-0.16 * s, shY + 0.12 * s + reach); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.18 * s, shY + 0.05 * s); ctx.lineTo(0.26 * s, shY + 0.16 * s - reach); ctx.lineTo(0.16 * s, shY + 0.1 * s - reach); ctx.stroke();
    ctx.fillStyle = skinDark;
    ctx.beginPath(); ctx.arc(-0.16 * s, shY + 0.12 * s + reach, 0.055 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0.16 * s, shY + 0.1 * s - reach, 0.055 * s, 0, Math.PI * 2); ctx.fill();

    // Head (tilted)
    const headR = 0.13 * s;
    const hx = Math.sin(z.phase * 0.5) * 0.03 * s, hy = shY - headR * 0.95;
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(Math.sin(z.phase * 0.5) * 0.2);
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.ellipse(0, 0, headR * 0.9, headR, 0, 0, Math.PI * 2); ctx.fill();
    // Glowing eyes
    const eyeCol = z.kind === "boss" ? "#ff3b3b" : z.kind === "runner" ? "#ffb02e" : "#e8ff7a";
    ctx.fillStyle = eyeCol; ctx.shadowColor = eyeCol; ctx.shadowBlur = Math.min(12, 0.2 * s);
    ctx.beginPath(); ctx.arc(-0.045 * s, -0.01 * s, 0.022 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0.045 * s, -0.015 * s, 0.018 * s, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    // Mouth
    ctx.fillStyle = "#1a0505";
    ctx.beginPath(); ctx.ellipse(0, 0.06 * s, 0.045 * s, 0.025 * s + Math.abs(step) * 0.01 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawParticles() {
    for (const p of G.particles) {
      ctx.globalAlpha = clamp(p.life * 1.5, 0, 1);
      ctx.fillStyle = "#5fae2e";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function gunTip() { return { x: W * 0.62, y: PLAY_BOTTOM - Math.min(W, PLAY_BOTTOM) * 0.2 }; }

  function drawTracers() {
    const tip = gunTip();
    for (const t of G.tracers) {
      ctx.strokeStyle = `rgba(255,240,180,${t.t / 0.12})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(t.x, t.y); ctx.stroke();
      ctx.fillStyle = `rgba(255,255,220,${t.t / 0.12})`;
      ctx.beginPath(); ctx.arc(t.x, t.y, 8, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawGun() {
    const u = Math.min(W, PLAY_BOTTOM) * 0.0042; // unit size
    const tip = gunTip();
    const aim = clamp((G.aimX - W / 2) / W, -0.5, 0.5);
    G.aimX += (W / 2 - G.aimX) * 0.02;
    ctx.save();
    ctx.translate(tip.x + 20 * u, PLAY_BOTTOM + 8 * u + G.recoil * 10 * u);
    ctx.rotate(-0.25 + aim * 0.5 - G.recoil * 0.15);
    // Hand
    ctx.fillStyle = "#c79a7a";
    ctx.beginPath(); ctx.ellipse(6 * u, -8 * u, 14 * u, 18 * u, -0.3, 0, Math.PI * 2); ctx.fill();
    // Slide & barrel
    ctx.fillStyle = "#2b2f33";
    ctx.fillRect(-4 * u, -46 * u, 14 * u, 40 * u);
    ctx.fillStyle = "#3d4247";
    ctx.fillRect(-2 * u, -50 * u, 10 * u, 8 * u);
    ctx.fillStyle = "#1a1d20";
    ctx.fillRect(-2 * u, -40 * u, 10 * u, 3 * u);
    // Fingers
    ctx.fillStyle = "#b88a6a";
    for (let i = 0; i < 3; i++) ctx.fillRect(-8 * u, (-18 + i * 6) * u, 14 * u, 5 * u);
    // Muzzle flash
    if (G.recoil > 0.6) {
      ctx.fillStyle = "rgba(255,220,120,0.95)";
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2, r = (i % 2 ? 6 : 16) * u;
        ctx.lineTo(3 * u + Math.cos(a) * r, -56 * u + Math.sin(a) * r * 1.3);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  function drawLabels(sorted) {
    // Nearest zombies are most dangerous → draw their labels last (on top) and brighter.
    const labels = [];
    for (const z of sorted) {
      if (z.dying) continue;
      const p = zombieScreen(z);
      const fs = clamp(11 + p.s * 0.06, 14, 26) * (z.kind === "boss" ? 1.15 : 1);
      ctx.font = `800 ${fs}px system-ui, sans-serif`;
      const word = z.words[0];
      const tw = ctx.measureText(word).width;
      const w = tw + fs * 0.9, h = fs * 1.5;
      let x = clamp(p.x - w / 2, 4, W - w - 4);
      let y = clamp(p.headY - h - 8, 52, PLAY_BOTTOM - h - 4);
      labels.push({ z, p, x, y, w, h, fs, word, tw });
    }
    // Resolve overlaps: push farther labels upward/out of the way of nearer ones.
    for (let i = labels.length - 1; i >= 0; i--) {
      for (let j = i - 1; j >= 0; j--) {
        const a = labels[i], b = labels[j];
        if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) {
          b.y = a.y - b.h - 3;
          if (b.y < 48) { b.y = a.y + a.h + 3; }
        }
      }
    }
    for (const L of labels) {
      const { z, x, y, w, h, fs, word } = L;
      const danger = 1 - clamp((z.dist - ATTACK_DIST) / 8, 0, 1);
      const targeted = z.typedLen > 0;
      ctx.fillStyle = targeted ? "rgba(10,25,5,0.92)" : `rgba(${Math.round(10 + danger * 80)},10,10,0.82)`;
      roundRect(x, y, w, h, h * 0.3); ctx.fill();
      ctx.strokeStyle = targeted ? "#9cff57" : danger > 0.5 ? "#ff4d4d" : "rgba(255,255,255,0.25)";
      ctx.lineWidth = targeted ? 2 : 1.2; ctx.stroke();
      // Little pointer to the head
      ctx.fillStyle = ctx.strokeStyle;
      const px = clamp(L.p.x, x + 6, x + w - 6);
      ctx.beginPath(); ctx.moveTo(px - 4, y + h); ctx.lineTo(px + 4, y + h); ctx.lineTo(px, y + h + 5); ctx.fill();

      ctx.textBaseline = "middle";
      ctx.font = `800 ${fs}px system-ui, sans-serif`;
      const tx = x + fs * 0.45, ty = y + h / 2 + 1;
      const done = word.slice(0, z.typedLen), rest = word.slice(z.typedLen);
      ctx.fillStyle = "#9cff57"; ctx.fillText(done, tx, ty);
      ctx.fillStyle = "#ffffff"; ctx.fillText(rest, tx + ctx.measureText(done).width, ty);
      // Boss progress pips
      if (z.kind === "boss") {
        const n = z.maxWords, done2 = n - z.words.length;
        for (let i = 0; i < n; i++) {
          ctx.fillStyle = i < done2 ? "#444" : "#ff3b3b";
          ctx.fillRect(x + (w / n) * i + 2, y - 7, w / n - 4, 4);
        }
      }
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ---------- Flow ----------
  function setOverlay(el) {
    for (const o of [menu, pauseEl, overEl]) o.classList.toggle("hidden", o !== el);
  }

  function startGame() {
    initAudio();
    newGame();
    state = "play";
    setOverlay(null);
    hud.classList.remove("hidden");
    typeBar.classList.remove("hidden");
    hudCache = "";
    resize();
    focusInput();
  }

  function focusInput() {
    input.focus({ preventScroll: true });
    // Android WebView sometimes needs a nudge from native code to raise the keyboard.
    try { window.AndroidBridge && window.AndroidBridge.showKeyboard(); } catch { /* not in app */ }
  }

  function pause() {
    if (state !== "play") return;
    state = "pause";
    setOverlay(pauseEl);
  }
  function resume() {
    if (state !== "pause") return;
    state = "play";
    setOverlay(null);
    initAudio();
    focusInput();
    last = performance.now();
  }

  function gameOver() {
    state = "over";
    input.blur();
    const minutes = Math.max(G.playTime, 1) / 60;
    const wpm = Math.round(G.wordChars / 5 / minutes);
    const acc = G.typedChars ? Math.round(100 * (1 - G.errorChars / G.typedChars)) : 100;
    const bestKey = `best_${difficulty}`;
    const best = store.get(bestKey, { score: 0, wpm: 0 });
    const isNew = G.score > best.score;
    if (isNew) store.set(bestKey, { score: G.score, wpm, wave: G.wave });
    $("stats").innerHTML = `
      ${isNew ? '<div class="new">NEW BEST!</div>' : ""}
      <span>Score</span><b>${G.score.toLocaleString()}</b>
      <span>Wave reached</span><b>${G.wave}</b>
      <span>Zombies</span><b>${G.kills}</b>
      <span>Speed</span><b>${wpm} WPM</b>
      <span>Accuracy</span><b>${clamp(acc, 0, 100)}%</b>
      <span>Best combo</span><b>${G.bestCombo}</b>`;
    const missed = [...G.missed].slice(0, 16);
    $("practice").innerHTML = missed.length
      ? `Practice these:<br>${missed.map(w => `<span>${w}</span>`).join("")}` : "";
    hud.classList.add("hidden");
    typeBar.classList.add("hidden");
    setOverlay(overEl);
    resize();
  }

  function toMenu() {
    state = "menu"; G = null;
    hud.classList.add("hidden"); typeBar.classList.add("hidden");
    input.blur();
    setOverlay(menu);
    showBest();
    resize();
  }

  function showBest() {
    const b = store.get(`best_${difficulty}`, null);
    $("best").textContent = b ? `Best (${difficulty}): ${b.score.toLocaleString()} pts · ${b.wpm} WPM` : "";
  }

  // ---------- Events ----------
  input.addEventListener("input", onInput);
  input.addEventListener("keydown", onKeyDown);
  input.addEventListener("blur", () => {
    // Keyboard closed (e.g. Android back button) → pause instead of letting zombies eat you.
    setTimeout(() => { if (state === "play" && document.activeElement !== input) pause(); }, 150);
  });
  canvas.addEventListener("pointerdown", () => { if (state === "play") focusInput(); });
  $("start-btn").addEventListener("click", startGame);
  $("again-btn").addEventListener("click", startGame);
  $("menu-btn").addEventListener("click", toMenu);
  $("quit-btn").addEventListener("click", toMenu);
  $("resume-btn").addEventListener("click", resume);
  $("pause-btn").addEventListener("pointerdown", (e) => { e.preventDefault(); pause(); });
  document.querySelectorAll(".difficulty button").forEach(b => b.addEventListener("click", () => {
    difficulty = b.dataset.diff;
    document.querySelectorAll(".difficulty button").forEach(x => x.classList.toggle("selected", x === b));
    showBest();
  }));
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

  // ---------- Main loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state === "play") update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // Test hook for automated checks (harmless in production).
  window.__game = { get G() { return G; }, get state() { return state; } };

  resize();
  showBest();
  requestAnimationFrame(frame);
})();
