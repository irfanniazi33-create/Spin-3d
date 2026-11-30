/**
 * Weapon catalog (Pistol, 3 Assault Rifles, 2 Shotguns),
 * compatible scope zoom levels (1x, 2x, 4x, 6x, 8x),
 * 5 unlockable Gun Skins per weapon, low-poly Three.js gun mesh builder,
 * and procedural thumbnail generator for the Guns Selection tab.
 */
(function () {
  const WEAPONS = [
    {
      id: 'pistol',
      name: 'Pistol',
      short: 'PISTOL',
      type: 'Sidearm',
      desc: 'Fast switch & unlimited reserve ammo.',
      damage: 24,
      pellets: 1,
      fireRate: 3.8,
      magSize: 12,
      reserveMax: Infinity,
      reloadTime: 1.05,
      spread: 0.02,
      recoil: 0.35,
      range: 44,
      switchTime: 0.14,
      compatibleScopes: [1, 2],
      accent: '#94a3b8'
    },
    {
      id: 'ar1',
      name: 'AR-1',
      short: 'AR-1',
      type: 'Balanced',
      desc: 'All-round tactical carbine with steady control.',
      damage: 30,
      pellets: 1,
      fireRate: 7.4,
      magSize: 30,
      reserveMax: 90,
      reloadTime: 1.55,
      spread: 0.028,
      recoil: 0.55,
      range: 58,
      switchTime: 0.26,
      compatibleScopes: [1, 2, 4, 6, 8],
      accent: '#fb923c'
    },
    {
      id: 'ar2',
      name: 'AR-2',
      short: 'AR-2',
      type: 'Rapid',
      desc: 'Blistering fire rate for aggressive close-mid fights.',
      damage: 20,
      pellets: 1,
      fireRate: 13.0,
      magSize: 40,
      reserveMax: 120,
      reloadTime: 1.75,
      spread: 0.048,
      recoil: 0.42,
      range: 50,
      switchTime: 0.24,
      compatibleScopes: [1, 2, 4, 6],
      accent: '#38bdf8'
    },
    {
      id: 'ar3',
      name: 'AR-3',
      short: 'AR-3',
      type: 'Precision',
      desc: 'High-caliber marksman rifle with 8x long-range optics.',
      damage: 54,
      pellets: 1,
      fireRate: 3.1,
      magSize: 20,
      reserveMax: 60,
      reloadTime: 1.95,
      spread: 0.007,
      recoil: 0.85,
      range: 74,
      switchTime: 0.32,
      compatibleScopes: [1, 2, 4, 6, 8],
      accent: '#facc15'
    },
    {
      id: 'sg1',
      name: 'Shotgun-1',
      short: 'SG-1',
      type: 'Pump',
      desc: '6-pellet pump blast; devastating at close quarters.',
      damage: 18,
      pellets: 6,
      fireRate: 1.15,
      magSize: 6,
      reserveMax: 24,
      reloadTime: 2.0,
      spread: 0.1,
      recoil: 1.25,
      range: 25,
      switchTime: 0.32,
      compatibleScopes: [1, 2],
      accent: '#f87171'
    },
    {
      id: 'sg2',
      name: 'Shotgun-2',
      short: 'SG-2',
      type: 'Double',
      desc: 'Double-barrel 8-pellet burst. Massive close impact!',
      damage: 20,
      pellets: 8,
      fireRate: 2.5,
      magSize: 2,
      reserveMax: 20,
      reloadTime: 1.65,
      spread: 0.13,
      recoil: 1.6,
      range: 23,
      switchTime: 0.3,
      compatibleScopes: [1, 2],
      accent: '#c084fc'
    }
  ];

  const SKINS = [
    {
      id: 'default',
      name: 'Default',
      price: 0,
      swatch: '#64748b',
      bodyColor: 0x334155,
      trimColor: 0x8b4d24,
      emissive: 0x000000,
      glowColor: null,
      hitEffect: 'default',
      hitLabel: 'Classic Sparks'
    },
    {
      id: 'golden',
      name: 'Golden',
      price: 100,
      swatch: '#facc15',
      bodyColor: 0xfbbf24,
      trimColor: 0x422006,
      emissive: 0x452b00,
      glowColor: 0xfde047,
      hitEffect: 'golden',
      hitLabel: 'Golden Sparks'
    },
    {
      id: 'neon',
      name: 'Neon',
      price: 140,
      swatch: '#22d3ee',
      bodyColor: 0x0f172a,
      trimColor: 0xec4899,
      emissive: 0x06b6d4,
      glowColor: 0x22d3ee,
      hitEffect: 'neon',
      hitLabel: 'Neon Pulse'
    },
    {
      id: 'camo',
      name: 'Camo',
      price: 120,
      swatch: '#4d7c0f',
      bodyColor: 0x4d7c0f,
      trimColor: 0x713f12,
      emissive: 0x101c04,
      glowColor: null,
      hitEffect: 'camo',
      hitLabel: 'Tactical Dust'
    },
    {
      id: 'ice',
      name: 'Ice',
      price: 180,
      swatch: '#7dd3fc',
      bodyColor: 0xbae6fd,
      trimColor: 0x0284c7,
      emissive: 0x0c4a6e,
      glowColor: 0x7dd3fc,
      hitEffect: 'ice',
      hitLabel: 'Ice Shards'
    }
  ];

  const WEAPON_MAP = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));
  const SKIN_MAP = Object.fromEntries(SKINS.map((s) => [s.id, s]));

  function makeCamoTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const tones = ['#4d7c0f', '#365314', '#713f12', '#a3a35c'];
    for (let y = 0; y < 64; y += 8) {
      for (let x = 0; x < 64; x += 8) {
        ctx.fillStyle = tones[(x * 3 + y * 5 + ((x ^ y) % 7)) % tones.length];
        ctx.fillRect(x, y, 8, 8);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    return tex;
  }

  function makeNeonTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(0, 20, 64, 6);
    ctx.fillStyle = '#ec4899';
    ctx.fillRect(0, 42, 64, 5);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    return tex;
  }

  const camoTex = makeCamoTexture();
  const neonTex = makeNeonTexture();

  const skinMatCache = {};
  function getSkinMaterials(skinId) {
    if (skinMatCache[skinId]) return skinMatCache[skinId];
    const skin = SKIN_MAP[skinId] || SKIN_MAP.default;

    const bodyOpts = {
      color: skinId === 'camo' || skinId === 'neon' ? 0xffffff : skin.bodyColor,
      emissive: skin.emissive
    };
    if (skinId === 'camo') bodyOpts.map = camoTex;
    if (skinId === 'neon') bodyOpts.map = neonTex;
    if (skinId === 'ice') {
      bodyOpts.transparent = true;
      bodyOpts.opacity = 0.92;
    }

    const bodyMat = new THREE.MeshLambertMaterial(bodyOpts);
    const trimMat = new THREE.MeshLambertMaterial({
      color: skin.trimColor,
      emissive: skin.glowColor ? skin.emissive : 0x000000
    });
    const barrelMat = new THREE.MeshLambertMaterial({
      color: skinId === 'golden' ? 0xfde047 : skinId === 'ice' ? 0xe0f2fe : 0x6b7280,
      emissive: skin.glowColor ? skin.emissive : 0x000000
    });
    const glowMat = skin.glowColor
      ? new THREE.MeshBasicMaterial({ color: skin.glowColor })
      : null;

    skinMatCache[skinId] = { bodyMat, trimMat, barrelMat, glowMat };
    return skinMatCache[skinId];
  }

  function addBox(parent, w, h, d, mat, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  function createWeaponMesh(weaponId, skinId = 'default') {
    const g = new THREE.Group();
    const { bodyMat, trimMat, barrelMat, glowMat } = getSkinMaterials(skinId);
    let muzzleZ = 0.55;
    let muzzleY = 0.06;

    if (weaponId === 'pistol') {
      addBox(g, 0.09, 0.16, 0.1, trimMat, 0, -0.07, 0.03);
      addBox(g, 0.09, 0.1, 0.34, bodyMat, 0, 0.04, 0.13);
      if (glowMat) addBox(g, 0.095, 0.025, 0.26, glowMat, 0, 0.09, 0.14);
      muzzleZ = 0.32;
      muzzleY = 0.05;
    } else if (weaponId === 'ar1') {
      addBox(g, 0.09, 0.16, 0.11, trimMat, 0, -0.07, 0.02);
      addBox(g, 0.08, 0.18, 0.1, trimMat, 0, -0.1, 0.2);
      addBox(g, 0.11, 0.13, 0.52, bodyMat, 0, 0.04, 0.16);
      addBox(g, 0.06, 0.06, 0.34, barrelMat, 0, 0.05, 0.54);
      addBox(g, 0.08, 0.11, 0.2, trimMat, 0, 0.02, -0.16);
      if (glowMat) addBox(g, 0.116, 0.03, 0.44, glowMat, 0, 0.06, 0.16);
      muzzleZ = 0.72;
    } else if (weaponId === 'ar2') {
      addBox(g, 0.09, 0.16, 0.1, trimMat, 0, -0.07, 0.02);
      addBox(g, 0.08, 0.24, 0.11, trimMat, 0, -0.12, 0.22);
      addBox(g, 0.12, 0.13, 0.44, bodyMat, 0, 0.04, 0.16);
      addBox(g, 0.06, 0.06, 0.24, barrelMat, 0, 0.04, 0.46);
      if (glowMat) addBox(g, 0.126, 0.03, 0.38, glowMat, 0, 0.07, 0.16);
      muzzleZ = 0.6;
    } else if (weaponId === 'ar3') {
      addBox(g, 0.09, 0.16, 0.1, trimMat, 0, -0.07, 0.02);
      addBox(g, 0.07, 0.14, 0.11, trimMat, 0, -0.08, 0.22);
      addBox(g, 0.11, 0.13, 0.56, bodyMat, 0, 0.04, 0.18);
      addBox(g, 0.07, 0.07, 0.24, trimMat, 0, 0.14, 0.16);
      addBox(g, 0.05, 0.05, 0.44, barrelMat, 0, 0.05, 0.62);
      addBox(g, 0.08, 0.11, 0.24, trimMat, 0, 0.02, -0.18);
      if (glowMat) addBox(g, 0.116, 0.03, 0.5, glowMat, 0, 0.06, 0.18);
      muzzleZ = 0.85;
    } else if (weaponId === 'sg1') {
      addBox(g, 0.11, 0.13, 0.34, trimMat, 0, 0.01, -0.14);
      addBox(g, 0.12, 0.13, 0.38, bodyMat, 0, 0.05, 0.16);
      addBox(g, 0.11, 0.08, 0.26, trimMat, 0, -0.01, 0.46);
      addBox(g, 0.07, 0.07, 0.46, barrelMat, 0, 0.06, 0.54);
      if (glowMat) addBox(g, 0.126, 0.03, 0.34, glowMat, 0, 0.08, 0.16);
      muzzleZ = 0.78;
    } else if (weaponId === 'sg2') {
      addBox(g, 0.11, 0.13, 0.32, trimMat, 0, 0.0, -0.12);
      addBox(g, 0.14, 0.12, 0.26, bodyMat, 0, 0.04, 0.14);
      addBox(g, 0.06, 0.06, 0.54, barrelMat, -0.04, 0.06, 0.5);
      addBox(g, 0.06, 0.06, 0.54, barrelMat, 0.04, 0.06, 0.5);
      if (glowMat) addBox(g, 0.146, 0.03, 0.22, glowMat, 0, 0.08, 0.14);
      muzzleZ = 0.78;
    }

    const muzzleAnchor = new THREE.Object3D();
    muzzleAnchor.position.set(0, muzzleY, muzzleZ);
    g.add(muzzleAnchor);

    const ejectAnchor = new THREE.Object3D();
    ejectAnchor.position.set(0.08, muzzleY + 0.03, 0.12);
    g.add(ejectAnchor);

    g.userData.muzzleAnchor = muzzleAnchor;
    g.userData.ejectAnchor = ejectAnchor;
    return g;
  }

  /**
   * Generates a crisp offline SVG silhouette thumbnail for the Guns Selection tab.
   */
  function getWeaponSvgIcon(weaponId, skinColor = '#94a3b8') {
    const body = skinColor || '#94a3b8';
    if (weaponId === 'pistol') {
      return `<svg viewBox="0 0 120 54"><rect x="28" y="14" width="52" height="14" rx="3" fill="${body}"/><rect x="34" y="26" width="14" height="20" rx="2" fill="#475569" transform="rotate(10 34 26)"/><rect x="76" y="16" width="14" height="7" rx="1" fill="#cbd5e1"/></svg>`;
    }
    if (weaponId === 'ar2') {
      return `<svg viewBox="0 0 120 54"><rect x="18" y="18" width="60" height="12" rx="3" fill="${body}"/><rect x="76" y="21" width="24" height="6" rx="1" fill="#cbd5e1"/><rect x="44" y="28" width="10" height="18" rx="2" fill="#334155"/><rect x="60" y="28" width="12" height="22" rx="2" fill="#facc15" transform="rotate(-12 60 28)"/></svg>`;
    }
    if (weaponId === 'ar3') {
      return `<svg viewBox="0 0 120 54"><rect x="8" y="20" width="22" height="12" rx="2" fill="#475569"/><rect x="28" y="18" width="52" height="11" rx="2" fill="${body}"/><rect x="42" y="9" width="24" height="7" rx="2" fill="#facc15"/><rect x="78" y="20" width="34" height="5" rx="1" fill="#cbd5e1"/><rect x="50" y="29" width="10" height="16" rx="2" fill="#334155"/></svg>`;
    }
    if (weaponId === 'sg1') {
      return `<svg viewBox="0 0 120 54"><rect x="10" y="22" width="26" height="12" rx="3" fill="#92400e"/><rect x="34" y="18" width="44" height="12" rx="2" fill="${body}"/><rect x="76" y="19" width="34" height="6" rx="1" fill="#cbd5e1"/><rect x="64" y="27" width="24" height="7" rx="2" fill="#b45309"/></svg>`;
    }
    if (weaponId === 'sg2') {
      return `<svg viewBox="0 0 120 54"><rect x="12" y="23" width="28" height="12" rx="3" fill="#92400e"/><rect x="36" y="18" width="28" height="13" rx="2" fill="${body}"/><rect x="62" y="17" width="44" height="6" rx="1" fill="#cbd5e1"/><rect x="62" y="24" width="44" height="5" rx="1" fill="#94a3b8"/></svg>`;
    }
    return `<svg viewBox="0 0 120 54"><rect x="12" y="20" width="18" height="12" rx="2" fill="#475569"/><rect x="28" y="17" width="52" height="12" rx="3" fill="${body}"/><rect x="78" y="20" width="28" height="5" rx="1" fill="#cbd5e1"/><rect x="46" y="28" width="9" height="17" rx="2" fill="#334155"/><rect x="62" y="28" width="9" height="16" rx="2" fill="#64748b"/></svg>`;
  }

  window.WeaponCatalog = {
    WEAPONS,
    WEAPON_MAP,
    SKINS,
    SKIN_MAP,
    createWeaponMesh,
    getWeaponSvgIcon
  };
})();
