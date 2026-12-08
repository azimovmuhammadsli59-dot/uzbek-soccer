import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioFX } from './audio.js';
import { createSoccerBallTexture, detectSoftwareWebGL } from './game-engine.js';
import { AGE_CATEGORIES } from './games.js';
import { Storage } from './storage.js';

let welcomeRenderer = null;
let welcomeAnimId = 0;

function stopWelcome3D() {
  cancelAnimationFrame(welcomeAnimId);
  clearTimeout(welcomeAnimId);
  if (welcomeRenderer) {
    welcomeRenderer.dispose();
    welcomeRenderer = null;
  }
}

function startWelcome3D() {
  const canvas = document.getElementById('welcome-3d-canvas');
  if (!canvas) return;
  stopWelcome3D();

  const isSoft = detectSoftwareWebGL();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0.8, 7.5);

  welcomeRenderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !isSoft });
  welcomeRenderer.setSize(window.innerWidth, window.innerHeight);
  welcomeRenderer.setPixelRatio(isSoft ? 1 : Math.min(window.devicePixelRatio, 2));
  welcomeRenderer.outputColorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(welcomeRenderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight(0x86efac, 0x052e16, 0.8));
  const dir = new THREE.DirectionalLight(0xffffff, 1.3);
  dir.position.set(5, 8, 6);
  scene.add(dir);

  const ballTex = createSoccerBallTexture('#ffffff', '#111827');
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 28, 22),
    new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.35, metalness: 0.08 })
  );
  ball.position.set(0, 1.8, -2);
  scene.add(ball);

  const clock = new THREE.Clock();
  const renderFrame = () => {
    if (!welcomeRenderer) return;
    const t = clock.getElapsedTime();
    ball.rotation.y = t * 0.65;
    ball.rotation.x = Math.sin(t * 0.5) * 0.25;
    ball.position.y = 1.75 + Math.sin(t * 1.4) * 0.22;
    welcomeRenderer.render(scene, camera);

    if (isSoft) {
      welcomeAnimId = window.setTimeout(renderFrame, 100);
    } else {
      welcomeAnimId = requestAnimationFrame(renderFrame);
    }
  };
  renderFrame();
}

export function initWelcomeScreen(onRegistered) {
  const welcomeEl = document.getElementById('welcome-screen');
  const ageStepEl = document.getElementById('age-step');
  const nameStepEl = document.getElementById('name-step');
  const ageGridEl = document.getElementById('age-cards-grid');
  const previewEl = document.getElementById('selected-age-preview');
  const nameForm = document.getElementById('name-form');
  const nameInput = document.getElementById('player-name-input');
  const nameError = document.getElementById('name-error');
  const backBtn = document.getElementById('back-to-age-btn');

  let selectedAge = null;

  function renderAgeCards() {
    ageGridEl.innerHTML = '';
    AGE_CATEGORIES.forEach((cat) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'age-card';
      card.setAttribute('role', 'listitem');
      card.innerHTML = `
        <div class="age-card-visual">
          <img src="${cat.image}" alt="${cat.label} futbol" class="age-card-img" referrerpolicy="no-referrer" />
          <div class="age-card-scrim"></div>
          <canvas class="age-card-3d-badge" width="54" height="54" aria-hidden="true"></canvas>
        </div>
        <div class="age-card-body">
          <h2 class="age-card-range">${cat.label}</h2>
          <div class="age-card-meta">${cat.title} · 10 ta o'yin</div>
          <p class="age-card-desc">${cat.description}</p>
          <span class="age-card-cta">
            <span>Tanlash</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
          </span>
        </div>
      `;

      // Draw crisp 3D-shaded football badge on each card canvas
      const badgeCanvas = card.querySelector('.age-card-3d-badge');
      if (badgeCanvas) {
        draw3DBallBadge(badgeCanvas, cat.ballColors);
      }

      card.addEventListener('click', () => {
        AudioFX.playClick();
        selectedAge = cat;
        previewEl.textContent = `Tanlangan toifa: ${cat.label} (${cat.title})`;
        ageStepEl.classList.add('hidden');
        nameStepEl.classList.remove('hidden');
        nameError.classList.add('hidden');
        nameInput.focus();
      });

      ageGridEl.appendChild(card);
    });
  }

  backBtn.onclick = () => {
    AudioFX.playClick();
    nameStepEl.classList.add('hidden');
    ageStepEl.classList.remove('hidden');
  };

  nameForm.onsubmit = (e) => {
    e.preventDefault();
    const raw = nameInput.value.trim();
    if (raw.length < 2) {
      nameError.textContent = "Iltimos, kamida 2 ta harfdan iborat ism kiriting.";
      nameError.classList.remove('hidden');
      nameInput.focus();
      return;
    }
    if (!selectedAge) {
      ageStepEl.classList.remove('hidden');
      nameStepEl.classList.add('hidden');
      return;
    }
    AudioFX.playWhistle('start');
    const savedState = Storage.setProfile(raw, selectedAge.id);
    stopWelcome3D();
    welcomeEl.classList.add('hidden');
    onRegistered(savedState);
  };

  return {
    show(prefillName = '') {
      renderAgeCards();
      nameInput.value = prefillName;
      ageStepEl.classList.remove('hidden');
      nameStepEl.classList.add('hidden');
      welcomeEl.classList.remove('hidden');
      startWelcome3D();
    },
    hide() {
      stopWelcome3D();
      welcomeEl.classList.add('hidden');
    }
  };
}

function draw3DBallBadge(canvas, colors) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const r = 18;

  ctx.clearRect(0, 0, w, h);
  const grad = ctx.createRadialGradient(cx - 5, cy - 6, 3, cx, cy, r);
  grad.addColorStop(0, colors[0] || '#ffffff');
  grad.addColorStop(0.7, colors[1] || '#cbd5e1');
  grad.addColorStop(1, '#0f172a');

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Center pentagon patch
  ctx.fillStyle = colors[2] || '#111827';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
    const px = cx + Math.cos(a) * 7;
    const py = cy + Math.sin(a) * 7;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}
