/**
 * Articulated low-poly wooden mannequin characters:
 * - Fixed 6 bot names ONLY: Rumais, Mehdi, Adan, Kumail, Hassan, Shafqat
 * - 6 Selectable Player Characters (distinct suits, vests, and accent colors)
 * - Unarmed vs Hunter/Gun-Fight weapon display & skin support
 * - Crouch, sprint, weapon sway, reload/switch animations, hit-flash, ragdoll + fade-out
 */
(function () {
  const BOT_NAMES = ['Rumais', 'Mehdi', 'Adan', 'Kumail', 'Hassan', 'Shafqat'];

  const PLAYER_CHARACTERS = [
    {
      id: 'vanguard',
      name: 'Vanguard',
      role: 'Tactical Striker',
      bodyColor: 0xd9a773,
      limbColor: 0x9b6b3e,
      accentColor: 0x3b82f6,
      swatch: '#3b82f6',
      desc: 'Classic cobalt armor with balanced tactical poise.'
    },
    {
      id: 'blaze',
      name: 'Blaze',
      role: 'Assault Breacher',
      bodyColor: 0xe2b182,
      limbColor: 0x7c2d12,
      accentColor: 0xef4444,
      swatch: '#ef4444',
      desc: 'Crimson assault vest built for aggressive pushes.'
    },
    {
      id: 'viper',
      name: 'Viper',
      role: 'Jungle Recon',
      bodyColor: 0xcfa370,
      limbColor: 0x365314,
      accentColor: 0x10b981,
      swatch: '#10b981',
      desc: 'Emerald stealth gear suited for rapid ambushes.'
    },
    {
      id: 'volt',
      name: 'Volt',
      role: 'Desert Spec',
      bodyColor: 0xf1c27d,
      limbColor: 0x78350f,
      accentColor: 0xf59e0b,
      swatch: '#f59e0b',
      desc: 'Amber hazard plating tuned for high-speed skirmishes.'
    },
    {
      id: 'frost',
      name: 'Frost',
      role: 'Arctic Sniper',
      bodyColor: 0xe6ccb2,
      limbColor: 0x334155,
      accentColor: 0x06b6d4,
      swatch: '#06b6d4',
      desc: 'Cyan alpine uniform built for steady precision aiming.'
    },
    {
      id: 'shadow',
      name: 'Shadow',
      role: 'Night Operative',
      bodyColor: 0xb88b61,
      limbColor: 0x1e1b2e,
      accentColor: 0xa855f7,
      swatch: '#a855f7',
      desc: 'Violet-obsidian combat suit for elite arena duels.'
    }
  ];

  const PLAYER_CHAR_MAP = Object.fromEntries(PLAYER_CHARACTERS.map((c) => [c.id, c]));

  const ACCENT_PALETTE = [
    0xef4444, 0xf97316, 0xeab308, 0x10b981,
    0x06b6d4, 0xa855f7
  ];

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e1b24 });
  const shadowGeo = new THREE.CircleGeometry(0.55, 12);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.28,
    depthWrite: false
  });

  function createMannequinMesh(accentHex, weaponId, skinId, bodyHex = 0xd9a773, limbHex = 0x9b6b3e) {
    const root = new THREE.Group();

    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    root.add(shadow);

    const rig = new THREE.Group();
    root.add(rig);

    const woodLight = new THREE.MeshLambertMaterial({ color: bodyHex });
    const woodDark = new THREE.MeshLambertMaterial({ color: limbHex });
    const accentMat = new THREE.MeshLambertMaterial({ color: accentHex });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.85, 0.42), woodLight);
    torso.position.y = 1.15;
    rig.add(torso);

    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.45), accentMat);
    vest.position.y = 1.24;
    rig.add(vest);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.82, 0);
    rig.add(headGroup);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), woodLight);
    headGroup.add(head);

    const band = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.14, 0.57), accentMat);
    band.position.y = 0.14;
    headGroup.add(band);

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.04), eyeMat);
    eyeL.position.set(-0.12, 0.0, 0.27);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.04), eyeMat);
    eyeR.position.set(0.12, 0.0, 0.27);
    headGroup.add(eyeL, eyeR);

    const legGeo = new THREE.BoxGeometry(0.28, 0.72, 0.3);
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.19, 0.72, 0);
    const leftLeg = new THREE.Mesh(legGeo, woodDark);
    leftLeg.position.y = -0.36;
    leftLegPivot.add(leftLeg);
    rig.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.19, 0.72, 0);
    const rightLeg = new THREE.Mesh(legGeo, woodDark);
    rightLeg.position.y = -0.36;
    rightLegPivot.add(rightLeg);
    rig.add(rightLegPivot);

    const armGeo = new THREE.BoxGeometry(0.24, 0.7, 0.26);
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.5, 1.48, 0);
    const leftArm = new THREE.Mesh(armGeo, woodDark);
    leftArm.position.y = -0.28;
    leftArmPivot.add(leftArm);
    rig.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.5, 1.48, 0);
    const rightArm = new THREE.Mesh(armGeo, woodDark);
    rightArm.position.y = -0.28;
    rightArmPivot.add(rightArm);
    rig.add(rightArmPivot);

    const weaponMount = new THREE.Group();
    weaponMount.position.set(0, -0.58, 0.14);
    weaponMount.rotation.x = Math.PI / 2;
    weaponMount.visible = false;
    rightArmPivot.add(weaponMount);

    const gunMesh = window.WeaponCatalog.createWeaponMesh(weaponId, skinId);
    weaponMount.add(gunMesh);

    return {
      root,
      rig,
      shadow,
      headGroup,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
      weaponMount,
      gunMesh,
      woodLight,
      woodDark,
      accentMat,
      flashMaterials: [woodLight, woodDark, accentMat]
    };
  }

  class ArenaCharacter {
    constructor({ id, name, isPlayer, accentColor, bodyColor, limbColor, weaponId, skinId, x, z }) {
      this.id = id;
      this.name = name;
      this.isPlayer = isPlayer;
      this.accentColor = accentColor;
      this.maxHp = 200;
      this.hp = 200;
      this.alive = true;
      this.isHunter = false;
      this.kills = 0;
      this.survived = 0;

      this.pos = new THREE.Vector3(x, 0, z);
      this.vel = new THREE.Vector3(0, 0, 0);
      this.yaw = 0;
      this.pitch = 0;
      this.grounded = true;
      this.crouching = false;
      this.sprinting = false;

      this.weaponId = weaponId || 'ar1';
      this.skinId = skinId || 'default';
      this.ammo = {};
      this.resetAllAmmo();

      this.reloading = false;
      this.reloadTimer = 0;
      this.fireCooldown = 0;
      this.switchTimer = 0;
      this.punchTimer = 0;
      this.recoil = 0;
      this.emoteTimer = 0;
      this.hitFlashTimer = 0;

      this.ragdollTimer = 0;
      this.ragdollVel = new THREE.Vector3();
      this.ragdollSpin = new THREE.Vector3();

      this.aiGoal = new THREE.Vector3(x, 0, z);
      this.aiDecisionTimer = Math.random() * 1.2;
      this.aiJumpTimer = 1 + Math.random() * 3;
      this.aiStrafeDir = Math.random() < 0.5 ? 1 : -1;

      this.walkPhase = Math.random() * 6.28;
      this.parts = createMannequinMesh(
        accentColor,
        this.weaponId,
        this.skinId,
        bodyColor || 0xd9a773,
        limbColor || 0x9b6b3e
      );
      this.parts.root.position.copy(this.pos);
    }

    setCharacterAppearance(charPreset) {
      if (!charPreset) return;
      this.accentColor = charPreset.accentColor;
      this.parts.woodLight.color.setHex(charPreset.bodyColor);
      this.parts.woodDark.color.setHex(charPreset.limbColor);
      this.parts.accentMat.color.setHex(charPreset.accentColor);
    }

    resetAllAmmo() {
      for (const w of window.WeaponCatalog.WEAPONS) {
        this.ammo[w.id] = {
          mag: w.magSize,
          reserve: w.reserveMax
        };
      }
    }

    setArmed(armed) {
      this.isHunter = armed;
      this.parts.weaponMount.visible = armed;
      if (armed) {
        this.resetAllAmmo();
        this.reloading = false;
        this.reloadTimer = 0;
      }
    }

    equipWeapon(weaponId, skinId = this.skinId) {
      const spec = window.WeaponCatalog.WEAPON_MAP[weaponId];
      if (!spec) return;
      const changedWeapon = this.weaponId !== weaponId;
      this.weaponId = weaponId;
      this.skinId = skinId || 'default';
      this.reloading = false;
      this.reloadTimer = 0;
      if (changedWeapon && this.isHunter) {
        this.switchTimer = spec.switchTime;
      }

      this.parts.weaponMount.remove(this.parts.gunMesh);
      this.parts.gunMesh = window.WeaponCatalog.createWeaponMesh(this.weaponId, this.skinId);
      this.parts.weaponMount.add(this.parts.gunMesh);
    }

    triggerHitFlash() {
      this.hitFlashTimer = 0.12;
      for (const m of this.parts.flashMaterials) {
        m.emissive.setHex(0xffffff);
      }
    }

    getMuzzleWorldPosition(outVec) {
      const anchor = this.parts.gunMesh.userData.muzzleAnchor;
      this.parts.root.updateMatrixWorld(true);
      if (anchor) {
        anchor.getWorldPosition(outVec);
      } else {
        outVec.copy(this.pos).add(new THREE.Vector3(0, 1.35, 0));
      }
      return outVec;
    }

    getEjectWorldPosition(outVec) {
      const anchor = this.parts.gunMesh.userData.ejectAnchor;
      this.parts.root.updateMatrixWorld(true);
      if (anchor) {
        anchor.getWorldPosition(outVec);
      } else {
        outVec.copy(this.pos).add(new THREE.Vector3(0.25, 1.35, 0.2));
      }
      return outVec;
    }

    triggerRagdoll(impulseDir) {
      this.alive = false;
      this.reloading = false;
      this.emoteTimer = 0;
      this.crouching = false;
      this.ragdollTimer = 2.4;
      const dir = impulseDir ? impulseDir.clone().normalize() : new THREE.Vector3(0, 0, 1);
      this.ragdollVel.set(dir.x * 6.5, 5.2, dir.z * 6.5);
      this.ragdollSpin.set(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 10
      );
    }

    respawn(x, z) {
      this.hp = this.maxHp;
      this.alive = true;
      this.crouching = false;
      this.sprinting = false;
      this.pos.set(x, 0, z);
      this.vel.set(0, 0, 0);
      this.ragdollTimer = 0;
      this.reloading = false;
      this.reloadTimer = 0;
      this.hitFlashTimer = 0;
      for (const m of this.parts.flashMaterials) {
        m.emissive.setHex(0x000000);
        m.transparent = false;
        m.opacity = 1;
      }
      this.resetAllAmmo();
      this.parts.rig.rotation.set(0, 0, 0);
      this.parts.rig.position.set(0, 0, 0);
      this.parts.rig.scale.set(1, 1, 1);
      this.parts.root.visible = true;
      this.parts.root.position.copy(this.pos);
    }

    updateAnimation(dt, moveSpeed) {
      const p = this.parts;

      if (this.hitFlashTimer > 0) {
        this.hitFlashTimer -= dt;
        if (this.hitFlashTimer <= 0) {
          for (const m of p.flashMaterials) m.emissive.setHex(0x000000);
        }
      }

      if (!this.alive) {
        if (this.ragdollTimer > 0) {
          this.ragdollTimer -= dt;
          this.ragdollVel.y -= 20 * dt;
          this.pos.addScaledVector(this.ragdollVel, dt);
          if (this.pos.y < 0.28) {
            this.pos.y = 0.28;
            this.ragdollVel.y *= -0.35;
            this.ragdollVel.x *= 0.72;
            this.ragdollVel.z *= 0.72;
            this.ragdollSpin.multiplyScalar(0.75);
          }
          p.rig.rotation.x += this.ragdollSpin.x * dt;
          p.rig.rotation.z += this.ragdollSpin.z * dt;
          p.leftArmPivot.rotation.z = -1.2;
          p.rightArmPivot.rotation.z = 1.2;
          p.leftLegPivot.rotation.x = 0.6;
          p.rightLegPivot.rotation.x = -0.6;
          p.root.position.copy(this.pos);
          p.shadow.position.y = Math.max(0.03, 0.03 - this.pos.y);

          if (this.ragdollTimer < 0.7) {
            const alpha = Math.max(0, this.ragdollTimer / 0.7);
            for (const m of p.flashMaterials) {
              m.transparent = true;
              m.opacity = alpha;
            }
          }
        } else {
          p.root.visible = false;
        }
        return;
      }

      p.root.position.copy(this.pos);
      p.root.rotation.y = this.yaw;
      p.shadow.position.y = Math.max(0.03, 0.03 - this.pos.y);
      const shadowScale = Math.max(0.5, 1 - this.pos.y * 0.15);
      p.shadow.scale.set(shadowScale, shadowScale, 1);

      if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 8);
      if (this.punchTimer > 0) this.punchTimer = Math.max(0, this.punchTimer - dt);
      if (this.emoteTimer > 0) this.emoteTimer = Math.max(0, this.emoteTimer - dt);

      const targetScaleY = this.crouching ? 0.74 : 1.0;
      p.rig.scale.y += (targetScaleY - p.rig.scale.y) * Math.min(1, dt * 14);

      if (this.emoteTimer > 0) {
        const t = (2.6 - this.emoteTimer) * 9.5;
        p.rig.position.y = Math.abs(Math.sin(t)) * 0.22;
        p.rig.rotation.y = t * 0.65;
        p.rig.rotation.z = Math.sin(t * 0.5) * 0.14;
        p.leftArmPivot.rotation.set(-Math.PI * 0.65, 0, -0.45 + Math.sin(t * 2) * 0.45);
        p.rightArmPivot.rotation.set(-Math.PI * 0.65, 0, 0.45 - Math.sin(t * 2) * 0.45);
        p.leftLegPivot.rotation.x = Math.sin(t) * 0.55;
        p.rightLegPivot.rotation.x = -Math.sin(t) * 0.55;
        return;
      }

      p.rig.rotation.set(0, 0, 0);
      p.rig.position.y = 0;

      const swayAmt = this.sprinting ? 0.08 : 0.035;
      let swayX = 0;
      let swayY = 0;

      if (!this.grounded) {
        p.leftLegPivot.rotation.x = 0.45;
        p.rightLegPivot.rotation.x = -0.35;
        p.leftArmPivot.rotation.set(0, 0, -0.35);
      } else if (moveSpeed > 0.4) {
        this.walkPhase += dt * moveSpeed * 2.2;
        const swing = Math.sin(this.walkPhase) * (this.sprinting ? 0.85 : 0.62);
        p.leftLegPivot.rotation.x = swing;
        p.rightLegPivot.rotation.x = -swing;
        p.leftArmPivot.rotation.set(-swing * 0.55, 0, -0.1);
        swayX = Math.cos(this.walkPhase) * swayAmt;
        swayY = Math.abs(Math.sin(this.walkPhase)) * swayAmt;
      } else {
        this.walkPhase += dt * 2.2;
        p.leftLegPivot.rotation.x *= 0.8;
        p.rightLegPivot.rotation.x *= 0.8;
        p.leftArmPivot.rotation.set(Math.sin(this.walkPhase) * 0.05, 0, -0.08);
      }

      if (this.punchTimer > 0) {
        const punchProgress = Math.sin((this.punchTimer / 0.28) * Math.PI);
        p.rightArmPivot.rotation.set(-Math.PI * 0.5 - punchProgress * 0.45, 0, 0);
        p.leftArmPivot.rotation.set(-punchProgress * 1.1, 0, -0.2);
      } else if (!this.isHunter) {
        const runArm = moveSpeed > 0.4 && this.grounded ? Math.sin(this.walkPhase) * 0.6 : 0;
        p.rightArmPivot.rotation.set(runArm, 0, 0.12);
      } else if (this.reloading) {
        const reloadDip = Math.sin(this.walkPhase * 4) * 0.25;
        p.rightArmPivot.rotation.set(-0.65 + reloadDip, 0.35, -0.2);
      } else if (this.switchTimer > 0) {
        p.rightArmPivot.rotation.set(-0.35, 0, 0);
      } else {
        p.rightArmPivot.rotation.set(
          -Math.PI * 0.48 - this.recoil * 0.35 + this.pitch * 0.4 + swayY,
          swayX,
          0
        );
      }

      p.headGroup.rotation.x = -this.pitch * 0.5;
    }
  }

  window.CharacterFactory = {
    BOT_NAMES,
    PLAYER_CHARACTERS,
    PLAYER_CHAR_MAP,
    ACCENT_PALETTE,
    ArenaCharacter
  };
})();
