/**
 * Builds the single Craftland-style battle arena:
 * - Orange-pink sunset sky dome + glowing low-poly sun + floating clouds
 * - Central round stone platform + plinth
 * - Wooden perimeter fences & sandbox props
 * - Large emerald green glass bottle lying on the center plinth
 */
(function () {
  const ARENA_RADIUS = 18.0;
  const PLAYABLE_RADIUS = 16.7;
  const PLINTH_RADIUS = 2.25;

  function createArena(scene) {
    const group = new THREE.Group();
    scene.add(group);

    // 1. Sunset Sky Dome (vertex-colored orange -> pink -> twilight purple)
    const skyGeo = new THREE.SphereGeometry(140, 20, 14);
    const pos = skyGeo.attributes.position;
    const colors = [];
    const colTop = new THREE.Color(0x2a1647);
    const colMid = new THREE.Color(0xd9537b);
    const colHoriz = new THREE.Color(0xff8e3c);
    const colLow = new THREE.Color(0x3a1c42);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const yNorm = pos.getY(i) / 140;
      if (yNorm >= 0.35) {
        tmpCol.lerpColors(colMid, colTop, (yNorm - 0.35) / 0.65);
      } else if (yNorm >= 0) {
        tmpCol.lerpColors(colHoriz, colMid, yNorm / 0.35);
      } else {
        tmpCol.lerpColors(colHoriz, colLow, Math.min(1, -yNorm / 0.45));
      }
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
    skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false });
    group.add(new THREE.Mesh(skyGeo, skyMat));

    // Glowing low-poly Sun disc
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffd166, fog: false });
    const sun = new THREE.Mesh(new THREE.OctahedronGeometry(9, 1), sunMat);
    sun.position.set(-55, 24, -75);
    group.add(sun);

    // Sunset halo ring
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xff7b54,
      transparent: true,
      opacity: 0.28,
      fog: false
    });
    const halo = new THREE.Mesh(new THREE.SphereGeometry(14, 12, 10), haloMat);
    halo.position.copy(sun.position);
    group.add(halo);

    // Floating low-poly clouds
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffcdb2, emissive: 0x3b1829 });
    const clouds = [];
    for (let i = 0; i < 9; i++) {
      const cg = new THREE.Group();
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(8 + (i % 3) * 3, 2.2, 4.5), cloudMat);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(5, 2.6, 3.6), cloudMat);
      b2.position.set(1.5, 1.2, 0);
      cg.add(b1, b2);
      const angle = (i / 9) * Math.PI * 2;
      const dist = 48 + (i % 3) * 14;
      cg.position.set(Math.cos(angle) * dist, 18 + (i % 4) * 4, Math.sin(angle) * dist);
      cg.lookAt(0, cg.position.y, 0);
      cg.userData = { angle, dist, speed: 0.018 + (i % 3) * 0.007 };
      group.add(cg);
      clouds.push(cg);
    }

    // 2. Round Stone Platform & Outer Craftland Base
    const stoneMainMat = new THREE.MeshLambertMaterial({ color: 0x7a7284 });
    const stoneLightMat = new THREE.MeshLambertMaterial({ color: 0x968ea0 });
    const stoneDarkMat = new THREE.MeshLambertMaterial({ color: 0x524c5c });
    const grassRimMat = new THREE.MeshLambertMaterial({ color: 0x4f772d });
    const dirtMat = new THREE.MeshLambertMaterial({ color: 0x5c3d28 });

    // Lower floating island pedestal
    const dirtBase = new THREE.Mesh(new THREE.CylinderGeometry(19.6, 12.0, 5.2, 16), dirtMat);
    dirtBase.position.y = -3.3;
    group.add(dirtBase);

    const grassRim = new THREE.Mesh(new THREE.CylinderGeometry(19.5, 19.6, 0.7, 24), grassRimMat);
    grassRim.position.y = -0.55;
    group.add(grassRim);

    // Main round stone platform
    const platform = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 0.6, 0.85, 28), stoneMainMat);
    platform.position.y = -0.42;
    group.add(platform);

    // Decorative inner stone rings (low-poly tiles)
    const innerDisc = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 12.2, 0.06, 24), stoneLightMat);
    innerDisc.position.y = 0.01;
    group.add(innerDisc);

    const midRing = new THREE.Mesh(new THREE.RingGeometry(12.2, 12.7, 24), stoneDarkMat);
    midRing.rotation.x = -Math.PI / 2;
    midRing.position.y = 0.045;
    group.add(midRing);

    const outerRing = new THREE.Mesh(new THREE.RingGeometry(17.1, 17.9, 28), stoneDarkMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.045;
    group.add(outerRing);

    // Central plinth under the bottle
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(PLINTH_RADIUS, PLINTH_RADIUS + 0.25, 0.24, 16), stoneDarkMat);
    plinth.position.y = 0.12;
    group.add(plinth);

    const plinthTop = new THREE.Mesh(new THREE.CylinderGeometry(PLINTH_RADIUS - 0.2, PLINTH_RADIUS - 0.2, 0.06, 16), stoneLightMat);
    plinthTop.position.y = 0.25;
    group.add(plinthTop);

    // 3. Walled Arena with Wooden Fences & Craftland Crates
    const woodPostMat = new THREE.MeshLambertMaterial({ color: 0x6b3e1e });
    const woodRailMat = new THREE.MeshLambertMaterial({ color: 0x8f562b });
    const crateMat = new THREE.MeshLambertMaterial({ color: 0xb06d38 });

    const fenceSegments = 24;
    const fenceRadius = 17.65;
    const postGeo = new THREE.BoxGeometry(0.45, 2.05, 0.45);
    const railLength = (2 * Math.PI * fenceRadius) / fenceSegments + 0.15;
    const railGeo = new THREE.BoxGeometry(railLength, 0.24, 0.16);

    for (let i = 0; i < fenceSegments; i++) {
      const a0 = (i / fenceSegments) * Math.PI * 2;
      const a1 = ((i + 1) / fenceSegments) * Math.PI * 2;
      const px = Math.cos(a0) * fenceRadius;
      const pz = Math.sin(a0) * fenceRadius;

      const post = new THREE.Mesh(postGeo, woodPostMat);
      post.position.set(px, 1.0, pz);
      post.lookAt(0, 1.0, 0);
      group.add(post);

      // Two wooden rails connecting to next post
      const midA = (a0 + a1) * 0.5;
      const rx = Math.cos(midA) * fenceRadius;
      const rz = Math.sin(midA) * fenceRadius;

      const railTop = new THREE.Mesh(railGeo, woodRailMat);
      railTop.position.set(rx, 1.55, rz);
      railTop.lookAt(0, 1.55, 0);
      group.add(railTop);

      const railBot = new THREE.Mesh(railGeo, woodRailMat);
      railBot.position.set(rx, 0.85, rz);
      railBot.lookAt(0, 0.85, 0);
      group.add(railBot);
    }

    // Corner wooden crates tucked along perimeter for Craftland aesthetic
    const cratePositions = [0.4, 1.9, 3.5, 5.1];
    const crateGeo = new THREE.BoxGeometry(1.1, 1.1, 1.1);
    cratePositions.forEach((ang, idx) => {
      const r = 16.45;
      const crate = new THREE.Mesh(crateGeo, crateMat);
      crate.position.set(Math.cos(ang) * r, 0.55, Math.sin(ang) * r);
      crate.rotation.y = ang + idx * 0.4;
      group.add(crate);
    });

    // 4. Large Green Glass Bottle lying horizontally on the center plinth
    const bottlePivot = new THREE.Group();
    bottlePivot.position.set(0, 0.62, 0);
    group.add(bottlePivot);

    const glassMat = new THREE.MeshPhongMaterial({
      color: 0x16c462,
      emissive: 0x073b1d,
      specular: 0xd8ffe6,
      shininess: 110,
      transparent: true,
      opacity: 0.86
    });
    const neckGlowMat = new THREE.MeshBasicMaterial({ color: 0x86efac });
    const labelMat = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });

    // Bottle aligned along local +Z so rotation.y directly equals pointing direction!
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 1.75, 12), glassMat);
    body.rotation.x = Math.PI / 2;
    body.position.z = -0.35;
    bottlePivot.add(body);

    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.445, 0.445, 0.55, 12), labelMat);
    label.rotation.x = Math.PI / 2;
    label.position.z = -0.35;
    bottlePivot.add(label);

    const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 0.45, 12), glassMat);
    shoulder.rotation.x = Math.PI / 2;
    shoulder.position.z = 0.75;
    bottlePivot.add(shoulder);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.75, 12), glassMat);
    neck.rotation.x = Math.PI / 2;
    neck.position.z = 1.35;
    bottlePivot.add(neck);

    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.14, 12), neckGlowMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.z = 1.74;
    bottlePivot.add(lip);

    // Subtle glowing pointer arrow ahead of bottle neck
    const arrowGeo = new THREE.ConeGeometry(0.24, 0.48, 4);
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 });
    const pointerArrow = new THREE.Mesh(arrowGeo, arrowMat);
    pointerArrow.rotation.x = Math.PI / 2;
    pointerArrow.position.set(0, 0.12, 2.2);
    bottlePivot.add(pointerArrow);

    // Bottle blob shadow
    const shadowGeo = new THREE.PlaneGeometry(1.4, 3.2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    const bottleShadow = new THREE.Mesh(shadowGeo, shadowMat);
    bottleShadow.rotation.x = -Math.PI / 2;
    bottleShadow.position.set(0, -0.32, 0.3);
    bottlePivot.add(bottleShadow);

    return {
      group,
      bottlePivot,
      pointerArrow,
      clouds,
      PLAYABLE_RADIUS,
      PLINTH_RADIUS,
      update(dt, elapsed) {
        for (let i = 0; i < clouds.length; i++) {
          const c = clouds[i];
          c.userData.angle += c.userData.speed * dt;
          c.position.x = Math.cos(c.userData.angle) * c.userData.dist;
          c.position.z = Math.sin(c.userData.angle) * c.userData.dist;
          c.lookAt(0, c.position.y, 0);
        }
        pointerArrow.position.z = 2.15 + Math.sin(elapsed * 5.0) * 0.1;
      }
    };
  }

  window.ArenaBuilder = {
    createArena,
    ARENA_RADIUS,
    PLAYABLE_RADIUS,
    PLINTH_RADIUS
  };
})();
