/**
 * Articulated low-poly wooden mannequin characters, animations, and ragdoll physics.
 */
(function () {
  const BOT_NAMES = [
    'Bot_Ali', 'Bot_Sara', 'Bot_Zain', 'Bot_Maya',
    'Bot_Omar', 'Bot_Lena', 'Bot_Tariq', 'Bot_Noor',
    'Bot_Rex', 'Bot_Kira', 'Bot_Leo', 'Bot_Aya',
    'Bot_Sam', 'Bot_Juno', 'Bot_Zoe', 'Bot_Max'
  ];

  const ACCENT_PALETTE = [
    0xef4444, 0xf97316, 0xeab308, 0x10b981,
    0x06b6d4, 0xa855f7, 0xec4899, 0x84cc16
  ];

  const woodLight = new THREE.MeshLambertMaterial({ color: 0xd9a773 });
  const woodDark = new THREE.MeshLambertMaterial({ color: 0x9b6b3e });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e1b24 });
  const shadowGeo = new THREE.CircleGeometry(0.55, 12);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.28,
    depthWrite: false
  });

  function createMannequinMesh(accentHex, weaponId) {
    const root = new THREE.Group();

    // Ground blob shadow (kept flat at y = 0.03 relative to ground)
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    root.add(shadow);

    // Body rig container (moves/tilts for jump, dance, ragdoll)
    const rig = new THREE.Group();
    root.add(rig);

    const accentMat = new THREE.MeshLambertMaterial({ color: accentHex });

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.85, 0.42), woodLight);
    torso.position.y = 1.15;
    rig.add(torso);

    // Colored chest vest band
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.45), accentMat);
    vest.position.y = 1.24;
    rig.add(vest);

    // Head
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.82, 0);
    rig.add(headGroup);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), woodLight);
    headGroup.add(head);

    // Headband
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.14, 0.57), accentMat);
    band.position.y = 0.14;
    headGroup.add(band);

    // Eyes facing +Z
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.04), eyeMat);
    eyeL.position.set(-0.12, 0.0, 0.27);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.04), eyeMat);
    eyeR.position.set(0.12, 0.0, 0.27);
    headGroup.add(eyeL, eyeR);

    // Legs (pivot at hip y = 0.72)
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

    // Arms (pivot at shoulder y = 1.48)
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

    // Weapon holder attached to right hand
    const weaponMount = new THREE.Group();
    weaponMount.position.set(0, -0.58, 0.14);
    weaponMount.rotation.x = Math.PI / 2;
    rightArmPivot.add(weaponMount);

    const gunMesh = window.WeaponCatalog.createWeaponMesh(weaponId);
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
      gunMesh
    };
  }

  class ArenaCharacter {
    constructor({ id, name, isPlayer, accentColor, weaponId, x, z }) {
      this.id = id;
      this.name = name;
      this.isPlayer = isPlayer;
      this.accentColor = accentColor;
      this.maxHp = 200;
      this.hp = 200;
      this.alive = true;
      this.kills = 0;
      this.survived = 0;

      this.pos = new THREE.Vector3(x, 0, z);
      this.vel = new THREE.Vector3(0, 0, 0);
      this.yaw = 0;
      this.pitch = 0;
      this.grounded = true;

      this.weaponId = weaponId || 'ar1';
      this.ammo = {};
      this.resetAllAmmo();

      this.reloading = false;
      this.reloadTimer = 0;
      this.fireCooldown = 0;
      this.switchTimer = 0;
      this.punchTimer = 0;
      this.recoil = 0;
      this.emoteTimer = 0;
      this.hitFlash = 0;

      // Ragdoll state
      this.ragdollTimer = 0;
      this.ragdollVel = new THREE.Vector3();
      this.ragdollSpin = new THREE.Vector3();

      // AI state
      this.aiGoal = new THREE.Vector3(x, 0, z);
      this.aiDecisionTimer = Math.random() * 1.5;
      this.aiJumpTimer = 1 + Math.random() * 3;
      this.aiBurstTimer = 0;
      this.aiRandomTargetId = null;

      this.walkPhase = Math.random() * 6.28;
      this.parts = createMannequinMesh(accentColor, this.weaponId);
      this.parts.root.position.copy(this.pos);
    }

    resetAllAmmo() {
      for (const w of window.WeaponCatalog.WEAPONS) {
        this.ammo[w.id] = {
          mag: w.magSize,
          reserve: w.reserveMax
        };
      }
    }

    equipWeapon(weaponId) {
      if (this.weaponId === weaponId) return;
      const spec = window.WeaponCatalog.WEAPON_MAP[weaponId];
      if (!spec) return;
      this.weaponId = weaponId;
      this.reloading = false;
      this.reloadTimer = 0;
      this.switchTimer = spec.switchTime;

      this.parts.weaponMount.remove(this.parts.gunMesh);
      this.parts.gunMesh = window.WeaponCatalog.createWeaponMesh(weaponId);
      this.parts.weaponMount.add(this.parts.gunMesh);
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

    triggerRagdoll(impulseDir) {
      this.alive = false;
      this.reloading = false;
      this.emoteTimer = 0;
      this.ragdollTimer = 2.6;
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
      this.pos.set(x, 0, z);
      this.vel.set(0, 0, 0);
      this.ragdollTimer = 0;
      this.reloading = false;
      this.reloadTimer = 0;
      this.resetAllAmmo();
      this.parts.rig.rotation.set(0, 0, 0);
      this.parts.rig.position.set(0, 0, 0);
      this.parts.root.visible = true;
      this.parts.root.position.copy(this.pos);
    }

    updateAnimation(dt, moveSpeed) {
      const p = this.parts;

      if (!this.alive) {
        // Ragdoll fall physics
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
        }
        return;
      }

      p.root.position.copy(this.pos);
      p.root.rotation.y = this.yaw;
      p.shadow.position.y = Math.max(0.03, 0.03 - this.pos.y);
      const shadowScale = Math.max(0.5, 1 - this.pos.y * 0.15);
      p.shadow.scale.set(shadowScale, shadowScale, 1);

      // Decay timers
      if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 8);
      if (this.punchTimer > 0) this.punchTimer = Math.max(0, this.punchTimer - dt);
      if (this.emoteTimer > 0) this.emoteTimer = Math.max(0, this.emoteTimer - dt);

      if (this.emoteTimer > 0) {
        // Energetic blocky dance emote!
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

      // Walking / Jumping legs
      if (!this.grounded) {
        p.leftLegPivot.rotation.x = 0.45;
        p.rightLegPivot.rotation.x = -0.35;
        p.leftArmPivot.rotation.set(0, 0, -0.35);
      } else if (moveSpeed > 0.4) {
        this.walkPhase += dt * moveSpeed * 2.2;
        const swing = Math.sin(this.walkPhase) * 0.65;
        p.leftLegPivot.rotation.x = swing;
        p.rightLegPivot.rotation.x = -swing;
        p.leftArmPivot.rotation.set(-swing * 0.55, 0, -0.1);
      } else {
        this.walkPhase += dt * 2.2;
        p.leftLegPivot.rotation.x *= 0.8;
        p.rightLegPivot.rotation.x *= 0.8;
        p.leftArmPivot.rotation.set(Math.sin(this.walkPhase) * 0.05, 0, -0.08);
      }

      // Punch or Aim right arm
      if (this.punchTimer > 0) {
        const punchProgress = Math.sin((this.punchTimer / 0.28) * Math.PI);
        p.rightArmPivot.rotation.set(-Math.PI * 0.5 - punchProgress * 0.4, 0, 0);
        p.leftArmPivot.rotation.set(-punchProgress * 1.1, 0, -0.2);
      } else {
        p.rightArmPivot.rotation.set(-Math.PI * 0.48 - this.recoil * 0.35 + this.pitch * 0.4, 0, 0);
      }

      p.headGroup.rotation.x = -this.pitch * 0.5;
    }
  }

  window.CharacterFactory = {
    BOT_NAMES,
    ACCENT_PALETTE,
    ArenaCharacter
  };
})();
