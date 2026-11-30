/**
 * Core Game Simulation:
 * - Three.js 60-FPS offline engine: PUBG-style 3D Offline Lobby + 6 Optimized Arenas
 * - Mode 1 (ONLY 'original' / Bottle Arena): Dedicated 15-Round Spin The Bottle
 * - Mode 2 (desert, jungle, snow, city, lava): 10 or 15-Round Tactical Gun Fight (NO bottle)
 * - 200 HP Health System + Head (100%) / Body (60%) / Leg (30%) Hit Location Damage
 * - AI Bot Difficulty (NORMAL / HARD / ULTRA) + Scope (1x, 2x, 4x, 6x, 8x) + 1-200 Sensitivities + Gyroscope
 */
(function () {
  const SAVE_KEY = 'spin_bottle_arena_save_v1';

  const SCOPE_FOV_MAP = { 1: 50, 2: 38, 4: 26, 6: 18, 8: 12 };
  const SCOPE_BACK_DIST = { 1: 3.1, 2: 2.55, 4: 1.95, 6: 1.6, 8: 1.35 };
  const SCOPE_SENS_DAMP = { 1: 0.95, 2: 0.78, 4: 0.56, 6: 0.4, 8: 0.28 };

  const BOT_DIFFICULTIES = {
    normal: {
      id: 'normal',
      label: 'NORMAL',
      spreadMult: 1.55,
      headshotBias: 0.08,
      fireChance: 0.42,
      speedMult: 0.88,
      damageMult: 0.72,
      strafeChance: 0.25,
      aimJitter: 0.95
    },
    hard: {
      id: 'hard',
      label: 'HARD',
      spreadMult: 0.92,
      headshotBias: 0.24,
      fireChance: 0.68,
      speedMult: 1.05,
      damageMult: 1.0,
      strafeChance: 0.55,
      aimJitter: 0.55
    },
    ultra: {
      id: 'ultra',
      label: 'ULTRA',
      spreadMult: 0.52,
      headshotBias: 0.45,
      fireChance: 0.9,
      speedMult: 1.22,
      damageMult: 1.25,
      strafeChance: 0.85,
      aimJitter: 0.28
    }
  };

  function clampSensitivity(val, fallback = 100) {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    // Migrate legacy 0.15..2.5 decimal scale into 1..200 scale
    const scaled = num <= 5 ? Math.round(num * 100) : Math.round(num);
    return Math.max(1, Math.min(200, scaled));
  }

  class ArenaGame {
    constructor(canvas, uiCallbacks) {
      this.canvas = canvas;
      this.ui = uiCallbacks;

      this.loadProgress();
      this.initThree();
      this.lobbyStage = window.ArenaBuilder.createLobbyStage(this.scene);
      this.arena = null;
      this.fx = new window.EffectsPool(this.scene);

      this.screenMode = 'LOBBY'; // LOBBY | MATCH
      this.lobbyYaw = 0.28;

      this.player = null;
      this.bots = [];
      this.nextBotSeq = 1;
      this.initPlayerOnLobby();

      this.input = {
        joyX: 0,
        joyY: 0,
        firing: false,
        jumpQueued: false,
        punchQueued: false
      };

      // Match & Round State Machine
      this.matchMode = 'SPIN_BOTTLE'; // SPIN_BOTTLE | GUN_FIGHT
      this.maxRounds = 15;
      this.state = 'WAITING'; // WAITING | SPINNING | HEAD_START | HUNT | GF_INTRO | GF_FIGHT | ROUND_OVER | MATCH_OVER
      this.stateTimer = 0;
      this.roundNumber = 1;
      this.roundKills = 0;
      this.roundExpGained = 0;
      this.roundCoinsGained = 0;

      this.matchWins = 0;
      this.matchKills = 0;
      this.matchHeadshots = 0;
      this.matchExp = 0;
      this.matchCoins = 0;

      this.bottleAngle = 0;
      this.bottleOmega = 0;
      this.lastTickStep = 0;
      this.spinLockAngleStart = 0;
      this.spinLockAngleTarget = 0;
      this.spinEaseTimer = 0;
      this.hunterChar = null;
      this.hunterKiller = null;
      this.lastCountdownBeep = 0;

      // Camera, ADS Scope & recoil state
      this.adsActive = false;
      this.currentFov = 62;
      this.bloom = 0;
      this.recoilPitch = 0;
      this.cameraShake = 0;

      this.botChurnTimer = 18 + Math.random() * 14;

      this._v1 = new THREE.Vector3();
      this._v2 = new THREE.Vector3();
      this._v3 = new THREE.Vector3();
      this._camDir = new THREE.Vector3();
      this._rayOrigin = new THREE.Vector3();

      this.elapsed = 0;
      this.lastFrameTime = performance.now();
      this._running = true;

      this.syncNativeGyro();
      this.syncAllHud();
    }

    loadProgress() {
      const defaultUnlocked = {};
      const defaultEquipped = {};
      for (const w of window.WeaponCatalog.WEAPONS) {
        defaultUnlocked[w.id] = ['default'];
        defaultEquipped[w.id] = 'default';
      }

      const defaultProfile = {
        registered: false,
        name: 'Player',
        age: 18,
        gender: 'Prefer not to say',
        createdAt: null
      };

      const defaultSettings = {
        cameraSensitivity: 100,
        aimSensitivity: 80,
        scopeSensitivity: 55,
        gyroSensitivity: 100,
        scopeEnabled: true,
        scopeZoom: 2,
        gyroEnabled: false,
        botDifficulty: 'normal',
        aimAssist: true,
        sfxVol: 0.8,
        musicVol: 0.45,
        muted: false,
        quality: 'medium',
        autoSpin: true
      };

      const defaults = {
        level: 1,
        exp: 0,
        coins: 100,
        lastWeapon: 'ar1',
        selectedMap: 'original',
        selectedCharacter: 'vanguard',
        gunFightRounds: 10,
        unlockedSkins: defaultUnlocked,
        equippedSkins: defaultEquipped,
        totalKills: 0,
        totalHeadshots: 0,
        totalSurvived: 0,
        totalMatches: 0,
        hudLayout: null,
        profile: defaultProfile,
        settings: defaultSettings
      };

      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          const ps = parsed.settings || {};
          const rawCam = ps.cameraSensitivity !== undefined ? ps.cameraSensitivity : ps.sensitivity;

          this.save = {
            ...defaults,
            ...parsed,
            profile: { ...defaultProfile, ...(parsed.profile || {}) },
            unlockedSkins: { ...defaultUnlocked, ...(parsed.unlockedSkins || {}) },
            equippedSkins: { ...defaultEquipped, ...(parsed.equippedSkins || {}) },
            settings: {
              ...defaultSettings,
              ...ps,
              cameraSensitivity: clampSensitivity(rawCam, 100),
              aimSensitivity: clampSensitivity(ps.aimSensitivity, 80),
              scopeSensitivity: clampSensitivity(ps.scopeSensitivity, 55),
              gyroSensitivity: clampSensitivity(ps.gyroSensitivity, 100),
              scopeEnabled: ps.scopeEnabled !== undefined ? !!ps.scopeEnabled : true,
              botDifficulty: BOT_DIFFICULTIES[ps.botDifficulty] ? ps.botDifficulty : 'normal'
            }
          };
        } else {
          this.save = defaults;
        }
      } catch (_) {
        this.save = defaults;
      }

      if (!window.WeaponCatalog.WEAPON_MAP[this.save.lastWeapon]) {
        this.save.lastWeapon = 'ar1';
      }
      if (this.save.selectedMap !== 'random' && !window.ArenaBuilder.MAP_THEMES[this.save.selectedMap]) {
        this.save.selectedMap = 'original';
      }
      if (!window.CharacterFactory.PLAYER_CHAR_MAP[this.save.selectedCharacter]) {
        this.save.selectedCharacter = 'vanguard';
      }
      this.save.gunFightRounds = this.save.gunFightRounds === 15 ? 15 : 10;
      if (!SCOPE_FOV_MAP[this.save.settings.scopeZoom]) {
        this.save.settings.scopeZoom = 2;
      }

      window.SoundEngine.setVolumes({
        muted: this.save.settings.muted,
        sfxVol: this.save.settings.sfxVol,
        musicVol: this.save.settings.musicVol
      });
    }

    persistProgress() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.save));
      } catch (_) {}
    }

    setPlayerProfile({ name, age, gender }) {
      const cleanName = String(name || '').trim().slice(0, 16) || 'Player';
      const cleanAge = Math.max(5, Math.min(120, parseInt(age, 10) || 18));
      this.save.profile = {
        registered: true,
        name: cleanName,
        age: cleanAge,
        gender: gender || 'Prefer not to say',
        createdAt: this.save.profile.createdAt || Date.now()
      };
      if (this.player) {
        this.player.name = cleanName;
      }
      this.persistProgress();
      this.ui.refreshLobbyUi();
    }

    selectCharacter(charId) {
      const preset = window.CharacterFactory.PLAYER_CHAR_MAP[charId];
      if (!preset) return;
      this.save.selectedCharacter = charId;
      if (this.player) {
        this.player.setCharacterAppearance(preset);
      }
      this.persistProgress();
      window.SoundEngine.playSwitch();
      this.ui.refreshLobbyUi();
    }

    selectMap(mapId) {
      this.save.selectedMap = mapId;
      this.persistProgress();
      this.ui.refreshLobbyUi();
    }

    setGunFightRounds(rounds) {
      this.save.gunFightRounds = rounds === 15 ? 15 : 10;
      this.persistProgress();
      this.ui.refreshLobbyUi();
    }

    setBotDifficulty(diffId) {
      if (!BOT_DIFFICULTIES[diffId]) return;
      this.save.settings.botDifficulty = diffId;
      this.persistProgress();
      this.ui.syncSettingsInputs();
      this.ui.refreshLobbyUi();
    }

    getBotDifficultyConfig() {
      return BOT_DIFFICULTIES[this.save.settings.botDifficulty] || BOT_DIFFICULTIES.normal;
    }

    getCompatibleScopes(weaponId = this.player ? this.player.weaponId : this.save.lastWeapon) {
      const spec = window.WeaponCatalog.WEAPON_MAP[weaponId];
      return (spec && spec.compatibleScopes) ? spec.compatibleScopes : [1, 2];
    }

    getClampedScopeZoom(weaponId = this.player ? this.player.weaponId : this.save.lastWeapon) {
      const allowed = this.getCompatibleScopes(weaponId);
      const desired = this.save.settings.scopeZoom || 2;
      if (allowed.includes(desired)) return desired;
      let best = allowed[0];
      let bestDiff = Math.abs(best - desired);
      for (const z of allowed) {
        const d = Math.abs(z - desired);
        if (d < bestDiff) {
          best = z;
          bestDiff = d;
        }
      }
      return best;
    }

    resetProgress() {
      this.save.level = 1;
      this.save.exp = 0;
      this.save.coins = 100;
      this.save.totalKills = 0;
      this.save.totalHeadshots = 0;
      this.save.totalSurvived = 0;
      this.save.totalMatches = 0;
      for (const w of window.WeaponCatalog.WEAPONS) {
        this.save.unlockedSkins[w.id] = ['default'];
        this.save.equippedSkins[w.id] = 'default';
      }
      this.player.equipWeapon(this.save.lastWeapon, 'default');
      this.persistProgress();
      this.ui.updateExp(this.save.level, this.save.exp);
      this.ui.updateCoins(this.save.coins);
      this.ui.refreshLobbyUi();
      this.ui.showToast('Progress reset to Lev 1');
    }

    initThree() {
      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.FogExp2(0x7c3b5c, 0.005);

      this.camera = new THREE.PerspectiveCamera(
        62,
        window.innerWidth / Math.max(1, window.innerHeight),
        0.2,
        240
      );

      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: this.save.settings.quality === 'high',
        powerPreference: 'high-performance'
      });
      this.applyQuality(this.save.settings.quality);

      this.hemiLight = new THREE.HemisphereLight(0xffb5a7, 0x3b2d54, 0.92);
      this.scene.add(this.hemiLight);

      this.sunLight = new THREE.DirectionalLight(0xffd194, 0.95);
      this.sunLight.position.set(-28, 30, -34);
      this.scene.add(this.sunLight);
    }

    applySceneTheme(theme) {
      const t = theme || window.ArenaBuilder.MAP_THEMES.original;
      this.scene.fog.color.setHex(t.fogColor);
      this.scene.fog.density = t.fogDensity;
      this.hemiLight.color.setHex(t.hemiSky);
      this.hemiLight.groundColor.setHex(t.hemiGround);
      this.sunLight.color.setHex(t.dirColor);
    }

    applyQuality(quality) {
      this.save.settings.quality = quality;
      const maxDpr = quality === 'low' ? 1.0 : quality === 'medium' ? 1.4 : 1.85;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    }

    resize() {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    }

    initPlayerOnLobby() {
      const skinId = this.save.equippedSkins[this.save.lastWeapon] || 'default';
      const playerName = this.save.profile.registered ? this.save.profile.name : 'Player';
      const charPreset =
        window.CharacterFactory.PLAYER_CHAR_MAP[this.save.selectedCharacter] ||
        window.CharacterFactory.PLAYER_CHARACTERS[0];

      this.player = new window.CharacterFactory.ArenaCharacter({
        id: 'player',
        name: playerName,
        isPlayer: true,
        accentColor: charPreset.accentColor,
        bodyColor: charPreset.bodyColor,
        limbColor: charPreset.limbColor,
        weaponId: this.save.lastWeapon,
        skinId,
        x: 0,
        z: 0
      });
      this.player.pos.set(0, 0.3, 0);
      this.player.yaw = this.lobbyYaw;
      this.player.setArmed(true);
      this.scene.add(this.player.parts.root);
    }

    // --- Lobby <-> Match Transitions ---

    startMatch(requestedMapId = this.save.selectedMap) {
      const resolvedId = window.ArenaBuilder.resolveMapId(requestedMapId);
      if (this.arena) {
        this.arena.dispose();
        this.arena = null;
      }
      this.clearAllBots();
      this.fx.clear();

      this.arena = window.ArenaBuilder.createArena(this.scene, resolvedId);
      this.applySceneTheme(this.arena.theme);
      this.lobbyStage.group.visible = false;

      const isBottle = this.arena.isBottleMap;
      this.screenMode = 'MATCH';
      this.matchMode = isBottle ? 'SPIN_BOTTLE' : 'GUN_FIGHT';
      this.maxRounds = isBottle ? 15 : this.save.gunFightRounds;

      this.roundNumber = 1;
      this.roundKills = 0;
      this.roundExpGained = 0;
      this.roundCoinsGained = 0;

      this.matchWins = 0;
      this.matchKills = 0;
      this.matchHeadshots = 0;
      this.matchExp = 0;
      this.matchCoins = 0;

      this.hunterChar = null;
      this.hunterKiller = null;
      this.bottleAngle = 0;
      this.adsActive = false;
      this.bloom = 0;
      this.recoilPitch = 0;
      this.cameraShake = 0;
      this.botChurnTimer = 18 + Math.random() * 14;

      const charPreset =
        window.CharacterFactory.PLAYER_CHAR_MAP[this.save.selectedCharacter] ||
        window.CharacterFactory.PLAYER_CHARACTERS[0];
      this.player.setCharacterAppearance(charPreset);
      this.player.name = (this.save.profile && this.save.profile.name) || 'Player';
      this.player.kills = 0;
      this.player.survived = 0;
      this.player.respawn(0, isBottle ? -7.2 : -11.5);
      this.player.setArmed(!isBottle);
      this.player.yaw = 0;
      this.player.pitch = 0;

      for (let i = 0; i < 5; i++) {
        this.spawnBot(true);
      }
      this.positionParticipantsForRound();

      this.ui.hideRoundResult();
      this.ui.hideFinalMatchResult();
      this.ui.hideEliminatedOverlay();
      this.ui.setScopeActive(false, this.getClampedScopeZoom(), this.getCompatibleScopes());
      this.ui.setScopeButtonVisible(!!this.save.settings.scopeEnabled);
      this.ui.setCrouchActive(false);
      this.ui.setScreenMode('MATCH');

      if (isBottle) {
        this.state = 'WAITING';
        this.stateTimer = 0;
        this.ui.setSpinVisible(true);
        this.ui.setSpinEnabled(true);
      } else {
        this.state = 'GF_INTRO';
        this.stateTimer = 2.2;
        this.lastCountdownBeep = 3;
        this.ui.setSpinVisible(false);
        this.ui.setSpinEnabled(false);
      }

      this.syncAllHud();
      this.ui.showToast(`${this.arena.mapMeta.name} — ${this.arena.mapMeta.missionName}`);
    }

    positionParticipantsForRound() {
      const all = this.getAllParticipants();
      const ringMin = this.matchMode === 'SPIN_BOTTLE' ? 6.5 : 10.0;
      const ringSpan = this.matchMode === 'SPIN_BOTTLE' ? 3.5 : 4.5;
      all.forEach((c, idx) => {
        const ang = (idx / Math.max(1, all.length)) * Math.PI * 2 + Math.random() * 0.25;
        const r = ringMin + Math.random() * ringSpan;
        c.respawn(Math.cos(ang) * r, Math.sin(ang) * r);
        c.setArmed(this.matchMode === 'GUN_FIGHT');
        c.yaw = Math.atan2(-c.pos.x, -c.pos.z);
      });
    }

    returnToLobby() {
      this.screenMode = 'LOBBY';
      this.adsActive = false;
      this.input.firing = false;
      this.input.joyX = 0;
      this.input.joyY = 0;
      this.hunterChar = null;
      this.hunterKiller = null;

      this.clearAllBots();
      this.fx.clear();
      if (this.arena) {
        this.arena.dispose();
        this.arena = null;
      }

      this.applySceneTheme(window.ArenaBuilder.MAP_THEMES.original);
      this.lobbyStage.group.visible = true;

      this.player.respawn(0, 0);
      this.player.pos.set(0, 0.3, 0);
      this.player.yaw = this.lobbyYaw;
      this.player.pitch = 0;
      this.player.setArmed(true);

      this.currentFov = 54;
      this.camera.fov = 54;
      this.camera.updateProjectionMatrix();

      this.ui.hideRoundResult();
      this.ui.hideFinalMatchResult();
      this.ui.hideEliminatedOverlay();
      this.ui.setScopeActive(false, this.getClampedScopeZoom(), this.getCompatibleScopes());
      this.ui.setScreenMode('LOBBY');
      this.ui.refreshLobbyUi();
    }

    clearAllBots() {
      for (const b of this.bots) {
        this.scene.remove(b.parts.root);
        this.ui.removeTag(b.id);
      }
      this.bots = [];
    }

    randomRingSpot(minR = 5.0, maxR = 16.5) {
      const obs = this.arena ? this.arena.obstacles : [];
      for (let attempt = 0; attempt < 18; attempt++) {
        const ang = Math.random() * Math.PI * 2;
        const r = minR + Math.random() * (maxR - minR);
        const x = Math.cos(ang) * r;
        const z = Math.sin(ang) * r;
        const blocked = obs.some((o) => Math.hypot(x - o.x, z - o.z) < o.radius + 1.05);
        if (!blocked) return { x, z };
      }
      return { x: 0, z: -8 };
    }

    pickAvailableBotName() {
      const activeNames = new Set(this.bots.map((b) => b.name));
      const available = window.CharacterFactory.BOT_NAMES.filter((n) => !activeNames.has(n));
      if (available.length === 0) return null;
      return available[Math.floor(Math.random() * available.length)];
    }

    spawnBot(silent = false) {
      if (this.bots.length >= 6) return null;
      const name = this.pickAvailableBotName();
      if (!name) return null;

      const spot = this.randomRingSpot(5.5, 16.5);
      const pref = this.arena && this.arena.mapMeta && this.arena.mapMeta.preferredWeapons;
      const pool = pref && pref.length ? pref : window.WeaponCatalog.WEAPONS.map((w) => w.id);
      const randomWeapon = pool[Math.floor(Math.random() * pool.length)];

      const skins = window.WeaponCatalog.SKINS;
      const randomSkin = skins[Math.floor(Math.random() * skins.length)].id;
      const palette = window.CharacterFactory.ACCENT_PALETTE;
      const nameIdx = window.CharacterFactory.BOT_NAMES.indexOf(name);
      const color = palette[(nameIdx >= 0 ? nameIdx : this.nextBotSeq) % palette.length];

      const bot = new window.CharacterFactory.ArenaCharacter({
        id: `bot_${this.nextBotSeq++}`,
        name,
        isPlayer: false,
        accentColor: color,
        weaponId: randomWeapon,
        skinId: randomSkin,
        x: spot.x,
        z: spot.z
      });
      bot.yaw = Math.atan2(-spot.x, -spot.z);
      if (this.matchMode === 'GUN_FIGHT') {
        bot.setArmed(true);
      }
      this.bots.push(bot);
      this.scene.add(bot.parts.root);
      this.ui.registerTag(bot);

      if (!silent) {
        this.ui.pushFeed(`${bot.name} joined`, 'join');
      }
      this.ui.updatePlayerCount(this.getLivingParticipants().length, 1 + this.bots.length);
      return bot;
    }

    removeBot(bot, silent = false) {
      this.scene.remove(bot.parts.root);
      this.ui.removeTag(bot.id);
      this.bots = this.bots.filter((b) => b !== bot);
      if (!silent) this.ui.pushFeed(`${bot.name} left`, 'leave');
      this.ui.updatePlayerCount(this.getLivingParticipants().length, 1 + this.bots.length);
    }

    removeRandomBot() {
      const removable = this.bots.filter((b) => b !== this.hunterChar);
      if (removable.length === 0 || this.bots.length <= 4) return;
      const bot = removable[Math.floor(Math.random() * removable.length)];
      this.removeBot(bot, false);
    }

    getAllParticipants() {
      return [this.player, ...this.bots];
    }

    getLivingParticipants() {
      return this.getAllParticipants().filter((c) => c.alive);
    }

    // --- Gyroscope Integration ---

    hasGyroscopeSupport() {
      if (window.AndroidBridge && typeof window.AndroidBridge.hasGyroscope === 'function') {
        return !!window.AndroidBridge.hasGyroscope();
      }
      return false;
    }

    syncNativeGyro() {
      if (!window.AndroidBridge || typeof window.AndroidBridge.setGyroEnabled !== 'function') {
        if (this.save.settings.gyroEnabled) {
          this.save.settings.gyroEnabled = false;
          this.persistProgress();
        }
        return;
      }
      const has = this.hasGyroscopeSupport();
      if (!has) {
        this.save.settings.gyroEnabled = false;
        window.AndroidBridge.setGyroEnabled(false);
        this.persistProgress();
      } else {
        window.AndroidBridge.setGyroEnabled(!!this.save.settings.gyroEnabled);
      }
    }

    setGyroEnabled(enabled) {
      if (enabled && !this.hasGyroscopeSupport()) {
        this.save.settings.gyroEnabled = false;
        this.persistProgress();
        this.ui.syncSettingsInputs();
        this.ui.showToast('Gyroscope not supported on this device');
        return false;
      }
      this.save.settings.gyroEnabled = !!enabled;
      if (window.AndroidBridge && typeof window.AndroidBridge.setGyroEnabled === 'function') {
        window.AndroidBridge.setGyroEnabled(!!enabled);
      }
      this.persistProgress();
      this.ui.syncSettingsInputs();
      this.ui.showToast(enabled ? 'Gyroscope Enabled' : 'Gyroscope Disabled');
      return true;
    }

    calibrateGyroscope() {
      if (!this.hasGyroscopeSupport()) {
        this.ui.showToast('Gyroscope not supported on this device');
        return false;
      }
      if (window.AndroidBridge && typeof window.AndroidBridge.calibrateGyroscope === 'function') {
        window.AndroidBridge.calibrateGyroscope();
        this.ui.showToast('Hold steady — Calibrating gyro...');
        return true;
      }
      return false;
    }

    applyGyroDelta(dYawRad, dPitchRad) {
      if (this.screenMode !== 'MATCH' || !this.player.alive || !this.save.settings.gyroEnabled) return;
      const zoom = this.getClampedScopeZoom();
      const scopeDamp = this.adsActive ? (SCOPE_SENS_DAMP[zoom] || 0.7) : 1.0;
      const gyroFactor = this.save.settings.gyroSensitivity / 100;
      const mult = gyroFactor * scopeDamp * 1.25;
      this.player.yaw += dYawRad * mult;
      this.player.pitch = Math.max(-0.55, Math.min(0.58, this.player.pitch + dPitchRad * mult));
    }

    // --- Player Controls & Actions ---

    aimBy(dx, dy, mode = 'look') {
      if (this.screenMode === 'LOBBY') {
        this.lobbyYaw += dx * 0.0085;
        return;
      }
      const s = this.save.settings;
      let mult = s.cameraSensitivity / 100;
      if (this.adsActive) {
        const zoom = this.getClampedScopeZoom();
        const zoomScale = SCOPE_SENS_DAMP[zoom] || 0.78;
        mult = (s.scopeSensitivity / 100) * zoomScale;
      } else if (mode === 'fire') {
        mult = s.aimSensitivity / 100;
      }
      const sens = 0.0046 * mult;
      this.player.yaw -= dx * sens;
      this.player.pitch = Math.max(-0.55, Math.min(0.58, this.player.pitch - dy * sens));
    }

    equipPlayerWeapon(weaponId) {
      const skinId = this.save.equippedSkins[weaponId] || 'default';
      this.player.equipWeapon(weaponId, skinId);
      this.save.lastWeapon = weaponId;
      this.persistProgress();
      window.SoundEngine.playSwitch();
      this.ui.updateWeaponHud(this.player);
      this.ui.refreshLobbyUi();

      const clampedZoom = this.getClampedScopeZoom(weaponId);
      if (this.adsActive) {
        this.ui.setScopeActive(true, clampedZoom, this.getCompatibleScopes(weaponId));
      }
    }

    equipOrBuySkin(weaponId, skinId) {
      const skin = window.WeaponCatalog.SKIN_MAP[skinId];
      if (!skin) return false;
      const unlocked = this.save.unlockedSkins[weaponId] || ['default'];
      if (!unlocked.includes(skinId)) {
        if (this.save.coins < skin.price) {
          this.ui.showToast(`Need ${skin.price} coins!`);
          return false;
        }
        this.save.coins -= skin.price;
        unlocked.push(skinId);
        this.save.unlockedSkins[weaponId] = unlocked;
        window.SoundEngine.playUnlock();
        this.ui.showToast(`Unlocked ${skin.name}!`);
      }
      this.save.equippedSkins[weaponId] = skinId;
      if (this.player.weaponId === weaponId) {
        this.player.equipWeapon(weaponId, skinId);
      }
      this.persistProgress();
      this.ui.updateCoins(this.save.coins);
      this.ui.refreshLobbyUi();
      return true;
    }

    toggleCrouch() {
      if (this.screenMode !== 'MATCH' || !this.player.alive) return;
      this.player.crouching = !this.player.crouching;
      this.ui.setCrouchActive(this.player.crouching);
    }

    setScopeEnabled(enabled) {
      this.save.settings.scopeEnabled = !!enabled;
      if (!enabled && this.adsActive) {
        this.adsActive = false;
      }
      this.persistProgress();
      this.ui.setScopeButtonVisible(!!enabled);
      this.ui.setScopeActive(this.adsActive, this.getClampedScopeZoom(), this.getCompatibleScopes());
    }

    toggleScope() {
      if (!this.save.settings.scopeEnabled || this.screenMode !== 'MATCH' || !this.player.alive) {
        this.adsActive = false;
        this.ui.setScopeActive(false, this.getClampedScopeZoom(), this.getCompatibleScopes());
        return;
      }
      this.adsActive = !this.adsActive;
      const zoom = this.getClampedScopeZoom();
      window.SoundEngine.playScope(this.adsActive);
      this.ui.setScopeActive(this.adsActive, zoom, this.getCompatibleScopes());
    }

    setScopeZoomLevel(zoomLevel) {
      const allowed = this.getCompatibleScopes();
      if (!allowed.includes(zoomLevel)) return;
      this.save.settings.scopeZoom = zoomLevel;
      this.persistProgress();
      this.ui.setScopeActive(this.adsActive, zoomLevel, allowed);
      this.ui.syncSettingsInputs();
      this.ui.showToast(`Scope Zoom: ${zoomLevel}x`);
    }

    cycleScopeZoom() {
      const allowed = this.getCompatibleScopes();
      const cur = this.getClampedScopeZoom();
      const idx = allowed.indexOf(cur);
      const next = allowed[(idx + 1) % allowed.length];
      this.setScopeZoomLevel(next);
    }

    triggerPlayerReload() {
      if (this.screenMode !== 'MATCH' || !this.player.isHunter) return;
      this.startReload(this.player);
    }

    triggerPlayerEmote() {
      if (this.screenMode !== 'MATCH' || !this.player.alive) return;
      this.player.emoteTimer = 2.6;
      window.SoundEngine.playEmote();
    }

    triggerSpin() {
      if (this.screenMode !== 'MATCH' || this.matchMode !== 'SPIN_BOTTLE' || this.state !== 'WAITING') return;
      this.state = 'SPINNING';
      this.stateTimer = 0;
      this.hunterChar = null;
      this.hunterKiller = null;
      this.roundKills = 0;
      this.roundExpGained = 0;
      this.roundCoinsGained = 0;
      this.bottleOmega = 21 + Math.random() * 6;
      this.spinEaseTimer = 0;
      this.ui.setRoundTimer(null);
      this.ui.setBanner('SPINNING...', '#5dff52');
      this.ui.setSpinEnabled(false);
    }

    // --- Combat & Reloading ---

    startReload(char) {
      if (!char.alive || !char.isHunter || char.reloading) return;
      const spec = window.WeaponCatalog.WEAPON_MAP[char.weaponId];
      const ammo = char.ammo[char.weaponId];
      if (ammo.mag >= spec.magSize) return;
      if (ammo.reserve !== Infinity && ammo.reserve <= 0) return;

      const reloadMult = (this.arena && this.arena.mapMeta && this.arena.mapMeta.reloadMult) || 1.0;
      char.reloading = true;
      char.reloadTimer = spec.reloadTime / reloadMult;
      char._reloadDuration = char.reloadTimer;
      if (char.isPlayer) {
        window.SoundEngine.playReload();
      }
    }

    performPunch(char) {
      if (!char.alive || char.punchTimer > 0) return;
      char.punchTimer = 0.28;
      char.fireCooldown = 0.55;

      const forward = this._v1.set(Math.sin(char.yaw), 0, Math.cos(char.yaw));
      let hitSomeone = false;
      const others = this.getLivingParticipants();
      for (const target of others) {
        if (target === char) continue;
        const toTarget = this._v2.subVectors(target.pos, char.pos);
        toTarget.y = 0;
        const dist = toTarget.length();
        if (dist < 2.35) {
          toTarget.normalize();
          if (forward.dot(toTarget) > 0.2) {
            hitSomeone = true;
            this.applyDamage(target, char, 36, forward, 'Punch', 'body');
            target.vel.x += forward.x * 8.5;
            target.vel.z += forward.z * 8.5;
          }
        }
      }
      if (char.isPlayer) {
        window.SoundEngine.playPunch(hitSomeone);
      }
    }

    computePlayerSpread() {
      const spec = window.WeaponCatalog.WEAPON_MAP[this.player.weaponId];
      let s = spec.spread + this.bloom;
      const speed = Math.hypot(this.input.joyX, this.input.joyY);
      if (speed > 0.15) s += this.player.sprinting ? 0.032 : 0.016;
      if (!this.player.grounded) s += 0.04;
      if (this.player.crouching) s *= 0.65;
      if (this.adsActive) {
        const zoom = this.getClampedScopeZoom();
        s *= zoom >= 4 ? 0.28 : 0.42;
      }
      return s;
    }

    /**
     * Ray vs vertical capsule/cylinder intersection returning distance + hitZone ('head' | 'body' | 'leg').
     */
    intersectCharacterRay(origin, dir, maxDist, cand) {
      const sY = cand.crouching ? 0.74 : 1.0;
      const totalH = 2.1 * sY;
      const radius = cand.isPlayer ? 0.5 : 0.56;

      const ox = origin.x - cand.pos.x;
      const oz = origin.z - cand.pos.z;
      const a = dir.x * dir.x + dir.z * dir.z;

      let hitT = null;
      if (a > 0.00001) {
        const b = 2 * (ox * dir.x + oz * dir.z);
        const c = ox * ox + oz * oz - radius * radius;
        const disc = b * b - 4 * a * c;
        if (disc >= 0) {
          const sqrtD = Math.sqrt(disc);
          const t1 = (-b - sqrtD) / (2 * a);
          const t2 = (-b + sqrtD) / (2 * a);
          const tCand = t1 > 0.02 ? t1 : (t2 > 0.02 ? t2 : -1);
          if (tCand > 0 && tCand <= maxDist) {
            const hy = origin.y + dir.y * tCand;
            if (hy >= cand.pos.y - 0.05 && hy <= cand.pos.y + totalH + 0.08) {
              hitT = tCand;
            }
          }
        }
      }

      if (hitT === null) return null;
      const hitY = origin.y + dir.y * hitT;
      const normRelY = (hitY - cand.pos.y) / sY;
      const hitZone = normRelY >= 1.50 ? 'head' : normRelY >= 0.70 ? 'body' : 'leg';
      return { dist: hitT, hitY, hitZone };
    }

    fireWeapon(char, aimPoint) {
      if (!char.alive || !char.isHunter || char.reloading || char.fireCooldown > 0 || char.switchTimer > 0) {
        return false;
      }
      const spec = window.WeaponCatalog.WEAPON_MAP[char.weaponId];
      const ammo = char.ammo[char.weaponId];

      if (ammo.mag <= 0) {
        this.startReload(char);
        return false;
      }

      ammo.mag--;
      char.fireCooldown = 1 / spec.fireRate;
      char.recoil = 1.0;
      char.emoteTimer = 0;

      const muzzle = char.getMuzzleWorldPosition(this._v1).clone();
      this.fx.spawnMuzzleFlash(muzzle);

      const ejectPos = char.getEjectWorldPosition(this._v2).clone();
      const rightVec = this._v3.set(-Math.cos(char.yaw), 0, Math.sin(char.yaw));
      this.fx.spawnShellEject(ejectPos, rightVec);

      if (char.isPlayer) {
        this.recoilPitch += spec.recoil * 0.042;
        this.bloom = Math.min(0.08, this.bloom + spec.spread * 0.45);
        this.cameraShake = Math.min(0.42, this.cameraShake + (spec.pellets > 1 ? 0.24 : 0.06) * spec.recoil);
        if (this.save.settings.aimAssist) {
          this.applyAimAssist(aimPoint);
        }
      }

      const distToPlayer = char.isPlayer ? 0 : char.pos.distanceTo(this.player.pos);
      const soundScale = char.isPlayer ? 1.0 : Math.max(0.18, 1 - distToPlayer / 38);
      window.SoundEngine.playShot(spec.id, soundScale);

      const diffCfg = this.getBotDifficultyConfig();
      const mapDmgMult = (this.arena && this.arena.mapMeta && this.arena.mapMeta.damageMult) || 1.0;

      const baseDir = new THREE.Vector3().subVectors(aimPoint, muzzle).normalize();
      const spreadVal = char.isPlayer ? this.computePlayerSpread() : spec.spread * diffCfg.spreadMult;
      const targets = this.getLivingParticipants();
      let anyHit = false;

      for (let p = 0; p < spec.pellets; p++) {
        const dir = baseDir.clone();
        dir.x += (Math.random() - 0.5) * spreadVal;
        dir.y += (Math.random() - 0.5) * spreadVal;
        dir.z += (Math.random() - 0.5) * spreadVal;
        dir.normalize();

        let closestHitDist = spec.range;
        let hitChar = null;
        let hitZone = 'body';
        let hitObstacle = false;
        const hitPos = new THREE.Vector3().copy(muzzle).addScaledVector(dir, spec.range);

        const wallDist = this.raycastObstacles(muzzle, dir, closestHitDist);
        if (wallDist < closestHitDist) {
          closestHitDist = wallDist;
          hitObstacle = true;
          hitPos.copy(muzzle).addScaledVector(dir, wallDist);
        }

        for (const cand of targets) {
          if (cand === char) continue;
          const res = this.intersectCharacterRay(muzzle, dir, closestHitDist, cand);
          if (res) {
            closestHitDist = res.dist;
            hitChar = cand;
            hitZone = res.hitZone;
            hitObstacle = false;
            hitPos.copy(muzzle).addScaledVector(dir, res.dist);
          }
        }

        this.fx.spawnTracer(muzzle, hitPos);

        if (hitChar) {
          anyHit = true;
          let baseDmg = spec.damage;
          if (spec.pellets > 1 && closestHitDist > 8) {
            baseDmg = Math.max(4, baseDmg * (1 - (closestHitDist - 8) / (spec.range + 4)));
          }
          // Headshot = 100%, Body = 60%, Leg = 30%
          const zoneMult = hitZone === 'head' ? 1.0 : hitZone === 'body' ? 0.6 : 0.3;
          const botScale = char.isPlayer ? 1.0 : diffCfg.damageMult;
          const dmg = Math.max(1, Math.round(baseDmg * zoneMult * mapDmgMult * botScale));

          this.applyDamage(hitChar, char, dmg, dir, spec.name, hitZone);
        } else if (hitObstacle) {
          this.fx.spawnWallSparks(hitPos);
        }
      }

      if (char.isPlayer) {
        if (anyHit) this.ui.flashHitmarker();
        this.ui.updateWeaponHud(char);
        if (ammo.mag === 0) this.startReload(char);
      } else if (ammo.mag === 0) {
        this.startReload(char);
      }

      return true;
    }

    raycastObstacles(origin, dir, maxDist) {
      let best = maxDist;
      const obstacles = this.arena ? this.arena.obstacles : [];
      for (const o of obstacles) {
        const dx = o.x - origin.x;
        const dz = o.z - origin.z;
        const proj = dx * dir.x + dz * dir.z;
        if (proj < 0 || proj > best) continue;
        const hitX = origin.x + dir.x * proj;
        const hitY = origin.y + dir.y * proj;
        const hitZ = origin.z + dir.z * proj;
        if (hitY < 0 || hitY > o.h) continue;
        if (Math.hypot(hitX - o.x, hitZ - o.z) <= o.radius * 0.92) {
          best = proj;
        }
      }
      const a = dir.x * dir.x + dir.z * dir.z;
      if (a > 0.0001 && this.arena) {
        const b = 2 * (origin.x * dir.x + origin.z * dir.z);
        const fenceR = this.arena.PLAYABLE_RADIUS + 0.8;
        const c = origin.x * origin.x + origin.z * origin.z - fenceR * fenceR;
        const disc = b * b - 4 * a * c;
        if (disc >= 0) {
          const t = (-b + Math.sqrt(disc)) / (2 * a);
          if (t > 0 && t < best) {
            const hy = origin.y + dir.y * t;
            if (hy >= 0 && hy <= 2.1) best = t;
          }
        }
      }
      return best;
    }

    applyAimAssist(aimPoint) {
      let bestTarget = null;
      let bestAngle = 0.16;
      const forward = new THREE.Vector3().subVectors(aimPoint, this.camera.position).normalize();
      for (const c of this.getLivingParticipants()) {
        if (c === this.player) continue;
        const center = new THREE.Vector3(c.pos.x, c.pos.y + 1.15, c.pos.z);
        const toC = center.clone().sub(this.camera.position).normalize();
        const angle = forward.angleTo(toC);
        if (angle < bestAngle) {
          bestAngle = angle;
          bestTarget = center;
        }
      }
      if (bestTarget) {
        aimPoint.lerp(bestTarget, 0.42);
      }
    }

    applyDamage(victim, attacker, amount, dir, weaponLabel, hitZone = 'body') {
      if (!victim.alive) return;
      const isHeadshot = hitZone === 'head';
      const isLegshot = hitZone === 'leg';

      victim.hp = Math.max(0, victim.hp - amount);
      victim.triggerHitFlash();

      if (dir) {
        victim.vel.x += dir.x * 2.4;
        victim.vel.z += dir.z * 2.4;
      }

      const hitCenter = new THREE.Vector3(
        victim.pos.x,
        victim.pos.y + (isHeadshot ? 1.8 : isLegshot ? 0.45 : 1.2),
        victim.pos.z
      );
      const skinId = attacker ? attacker.skinId : 'default';
      this.fx.spawnSkinHitEffect(hitCenter, skinId, false);

      if (attacker && attacker.isPlayer) {
        const popLabel = isHeadshot
          ? `HEADSHOT -${amount}`
          : isLegshot
            ? `LEG -${amount}`
            : `-${amount}`;
        this.ui.spawnDamagePopup(hitCenter, popLabel, this.camera, false, isHeadshot, isLegshot);
        window.SoundEngine.playHit(victim.hp === 0, isHeadshot);
        if (isHeadshot) {
          this.matchHeadshots++;
          this.save.totalHeadshots = (this.save.totalHeadshots || 0) + 1;
        }
      }

      if (victim.hp === 0) {
        this.fx.spawnSkinHitEffect(hitCenter, skinId, true);
        victim.triggerRagdoll(dir);
        if (attacker) {
          attacker.kills++;
          if (victim === this.hunterChar) {
            this.hunterKiller = attacker;
          }
          const hsTag = isHeadshot ? ' (HS)' : '';
          this.ui.pushFeed(`${attacker.name} ✦ ${victim.name} [${weaponLabel}${hsTag}]`, 'kill');
          if (attacker.isPlayer) {
            this.roundKills++;
            this.matchKills++;
            this.save.totalKills++;
            const hsMult = isHeadshot && this.arena && this.arena.mapMeta ? this.arena.mapMeta.headshotExpMult : 1.0;
            const killExp = Math.round((isHeadshot ? 35 : 25) * hsMult);
            const killCoins = isHeadshot ? 40 : 30;
            this.grantRewards(killExp, killCoins, `+${killExp} EXP`);
          }
        }
        if (victim.isPlayer) {
          this.adsActive = false;
          this.ui.setScopeActive(false, this.getClampedScopeZoom(), this.getCompatibleScopes());
          this.ui.showEliminatedOverlay(attacker ? attacker.name : 'Arena');
        }
      }
    }

    grantRewards(expAmt, coinAmt, popupLabel) {
      this.save.exp += expAmt;
      this.save.coins += coinAmt;
      this.roundExpGained += expAmt;
      this.roundCoinsGained += coinAmt;
      this.matchExp += expAmt;
      this.matchCoins += coinAmt;

      let leveled = false;
      while (this.save.exp >= 100) {
        this.save.exp -= 100;
        this.save.level++;
        leveled = true;
      }
      this.persistProgress();
      this.ui.updateExp(this.save.level, this.save.exp);
      this.ui.updateCoins(this.save.coins);

      if (leveled) {
        window.SoundEngine.playLevelUp();
        this.ui.showToast(`LEVEL UP! Lev ${this.save.level}`);
      } else if (popupLabel && this.player.alive && this.screenMode === 'MATCH') {
        this.ui.spawnDamagePopup(
          new THREE.Vector3(this.player.pos.x, this.player.pos.y + 2.3, this.player.pos.z),
          popupLabel,
          this.camera,
          true
        );
      }
    }

    // --- Main Update Loop ---

    start() {
      const tick = (now) => {
        if (!this._running) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
        this.lastFrameTime = now;
        this.elapsed += dt;

        this.update(dt);
        this.renderer.render(this.scene, this.camera);
        if (this.screenMode === 'MATCH') {
          this.ui.updateWorldTags(this.bots, this.hunterChar, this.camera);
        }

        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    update(dt) {
      if (this.screenMode === 'LOBBY') {
        this.lobbyStage.update(dt, this.elapsed);
        this.player.pos.set(0, 0.3, 0);
        this.player.yaw = this.lobbyYaw;
        this.player.updateAnimation(dt, 0);
        this.updateLobbyCamera(dt);
        return;
      }

      if (this.arena) {
        this.arena.update(dt, this.elapsed);
      }
      this.fx.update(dt);
      this.fx.updateTargetRing(this.matchMode === 'SPIN_BOTTLE' ? this.hunterChar : null, this.elapsed);

      if (this.matchMode === 'SPIN_BOTTLE' && (this.state === 'WAITING' || this.state === 'HUNT')) {
        this.updateBotChurn(dt);
      }

      this.updateGameState(dt);
      this.updatePlayer(dt);
      this.updateBots(dt);
      this.updateCamera(dt);
    }

    updateLobbyCamera(dt) {
      const targetPos = this._v1.set(0.65, 1.85, 4.35);
      const lookAt = this._v2.set(0.55, 1.22, 0);
      this.camera.position.lerp(targetPos, Math.min(1, dt * 8));
      this.camera.lookAt(lookAt);
    }

    updateBotChurn(dt) {
      this.botChurnTimer -= dt;
      if (this.botChurnTimer > 0) return;
      this.botChurnTimer = 18 + Math.random() * 14;

      const totalCount = 1 + this.bots.length;
      if (totalCount >= 7) {
        this.removeRandomBot();
      } else if (totalCount <= 5) {
        this.spawnBot(false);
      }
    }

    updateGameState(dt) {
      if (this.matchMode === 'GUN_FIGHT') {
        this.updateGunFightState(dt);
        return;
      }

      // --- SPIN THE BOTTLE (15 Rounds) ---
      if (this.state === 'WAITING') {
        if (this.save.settings.autoSpin) {
          this.stateTimer += dt;
          const rem = Math.max(1, Math.ceil(4.5 - this.stateTimer));
          this.ui.setRoundTimer(`${rem}s`);
          if (this.stateTimer >= 4.5) {
            this.stateTimer = 0;
            this.triggerSpin();
          }
        }
      } else if (this.state === 'SPINNING') {
        if (!this.hunterChar) {
          this.bottleAngle += this.bottleOmega * dt;
          this.bottleOmega *= Math.pow(0.981, dt * 60);

          const tickStep = Math.floor(this.bottleAngle / (Math.PI / 5));
          if (tickStep !== this.lastTickStep) {
            this.lastTickStep = tickStep;
            window.SoundEngine.playSpinTick(Math.min(1, this.bottleOmega / 22));
          }

          if (this.bottleOmega < 2.2) {
            const living = this.getLivingParticipants();
            const chosen = living[Math.floor(Math.random() * living.length)] || this.player;
            this.hunterChar = chosen;

            const rawAngle = Math.atan2(chosen.pos.x, chosen.pos.z);
            const twoPi = Math.PI * 2;
            const baseTurns = Math.floor(this.bottleAngle / twoPi) * twoPi;
            let dest = baseTurns + rawAngle;
            if (dest < this.bottleAngle + 0.5) dest += twoPi;
            this.spinLockAngleStart = this.bottleAngle;
            this.spinLockAngleTarget = dest;
            this.spinEaseTimer = 0;
          }
        } else {
          this.spinEaseTimer += dt;
          const t = Math.min(1, this.spinEaseTimer / 0.72);
          const eased = 1 - Math.pow(1 - t, 3);
          this.bottleAngle =
            this.spinLockAngleStart + (this.spinLockAngleTarget - this.spinLockAngleStart) * eased;

          if (t >= 1) {
            for (const c of this.getAllParticipants()) {
              c.setArmed(c === this.hunterChar);
            }
            if (this.hunterChar.isPlayer) {
              this.ui.updateWeaponHud(this.player);
            }
            this.ui.updateRoleBadge(this.player.isHunter, false);

            this.state = 'HEAD_START';
            this.stateTimer = 3.0;
            this.lastCountdownBeep = 4;
            window.SoundEngine.playTargetLock();
            this.ui.setBanner(`${this.hunterChar.name} is the HUNTER`, '#fde047');
            this.ui.showToast(`${this.hunterChar.name} is the HUNTER! 3s Head Start!`);
          }
        }
        if (this.arena && this.arena.bottlePivot) {
          this.arena.bottlePivot.rotation.y = this.bottleAngle;
        }
      } else if (this.state === 'HEAD_START') {
        this.stateTimer -= dt;
        const sec = Math.max(1, Math.ceil(this.stateTimer));
        this.ui.setRoundTimer(`${sec}s`);
        if (sec < this.lastCountdownBeep) {
          this.lastCountdownBeep = sec;
          window.SoundEngine.playCountdownBeep(false);
        }
        if (this.stateTimer <= 0) {
          this.state = 'HUNT';
          this.stateTimer = 90.0;
          window.SoundEngine.playCountdownBeep(true);
          this.ui.setBanner(`HUNTER: ${this.hunterChar.name} — HUNT!`, '#fb7185');
        }
      } else if (this.state === 'HUNT') {
        this.stateTimer -= dt;
        this.ui.setRoundTimer(`${Math.max(0, Math.ceil(this.stateTimer))}s`);
        this.ui.updatePlayerCount(this.getLivingParticipants().length, 1 + this.bots.length);

        const livingUnarmed = this.getLivingParticipants().filter((c) => c !== this.hunterChar);
        const hunterDead = !this.hunterChar || !this.hunterChar.alive;

        if (hunterDead || livingUnarmed.length === 0 || this.stateTimer <= 0) {
          this.finishBottleRound(hunterDead, livingUnarmed.length === 0);
        }
      } else if (this.state === 'ROUND_OVER') {
        if (this.save.settings.autoSpin || this.matchMode === 'GUN_FIGHT') {
          this.stateTimer -= dt;
          const rem = Math.max(1, Math.ceil(this.stateTimer));
          this.ui.updateResultCountdown(`Round ${this.roundNumber + 1}/${this.maxRounds} starting in ${rem}s...`);
          if (this.stateTimer <= 0) {
            this.startNextRound();
          }
        }
      }
    }

    updateGunFightState(dt) {
      if (this.state === 'GF_INTRO') {
        this.stateTimer -= dt;
        const sec = Math.max(1, Math.ceil(this.stateTimer));
        this.ui.setRoundTimer(`${sec}s`);
        if (sec < this.lastCountdownBeep) {
          this.lastCountdownBeep = sec;
          window.SoundEngine.playCountdownBeep(false);
        }
        if (this.stateTimer <= 0) {
          this.state = 'GF_FIGHT';
          this.stateTimer = (this.arena && this.arena.mapMeta && this.arena.mapMeta.roundTime) || 40;
          window.SoundEngine.playCountdownBeep(true);
          this.ui.setBanner('GUN FIGHT — ELIMINATE ALL!', '#fb7185');
        }
      } else if (this.state === 'GF_FIGHT') {
        this.stateTimer -= dt;
        this.ui.setRoundTimer(`${Math.max(0, Math.ceil(this.stateTimer))}s`);
        const livingBots = this.bots.filter((b) => b.alive);
        this.ui.updatePlayerCount((this.player.alive ? 1 : 0) + livingBots.length, 1 + this.bots.length);

        if (!this.player.alive || livingBots.length === 0 || this.stateTimer <= 0) {
          this.finishGunFightRound(livingBots);
        }
      } else if (this.state === 'ROUND_OVER') {
        this.stateTimer -= dt;
        const rem = Math.max(1, Math.ceil(this.stateTimer));
        this.ui.updateResultCountdown(`Round ${this.roundNumber + 1}/${this.maxRounds} starting in ${rem}s...`);
        if (this.stateTimer <= 0) {
          this.startNextRound();
        }
      }
    }

    celebrateRoundWinner(winner) {
      if (!winner) return;
      if (winner.alive) {
        winner.emoteTimer = 3.2;
        this.fx.spawnSkinHitEffect(
          new THREE.Vector3(winner.pos.x, winner.pos.y + 1.8, winner.pos.z),
          winner.skinId,
          true
        );
      }
      window.SoundEngine.playEmote();
      this.ui.showRoundWinnerBanner(winner.name);
    }

    finishBottleRound(hunterEliminated, allPreyEliminated) {
      this.stateTimer = 5.5;
      this.ui.setRoundTimer(null);
      this.adsActive = false;
      this.ui.setScopeActive(false, this.getClampedScopeZoom(), this.getCompatibleScopes());

      const hunterWon = !hunterEliminated && allPreyEliminated;
      const living = this.getLivingParticipants();
      const survivors = living.filter((c) => c !== this.hunterChar);

      for (const c of living) {
        c.survived++;
      }

      let resultTitle = 'SURVIVORS WIN!';
      let winner = survivors[0] || this.hunterKiller || living[0];

      if (hunterWon && this.hunterChar) {
        resultTitle = `HUNTER ${this.hunterChar.name} WINS!`;
        winner = this.hunterChar;
        if (this.hunterChar.isPlayer) {
          this.matchWins++;
          this.save.totalSurvived++;
          this.grantRewards(45, 60, '+45 EXP Hunter Win!');
        }
      } else if (this.player.alive && !this.player.isHunter) {
        this.matchWins++;
        this.save.totalSurvived++;
        this.grantRewards(30, 40, '+30 EXP Survived!');
      }

      window.SoundEngine.playRoundWin();
      this.ui.setBanner(resultTitle, hunterWon ? '#fb7185' : '#5dff52');
      this.celebrateRoundWinner(winner);

      if (this.roundNumber >= this.maxRounds) {
        this.completeMatch();
        return;
      }

      this.state = 'ROUND_OVER';
      this.ui.showRoundResult({
        roundText: `ROUND ${this.roundNumber} / ${this.maxRounds} COMPLETE`,
        title: resultTitle,
        sub: `Hunter: ${this.hunterChar ? this.hunterChar.name : 'None'}`,
        kills: this.roundKills,
        exp: this.roundExpGained,
        coins: this.roundCoinsGained,
        survivors: survivors.length > 0 ? survivors.map((s) => s.name).join(', ') : 'None',
        nextText: this.save.settings.autoSpin
          ? `Round ${this.roundNumber + 1}/${this.maxRounds} starting in 6s...`
          : 'Tap Next Round or Return to Lobby'
      });
    }

    finishGunFightRound(livingBots) {
      this.stateTimer = 4.5;
      this.ui.setRoundTimer(null);
      this.adsActive = false;
      this.ui.setScopeActive(false, this.getClampedScopeZoom(), this.getCompatibleScopes());

      const playerWon = this.player.alive && (livingBots.length === 0 || this.stateTimer <= 0 && livingBots.length <= 2);
      const living = this.getLivingParticipants();
      for (const c of living) {
        c.survived++;
      }

      let resultTitle = playerWon ? 'ROUND WON!' : 'ROUND LOST!';
      let winner = playerWon ? this.player : (livingBots[0] || this.bots[0]);

      if (playerWon) {
        this.matchWins++;
        this.save.totalSurvived++;
        this.grantRewards(40, 55, '+40 EXP Round Win!');
      } else {
        this.grantRewards(15, 20, null);
      }

      window.SoundEngine.playRoundWin();
      this.ui.setBanner(resultTitle, playerWon ? '#5dff52' : '#fb7185');
      this.celebrateRoundWinner(winner);

      if (this.roundNumber >= this.maxRounds) {
        this.completeMatch();
        return;
      }

      this.state = 'ROUND_OVER';
      this.ui.showRoundResult({
        roundText: `ROUND ${this.roundNumber} / ${this.maxRounds} COMPLETE`,
        title: resultTitle,
        sub: `${this.arena.mapMeta.name} • ${this.arena.mapMeta.missionName}`,
        kills: this.roundKills,
        exp: this.roundExpGained,
        coins: this.roundCoinsGained,
        survivors: living.length > 0 ? living.map((s) => s.name).join(', ') : 'None',
        nextText: `Round ${this.roundNumber + 1}/${this.maxRounds} starting in 5s...`
      });
    }

    completeMatch() {
      this.state = 'MATCH_OVER';
      this.save.totalMatches = (this.save.totalMatches || 0) + 1;
      const bonusExp = 50 + this.matchWins * 10;
      const bonusCoins = 60 + this.matchWins * 15;
      this.grantRewards(bonusExp, bonusCoins, null);
      this.persistProgress();

      this.ui.hideRoundResult();
      this.ui.hideEliminatedOverlay();

      const mapName = this.arena ? this.arena.mapMeta.name : 'Arena';
      const victory = this.matchWins >= Math.ceil(this.maxRounds / 3);
      this.ui.showFinalMatchResult({
        title: victory ? 'MATCH VICTORY!' : 'MATCH COMPLETE!',
        sub: `${mapName} • ${this.maxRounds} Rounds Finished`,
        winsText: `${this.matchWins}/${this.maxRounds}`,
        kills: this.matchKills,
        headshots: this.matchHeadshots,
        exp: this.matchExp,
        coins: this.matchCoins
      });
    }

    startNextRound() {
      if (this.screenMode !== 'MATCH' || this.roundNumber >= this.maxRounds) return;
      this.roundNumber++;
      this.roundKills = 0;
      this.roundExpGained = 0;
      this.roundCoinsGained = 0;
      this.hunterChar = null;
      this.hunterKiller = null;

      this.ui.hideRoundResult();
      this.ui.hideEliminatedOverlay();
      this.positionParticipantsForRound();
      this.ui.updateRoundPill(this.roundNumber, this.maxRounds);
      this.ui.updateHp(this.player.hp, this.player.maxHp);
      this.ui.updateWeaponHud(this.player);
      this.ui.updatePlayerCount(this.getLivingParticipants().length, 1 + this.bots.length);

      if (this.matchMode === 'SPIN_BOTTLE') {
        this.state = 'WAITING';
        this.stateTimer = 0;
        this.ui.updateRoleBadge(false, false);
        this.ui.setBanner('WAITING — PRESS SPIN', '#5dff52');
        this.ui.setSpinEnabled(true);
      } else {
        this.state = 'GF_INTRO';
        this.stateTimer = 2.2;
        this.lastCountdownBeep = 3;
        this.ui.updateRoleBadge(true, true);
        this.ui.setBanner(`ROUND ${this.roundNumber}/${this.maxRounds} — GET READY`, '#fde047');
      }
    }

    resolveObstacleCollisions(char) {
      if (!this.arena) return;
      for (const o of this.arena.obstacles) {
        const dx = char.pos.x - o.x;
        const dz = char.pos.z - o.z;
        const dist = Math.hypot(dx, dz);
        const minDist = o.radius + 0.42;
        if (dist < minDist && char.pos.y < o.h - 0.35) {
          const push = minDist - dist;
          const nx = dist > 0.001 ? dx / dist : 1;
          const nz = dist > 0.001 ? dz / dist : 0;
          char.pos.x += nx * push;
          char.pos.z += nz * push;
        }
      }
    }

    updateCharacterPhysics(char, moveVec, dt, speedScale = 1.0) {
      if (!char.alive) {
        char.updateAnimation(dt, 0);
        return;
      }

      if (char.fireCooldown > 0) char.fireCooldown = Math.max(0, char.fireCooldown - dt);
      if (char.switchTimer > 0) char.switchTimer = Math.max(0, char.switchTimer - dt);
      if (char.reloading) {
        char.reloadTimer -= dt;
        if (char.isPlayer) {
          const dur = char._reloadDuration || 1.5;
          this.ui.setReloadProgress(1 - Math.max(0, char.reloadTimer) / dur);
        }
        if (char.reloadTimer <= 0) {
          char.reloading = false;
          const spec = window.WeaponCatalog.WEAPON_MAP[char.weaponId];
          const ammo = char.ammo[char.weaponId];
          const need = spec.magSize - ammo.mag;
          const take = ammo.reserve === Infinity ? need : Math.min(need, ammo.reserve);
          ammo.mag += take;
          if (ammo.reserve !== Infinity) ammo.reserve -= take;
          if (char.isPlayer) {
            this.ui.setReloadProgress(0);
            this.ui.updateWeaponHud(char);
          }
        }
      }

      const mapSpeedMult = (this.arena && this.arena.mapMeta && this.arena.mapMeta.speedMult) || 1.0;
      let speed = 6.8 * mapSpeedMult * speedScale;
      if (char.crouching) speed *= 0.62;
      else if (char.sprinting) speed *= 1.24;

      char.pos.x += moveVec.x * speed * dt;
      char.pos.z += moveVec.z * speed * dt;

      char.pos.x += char.vel.x * dt;
      char.pos.z += char.vel.z * dt;
      char.vel.x *= Math.pow(0.84, dt * 60);
      char.vel.z *= Math.pow(0.84, dt * 60);

      const plinthR = this.arena ? this.arena.PLINTH_RADIUS : 0;
      const distCenter = Math.hypot(char.pos.x, char.pos.z);
      let floorY = plinthR > 0 && distCenter < plinthR ? 0.25 : 0;

      if (this.arena) {
        for (const o of this.arena.obstacles) {
          if (o.type === 'crate' && Math.hypot(char.pos.x - o.x, char.pos.z - o.z) < o.radius + 0.15) {
            if (char.pos.y >= o.h - 0.35) floorY = Math.max(floorY, o.h);
          }
        }
      }

      char.vel.y -= 24 * dt;
      char.pos.y += char.vel.y * dt;
      if (char.pos.y <= floorY) {
        char.pos.y = floorY;
        char.vel.y = 0;
        char.grounded = true;
      } else {
        char.grounded = false;
      }

      this.resolveObstacleCollisions(char);

      const newDist = Math.hypot(char.pos.x, char.pos.z);
      const maxR = this.arena ? this.arena.PLAYABLE_RADIUS : 19.0;
      if (newDist > maxR) {
        const s = maxR / newDist;
        char.pos.x *= s;
        char.pos.z *= s;
      }

      const horizSpeed = Math.hypot(moveVec.x, moveVec.z) * speed;
      char.updateAnimation(dt, horizSpeed);
    }

    updatePlayer(dt) {
      this.bloom = Math.max(0, this.bloom - dt * 0.11);
      this.recoilPitch = Math.max(0, this.recoilPitch - dt * 0.24);
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);

      if (!this.player.alive) {
        this.player.updateAnimation(dt, 0);
        return;
      }

      const frozenStart =
        (this.state === 'HEAD_START' && this.player.isHunter) ||
        this.state === 'GF_INTRO' ||
        this.state === 'ROUND_OVER' ||
        this.state === 'MATCH_OVER';

      const yaw = this.player.yaw;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const rx = -Math.cos(yaw);
      const rz = Math.sin(yaw);

      const joyMag = Math.hypot(this.input.joyX, this.input.joyY);
      this.player.sprinting = !frozenStart && !this.player.crouching && !this.adsActive && joyMag > 0.78;

      const moveFwd = frozenStart ? 0 : -this.input.joyY;
      const moveRight = frozenStart ? 0 : this.input.joyX;
      const moveVec = this._v3.set(fx * moveFwd + rx * moveRight, 0, fz * moveFwd + rz * moveRight);
      if (moveVec.lengthSq() > 1) moveVec.normalize();

      if (this.input.jumpQueued && this.player.grounded && !frozenStart) {
        this.player.crouching = false;
        this.ui.setCrouchActive(false);
        this.player.vel.y = 9.4;
        this.player.grounded = false;
        window.SoundEngine.playJump();
      }
      this.input.jumpQueued = false;

      if (this.input.punchQueued && !frozenStart) {
        this.performPunch(this.player);
      }
      this.input.punchQueued = false;

      this.updateCharacterPhysics(this.player, moveVec, dt, 1.0);

      if (this.input.firing && !frozenStart && this.player.isHunter) {
        const aimPoint = this.computeCrosshairAimPoint();
        this.fireWeapon(this.player, aimPoint);
      }

      this.ui.updateCrosshairSpread(this.computePlayerSpread(), this.adsActive);
      this.ui.updateHp(this.player.hp, this.player.maxHp);
    }

    computeCrosshairAimPoint() {
      this.camera.getWorldDirection(this._camDir);
      this._rayOrigin.copy(this.camera.position);

      let bestDist = 72;
      const living = this.getLivingParticipants();
      for (const c of living) {
        if (c === this.player) continue;
        const center = new THREE.Vector3(c.pos.x, c.pos.y + 1.25, c.pos.z);
        const toC = center.sub(this._rayOrigin);
        const proj = toC.dot(this._camDir);
        if (proj > 2 && proj < bestDist) {
          const perpSq = toC.lengthSq() - proj * proj;
          if (perpSq < 0.88 * 0.88) {
            bestDist = proj;
          }
        }
      }
      return new THREE.Vector3().copy(this._rayOrigin).addScaledVector(this._camDir, bestDist);
    }

    pickCoverSpotFromThreat(bot, threat) {
      let bestSpot = null;
      let bestScore = -Infinity;
      const obstacles = this.arena ? this.arena.obstacles : [];
      const maxR = this.arena ? this.arena.PLAYABLE_RADIUS : 19.0;
      for (const o of obstacles) {
        const awayX = o.x - threat.pos.x;
        const awayZ = o.z - threat.pos.z;
        const len = Math.max(0.1, Math.hypot(awayX, awayZ));
        const cx = o.x + (awayX / len) * (o.radius + 1.4);
        const cz = o.z + (awayZ / len) * (o.radius + 1.4);
        if (Math.hypot(cx, cz) > maxR - 0.8) continue;
        const distFromThreat = Math.hypot(cx - threat.pos.x, cz - threat.pos.z);
        const distFromBot = Math.hypot(cx - bot.pos.x, cz - bot.pos.z);
        const score = distFromThreat - distFromBot * 0.5 + Math.random() * 2.5;
        if (score > bestScore) {
          bestScore = score;
          bestSpot = { x: cx, z: cz };
        }
      }
      return bestSpot || this.randomRingSpot(6, 17);
    }

    updateBots(dt) {
      const living = this.getLivingParticipants();
      const diffCfg = this.getBotDifficultyConfig();
      const isGunFight = this.matchMode === 'GUN_FIGHT';

      for (const bot of this.bots) {
        if (!bot.alive) {
          bot.updateAnimation(dt, 0);
          continue;
        }

        if (
          (this.state === 'HEAD_START' && bot === this.hunterChar) ||
          this.state === 'GF_INTRO' ||
          this.state === 'ROUND_OVER' ||
          this.state === 'MATCH_OVER'
        ) {
          this.updateCharacterPhysics(bot, this._v3.set(0, 0, 0), dt, diffCfg.speedMult);
          continue;
        }

        bot.aiDecisionTimer -= dt;
        bot.aiJumpTimer -= dt;

        const canShoot =
          (isGunFight && this.state === 'GF_FIGHT') ||
          (!isGunFight && bot === this.hunterChar && this.state === 'HUNT');
        const fleeingHunter =
          !isGunFight &&
          (this.state === 'HEAD_START' || this.state === 'HUNT') &&
          this.hunterChar &&
          this.hunterChar.alive &&
          bot !== this.hunterChar;

        let targetEnemy = null;
        if (canShoot) {
          targetEnemy = this.findNearestOther(bot, living);
          if (targetEnemy) {
            const distToTarget = bot.pos.distanceTo(targetEnemy.pos);
            if (isGunFight && distToTarget < 11.5 && Math.random() < diffCfg.strafeChance) {
              if (bot.aiDecisionTimer <= 0) {
                bot.aiDecisionTimer = 0.7 + Math.random() * 0.9;
                bot.aiStrafeDir = Math.random() < 0.5 ? 1 : -1;
              }
              const toE = this._v1.subVectors(targetEnemy.pos, bot.pos).setY(0).normalize();
              const strafeX = -toE.z * bot.aiStrafeDir;
              const strafeZ = toE.x * bot.aiStrafeDir;
              bot.aiGoal.set(
                bot.pos.x + strafeX * 4.5 + (distToTarget > 7 ? toE.x * 2 : -toE.x * 1.5),
                0,
                bot.pos.z + strafeZ * 4.5 + (distToTarget > 7 ? toE.z * 2 : -toE.z * 1.5)
              );
            } else {
              bot.aiGoal.set(targetEnemy.pos.x, 0, targetEnemy.pos.z);
            }
          }
        } else if (fleeingHunter) {
          const distToHunter = bot.pos.distanceTo(this.hunterChar.pos);
          if (bot.aiDecisionTimer <= 0 || distToHunter < 6.5) {
            bot.aiDecisionTimer = 0.9 + Math.random() * 1.1;
            const cover = this.pickCoverSpotFromThreat(bot, this.hunterChar);
            bot.aiGoal.set(cover.x, 0, cover.z);
            bot.crouching = distToHunter > 10 && Math.random() < 0.35;
          }
        } else {
          bot.crouching = false;
          const distToGoal = Math.hypot(bot.aiGoal.x - bot.pos.x, bot.aiGoal.z - bot.pos.z);
          if (bot.aiDecisionTimer <= 0 || distToGoal < 1.2) {
            bot.aiDecisionTimer = 1.4 + Math.random() * 2.0;
            const spot = this.randomRingSpot(4.5, 16.5);
            bot.aiGoal.set(spot.x, 0, spot.z);
          }
        }

        if (bot.aiJumpTimer <= 0 && bot.grounded) {
          bot.aiJumpTimer = 2.0 + Math.random() * 4.0;
          if (Math.random() < (fleeingHunter ? 0.72 : 0.38)) {
            bot.crouching = false;
            bot.vel.y = 8.8;
            bot.grounded = false;
          }
        }

        const moveVec = this._v3.set(bot.aiGoal.x - bot.pos.x, 0, bot.aiGoal.z - bot.pos.z);
        if (bot.emoteTimer > 0) {
          moveVec.set(0, 0, 0);
        } else if (moveVec.lengthSq() > 0.15) {
          moveVec.normalize();
          bot.sprinting = canShoot || fleeingHunter;
          moveVec.multiplyScalar(canShoot ? 0.94 : fleeingHunter ? 0.92 : 0.65);
        } else {
          bot.sprinting = false;
          moveVec.set(0, 0, 0);
        }

        if (canShoot && targetEnemy) {
          const dx = targetEnemy.pos.x - bot.pos.x;
          const dz = targetEnemy.pos.z - bot.pos.z;
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - bot.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          bot.yaw += diff * Math.min(1, dt * (8 * diffCfg.speedMult));

          this.updateCharacterPhysics(bot, moveVec, dt, diffCfg.speedMult);

          const dist = Math.hypot(dx, dz);
          if (dist < 32 && Math.random() < diffCfg.fireChance) {
            const aimHead = Math.random() < diffCfg.headshotBias;
            const aimYOffset = aimHead ? 1.75 : 1.05 + (Math.random() - 0.5) * 0.5;
            const jitter = diffCfg.aimJitter;
            const aim = new THREE.Vector3(
              targetEnemy.pos.x + (Math.random() - 0.5) * jitter,
              targetEnemy.pos.y + aimYOffset,
              targetEnemy.pos.z + (Math.random() - 0.5) * jitter
            );
            this.fireWeapon(bot, aim);
          }
        } else {
          if (moveVec.lengthSq() > 0.05) {
            bot.yaw = Math.atan2(moveVec.x, moveVec.z);
          }
          this.updateCharacterPhysics(bot, moveVec, dt, diffCfg.speedMult);
        }
      }
    }

    findNearestOther(self, living) {
      let best = null;
      let bestD = Infinity;
      for (const c of living) {
        if (c === self) continue;
        const d = self.pos.distanceToSquared(c.pos);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      return best;
    }

    updateCamera(dt) {
      const p = this.player;
      const yaw = p.yaw;
      const pitch = p.pitch + this.recoilPitch;

      const zoom = this.getClampedScopeZoom();
      const scopeFov = SCOPE_FOV_MAP[zoom] || 38;
      const targetFov = this.adsActive ? scopeFov : p.sprinting ? 66 : 62;
      if (Math.abs(this.currentFov - targetFov) > 0.05) {
        this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 14);
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }

      const fx = Math.sin(yaw) * Math.cos(pitch);
      const fy = Math.sin(pitch);
      const fz = Math.cos(yaw) * Math.cos(pitch);
      const rx = -Math.cos(yaw);
      const rz = Math.sin(yaw);

      const backDist = this.adsActive ? (SCOPE_BACK_DIST[zoom] || 2.4) : 4.6;
      const sideOffset = this.adsActive ? (zoom >= 4 ? 0.45 : 0.62) : 0.85;
      const eyeHeight = p.crouching ? 1.8 : 2.35;

      const camTarget = new THREE.Vector3(
        p.pos.x - fx * backDist + rx * sideOffset,
        p.pos.y + eyeHeight - fy * 1.4,
        p.pos.z - fz * backDist + rz * sideOffset
      );

      if (this.cameraShake > 0.005) {
        camTarget.x += (Math.random() - 0.5) * this.cameraShake;
        camTarget.y += (Math.random() - 0.5) * this.cameraShake;
      }
      camTarget.y = Math.max(0.75, camTarget.y);

      const lookAt = new THREE.Vector3(
        p.pos.x + fx * 14 + rx * 0.22,
        p.pos.y + (p.crouching ? 1.15 : 1.48) + fy * 10,
        p.pos.z + fz * 14 + rz * 0.22
      );

      this.camera.position.lerp(camTarget, Math.min(1, dt * 18));
      this.camera.lookAt(lookAt);
    }

    syncAllHud() {
      const isGunFight = this.matchMode === 'GUN_FIGHT';
      this.ui.updateExp(this.save.level, this.save.exp);
      this.ui.updateCoins(this.save.coins);
      this.ui.updateHp(this.player.hp, this.player.maxHp);
      this.ui.updateWeaponHud(this.player);
      this.ui.updateRoleBadge(this.player.isHunter, isGunFight);
      this.ui.updateRoundPill(this.roundNumber, this.maxRounds);
      this.ui.updateMissionPill(
        this.arena ? `${this.arena.mapMeta.name}: ${this.arena.mapMeta.missionName}` : ''
      );
      this.ui.updatePlayerCount(this.getLivingParticipants().length, 1 + this.bots.length);
      this.ui.setBanner(
        isGunFight ? `ROUND 1/${this.maxRounds} — GET READY` : 'WAITING — PRESS SPIN',
        isGunFight ? '#fde047' : '#5dff52'
      );
      this.ui.setRoundTimer(null);
      this.ui.setSpinVisible(!isGunFight);
      this.ui.setSpinEnabled(!isGunFight);
    }

    captureScreenshotDataUrl() {
      this.renderer.render(this.scene, this.camera);
      return this.canvas.toDataURL('image/png');
    }
  }

  window.ArenaGame = ArenaGame;
  window.ArenaConstants = {
    SCOPE_FOV_MAP,
    BOT_DIFFICULTIES,
    clampSensitivity
  };
})();
