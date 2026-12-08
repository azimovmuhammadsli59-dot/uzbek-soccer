import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioFX } from './audio.js';
import { initWelcomeScreen } from './auth.js';
import { GameControls } from './controls.js';
import { createSoccerBallTexture, detectSoftwareWebGL, FootballGameEngine } from './game-engine.js';
import { AGE_CATEGORIES, DIFFICULTY_LABELS, GAMES, MODE_LABELS, SHOP_ITEMS } from './games.js';
import { createProfileController } from './profile.js';
import { Storage } from './storage.js';

let appState = Storage.load();
let currentNav = 'home'; // home | all | new | popular | favorites | profile | settings
let currentAgeFilter = appState.profile.ageGroup || '10-15';
let currentCategoryFilter = 'all';
let searchQuery = '';
let showAllAges = false;

let heroRenderer = null;
let heroAnimId = 0;
let activeEngine = null;
let activeControls = null;
let currentGameConfig = null;

// ============================================================================
// Hero 3D Rotating Ball Showcase
// ============================================================================
function startHero3DBall() {
  const canvas = document.getElementById('hero-3d-ball-canvas');
  if (!canvas || window.innerWidth <= 860) return;
  stopHero3DBall();

  const isSoft = detectSoftwareWebGL();
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(260, rect.width || 420);
  const h = Math.max(240, rect.height || 340);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 50);
  camera.position.set(0, 0.4, 5.2);

  heroRenderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !isSoft });
  heroRenderer.setSize(w, h, false);
  heroRenderer.setPixelRatio(isSoft ? 1 : Math.min(window.devicePixelRatio, 2));
  heroRenderer.outputColorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(heroRenderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight(0x86efac, 0x052e16, 0.85));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(4, 6, 5);
  scene.add(key);

  const ballShop = SHOP_ITEMS.find((i) => i.id === appState.equipped.ball);
  const tex = createSoccerBallTexture(
    ballShop?.primaryColor || '#ffffff',
    ballShop?.secondaryColor || '#111827'
  );
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(1.18, 28, 22),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.12 })
  );
  scene.add(ball);

  // Floating stadium ring around ball
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.65, 0.035, 10, 48),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.7 })
  );
  ring.rotation.x = Math.PI * 0.38;
  scene.add(ring);

  const clock = new THREE.Clock();
  const tickHero = () => {
    if (!heroRenderer) return;
    const t = clock.getElapsedTime();
    ball.rotation.y = t * 0.7;
    ball.rotation.x = Math.sin(t * 0.45) * 0.2;
    ball.position.y = Math.sin(t * 1.6) * 0.14;
    ring.rotation.z = t * 0.3;
    heroRenderer.render(scene, camera);

    if (isSoft) {
      heroAnimId = window.setTimeout(tickHero, 100);
    } else {
      heroAnimId = requestAnimationFrame(tickHero);
    }
  };
  tickHero();
}

function stopHero3DBall() {
  cancelAnimationFrame(heroAnimId);
  clearTimeout(heroAnimId);
  if (heroRenderer) {
    heroRenderer.dispose();
    heroRenderer = null;
  }
}

// ============================================================================
// Procedural 3D-Perspective Thumbnail Renderer for 40 Game Cards
// ============================================================================
function drawGameThumbnail(canvas, game) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  // Sky / backdrop by environment
  const envThemes = {
    meadow: ['#38bdf8', '#22c55e', '#16a34a'],
    rainbow: ['#818cf8', '#34d399', '#16a34a'],
    magic: ['#1e1b4b', '#312e81', '#1e1b4b'],
    beach: ['#0ea5e9', '#fde047', '#eab308'],
    training: ['#0284c7', '#16a34a', '#15803d'],
    academy: ['#0369a1', '#15803d', '#166534'],
    indoor: ['#0f172a', '#0f766e', '#115e59'],
    street: ['#0f172a', '#1e293b', '#334155'],
    stadium: ['#09111a', '#14532d', '#166534'],
    championship: ['#030712', '#064e3b', '#047857']
  };
  const [sky, turf1, turf2] = envThemes[game.env] || envThemes.stadium;

  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.48);
  skyGrad.addColorStop(0, sky);
  skyGrad.addColorStop(1, '#09110d');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h * 0.48);

  // Stadium lights glow
  if (game.env === 'stadium' || game.env === 'championship' || game.env === 'street') {
    [w * 0.2, w * 0.8].forEach((lx) => {
      const g = ctx.createRadialGradient(lx, h * 0.14, 2, lx, h * 0.14, 48);
      g.addColorStop(0, 'rgba(255, 250, 210, 0.9)');
      g.addColorStop(1, 'rgba(255, 250, 210, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h * 0.5);
    });
  }

  // Perspective turf stripes
  const horizonY = h * 0.45;
  ctx.fillStyle = turf1;
  ctx.fillRect(0, horizonY, w, h - horizonY);
  ctx.fillStyle = turf2;
  for (let i = 0; i < 6; i += 2) {
    const y0 = horizonY + (i / 6) * (h - horizonY);
    const bandH = (h - horizonY) / 6;
    ctx.fillRect(0, y0, w, bandH);
  }

  // Field lines
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(w * 0.12, horizonY + 8, w * 0.76, h - horizonY - 14);

  // Goal frame in 3D perspective
  const gw = game.ageGroup === '3-5' ? w * 0.36 : w * 0.28;
  const gh = 34;
  const gx = (w - gw) / 2;
  const gy = horizonY - gh + 10;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(gx, gy, gw, gh);
  ctx.strokeStyle = game.env === 'rainbow' ? '#fbbf24' : '#f8fafc';
  ctx.lineWidth = 3;
  ctx.strokeRect(gx, gy, gw, gh);

  // Stylized ball in foreground
  const ballR = game.ageGroup === '3-5' ? 18 : 13;
  const bx = game.mode === 'goalkeeper' ? w * 0.36 : w * 0.5;
  const by = h * 0.76;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(bx, by + ballR + 2, ballR * 0.9, ballR * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();

  const bGrad = ctx.createRadialGradient(bx - 4, by - 4, 2, bx, by, ballR);
  bGrad.addColorStop(0, '#ffffff');
  bGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = bGrad;
  ctx.beginPath();
  ctx.arc(bx, by, ballR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(bx, by, ballR * 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Mode silhouette hint (keeper or stars)
  if (game.mode === 'dribbling' || game.mode === 'training') {
    ctx.fillStyle = '#facc15';
    [0.28, 0.72].forEach((rx) => {
      ctx.beginPath();
      ctx.arc(w * rx, h * 0.65, 6, 0, Math.PI * 2);
      ctx.fill();
    });
  } else {
    // Goalkeeper silhouette in goal
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(w / 2 - 6, gy + 12, 12, 20);
    ctx.beginPath();
    ctx.arc(w / 2, gy + 8, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ============================================================================
// Portal Rendering & Navigation
// ============================================================================
function renderPortal() {
  appState = Storage.load();
  const ageObj = AGE_CATEGORIES.find((a) => a.id === appState.profile.ageGroup);

  document.getElementById('hero-age-label').textContent = `Yosh toifasi: ${ageObj ? ageObj.label : appState.profile.ageGroup} · ${ageObj ? ageObj.title : ''}`;
  document.getElementById('hero-greeting').textContent = `Xush kelibsiz, ${appState.profile.name}!`;
  document.getElementById('hero-coins').textContent = String(appState.stats.coins);
  document.getElementById('hero-goals').textContent = String(appState.stats.totalGoals);
  document.getElementById('hero-wins').textContent = String(appState.stats.wins);
  document.getElementById('hero-matches').textContent = String(appState.stats.matchesCompleted);

  // Sync age switcher pills
  document.querySelectorAll('.age-tab-btn').forEach((btn) => {
    btn.classList.toggle('active', !showAllAges && btn.dataset.age === currentAgeFilter);
  });

  // View switching
  const catalogView = document.getElementById('view-catalog');
  const profileView = document.getElementById('view-profile');
  const isProfile = currentNav === 'profile' || currentNav === 'settings';

  catalogView.classList.toggle('hidden', isProfile);
  profileView.classList.toggle('hidden', !isProfile);

  // Nav active state
  document.querySelectorAll('.nav-link, .mobile-nav-item').forEach((el) => {
    el.classList.toggle('active', el.dataset.nav === currentNav);
  });

  if (isProfile) {
    profileController.render(appState);
  } else {
    renderGamesGrid();
  }
}

function getFilteredGames() {
  return GAMES.filter((g) => {
    if (currentNav === 'new' && !g.isNew) return false;
    if (currentNav === 'popular' && !g.isPopular) return false;
    if (currentNav === 'favorites' && !appState.favorites.includes(g.id)) return false;

    if (!showAllAges && currentNav !== 'all' && currentNav !== 'favorites') {
      if (g.ageGroup !== currentAgeFilter) return false;
    }

    if (currentCategoryFilter !== 'all' && g.filterCategory !== currentCategoryFilter) {
      return false;
    }

    if (searchQuery.trim().length > 0) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${g.title} ${g.description} ${MODE_LABELS[g.mode] || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

function renderGamesGrid() {
  const grid = document.getElementById('games-grid');
  const empty = document.getElementById('games-empty');
  const titleEl = document.getElementById('catalog-section-title');
  const metaEl = document.getElementById('catalog-section-meta');

  const list = getFilteredGames();
  const ageObj = AGE_CATEGORIES.find((a) => a.id === currentAgeFilter);

  if (currentNav === 'favorites') {
    titleEl.textContent = "Sevimli o'yinlaringiz";
  } else if (currentNav === 'new') {
    titleEl.textContent = "Yangi qo'shilgan 3D o'yinlar";
  } else if (currentNav === 'popular') {
    titleEl.textContent = "Eng mashhur futbol o'yinlari";
  } else if (showAllAges || currentNav === 'all') {
    titleEl.textContent = "Barcha yosh toifalaridagi o'yinlar";
  } else {
    titleEl.textContent = `${ageObj ? ageObj.label : ''} uchun futbol o'yinlari`;
  }

  metaEl.textContent = `${list.length} ta o'yin mavjud`;

  grid.innerHTML = '';
  if (list.length === 0) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  list.forEach((game) => {
    const isFav = appState.favorites.includes(game.id);
    const card = document.createElement('article');
    card.className = 'game-card';
    card.innerHTML = `
      <div class="game-card-thumb">
        <canvas class="game-card-canvas" width="320" height="200" aria-hidden="true"></canvas>
        <div class="game-card-scrim"></div>
        <button type="button" class="fav-toggle-btn ${isFav ? 'active' : ''}" aria-label="Sevimlilarga qo'shish">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
          </svg>
        </button>
      </div>
      <div class="game-card-body">
        <div class="game-card-kicker">
          <span>${MODE_LABELS[game.mode] || game.mode}</span>
          <span aria-hidden="true">·</span>
          <span>${DIFFICULTY_LABELS[game.difficulty] || game.difficulty}</span>
          <span aria-hidden="true">·</span>
          <span>${game.ageGroup} yosh</span>
        </div>
        <h3 class="game-card-title">${game.title}</h3>
        <p class="game-card-desc">${game.description}</p>
        <div class="game-card-footer">
          <span class="game-card-reward tabular-nums">+${game.rewardCoins} tanga</span>
          <button type="button" class="play-card-btn">O'ynash</button>
        </div>
      </div>
    `;

    const thumbCanvas = card.querySelector('.game-card-canvas');
    if (thumbCanvas) drawGameThumbnail(thumbCanvas, game);

    card.querySelector('.fav-toggle-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      AudioFX.playClick();
      appState = Storage.toggleFavorite(game.id);
      renderPortal();
    });

    card.querySelector('.play-card-btn').addEventListener('click', () => {
      AudioFX.playClick();
      openGameLauncher(game);
    });

    grid.appendChild(card);
  });
}

// ============================================================================
// 3D Game Launcher, HUD & Lifecycle
// ============================================================================
function openGameLauncher(game) {
  currentGameConfig = game;
  stopHero3DBall();

  const modal = document.getElementById('game-modal');
  const loadingOverlay = document.getElementById('game-loading-overlay');
  const startOverlay = document.getElementById('game-start-overlay');
  const pauseOverlay = document.getElementById('game-pause-overlay');
  const resultOverlay = document.getElementById('game-result-overlay');
  const hudTop = document.getElementById('game-hud-top');
  const bottomDock = document.getElementById('game-bottom-dock');
  const touchLayer = document.getElementById('touch-controls-layer');
  const managerBar = document.getElementById('manager-tactics-bar');
  const progressFill = document.getElementById('loading-progress-fill');

  modal.classList.remove('hidden');
  loadingOverlay.classList.remove('hidden');
  startOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  hudTop.classList.add('hidden');
  bottomDock.classList.add('hidden');
  touchLayer.classList.add('hidden');

  document.getElementById('loading-game-title').textContent = game.title;
  document.getElementById('loading-game-desc').textContent = `${MODE_LABELS[game.mode]} · 3D maydon tayyorlanmoqda`;
  progressFill.style.width = '30%';

  // Populate pre-match start card
  document.getElementById('start-mode-label').textContent = `${MODE_LABELS[game.mode]} · ${game.ageGroup} yosh`;
  document.getElementById('start-game-title').textContent = game.title;
  document.getElementById('start-game-objective').textContent = game.objectiveUz;

  const teamBox = document.getElementById('team-select-box');
  const showTeamSelect = ['three_vs_three', 'team_match', 'tournament', 'career', 'manager'].includes(game.mode);
  teamBox.classList.toggle('hidden', !showTeamSelect);

  const diffSelect = document.getElementById('difficulty-select-dropdown');
  diffSelect.value = game.difficulty;

  const hintEl = document.getElementById('start-controls-hint');
  if (game.mode === 'penalty' || game.mode === 'freekick' || game.mode === 'target_colors') {
    hintEl.innerHTML = '<span>Nishon: A / D yoki Sichqoncha</span><span aria-hidden="true">·</span><span>Zarba kuchi: Space (ushlab turing)</span>';
  } else if (game.mode === 'goalkeeper') {
    hintEl.innerHTML = '<span>Harakat: A / D</span><span aria-hidden="true">·</span><span>Sakrash (Seyv): Space</span>';
  } else {
    hintEl.innerHTML = '<span>Harakat: WASD / Strelkalar</span><span aria-hidden="true">·</span><span>Zarba: Space</span><span aria-hidden="true">·</span><span>Pas: E</span><span aria-hidden="true">·</span><span>Tezlik: Shift</span>';
  }

  window.setTimeout(() => {
    progressFill.style.width = '100%';
  }, 120);

  window.setTimeout(() => {
    loadingOverlay.classList.add('hidden');
    startOverlay.classList.remove('hidden');
  }, 360);

  // Start Match button
  document.getElementById('start-match-btn').onclick = () => {
    AudioFX.playClick();
    startOverlay.classList.add('hidden');
    launchThreeJSMatch(game, {
      teamId: document.getElementById('team-select-dropdown').value || 'uzbekistan',
      difficulty: diffSelect.value || game.difficulty,
      equipped: appState.equipped,
      graphicsQuality: appState.settings.graphics
    });
    hudTop.classList.remove('hidden');
    bottomDock.classList.remove('hidden');
    managerBar.classList.toggle('hidden', game.mode !== 'manager');

    // Touch controls visibility
    const touchPref = appState.settings.touchControls || 'auto';
    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const showTouch = touchPref === 'on' || (touchPref === 'auto' && hasTouch) || game.ageGroup === '3-5';
    touchLayer.classList.toggle('hidden', !showTouch);
  };

  document.getElementById('cancel-launch-btn').onclick = () => {
    AudioFX.playClick();
    closeGameModal();
  };
}

function launchThreeJSMatch(game, options) {
  if (activeEngine) {
    activeEngine.dispose();
    activeEngine = null;
  }
  if (activeControls) {
    activeControls.unbind();
  }

  const container = document.getElementById('game-canvas-container');
  activeControls = new GameControls();
  activeControls.bind(container);

  document.getElementById('hud-home-name').textContent =
    options.teamId === 'uzbekistan' ? 'UZB' : options.teamId.slice(0, 3).toUpperCase();
  document.getElementById('hud-away-name').textContent = 'RAQ';

  activeEngine = new FootballGameEngine(container, game, options, activeControls, {
    onHudUpdate(hud) {
      document.getElementById('hud-home-score').textContent = String(hud.homeScore);
      document.getElementById('hud-away-score').textContent = String(hud.awayScore);
      const mins = String(Math.floor(hud.timeLeft / 60)).padStart(2, '0');
      const secs = String(hud.timeLeft % 60).padStart(2, '0');
      document.getElementById('hud-timer').textContent = `${mins}:${secs}`;
      document.getElementById('hud-objective-status').textContent = hud.objectiveText;
    },
    onMatchEnd(summary) {
      showResultScreen(game, summary);
    }
  });

  activeEngine.init();
  activeEngine.start();
}

function showResultScreen(game, summary) {
  const resultOverlay = document.getElementById('game-result-overlay');
  const badgeEl = document.getElementById('result-badge');
  const titleEl = document.getElementById('result-title');
  const subEl = document.getElementById('result-subtitle');
  const nextBtn = document.getElementById('result-next-btn');

  // Persist stats & coins
  const saved = Storage.recordMatchResult({
    gameId: game.id,
    goalsScored: summary.homeScore,
    won: summary.won,
    coinsEarned: summary.coinsEarned,
    scorePoints: summary.points
  });
  appState = saved.state;

  badgeEl.textContent = summary.maxStages > 1 ? `Bosqich ${summary.stage}/${summary.maxStages}` : 'O‘yin yakunlandi';
  titleEl.textContent = summary.won ? "G'alaba!" : "Mag'lubiyat";

  let subText = summary.won
    ? 'Ajoyib o‘yin! Yangi rekord va tangalar qo‘shildi.'
    : 'Keyingi urinishda albatta g‘alaba qozonasiz!';
  if (saved.isNewRecord) {
    subText += ' Yangi shaxsiy rekord (+10 tanga)!';
  }
  subEl.textContent = subText;

  document.getElementById('result-score').textContent = `${summary.homeScore} : ${summary.awayScore}`;
  document.getElementById('result-coins').textContent = `+${summary.coinsEarned}`;
  document.getElementById('result-points').textContent = String(summary.points);

  nextBtn.classList.toggle('hidden', !summary.canAdvanceStage);
  nextBtn.onclick = () => {
    AudioFX.playClick();
    resultOverlay.classList.add('hidden');
    if (activeEngine) activeEngine.advanceStage();
  };

  document.getElementById('result-replay-btn').onclick = () => {
    AudioFX.playClick();
    resultOverlay.classList.add('hidden');
    if (activeEngine) activeEngine.restart();
  };

  document.getElementById('result-exit-btn').onclick = () => {
    AudioFX.playClick();
    closeGameModal();
  };

  resultOverlay.classList.remove('hidden');
}

function closeGameModal() {
  if (activeEngine) {
    activeEngine.dispose();
    activeEngine = null;
  }
  if (activeControls) {
    activeControls.unbind();
    activeControls = null;
  }
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
  document.getElementById('game-modal').classList.add('hidden');
  renderPortal();
  startHero3DBall();
}

// ============================================================================
// Wire Portal Events & Boot
// ============================================================================
const profileController = createProfileController({
  onStateChanged(newState) {
    appState = newState;
    currentAgeFilter = newState.profile.ageGroup || currentAgeFilter;
    startHero3DBall();
    renderPortal();
  },
  onSwitchAccount() {
    stopHero3DBall();
    document.getElementById('portal-shell').classList.add('hidden');
    welcomeController.show(appState.profile.name);
  }
});

const welcomeController = initWelcomeScreen((newState) => {
  appState = newState;
  currentAgeFilter = newState.profile.ageGroup || '10-15';
  showAllAges = false;
  currentNav = 'home';
  document.getElementById('portal-shell').classList.remove('hidden');
  renderPortal();
  startHero3DBall();
});

function wireGlobalEvents() {
  // Navigation
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      AudioFX.playClick();
      const target = btn.dataset.nav;
      currentNav = target;
      if (target === 'all') showAllAges = true;
      else if (target === 'home') showAllAges = false;

      if (target === 'profile') profileController.setTab('overview');
      if (target === 'settings') profileController.setTab('settings');

      document.getElementById('mobile-nav-drawer').classList.add('hidden');
      renderPortal();
    });
  });

  document.getElementById('brand-home-link').addEventListener('click', (e) => {
    e.preventDefault();
    AudioFX.playClick();
    currentNav = 'home';
    showAllAges = false;
    renderPortal();
  });

  document.getElementById('open-profile-cta').addEventListener('click', () => {
    AudioFX.playClick();
    currentNav = 'profile';
    profileController.setTab('overview');
    renderPortal();
  });

  document.getElementById('open-shop-shortcut').addEventListener('click', () => {
    AudioFX.playClick();
    currentNav = 'profile';
    profileController.setTab('shop');
    renderPortal();
  });

  document.getElementById('open-settings-shortcut').addEventListener('click', () => {
    AudioFX.playClick();
    currentNav = 'settings';
    profileController.setTab('settings');
    renderPortal();
  });

  document.getElementById('mobile-menu-toggle').addEventListener('click', () => {
    AudioFX.playClick();
    document.getElementById('mobile-nav-drawer').classList.toggle('hidden');
  });

  document.getElementById('quick-play-btn').addEventListener('click', () => {
    AudioFX.playClick();
    const list = getFilteredGames();
    const pick = list[0] || GAMES[0];
    if (pick) openGameLauncher(pick);
  });

  // Age switcher tabs
  document.querySelectorAll('.age-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      AudioFX.playClick();
      showAllAges = false;
      if (currentNav === 'all') currentNav = 'home';
      currentAgeFilter = btn.dataset.age;
      renderPortal();
    });
  });

  document.getElementById('view-all-ages-btn').addEventListener('click', () => {
    AudioFX.playClick();
    showAllAges = !showAllAges;
    document.getElementById('view-all-ages-btn').textContent = showAllAges
      ? "Faqat yoshimga mos o'yinlar"
      : "Barcha 40+ o'yinlarni ko'rish";
    renderPortal();
  });

  // Search & category filter
  document.getElementById('game-search-input').addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderGamesGrid();
  });

  document.querySelectorAll('.filter-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      AudioFX.playClick();
      currentCategoryFilter = btn.dataset.filter;
      document.querySelectorAll('.filter-tab').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderGamesGrid();
    });
  });

  document.getElementById('reset-filters-btn').addEventListener('click', () => {
    AudioFX.playClick();
    searchQuery = '';
    currentCategoryFilter = 'all';
    document.getElementById('game-search-input').value = '';
    document.querySelectorAll('.filter-tab').forEach((b) => b.classList.toggle('active', b.dataset.filter === 'all'));
    renderGamesGrid();
  });

  // In-game HUD controls
  document.getElementById('toggle-dock-btn').addEventListener('click', () => {
    document.getElementById('game-bottom-dock').classList.toggle('collapsed');
  });

  document.getElementById('hud-pause-btn').addEventListener('click', () => {
    if (!activeEngine) return;
    AudioFX.playClick();
    activeEngine.setPaused(true);
    document.getElementById('pause-game-name').textContent = currentGameConfig?.title || '';
    document.getElementById('game-pause-overlay').classList.remove('hidden');
  });

  document.getElementById('resume-match-btn').addEventListener('click', () => {
    AudioFX.playClick();
    document.getElementById('game-pause-overlay').classList.add('hidden');
    if (activeEngine) activeEngine.setPaused(false);
  });

  const restartHandler = () => {
    AudioFX.playClick();
    document.getElementById('game-pause-overlay').classList.add('hidden');
    if (activeEngine) activeEngine.restart();
  };
  document.getElementById('hud-restart-btn').addEventListener('click', restartHandler);
  document.getElementById('pause-restart-btn').addEventListener('click', restartHandler);

  document.getElementById('hud-camera-btn').addEventListener('click', () => {
    AudioFX.playClick();
    if (activeEngine) activeEngine.cycleCamera();
  });

  document.getElementById('hud-sound-btn').addEventListener('click', (e) => {
    const state = Storage.load();
    const next = !state.settings.sfx;
    const updated = Storage.updateSettings({ sfx: next });
    AudioFX.setSettings(updated.settings);
    e.currentTarget.textContent = next ? 'Ovoz: Yoq' : "Ovoz: O'ch";
    if (next) AudioFX.playClick();
  });

  document.getElementById('hud-fullscreen-btn').addEventListener('click', () => {
    const modal = document.getElementById('game-modal');
    if (!document.fullscreenElement) {
      modal.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  document.getElementById('hud-exit-btn').addEventListener('click', () => {
    AudioFX.playClick();
    closeGameModal();
  });
  document.getElementById('pause-exit-btn').addEventListener('click', () => {
    AudioFX.playClick();
    closeGameModal();
  });

  // Manager tactics buttons
  document.querySelectorAll('.tactic-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      AudioFX.playClick();
      document.querySelectorAll('.tactic-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      if (activeEngine) activeEngine.setTactic(btn.dataset.tactic);
    });
  });
}

function bootstrap() {
  AudioFX.setSettings(appState.settings);
  wireGlobalEvents();

  if (appState.profile.registered && appState.profile.name && appState.profile.ageGroup) {
    currentAgeFilter = appState.profile.ageGroup;
    document.getElementById('portal-shell').classList.remove('hidden');
    renderPortal();
    startHero3DBall();
  } else {
    welcomeController.show();
  }
}

bootstrap();
