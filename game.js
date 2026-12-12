'use strict';

(() => {
  const T = THREE;
  const S = 3;
  const N = 10;
  const G = 2 * N + 1;
  const $ = id => document.getElementById(id);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  const cv = $('c');
  const vh = $('vh');
  const vx = vh.getContext('2d', { willReadFrequently: true });
  const jc = $('js');
  const jx = jc.getContext('2d');

  let ren;
  try {
    ren = new T.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
  } catch (e) {
    document.body.innerHTML = '<p style="padding:30px;color:#c33;font-family:monospace">Browser atau perangkat ini tidak mendukung WebGL.</p>';
    throw e;
  }

  /* Preferences & Persistence */
  const PREFS_KEY = 'lorong97_prefs_v4';
  const prefs = {
    sens: 1.0,
    invertY: false,
    calm: 0,
    muted: false,
    diff: 'normal',
    bestNormal: null,
    bestNightmare: null,
    escapes: 0
  };

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) Object.assign(prefs, JSON.parse(raw));
    } catch {}
  }

  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch {}
  }

  loadPrefs();

  /* Scene & Camera */
  let qh = 156;
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(72, 1, 0.1, 25);
  cam.rotation.order = 'YXZ';
  scene.add(cam);

  scene.background = new T.Color(0x131313);
  scene.fog = new T.FogExp2(0x131313, 0.175);

  const playerAura = new T.PointLight(0xd9d4c5, 0.4, 5.2, 1.9);
  cam.add(playerAura);

  /* Realistic Flashlight with Independent Hand Inertia */
  const flashRig = new T.Object3D();
  scene.add(flashRig);
  const flashLight = new T.SpotLight(0xfff1d0, 2.4, 18, Math.PI / 4.4, 0.62, 1.4);
  flashLight.position.set(0.16, -0.1, 0.04);
  const flashTarget = new T.Object3D();
  flashTarget.position.set(0, -0.04, -1);
  flashRig.add(flashLight);
  flashRig.add(flashTarget);
  flashLight.target = flashTarget;

  /* First-Person PS1 Hand + Flashlight/Camcorder Viewmodel */
  const handRig = new T.Group();
  cam.add(handRig);
  const handSleeveMat = new T.MeshLambertMaterial({ color: 0x26292b, flatShading: true });
  const handSkinMat = new T.MeshLambertMaterial({ color: 0x9b8977, flatShading: true });
  const flashBodyMat = new T.MeshLambertMaterial({ color: 0x1b1b1b, flatShading: true });
  const flashLensMat = new T.MeshBasicMaterial({ color: 0xfff0b8, fog: false });
  const handArm = new T.Mesh(new T.BoxGeometry(0.11, 0.11, 0.42), handSleeveMat);
  handArm.position.set(0, -0.02, 0.14);
  const handPalm = new T.Mesh(new T.BoxGeometry(0.09, 0.08, 0.12), handSkinMat);
  handPalm.position.set(0, 0, -0.08);
  const flashTube = new T.Mesh(new T.CylinderGeometry(0.032, 0.026, 0.22, 6), flashBodyMat);
  flashTube.rotation.x = Math.PI / 2;
  flashTube.position.set(0, 0.03, -0.14);
  const flashHead = new T.Mesh(new T.CylinderGeometry(0.044, 0.032, 0.06, 6), flashBodyMat);
  flashHead.rotation.x = Math.PI / 2;
  flashHead.position.set(0, 0.03, -0.26);
  const flashLens = new T.Mesh(new T.CylinderGeometry(0.038, 0.038, 0.01, 6), flashLensMat);
  flashLens.rotation.x = Math.PI / 2;
  flashLens.position.set(0, 0.03, -0.292);
  handRig.add(handArm, handPalm, flashTube, flashHead, flashLens);
  handRig.position.set(0.24, -0.22, -0.35);

  const ambLight = new T.AmbientLight(0x090909, 1);
  scene.add(ambLight);

  function resize() {
    const h = qh;
    const w = Math.max(120, Math.round(h * (innerWidth / Math.max(1, innerHeight))));
    ren.setSize(w, h, false);
    vh.width = w;
    vh.height = h;
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  /* Procedural PS1 Textures & Affine-Snapped Shader */
  function hw() {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d');
    for (let i = 0; i < 32; i++) {
      for (let j = 0; j < 32; j++) {
        const v = 0.65 + Math.random() * 0.35;
        const L = j < 19;
        x.fillStyle = `rgb(${((L ? 195 : 88) * v) | 0},${((L ? 190 : 104) * v) | 0},${((L ? 170 : 92) * v) | 0})`;
        x.fillRect(i, j, 1, 1);
      }
    }
    x.fillStyle = '#101010';
    x.fillRect(0, 19, 32, 1);
    x.fillStyle = 'rgba(35,18,8,.6)';
    for (let i = 0; i < 7; i++) x.fillRect((Math.random() * 30) | 0, 0, 1 + ((Math.random() * 2) | 0), 8 + ((Math.random() * 22) | 0));
    const t = new T.CanvasTexture(c);
    t.magFilter = t.minFilter = T.NearestFilter;
    return t;
  }

  function ck() {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d');
    for (let i = 0; i < 32; i++) {
      for (let j = 0; j < 32; j++) {
        const v = 0.68 + Math.random() * 0.34;
        const k = ((i >> 4) + (j >> 4)) & 1;
        x.fillStyle = `rgb(${((k ? 158 : 54) * v) | 0},${((k ? 158 : 56) * v) | 0},${((k ? 148 : 52) * v) | 0})`;
        x.fillRect(i, j, 1, 1);
      }
    }
    const t = new T.CanvasTexture(c);
    t.magFilter = t.minFilter = T.NearestFilter;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(G * 3, G * 3);
    return t;
  }

  function mk(a, rep) {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d');
    for (let i = 0; i < 32; i++) {
      for (let j = 0; j < 32; j++) {
        const v = 0.55 + Math.random() * 0.45;
        x.fillStyle = `rgb(${(a[0] * v) | 0},${(a[1] * v) | 0},${(a[2] * v) | 0})`;
        x.fillRect(i, j, 1, 1);
      }
    }
    x.fillStyle = 'rgba(85,0,0,.55)';
    for (let i = 0; i < 5; i++) x.fillRect((Math.random() * 30) | 0, 0, 2, 6 + ((Math.random() * 20) | 0));
    const t = new T.CanvasTexture(c);
    t.magFilter = t.minFilter = T.NearestFilter;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(rep, rep);
    return t;
  }

  function snap(m, affine) {
    m.onBeforeCompile = s => {
      let v = s.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\ngl_Position.xy=floor(gl_Position.xy/gl_Position.w*vec2(110.,66.)+.5)/vec2(110.,66.)*gl_Position.w;' +
        (affine ? 'vAW=gl_Position.w;vUv*=gl_Position.w;' : '')
      );
      if (affine) {
        v = v.replace('#include <common>', '#include <common>\nvarying float vAW;');
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vAW;')
          .replace('#include <map_fragment>', 'vec4 texelColor=texture2D(map,vUv/vAW);texelColor=mapTexelToLinear(texelColor);diffuseColor*=texelColor;');
      }
      s.vertexShader = v;
    };
    return m;
  }

  const wm = snap(new T.MeshLambertMaterial({ map: hw(), flatShading: true }), 1);
  const fm = snap(new T.MeshLambertMaterial({ map: ck(), flatShading: true }), 1);
  const cm = snap(new T.MeshLambertMaterial({ map: mk([64, 82, 72], G), flatShading: true }), 1);

  const world = new T.Group();
  scene.add(world);
  const wg = new T.BoxGeometry(S, S, S, 2, 2, 2);

  /* Articulated PS1 Multi-Limb Enemy Model (Subjek 09) */
  function mkEnemy3() {
    const e = new T.Group();
    const sk = snap(new T.MeshLambertMaterial({ color: 0xa6a092, flatShading: true }));
    const gn = snap(new T.MeshLambertMaterial({ color: 0xc9c4b4, flatShading: true }));
    const hr = new T.MeshBasicMaterial({ color: 0x040404 });
    const ey = new T.MeshBasicMaterial({ color: 0xfff5ee, fog: false });
    const ir = new T.MeshBasicMaterial({ color: 0xbb0000, fog: false });
    const bl = new T.MeshBasicMaterial({ color: 0x2a0404 });
    const a = (g, m, x, y, z, p) => {
      const o = new T.Mesh(g, m);
      o.position.set(x, y, z);
      (p || e).add(o);
      return o;
    };

    /* Articulated Legs (Hip Pivots) */
    const mkLeg = x => {
      const hip = new T.Group();
      hip.position.set(x, 1.08, 0);
      e.add(hip);
      a(new T.BoxGeometry(0.08, 0.56, 0.08), sk, 0, -0.28, 0, hip);
      a(new T.BoxGeometry(0.07, 0.56, 0.07), sk, 0, -0.82, 0.02, hip);
      return hip;
    };
    e.legL = mkLeg(-0.12);
    e.legR = mkLeg(0.12);

    const up = new T.Group();
    up.position.y = 1.08;
    up.rotation.x = 0.42;
    e.add(up);
    e.upper = up;

    /* Tattered bloodied hospital gown */
    a(new T.CylinderGeometry(0.18, 0.34, 1.25, 6), gn, 0, 0.55, 0, up);
    a(new T.BoxGeometry(0.14, 0.32, 0.025), bl, 0.08, 0.48, 0.3, up);
    a(new T.BoxGeometry(0.22, 0.18, 0.025), bl, -0.09, 0.12, 0.33, up);

    /* Articulated Arms (Shoulder Pivots) */
    const mkArm = s => {
      const sh = new T.Group();
      sh.position.set(s * 0.25, 1.06, 0.05);
      up.add(sh);
      const ar = a(new T.BoxGeometry(0.065, 1.55, 0.065), sk, s * 0.04, -0.72, 0.02, sh);
      ar.rotation.z = s * 0.06;
      a(new T.BoxGeometry(0.11, 0.28, 0.05), bl, s * 0.06, -1.55, 0.06, sh);
      return sh;
    };
    e.armL = mkArm(-1);
    e.armR = mkArm(1);

    const h = new T.Group();
    h.position.set(0, 1.28, 0.13);
    up.add(h);
    e.head = h;
    a(new T.SphereGeometry(0.21, 6, 5), sk, 0, 0, 0, h).scale.y = 1.32;

    for (let i = 0; i < 24; i++) {
      const t = (i / 23) * Math.PI * 2;
      const hh = 0.75 + Math.random() * 0.75;
      a(new T.BoxGeometry(0.035, hh, 0.035), hr, Math.cos(t) * 0.21, -hh / 2 + 0.16, Math.sin(t) * 0.2, h);
    }
    for (let i = 0; i < 6; i++) {
      a(new T.BoxGeometry(0.03, 0.52 + Math.random() * 0.4, 0.03), hr, (i - 2.5) * 0.07, -0.1, 0.22, h);
    }

    [-0.075, 0.075].forEach(x => {
      a(new T.BoxGeometry(0.065, 0.036, 0.02), ey, x, 0.06, 0.235, h);
      a(new T.BoxGeometry(0.018, 0.022, 0.025), ir, x, 0.06, 0.242, h);
    });

    const jaw = new T.Mesh(new T.BoxGeometry(0.14, 0.12, 0.04), new T.MeshBasicMaterial({ color: 0x050101 }));
    jaw.position.set(0, -0.12, 0.215);
    h.add(jaw);
    e.jaw = jaw;
    for (let i = 0; i < 7; i++) {
      a(new T.BoxGeometry(0.015, 0.042, 0.015), ey, (i - 3) * 0.024, -0.09, 0.238, h);
    }
    return e;
  }

  const en = mkEnemy3();
  const gh = mkEnemy3();
  const crawler = mkEnemy3();
  crawler.rotation.x = Math.PI * 0.45;
  crawler.scale.set(0.85, 0.85, 0.85);
  scene.add(en, gh, crawler);
  gh.visible = false;
  crawler.visible = false;

  /* Dust Motes */
  const dN = 260;
  const dp = new Float32Array(dN * 3);
  for (let i = 0; i < dN; i++) {
    dp[i * 3] = Math.random() * 12 - 6;
    dp[i * 3 + 1] = Math.random() * 3;
    dp[i * 3 + 2] = Math.random() * 12 - 6;
  }
  const dm = new T.BufferGeometry();
  dm.setAttribute('position', new T.BufferAttribute(dp, 3));
  const dust = new T.Points(dm, new T.PointsMaterial({ color: 0xd0d0d0, size: 0.07, transparent: true, opacity: 0.72 }));
  dust.frustumCulled = false;
  scene.add(dust);

  /* Game State */
  let lockers = [], lamps = [], stairs = [], doors = [], dolls = [], batteries = [], notes = [], hangs = [], puddles = [], wheelchairs = [];
  let exitM = null, exitLightMat = null;
  let hidden = 0, hl = null, hy = 0, crouch = false, eyeH = 1.55;
  let nearL = null, nearD = null, nearN = null, knk = 0, talkT = 8;
  let bobT = 0, rollS = 0, gpA = false, gpF = false, gpC = false;
  let g, dist, state = 'menu', P = { x: 0, z: 0 }, yaw = 0, pitch = 0;
  let flashYaw = 0, flashPitch = 0, handClickT = 0, handReloadT = 0;
  let got = 0, notesRead = 0, tm = 0, evT = 16, blackT = 0, shake = 0, scareT = 0, scareD = 1;
  let hb = 0, near = 0, dread = 0, bw = 0, emfLevel = 1, emfBeepT = 0;
  let sprint = 0, stam = 1, tired = 0, flashOn = true, nvOn = false, battery = 1;
  let breathStam = 1, breathTired = false, holdingBreath = false, noiseLevel = 0;
  let stepT = 0, fk = 0, ambT = 5, pt = '';
  let jv = [0, 0], keys = {}, noteOpen = false, stairCD = 0;
  let crawlState = { active: false, x: 0, z: 0, vx: 0, vz: 0, t: 0 };

  /* Realistic Monster AI State */
  let aiState = 'patrol';
  let aiGoal = [1, 1];
  let aiGoalStr = '';
  let aiDist = null;
  let aiPauseT = 0;
  let aiLostSightT = 0;
  let lastSeenPos = null;
  let lastKnownLocker = null;
  let checkLockerRef = null;
  let checkTimer = 0;
  let checkMaxTimer = 6.5;
  let checkBangCooldown = 0;
  let checkBaitT = 0;
  let checkBaitBack = false;
  let lockerCheckCD = 0;
  let dashS = 0, dashT = 0, lt = 5, enStepT = 0, enBreathT = 0, headTwitch = 0;

  /* Pointer-Lock-Free PC Camera State (Alt Toggles Mouse Free / Active) */
  const hasFinePointer = matchMedia('(any-pointer: fine)').matches;
  let touchMode = !hasFinePointer;
  let mouseUnlocked = false; // false = mouse moves camera, Alt unlocks cursor anytime!
  let hasMousePos = false;
  let lastMouseX = 0, lastMouseY = 0;

  /* Timer Registry */
  const activeTimers = new Set();
  const activeIntervals = new Set();
  function addTimer(fn, ms) {
    const id = setTimeout(() => { activeTimers.delete(id); fn(); }, ms);
    activeTimers.add(id);
    return id;
  }
  function addInterval(fn, ms) {
    const id = setInterval(fn, ms);
    activeIntervals.add(id);
    return id;
  }
  function clearAsync() {
    activeTimers.forEach(clearTimeout);
    activeTimers.clear();
    activeIntervals.forEach(clearInterval);
    activeIntervals.clear();
  }

  /* Helpers */
  const mc = {};
  const lm = c => mc[c] || (mc[c] = snap(new T.MeshLambertMaterial({ color: c, flatShading: true })));
  const bx = (w, h, d, c, x, y, z) => {
    const o = new T.Mesh(new T.BoxGeometry(w, h, d), lm(c));
    o.position.set(x, y, z);
    return o;
  };
  const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
  const solid = (x, z) => g[Math.floor(z / S)]?.[Math.floor(x / S)] !== 0;
  const hit = (x, z, r) => solid(x - r, z - r) || solid(x + r, z - r) || solid(x - r, z + r) || solid(x + r, z + r);

  function hasLOS(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) return true;
    const stepsN = Math.ceil(len / 0.35);
    for (let i = 1; i < stepsN; i++) {
      const t = i / stepsN;
      if (solid(x1 + dx * t, z1 + dz * t)) return false;
    }
    return true;
  }

  function bfs(sx, sy) {
    const d = Array.from({ length: G }, () => Array(G).fill(-1));
    if (g[sy]?.[sx] !== 0) return d;
    d[sy][sx] = 0;
    const q = [[sx, sy]];
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i];
      for (const [a, b] of dirs) {
        const nx = x + a, ny = y + b;
        if (g[ny]?.[nx] === 0 && d[ny][nx] < 0) {
          d[ny][nx] = d[y][x] + 1;
          q.push([nx, ny]);
        }
      }
    }
    return d;
  }

  function setAiGoal(gx, gy) {
    const key = gx + ',' + gy;
    if (key !== aiGoalStr || !aiDist) {
      aiGoal = [gx, gy];
      aiGoalStr = key;
      aiDist = bfs(gx, gy);
    }
  }

  function pickPatrolGoal() {
    const ex = Math.floor(en.position.x / S);
    const ey = Math.floor(en.position.z / S);
    const choices = [];
    for (let y = 1; y < G - 1; y++) {
      for (let x = 1; x < G - 1; x++) {
        if (g[y][x] === 0 && Math.hypot(x - ex, y - ey) >= 6) choices.push([x, y]);
      }
    }
    if (choices.length) {
      const [gx, gy] = choices[(Math.random() * choices.length) | 0];
      setAiGoal(gx, gy);
    }
  }

  function gen() {
    g = Array.from({ length: G }, () => Array(G).fill(1));
    const st = [[1, 1]];
    g[1][1] = 0;
    while (st.length) {
      const [x, y] = st[st.length - 1];
      const d = dirs
        .map(([a, b]) => [a * 2, b * 2])
        .sort(() => Math.random() - 0.5)
        .filter(([a, b]) => {
          const nx = x + a, ny = y + b;
          return nx > 0 && ny > 0 && nx < G - 1 && ny < G - 1 && g[ny][nx];
        });
      if (!d.length) { st.pop(); continue; }
      const [a, b] = d[0];
      g[y + b / 2][x + a / 2] = 0;
      g[y + b][x + a] = 0;
      st.push([x + a, y + b]);
    }
    for (let i = 0; i < 16; i++) {
      const x = 1 + ((Math.random() * (G - 2)) | 0);
      const y = 1 + ((Math.random() * (G - 2)) | 0);
      if (g[y][x] && (x % 2) !== (y % 2)) g[y][x] = 0;
    }
  }

  function sign(txt, x, y, dx, dz, col = '#a00') {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 64;
    const q = c.getContext('2d');
    q.font = 'bold 13px Courier New';
    q.fillStyle = col;
    q.textAlign = 'center';
    q.fillText(txt, 64, 36);
    const t = new T.CanvasTexture(c);
    t.magFilter = t.minFilter = T.NearestFilter;
    const m = new T.Mesh(new T.PlaneGeometry(2, 1), new T.MeshBasicMaterial({ map: t, transparent: true }));
    m.position.set((x + 0.5) * S + dx * (S / 2 - 0.03), 1.65, (y + 0.5) * S + dz * (S / 2 - 0.03));
    m.rotation.y = Math.atan2(-dx, -dz);
    world.add(m);
  }

  function door(o, a, b, n) {
    const c = document.createElement('canvas');
    c.width = 48; c.height = 96;
    const x = c.getContext('2d');
    x.fillStyle = '#4a4d46'; x.fillRect(0, 0, 48, 96);
    x.fillStyle = '#2a2c28'; x.fillRect(3, 3, 42, 90);
    x.fillStyle = '#0a0a0a'; x.fillRect(14, 14, 20, 22);
    x.fillStyle = '#777';
    for (let i = 0; i < 4; i++) x.fillRect(17 + i * 5, 14, 2, 22);
    x.fillStyle = '#bbb'; x.fillRect(14, 44, 20, 9);
    x.fillStyle = '#000'; x.font = '8px monospace'; x.fillText(n, 17, 51);
    x.fillStyle = 'rgba(80,0,0,.5)'; x.fillRect(32, 60, 3, 25);
    const t = new T.CanvasTexture(c);
    t.magFilter = t.minFilter = T.NearestFilter;
    const m = new T.Mesh(new T.PlaneGeometry(1.3, 2.4), new T.MeshLambertMaterial({ map: t }));
    const th = Math.atan2(-a, -b);
    const px = (o[0] + 0.5) * S + a * (S / 2 - 0.04);
    const pz = (o[1] + 0.5) * S + b * (S / 2 - 0.04);
    const xw = [Math.cos(th), -Math.sin(th)];
    const pv = new T.Group();
    const v = new T.Mesh(new T.PlaneGeometry(1.3, 2.4), new T.MeshBasicMaterial({ color: 0 }));
    v.position.set(px + a * 0.035, 1.2, pz + b * 0.035);
    v.rotation.y = th;
    world.add(v);
    pv.position.set(px - xw[0] * 0.65, 1.2, pz - xw[1] * 0.65);
    pv.rotation.y = th;
    m.position.set(0.65, 0, 0);
    pv.add(m);
    world.add(pv);
    doors.push({
      pv, th, x: px, z: pz, a, b, open: 0, rattleT: 0,
      fate: ['empty', 'scare', 'eyes', 'locked', 'battery'][Math.random() * 5 | 0]
    });
  }

  function decor(open) {
    hangs.length = 0;
    puddles = [];
    const sh = open.slice().sort(() => Math.random() - 0.5);
    const wl = o => dirs.filter(([a, b]) => g[o[1] + b][o[0] + a] === 1);

    sh.slice(0, 6).forEach(o => {
      const d = wl(o);
      if (!d.length) return;
      const [a, b] = d[0];
      const K = new T.Group();
      K.add(
        bx(0.02, 0.7, 0.02, 0x222222, 0, -0.35, 0),
        bx(0.34, 0.9, 0.2, 0xc9c4b4, 0, -1.15, 0),
        bx(0.2, 0.22, 0.2, 0x9a968a, 0, -1.72, 0.04),
        bx(0.07, 0.85, 0.07, 0x9a968a, -0.22, -1.2, 0),
        bx(0.07, 0.85, 0.07, 0x9a968a, 0.22, -1.2, 0),
        bx(0.09, 0.8, 0.09, 0x9a968a, -0.08, -2.05, 0),
        bx(0.09, 0.8, 0.09, 0x9a968a, 0.08, -2.05, 0)
      );
      K.position.set((o[0] + 0.5) * S + a * (S / 2 - 0.55), 2.95, (o[1] + 0.5) * S + b * (S / 2 - 0.55));
      K.rotation.y = Math.random() * 6;
      world.add(K);
      hangs.push(K);
    });

    sh.slice(6, 18).forEach(o => {
      const px = (o[0] + 0.5) * S + (Math.random() - 0.5) * 0.6;
      const pz = (o[1] + 0.5) * S + (Math.random() - 0.5) * 0.6;
      const pd = new T.Mesh(
        new T.CircleGeometry(0.45 + Math.random() * 0.35, 7),
        new T.MeshBasicMaterial({ color: 0x2b0404, transparent: true, opacity: 0.78 })
      );
      pd.rotation.x = -Math.PI / 2;
      pd.position.set(px, 0.015, pz);
      world.add(pd);
      puddles.push({ x: px, z: pz, cd: 0 });
    });

    sh.slice(18, 38).forEach(o => {
      const d = wl(o);
      if (!d.length) return;
      const [a, b] = d[0];
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const x = c.getContext('2d');
      x.fillStyle = 'rgba(42,0,0,.88)';
      if (Math.random() < 0.5) {
        x.fillRect(10, 12, 12, 11);
        for (let i = 0; i < 5; i++) x.fillRect(8 + i * 3, 4 + (i % 2) * 2, 2, 9);
        x.fillRect(5, 16, 4, 2);
      } else {
        for (let i = 0; i < 6; i++) {
          const h = 6 + ((Math.random() * 24) | 0);
          x.fillRect(4 + i * 5, 2, 2, h);
          x.fillRect(3 + i * 5, 2, 4, 3);
        }
      }
      const t = new T.CanvasTexture(c);
      t.magFilter = t.minFilter = T.NearestFilter;
      const m = new T.Mesh(new T.PlaneGeometry(0.95, 0.95), new T.MeshBasicMaterial({ map: t, transparent: true }));
      m.position.set((o[0] + 0.5) * S + a * (S / 2 - 0.03), 1 + Math.random(), (o[1] + 0.5) * S + b * (S / 2 - 0.03));
      m.rotation.y = Math.atan2(-a, -b);
      world.add(m);
    });
  }

  const NOTES = [
    {
      title: 'CATATAN PERAWAT — 11 DES 1997',
      body: 'Subjek 09 (Sari W.) berburu lewat penglihatan dan SUARA.\n\nSaat awal kamu masuk bangsal, dia berpatroli di lorong gelap tanpa tahu posisimu. Berlari, menggedor pintu terkunci, atau menginjak genangan darah akan memanggilnya.'
    },
    {
      title: 'PROTOKOL LOKER & NAPAS',
      body: 'Jika Subjek 09 melihatmu masuk ke loker, dia AKAN MENGINGAT dan mendatanginya!\n\nDia tidak bisa membuka pintu baja loker, tapi dia akan mengintai di luar celah. Tahan napasmu [SPASI] agar dia kehilangan jejak suaramu.'
    },
    {
      title: 'SENTER, NIGHT VISION & BATERAI',
      body: 'Senter [Q / Klik Kanan] dan Night Vision IR [V] memakan baterai camcorder.\n\nCari baterai kuning-merah yang bercahaya di lorong atau balik pintu ruangan agar tidak terjebak dalam gelap total!'
    },
    {
      title: 'SENSOR EMF & P.T. ANOMALI',
      body: 'Perhatikan meteran EMF di kanan bawah! EMF 4-5 dan suhu minus menandakan dia berada sangat dekat.\n\nJika mendengar langkah basah di belakang tengkuk dan bisikan "Jangan menoleh"... lari lurus, JANGAN berbalik!'
    }
  ];

  function spawnBattery(x, z) {
    const B = new T.Group();
    const body = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 0.28, 7), new T.MeshBasicMaterial({ color: 0xe6ba2e }));
    const band = new T.Mesh(new T.CylinderGeometry(0.093, 0.093, 0.09, 7), new T.MeshBasicMaterial({ color: 0xb52424 }));
    band.position.y = 0.07;
    const cap = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 0.04, 6), new T.MeshBasicMaterial({ color: 0xffffff, fog: false }));
    cap.position.y = 0.16;
    const halo = new T.Mesh(new T.RingGeometry(0.14, 0.19, 8), new T.MeshBasicMaterial({ color: 0xffd24d, side: T.DoubleSide, transparent: true, opacity: 0.65, fog: false }));
    halo.rotation.x = Math.PI / 2;
    halo.position.y = -0.18;
    B.add(body, band, cap, halo);
    B.position.set(x, 0.45, z);
    world.add(B);
    batteries.push(B);
  }

  function props(open, exCell) {
    lockers = []; lamps = []; stairs = []; doors = []; batteries = []; notes = []; wheelchairs = [];
    const usedProps = new Set([`1,1`, `${exCell[0]},${exCell[1]}`]);
    const sh = () => open.slice().sort(() => Math.random() - 0.5);
    const cx = o => (o[0] + 0.5) * S;
    const cz = o => (o[1] + 0.5) * S;
    const wd = o => dirs.filter(([a, b]) => g[o[1] + b][o[0] + a] === 1);
    const notExit = o => o[0] !== exCell[0] || o[1] !== exCell[1];
    const cellKey = o => `${o[0]},${o[1]}`;

    sh().slice(0, 20).forEach(o => {
      const m = new T.Mesh(new T.BoxGeometry(1.2, 0.05, 0.25), new T.MeshBasicMaterial({ color: 0xffffff }));
      m.position.set(cx(o), 2.95, cz(o));
      world.add(m);
      lamps.push({ mesh: m, x: cx(o), z: cz(o), dead: Math.random() < 0.2 });
    });

    sh().filter(o => !usedProps.has(cellKey(o))).forEach(o => {
      if (lockers.length >= 10) return;
      const d = wd(o);
      if (!d.length) return;
      usedProps.add(cellKey(o));
      const [a, b] = d[0];
      const L = new T.Group();
      L.add(bx(0.9, 2.1, 0.7, 0x62665e, 0, 1.05, 0));
      for (let i = 0; i < 5; i++) L.add(bx(0.5, 0.04, 0.02, 0x050505, 0, 1.6 + i * 0.08, 0.36));
      L.position.set(cx(o) + a * (S / 2 - 0.45), 0, cz(o) + b * (S / 2 - 0.45));
      L.rotation.y = Math.atan2(-a, -b);
      world.add(L);
      lockers.push({ x: L.position.x, z: L.position.z, a, b, gx: o[0], gy: o[1], known: false, suspicion: 0 });
    });

    sh().filter(notExit).slice(0, 16).forEach((o, i) => {
      const d = wd(o);
      if (d.length) door(o, d[d.length - 1][0], d[d.length - 1][1], ['13', '204', 'ISO', 'B7', '9', '31', 'XII', '4'][i % 8]);
    });

    sh().filter(o => !usedProps.has(cellKey(o))).slice(0, 8).forEach((o, idx) => {
      const d = wd(o);
      if (!d.length) return;
      usedProps.add(cellKey(o));
      const [a, b] = d[0];
      const K = new T.Group();
      if (idx % 2 === 0) {
        K.add(
          bx(0.8, 0.08, 1.9, 0xcfcbbf, 0, 0.85, 0),
          bx(0.6, 0.14, 1.1, 0xe6e2d6, 0, 0.97, 0.1),
          bx(0.24, 0.02, 0.42, 0x3b0606, 0.08, 1.05, 0.2)
        );
        [[-0.35, -0.8], [0.35, -0.8], [-0.35, 0.8], [0.35, 0.8]].forEach(([x, z]) =>
          K.add(bx(0.05, 0.8, 0.05, 0x555555, x, 0.4, z))
        );
        K.position.set(cx(o) + a * (S / 2 - 0.7), 0, cz(o) + b * (S / 2 - 0.7));
        K.rotation.y = a ? 0 : Math.PI / 2;
      } else {
        K.add(
          bx(0.52, 0.06, 0.5, 0x262626, 0, 0.48, 0),
          bx(0.52, 0.55, 0.06, 0x262626, 0, 0.78, -0.22),
          bx(0.06, 0.55, 0.55, 0x555555, -0.29, 0.35, 0),
          bx(0.06, 0.55, 0.55, 0x555555, 0.29, 0.35, 0)
        );
        K.position.set(cx(o) + a * (S / 2 - 0.75), 0, cz(o) + b * (S / 2 - 0.75));
        K.rotation.y = Math.random() * 6;
        wheelchairs.push({ mesh: K, moved: false, spinT: 0 });
      }
      world.add(K);
    });

    /* 7 Batteries scattered across ward */
    sh().filter(o => o[2] >= 2 && notExit(o)).slice(0, 7).forEach(o => {
      spawnBattery(cx(o) + (Math.random() - 0.5) * 0.65, cz(o) + (Math.random() - 0.5) * 0.65);
    });

    /* 4 Lore Notes */
    sh().filter(o => o[2] >= 2 && notExit(o)).slice(0, NOTES.length).forEach((o, i) => {
      const p = new T.Mesh(
        new T.PlaneGeometry(0.32, 0.4),
        new T.MeshBasicMaterial({ color: 0xe8e0c8, side: T.DoubleSide })
      );
      p.rotation.x = -Math.PI / 2;
      p.rotation.z = Math.random() * 0.8 - 0.4;
      p.position.set(cx(o), 0.06, cz(o));
      world.add(p);
      notes.push({ mesh: p, x: cx(o), z: cz(o), read: false, data: NOTES[i] });
    });

    const de = open
      .filter(o => o[2] > 3 && dirs.filter(([a, b]) => g[o[1] + b][o[0] + a] === 0).length === 1 && !usedProps.has(cellKey(o)))
      .sort(() => Math.random() - 0.5)
      .slice(0, 4);

    de.forEach((o, i) => {
      const [ox, oy] = dirs.find(([a, b]) => g[o[1] + b][o[0] + a] === 0);
      const St = new T.Group();
      for (let k = 0; k < 5; k++) St.add(bx(1.8, 0.45 * (k + 1), 0.3, 0x8d8a80, 0, 0.225 * (k + 1), 0.15 + k * 0.3));
      St.add(bx(0.06, 1.2, 1.5, 0x333333, 0.95, 0.9, 0.8), bx(0.06, 1.2, 1.5, 0x333333, -0.95, 0.9, 0.8));
      St.position.set(cx(o), 0, cz(o));
      St.rotation.y = Math.atan2(-ox, -oy);
      world.add(St);
      stairs.push({ x: cx(o), z: cz(o), ox, oy, to: null, lv: ['LANTAI 2', 'BASEMENT', 'LANTAI 3', 'LANTAI 1'][i] });
    });
    if (stairs[1]) { stairs[0].to = 1; stairs[1].to = 0; }
    if (stairs[3]) { stairs[2].to = 3; stairs[3].to = 2; }

    decor(open);
  }

  function useStairs(s) {
    stairCD = 5;
    $('fd').style.opacity = 1;
    steps(6);
    const t = stairs[s.to];
    addTimer(() => {
      if (state !== 'play') return;
      P.x = t.x + t.ox * 1.1;
      P.z = t.z + t.oy * 1.1;
      yaw = flashYaw = Math.atan2(-t.ox, -t.oy);
      pitch = flashPitch = 0;
      pt = '';
      msg(t.lv, 3000);
      $('fd').style.opacity = 0;
    }, 600);
  }

  /* 3D Spatial Audio Engine */
  let AC = null, masterGain = null, enemyPanner = null, dg = null, rg = null, humGain = null;

  function ensureAudio() {
    if (!AC) {
      try {
        AC = new (window.AudioContext || window.webkitAudioContext)();
        masterGain = AC.createGain();
        masterGain.gain.value = prefs.muted ? 0 : 0.88;
        masterGain.connect(AC.destination);

        if (AC.createPanner) {
          enemyPanner = AC.createPanner();
          enemyPanner.panningModel = 'HRTF';
          enemyPanner.distanceModel = 'inverse';
          enemyPanner.refDistance = 1.6;
          enemyPanner.maxDistance = 26;
          enemyPanner.rolloffFactor = 1.35;
          enemyPanner.connect(masterGain);
        }
        drone();
      } catch {}
    }
    if (AC && AC.state === 'suspended') AC.resume().catch(() => {});
  }

  function updateSpatialAudio() {
    if (!AC) return;
    const L = AC.listener;
    const fx = -Math.sin(yaw) * Math.cos(pitch);
    const fy = Math.sin(pitch);
    const fz = -Math.cos(yaw) * Math.cos(pitch);
    try {
      if (L.positionX) {
        L.positionX.value = P.x; L.positionY.value = eyeH; L.positionZ.value = P.z;
        L.forwardX.value = fx; L.forwardY.value = fy; L.forwardZ.value = fz;
        L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
      } else if (L.setPosition) {
        L.setPosition(P.x, eyeH, P.z);
        L.setOrientation(fx, fy, fz, 0, 1, 0);
      }
      if (enemyPanner) {
        if (enemyPanner.positionX) {
          enemyPanner.positionX.value = en.position.x;
          enemyPanner.positionY.value = 1.45;
          enemyPanner.positionZ.value = en.position.z;
        } else if (enemyPanner.setPosition) {
          enemyPanner.setPosition(en.position.x, 1.45, en.position.z);
        }
      }
    } catch {}
  }

  function updateMuteUI() {
    if (masterGain && AC) {
      masterGain.gain.setTargetAtTime(prefs.muted ? 0 : 0.88, AC.currentTime, 0.03);
    }
    $('audbtn').textContent = 'AUDIO: ' + (prefs.muted ? 'OFF' : 'ON') + ' [M]';
    $('ov-aud').textContent = 'AUDIO: ' + (prefs.muted ? 'OFF' : 'ON');
  }

  function noise(len, v, target = masterGain) {
    if (!AC || !target || prefs.muted) return;
    const b = AC.createBuffer(1, Math.max(1, (AC.sampleRate * len) | 0), AC.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = AC.createBufferSource();
    const n = AC.createGain();
    s.buffer = b;
    n.gain.setValueAtTime(v, AC.currentTime);
    n.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + len);
    s.connect(n);
    n.connect(target);
    s.start();
  }

  function tone(type, f1, f2, len, v, target = masterGain) {
    if (!AC || !target || prefs.muted) return;
    const t = AC.currentTime;
    const o = AC.createOscillator();
    const n = AC.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + len);
    n.gain.setValueAtTime(v, t);
    n.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(n);
    n.connect(target);
    o.start(t);
    o.stop(t + len);
  }

  const enDest = () => enemyPanner || masterGain;
  const screech = l => { tone('sawtooth', 920, 290, l, 0.55); tone('square', 1390, 410, l, 0.35); noise(l, 0.6); };
  const bang = (spatial = false) => { const t = spatial ? enDest() : masterGain; noise(0.55, 0.9, t); tone('sine', 85, 26, 0.65, 1.0, t); };
  const beat = (vol = 0.85) => { tone('sine', 58, 32, 0.17, vol); addTimer(() => tone('sine', 52, 30, 0.18, vol * 0.65), 165); };
  const creak = () => { tone('sawtooth', 165, 58, 1.25, 0.22); noise(0.45, 0.12); };
  const clickSfx = () => { tone('square', 920, 480, 0.045, 0.16); };
  const reloadSfx = () => { tone('square', 420, 760, 0.07, 0.2); addTimer(() => tone('square', 780, 1180, 0.09, 0.24), 120); };
  const squelch = () => { noise(0.14, 0.28); tone('triangle', 220, 90, 0.12, 0.22); };
  const gasp = () => { noise(0.35, 0.55); tone('sawtooth', 320, 180, 0.25, 0.18); };
  const shutterSfx = () => { noise(0.08, 0.5); tone('triangle', 1400, 320, 0.12, 0.22); };

  function cry() {
    if (!AC || !masterGain || prefs.muted) return;
    const t = AC.currentTime;
    const o = AC.createOscillator(), l = AC.createOscillator(), lg = AC.createGain(), n = AC.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(360, t + 1.8);
    l.frequency.value = 6.5; lg.gain.value = 95; l.connect(lg); lg.connect(o.frequency);
    n.gain.setValueAtTime(0.001, t); n.gain.linearRampToValueAtTime(0.15, t + 0.3); n.gain.linearRampToValueAtTime(0.001, t + 1.8);
    o.connect(n); n.connect(masterGain); o.start(t); l.start(t); o.stop(t + 1.85); l.stop(t + 1.85);
  }

  function whisper(spatial = false) {
    if (!AC || !masterGain || prefs.muted) return;
    const L = 1.6, b = AC.createBuffer(1, (AC.sampleRate * L) | 0, AC.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(i / AC.sampleRate * Math.PI * 5) ** 2;
    const s = AC.createBufferSource(), f = AC.createBiquadFilter(), n = AC.createGain();
    f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 1.6; n.gain.value = 0.95;
    s.buffer = b; s.connect(f); f.connect(n); n.connect(spatial ? enDest() : masterGain);
    s.start();
  }

  const steps = n => { for (let i = 0; i < n; i++) addTimer(() => { noise(0.08, 0.45); tone('sine', 110, 60, 0.12, 0.45); }, i * 380); };
  const musicbox = () => [659, 622, 523, 622, 659, 659, 587, 0].forEach((f, i) => f && addTimer(() => tone('triangle', f, f * 0.97, 0.75, 0.18), i * 430));
  const growl = (spatial = true) => { const t = spatial ? enDest() : masterGain; tone('sawtooth', 72, 32, 0.95, 0.52, t); tone('square', 135, 52, 0.95, 0.3, t); noise(0.85, 0.4, t); };
  const stinger = () => [1900, 2010, 2120, 1330].forEach(f => tone('sawtooth', f, f * 0.6, 0.72, 0.24));
  const siren = () => { tone('sine', 320, 700, 3, 0.28); addTimer(() => tone('sine', 700, 320, 3, 0.28), 3000); };
  const scrape = (spatial = true) => { const t = spatial ? enDest() : masterGain; tone('sawtooth', 430, 170, 1.6, 0.16, t); noise(1.6, 0.28, t); };
  const breath = (spatial = false) => [0, 1, 2].forEach(i => addTimer(() => noise(0.65, 0.32, spatial ? enDest() : masterGain), i * 1050));
  const piano = () => [110, 116.5, 174.6, 233].forEach(f => tone('triangle', f, f * 0.995, 2.5, 0.2));

  function intercom() {
    if (!AC || !masterGain || prefs.muted) return;
    noise(0.18, 0.35);
    tone('sine', 880, 880, 0.12, 0.15);
    addTimer(() => { speak('Perhatian. Kode Hitam di Bangsal 97. Semua pintu isolasi dikunci.'); }, 250);
  }

  const ambient = () => [
    cry, () => whisper(false), () => tone('sawtooth', 140, 60, 1.6, 0.2), () => steps(6), musicbox,
    () => { tone('sawtooth', 1300, 500, 1.6, 0.12); noise(0.6, 0.2); }, () => scrape(false),
    () => breath(false), piano, siren, intercom
  ][Math.random() * 11 | 0]();

  function drone() {
    const m = AC.createGain();
    m.gain.value = 0.065; m.connect(masterGain);
    [41, 43.5, 82].forEach(f => { const o = AC.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(m); o.start(); });
    humGain = AC.createGain(); humGain.gain.value = 0.014; humGain.connect(masterGain);
    const humOsc = AC.createOscillator(); humOsc.type = 'sawtooth'; humOsc.frequency.value = 50; humOsc.connect(humGain); humOsc.start();
    dg = AC.createGain(); dg.gain.value = 0; dg.connect(masterGain);
    [880, 932, 1760].forEach(f => { const o = AC.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(dg); o.start(); });
    const nb = AC.createBuffer(1, AC.sampleRate, AC.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const ns = AC.createBufferSource(); ns.buffer = nb; ns.loop = true;
    rg = AC.createGain(); rg.gain.value = 0; ns.connect(rg); rg.connect(masterGain); ns.start();
  }

  /* Noise Emission */
  function emitNoise(x, z, radius, label = '') {
    noiseLevel = Math.max(noiseLevel, Math.min(1, radius / 14));
    if (state !== 'play' || aiState === 'chase') return;
    const d = Math.hypot(x - en.position.x, z - en.position.z);
    if (d <= radius) {
      const gx = Math.floor(x / S), gy = Math.floor(z / S);
      if (g[gy]?.[gx] === 0 && (aiState !== 'check_locker' || d < 4.5)) {
        aiState = 'investigate';
        aiPauseT = 0;
        setAiGoal(gx, gy);
        if (d < 11) { growl(true); if (label) msg(label, 2200); }
      }
    }
  }

  /* Speech & Subtitles */
  const LN = [
    'Kamu mau ke mana?', 'Aku bisa dengar napasmu...', 'Boneka itu milikku.',
    'Main petak umpet denganku.', 'Jangan menoleh...', 'Sudah lama tidak ada tamu.',
    'Aku tahu kamu bersembunyi...', 'Kenapa gemetar?'
  ];

  function speak(t) {
    const s = $('sub');
    s.textContent = '\u201c' + t + '\u201d';
    s.style.opacity = 1;
    clearTimeout(speak.t);
    speak.t = setTimeout(() => { s.style.opacity = 0; }, 2800);
    if (prefs.muted) return;
    try {
      const u = new SpeechSynthesisUtterance(t);
      u.lang = 'id-ID'; u.pitch = 0.1; u.rate = 0.72; u.volume = Math.min(1, 0.42 + near * 0.58);
      const v = speechSynthesis.getVoices().find(v => /^id/i.test(v.lang));
      if (v) u.voice = v;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch {}
  }

  /* World Horror Events */
  function scare(d = 0.5) {
    fk = (Math.random() * 4) | 0;
    stinger();
    scareT = scareD = d;
    jc.style.display = 'block';
    screech(d + 0.3);
    shake = 0.85;
    dread = Math.min(1, dread + 0.25);
  }

  function face2() {
    const x = jx, j = () => (Math.random() - 0.5) * 6, E = '#b9b4a0';
    x.fillStyle = fk === 1 ? '#200' : '#000'; x.fillRect(0, 0, 160, 120);
    x.fillStyle = E; x.beginPath(); x.ellipse(80 + j(), 60, 36, 62, 0, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(62 + j(), 46, 14, 0, 7); x.fill(); x.beginPath(); x.arc(98 + j(), 46, 14, 0, 7); x.fill();
    x.fillStyle = '#e00'; x.fillRect(60, 44, 4, 5); x.fillRect(96, 44, 4, 5);
    x.fillStyle = '#000'; x.fillRect(66 + j(), 72, 28, 48);
    x.fillStyle = E; for (let i = 0; i < 5; i++) x.fillRect(68 + i * 5, 72, 2, 6);
    for (let i = 0; i < 70; i++) { x.fillStyle = Math.random() < 0.5 ? '#fff' : '#a00'; x.fillRect(Math.random() * 160, Math.random() * 120, 3, 1); }
    if (fk === 2) { x.globalCompositeOperation = 'difference'; x.fillStyle = '#fff'; x.fillRect(0, 0, 160, 120); x.globalCompositeOperation = 'source-over'; }
  }

  function smile() {
    const x = jx, j = () => (Math.random() - 0.5) * 4;
    x.fillStyle = '#000'; x.fillRect(0, 0, 160, 120);
    x.fillStyle = '#fff';
    x.beginPath(); x.ellipse(52 + j(), 38, 13, 5, 0.2, 0, 7); x.fill();
    x.beginPath(); x.ellipse(108 + j(), 38, 13, 5, -0.2, 0, 7); x.fill();
    for (let i = 0; i <= 24; i++) {
      const a = i / 24 * Math.PI, px = 80 - Math.cos(a) * 62, py = 58 + Math.sin(a) * 40 + j();
      x.fillRect(px, py, 3 + (i % 2) * 2, 8 + (i % 3) * 3);
      x.fillRect(px, py - 8, 2, 6);
    }
    for (let i = 0; i < 50; i++) { x.fillStyle = Math.random() < 0.5 ? '#fff' : '#555'; x.fillRect(Math.random() * 160, Math.random() * 120, 3, 1); }
  }

  function face() {
    if (fk === 3) { smile(); return; }
    if (fk) { face2(); return; }
    const x = jx, j = () => (Math.random() - 0.5) * 5, E = '#d9d4c0';
    x.fillStyle = Math.random() < 0.5 ? '#300' : '#000'; x.fillRect(0, 0, 160, 120);
    x.fillStyle = E; x.beginPath(); x.ellipse(80 + j(), 62, 42, 58, 0, 0, 7); x.fill();
    x.fillStyle = '#000';
    x.beginPath(); x.ellipse(62 + j(), 48, 11, 17, 0.2, 0, 7); x.fill();
    x.beginPath(); x.ellipse(98 + j(), 48, 11, 17, -0.2, 0, 7); x.fill();
    x.beginPath(); x.ellipse(80 + j(), 88, 17, 24, 0, 0, 7); x.fill();
    x.fillStyle = E;
    for (let i = 0; i < 7; i++) { x.fillRect(66 + i * 4, 66, 2, 5 + (i % 2) * 3); x.fillRect(66 + i * 4, 105 - (i % 2) * 3, 2, 6); }
    x.fillStyle = '#fff'; x.fillRect(60, 50, 2, 2); x.fillRect(98, 50, 2, 2);
    for (let i = 0; i < 70; i++) { x.fillStyle = Math.random() < 0.5 ? '#fff' : '#a00'; x.fillRect(Math.random() * 160, Math.random() * 120, 3, 1); }
  }

  function ghostAt(ds, ms, o = 0) {
    for (const d of ds) {
      const fx = -Math.sin(yaw + o), fz = -Math.cos(yaw + o);
      const x = P.x + fx * d, z = P.z + fz * d;
      if (solid(x, z) || solid(P.x + fx * d * 0.5, P.z + fz * d * 0.5)) continue;
      gh.position.set(x, 0, z);
      gh.rotation.y = Math.atan2(-fx, -fz);
      gh.visible = true;
      addTimer(() => { gh.visible = false; }, ms);
      return true;
    }
    return false;
  }

  /* F.E.A.R. / Fatal Frame Crawling Corridor Shadow */
  function spawnCrawler() {
    if (hidden || crawlState.active) return;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const cx = P.x + fx * 6.5, cz = P.z + fz * 6.5;
    if (solid(cx, cz)) return;
    crawlState = {
      active: true,
      x: cx - rx * 2.2,
      z: cz - rz * 2.2,
      vx: rx * 4.5,
      vz: rz * 4.5,
      t: 1.15
    };
    crawler.position.set(crawlState.x, 0.35, crawlState.z);
    crawler.rotation.y = Math.atan2(rx, rz);
    crawler.visible = true;
    shutterSfx();
    $('ghost-flash').style.opacity = 0.7;
    addTimer(() => { $('ghost-flash').style.opacity = 0; }, 110);
  }

  function blackout() {
    msg('Aliran listrik padam...', 2200);
    blackT = 2.6;
    addTimer(() => {
      if (state === 'play' && !hidden) { ghostAt([2.4, 3.4, 4.5], 1200); tone('sawtooth', 70, 50, 1.2, 0.3); }
    }, 1100);
    addTimer(() => {
      if (state === 'play' && !hidden) { gh.visible = false; if (Math.random() < 0.55) scare(0.32); }
    }, 2600);
  }

  function lampDomino() {
    msg('Lampu koridor meledak satu per satu...', 2400);
    const nearbyLamps = lamps
      .filter(l => !l.dead && Math.hypot(l.x - P.x, l.z - P.z) < 12)
      .sort((a, b) => Math.hypot(b.x - P.x, b.z - P.z) - Math.hypot(a.x - P.x, a.z - P.z))
      .slice(0, 4);
    nearbyLamps.forEach((l, idx) => {
      addTimer(() => {
        if (state !== 'play') return;
        l.dead = true; l.mesh.visible = false;
        noise(0.18, 0.45); tone('square', 900, 180, 0.14, 0.25);
        if (idx === nearbyLamps.length - 1) blackT = 0.7;
      }, idx * 420);
    });
  }

  function flash() {
    $('st').style.opacity = 1;
    addTimer(() => { $('st').style.opacity = 0; }, 120);
    noise(0.25, 0.65); shake = 0.4;
  }

  function strobe() {
    let n = 0;
    tone('sawtooth', 60, 40, 1.4, 0.28);
    const iv = addInterval(() => {
      if (state !== 'play' || ++n > 14) { clearInterval(iv); activeIntervals.delete(iv); gh.visible = false; blackT = 0; return; }
      blackT = n % 2 ? 9 : 0;
      if (n % 2 && !hidden) ghostAt([4.5 - n * 0.2], 200);
    }, 90);
  }

  function behindStalker() {
    if (hidden) return;
    if (ghostAt([1.9, 2.7], 1300, Math.PI)) {
      beat(0.95); steps(3); whisper(false);
      msg('Ada napas dingin di tengkukmu... JANGAN MENOLEH', 2600);
      const initYaw = yaw;
      addTimer(() => {
        if (state !== 'play' || hidden) return;
        if (Math.abs(wrapAngle(yaw - initYaw)) > 1.35) { gh.visible = false; scare(0.42); }
      }, 950);
    } else bang();
  }

  function peek() {
    if (hidden) return;
    if (ghostAt([13, 10, 7], 2400)) { whisper(false); shutterSfx(); msg('...'); }
    else scrape(false);
  }

  function triggerEvent() {
    const r = Math.random();
    if (r < 0.14) behindStalker();
    else if (r < 0.24) spawnCrawler();
    else if (r < 0.34) lampDomino();
    else if (r < 0.44) strobe();
    else if (r < 0.54) { whisper(false); flash(); msg('DIA MENATAPMU DARI GELAP'); }
    else if (r < 0.64) { musicbox(); blackout(); }
    else if (r < 0.74) { bang(); shake = 0.7; msg('Sesuatu menggedor dari dalam dinding...'); }
    else if (r < 0.84) blackout();
    else if (r < 0.92) peek();
    else intercom();
  }

  /* Interactions */
  function openDoor(d) {
    if (d.fate === 'locked') {
      d.rattleT = 0.75;
      msg('Terkunci! Ada yang menggedor keras dari balik pintu!', 2500);
      bang(); shake = 0.55;
      emitNoise(P.x, P.z, 16, 'Suara gedoran menarik perhatiannya!');
      return;
    }
    d.open = 1;
    creak();
    emitNoise(P.x, P.z, 9);
    const t0 = performance.now();
    (function an() {
      const k = Math.min(1, (performance.now() - t0) / 900);
      d.pv.rotation.y = d.th - 1.9 * k;
      if (k < 1) requestAnimationFrame(an);
    })();
    addTimer(() => {
      if (state !== 'play') return;
      if (d.fate === 'scare') scare(0.4);
      else if (d.fate === 'eyes') {
        const xw = [Math.cos(d.th), -Math.sin(d.th)];
        const es = [-0.12, 0.12].map(s => {
          const e = new T.Mesh(new T.BoxGeometry(0.07, 0.04, 0.02), new T.MeshBasicMaterial({ color: 0xffffff, fog: false }));
          e.position.set(d.x + d.a * 0.02 + xw[0] * s, 1.7, d.z + d.b * 0.02 + xw[1] * s);
          world.add(e);
          return e;
        });
        whisper();
        addTimer(() => es.forEach(e => world.remove(e)), 1800);
      } else if (d.fate === 'battery') {
        spawnBattery(d.x - d.a * 0.5, d.z - d.b * 0.5);
        msg('Ada baterai cadangan di balik pintu!', 2600);
      } else {
        msg('Ruangan kosong. Bau anyir darah menyengat.', 2500);
      }
    }, 680);
  }

  function openNoteModal(n) {
    noteOpen = true;
    hasMousePos = false;
    document.body.classList.remove('cam-active');
    document.body.classList.add('mouse-free');
    if (!n.read) { n.read = true; n.mesh.visible = false; notesRead++; hud(); }
    $('note-title').textContent = n.data.title;
    $('note-body').textContent = n.data.body;
    $('note-ov').style.display = 'flex';
    clickSfx();
  }

  function closeNoteModal() {
    if (!noteOpen) return;
    noteOpen = false;
    $('note-ov').style.display = 'none';
    clickSfx();
    syncMouseModeUI();
  }

  function toggleFlashlight() {
    if (state !== 'play' || noteOpen) return;
    handClickT = 0.16;
    if (battery <= 0) {
      flashOn = false; nvOn = false;
      document.body.classList.remove('nv-on');
      clickSfx();
      msg('Baterai habis! Cari baterai kuning-merah.', 2200);
      return;
    }
    flashOn = !flashOn;
    if (flashOn) { nvOn = false; document.body.classList.remove('nv-on'); }
    clickSfx();
    updateBarsUI();
  }

  function toggleNightVision() {
    if (state !== 'play' || noteOpen) return;
    handClickT = 0.16;
    if (battery <= 0) {
      nvOn = false; document.body.classList.remove('nv-on');
      clickSfx();
      msg('Baterai habis! Night Vision tidak bisa menyala.', 2200);
      return;
    }
    nvOn = !nvOn;
    if (nvOn) flashOn = false;
    document.body.classList.toggle('nv-on', nvOn);
    clickSfx();
    updateBarsUI();
  }

  function toggleCrouch() {
    if (state !== 'play' || noteOpen || hidden) return;
    crouch = !crouch;
    hud();
  }

  function interact() {
    if (state !== 'play') return;
    if (noteOpen) { closeNoteModal(); return; }
    if (hidden) {
      hidden = 0;
      holdingBreath = false;
      $('hd').style.display = 'none';
      $('hide-tip').style.display = 'none';
      $('breath-wrap').style.display = 'none';
      $('breathbtn').style.display = 'none';
      P.x = hl.x - hl.a * 1.12;
      P.z = hl.z - hl.b * 1.12;
      clickSfx();
      emitNoise(P.x, P.z, 7);
      return;
    }
    if (nearN) { openNoteModal(nearN); return; }
    if (nearL) {
      hl = nearL;
      hidden = 1;
      crouch = false;
      knk = 0;
      const dToEn = Math.hypot(P.x - en.position.x, P.z - en.position.z);
      const los = hasLOS(en.position.x, en.position.z, P.x, P.z);
      const sawEnter = (aiState === 'chase') || (dToEn < 10 && los);
      const heardEnter = dToEn < 7.5;

      hl.known = true;
      lastKnownLocker = hl;
      if (sawEnter || heardEnter) {
        hl.suspicion = 1.0;
        aiState = 'check_locker';
        checkLockerRef = hl;
        setAiGoal(hl.gx, hl.gy);
        checkTimer = prefs.diff === 'nightmare' ? 8.5 : 6.8;
        checkMaxTimer = checkTimer;
        checkBangCooldown = 0.8;
        checkBaitBack = false;
        checkBaitT = 0;
        if (sawEnter) speak('Aku melihatmu masuk ke situ...');
      } else {
        hl.suspicion = Math.max(hl.suspicion, 0.45);
      }

      P.x = hl.x; P.z = hl.z;
      yaw = flashYaw = hy = Math.atan2(hl.a, hl.b);
      pitch = flashPitch = 0;
      $('hd').style.display = 'block';
      $('hide-tip').style.display = 'block';
      $('breath-wrap').style.display = 'block';
      if (touchMode) $('breathbtn').style.display = 'flex';
      breath(false);
      msg('Tahan [SPASI] untuk menahan napas jika dia mendekat!', 3000);
      return;
    }
    if (nearD) openDoor(nearD);
  }

  /* World Build */
  function build() {
    clearAsync();
    world.clear();
    gen();

    for (let y = 0; y < G; y++) {
      for (let x = 0; x < G; x++) {
        if (g[y][x] && dirs.some(([a, b]) => g[y + b]?.[x + a] === 0)) {
          const m = new T.Mesh(wg, wm);
          m.position.set((x + 0.5) * S, S / 2, (y + 0.5) * S);
          world.add(m);
        }
      }
    }

    const f = new T.Mesh(new T.PlaneGeometry(G * S, G * S, G, G), fm);
    f.rotation.x = -Math.PI / 2; f.position.set(G * S / 2, 0, G * S / 2); world.add(f);
    const c = new T.Mesh(new T.PlaneGeometry(G * S, G * S, G, G), cm);
    c.rotation.x = Math.PI / 2; c.position.set(G * S / 2, S, G * S / 2); world.add(c);

    const d0 = bfs(1, 1), open = [];
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if (d0[y][x] >= 0) open.push([x, y, d0[y][x]]);
    const ex = open.slice().sort((a, b) => b[2] - a[2])[0];

    exitM = new T.Group();
    const frameMat = lm(0x2d332d), doorMat = lm(0x18261a);
    const gate = new T.Mesh(new T.BoxGeometry(1.7, 2.5, 0.25), doorMat);
    const leftPillar = new T.Mesh(new T.BoxGeometry(0.18, 2.6, 0.35), frameMat); leftPillar.position.set(-0.9, 0, 0);
    const rightPillar = new T.Mesh(new T.BoxGeometry(0.18, 2.6, 0.35), frameMat); rightPillar.position.set(0.9, 0, 0);
    exitLightMat = new T.MeshBasicMaterial({ color: 0xcc2222, fog: false });
    const lightBar = new T.Mesh(new T.BoxGeometry(1.4, 0.22, 0.32), exitLightMat); lightBar.position.set(0, 1.38, 0);
    exitM.add(gate, leftPillar, rightPillar, lightBar);

    const exSignC = document.createElement('canvas'); exSignC.width = 128; exSignC.height = 48;
    const exCtx = exSignC.getContext('2d'); exCtx.fillStyle = '#081208'; exCtx.fillRect(0, 0, 128, 48);
    exCtx.font = 'bold 22px Courier New'; exCtx.fillStyle = '#6f8'; exCtx.textAlign = 'center'; exCtx.fillText('KELUAR', 64, 31);
    const exSignTex = new T.CanvasTexture(exSignC); exSignTex.magFilter = exSignTex.minFilter = T.NearestFilter;
    const exSignMesh = new T.Mesh(new T.PlaneGeometry(1.1, 0.38), new T.MeshBasicMaterial({ map: exSignTex }));
    exSignMesh.position.set(0, 0.92, 0.14); exitM.add(exSignMesh);
    exitM.position.set((ex[0] + 0.5) * S, 1.25, (ex[1] + 0.5) * S);
    const exWall = dirs.find(([a, b]) => g[ex[1] + b]?.[ex[0] + a] === 1);
    if (exWall) {
      exitM.position.set((ex[0] + 0.5) * S + exWall[0] * (S / 2 - 0.18), 1.25, (ex[1] + 0.5) * S + exWall[1] * (S / 2 - 0.18));
      exitM.rotation.y = Math.atan2(-exWall[0], -exWall[1]);
    }
    world.add(exitM);

    /* 5 Cursed Dolls with Articulated Head That Stares at Player */
    let far = open.filter(o => o[2] >= 7 && (o[0] !== ex[0] || o[1] !== ex[1])).sort(() => Math.random() - 0.5);
    if (far.length < 5) far = open.filter(o => o[2] >= 2).sort(() => Math.random() - 0.5);
    dolls = [];
    for (let i = 0; i < 5; i++) {
      const [x, y] = far[i % far.length];
      const o = new T.Group();
      const bodyM = new T.MeshBasicMaterial({ color: 0xd92638 });
      const eyeM = new T.MeshBasicMaterial({ color: 0xffffff, fog: false });
      const b = new T.Mesh(new T.BoxGeometry(0.25, 0.32, 0.15), bodyM);
      const headGrp = new T.Group();
      headGrp.position.y = 0.28;
      const h = new T.Mesh(new T.SphereGeometry(0.14, 5, 4), bodyM);
      const e1 = new T.Mesh(new T.BoxGeometry(0.04, 0.04, 0.03), eyeM); e1.position.set(-0.05, 0.02, 0.12);
      const e2 = e1.clone(); e2.position.x = 0.05;
      headGrp.add(h, e1, e2);
      o.add(b, headGrp);
      o.headGrp = headGrp;
      o.position.set((x + 0.5) * S, 0.8, (y + 0.5) * S);
      world.add(o);
      dolls.push(o);
    }

    const tx = ['JANGAN MENOLEH', 'DIA MENDENGARMU', 'TOLONG', 'LARI', 'DI BELAKANGMU', 'MAMA?', '1997', 'SUBJEK 09'];
    for (let i = 0; i < 10; i++) {
      const o = open[(Math.random() * open.length) | 0];
      const dd = dirs.filter(([a, b]) => g[o[1] + b][o[0] + a] === 1);
      if (dd.length) sign(tx[i % tx.length], o[0], o[1], dd[0][0], dd[0][1]);
    }

    props(open, ex);

    hidden = 0; crouch = false; eyeH = 1.55;
    $('hd').style.display = 'none'; $('hide-tip').style.display = 'none';
    $('breath-wrap').style.display = 'none'; $('breathbtn').style.display = 'none';
    document.body.classList.remove('nv-on', 'panic');

    P.x = 1.5 * S; P.z = 1.5 * S;
    yaw = flashYaw = Math.PI * 1.5; pitch = flashPitch = 0;
    got = 0; notesRead = 0; tm = 0; lastHudSec = -1;
    evT = prefs.diff === 'nightmare' ? 10 : 15;
    blackT = 0; pt = ''; near = 0; dread = 0; emfLevel = 1;
    stam = 1; tired = 0; flashOn = true; nvOn = false; battery = 1;
    breathStam = 1; breathTired = false; holdingBreath = false; noiseLevel = 0;
    handClickT = 0; handReloadT = 0;
    lt = prefs.diff === 'nightmare' ? 3.5 : 5;
    gh.visible = false; crawler.visible = false; crawlState.active = false;
    $('st').style.opacity = 0; $('fd').style.opacity = 0;

    const ef = open.filter(o => o[2] >= 17);
    const e = (ef.length ? ef : open.slice(-5))[(Math.random() * (ef.length ? ef.length : 5)) | 0];
    en.position.set((e[0] + 0.5) * S, 0, (e[1] + 0.5) * S);
    en.visible = true;
    aiState = 'patrol'; aiGoalStr = ''; aiDist = null; aiPauseT = 1.5;
    aiLostSightT = 0; lastSeenPos = null; lastKnownLocker = null;
    checkLockerRef = null; lockerCheckCD = 0; dashS = 0;
    pickPatrolGoal();

    dist = bfs(1, 1);
    hud();
    updateBarsUI();
  }

  function formatTime(sec) {
    const m = (sec / 60) | 0, s = (sec % 60) | 0;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function hud() {
    const nTxt = noiseLevel > 0.55 ? '<span class="noise-loud">BERISIK!</span>'
      : noiseLevel > 0.2 ? '<span class="noise-med">PELAN</span>' : 'SENYAP';
    const posTxt = hidden ? 'LOKER' : crouch ? 'JONGKOK' : 'BERDIRI';
    $('hud').innerHTML =
      'BONEKA <b>' + '■'.repeat(got) + '□'.repeat(5 - got) + '</b><br>' +
      (got > 4 ? '<span style="color:#5f7">CARI PINTU KELUAR</span>' : 'CARI BONEKA') +
      `<div class="sub-stat">CATATAN: ${notesRead}/${NOTES.length} · ${formatTime(tm)}</div>` +
      `<div class="sub-stat">${posTxt} · SUARA: ${nTxt}</div>`;
  }

  function updateBarsUI() {
    const sf = $('sf');
    sf.style.width = (stam * 100) + '%';
    sf.classList.toggle('tired', !!tired);

    const bf = $('bf');
    bf.style.width = (battery * 100) + '%';
    bf.classList.toggle('off', (!flashOn && !nvOn) || battery <= 0);
    bf.classList.toggle('nv', nvOn && battery > 0);
    bf.classList.toggle('low', battery < 0.25);

    const pct = Math.round(battery * 100);
    $('bar-lbl').textContent = (pct < 25 ? 'LOW BATT ' : 'BATT ') + pct + '% [Q Senter · V IR]';

    const brf = $('brf');
    brf.style.width = (breathStam * 100) + '%';
    brf.classList.toggle('low', breathTired || breathStam < 0.25);

    $('flbtn').textContent = flashOn && battery > 0 ? 'SENTER ON' : 'SENTER';
    $('irbtn').textContent = nvOn && battery > 0 ? 'IR ON' : 'IR';
    $('crbtn').textContent = crouch ? 'BERDIRI' : 'JONGKOK';
  }

  function msg(t, ms = 3200) {
    const m = $('msg'); m.textContent = t; m.style.opacity = 1;
    clearTimeout(msg.t); msg.t = setTimeout(() => { m.style.opacity = 0; }, ms);
  }

  /* Mouse Mode Toggle (No Pointer Lock!) */
  function syncMouseModeUI() {
    const btn = $('mbtn');
    if (state !== 'play' || noteOpen || touchMode) {
      document.body.classList.remove('cam-active');
      document.body.classList.add('mouse-free');
      return;
    }
    if (mouseUnlocked) {
      document.body.classList.remove('cam-active');
      document.body.classList.add('mouse-free');
      btn.textContent = 'MOUSE: BEBAS [ALT]';
      btn.classList.add('free-warn');
    } else {
      document.body.classList.add('cam-active');
      document.body.classList.remove('mouse-free');
      btn.textContent = 'KAMERA: AKTIF [ALT]';
      btn.classList.remove('free-warn');
    }
  }

  function toggleMouseUnlock() {
    if (touchMode || state !== 'play' || noteOpen) return;
    mouseUnlocked = !mouseUnlocked;
    hasMousePos = false;
    syncMouseModeUI();
    msg(mouseUnlocked ? 'Mouse bebas (tekan ALT untuk kunci kamera lagi)' : 'Kamera mouse aktif (tekan ALT untuk bebas kursor)', 2000);
  }

  /* Menu / Pause / End Flow */
  function refreshMenuStats() {
    const bN = prefs.bestNormal != null ? formatTime(prefs.bestNormal) : '--:--';
    const bM = prefs.bestNightmare != null ? formatTime(prefs.bestNightmare) : '--:--';
    $('ov-stats').textContent = `REKOR NORMAL: ${bN}  |  MIMPI BURUK: ${bM}  |  KABUR: ${prefs.escapes}x`;
    $('diff-btn').textContent = 'TINGKAT: ' + (prefs.diff === 'nightmare' ? 'MIMPI BURUK' : 'NORMAL');
    $('diff-btn').classList.toggle('active', prefs.diff === 'nightmare');
    $('inv-btn').textContent = 'INVERT Y: ' + (prefs.invertY ? 'ON' : 'OFF');
    $('inv-btn').classList.toggle('active', prefs.invertY);
    const sTxt = 'SENS: ' + prefs.sens.toFixed(1) + 'X';
    $('se').textContent = sTxt; $('ov-sens').textContent = sTxt;
    const mTxt = prefs.calm ? 'NYAMAN' : 'SEREM';
    $('cm').textContent = 'MODE: ' + mTxt + ' [C]'; $('ov-mode').textContent = 'VHS: ' + mTxt;
    updateMuteUI();
  }

  function start() {
    ensureAudio();
    build();
    $('ov').style.display = 'none';
    $('restart-btn').style.display = 'none';
    $('ov-opts').style.display = 'flex';
    state = 'play';
    mouseUnlocked = false;
    hasMousePos = false;
    syncMouseModeUI();
    msg('Gerakkan mouse untuk melihat (ALT bebaskan kursor). Dia belum tahu posisimu.', 5200);
  }

  function end(win) {
    if (state === 'win' || state === 'dead') return;
    state = win ? 'win' : 'dead';
    clearAsync();
    document.body.classList.remove('cam-active', 'nv-on', 'panic');
    document.body.classList.add('mouse-free');

    if (win) {
      prefs.escapes++;
      if (prefs.diff === 'nightmare') {
        if (prefs.bestNightmare == null || tm < prefs.bestNightmare) prefs.bestNightmare = tm;
      } else {
        if (prefs.bestNormal == null || tm < prefs.bestNormal) prefs.bestNormal = tm;
      }
      savePrefs();
      $('st').style.opacity = 0; msg('');
      addTimer(() => {
        scare(1.2); speak('Aku ikut denganmu.');
        addTimer(() => {
          over(
            'DIA IKUT KELUAR BERSAMAMU',
            `Waktu: ${formatTime(tm)} · Mode: ${prefs.diff === 'nightmare' ? 'MIMPI BURUK' : 'NORMAL'} · Catatan: ${notesRead}/${NOTES.length}`,
            'MAIN LAGI'
          );
        }, 1300);
      }, 1500);
    } else {
      scare(1.2); speak('Ketemu kamu.');
      addTimer(() => {
        over('KAMU TERTANGKAP', `Bertahan ${formatTime(tm)} · Boneka terkumpul: ${got}/5`, 'COBA LAGI');
      }, 1400);
    }
  }

  function over(title, sub, btnText) {
    jc.style.display = 'none';
    $('t1').textContent = title; $('t2').textContent = sub || ''; $('go').textContent = btnText;
    $('restart-btn').style.display = 'none'; $('ov-opts').style.display = 'flex';
    refreshMenuStats(); $('ov').style.display = 'flex';
  }

  function pause() {
    if (state !== 'play') return;
    state = 'pause';
    keys = {}; sprint = 0; holdingBreath = false; hasMousePos = false;
    syncMouseModeUI();
    $('t1').textContent = 'JEDA';
    $('t2').textContent = 'Permainan dijeda. Tekan LANJUT untuk kembali ke Bangsal 97.';
    $('go').textContent = 'LANJUT';
    $('restart-btn').style.display = 'inline-block';
    $('ov-opts').style.display = 'flex';
    refreshMenuStats(); $('ov').style.display = 'flex';
  }

  function resume() {
    ensureAudio();
    $('ov').style.display = 'none'; $('restart-btn').style.display = 'none';
    state = 'play'; hasMousePos = false;
    syncMouseModeUI();
  }

  /* Main Update Loop */
  let lastHudSec = -1;
  function upd(dt) {
    tm += dt;
    noiseLevel = Math.max(0, noiseLevel - dt * 0.75);
    const secNow = tm | 0;
    if (secNow !== lastHudSec) { lastHudSec = secNow; hud(); }

    /* PC Edge-Turning when Mouse is Active (allows endless 360° turn without Pointer Lock) */
    if (!touchMode && !mouseUnlocked && hasMousePos) {
      const nx = lastMouseX / Math.max(1, innerWidth);
      if (nx < 0.11) yaw += ((0.11 - nx) / 0.11) * 2.35 * dt * prefs.sens;
      else if (nx > 0.89) yaw -= ((nx - 0.89) / 0.11) * 2.35 * dt * prefs.sens;
    }

    /* Keyboard & Gamepad Camera */
    yaw += ((keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0)) * 2.2 * dt * prefs.sens;
    const kPitch = (keys.KeyI || keys.PageUp ? 1 : 0) - (keys.KeyK || keys.PageDown ? 1 : 0);
    if (kPitch) {
      const inv = prefs.invertY ? -1 : 1;
      pitch = Math.max(-1.42, Math.min(1.42, pitch + kPitch * 1.6 * dt * prefs.sens * inv));
    }

    const gp = navigator.getGamepads ? navigator.getGamepads()[0] : null;
    const gd = v => (Math.abs(v) > 0.15 ? v : 0);
    const gx = gp ? gd(gp.axes[0]) : 0, gy = gp ? gd(gp.axes[1]) : 0;
    if (gp) {
      yaw -= gd(gp.axes[2]) * 2.6 * dt * prefs.sens;
      const inv = prefs.invertY ? -1 : 1;
      pitch = Math.max(-1.42, Math.min(1.42, pitch - gd(gp.axes[3]) * 2 * dt * prefs.sens * inv));
      const pa = !!(gp.buttons[0] && gp.buttons[0].pressed); if (pa && !gpA) interact(); gpA = pa;
      const pf = !!(gp.buttons[2] && gp.buttons[2].pressed); if (pf && !gpF) toggleFlashlight(); gpF = pf;
      const pc = !!(gp.buttons[1] && gp.buttons[1].pressed); if (pc && !gpC) toggleCrouch(); gpC = pc;
    }

    const f = [-Math.sin(yaw), -Math.cos(yaw)];
    const r = [Math.cos(yaw), -Math.sin(yaw)];
    const ax = jv[0] + gx + (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const az = -jv[1] - gy + (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    let dx = f[0] * az + r[0] * ax, dz = f[1] * az + r[1] * ax;
    const l = hidden ? 0 : Math.hypot(dx, dz);
    let mvg = 0;

    const run = !crouch && (sprint || keys.ShiftLeft || keys.ShiftRight || (gp && gp.buttons[10] && gp.buttons[10].pressed)) && !tired && l > 0.05;
    stam = Math.max(0, Math.min(1, stam + (run ? -0.26 : 0.16) * dt));
    if (stam <= 0.02) tired = 1;
    if (stam > 0.35) tired = 0;

    /* Battery Drain */
    if ((flashOn || nvOn) && battery > 0) {
      const rate = (nvOn ? 0.0085 : 0.01) * (prefs.diff === 'nightmare' ? 1.35 : 1);
      battery = Math.max(0, battery - rate * dt);
      if (battery <= 0) {
        flashOn = false; nvOn = false;
        document.body.classList.remove('nv-on');
        clickSfx();
        msg('Baterai habis! Cari baterai cadangan.', 2600);
      }
    }

    /* Hold Breath Inside Locker */
    if (hidden) {
      const wantHold = !!(keys.Space || holdingBreath);
      if (wantHold && !breathTired && breathStam > 0) {
        breathStam = Math.max(0, breathStam - 0.22 * dt);
        if (breathStam <= 0) {
          breathTired = true; gasp();
          msg('Napasmu terengah keras!', 1800);
          emitNoise(P.x, P.z, 10);
          if (aiState === 'check_locker') checkTimer = Math.min(checkMaxTimer, checkTimer + 2.2);
        }
      } else {
        breathStam = Math.min(1, breathStam + 0.32 * dt);
        if (breathStam > 0.32) breathTired = false;
      }
    } else {
      breathStam = Math.min(1, breathStam + 0.4 * dt);
      breathTired = false; holdingBreath = false;
    }

    /* Movement & Noise */
    if (l > 0.05) {
      const spdMult = run ? 5.5 : crouch ? 1.95 : 3.25;
      const k = Math.min(l, 1) / l * spdMult * dt;
      dx *= k; dz *= k; mvg = 1;
      if (!hit(P.x + dx, P.z, 0.45)) P.x += dx;
      if (!hit(P.x, P.z + dz, 0.45)) P.z += dz;
      if (run) emitNoise(P.x, P.z, 12);
      else if (!crouch) emitNoise(P.x, P.z, 4.2);

      stepT -= dt;
      if (stepT <= 0) {
        if (!crouch) { noise(0.05, run ? 0.16 : 0.07); tone('sine', 95, 50, 0.08, run ? 0.12 : 0.05); }
        stepT = run ? 0.32 : crouch ? 0.65 : 0.48;
      }
    }

    puddles.forEach(pd => {
      pd.cd = Math.max(0, pd.cd - dt);
      if (!hidden && mvg && pd.cd <= 0 && Math.hypot(P.x - pd.x, P.z - pd.z) < 0.65) {
        pd.cd = 2.0; squelch();
        if (!crouch) emitNoise(P.x, P.z, 8.5);
      }
    });

    const ptn = Math.floor(P.x / S) + ',' + Math.floor(P.z / S);
    if (ptn !== pt) { pt = ptn; dist = bfs(Math.floor(P.x / S), Math.floor(P.z / S)); }

    const targetEye = hidden ? 1.52 : crouch ? 1.02 : 1.55;
    eyeH += (targetEye - eyeH) * Math.min(1, dt * 10);

    shake = Math.max(0, shake - dt);
    const sh = shake * (prefs.calm ? 0.06 : 0.16);
    bobT += dt * (run ? 11.5 : crouch ? 5.5 : 8) * mvg;
    const bm = prefs.calm ? 0.45 : 1;
    const bs = hidden ? 0 : Math.sin(bobT) * (run ? 0.06 : crouch ? 0.02 : 0.04) * bm;
    const sw = hidden ? 0 : Math.cos(bobT * 0.5) * (run ? 0.04 : 0.025) * bm;
    const ib = Math.sin(tm * 1.3) * 0.008;

    cam.position.set(
      P.x + r[0] * sw + (Math.random() - 0.5) * sh,
      eyeH + bs + ib + (Math.random() - 0.5) * sh,
      P.z + r[1] * sw + (Math.random() - 0.5) * sh
    );
    rollS += ((hidden ? 0 : -ax * 0.035 * bm) - rollS) * Math.min(1, dt * 8);
    const fv = (run ? 80 : crouch ? 68 : 72) + dread * 5;
    if (Math.abs(cam.fov - fv) > 0.05) { cam.fov += (fv - cam.fov) * Math.min(1, dt * 6); cam.updateProjectionMatrix(); }

    if (hidden) {
      const diff = Math.max(-0.62, Math.min(0.62, wrapAngle(yaw - hy)));
      yaw = hy + diff;
    }
    cam.rotation.set(pitch, yaw, rollS);

    /* PS1 Hand Viewmodel Animation (quantized slightly + recoil/reload) */
    handClickT = Math.max(0, handClickT - dt);
    handReloadT = Math.max(0, handReloadT - dt);
    const hQuantT = Math.floor(tm * 15) / 15;
    const hBobY = hidden ? -0.35 : Math.sin(bobT * 1.0) * (run ? 0.032 : 0.015) * mvg + Math.sin(hQuantT * 1.8) * 0.006;
    const hBobX = Math.cos(bobT * 0.5) * (run ? 0.028 : 0.012) * mvg;
    const reloadDip = Math.sin((handReloadT / 0.55) * Math.PI) * 0.16;
    handRig.position.set(0.24 + hBobX, -0.22 + hBobY - reloadDip - (crouch ? 0.03 : 0), -0.35 - (run ? 0.04 : 0));
    handRig.rotation.set(
      (run ? -0.22 : 0) - handClickT * 1.2 - reloadDip * 2.2,
      -0.08 + Math.cos(hQuantT * 1.3) * 0.02,
      reloadDip * 1.5
    );
    flashLensMat.color.setHex((flashOn && battery > 0) ? 0xfff0b8 : nvOn ? 0x267332 : 0x1a1a1a);

    /* Flashlight Inertia */
    flashYaw += wrapAngle(yaw - flashYaw) * Math.min(1, dt * 13);
    flashPitch += (pitch - flashPitch) * Math.min(1, dt * 13);
    flashRig.position.copy(cam.position);
    flashRig.rotation.set(flashPitch + Math.sin(tm * 1.8) * 0.006, flashYaw + Math.cos(tm * 1.4) * 0.006, 0, 'YXZ');

    updateSpatialAudio();
    updateBarsUI();

    /* ===========================
       REALISTIC SUBJEK 09 AI
       =========================== */
    const dd = Math.hypot(P.x - en.position.x, P.z - en.position.z);
    near = Math.max(0, 1 - dd / 13);
    const los = hasLOS(en.position.x, en.position.z, P.x, P.z);

    const toPlayerAngle = Math.atan2(P.x - en.position.x, P.z - en.position.z);
    const enFacingDiff = Math.abs(wrapAngle(toPlayerAngle - en.rotation.y));
    const inFront = enFacingDiff < 1.35 || dd < 3.4;

    const sightRange = (
      (flashOn && battery > 0) ? 14.5 :
      nvOn ? 5.2 :
      crouch ? 3.4 : 5.8
    ) * (prefs.diff === 'nightmare' ? 1.2 : 1);

    const seesPlayer = !hidden && dd < sightRange && los && inFront;

    /* Psychological Dread + EMF Sensor */
    const lookingAtEn = los && dd < 12 && Math.abs(wrapAngle(Math.atan2(en.position.x - P.x, en.position.z - P.z) - (yaw + Math.PI))) < 0.75;
    const inPitchDark = !flashOn && !nvOn && !hidden;
    dread = Math.max(0, Math.min(1, dread + ((lookingAtEn ? 0.14 : 0) + (near > 0.45 ? near * 0.1 : 0) + (inPitchDark ? 0.03 : -0.05)) * dt));
    document.body.classList.toggle('panic', dread > 0.65 || (hidden && dd < 3.2));

    emfLevel = dd < 3.2 || aiState === 'chase' ? 5 : dd < 6 ? 4 : dd < 9.5 ? 3 : dd < 13 ? 2 : 1;
    const tempC = Math.round(18 - near * 24 - dread * 4);
    const emfEl = $('emf-badge');
    emfEl.textContent = `EMF ${emfLevel} · ${tempC}°C`;
    emfEl.className = emfLevel >= 5 ? 'crit' : emfLevel >= 3 ? 'warn' : '';
    emfBeepT -= dt;
    if (emfLevel >= 4 && emfBeepT <= 0) {
      tone('sine', emfLevel === 5 ? 1950 : 1450, emfLevel === 5 ? 1950 : 1450, 0.04, 0.06);
      emfBeepT = emfLevel === 5 ? 0.35 : 0.8;
    }

    /* State Transitions */
    if (seesPlayer) {
      if (aiState !== 'chase') {
        aiState = 'chase'; dashS = 0; growl(true);
        if (dd < 11) speak(['Kena kamu...', 'Di situ rupanya!', 'Jangan lari!'][Math.random() * 3 | 0]);
      }
      aiLostSightT = 0;
      lastSeenPos = [Math.floor(P.x / S), Math.floor(P.z / S)];
      setAiGoal(lastSeenPos[0], lastSeenPos[1]);
    } else if (aiState === 'chase') {
      aiLostSightT += dt;
      if (aiLostSightT > 2.6 && lastSeenPos) {
        aiState = 'investigate'; dashS = 0; aiPauseT = 0;
        setAiGoal(lastSeenPos[0], lastSeenPos[1]);
      }
    }

    lockerCheckCD = Math.max(0, lockerCheckCD - dt);
    if (lockerCheckCD <= 0 && (aiState === 'patrol' || aiState === 'investigate') && lastKnownLocker && !checkLockerRef) {
      const dl = Math.hypot(lastKnownLocker.x - en.position.x, lastKnownLocker.z - en.position.z);
      if (dl < 5.5 && lastKnownLocker.suspicion > 0.3 && Math.random() < 0.55 * dt) {
        aiState = 'check_locker'; checkLockerRef = lastKnownLocker;
        setAiGoal(lastKnownLocker.gx, lastKnownLocker.gy);
        checkTimer = 4.2; checkMaxTimer = 4.2; checkBangCooldown = 0.6; checkBaitBack = false;
      }
    }

    let enSpd = 0;
    let targetX = en.position.x, targetZ = en.position.z;

    if (aiState === 'check_locker' && checkLockerRef) {
      const frontX = checkLockerRef.x - checkLockerRef.a * 1.15;
      const frontZ = checkLockerRef.z - checkLockerRef.b * 1.15;
      const dFront = Math.hypot(frontX - en.position.x, frontZ - en.position.z);

      if (dFront > 0.45 && !checkBaitBack) {
        enSpd = 2.0 + got * 0.2;
        const ex = Math.floor(en.position.x / S), ey = Math.floor(en.position.z / S);
        if (aiDist && aiDist[ey]?.[ex] > 0) {
          let best = [ex, ey], bd = aiDist[ey][ex];
          for (const [a, b] of dirs) {
            const nx = ex + a, ny = ey + b;
            if (aiDist[ny]?.[nx] >= 0 && aiDist[ny][nx] < bd) { bd = aiDist[ny][nx]; best = [nx, ny]; }
          }
          targetX = (best[0] + 0.5) * S; targetZ = (best[1] + 0.5) * S;
        } else { targetX = frontX; targetZ = frontZ; }
      } else {
        const playerHoldingQuiet = hidden && (keys.Space || holdingBreath) && !breathTired;
        en.rotation.y = Math.atan2(checkLockerRef.x - en.position.x, checkLockerRef.z - en.position.z);
        en.upper.rotation.x = 0.62;
        en.jaw.scale.y = 1.6 + Math.sin(tm * 12) * 0.3;

        checkBaitT += dt;
        if (!checkBaitBack && checkTimer < checkMaxTimer * 0.55 && checkTimer > 1.8 && Math.random() < 0.3 * dt) {
          checkBaitBack = true; checkBaitT = 0;
          msg('Langkahnya seakan menjauh... hati-hati, bisa jadi jebakan!', 2400);
        }
        if (checkBaitBack) {
          const awayX = checkLockerRef.x - checkLockerRef.a * 3.4;
          const awayZ = checkLockerRef.z - checkLockerRef.b * 3.4;
          if (!solid(awayX, awayZ) && Math.hypot(awayX - en.position.x, awayZ - en.position.z) > 0.4) {
            enSpd = 1.6; targetX = awayX; targetZ = awayZ;
          }
          if (checkBaitT > 2.2) checkBaitBack = false;
        }

        checkBangCooldown -= dt;
        if (checkBangCooldown <= 0 && !checkBaitBack) {
          checkBangCooldown = (playerHoldingQuiet ? 2.8 : 1.7) + Math.random() * 1.2;
          if (Math.random() < 0.6) {
            bang(true); shake = 0.65;
            if (!knk) { knk = 1; speak(['Aku tahu kamu di dalam...', 'Keluar sekarang...', 'Jangan kira aku tidak dengar napasmu...'][Math.random() * 3 | 0]); }
          } else { scrape(true); breath(true); }
        }

        const decayRate = playerHoldingQuiet ? 1.15 : (hidden ? 0.52 : 1.5);
        checkTimer -= dt * decayRate;
        if (checkTimer <= 0) {
          checkLockerRef.suspicion = 0.4; lockerCheckCD = 18;
          checkLockerRef = null; aiState = 'patrol';
          en.upper.rotation.x = 0.42; en.jaw.scale.y = 1;
          pickPatrolGoal();
          if (hidden) msg('Dia pergi menjauh dari loker...', 2400);
        }
      }
    } else {
      en.upper.rotation.x = 0.42; en.jaw.scale.y = 1;
      if (aiState === 'chase') {
        if (dashS) {
          dashT -= dt;
          if (dashS === 1 && dashT <= 0) { dashS = 2; dashT = prefs.diff === 'nightmare' ? 1.15 : 1.0; screech(0.45); }
          else if (dashS === 2 && dashT <= 0) { dashS = 3; dashT = 1.45; }
          else if (dashS === 3 && dashT <= 0) dashS = 0;
        } else {
          lt -= dt;
          if (lt <= 0 && seesPlayer && dd < 10.5) {
            dashS = 1; dashT = prefs.diff === 'nightmare' ? 0.65 : 0.8;
            lt = (prefs.diff === 'nightmare' ? 4.5 : 6.5) + Math.random() * 4;
            growl(true); shake = 0.85;
            speak(['Kena kamu...', 'Jangan lari!', 'Kemarilah...'][Math.random() * 3 | 0]);
          }
        }
      } else dashS = 0;

      if (aiPauseT > 0) { aiPauseT -= dt; enSpd = 0; }
      else {
        const baseWalk = aiState === 'chase'
          ? (prefs.diff === 'nightmare' ? 2.25 : 1.85) + got * 0.28
          : aiState === 'investigate'
            ? (prefs.diff === 'nightmare' ? 2.05 : 1.75) + got * 0.18
            : (prefs.diff === 'nightmare' ? 1.55 : 1.3) + got * 0.15;
        enSpd = dashS === 2 ? (prefs.diff === 'nightmare' ? 9.6 : 8.8) : dashS ? 0 : baseWalk;

        const ex = Math.floor(en.position.x / S), ey = Math.floor(en.position.z / S);
        if (aiDist && aiDist[ey]?.[ex] === 0 && aiState !== 'chase') {
          aiPauseT = aiState === 'investigate' ? 2.4 : 1.1;
          aiState = 'patrol'; pickPatrolGoal();
        } else {
          let best = [ex, ey], bd = aiDist?.[ey]?.[ex] ?? 999;
          for (const [a, b] of dirs) {
            const nx = ex + a, ny = ey + b;
            if (aiDist?.[ny]?.[nx] >= 0 && aiDist[ny][nx] < bd) { bd = aiDist[ny][nx]; best = [nx, ny]; }
          }
          targetX = (best[0] + 0.5) * S; targetZ = (best[1] + 0.5) * S;
          if (aiState === 'chase' && seesPlayer && dd < 4.5) { targetX = P.x; targetZ = P.z; }
        }
      }
    }

    if (enSpd > 0) {
      const vx0 = targetX - en.position.x, vz0 = targetZ - en.position.z;
      const vl = Math.hypot(vx0, vz0) || 1, stepDist = enSpd * dt;
      en.position.x += (vx0 / vl) * Math.min(stepDist, vl);
      en.position.z += (vz0 / vl) * Math.min(stepDist, vl);
      if (aiState !== 'check_locker' || Math.hypot(targetX - en.position.x, targetZ - en.position.z) > 0.3) {
        const desiredYaw = aiState === 'chase' && seesPlayer ? Math.atan2(P.x - en.position.x, P.z - en.position.z) : Math.atan2(vx0, vz0);
        en.rotation.y += wrapAngle(desiredYaw - en.rotation.y) * Math.min(1, dt * 8);
      }
    }

    /* PS1 Quantized Articulated Monster Limb Animations (14 FPS stop-motion horror look!) */
    const ps1t = Math.floor(tm * 14) / 14;
    const walkPhase = ps1t * (dashS === 2 ? 18 : enSpd > 0.1 ? 8.5 : 2);
    const legAmp = enSpd > 0.1 ? 0.55 : 0.04;
    en.legL.rotation.x = Math.sin(walkPhase) * legAmp;
    en.legR.rotation.x = -Math.sin(walkPhase) * legAmp * 0.85; // limping gait!
    const armReach = aiState === 'chase' || dashS === 2 ? -1.15 : aiState === 'check_locker' ? -0.95 + Math.sin(ps1t * 14) * 0.35 : -0.2;
    en.armL.rotation.x = armReach + Math.cos(walkPhase) * 0.25;
    en.armR.rotation.x = armReach - Math.cos(walkPhase) * 0.25;

    headTwitch -= dt;
    if (headTwitch <= 0) {
      headTwitch = 0.6 + Math.random() * 2.2;
      en.head.rotation.y = (Math.random() - 0.5) * 0.55;
    }
    en.scale.y = 1 + near * 0.15 * Math.random();
    en.rotation.z = dashS === 1 ? Math.sin(ps1t * 70) * 0.1 : Math.sin(ps1t * 4) * 0.04;
    en.head.rotation.z = Math.sin(ps1t * 2.4) * 0.24 + (dashS === 1 ? Math.sin(ps1t * 80) * 0.55 : 0);

    /* Crawling Shadow Animation */
    if (crawlState.active) {
      crawlState.t -= dt;
      crawler.position.x += crawlState.vx * dt;
      crawler.position.z += crawlState.vz * dt;
      crawler.armL.rotation.x = -1.2 + Math.sin(ps1t * 22) * 0.6;
      crawler.armR.rotation.x = -1.2 - Math.sin(ps1t * 22) * 0.6;
      if (crawlState.t <= 0) { crawlState.active = false; crawler.visible = false; }
    }

    enStepT -= dt;
    if (enStepT <= 0 && enSpd > 0.1 && dd < 18) {
      noise(0.08, 0.32, enDest()); tone('sine', 80, 36, 0.14, 0.45, enDest());
      enStepT = dashS === 2 ? 0.12 : aiState === 'chase' ? 0.32 : 0.52;
    }
    enBreathT -= dt;
    if (enBreathT <= 0 && dd < 12) { noise(0.45, 0.2, enDest()); enBreathT = 1.6 + Math.random() * 1.2; }

    talkT -= dt;
    if (talkT <= 0 && near > 0.25 && !dashS && aiState !== 'check_locker') {
      talkT = 9 + Math.random() * 7; speak(LN[(Math.random() * LN.length) | 0]);
    }

    if (!hidden && dd < 0.85 && los) { end(false); return; }

    hb -= dt;
    if ((near > 0.12 || dread > 0.45) && hb <= 0) {
      const intensity = Math.max(near, dread * 0.8);
      beat(0.4 + intensity * 0.55);
      hb = 1.25 - intensity * 0.72;
    }

    /* Lighting & Night Vision */
    const flick = blackT > 0 || (Math.random() < near * 0.24 + (dashS === 1 ? 0.55 : 0));
    if (nvOn && battery > 0) {
      ambLight.color.setHex(0x285630);
      playerAura.color.setHex(0x88ff9c);
      playerAura.distance = 13.5;
      playerAura.intensity = blackT > 0 ? 0.65 : (flick ? 1.15 : 1.65);
      flashLight.intensity = 0;
    } else {
      ambLight.color.setHex(0x090909);
      playerAura.color.setHex(0xd9d4c5);
      playerAura.distance = 5.2;
      playerAura.intensity = blackT > 0 ? 0.08 : (flick ? 0.18 : 0.4);
      if (!flashOn || battery <= 0 || blackT > 0) flashLight.intensity = 0;
      else if (battery < 0.2 && Math.random() < 0.28) flashLight.intensity = 0.3;
      else flashLight.intensity = flick ? 0.45 : 2.4;
    }
    blackT = Math.max(0, blackT - dt);

    $('st').style.opacity = near * 0.28 + dread * 0.18 + (shake > 0 ? 0.3 : 0);
    const fogBase = nvOn ? 0.08 : 0.085;
    scene.fog.color.setRGB(fogBase + near * 0.05, fogBase + (nvOn ? 0.06 : 0), fogBase);
    scene.background.copy(scene.fog.color);
    bw = nvOn ? 0 : 1;
    if (dg) dg.gain.value = near * near * 0.09;
    if (rg) rg.gain.value = near * 0.18;
    if (humGain) humGain.gain.value = blackT > 0 ? 0.002 : 0.014;

    ambT -= dt;
    if (ambT <= 0) { ambient(); ambT = 6 + Math.random() * 9; }

    /* Haunted Dolls (Heads Turn to Stare at Player!) */
    dolls.forEach((o, i) => {
      if (!o.visible) return;
      o.position.y = 0.8 + Math.sin(ps1t * 3 + i) * 0.09;
      const dDoll = Math.hypot(P.x - o.position.x, P.z - o.position.z);
      if (dDoll < 8) {
        o.headGrp.rotation.y = Math.atan2(P.x - o.position.x, P.z - o.position.z) - o.rotation.y;
      } else {
        o.rotation.y += dt * 1.4;
      }
      if (dDoll < 1.35) {
        o.visible = false; got++; hud();
        tone('sine', 500, 900, 0.3, 0.3); dollEvent();
      }
    });

    /* Batteries Pickup with PS1 Reload Animation */
    batteries.forEach((b, i) => {
      if (!b.visible) return;
      b.rotation.y += dt * 2.1;
      b.position.y = 0.45 + Math.sin(ps1t * 4 + i) * 0.06;
      if (Math.hypot(P.x - b.position.x, P.z - b.position.z) < 1.3) {
        b.visible = false;
        battery = Math.min(1, battery + 0.5);
        stam = Math.min(1, stam + 0.2);
        handReloadT = 0.55;
        reloadSfx();
        msg('Baterai dipasang (+50% daya)', 2200);
        updateBarsUI();
      }
    });

    /* Haunted Wheelchairs & Rattling Doors */
    wheelchairs.forEach(w => {
      if (!w.moved && Math.hypot(P.x - w.mesh.position.x, P.z - w.mesh.position.z) < 4.2 && Math.random() < 0.25 * dt) {
        w.moved = true; w.spinT = 1.1; creak();
      }
      if (w.spinT > 0) {
        w.spinT -= dt;
        w.mesh.rotation.y += dt * 1.3;
      }
    });
    doors.forEach(d => {
      if (d.rattleT > 0) {
        d.rattleT -= dt;
        d.pv.rotation.y = d.th + Math.sin(tm * 60) * 0.08;
        if (d.rattleT <= 0) d.pv.rotation.y = d.th;
      }
    });

    /* Exit Check */
    if (got >= 5 && exitLightMat) exitLightMat.color.setHex((Math.sin(tm * 6) > 0) ? 0x33ff66 : 0x1a8833);
    if (Math.hypot(P.x - exitM.position.x, P.z - exitM.position.z) < 1.85) {
      if (got >= 5) { end(true); return; }
      else msg('Pintu keluar terkunci. Kamu butuh ' + (5 - got) + ' boneka lagi.', 1800);
    }

    nearL = hidden ? hl : null;
    if (!hidden) lockers.forEach(L => { if (Math.hypot(P.x - L.x, P.z - L.z) < 1.85) nearL = L; });
    nearD = null;
    if (!hidden && !nearL) doors.forEach(d => { if (!d.open && Math.hypot(P.x - d.x, P.z - d.z) < 1.85) nearD = d; });
    nearN = null;
    if (!hidden && !nearL && !nearD) notes.forEach(n => { if (!n.read && Math.hypot(P.x - n.x, P.z - n.z) < 1.6) nearN = n; });

    const hbn = $('hb');
    const canAct = nearL || nearD || nearN;
    hbn.style.display = canAct ? 'flex' : 'none';
    $('ch').classList.toggle('active', !!canAct);
    if (canAct) {
      const prefix = touchMode ? '' : '[E] ';
      hbn.textContent = prefix + (hidden ? 'KELUAR LOKER' : nearL ? 'SEMBUNYI' : nearD ? 'BUKA PINTU' : 'BACA CATATAN');
    }

    stairCD -= dt;
    if (stairCD <= 0 && !hidden) {
      for (const s of stairs) {
        if (s.to !== null && Math.hypot(P.x - s.x, P.z - s.z) < 0.95) { useStairs(s); break; }
      }
    }

    lamps.forEach(l => {
      if (l.dead) { l.mesh.visible = false; return; }
      l.mesh.visible = blackT <= 0 && Math.random() > 0.025 + near * 0.35;
    });
    hangs.forEach((K, i) => {
      K.rotation.z = Math.sin(ps1t * 0.8 + i) * 0.09;
      K.rotation.x = Math.cos(ps1t * 0.6 + i) * 0.07;
    });

    for (let i = 0; i < dN; i++) {
      const j = i * 3;
      dp[j] += Math.sin(tm * 0.7 + i) * 0.12 * dt;
      dp[j + 1] -= 0.07 * dt;
      dp[j + 2] += Math.cos(tm * 0.5 + i * 1.3) * 0.12 * dt;
      if (dp[j + 1] < 0) dp[j + 1] += 3;
      if (dp[j] > 6) dp[j] -= 12;
      if (dp[j] < -6) dp[j] += 12;
      if (dp[j + 2] > 6) dp[j + 2] -= 12;
      if (dp[j + 2] < -6) dp[j + 2] += 12;
    }
    dm.attributes.position.needsUpdate = true;
    dust.position.set(P.x, 0, P.z);

    evT -= dt;
    if (evT <= 0 && !scareT) {
      triggerEvent();
      evT = (prefs.diff === 'nightmare' ? 5.5 : 8) + Math.random() * 9;
    }
  }

  function dollEvent() {
    if (got === 1) msg('Tawa anak kecil menggema di kejauhan...');
    else if (got === 2) {
      speak('Kembalikan bonekaku!'); bang();
      if (aiState === 'patrol') { aiState = 'investigate'; setAiGoal(Math.floor(P.x / S), Math.floor(P.z / S)); }
    } else if (got === 3) { siren(); blackout(); }
    else if (got === 4) { msg('JANGAN MENOLEH!'); behindStalker(); }
    else {
      msg('Pintu keluar terbuka! Lampu hijau menyala. LARI!', 5000);
      noise(1.2, 0.55); aiState = 'investigate'; setAiGoal(Math.floor(P.x / S), Math.floor(P.z / S));
    }
  }

  function draw(dt) {
    if (scareT > 0) {
      scareT -= dt;
      face();
      jc.style.transform = 'scale(' + (1 + (1 - Math.max(scareT, 0) / scareD) * 0.45) + ') rotate(' + (Math.random() - 0.5) * 8 + 'deg)';
      if (scareT <= 0 && state !== 'dead' && state !== 'win') jc.style.display = 'none';
    }
  }

  /* Fast VHS + Camcorder IR Post-Process */
  const q4 = v => ((v < 0 ? 0 : v > 247 ? 247 : v) + 8) & 0xF0;
  const BY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  let rngState = 1337;

  function vhs(t) {
    const w = vh.width, h = vh.height;
    const gl = (1 + near * 3 + dread * 2 + (shake > 0 ? 4 : 0)) * (prefs.calm ? 0.3 : 1);
    vx.globalAlpha = 1; vx.drawImage(cv, 0, 0);
    vx.globalAlpha = 0.28; vx.drawImage(cv, 3, 0);
    vx.globalAlpha = 1;

    const ty = (t / 8) % (h + 40) - 20;
    vx.drawImage(vh, 0, ty, w, 12, (Math.random() - 0.5) * 12 * gl, ty, w, 12);
    if (Math.random() < 0.04 * gl) {
      const y = (Math.random() * h) | 0;
      vx.drawImage(vh, 0, y, w, 6, (Math.random() - 0.5) * 50, y, w, 6);
    }
    vx.fillStyle = 'rgba(255,255,255,.09)'; vx.fillRect(0, ty, w, 5);

    const im = vx.getImageData(0, 0, w, h), d = im.data;
    const nAmp = prefs.calm ? 10 : (24 + near * 38 + (nvOn ? 14 : 0));
    let seed = (rngState = (rngState + ((t * 17) | 0)) | 0);

    for (let y = 0, i = 0; y < h; y++) {
      const y3 = (y & 3) * 4, yOdd = (y & 1) && !bw && !nvOn;
      for (let x = 0; x < w; x++, i += 4) {
        seed = (seed * 1664525 + 1013904223) | 0;
        const rnd = ((seed >>> 16) & 0xFF) * (1 / 255) - 0.5;
        const n = rnd * nAmp + (BY[y3 + (x & 3)] - 8) * 2;
        let r = d[i], gg = d[i + 1], bb = d[i + 2];
        if (nvOn) {
          const lum = (r * 0.25 + gg * 0.65 + bb * 0.1) * 1.45;
          r = lum * 0.28; gg = lum * 1.12; bb = lum * 0.32;
        } else if (bw) {
          r = gg = bb = (r * 0.3 + gg * 0.59 + bb * 0.11 - 90) * 1.55 + 90;
        }
        d[i] = q4(r + n + (yOdd ? 6 : 0));
        d[i + 1] = q4(gg + n);
        d[i + 2] = q4(bb + n - (yOdd ? 6 : 0));
      }
    }
    vx.putImageData(im, 0, 0);

    vx.font = '10px monospace';
    vx.fillStyle = nvOn ? '#9dffab' : '#e8e8e8';
    const recLabel = (((t / 600) | 0) % 2 ? '● REC' : '  REC') + (nvOn ? ' [IR]' : flashOn ? ' [FL]' : '');
    vx.fillText(recLabel, 5, h - 19);
    vx.fillText('PLAY ▶  DEC 12 1997  03:' + String(14 + ((tm / 60) | 0)).padStart(2, '0'), 5, h - 6);
  }

  let last = 0, fa = 0, fn = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    const rd = last ? (t - last) / 1000 : 0.016;
    fa += rd; fn++;
    if (fa > 2) {
      if (fn > 25 && fn / fa < 24 && qh > 104) { qh = Math.round(qh * 0.84); resize(); }
      fa = fn = 0;
    }
    const dt = Math.min(rd, 0.05);
    last = t;
    if (state === 'play' && !noteOpen) upd(dt);
    draw(dt);
    ren.render(scene, cam);
    vhs(t);
  }
  requestAnimationFrame(loop);

  /* Pointer-Lock-Free PC Camera Input (Free Mouse Look + Alt Unlock Toggle) */
  function applyLook(mx, my, base) {
    const k = base * prefs.sens;
    yaw -= mx * k;
    const inv = prefs.invertY ? -1 : 1;
    pitch = Math.max(-1.42, Math.min(1.42, pitch - my * k * inv));
  }

  addEventListener('mousemove', e => {
    if (state !== 'play' || noteOpen || touchMode || mouseUnlocked) return;
    if (!hasMousePos) {
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      hasMousePos = true;
      return;
    }
    let mx = e.clientX - lastMouseX;
    let my = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    mx = Math.max(-90, Math.min(90, mx));
    my = Math.max(-90, Math.min(90, my));
    applyLook(mx, my, 0.0048);
  });

  vh.addEventListener('mousedown', e => {
    if (state !== 'play' || noteOpen || touchMode) return;
    if (e.button === 2) {
      e.preventDefault();
      toggleFlashlight();
      return;
    }
    if (e.button === 0 && mouseUnlocked) {
      mouseUnlocked = false;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      hasMousePos = true;
      syncMouseModeUI();
    }
  });

  vh.addEventListener('contextmenu', e => { if (state === 'play') e.preventDefault(); });

  addEventListener('blur', () => {
    keys = {}; sprint = 0; holdingBreath = false; hasMousePos = false;
  });

  /* Touch Controls */
  let jid = null, lid = null, jo = [0, 0], lp = [0, 0];
  const jb = $('jb'), jk = $('jk');

  function pos(el, x, y, s) {
    el.style.display = 'block';
    el.style.left = (x - s / 2) + 'px';
    el.style.top = (y - s / 2) + 'px';
  }

  addEventListener('touchstart', e => {
    if (!touchMode) { touchMode = true; document.body.classList.add('touch-ui'); syncMouseModeUI(); }
    if (state !== 'play' || noteOpen) return;
    if (e.target.closest('button, #touch-right, #top-ctrl')) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.5) {
        if (jid === null) {
          jid = t.identifier; jo = [t.clientX, t.clientY];
          pos(jb, jo[0], jo[1], 104); pos(jk, jo[0], jo[1], 44);
        }
      } else if (lid === null) { lid = t.identifier; lp = [t.clientX, t.clientY]; }
    }
  }, { passive: false });

  addEventListener('touchmove', e => {
    if (state !== 'play' || noteOpen) return;
    if (jid === null && lid === null) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === jid) {
        const dx = t.clientX - jo[0], dy = t.clientY - jo[1], l = Math.hypot(dx, dy) || 1, k = Math.min(l, 52);
        jv = [dx / l * k / 52, dy / l * k / 52];
        pos(jk, jo[0] + dx / l * k, jo[1] + dy / l * k, 44);
      } else if (t.identifier === lid) {
        const mx = t.clientX - lp[0], my = t.clientY - lp[1]; lp = [t.clientX, t.clientY];
        applyLook(mx, my, 0.0085);
      }
    }
  }, { passive: false });

  function touchEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === jid) { jid = null; jv = [0, 0]; jb.style.display = jk.style.display = 'none'; }
      if (t.identifier === lid) lid = null;
    }
  }
  addEventListener('touchend', touchEnd);
  addEventListener('touchcancel', touchEnd);

  /* UI Button Wiring */
  function cycleSens(stepDir = 1) {
    if (stepDir > 0) prefs.sens = prefs.sens < 0.9 ? 1.0 : prefs.sens < 1.5 ? 1.6 : prefs.sens < 2.1 ? 2.2 : 0.6;
    else prefs.sens = Math.max(0.3, Math.min(3.0, prefs.sens * 0.8));
    savePrefs(); refreshMenuStats();
    msg('Sensitivitas ' + prefs.sens.toFixed(1) + 'x', 1200);
  }

  function toggleMode() { prefs.calm ^= 1; savePrefs(); refreshMenuStats(); }
  function toggleAudio() { ensureAudio(); prefs.muted = !prefs.muted; savePrefs(); updateMuteUI(); }
  function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
      else document.exitFullscreen().catch(() => {});
    } catch {}
  }

  [$('top-ctrl'), $('hb'), $('touch-right')].forEach(el => {
    el.addEventListener('mousedown', e => e.stopPropagation());
    el.addEventListener('pointerdown', e => e.stopPropagation());
    el.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
  });

  $('mbtn').addEventListener('click', toggleMouseUnlock);
  $('cm').addEventListener('click', toggleMode);
  $('ov-mode').addEventListener('click', toggleMode);
  $('se').addEventListener('click', () => cycleSens(1));
  $('ov-sens').addEventListener('click', () => cycleSens(1));
  $('audbtn').addEventListener('click', toggleAudio);
  $('ov-aud').addEventListener('click', toggleAudio);
  $('fsbtn').addEventListener('click', toggleFullscreen);

  $('diff-btn').addEventListener('click', () => {
    prefs.diff = prefs.diff === 'normal' ? 'nightmare' : 'normal';
    savePrefs(); refreshMenuStats();
  });

  $('inv-btn').addEventListener('click', () => {
    prefs.invertY = !prefs.invertY;
    savePrefs(); refreshMenuStats();
  });

  $('go').addEventListener('click', () => (state === 'pause' ? resume() : start()));
  $('restart-btn').addEventListener('click', start);
  $('note-close').addEventListener('click', closeNoteModal);

  $('hb').addEventListener('click', interact);
  $('hb').addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); interact(); }, { passive: false });

  $('flbtn').addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); toggleFlashlight(); }, { passive: false });
  $('flbtn').addEventListener('click', toggleFlashlight);

  $('irbtn').addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); toggleNightVision(); }, { passive: false });
  $('irbtn').addEventListener('click', toggleNightVision);

  $('crbtn').addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); toggleCrouch(); }, { passive: false });
  $('crbtn').addEventListener('click', toggleCrouch);

  const bbtn = $('breathbtn');
  bbtn.addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); holdingBreath = true; }, { passive: false });
  ['touchend', 'touchcancel'].forEach(n => bbtn.addEventListener(n, e => { e.stopPropagation(); holdingBreath = false; }));

  const spb = $('sp');
  spb.addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); sprint = 1; spb.style.background = 'rgba(122,21,21,.75)'; }, { passive: false });
  ['touchend', 'touchcancel'].forEach(n => spb.addEventListener(n, e => { e.stopPropagation(); sprint = 0; spb.style.background = ''; }));

  /* Keyboard Shortcuts */
  addEventListener('keydown', e => {
    keys[e.code] = 1;
    if (e.repeat) return;

    if (e.key === 'Alt' || e.code === 'AltLeft' || e.code === 'AltRight') {
      if (state === 'play' && !noteOpen) {
        e.preventDefault();
        toggleMouseUnlock();
      }
      return;
    }

    if (noteOpen) {
      if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Escape') { e.preventDefault(); closeNoteModal(); }
      return;
    }

    if (e.code === 'Space' && state === 'play' && hidden) e.preventDefault();

    if (e.code === 'KeyE') interact();
    else if (e.code === 'KeyQ') toggleFlashlight();
    else if (e.code === 'KeyV') toggleNightVision();
    else if (e.code === 'KeyZ' || e.code === 'ControlLeft' || e.code === 'ControlRight') toggleCrouch();
    else if (e.code === 'KeyC') toggleMode();
    else if (e.code === 'KeyM') toggleAudio();
    else if (e.code === 'KeyF') toggleFullscreen();
    else if ((e.code === 'KeyP' || e.code === 'Escape') && state === 'play') pause();
    else if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
      prefs.sens = Math.max(0.3, Math.min(3.0, prefs.sens * (e.code === 'BracketRight' ? 1.25 : 0.8)));
      savePrefs(); refreshMenuStats();
      msg('Sensitivitas ' + prefs.sens.toFixed(1) + 'x', 1200);
    }
  });

  addEventListener('keyup', e => {
    keys[e.code] = 0;
    if (e.key === 'Alt' || e.code === 'AltLeft' || e.code === 'AltRight') {
      if (state === 'play') e.preventDefault();
    }
  });

  refreshMenuStats();
})();
