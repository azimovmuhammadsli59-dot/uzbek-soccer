const STORAGE_KEY = 'uz_soccer_games_profile_v1';

const DEFAULT_STATE = {
  profile: {
    name: '',
    ageGroup: '',
    registered: false,
    createdAt: null
  },
  stats: {
    gamesPlayed: 0,
    totalGoals: 0,
    matchesCompleted: 0,
    wins: 0,
    losses: 0,
    coins: 50,
    bestScores: {},
    playedGameIds: []
  },
  favorites: [],
  unlockedItems: ['ball_classic', 'kit_uzbekistan', 'stadium_classic', 'trail_none'],
  equipped: {
    ball: 'ball_classic',
    kit: 'kit_uzbekistan',
    stadium: 'stadium_classic',
    trail: 'trail_none'
  },
  achievements: [],
  settings: {
    sfx: true,
    music: false,
    graphics: 'auto',
    touchControls: 'auto'
  }
};

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

export const Storage = {
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return cloneDefaults();
      const parsed = JSON.parse(raw);
      const defaults = cloneDefaults();
      return {
        profile: { ...defaults.profile, ...(parsed.profile || {}) },
        stats: {
          ...defaults.stats,
          ...(parsed.stats || {}),
          bestScores: { ...(parsed.stats?.bestScores || {}) },
          playedGameIds: Array.isArray(parsed.stats?.playedGameIds) ? parsed.stats.playedGameIds : []
        },
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
        unlockedItems: Array.isArray(parsed.unlockedItems)
          ? Array.from(new Set([...defaults.unlockedItems, ...parsed.unlockedItems]))
          : defaults.unlockedItems,
        equipped: { ...defaults.equipped, ...(parsed.equipped || {}) },
        achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
        settings: { ...defaults.settings, ...(parsed.settings || {}) }
      };
    } catch {
      return cloneDefaults();
    }
  },

  save(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors gracefully
    }
  },

  setProfile(name, ageGroup) {
    const state = this.load();
    state.profile.name = name.trim();
    state.profile.ageGroup = ageGroup;
    state.profile.registered = true;
    if (!state.profile.createdAt) {
      state.profile.createdAt = new Date().toISOString();
    }
    this.save(state);
    return state;
  },

  clearRegistration() {
    const state = this.load();
    state.profile.registered = false;
    this.save(state);
    return state;
  },

  toggleFavorite(gameId) {
    const state = this.load();
    const idx = state.favorites.indexOf(gameId);
    if (idx === -1) {
      state.favorites.push(gameId);
    } else {
      state.favorites.splice(idx, 1);
    }
    this.save(state);
    return state;
  },

  updateSettings(partial) {
    const state = this.load();
    state.settings = { ...state.settings, ...partial };
    this.save(state);
    return state;
  },

  recordMatchResult({ gameId, goalsScored, won, coinsEarned, scorePoints }) {
    const state = this.load();
    state.stats.gamesPlayed += 1;
    state.stats.matchesCompleted += 1;
    state.stats.totalGoals += Math.max(0, goalsScored);
    if (won) {
      state.stats.wins += 1;
    } else {
      state.stats.losses += 1;
    }
    state.stats.coins += Math.max(0, coinsEarned);

    if (!state.stats.playedGameIds.includes(gameId)) {
      state.stats.playedGameIds.push(gameId);
    }

    const prevBest = state.stats.bestScores[gameId] || 0;
    const isNewRecord = scorePoints > prevBest;
    if (isNewRecord) {
      state.stats.bestScores[gameId] = scorePoints;
      state.stats.coins += 10; // Rekord uchun qo'shimcha tanga
    }

    // Check achievements
    const newlyUnlocked = [];
    const unlock = (id) => {
      if (!state.achievements.includes(id)) {
        state.achievements.push(id);
        newlyUnlocked.push(id);
      }
    };

    if (state.stats.matchesCompleted >= 1) unlock('first_match');
    if (state.stats.totalGoals >= 1) unlock('first_goal');
    if (state.stats.totalGoals >= 10) unlock('ten_goals');
    if (state.stats.totalGoals >= 25) unlock('sharpshooter');
    if (state.stats.wins >= 1) unlock('first_win');
    if (state.stats.wins >= 5) unlock('champion_five');
    if (state.stats.playedGameIds.length >= 5) unlock('explorer_five');
    if (state.stats.coins >= 200) unlock('rich_club');

    this.save(state);
    return { state, isNewRecord, newlyUnlocked };
  },

  buyOrEquipItem(item) {
    const state = this.load();
    if (state.unlockedItems.includes(item.id)) {
      state.equipped[item.category] = item.id;
      this.save(state);
      return { ok: true, action: 'equipped', state };
    }
    if (state.stats.coins < item.price) {
      return { ok: false, reason: 'Tanga yetarli emas', state };
    }
    state.stats.coins -= item.price;
    state.unlockedItems.push(item.id);
    state.equipped[item.category] = item.id;
    this.save(state);
    return { ok: true, action: 'bought', state };
  }
};
