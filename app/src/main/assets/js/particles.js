/**
 * Pooled cartoon particle effects, muzzle flashes, bullet tracers, and target ring.
 * Zero per-frame allocations to stay locked at 60 FPS on low-end Android devices.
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

      // Cartoon hit burst cubes/stars (zero blood/gore)
      const sparkGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
      const puffGeo = new THREE.DodecahedronGeometry(0.22, 0);
      const sparkColors = [0xfde047, 0xff9f1c, 0x38bdf8, 0xffffff];
      this.sparks = [];
      for (let i = 0; i < 64; i++) {
        const isPuff = i % 3 === 0;
        const mat = new THREE.MeshBasicMaterial({
          color: sparkColors[i % sparkColors.length],
          transparent: true,
          opacity: 1
        });
        const m = new THREE.Mesh(isPuff ? puffGeo : sparkGeo, mat);
        m.visible = false;
        scene.add(m);
        this.sparks.push({
          mesh: m,
          mat,
          life: 0,
          maxLife: 0.45,
          vel: new THREE.Vector3()
        });
      }

      // Glowing target spotlight ring on the arena floor
      const ringGeo = new THREE.RingGeometry(0.75, 1.05, 20);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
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

    spawnCartoonBurst(pos, count = 6, big = false) {
      let spawned = 0;
      for (let i = 0; i < this.sparks.length && spawned < count; i++) {
        const s = this.sparks[i];
        if (s.life <= 0) {
          s.life = big ? 0.65 : 0.36;
          s.maxLife = s.life;
          s.mesh.position.copy(pos);
          const spd = big ? 7.5 : 4.2;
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

    updateTargetRing(targetChar, elapsed) {
      if (!targetChar || !targetChar.alive) {
        this.targetRing.visible = false;
        return;
      }
      this.targetRing.visible = true;
      this.targetRing.position.set(targetChar.pos.x, 0.06, targetChar.pos.z);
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
  }

  window.EffectsPool = EffectsPool;
})();
