import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioFX } from './audio.js';
import { SHOP_ITEMS, TEAMS } from './games.js';

// Reusable scratch math helpers (Zero-GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _dummyObj = new THREE.Object3D();

export function detectSoftwareWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createSoccerBallTexture(primary = '#ffffff', secondary = '#111827') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = secondary;
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 3;

  const drawPentagon = (cx, cy, r) => {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 6; col++) {
      const offsetX = row % 2 === 0 ? 42 : 0;
      drawPentagon(col * 86 + offsetX, row * 85 + 42, 22);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPitchTexture(env, stadiumItem) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');

  let colorA = stadiumItem?.turfA || '#1d7a3e';
  let colorB = stadiumItem?.turfB || '#166534';
  let lineColor = 'rgba(255, 255, 255, 0.92)';

  if (env === 'beach') {
    colorA = '#eab308';
    colorB = '#d9a106';
    lineColor = 'rgba(255, 255, 255, 0.78)';
  } else if (env === 'street') {
    colorA = '#1e293b';
    colorB = '#273549';
    lineColor = '#4ade80';
  } else if (env === 'indoor') {
    colorA = '#0f766e';
    colorB = '#115e59';
    lineColor = '#f8fafc';
  } else if (env === 'meadow') {
    colorA = '#22c55e';
    colorB = '#16a34a';
  } else if (env === 'magic') {
    colorA = '#1e1b4b';
    colorB = '#312e81';
    lineColor = '#38bdf8';
  } else if (env === 'rainbow') {
    colorA = '#22c55e';
    colorB = '#15803d';
    lineColor = '#fef08a';
  }

  // Alternating pitch grass stripes
  const stripeCount = 12;
  const stripeH = canvas.height / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(0, i * stripeH, canvas.width, stripeH + 1);
  }

  // Subtle turf grain noise
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 1800; i++) {
    ctx.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
  }

  // Field markings
  const pad = 42;
  const fw = canvas.width - pad * 2;
  const fh = canvas.height - pad * 2;
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 6;

  // Outer touchline & goal lines
  ctx.strokeRect(pad, pad, fw, fh);

  // Halfway line & center circle
  ctx.beginPath();
  ctx.moveTo(pad, canvas.height / 2);
  ctx.lineTo(canvas.width - pad, canvas.height / 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 105, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = lineColor;
  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 9, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes (Top & Bottom)
  const boxW = 460;
  const boxH = 165;
  const smallW = 230;
  const smallH = 68;

  ctx.strokeRect((canvas.width - boxW) / 2, pad, boxW, boxH);
  ctx.strokeRect((canvas.width - smallW) / 2, pad, smallW, smallH);
  ctx.beginPath();
  ctx.arc(canvas.width / 2, pad + 115, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeRect((canvas.width - boxW) / 2, canvas.height - pad - boxH, boxW, boxH);
  ctx.strokeRect((canvas.width - smallW) / 2, canvas.height - pad - smallH, smallW, smallH);
  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height - pad - 115, 7, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNetTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class FootballGameEngine {
  constructor(container, gameConfig, options, controls, callbacks) {
    this.container = container;
    this.game = gameConfig;
    this.options = options; // { teamId, difficulty, equipped, graphicsQuality }
    this.controls = controls;
    this.callbacks = callbacks;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.disposables = [];
    this.frameId = 0;
    this.running = false;
    this.paused = false;
    this.ended = false;
    this.clock = new THREE.Clock();

    // Pitch dimensions (world units ~ meters scaled)
    this.pitchW = gameConfig.ageGroup === '3-5' ? 28 : 34;
    this.pitchL = gameConfig.ageGroup === '3-5' ? 42 : 52;
    this.goalW = gameConfig.ageGroup === '3-5' ? 7.8 : 6.4;
    this.goalH = gameConfig.ageGroup === '3-5' ? 3.0 : 2.55;
    this.goalDepth = 2.2;

    // Match state
    this.stage = 1;
    this.maxStages = gameConfig.stages || 1;
    this.homeScore = 0;
    this.awayScore = 0;
    this.points = 0;
    this.roundsPlayed = 0;
    this.maxRounds = gameConfig.rounds || 5;
    this.collectiblesFound = 0;
    this.timeLeft = gameConfig.duration || 90;
    this.tactic = 'balanced'; // attack | balanced | defense
    this.cameraMode = 0; // 0 broadcast, 1 behind, 2 dynamic, 3 tactical
    this.goalResetTimer = 0;
    this.celebrationTimer = 0;
    this.roundState = 'ready'; // ready | shot_in_flight | reset_wait
    this.roundTimer = 0;

    // Entities
    this.ball = null;
    this.ballShadow = null;
    this.ballPos = new THREE.Vector3(0, 0.3, 0);
    this.ballVel = new THREE.Vector3(0, 0, 0);
    this.ballSpin = new THREE.Vector3(0, 0, 0);
    this.ballRadius = 0.28 * (gameConfig.ballScale || 1);

    this.players = []; // { mesh, parts, x, z, vx, vz, team, role, isKeeper, diveTimer, diveDir, kickTimer, animPhase }
    this.activePlayer = null;
    this.keeperHome = null;
    this.keeperAway = null;
    this.obstacles = [];
    this.collectibles = [];
    this.colorTargets = [];
    this.activeColorIndex = 0;
    this.crowdMesh = null;
    this.crowdBaseData = [];
    this.trailParticles = [];
    this.confettiParticles = [];

    this._onResize = this.handleResize.bind(this);
    this._onContextLost = (e) => {
      e.preventDefault();
      this.paused = true;
    };
  }

  track(resource) {
    if (resource) this.disposables.push(resource);
    return resource;
  }

  init() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 220);
    this.camera.position.set(0, 14, 26);

    const lowQuality = this.options.graphicsQuality === 'low';
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !lowQuality,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl || lowQuality ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !lowQuality;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost', this._onContextLost);

    // Mandatory studio environment reflection map
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.track(
      pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture
    );
    pmremGenerator.dispose();

    this.buildLightingAndSky();
    this.buildPitchAndStadium();
    this.buildBall();
    this.setupModeEntities();
    this.buildParticlePools();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this._onResize);
    this.resetRoundOrMatchPositions();
    this.renderer.render(this.scene, this.camera);
  }

  buildLightingAndSky() {
    const env = this.game.env;
    const isNight = env === 'championship' || env === 'street' || env === 'magic';

    const skyColor = isNight
      ? env === 'magic'
        ? 0x13112b
        : 0x09111a
      : env === 'indoor'
      ? 0x111827
      : 0x7dd3fc;

    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(skyColor, isNight ? 0.008 : 0.0055);

    const hemi = new THREE.HemisphereLight(
      isNight ? 0x60a5fa : 0xe0f2fe,
      isNight ? 0x0f172a : 0x166534,
      isNight ? 0.65 : 0.9
    );
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(isNight ? 0xf8fafc : 0xfffbeb, isNight ? 1.7 : 1.45);
    keyLight.position.set(22, 34, 18);
    if (this.renderer.shadowMap.enabled) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      const d = 34;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 90;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    rimLight.position.set(-20, 16, -24);
    this.scene.add(rimLight);
  }

  buildPitchAndStadium() {
    const env = this.game.env;
    const stadiumShop = SHOP_ITEMS.find((i) => i.id === this.options.equipped.stadium);
    const pitchTex = this.track(createPitchTexture(env, stadiumShop));
    pitchTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    // Extended surrounding ground so arena never floats in void
    const outerColor =
      env === 'beach'
        ? 0xd97706
        : env === 'street'
        ? 0x0f172a
        : env === 'magic'
        ? 0x1e1b4b
        : 0x0d3b20;
    const outerGround = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(240, 240)),
      this.track(new THREE.MeshStandardMaterial({ color: outerColor, roughness: 0.95 }))
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.04;
    outerGround.receiveShadow = true;
    this.scene.add(outerGround);

    // Main pitch turf
    const pitchMat = this.track(
      new THREE.MeshStandardMaterial({
        map: pitchTex,
        roughness: 0.85,
        metalness: 0.02
      })
    );
    const pitch = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(this.pitchW, this.pitchL)),
      pitchMat
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0;
    pitch.receiveShadow = true;
    this.scene.add(pitch);

    // Goals (North at -pitchL/2, South at +pitchL/2)
    this.createGoal(-this.pitchL / 2, 0);
    this.createGoal(this.pitchL / 2, Math.PI);

    // Environment-specific stadium architecture
    if (env === 'stadium' || env === 'championship' || env === 'academy') {
      this.buildGrandstandsAndCrowd(env);
    } else if (env === 'street' || env === 'indoor') {
      this.buildCageWalls(env);
    } else if (env === 'meadow' || env === 'rainbow' || env === 'magic' || env === 'beach') {
      this.buildOutdoorScenery(env);
    }
  }

  createGoal(zPos, rotY) {
    const group = new THREE.Group();
    const postMat = this.track(
      new THREE.MeshStandardMaterial({
        color: this.game.env === 'rainbow' ? 0xfbbf24 : 0xf8fafc,
        metalness: 0.72,
        roughness: 0.25
      })
    );
    const netTex = this.track(createNetTexture());
    const netMat = this.track(
      new THREE.MeshStandardMaterial({
        map: netTex,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        roughness: 0.8,
        depthWrite: false
      })
    );

    const hw = this.goalW / 2;
    const h = this.goalH;
    const d = this.goalDepth;
    const postGeo = this.track(new THREE.CylinderGeometry(0.11, 0.11, h, 14));
    const crossGeo = this.track(new THREE.CylinderGeometry(0.11, 0.11, this.goalW + 0.22, 14));
    const supportGeo = this.track(new THREE.CylinderGeometry(0.06, 0.06, d, 10));

    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(-hw, h / 2, 0);
    leftPost.castShadow = true;

    const rightPost = new THREE.Mesh(postGeo, postMat);
    rightPost.position.set(hw, h / 2, 0);
    rightPost.castShadow = true;

    const crossbar = new THREE.Mesh(crossGeo, postMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, h, 0);
    crossbar.castShadow = true;

    // Back stanchions
    const backLeft = new THREE.Mesh(supportGeo, postMat);
    backLeft.rotation.x = Math.PI / 2;
    backLeft.position.set(-hw, h, -d / 2);

    const backRight = new THREE.Mesh(supportGeo, postMat);
    backRight.rotation.x = Math.PI / 2;
    backRight.position.set(hw, h, -d / 2);

    const backBar = new THREE.Mesh(crossGeo, postMat);
    backBar.rotation.z = Math.PI / 2;
    backBar.position.set(0, 0.08, -d);

    // Nets (back, top, left, right)
    const backNet = new THREE.Mesh(this.track(new THREE.PlaneGeometry(this.goalW, h)), netMat);
    backNet.position.set(0, h / 2, -d);

    const topNet = new THREE.Mesh(this.track(new THREE.PlaneGeometry(this.goalW, d)), netMat);
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(0, h, -d / 2);

    const sideNetGeo = this.track(new THREE.PlaneGeometry(d, h));
    const leftNet = new THREE.Mesh(sideNetGeo, netMat);
    leftNet.rotation.y = Math.PI / 2;
    leftNet.position.set(-hw, h / 2, -d / 2);

    const rightNet = new THREE.Mesh(sideNetGeo, netMat);
    rightNet.rotation.y = Math.PI / 2;
    rightNet.position.set(hw, h / 2, -d / 2);

    group.add(leftPost, rightPost, crossbar, backLeft, backRight, backBar, backNet, topNet, leftNet, rightNet);
    group.position.set(0, 0, zPos);
    group.rotation.y = rotY;
    this.scene.add(group);
  }

  buildGrandstandsAndCrowd(env) {
    const standMat = this.track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }));
    const boardMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4, emissive: 0x064e3b, emissiveIntensity: 0.3 })
    );

    const hw = this.pitchW / 2 + 4.5;
    const hl = this.pitchL / 2 + 5.5;

    // 4-sided stadium stands
    const sideStandGeo = this.track(new THREE.BoxGeometry(6, 5.5, this.pitchL + 8));
    const leftStand = new THREE.Mesh(sideStandGeo, standMat);
    leftStand.position.set(-hw - 3, 2.75, 0);
    const rightStand = new THREE.Mesh(sideStandGeo, standMat);
    rightStand.position.set(hw + 3, 2.75, 0);

    const endStandGeo = this.track(new THREE.BoxGeometry(this.pitchW + 10, 5.5, 6));
    const northStand = new THREE.Mesh(endStandGeo, standMat);
    northStand.position.set(0, 2.75, -hl - 3);
    const southStand = new THREE.Mesh(endStandGeo, standMat);
    southStand.position.set(0, 2.75, hl + 3);
    this.scene.add(leftStand, rightStand, northStand, southStand);

    // Perimeter LED boards
    const boardGeo = this.track(new THREE.BoxGeometry(0.4, 1.0, this.pitchL + 2));
    const bLeft = new THREE.Mesh(boardGeo, boardMat);
    bLeft.position.set(-hw + 1.8, 0.5, 0);
    const bRight = new THREE.Mesh(boardGeo, boardMat);
    bRight.position.set(hw - 1.8, 0.5, 0);
    this.scene.add(bLeft, bRight);

    // Floodlight towers
    const pylonMat = this.track(new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.3 }));
    const lampMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 1.6 })
    );
    const corners = [
      [-hw - 3, -hl - 2],
      [hw + 3, -hl - 2],
      [-hw - 3, hl + 2],
      [hw + 3, hl + 2]
    ];
    corners.forEach(([cx, cz]) => {
      const pole = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.35, 0.5, 19, 10)), pylonMat);
      pole.position.set(cx, 9.5, cz);
      const head = new THREE.Mesh(this.track(new THREE.BoxGeometry(3.2, 1.4, 0.9)), lampMat);
      head.position.set(cx, 19.2, cz);
      head.lookAt(0, 0, 0);
      this.scene.add(pole, head);
    });

    // Animated InstancedMesh Crowd (220 spectators)
    const count = env === 'championship' ? 260 : 180;
    const specGeo = this.track(new THREE.BoxGeometry(0.65, 1.25, 0.65));
    const specMat = this.track(new THREE.MeshStandardMaterial({ roughness: 0.7 }));
    this.crowdMesh = new THREE.InstancedMesh(specGeo, specMat, count);
    this.crowdMesh.frustumCulled = false;

    const palette = [0x22c55e, 0x38bdf8, 0xf8fafc, 0xf59e0b, 0xef4444];
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      let sx, sy, sz;
      if (i % 3 === 0) {
        sx = (Math.random() - 0.5) * this.pitchW;
        sz = -hl - 1.5 - Math.random() * 3.5;
      } else if (i % 3 === 1) {
        sx = -hw - 1.5 - Math.random() * 3.5;
        sz = (Math.random() - 0.5) * this.pitchL;
      } else {
        sx = hw + 1.5 + Math.random() * 3.5;
        sz = (Math.random() - 0.5) * this.pitchL;
      }
      sy = 6.1 + Math.random() * 0.4;
      const phase = Math.random() * Math.PI * 2;
      this.crowdBaseData.push({ x: sx, y: sy, z: sz, phase });

      _dummyObj.position.set(sx, sy, sz);
      _dummyObj.scale.setScalar(0.85 + Math.random() * 0.3);
      _dummyObj.updateMatrix();
      this.crowdMesh.setMatrixAt(i, _dummyObj.matrix);
      color.setHex(palette[i % palette.length]);
      this.crowdMesh.setColorAt(i, color);
    }
    this.crowdMesh.instanceMatrix.needsUpdate = true;
    if (this.crowdMesh.instanceColor) this.crowdMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.crowdMesh);
  }

  buildCageWalls(env) {
    const wallMat = this.track(
      new THREE.MeshStandardMaterial({
        color: env === 'street' ? 0x334155 : 0x1e293b,
        metalness: 0.5,
        roughness: 0.45,
        transparent: true,
        opacity: 0.58
      })
    );
    const hw = this.pitchW / 2 + 0.5;
    const hl = this.pitchL / 2 + 0.5;
    const wallH = 2.2;

    const leftWall = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.4, wallH, this.pitchL + 1)), wallMat);
    leftWall.position.set(-hw, wallH / 2, 0);
    const rightWall = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.4, wallH, this.pitchL + 1)), wallMat);
    rightWall.position.set(hw, wallH / 2, 0);
    this.scene.add(leftWall, rightWall);

    if (env === 'indoor') {
      const stripMat = this.track(
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 1.2 })
      );
      for (let z = -18; z <= 18; z += 12) {
        const bar = new THREE.Mesh(this.track(new THREE.BoxGeometry(this.pitchW, 0.25, 0.6)), stripMat);
        bar.position.set(0, 14, z);
        this.scene.add(bar);
      }
    }
  }

  buildOutdoorScenery(env) {
    const trunkMat = this.track(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }));
    const leafMat = this.track(
      new THREE.MeshStandardMaterial({
        color: env === 'magic' ? 0x6366f1 : env === 'beach' ? 0x16a34a : 0x22c55e,
        roughness: 0.75
      })
    );

    const hw = this.pitchW / 2 + 5;
    const hl = this.pitchL / 2 + 5;
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tz = -hl + (i / 15) * (hl * 2);
      const tx = side * (hw + 2 + (i % 3) * 2.5);
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.35, 0.5, 2.8, 8)), trunkMat);
      trunk.position.y = 1.4;
      const crown = new THREE.Mesh(this.track(new THREE.DodecahedronGeometry(1.85, 1)), leafMat);
      crown.position.y = 3.8;
      tree.add(trunk, crown);
      tree.position.set(tx, 0, tz);
      this.scene.add(tree);
    }

    if (env === 'beach') {
      const ocean = new THREE.Mesh(
        this.track(new THREE.PlaneGeometry(220, 80)),
        this.track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.2, metalness: 0.1 }))
      );
      ocean.rotation.x = -Math.PI / 2;
      ocean.position.set(0, -0.02, -this.pitchL / 2 - 48);
      this.scene.add(ocean);
    }
  }

  buildBall() {
    const ballShop = SHOP_ITEMS.find((i) => i.id === this.options.equipped.ball);
    const tex = this.track(
      createSoccerBallTexture(
        ballShop?.primaryColor || '#ffffff',
        ballShop?.secondaryColor || '#111827'
      )
    );
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const geo = this.track(new THREE.SphereGeometry(this.ballRadius, 28, 22));
    const mat = this.track(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.35,
        metalness: 0.08
      })
    );
    this.ball = new THREE.Mesh(geo, mat);
    this.ball.castShadow = true;
    this.scene.add(this.ball);

    // Contact shadow grounding
    const shadowMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      })
    );
    this.ballShadow = new THREE.Mesh(
      this.track(new THREE.CircleGeometry(this.ballRadius * 1.15, 20)),
      shadowMat
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.02;
    this.scene.add(this.ballShadow);
  }

  createPlayerModel({ shirtColor, shortsColor, isKeeper = false, mascot = false, scale = 1 }) {
    // Composite 8-part hierarchical 3D character pivoted at bottom-center (y=0)
    const root = new THREE.Group();

    const skinMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 }));
    const shirtMat = this.track(
      new THREE.MeshStandardMaterial({ color: isKeeper ? 0xf59e0b : shirtColor, roughness: 0.55 })
    );
    const shortsMat = this.track(new THREE.MeshStandardMaterial({ color: shortsColor, roughness: 0.6 }));
    const bootMat = this.track(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.25 }));
    const gloveMat = this.track(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.45 }));

    // Torso & Shorts
    const torso = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.68, 0.72, 0.36)), shirtMat);
    torso.position.y = 1.18;
    torso.castShadow = true;
    root.add(torso);

    const shorts = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.66, 0.3, 0.35)), shortsMat);
    shorts.position.y = 0.74;
    shorts.castShadow = true;
    root.add(shorts);

    // Legs (pivoted at hip y = 0.66)
    const makeLeg = (xOff) => {
      const pivot = new THREE.Group();
      pivot.position.set(xOff, 0.66, 0);
      const legMesh = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.11, 0.09, 0.56, 10)), skinMat);
      legMesh.position.y = -0.28;
      legMesh.castShadow = true;
      const boot = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.18, 0.14, 0.3)), bootMat);
      boot.position.set(0, -0.59, 0.05);
      boot.castShadow = true;
      pivot.add(legMesh, boot);
      return pivot;
    };
    const leftLeg = makeLeg(-0.17);
    const rightLeg = makeLeg(0.17);
    root.add(leftLeg, rightLeg);

    // Arms (pivoted at shoulder y = 1.46)
    const makeArm = (xOff) => {
      const pivot = new THREE.Group();
      pivot.position.set(xOff, 1.46, 0);
      const armMesh = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.08, 0.07, 0.5, 10)), shirtMat);
      armMesh.position.y = -0.24;
      const hand = new THREE.Mesh(
        this.track(new THREE.SphereGeometry(isKeeper ? 0.13 : 0.08, 10, 10)),
        isKeeper ? gloveMat : skinMat
      );
      hand.position.y = -0.52;
      pivot.add(armMesh, hand);
      return pivot;
    };
    const leftArm = makeArm(-0.44);
    const rightArm = makeArm(0.44);
    root.add(leftArm, rightArm);

    // Head (+ Mascot ears for 3-5 age animal football!)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.78, 0);
    const head = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.24, 14, 14)), skinMat);
    head.castShadow = true;
    const cap = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.25, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      this.track(new THREE.MeshStandardMaterial({ color: mascot ? 0xf97316 : 0x1e293b, roughness: 0.7 }))
    );
    cap.position.y = 0.02;
    headGroup.add(head, cap);

    if (mascot) {
      const earMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 }));
      const earGeo = this.track(new THREE.ConeGeometry(0.09, 0.22, 8));
      const earL = new THREE.Mesh(earGeo, earMat);
      earL.position.set(-0.15, 0.24, 0);
      earL.rotation.z = 0.3;
      const earR = new THREE.Mesh(earGeo, earMat);
      earR.position.set(0.15, 0.24, 0);
      earR.rotation.z = -0.3;
      headGroup.add(earL, earR);
    }

    root.add(headGroup);
    root.scale.setScalar(scale);

    // Selection ring under player
    const ringMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
    );
    const ring = new THREE.Mesh(this.track(new THREE.RingGeometry(0.42, 0.56, 24)), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    ring.visible = false;
    root.add(ring);

    this.scene.add(root);

    return {
      mesh: root,
      parts: { leftLeg, rightLeg, leftArm, rightArm, headGroup, ring },
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      rotY: 0,
      team: 'home',
      isKeeper,
      diveTimer: 0,
      diveDir: 0,
      kickTimer: 0,
      animPhase: Math.random() * 6
    };
  }

  setupModeEntities() {
    const teamInfo = TEAMS[this.options.teamId] || TEAMS.uzbekistan;
    const kitShop = SHOP_ITEMS.find((i) => i.id === this.options.equipped.kit);
    const homeShirt = kitShop?.id !== 'kit_uzbekistan' && kitShop?.shirtColor ? kitShop.shirtColor : teamInfo.primary;
    const homeShorts = kitShop?.id !== 'kit_uzbekistan' && kitShop?.shortsColor ? kitShop.shortsColor : teamInfo.secondary;
    const awayShirt = TEAMS.rival.primary;
    const awayShorts = TEAMS.rival.secondary;

    const charScale = this.game.ageGroup === '3-5' ? 1.08 : 1.0;
    const mode = this.game.mode;

    if (mode === 'penalty' || mode === 'freekick' || mode === 'target_colors') {
      // Striker (User)
      this.activePlayer = this.createPlayerModel({
        shirtColor: homeShirt,
        shortsColor: homeShorts,
        mascot: this.game.mascotMode,
        scale: charScale
      });
      this.activePlayer.parts.ring.visible = true;
      this.players.push(this.activePlayer);

      // Away Goalkeeper
      this.keeperAway = this.createPlayerModel({
        shirtColor: awayShirt,
        shortsColor: awayShorts,
        isKeeper: true,
        scale: charScale
      });
      this.keeperAway.team = 'away';
      this.players.push(this.keeperAway);

      // Wall defenders for freekick
      if (mode === 'freekick') {
        const wallCount = Math.max(1, this.game.aiCount || 2);
        for (let i = 0; i < wallCount; i++) {
          const wallPlayer = this.createPlayerModel({
            shirtColor: awayShirt,
            shortsColor: awayShorts,
            scale: charScale
          });
          wallPlayer.team = 'away';
          wallPlayer.isWall = true;
          this.players.push(wallPlayer);
          this.obstacles.push({
            x: (i - (wallCount - 1) / 2) * 0.95,
            z: -this.pitchL / 2 + 10.5,
            r: 0.45,
            player: wallPlayer
          });
        }
      }

      // Color target gates for Rangli To'p
      if (mode === 'target_colors') {
        const colors = [
          { name: 'Qizil', hex: 0xef4444, x: -2.2 },
          { name: 'Oltin', hex: 0xf59e0b, x: 0 },
          { name: "Ko'k", hex: 0x38bdf8, x: 2.2 }
        ];
        colors.forEach((c, idx) => {
          const targetMesh = new THREE.Mesh(
            this.track(new THREE.TorusGeometry(0.75, 0.12, 12, 24)),
            this.track(
              new THREE.MeshStandardMaterial({
                color: c.hex,
                emissive: c.hex,
                emissiveIntensity: 0.65
              })
            )
          );
          targetMesh.position.set(c.x, 1.45, -this.pitchL / 2 + 0.5);
          this.scene.add(targetMesh);
          this.colorTargets.push({ ...c, mesh: targetMesh, index: idx });
        });
      }
    } else if (mode === 'goalkeeper') {
      // User controls Home Goalkeeper
      this.keeperHome = this.createPlayerModel({
        shirtColor: homeShirt,
        shortsColor: homeShorts,
        isKeeper: true,
        scale: charScale
      });
      this.keeperHome.parts.ring.visible = true;
      this.activePlayer = this.keeperHome;
      this.players.push(this.keeperHome);

      // AI Shooter
      const aiStriker = this.createPlayerModel({
        shirtColor: awayShirt,
        shortsColor: awayShorts,
        scale: charScale
      });
      aiStriker.team = 'away';
      this.players.push(aiStriker);
    } else if (mode === 'dribbling' || mode === 'training') {
      this.activePlayer = this.createPlayerModel({
        shirtColor: homeShirt,
        shortsColor: homeShorts,
        mascot: this.game.mascotMode,
        scale: charScale
      });
      this.activePlayer.parts.ring.visible = true;
      this.players.push(this.activePlayer);

      this.keeperAway = this.createPlayerModel({
        shirtColor: awayShirt,
        shortsColor: awayShorts,
        isKeeper: true,
        scale: charScale
      });
      this.keeperAway.team = 'away';
      this.players.push(this.keeperAway);

      // Training cones + golden stars to collect
      const coneMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 }));
      const coneGeo = this.track(new THREE.ConeGeometry(0.35, 0.75, 12));
      for (let i = 0; i < 6; i++) {
        const cx = (i % 2 === 0 ? -1 : 1) * (2.5 + (i % 3) * 2.2);
        const cz = 12 - i * 4.5;
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(cx, 0.375, cz);
        cone.castShadow = true;
        this.scene.add(cone);
        this.obstacles.push({ x: cx, z: cz, r: 0.45, mesh: cone });
      }

      // AI patrolling defenders for dribbling challenge
      for (let d = 0; d < (this.game.aiCount || 0); d++) {
        const def = this.createPlayerModel({ shirtColor: awayShirt, shortsColor: awayShorts, scale: charScale });
        def.team = 'away';
        this.players.push(def);
      }

      this.spawnCollectibles(this.game.collectTarget || 5);
    } else {
      // 1v1, 3v3, team_match, tournament, career, manager
      const teamSize = mode === 'one_vs_one' ? 1 : this.game.teamSize || 3;

      // Both keepers
      this.keeperHome = this.createPlayerModel({
        shirtColor: homeShirt,
        shortsColor: homeShorts,
        isKeeper: true,
        scale: charScale
      });
      this.keeperHome.team = 'home';
      this.players.push(this.keeperHome);

      this.keeperAway = this.createPlayerModel({
        shirtColor: awayShirt,
        shortsColor: awayShorts,
        isKeeper: true,
        scale: charScale
      });
      this.keeperAway.team = 'away';
      this.players.push(this.keeperAway);

      // Outfield Home
      for (let i = 0; i < teamSize; i++) {
        const p = this.createPlayerModel({
          shirtColor: homeShirt,
          shortsColor: homeShorts,
          mascot: this.game.mascotMode && i === 0,
          scale: charScale
        });
        p.team = 'home';
        p.slotIndex = i;
        if (i === 0) {
          this.activePlayer = p;
          p.parts.ring.visible = true;
        }
        this.players.push(p);
      }

      // Outfield Away
      for (let i = 0; i < teamSize; i++) {
        const p = this.createPlayerModel({
          shirtColor: awayShirt,
          shortsColor: awayShorts,
          mascot: this.game.mascotMode && i === 0,
          scale: charScale
        });
        p.team = 'away';
        p.slotIndex = i;
        this.players.push(p);
      }
    }
  }

  spawnCollectibles(count) {
    const starMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.6,
        metalness: 0.7,
        roughness: 0.2
      })
    );
    const starGeo = this.track(new THREE.OctahedronGeometry(0.45, 0));
    for (let i = 0; i < count; i++) {
      const sx = ((i % 3) - 1) * 4.5 + (Math.random() - 0.5) * 1.5;
      const sz = 10 - i * 4.2;
      const mesh = new THREE.Mesh(starGeo, starMat);
      mesh.position.set(sx, 0.85, sz);
      this.scene.add(mesh);
      this.collectibles.push({ x: sx, z: sz, mesh, collected: false });
    }
  }

  buildParticlePools() {
    const trailShop = SHOP_ITEMS.find((i) => i.id === this.options.equipped.trail);
    const trailColor = trailShop?.trailColor || (this.game.env === 'magic' ? 0x38bdf8 : 0x4ade80);
    const trailGeo = this.track(new THREE.SphereGeometry(0.14, 8, 8));
    const trailMat = this.track(
      new THREE.MeshBasicMaterial({ color: trailColor, transparent: true, opacity: 0.65 })
    );
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(trailGeo, trailMat);
      m.visible = false;
      this.scene.add(m);
      this.trailParticles.push({ mesh: m, life: 0 });
    }

    // Confetti pool
    const confGeo = this.track(new THREE.BoxGeometry(0.2, 0.2, 0.04));
    const palette = [0x22c55e, 0xfacc15, 0x38bdf8, 0xef4444, 0xffffff];
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(
        confGeo,
        this.track(new THREE.MeshBasicMaterial({ color: palette[i % palette.length] }))
      );
      m.visible = false;
      this.scene.add(m);
      this.confettiParticles.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0 });
    }
  }

  resetRoundOrMatchPositions() {
    const mode = this.game.mode;
    const northGoalZ = -this.pitchL / 2;
    const southGoalZ = this.pitchL / 2;

    if (mode === 'penalty' || mode === 'target_colors') {
      this.ballPos.set(0, this.ballRadius, northGoalZ + 11);
      this.ballVel.set(0, 0, 0);
      this.ballSpin.set(0, 0, 0);
      this.activePlayer.x = 0;
      this.activePlayer.z = northGoalZ + 13.5;
      this.activePlayer.rotY = Math.PI;
      if (this.keeperAway) {
        this.keeperAway.x = 0;
        this.keeperAway.z = northGoalZ + 0.65;
        this.keeperAway.rotY = 0;
        this.keeperAway.diveTimer = 0;
      }
      this.roundState = 'ready';
    } else if (mode === 'freekick') {
      const offsetX = (Math.random() - 0.5) * 6;
      this.ballPos.set(offsetX, this.ballRadius, northGoalZ + 17.5);
      this.ballVel.set(0, 0, 0);
      this.ballSpin.set(0, 0, 0);
      this.activePlayer.x = offsetX;
      this.activePlayer.z = northGoalZ + 20;
      this.activePlayer.rotY = Math.PI;
      if (this.keeperAway) {
        this.keeperAway.x = -offsetX * 0.2;
        this.keeperAway.z = northGoalZ + 0.7;
        this.keeperAway.rotY = 0;
        this.keeperAway.diveTimer = 0;
      }
      this.roundState = 'ready';
    } else if (mode === 'goalkeeper') {
      this.ballPos.set(0, this.ballRadius, southGoalZ - 13);
      this.ballVel.set(0, 0, 0);
      this.keeperHome.x = 0;
      this.keeperHome.z = southGoalZ - 0.9;
      this.keeperHome.rotY = Math.PI;
      this.keeperHome.diveTimer = 0;
      const shooter = this.players.find((p) => p.team === 'away');
      if (shooter) {
        shooter.x = 0;
        shooter.z = southGoalZ - 15.5;
        shooter.rotY = 0;
      }
      this.roundState = 'ready';
      this.roundTimer = 1.1;
    } else if (mode === 'dribbling' || mode === 'training') {
      this.ballPos.set(0, this.ballRadius, this.pitchL / 2 - 7);
      this.ballVel.set(0, 0, 0);
      this.activePlayer.x = 0;
      this.activePlayer.z = this.pitchL / 2 - 5;
      this.activePlayer.rotY = Math.PI;
      if (this.keeperAway) {
        this.keeperAway.x = 0;
        this.keeperAway.z = northGoalZ + 0.8;
        this.keeperAway.rotY = 0;
      }
      const defs = this.players.filter((p) => p.team === 'away' && !p.isKeeper);
      defs.forEach((d, idx) => {
        d.x = (idx % 2 === 0 ? -1 : 1) * 3.5;
        d.z = 2 - idx * 6;
      });
    } else {
      // Match kickoff (1v1, 3v3, team_match, tournament, career, manager)
      this.ballPos.set(0, this.ballRadius, 0);
      this.ballVel.set(0, 0, 0);
      this.ballSpin.set(0, 0, 0);

      if (this.keeperHome) {
        this.keeperHome.x = 0;
        this.keeperHome.z = southGoalZ - 0.9;
        this.keeperHome.rotY = Math.PI;
      }
      if (this.keeperAway) {
        this.keeperAway.x = 0;
        this.keeperAway.z = northGoalZ + 0.9;
        this.keeperAway.rotY = 0;
      }

      const homeOutfield = this.players.filter((p) => p.team === 'home' && !p.isKeeper);
      const awayOutfield = this.players.filter((p) => p.team === 'away' && !p.isKeeper);

      homeOutfield.forEach((p, idx) => {
        p.x = idx === 0 ? 0 : (idx % 2 === 1 ? -4.5 : 4.5);
        p.z = idx === 0 ? 2.4 : 6.5 + Math.floor(idx / 2) * 4.5;
        p.rotY = Math.PI;
      });
      awayOutfield.forEach((p, idx) => {
        p.x = idx === 0 ? 0 : (idx % 2 === 1 ? -4.5 : 4.5);
        p.z = idx === 0 ? -3.5 : -7.5 - Math.floor(idx / 2) * 4.5;
        p.rotY = 0;
      });
    }

    this.syncMeshesToPositions();
  }

  syncMeshesToPositions() {
    this.ball.position.copy(this.ballPos);
    this.ballShadow.position.set(this.ballPos.x, 0.02, this.ballPos.z);
    const shadowScale = Math.max(0.4, 1 - this.ballPos.y * 0.18);
    this.ballShadow.scale.setScalar(shadowScale);

    this.players.forEach((p) => {
      p.mesh.position.set(p.x, 0, p.z);
      p.mesh.rotation.y = p.rotY;
    });
  }

  start() {
    this.running = true;
    this.paused = false;
    this.ended = false;
    this.clock.start();
    AudioFX.playWhistle('start');
    this.notifyHUD();
    this.scheduleLoop();
  }

  setPaused(val) {
    this.paused = val;
    if (!val) {
      this.clock.getDelta(); // Discard elapsed pause delta
    }
  }

  setTactic(tactic) {
    this.tactic = tactic;
  }

  cycleCamera() {
    this.cameraMode = (this.cameraMode + 1) % 4;
  }

  advanceStage() {
    this.stage += 1;
    this.homeScore = 0;
    this.awayScore = 0;
    this.timeLeft = this.game.duration || 90;
    this.ended = false;
    this.paused = false;
    this.resetRoundOrMatchPositions();
    AudioFX.playWhistle('start');
    this.notifyHUD();
  }

  restart() {
    this.stage = 1;
    this.homeScore = 0;
    this.awayScore = 0;
    this.points = 0;
    this.roundsPlayed = 0;
    this.collectiblesFound = 0;
    this.timeLeft = this.game.duration || 90;
    this.ended = false;
    this.paused = false;
    this.goalResetTimer = 0;
    this.collectibles.forEach((c) => {
      c.collected = false;
      c.mesh.visible = true;
    });
    this.resetRoundOrMatchPositions();
    AudioFX.playWhistle('start');
    this.notifyHUD();
  }

  scheduleLoop() {
    if (!this.running) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (this.running) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  afterDraw(cb) {
    const gl = this.renderer.getContext();
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (!this.running) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  tick() {
    if (!this.running) return;

    const dt = Math.min(0.05, this.clock.getDelta());

    if (!this.paused && !this.ended) {
      this.controls.step(dt);
      if (this.controls.consumeCameraSwitch()) {
        this.cycleCamera();
      }
      this.updatePowerMeterUI();
      this.updateMatchLogic(dt);
      this.updateBallPhysics(dt);
      this.animatePlayers(dt);
      this.animateCrowdAndParticles(dt);
      this.updateCamera(dt);
      this.syncMeshesToPositions();
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleLoop();
  }

  updatePowerMeterUI() {
    const wrap = document.getElementById('power-meter-wrap');
    const fill = document.getElementById('power-bar-fill');
    if (!wrap || !fill) return;
    if (this.controls.chargingShoot) {
      wrap.classList.remove('hidden');
      fill.style.width = `${Math.round(this.controls.chargePower * 100)}%`;
    } else {
      wrap.classList.add('hidden');
    }
  }

  updateMatchLogic(dt) {
    if (this.goalResetTimer > 0) {
      this.goalResetTimer -= dt;
      if (this.goalResetTimer <= 0) {
        this.resetRoundOrMatchPositions();
      }
      return;
    }

    // Countdown timer
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.finishMatch();
      return;
    }

    const mode = this.game.mode;
    if (mode === 'penalty' || mode === 'freekick' || mode === 'target_colors') {
      this.updateSetPieceMode(dt);
    } else if (mode === 'goalkeeper') {
      this.updateGoalkeeperMode(dt);
    } else {
      this.updateOpenPlayMode(dt);
    }

    this.notifyHUD();
  }

  updateSetPieceMode(dt) {
    const move = this.controls.getMoveVector();
    // Allow subtle positioning/aiming with A/D or mouse
    const aimX = Math.max(-1, Math.min(1, this.controls.aim.x * 0.75 + move.x * 0.7));
    const shootPower = this.controls.consumeShoot();

    if (this.roundState === 'ready') {
      // Keeper anticipates slightly
      if (this.keeperAway) {
        const t = this.clock.getElapsedTime();
        this.keeperAway.x = Math.sin(t * (1.2 + this.game.keeperSkill * 1.4)) * (this.goalW * 0.25);
      }

      if (shootPower !== null) {
        this.roundState = 'shot_in_flight';
        this.roundTimer = 2.6;
        this.activePlayer.kickTimer = 0.35;

        const targetX = aimX * (this.goalW * 0.48);
        const speed = 17 + shootPower * 15;
        const dx = targetX - this.ballPos.x;
        const dz = -this.pitchL / 2 - this.ballPos.z;
        const dist = Math.hypot(dx, dz) || 1;

        this.ballVel.set(
          (dx / dist) * speed,
          3.2 + shootPower * 4.8 + (this.game.mode === 'freekick' ? 2.5 : 0),
          (dz / dist) * speed
        );
        // Curve/curl
        this.ballSpin.y = -aimX * 3.5;

        AudioFX.playKick(0.6 + shootPower * 0.5);

        // Keeper reacts based on skill
        if (this.keeperAway) {
          const skill = this.getEffectiveKeeperSkill();
          const readsCorrectly = Math.random() < skill;
          const diveDir = readsCorrectly
            ? Math.sign(targetX - this.keeperAway.x) || 1
            : Math.random() < 0.5
            ? -1
            : 1;
          this.keeperAway.diveTimer = 0.75;
          this.keeperAway.diveDir = diveDir;
          this.keeperAway.vx = diveDir * (4.2 + skill * 3.5);
        }
      }
    } else if (this.roundState === 'shot_in_flight') {
      this.roundTimer -= dt;
      // Keeper moves during dive
      if (this.keeperAway && this.keeperAway.diveTimer > 0) {
        this.keeperAway.diveTimer -= dt;
        this.keeperAway.x = THREE.MathUtils.clamp(
          this.keeperAway.x + this.keeperAway.vx * dt,
          -this.goalW * 0.48,
          this.goalW * 0.48
        );
      }

      if (this.roundTimer <= 0) {
        this.roundsPlayed += 1;
        if (this.roundsPlayed >= this.maxRounds) {
          this.finishMatch();
        } else {
          this.resetRoundOrMatchPositions();
        }
      }
    }
  }

  updateGoalkeeperMode(dt) {
    const move = this.controls.getMoveVector();
    const speed = this.controls.isSprinting() ? 9.2 : 6.6;
    this.keeperHome.x = THREE.MathUtils.clamp(
      this.keeperHome.x + move.x * speed * dt,
      -this.goalW * 0.48,
      this.goalW * 0.48
    );

    const diveReq = this.controls.consumeShoot() !== null || this.controls.consumeSpecial();
    if (diveReq && this.keeperHome.diveTimer <= 0) {
      this.keeperHome.diveTimer = 0.55;
      this.keeperHome.diveDir = move.x !== 0 ? Math.sign(move.x) : 0;
      this.keeperHome.vx = this.keeperHome.diveDir * 8.5;
      AudioFX.playSave();
    }
    if (this.keeperHome.diveTimer > 0) {
      this.keeperHome.diveTimer -= dt;
      this.keeperHome.x = THREE.MathUtils.clamp(
        this.keeperHome.x + this.keeperHome.vx * dt,
        -this.goalW * 0.48,
        this.goalW * 0.48
      );
    }

    const shooter = this.players.find((p) => p.team === 'away');
    if (this.roundState === 'ready') {
      this.roundTimer -= dt;
      if (shooter) shooter.z += dt * 1.4;
      if (this.roundTimer <= 0) {
        this.roundState = 'shot_in_flight';
        this.roundTimer = 2.6;
        if (shooter) shooter.kickTimer = 0.35;
        const targetX = (Math.random() - 0.5) * (this.goalW * 0.85);
        const spd = 13 + (this.game.aiSpeed || 0.5) * 9;
        const dx = targetX - this.ballPos.x;
        const dz = this.pitchL / 2 - this.ballPos.z;
        const dist = Math.hypot(dx, dz) || 1;
        this.ballVel.set((dx / dist) * spd, 2.2 + Math.random() * 3.0, (dz / dist) * spd);
        AudioFX.playKick(0.9);
      }
    } else if (this.roundState === 'shot_in_flight') {
      this.roundTimer -= dt;
      // Check user save
      const distToKeeper = Math.hypot(this.ballPos.x - this.keeperHome.x, this.ballPos.z - this.keeperHome.z);
      const saveRadius = this.keeperHome.diveTimer > 0 ? 1.45 : 1.05;
      if (distToKeeper < saveRadius && this.ballPos.y < this.goalH && this.ballVel.z > 0) {
        this.ballVel.z *= -0.55;
        this.ballVel.x += (Math.random() - 0.5) * 5;
        this.ballVel.y = 3.2;
        this.homeScore += 1; // Saves counted as user points!
        this.points += 35;
        AudioFX.playSave();
        AudioFX.playCoin();
        this.showGoalBanner('SEYYV!', 'Ajoyib qaytarish! +35 ball');
        this.roundState = 'reset_wait';
        this.roundTimer = 1.1;
      }

      if (this.roundTimer <= 0) {
        this.roundsPlayed += 1;
        if (this.roundsPlayed >= this.maxRounds) {
          this.finishMatch();
        } else {
          this.resetRoundOrMatchPositions();
        }
      }
    }
  }

  updateOpenPlayMode(dt) {
    const move = this.controls.getMoveVector();
    const sprint = this.controls.isSprinting();
    const baseSpeed = this.game.ageGroup === '3-5' ? 6.8 : 7.8;
    const pSpeed = sprint ? baseSpeed * 1.38 : baseSpeed;

    // Move user-controlled player
    const p = this.activePlayer;
    p.vx = move.x * pSpeed;
    p.vz = move.z * pSpeed;
    p.x = THREE.MathUtils.clamp(p.x + p.vx * dt, -this.pitchW / 2 + 0.6, this.pitchW / 2 - 0.6);
    p.z = THREE.MathUtils.clamp(p.z + p.vz * dt, -this.pitchL / 2 + 0.6, this.pitchL / 2 - 0.6);
    if (Math.hypot(p.vx, p.vz) > 0.2) {
      p.rotY = Math.atan2(p.vx, p.vz);
    }

    // Dribble ball when player is close
    const distToBall = Math.hypot(this.ballPos.x - p.x, this.ballPos.z - p.z);
    if (distToBall < this.ballRadius + 0.72 && this.ballPos.y < 1.2) {
      const forwardX = Math.sin(p.rotY);
      const forwardZ = Math.cos(p.rotY);
      const targetBX = p.x + forwardX * (this.ballRadius + 0.55);
      const targetBZ = p.z + forwardZ * (this.ballRadius + 0.55);
      this.ballPos.x = THREE.MathUtils.lerp(this.ballPos.x, targetBX, 0.35);
      this.ballPos.z = THREE.MathUtils.lerp(this.ballPos.z, targetBZ, 0.35);
      this.ballVel.x = p.vx * 0.92;
      this.ballVel.z = p.vz * 0.92;
    }

    // Shoot
    const shootPower = this.controls.consumeShoot();
    if (shootPower !== null && distToBall < this.ballRadius + 1.9) {
      p.kickTimer = 0.32;
      // Aim toward North goal (-Z) biased by player facing & aim
      const aimX = Math.sin(p.rotY) * 0.5 + move.x * 0.5;
      const goalZ = -this.pitchL / 2;
      const dx = aimX * 4 - this.ballPos.x * 0.25;
      const dz = goalZ - this.ballPos.z;
      const len = Math.hypot(dx, dz) || 1;
      const spd = 16 + shootPower * 14;
      this.ballVel.set((dx / len) * spd, 2.5 + shootPower * 4.5, (dz / len) * spd);
      this.ballSpin.y = -aimX * 2.5;
      AudioFX.playKick(0.65 + shootPower * 0.45);
    }

    // Pass to nearest teammate (or switch active player if far from ball)
    if (this.controls.consumePass()) {
      const teammates = this.players.filter((tm) => tm.team === 'home' && !tm.isKeeper && tm !== p);
      if (teammates.length > 0) {
        if (distToBall < this.ballRadius + 2.0) {
          // Pass ball to closest forward teammate
          let bestTm = teammates[0];
          let bestScore = Infinity;
          teammates.forEach((tm) => {
            const d = Math.hypot(tm.x - p.x, tm.z - p.z);
            if (d < bestScore) {
              bestScore = d;
              bestTm = tm;
            }
          });
          p.kickTimer = 0.25;
          const dx = bestTm.x - this.ballPos.x;
          const dz = bestTm.z - this.ballPos.z;
          const len = Math.hypot(dx, dz) || 1;
          this.ballVel.set((dx / len) * 14, 1.4, (dz / len) * 14);
          AudioFX.playKick(0.55);
        } else {
          // Switch control to teammate closest to ball
          let closest = p;
          let minDist = distToBall;
          teammates.forEach((tm) => {
            const d = Math.hypot(this.ballPos.x - tm.x, this.ballPos.z - tm.z);
            if (d < minDist) {
              minDist = d;
              closest = tm;
            }
          });
          if (closest !== p) {
            p.parts.ring.visible = false;
            closest.parts.ring.visible = true;
            this.activePlayer = closest;
          }
        }
      }
    }

    // Collectibles check (dribbling / training modes)
    this.collectibles.forEach((c) => {
      if (c.collected) return;
      c.mesh.rotation.y += dt * 2.5;
      const dPlayer = Math.hypot(p.x - c.x, p.z - c.z);
      const dBall = Math.hypot(this.ballPos.x - c.x, this.ballPos.z - c.z);
      if (dPlayer < 1.1 || dBall < 1.1) {
        c.collected = true;
        c.mesh.visible = false;
        this.collectiblesFound += 1;
        this.points += 25;
        AudioFX.playCoin();
      }
    });

    // Update Goalkeepers in open play
    this.updateOpenPlayKeeper(this.keeperAway, -this.pitchL / 2 + 0.85, dt);
    this.updateOpenPlayKeeper(this.keeperHome, this.pitchL / 2 - 0.85, dt);

    // Update AI teammates & opponents
    const aiBaseSpd = (this.game.aiSpeed || 0.6) * 5.8 + (this.stage - 1) * 0.45;
    const tacticMod = this.tactic === 'attack' ? -5 : this.tactic === 'defense' ? 5 : 0;

    this.players.forEach((pl) => {
      if (pl === this.activePlayer || pl.isKeeper) return;

      if (pl.team === 'home') {
        // Teammate AI
        const targetX = (pl.slotIndex % 2 === 1 ? -5 : 5) + this.ballPos.x * 0.35;
        const targetZ = THREE.MathUtils.clamp(this.ballPos.z + tacticMod + (pl.slotIndex - 1) * 3, -this.pitchL / 2 + 4, this.pitchL / 2 - 4);
        this.moveAIToward(pl, targetX, targetZ, aiBaseSpd * 0.9, dt);
      } else {
        // Opponent AI
        const distB = Math.hypot(this.ballPos.x - pl.x, this.ballPos.z - pl.z);
        const chasers = this.players.filter((o) => o.team === 'away' && !o.isKeeper);
        const isClosestChaser = chasers.every(
          (o) => Math.hypot(this.ballPos.x - o.x, this.ballPos.z - o.z) >= distB - 0.1
        );

        if (isClosestChaser) {
          this.moveAIToward(pl, this.ballPos.x, this.ballPos.z, aiBaseSpd, dt);
          if (distB < this.ballRadius + 0.72 && this.ballPos.y < 1.1) {
            // AI kicks toward home goal (+Z)
            pl.kickTimer = 0.3;
            const aimX = (Math.random() - 0.5) * 4;
            const dz = this.pitchL / 2 - this.ballPos.z;
            const dx = aimX - this.ballPos.x;
            const len = Math.hypot(dx, dz) || 1;
            const shootChance = this.ballPos.z > 2 ? 0.12 : 0.04;
            if (Math.random() < shootChance) {
              const spd = 12 + aiBaseSpd * 0.9;
              this.ballVel.set((dx / len) * spd, 2.2, (dz / len) * spd);
              AudioFX.playKick(0.7);
            } else {
              this.ballVel.set((dx / len) * 6.5, 0.2, (dz / len) * 6.5);
            }
          }
        } else {
          const homeX = (pl.slotIndex % 2 === 1 ? -4.5 : 4.5);
          const homeZ = THREE.MathUtils.clamp(this.ballPos.z - 6, -this.pitchL / 2 + 4, this.pitchL / 2 - 6);
          this.moveAIToward(pl, homeX, homeZ, aiBaseSpd * 0.85, dt);
        }
      }
    });
  }

  updateOpenPlayKeeper(keeper, homeZ, dt) {
    if (!keeper) return;
    const targetX = THREE.MathUtils.clamp(this.ballPos.x * 0.65, -this.goalW * 0.42, this.goalW * 0.42);
    const spd = 3.2 + this.getEffectiveKeeperSkill() * 3.5;
    const dx = targetX - keeper.x;
    if (Math.abs(dx) > 0.08) {
      keeper.x += Math.sign(dx) * Math.min(Math.abs(dx), spd * dt);
    }
    keeper.z = homeZ;
  }

  moveAIToward(pl, tx, tz, speed, dt) {
    const dx = tx - pl.x;
    const dz = tz - pl.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.25) {
      pl.vx = (dx / dist) * speed;
      pl.vz = (dz / dist) * speed;
      pl.x = THREE.MathUtils.clamp(pl.x + pl.vx * dt, -this.pitchW / 2 + 0.6, this.pitchW / 2 - 0.6);
      pl.z = THREE.MathUtils.clamp(pl.z + pl.vz * dt, -this.pitchL / 2 + 0.6, this.pitchL / 2 - 0.6);
      pl.rotY = Math.atan2(pl.vx, pl.vz);
    } else {
      pl.vx = 0;
      pl.vz = 0;
    }
  }

  getEffectiveKeeperSkill() {
    let base = this.game.keeperSkill || 0.5;
    if (this.options.difficulty === 'easy') base *= 0.72;
    if (this.options.difficulty === 'hard') base = Math.min(0.95, base * 1.18);
    return base;
  }

  updateBallPhysics(dt) {
    // Gravity & wind
    this.ballVel.y -= 18.5 * dt;
    if (this.game.wind) {
      this.ballVel.x += Math.sin(this.clock.getElapsedTime() * 0.8) * this.game.wind * 2.2 * dt;
    }
    // Magnus curl from spin
    this.ballVel.x += this.ballSpin.y * this.ballVel.z * 0.015 * dt;

    // Integrate
    this.ballPos.addScaledVector(this.ballVel, dt);

    // Ball visual roll
    this.ball.rotation.x += this.ballVel.z * dt * 1.8;
    this.ball.rotation.z -= this.ballVel.x * dt * 1.8;

    // Ground bounce & turf friction
    if (this.ballPos.y <= this.ballRadius) {
      this.ballPos.y = this.ballRadius;
      if (this.ballVel.y < -1.5) {
        this.ballVel.y *= -(this.game.bounciness || 0.62);
        AudioFX.playBounce(Math.min(1, Math.abs(this.ballVel.y) / 10));
      } else {
        this.ballVel.y = 0;
      }
      const friction = Math.pow(0.18, dt);
      this.ballVel.x *= friction;
      this.ballVel.z *= friction;
      this.ballSpin.multiplyScalar(0.94);
    }

    // Obstacle / Wall / Keeper collisions
    this.obstacles.forEach((obs) => {
      const dx = this.ballPos.x - obs.x;
      const dz = this.ballPos.z - obs.z;
      const minD = this.ballRadius + obs.r;
      const dist = Math.hypot(dx, dz);
      if (dist < minD && dist > 0.001 && this.ballPos.y < 1.85) {
        const nx = dx / dist;
        const nz = dz / dist;
        this.ballPos.x = obs.x + nx * minD;
        this.ballPos.z = obs.z + nz * minD;
        const dot = this.ballVel.x * nx + this.ballVel.z * nz;
        if (dot < 0) {
          this.ballVel.x -= 1.6 * dot * nx;
          this.ballVel.z -= 1.6 * dot * nz;
          AudioFX.playBounce(0.6);
        }
      }
    });

    // Away Keeper save collision (in penalty / freekick / open play)
    if (this.keeperAway && this.game.mode !== 'goalkeeper') {
      const dKeeper = Math.hypot(this.ballPos.x - this.keeperAway.x, this.ballPos.z - this.keeperAway.z);
      const saveR = this.keeperAway.diveTimer > 0 ? 1.15 : 0.72;
      if (dKeeper < saveR + this.ballRadius && this.ballPos.y < this.goalH * 0.9 && this.ballVel.z < 0) {
        this.ballVel.z *= -0.52;
        this.ballVel.x += (Math.random() - 0.5) * 4;
        this.ballVel.y = 2.6;
        AudioFX.playSave();
        if (this.game.mode === 'penalty' || this.game.mode === 'freekick') {
          this.showGoalBanner('DARVOZABON QAYTARDI!', 'Keyingi zarbaga tayyorlaning');
          this.roundTimer = Math.min(this.roundTimer, 0.9);
        }
      }
    }

    // Side boundaries (wall rebound or out-of-bounds bounce back into pitch)
    const maxX = this.pitchW / 2 - this.ballRadius;
    if (Math.abs(this.ballPos.x) > maxX) {
      this.ballPos.x = Math.sign(this.ballPos.x) * maxX;
      this.ballVel.x *= -0.75;
      AudioFX.playBounce(0.45);
    }

    // Goal detection!
    const northGoalZ = -this.pitchL / 2;
    const southGoalZ = this.pitchL / 2;
    const inGoalWidth = Math.abs(this.ballPos.x) < this.goalW / 2 - this.ballRadius * 0.4;
    const inGoalHeight = this.ballPos.y < this.goalH;

    // Color targets check (Rangli To'p)
    if (this.game.mode === 'target_colors' && this.goalResetTimer <= 0) {
      for (const ct of this.colorTargets) {
        const d = Math.hypot(this.ballPos.x - ct.x, this.ballPos.z - ct.mesh.position.z);
        if (d < 1.1 && this.ballPos.y < 2.6) {
          this.handleGoalScored('home', `${ct.name} nishonga aniq zarba!`);
          return;
        }
      }
    }

    if (this.ballPos.z < northGoalZ - this.ballRadius * 0.2) {
      if (inGoalWidth && inGoalHeight) {
        this.handleGoalScored('home');
      } else {
        this.ballPos.z = northGoalZ + this.ballRadius;
        this.ballVel.z *= -0.5;
      }
    } else if (this.ballPos.z > southGoalZ + this.ballRadius * 0.2) {
      if (inGoalWidth && inGoalHeight) {
        this.handleGoalScored('away');
      } else {
        this.ballPos.z = southGoalZ - this.ballRadius;
        this.ballVel.z *= -0.5;
      }
    }

    // Ball trail emission when moving fast
    if (Math.hypot(this.ballVel.x, this.ballVel.z) > 10) {
      const slot = this.trailParticles.find((t) => t.life <= 0);
      if (slot) {
        slot.life = 0.28;
        slot.mesh.position.copy(this.ballPos);
        slot.mesh.visible = true;
      }
    }
  }

  handleGoalScored(scoringTeam, customSub = null) {
    if (this.goalResetTimer > 0) return;
    this.goalResetTimer = 1.65;
    this.ballVel.multiplyScalar(0.25);

    if (scoringTeam === 'home') {
      this.homeScore += 1;
      this.points += 50;
      AudioFX.playGoal();
      this.triggerCelebration();
      this.showGoalBanner('GOOOL!', customSub || `${TEAMS[this.options.teamId]?.name || 'Siz'} hisobni ochdi! +50 ball`);

      if (this.game.mode === 'penalty' || this.game.mode === 'freekick' || this.game.mode === 'target_colors') {
        this.roundsPlayed += 1;
        this.roundState = 'reset_wait';
        if (this.roundsPlayed >= this.maxRounds) {
          this.goalResetTimer = 0;
          this.finishMatch();
          return;
        }
      }
    } else {
      this.awayScore += 1;
      AudioFX.playWhistle('start');
      this.showGoalBanner('RAQIB GOLI!', "Diqqatni jamlang va javob qaytaring");
      if (this.game.mode === 'goalkeeper') {
        this.roundsPlayed += 1;
        this.roundState = 'reset_wait';
        if (this.roundsPlayed >= this.maxRounds) {
          this.goalResetTimer = 0;
          this.finishMatch();
          return;
        }
      }
    }

    this.notifyHUD();
  }

  triggerCelebration() {
    this.celebrationTimer = 1.6;
    this.confettiParticles.forEach((c) => {
      c.life = 1.4;
      c.mesh.visible = true;
      c.mesh.position.set(this.ballPos.x, 1.8, this.ballPos.z);
      c.vx = (Math.random() - 0.5) * 9;
      c.vy = 4 + Math.random() * 6;
      c.vz = (Math.random() - 0.5) * 9;
    });
  }

  showGoalBanner(title, sub) {
    const banner = document.getElementById('goal-banner');
    const text = document.getElementById('goal-banner-text');
    const subEl = document.getElementById('goal-banner-sub');
    if (!banner || !text || !subEl) return;
    text.textContent = title;
    subEl.textContent = sub;
    banner.classList.remove('hidden');
    window.clearTimeout(this._bannerTimeout);
    this._bannerTimeout = window.setTimeout(() => {
      banner.classList.add('hidden');
    }, 1500);
  }

  animatePlayers(dt) {
    this.players.forEach((p) => {
      const speed = Math.hypot(p.vx, p.vz);
      if (p.diveTimer > 0) {
        p.mesh.rotation.z = p.diveDir * 1.15;
        p.mesh.position.y = 0.45;
      } else {
        p.mesh.rotation.z = THREE.MathUtils.damp(p.mesh.rotation.z, 0, 10, dt);
        p.mesh.position.y = 0;
      }

      if (speed > 0.25) {
        p.animPhase += dt * speed * 1.7;
        const swing = Math.sin(p.animPhase) * 0.65;
        p.parts.leftLeg.rotation.x = swing;
        p.parts.rightLeg.rotation.x = -swing;
        p.parts.leftArm.rotation.x = -swing * 0.65;
        p.parts.rightArm.rotation.x = swing * 0.65;
      } else {
        p.parts.leftLeg.rotation.x = THREE.MathUtils.damp(p.parts.leftLeg.rotation.x, 0, 10, dt);
        p.parts.rightLeg.rotation.x = THREE.MathUtils.damp(p.parts.rightLeg.rotation.x, 0, 10, dt);
        p.parts.leftArm.rotation.x = THREE.MathUtils.damp(p.parts.leftArm.rotation.x, 0, 10, dt);
        p.parts.rightArm.rotation.x = THREE.MathUtils.damp(p.parts.rightArm.rotation.x, 0, 10, dt);
      }

      if (p.kickTimer > 0) {
        p.kickTimer -= dt;
        p.parts.rightLeg.rotation.x = -1.05;
      }
    });
  }

  animateCrowdAndParticles(dt) {
    const t = this.clock.getElapsedTime();
    if (this.celebrationTimer > 0) this.celebrationTimer -= dt;

    if (this.crowdMesh) {
      const jumpAmp = this.celebrationTimer > 0 ? 0.55 : 0.12;
      const jumpSpeed = this.celebrationTimer > 0 ? 11 : 3.2;
      for (let i = 0; i < this.crowdBaseData.length; i++) {
        const d = this.crowdBaseData[i];
        _dummyObj.position.set(d.x, d.y + Math.abs(Math.sin(t * jumpSpeed + d.phase)) * jumpAmp, d.z);
        _dummyObj.scale.setScalar(1);
        _dummyObj.updateMatrix();
        this.crowdMesh.setMatrixAt(i, _dummyObj.matrix);
      }
      this.crowdMesh.instanceMatrix.needsUpdate = true;
    }

    this.trailParticles.forEach((tp) => {
      if (tp.life > 0) {
        tp.life -= dt;
        tp.mesh.scale.setScalar(Math.max(0.01, tp.life * 3.5));
        if (tp.life <= 0) tp.mesh.visible = false;
      }
    });

    this.confettiParticles.forEach((c) => {
      if (c.life > 0) {
        c.life -= dt;
        c.vy -= 9.8 * dt;
        c.mesh.position.x += c.vx * dt;
        c.mesh.position.y += c.vy * dt;
        c.mesh.position.z += c.vz * dt;
        c.mesh.rotation.x += dt * 6;
        c.mesh.rotation.y += dt * 5;
        if (c.life <= 0) c.mesh.visible = false;
      }
    });
  }

  updateCamera(dt) {
    const mode = this.game.mode;
    if (mode === 'penalty' || mode === 'freekick' || mode === 'target_colors') {
      _camTargetPos.set(this.ballPos.x * 0.4, 3.8, this.ballPos.z + 8.5);
      _camLookAt.set(0, 1.3, -this.pitchL / 2);
    } else if (mode === 'goalkeeper') {
      _camTargetPos.set(this.keeperHome.x * 0.45, 3.6, this.pitchL / 2 + 5.8);
      _camLookAt.set(this.ballPos.x * 0.5, 1.0, this.ballPos.z);
    } else {
      // Multi-angle camera for open play
      if (this.cameraMode === 0) {
        // Broadcast side-diagonal
        _camTargetPos.set(this.ballPos.x * 0.45 + 15, 13.5, this.ballPos.z * 0.6 + 13);
        _camLookAt.set(this.ballPos.x * 0.7, 0.8, this.ballPos.z * 0.8);
      } else if (this.cameraMode === 1) {
        // Behind active player
        _camTargetPos.set(this.activePlayer.x, 5.2, this.activePlayer.z + 10.5);
        _camLookAt.set(this.ballPos.x, 0.8, this.ballPos.z - 4);
      } else if (this.cameraMode === 2) {
        // Dynamic action follow
        _camTargetPos.set(this.ballPos.x * 0.85, 7.5, this.ballPos.z + 12.5);
        _camLookAt.set(this.ballPos.x, 0.9, this.ballPos.z - 3);
      } else {
        // Tactical overhead
        _camTargetPos.set(0, 29, this.ballPos.z * 0.35 + 16);
        _camLookAt.set(0, 0, this.ballPos.z * 0.4);
      }
    }

    const lambda = 6.5;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, lambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, lambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, lambda, dt);

    _vec3A.copy(this.camera.position);
    this.camera.lookAt(_camLookAt);
  }

  notifyHUD() {
    if (!this.callbacks?.onHudUpdate) return;
    let objText = '';
    if (this.game.mode === 'penalty' || this.game.mode === 'freekick' || this.game.mode === 'target_colors') {
      objText = `Zarba: ${this.roundsPlayed}/${this.maxRounds} · Gol: ${this.homeScore}`;
    } else if (this.game.mode === 'goalkeeper') {
      objText = `Seyvlar: ${this.homeScore}/${this.game.targetGoals}`;
    } else if (this.game.mode === 'dribbling' || this.game.mode === 'training') {
      objText = `Yulduzlar: ${this.collectiblesFound}/${this.collectibles.length} · Gol: ${this.homeScore}`;
    } else if (this.maxStages > 1) {
      objText = `Bosqich: ${this.stage}/${this.maxStages}`;
    } else {
      objText = `${this.points} ball`;
    }

    this.callbacks.onHudUpdate({
      homeScore: this.homeScore,
      awayScore: this.awayScore,
      timeLeft: Math.ceil(this.timeLeft),
      objectiveText: objText
    });
  }

  finishMatch() {
    if (this.ended) return;
    this.ended = true;
    AudioFX.playWhistle('end');

    const mode = this.game.mode;
    let won = false;
    if (mode === 'penalty' || mode === 'freekick' || mode === 'target_colors' || mode === 'goalkeeper') {
      won = this.homeScore >= (this.game.targetGoals || 3);
    } else if (mode === 'dribbling' || mode === 'training') {
      won = this.homeScore >= 1 && (this.homeScore >= (this.game.targetGoals || 2) || this.collectiblesFound >= 3);
    } else {
      won = this.homeScore > this.awayScore || (this.homeScore === this.awayScore && this.points >= 60);
    }

    const canAdvanceStage = won && this.stage < this.maxStages;
    const coinsEarned = won
      ? this.game.rewardCoins + this.homeScore * 5
      : Math.max(5, this.homeScore * 4);

    if (this.callbacks?.onMatchEnd) {
      this.callbacks.onMatchEnd({
        won,
        canAdvanceStage,
        stage: this.stage,
        maxStages: this.maxStages,
        homeScore: this.homeScore,
        awayScore: this.awayScore,
        coinsEarned,
        points: this.points + this.homeScore * 20
      });
    }
  }

  handleResize() {
    if (!this.renderer || !this.camera || !this.container) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    clearTimeout(this._bannerTimeout);
    window.removeEventListener('resize', this._onResize);

    if (this.renderer?.domElement) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this._onContextLost);
    }

    this.disposables.forEach((res) => {
      if (res && typeof res.dispose === 'function') {
        res.dispose();
      }
    });
    this.disposables = [];

    if (this.renderer) {
      this.renderer.dispose();
    }
    this.container.innerHTML = '';
  }
}
