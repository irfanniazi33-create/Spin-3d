/**
 * Game UI Controller:
 * - First-time Offline Player Registration (Name, Age, Gender)
 * - PUBG-style Offline 3D Lobby with separate Profile, Character, Maps, Guns, Skins & Settings Tabs
 * - In-Match Touch Controls, Circular 1x-8x Scope Optic & Zoom Selector, 200 HP & Round Progress HUD
 * - 1-200 Multi-Sensitivity Settings, Gyroscope ON/OFF + Calibration, NORMAL/HARD/ULTRA Bot Difficulty
 * - Final Match Results (PLAY AGAIN & RETURN TO LOBBY)
 */
(function () {
  class GameUI {
    constructor() {
      this.elState = document.getElementById('state-text');
      this.elTimer = document.getElementById('round-timer');
      this.elRoundPill = document.getElementById('hud-round-pill');
      this.elMissionPill = document.getElementById('hud-mission-pill');
      this.elExpFill = document.getElementById('exp-fill');
      this.elExpText = document.getElementById('exp-text');
      this.elCoinsText = document.getElementById('coins-text');
      this.elPlayerCount = document.getElementById('player-count-pill');
      this.elRoleBadge = document.getElementById('role-badge');
      this.elHpFill = document.getElementById('hp-fill');
      this.elHpText = document.getElementById('hp-text');
      this.elAmmoText = document.getElementById('ammo-text');
      this.elWeaponBadge = document.getElementById('weapon-name-badge');
      this.elWeaponSlots = document.getElementById('weapon-slots');
      this.elReloadRing = document.getElementById('reload-ring');
      this.elSpinBtn = document.getElementById('btn-spin');
      this.elCrouchBtn = document.getElementById('btn-crouch');
      this.elScopeBtn = document.getElementById('btn-scope');
      this.elScopeZoomBtn = document.getElementById('btn-scope-zoom');
      this.elScopeOverlay = document.getElementById('scope-overlay');
      this.elScopeZoomTag = document.getElementById('scope-zoom-tag');
      this.elScopeZoomBar = document.getElementById('scope-zoom-bar');
      this.elCrosshair = document.getElementById('crosshair');
      this.elChTop = document.getElementById('ch-top');
      this.elChBot = document.getElementById('ch-bottom');
      this.elChLeft = document.getElementById('ch-left');
      this.elChRight = document.getElementById('ch-right');
      this.elHitmarker = document.getElementById('hitmarker');
      this.elKillFeed = document.getElementById('kill-feed');
      this.elWorldTags = document.getElementById('world-tags');
      this.elPopups = document.getElementById('damage-popups');
      this.elToast = document.getElementById('center-toast');
      this.elRespawnOverlay = document.getElementById('respawn-overlay');
      this.elRespawnBy = document.getElementById('respawn-by');
      this.elRespawnTimer = document.getElementById('respawn-timer');
      this.elResultOverlay = document.getElementById('round-result-overlay');
      this.elFinalOverlay = document.getElementById('match-result-overlay');
      this.elHud = document.getElementById('hud');
      this.elLobbyOverlay = document.getElementById('lobby-overlay');
      this.elRegOverlay = document.getElementById('registration-overlay');

      this.tags = new Map();
      this.toastTimer = null;
      this.hitmarkerTimer = null;
      this._projVec = new THREE.Vector3();
      this.game = null;

      // Maps preview state
      this.previewMapId = 'original';

      // Skin 3D preview state
      this.skinPreviewWeapon = 'ar1';
      this.skinRenderer = null;
      this.skinScene = null;
      this.skinCamera = null;
      this.skinGunGroup = null;
      this._skinAnimId = null;

      // Custom Layout Editor state
      this.editingLayout = false;
      this.draftLayout = {};
      this.selectedHudId = null;
      this._tempHudForLayout = false;

      // Registration selected gender
      this.regGender = 'Male';
      this.regEditingMode = false;
    }

    attachGame(game) {
      this.game = game;
      this.previewMapId = game.save.selectedMap || 'original';
      this.buildWeaponSlots();
      this.buildGunsTab();
      this.buildCharactersTab();
      this.buildMapsTab();
      this.bindRegistration();
      this.bindLobby();
      this.bindControls();
      this.bindModals();
      this.initSkinPreview();
      this.initLayoutEditor();
      this.applySavedHudLayout();
      this.syncSettingsInputs();
      this.setScreenMode(game.screenMode);
      this.refreshLobbyUi();

      if (!game.save.profile || !game.save.profile.registered) {
        this.openRegistration(false);
      }
    }

    setScreenMode(mode) {
      const isLobby = mode === 'LOBBY';
      this.elLobbyOverlay.classList.toggle('hidden', !isLobby);
      this.elHud.classList.toggle('hidden', isLobby);
      this.elCrosshair.classList.toggle('hidden', isLobby);
      this.elWorldTags.classList.toggle('hidden', isLobby);
      if (isLobby) {
        this.elScopeOverlay.classList.add('hidden');
        this.elScopeZoomBtn.classList.add('hidden');
        this.elKillFeed.innerHTML = '';
      }
    }

    // --- Offline Registration ---

    bindRegistration() {
      const chips = document.querySelectorAll('.gender-chip');
      chips.forEach((chip) => {
        chip.addEventListener('click', () => {
          this.regGender = chip.dataset.gender;
          chips.forEach((c) => c.classList.toggle('active', c === chip));
        });
      });

      document.getElementById('btn-reg-submit').addEventListener('click', () => {
        this.submitRegistration();
      });

      document.getElementById('btn-reg-cancel').addEventListener('click', () => {
        if (this.regEditingMode) {
          this.elRegOverlay.classList.add('hidden');
        }
      });
    }

    openRegistration(isEditing) {
      this.regEditingMode = isEditing;
      const p = this.game.save.profile || {};
      const titleEl = document.getElementById('reg-title');
      const nameInput = document.getElementById('reg-name');
      const ageInput = document.getElementById('reg-age');
      const errEl = document.getElementById('reg-error');
      const cancelBtn = document.getElementById('btn-reg-cancel');

      titleEl.textContent = isEditing ? 'EDIT PROFILE' : 'PLAYER REGISTRATION';
      nameInput.value = isEditing && p.name ? p.name : '';
      ageInput.value = isEditing && p.age ? String(p.age) : '';
      this.regGender = (isEditing && p.gender) ? p.gender : 'Male';
      document.querySelectorAll('.gender-chip').forEach((c) => {
        c.classList.toggle('active', c.dataset.gender === this.regGender);
      });
      errEl.classList.add('hidden');
      cancelBtn.classList.toggle('hidden', !isEditing);
      this.elRegOverlay.classList.remove('hidden');
    }

    submitRegistration() {
      const nameVal = document.getElementById('reg-name').value.trim();
      const ageRaw = document.getElementById('reg-age').value.trim();
      const ageNum = parseInt(ageRaw, 10);
      const errEl = document.getElementById('reg-error');

      if (nameVal.length < 2 || nameVal.length > 16) {
        errEl.textContent = 'Please enter a Player Name (2–16 characters).';
        errEl.classList.remove('hidden');
        return;
      }
      if (!ageRaw || isNaN(ageNum) || ageNum < 5 || ageNum > 120) {
        errEl.textContent = 'Please enter a valid Age between 5 and 120.';
        errEl.classList.remove('hidden');
        return;
      }
      if (!this.regGender) {
        errEl.textContent = 'Please select your Gender.';
        errEl.classList.remove('hidden');
        return;
      }

      errEl.classList.add('hidden');
      this.game.setPlayerProfile({
        name: nameVal,
        age: ageNum,
        gender: this.regGender
      });
      this.elRegOverlay.classList.add('hidden');
      this.refreshProfileTab();
      this.showToast(`Welcome, ${nameVal}!`);
    }

    // --- Separate Lobby Tabs (Profile, Character, Maps, Guns) ---

    refreshProfileTab() {
      if (!this.game) return;
      const s = this.game.save;
      const p = s.profile || {};
      const name = p.registered ? p.name : 'Player';
      const charSpec =
        window.CharacterFactory.PLAYER_CHAR_MAP[s.selectedCharacter] ||
        window.CharacterFactory.PLAYER_CHARACTERS[0];
      const wSpec = window.WeaponCatalog.WEAPON_MAP[this.game.player.weaponId];

      document.getElementById('prof-avatar').textContent = name.charAt(0).toUpperCase();
      document.getElementById('prof-name').textContent = name;
      document.getElementById('prof-details').textContent = `Age ${p.age || 18} • ${p.gender || 'Prefer not to say'}`;
      document.getElementById('prof-exp-fill').style.width = `${Math.min(100, s.exp)}%`;
      document.getElementById('prof-exp-text').textContent = `Lev ${s.level}  ${s.exp}/100 EXP`;
      document.getElementById('prof-coins').textContent = s.coins;
      document.getElementById('prof-kills').textContent = s.totalKills || 0;
      document.getElementById('prof-headshots').textContent = s.totalHeadshots || 0;
      document.getElementById('prof-survived').textContent = s.totalSurvived || 0;
      document.getElementById('prof-matches').textContent = s.totalMatches || 0;
      document.getElementById('prof-char').textContent = charSpec.name;
      document.getElementById('prof-gun').textContent = wSpec ? wSpec.name : 'AR-1';
    }

    buildCharactersTab() {
      const grid = document.getElementById('character-cards-grid');
      if (!grid) return;
      grid.innerHTML = '';
      for (const ch of window.CharacterFactory.PLAYER_CHARACTERS) {
        const card = document.createElement('div');
        card.className = 'char-card';
        card.dataset.charId = ch.id;
        card.innerHTML = `
          <div class="char-card-head">
            <span class="char-swatch" style="background:${ch.swatch}"></span>
            <div>
              <div class="char-name">${ch.name}</div>
              <div class="char-role">${ch.role}</div>
            </div>
          </div>
          <div class="char-desc">${ch.desc}</div>
          <span class="char-select-tag">SELECT</span>
        `;
        card.addEventListener('click', () => {
          window.SoundEngine.unlock();
          this.game.selectCharacter(ch.id);
          this.refreshCharactersSelection();
          this.showToast(`Character: ${ch.name}`);
        });
        grid.appendChild(card);
      }
      this.refreshCharactersSelection();
    }

    refreshCharactersSelection() {
      const activeId = (this.game && this.game.save.selectedCharacter) || 'vanguard';
      const activeSpec =
        window.CharacterFactory.PLAYER_CHAR_MAP[activeId] ||
        window.CharacterFactory.PLAYER_CHARACTERS[0];
      const badge = document.getElementById('char-selected-badge');
      if (badge) badge.textContent = `Selected: ${activeSpec.name}`;

      document.querySelectorAll('.char-card').forEach((card) => {
        const isSel = card.dataset.charId === activeId;
        card.classList.toggle('selected', isSel);
        const tag = card.querySelector('.char-select-tag');
        if (tag) tag.textContent = isSel ? 'SELECTED ✓' : 'SELECT';
      });
    }

    buildMapsTab() {
      const grid = document.getElementById('maps-cards-grid');
      if (!grid) return;
      grid.innerHTML = '';

      const allMaps = [
        ...window.ArenaBuilder.MAP_CATALOG,
        window.ArenaBuilder.getMapMeta('random')
      ];

      for (const m of allMaps) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'map-tab-card';
        card.dataset.mapId = m.id;
        card.innerHTML = `
          <div class="map-tab-thumb">${window.ArenaBuilder.getMapSvgThumbnail(m.id)}</div>
          <div class="map-tab-meta">
            <span class="map-tab-name">${m.name}</span>
            <span class="map-tab-badge sel">${m.tag}</span>
          </div>
        `;
        card.addEventListener('click', () => {
          window.SoundEngine.unlock();
          this.previewMapId = m.id;
          this.game.selectMap(m.id);
          this.refreshMapsTab();
        });
        grid.appendChild(card);
      }

      document.querySelectorAll('[data-gf-rounds]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const r = parseInt(btn.dataset.gfRounds, 10) === 15 ? 15 : 10;
          this.game.setGunFightRounds(r);
          this.refreshMapsTab();
          this.showToast(`Gun Fight set to ${r} Rounds`);
        });
      });

      document.getElementById('btn-map-select-confirm').addEventListener('click', () => {
        this.game.selectMap(this.previewMapId);
        this.refreshMapsTab();
        this.closeModal('screen-maps');
        const meta = window.ArenaBuilder.getMapMeta(this.previewMapId);
        this.showToast(`Selected Map: ${meta.name}`);
      });

      this.refreshMapsTab();
    }

    refreshMapsTab() {
      if (!this.game) return;
      const selectedId = this.game.save.selectedMap || 'original';
      const previewId = this.previewMapId || selectedId;
      const gfRounds = this.game.save.gunFightRounds === 15 ? 15 : 10;

      document.querySelectorAll('.map-tab-card').forEach((card) => {
        const id = card.dataset.mapId;
        const isSel = id === selectedId;
        card.classList.toggle('selected', isSel);
        card.classList.toggle('previewing', id === previewId && !isSel);
        const badge = card.querySelector('.map-tab-badge');
        if (badge) {
          const meta = window.ArenaBuilder.getMapMeta(id);
          badge.textContent = isSel ? 'SELECTED ✓' : meta.tag;
        }
      });

      document.querySelectorAll('[data-gf-rounds]').forEach((btn) => {
        btn.classList.toggle('active', parseInt(btn.dataset.gfRounds, 10) === gfRounds);
      });

      const meta = window.ArenaBuilder.getMapMeta(previewId);
      const isBottle = meta.mode === 'SPIN_BOTTLE';
      document.getElementById('map-preview-thumb').innerHTML = window.ArenaBuilder.getMapSvgThumbnail(previewId);
      document.getElementById('map-preview-mode').textContent = isBottle
        ? 'Spin The Bottle • 15 Rounds'
        : `Gun Fight • ${gfRounds} Rounds`;
      document.getElementById('map-preview-name').textContent = meta.name;
      document.getElementById('map-preview-mission').textContent = `Mission: ${meta.missionName}`;
      document.getElementById('map-preview-desc').textContent = meta.missionDesc || meta.desc;

      const confirmBtn = document.getElementById('btn-map-select-confirm');
      confirmBtn.textContent = previewId === selectedId ? 'SELECTED ✓ (BACK TO LOBBY)' : 'SELECT THIS MAP';
    }

    buildGunsTab() {
      const grid = document.getElementById('weapon-stats-grid');
      if (!grid) return;
      grid.innerHTML = '';
      for (const w of window.WeaponCatalog.WEAPONS) {
        const totalDmg = w.damage * w.pellets;
        const dmgPct = Math.min(100, Math.round((totalDmg / 160) * 100));
        const ratePct = Math.min(100, Math.round((w.fireRate / 13) * 100));
        const accPct = Math.min(100, Math.max(18, Math.round((1 - w.spread / 0.15) * 100)));
        const reserveLabel = w.reserveMax === Infinity ? '∞' : w.reserveMax;
        const scopesLabel = (w.compatibleScopes || [1, 2]).map((z) => `${z}x`).join(', ');

        const card = document.createElement('div');
        card.className = 'weapon-card';
        card.dataset.weaponId = w.id;
        card.innerHTML = `
          <div class="weapon-card-top">
            <span class="weapon-card-name">${w.name}</span>
            <span class="weapon-card-tag">${w.type}</span>
          </div>
          <div class="weapon-card-thumb">${window.WeaponCatalog.getWeaponSvgIcon(w.id, w.accent)}</div>
          <div class="weapon-card-desc">${w.desc}</div>
          <div class="weapon-scopes-line">Scopes: ${scopesLabel}</div>
          <div class="stat-line"><span class="stat-label">Head 100%</span><div class="stat-track"><div class="stat-bar" style="width:${dmgPct}%"></div></div><span>${totalDmg}</span></div>
          <div class="stat-line"><span class="stat-label">Fire Rate</span><div class="stat-track"><div class="stat-bar" style="width:${ratePct}%"></div></div><span>${w.fireRate}/s</span></div>
          <div class="stat-line"><span class="stat-label">Accuracy</span><div class="stat-track"><div class="stat-bar" style="width:${accPct}%"></div></div><span>${accPct}%</span></div>
          <div class="stat-line"><span class="stat-label">Mag / Res</span><span>${w.magSize} / ${reserveLabel} • ${w.reloadTime}s</span></div>
        `;
        card.addEventListener('click', () => {
          window.SoundEngine.unlock();
          this.game.equipPlayerWeapon(w.id);
          this.refreshGunsSelection();
          this.showToast(`Equipped ${w.name}`);
        });
        grid.appendChild(card);
      }
      this.refreshGunsSelection();
    }

    refreshGunsSelection() {
      if (!this.game) return;
      document.querySelectorAll('.weapon-card').forEach((card) => {
        card.classList.toggle('selected', card.dataset.weaponId === this.game.player.weaponId);
      });
    }

    refreshLobbyUi() {
      if (!this.game) return;
      const s = this.game.save;
      const p = s.profile || {};
      const name = p.registered ? p.name : 'Player';
      const charSpec =
        window.CharacterFactory.PLAYER_CHAR_MAP[s.selectedCharacter] ||
        window.CharacterFactory.PLAYER_CHARACTERS[0];
      const wSpec = window.WeaponCatalog.WEAPON_MAP[this.game.player.weaponId];
      const mapMeta = window.ArenaBuilder.getMapMeta(s.selectedMap || 'original');
      const isBottle = mapMeta.mode === 'SPIN_BOTTLE';
      const roundsCount = isBottle ? 15 : (s.gunFightRounds === 15 ? 15 : 10);
      const diffCfg = this.game.getBotDifficultyConfig();

      document.getElementById('lobby-avatar-badge').textContent = name.charAt(0).toUpperCase();
      document.getElementById('lobby-player-name').textContent = name;
      document.getElementById('lobby-player-meta').textContent = p.registered
        ? `${p.age} yrs • ${p.gender}`
        : 'Offline Profile';
      document.getElementById('lobby-exp-fill').style.width = `${Math.min(100, s.exp)}%`;
      document.getElementById('lobby-exp-text').textContent = `Lev ${s.level}  ${s.exp}/100 EXP`;
      document.getElementById('lobby-coins-text').textContent = s.coins;

      document.getElementById('lobby-stat-char').textContent = charSpec.name;
      document.getElementById('lobby-stat-weapon').textContent = wSpec ? wSpec.short : 'AR-1';
      document.getElementById('lobby-stat-kills').textContent = s.totalKills || 0;
      document.getElementById('lobby-stat-survived').textContent = s.totalSurvived || 0;

      document.getElementById('lobby-diff-badge').textContent = `BOTS: ${diffCfg.label}`;
      document.getElementById('lobby-selected-thumb').innerHTML = window.ArenaBuilder.getMapSvgThumbnail(mapMeta.id);
      document.getElementById('lobby-selected-map-name').textContent = mapMeta.name;
      document.getElementById('lobby-selected-mode').textContent = isBottle
        ? 'Spin The Bottle • 15 Rounds'
        : `Gun Fight • ${roundsCount} Rounds`;
      document.getElementById('lobby-selected-mission').textContent = mapMeta.missionDesc || mapMeta.desc;
      document.getElementById('start-sub').textContent = `${roundsCount} Rounds • 5 AI Bots (${diffCfg.label})`;
    }

    bindLobby() {
      document.getElementById('btn-start-match').addEventListener('click', () => {
        window.SoundEngine.unlock();
        this.game.startMatch();
      });

      document.getElementById('btn-edit-profile').addEventListener('click', (e) => {
        e.stopPropagation();
        this.openRegistration(true);
      });

      document.getElementById('lobby-profile-trigger').addEventListener('click', () => {
        this.refreshProfileTab();
        this.openModal('screen-profile');
      });

      document.getElementById('btn-tab-profile').addEventListener('click', () => {
        this.refreshProfileTab();
        this.openModal('screen-profile');
      });

      document.getElementById('btn-profile-edit').addEventListener('click', () => {
        this.openRegistration(true);
      });

      document.getElementById('btn-tab-character').addEventListener('click', () => {
        this.refreshCharactersSelection();
        this.openModal('screen-character');
      });

      const openMapsFn = () => {
        this.previewMapId = this.game.save.selectedMap || 'original';
        this.refreshMapsTab();
        this.openModal('screen-maps');
      };
      document.getElementById('btn-tab-maps').addEventListener('click', openMapsFn);
      document.getElementById('btn-quick-maps').addEventListener('click', openMapsFn);

      const openGunsFn = () => {
        this.refreshGunsSelection();
        this.openModal('screen-guns');
      };
      document.getElementById('btn-tab-guns').addEventListener('click', openGunsFn);
      document.getElementById('btn-quick-guns').addEventListener('click', openGunsFn);

      document.getElementById('btn-guns-open-skins').addEventListener('click', () => {
        this.skinPreviewWeapon = this.game.player.weaponId;
        this.refreshSkinsModal();
        this.openModal('modal-skins');
      });

      document.getElementById('btn-lobby-settings').addEventListener('click', () => {
        this.syncSettingsInputs();
        this.openModal('modal-settings');
      });

      document.getElementById('btn-lobby-skins').addEventListener('click', () => {
        this.skinPreviewWeapon = this.game.player.weaponId;
        this.refreshSkinsModal();
        this.openModal('modal-skins');
      });

      document.getElementById('btn-lobby-sound').addEventListener('click', () => {
        window.SoundEngine.unlock();
        const s = this.game.save.settings;
        s.muted = !s.muted;
        window.SoundEngine.setVolumes({ muted: s.muted });
        this.game.persistProgress();
        this.updateSoundIcon(s.muted);
        this.showToast(s.muted ? 'Sound Muted' : 'Sound On');
      });

      document.getElementById('btn-exit-lobby').addEventListener('click', () => {
        this.game.returnToLobby();
      });

      document.getElementById('btn-result-next').addEventListener('click', () => {
        window.SoundEngine.unlock();
        this.game.startNextRound();
      });

      document.getElementById('btn-result-lobby').addEventListener('click', () => {
        this.game.returnToLobby();
      });

      document.getElementById('btn-final-play-again').addEventListener('click', () => {
        window.SoundEngine.unlock();
        this.hideFinalMatchResult();
        this.game.startMatch();
      });

      document.getElementById('btn-final-lobby').addEventListener('click', () => {
        this.hideFinalMatchResult();
        this.game.returnToLobby();
      });

      document.getElementById('btn-elim-lobby').addEventListener('click', () => {
        this.game.returnToLobby();
      });
    }

    // --- Weapon HUD Slots ---

    buildWeaponSlots() {
      this.elWeaponSlots.innerHTML = '';
      for (const w of window.WeaponCatalog.WEAPONS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'w-slot';
        btn.dataset.weaponId = w.id;
        btn.innerHTML = `<span class="w-slot-short">${w.short}</span><span class="w-slot-type">${w.type}</span>`;
        btn.addEventListener('pointerdown', (e) => {
          if (this.editingLayout) return;
          e.stopPropagation();
          window.SoundEngine.unlock();
          this.game.equipPlayerWeapon(w.id);
        });
        this.elWeaponSlots.appendChild(btn);
      }
    }

    bindControls() {
      window.addEventListener('pointerdown', () => window.SoundEngine.unlock(), { once: true });

      const joyZone = document.getElementById('joystick-zone');
      const joyKnob = document.getElementById('joystick-knob');
      let joyPointerId = null;
      let joyCenter = { x: 0, y: 0 };
      const maxRadius = 38;

      const updateJoystick = (clientX, clientY) => {
        const dx = clientX - joyCenter.x;
        const dy = clientY - joyCenter.y;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(maxRadius, dist);
        const ang = Math.atan2(dy, dx);
        const kx = Math.cos(ang) * clamped;
        const ky = Math.sin(ang) * clamped;
        joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
        this.game.input.joyX = kx / maxRadius;
        this.game.input.joyY = ky / maxRadius;
      };

      joyZone.addEventListener('pointerdown', (e) => {
        if (this.editingLayout) return;
        e.preventDefault();
        e.stopPropagation();
        window.SoundEngine.unlock();
        joyPointerId = e.pointerId;
        joyZone.setPointerCapture(e.pointerId);
        const rect = joyZone.getBoundingClientRect();
        joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        updateJoystick(e.clientX, e.clientY);
      });

      joyZone.addEventListener('pointermove', (e) => {
        if (this.editingLayout || e.pointerId !== joyPointerId) return;
        updateJoystick(e.clientX, e.clientY);
      });

      const resetJoystick = (e) => {
        if (e.pointerId !== joyPointerId) return;
        joyPointerId = null;
        joyKnob.style.transform = 'translate(0px, 0px)';
        this.game.input.joyX = 0;
        this.game.input.joyY = 0;
      };
      joyZone.addEventListener('pointerup', resetJoystick);
      joyZone.addEventListener('pointercancel', resetJoystick);

      const aimZone = document.getElementById('aim-zone');
      let aimPointerId = null;
      let lastAim = { x: 0, y: 0 };

      aimZone.addEventListener('pointerdown', (e) => {
        if (this.editingLayout) return;
        window.SoundEngine.unlock();
        if (aimPointerId !== null) return;
        aimPointerId = e.pointerId;
        aimZone.setPointerCapture(e.pointerId);
        lastAim = { x: e.clientX, y: e.clientY };
      });

      aimZone.addEventListener('pointermove', (e) => {
        if (this.editingLayout || e.pointerId !== aimPointerId) return;
        const dx = e.clientX - lastAim.x;
        const dy = e.clientY - lastAim.y;
        lastAim = { x: e.clientX, y: e.clientY };
        this.game.aimBy(dx, dy, 'look');
      });

      const releaseAim = (e) => {
        if (e.pointerId === aimPointerId) aimPointerId = null;
      };
      aimZone.addEventListener('pointerup', releaseAim);
      aimZone.addEventListener('pointercancel', releaseAim);

      const btnFire = document.getElementById('btn-fire');
      let firePointerId = null;
      let lastFireAim = { x: 0, y: 0 };
      btnFire.addEventListener('pointerdown', (e) => {
        if (this.editingLayout) return;
        e.preventDefault();
        e.stopPropagation();
        window.SoundEngine.unlock();
        firePointerId = e.pointerId;
        lastFireAim = { x: e.clientX, y: e.clientY };
        btnFire.setPointerCapture(e.pointerId);
        btnFire.classList.add('pressed');
        this.game.input.firing = true;
      });
      btnFire.addEventListener('pointermove', (e) => {
        if (this.editingLayout || e.pointerId !== firePointerId) return;
        const dx = e.clientX - lastFireAim.x;
        const dy = e.clientY - lastFireAim.y;
        lastFireAim = { x: e.clientX, y: e.clientY };
        this.game.aimBy(dx, dy, 'fire');
      });
      const stopFire = (e) => {
        if (e.pointerId !== firePointerId) return;
        firePointerId = null;
        btnFire.classList.remove('pressed');
        this.game.input.firing = false;
      };
      btnFire.addEventListener('pointerup', stopFire);
      btnFire.addEventListener('pointercancel', stopFire);

      document.getElementById('btn-jump').addEventListener('pointerdown', (e) => {
        if (this.editingLayout) return;
        e.preventDefault();
        e.stopPropagation();
        window.SoundEngine.unlock();
        this.game.input.jumpQueued = true;
      });

      this.elCrouchBtn.addEventListener('pointerdown', (e) => {
        if (this.editingLayout) return;
        e.preventDefault();
        e.stopPropagation();
        window.SoundEngine.unlock();
        this.game.toggleCrouch();
      });

      this.elScopeBtn.addEventListener('pointerdown', (e) => {
        if (this.editingLayout) return;
        e.preventDefault();
        e.stopPropagation();
        window.SoundEngine.unlock();
        this.game.toggleScope();
      });

      this.elScopeZoomBtn.addEventListener('pointerdown', (e) => {
        if (this.editingLayout) return;
        e.preventDefault();
        e.stopPropagation();
        window.SoundEngine.unlock();
        this.game.cycleScopeZoom();
      });

      document.getElementById('btn-reload').addEventListener('pointerdown', (e) => {
        if (this.editingLayout) return;
        e.preventDefault();
        e.stopPropagation();
        window.SoundEngine.unlock();
        this.game.triggerPlayerReload();
      });

      document.getElementById('btn-punch').addEventListener('pointerdown', (e) => {
        if (this.editingLayout) return;
        e.preventDefault();
        e.stopPropagation();
        window.SoundEngine.unlock();
        this.game.input.punchQueued = true;
      });

      this.elSpinBtn.addEventListener('click', (e) => {
        if (this.editingLayout) return;
        e.stopPropagation();
        window.SoundEngine.unlock();
        this.game.triggerSpin();
      });

      document.getElementById('btn-sound').addEventListener('click', () => {
        window.SoundEngine.unlock();
        const s = this.game.save.settings;
        s.muted = !s.muted;
        window.SoundEngine.setVolumes({ muted: s.muted });
        this.game.persistProgress();
        this.updateSoundIcon(s.muted);
        this.showToast(s.muted ? 'Sound Muted' : 'Sound On');
      });

      document.getElementById('btn-emote').addEventListener('click', () => {
        if (this.editingLayout) return;
        window.SoundEngine.unlock();
        this.game.triggerPlayerEmote();
      });

      document.getElementById('btn-screenshot').addEventListener('click', () => {
        this.takeScreenshot();
      });

      document.getElementById('btn-settings').addEventListener('click', () => {
        this.syncSettingsInputs();
        this.openModal('modal-settings');
      });

      document.getElementById('btn-scoreboard').addEventListener('click', () => {
        this.refreshScoreboard();
        this.openModal('modal-scoreboard');
      });

      document.getElementById('btn-weapon-stats').addEventListener('click', () => {
        if (this.editingLayout) return;
        this.refreshGunsSelection();
        this.openModal('screen-guns');
      });

      const openSkinsFn = () => {
        if (this.editingLayout) return;
        this.skinPreviewWeapon = this.game.player.weaponId;
        this.refreshSkinsModal();
        this.openModal('modal-skins');
      };
      document.getElementById('btn-skins').addEventListener('click', openSkinsFn);
      document.getElementById('btn-open-skins').addEventListener('click', openSkinsFn);

      window.addEventListener('keydown', (e) => {
        if (!this.elRegOverlay.classList.contains('hidden')) return;
        if (e.code === 'Space') this.game.input.jumpQueued = true;
        if (e.code === 'KeyR') this.game.triggerPlayerReload();
        if (e.code === 'KeyC') this.game.toggleCrouch();
        if (e.code === 'KeyQ') this.game.toggleScope();
        if (e.code === 'KeyF') this.game.input.punchQueued = true;
        if (e.code === 'KeyE') this.game.triggerPlayerEmote();
        if (e.code === 'Enter') this.game.triggerSpin();
      });
    }

    bindModals() {
      document.querySelectorAll('[data-close]').forEach((btn) => {
        btn.addEventListener('click', () => this.closeModal(btn.dataset.close));
      });
      document.querySelectorAll('.modal').forEach((m) => {
        m.addEventListener('click', (e) => {
          if (e.target === m) this.closeModal(m.id);
        });
      });

      // Sensitivity Sliders (1 - 200)
      document.getElementById('set-sens-camera').addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        this.game.save.settings.cameraSensitivity = val;
        document.getElementById('val-sens-camera').textContent = String(val);
        this.game.persistProgress();
      });

      document.getElementById('set-sens-aim').addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        this.game.save.settings.aimSensitivity = val;
        document.getElementById('val-sens-aim').textContent = String(val);
        this.game.persistProgress();
      });

      document.getElementById('set-sens-scope').addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        this.game.save.settings.scopeSensitivity = val;
        document.getElementById('val-sens-scope').textContent = String(val);
        this.game.persistProgress();
      });

      document.getElementById('set-sens-gyro').addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        this.game.save.settings.gyroSensitivity = val;
        document.getElementById('val-sens-gyro').textContent = String(val);
        this.game.persistProgress();
      });

      document.getElementById('set-scope-enabled').addEventListener('change', (e) => {
        this.game.setScopeEnabled(e.target.checked);
      });

      document.getElementById('set-scope-zoom').addEventListener('change', (e) => {
        const z = parseInt(e.target.value, 10) || 2;
        this.game.save.settings.scopeZoom = z;
        this.game.persistProgress();
        if (this.game.adsActive) {
          this.setScopeActive(true, this.game.getClampedScopeZoom(), this.game.getCompatibleScopes());
        }
      });

      document.getElementById('set-gyro-enabled').addEventListener('change', (e) => {
        this.game.setGyroEnabled(e.target.checked);
      });

      document.getElementById('btn-calibrate-gyro').addEventListener('click', () => {
        this.game.calibrateGyroscope();
      });

      document.querySelectorAll('.diff-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.game.setBotDifficulty(btn.dataset.diff);
          this.showToast(`AI Bot Difficulty: ${btn.textContent}`);
        });
      });

      document.getElementById('set-aimassist').addEventListener('change', (e) => {
        this.game.save.settings.aimAssist = e.target.checked;
        this.game.persistProgress();
      });

      document.getElementById('set-sfx').addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        this.game.save.settings.sfxVol = val;
        document.getElementById('val-sfx-vol').textContent = `${Math.round(val * 100)}%`;
        window.SoundEngine.setVolumes({ sfxVol: val });
        this.game.persistProgress();
      });

      document.getElementById('set-music').addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        this.game.save.settings.musicVol = val;
        document.getElementById('val-music-vol').textContent = `${Math.round(val * 100)}%`;
        window.SoundEngine.setVolumes({ musicVol: val });
        this.game.persistProgress();
      });

      document.getElementById('set-quality').addEventListener('change', (e) => {
        this.game.applyQuality(e.target.value);
        this.game.persistProgress();
      });

      document.getElementById('set-autospin').addEventListener('change', (e) => {
        this.game.save.settings.autoSpin = e.target.checked;
        this.game.persistProgress();
      });

      document.getElementById('btn-customize-layout').addEventListener('click', () => {
        this.closeModal('modal-settings');
        this.openLayoutEditor();
      });

      document.getElementById('btn-reset-save').addEventListener('click', () => {
        this.game.resetProgress();
      });
    }

    syncSettingsInputs() {
      const s = this.game.save.settings;
      document.getElementById('set-sens-camera').value = s.cameraSensitivity;
      document.getElementById('val-sens-camera').textContent = String(s.cameraSensitivity);
      document.getElementById('set-sens-aim').value = s.aimSensitivity;
      document.getElementById('val-sens-aim').textContent = String(s.aimSensitivity);
      document.getElementById('set-sens-scope').value = s.scopeSensitivity;
      document.getElementById('val-sens-scope').textContent = String(s.scopeSensitivity);
      document.getElementById('set-sens-gyro').value = s.gyroSensitivity;
      document.getElementById('val-sens-gyro').textContent = String(s.gyroSensitivity);

      document.getElementById('set-scope-enabled').checked = s.scopeEnabled !== false;
      document.getElementById('set-scope-zoom').value = String(s.scopeZoom || 2);

      const hasGyro = this.game.hasGyroscopeSupport();
      const gyroToggle = document.getElementById('set-gyro-enabled');
      const gyroMsg = document.getElementById('gyro-status-msg');
      const calBtn = document.getElementById('btn-calibrate-gyro');

      gyroToggle.checked = hasGyro && !!s.gyroEnabled;
      if (!hasGyro) {
        gyroMsg.textContent = 'Gyroscope sensor not supported on this device (Touch aiming active)';
        gyroMsg.classList.add('unavailable');
        calBtn.disabled = true;
      } else {
        gyroMsg.textContent = s.gyroEnabled
          ? 'Gyroscope active — tilt device to aim (Touch works alongside)'
          : 'Gyroscope sensor ready (Currently OFF)';
        gyroMsg.classList.remove('unavailable');
        calBtn.disabled = false;
      }

      document.querySelectorAll('.diff-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.diff === (s.botDifficulty || 'normal'));
      });

      document.getElementById('set-aimassist').checked = s.aimAssist;
      document.getElementById('set-sfx').value = s.sfxVol;
      document.getElementById('val-sfx-vol').textContent = `${Math.round(s.sfxVol * 100)}%`;
      document.getElementById('set-music').value = s.musicVol;
      document.getElementById('val-music-vol').textContent = `${Math.round(s.musicVol * 100)}%`;
      document.getElementById('set-quality').value = s.quality;
      document.getElementById('set-autospin').checked = s.autoSpin;
      this.updateSoundIcon(s.muted);
    }

    // --- Gun Skins 3D Preview & Menu ---

    initSkinPreview() {
      const canvas = document.getElementById('skin-preview-canvas');
      if (!canvas) return;
      this.skinRenderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      this.skinRenderer.setSize(240, 170, false);
      this.skinScene = new THREE.Scene();
      this.skinCamera = new THREE.PerspectiveCamera(42, 240 / 170, 0.1, 20);
      this.skinCamera.position.set(0.85, 0.42, 1.05);
      this.skinCamera.lookAt(0, 0.02, 0.18);

      const hemi = new THREE.HemisphereLight(0xffffff, 0x3b2d54, 1.0);
      const dir = new THREE.DirectionalLight(0xffd194, 0.9);
      dir.position.set(2, 3, 2);
      this.skinScene.add(hemi, dir);

      this.skinGunGroup = new THREE.Group();
      this.skinScene.add(this.skinGunGroup);
    }

    startSkinPreviewLoop() {
      if (this._skinAnimId) return;
      const loop = () => {
        if (document.getElementById('modal-skins').classList.contains('hidden')) {
          this._skinAnimId = null;
          return;
        }
        if (this.skinGunGroup) {
          this.skinGunGroup.rotation.y += 0.025;
        }
        this.skinRenderer.render(this.skinScene, this.skinCamera);
        this._skinAnimId = requestAnimationFrame(loop);
      };
      this._skinAnimId = requestAnimationFrame(loop);
    }

    updateSkinPreviewModel(weaponId, skinId) {
      if (!this.skinGunGroup) return;
      while (this.skinGunGroup.children.length > 0) {
        this.skinGunGroup.remove(this.skinGunGroup.children[0]);
      }
      const mesh = window.WeaponCatalog.createWeaponMesh(weaponId, skinId);
      mesh.position.set(0, 0, -0.18);
      this.skinGunGroup.add(mesh);

      const wSpec = window.WeaponCatalog.WEAPON_MAP[weaponId];
      const sSpec = window.WeaponCatalog.SKIN_MAP[skinId];
      document.getElementById('skin-preview-label').textContent = `${wSpec.name} • ${sSpec.name}`;
      document.getElementById('skin-preview-fx').textContent = `Hit Effect: ${sSpec.hitLabel}`;
    }

    refreshSkinsModal() {
      const wId = this.skinPreviewWeapon;
      document.getElementById('skins-coins-text').textContent = this.game.save.coins;

      const tabs = document.getElementById('skin-weapon-tabs');
      tabs.innerHTML = '';
      for (const w of window.WeaponCatalog.WEAPONS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'skin-tab' + (w.id === wId ? ' active' : '');
        b.textContent = w.short;
        b.addEventListener('click', () => {
          this.skinPreviewWeapon = w.id;
          this.refreshSkinsModal();
        });
        tabs.appendChild(b);
      }

      const unlocked = this.game.save.unlockedSkins[wId] || ['default'];
      const equipped = this.game.save.equippedSkins[wId] || 'default';
      this.updateSkinPreviewModel(wId, equipped);

      const grid = document.getElementById('skin-cards-grid');
      grid.innerHTML = '';
      for (const s of window.WeaponCatalog.SKINS) {
        const isUnlocked = unlocked.includes(s.id);
        const isEquipped = equipped === s.id;
        const card = document.createElement('div');
        card.className = 'skin-card' + (isEquipped ? ' equipped' : '');
        card.innerHTML = `
          <div class="skin-swatch" style="background:${s.swatch}"></div>
          <div class="skin-name">${s.name}</div>
          <div class="skin-fx">${s.hitLabel}</div>
          <div class="skin-action">${isEquipped ? 'EQUIPPED' : isUnlocked ? 'EQUIP' : `${s.price} Coins`}</div>
        `;
        card.addEventListener('click', () => {
          this.updateSkinPreviewModel(wId, s.id);
          if (this.game.equipOrBuySkin(wId, s.id)) {
            this.refreshSkinsModal();
          }
        });
        grid.appendChild(card);
      }
    }

    // --- Custom HUD Layout Editor ---

    initLayoutEditor() {
      const items = document.querySelectorAll('.hud-customizable');
      const sizeInput = document.getElementById('layout-size');
      const opacityInput = document.getElementById('layout-opacity');

      items.forEach((el) => {
        const hudId = el.dataset.hudId;
        let dragging = false;
        let pid = null;
        let startPt = { x: 0, y: 0 };
        let startOffset = { dx: 0, dy: 0 };

        el.addEventListener('pointerdown', (e) => {
          if (!this.editingLayout) return;
          e.preventDefault();
          e.stopPropagation();
          this.selectHudElement(hudId);
          dragging = true;
          pid = e.pointerId;
          el.setPointerCapture(pid);
          startPt = { x: e.clientX, y: e.clientY };
          const cur = this.draftLayout[hudId] || { dx: 0, dy: 0, scale: 1, opacity: 1 };
          startOffset = { dx: cur.dx, dy: cur.dy };
        });

        el.addEventListener('pointermove', (e) => {
          if (!this.editingLayout || !dragging || e.pointerId !== pid) return;
          const entry = this.draftLayout[hudId] || { dx: 0, dy: 0, scale: 1, opacity: 1 };
          entry.dx = Math.round(startOffset.dx + (e.clientX - startPt.x));
          entry.dy = Math.round(startOffset.dy + (e.clientY - startPt.y));
          this.draftLayout[hudId] = entry;
          this.applyElementLayout(el, entry);
        });

        const endDrag = (e) => {
          if (e.pointerId === pid) dragging = false;
        };
        el.addEventListener('pointerup', endDrag);
        el.addEventListener('pointercancel', endDrag);
      });

      sizeInput.addEventListener('input', () => {
        if (!this.selectedHudId) return;
        const entry = this.draftLayout[this.selectedHudId] || { dx: 0, dy: 0, scale: 1, opacity: 1 };
        entry.scale = parseFloat(sizeInput.value);
        this.draftLayout[this.selectedHudId] = entry;
        this.applyLayoutMap(this.draftLayout);
      });

      opacityInput.addEventListener('input', () => {
        if (!this.selectedHudId) return;
        const entry = this.draftLayout[this.selectedHudId] || { dx: 0, dy: 0, scale: 1, opacity: 1 };
        entry.opacity = parseFloat(opacityInput.value);
        this.draftLayout[this.selectedHudId] = entry;
        this.applyLayoutMap(this.draftLayout);
      });

      document.getElementById('layout-save-btn').addEventListener('click', () => {
        this.game.save.hudLayout = JSON.parse(JSON.stringify(this.draftLayout));
        this.game.persistProgress();
        this.closeLayoutEditor();
        this.showToast('HUD Layout Saved!');
      });

      document.getElementById('layout-reset-btn').addEventListener('click', () => {
        this.draftLayout = {};
        this.applyLayoutMap(this.draftLayout);
        sizeInput.value = 1;
        opacityInput.value = 1;
        this.showToast('Layout Reset');
      });

      document.getElementById('layout-cancel-btn').addEventListener('click', () => {
        this.applySavedHudLayout();
        this.closeLayoutEditor();
      });

      const toolbar = document.getElementById('layout-toolbar');
      const prevBanner = document.getElementById('layout-preview-banner');
      document.getElementById('layout-preview-btn').addEventListener('click', () => {
        toolbar.classList.add('hidden');
        this.elHud.classList.remove('editing');
        prevBanner.classList.remove('hidden');
      });
      prevBanner.addEventListener('click', () => {
        prevBanner.classList.add('hidden');
        toolbar.classList.remove('hidden');
        this.elHud.classList.add('editing');
      });
    }

    selectHudElement(hudId) {
      this.selectedHudId = hudId;
      document.querySelectorAll('.hud-customizable').forEach((el) => {
        const match = el.dataset.hudId === hudId;
        el.classList.toggle('layout-selected', match);
        if (match) {
          document.getElementById('layout-selected-name').textContent = el.dataset.hudLabel;
        }
      });
      const entry = this.draftLayout[hudId] || { dx: 0, dy: 0, scale: 1, opacity: 1 };
      document.getElementById('layout-size').value = entry.scale;
      document.getElementById('layout-opacity').value = entry.opacity;
    }

    applyElementLayout(el, entry) {
      const dx = entry ? entry.dx || 0 : 0;
      const dy = entry ? entry.dy || 0 : 0;
      const scale = entry ? entry.scale || 1 : 1;
      const opacity = entry && typeof entry.opacity === 'number' ? entry.opacity : 1;
      const baseTx = el.dataset.hudId === 'weaponSlots' ? 'translateX(-50%) ' : '';
      el.style.transform = `${baseTx}translate(${dx}px, ${dy}px) scale(${scale})`;
      el.style.opacity = opacity;
    }

    applyLayoutMap(layoutMap) {
      const map = layoutMap || {};
      document.querySelectorAll('.hud-customizable').forEach((el) => {
        this.applyElementLayout(el, map[el.dataset.hudId]);
      });
    }

    applySavedHudLayout() {
      this.applyLayoutMap(this.game.save.hudLayout || {});
    }

    openLayoutEditor() {
      this.editingLayout = true;
      this._tempHudForLayout = this.game.screenMode === 'LOBBY';
      if (this._tempHudForLayout) {
        this.elLobbyOverlay.classList.add('hidden');
        this.elHud.classList.remove('hidden');
      }
      this.draftLayout = JSON.parse(JSON.stringify(this.game.save.hudLayout || {}));
      this.elHud.classList.add('editing');
      document.getElementById('layout-editor-overlay').classList.remove('hidden');
      this.selectHudElement('fire');
    }

    closeLayoutEditor() {
      this.editingLayout = false;
      this.selectedHudId = null;
      this.elHud.classList.remove('editing');
      document.getElementById('layout-editor-overlay').classList.add('hidden');
      document.getElementById('layout-toolbar').classList.remove('hidden');
      document.getElementById('layout-preview-banner').classList.add('hidden');
      document.querySelectorAll('.hud-customizable').forEach((el) => {
        el.classList.remove('layout-selected');
      });
      if (this._tempHudForLayout) {
        this._tempHudForLayout = false;
        this.setScreenMode(this.game.screenMode);
      }
    }

    // --- Modal & Back Button Helpers ---

    updateSoundIcon(muted) {
      document.getElementById('icon-sound-on').classList.toggle('hidden', muted);
      document.getElementById('icon-sound-off').classList.toggle('hidden', !muted);
      const lOn = document.getElementById('lobby-sound-on');
      const lOff = document.getElementById('lobby-sound-off');
      if (lOn) lOn.classList.toggle('hidden', muted);
      if (lOff) lOff.classList.toggle('hidden', !muted);
    }

    openModal(id) {
      document.getElementById(id).classList.remove('hidden');
      if (id === 'modal-skins') this.startSkinPreviewLoop();
    }

    closeModal(id) {
      document.getElementById(id).classList.add('hidden');
    }

    closeTopModal() {
      if (this.editingLayout) {
        this.applySavedHudLayout();
        this.closeLayoutEditor();
        return true;
      }
      if (!this.elRegOverlay.classList.contains('hidden')) {
        if (this.regEditingMode) {
          this.elRegOverlay.classList.add('hidden');
          return true;
        }
        return false;
      }
      const open = Array.from(document.querySelectorAll('.modal:not(.hidden)'));
      if (open.length > 0) {
        open[open.length - 1].classList.add('hidden');
        return true;
      }
      if (this.game && this.game.screenMode === 'MATCH') {
        this.game.returnToLobby();
        this.showToast('Returned to Lobby');
        return true;
      }
      return false;
    }

    refreshScoreboard() {
      const list = document.getElementById('scoreboard-list');
      const all = this.game.getAllParticipants().sort((a, b) => b.kills - a.kills || b.survived - a.survived);
      document.getElementById('score-player-count').textContent = `Players: ${all.length}`;
      document.getElementById('score-round-count').textContent = `Round ${this.game.roundNumber}/${this.game.maxRounds}`;

      list.innerHTML = `
        <div class="score-row head">
          <span>Player</span><span>Kills</span><span>Survived</span><span>HP</span>
        </div>
      `;
      for (const c of all) {
        const row = document.createElement('div');
        row.className = 'score-row' + (c.isPlayer ? ' is-me' : '');
        row.innerHTML = `
          <span>${c.name}${c === this.game.hunterChar ? ' 🔫' : ''}</span>
          <span>${c.kills}</span>
          <span>${c.survived}</span>
          <span>${c.alive ? c.hp : 'KO'}</span>
        `;
        list.appendChild(row);
      }
    }

    // --- HUD Setters ---

    setBanner(text, color = '#5dff52') {
      this.elState.textContent = text;
      this.elState.style.color = color;
    }

    updateRoundPill(roundNum, maxRounds) {
      if (this.elRoundPill) {
        this.elRoundPill.textContent = `R ${roundNum}/${maxRounds}`;
      }
    }

    updateMissionPill(text) {
      if (this.elMissionPill) {
        this.elMissionPill.textContent = text || '';
        this.elMissionPill.classList.toggle('hidden', !text);
      }
    }

    setRoundTimer(text) {
      if (!text) {
        this.elTimer.classList.add('hidden');
      } else {
        this.elTimer.textContent = text;
        this.elTimer.classList.remove('hidden');
      }
    }

    setSpinVisible(visible) {
      this.elSpinBtn.classList.toggle('hidden', !visible);
    }

    setSpinEnabled(enabled) {
      this.elSpinBtn.disabled = !enabled;
    }

    updateExp(level, exp) {
      this.elExpFill.style.width = `${Math.min(100, exp)}%`;
      this.elExpText.textContent = `Lev ${level}  ${exp}/100 EXP`;
    }

    updateCoins(coins) {
      this.elCoinsText.textContent = coins;
    }

    updatePlayerCount(alive, total) {
      this.elPlayerCount.textContent = `Alive: ${alive}/${total}`;
    }

    updateRoleBadge(isHunter, isGunFight = false) {
      if (isGunFight) {
        this.elRoleBadge.textContent = 'GUN FIGHT';
        this.elRoleBadge.className = 'role-badge hunter';
      } else {
        this.elRoleBadge.textContent = isHunter ? 'HUNTER' : 'UNARMED';
        this.elRoleBadge.className = `role-badge ${isHunter ? 'hunter' : 'unarmed'}`;
      }
    }

    setCrouchActive(active) {
      this.elCrouchBtn.classList.toggle('toggled', active);
    }

    setScopeButtonVisible(visible) {
      this.elScopeBtn.classList.toggle('hidden', !visible);
    }

    setScopeActive(active, zoomLevel = 2, compatibleLevels = [1, 2, 4, 6, 8]) {
      const showOptic = !!active && (!this.game || this.game.screenMode === 'MATCH');
      this.elScopeBtn.classList.toggle('toggled', showOptic);
      this.elCrosshair.classList.toggle('scoped', showOptic);
      this.elScopeOverlay.classList.toggle('hidden', !showOptic);
      this.elScopeZoomBtn.classList.toggle('hidden', !showOptic);
      this.elScopeZoomBtn.textContent = `${zoomLevel}x`;
      this.elScopeZoomTag.textContent = `${zoomLevel}x`;

      if (this.elScopeZoomBar) {
        this.elScopeZoomBar.innerHTML = '';
        if (showOptic) {
          for (const lvl of compatibleLevels) {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'scope-chip' + (lvl === zoomLevel ? ' active' : '');
            chip.textContent = `${lvl}x`;
            chip.addEventListener('pointerdown', (e) => {
              e.preventDefault();
              e.stopPropagation();
              if (this.game) this.game.setScopeZoomLevel(lvl);
            });
            this.elScopeZoomBar.appendChild(chip);
          }
        }
      }
    }

    updateCrosshairSpread(spread, scoped) {
      const gap = Math.round(Math.min(18, spread * 140) * (scoped ? 0.6 : 1));
      this.elChTop.style.transform = `translateY(${-gap}px)`;
      this.elChBot.style.transform = `translateY(${gap}px)`;
      this.elChLeft.style.transform = `translateX(${-gap}px)`;
      this.elChRight.style.transform = `translateX(${gap}px)`;
    }

    updateHp(hp, maxHp) {
      const pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
      this.elHpFill.style.width = `${pct}%`;
      this.elHpFill.style.background =
        pct > 50
          ? 'linear-gradient(90deg, #16a34a, #22c55e)'
          : pct > 25
            ? 'linear-gradient(90deg, #d97706, #f59e0b)'
            : 'linear-gradient(90deg, #dc2626, #ef4444)';
      this.elHpText.textContent = `HP ${hp}/${maxHp}`;
    }

    updateWeaponHud(player) {
      const spec = window.WeaponCatalog.WEAPON_MAP[player.weaponId];
      const ammo = player.ammo[player.weaponId];
      const resText = ammo.reserve === Infinity ? '∞' : ammo.reserve;
      this.elWeaponBadge.textContent = spec.name;
      this.elAmmoText.textContent = `${ammo.mag}/${resText}`;

      this.elWeaponSlots.querySelectorAll('.w-slot').forEach((slot) => {
        slot.classList.toggle('active', slot.dataset.weaponId === player.weaponId);
      });
    }

    setReloadProgress(progress) {
      this.elReloadRing.style.height = `${Math.round(progress * 100)}%`;
    }

    flashHitmarker() {
      this.elHitmarker.classList.add('active');
      clearTimeout(this.hitmarkerTimer);
      this.hitmarkerTimer = setTimeout(() => {
        this.elHitmarker.classList.remove('active');
      }, 95);
    }

    pushFeed(text, kind = 'kill') {
      const item = document.createElement('div');
      item.className = `feed-item ${kind}`;
      item.textContent = text;
      this.elKillFeed.prepend(item);
      while (this.elKillFeed.children.length > 4) {
        this.elKillFeed.lastElementChild.remove();
      }
      setTimeout(() => {
        if (item.parentNode) item.remove();
      }, 6500);
    }

    showToast(text) {
      this.elToast.classList.remove('round-winner');
      this.elToast.textContent = text;
      this.elToast.classList.remove('hidden');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        this.elToast.classList.add('hidden');
      }, 2200);
    }

    showRoundWinnerBanner(winnerName) {
      const banner = document.createElement('div');
      banner.className = 'round-winner-banner';

      const label = document.createElement('span');
      label.className = 'round-winner-label';
      label.textContent = '★ ROUND WINNER ★';

      const nameEl = document.createElement('span');
      nameEl.className = 'round-winner-name';
      nameEl.textContent = winnerName;

      banner.appendChild(label);
      banner.appendChild(nameEl);

      this.elToast.innerHTML = '';
      this.elToast.appendChild(banner);
      this.elToast.classList.add('round-winner');
      this.elToast.classList.remove('hidden');

      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        this.elToast.classList.add('hidden');
        this.elToast.classList.remove('round-winner');
      }, 2800);
    }

    showRoundResult({ roundText, title, sub, kills, exp, coins, survivors, nextText }) {
      document.getElementById('result-round-badge').textContent = roundText || 'ROUND COMPLETE';
      document.getElementById('result-title').textContent = title;
      document.getElementById('result-sub').textContent = sub || '';
      document.getElementById('res-kills').textContent = kills;
      document.getElementById('res-exp').textContent = `+${exp} EXP`;
      document.getElementById('res-coins').textContent = `+${coins}`;
      document.getElementById('result-survivors').textContent = `Alive: ${survivors}`;
      document.getElementById('result-next').textContent = nextText || 'Next round starting soon...';
      this.elResultOverlay.classList.remove('hidden');
    }

    updateResultCountdown(text) {
      const el = document.getElementById('result-next');
      if (el) el.textContent = text;
    }

    hideRoundResult() {
      this.elResultOverlay.classList.add('hidden');
    }

    showFinalMatchResult({ title, sub, winsText, kills, headshots, exp, coins }) {
      document.getElementById('final-title').textContent = title;
      document.getElementById('final-sub').textContent = sub;
      document.getElementById('final-wins').textContent = winsText;
      document.getElementById('final-kills').textContent = kills;
      document.getElementById('final-headshots').textContent = headshots;
      document.getElementById('final-rewards').textContent = `+${exp} EXP`;
      document.getElementById('final-mvp').textContent = `Total Match Coins Earned: +${coins}`;
      this.elFinalOverlay.classList.remove('hidden');
    }

    hideFinalMatchResult() {
      this.elFinalOverlay.classList.add('hidden');
    }

    showEliminatedOverlay(killerName) {
      this.elRespawnBy.textContent = `Eliminated by ${killerName}`;
      this.elRespawnTimer.textContent = 'Waiting for round to finish...';
      this.elRespawnOverlay.classList.remove('hidden');
    }

    hideEliminatedOverlay() {
      this.elRespawnOverlay.classList.add('hidden');
    }

    // --- 3D Projected Nameplates & Damage Popups ---

    registerTag(bot) {
      if (this.tags.has(bot.id)) return;
      const el = document.createElement('div');
      el.className = 'char-tag';
      el.innerHTML = `
        <div class="char-tag-name">${bot.name}</div>
        <div class="char-tag-hp"><div class="char-tag-hp-fill" style="width:100%"></div></div>
      `;
      this.elWorldTags.appendChild(el);
      this.tags.set(bot.id, { el, fill: el.querySelector('.char-tag-hp-fill') });
    }

    removeTag(botId) {
      const entry = this.tags.get(botId);
      if (entry) {
        entry.el.remove();
        this.tags.delete(botId);
      }
    }

    updateWorldTags(bots, hunterChar, camera) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      for (const b of bots) {
        const entry = this.tags.get(b.id);
        if (!entry) continue;
        if (!b.alive) {
          entry.el.style.display = 'none';
          continue;
        }
        this._projVec.set(b.pos.x, b.pos.y + (b.crouching ? 2.0 : 2.45), b.pos.z).project(camera);
        if (this._projVec.z > 1 || this._projVec.z < -1) {
          entry.el.style.display = 'none';
          continue;
        }
        const sx = (this._projVec.x * 0.5 + 0.5) * w;
        const sy = (-this._projVec.y * 0.5 + 0.5) * h;
        entry.el.style.display = 'flex';
        entry.el.style.left = `${sx}px`;
        entry.el.style.top = `${sy}px`;
        entry.el.classList.toggle('is-hunter', b === hunterChar);
        entry.fill.style.width = `${Math.max(0, (b.hp / b.maxHp) * 100)}%`;
      }
    }

    spawnDamagePopup(worldPos, text, camera, isExp = false, isHeadshot = false, isLegshot = false) {
      const v = worldPos.clone().project(camera);
      if (v.z > 1) return;
      const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
      const el = document.createElement('div');
      el.className = 'dmg-pop' + (isExp ? ' xp' : isHeadshot ? ' headshot' : isLegshot ? ' leg' : '');
      el.textContent = text;
      el.style.left = `${sx}px`;
      el.style.top = `${sy}px`;
      this.elPopups.appendChild(el);
      setTimeout(() => el.remove(), 700);
    }

    takeScreenshot() {
      const dataUrl = this.game.captureScreenshotDataUrl();
      if (window.AndroidBridge && typeof window.AndroidBridge.saveScreenshot === 'function') {
        window.AndroidBridge.saveScreenshot(dataUrl);
      } else {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `SpinBottleArena_${Date.now()}.png`;
        a.click();
        this.showToast('Screenshot saved!');
      }
    }
  }

  window.GameUI = GameUI;
})();
