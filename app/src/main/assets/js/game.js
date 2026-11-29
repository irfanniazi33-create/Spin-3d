/**
 * Core Game Simulation:
 * - Three.js renderer + lighting optimized for 60 FPS on mobile
 * - Player movement, jump, punch, shooting, third-person camera
 * - Spin-the-Bottle loop (WAITING -> SPINNING -> LOCKED -> FIRE -> ROUND_OVER)
 * - Dynamic AI bots joining & leaving every 15-30s (total 4-8 players)
 * - EXP / Level progression saved in localStorage
 */
(function () {
  const SAVE_KEY = 'spin_bottle_arena_save_v1';

  class ArenaGame {
    constructor(canvas, uiCallbacks) {
      this.canvas = canvas;
      this.ui = uiCallbacks;

      this.loadProgress();
      this.initThree();

      this.arena = window.ArenaBuilder.createArena(this.scene);
      this.fx = new window.EffectsPool(this.scene);

      // Participants
      this.player = null;
      this.bots = [];
      this.nextBotSeq = 1;
      this.spawnInitialParticipants();

      // Input state
      this.input = {
        joyX: 0,
        joyY: 0,
        firing: false,
        jumpQueued: false,
        punchQueued: false
      };

      // Game Loop State Machine
      this.state = 'WAITING'; // WAITING | SPINNING | LOCKED | FIRE | ROUND_OVER
      this.stateTimer = 0;
      this.roundNumber = 1;
      this.bottleAngle = 0;
      this.bottleOmega = 0;
      this.lastTickStep = 0;
      this.spinLockAngleStart = 0;
      this.spinLockAngleTarget = 0;
      this.spinEaseTimer = 0;
      this.chosenTarget = null;
      this.roundKiller = null;
      this.lastCountdownBeep = 0;
      this.playerRespawnTimer = 0;

      // Bot join/leave timer (15-30s)
      this.botChurnTimer = 15 + Math.random() * 15;

      // Scratch vectors (reused to avoid GC pressure)
      this._v1 = new THREE.Vector3();
      this._v2 = new THREE.Vector3();
      this._v3 = new THREE.Vector3();
      this._camDir = new THREE.Vector3();
      this._rayOrigin = new THREE.Vector3();

      this.elapsed = 0;
      this.lastFrameTime = performance.now();
      this._running = true;

      this.syncAllHud();
    }

    loadProgress() {
      const defaults = {
        level: 1,
        exp: 0,
        lastWeapon: 'ar1',
        totalKills: 0,
        totalSurvived: 0,
        settings: {
          sensitivity: 1.0,
          sfxVol: 0.8,
          musicVol: 0.45,
          muted: false,
          quality: 'medium',
          autoSpin: false
        }
      };
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          this.save = {
            ...defaults,
            ...parsed,
            settings: { ...defaults.settings, ...(parsed.settings || {}) }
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

    resetProgress() {
      this.save.level = 1;
      this.save.exp = 0;
      this.save.totalKills = 0;
      this.save.totalSurvived = 0;
      this.persistProgress();
      this.ui.updateExp(this.save.level, this.save.exp);
      this.ui.showToast('Progress reset to Lev 1');
    }

    initThree() {
      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.FogExp2(0x7c3b5c, 0.0055);

      this.camera = new THREE.PerspectiveCamera(
        62,
        window.innerWidth / Math.max(1, window.innerHeight),
        0.2,
        220
      );

      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: this.save.settings.quality === 'high',
        powerPreference: 'high-performance'
      });
      this.applyQuality(this.save.settings.quality);

      // Warm sunset directional light + crisp hemisphere bounce
      const hemi = new THREE.HemisphereLight(0xffb5a7, 0x3b2d54, 0.92);
      this.scene.add(hemi);

      const sunLight = new THREE.DirectionalLight(0xffd194, 0.95);
      sunLight.position.set(-28, 30, -34);
      this.scene.add(sunLight);
    }

    applyQuality(quality) {
      this.save.settings.quality = quality;
      const maxDpr = quality === 'low' ? 1.0 : quality === 'medium' ? 1.45 : 2.0;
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

    randomRingSpot(minR = 5.2, maxR = 13.8) {
      const ang = Math.random() * Math.PI * 2;
      const r = minR + Math.random() * (maxR - minR);
      return { x: Math.cos(ang) * r, z: Math.sin(ang) * r, ang };
    }

    spawnInitialParticipants() {
      // Spawn Player
      this.player = new window.CharacterFactory.ArenaCharacter({
        id: 'player',
        name: 'YOU',
        isPlayer: true,
        accentColor: 0x3b82f6,
        weaponId: this.save.lastWeapon,
        x: 0,
        z: -8.5
      });
      this.player.yaw = 0; // Face toward center bottle (+Z)
      this.scene.add(this.player.parts.root);

      // Spawn 5 initial AI bots
      for (let i = 0; i < 5; i++) {
        this.spawnBot(true);
      }
    }

    pickBotName() {
      const used = new Set(this.bots.map((b) => b.name));
      const pool = window.CharacterFactory.BOT_NAMES.filter((n) => !used.has(n));
      if (pool.length > 0) {
        return pool[Math.floor(Math.random() * pool.length)];
      }
      return `Bot_${100 + this.nextBotSeq}`;
    }

    spawnBot(silent = false) {
      const spot = this.randomRingSpot(6.0, 14.0);
      const weapons = window.WeaponCatalog.WEAPONS;
      const randomWeapon = weapons[Math.floor(Math.random() * weapons.length)].id;
      const palette = window.CharacterFactory.ACCENT_PALETTE;
      const color = palette[this.nextBotSeq % palette.length];
      const name = this.pickBotName();
      const bot = new window.CharacterFactory.ArenaCharacter({
        id: `bot_${this.nextBotSeq++}`,
        name,
        isPlayer: false,
        accentColor: color,
        weaponId: randomWeapon,
        x: spot.x,
        z: spot.z
      });
      bot.yaw = Math.atan2(-spot.x, -spot.z);
      this.bots.push(bot);
      this.scene.add(bot.parts.root);
      this.ui.registerTag(bot);

      if (!silent) {
        this.ui.pushFeed(`${bot.name} joined`, 'join');
      }
      return bot;
    }

    removeRandomBot() {
      const removable = this.bots.filter((b) => b !== this.chosenTarget);
      if (removable.length === 0) return;
      const bot = removable[Math.floor(Math.random() * removable.length)];
      this.scene.remove(bot.parts.root);
      this.ui.removeTag(bot.id);
      this.bots = this.bots.filter((b) => b !== bot);
      this.ui.pushFeed(`${bot.name} left`, 'leave');
    }

    getAllParticipants() {
      return [this.player, ...this.bots];
    }

    getLivingParticipants() {
      return this.getAllParticipants().filter((c) => c.alive);
    }

    // --- Player Controls & Actions ---

    aimBy(dx, dy) {
      const sens = 0.0046 * this.save.settings.sensitivity;
      this.player.yaw -= dx * sens;
      this.player.pitch = Math.max(-0.52, Math.min(0.55, this.player.pitch - dy * sens));
    }

    equipPlayerWeapon(weaponId) {
      if (!this.player.alive) return;
      this.player.equipWeapon(weaponId);
      this.save.lastWeapon = weaponId;
      this.persistProgress();
      this.ui.updateWeaponHud(this.player);
    }

    triggerPlayerReload() {
      this.startReload(this.player);
    }

    triggerPlayerEmote() {
      if (!this.player.alive) return;
      this.player.emoteTimer = 2.6;
      window.SoundEngine.playEmote();
    }

    triggerSpin() {
      if (this.state !== 'WAITING') return;
      const living = this.getLivingParticipants();
      if (living.length < 2) return;

      this.state = 'SPINNING';
      this.chosenTarget = null;
      this.roundKiller = null;
      this.bottleOmega = 20 + Math.random() * 8;
      this.spinEaseTimer = 0;
      this.ui.setBanner('SPINNING...', '#5dff52');
      this.ui.setSpinEnabled(false);
    }

    // --- Combat & Reloading ---

    startReload(char) {
      if (!char.alive || char.reloading) return;
      const spec = window.WeaponCatalog.WEAPON_MAP[char.weaponId];
      const ammo = char.ammo[char.weaponId];
      if (ammo.mag >= spec.magSize) return;
      if (ammo.reserve !== Infinity && ammo.reserve <= 0) return;

      char.reloading = true;
      char.reloadTimer = spec.reloadTime;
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
        if (dist < 2.25) {
          toTarget.normalize();
          if (forward.dot(toTarget) > 0.25) {
            hitSomeone = true;
            this.applyDamage(target, char, 36, forward, 'Punch');
            target.vel.x += forward.x * 7;
            target.vel.z += forward.z * 7;
          }
        }
      }
      if (char.isPlayer) {
        window.SoundEngine.playPunch(hitSomeone);
      }
    }

    fireWeapon(char, aimPoint) {
      if (!char.alive || char.reloading || char.fireCooldown > 0 || char.switchTimer > 0) return false;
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

      const muzzle = char.getMuzzleWorldPosition(this._v1);
      this.fx.spawnMuzzleFlash(muzzle);

      // Sound attenuated by distance for bots
      const distToPlayer = char.isPlayer ? 0 : char.pos.distanceTo(this.player.pos);
      const soundScale = char.isPlayer ? 1.0 : Math.max(0.18, 1 - distToPlayer / 34);
      window.SoundEngine.playShot(spec.id, soundScale);

      const baseDir = this._v2.subVectors(aimPoint, muzzle).normalize();
      const targets = this.getLivingParticipants();
      let anyHit = false;

      for (let p = 0; p < spec.pellets; p++) {
        const dir = baseDir.clone();
        dir.x += (Math.random() - 0.5) * spec.spread;
        dir.y += (Math.random() - 0.5) * spec.spread;
        dir.z += (Math.random() - 0.5) * spec.spread;
        dir.normalize();

        let closestHitDist = spec.range;
        let hitChar = null;
        const hitPos = new THREE.Vector3().copy(muzzle).addScaledVector(dir, spec.range);

        // Ray vs character capsule/box check
        for (const cand of targets) {
          if (cand === char) continue;
          const center = new THREE.Vector3(cand.pos.x, cand.pos.y + 1.12, cand.pos.z);
          const toCenter = center.clone().sub(muzzle);
          const proj = toCenter.dot(dir);
          if (proj < 0 || proj > closestHitDist) continue;
          const perpSq = toCenter.lengthSq() - proj * proj;
          // Generous hit radius for snappy mobile play
          const hitRadius = cand.isPlayer ? 0.62 : 0.74;
          if (perpSq <= hitRadius * hitRadius) {
            closestHitDist = proj;
            hitChar = cand;
            hitPos.copy(muzzle).addScaledVector(dir, proj);
          }
        }

        this.fx.spawnTracer(muzzle, hitPos);

        if (hitChar) {
          anyHit = true;
          let dmg = spec.damage;
          // Shotgun distance falloff
          if (spec.pellets > 1 && closestHitDist > 8) {
            dmg = Math.max(4, Math.round(dmg * (1 - (closestHitDist - 8) / (spec.range + 4))));
          }
          this.applyDamage(hitChar, char, dmg, dir, spec.name);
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

    applyDamage(victim, attacker, amount, dir, weaponLabel) {
      if (!victim.alive) return;
      victim.hp = Math.max(0, victim.hp - amount);

      const hitCenter = new THREE.Vector3(victim.pos.x, victim.pos.y + 1.25, victim.pos.z);
      this.fx.spawnCartoonBurst(hitCenter, 5, false);

      if (attacker && attacker.isPlayer) {
        this.ui.spawnDamagePopup(hitCenter, `-${amount}`, this.camera);
        window.SoundEngine.playHit(victim.hp === 0);
      }

      if (victim.hp === 0) {
        this.fx.spawnCartoonBurst(hitCenter, 14, true);
        victim.triggerRagdoll(dir);
        if (attacker) {
          attacker.kills++;
          if (victim === this.chosenTarget) {
            this.roundKiller = attacker;
          }
          this.ui.pushFeed(`${attacker.name} ✦ ${victim.name} [${weaponLabel}]`, 'kill');
          if (attacker.isPlayer) {
            this.save.totalKills++;
            this.grantExp(25, '+25 EXP Kill!');
          }
        }
        if (victim.isPlayer) {
          this.playerRespawnTimer = 3.0;
          this.ui.showRespawnOverlay(attacker ? attacker.name : 'Arena', 3);
        }
      }
    }

    grantExp(amount, label) {
      this.save.exp += amount;
      let leveled = false;
      while (this.save.exp >= 100) {
        this.save.exp -= 100;
        this.save.level++;
        leveled = true;
      }
      this.persistProgress();
      this.ui.updateExp(this.save.level, this.save.exp);
      if (leveled) {
        window.SoundEngine.playLevelUp();
        this.ui.showToast(`LEVEL UP! Lev ${this.save.level}`);
      } else if (label) {
        this.ui.spawnDamagePopup(
          new THREE.Vector3(this.player.pos.x, this.player.pos.y + 2.3, this.player.pos.z),
          label,
          this.camera,
          true
        );
      }
    }

    // --- Update Loop ---

    start() {
      const tick = (now) => {
        if (!this._running) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
        this.lastFrameTime = now;
        this.elapsed += dt;

        this.update(dt);
        this.renderer.render(this.scene, this.camera);
        this.ui.updateWorldTags(this.getAllParticipants(), this.chosenTarget, this.camera);

        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    update(dt) {
      this.arena.update(dt, this.elapsed);
      this.fx.update(dt);
      this.fx.updateTargetRing(this.chosenTarget, this.elapsed);

      this.updateBotChurn(dt);
      this.updateGameState(dt);
      this.updatePlayer(dt);
      this.updateBots(dt);
      this.updateCamera(dt);
    }

    updateBotChurn(dt) {
      this.botChurnTimer -= dt;
      if (this.botChurnTimer > 0) return;
      this.botChurnTimer = 15 + Math.random() * 15; // Every 15-30 seconds

      const totalCount = 1 + this.bots.length;
      if (totalCount >= 8) {
        this.removeRandomBot();
      } else if (totalCount <= 4) {
        this.spawnBot(false);
      } else {
        // Leave then join, or randomly adjust while staying in [4, 8]
        if (Math.random() < 0.65) {
          this.removeRandomBot();
        }
        if (1 + this.bots.length < 8 && Math.random() < 0.85) {
          this.spawnBot(false);
        }
      }
    }

    updateGameState(dt) {
      if (this.state === 'WAITING') {
        if (this.save.settings.autoSpin) {
          this.stateTimer += dt;
          if (this.stateTimer > 3.2) {
            this.stateTimer = 0;
            this.triggerSpin();
          }
        }
      } else if (this.state === 'SPINNING') {
        if (!this.chosenTarget) {
          this.bottleAngle += this.bottleOmega * dt;
          this.bottleOmega *= Math.pow(0.981, dt * 60);

          const tickStep = Math.floor(this.bottleAngle / (Math.PI / 5));
          if (tickStep !== this.lastTickStep) {
            this.lastTickStep = tickStep;
            window.SoundEngine.playSpinTick(Math.min(1, this.bottleOmega / 22));
          }

          if (this.bottleOmega < 2.1) {
            const living = this.getLivingParticipants();
            this.chosenTarget = living[Math.floor(Math.random() * living.length)] || this.player;
            const rawTargetAngle = Math.atan2(this.chosenTarget.pos.x, this.chosenTarget.pos.z);
            const twoPi = Math.PI * 2;
            const baseTurns = Math.floor(this.bottleAngle / twoPi) * twoPi;
            let dest = baseTurns + rawTargetAngle;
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
            this.state = 'LOCKED';
            this.stateTimer = 1.6;
            this.lastCountdownBeep = 3;
            window.SoundEngine.playTargetLock();
            this.ui.setBanner(`TARGET: ${this.chosenTarget.name}!`, '#fde047');
          }
        }
        this.arena.bottlePivot.rotation.y = this.bottleAngle;
      } else if (this.state === 'LOCKED') {
        this.stateTimer -= dt;
        const sec = Math.ceil(this.stateTimer);
        if (sec < this.lastCountdownBeep && sec > 0) {
          this.lastCountdownBeep = sec;
          window.SoundEngine.playCountdownBeep(false);
        }
        if (this.stateTimer <= 0) {
          this.state = 'FIRE';
          this.stateTimer = 5.5;
          window.SoundEngine.playCountdownBeep(true);
          this.ui.setBanner(`FIRE AT ${this.chosenTarget.name}!`, '#fb7185');
        }
      } else if (this.state === 'FIRE') {
        this.stateTimer -= dt;
        if (!this.chosenTarget || !this.chosenTarget.alive || this.stateTimer <= 0) {
          this.finishRound();
        }
      } else if (this.state === 'ROUND_OVER') {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.startNextRound();
        }
      }
    }

    /**
     * Triggers a celebratory dance animation for the round winner and
     * displays a 'Round Winner' banner in the center toast area.
     */
    celebrateRoundWinner(winner) {
      if (!winner) return;
      if (winner.alive) {
        winner.emoteTimer = 2.6;
        this.fx.spawnCartoonBurst(
          new THREE.Vector3(winner.pos.x, winner.pos.y + 1.8, winner.pos.z),
          12,
          true
        );
      }
      window.SoundEngine.playEmote();
      this.ui.showRoundWinnerBanner(winner.name);
    }

    finishRound() {
      this.state = 'ROUND_OVER';
      this.stateTimer = 2.6;
      const targetSurvived = this.chosenTarget && this.chosenTarget.alive;
      if (targetSurvived) {
        this.ui.setBanner(`${this.chosenTarget.name} SURVIVED!`, '#5dff52');
      } else if (this.chosenTarget) {
        this.ui.setBanner(`${this.chosenTarget.name} ELIMINATED!`, '#fca5a5');
      }

      // Award survival count & EXP
      const living = this.getLivingParticipants();
      for (const c of living) {
        c.survived++;
      }
      if (this.player.alive) {
        this.save.totalSurvived++;
        this.grantExp(15, '+15 EXP Survived!');
        window.SoundEngine.playRoundWin();
      }

      const roundWinner = targetSurvived
        ? this.chosenTarget
        : (this.roundKiller && this.roundKiller.alive ? this.roundKiller : living[0] || this.roundKiller);
      this.celebrateRoundWinner(roundWinner);

      this.persistProgress();
    }

    startNextRound() {
      this.roundNumber++;
      this.chosenTarget = null;
      this.roundKiller = null;
      this.state = 'WAITING';
      this.stateTimer = 0;

      // Respawn any eliminated bots around the ring
      for (const bot of this.bots) {
        if (!bot.alive) {
          const spot = this.randomRingSpot(6.5, 14.0);
          bot.respawn(spot.x, spot.z);
        } else {
          // Heal slightly between rounds? Or keep persistent HP until eliminated! Let's top up +40 HP between rounds so fights stay lively
          bot.hp = Math.min(bot.maxHp, bot.hp + 40);
        }
      }

      this.ui.setBanner('WAITING — PRESS SPIN', '#5dff52');
      this.ui.setSpinEnabled(true);
    }

    updateCharacterPhysics(char, moveVec, dt) {
      if (!char.alive) {
        char.updateAnimation(dt, 0);
        return;
      }

      // Cooldowns & reload
      if (char.fireCooldown > 0) char.fireCooldown = Math.max(0, char.fireCooldown - dt);
      if (char.switchTimer > 0) char.switchTimer = Math.max(0, char.switchTimer - dt);
      if (char.reloading) {
        char.reloadTimer -= dt;
        if (char.isPlayer) {
          const spec = window.WeaponCatalog.WEAPON_MAP[char.weaponId];
          this.ui.setReloadProgress(1 - Math.max(0, char.reloadTimer) / spec.reloadTime);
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

      // Horizontal movement
      const speed = 6.8;
      char.pos.x += moveVec.x * speed * dt;
      char.pos.z += moveVec.z * speed * dt;

      // Apply knockback velocity decay
      char.pos.x += char.vel.x * dt;
      char.pos.z += char.vel.z * dt;
      char.vel.x *= Math.pow(0.84, dt * 60);
      char.vel.z *= Math.pow(0.84, dt * 60);

      // Gravity & Ground / Central Plinth height
      const distCenter = Math.hypot(char.pos.x, char.pos.z);
      const floorY = distCenter < this.arena.PLINTH_RADIUS ? 0.25 : 0;

      char.vel.y -= 24 * dt;
      char.pos.y += char.vel.y * dt;
      if (char.pos.y <= floorY) {
        char.pos.y = floorY;
        char.vel.y = 0;
        char.grounded = true;
      } else {
        char.grounded = false;
      }

      // Arena circular fence boundary clamp
      const maxR = this.arena.PLAYABLE_RADIUS;
      if (distCenter > maxR) {
        const s = maxR / distCenter;
        char.pos.x *= s;
        char.pos.z *= s;
      }

      const horizSpeed = Math.hypot(moveVec.x, moveVec.z) * speed;
      char.updateAnimation(dt, horizSpeed);
    }

    updatePlayer(dt) {
      if (!this.player.alive) {
        this.player.updateAnimation(dt, 0);
        if (this.playerRespawnTimer > 0) {
          this.playerRespawnTimer -= dt;
          const secs = Math.max(1, Math.ceil(this.playerRespawnTimer));
          this.ui.updateRespawnTimer(secs);
          if (this.playerRespawnTimer <= 0) {
            const spot = this.randomRingSpot(7.0, 13.5);
            this.player.respawn(spot.x, spot.z);
            this.ui.hideRespawnOverlay();
            this.ui.updateHp(this.player.hp, this.player.maxHp);
            this.ui.updateWeaponHud(this.player);
          }
        }
        return;
      }

      const yaw = this.player.yaw;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const rx = -Math.cos(yaw);
      const rz = Math.sin(yaw);

      const moveFwd = -this.input.joyY;
      const moveRight = this.input.joyX;
      const moveVec = this._v3.set(fx * moveFwd + rx * moveRight, 0, fz * moveFwd + rz * moveRight);
      if (moveVec.lengthSq() > 1) moveVec.normalize();

      if (this.input.jumpQueued && this.player.grounded) {
        this.player.vel.y = 9.4;
        this.player.grounded = false;
        window.SoundEngine.playJump();
      }
      this.input.jumpQueued = false;

      if (this.input.punchQueued) {
        this.performPunch(this.player);
      }
      this.input.punchQueued = false;

      this.updateCharacterPhysics(this.player, moveVec, dt);

      // Firing toward crosshair center ray
      if (this.input.firing) {
        const aimPoint = this.computeCrosshairAimPoint();
        this.fireWeapon(this.player, aimPoint);
      }

      this.ui.updateHp(this.player.hp, this.player.maxHp);
    }

    computeCrosshairAimPoint() {
      this.camera.getWorldDirection(this._camDir);
      this._rayOrigin.copy(this.camera.position);

      let bestDist = 55;
      const living = this.getLivingParticipants();
      for (const c of living) {
        if (c.isPlayer) continue;
        const center = new THREE.Vector3(c.pos.x, c.pos.y + 1.15, c.pos.z);
        const toC = center.sub(this._rayOrigin);
        const proj = toC.dot(this._camDir);
        if (proj > 2 && proj < bestDist) {
          const perpSq = toC.lengthSq() - proj * proj;
          if (perpSq < 0.85 * 0.85) {
            bestDist = proj;
          }
        }
      }
      return new THREE.Vector3().copy(this._rayOrigin).addScaledVector(this._camDir, bestDist);
    }

    updateBots(dt) {
      const living = this.getLivingParticipants();

      for (const bot of this.bots) {
        if (!bot.alive) {
          bot.updateAnimation(dt, 0);
          continue;
        }

        bot.aiDecisionTimer -= dt;
        bot.aiJumpTimer -= dt;

        // Pick new movement waypoint around the arena
        const distToGoal = Math.hypot(bot.aiGoal.x - bot.pos.x, bot.aiGoal.z - bot.pos.z);
        if (bot.aiDecisionTimer <= 0 || distToGoal < 1.2) {
          bot.aiDecisionTimer = 1.2 + Math.random() * 2.0;
          const spot = this.randomRingSpot(4.2, 14.5);
          bot.aiGoal.set(spot.x, 0, spot.z);

          // Occasional weapon swap
          if (Math.random() < 0.12) {
            const ws = window.WeaponCatalog.WEAPONS;
            bot.equipWeapon(ws[Math.floor(Math.random() * ws.length)].id);
          }
        }

        // Occasional jump
        if (bot.aiJumpTimer <= 0 && bot.grounded) {
          bot.aiJumpTimer = 2.0 + Math.random() * 4.5;
          if (Math.random() < 0.65) {
            bot.vel.y = 8.8;
            bot.grounded = false;
          }
        }

        // Move toward waypoint (pause movement during celebratory dance)
        const moveVec = this._v3.set(bot.aiGoal.x - bot.pos.x, 0, bot.aiGoal.z - bot.pos.z);
        if (bot.emoteTimer > 0) {
          moveVec.set(0, 0, 0);
        } else if (moveVec.lengthSq() > 0.1) {
          moveVec.normalize();
          if (bot === this.chosenTarget && this.state === 'FIRE') {
            moveVec.multiplyScalar(1.08);
          } else {
            moveVec.multiplyScalar(0.68);
          }
        } else {
          moveVec.set(0, 0, 0);
        }

        // Combat target selection
        let combatTarget = null;
        if ((this.state === 'LOCKED' || this.state === 'FIRE') && this.chosenTarget) {
          if (bot === this.chosenTarget) {
            // Chosen target picks nearest shooter to fight back
            combatTarget = this.findNearestOther(bot, living);
          } else {
            combatTarget = this.chosenTarget.alive ? this.chosenTarget : null;
          }
        } else if (this.state === 'WAITING') {
          // Light random skirmish AI while wandering
          if (!bot.aiRandomTargetId || Math.random() < 0.02) {
            const others = living.filter((c) => c !== bot);
            if (others.length > 0) {
              bot.aiRandomTargetId = others[Math.floor(Math.random() * others.length)].id;
            }
          }
          combatTarget = living.find((c) => c.id === bot.aiRandomTargetId) || null;
        }

        // Face combat target or movement direction
        if (combatTarget) {
          const dx = combatTarget.pos.x - bot.pos.x;
          const dz = combatTarget.pos.z - bot.pos.z;
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - bot.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          bot.yaw += diff * Math.min(1, dt * 8);
        } else if (moveVec.lengthSq() > 0.05) {
          bot.yaw = Math.atan2(moveVec.x, moveVec.z);
        }

        this.updateCharacterPhysics(bot, moveVec, dt);

        // Shooting logic
        if (combatTarget && combatTarget.alive) {
          if (this.state === 'FIRE' && bot !== this.chosenTarget) {
            // Everyone fires rapidly at the bottle's chosen target!
            if (Math.random() < 0.7) {
              const aim = new THREE.Vector3(
                combatTarget.pos.x + (Math.random() - 0.5) * 0.9,
                combatTarget.pos.y + 1.15 + (Math.random() - 0.5) * 0.5,
                combatTarget.pos.z + (Math.random() - 0.5) * 0.9
              );
              this.fireWeapon(bot, aim);
            }
          } else if (this.state === 'WAITING' && Math.random() < 0.028) {
            // Occasional playful potshots in WAITING mode
            const aim = new THREE.Vector3(
              combatTarget.pos.x + (Math.random() - 0.5) * 1.8,
              combatTarget.pos.y + 1.15,
              combatTarget.pos.z + (Math.random() - 0.5) * 1.8
            );
            this.fireWeapon(bot, aim);
          }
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
      const pitch = p.pitch;

      const fx = Math.sin(yaw) * Math.cos(pitch);
      const fy = Math.sin(pitch);
      const fz = Math.cos(yaw) * Math.cos(pitch);
      const rx = -Math.cos(yaw);
      const rz = Math.sin(yaw);

      // Over-the-shoulder Craftland third-person camera
      const backDist = 4.6;
      const sideOffset = 0.85;
      const camTarget = new THREE.Vector3(
        p.pos.x - fx * backDist + rx * sideOffset,
        p.pos.y + 2.35 - fy * 1.6,
        p.pos.z - fz * backDist + rz * sideOffset
      );

      // Keep camera inside sky & above floor
      camTarget.y = Math.max(0.85, camTarget.y);

      const lookAt = new THREE.Vector3(
        p.pos.x + fx * 12 + rx * 0.25,
        p.pos.y + 1.45 + fy * 8,
        p.pos.z + fz * 12 + rz * 0.25
      );

      this.camera.position.lerp(camTarget, Math.min(1, dt * 16));
      this.camera.lookAt(lookAt);
    }

    syncAllHud() {
      this.ui.updateExp(this.save.level, this.save.exp);
      this.ui.updateHp(this.player.hp, this.player.maxHp);
      this.ui.updateWeaponHud(this.player);
      this.ui.setBanner('WAITING — PRESS SPIN', '#5dff52');
      this.ui.setSpinEnabled(true);
    }

    captureScreenshotDataUrl() {
      this.renderer.render(this.scene, this.camera);
      return this.canvas.toDataURL('image/png');
    }
  }

  window.ArenaGame = ArenaGame;
})();
