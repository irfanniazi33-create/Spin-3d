/**
 * Pooled cartoon particle effects:
 * - Muzzle flashes, shell casing ejections, bullet tracers
 * - Wall/obstacle impact sparks
 * - Skin-specific cartoon hit effects (default, golden, neon, camo, ice)
 * - Hunter spotlight ring
 */
(function () {
  class EffectsPool {
    constructor(scene) {
      this.scene = scene;

      // Bullet tracer pool
      const tracerGeo = new THREE.BoxGeometry(0.065, 0.065, 1.0);
      const tracerMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      this.tracers = [];
      for (let i = 0; i < 36; i++) {
        const m = new THREE.Mesh(tracerGeo, tracerMat);
        m.visible = false;
        scene.add(m);
        this.tracers.push({ mesh: m, life: 0, maxLife: 0.08, vel: new THREE.Vector3() });
      }

      // Muzzle flash pool
      const flashGeo = new THREE.OctahedronGeometry(0.18, 0);
      const flashMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
      this.flashes = [];
      for (let i = 0; i < 14; i++) {
        const m = new THREE.Mesh(flashGeo, flashMat);
        m.visible = false;
        scene.add(m);
        this.flashes.push({ mesh: m, life: 0 });
      }

      // Shell ejection pool
      const shellGeo = new THREE.BoxGeometry(0.04, 0.04, 0.1);
      const shellMat = new THREE.MeshLambertMaterial({ color: 0xfbbf24 });
      this.shells = [];
      for (let i = 0; i < 24; i++) {
        const m = new THREE.Mesh(shellGeo, shellMat);
        m.visible = false;
        scene.add(m);
        this.shells.push({ mesh: m, life: 0, vel: new THREE.Vector3() });
      }

      // Cartoon sparks / skin hit bursts / wall sparks
      const cubeGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
      const shardGeo = new THREE.OctahedronGeometry(0.14, 0);
      const puffGeo = new THREE.DodecahedronGeometry(0.22, 0);
      this.sparks = [];
      for (let i = 0; i < 84; i++) {
        const geo = i % 3 === 0 ? puffGeo : i % 3 === 1 ? shardGeo : cubeGeo;
        const mat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 1 });
        const m = new THREE.Mesh(geo, mat);
        m.visible = false;
        scene.add(m);
        this.sparks.push({ mesh: m, mat, life: 0, maxLife: 0.45, vel: new THREE.Vector3() });
      }

      // Glowing hunter spotlight ring
      const ringGeo = new THREE.RingGeometry(0.75, 1.08, 20);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88
      });
      this.targetRing = new THREE.Mesh(ringGeo, ringMat);
      this.targetRing.rotation.x = -Math.PI / 2;
      this.targetRing.visible = false;
      scene.add(this.targetRing);
    }

    spawnMuzzleFlash(pos) {
      for (let i = 0; i < this.flashes.length; i++) {
        const f = this.flashes[i];
        if (f.life <= 0) {
          f.life = 0.055;
          f.mesh.position.copy(pos);
          f.mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
          f.mesh.scale.setScalar(0.8 + Math.random() * 0.6);
          f.mesh.visible = true;
          return;
        }
      }
    }

    spawnShellEject(pos, rightVec) {
      for (let i = 0; i < this.shells.length; i++) {
        const sh = this.shells[i];
        if (sh.life <= 0) {
          sh.life = 0.6;
          sh.mesh.position.copy(pos);
          sh.vel.set(
            rightVec.x * (2.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.6,
            2.4 + Math.random() * 1.2,
            rightVec.z * (2.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.6
          );
          sh.mesh.visible = true;
          return;
        }
      }
    }

    spawnTracer(start, end) {
      for (let i = 0; i < this.tracers.length; i++) {
        const t = this.tracers[i];
        if (t.life <= 0) {
          const dir = new THREE.Vector3().subVectors(end, start);
          const dist = Math.max(0.5, dir.length());
          dir.normalize();
          t.life = 0.085;
          t.maxLife = 0.085;
          const segLen = Math.min(2.6, dist * 0.55);
          t.mesh.scale.set(1, 1, segLen);
          t.mesh.position.copy(start).addScaledVector(dir, segLen * 0.5);
          t.mesh.lookAt(end);
          t.vel.copy(dir).multiplyScalar(dist / 0.085);
          t.mesh.visible = true;
          return;
        }
      }
    }

    spawnWallSparks(pos) {
      this._spawnColoredBurst(pos, [0xffb703, 0xfef08a, 0xe2e8f0], 5, false);
    }

    spawnSkinHitEffect(pos, skinId = 'default', big = false) {
      let palette = [0xfde047, 0xff9f1c, 0xffffff];
      if (skinId === 'golden') palette = [0xfde047, 0xfbbf24, 0xfef9c3];
      else if (skinId === 'neon') palette = [0x22d3ee, 0xec4899, 0xa855f7];
      else if (skinId === 'camo') palette = [0x84cc16, 0xa3a35c, 0xd97706];
      else if (skinId === 'ice') palette = [0x7dd3fc, 0xe0f2fe, 0x38bdf8];

      this._spawnColoredBurst(pos, palette, big ? 14 : 7, big);
    }

    _spawnColoredBurst(pos, palette, count, big) {
      let spawned = 0;
      for (let i = 0; i < this.sparks.length && spawned < count; i++) {
        const s = this.sparks[i];
        if (s.life <= 0) {
          s.life = big ? 0.65 : 0.36;
          s.maxLife = s.life;
          s.mesh.position.copy(pos);
          s.mat.color.setHex(palette[spawned % palette.length]);
          const spd = big ? 7.5 : 4.4;
          s.vel.set(
            (Math.random() - 0.5) * spd * 2,
            1.8 + Math.random() * spd,
            (Math.random() - 0.5) * spd * 2
          );
          s.mesh.scale.setScalar(big ? 1.4 : 0.85);
          s.mat.opacity = 1;
          s.mesh.visible = true;
          spawned++;
        }
      }
    }

    updateTargetRing(hunterChar, elapsed) {
      if (!hunterChar || !hunterChar.alive) {
        this.targetRing.visible = false;
        return;
      }
      this.targetRing.visible = true;
      this.targetRing.position.set(hunterChar.pos.x, 0.06, hunterChar.pos.z);
      const pulse = 1 + Math.sin(elapsed * 9) * 0.14;
      this.targetRing.scale.set(pulse, pulse, 1);
      this.targetRing.rotation.z = elapsed * 2.2;
    }

    update(dt) {
      for (let i = 0; i < this.flashes.length; i++) {
        const f = this.flashes[i];
        if (f.life > 0) {
          f.life -= dt;
          if (f.life <= 0) f.mesh.visible = false;
        }
      }
      for (let i = 0; i < this.shells.length; i++) {
        const sh = this.shells[i];
        if (sh.life > 0) {
          sh.life -= dt;
          sh.vel.y -= 16 * dt;
          sh.mesh.position.addScaledVector(sh.vel, dt);
          sh.mesh.rotation.x += 12 * dt;
          sh.mesh.rotation.z += 10 * dt;
          if (sh.mesh.position.y < 0.04) {
            sh.mesh.position.y = 0.04;
            sh.vel.y *= -0.35;
          }
          if (sh.life <= 0) sh.mesh.visible = false;
        }
      }
      for (let i = 0; i < this.tracers.length; i++) {
        const t = this.tracers[i];
        if (t.life > 0) {
          t.life -= dt;
          t.mesh.position.addScaledVector(t.vel, dt * 0.55);
          if (t.life <= 0) t.mesh.visible = false;
        }
      }
      for (let i = 0; i < this.sparks.length; i++) {
        const s = this.sparks[i];
        if (s.life > 0) {
          s.life -= dt;
          s.vel.y -= 14 * dt;
          s.mesh.position.addScaledVector(s.vel, dt);
          s.mesh.rotation.x += 7 * dt;
          s.mesh.rotation.y += 7 * dt;
          const r = Math.max(0, s.life / s.maxLife);
          s.mat.opacity = r;
          s.mesh.scale.setScalar(0.4 + r * 0.9);
          if (s.life <= 0) s.mesh.visible = false;
        }
      }
    }

    clear() {
      this.targetRing.visible = false;
      for (const f of this.flashes) { f.life = 0; f.mesh.visible = false; }
      for (const sh of this.shells) { sh.life = 0; sh.mesh.visible = false; }
      for (const t of this.tracers) { t.life = 0; t.mesh.visible = false; }
      for (const s of this.sparks) { s.life = 0; s.mesh.visible = false; }
    }
  }

  window.EffectsPool = EffectsPool;
})();
