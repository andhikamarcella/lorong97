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

  /* 5 Difficulty Configurations (Every Mode Has Distinct Pros & Drawbacks!) */
  const DIFF_ORDER = ['very_easy', 'easy', 'normal', 'hard', 'nightmare'];
  const DIFF_CFG = {
    very_easy: {
      label: 'VERY EASY', speed: 0.92, chase: 1.32, lunge: 6.2, sight: 0.65, batt: 0.45, evRate: 1.55, lockerDur: 3.4, dreadMul: 0.4, batCount: 10,
      stamDrain: 1.45, lidarMax: 7.0, lidarCD: 2.4, noiseMul: 0.6, deadLamp: 0.20, pillCount: 4, manSpd: 1.0, countsRecord: false,
      flaw: 'Kekurangan: Stamina boros (-45% daya lari), jangkauan LiDAR pendek (7m), & tidak masuk rekor kabur.'
    },
    easy: {
      label: 'EASY', speed: 1.10, chase: 1.55, lunge: 7.4, sight: 0.80, batt: 0.70, evRate: 1.25, lockerDur: 4.6, dreadMul: 0.65, batCount: 9,
      stamDrain: 1.0, lidarMax: 10.2, lidarCD: 2.4, noiseMul: 1.25, deadLamp: 0.48, pillCount: 3, manSpd: 1.2, countsRecord: true,
      flaw: 'Kekurangan: 48% lampu koridor padam sejak awal & langkahmu lebih berisik (+25% radius suara).'
    },
    normal: {
      label: 'NORMAL', speed: 1.30, chase: 1.85, lunge: 8.8, sight: 1.00, batt: 1.00, evRate: 1.00, lockerDur: 6.5, dreadMul: 1.0, batCount: 7,
      stamDrain: 1.0, lidarMax: 10.2, lidarCD: 2.4, noiseMul: 1.0, deadLamp: 0.28, pillCount: 3, manSpd: 1.55, countsRecord: true,
      flaw: 'Kekurangan: Baterai terbatas (7 buah) & manekin merayap lebih agresif saat tidak ditatap.'
    },
    hard: {
      label: 'HARD', speed: 1.48, chase: 2.12, lunge: 9.5, sight: 1.15, batt: 1.25, evRate: 0.80, lockerDur: 7.8, dreadMul: 1.25, batCount: 6,
      stamDrain: 1.05, lidarMax: 10.2, lidarCD: 3.8, noiseMul: 1.28, deadLamp: 0.35, pillCount: 2, manSpd: 1.85, countsRecord: true,
      flaw: 'Kekurangan: Monster cepat & pendengaran tajam (+28%), jeda isi ulang LiDAR lebih lama (3.8 detik).'
    },
    nightmare: {
      label: 'NIGHTMARE', speed: 1.65, chase: 2.38, lunge: 10.3, sight: 1.28, batt: 1.50, evRate: 0.62, lockerDur: 9.2, dreadMul: 1.5, batCount: 5,
      stamDrain: 1.2, lidarMax: 9.5, lidarCD: 4.2, noiseMul: 1.4, deadLamp: 0.55, pillCount: 0, manSpd: 2.1, countsRecord: true,
      flaw: 'Kekurangan: Tanpa Obat Penenang di map (0 pil), baterai boros (1.5x), sering blackout & monster sangat brutal.'
    }
  };
  const diffCfg = () => DIFF_CFG[prefs.diff] || DIFF_CFG.normal;

  /* Seeded PRNG */
  let rngSeed = 1997;
  function setSeed(s) { rngSeed = (s >>> 0) || 1997; }
  function rng() {
    rngSeed = (rngSeed + 0x6D2B79F5) | 0;
    let t = Math.imul(rngSeed ^ (rngSeed >>> 15), 1 | rngSeed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /* Preferences & Persistence */
  const PREFS_KEY = 'lorong97_prefs_v6';
  const prefs = {
    sens: 1.0,
    invertY: false,
    calm: 0,
    muted: false,
    diff: 'normal',
    bestTimes: {},
    escapes: 0
  };

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) Object.assign(prefs, JSON.parse(raw));
      if (!DIFF_CFG[prefs.diff]) prefs.diff = 'normal';
      if (!prefs.bestTimes) prefs.bestTimes = {};
    } catch {}
  }

  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch {}
  }

  loadPrefs();

  /* Scene & Camera */
  let qh = 156;
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(72, 1, 0.1, 28);
  cam.rotation.order = 'YXZ';
  scene.add(cam);

  /* World-space fog (kept subtle & supplemented by real localized world lights + world mist banks!) */
  scene.background = new T.Color(0x090a0a);
  scene.fog = new T.FogExp2(0x090a0a, 0.105);

  const playerAura = new T.PointLight(0xd9d4c5, 0.24, 4.0, 2.0);
  cam.add(playerAura);

  /* Localized World Lamp Pool (4 real PointLights placed at nearest lit ceiling lamps!) */
  const lampLights = Array.from({ length: 4 }, () => {
    const pl = new T.PointLight(0xc8dcd0, 0, 7.5, 1.8);
    scene.add(pl);
    return pl;
  });

  /* Realistic Flashlight with Independent Hand Inertia */
  const flashRig = new T.Object3D();
  scene.add(flashRig);
  const flashLight = new T.SpotLight(0xfff1d0, 2.55, 18.5, Math.PI / 4.4, 0.62, 1.35);
  flashLight.position.set(0.16, -0.1, 0.04);
  const flashTarget = new T.Object3D();
  flashTarget.position.set(0, -0.04, -1);
  flashRig.add(flashLight);
  flashRig.add(flashTarget);
  flashLight.target = flashTarget;

  /* Dual-Hand PS1 Viewmodels */
  const handRig = new T.Group();
  const leftHandRig = new T.Group();
  cam.add(handRig, leftHandRig);

  const handSleeveMat = new T.MeshLambertMaterial({ color: 0x26292b, flatShading: true });
  const handSkinMat = new T.MeshLambertMaterial({ color: 0x9b8977, flatShading: true });
  const flashBodyMat = new T.MeshLambertMaterial({ color: 0x1b1b1b, flatShading: true });
  const flashLensMat = new T.MeshBasicMaterial({ color: 0xfff0b8, fog: false });
  const lidarLensMat = new T.MeshBasicMaterial({ color: 0x550808, fog: false });

  const rArm = new T.Mesh(new T.BoxGeometry(0.11, 0.11, 0.42), handSleeveMat); rArm.position.set(0, -0.02, 0.14);
  const rPalm = new T.Mesh(new T.BoxGeometry(0.09, 0.08, 0.12), handSkinMat); rPalm.position.set(0, 0, -0.08);
  const fTube = new T.Mesh(new T.CylinderGeometry(0.032, 0.026, 0.22, 6), flashBodyMat); fTube.rotation.x = Math.PI / 2; fTube.position.set(0, 0.03, -0.14);
  const fHead = new T.Mesh(new T.CylinderGeometry(0.044, 0.032, 0.06, 6), flashBodyMat); fHead.rotation.x = Math.PI / 2; fHead.position.set(0, 0.03, -0.26);
  const fLens = new T.Mesh(new T.CylinderGeometry(0.038, 0.038, 0.01, 6), flashLensMat); fLens.rotation.x = Math.PI / 2; fLens.position.set(0, 0.03, -0.292);
  const lidarBox = new T.Mesh(new T.BoxGeometry(0.036, 0.032, 0.08), flashBodyMat); lidarBox.position.set(-0.042, 0.045, -0.19);
  const lidarDot = new T.Mesh(new T.BoxGeometry(0.018, 0.018, 0.01), lidarLensMat); lidarDot.position.set(-0.042, 0.045, -0.235);
  handRig.add(rArm, rPalm, fTube, fHead, fLens, lidarBox, lidarDot);
  handRig.position.set(0.24, -0.22, -0.35);

  const lArm = new T.Mesh(new T.BoxGeometry(0.1, 0.1, 0.42), handSleeveMat); lArm.position.set(0, -0.02, 0.15);
  const lPalm = new T.Mesh(new T.BoxGeometry(0.085, 0.075, 0.12), handSkinMat); lPalm.position.set(0, 0, -0.09);
  leftHandRig.add(lArm, lPalm);
  leftHandRig.position.set(-0.26, -0.36, -0.32);

  const ambLight = new T.AmbientLight(0x090a09, 1);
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
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d');
    for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) {
      const v = 0.65 + Math.random() * 0.35, L = j < 19;
      x.fillStyle = `rgb(${((L ? 195 : 88) * v) | 0},${((L ? 190 : 104) * v) | 0},${((L ? 170 : 92) * v) | 0})`;
      x.fillRect(i, j, 1, 1);
    }
    x.fillStyle = '#101010'; x.fillRect(0, 19, 32, 1);
    x.fillStyle = 'rgba(35,18,8,.6)';
    for (let i = 0; i < 7; i++) x.fillRect((Math.random() * 30) | 0, 0, 1 + ((Math.random() * 2) | 0), 8 + ((Math.random() * 22) | 0));
    const t = new T.CanvasTexture(c); t.magFilter = t.minFilter = T.NearestFilter; return t;
  }

  function ck() {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d');
    for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) {
      const v = 0.68 + Math.random() * 0.34, k = ((i >> 4) + (j >> 4)) & 1;
      x.fillStyle = `rgb(${((k ? 158 : 54) * v) | 0},${((k ? 158 : 56) * v) | 0},${((k ? 148 : 52) * v) | 0})`;
      x.fillRect(i, j, 1, 1);
    }
    const t = new T.CanvasTexture(c); t.magFilter = t.minFilter = T.NearestFilter;
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(G * 3, G * 3); return t;
  }

  function mk(a, rep) {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d');
    for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) {
      const v = 0.55 + Math.random() * 0.45;
      x.fillStyle = `rgb(${(a[0] * v) | 0},${(a[1] * v) | 0},${(a[2] * v) | 0})`;
      x.fillRect(i, j, 1, 1);
    }
    x.fillStyle = 'rgba(85,0,0,.55)';
    for (let i = 0; i < 5; i++) x.fillRect((Math.random() * 30) | 0, 0, 2, 6 + ((Math.random() * 20) | 0));
    const t = new T.CanvasTexture(c); t.magFilter = t.minFilter = T.NearestFilter;
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); return t;
  }

  function mkMistTex() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    const g0 = x.createRadialGradient(32, 32, 2, 32, 32, 30);
    g0.addColorStop(0, 'rgba(130, 148, 138, 0.22)');
    g0.addColorStop(0.55, 'rgba(95, 110, 102, 0.09)');
    g0.addColorStop(1, 'rgba(0, 0, 0, 0)');
    x.fillStyle = g0; x.fillRect(0, 0, 64, 64);
    const t = new T.CanvasTexture(c); t.magFilter = t.minFilter = T.NearestFilter; return t;
  }
  const mistTex = mkMistTex();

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
    const a = (g, m, x, y, z, p) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); (p || e).add(o); return o; };

    const mkLeg = x => {
      const hip = new T.Group(); hip.position.set(x, 1.08, 0); e.add(hip);
      a(new T.BoxGeometry(0.08, 0.56, 0.08), sk, 0, -0.28, 0, hip);
      const knee = new T.Group(); knee.position.set(0, -0.56, 0); hip.add(knee);
      a(new T.BoxGeometry(0.07, 0.54, 0.07), sk, 0, -0.27, 0.01, knee);
      hip.knee = knee;
      return hip;
    };
    e.legL = mkLeg(-0.12); e.legR = mkLeg(0.12);

    const up = new T.Group(); up.position.y = 1.08; up.rotation.x = 0.42; e.add(up); e.upper = up;
    a(new T.CylinderGeometry(0.18, 0.34, 1.25, 6), gn, 0, 0.55, 0, up);
    a(new T.BoxGeometry(0.14, 0.32, 0.025), bl, 0.08, 0.48, 0.3, up);
    a(new T.BoxGeometry(0.22, 0.18, 0.025), bl, -0.09, 0.12, 0.33, up);

    const mkArm = s => {
      const sh = new T.Group(); sh.position.set(s * 0.25, 1.06, 0.05); up.add(sh);
      a(new T.BoxGeometry(0.065, 0.82, 0.065), sk, s * 0.02, -0.4, 0, sh);
      const elb = new T.Group(); elb.position.set(s * 0.02, -0.82, 0); sh.add(elb);
      a(new T.BoxGeometry(0.058, 0.78, 0.058), sk, 0, -0.38, 0.02, elb);
      a(new T.BoxGeometry(0.11, 0.28, 0.05), bl, 0, -0.82, 0.05, elb);
      sh.elbow = elb;
      return sh;
    };
    e.armL = mkArm(-1); e.armR = mkArm(1);

    const h = new T.Group(); h.position.set(0, 1.28, 0.13); up.add(h); e.head = h;
    a(new T.SphereGeometry(0.21, 6, 5), sk, 0, 0, 0, h).scale.y = 1.32;
    for (let i = 0; i < 24; i++) {
      const t = (i / 23) * Math.PI * 2, hh = 0.75 + Math.random() * 0.75;
      a(new T.BoxGeometry(0.035, hh, 0.035), hr, Math.cos(t) * 0.21, -hh / 2 + 0.16, Math.sin(t) * 0.2, h);
    }
    for (let i = 0; i < 6; i++) a(new T.BoxGeometry(0.03, 0.52 + Math.random() * 0.4, 0.03), hr, (i - 2.5) * 0.07, -0.1, 0.22, h);
    [-0.075, 0.075].forEach(x => {
      a(new T.BoxGeometry(0.065, 0.036, 0.02), ey, x, 0.06, 0.235, h);
      a(new T.BoxGeometry(0.018, 0.022, 0.025), ir, x, 0.06, 0.242, h);
    });
    const jaw = new T.Mesh(new T.BoxGeometry(0.14, 0.12, 0.04), new T.MeshBasicMaterial({ color: 0x050101 }));
    jaw.position.set(0, -0.12, 0.215); h.add(jaw); e.jaw = jaw;
    for (let i = 0; i < 7; i++) a(new T.BoxGeometry(0.015, 0.042, 0.015), ey, (i - 3) * 0.024, -0.09, 0.238, h);
    return e;
  }

  function mkMannequin() {
    const m = new T.Group();
    const mat = snap(new T.MeshLambertMaterial({ color: 0xbcb5a6, flatShading: true }));
    const dark = new T.MeshBasicMaterial({ color: 0x080404 });
    const a = (g, mt, x, y, z) => { const o = new T.Mesh(g, mt); o.position.set(x, y, z); m.add(o); return o; };
    a(new T.CylinderGeometry(0.18, 0.14, 0.9, 6), mat, 0, 1.05, 0);
    a(new T.BoxGeometry(0.1, 0.7, 0.1), mat, -0.1, 0.35, 0);
    a(new T.BoxGeometry(0.1, 0.7, 0.1), mat, 0.1, 0.35, 0);
    a(new T.BoxGeometry(0.08, 0.65, 0.08), mat, -0.24, 1.18, 0.15).rotation.x = -0.8;
    a(new T.BoxGeometry(0.08, 0.65, 0.08), mat, 0.24, 1.18, 0.15).rotation.x = -0.8;
    const hd = a(new T.SphereGeometry(0.16, 6, 5), mat, 0, 1.66, 0.02); hd.scale.y = 1.22;
    a(new T.BoxGeometry(0.05, 0.04, 0.03), dark, -0.06, 1.69, 0.16);
    a(new T.BoxGeometry(0.05, 0.04, 0.03), dark, 0.06, 1.69, 0.16);
    return m;
  }

  function mkTeammate(name) {
    const p = new T.Group();
    const coat = snap(new T.MeshLambertMaterial({ color: 0x3b4d3f, flatShading: true }));
    const pants = snap(new T.MeshLambertMaterial({ color: 0x222428, flatShading: true }));
    const skin = snap(new T.MeshLambertMaterial({ color: 0xc2aa92, flatShading: true }));
    const a = (g, mt, x, y, z, par) => { const o = new T.Mesh(g, mt); o.position.set(x, y, z); (par || p).add(o); return o; };
    p.legL = a(new T.BoxGeometry(0.12, 0.75, 0.12), pants, -0.11, 0.38, 0);
    p.legR = a(new T.BoxGeometry(0.12, 0.75, 0.12), pants, 0.11, 0.38, 0);
    p.torso = new T.Group(); p.torso.position.y = 0.76; p.add(p.torso);
    a(new T.BoxGeometry(0.42, 0.68, 0.24), coat, 0, 0.34, 0, p.torso);
    p.armL = a(new T.BoxGeometry(0.1, 0.56, 0.1), coat, -0.27, 0.36, 0, p.torso);
    p.armR = a(new T.BoxGeometry(0.1, 0.56, 0.1), coat, 0.27, 0.36, -0.12, p.torso); p.armR.rotation.x = -0.7;
    p.head = a(new T.BoxGeometry(0.24, 0.26, 0.24), skin, 0, 0.84, 0, p.torso);
    const coneGeo = new T.ConeGeometry(0.85, 3.8, 8, 1, true); coneGeo.translate(0, -1.9, 0); coneGeo.rotateX(Math.PI / 2);
    p.cone = new T.Mesh(coneGeo, new T.MeshBasicMaterial({ color: 0xfff0c2, transparent: true, opacity: 0.11, side: T.DoubleSide, depthWrite: false }));
    p.cone.position.set(0.27, 0.36, -0.25); p.torso.add(p.cone);
    const nc = document.createElement('canvas'); nc.width = 160; nc.height = 36;
    const nx = nc.getContext('2d'); nx.font = 'bold 16px Courier New'; nx.fillStyle = '#c8efc0'; nx.textAlign = 'center'; nx.fillText(name || 'REKAN', 80, 24);
    const nt = new T.CanvasTexture(nc); nt.magFilter = nt.minFilter = T.NearestFilter;
    const tag = new T.Mesh(new T.PlaneGeometry(0.95, 0.22), new T.MeshBasicMaterial({ map: nt, transparent: true, fog: false }));
    tag.position.set(0, 1.2, 0); p.torso.add(tag); p.tag = tag;
    return p;
  }

  const en = mkEnemy3();
  const enEyeLight = new T.PointLight(0xff1414, 0.55, 2.6, 2);
  en.head.add(enEyeLight);
  const gh = mkEnemy3();
  const crawler = mkEnemy3();
  crawler.rotation.x = Math.PI * 0.45;
  crawler.scale.set(0.85, 0.85, 0.85);
  scene.add(en, gh, crawler);
  gh.visible = false;
  crawler.visible = false;

  /* ======================================================================
     TRUE TOP-TO-BOTTOM HIGH-DENSITY LiDAR SCANNER (LIDAR.exe / Scanner Sombre)
     ====================================================================== */
  const LIDAR_MAX = 4600;
  const lidarPos = new Float32Array(LIDAR_MAX * 3);
  const lidarCol = new Float32Array(LIDAR_MAX * 3);
  const lidarGeo = new T.BufferGeometry();
  lidarGeo.setAttribute('position', new T.BufferAttribute(lidarPos, 3));
  lidarGeo.setAttribute('color', new T.BufferAttribute(lidarCol, 3));
  const lidarMat = new T.PointsMaterial({
    size: 0.082,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false
  });
  const lidarPoints = new T.Points(lidarGeo, lidarMat);
  lidarPoints.frustumCulled = false;
  scene.add(lidarPoints);

  let lidarBoxes = []; // Static & prop AABBs { minX, maxX, minY, maxY, minZ, maxZ, r, g, b }
  let lidarCount = 0;
  let lidarLife = 0;
  let lidarScanning = false;
  let lidarRow = 0;
  const LIDAR_ROWS = 42;
  const LIDAR_COLS = 76;
  let lidarScanAccum = 0;
  let lidarSnap = null;
  let lidarFoundRed = false;
  let lidarCD = 0;
  let lidarAnimT = 0;

  function addLidarBox(cx, cy, cz, sx, sy, sz, r = 0.55, g0 = 0.72, b = 0.74) {
    lidarBoxes.push({
      minX: cx - sx * 0.5, maxX: cx + sx * 0.5,
      minY: cy - sy * 0.5, maxY: cy + sy * 0.5,
      minZ: cz - sz * 0.5, maxZ: cz + sz * 0.5,
      r, g: g0, b
    });
  }

  function rayBox(ox, oy, oz, dx, dy, dz, bx0, maxT) {
    let tmin = 0.15, tmax = maxT;
    const invX = 1 / (dx || 1e-8), invY = 1 / (dy || 1e-8), invZ = 1 / (dz || 1e-8);
    let t1 = (bx0.minX - ox) * invX, t2 = (bx0.maxX - ox) * invX;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;

    t1 = (bx0.minY - oy) * invY; t2 = (bx0.maxY - oy) * invY;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;

    t1 = (bx0.minZ - oz) * invZ; t2 = (bx0.maxZ - oz) * invZ;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
    return tmin;
  }

  function castLidarRay(ox, oy, oz, dx, dy, dz) {
    const MAX_D = diffCfg().lidarMax;
    let bestT = MAX_D + 1;
    let cr = 0.65, cg = 0.85, cb = 0.88, isRed = false;

    /* 1. Floor & Ceiling */
    if (dy < -0.001) {
      const tFl = -oy / dy;
      if (tFl > 0.2 && tFl < bestT) { bestT = tFl; cr = 0.35; cg = 0.5; cb = 0.52; }
    } else if (dy > 0.001) {
      const tCe = (3.0 - oy) / dy;
      if (tCe > 0.2 && tCe < bestT) { bestT = tCe; cr = 0.3; cg = 0.42; cb = 0.45; }
    }

    /* 2. Maze Walls (EXACT 2D Amanatides-Woo DDA intersection — zero concentric ring artifacts!) */
    const horizLen = Math.hypot(dx, dz);
    if (horizLen > 1e-4) {
      const hdx = dx / horizLen, hdz = dz / horizLen;
      let mapX = Math.floor(ox / S), mapZ = Math.floor(oz / S);
      const deltaDistX = Math.abs(S / (hdx || 1e-8));
      const deltaDistZ = Math.abs(S / (hdz || 1e-8));
      const stepX = hdx < 0 ? -1 : 1;
      const stepZ = hdz < 0 ? -1 : 1;
      let sideDistX = hdx < 0 ? ((ox - mapX * S) / S) * deltaDistX : (((mapX + 1) * S - ox) / S) * deltaDistX;
      let sideDistZ = hdz < 0 ? ((oz - mapZ * S) / S) * deltaDistZ : (((mapZ + 1) * S - oz) / S) * deltaDistZ;
      let side = 0;
      for (let step = 0; step < 12; step++) {
        let hDist;
        if (sideDistX < sideDistZ) { hDist = sideDistX; sideDistX += deltaDistX; mapX += stepX; side = 0; }
        else { hDist = sideDistZ; sideDistZ += deltaDistZ; mapZ += stepZ; side = 1; }
        const tWall = hDist / horizLen;
        if (tWall > Math.min(bestT, MAX_D)) break;
        if (g[mapZ]?.[mapX] !== 0) {
          const yHit = oy + dy * tWall;
          if (yHit >= 0 && yHit <= 3.0) {
            bestT = tWall;
            const edgeShade = side === 0 ? 0.92 : 0.72;
            const trim = Math.abs(yHit - 1.22) < 0.06 ? 1.25 : 1.0;
            cr = 0.25 * edgeShade * trim;
            cg = 0.85 * edgeShade * trim;
            cb = 0.92 * edgeShade * trim;
          }
          break;
        }
      }
    }

    /* 3. Static Props (Lockers, Beds, Exit, Doors) */
    for (let i = 0; i < lidarBoxes.length; i++) {
      const b = lidarBoxes[i];
      const t = rayBox(ox, oy, oz, dx, dy, dz, b, bestT);
      if (t > 0 && t < bestT) { bestT = t; cr = b.r; cg = b.g; cb = b.b; isRed = false; }
    }

    /* 4. Movable Physics Props */
    for (let i = 0; i < physProps.length; i++) {
      const p = physProps[i];
      const t = rayBox(ox, oy, oz, dx, dy, dz, {
        minX: p.x - p.r, maxX: p.x + p.r, minY: 0, maxY: p.h, minZ: p.z - p.r, maxZ: p.z + p.r
      }, bestT);
      if (t > 0 && t < bestT) { bestT = t; cr = 0.82; cg = 0.78; cb = 0.65; isRed = false; }
    }

    /* 5. Collectibles (Dolls, Batteries, IR, Pills) */
    dolls.forEach(o => {
      if (!o.visible) return;
      const t = rayBox(ox, oy, oz, dx, dy, dz, { minX: o.position.x - 0.2, maxX: o.position.x + 0.2, minY: o.position.y - 0.2, maxY: o.position.y + 0.45, minZ: o.position.z - 0.2, maxZ: o.position.z + 0.2 }, bestT);
      if (t > 0 && t < bestT) { bestT = t; cr = 1.0; cg = 0.75; cb = 0.15; isRed = false; }
    });
    if (irItem && irItem.visible) {
      const t = rayBox(ox, oy, oz, dx, dy, dz, { minX: irItem.position.x - 0.22, maxX: irItem.position.x + 0.22, minY: 0.2, maxY: 0.8, minZ: irItem.position.z - 0.22, maxZ: irItem.position.z + 0.22 }, bestT);
      if (t > 0 && t < bestT) { bestT = t; cr = 0.2; cg = 1.0; cb = 0.4; isRed = false; }
    }

    /* 6. MONSTER, GHOST & MANNEQUINS -> GLOWING BLOOD-RED SILHOUETTE! */
    const testRed = (ex, ez, hMax, rad) => {
      const torsoT = rayBox(ox, oy, oz, dx, dy, dz, { minX: ex - rad, maxX: ex + rad, minY: 0, maxY: hMax * 0.76, minZ: ez - rad, maxZ: ez + rad }, bestT);
      const headT = rayBox(ox, oy, oz, dx, dy, dz, { minX: ex - rad * 0.65, maxX: ex + rad * 0.65, minY: hMax * 0.76, maxY: hMax, minZ: ez - rad * 0.65, maxZ: ez + rad * 0.65 }, bestT);
      const hitT = (torsoT > 0 && headT > 0) ? Math.min(torsoT, headT) : Math.max(torsoT, headT);
      if (hitT > 0 && hitT < bestT) {
        bestT = hitT;
        const yH = oy + dy * hitT;
        if (yH > hMax * 0.86 && yH < hMax * 0.94 && Math.random() < 0.28) {
          cr = 1.0; cg = 0.92; cb = 0.92; // pinpoint terrifying white eyes!
        } else {
          cr = 1.0; cg = 0.04; cb = 0.04;
        }
        isRed = true;
      }
    };

    if (en.visible) testRed(en.position.x, en.position.z, 2.38, 0.34);
    if (gh.visible) testRed(gh.position.x, gh.position.z, 2.32, 0.32);
    mannequins.forEach(m => testRed(m.mesh.position.x, m.mesh.position.z, 1.85, 0.25));

    if (bestT > MAX_D) return;
    if (isRed) lidarFoundRed = true;
    const distFade = isRed ? 1.0 : Math.max(0.28, 1 - bestT / (MAX_D + 1.5));
    if (lidarCount < LIDAR_MAX) {
      const i3 = lidarCount * 3;
      lidarPos[i3] = ox + dx * bestT;
      lidarPos[i3 + 1] = Math.max(0.02, Math.min(2.98, oy + dy * bestT));
      lidarPos[i3 + 2] = oz + dz * bestT;
      lidarCol[i3] = cr * distFade;
      lidarCol[i3 + 1] = cg * distFade;
      lidarCol[i3 + 2] = cb * distFade;
      lidarCount++;
    }
  }

  function triggerLidarScan() {
    if (state !== 'play' || noteOpen || downed) return;
    if (lidarCD > 0 || lidarScanning) return;
    lidarCD = diffCfg().lidarCD;
    lidarAnimT = 0.45;
    handClickT = 0.2;
    lidarCount = 0;
    lidarLife = 7.2;
    lidarScanning = true;
    lidarRow = 0;
    lidarScanAccum = 0;
    lidarFoundRed = false;
    lidarMat.opacity = 1;
    lidarSnap = {
      ox: cam.position.x, oy: cam.position.y, oz: cam.position.z,
      yaw, pitch
    };
    lidarSfx();
    emitNoise(P.x, P.z, 4.2);
  }

  function stepLidarSweep(dt) {
    const bar = $('lidar-sweep');
    if (lidarScanning && lidarSnap) {
      lidarScanAccum += dt;
      const targetRow = Math.min(LIDAR_ROWS, Math.floor((lidarScanAccum / 0.68) * LIDAR_ROWS));
      const { ox, oy, oz, yaw: sy, pitch: sp } = lidarSnap;
      while (lidarRow < targetRow) {
        const vNorm = lidarRow / (LIDAR_ROWS - 1); // 0 (top) -> 1 (bottom)
        const pitchAng = sp + (0.52 - vNorm * 1.12);
        const cp = Math.cos(pitchAng), spSin = Math.sin(pitchAng);
        for (let c = 0; c < LIDAR_COLS; c++) {
          const uNorm = (c / (LIDAR_COLS - 1)) - 0.5;
          const rayYaw = sy - uNorm * 1.75;
          const dx = -Math.sin(rayYaw) * cp;
          const dy = spSin;
          const dz = -Math.cos(rayYaw) * cp;
          castLidarRay(ox, oy, oz, dx, dy, dz);
        }
        lidarRow++;
      }
      lidarGeo.attributes.position.needsUpdate = true;
      lidarGeo.attributes.color.needsUpdate = true;
      lidarGeo.setDrawRange(0, lidarCount);

      bar.style.opacity = 1;
      bar.style.top = Math.min(99, (lidarRow / LIDAR_ROWS) * 100) + '%';

      if (lidarRow >= LIDAR_ROWS) {
        lidarScanning = false;
        bar.style.opacity = 0;
        if (lidarFoundRed) {
          dread = Math.min(1, dread + 0.18);
          stinger();
          msg('PEMINDAIAN LIDAR: SOSOK MERAH TERDETEKSI!', 2400);
        }
      }
    } else {
      bar.style.opacity = 0;
    }

    if (lidarLife > 0) {
      lidarLife -= dt;
      lidarMat.opacity = Math.min(1, lidarLife / 2.0);
      if (lidarLife <= 0) { lidarMat.opacity = 0; lidarCount = 0; lidarGeo.setDrawRange(0, 0); }
    }
  }

  /* World-Anchored Dust (NOT following camera!) */
  const dN = 450;
  const dp = new Float32Array(dN * 3);
  for (let i = 0; i < dN; i++) {
    dp[i * 3] = Math.random() * G * S;
    dp[i * 3 + 1] = Math.random() * 2.9;
    dp[i * 3 + 2] = Math.random() * G * S;
  }
  const dm = new T.BufferGeometry(); dm.setAttribute('position', new T.BufferAttribute(dp, 3));
  const dust = new T.Points(dm, new T.PointsMaterial({ color: 0xc2c8c4, size: 0.06, transparent: true, opacity: 0.55 }));
  dust.frustumCulled = false;
  scene.add(dust);

  /* Game State */
  let lockers = [], lamps = [], stairs = [], doors = [], dolls = [], batteries = [], notes = [], hangs = [], puddles = [], physProps = [], beds = [], switches = [], phones = [], pills = [], mannequins = [], footprints = [], fogWisps = [];
  let irItem = null, irUnlocked = false;
  let exitM = null, exitDoorPivot = null, exitLightMat = null;
  let hidden = 0, hl = null, hy = 0, crouch = false, eyeH = 1.55;
  let nearL = null, nearD = null, nearN = null, nearMate = null, nearBed = null, nearSwitch = null, nearPhone = null, nearPhys = null, nearCorpse = null, knk = 0, talkT = 8;
  let bobT = 0, rollS = 0, bobPitch = 0, gpA = false, gpF = false, gpC = false;
  let g, dist, state = 'menu', P = { x: 0, z: 0, vx: 0, vz: 0 }, yaw = 0, pitch = 0;
  let flashYaw = 0, flashPitch = 0, handClickT = 0, handReloadT = 0, reachAnimT = 0;
  let got = 0, notesRead = 0, tm = 0, evT = 16, blackT = 0, shake = 0, scareT = 0, scareD = 1;
  let hb = 0, near = 0, dread = 0, bw = 0, emfLevel = 1, emfBeepT = 0, bloodyStepsLeft = 0, bloodLensAmt = 0;
  let sprint = 0, stam = 1, tired = 0, flashOn = true, nvOn = false, battery = 1;
  let breathStam = 1, breathTired = false, holdingBreath = false, noiseLevel = 0;
  let stepT = 0, fk = 0, ambT = 5, pt = '';
  let jv = [0, 0], keys = {}, noteOpen = false, stairCD = 0;
  let crawlState = { active: false, x: 0, z: 0, vx: 0, vz: 0, t: 0 };
  let evpActive = false, evpTimer = 0;

  /* Multiplayer State */
  let isMultiplayer = false, downed = false, bleedTimer = 25;
  const remotePlayers = new Map();
  let netSyncAccum = 0, enSyncAccum = 0;

  /* Realistic Monster AI State */
  let aiState = 'patrol', aiGoal = [1, 1], aiGoalStr = '', aiDist = null;
  let aiPauseT = 0, aiLostSightT = 0, lastSeenPos = null, lastKnownLocker = null;
  let checkLockerRef = null, checkTimer = 0, checkMaxTimer = 6.5, checkBangCooldown = 0, checkBaitT = 0, checkBaitBack = false, lockerCheckCD = 0;
  let dashS = 0, dashT = 0, lt = 5, enStepT = 0, enBreathT = 0, headTwitch = 0;

  /* Pointer-Lock-Free PC Camera */
  const hasFinePointer = matchMedia('(any-pointer: fine)').matches;
  let touchMode = !hasFinePointer;
  let mouseUnlocked = false, hasMousePos = false, lastMouseX = 0, lastMouseY = 0;

  /* Timer Registry */
  const activeTimers = new Set(), activeIntervals = new Set();
  function addTimer(fn, ms) { const id = setTimeout(() => { activeTimers.delete(id); fn(); }, ms); activeTimers.add(id); return id; }
  function addInterval(fn, ms) { const id = setInterval(fn, ms); activeIntervals.add(id); return id; }
  function clearAsync() { activeTimers.forEach(clearTimeout); activeTimers.clear(); activeIntervals.forEach(clearInterval); activeIntervals.clear(); }

  /* Helpers */
  const mc = {};
  const lm = c => mc[c] || (mc[c] = snap(new T.MeshLambertMaterial({ color: c, flatShading: true })));
  const bx = (w, h, d, c, x, y, z) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), lm(c)); o.position.set(x, y, z); return o; };
  const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
  const solid = (x, z) => g[Math.floor(z / S)]?.[Math.floor(x / S)] !== 0;

  function hit(x, z, r) {
    if (solid(x - r, z - r) || solid(x + r, z - r) || solid(x - r, z + r) || solid(x + r, z + r)) return true;
    for (let i = 0; i < beds.length; i++) {
      const b = beds[i];
      if (x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ) return true;
    }
    return false;
  }

  function hasLOS(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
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
        if (g[ny]?.[nx] === 0 && d[ny][nx] < 0) { d[ny][nx] = d[y][x] + 1; q.push([nx, ny]); }
      }
    }
    return d;
  }

  function setAiGoal(gx, gy) {
    const key = gx + ',' + gy;
    if (key !== aiGoalStr || !aiDist) { aiGoal = [gx, gy]; aiGoalStr = key; aiDist = bfs(gx, gy); }
  }

  function pickPatrolGoal() {
    const ex = Math.floor(en.position.x / S), ey = Math.floor(en.position.z / S), choices = [];
    for (let y = 1; y < G - 1; y++) for (let x = 1; x < G - 1; x++) {
      if (g[y][x] === 0 && Math.hypot(x - ex, y - ey) >= 6) choices.push([x, y]);
    }
    if (choices.length) { const [gx, gy] = choices[(Math.random() * choices.length) | 0]; setAiGoal(gx, gy); }
  }

  function gen() {
    g = Array.from({ length: G }, () => Array(G).fill(1));
    const st = [[1, 1]]; g[1][1] = 0;
    while (st.length) {
      const [x, y] = st[st.length - 1];
      const d = dirs.map(([a, b]) => [a * 2, b * 2]).sort(() => rng() - 0.5).filter(([a, b]) => {
        const nx = x + a, ny = y + b;
        return nx > 0 && ny > 0 && nx < G - 1 && ny < G - 1 && g[ny][nx];
      });
      if (!d.length) { st.pop(); continue; }
      const [a, b] = d[0];
      g[y + b / 2][x + a / 2] = 0; g[y + b][x + a] = 0; st.push([x + a, y + b]);
    }
    for (let i = 0; i < 16; i++) {
      const x = 1 + ((rng() * (G - 2)) | 0), y = 1 + ((rng() * (G - 2)) | 0);
      if (g[y][x] && (x % 2) !== (y % 2)) g[y][x] = 0;
    }
  }

  function sign(txt, x, y, dx, dz, col = '#a00') {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const q = c.getContext('2d'); q.font = 'bold 13px Courier New'; q.fillStyle = col; q.textAlign = 'center'; q.fillText(txt, 64, 36);
    const t = new T.CanvasTexture(c); t.magFilter = t.minFilter = T.NearestFilter;
    const m = new T.Mesh(new T.PlaneGeometry(2, 1), new T.MeshBasicMaterial({ map: t, transparent: true }));
    m.position.set((x + 0.5) * S + dx * (S / 2 - 0.03), 1.65, (y + 0.5) * S + dz * (S / 2 - 0.03));
    m.rotation.y = Math.atan2(-dx, -dz);
    world.add(m);
  }

  function door(o, a, b, n) {
    const c = document.createElement('canvas'); c.width = 48; c.height = 96;
    const x = c.getContext('2d');
    x.fillStyle = '#4a4d46'; x.fillRect(0, 0, 48, 96); x.fillStyle = '#2a2c28'; x.fillRect(3, 3, 42, 90);
    x.fillStyle = '#0a0a0a'; x.fillRect(14, 14, 20, 22); x.fillStyle = '#777';
    for (let i = 0; i < 4; i++) x.fillRect(17 + i * 5, 14, 2, 22);
    x.fillStyle = '#bbb'; x.fillRect(14, 44, 20, 9); x.fillStyle = '#000'; x.font = '8px monospace'; x.fillText(n, 17, 51);
    x.fillStyle = 'rgba(80,0,0,.5)'; x.fillRect(32, 60, 3, 25);
    const t = new T.CanvasTexture(c); t.magFilter = t.minFilter = T.NearestFilter;
    const m = new T.Mesh(new T.PlaneGeometry(1.3, 2.4), new T.MeshLambertMaterial({ map: t }));
    const th = Math.atan2(-a, -b), px = (o[0] + 0.5) * S + a * (S / 2 - 0.04), pz = (o[1] + 0.5) * S + b * (S / 2 - 0.04);
    const xw = [Math.cos(th), -Math.sin(th)], pv = new T.Group();
    const v = new T.Mesh(new T.PlaneGeometry(1.3, 2.4), new T.MeshBasicMaterial({ color: 0 }));
    v.position.set(px + a * 0.035, 1.2, pz + b * 0.035); v.rotation.y = th; world.add(v);
    pv.position.set(px - xw[0] * 0.65, 1.2, pz - xw[1] * 0.65); pv.rotation.y = th;
    m.position.set(0.65, 0, 0); pv.add(m); world.add(pv);
    addLidarBox(px, 1.2, pz, Math.abs(a) ? 0.12 : 1.3, 2.4, Math.abs(b) ? 0.12 : 1.3, 0.55, 0.72, 0.72);
    doors.push({ pv, th, x: px, z: pz, a, b, open: 0, rattleT: 0, fate: ['empty', 'scare', 'eyes', 'locked', 'battery', 'lunge'][(rng() * 6) | 0] });
  }

  function decor(open) {
    hangs.length = 0; puddles = []; fogWisps = [];
    const sh = open.slice().sort(() => rng() - 0.5);
    const wl = o => dirs.filter(([a, b]) => g[o[1] + b][o[0] + a] === 1);

    /* Hanging Cadavers with Pendulum Physics */
    sh.slice(0, 6).forEach(o => {
      const d = wl(o); if (!d.length) return;
      const [a, b] = d[0], K = new T.Group();
      K.add(
        bx(0.02, 0.7, 0.02, 0x222222, 0, -0.35, 0),
        bx(0.34, 0.9, 0.2, 0xc9c4b4, 0, -1.15, 0),
        bx(0.2, 0.22, 0.2, 0x9a968a, 0, -1.72, 0.04),
        bx(0.07, 0.85, 0.07, 0x9a968a, -0.22, -1.2, 0),
        bx(0.07, 0.85, 0.07, 0x9a968a, 0.22, -1.2, 0),
        bx(0.09, 0.8, 0.09, 0x9a968a, -0.08, -2.05, 0),
        bx(0.09, 0.8, 0.09, 0x9a968a, 0.08, -2.05, 0)
      );
      const kx = (o[0] + 0.5) * S + a * (S / 2 - 0.65), kz = (o[1] + 0.5) * S + b * (S / 2 - 0.65);
      K.position.set(kx, 2.95, kz); K.rotation.y = rng() * 6;
      world.add(K);
      hangs.push({ mesh: K, x: kx, z: kz, ax: 0, az: 0, vx: (rng() - 0.5) * 0.4, vz: (rng() - 0.5) * 0.4 });
    });

    /* World-Anchored Drifting Mist/Fog Pockets (do NOT follow camera!) */
    const mistMatBase = new T.MeshBasicMaterial({ map: mistTex, transparent: true, opacity: 0.48, depthWrite: false, side: T.DoubleSide });
    sh.slice(0, 28).forEach(o => {
      const mx = (o[0] + 0.5) * S + (rng() - 0.5) * 0.8, mz = (o[1] + 0.5) * S + (rng() - 0.5) * 0.8;
      const my = 0.65 + rng() * 1.1;
      const m = new T.Mesh(new T.PlaneGeometry(2.6, 1.8), mistMatBase.clone());
      m.position.set(mx, my, mz);
      world.add(m);
      fogWisps.push({ mesh: m, bx: mx, bz: mz, by: my, phase: rng() * 6.28 });
    });

    /* Blood Puddles + Dragged Blood Trails */
    sh.slice(6, 24).forEach(o => {
      const px = (o[0] + 0.5) * S + (rng() - 0.5) * 0.6, pz = (o[1] + 0.5) * S + (rng() - 0.5) * 0.6;
      const pd = new T.Mesh(new T.CircleGeometry(0.5 + rng() * 0.45, 7), new T.MeshBasicMaterial({ color: 0x3b0202, transparent: true, opacity: 0.85 }));
      pd.rotation.x = -Math.PI / 2; pd.position.set(px, 0.015, pz);
      world.add(pd); puddles.push({ x: px, z: pz, cd: 0 });
      if (rng() < 0.65) {
        const drag = new T.Mesh(new T.PlaneGeometry(0.45, 1.9), new T.MeshBasicMaterial({ color: 0x380202, transparent: true, opacity: 0.72 }));
        drag.rotation.x = -Math.PI / 2; drag.rotation.z = rng() * 3.14;
        drag.position.set(px, 0.016, pz); world.add(drag);
      }
    });

    /* Mutilated Patient/Nurse Corpses on Floor (Story Props) */
    sh.slice(8, 12).forEach(o => {
      const cx0 = (o[0] + 0.5) * S + (rng() - 0.5) * 0.5, cz0 = (o[1] + 0.5) * S + (rng() - 0.5) * 0.5;
      const C = new T.Group();
      C.add(
        bx(0.42, 0.16, 0.82, 0xbab4a4, 0, 0.08, 0),
        bx(0.22, 0.2, 0.22, 0x8f8878, 0, 0.1, -0.52),
        bx(0.12, 0.1, 0.55, 0x8f8878, -0.14, 0.06, 0.6),
        bx(0.12, 0.1, 0.55, 0x8f8878, 0.16, 0.06, 0.56),
        bx(0.28, 0.03, 0.35, 0x450303, 0.04, 0.17, -0.1)
      );
      const pool = new T.Mesh(new T.CircleGeometry(0.75, 8), new T.MeshBasicMaterial({ color: 0x360202, transparent: true, opacity: 0.88 }));
      pool.rotation.x = -Math.PI / 2; pool.position.y = 0.014; C.add(pool);
      C.position.set(cx0, 0, cz0); C.rotation.y = rng() * 6;
      world.add(C);
      puddles.push({ x: cx0, z: cz0, cd: 0, corpse: true, inspected: false });
    });

    /* Heavy Wall Bloodstains & Handprints */
    sh.slice(16, 42).forEach(o => {
      const d = wl(o); if (!d.length) return;
      const [a, b] = d[0], c = document.createElement('canvas'); c.width = c.height = 32;
      const x = c.getContext('2d'); x.fillStyle = 'rgba(42,0,0,.88)';
      if (rng() < 0.5) { x.fillRect(10, 12, 12, 11); for (let i = 0; i < 5; i++) x.fillRect(8 + i * 3, 4 + (i % 2) * 2, 2, 9); x.fillRect(5, 16, 4, 2); }
      else { for (let i = 0; i < 6; i++) { const h = 6 + ((rng() * 24) | 0); x.fillRect(4 + i * 5, 2, 2, h); x.fillRect(3 + i * 5, 2, 4, 3); } }
      const t = new T.CanvasTexture(c); t.magFilter = t.minFilter = T.NearestFilter;
      const m = new T.Mesh(new T.PlaneGeometry(0.95, 0.95), new T.MeshBasicMaterial({ map: t, transparent: true }));
      m.position.set((o[0] + 0.5) * S + a * (S / 2 - 0.03), 1 + rng(), (o[1] + 0.5) * S + b * (S / 2 - 0.03));
      m.rotation.y = Math.atan2(-a, -b); world.add(m);
    });
  }

  const NOTES = [
    {
      title: 'CATATAN PERAWAT — 11 DES 1997',
      body: 'Subjek 09 buta di dalam kegelapan! Jika senter mati dan lampu koridor dimatikan lewat SAKLAR DINDING [E], dia TIDAK BISA melihatmu.\n\nHati-hati: suara lari, gedoran pintu, atau menabrak kursi roda/tiang infus akan memanggilnya.'
    },
    {
      title: 'PEMINDAI LIDAR LASER [X]',
      body: 'Gunakan LiDAR [X] saat gelap untuk memetakan ruangan dari atas ke bawah.\n\nSetiap objek fisik, pintu, ranjang, dan siluet merah darah Subjek 09 akan tergambar jelas dalam titik-titik laser tanpa memboroskan baterai senter.'
    },
    {
      title: 'MODUL IR [V] & OBAT PENENANG',
      body: 'Modul Night Vision IR harus dicari di dalam lorong Bangsal 97.\n\nPeriksa RANJANG [E], KARDUS MEDIS [E], dan TELEPON [E]—kamu bisa menemukan baterai atau Obat Penenang untuk meredakan kepanikan.'
    },
    {
      title: 'PROTOKOL LOKER & CO-OP',
      body: 'Subjek 09 mengingat loker terakhir tempatmu bersembunyi, namun dia tidak bisa membukanya. Tahan napas [SPASI] saat dia menggedor di luar.\n\nKamu juga bisa MENUTUP kembali pintu [E] di belakangmu untuk memperlambatnya.'
    },
    {
      title: 'SURAT PERAWAT RINA — 12 DES 1997',
      body: 'Darah di lantai bukan milik pasien lain. Dokter Hendra mengunci seluruh bangsal setelah Sari (Subjek 09) menyembelih penjaga malam.\n\nJika kamu datang mencari adikmu yang hilang minggu lalu... tinggalkan tempat ini. Dia sudah menjadikan lima boneka sebagai jangkar arwahnya.'
    },
    {
      title: 'REKAMAN INTEROGASI #09 — DR. HENDRA',
      body: '"Kenapa kau mengambil boneka mereka, Sari?"\n[Suara rekaman terdistorsi...]\n"Karena di dalam ruang gelap itu... mereka tidak bisa lari. Dan siapa pun yang masuk ke Lorong 97 akan ikut bersamaku keluar."'
    }
  ];

  function spawnBattery(x, z) {
    const B = new T.Group();
    const body = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 0.28, 7), new T.MeshBasicMaterial({ color: 0xe6ba2e }));
    const band = new T.Mesh(new T.CylinderGeometry(0.093, 0.093, 0.09, 7), new T.MeshBasicMaterial({ color: 0xb52424 })); band.position.y = 0.07;
    const cap = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 0.04, 6), new T.MeshBasicMaterial({ color: 0xffffff, fog: false })); cap.position.y = 0.16;
    const halo = new T.Mesh(new T.RingGeometry(0.14, 0.19, 8), new T.MeshBasicMaterial({ color: 0xffd24d, side: T.DoubleSide, transparent: true, opacity: 0.65, fog: false }));
    halo.rotation.x = Math.PI / 2; halo.position.y = -0.18;
    B.add(body, band, cap, halo); B.position.set(x, 0.45, z);
    world.add(B); batteries.push(B);
  }

  function spawnPill(x, z) {
    const P0 = new T.Group();
    const bottle = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.22, 6), new T.MeshBasicMaterial({ color: 0xe8e4d8 }));
    const cap = new T.Mesh(new T.CylinderGeometry(0.085, 0.085, 0.05, 6), new T.MeshBasicMaterial({ color: 0x3377cc, fog: false }));
    cap.position.y = 0.13;
    P0.add(bottle, cap);
    P0.position.set(x, 0.4, z);
    world.add(P0);
    pills.push(P0);
  }

  function spawnIRModule(x, z) {
    const M = new T.Group();
    const box = new T.Mesh(new T.BoxGeometry(0.28, 0.16, 0.22), new T.MeshBasicMaterial({ color: 0x16281a }));
    const lens = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.08, 8), new T.MeshBasicMaterial({ color: 0x3cff6a, fog: false }));
    lens.rotation.x = Math.PI / 2; lens.position.z = 0.12;
    const ring = new T.Mesh(new T.RingGeometry(0.2, 0.27, 10), new T.MeshBasicMaterial({ color: 0x3cff6a, side: T.DoubleSide, transparent: true, opacity: 0.7, fog: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.14;
    M.add(box, lens, ring); M.position.set(x, 0.5, z);
    world.add(M); irItem = M;
  }

  function props(open, exCell) {
    lockers = []; lamps = []; stairs = []; doors = []; batteries = []; notes = [];
    physProps = []; beds = []; switches = []; phones = []; pills = []; mannequins = []; irItem = null;
    const usedProps = new Set([`1,1`, `${exCell[0]},${exCell[1]}`]);
    const sh = () => open.slice().sort(() => rng() - 0.5);
    const cx = o => (o[0] + 0.5) * S, cz = o => (o[1] + 0.5) * S;
    const wd = o => dirs.filter(([a, b]) => g[o[1] + b][o[0] + a] === 1);
    const notExit = o => o[0] !== exCell[0] || o[1] !== exCell[1];
    const cellKey = o => `${o[0]},${o[1]}`;

    /* Ceiling Lamps + Wall Light Switches */
    sh().slice(0, 18).forEach((o, i) => {
      const m = new T.Mesh(new T.BoxGeometry(1.2, 0.05, 0.25), new T.MeshBasicMaterial({ color: 0xffffff }));
      m.position.set(cx(o), 2.95, cz(o));
      world.add(m);
      const lamp = { mesh: m, x: cx(o), z: cz(o), dead: rng() < diffCfg().deadLamp, userOff: false };
      lamps.push(lamp);

      /* Put interactive Wall Light Switch near every 3rd lamp */
      if (i % 3 === 0) {
        const d = wd(o);
        if (d.length) {
          const [a, b] = d[0];
          const swMesh = bx(0.14, 0.22, 0.06, 0x999588, 0, 0, 0);
          const swLed = new T.Mesh(new T.BoxGeometry(0.05, 0.05, 0.07), new T.MeshBasicMaterial({ color: lamp.dead ? 0x551111 : 0x44ee66, fog: false }));
          swLed.position.set(0, 0.05, 0.01);
          swMesh.add(swLed);
          const sx = cx(o) + a * (S / 2 - 0.04), sz = cz(o) + b * (S / 2 - 0.04);
          swMesh.position.set(sx, 1.35, sz);
          swMesh.rotation.y = Math.atan2(-a, -b);
          world.add(swMesh);
          switches.push({ x: sx, z: sz, lamp, led: swLed });
        }
      }
    });

    /* Steel Lockers with Hinged 3D Door */
    sh().filter(o => !usedProps.has(cellKey(o))).forEach(o => {
      if (lockers.length >= 10) return;
      const d = wd(o); if (!d.length) return;
      usedProps.add(cellKey(o));
      const [a, b] = d[0], L = new T.Group();
      L.add(bx(0.9, 2.1, 0.64, 0x52564e, 0, 1.05, -0.04));
      const doorPivot = new T.Group(); doorPivot.position.set(-0.42, 1.05, 0.29);
      doorPivot.add(bx(0.84, 2.04, 0.06, 0x676c63, 0.42, 0, 0));
      for (let i = 0; i < 5; i++) doorPivot.add(bx(0.48, 0.04, 0.02, 0x050505, 0.42, 0.55 + i * 0.08, 0.04));
      L.add(doorPivot);
      const lx = cx(o) + a * (S / 2 - 0.45), lz = cz(o) + b * (S / 2 - 0.45);
      L.position.set(lx, 0, lz); L.rotation.y = Math.atan2(-a, -b);
      world.add(L);
      addLidarBox(lx, 1.05, lz, 0.85, 2.1, 0.72, 0.62, 0.76, 0.66);
      lockers.push({ x: lx, z: lz, a, b, gx: o[0], gy: o[1], doorPivot, doorOpen: 0, known: false, suspicion: 0 });
    });

    /* Doors */
    sh().filter(notExit).slice(0, 16).forEach((o, i) => {
      const d = wd(o); if (d.length) door(o, d[d.length - 1][0], d[d.length - 1][1], ['13', '204', 'ISO', 'B7', '9', '31', 'XII', '4'][i % 8]);
    });

    /* Solid Interactable Hospital Beds */
    sh().filter(o => !usedProps.has(cellKey(o))).slice(0, 5).forEach(o => {
      const d = wd(o); if (!d.length) return;
      usedProps.add(cellKey(o));
      const [a, b] = d[0], K = new T.Group();
      K.add(bx(0.8, 0.08, 1.85, 0xcfcbbf, 0, 0.85, 0), bx(0.6, 0.14, 1.05, 0xe6e2d6, 0, 0.97, 0.1), bx(0.24, 0.02, 0.42, 0x3b0606, 0.08, 1.05, 0.2));
      [[-0.35, -0.8], [0.35, -0.8], [-0.35, 0.8], [0.35, 0.8]].forEach(([x, z]) => K.add(bx(0.05, 0.8, 0.05, 0x555555, x, 0.4, z)));
      const bx0 = cx(o) + a * (S / 2 - 0.72), bz0 = cz(o) + b * (S / 2 - 0.72);
      K.position.set(bx0, 0, bz0); K.rotation.y = a ? 0 : Math.PI / 2;
      world.add(K);
      const sx = a ? 1.85 : 0.82, sz = a ? 0.82 : 1.85;
      addLidarBox(bx0, 0.55, bz0, sx, 1.1, sz, 0.7, 0.75, 0.7);
      beds.push({
        x: bx0, z: bz0, minX: bx0 - sx * 0.5, maxX: bx0 + sx * 0.5, minZ: bz0 - sz * 0.5, maxZ: bz0 + sz * 0.5,
        searched: false, loot: ['battery', 'pill', 'scare', 'empty'][(rng() * 4) | 0]
      });
    });

    /* Movable Physics Props: Wheelchairs, IV Stands, & Medical Crates! */
    sh().filter(o => !usedProps.has(cellKey(o))).slice(0, 12).forEach((o, idx) => {
      usedProps.add(cellKey(o));
      const px = cx(o) + (rng() - 0.5) * 0.4, pz = cz(o) + (rng() - 0.5) * 0.4;
      const K = new T.Group();
      const kind = idx % 3;
      let rad = 0.36, h = 1.0, mass = 1.0;
      if (kind === 0) {
        /* Wheelchair */
        K.add(bx(0.52, 0.06, 0.5, 0x262626, 0, 0.48, 0), bx(0.52, 0.55, 0.06, 0x262626, 0, 0.78, -0.22),
          bx(0.06, 0.55, 0.55, 0x555555, -0.29, 0.35, 0), bx(0.06, 0.55, 0.55, 0x555555, 0.29, 0.35, 0));
        rad = 0.42; h = 1.05; mass = 1.2;
      } else if (kind === 1) {
        /* IV Drip Stand */
        K.add(bx(0.45, 0.04, 0.06, 0x666666, 0, 0.04, 0), bx(0.06, 0.04, 0.45, 0x666666, 0, 0.04, 0),
          bx(0.04, 1.75, 0.04, 0x888888, 0, 0.9, 0), bx(0.14, 0.22, 0.06, 0x8c1616, 0.1, 1.62, 0));
        rad = 0.28; h = 1.8; mass = 0.7;
      } else {
        /* Medical Supply Crate */
        K.add(bx(0.54, 0.46, 0.54, 0x595240, 0, 0.23, 0), bx(0.18, 0.04, 0.06, 0xaa2222, 0, 0.47, 0), bx(0.06, 0.04, 0.18, 0xaa2222, 0, 0.47, 0));
        rad = 0.36; h = 0.5; mass = 1.0;
      }
      K.position.set(px, 0, pz); K.rotation.y = rng() * 6;
      world.add(K);
      physProps.push({
        mesh: K, x: px, z: pz, vx: 0, vz: 0, rotVel: 0, r: rad, h, mass,
        type: kind === 0 ? 'KURSI RODA' : kind === 1 ? 'TIANG INFUS' : 'KARDUS MEDIS',
        searched: false, loot: kind === 2 ? (rng() < 0.55 ? 'battery' : 'pill') : 'none'
      });
    });

    /* Ward Rotary Phones */
    sh().filter(o => !usedProps.has(cellKey(o))).slice(0, 4).forEach(o => {
      const d = wd(o); if (!d.length) return;
      const [a, b] = d[0], Ph = new T.Group();
      Ph.add(bx(0.32, 0.85, 0.32, 0x453d32, 0, 0.42, 0), bx(0.22, 0.12, 0.2, 0x151515, 0, 0.9, 0), bx(0.26, 0.06, 0.07, 0x111111, 0, 0.98, 0.02));
      const px = cx(o) + a * (S / 2 - 0.32), pz = cz(o) + b * (S / 2 - 0.32);
      Ph.position.set(px, 0, pz); Ph.rotation.y = Math.atan2(-a, -b);
      world.add(Ph);
      addLidarBox(px, 0.5, pz, 0.35, 1.0, 0.35, 0.65, 0.65, 0.65);
      phones.push({ mesh: Ph, x: px, z: pz, ringing: false, used: false });
    });

    /* 3 Creepy Mannequins */
    sh().filter(o => o[2] >= 6 && !usedProps.has(cellKey(o))).slice(0, 3).forEach(o => {
      const m = mkMannequin(); m.position.set(cx(o), 0, cz(o)); m.rotation.y = rng() * 6;
      world.add(m); mannequins.push({ mesh: m, lastStepT: 0 });
    });

    /* Unlockable IR Module */
    const irCandidates = sh().filter(o => o[2] >= 4 && o[2] <= 14 && notExit(o));
    const irCell = irCandidates[0] || open[Math.min(4, open.length - 1)];
    spawnIRModule(cx(irCell), cz(irCell));

    /* Batteries + Sanity Pills scaled by Difficulty */
    const bCount = diffCfg().batCount;
    sh().filter(o => o[2] >= 2 && notExit(o)).slice(0, bCount).forEach(o => {
      spawnBattery(cx(o) + (rng() - 0.5) * 0.65, cz(o) + (rng() - 0.5) * 0.65);
    });
    sh().filter(o => o[2] >= 3 && notExit(o)).slice(0, diffCfg().pillCount).forEach(o => {
      spawnPill(cx(o) + (rng() - 0.5) * 0.6, cz(o) + (rng() - 0.5) * 0.6);
    });

    /* 4 Lore Notes */
    sh().filter(o => o[2] >= 2 && notExit(o)).slice(0, NOTES.length).forEach((o, i) => {
      const p = new T.Mesh(new T.PlaneGeometry(0.32, 0.4), new T.MeshBasicMaterial({ color: 0xe8e0c8, side: T.DoubleSide }));
      p.rotation.x = -Math.PI / 2; p.rotation.z = rng() * 0.8 - 0.4; p.position.set(cx(o), 0.06, cz(o));
      world.add(p); notes.push({ mesh: p, x: cx(o), z: cz(o), read: false, data: NOTES[i] });
    });

    /* Stairs */
    const de = open.filter(o => o[2] > 3 && dirs.filter(([a, b]) => g[o[1] + b][o[0] + a] === 0).length === 1 && !usedProps.has(cellKey(o))).sort(() => rng() - 0.5).slice(0, 4);
    de.forEach((o, i) => {
      const [ox, oy] = dirs.find(([a, b]) => g[o[1] + b][o[0] + a] === 0), St = new T.Group();
      for (let k = 0; k < 5; k++) St.add(bx(1.8, 0.45 * (k + 1), 0.3, 0x8d8a80, 0, 0.225 * (k + 1), 0.15 + k * 0.3));
      St.add(bx(0.06, 1.2, 1.5, 0x333333, 0.95, 0.9, 0.8), bx(0.06, 1.2, 1.5, 0x333333, -0.95, 0.9, 0.8));
      St.position.set(cx(o), 0, cz(o)); St.rotation.y = Math.atan2(-ox, -oy);
      world.add(St); stairs.push({ x: cx(o), z: cz(o), ox, oy, to: null, lv: ['LANTAI 2', 'BASEMENT', 'LANTAI 3', 'LANTAI 1'][i] });
    });
    if (stairs[1]) { stairs[0].to = 1; stairs[1].to = 0; }
    if (stairs[3]) { stairs[2].to = 3; stairs[3].to = 2; }

    decor(open);
  }

  function useStairs(s) {
    stairCD = 5; $('fd').style.opacity = 1; steps(6);
    const t = stairs[s.to];
    addTimer(() => {
      if (state !== 'play') return;
      P.x = t.x + t.ox * 1.1; P.z = t.z + t.oy * 1.1; P.vx = P.vz = 0;
      yaw = flashYaw = Math.atan2(-t.ox, -t.oy); pitch = flashPitch = 0; pt = '';
      msg(t.lv, 3000); $('fd').style.opacity = 0;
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
          enemyPanner.panningModel = 'HRTF'; enemyPanner.distanceModel = 'inverse';
          enemyPanner.refDistance = 1.6; enemyPanner.maxDistance = 26; enemyPanner.rolloffFactor = 1.35;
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
    const fx = -Math.sin(yaw) * Math.cos(pitch), fy = Math.sin(pitch), fz = -Math.cos(yaw) * Math.cos(pitch);
    try {
      if (L.positionX) {
        L.positionX.value = P.x; L.positionY.value = eyeH; L.positionZ.value = P.z;
        L.forwardX.value = fx; L.forwardY.value = fy; L.forwardZ.value = fz;
        L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
      } else if (L.setPosition) { L.setPosition(P.x, eyeH, P.z); L.setOrientation(fx, fy, fz, 0, 1, 0); }
      if (enemyPanner) {
        if (enemyPanner.positionX) { enemyPanner.positionX.value = en.position.x; enemyPanner.positionY.value = 1.45; enemyPanner.positionZ.value = en.position.z; }
        else if (enemyPanner.setPosition) enemyPanner.setPosition(en.position.x, 1.45, en.position.z);
      }
    } catch {}
  }

  function updateMuteUI() {
    if (masterGain && AC) masterGain.gain.setTargetAtTime(prefs.muted ? 0 : 0.88, AC.currentTime, 0.03);
    $('ov-aud').textContent = 'AUDIO: ' + (prefs.muted ? 'OFF' : 'ON');
  }

  function noise(len, v, target = masterGain) {
    if (!AC || !target || prefs.muted) return;
    const b = AC.createBuffer(1, Math.max(1, (AC.sampleRate * len) | 0), AC.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = AC.createBufferSource(), n = AC.createGain();
    s.buffer = b; n.gain.setValueAtTime(v, AC.currentTime); n.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + len);
    s.connect(n); n.connect(target); s.start();
  }

  function tone(type, f1, f2, len, v, target = masterGain) {
    if (!AC || !target || prefs.muted) return;
    const t = AC.currentTime, o = AC.createOscillator(), n = AC.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + len);
    n.gain.setValueAtTime(v, t); n.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(n); n.connect(target); o.start(t); o.stop(t + len);
  }

  const enDest = () => enemyPanner || masterGain;
  const screech = l => { tone('sawtooth', 920, 290, l, 0.55); tone('square', 1390, 410, l, 0.35); noise(l, 0.6); };
  const bang = (spatial = false) => { const t = spatial ? enDest() : masterGain; noise(0.55, 0.9, t); tone('sine', 85, 26, 0.65, 1.0, t); };
  const beat = (vol = 0.85) => { tone('sine', 58, 32, 0.17, vol); addTimer(() => tone('sine', 52, 30, 0.18, vol * 0.65), 165); };
  const creak = () => { tone('sawtooth', 165, 58, 1.25, 0.22); noise(0.45, 0.12); };
  const clickSfx = () => { tone('square', 920, 480, 0.045, 0.16); };
  const reloadSfx = () => { tone('square', 420, 760, 0.07, 0.2); addTimer(() => tone('square', 780, 1180, 0.09, 0.24), 120); };
  const lidarSfx = () => { tone('sine', 2600, 380, 0.62, 0.22); tone('triangle', 160, 520, 0.5, 0.15); noise(0.22, 0.14); };
  const squelch = () => { noise(0.14, 0.28); tone('triangle', 220, 90, 0.12, 0.22); };
  const gasp = () => { noise(0.35, 0.55); tone('sawtooth', 320, 180, 0.25, 0.18); };
  const shutterSfx = () => { noise(0.08, 0.5); tone('triangle', 1400, 320, 0.12, 0.22); };
  const phoneRingSfx = () => { tone('square', 1100, 1120, 0.18, 0.22); addTimer(() => tone('square', 1100, 1120, 0.18, 0.22), 240); };

  function cry() {
    if (!AC || !masterGain || prefs.muted) return;
    const t = AC.currentTime, o = AC.createOscillator(), l = AC.createOscillator(), lg = AC.createGain(), n = AC.createGain();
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
    s.buffer = b; s.connect(f); f.connect(n); n.connect(spatial ? enDest() : masterGain); s.start();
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
    noise(0.18, 0.35); tone('sine', 880, 880, 0.12, 0.15);
    addTimer(() => { speak('Perhatian. Kode Hitam di Bangsal 97. Jangan menyalakan senter di lorong.'); }, 250);
  }

  function stereoWhisper() {
    if (!AC || !masterGain || prefs.muted) return;
    const L = 1.4, b = AC.createBuffer(1, (AC.sampleRate * L) | 0, AC.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(i / AC.sampleRate * Math.PI * 4) ** 2;
    const s = AC.createBufferSource(), f = AC.createBiquadFilter(), n = AC.createGain();
    f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 1.8; n.gain.value = 0.85;
    s.buffer = b; s.connect(f); f.connect(n);
    if (AC.createStereoPanner) {
      const sp = AC.createStereoPanner();
      sp.pan.value = Math.random() < 0.5 ? -0.92 : 0.92;
      n.connect(sp); sp.connect(masterGain);
    } else n.connect(masterGain);
    s.start();
  }

  const ambient = () => [
    cry, () => whisper(false), stereoWhisper, () => tone('sawtooth', 140, 60, 1.6, 0.2), () => steps(6), musicbox,
    () => { tone('sawtooth', 1300, 500, 1.6, 0.12); noise(0.6, 0.2); }, () => scrape(false),
    () => breath(false), piano, siren, intercom
  ][Math.random() * 12 | 0]();

  function drone() {
    const m = AC.createGain(); m.gain.value = 0.065; m.connect(masterGain);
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
    if (isMultiplayer && !window.LorongNet.isHost) {
      if (radius >= 7) window.LorongNet.send({ t: 'noise', x, z, r: radius });
      return;
    }
    handleNoiseAt(x, z, radius, label);
  }

  function handleNoiseAt(x, z, radius, label = '') {
    if (state !== 'play' || aiState === 'chase') return;
    const effectiveRadius = radius * diffCfg().noiseMul;
    const d = Math.hypot(x - en.position.x, z - en.position.z);
    if (d <= effectiveRadius) {
      const gx = Math.floor(x / S), gy = Math.floor(z / S);
      if (g[gy]?.[gx] === 0 && (aiState !== 'check_locker' || d < 4.5)) {
        aiState = 'investigate'; aiPauseT = 0; setAiGoal(gx, gy);
        if (d < 11) { growl(true); if (label) msg(label, 2200); }
      }
    }
  }

  /* Speech & Subtitles + EVP Spirit Box */
  const LN = [
    'Kamu mau ke mana?', 'Aku bisa dengar napasmu...', 'Boneka itu milikku.',
    'Main petak umpet denganku.', 'Jangan menoleh...', 'Sudah lama tidak ada tamu.',
    'Aku tahu kamu bersembunyi...', 'Kenapa gemetar?'
  ];

  function speak(t) {
    const s = $('sub'); s.textContent = '\u201c' + t + '\u201d'; s.style.opacity = 1;
    clearTimeout(speak.t); speak.t = setTimeout(() => { s.style.opacity = 0; }, 2800);
    if (prefs.muted) return;
    try {
      const u = new SpeechSynthesisUtterance(t);
      u.lang = 'id-ID'; u.pitch = 0.1; u.rate = 0.72; u.volume = Math.min(1, 0.42 + near * 0.58);
      const v = speechSynthesis.getVoices().find(v => /^id/i.test(v.lang)); if (v) u.voice = v;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch {}
  }

  function pulseEVP() {
    if (state !== 'play' || noteOpen || downed) return;
    evpActive = !evpActive; evpTimer = 0.2; clickSfx();
    msg(evpActive ? 'Radio EVP menyala (memancing suara hantu, berisik!)' : 'Radio EVP dimatikan', 2000);
  }

  /* ======================================================================
     7 TERRIFYING JUMPSCARES + HORROR EVENTS
     ====================================================================== */
  function scare(d = 0.55) {
    fk = (Math.random() * 7) | 0;
    stinger(); scareT = scareD = d;
    jc.style.display = 'block'; screech(d + 0.35); shake = 0.9;
    dread = Math.min(1, dread + 0.25 * diffCfg().dreadMul);
    bloodLensAmt = Math.min(1, bloodLensAmt + 0.65);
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
    x.fillStyle = '#000'; x.fillRect(0, 0, 160, 120); x.fillStyle = '#fff';
    x.beginPath(); x.ellipse(52 + j(), 38, 13, 5, 0.2, 0, 7); x.fill();
    x.beginPath(); x.ellipse(108 + j(), 38, 13, 5, -0.2, 0, 7); x.fill();
    for (let i = 0; i <= 24; i++) {
      const a = i / 24 * Math.PI, px = 80 - Math.cos(a) * 62, py = 58 + Math.sin(a) * 40 + j();
      x.fillRect(px, py, 3 + (i % 2) * 2, 8 + (i % 3) * 3); x.fillRect(px, py - 8, 2, 6);
    }
    for (let i = 0; i < 50; i++) { x.fillStyle = Math.random() < 0.5 ? '#fff' : '#555'; x.fillRect(Math.random() * 160, Math.random() * 120, 3, 1); }
  }

  function brokenNeckFace() {
    const x = jx, j = () => (Math.random() - 0.5) * 6;
    x.fillStyle = '#120000'; x.fillRect(0, 0, 160, 120);
    x.save(); x.translate(80 + j(), 64 + j()); x.rotate(1.15);
    x.fillStyle = '#cfc7b2'; x.beginPath(); x.ellipse(0, 0, 44, 56, 0, 0, 7); x.fill();
    x.fillStyle = '#000'; x.beginPath(); x.arc(-18, -14, 13, 0, 7); x.fill(); x.beginPath(); x.arc(18, -14, 13, 0, 7); x.fill();
    x.fillStyle = '#ff1a1a'; x.fillRect(-20, -16, 4, 4); x.fillRect(16, -16, 4, 4);
    x.fillStyle = '#000'; x.fillRect(-16, 12, 32, 34);
    x.fillStyle = '#fff'; for (let i = 0; i < 6; i++) x.fillRect(-14 + i * 5, 12, 2, 7);
    x.restore();
    x.fillStyle = 'rgba(180,0,0,.6)'; for (let i = 0; i < 12; i++) x.fillRect(Math.random() * 160, 0, 3, 40 + Math.random() * 80);
  }

  function shadowEyesFace() {
    const x = jx, j = () => (Math.random() - 0.5) * 8;
    x.fillStyle = '#000'; x.fillRect(0, 0, 160, 120);
    x.fillStyle = '#fff';
    [[-24, -18], [24, -18], [-14, -4], [14, -4], [-30, 8], [30, 8]].forEach(([ox, oy]) => {
      x.beginPath(); x.arc(80 + ox + j(), 56 + oy + j(), 5, 0, 7); x.fill();
      x.fillStyle = '#f00'; x.fillRect(79 + ox, 55 + oy, 2, 2); x.fillStyle = '#fff';
    });
    for (let i = 0; i < 120; i++) { x.fillStyle = Math.random() < 0.3 ? '#f00' : '#444'; x.fillRect(Math.random() * 160, Math.random() * 120, 6, 1); }
  }

  function skullGlitchFace() {
    const x = jx, j = () => (Math.random() - 0.5) * 6;
    x.fillStyle = Math.random() < 0.5 ? '#200' : '#000'; x.fillRect(0, 0, 160, 120);
    x.fillStyle = '#e8e2d0'; x.beginPath(); x.arc(80 + j(), 48, 38, 0, 7); x.fill();
    x.fillRect(58 + j(), 65, 44, 42);
    x.fillStyle = '#000'; x.beginPath(); x.ellipse(62 + j(), 48, 12, 14, 0, 0, 7); x.fill();
    x.beginPath(); x.ellipse(98 + j(), 48, 12, 14, 0, 0, 7); x.fill();
    x.fillRect(74 + j(), 64, 12, 16);
    for (let i = 0; i < 8; i++) x.fillRect(62 + i * 5, 86, 2, 18);
    x.globalCompositeOperation = 'difference'; x.fillStyle = Math.random() < 0.5 ? '#fff' : '#000'; x.fillRect(0, Math.random() * 120, 160, 18); x.globalCompositeOperation = 'source-over';
  }

  function face() {
    if (fk === 3) { smile(); return; }
    if (fk === 4) { brokenNeckFace(); return; }
    if (fk === 5) { shadowEyesFace(); return; }
    if (fk === 6) { skullGlitchFace(); return; }
    if (fk) { face2(); return; }
    const x = jx, j = () => (Math.random() - 0.5) * 5, E = '#d9d4c0';
    x.fillStyle = Math.random() < 0.5 ? '#300' : '#000'; x.fillRect(0, 0, 160, 120);
    x.fillStyle = E; x.beginPath(); x.ellipse(80 + j(), 62, 42, 58, 0, 0, 7); x.fill();
    x.fillStyle = '#000'; x.beginPath(); x.ellipse(62 + j(), 48, 11, 17, 0.2, 0, 7); x.fill(); x.beginPath(); x.ellipse(98 + j(), 48, 11, 17, -0.2, 0, 7); x.fill();
    x.beginPath(); x.ellipse(80 + j(), 88, 17, 24, 0, 0, 7); x.fill();
    x.fillStyle = E; for (let i = 0; i < 7; i++) { x.fillRect(66 + i * 4, 66, 2, 5 + (i % 2) * 3); x.fillRect(66 + i * 4, 105 - (i % 2) * 3, 2, 6); }
    x.fillStyle = '#fff'; x.fillRect(60, 50, 2, 2); x.fillRect(98, 50, 2, 2);
    for (let i = 0; i < 70; i++) { x.fillStyle = Math.random() < 0.5 ? '#fff' : '#a00'; x.fillRect(Math.random() * 160, Math.random() * 120, 3, 1); }
  }

  function ghostAt(ds, ms, o = 0, ceiling = false) {
    for (const d of ds) {
      const fx = -Math.sin(yaw + o), fz = -Math.cos(yaw + o), x = P.x + fx * d, z = P.z + fz * d;
      if (solid(x, z) || solid(P.x + fx * d * 0.5, P.z + fz * d * 0.5)) continue;
      gh.position.set(x, ceiling ? 2.9 : 0, z);
      gh.rotation.set(0, Math.atan2(-fx, -fz), ceiling ? Math.PI : 0);
      gh.visible = true;
      addTimer(() => { gh.visible = false; gh.rotation.z = 0; gh.position.y = 0; }, ms);
      return true;
    }
    return false;
  }

  function spawnCrawler() {
    if (hidden || crawlState.active) return;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const cx = P.x + fx * 6.5, cz = P.z + fz * 6.5;
    if (solid(cx, cz)) return;
    crawlState = { active: true, x: cx - rx * 2.2, z: cz - rz * 2.2, vx: rx * 4.5, vz: rz * 4.5, t: 1.15 };
    crawler.position.set(crawlState.x, 0.35, crawlState.z);
    crawler.rotation.y = Math.atan2(rx, rz); crawler.visible = true;
    shutterSfx(); $('ghost-flash').style.opacity = 0.7;
    addTimer(() => { $('ghost-flash').style.opacity = 0; }, 110);
  }

  function hallucinationBlink() {
    if (hidden) return;
    ghostAt([1.7, 2.3], 210);
    $('ghost-flash').style.opacity = 0.95;
    stinger();
    noise(0.18, 0.7);
    addTimer(() => { $('ghost-flash').style.opacity = 0; }, 180);
  }

  function ceilingCrawlEvent() {
    if (hidden) return;
    if (ghostAt([4.5, 6.0], 1700, 0, true)) {
      scrape(false);
      msg('Sesuatu merayap di langit-langit...!', 2000);
    }
  }

  function ringNearestPhone() {
    const p = phones.find(ph => !ph.used && Math.hypot(ph.x - P.x, ph.z - P.z) < 12);
    if (p) {
      p.ringing = true;
      phoneRingSfx();
      msg('Telepon bangsal berdering di kegelapan...', 2600);
    } else bang();
  }

  function blackout() {
    msg('Aliran listrik padam...', 2200); blackT = 2.6;
    addTimer(() => { if (state === 'play' && !hidden) { ghostAt([2.4, 3.4, 4.5], 1200); tone('sawtooth', 70, 50, 1.2, 0.3); } }, 1100);
    addTimer(() => { if (state === 'play' && !hidden) { gh.visible = false; if (Math.random() < 0.6) scare(0.35); } }, 2600);
  }

  function lampDomino() {
    msg('Lampu koridor meledak satu per satu...', 2400);
    const nearbyLamps = lamps.filter(l => !l.dead && Math.hypot(l.x - P.x, l.z - P.z) < 12)
      .sort((a, b) => Math.hypot(b.x - P.x, b.z - P.z) - Math.hypot(a.x - P.x, a.z - P.z)).slice(0, 4);
    nearbyLamps.forEach((l, idx) => {
      addTimer(() => {
        if (state !== 'play') return;
        l.dead = true; l.mesh.visible = false; noise(0.18, 0.45); tone('square', 900, 180, 0.14, 0.25);
        if (idx === nearbyLamps.length - 1) blackT = 0.7;
      }, idx * 420);
    });
  }

  function flash() { $('st').style.opacity = 1; addTimer(() => { $('st').style.opacity = 0; }, 120); noise(0.25, 0.65); shake = 0.4; }

  function strobe() {
    let n = 0; tone('sawtooth', 60, 40, 1.4, 0.28);
    const iv = addInterval(() => {
      if (state !== 'play' || ++n > 14) { clearInterval(iv); activeIntervals.delete(iv); gh.visible = false; blackT = 0; return; }
      blackT = n % 2 ? 9 : 0; if (n % 2 && !hidden) ghostAt([4.5 - n * 0.2], 200);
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
        if (Math.abs(wrapAngle(yaw - initYaw)) > 1.35) { gh.visible = false; scare(0.45); }
      }, 950);
    } else bang();
  }

  function peek() {
    if (hidden) return;
    if (ghostAt([13, 10, 7], 2400)) { whisper(false); shutterSfx(); msg('...'); } else scrape(false);
  }

  function cornerStalker() {
    if (hidden) return;
    if (ghostAt([3.0, 4.2], 380)) {
      screech(0.28);
      $('ghost-flash').style.opacity = 0.8;
      addTimer(() => { $('ghost-flash').style.opacity = 0; }, 130);
    }
  }

  function triggerEvent() {
    const r = Math.random();
    if (r < 0.11) behindStalker();
    else if (r < 0.20) spawnCrawler();
    else if (r < 0.29) cornerStalker();
    else if (r < 0.37) hallucinationBlink();
    else if (r < 0.45) ceilingCrawlEvent();
    else if (r < 0.53) lampDomino();
    else if (r < 0.61) ringNearestPhone();
    else if (r < 0.69) strobe();
    else if (r < 0.77) { stereoWhisper(); flash(); msg('ADA YANG BERBISIK DI TELINGAMU...'); }
    else if (r < 0.85) { musicbox(); blackout(); }
    else if (r < 0.93) peek();
    else intercom();
  }

  /* Interactions & Co-op Sync */
  function toggleDoorAt(idx, fromNet = false) {
    const d = doors[idx];
    if (!d) return;
    if (d.fate === 'locked' && !d.open) {
      d.rattleT = 0.75;
      if (!fromNet) {
        msg('Terkunci! Ada yang menggedor keras dari balik pintu!', 2500);
        bang(); shake = 0.55;
        emitNoise(P.x, P.z, 16, 'Suara gedoran menarik perhatiannya!');
      }
      return;
    }
    const opening = !d.open;
    d.open = opening ? 1 : 0;
    creak();
    if (!fromNet) {
      emitNoise(P.x, P.z, opening ? 9 : 6);
      if (isMultiplayer) window.LorongNet.send({ t: 'door', idx, open: d.open });
    }
    const t0 = performance.now();
    const startRot = d.pv.rotation.y;
    const endRot = opening ? d.th - 1.9 : d.th;
    (function an() {
      const k = Math.min(1, (performance.now() - t0) / 700);
      d.pv.rotation.y = startRot + (endRot - startRot) * k;
      if (k < 1) requestAnimationFrame(an);
    })();
    if (opening && !fromNet && !d.triggered) {
      d.triggered = true;
      addTimer(() => {
        if (state !== 'play') return;
        if (d.fate === 'scare' || d.fate === 'lunge') scare(0.45);
        else if (d.fate === 'eyes') {
          const xw = [Math.cos(d.th), -Math.sin(d.th)];
          const es = [-0.12, 0.12].map(s => {
            const e = new T.Mesh(new T.BoxGeometry(0.07, 0.04, 0.02), new T.MeshBasicMaterial({ color: 0xffffff, fog: false }));
            e.position.set(d.x + d.a * 0.02 + xw[0] * s, 1.7, d.z + d.b * 0.02 + xw[1] * s);
            world.add(e); return e;
          });
          whisper(); addTimer(() => es.forEach(e => world.remove(e)), 1800);
        } else if (d.fate === 'battery') {
          spawnBattery(d.x - d.a * 0.5, d.z - d.b * 0.5);
          msg('Ada baterai cadangan di balik pintu!', 2600);
        } else msg('Ruangan gelap. Bau anyir darah menyengat.', 2200);
      }, 650);
    }
  }

  function openNoteModal(n) {
    noteOpen = true; hasMousePos = false; reachAnimT = 0.35;
    document.body.classList.remove('cam-active'); document.body.classList.add('mouse-free');
    if (!n.read) { n.read = true; n.mesh.visible = false; notesRead++; hud(); }
    $('note-title').textContent = n.data.title; $('note-body').textContent = n.data.body;
    $('note-ov').style.display = 'flex'; clickSfx();
  }

  function closeNoteModal() {
    if (!noteOpen) return;
    noteOpen = false; $('note-ov').style.display = 'none'; clickSfx(); syncMouseModeUI();
  }

  function toggleFlashlight() {
    if (state !== 'play' || noteOpen || downed) return;
    handClickT = 0.16;
    if (battery <= 0) {
      flashOn = false; nvOn = false; document.body.classList.remove('nv-on'); clickSfx();
      msg('Baterai habis! Pakai LiDAR [X] atau cari baterai!', 2400); return;
    }
    flashOn = !flashOn;
    if (flashOn) { nvOn = false; document.body.classList.remove('nv-on'); }
    clickSfx(); updateBarsUI();
  }

  function toggleNightVision() {
    if (state !== 'play' || noteOpen || downed) return;
    handClickT = 0.16;
    if (!irUnlocked) {
      clickSfx(); msg('Modul IR belum ditemukan! Cari kotak lensa hijau di lorong.', 2600); return;
    }
    if (battery <= 0) {
      nvOn = false; document.body.classList.remove('nv-on'); clickSfx();
      msg('Baterai habis! Night Vision tidak bisa menyala.', 2200); return;
    }
    nvOn = !nvOn;
    if (nvOn) flashOn = false;
    document.body.classList.toggle('nv-on', nvOn);
    clickSfx(); updateBarsUI();
  }

  function toggleCrouch() {
    if (state !== 'play' || noteOpen || hidden || downed) return;
    crouch = !crouch; hud();
  }

  function interact() {
    if (state !== 'play' || downed) return;
    if (noteOpen) { closeNoteModal(); return; }
    reachAnimT = 0.35;

    if (nearMate) {
      window.LorongNet.send({ t: 'revive', target: nearMate.id });
      nearMate.downed = false; msg('Menolong ' + nearMate.name + '!', 2000); reloadSfx(); return;
    }

    if (hidden) {
      hidden = 0; holdingBreath = false; hl.doorOpen = 1;
      $('hd').style.display = 'none'; $('hide-tip').style.display = 'none';
      $('breath-wrap').classList.remove('visible'); $('breathbtn').style.display = 'none';
      P.x = hl.x - hl.a * 1.12; P.z = hl.z - hl.b * 1.12;
      creak(); emitNoise(P.x, P.z, 7); return;
    }

    if (nearN) { openNoteModal(nearN); return; }

    if (nearSwitch) {
      const lmp = nearSwitch.lamp;
      lmp.userOff = !lmp.userOff;
      if (lmp.dead) { clickSfx(); msg('Saklar rusak—lampu sudah mati permanen.', 2000); return; }
      lmp.mesh.visible = !lmp.userOff;
      nearSwitch.led.material.color.setHex(lmp.userOff ? 0xaa2222 : 0x44ee66);
      clickSfx();
      msg(lmp.userOff ? 'Lampu lorong dimatikan (area lebih gelap & aman).' : 'Lampu lorong dinyalakan.', 2000);
      return;
    }

    if (nearPhone) {
      nearPhone.ringing = false; nearPhone.used = true;
      clickSfx(); whisper(false); shake = 0.4;
      speak(['Jangan keluar dari lorong ini...', 'Dia sudah di belakangmu...', 'Semua sudah mati...'][Math.random() * 3 | 0]);
      if (Math.random() < 0.4) scare(0.35);
      return;
    }

    if (nearBed) {
      if (nearBed.searched) { msg('Ranjang berdarah. Tidak ada apa-apa lagi.', 1800); return; }
      nearBed.searched = true; clickSfx();
      if (nearBed.loot === 'battery') { spawnBattery(nearBed.x, nearBed.z); msg('Menemukan baterai di bawah bantal!', 2400); }
      else if (nearBed.loot === 'pill') { spawnPill(nearBed.x, nearBed.z); msg('Menemukan Obat Penenang!', 2400); }
      else if (nearBed.loot === 'scare') { scare(0.45); msg('Tangan dingin menyambar dari balik seprai!', 2200); }
      else msg('Hanya seprai kotor dan noda darah kering.', 2000);
      return;
    }

    if (nearCorpse) {
      nearCorpse.inspected = true;
      clickSfx(); dread = Math.min(1, dread + 0.15); bloodLensAmt = Math.min(1, bloodLensAmt + 0.35);
      storyBanner([
        'Jasad perawat malam tercabik. Di saku seragamnya ada sobekan kertas: "DIA MENGUNCI PINTU DARI DALAM."',
        'Korban tanpa nama... darahnya masih hangat dan menyeret ke arah loker di ujung lorong.',
        'Jari-jarinya membeku menunjuk ke dinding bertuliskan: "KEMBALIKAN LIMA BONEKA SARI."',
        'Mayat penjaga bangsal. Senternya sudah pecah dihantam sesuatu dari atas langit-langit.'
      ][Math.random() * 4 | 0], 4500);
      if (Math.random() < 0.45) whisper(false);
      return;
    }

    if (nearPhys) {
      const p = nearPhys;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      p.vx += fx * 5.2 / p.mass; p.vz += fz * 5.2 / p.mass;
      p.rotVel += (Math.random() - 0.5) * 4;
      creak(); emitNoise(p.x, p.z, 9.5);
      if (!p.searched && p.loot !== 'none') {
        p.searched = true;
        if (p.loot === 'battery') { spawnBattery(p.x, p.z); msg('Kardus terbuka: ada baterai!', 2200); }
        else if (p.loot === 'pill') { spawnPill(p.x, p.z); msg('Kardus terbuka: ada Obat Penenang!', 2200); }
      } else {
        msg(p.type + ' terdorong keras!', 1600);
      }
      return;
    }

    if (nearL) {
      hl = nearL; hidden = 1; crouch = false; knk = 0; hl.doorOpen = 1;
      const dToEn = Math.hypot(P.x - en.position.x, P.z - en.position.z);
      const los = hasLOS(en.position.x, en.position.z, P.x, P.z);
      const sawEnter = (aiState === 'chase') || (dToEn < 10 && los);
      const heardEnter = dToEn < 7.5;

      hl.known = true; lastKnownLocker = hl;
      if (isMultiplayer && !window.LorongNet.isHost) {
        if (sawEnter || heardEnter) window.LorongNet.send({ t: 'lockerAlert', gx: hl.gx, gy: hl.gy, x: hl.x, z: hl.z, a: hl.a, b: hl.b, saw: sawEnter });
      } else if (sawEnter || heardEnter) {
        hl.suspicion = 1.0; aiState = 'check_locker'; checkLockerRef = hl;
        setAiGoal(hl.gx, hl.gy); checkTimer = diffCfg().lockerDur; checkMaxTimer = checkTimer;
        checkBangCooldown = 0.8; checkBaitBack = false; checkBaitT = 0;
        if (sawEnter) speak('Aku melihatmu masuk ke situ...');
      } else hl.suspicion = Math.max(hl.suspicion, 0.45);

      P.x = hl.x; P.z = hl.z; P.vx = P.vz = 0;
      yaw = flashYaw = hy = Math.atan2(hl.a, hl.b); pitch = flashPitch = 0;
      $('hd').style.display = 'block'; $('hide-tip').style.display = 'block';
      $('breath-wrap').classList.add('visible');
      if (touchMode) $('breathbtn').style.display = 'flex';
      creak(); breath(false);
      msg('Tahan [SPASI] untuk menahan napas jika dia mendekat!', 3000);
      return;
    }

    if (nearD) {
      const idx = doors.indexOf(nearD);
      if (idx >= 0) toggleDoorAt(idx, false);
    }
  }

  /* World Build */
  function build(seedVal) {
    clearAsync();
    setSeed(seedVal || ((Math.random() * 1e9) | 0));
    world.clear();
    lidarBoxes = [];
    gen();

    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      if (g[y][x] && dirs.some(([a, b]) => g[y + b]?.[x + a] === 0)) {
        const m = new T.Mesh(wg, wm); m.position.set((x + 0.5) * S, S / 2, (y + 0.5) * S); world.add(m);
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
    exitDoorPivot = new T.Group();
    exitDoorPivot.position.set(-0.85, 0, 0);
    const gate = new T.Mesh(new T.BoxGeometry(1.7, 2.5, 0.25), doorMat);
    gate.position.set(0.85, 0, 0);
    const leftPillar = new T.Mesh(new T.BoxGeometry(0.18, 2.6, 0.35), frameMat); leftPillar.position.set(-0.9, 0, 0);
    const rightPillar = new T.Mesh(new T.BoxGeometry(0.18, 2.6, 0.35), frameMat); rightPillar.position.set(0.9, 0, 0);
    exitLightMat = new T.MeshBasicMaterial({ color: 0xcc2222, fog: false });
    const lightBar = new T.Mesh(new T.BoxGeometry(1.4, 0.22, 0.32), exitLightMat); lightBar.position.set(0, 1.38, 0);
    exitM.add(exitDoorPivot, leftPillar, rightPillar, lightBar);

    const exSignC = document.createElement('canvas'); exSignC.width = 128; exSignC.height = 48;
    const exCtx = exSignC.getContext('2d'); exCtx.fillStyle = '#081208'; exCtx.fillRect(0, 0, 128, 48);
    exCtx.font = 'bold 22px Courier New'; exCtx.fillStyle = '#6f8'; exCtx.textAlign = 'center'; exCtx.fillText('KELUAR', 64, 31);
    const exSignTex = new T.CanvasTexture(exSignC); exSignTex.magFilter = exSignTex.minFilter = T.NearestFilter;
    const exSignMesh = new T.Mesh(new T.PlaneGeometry(1.1, 0.38), new T.MeshBasicMaterial({ map: exSignTex }));
    exSignMesh.position.set(0.85, 0.92, 0.14);
    exitDoorPivot.add(gate, exSignMesh);
    exitM.position.set((ex[0] + 0.5) * S, 1.25, (ex[1] + 0.5) * S);
    const exWall = dirs.find(([a, b]) => g[ex[1] + b]?.[ex[0] + a] === 1);
    if (exWall) {
      exitM.position.set((ex[0] + 0.5) * S + exWall[0] * (S / 2 - 0.18), 1.25, (ex[1] + 0.5) * S + exWall[1] * (S / 2 - 0.18));
      exitM.rotation.y = Math.atan2(-exWall[0], -exWall[1]);
    }
    world.add(exitM);
    addLidarBox(exitM.position.x, 1.25, exitM.position.z, 1.8, 2.5, 0.4, 0.3, 1.0, 0.45);

    let far = open.filter(o => o[2] >= 7 && (o[0] !== ex[0] || o[1] !== ex[1])).sort(() => rng() - 0.5);
    if (far.length < 5) far = open.filter(o => o[2] >= 2).sort(() => rng() - 0.5);
    dolls = [];
    for (let i = 0; i < 5; i++) {
      const [x, y] = far[i % far.length];
      const o = new T.Group(), bodyM = new T.MeshBasicMaterial({ color: 0xd92638 }), eyeM = new T.MeshBasicMaterial({ color: 0xffffff, fog: false });
      const b = new T.Mesh(new T.BoxGeometry(0.25, 0.32, 0.15), bodyM), headGrp = new T.Group(); headGrp.position.y = 0.28;
      const h = new T.Mesh(new T.SphereGeometry(0.14, 5, 4), bodyM);
      const e1 = new T.Mesh(new T.BoxGeometry(0.04, 0.04, 0.03), eyeM); e1.position.set(-0.05, 0.02, 0.12);
      const e2 = e1.clone(); e2.position.x = 0.05;
      headGrp.add(h, e1, e2); o.add(b, headGrp); o.headGrp = headGrp;
      o.position.set((x + 0.5) * S, 0.8, (y + 0.5) * S); world.add(o); dolls.push(o);
    }

    const tx = ['JANGAN MENOLEH', 'MATIKAN LAMPU', 'TOLONG', 'LARI', 'DI BELAKANGMU', 'MAMA?', '1997', 'SUBJEK 09'];
    for (let i = 0; i < 10; i++) {
      const o = open[(rng() * open.length) | 0];
      const dd = dirs.filter(([a, b]) => g[o[1] + b][o[0] + a] === 1);
      if (dd.length) sign(tx[i % tx.length], o[0], o[1], dd[0][0], dd[0][1]);
    }

    props(open, ex);

    footprints = [];
    lidarCount = 0; lidarLife = 0; lidarScanning = false; lidarMat.opacity = 0; lidarGeo.setDrawRange(0, 0);

    hidden = 0; crouch = false; eyeH = 1.55; downed = false; bleedTimer = 25; bloodyStepsLeft = 0; bloodLensAmt = 0;
    irUnlocked = false; evpActive = false;
    $('blood-lens').style.opacity = 0; $('story-banner').style.opacity = 0;
    $('hd').style.display = 'none'; $('hide-tip').style.display = 'none';
    $('breath-wrap').classList.remove('visible'); $('breathbtn').style.display = 'none';
    document.body.classList.remove('nv-on', 'panic');

    P.x = 1.5 * S; P.z = 1.5 * S; P.vx = 0; P.vz = 0;
    yaw = flashYaw = Math.PI * 1.5; pitch = flashPitch = 0;
    got = 0; notesRead = 0; tm = 0; lastHudSec = -1;
    evT = 13 * diffCfg().evRate; blackT = 0; pt = ''; near = 0; dread = 0; emfLevel = 1;
    stam = 1; tired = 0; flashOn = true; nvOn = false; battery = 1;
    breathStam = 1; breathTired = false; holdingBreath = false; noiseLevel = 0;
    handClickT = 0; handReloadT = 0; reachAnimT = 0; lidarCD = 0; lidarAnimT = 0;
    lt = 4.5 * diffCfg().evRate;
    gh.visible = false; crawler.visible = false; crawlState.active = false;
    $('st').style.opacity = 0; $('fd').style.opacity = 0;

    const ef = open.filter(o => o[2] >= 17);
    const e = (ef.length ? ef : open.slice(-5))[(rng() * (ef.length ? ef.length : 5)) | 0];
    en.position.set((e[0] + 0.5) * S, 0, (e[1] + 0.5) * S);
    en.rotation.set(0, 0, 0);
    en.jaw.scale.y = 1;
    en.visible = true;
    aiState = 'patrol'; aiGoalStr = ''; aiDist = null; aiPauseT = 1.5;
    aiLostSightT = 0; lastSeenPos = null; lastKnownLocker = null;
    checkLockerRef = null; lockerCheckCD = 0; dashS = 0;
    if (!isMultiplayer || window.LorongNet.isHost) pickPatrolGoal();

    dist = bfs(1, 1);
    /* Pick visible open corridor direction & spooky Main Menu ghost spot */
    const visCands = open.filter(o => o[2] >= 2 && o[2] <= 4 && hasLOS(1.5 * S, 1.5 * S, (o[0] + 0.5) * S, (o[1] + 0.5) * S));
    const mg = visCands[visCands.length - 1] || open[Math.min(2, open.length - 1)];
    if (mg) {
      const gx0 = (mg[0] + 0.5) * S, gz0 = (mg[1] + 0.5) * S;
      menuGhost = { x: gx0, z: gz0 };
      menuCamYaw = Math.atan2(1.5 * S - gx0, 1.5 * S - gz0);
    }
    hud();
    updateBarsUI();
  }

  function formatTime(sec) {
    const m = (sec / 60) | 0, s = (sec % 60) | 0;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function hud() {
    $('osd-time').textContent = formatTime(tm);
    $('osd-mode-tag').textContent = nvOn ? 'IR' : flashOn ? 'FL' : 'LP';
    $('osd-dolls').textContent = '■'.repeat(got) + '□'.repeat(5 - got) + (got > 4 ? ' [KELUAR!]' : '');
    const nTxt = noiseLevel > 0.55 ? '<span class="noise-loud">BERISIK!</span>' : noiseLevel > 0.2 ? '<span class="noise-med">PELAN</span>' : 'SENYAP';
    const posTxt = downed ? '<span class="noise-loud">TERLUKA</span>' : hidden ? 'LOKER' : crouch ? 'JONGKOK' : 'BERDIRI';
    $('osd-sub').innerHTML = `ARSIP ${notesRead}/${NOTES.length} · ${posTxt} · ${nTxt}`;

    if (isMultiplayer) {
      const lines = [];
      remotePlayers.forEach(rp => {
        const st = !rp.alive ? '[TEWAS]' : rp.downed ? '<span class="mate-down">[TERLUKA!]</span>' : rp.hidden ? '[LOKER]' : '[HIDUP]';
        lines.push(`${rp.name} ${st}`);
      });
      $('mp-roster').innerHTML = lines.join('<br>');
    } else $('mp-roster').innerHTML = '';
  }

  function updateBarsUI() {
    const sf = $('sf'); sf.style.width = (stam * 100) + '%'; sf.classList.toggle('tired', !!tired);
    $('stam-wrap').classList.toggle('visible', stam < 0.96 || tired);

    const bf = $('batt-fill');
    bf.style.width = (battery * 100) + '%';
    bf.classList.toggle('off', (!flashOn && !nvOn) || battery <= 0);
    bf.classList.toggle('nv', nvOn && battery > 0);
    bf.classList.toggle('low', battery < 0.25);
    $('batt-pct').textContent = Math.round(battery * 100) + '%';

    const brf = $('brf'); brf.style.width = (breathStam * 100) + '%';
    brf.classList.toggle('low', breathTired || breathStam < 0.25);

    $('flbtn').textContent = flashOn && battery > 0 ? 'SENTER ON' : 'SENTER';
    $('irbtn').textContent = !irUnlocked ? 'IR 🔒' : nvOn && battery > 0 ? 'IR ON' : 'IR';
    $('crbtn').textContent = crouch ? 'BERDIRI' : 'JONGKOK';
    $('evpbtn').textContent = evpActive ? 'EVP ON' : 'EVP';
  }

  function storyBanner(txt, ms = 4200) {
    const sb = $('story-banner');
    sb.textContent = txt;
    sb.style.opacity = 1;
    clearTimeout(storyBanner.t);
    storyBanner.t = setTimeout(() => { sb.style.opacity = 0; }, ms);
  }

  function msg(t, ms = 3200) {
    const m = $('msg'); m.textContent = t; m.style.opacity = 1;
    clearTimeout(msg.t); msg.t = setTimeout(() => { m.style.opacity = 0; }, ms);
  }

  function addRadioLog(sender, text) {
    const el = $('radio-log'), line = document.createElement('div');
    line.textContent = `[RADIO ${sender}] ${text}`; el.appendChild(line);
    while (el.children.length > 4) el.removeChild(el.firstChild);
    addTimer(() => { if (line.parentNode) line.remove(); }, 5000);
  }

  function syncMouseModeUI() {
    const btn = $('mbtn');
    if (state !== 'play' || noteOpen || touchMode) {
      document.body.classList.remove('cam-active'); document.body.classList.add('mouse-free'); return;
    }
    if (mouseUnlocked) {
      document.body.classList.remove('cam-active'); document.body.classList.add('mouse-free');
      btn.textContent = 'MOUSE BEBAS [ALT: KUNCI]'; btn.classList.add('free-warn');
    } else {
      document.body.classList.add('cam-active'); document.body.classList.remove('mouse-free');
      btn.textContent = 'ALT: BEBAS MOUSE · P: JEDA'; btn.classList.remove('free-warn');
    }
  }

  function toggleMouseUnlock() {
    if (touchMode || state !== 'play' || noteOpen) return;
    mouseUnlocked = !mouseUnlocked; hasMousePos = false; syncMouseModeUI();
    msg(mouseUnlocked ? 'Kursor bebas (tekan ALT untuk arahkan kamera lagi)' : 'Kamera mouse aktif (tekan ALT untuk bebaskan kursor)', 2000);
  }

  function showMenuPanel(panelId) {
    $('ov-menu-main').style.display = panelId === 'main' ? 'flex' : 'none';
    $('menu-diff-row').style.display = (panelId === 'main' && state !== 'pause') ? 'flex' : 'none';
    $('ov-warn').style.display = (panelId === 'main' && state !== 'pause') ? 'block' : 'none';
    $('mp-panel').style.display = panelId === 'mp' ? 'block' : 'none';
    $('set-panel').style.display = panelId === 'set' ? 'block' : 'none';
    $('help-panel').style.display = panelId === 'help' ? 'block' : 'none';
  }

  function refreshMenuStats() {
    const cfg = diffCfg();
    const bt = prefs.bestTimes[prefs.diff];
    const bTxt = bt != null ? formatTime(bt) : '--:--';
    $('ov-stats').textContent = `TINGKAT: ${cfg.label}  |  REKOR: ${bTxt}  |  KABUR: ${prefs.escapes}x`;
    $('diff-flaw').textContent = cfg.flaw;
    $('set-diff-flaw').textContent = cfg.flaw;
    $('diff-btn').textContent = 'TINGKAT: ' + cfg.label;
    $('diff-btn').classList.toggle('active', prefs.diff === 'hard' || prefs.diff === 'nightmare');
    document.querySelectorAll('.diff-chip').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.diff === prefs.diff);
    });
    $('inv-btn').textContent = 'INVERT Y: ' + (prefs.invertY ? 'ON' : 'OFF');
    $('inv-btn').classList.toggle('active', prefs.invertY);
    $('ov-sens').textContent = 'SENSITIVITAS: ' + prefs.sens.toFixed(1) + 'X';
    $('ov-mode').textContent = 'VHS: ' + (prefs.calm ? 'NYAMAN' : 'SEREM');
    updateMuteUI();
  }

  function clearRemotePlayers() {
    remotePlayers.forEach(rp => { if (rp.avatar) scene.remove(rp.avatar); });
    remotePlayers.clear();
  }

  function startSolo() {
    isMultiplayer = false; window.LorongNet.leave(); clearRemotePlayers();
    beginMatch((Math.random() * 1e9) | 0);
  }

  function beginMatch(seedVal) {
    ensureAudio(); clickSfx();
    $('fd').style.opacity = 1;
    build(seedVal); showMenuPanel('main');
    $('ov').style.display = 'none'; $('restart-btn').style.display = 'none';
    document.body.classList.remove('in-menu');
    state = 'play'; mouseUnlocked = false; hasMousePos = false; syncMouseModeUI();
    addTimer(() => { $('fd').style.opacity = 0; }, 350);
    addTimer(() => { if (state === 'play') bang(); }, 550);
    storyBanner('KASUS #1997-09 — PUKUL 03:14 WIB. Kamu masuk ke Bangsal 97 untuk mencari adikmu yang hilang... namun pintu masuk di belakangmu baru saja terbanting terkunci.', 5200);
    msg('Semua objek bisa diinteraksi [E] · [X] LiDAR saat gelap · Cari 5 boneka ritual!', 5600);
  }

  function end(win) {
    if (state === 'win' || state === 'dead') return;
    if (isMultiplayer && window.LorongNet.isHost) window.LorongNet.send({ t: 'end', win, tm });
    finishMatch(win);
  }

  /* 3D Animated Cutscene Endings (Win & Caught) */
  let csWin = false, csT = 0, csStage = 0, csStartX = 0, csStartZ = 0, csStartYaw = 0, csDone = false;

  function finishMatch(win) {
    if (state === 'cutscene' || state === 'win' || state === 'dead') return;
    clearAsync();
    document.body.classList.remove('cam-active', 'nv-on', 'panic');
    document.body.classList.add('mouse-free');
    $('hb').style.display = 'none';
    $('hide-tip').style.display = 'none';
    $('hd').style.display = 'none';

    state = 'cutscene';
    csWin = win;
    csT = 0;
    csStage = 0;
    csDone = false;
    csStartX = P.x;
    csStartZ = P.z;
    csStartYaw = yaw;

    if (win) {
      const cfg = diffCfg();
      if (cfg.countsRecord) {
        prefs.escapes++;
        const prev = prefs.bestTimes[prefs.diff];
        if (prev == null || tm < prev) prefs.bestTimes[prefs.diff] = tm;
        savePrefs();
      }
      $('st').style.opacity = 0;
      msg('');
      creak();
      steps(4);
    } else {
      en.visible = true;
      enEyeLight.intensity = 1.8;
      growl(true);
      shake = 1.0;
    }
  }

  function updCutscene(dt) {
    csT += dt;
    const ps1t = Math.floor(csT * 14) / 14;
    if (csWin) {
      /* WIN CUTSCENE: Exit door swings open -> walk through -> turn 180 -> Subjek 09 lunges at lens! */
      const fx = Math.sin(exitM.rotation.y), fz = Math.cos(exitM.rotation.y);
      if (csT < 1.35) {
        const k = Math.min(1, csT / 1.35);
        if (exitDoorPivot) exitDoorPivot.rotation.y = -1.65 * k;
        const targetX = exitM.position.x + fx * 1.4, targetZ = exitM.position.z + fz * 1.4;
        const walkX = csStartX + (targetX - csStartX) * k;
        const walkZ = csStartZ + (targetZ - csStartZ) * k;
        const targetYaw = Math.atan2(exitM.position.x - csStartX, exitM.position.z - csStartZ) + Math.PI;
        yaw += wrapAngle(targetYaw - yaw) * Math.min(1, dt * 5);
        cam.position.set(walkX, 1.55 + Math.sin(csT * 10) * 0.045, walkZ);
        cam.rotation.set(0.03 * Math.sin(csT * 5), yaw, Math.cos(csT * 5) * 0.025);
        scene.fog.color.setRGB(0.04 + k * 0.14, 0.04 + k * 0.16, 0.04 + k * 0.15);
        scene.background.copy(scene.fog.color);
      } else if (csT < 2.65) {
        const k = (csT - 1.35) / 1.3;
        if (csStage === 0) {
          csStage = 1;
          if (exitDoorPivot) exitDoorPivot.rotation.y = 0;
          bang();
          speak('Jangan menoleh...');
          en.position.set(exitM.position.x - fx * 1.6, 0, exitM.position.z - fz * 1.6);
          en.rotation.y = Math.atan2(cam.position.x - en.position.x, cam.position.z - en.position.z);
          en.visible = true;
          enEyeLight.intensity = 2.0;
        }
        /* Slowly turn 180 degrees back toward the dark door */
        const lookBackYaw = Math.atan2(en.position.x - cam.position.x, en.position.z - cam.position.z) + Math.PI;
        yaw += wrapAngle(lookBackYaw - yaw) * Math.min(1, dt * 3.4);
        cam.rotation.set(Math.sin(csT * 6) * 0.015, yaw, Math.sin(k * Math.PI) * 0.06);
        flashLight.intensity = Math.random() < 0.15 ? 0.3 : 2.3;
        scene.fog.color.setRGB(0.08, 0.03, 0.03);
        scene.background.copy(scene.fog.color);
      } else if (csT < 3.65) {
        if (csStage === 1) {
          csStage = 2;
          screech(0.75);
          speak('Aku ikut denganmu.');
        }
        const k = (csT - 2.65) / 1.0;
        const targetX = cam.position.x + Math.sin(yaw) * 0.72;
        const targetZ = cam.position.z + Math.cos(yaw) * 0.72;
        en.position.x += (targetX - en.position.x) * Math.min(1, dt * 10);
        en.position.z += (targetZ - en.position.z) * Math.min(1, dt * 10);
        en.position.y = Math.sin(k * Math.PI) * 0.25;
        en.armL.rotation.x = -1.6; en.armR.rotation.x = -1.6;
        en.jaw.scale.y = 2.2;
        en.head.rotation.z = Math.sin(ps1t * 45) * 0.4;
        cam.rotation.set((Math.random() - 0.5) * 0.12, yaw + (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.18);
        $('st').style.opacity = 0.65;
      } else if (!csDone) {
        csDone = true;
        state = 'win';
        scare(0.95);
        addTimer(() => {
          const recNote = diffCfg().countsRecord ? '' : ' (Latihan — tidak masuk rekor)';
          over('DIA IKUT KELUAR BERSAMAMU', `Waktu: ${formatTime(tm)} · Mode: ${diffCfg().label}${recNote} · Arsip: ${notesRead}/${NOTES.length}`, 'MAIN LAGI');
        }, 1050);
      }
      flashRig.position.copy(cam.position); flashRig.rotation.copy(cam.rotation);
    } else {
      /* DEATH CUTSCENE: Camera whips to Subjek 09 -> slash & head-snap -> dragged to bloody floor! */
      const lookEnYaw = Math.atan2(en.position.x - cam.position.x, en.position.z - cam.position.z) + Math.PI;
      if (csT < 1.35) {
        const k = csT / 1.35;
        yaw += wrapAngle(lookEnYaw - yaw) * Math.min(1, dt * 14);
        const holdX = cam.position.x - Math.sin(lookEnYaw) * 1.05;
        const holdZ = cam.position.z - Math.cos(lookEnYaw) * 1.05;
        en.position.x += (holdX - en.position.x) * Math.min(1, dt * 12);
        en.position.z += (holdZ - en.position.z) * Math.min(1, dt * 12);
        en.rotation.y = Math.atan2(cam.position.x - en.position.x, cam.position.z - en.position.z);
        en.armL.rotation.x = -1.5 + Math.sin(ps1t * 22) * 0.8;
        en.armR.rotation.x = -1.5 - Math.sin(ps1t * 22) * 0.8;
        en.jaw.scale.y = 2.1;
        en.head.rotation.z = Math.sin(ps1t * 36) * 0.65;

        const dropY = 1.55 - Math.pow(Math.max(0, (csT - 0.45) / 0.9), 1.4) * 1.22;
        const tilt = Math.max(0, (csT - 0.45) / 0.9) * 0.85;
        cam.position.y = Math.max(0.32, dropY) + (Math.random() - 0.5) * 0.08;
        cam.rotation.set(0.28 * k + (Math.random() - 0.5) * 0.1, yaw + (Math.random() - 0.5) * 0.1, tilt);
        scene.fog.color.setRGB(0.16, 0.015, 0.015);
        scene.background.copy(scene.fog.color);
        $('blood-lens').style.opacity = Math.min(0.95, 0.4 + k * 0.55);
        $('st').style.opacity = 0.45 + k * 0.45;
      } else if (!csDone) {
        csDone = true;
        state = 'dead';
        en.position.y = 0;
        scare(1.0);
        speak('Ketemu kamu.');
        addTimer(() => {
          over('KAMU TERTANGKAP', `Bertahan ${formatTime(tm)} · Mode: ${diffCfg().label} · Boneka terkumpul: ${got}/5`, 'COBA LAGI');
        }, 1150);
      }
      flashRig.position.copy(cam.position); flashRig.rotation.copy(cam.rotation);
    }
  }

  function over(title, sub, btnText) {
    jc.style.display = 'none';
    document.body.classList.add('in-menu');
    $('t1').textContent = title; $('t2').textContent = sub || ''; $('go').textContent = btnText;
    $('restart-btn').style.display = 'none'; showMenuPanel('main'); refreshMenuStats(); $('ov').style.display = 'flex';
  }

  function pause() {
    if (state !== 'play') return;
    state = 'pause'; keys = {}; sprint = 0; holdingBreath = false; hasMousePos = false; syncMouseModeUI();
    document.body.classList.add('in-menu');
    $('t1').textContent = 'KASET DIJEDA';
    $('t2').textContent = isMultiplayer ? 'Mode Co-op tetap berjalan di latar belakang.' : 'Tekan LANJUT untuk kembali ke lorong Bangsal 97.';
    $('go').textContent = 'LANJUT'; $('restart-btn').style.display = isMultiplayer ? 'none' : 'inline-block';
    showMenuPanel('main'); refreshMenuStats(); $('ov').style.display = 'flex';
  }

  function resume() {
    ensureAudio(); clickSfx();
    $('ov').style.display = 'none'; $('restart-btn').style.display = 'none';
    document.body.classList.remove('in-menu');
    state = 'play'; hasMousePos = false; syncMouseModeUI();
  }

  /* Multiplayer Packet Handler */
  function onNetPacket(pkt) {
    if (pkt.t === 'start') {
      isMultiplayer = true; prefs.diff = pkt.diff || 'normal'; clearRemotePlayers();
      (pkt.roster || []).forEach(p => {
        if (p.id !== window.LorongNet.myId) {
          const av = mkTeammate(p.name); scene.add(av);
          remotePlayers.set(p.id, { id: p.id, name: p.name, avatar: av, x: 4.5, z: 4.5, yaw: Math.PI * 1.5, crouch: false, flashOn: true, nvOn: false, hidden: 0, downed: false, alive: true, moving: false });
        }
      });
      beginMatch(pkt.seed); return;
    }
    if (state !== 'play') return;
    if (pkt.t === 'p') {
      let rp = remotePlayers.get(pkt.id);
      if (!rp) { const av = mkTeammate(pkt.name || 'REKAN'); scene.add(av); rp = { id: pkt.id, name: pkt.name || 'REKAN', avatar: av }; remotePlayers.set(pkt.id, rp); }
      Object.assign(rp, pkt);
    } else if (pkt.t === 'en' && !window.LorongNet.isHost) {
      en.position.set(pkt.x, 0, pkt.z); en.rotation.y = pkt.ry; aiState = pkt.ai; dashS = pkt.ds;
    } else if (pkt.t === 'doll') {
      if (dolls[pkt.idx] && dolls[pkt.idx].visible) {
        dolls[pkt.idx].visible = false; got++; hud(); tone('sine', 500, 900, 0.3, 0.25);
        msg('Rekan tim menemukan boneka (' + got + '/5)!', 2600);
        if (got >= 5) msg('SEMUA BONEKA TERKUMPUL! MENUJU PINTU KELUAR!', 4500);
      }
    } else if (pkt.t === 'batt') { if (batteries[pkt.idx]) batteries[pkt.idx].visible = false; }
    else if (pkt.t === 'ir') {
      if (!irUnlocked) { irUnlocked = true; if (irItem) irItem.visible = false; reloadSfx(); updateBarsUI(); msg('Rekan tim menemukan MODUL IR! Tekan [V]!', 3600); }
    } else if (pkt.t === 'door') { toggleDoorAt(pkt.idx, true); }
    else if (pkt.t === 'noise' && window.LorongNet.isHost) { handleNoiseAt(pkt.x, pkt.z, pkt.r); }
    else if (pkt.t === 'lockerAlert' && window.LorongNet.isHost) {
      aiState = 'check_locker'; checkLockerRef = { x: pkt.x, z: pkt.z, a: pkt.a, b: pkt.b, gx: pkt.gx, gy: pkt.gy, suspicion: 1 };
      setAiGoal(pkt.gx, pkt.gy); checkTimer = diffCfg().lockerDur; checkMaxTimer = checkTimer; checkBangCooldown = 0.8; checkBaitBack = false;
    } else if (pkt.t === 'revive' && pkt.target === window.LorongNet.myId && downed) {
      downed = false; bleedTimer = 25; stam = 0.6; msg('Rekan tim menolongmu bangkit!', 2600); reloadSfx();
    } else if (pkt.t === 'radio') { addRadioLog(pkt.name || 'REKAN', pkt.txt); clickSfx(); }
    else if (pkt.t === 'end') finishMatch(pkt.win);
  }

  /* Main Update Loop */
  let menuCamYaw = Math.PI * 1.5, menuGhost = null;
  let lastHudSec = -1;
  function upd(dt) {
    tm += dt;
    noiseLevel = Math.max(0, noiseLevel - dt * 0.75);
    lidarCD = Math.max(0, lidarCD - dt);
    const cfg = diffCfg();
    const secNow = tm | 0;
    if (secNow !== lastHudSec) { lastHudSec = secNow; hud(); }

    /* Top-to-Bottom LiDAR Scan Progression */
    stepLidarSweep(dt);

    /* World-Anchored Mist Drifting */
    for (let i = 0; i < fogWisps.length; i++) {
      const fw = fogWisps[i];
      fw.mesh.position.x = fw.bx + Math.sin(tm * 0.35 + fw.phase) * 0.45;
      fw.mesh.position.z = fw.bz + Math.cos(tm * 0.28 + fw.phase) * 0.45;
      fw.mesh.lookAt(cam.position.x, fw.by, cam.position.z);
      const dMist = Math.hypot(P.x - fw.mesh.position.x, P.z - fw.mesh.position.z);
      fw.mesh.material.opacity = Math.min(0.45, Math.max(0, (dMist - 0.8) * 0.16));
    }

    /* Localized World Ceiling PointLights */
    const litLamps = lamps
      .filter(l => !l.dead && !l.userOff && l.mesh.visible && blackT <= 0)
      .map(l => ({ l, d: Math.hypot(l.x - P.x, l.z - P.z) }))
      .sort((a, b) => a.d - b.d);
    for (let i = 0; i < 4; i++) {
      if (litLamps[i] && litLamps[i].d < 15) {
        lampLights[i].position.set(litLamps[i].l.x, 2.75, litLamps[i].l.z);
        lampLights[i].intensity = 1.25;
      } else lampLights[i].intensity = 0;
    }

    if (downed) {
      bleedTimer -= dt; dread = Math.max(dread, 0.8);
      msg(`KAMU TERLUKA! Tunggu rekan menolong (${Math.ceil(bleedTimer)}d)`, 500);
      if (bleedTimer <= 0) {
        if (isMultiplayer && Array.from(remotePlayers.values()).some(r => r.alive && !r.downed)) return;
        end(false); return;
      }
    }

    if (!touchMode && !mouseUnlocked && hasMousePos) {
      const nx = lastMouseX / Math.max(1, innerWidth);
      if (nx < 0.11) yaw += ((0.11 - nx) / 0.11) * 2.35 * dt * prefs.sens;
      else if (nx > 0.89) yaw -= ((nx - 0.89) / 0.11) * 2.35 * dt * prefs.sens;
    }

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

    /* Player Physics Inertia (Accel + Friction + Wall Slide + Prop Push!) */
    const f = [-Math.sin(yaw), -Math.cos(yaw)], r = [Math.cos(yaw), -Math.sin(yaw)];
    const ax = jv[0] + gx + (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const az = -jv[1] - gy + (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    let wishX = f[0] * az + r[0] * ax, wishZ = f[1] * az + r[1] * ax;
    const wishLen = (hidden || downed) ? 0 : Math.hypot(wishX, wishZ);
    const run = !crouch && (sprint || keys.ShiftLeft || keys.ShiftRight || (gp && gp.buttons[10] && gp.buttons[10].pressed)) && !tired && wishLen > 0.05;
    stam = Math.max(0, Math.min(1, stam + (run ? -0.25 * cfg.stamDrain : 0.17) * dt));
    if (stam <= 0.02) tired = 1; if (stam > 0.35) tired = 0;

    const topSpd = run ? 5.6 : crouch ? 2.0 : 3.35;
    if (wishLen > 0.05) {
      const nx = wishX / wishLen, nz = wishZ / wishLen;
      P.vx += (nx * topSpd - P.vx) * Math.min(1, dt * 13);
      P.vz += (nz * topSpd - P.vz) * Math.min(1, dt * 13);
    } else {
      P.vx *= Math.max(0, 1 - dt * 11);
      P.vz *= Math.max(0, 1 - dt * 11);
    }

    const curSpd = Math.hypot(P.vx, P.vz);
    const mvg = curSpd > 0.35 ? 1 : 0;

    if (!hidden && !downed && curSpd > 0.05) {
      const dx = P.vx * dt, dz = P.vz * dt;
      if (!hit(P.x + dx, P.z, 0.45)) P.x += dx; else P.vx *= -0.15;
      if (!hit(P.x, P.z + dz, 0.45)) P.z += dz; else P.vz *= -0.15;

      if (run) emitNoise(P.x, P.z, 12);
      else if (!crouch && curSpd > 1.5) emitNoise(P.x, P.z, 4.2);

      stepT -= dt;
      if (stepT <= 0) {
        if (!crouch) { noise(0.05, run ? 0.16 : 0.07); tone('sine', 95, 50, 0.08, run ? 0.12 : 0.05); }
        if (bloodyStepsLeft > 0) {
          bloodyStepsLeft--;
          const fp = new T.Mesh(new T.PlaneGeometry(0.16, 0.28), new T.MeshBasicMaterial({ color: 0x450303, transparent: true, opacity: 0.78 }));
          fp.rotation.x = -Math.PI / 2; fp.rotation.z = yaw;
          fp.position.set(P.x + (bloodyStepsLeft % 2 ? 0.14 : -0.14), 0.018, P.z);
          world.add(fp); footprints.push({ mesh: fp, life: 12 });
        }
        stepT = run ? 0.30 : crouch ? 0.62 : 0.46;
      }
    }

    /* Movable Physics Props Collision & Velocity Integration */
    for (let i = 0; i < physProps.length; i++) {
      const p = physProps[i];
      const dP = Math.hypot(P.x - p.x, P.z - p.z);
      const minD = 0.42 + p.r;
      if (!hidden && !downed && dP < minD && dP > 0.001) {
        const nx = (p.x - P.x) / dP, nz = (p.z - P.z) / dP;
        const overlap = minD - dP;
        if (!solid(p.x + nx * overlap, p.z + nz * overlap)) { p.x += nx * overlap * 0.7; p.z += nz * overlap * 0.7; }
        const pushForce = (curSpd * 1.15 + 1.4) / p.mass;
        p.vx += nx * pushForce; p.vz += nz * pushForce;
        p.rotVel += (Math.random() - 0.5) * 3.5;
        P.vx -= nx * 0.5; P.vz -= nz * 0.5;
        if (curSpd > 1.2) { creak(); emitNoise(p.x, p.z, 8.5); }
      }
      if (Math.hypot(p.vx, p.vz) > 0.02 || Math.abs(p.rotVel) > 0.02) {
        const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
        if (!solid(nx + Math.sign(p.vx) * p.r, p.z)) p.x = nx; else p.vx *= -0.4;
        if (!solid(p.x, nz + Math.sign(p.vz) * p.r)) p.z = nz; else p.vz *= -0.4;
        p.vx *= Math.max(0, 1 - dt * 4.5);
        p.vz *= Math.max(0, 1 - dt * 4.5);
        p.mesh.position.set(p.x, 0, p.z);
        p.mesh.rotation.y += p.rotVel * dt;
        p.rotVel *= Math.max(0, 1 - dt * 4.0);
        // subtle wobble tilt when moving fast
        const pSpd = Math.hypot(p.vx, p.vz);
        p.mesh.rotation.z = Math.sin(tm * 22) * Math.min(0.14, pSpd * 0.04);
      } else {
        p.mesh.rotation.z *= 0.85;
      }
    }

    /* Pendulum Physics on Hanging Corpses */
    hangs.forEach(h => {
      if (!hidden && Math.hypot(P.x - h.x, P.z - h.z) < 0.85 && curSpd > 0.6) {
        h.vx += P.vx * 0.25 * dt * 10; h.vz += P.vz * 0.25 * dt * 10;
      }
      if (Math.hypot(en.position.x - h.x, en.position.z - h.z) < 1.1) {
        h.vx += (Math.random() - 0.5) * 0.6 * dt * 8;
      }
      h.vx += (-h.ax * 7.5) * dt;
      h.vz += (-h.az * 7.5) * dt;
      h.vx *= Math.max(0, 1 - dt * 0.7);
      h.vz *= Math.max(0, 1 - dt * 0.7);
      h.ax = Math.max(-0.45, Math.min(0.45, h.ax + h.vx * dt));
      h.az = Math.max(-0.45, Math.min(0.45, h.az + h.vz * dt));
      h.mesh.rotation.z = h.ax;
      h.mesh.rotation.x = h.az;
    });

    if ((flashOn || nvOn) && battery > 0) {
      const rate = (nvOn ? 0.008 : 0.011) * cfg.batt;
      battery = Math.max(0, battery - rate * dt);
      if (battery <= 0) {
        flashOn = false; nvOn = false; document.body.classList.remove('nv-on'); clickSfx();
        msg('Baterai habis! Gunakan LiDAR [X] untuk melihat dalam gelap!', 2800);
      }
    }

    if (hidden) {
      const wantHold = !!(keys.Space || holdingBreath);
      if (wantHold && !breathTired && breathStam > 0) {
        breathStam = Math.max(0, breathStam - 0.22 * dt);
        if (breathStam <= 0) {
          breathTired = true; gasp(); msg('Napasmu terengah keras!', 1800); emitNoise(P.x, P.z, 10);
          if (aiState === 'check_locker') checkTimer = Math.min(checkMaxTimer, checkTimer + 2.2);
        }
      } else {
        breathStam = Math.min(1, breathStam + 0.32 * dt);
        if (breathStam > 0.32) breathTired = false;
      }
    } else { breathStam = Math.min(1, breathStam + 0.4 * dt); breathTired = false; holdingBreath = false; }

    for (let i = footprints.length - 1; i >= 0; i--) {
      footprints[i].life -= dt;
      footprints[i].mesh.material.opacity = Math.max(0, (footprints[i].life / 12) * 0.78);
      if (footprints[i].life <= 0) { world.remove(footprints[i].mesh); footprints.splice(i, 1); }
    }

    puddles.forEach(pd => {
      pd.cd = Math.max(0, pd.cd - dt);
      if (!hidden && mvg && pd.cd <= 0 && Math.hypot(P.x - pd.x, P.z - pd.z) < 0.65) {
        pd.cd = 2.0; bloodyStepsLeft = 6; squelch();
        if (!crouch) emitNoise(P.x, P.z, 8.5);
      }
    });

    if (evpActive) {
      evpTimer -= dt; emitNoise(P.x, P.z, 6.5);
      if (evpTimer <= 0) {
        evpTimer = 2.2 + Math.random() * 1.4;
        noise(0.22, 0.2); tone('sawtooth', 400 + Math.random() * 800, 220, 0.14, 0.09);
        if (Math.hypot(P.x - en.position.x, P.z - en.position.z) < 9.5) speak(['Di belakangmu...', 'Lari...', 'Boneka...', 'Aku di sini...'][Math.random() * 4 | 0]);
      }
    }

    const ptn = Math.floor(P.x / S) + ',' + Math.floor(P.z / S);
    if (ptn !== pt) { pt = ptn; dist = bfs(Math.floor(P.x / S), Math.floor(P.z / S)); }

    /* ======================================================================
       REALISTIC MULTI-AXIS CAMERA HEAD BOBBING
       ====================================================================== */
    const targetEye = downed ? 0.55 : hidden ? 1.52 : crouch ? 1.02 : 1.55;
    eyeH += (targetEye - eyeH) * Math.min(1, dt * 10);

    shake = Math.max(0, shake - dt);
    const sh = shake * (prefs.calm ? 0.06 : 0.16);
    const bobRate = run ? 12.8 : crouch ? 5.6 : 8.2;
    const speedRatio = Math.min(1.2, curSpd / 3.35);
    bobT += dt * bobRate * (mvg ? speedRatio : 0);
    const bm = prefs.calm ? 0.5 : 1.0;

    const ampY = (run ? 0.078 : crouch ? 0.028 : 0.048) * bm * speedRatio;
    const ampX = (run ? 0.048 : crouch ? 0.018 : 0.030) * bm * speedRatio;
    const bobY = (hidden || downed) ? 0 : Math.sin(bobT * 2) * ampY;
    const bobX = (hidden || downed) ? 0 : Math.cos(bobT) * ampX;
    const idleBreathY = Math.sin(tm * 1.6 + dread * 2) * (0.01 + dread * 0.012);

    const targetBobPitch = (hidden || downed) ? 0 : Math.sin(bobT * 2 + 0.5) * (run ? 0.022 : 0.011) * bm * speedRatio;
    const targetRoll = (hidden || downed) ? (downed ? 0.22 : 0) : (-ax * 0.032 + Math.cos(bobT) * (run ? 0.024 : 0.012) * speedRatio) * bm;
    bobPitch += (targetBobPitch - bobPitch) * Math.min(1, dt * 12);
    rollS += (targetRoll - rollS) * Math.min(1, dt * 10);

    cam.position.set(
      P.x + r[0] * bobX + (Math.random() - 0.5) * sh,
      eyeH + bobY + idleBreathY + (Math.random() - 0.5) * sh,
      P.z + r[1] * bobX + (Math.random() - 0.5) * sh
    );
    const fv = (run ? 80 : crouch ? 68 : 72) + dread * 5;
    if (Math.abs(cam.fov - fv) > 0.05) { cam.fov += (fv - cam.fov) * Math.min(1, dt * 6); cam.updateProjectionMatrix(); }

    if (hidden) {
      const diff = Math.max(-0.62, Math.min(0.62, wrapAngle(yaw - hy)));
      yaw = hy + diff;
    }
    cam.rotation.set(pitch + bobPitch, yaw, rollS);

    /* Dual-Hand Viewmodel Animation */
    handClickT = Math.max(0, handClickT - dt);
    handReloadT = Math.max(0, handReloadT - dt);
    reachAnimT = Math.max(0, reachAnimT - dt);
    lidarAnimT = Math.max(0, lidarAnimT - dt);
    const hQuantT = Math.floor(tm * 15) / 15;
    const hBobY = hidden ? -0.35 : bobY * 0.45 + Math.sin(hQuantT * 1.8) * 0.006;
    const hBobX = bobX * 0.55;
    const reloadDip = Math.sin((handReloadT / 0.55) * Math.PI) * 0.16;
    const lidarLift = Math.sin((lidarAnimT / 0.45) * Math.PI) * 0.09;
    handRig.position.set(0.24 + hBobX - lidarLift * 0.4, -0.22 + hBobY - reloadDip + lidarLift - (crouch ? 0.03 : 0), -0.35 - (run ? 0.04 : 0));
    handRig.rotation.set((run ? -0.22 : 0) - handClickT * 1.2 - reloadDip * 2.2 + lidarLift * 1.5, -0.08 + Math.cos(hQuantT * 1.3) * 0.02, reloadDip * 1.5);
    flashLensMat.color.setHex((flashOn && battery > 0) ? 0xfff0b8 : nvOn ? 0x267332 : 0x1a1a1a);
    lidarLensMat.color.setHex(lidarScanning ? 0xff3030 : 0x550808);

    const reachProg = Math.sin((reachAnimT / 0.35) * Math.PI), hideGrip = hidden ? 0.18 : 0;
    leftHandRig.position.set(-0.24 - hBobX * 0.5 + hideGrip * 0.6, -0.36 + hideGrip + reachProg * 0.16 + (hidden ? Math.sin(tm * 4) * 0.01 : 0), -0.32 - reachProg * 0.22);
    leftHandRig.rotation.set(reachProg * 0.45 + hideGrip, 0.1, 0);

    lockers.forEach(L => {
      const targetAngle = (hidden && L === hl) ? -0.18 : (L.doorOpen > 0 ? -1.25 : 0);
      if (L.doorOpen > 0 && !(hidden && L === hl)) L.doorOpen = Math.max(0, L.doorOpen - dt * 1.4);
      L.doorPivot.rotation.y += (targetAngle - L.doorPivot.rotation.y) * Math.min(1, dt * 10);
    });

    flashYaw += wrapAngle(yaw - flashYaw) * Math.min(1, dt * 13);
    flashPitch += (pitch - flashPitch) * Math.min(1, dt * 13);
    flashRig.position.copy(cam.position);
    flashRig.rotation.set(flashPitch + bobPitch * 0.6 + Math.sin(tm * 1.8) * 0.006, flashYaw + Math.cos(tm * 1.4) * 0.006, 0, 'YXZ');

    updateSpatialAudio();
    updateBarsUI();

    /* ===========================
       SUBJEK 09 AI
       =========================== */
    const dd = Math.hypot(P.x - en.position.x, P.z - en.position.z);
    near = Math.max(0, 1 - dd / 13);
    const los = hasLOS(en.position.x, en.position.z, P.x, P.z);

    const flashLit = flashOn && battery > 0 && blackT <= 0;
    const nearLitLamp = blackT <= 0 && lamps.some(l => !l.dead && !l.userOff && l.mesh.visible && Math.hypot(l.x - P.x, l.z - P.z) < 2.3);
    const toPlayerAngle = Math.atan2(P.x - en.position.x, P.z - en.position.z);
    const enFacingDiff = Math.abs(wrapAngle(toPlayerAngle - en.rotation.y));
    const inFront = enFacingDiff < 1.35 || dd < 2.4;

    /* Monster BLIND in dark! Only sees if player flashlight ON or standing under lit ceiling lamp */
    const baseSight = flashLit ? 14.5 : nearLitLamp ? (crouch ? 5.0 : 8.5) : 0;
    const sightRange = baseSight * cfg.sight;
    const seesLocalPlayer = !hidden && !downed && sightRange > 0 && dd < sightRange && los && inFront;

    const lookingAtEn = los && dd < 12 && Math.abs(wrapAngle(Math.atan2(en.position.x - P.x, en.position.z - P.z) - (yaw + Math.PI))) < 0.75;
    const inPitchDark = !flashLit && !nvOn && !hidden;
    dread = Math.max(0, Math.min(1, dread + ((lookingAtEn ? 0.14 : 0) + (near > 0.45 ? near * 0.1 : 0) + (inPitchDark ? 0.02 : -0.05)) * cfg.dreadMul * dt));
    document.body.classList.toggle('panic', dread > 0.65 || (hidden && dd < 3.2));

    emfLevel = dd < 3.2 || aiState === 'chase' ? 5 : dd < 6 ? 4 : dd < 9.5 ? 3 : dd < 13 ? 2 : 1;
    const tempC = Math.round(18 - near * 24 - dread * 4);
    const leds = $('emf-leds').children;
    for (let i = 0; i < 5; i++) leds[i].className = i < emfLevel ? ('on-' + emfLevel) : '';
    $('emf-txt').textContent = `EMF ${emfLevel} · ${tempC}°C · [X] LIDAR · [R] EVP`;
    emfBeepT -= dt;
    if (emfLevel >= 4 && emfBeepT <= 0) { tone('sine', emfLevel === 5 ? 1950 : 1450, emfLevel === 5 ? 1950 : 1450, 0.04, 0.06); emfBeepT = emfLevel === 5 ? 0.35 : 0.8; }

    let enSpd = 0;
    if (!isMultiplayer || window.LorongNet.isHost) {
      if (seesLocalPlayer) {
        if (aiState !== 'chase') {
          aiState = 'chase'; dashS = 0; growl(true);
          if (dd < 11) speak(['Kena kamu...', 'Cahaya itu mengkhianatimu!', 'Jangan lari!'][Math.random() * 3 | 0]);
        }
        aiLostSightT = 0; lastSeenPos = [Math.floor(P.x / S), Math.floor(P.z / S)]; setAiGoal(lastSeenPos[0], lastSeenPos[1]);
      } else if (aiState === 'chase') {
        aiLostSightT += dt;
        if (aiLostSightT > 2.4 && lastSeenPos) { aiState = 'investigate'; dashS = 0; aiPauseT = 0; setAiGoal(lastSeenPos[0], lastSeenPos[1]); }
      }

      lockerCheckCD = Math.max(0, lockerCheckCD - dt);
      if (lockerCheckCD <= 0 && (aiState === 'patrol' || aiState === 'investigate') && lastKnownLocker && !checkLockerRef) {
        const dl = Math.hypot(lastKnownLocker.x - en.position.x, lastKnownLocker.z - en.position.z);
        if (dl < 5.5 && lastKnownLocker.suspicion > 0.3 && Math.random() < 0.55 * dt) {
          aiState = 'check_locker'; checkLockerRef = lastKnownLocker; setAiGoal(lastKnownLocker.gx, lastKnownLocker.gy);
          checkTimer = cfg.lockerDur * 0.7; checkMaxTimer = checkTimer; checkBangCooldown = 0.6; checkBaitBack = false;
        }
      }

      let targetX = en.position.x, targetZ = en.position.z;
      if (aiState === 'check_locker' && checkLockerRef) {
        const frontX = checkLockerRef.x - checkLockerRef.a * 1.15, frontZ = checkLockerRef.z - checkLockerRef.b * 1.15;
        const dFront = Math.hypot(frontX - en.position.x, frontZ - en.position.z);
        if (dFront > 0.45 && !checkBaitBack) {
          enSpd = cfg.chase + got * 0.18;
          const ex = Math.floor(en.position.x / S), ey = Math.floor(en.position.z / S);
          if (aiDist && aiDist[ey]?.[ex] > 0) {
            let best = [ex, ey], bd = aiDist[ey][ex];
            for (const [a, b] of dirs) { const nx = ex + a, ny = ey + b; if (aiDist[ny]?.[nx] >= 0 && aiDist[ny][nx] < bd) { bd = aiDist[ny][nx]; best = [nx, ny]; } }
            targetX = (best[0] + 0.5) * S; targetZ = (best[1] + 0.5) * S;
          } else { targetX = frontX; targetZ = frontZ; }
        } else {
          const playerHoldingQuiet = hidden && (keys.Space || holdingBreath) && !breathTired;
          en.rotation.y = Math.atan2(checkLockerRef.x - en.position.x, checkLockerRef.z - en.position.z);
          en.upper.rotation.x = 0.62; en.jaw.scale.y = 1.6 + Math.sin(tm * 12) * 0.3;

          checkBaitT += dt;
          if (!checkBaitBack && checkTimer < checkMaxTimer * 0.55 && checkTimer > 1.8 && Math.random() < 0.3 * dt) {
            checkBaitBack = true; checkBaitT = 0;
            if (hidden) msg('Langkahnya seakan menjauh... hati-hati, bisa jadi jebakan!', 2400);
          }
          if (checkBaitBack) {
            const awayX = checkLockerRef.x - checkLockerRef.a * 3.4, awayZ = checkLockerRef.z - checkLockerRef.b * 3.4;
            if (!solid(awayX, awayZ) && Math.hypot(awayX - en.position.x, awayZ - en.position.z) > 0.4) { enSpd = 1.6; targetX = awayX; targetZ = awayZ; }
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
            checkLockerRef.suspicion = 0.4; lockerCheckCD = 18; checkLockerRef = null; aiState = 'patrol';
            en.upper.rotation.x = 0.42; en.jaw.scale.y = 1; pickPatrolGoal();
            if (hidden) msg('Dia pergi menjauh dari loker...', 2400);
          }
        }
      } else {
        en.upper.rotation.x = 0.42; en.jaw.scale.y = 1;
        if (aiState === 'chase') {
          if (dashS) {
            dashT -= dt;
            if (dashS === 1 && dashT <= 0) { dashS = 2; dashT = 1.0; screech(0.45); }
            else if (dashS === 2 && dashT <= 0) { dashS = 3; dashT = 1.45; }
            else if (dashS === 3 && dashT <= 0) dashS = 0;
          } else {
            lt -= dt;
            if (lt <= 0 && seesLocalPlayer && dd < 10.5) {
              dashS = 1; dashT = 0.78; lt = (5.5 * cfg.evRate) + Math.random() * 4;
              growl(true); shake = 0.85; speak(['Kena kamu...', 'Jangan lari!', 'Kemarilah...'][Math.random() * 3 | 0]);
            }
          }
        } else dashS = 0;

        if (aiPauseT > 0) { aiPauseT -= dt; enSpd = 0; }
        else {
          const baseWalk = aiState === 'chase' ? cfg.chase + got * 0.25 : aiState === 'investigate' ? cfg.speed + 0.35 + got * 0.16 : cfg.speed + got * 0.14;
          enSpd = dashS === 2 ? cfg.lunge : dashS ? 0 : baseWalk;

          const ex = Math.floor(en.position.x / S), ey = Math.floor(en.position.z / S);
          if (aiDist && aiDist[ey]?.[ex] === 0 && aiState !== 'chase') {
            aiPauseT = aiState === 'investigate' ? 2.4 : 1.1; aiState = 'patrol'; pickPatrolGoal();
          } else {
            let best = [ex, ey], bd = aiDist?.[ey]?.[ex] ?? 999;
            for (const [a, b] of dirs) { const nx = ex + a, ny = ey + b; if (aiDist?.[ny]?.[nx] >= 0 && aiDist[ny][nx] < bd) { bd = aiDist[ny][nx]; best = [nx, ny]; } }
            targetX = (best[0] + 0.5) * S; targetZ = (best[1] + 0.5) * S;
            if (aiState === 'chase' && seesLocalPlayer && dd < 4.5) { targetX = P.x; targetZ = P.z; }
          }
        }
      }

      if (enSpd > 0) {
        const vx0 = targetX - en.position.x, vz0 = targetZ - en.position.z, vl = Math.hypot(vx0, vz0) || 1, stepDist = enSpd * dt;
        en.position.x += (vx0 / vl) * Math.min(stepDist, vl);
        en.position.z += (vz0 / vl) * Math.min(stepDist, vl);
        if (aiState !== 'check_locker' || Math.hypot(targetX - en.position.x, targetZ - en.position.z) > 0.3) {
          const desiredYaw = aiState === 'chase' && seesLocalPlayer ? Math.atan2(P.x - en.position.x, P.z - en.position.z) : Math.atan2(vx0, vz0);
          en.rotation.y += wrapAngle(desiredYaw - en.rotation.y) * Math.min(1, dt * 8);
        }
      }
    } else enSpd = aiState === 'chase' ? 2.0 : 1.3;

    const ps1t = Math.floor(tm * 14) / 14;
    const walkPhase = ps1t * (dashS === 2 ? 18 : enSpd > 0.1 ? 8.5 : 2);
    const legAmp = enSpd > 0.1 ? 0.58 : 0.04;
    en.legL.rotation.x = Math.sin(walkPhase) * legAmp;
    en.legL.knee.rotation.x = Math.max(0, -Math.sin(walkPhase) * 0.7);
    en.legR.rotation.x = -Math.sin(walkPhase) * legAmp * 0.82;
    en.legR.knee.rotation.x = Math.max(0, Math.sin(walkPhase) * 0.65);

    const armReach = aiState === 'chase' || dashS === 2 ? -1.25 : aiState === 'check_locker' ? -0.95 + Math.sin(ps1t * 14) * 0.38 : -0.22;
    en.armL.rotation.x = armReach + Math.cos(walkPhase) * 0.25; en.armL.elbow.rotation.x = -0.35 - Math.abs(Math.sin(walkPhase)) * 0.25;
    en.armR.rotation.x = armReach - Math.cos(walkPhase) * 0.25; en.armR.elbow.rotation.x = -0.35 - Math.abs(Math.cos(walkPhase)) * 0.25;

    headTwitch -= dt;
    if (headTwitch <= 0) {
      headTwitch = 0.5 + Math.random() * 2.0;
      en.head.rotation.y = (Math.random() < 0.18 && aiState === 'chase') ? (Math.random() < 0.5 ? 1.5 : -1.5) : (Math.random() - 0.5) * 0.55;
    }
    en.scale.y = 1 + near * 0.15 * Math.random();
    en.rotation.z = dashS === 1 ? Math.sin(ps1t * 70) * 0.1 : Math.sin(ps1t * 4) * 0.04;
    en.head.rotation.z = Math.sin(ps1t * 2.4) * 0.24 + (dashS === 1 ? Math.sin(ps1t * 80) * 0.55 : 0);

    mannequins.forEach(m => {
      const dm0 = Math.hypot(P.x - m.mesh.position.x, P.z - m.mesh.position.z);
      if (dm0 > 11 || dm0 < 1.9 || hidden) return;
      const dirToM = Math.atan2(m.mesh.position.x - P.x, m.mesh.position.z - P.z);
      const lookingAtM = Math.abs(wrapAngle(dirToM - (yaw + Math.PI))) < 0.95 && hasLOS(P.x, P.z, m.mesh.position.x, m.mesh.position.z);
      if (!lookingAtM && hasLOS(m.mesh.position.x, m.mesh.position.z, P.x, P.z)) {
        const vx1 = P.x - m.mesh.position.x, vz1 = P.z - m.mesh.position.z, vl1 = Math.hypot(vx1, vz1) || 1;
        const nx = m.mesh.position.x + (vx1 / vl1) * cfg.manSpd * dt, nz = m.mesh.position.z + (vz1 / vl1) * cfg.manSpd * dt;
        if (!solid(nx, nz)) {
          m.mesh.position.set(nx, 0, nz); m.mesh.rotation.y = Math.atan2(vx1, vz1);
          m.lastStepT -= dt; if (m.lastStepT <= 0) { m.lastStepT = 0.65; scrape(false); }
        }
      }
    });

    if (crawlState.active) {
      crawlState.t -= dt; crawler.position.x += crawlState.vx * dt; crawler.position.z += crawlState.vz * dt;
      crawler.armL.rotation.x = -1.2 + Math.sin(ps1t * 22) * 0.6; crawler.armR.rotation.x = -1.2 - Math.sin(ps1t * 22) * 0.6;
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

    /* Physical collision/catch check (NEVER kills inside locker) */
    if (!hidden && !downed && dd < 0.78 && los) {
      if (isMultiplayer) {
        const anyAlive = Array.from(remotePlayers.values()).some(r => r.alive && !r.downed);
        if (anyAlive) { downed = true; bleedTimer = 25; scare(0.75); msg('KAMU TERLUKA! Rekan tim bisa menolongmu dengan [E]!', 4000); }
        else { end(false); return; }
      } else { end(false); return; }
    }

    hb -= dt;
    if ((near > 0.12 || dread > 0.45) && hb <= 0) { const intensity = Math.max(near, dread * 0.8); beat(0.4 + intensity * 0.55); hb = 1.25 - intensity * 0.72; }

    const flick = blackT > 0 || (Math.random() < near * 0.24 + (dashS === 1 ? 0.55 : 0));
    if (nvOn && battery > 0) {
      ambLight.color.setHex(0x285630); playerAura.color.setHex(0x88ff9c);
      playerAura.distance = 13.5; playerAura.intensity = blackT > 0 ? 0.65 : (flick ? 1.15 : 1.65); flashLight.intensity = 0;
    } else {
      ambLight.color.setHex(0x090a09); playerAura.color.setHex(0xd9d4c5);
      playerAura.distance = 4.0; playerAura.intensity = blackT > 0 ? 0.05 : (flick ? 0.12 : 0.24);
      if (!flashOn || battery <= 0 || blackT > 0) flashLight.intensity = 0;
      else if (battery < 0.2 && Math.random() < 0.28) flashLight.intensity = 0.3;
      else flashLight.intensity = flick ? 0.45 : 2.55;
    }
    blackT = Math.max(0, blackT - dt);

    bloodLensAmt = Math.max(0, bloodLensAmt - dt * 0.14);
    $('blood-lens').style.opacity = Math.min(0.95, bloodLensAmt + (downed ? 0.55 : 0) + (got * 0.06) + (dread > 0.65 ? (dread - 0.65) * 0.8 : 0));
    $('st').style.opacity = near * 0.28 + dread * 0.18 + (shake > 0 ? 0.3 : 0);
    const chaseRed = (aiState === 'chase' || dashS === 1) ? (0.04 + Math.max(0, Math.sin(tm * 10)) * 0.07) : 0;
    const dollRed = got * 0.012;
    const fogBase = nvOn ? 0.075 : 0.04;
    scene.fog.color.setRGB(fogBase + near * 0.04 + chaseRed + dollRed, fogBase + (nvOn ? 0.05 : 0), fogBase);
    scene.background.copy(scene.fog.color);
    enEyeLight.intensity = (aiState === 'check_locker' && hidden) ? 1.1 : (aiState === 'chase' ? 0.95 : 0.45);
    bw = nvOn ? 0 : 1;
    if (dg) dg.gain.value = near * near * 0.09;
    if (rg) rg.gain.value = near * 0.18;
    if (humGain) humGain.gain.value = blackT > 0 ? 0.002 : 0.014;

    ambT -= dt; if (ambT <= 0) { ambient(); ambT = 6 + Math.random() * 9; }

    /* Dolls */
    dolls.forEach((o, i) => {
      if (!o.visible) return;
      o.position.y = 0.8 + Math.sin(ps1t * 3 + i) * 0.09;
      const dDoll = Math.hypot(P.x - o.position.x, P.z - o.position.z);
      if (dDoll < 8) o.headGrp.rotation.y = Math.atan2(P.x - o.position.x, P.z - o.position.z) - o.rotation.y;
      else o.rotation.y += dt * 1.4;
      if (!downed && dDoll < 1.35) {
        o.visible = false; got++; reachAnimT = 0.35; hud(); tone('sine', 500, 900, 0.3, 0.3); dollEvent();
        if (isMultiplayer) window.LorongNet.send({ t: 'doll', idx: i });
      }
    });

    if (irItem && irItem.visible) {
      irItem.rotation.y += dt * 1.8; irItem.position.y = 0.5 + Math.sin(ps1t * 3.5) * 0.06;
      if (!downed && Math.hypot(P.x - irItem.position.x, P.z - irItem.position.z) < 1.35) {
        irItem.visible = false; irUnlocked = true; reachAnimT = 0.35; handReloadT = 0.45;
        reloadSfx(); updateBarsUI(); msg('MODUL IR DITEMUKAN! Tekan [V] untuk Night Vision!', 3800);
        if (isMultiplayer) window.LorongNet.send({ t: 'ir' });
      }
    }

    batteries.forEach((b, i) => {
      if (!b.visible) return;
      b.rotation.y += dt * 2.1; b.position.y = 0.45 + Math.sin(ps1t * 4 + i) * 0.06;
      if (!downed && Math.hypot(P.x - b.position.x, P.z - b.position.z) < 1.3) {
        b.visible = false; battery = Math.min(1, battery + 0.5); stam = Math.min(1, stam + 0.2);
        handReloadT = 0.55; reachAnimT = 0.3; reloadSfx(); msg('Baterai dipasang (+50% daya)', 2200); updateBarsUI();
        if (isMultiplayer) window.LorongNet.send({ t: 'batt', idx: i });
      }
    });

    pills.forEach((p, i) => {
      if (!p.visible) return;
      p.rotation.y += dt * 1.8; p.position.y = 0.4 + Math.sin(ps1t * 3 + i) * 0.05;
      if (!downed && Math.hypot(P.x - p.position.x, P.z - p.position.z) < 1.3) {
        p.visible = false; dread = Math.max(0, dread - 0.65); stam = Math.min(1, stam + 0.4);
        reachAnimT = 0.35; reloadSfx(); msg('Obat Penenang diminum (kepanikan mereda & stamina pulih!)', 2400);
      }
    });

    doors.forEach(d => {
      if (d.rattleT > 0) { d.rattleT -= dt; d.pv.rotation.y = d.th + Math.sin(tm * 60) * 0.08; if (d.rattleT <= 0) d.pv.rotation.y = d.th; }
    });

    if (got >= 5 && exitLightMat) exitLightMat.color.setHex((Math.sin(tm * 6) > 0) ? 0x33ff66 : 0x1a8833);
    if (!downed && Math.hypot(P.x - exitM.position.x, P.z - exitM.position.z) < 1.85) {
      if (got >= 5) { end(true); return; }
      else msg('Pintu keluar terkunci. Kamu butuh ' + (5 - got) + ' boneka lagi.', 1800);
    }

    /* Full Context Interaction Detection across ALL map objects! */
    nearMate = null;
    if (isMultiplayer && !downed && !hidden) {
      remotePlayers.forEach(rp => { if (rp.downed && rp.alive && Math.hypot(P.x - rp.x, P.z - rp.z) < 2.0) nearMate = rp; });
    }
    nearL = hidden ? hl : null;
    if (!hidden && !nearMate) lockers.forEach(L => { if (Math.hypot(P.x - L.x, P.z - L.z) < 1.85) nearL = L; });
    nearD = null;
    if (!hidden && !nearL && !nearMate) doors.forEach(d => { if (Math.hypot(P.x - d.x, P.z - d.z) < 1.85) nearD = d; });
    nearN = null;
    if (!hidden && !nearL && !nearD && !nearMate) notes.forEach(n => { if (!n.read && Math.hypot(P.x - n.x, P.z - n.z) < 1.6) nearN = n; });
    nearSwitch = null;
    if (!hidden && !nearL && !nearD && !nearN && !nearMate) switches.forEach(s => { if (Math.hypot(P.x - s.x, P.z - s.z) < 1.7) nearSwitch = s; });
    nearPhone = null;
    if (!hidden && !nearSwitch && !nearL && !nearD && !nearN && !nearMate) phones.forEach(ph => { if (!ph.used && Math.hypot(P.x - ph.x, P.z - ph.z) < 1.7) nearPhone = ph; });
    nearBed = null;
    if (!hidden && !nearPhone && !nearSwitch && !nearL && !nearD && !nearN && !nearMate) beds.forEach(b => { if (!b.searched && Math.hypot(P.x - b.x, P.z - b.z) < 1.9) nearBed = b; });
    nearCorpse = null;
    if (!hidden && !nearBed && !nearPhone && !nearSwitch && !nearL && !nearD && !nearN && !nearMate) puddles.forEach(pd => { if (pd.corpse && !pd.inspected && Math.hypot(P.x - pd.x, P.z - pd.z) < 1.8) nearCorpse = pd; });
    nearPhys = null;
    if (!hidden && !nearCorpse && !nearBed && !nearPhone && !nearSwitch && !nearL && !nearD && !nearN && !nearMate) physProps.forEach(p => { if (Math.hypot(P.x - p.x, P.z - p.z) < 1.65) nearPhys = p; });

    const hbn = $('hb');
    const canAct = !downed && (nearMate || nearL || nearD || nearN || nearSwitch || nearPhone || nearBed || nearCorpse || nearPhys);
    hbn.style.display = canAct ? 'flex' : 'none';
    $('ch').classList.toggle('active', !!canAct);
    if (canAct) {
      const prefix = touchMode ? '' : '[E] ';
      hbn.textContent = prefix + (
        nearMate ? 'TOLONG ' + nearMate.name :
        hidden ? 'KELUAR LOKER' :
        nearL ? 'SEMBUNYI' :
        nearD ? (nearD.open ? 'TUTUP PINTU' : 'BUKA PINTU') :
        nearN ? 'BACA ARSIP' :
        nearSwitch ? (nearSwitch.lamp.userOff ? 'NYALAKAN LAMPU' : 'MATIKAN LAMPU') :
        nearPhone ? 'ANGKAT TELEPON' :
        nearBed ? 'PERIKSA RANJANG' :
        nearCorpse ? 'PERIKSA JASAD' :
        ('DORONG / PERIKSA ' + nearPhys.type)
      );
    }

    stairCD -= dt;
    if (stairCD <= 0 && !hidden && !downed) {
      for (const s of stairs) { if (s.to !== null && Math.hypot(P.x - s.x, P.z - s.z) < 0.95) { useStairs(s); break; } }
    }

    lamps.forEach(l => {
      if (l.dead || l.userOff) { l.mesh.visible = false; return; }
      l.mesh.visible = blackT <= 0 && Math.random() > 0.025 + near * 0.35;
    });

    for (let i = 0; i < dN; i++) {
      const j = i * 3;
      dp[j] += Math.sin(tm * 0.7 + i) * 0.1 * dt; dp[j + 1] -= 0.05 * dt; dp[j + 2] += Math.cos(tm * 0.5 + i * 1.3) * 0.1 * dt;
      if (dp[j + 1] < 0) dp[j + 1] += 2.9;
    }
    dm.attributes.position.needsUpdate = true;

    evT -= dt; if (evT <= 0 && !scareT) { triggerEvent(); evT = (7.5 + Math.random() * 9) * cfg.evRate; }

    if (isMultiplayer) {
      remotePlayers.forEach(rp => {
        const av = rp.avatar; if (!av) return;
        av.visible = rp.alive && !rp.hidden;
        av.position.x += (rp.x - av.position.x) * Math.min(1, dt * 14);
        av.position.z += (rp.z - av.position.z) * Math.min(1, dt * 14);
        av.position.y = rp.downed ? 0.25 : rp.crouch ? 0.45 : 0;
        av.rotation.y = rp.yaw + Math.PI; av.rotation.x = rp.downed ? -1.1 : 0;
        av.cone.visible = !!rp.flashOn && !rp.downed;
        const mPhase = ps1t * (rp.moving ? 9 : 0);
        av.legL.rotation.x = Math.sin(mPhase) * 0.5; av.legR.rotation.x = -Math.sin(mPhase) * 0.5;
        av.armL.rotation.x = -Math.sin(mPhase) * 0.35; av.tag.lookAt(cam.position);
      });
      netSyncAccum += dt;
      if (netSyncAccum >= 0.055) {
        netSyncAccum = 0;
        window.LorongNet.send({
          t: 'p', name: window.LorongNet.myName, x: P.x, z: P.z, yaw, crouch,
          flashOn: flashOn && battery > 0, nvOn, hidden: !!hidden, downed, alive: true, moving: mvg > 0
        });
      }
      if (window.LorongNet.isHost) {
        enSyncAccum += dt;
        if (enSyncAccum >= 0.06) { enSyncAccum = 0; window.LorongNet.send({ t: 'en', x: en.position.x, z: en.position.z, ry: en.rotation.y, ai: aiState, ds: dashS }); }
      }
    }
  }

  function dollEvent() {
    bloodLensAmt = Math.min(1, bloodLensAmt + 0.35);
    if (got === 1) {
      storyBanner('BAB I: Tag nama di boneka berdarah ini bertuliskan "SARI W. — PASIEN 09". Suara tawa anak kecil menggema di lorong...', 4800);
    } else if (got === 2) {
      storyBanner('BAB II: Kamu teringat catatan adikmu—ruang isolasi ini terbakar pada malam 12 Desember 1997. Seseorang menggedor dari kegelapan!', 4800);
      speak('Kembalikan bonekaku!'); bang();
      if ((!isMultiplayer || window.LorongNet.isHost) && aiState === 'patrol') { aiState = 'investigate'; setAiGoal(Math.floor(P.x / S), Math.floor(P.z / S)); }
    } else if (got === 3) {
      storyBanner('BAB III: Suara serak di lorong itu mulai memanggil namamu sendiri. Lampu bangsal padam!', 4800);
      siren(); blackout();
    } else if (got === 4) {
      storyBanner('BAB IV: Tinggal satu boneka tersisa. Dinding terasa berdarah dan napas dingin menempel di tengkukmu—JANGAN MENOLEH!', 4800);
      behindStalker();
    } else {
      storyBanner('BAB V: Kelima segel boneka hancur! Lampu hijau Pintu Keluar menyala—LARI KELUAR SEKARANG!', 5500);
      noise(1.2, 0.55);
      if (!isMultiplayer || window.LorongNet.isHost) { aiState = 'investigate'; setAiGoal(Math.floor(P.x / S), Math.floor(P.z / S)); }
    }
  }

  function draw(dt) {
    if (scareT > 0) {
      scareT -= dt; face();
      jc.style.transform = 'scale(' + (1 + (1 - Math.max(scareT, 0) / scareD) * 0.45) + ') rotate(' + (Math.random() - 0.5) * 8 + 'deg)';
      if (scareT <= 0 && state !== 'dead' && state !== 'win') jc.style.display = 'none';
    }
  }

  const q4 = v => ((v < 0 ? 0 : v > 247 ? 247 : v) + 8) & 0xF0;
  const BY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  let rngState = 1337;

  function vhs(t) {
    const w = vh.width, h = vh.height;
    const gl = (1 + near * 3 + dread * 2 + (shake > 0 ? 4 : 0)) * (prefs.calm ? 0.3 : 1);
    vx.globalAlpha = 1; vx.drawImage(cv, 0, 0);
    vx.globalAlpha = 0.28; vx.drawImage(cv, 3, 0); vx.globalAlpha = 1;

    const ty = (t / 8) % (h + 40) - 20;
    vx.drawImage(vh, 0, ty, w, 12, (Math.random() - 0.5) * 12 * gl, ty, w, 12);
    if (Math.random() < 0.04 * gl) { const y = (Math.random() * h) | 0; vx.drawImage(vh, 0, y, w, 6, (Math.random() - 0.5) * 50, y, w, 6); }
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
        if (nvOn) { const lum = (r * 0.25 + gg * 0.65 + bb * 0.1) * 1.45; r = lum * 0.28; gg = lum * 1.12; bb = lum * 0.32; }
        else if (bw) {
          const isRedHot = r > gg + 36 && r > bb + 36;
          const isLaserCyan = lidarLife > 0 && bb > r + 28 && gg > r + 20;
          if (!isRedHot && !isLaserCyan) {
            r = gg = bb = (r * 0.3 + gg * 0.59 + bb * 0.11 - 90) * 1.55 + 90;
          }
        }
        d[i] = q4(r + n + (yOdd ? 6 : 0)); d[i + 1] = q4(gg + n); d[i + 2] = q4(bb + n - (yOdd ? 6 : 0));
      }
    }
    vx.putImageData(im, 0, 0);

    if (state === 'play' || state === 'cutscene') {
      vx.font = '10px monospace'; vx.fillStyle = nvOn ? '#9dffab' : '#e8e8e8';
      vx.fillText('PLAY ▶  DEC 12 1997  03:' + String(14 + ((tm / 60) | 0)).padStart(2, '0'), 5, h - 6);
    }
  }

  let last = 0, fa = 0, fn = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    const rd = last ? (t - last) / 1000 : 0.016;
    fa += rd; fn++;
    if (fa > 2) { if (fn > 25 && fn / fa < 24 && qh > 104) { qh = Math.round(qh * 0.84); resize(); } fa = fn = 0; }
    const dt = Math.min(rd, 0.05); last = t;
    if (state === 'play' && !noteOpen) upd(dt);
    else if (state === 'cutscene') updCutscene(dt);
    else if (state === 'menu') {
      const mt = t * 0.001;
      cam.position.set(1.5 * S + Math.sin(mt * 0.35) * 0.14, 1.55 + Math.sin(mt * 1.3) * 0.018, 1.5 * S + Math.cos(mt * 0.25) * 0.14);
      cam.rotation.set(0.02 * Math.sin(mt * 0.5), menuCamYaw + Math.sin(mt * 0.18) * 0.12, 0);
      flashRig.position.copy(cam.position); flashRig.rotation.copy(cam.rotation);
      flashLight.intensity = Math.random() < 0.06 ? 0.2 : 2.2;
      handRig.position.set(0.24, -0.26 + Math.sin(mt * 1.5) * 0.008, -0.35);
      if (menuGhost) {
        gh.position.set(menuGhost.x, 0, menuGhost.z);
        gh.rotation.set(0, Math.atan2(cam.position.x - menuGhost.x, cam.position.z - menuGhost.z), 0);
        gh.head.rotation.z = Math.sin(mt * 2.1) * 0.22 + (Math.random() < 0.04 ? 0.85 : 0);
        gh.visible = Math.random() > 0.05;
      }
      lamps.forEach(l => { l.mesh.visible = !l.dead && Math.random() > 0.04; });
    }
    draw(dt); ren.render(scene, cam); vhs(t);
  }

  /* Pointer-Lock-Free PC Camera */
  function applyLook(mx, my, base) {
    const k = base * prefs.sens;
    yaw -= mx * k;
    const inv = prefs.invertY ? -1 : 1;
    pitch = Math.max(-1.42, Math.min(1.42, pitch - my * k * inv));
  }

  addEventListener('mousemove', e => {
    if (state !== 'play' || noteOpen || touchMode || mouseUnlocked) return;
    if (!hasMousePos) { lastMouseX = e.clientX; lastMouseY = e.clientY; hasMousePos = true; return; }
    let mx = e.clientX - lastMouseX, my = e.clientY - lastMouseY;
    lastMouseX = e.clientX; lastMouseY = e.clientY;
    mx = Math.max(-90, Math.min(90, mx)); my = Math.max(-90, Math.min(90, my));
    applyLook(mx, my, 0.0048);
  });

  vh.addEventListener('mousedown', e => {
    if (state !== 'play' || noteOpen || touchMode) return;
    if (e.button === 2) { e.preventDefault(); toggleFlashlight(); return; }
    if (e.button === 1) { e.preventDefault(); triggerLidarScan(); return; }
    if (e.button === 0 && mouseUnlocked) { mouseUnlocked = false; lastMouseX = e.clientX; lastMouseY = e.clientY; hasMousePos = true; syncMouseModeUI(); }
  });

  vh.addEventListener('contextmenu', e => { if (state === 'play') e.preventDefault(); });
  addEventListener('blur', () => { keys = {}; sprint = 0; holdingBreath = false; hasMousePos = false; });

  /* Touch Controls */
  let jid = null, lid = null, jo = [0, 0], lp = [0, 0];
  const jb = $('jb'), jk = $('jk');
  function pos(el, x, y, s) { el.style.display = 'block'; el.style.left = (x - s / 2) + 'px'; el.style.top = (y - s / 2) + 'px'; }

  addEventListener('touchstart', e => {
    if (!touchMode) { touchMode = true; document.body.classList.add('touch-ui'); syncMouseModeUI(); }
    if (state !== 'play' || noteOpen) return;
    if (e.target.closest('button, #touch-right, #mbtn')) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.5) {
        if (jid === null) { jid = t.identifier; jo = [t.clientX, t.clientY]; pos(jb, jo[0], jo[1], 104); pos(jk, jo[0], jo[1], 44); }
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
        jv = [dx / l * k / 52, dy / l * k / 52]; pos(jk, jo[0] + dx / l * k, jo[1] + dy / l * k, 44);
      } else if (t.identifier === lid) {
        const mx = t.clientX - lp[0], my = t.clientY - lp[1]; lp = [t.clientX, t.clientY]; applyLook(mx, my, 0.0085);
      }
    }
  }, { passive: false });

  function touchEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === jid) { jid = null; jv = [0, 0]; jb.style.display = jk.style.display = 'none'; }
      if (t.identifier === lid) lid = null;
    }
  }
  addEventListener('touchend', touchEnd); addEventListener('touchcancel', touchEnd);

  /* UI Button Wiring */
  function cycleSens(stepDir = 1) {
    if (stepDir > 0) prefs.sens = prefs.sens < 0.9 ? 1.0 : prefs.sens < 1.5 ? 1.6 : prefs.sens < 2.1 ? 2.2 : 0.6;
    else prefs.sens = Math.max(0.3, Math.min(3.0, prefs.sens * 0.8));
    savePrefs(); refreshMenuStats(); msg('Sensitivitas ' + prefs.sens.toFixed(1) + 'x', 1200);
  }
  function toggleMode() { prefs.calm ^= 1; savePrefs(); refreshMenuStats(); }
  function toggleAudio() { ensureAudio(); prefs.muted = !prefs.muted; savePrefs(); updateMuteUI(); }
  function toggleFullscreen() {
    try { if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); else document.exitFullscreen().catch(() => {}); } catch {}
  }

  [$('hb'), $('touch-right'), $('mbtn')].forEach(el => {
    el.addEventListener('mousedown', e => e.stopPropagation());
    el.addEventListener('pointerdown', e => e.stopPropagation());
    el.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
  });

  $('mbtn').addEventListener('click', toggleMouseUnlock);
  $('ov-mode').addEventListener('click', toggleMode);
  $('ov-sens').addEventListener('click', () => cycleSens(1));
  $('ov-aud').addEventListener('click', toggleAudio);
  $('ov-fs').addEventListener('click', toggleFullscreen);
  $('diff-btn').addEventListener('click', () => {
    const idx = DIFF_ORDER.indexOf(prefs.diff);
    prefs.diff = DIFF_ORDER[(idx + 1) % DIFF_ORDER.length];
    savePrefs(); refreshMenuStats();
  });
  document.querySelectorAll('.diff-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      ensureAudio(); clickSfx();
      prefs.diff = btn.dataset.diff;
      savePrefs(); refreshMenuStats();
    });
  });
  $('inv-btn').addEventListener('click', () => { prefs.invertY = !prefs.invertY; savePrefs(); refreshMenuStats(); });

  $('go').addEventListener('click', () => (state === 'pause' ? resume() : startSolo()));
  $('restart-btn').addEventListener('click', startSolo);
  $('note-close').addEventListener('click', closeNoteModal);

  $('mp-open-btn').addEventListener('click', () => showMenuPanel('mp'));
  $('set-open-btn').addEventListener('click', () => showMenuPanel('set'));
  $('help-open-btn').addEventListener('click', () => showMenuPanel('help'));
  $('mp-back-btn').addEventListener('click', () => showMenuPanel('main'));
  $('set-back-btn').addEventListener('click', () => showMenuPanel('main'));
  $('help-back-btn').addEventListener('click', () => showMenuPanel('main'));

  const renderRoster = list => { $('mp-players-list').innerHTML = list.map(p => `• ${p.name}${p.isHost ? ' [HOST]' : ''}`).join('<br>'); };
  $('mp-host-btn').addEventListener('click', () => {
    const code = window.LorongNet.host($('mp-name').value, s => { $('mp-status').textContent = s; }, renderRoster, onNetPacket);
    $('mp-room-box').style.display = 'block'; $('mp-room-code').textContent = code;
    $('mp-start-btn').style.display = 'inline-block'; $('mp-leave-btn').style.display = 'inline-block';
  });
  $('mp-copy-btn').addEventListener('click', () => {
    const code = $('mp-room-code').textContent;
    if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
    $('mp-status').textContent = 'Kode ' + code + ' disalin!';
  });
  $('mp-join-btn').addEventListener('click', () => {
    window.LorongNet.join($('mp-join-code').value, $('mp-name').value, s => { $('mp-status').textContent = s; }, renderRoster, onNetPacket);
    $('mp-leave-btn').style.display = 'inline-block'; $('mp-start-btn').style.display = 'none';
  });
  $('mp-leave-btn').addEventListener('click', () => {
    window.LorongNet.leave(); $('mp-room-box').style.display = 'none'; $('mp-start-btn').style.display = 'none'; $('mp-leave-btn').style.display = 'none';
  });
  $('mp-start-btn').addEventListener('click', () => {
    if (!window.LorongNet.isHost) return;
    isMultiplayer = true; const seed = (Math.random() * 1e9) | 0;
    const roster = Array.from(window.LorongNet.players.values()); clearRemotePlayers();
    roster.forEach(p => {
      if (p.id !== window.LorongNet.myId) {
        const av = mkTeammate(p.name); scene.add(av);
        remotePlayers.set(p.id, { id: p.id, name: p.name, avatar: av, x: 4.5, z: 4.5, yaw: Math.PI * 1.5, crouch: false, flashOn: true, nvOn: false, hidden: 0, downed: false, alive: true, moving: false });
      }
    });
    window.LorongNet.send({ t: 'start', seed, diff: prefs.diff, roster }); beginMatch(seed);
  });

  $('hb').addEventListener('click', interact);
  $('hb').addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); interact(); }, { passive: false });
  $('flbtn').addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); toggleFlashlight(); }, { passive: false });
  $('flbtn').addEventListener('click', toggleFlashlight);
  $('irbtn').addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); toggleNightVision(); }, { passive: false });
  $('irbtn').addEventListener('click', toggleNightVision);
  $('lidarbtn').addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); triggerLidarScan(); }, { passive: false });
  $('lidarbtn').addEventListener('click', triggerLidarScan);
  $('evpbtn').addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); pulseEVP(); }, { passive: false });
  $('evpbtn').addEventListener('click', pulseEVP);
  $('crbtn').addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); toggleCrouch(); }, { passive: false });
  $('crbtn').addEventListener('click', toggleCrouch);

  const bbtn = $('breathbtn');
  bbtn.addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); holdingBreath = true; }, { passive: false });
  ['touchend', 'touchcancel'].forEach(n => bbtn.addEventListener(n, e => { e.stopPropagation(); holdingBreath = false; }));

  const spb = $('sp');
  spb.addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); sprint = 1; spb.style.background = 'rgba(122,21,21,.75)'; }, { passive: false });
  ['touchend', 'touchcancel'].forEach(n => spb.addEventListener(n, e => { e.stopPropagation(); sprint = 0; spb.style.background = ''; }));

  addEventListener('keydown', e => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
    keys[e.code] = 1;
    if (e.repeat) return;

    if (e.key === 'Alt' || e.code === 'AltLeft' || e.code === 'AltRight') {
      if (state === 'play' && !noteOpen) { e.preventDefault(); toggleMouseUnlock(); }
      return;
    }
    if (noteOpen) { if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Escape') { e.preventDefault(); closeNoteModal(); } return; }
    if (e.code === 'Space' && state === 'play' && hidden) e.preventDefault();

    if (e.code === 'KeyE') interact();
    else if (e.code === 'KeyQ') toggleFlashlight();
    else if (e.code === 'KeyV') toggleNightVision();
    else if (e.code === 'KeyX') triggerLidarScan();
    else if (e.code === 'KeyR') pulseEVP();
    else if (e.code === 'KeyZ' || e.code === 'ControlLeft' || e.code === 'ControlRight') toggleCrouch();
    else if (e.code === 'KeyC') toggleMode();
    else if (e.code === 'KeyM') toggleAudio();
    else if (e.code === 'KeyF') toggleFullscreen();
    else if ((e.code === 'KeyP' || e.code === 'Escape') && state === 'play') pause();
    else if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
      prefs.sens = Math.max(0.3, Math.min(3.0, prefs.sens * (e.code === 'BracketRight' ? 1.25 : 0.8)));
      savePrefs(); refreshMenuStats(); msg('Sensitivitas ' + prefs.sens.toFixed(1) + 'x', 1200);
    } else if (isMultiplayer && state === 'play' && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
      const callouts = { Digit1: 'Sini!', Digit2: 'AWAS! Dia dekat!', Digit3: 'LARI!', Digit4: 'TOLONG!' };
      const txt = callouts[e.code];
      addRadioLog(window.LorongNet.myName, txt); window.LorongNet.send({ t: 'radio', name: window.LorongNet.myName, txt });
    }
  });

  addEventListener('keyup', e => {
    keys[e.code] = 0;
    if (e.key === 'Alt' || e.code === 'AltLeft' || e.code === 'AltRight') { if (state === 'play') e.preventDefault(); }
  });

  build(1997);
  refreshMenuStats();
  requestAnimationFrame(loop);
})();
