/**
 * Touch controls (joystick, swipe aim, fire/jump/reload/punch/spin),
 * HUD updates, projected 3D nameplates, weapon stats menu, scoreboard, and settings.
 */
(function () {
  class GameUI {
    constructor() {
      this.elState = document.getElementById('state-text');
      this.elExpFill = document.getElementById('exp-fill');
      this.elExpText = document.getElementById('exp-text');
      this.elHpFill = document.getElementById('hp-fill');
      this.elHpText = document.getElementById('hp-text');
      this.elAmmoText = document.getElementById('ammo-text');
      this.elWeaponBadge = document.getElementById('weapon-name-badge');
      this.elWeaponSlots = document.getElementById('weapon-slots');
      this.elReloadRing = document.getElementById('reload-ring');
      this.elSpinBtn = document.getElementById('btn-spin');
      this.elHitmarker = document.getElementById('hitmarker');
      this.elKillFeed = document.getElementById('kill-feed');
      this.elWorldTags = document.getElementById('world-tags');
      this.elPopups = document.getElementById('damage-popups');
      this.elToast = document.getElementById('center-toast');
      this.elRespawnOverlay = document.getElementById('respawn-overlay');
      this.elRespawnBy = document.getElementById('respawn-by');
      this.elRespawnTimer = document.getElementById('respawn-timer');

      this.tags = new Map();
      this.toastTimer = null;
      this.hitmarkerTimer = null;
      this._projVec = new THREE.Vector3();
      this.game = null;
    }

    attachGame(game) {
      this.game = game;
      this.buildWeaponSlots();
      this.buildWeaponStatsModal();
      this.bindControls();
      this.bindModals();
      this.syncSettingsInputs();

      for (const c of game.getAllParticipants()) {
        this.registerTag(c);
      }
    }

    buildWeaponSlots() {
      this.elWeaponSlots.innerHTML = '';
      for (const w of window.WeaponCatalog.WEAPONS) {
        const btn = document.createElement('button');
        btn.className = 'w-slot';
        btn.dataset.weaponId = w.id;
        btn.innerHTML = `<span class="w-slot-short">${w.short}</span><span class="w-slot-type">${w.type}</span>`;
        btn.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          window.SoundEngine.unlock();
          this.game.equipPlayerWeapon(w.id);
        });
        this.elWeaponSlots.appendChild(btn);
      }
    }

    buildWeaponStatsModal() {
      const grid = document.getElementById('weapon-stats-grid');
      grid.innerHTML = '';
      for (const w of window.WeaponCatalog.WEAPONS) {
        const totalDmg = w.damage * w.pellets;
        const dmgPct = Math.min(100, Math.round((totalDmg / 128) * 100));
        const ratePct = Math.min(100, Math.round((w.fireRate / 13) * 100));
        const accPct = Math.min(100, Math.max(18, Math.round((1 - w.spread / 0.15) * 100)));
        const reserveLabel = w.reserveMax === Infinity ? '∞' : w.reserveMax;

        const card = document.createElement('div');
        card.className = 'weapon-card';
        card.dataset.weaponId = w.id;
        card.innerHTML = `
          <div class="weapon-card-top">
            <span class="weapon-card-name">${w.name}</span>
            <span class="weapon-card-tag">${w.type}</span>
          </div>
          <div class="weapon-card-desc">${w.desc}</div>
          <div class="stat-line"><span class="stat-label">Damage</span><div class="stat-track"><div class="stat-bar" style="width:${dmgPct}%"></div></div><span>${totalDmg}</span></div>
          <div class="stat-line"><span class="stat-label">Fire Rate</span><div class="stat-track"><div class="stat-bar" style="width:${ratePct}%"></div></div><span>${w.fireRate}/s</span></div>
          <div class="stat-line"><span class="stat-label">Accuracy</span><div class="stat-track"><div class="stat-bar" style="width:${accPct}%"></div></div><span>${accPct}%</span></div>
          <div class="stat-line"><span class="stat-label">Mag / Res</span><span>${w.magSize} / ${reserveLabel} • ${w.reloadTime}s reload</span></div>
        `;
        card.addEventListener('click', () => {
          this.game.equipPlayerWeapon(w.id);
          this.closeModal('modal-weapons');
        });
        grid.appendChild(card);
      }
    }

    bindControls() {
      // Unlock Web Audio on first touch/click anywhere
      window.addEventListener('pointerdown', () => window.SoundEngine.unlock(), { once: true });

      // 1. Virtual Left Movement Joystick (multi-touch pointerId safe)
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
        if (e.pointerId !== joyPointerId) return;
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

      // 2. Swipe-to-Aim on Arena Surface
      const aimZone = document.getElementById('aim-zone');
      let aimPointerId = null;
      let lastAim = { x: 0, y: 0 };

      aimZone.addEventListener('pointerdown', (e) => {
        window.SoundEngine.unlock();
        if (aimPointerId !== null) return;
        aimPointerId = e.pointerId;
        aimZone.setPointerCapture(e.pointerId);
        lastAim = { x: e.clientX, y: e.clientY };
      });

      aimZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== aimPointerId) return;
        const dx = e.clientX - lastAim.x;
        const dy = e.clientY - lastAim.y;
        lastAim = { x: e.clientX, y: e.clientY };
        this.game.aimBy(dx, dy);
      });

      const releaseAim = (e) => {
        if (e.pointerId === aimPointerId) aimPointerId = null;
      };
      aimZone.addEventListener('pointerup', releaseAim);
      aimZone.addEventListener('pointercancel', releaseAim);

      // 3. Action Buttons (Fire, Jump, Reload, Punch, Spin)
      const btnFire = document.getElementById('btn-fire');
      let firePointerId = null;
      let lastFireAim = { x: 0, y: 0 };
      btnFire.addEventListener('pointerdown', (e) => {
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
        if (e.pointerId !== firePointerId) return;
        const dx = e.clientX - lastFireAim.x;
        const dy = e.clientY - lastFireAim.y;
        lastFireAim = { x: e.clientX, y: e.clientY };
        this.game.aimBy(dx, dy);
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
        e.preventDefault();
        e.stopPropagation();
        window.SoundEngine.unlock();
        this.game.input.jumpQueued = true;
      });

      document.getElementById('btn-reload').addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        window.SoundEngine.unlock();
        this.game.triggerPlayerReload();
      });

      document.getElementById('btn-punch').addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        window.SoundEngine.unlock();
        this.game.input.punchQueued = true;
      });

      this.elSpinBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        window.SoundEngine.unlock();
        this.game.triggerSpin();
      });

      // 4. Top-Left Utility Buttons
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
        window.SoundEngine.unlock();
        this.game.triggerPlayerEmote();
      });

      document.getElementById('btn-screenshot').addEventListener('click', () => {
        this.takeScreenshot();
      });

      document.getElementById('btn-settings').addEventListener('click', () => {
        this.openModal('modal-settings');
      });

      document.getElementById('btn-scoreboard').addEventListener('click', () => {
        this.refreshScoreboard();
        this.openModal('modal-scoreboard');
      });

      document.getElementById('btn-weapon-stats').addEventListener('click', () => {
        this.refreshWeaponStatsSelection();
        this.openModal('modal-weapons');
      });

      // Optional keyboard support for desktop testing
      window.addEventListener('keydown', (e) => {
        if (e.code === 'Space') this.game.input.jumpQueued = true;
        if (e.code === 'KeyR') this.game.triggerPlayerReload();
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
          if (e.target === m) m.classList.add('hidden');
        });
      });

      document.getElementById('set-sensitivity').addEventListener('input', (e) => {
        this.game.save.settings.sensitivity = parseFloat(e.target.value);
        this.game.persistProgress();
      });
      document.getElementById('set-sfx').addEventListener('input', (e) => {
        this.game.save.settings.sfxVol = parseFloat(e.target.value);
        window.SoundEngine.setVolumes({ sfxVol: this.game.save.settings.sfxVol });
        this.game.persistProgress();
      });
      document.getElementById('set-music').addEventListener('input', (e) => {
        this.game.save.settings.musicVol = parseFloat(e.target.value);
        window.SoundEngine.setVolumes({ musicVol: this.game.save.settings.musicVol });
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
      document.getElementById('btn-reset-save').addEventListener('click', () => {
        this.game.resetProgress();
      });
    }

    syncSettingsInputs() {
      const s = this.game.save.settings;
      document.getElementById('set-sensitivity').value = s.sensitivity;
      document.getElementById('set-sfx').value = s.sfxVol;
      document.getElementById('set-music').value = s.musicVol;
      document.getElementById('set-quality').value = s.quality;
      document.getElementById('set-autospin').checked = s.autoSpin;
      this.updateSoundIcon(s.muted);
    }

    updateSoundIcon(muted) {
      document.getElementById('icon-sound-on').classList.toggle('hidden', muted);
      document.getElementById('icon-sound-off').classList.toggle('hidden', !muted);
    }

    openModal(id) {
      document.getElementById(id).classList.remove('hidden');
    }

    closeModal(id) {
      document.getElementById(id).classList.add('hidden');
    }

    closeTopModal() {
      const open = Array.from(document.querySelectorAll('.modal:not(.hidden)'));
      if (open.length > 0) {
        open[open.length - 1].classList.add('hidden');
        return true;
      }
      return false;
    }

    refreshWeaponStatsSelection() {
      document.querySelectorAll('.weapon-card').forEach((card) => {
        card.classList.toggle('selected', card.dataset.weaponId === this.game.player.weaponId);
      });
    }

    refreshScoreboard() {
      const list = document.getElementById('scoreboard-list');
      const all = this.game.getAllParticipants().sort((a, b) => b.kills - a.kills || b.survived - a.survived);
      document.getElementById('score-player-count').textContent = `Players: ${all.length}/8`;
      document.getElementById('score-round-count').textContent = `Round #${this.game.roundNumber}`;

      list.innerHTML = `
        <div class="score-row head">
          <span>Player</span><span>Kills</span><span>Survived</span><span>HP</span>
        </div>
      `;
      for (const c of all) {
        const row = document.createElement('div');
        row.className = 'score-row' + (c.isPlayer ? ' is-me' : '');
        row.innerHTML = `
          <span>${c.name}${c === this.game.chosenTarget ? ' 🎯' : ''}</span>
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

    setSpinEnabled(enabled) {
      this.elSpinBtn.disabled = !enabled;
    }

    updateExp(level, exp) {
      this.elExpFill.style.width = `${Math.min(100, exp)}%`;
      this.elExpText.textContent = `Lev ${level}  ${exp}/100 EXP`;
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

    /**
     * Injects the Round Winner banner with the winner's name into #center-toast.
     */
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
      }, 2600);
    }

    showRespawnOverlay(killerName, secs) {
      this.elRespawnBy.textContent = `Eliminated by ${killerName}`;
      this.elRespawnTimer.textContent = `Respawning in ${secs}...`;
      this.elRespawnOverlay.classList.remove('hidden');
    }

    updateRespawnTimer(secs) {
      this.elRespawnTimer.textContent = `Respawning in ${secs}...`;
    }

    hideRespawnOverlay() {
      this.elRespawnOverlay.classList.add('hidden');
    }

    // --- 3D Projected Nameplates & Damage Popups ---

    registerTag(char) {
      if (this.tags.has(char.id)) return;
      const el = document.createElement('div');
      el.className = 'char-tag' + (char.isPlayer ? ' is-player' : '');
      el.innerHTML = `
        <div class="char-tag-name">${char.name}</div>
        <div class="char-tag-hp"><div class="char-tag-hp-fill" style="width:100%"></div></div>
      `;
      this.elWorldTags.appendChild(el);
      this.tags.set(char.id, {
        el,
        fill: el.querySelector('.char-tag-hp-fill')
      });
    }

    removeTag(charId) {
      const entry = this.tags.get(charId);
      if (entry) {
        entry.el.remove();
        this.tags.delete(charId);
      }
    }

    updateWorldTags(chars, chosenTarget, camera) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      for (const c of chars) {
        const entry = this.tags.get(c.id);
        if (!entry) continue;
        if (!c.alive || c.isPlayer) {
          entry.el.style.display = 'none';
          continue;
        }
        this._projVec.set(c.pos.x, c.pos.y + 2.45, c.pos.z).project(camera);
        if (this._projVec.z > 1 || this._projVec.z < -1) {
          entry.el.style.display = 'none';
          continue;
        }
        const sx = (this._projVec.x * 0.5 + 0.5) * w;
        const sy = (-this._projVec.y * 0.5 + 0.5) * h;
        entry.el.style.display = 'flex';
        entry.el.style.left = `${sx}px`;
        entry.el.style.top = `${sy}px`;
        entry.el.classList.toggle('is-target', c === chosenTarget);
        entry.fill.style.width = `${Math.max(0, (c.hp / c.maxHp) * 100)}%`;
      }
    }

    spawnDamagePopup(worldPos, text, camera, isExp = false) {
      const v = worldPos.clone().project(camera);
      if (v.z > 1) return;
      const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
      const el = document.createElement('div');
      el.className = 'dmg-pop' + (isExp ? ' xp' : '');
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
