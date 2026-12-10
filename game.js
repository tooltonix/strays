// Kistensprung – Spaß-Variante von Strays (gleiche Mechanik, neue Figur und Hindernisse).
// Nur die Tempo-Regel ist übernommen (siehe SPEC.md); alles andere ist eigener Entwurf.
(() => {
  'use strict';

  // --- Rule from the analysis (SPEC.md, section "Borrowed rule") ---
  const RULE = { start: 6, incrementPerStep: 0.001, maximum: 13 };
  const STEP_MS = 1000 / 60; // fixed tick, independent of the display refresh rate

  // --- Freely chosen game values ---
  const WIDTH = 720;
  const HEIGHT = 300;
  const GROUND_Y = 270;
  const GRAVITY = 0.65;
  const JUMP_VELOCITY = -13;
  const SCALE = 2; // Figur und Hindernisse werden doppelt so groß gezeichnet
  const COLORS = {
    ground: '#ab4b08', text: '#f2eee9', accent: '#ff6b01',
    hair: '#b8b4ae', hairDark: '#8d8983', skin: '#e2b08f', coat: '#3c4250', coatEdge: '#5d6577',
    shirt: '#e6ecef', collar: '#c9c4bb', trousers: '#262a33', shoe: '#14161b',
    glass: '#7a3f12', glassHi: '#b0672b', label: '#efe3c0', cap: '#d9b23a',
    crate: '#c9a227', crateDark: '#8f7316', bag: '#4b4f55', bagHi: '#6c7178', can: '#9aa3ad',
  };
  // Hindernisarten: Breite und Höhe in Pixeln
  const OBSTACLES = [
    { kind: 'flasche', width: 10, height: 30 },
    { kind: 'flaschen', width: 26, height: 30 },
    { kind: 'kiste', width: 30, height: 26 },
    { kind: 'tonne', width: 22, height: 28 },
    { kind: 'muellsack', width: 30, height: 26 },
    { kind: 'dose', width: 12, height: 16 },
  ];

  const playfield = document.getElementById('playfield');
  const ctx = playfield.getContext('2d');
  const slider = document.getElementById('slider');
  const readout = document.getElementById('readout');
  const gauge = document.getElementById('gauge');
  const status = document.getElementById('status');

  const state = {
    phase: 'ready', // ready | running | over
    speed: RULE.start,
    startSpeed: RULE.start,
    score: 0,
    cat: { x: 60, y: GROUND_Y, vy: 0, width: 28 * SCALE, height: 50 * SCALE },
    boxes: [],
    distanceToNext: 0,
    groundOffset: 0,
  };

  // --- Simulation ---
  function restart() {
    state.phase = 'running';
    state.speed = state.startSpeed;
    state.score = 0;
    state.boxes = [];
    state.distanceToNext = 300;
    state.cat.y = GROUND_Y;
    state.cat.vy = 0;
    announce('Los geht’s.');
  }

  function jump() {
    if (state.phase !== 'running') {
      restart();
      return;
    }
    if (state.cat.y >= GROUND_Y) {
      state.cat.vy = JUMP_VELOCITY;
      sounds.jump();
    }
  }

  function step() {
    const cat = state.cat;
    cat.vy += GRAVITY;
    cat.y = Math.min(GROUND_Y, cat.y + cat.vy);
    if (cat.y === GROUND_Y) cat.vy = 0;

    for (const box of state.boxes) box.x -= state.speed;
    state.boxes = state.boxes.filter((box) => box.x + box.width > 0);

    state.distanceToNext -= state.speed;
    if (state.distanceToNext <= 0) {
      const type = OBSTACLES[Math.floor(Math.random() * OBSTACLES.length)];
      state.boxes.push({ x: WIDTH, kind: type.kind, width: type.width * SCALE, height: type.height * SCALE });
      // The gap grows with the speed so jumps stay possible
      state.distanceToNext = state.speed * (55 + Math.random() * 50);
    }

    const hit = collides();
    if (hit) {
      state.phase = 'over';
      sounds.crash(hit.kind);
      announce(`Autsch! ${Math.floor(state.score)} Punkte bei Tempo ${state.speed.toFixed(3)}. Springen für neuen Versuch.`);
      return;
    }

    // Rule 2: increase only without a collision and only below the maximum
    if (state.speed < RULE.maximum) state.speed += RULE.incrementPerStep;

    const before = Math.floor(state.score / 100);
    state.score += state.speed / 10;
    if (Math.floor(state.score / 100) > before) sounds.milestone();
    state.groundOffset = (state.groundOffset + state.speed) % 24;
  }

  function collides() {
    const cat = state.cat;
    const margin = 8; // etwas Nachsicht an den Rändern
    const catLeft = cat.x + margin;
    const catRight = cat.x + cat.width - margin;
    const catBottom = cat.y - margin;
    return state.boxes.find((box) => {
      const top = GROUND_Y - box.height;
      return catRight > box.x && catLeft < box.x + box.width && catBottom > top;
    });
  }

  // --- Drawing ---
  function draw() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    ctx.strokeStyle = COLORS.ground;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y + 1);
    ctx.lineTo(WIDTH, GROUND_Y + 1);
    ctx.stroke();
    for (let x = -state.groundOffset; x < WIDTH; x += 24) {
      ctx.fillStyle = COLORS.ground;
      ctx.fillRect(x, GROUND_Y + 8, 8, 2);
    }

    for (const box of state.boxes) scaled(box.x, GROUND_Y, () => drawBox(box));
    scaled(state.cat.x, state.cat.y, () => drawCat(state.cat));

    ctx.fillStyle = COLORS.text;
    ctx.font = '16px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.floor(state.score)).padStart(5, '0'), WIDTH - 12, 24);

    if (state.phase !== 'running') {
      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.accent;
      ctx.fillText(state.phase === 'ready' ? 'Springen zum Starten' : 'Vorbei – springen für neuen Versuch', WIDTH / 2, 100);
    }
  }

  // Zeichnet um einen Ankerpunkt (Fußpunkt) herum in doppelter Größe
  function scaled(anchorX, anchorY, paint) {
    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.scale(SCALE, SCALE);
    ctx.translate(-anchorX, -anchorY);
    paint();
    ctx.restore();
  }

  function drawCat(figur) {
    const x = figur.x;
    const y = figur.y;
    const running = state.phase === 'running' && figur.y === GROUND_Y;
    const stride = running && Math.floor(state.score / 3) % 2 === 0;
    const airborne = figur.y < GROUND_Y;

    // Beine und Schuhe
    ctx.fillStyle = COLORS.trousers;
    if (airborne) {
      ctx.fillRect(x + 7, y - 14, 5, 10);
      ctx.fillRect(x + 15, y - 14, 5, 8);
    } else {
      ctx.fillRect(x + (stride ? 5 : 8), y - 14, 5, 13);
      ctx.fillRect(x + (stride ? 17 : 14), y - 14, 5, 13);
    }
    ctx.fillStyle = COLORS.shoe;
    if (airborne) {
      ctx.fillRect(x + 6, y - 5, 8, 3);
      ctx.fillRect(x + 15, y - 7, 8, 3);
    } else {
      ctx.fillRect(x + (stride ? 4 : 7), y - 3, 8, 3);
      ctx.fillRect(x + (stride ? 17 : 14), y - 3, 8, 3);
    }

    // Mantel mit hellem Kragen und Shirt
    ctx.fillStyle = COLORS.coat;
    ctx.fillRect(x + 3, y - 36, 22, 24);
    ctx.strokeStyle = COLORS.coatEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 3.5, y - 35.5, 21, 23);
    ctx.fillStyle = COLORS.collar;
    ctx.fillRect(x + 10, y - 36, 9, 3);
    ctx.fillStyle = COLORS.shirt;
    ctx.beginPath();
    ctx.moveTo(x + 11, y - 34);
    ctx.lineTo(x + 18, y - 34);
    ctx.lineTo(x + 14.5, y - 24);
    ctx.fill();
    ctx.fillStyle = COLORS.shoe;
    ctx.fillRect(x + 14, y - 21, 2, 2); // Knöpfe
    ctx.fillRect(x + 14, y - 16, 2, 2);

    // Arm (schwingt beim Laufen), Hand
    ctx.fillStyle = COLORS.coat;
    ctx.fillRect(x + (stride ? 20 : 22), y - 33, 6, 14);
    ctx.fillStyle = COLORS.skin;
    ctx.fillRect(x + (stride ? 20 : 22), y - 19, 6, 4);

    // Kopf
    ctx.fillStyle = COLORS.skin;
    ctx.fillRect(x + 10, y - 48, 13, 12);
    ctx.fillRect(x + 22, y - 44, 2, 3); // Nase

    // Grauer Bart
    ctx.fillStyle = COLORS.hair;
    ctx.fillRect(x + 10, y - 41, 14, 6);
    ctx.fillRect(x + 12, y - 36, 10, 3);
    ctx.fillStyle = COLORS.hairDark;
    ctx.fillRect(x + 17, y - 42, 6, 1); // Schnurrbart
    ctx.fillStyle = '#a8574a';
    ctx.fillRect(x + 19, y - 40, 3, 1); // Mund

    // Wilde graue Locken, wehen beim Springen nach hinten
    const flow = airborne ? 3 : 0;
    ctx.fillStyle = COLORS.hair;
    const curls = [
      [12, -50, 5], [18, -52, 5], [23, -49, 4], [7, -47, 5],
      [5 - flow, -42, 5], [6 - flow, -37, 4], [2 - flow, -45, 3], [13, -54, 3],
    ];
    for (const [cx, cy, r] of curls) {
      ctx.beginPath();
      ctx.arc(x + cx, y + cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = COLORS.hairDark;
    ctx.fillRect(x + 8 - flow, y - 52, 2, 2);
    ctx.fillRect(x + 16, y - 55, 2, 2);
    ctx.fillRect(x + 3 - flow, y - 40, 2, 2);

    // Auge mit müdem Lid
    ctx.fillStyle = '#2f5d7a';
    ctx.fillRect(x + 19, y - 45, 2, 2);
    ctx.fillStyle = COLORS.hairDark;
    ctx.fillRect(x + 18, y - 46, 4, 1);
  }

  function drawBottle(x, bottom, height) {
    const neck = Math.round(height * 0.35);
    ctx.fillStyle = COLORS.glass;
    ctx.fillRect(x, bottom - height + neck, 10, height - neck);
    ctx.fillRect(x + 3, bottom - height + 2, 4, neck);
    ctx.fillRect(x + 1, bottom - height + neck - 2, 8, 2); // Schulter
    ctx.fillStyle = COLORS.cap;
    ctx.fillRect(x + 2, bottom - height, 6, 3);
    ctx.fillStyle = COLORS.label;
    ctx.fillRect(x, bottom - height + neck + 6, 10, 7);
    ctx.fillStyle = COLORS.glassHi;
    ctx.fillRect(x + 2, bottom - height + neck + 1, 1, 4);
  }

  function drawCrate(x, bottom) {
    const top = bottom - 23;
    // Flaschenhälse oben aus der Kiste
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = COLORS.glass;
      ctx.fillRect(x + 3 + i * 7, top - 3, 4, 3);
      ctx.fillStyle = COLORS.cap;
      ctx.fillRect(x + 3 + i * 7, top - 3, 4, 1);
    }
    ctx.fillStyle = COLORS.crate;
    ctx.fillRect(x, top, 30, 23);
    ctx.strokeStyle = COLORS.crateDark;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, top + 1, 28, 21);
    ctx.fillStyle = COLORS.crateDark;
    ctx.fillRect(x + 10, top + 4, 10, 3); // Griffloch
    ctx.fillStyle = COLORS.label;
    ctx.fillRect(x + 4, top + 10, 22, 9); // Etikett
    ctx.fillStyle = COLORS.glass;
    ctx.font = 'bold 7px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BIER', x + 15, top + 15);
    ctx.textBaseline = 'alphabetic';
  }

  function drawBox(obstacle) {
    const x = obstacle.x;
    switch (obstacle.kind) {
      case 'flasche':
        drawBottle(x, GROUND_Y, 30);
        break;
      case 'flaschen':
        drawBottle(x, GROUND_Y, 26);
        drawBottle(x + 16, GROUND_Y, 30);
        drawBottle(x + 8, GROUND_Y, 22);
        break;
      case 'kiste':
        drawCrate(x, GROUND_Y);
        break;
      case 'tonne': {
        const top = GROUND_Y - 28;
        // Bananenschale und Papier quellen oben heraus
        ctx.fillStyle = '#e8c84a';
        ctx.fillRect(x + 4, top - 2, 6, 3);
        ctx.fillRect(x + 3, top - 4, 2, 3);
        ctx.fillStyle = COLORS.label;
        ctx.fillRect(x + 12, top - 3, 6, 4);
        ctx.fillStyle = COLORS.bagHi;
        ctx.fillRect(x - 1, top, 24, 4); // Deckel
        ctx.fillStyle = COLORS.can;
        ctx.fillRect(x + 1, top + 4, 20, 24);
        ctx.fillStyle = COLORS.bagHi;
        ctx.fillRect(x + 5, top + 7, 2, 18); // Rillen
        ctx.fillRect(x + 10, top + 7, 2, 18);
        ctx.fillRect(x + 15, top + 7, 2, 18);
        ctx.fillStyle = COLORS.shoe;
        ctx.fillRect(x + 2, GROUND_Y - 2, 4, 2); // Räder
        ctx.fillRect(x + 16, GROUND_Y - 2, 4, 2);
        break;
      }
      case 'muellsack': {
        ctx.fillStyle = COLORS.bag;
        ctx.beginPath();
        ctx.ellipse(x + 15, GROUND_Y - 10, 15, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x + 11, GROUND_Y - 19);
        ctx.lineTo(x + 15, GROUND_Y - 26);
        ctx.lineTo(x + 19, GROUND_Y - 19);
        ctx.fill();
        ctx.fillStyle = COLORS.bagHi;
        ctx.fillRect(x + 7, GROUND_Y - 15, 6, 2);
        ctx.fillRect(x + 18, GROUND_Y - 8, 5, 2);
        break;
      }
      case 'dose':
      default:
        ctx.fillStyle = COLORS.can;
        ctx.fillRect(x, GROUND_Y - 16, 12, 16);
        ctx.fillStyle = COLORS.accent;
        ctx.fillRect(x, GROUND_Y - 11, 12, 5);
        ctx.fillStyle = COLORS.bagHi;
        ctx.fillRect(x + 1, GROUND_Y - 16, 10, 2);
        break;
    }
  }

  // --- Töne (Web Audio, alles synthetisch erzeugt, keine Dateien) ---
  const sound = document.getElementById('sound');
  let audio = null;

  function audioContext() {
    if (!sound.checked) return null;
    if (!audio) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return null;
      audio = new Context();
    }
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }

  function tone({ type = 'square', from, to = from, duration, volume = 0.12, delay = 0 }) {
    const ac = audioContext();
    if (!ac) return;
    const start = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(ac.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function noise({ duration, volume = 0.2, filter = 'lowpass', frequency = 800, delay = 0 }) {
    const ac = audioContext();
    if (!ac) return;
    const start = ac.currentTime + delay;
    const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * duration), ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const biquad = ac.createBiquadFilter();
    biquad.type = filter;
    biquad.frequency.value = frequency;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(biquad).connect(gain).connect(ac.destination);
    src.start(start);
  }

  const sounds = {
    jump() {
      tone({ from: 260, to: 620, duration: 0.14, volume: 0.08 });
    },
    milestone() {
      tone({ type: 'triangle', from: 880, duration: 0.08, volume: 0.1 });
      tone({ type: 'triangle', from: 1320, duration: 0.12, volume: 0.1, delay: 0.09 });
    },
    crash(kind) {
      if (kind === 'flasche' || kind === 'flaschen' || kind === 'dose') {
        // Klirren: helle Pings und ein kurzes Splittern
        [2100, 2900, 3700, 2500].forEach((f, i) =>
          tone({ type: 'sine', from: f, to: f * 0.97, duration: 0.25, volume: 0.07, delay: i * 0.04 }));
        noise({ duration: 0.25, volume: 0.15, filter: 'highpass', frequency: 3000 });
      } else if (kind === 'kiste') {
        // Rumms und rasselnde Flaschen
        tone({ type: 'triangle', from: 140, to: 50, duration: 0.3, volume: 0.3 });
        noise({ duration: 0.2, volume: 0.25, frequency: 400 });
        [1800, 2300, 2000].forEach((f, i) =>
          tone({ type: 'sine', from: f, duration: 0.12, volume: 0.05, delay: 0.08 + i * 0.05 }));
      } else {
        // Müll: Rascheln und Scheppern
        noise({ duration: 0.4, volume: 0.2, filter: 'bandpass', frequency: 1200 });
        tone({ type: 'square', from: 220, to: 90, duration: 0.25, volume: 0.06 });
      }
      // Trauriges Wah-wah hinterher
      tone({ type: 'triangle', from: 392, to: 370, duration: 0.25, volume: 0.1, delay: 0.45 });
      tone({ type: 'triangle', from: 330, to: 262, duration: 0.5, volume: 0.1, delay: 0.72 });
    },
  };

  // --- Readout and slider ---
  function updateReadout() {
    readout.value = state.speed.toFixed(3);
    gauge.value = state.speed;
  }

  function announce(text) {
    status.textContent = text;
  }

  slider.addEventListener('input', () => {
    const value = Number(slider.value);
    state.startSpeed = value;
    state.speed = value;
    updateReadout();
  });

  // --- Input ---
  document.addEventListener('keydown', (event) => {
    if (event.target === slider || event.target === sound) return;
    if (event.code === 'Space' || event.code === 'ArrowUp') {
      event.preventDefault();
      jump();
    }
  });
  playfield.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    // preventScroll: focusing a partly hidden canvas must not scroll the page
    playfield.focus({ preventScroll: true });
    jump();
  });

  // --- Main loop with a fixed 60 Hz tick ---
  let lastTime = performance.now();
  let backlog = 0;
  function loop(now) {
    backlog += Math.min(250, now - lastTime); // don't catch up after a tab switch
    lastTime = now;
    while (backlog >= STEP_MS) {
      if (state.phase === 'running') step();
      backlog -= STEP_MS;
    }
    draw();
    updateReadout();
    requestAnimationFrame(loop);
  }

  // Hook for automated tests (read-only, changes nothing)
  window.strays = { get speed() { return state.speed; }, get phase() { return state.phase; } };

  updateReadout();
  requestAnimationFrame(loop);
})();
