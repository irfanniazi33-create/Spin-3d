/**
 * Weapon catalog, balance stats, and low-poly Three.js gun mesh builder.
 */
(function () {
  const WEAPONS = [
    {
      id: 'pistol',
      name: 'Pistol',
      short: 'PISTOL',
      type: 'Sidearm',
      desc: 'Fast switch & unlimited reserve ammo.',
      damage: 18,
      pellets: 1,
      fireRate: 3.6, // shots/sec
      magSize: 12,
      reserveMax: Infinity,
      reloadTime: 1.05,
      spread: 0.024,
      range: 42,
      switchTime: 0.14,
      color: 0x64748b
    },
    {
      id: 'ar1',
      name: 'AR-1',
      short: 'AR-1',
      type: 'Balanced',
      desc: 'All-round tactical carbine with steady control.',
      damage: 24,
      pellets: 1,
      fireRate: 7.4,
      magSize: 30,
      reserveMax: 90,
      reloadTime: 1.55,
      spread: 0.032,
      range: 54,
      switchTime: 0.28,
      color: 0x334155
    },
    {
      id: 'ar2',
      name: 'AR-2',
      short: 'AR-2',
      type: 'Rapid',
      desc: 'Blistering fire rate, lighter bullet damage.',
      damage: 14,
      pellets: 1,
      fireRate: 13.0,
      magSize: 40,
      reserveMax: 120,
      reloadTime: 1.75,
      spread: 0.056,
      range: 46,
      switchTime: 0.26,
      color: 0x0284c7
    },
    {
      id: 'ar3',
      name: 'AR-3',
      short: 'AR-3',
      type: 'Precision',
      desc: 'Slower cadence, heavy impact & laser accuracy.',
      damage: 42,
      pellets: 1,
      fireRate: 3.1,
      magSize: 20,
      reserveMax: 60,
      reloadTime: 1.95,
      spread: 0.009,
      range: 68,
      switchTime: 0.34,
      color: 0x15803d
    },
    {
      id: 'sg1',
      name: 'Shotgun-1',
      short: 'SG-1',
      type: 'Pump',
      desc: '6-pellet pump blast; devastating up close.',
      damage: 15,
      pellets: 6,
      fireRate: 1.15,
      magSize: 6,
      reserveMax: 24,
      reloadTime: 2.0,
      spread: 0.105,
      range: 22,
      switchTime: 0.34,
      color: 0x9a3412
    },
    {
      id: 'sg2',
      name: 'Shotgun-2',
      short: 'SG-2',
      type: 'Double',
      desc: 'Double-barrel 8-pellet burst. Brutal close range!',
      damage: 16,
      pellets: 8,
      fireRate: 2.5,
      magSize: 2,
      reserveMax: 20,
      reloadTime: 1.65,
      spread: 0.135,
      range: 20,
      switchTime: 0.32,
      color: 0x78350f
    }
  ];

  const WEAPON_MAP = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

  // Shared materials for low-poly weapons
  const matDarkMetal = new THREE.MeshLambertMaterial({ color: 0x2b303a });
  const matSteel = new THREE.MeshLambertMaterial({ color: 0x6b7280 });
  const matWood = new THREE.MeshLambertMaterial({ color: 0x8b4d24 });
  const matAccentBlue = new THREE.MeshLambertMaterial({ color: 0x0ea5e9 });
  const matAccentGreen = new THREE.MeshLambertMaterial({ color: 0x22c55e });
  const matAccentOrange = new THREE.MeshLambertMaterial({ color: 0xf97316 });

  function addBox(parent, w, h, d, mat, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  /**
   * Builds a distinct blocky Craftland-style 3D gun mesh oriented along +Z.
   */
  function createWeaponMesh(weaponId) {
    const g = new THREE.Group();
    let muzzleZ = 0.55;
    let muzzleY = 0.06;

    if (weaponId === 'pistol') {
      addBox(g, 0.09, 0.16, 0.1, matDarkMetal, 0, -0.07, 0.03);
      addBox(g, 0.09, 0.1, 0.34, matSteel, 0, 0.04, 0.13);
      muzzleZ = 0.32;
      muzzleY = 0.05;
    } else if (weaponId === 'ar1') {
      addBox(g, 0.09, 0.16, 0.11, matDarkMetal, 0, -0.07, 0.02);
      addBox(g, 0.08, 0.18, 0.1, matDarkMetal, 0, -0.1, 0.2);
      addBox(g, 0.11, 0.13, 0.52, matDarkMetal, 0, 0.04, 0.16);
      addBox(g, 0.06, 0.06, 0.34, matSteel, 0, 0.05, 0.54);
      addBox(g, 0.08, 0.11, 0.2, matWood, 0, 0.02, -0.16);
      muzzleZ = 0.72;
    } else if (weaponId === 'ar2') {
      addBox(g, 0.09, 0.16, 0.1, matDarkMetal, 0, -0.07, 0.02);
      addBox(g, 0.08, 0.24, 0.11, matAccentBlue, 0, -0.12, 0.22);
      addBox(g, 0.12, 0.13, 0.44, matAccentBlue, 0, 0.04, 0.16);
      addBox(g, 0.06, 0.06, 0.24, matSteel, 0, 0.04, 0.46);
      muzzleZ = 0.6;
    } else if (weaponId === 'ar3') {
      addBox(g, 0.09, 0.16, 0.1, matDarkMetal, 0, -0.07, 0.02);
      addBox(g, 0.07, 0.14, 0.11, matDarkMetal, 0, -0.08, 0.22);
      addBox(g, 0.11, 0.13, 0.56, matAccentGreen, 0, 0.04, 0.18);
      addBox(g, 0.07, 0.07, 0.24, matDarkMetal, 0, 0.14, 0.16); // Scope block
      addBox(g, 0.05, 0.05, 0.44, matSteel, 0, 0.05, 0.62);
      addBox(g, 0.08, 0.11, 0.24, matDarkMetal, 0, 0.02, -0.18);
      muzzleZ = 0.85;
    } else if (weaponId === 'sg1') {
      addBox(g, 0.11, 0.13, 0.34, matWood, 0, 0.01, -0.14);
      addBox(g, 0.12, 0.13, 0.38, matDarkMetal, 0, 0.05, 0.16);
      addBox(g, 0.11, 0.08, 0.26, matAccentOrange, 0, -0.01, 0.46); // Pump grip
      addBox(g, 0.07, 0.07, 0.46, matSteel, 0, 0.06, 0.54);
      muzzleZ = 0.78;
    } else if (weaponId === 'sg2') {
      addBox(g, 0.11, 0.13, 0.32, matWood, 0, 0.0, -0.12);
      addBox(g, 0.14, 0.12, 0.26, matDarkMetal, 0, 0.04, 0.14);
      // Twin side-by-side barrels
      addBox(g, 0.06, 0.06, 0.54, matSteel, -0.04, 0.06, 0.5);
      addBox(g, 0.06, 0.06, 0.54, matSteel, 0.04, 0.06, 0.5);
      muzzleZ = 0.78;
    }

    const muzzleAnchor = new THREE.Object3D();
    muzzleAnchor.position.set(0, muzzleY, muzzleZ);
    g.add(muzzleAnchor);
    g.userData.muzzleAnchor = muzzleAnchor;
    return g;
  }

  window.WeaponCatalog = {
    WEAPONS,
    WEAPON_MAP,
    createWeaponMesh
  };
})();
