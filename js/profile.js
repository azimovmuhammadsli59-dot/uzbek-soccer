import { AudioFX } from './audio.js';
import { ACHIEVEMENTS, AGE_CATEGORIES, GAMES, SHOP_ITEMS } from './games.js';
import { Storage } from './storage.js';

export function createProfileController({ onStateChanged, onSwitchAccount }) {
  const overviewTab = document.getElementById('profile-tab-overview');
  const shopTab = document.getElementById('profile-tab-shop');
  const settingsTab = document.getElementById('profile-tab-settings');
  const subtabBtns = Array.from(document.querySelectorAll('.subtab-btn'));

  const editToggleBtn = document.getElementById('edit-profile-toggle');
  const editForm = document.getElementById('edit-profile-form');
  const editNameInput = document.getElementById('edit-name-input');
  const editAgeSelect = document.getElementById('edit-age-select');
  const cancelEditBtn = document.getElementById('cancel-edit-profile');

  const sfxBtn = document.getElementById('toggle-sfx-btn');
  const musicBtn = document.getElementById('toggle-music-btn');
  const graphicsSelect = document.getElementById('graphics-quality-select');
  const touchSelect = document.getElementById('touch-controls-select');
  const switchBtn = document.getElementById('switch-account-btn');

  let activeTab = 'overview';

  function setTab(tab) {
    activeTab = tab;
    subtabBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.profileTab === tab);
    });
    overviewTab.classList.toggle('hidden', tab !== 'overview');
    shopTab.classList.toggle('hidden', tab !== 'shop');
    settingsTab.classList.toggle('hidden', tab !== 'settings');
    render(Storage.load());
  }

  subtabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      AudioFX.playClick();
      setTab(btn.dataset.profileTab);
    });
  });

  editToggleBtn.addEventListener('click', () => {
    AudioFX.playClick();
    const state = Storage.load();
    editNameInput.value = state.profile.name;
    editAgeSelect.value = state.profile.ageGroup;
    editForm.classList.toggle('hidden');
  });

  cancelEditBtn.addEventListener('click', () => {
    AudioFX.playClick();
    editForm.classList.add('hidden');
  });

  editForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const newName = editNameInput.value.trim();
    if (newName.length < 2) return;
    const newState = Storage.setProfile(newName, editAgeSelect.value);
    editForm.classList.add('hidden');
    AudioFX.playCoin();
    render(newState);
    onStateChanged(newState);
  });

  sfxBtn.addEventListener('click', () => {
    const state = Storage.load();
    const next = !state.settings.sfx;
    const updated = Storage.updateSettings({ sfx: next });
    AudioFX.setSettings(updated.settings);
    if (next) AudioFX.playClick();
    renderSettings(updated);
  });

  musicBtn.addEventListener('click', () => {
    const state = Storage.load();
    const next = !state.settings.music;
    const updated = Storage.updateSettings({ music: next });
    AudioFX.setSettings(updated.settings);
    AudioFX.playClick();
    renderSettings(updated);
  });

  graphicsSelect.addEventListener('change', () => {
    const updated = Storage.updateSettings({ graphics: graphicsSelect.value });
    AudioFX.playClick();
    renderSettings(updated);
  });

  touchSelect.addEventListener('change', () => {
    const updated = Storage.updateSettings({ touchControls: touchSelect.value });
    AudioFX.playClick();
    renderSettings(updated);
  });

  switchBtn.addEventListener('click', () => {
    AudioFX.playClick();
    Storage.clearRegistration();
    onSwitchAccount();
  });

  function render(state) {
    const ageObj = AGE_CATEGORIES.find((a) => a.id === state.profile.ageGroup);
    document.getElementById('profile-avatar-initial').textContent = (state.profile.name[0] || 'F').toUpperCase();
    document.getElementById('profile-display-name').textContent = state.profile.name || 'Futbolchi';
    document.getElementById('profile-display-age').textContent = `Yosh toifasi: ${ageObj ? ageObj.label : state.profile.ageGroup} (${ageObj ? ageObj.title : ''})`;
    document.getElementById('profile-coins').textContent = String(state.stats.coins);
    document.getElementById('shop-coins').textContent = String(state.stats.coins);

    renderOverview(state);
    renderShop(state);
    renderSettings(state);
  }

  function renderOverview(state) {
    const s = state.stats;
    const winRate = s.matchesCompleted > 0 ? Math.round((s.wins / s.matchesCompleted) * 100) : 0;
    const statsGrid = document.getElementById('profile-stats-grid');
    const items = [
      { label: "O'ynalgan o'yinlar", value: s.gamesPlayed },
      { label: 'Jami gollar', value: s.totalGoals },
      { label: "Yakunlangan o'yinlar", value: s.matchesCompleted },
      { label: "G'alabalar", value: s.wins },
      { label: "Mag'lubiyatlar", value: s.losses },
      { label: "G'alaba foizi", value: `${winRate}%` },
      { label: "Sevimli o'yinlar", value: state.favorites.length },
      { label: 'Yutuqlar', value: `${state.achievements.length}/${ACHIEVEMENTS.length}` }
    ];

    statsGrid.innerHTML = items
      .map(
        (it) => `
      <div class="stat-card">
        <span class="stat-label">${it.label}</span>
        <span class="stat-card-value tabular-nums">${it.value}</span>
      </div>
    `
      )
      .join('');

    // Best Scores
    const bestEl = document.getElementById('best-scores-list');
    const entries = Object.entries(s.bestScores)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    if (entries.length === 0) {
      bestEl.innerHTML = '<p class="section-meta">Hali o‘yin natijalari qayd etilmagan. Birinchi o‘yinni boshlang!</p>';
    } else {
      bestEl.innerHTML = entries
        .map(([gameId, score]) => {
          const g = GAMES.find((item) => item.id === gameId);
          return `
          <div class="record-row">
            <div>
              <div class="achievement-title">${g ? g.title : gameId}</div>
              <div class="achievement-desc">${g ? g.ageGroup + ' yosh' : ''}</div>
            </div>
            <span class="achievement-state tabular-nums">${score} ball</span>
          </div>
        `;
        })
        .join('');
    }

    // Achievements
    const achEl = document.getElementById('achievements-list');
    achEl.innerHTML = ACHIEVEMENTS.map((ach) => {
      const unlocked = state.achievements.includes(ach.id);
      return `
        <div class="achievement-row ${unlocked ? '' : 'locked'}">
          <div>
            <div class="achievement-title">${ach.title}</div>
            <div class="achievement-desc">${ach.desc}</div>
          </div>
          <span class="achievement-state">${unlocked ? 'Ochildi' : 'Qulflangan'}</span>
        </div>
      `;
    }).join('');
  }

  function renderShop(state) {
    const grid = document.getElementById('shop-items-grid');
    grid.innerHTML = '';

    SHOP_ITEMS.forEach((item) => {
      const unlocked = state.unlockedItems.includes(item.id);
      const equipped = state.equipped[item.category] === item.id;
      const card = document.createElement('div');
      card.className = `shop-card ${equipped ? 'equipped' : ''}`;

      let btnText = `Olish (${item.price})`;
      if (equipped) btnText = 'Tanlangan';
      else if (unlocked) btnText = 'Tanlash';

      card.innerHTML = `
        <div class="shop-swatch" style="background: ${item.swatchBg};">${item.typeLabel}</div>
        <div class="shop-item-type">${item.typeLabel}</div>
        <h3 class="shop-item-name">${item.name}</h3>
        <p class="shop-item-desc">${item.description}</p>
        <div class="shop-action-row">
          <span class="shop-price tabular-nums">${item.price === 0 ? 'Bepul' : `${item.price} tanga`}</span>
          <button type="button" class="${equipped ? 'secondary-btn' : 'primary-btn'}" ${equipped ? 'disabled' : ''}>
            ${btnText}
          </button>
        </div>
      `;

      const btn = card.querySelector('button');
      if (btn && !equipped) {
        btn.addEventListener('click', () => {
          const res = Storage.buyOrEquipItem(item);
          if (!res.ok) {
            AudioFX.playSave();
            btn.textContent = 'Tanga yetmaydi';
            window.setTimeout(() => renderShop(res.state), 900);
            return;
          }
          AudioFX.playCoin();
          render(res.state);
          onStateChanged(res.state);
        });
      }

      grid.appendChild(card);
    });
  }

  function renderSettings(state) {
    sfxBtn.setAttribute('aria-pressed', String(state.settings.sfx));
    sfxBtn.textContent = state.settings.sfx ? 'Yoqilgan' : "O'chirilgan";

    musicBtn.setAttribute('aria-pressed', String(state.settings.music));
    musicBtn.textContent = state.settings.music ? 'Yoqilgan' : "O'chirilgan";

    graphicsSelect.value = state.settings.graphics || 'auto';
    touchSelect.value = state.settings.touchControls || 'auto';
  }

  return {
    setTab,
    render
  };
}
