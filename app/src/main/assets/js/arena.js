/**
 * Multi-Arena & Offline 3D Lobby Stage Builder:
 * - ONE dedicated Spin The Bottle Arena: 'original' (Bottle Arena - Sunset Stone, fixed 15 rounds)
 * - FIVE dedicated Gun Fight Arenas (ZERO bottle, distinct missions, combat modifiers & landmarks):
 *   desert (Mini Desert), jungle (Mini Jungle), snow (Mini Snow),
 *   city (Cartoon City), lava (Lava Temple)
 * - Shared geometries & low-poly counts optimized for Android WebGL FPS
 * - Offline SVG thumbnail generator for the Maps Selection tab
 */
(function () {
  const ARENA_RADIUS = 20.5;
  const PLAYABLE_RADIUS = 19.0;
  const PLINTH_RADIUS = 2.25;

  const MAP_CATALOG = [
    {
      id: 'original',
      name: 'Bottle Arena',
      mode: 'SPIN_BOTTLE',
      modeLabel: 'Spin The Bottle • 15 Rounds',
      tag: 'Bottle Mode',
      color: '#fb8500',
      accent: '#ffd166',
      missionName: 'Spin The Bottle Classic',
      missionDesc: 'Spin selects 1 Hunter with guns while unarmed survivors flee & dodge.',
      roundTime: 90,
      speedMult: 1.0,
      reloadMult: 1.0,
      damageMult: 1.0,
      headshotExpMult: 1.0,
      preferredWeapons: ['pistol', 'ar1', 'ar2', 'ar3', 'sg1', 'sg2'],
      desc: 'Classic Spin The Bottle fortress (15 rounds)'
    },
    {
      id: 'desert',
      name: 'Mini Desert',
      mode: 'GUN_FIGHT',
      modeLabel: 'Gun Fight • Convoy Ambush',
      tag: 'Gun Fight',
      color: '#eab308',
      accent: '#fde047',
      missionName: 'Convoy Ambush',
      missionDesc: 'Open-dune skirmish! +12% movement speed across warm desert cover.',
      roundTime: 40,
      speedMult: 1.12,
      reloadMult: 1.0,
      damageMult: 1.0,
      headshotExpMult: 1.0,
      preferredWeapons: ['ar1', 'sg1', 'ar2', 'pistol'],
      desc: 'Desert dunes & adobe huts (+12% Move Speed)'
    },
    {
      id: 'jungle',
      name: 'Mini Jungle',
      mode: 'GUN_FIGHT',
      modeLabel: 'Gun Fight • Tactical Hunt',
      tag: 'Gun Fight',
      color: '#22c55e',
      accent: '#86efac',
      missionName: 'Ambush Protocol',
      missionDesc: 'Dense forest cover & bridges! +35% Headshot EXP bonus.',
      roundTime: 45,
      speedMult: 1.0,
      reloadMult: 1.0,
      damageMult: 1.0,
      headshotExpMult: 1.35,
      preferredWeapons: ['ar1', 'ar3', 'sg2', 'pistol'],
      desc: 'Tropical canopy & bridges (+35% Headshot EXP)'
    },
    {
      id: 'snow',
      name: 'Mini Snow',
      mode: 'GUN_FIGHT',
      modeLabel: 'Gun Fight • Frostbite Hold',
      tag: 'Gun Fight',
      color: '#38bdf8',
      accent: '#e0f2fe',
      missionName: 'Frostbite Precision',
      missionDesc: 'Crisp arctic sightlines! Marksman rifles & tactical flanking.',
      roundTime: 45,
      speedMult: 1.06,
      reloadMult: 1.0,
      damageMult: 1.0,
      headshotExpMult: 1.2,
      preferredWeapons: ['ar3', 'ar1', 'ar2'],
      desc: 'Arctic cabins & ice blocks (Precision Sightlines)'
    },
    {
      id: 'city',
      name: 'Cartoon City',
      mode: 'GUN_FIGHT',
      modeLabel: 'Gun Fight • Urban Blitz',
      tag: 'Gun Fight',
      color: '#ec4899',
      accent: '#f9a8d4',
      missionName: 'Street Blitz',
      missionDesc: 'Fast urban street shootout! +25% Faster Weapon Reload.',
      roundTime: 38,
      speedMult: 1.04,
      reloadMult: 1.25,
      damageMult: 1.0,
      headshotExpMult: 1.0,
      preferredWeapons: ['ar2', 'sg1', 'sg2', 'ar1'],
      desc: 'Crosswalks, shops & cones (+25% Reload Speed)'
    },
    {
      id: 'lava',
      name: 'Lava Temple',
      mode: 'GUN_FIGHT',
      modeLabel: 'Gun Fight • Inferno Overdrive',
      tag: 'Gun Fight',
      color: '#ef4444',
      accent: '#fb923c',
      missionName: 'Inferno Showdown',
      missionDesc: 'Volcanic overdrive combat! +18% All Weapon Damage.',
      roundTime: 40,
      speedMult: 1.05,
      reloadMult: 1.1,
      damageMult: 1.18,
      headshotExpMult: 1.15,
      preferredWeapons: ['ar3', 'sg2', 'ar1', 'ar2'],
      desc: 'Obsidian temple & magma (+18% Weapon Damage)'
    }
  ];

  const MAP_THEMES = {
    original: {
      skyTop: 0x2a1647, skyMid: 0xd9537b, skyHoriz: 0xff8e3c, skyLow: 0x3a1c42,
      sunColor: 0xffd166, haloColor: 0xff7b54, cloudColor: 0xffcdb2, cloudEmissive: 0x3b1829,
      fogColor: 0x7c3b5c, fogDensity: 0.005, hemiSky: 0xffb5a7, hemiGround: 0x3b2d54, dirColor: 0xffd194
    },
    desert: {
      skyTop: 0x0284c7, skyMid: 0x38bdf8, skyHoriz: 0xfde68a, skyLow: 0xb45309,
      sunColor: 0xfef08a, haloColor: 0xf59e0b, cloudColor: 0xfffbeb, cloudEmissive: 0x3b2810,
      fogColor: 0xd99b52, fogDensity: 0.0042, hemiSky: 0xfef3c7, hemiGround: 0x78350f, dirColor: 0xffe49c
    },
    jungle: {
      skyTop: 0x0ea5e9, skyMid: 0x7dd3fc, skyHoriz: 0xd9f99d, skyLow: 0x14532d,
      sunColor: 0xfef08a, haloColor: 0x86efac, cloudColor: 0xffffff, cloudEmissive: 0x1a3326,
      fogColor: 0x67b890, fogDensity: 0.0045, hemiSky: 0xd9f99d, hemiGround: 0x1e4620, dirColor: 0xfff4c2
    },
    snow: {
      skyTop: 0x1e3a8a, skyMid: 0x60a5fa, skyHoriz: 0xe0f2fe, skyLow: 0x334155,
      sunColor: 0xf8fafc, haloColor: 0x7dd3fc, cloudColor: 0xf1f5f9, cloudEmissive: 0x334155,
      fogColor: 0x9ec5e6, fogDensity: 0.0048, hemiSky: 0xe0f2fe, hemiGround: 0x3b4d6b, dirColor: 0xffffff
    },
    city: {
      skyTop: 0x2563eb, skyMid: 0x60a5fa, skyHoriz: 0xfef3c7, skyLow: 0x334155,
      sunColor: 0xfacc15, haloColor: 0xfde047, cloudColor: 0xffffff, cloudEmissive: 0x2b3648,
      fogColor: 0x8db6e6, fogDensity: 0.0038, hemiSky: 0xe0f2fe, hemiGround: 0x334155, dirColor: 0xfff3d1
    },
    lava: {
      skyTop: 0x1e0924, skyMid: 0x7f1d1d, skyHoriz: 0xf97316, skyLow: 0x1c0707,
      sunColor: 0xfb923c, haloColor: 0xef4444, cloudColor: 0x7c2d12, cloudEmissive: 0x450a0a,
      fogColor: 0x5c1919, fogDensity: 0.0052, hemiSky: 0xfdba74, hemiGround: 0x2e1018, dirColor: 0xffa06b
    }
  };

  function resolveMapId(mapId) {
    if (mapId === 'random') {
      const gunFightMaps = MAP_CATALOG.filter((m) => m.mode === 'GUN_FIGHT');
      const pick = gunFightMaps[Math.floor(Math.random() * gunFightMaps.length)];
      return pick.id;
    }
    return MAP_THEMES[mapId] ? mapId : 'original';
  }

  function getMapMeta(mapId) {
    if (mapId === 'random') {
      return {
        id: 'random',
        name: 'Random Gun Fight',
        mode: 'GUN_FIGHT',
        modeLabel: 'Gun Fight • Surprise Arena',
        tag: 'Mix',
        color: '#a855f7',
        accent: '#e9d5ff',
        missionName: 'Mystery Warzone',
        missionDesc: 'Picks a random Gun Fight arena each match!',
        desc: 'Randomly selects one of the 5 Gun Fight maps'
      };
    }
    return MAP_CATALOG.find((m) => m.id === mapId) || MAP_CATALOG[0];
  }

  function getMapSvgThumbnail(mapId) {
    if (mapId === 'original') {
      return `<svg viewBox="0 0 140 72"><defs><linearGradient id="gOrig" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2a1647"/><stop offset="60%" stop-color="#d9537b"/><stop offset="100%" stop-color="#ff8e3c"/></linearGradient></defs><rect width="140" height="72" fill="url(#gOrig)"/><circle cx="28" cy="24" r="11" fill="#ffd166" opacity="0.9"/><rect y="50" width="140" height="22" fill="#645c6e"/><rect x="44" y="42" width="52" height="10" rx="2" fill="#8f562b"/><rect x="52" y="34" width="32" height="10" rx="3" fill="#16c462"/><rect x="82" y="36" width="14" height="6" rx="2" fill="#86efac"/></svg>`;
    }
    if (mapId === 'desert') {
      return `<svg viewBox="0 0 140 72"><rect width="140" height="72" fill="#38bdf8"/><rect y="36" width="140" height="36" fill="#fde68a"/><circle cx="112" cy="18" r="10" fill="#fef08a"/><path d="M0 52 Q35 42 70 52 T140 48 L140 72 L0 72 Z" fill="#e9c46a"/><rect x="22" y="34" width="28" height="20" fill="#f4c78d"/><rect x="20" y="31" width="32" height="5" fill="#d97706"/><rect x="92" y="30" width="8" height="24" rx="3" fill="#15803d"/><rect x="85" y="36" width="8" height="5" rx="2" fill="#15803d"/><rect x="99" y="34" width="8" height="5" rx="2" fill="#15803d"/></svg>`;
    }
    if (mapId === 'jungle') {
      return `<svg viewBox="0 0 140 72"><rect width="140" height="72" fill="#38bdf8"/><rect y="46" width="140" height="26" fill="#4d9c37"/><rect x="48" y="54" width="44" height="18" fill="#06b6d4"/><rect x="24" y="30" width="7" height="24" fill="#713f12"/><circle cx="27" cy="25" r="14" fill="#16a34a"/><rect x="104" y="28" width="7" height="26" fill="#713f12"/><circle cx="107" cy="24" r="15" fill="#22c55e"/><polygon points="56,48 70,32 84,48" fill="#ca8a04"/></svg>`;
    }
    if (mapId === 'snow') {
      return `<svg viewBox="0 0 140 72"><rect width="140" height="72" fill="#60a5fa"/><rect y="46" width="140" height="26" fill="#f1f5f9"/><polygon points="28,16 14,50 42,50" fill="#065f46"/><polygon points="28,12 20,28 36,28" fill="#f8fafc"/><rect x="64" y="35" width="30" height="18" fill="#92400e"/><polygon points="60,36 79,22 98,36" fill="#f8fafc"/><rect x="74" y="40" width="9" height="8" fill="#fde047"/><rect x="108" y="36" width="16" height="16" fill="#7dd3fc" opacity="0.85"/></svg>`;
    }
    if (mapId === 'city') {
      return `<svg viewBox="0 0 140 72"><rect width="140" height="72" fill="#60a5fa"/><rect x="12" y="20" width="28" height="32" fill="#e11d48"/><rect x="52" y="14" width="32" height="38" fill="#0284c7"/><rect x="96" y="22" width="30" height="30" fill="#7c3aed"/><rect y="50" width="140" height="22" fill="#334155"/><rect x="18" y="57" width="16" height="4" fill="#f8fafc"/><rect x="62" y="57" width="16" height="4" fill="#facc15"/><rect x="106" y="57" width="16" height="4" fill="#f8fafc"/></svg>`;
    }
    if (mapId === 'lava') {
      return `<svg viewBox="0 0 140 72"><rect width="140" height="72" fill="#450a0a"/><circle cx="110" cy="22" r="11" fill="#fb923c"/><rect y="52" width="140" height="20" fill="#f97316"/><rect x="20" y="42" width="100" height="14" fill="#2d2438"/><rect x="34" y="22" width="12" height="28" fill="#4b385c"/><rect x="94" y="22" width="12" height="28" fill="#4b385c"/><polygon points="70,18 54,48 86,48" fill="#2e233b"/><circle cx="70" cy="36" r="5" fill="#f97316"/></svg>`;
    }
    return `<svg viewBox="0 0 140 72"><rect width="140" height="72" fill="#3b1d5e"/><text x="70" y="44" text-anchor="middle" fill="#fde047" font-size="22" font-weight="900">?</text></svg>`;
  }

  function addSkyDome(group, theme, clouds) {
    const skyGeo = new THREE.SphereGeometry(150, 14, 10);
    const pos = skyGeo.attributes.position;
    const colors = [];
    const colTop = new THREE.Color(theme.skyTop);
    const colMid = new THREE.Color(theme.skyMid);
    const colHoriz = new THREE.Color(theme.skyHoriz);
    const colLow = new THREE.Color(theme.skyLow);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const yNorm = pos.getY(i) / 150;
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

    const sun = new THREE.Mesh(
      new THREE.OctahedronGeometry(8.5, 1),
      new THREE.MeshBasicMaterial({ color: theme.sunColor, fog: false })
    );
    sun.position.set(-56, 28, -76);
    group.add(sun);

    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(13.5, 8, 6),
      new THREE.MeshBasicMaterial({ color: theme.haloColor, transparent: true, opacity: 0.28, fog: false })
    );
    halo.position.copy(sun.position);
    group.add(halo);

    const cloudMat = new THREE.MeshLambertMaterial({ color: theme.cloudColor, emissive: theme.cloudEmissive });
    const cloudGeo1 = new THREE.BoxGeometry(8.5, 2.1, 4.4);
    const cloudGeo2 = new THREE.BoxGeometry(5.0, 2.5, 3.5);
    for (let i = 0; i < 6; i++) {
      const cg = new THREE.Group();
      const b1 = new THREE.Mesh(cloudGeo1, cloudMat);
      const b2 = new THREE.Mesh(cloudGeo2, cloudMat);
      b2.position.set(1.4, 1.15, 0);
      cg.add(b1, b2);
      const angle = (i / 6) * Math.PI * 2;
      const dist = 54 + (i % 3) * 14;
      cg.position.set(Math.cos(angle) * dist, 20 + (i % 3) * 4, Math.sin(angle) * dist);
      cg.lookAt(0, cg.position.y, 0);
      cg.userData = { angle, dist, speed: 0.015 + (i % 3) * 0.006 };
      group.add(cg);
      clouds.push(cg);
    }
  }

  function addCenterBottle(group) {
    const bottlePivot = new THREE.Group();
    bottlePivot.position.set(0, 0.62, 0);
    group.add(bottlePivot);

    const glassMat = new THREE.MeshPhongMaterial({
      color: 0x16c462,
      emissive: 0x073b1d,
      specular: 0xd8ffe6,
      shininess: 100,
      transparent: true,
      opacity: 0.86
    });
    const neckGlowMat = new THREE.MeshBasicMaterial({ color: 0x86efac });
    const labelMat = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 1.75, 10), glassMat);
    body.rotation.x = Math.PI / 2;
    body.position.z = -0.35;
    bottlePivot.add(body);

    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.445, 0.445, 0.55, 10), labelMat);
    label.rotation.x = Math.PI / 2;
    label.position.z = -0.35;
    bottlePivot.add(label);

    const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 0.45, 10), glassMat);
    shoulder.rotation.x = Math.PI / 2;
    shoulder.position.z = 0.75;
    bottlePivot.add(shoulder);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.75, 10), glassMat);
    neck.rotation.x = Math.PI / 2;
    neck.position.z = 1.35;
    bottlePivot.add(neck);

    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.14, 10), neckGlowMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.z = 1.74;
    bottlePivot.add(lip);

    const pointerArrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.48, 4),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 })
    );
    pointerArrow.rotation.x = Math.PI / 2;
    pointerArrow.position.set(0, 0.12, 2.2);
    bottlePivot.add(pointerArrow);

    const bottleShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 3.2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
    );
    bottleShadow.rotation.x = -Math.PI / 2;
    bottleShadow.position.set(0, -0.32, 0.3);
    bottlePivot.add(bottleShadow);

    return { bottlePivot, pointerArrow };
  }

  function addPerimeterFence(group, postColor, railColor, postH = 2.0) {
    const postMat = new THREE.MeshLambertMaterial({ color: postColor });
    const railMat = new THREE.MeshLambertMaterial({ color: railColor });
    const fenceSegments = 24;
    const fenceRadius = 20.1;
    const postGeo = new THREE.BoxGeometry(0.45, postH, 0.45);
    const railLength = (2 * Math.PI * fenceRadius) / fenceSegments + 0.16;
    const railGeo = new THREE.BoxGeometry(railLength, 0.24, 0.16);

    for (let i = 0; i < fenceSegments; i++) {
      const a0 = (i / fenceSegments) * Math.PI * 2;
      const a1 = ((i + 1) / fenceSegments) * Math.PI * 2;
      const px = Math.cos(a0) * fenceRadius;
      const pz = Math.sin(a0) * fenceRadius;

      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, postH * 0.5, pz);
      post.lookAt(0, postH * 0.5, 0);
      group.add(post);

      const midA = (a0 + a1) * 0.5;
      const rx = Math.cos(midA) * fenceRadius;
      const rz = Math.sin(midA) * fenceRadius;

      const railTop = new THREE.Mesh(railGeo, railMat);
      railTop.position.set(rx, postH * 0.74, rz);
      railTop.lookAt(0, postH * 0.74, 0);
      group.add(railTop);

      const railBot = new THREE.Mesh(railGeo, railMat);
      railBot.position.set(rx, postH * 0.4, rz);
      railBot.lookAt(0, postH * 0.4, 0);
      group.add(railBot);
    }
  }

  function addBasePlatform(group, {
    baseColor, rimColor, floorColor, innerColor, ringColor,
    plinthDark, plinthTopColor, emissiveRim = 0x000000, includePlinth = true
  }) {
    const baseMat = new THREE.MeshLambertMaterial({ color: baseColor });
    const rimMat = new THREE.MeshLambertMaterial({ color: rimColor, emissive: emissiveRim });
    const floorMat = new THREE.MeshLambertMaterial({ color: floorColor });
    const innerMat = new THREE.MeshLambertMaterial({ color: innerColor });
    const ringMat = new THREE.MeshLambertMaterial({ color: ringColor });

    const dirtBase = new THREE.Mesh(new THREE.CylinderGeometry(22.2, 13.5, 5.4, 16), baseMat);
    dirtBase.position.y = -3.4;
    group.add(dirtBase);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(22.1, 22.2, 0.7, 22), rimMat);
    rim.position.y = -0.55;
    group.add(rim);

    const platform = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 0.6, 0.85, 28), floorMat);
    platform.position.y = -0.42;
    group.add(platform);

    const innerDisc = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 0.06, 24), innerMat);
    innerDisc.position.y = 0.01;
    group.add(innerDisc);

    const midRing = new THREE.Mesh(new THREE.RingGeometry(13.5, 14.0, 24), ringMat);
    midRing.rotation.x = -Math.PI / 2;
    midRing.position.y = 0.045;
    group.add(midRing);

    const outerRing = new THREE.Mesh(new THREE.RingGeometry(19.4, 20.3, 28), ringMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.045;
    group.add(outerRing);

    if (includePlinth) {
      const pDarkMat = new THREE.MeshLambertMaterial({ color: plinthDark });
      const pTopMat = new THREE.MeshLambertMaterial({ color: plinthTopColor });
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(PLINTH_RADIUS, PLINTH_RADIUS + 0.25, 0.24, 14), pDarkMat);
      plinth.position.y = 0.12;
      group.add(plinth);

      const plinthTop = new THREE.Mesh(new THREE.CylinderGeometry(PLINTH_RADIUS - 0.2, PLINTH_RADIUS - 0.2, 0.06, 14), pTopMat);
      plinthTop.position.y = 0.25;
      group.add(plinthTop);
    }
  }

  function populateOriginalObstacles(group, obstacles) {
    const stoneMainMat = new THREE.MeshLambertMaterial({ color: 0x7a7284 });
    const stoneLightMat = new THREE.MeshLambertMaterial({ color: 0x968ea0 });
    const stoneDarkMat = new THREE.MeshLambertMaterial({ color: 0x524c5c });
    const woodPostMat = new THREE.MeshLambertMaterial({ color: 0x6b3e1e });
    const crateMat = new THREE.MeshLambertMaterial({ color: 0xb06d38 });
    const crateTrimMat = new THREE.MeshLambertMaterial({ color: 0x73421c });
    const roofMat = new THREE.MeshLambertMaterial({ color: 0xc2410c });

    const pBaseGeo = new THREE.BoxGeometry(1.7, 0.45, 1.7);
    const pShaftGeo = new THREE.BoxGeometry(1.3, 3.2, 1.3);
    const pCapGeo = new THREE.BoxGeometry(1.7, 0.4, 1.7);
    [0.5, 2.05, 3.65, 5.2].forEach((a) => {
      const x = Math.cos(a) * 8.6;
      const z = Math.sin(a) * 8.6;
      const pg = new THREE.Group();
      const base = new THREE.Mesh(pBaseGeo, stoneDarkMat);
      base.position.y = 0.225;
      const shaft = new THREE.Mesh(pShaftGeo, stoneMainMat);
      shaft.position.y = 2.05;
      const cap = new THREE.Mesh(pCapGeo, stoneDarkMat);
      cap.position.y = 3.8;
      pg.add(base, shaft, cap);
      pg.position.set(x, 0, z);
      group.add(pg);
      obstacles.push({ x, z, radius: 1.05, h: 4.0, type: 'pillar' });
    });

    const bWallGeo = new THREE.BoxGeometry(3.2, 2.5, 2.6);
    const bTrimGeo = new THREE.BoxGeometry(3.35, 0.35, 2.75);
    const bRoofGeo = new THREE.BoxGeometry(3.6, 0.55, 3.0);
    const bDoorGeo = new THREE.BoxGeometry(1.0, 1.7, 0.15);
    [1.1, 3.2, 5.3].forEach((a) => {
      const x = Math.cos(a) * 14.3;
      const z = Math.sin(a) * 14.3;
      const bg = new THREE.Group();
      const wall = new THREE.Mesh(bWallGeo, stoneLightMat);
      wall.position.y = 1.25;
      const trim = new THREE.Mesh(bTrimGeo, woodPostMat);
      trim.position.y = 2.45;
      const roof = new THREE.Mesh(bRoofGeo, roofMat);
      roof.position.y = 2.85;
      const door = new THREE.Mesh(bDoorGeo, crateTrimMat);
      door.position.set(0, 0.85, 1.31);
      bg.add(wall, trim, roof, door);
      bg.position.set(x, 0, z);
      bg.rotation.y = -a + Math.PI / 2;
      group.add(bg);
      obstacles.push({ x, z, radius: 1.85, h: 3.1, type: 'building' });
    });

    const c1Geo = new THREE.BoxGeometry(1.4, 1.3, 1.4);
    const bandGeo = new THREE.BoxGeometry(1.46, 0.22, 1.46);
    const c2Geo = new THREE.BoxGeometry(1.05, 1.0, 1.05);
    [0.05, 1.55, 2.65, 4.15, 4.75, 5.85].forEach((a, idx) => {
      const x = Math.cos(a) * 12.2;
      const z = Math.sin(a) * 12.2;
      const cg = new THREE.Group();
      const c1 = new THREE.Mesh(c1Geo, crateMat);
      c1.position.y = 0.65;
      const band = new THREE.Mesh(bandGeo, crateTrimMat);
      band.position.y = 0.65;
      cg.add(c1, band);
      let h = 1.3;
      if (idx % 2 === 0) {
        const c2 = new THREE.Mesh(c2Geo, crateMat);
        c2.position.set(0.1, 1.8, -0.05);
        c2.rotation.y = 0.35;
        cg.add(c2);
        h = 2.3;
      }
      cg.position.set(x, 0, z);
      group.add(cg);
      obstacles.push({ x, z, radius: 0.95, h, type: 'crate' });
    });
  }

  function populateDesertObstacles(group, obstacles) {
    const sandStoneMat = new THREE.MeshLambertMaterial({ color: 0xd99b52 });
    const adobeMat = new THREE.MeshLambertMaterial({ color: 0xf4c78d });
    const roofWoodMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
    const cactusMat = new THREE.MeshLambertMaterial({ color: 0x15803d });
    const rockMat = new THREE.MeshLambertMaterial({ color: 0xa16207 });
    const doorMat = new THREE.MeshLambertMaterial({ color: 0x451a03 });
    const tarpMat = new THREE.MeshLambertMaterial({ color: 0x0284c7 });

    // Central Desert Convoy Hub (NO bottle)
    const hubGroup = new THREE.Group();
    const hubCrate = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 2.2), roofWoodMat);
    hubCrate.position.y = 0.75;
    const hubTop = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 1.4), sandStoneMat);
    hubTop.position.set(0.2, 2.0, -0.1);
    hubTop.rotation.y = 0.4;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 2.6), tarpMat);
    canopy.position.y = 2.65;
    hubGroup.add(hubCrate, hubTop, canopy);
    group.add(hubGroup);
    obstacles.push({ x: 0, z: 0, radius: 1.55, h: 2.75, type: 'crate' });

    const duneGeo = new THREE.CylinderGeometry(2.6, 4.2, 0.24, 10);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.4;
      const dune = new THREE.Mesh(duneGeo, sandStoneMat);
      dune.position.set(Math.cos(a) * 16.5, 0.08, Math.sin(a) * 16.5);
      group.add(dune);
    }

    const pBaseGeo = new THREE.BoxGeometry(1.65, 0.5, 1.65);
    const pShaftGeo = new THREE.CylinderGeometry(0.55, 0.78, 3.1, 4);
    const pTipGeo = new THREE.ConeGeometry(0.75, 0.7, 4);
    [0.5, 2.05, 3.65, 5.2].forEach((a) => {
      const x = Math.cos(a) * 8.6;
      const z = Math.sin(a) * 8.6;
      const pg = new THREE.Group();
      const base = new THREE.Mesh(pBaseGeo, rockMat);
      base.position.y = 0.25;
      const shaft = new THREE.Mesh(pShaftGeo, sandStoneMat);
      shaft.rotation.y = Math.PI / 4;
      shaft.position.y = 2.05;
      const tip = new THREE.Mesh(pTipGeo, adobeMat);
      tip.rotation.y = Math.PI / 4;
      tip.position.y = 3.9;
      pg.add(base, shaft, tip);
      pg.position.set(x, 0, z);
      group.add(pg);
      obstacles.push({ x, z, radius: 1.0, h: 4.2, type: 'pillar' });
    });

    const wallGeo = new THREE.BoxGeometry(3.1, 2.35, 2.6);
    const paraGeo = new THREE.BoxGeometry(3.3, 0.35, 2.8);
    const beamGeo = new THREE.BoxGeometry(3.6, 0.2, 0.25);
    const doorGeo = new THREE.BoxGeometry(0.95, 1.65, 0.16);
    [1.1, 3.2, 5.3].forEach((a) => {
      const x = Math.cos(a) * 14.2;
      const z = Math.sin(a) * 14.2;
      const bg = new THREE.Group();
      const wall = new THREE.Mesh(wallGeo, adobeMat);
      wall.position.y = 1.175;
      const parapet = new THREE.Mesh(paraGeo, sandStoneMat);
      parapet.position.y = 2.45;
      const beam1 = new THREE.Mesh(beamGeo, roofWoodMat);
      beam1.position.set(0, 2.25, -0.75);
      const beam2 = new THREE.Mesh(beamGeo, roofWoodMat);
      beam2.position.set(0, 2.25, 0.75);
      const door = new THREE.Mesh(doorGeo, doorMat);
      door.position.set(0, 0.825, 1.32);
      bg.add(wall, parapet, beam1, beam2, door);
      bg.position.set(x, 0, z);
      bg.rotation.y = -a + Math.PI / 2;
      group.add(bg);
      obstacles.push({ x, z, radius: 1.85, h: 2.65, type: 'building' });
    });

    const cTrunkGeo = new THREE.BoxGeometry(0.55, 2.5, 0.55);
    const cArmGeo = new THREE.BoxGeometry(0.75, 0.4, 0.4);
    const cTipGeo = new THREE.BoxGeometry(0.38, 0.75, 0.38);
    const boxGeo = new THREE.BoxGeometry(1.45, 1.3, 1.45);
    const topGeo = new THREE.BoxGeometry(1.2, 0.7, 1.2);
    [0.05, 1.55, 2.65, 4.15, 4.75, 5.85].forEach((a, idx) => {
      const x = Math.cos(a) * 12.1;
      const z = Math.sin(a) * 12.1;
      if (idx % 2 === 0) {
        const cg = new THREE.Group();
        const trunk = new THREE.Mesh(cTrunkGeo, cactusMat);
        trunk.position.y = 1.25;
        const armL = new THREE.Mesh(cArmGeo, cactusMat);
        armL.position.set(-0.5, 1.4, 0);
        const tipL = new THREE.Mesh(cTipGeo, cactusMat);
        tipL.position.set(-0.7, 1.8, 0);
        const armR = new THREE.Mesh(cArmGeo, cactusMat);
        armR.position.set(0.5, 1.15, 0);
        const tipR = new THREE.Mesh(cTipGeo, cactusMat);
        tipR.position.set(0.7, 1.55, 0);
        cg.add(trunk, armL, tipL, armR, tipR);
        cg.position.set(x, 0, z);
        cg.rotation.y = a;
        group.add(cg);
        obstacles.push({ x, z, radius: 0.85, h: 2.5, type: 'pillar' });
      } else {
        const box = new THREE.Mesh(boxGeo, sandStoneMat);
        box.position.set(x, 0.65, z);
        const top = new THREE.Mesh(topGeo, rockMat);
        top.position.set(x, 1.65, z);
        group.add(box, top);
        obstacles.push({ x, z, radius: 0.95, h: 2.0, type: 'crate' });
      }
    });
  }

  function populateJungleObstacles(group, obstacles) {
    const waterMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.72 });
    const bridgeMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x713f12 });
    const leafMat1 = new THREE.MeshLambertMaterial({ color: 0x16a34a });
    const leafMat2 = new THREE.MeshLambertMaterial({ color: 0x22c55e });
    const thatchMat = new THREE.MeshLambertMaterial({ color: 0xca8a04 });
    const stoneMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
    const runeMat = new THREE.MeshBasicMaterial({ color: 0x86efac });

    // Central Ancient Jungle Totem (NO bottle)
    const altar = new THREE.Group();
    const altarBase = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.9, 2.3), stoneMat);
    altarBase.position.y = 0.45;
    const altarPillar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.4, 1.3), stoneMat);
    altarPillar.position.y = 2.0;
    const altarGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), runeMat);
    altarGem.position.y = 3.7;
    altar.add(altarBase, altarPillar, altarGem);
    group.add(altar);
    obstacles.push({ x: 0, z: 0, radius: 1.5, h: 3.8, type: 'pillar' });

    const pondRing = new THREE.Mesh(new THREE.RingGeometry(4.4, 5.7, 24), waterMat);
    pondRing.rotation.x = -Math.PI / 2;
    pondRing.position.y = 0.05;
    group.add(pondRing);

    const bridgeGeo = new THREE.BoxGeometry(1.7, 0.14, 2.2);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const bridge = new THREE.Mesh(bridgeGeo, bridgeMat);
      bridge.position.set(Math.cos(a) * 5.05, 0.08, Math.sin(a) * 5.05);
      bridge.rotation.y = -a + Math.PI / 2;
      group.add(bridge);
    }

    const trunkGeo = new THREE.CylinderGeometry(0.42, 0.56, 3.2, 7);
    const crownGeo1 = new THREE.DodecahedronGeometry(1.55, 0);
    const crownGeo2 = new THREE.DodecahedronGeometry(1.15, 0);
    [0.5, 2.05, 3.65, 5.2].forEach((a) => {
      const x = Math.cos(a) * 8.8;
      const z = Math.sin(a) * 8.8;
      const tg = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.6;
      const crown1 = new THREE.Mesh(crownGeo1, leafMat1);
      crown1.position.y = 3.6;
      const crown2 = new THREE.Mesh(crownGeo2, leafMat2);
      crown2.position.set(0.5, 4.2, -0.3);
      tg.add(trunk, crown1, crown2);
      tg.position.set(x, 0, z);
      group.add(tg);
      obstacles.push({ x, z, radius: 0.95, h: 4.5, type: 'pillar' });
    });

    const hutWallGeo = new THREE.BoxGeometry(3.0, 2.2, 2.5);
    const hutRoofGeo = new THREE.ConeGeometry(2.5, 1.35, 4);
    [1.1, 3.2, 5.3].forEach((a) => {
      const x = Math.cos(a) * 14.3;
      const z = Math.sin(a) * 14.3;
      const bg = new THREE.Group();
      const wall = new THREE.Mesh(hutWallGeo, bridgeMat);
      wall.position.y = 1.1;
      const roof = new THREE.Mesh(hutRoofGeo, thatchMat);
      roof.position.y = 2.85;
      roof.rotation.y = Math.PI / 4;
      bg.add(wall, roof);
      bg.position.set(x, 0, z);
      bg.rotation.y = -a + Math.PI / 2;
      group.add(bg);
      obstacles.push({ x, z, radius: 1.75, h: 3.3, type: 'building' });
    });

    const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const mossGeo = new THREE.BoxGeometry(1.1, 0.35, 1.1);
    const bushGeo = new THREE.DodecahedronGeometry(0.75, 0);
    [0.05, 1.55, 2.65, 4.15, 4.75, 5.85].forEach((a, idx) => {
      const x = Math.cos(a) * 12.2;
      const z = Math.sin(a) * 12.2;
      const rg = new THREE.Group();
      const rock = new THREE.Mesh(rockGeo, stoneMat);
      rock.position.y = 0.8;
      const moss = new THREE.Mesh(mossGeo, leafMat2);
      moss.position.y = 1.45;
      rg.add(rock, moss);
      if (idx % 2 === 0) {
        const bush = new THREE.Mesh(bushGeo, leafMat1);
        bush.position.set(0.65, 0.55, 0.4);
        rg.add(bush);
      }
      rg.position.set(x, 0, z);
      group.add(rg);
      obstacles.push({ x, z, radius: 1.0, h: 1.75, type: 'crate' });
    });
  }

  function populateSnowObstacles(group, obstacles) {
    const pineMat = new THREE.MeshLambertMaterial({ color: 0x065f46 });
    const snowMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
    const cabinMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
    const winMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const iceMat = new THREE.MeshPhongMaterial({
      color: 0x7dd3fc,
      emissive: 0x0369a1,
      shininess: 85,
      transparent: true,
      opacity: 0.84
    });

    // Central Arctic Ice Spire (NO bottle)
    const spire = new THREE.Group();
    const sBase = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.1, 0.65, 8), snowMat);
    sBase.position.y = 0.325;
    const sCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), iceMat);
    sCrystal.position.y = 1.8;
    sCrystal.scale.set(0.9, 1.5, 0.9);
    spire.add(sBase, sCrystal);
    group.add(spire);
    obstacles.push({ x: 0, z: 0, radius: 1.45, h: 3.1, type: 'pillar' });

    const pTrunkGeo = new THREE.CylinderGeometry(0.32, 0.44, 1.4, 7);
    const pCone1Geo = new THREE.ConeGeometry(1.35, 1.7, 7);
    const pCone2Geo = new THREE.ConeGeometry(1.0, 1.45, 7);
    const pCapGeo = new THREE.ConeGeometry(0.68, 0.9, 7);
    [0.5, 2.05, 3.65, 5.2].forEach((a) => {
      const x = Math.cos(a) * 8.6;
      const z = Math.sin(a) * 8.6;
      const tg = new THREE.Group();
      const trunk = new THREE.Mesh(pTrunkGeo, trunkMat);
      trunk.position.y = 0.7;
      const c1 = new THREE.Mesh(pCone1Geo, pineMat);
      c1.position.y = 2.0;
      const c2 = new THREE.Mesh(pCone2Geo, pineMat);
      c2.position.y = 2.95;
      const cap = new THREE.Mesh(pCapGeo, snowMat);
      cap.position.y = 3.75;
      tg.add(trunk, c1, c2, cap);
      tg.position.set(x, 0, z);
      group.add(tg);
      obstacles.push({ x, z, radius: 0.95, h: 4.1, type: 'pillar' });
    });

    const cWallGeo = new THREE.BoxGeometry(3.1, 2.3, 2.5);
    const cRoofGeo = new THREE.ConeGeometry(2.55, 1.25, 4);
    const cWinGeo = new THREE.BoxGeometry(0.55, 0.55, 0.14);
    [1.1, 3.2, 5.3].forEach((a) => {
      const x = Math.cos(a) * 14.3;
      const z = Math.sin(a) * 14.3;
      const bg = new THREE.Group();
      const wall = new THREE.Mesh(cWallGeo, cabinMat);
      wall.position.y = 1.15;
      const roof = new THREE.Mesh(cRoofGeo, snowMat);
      roof.position.y = 2.9;
      roof.rotation.y = Math.PI / 4;
      const winL = new THREE.Mesh(cWinGeo, winMat);
      winL.position.set(-0.75, 1.35, 1.26);
      const winR = new THREE.Mesh(cWinGeo, winMat);
      winR.position.set(0.75, 1.35, 1.26);
      bg.add(wall, roof, winL, winR);
      bg.position.set(x, 0, z);
      bg.rotation.y = -a + Math.PI / 2;
      group.add(bg);
      obstacles.push({ x, z, radius: 1.8, h: 3.3, type: 'building' });
    });

    const iBlockGeo = new THREE.BoxGeometry(1.45, 1.35, 1.45);
    const iSpikeGeo = new THREE.OctahedronGeometry(0.7, 0);
    [0.05, 1.55, 2.65, 4.15, 4.75, 5.85].forEach((a, idx) => {
      const x = Math.cos(a) * 12.1;
      const z = Math.sin(a) * 12.1;
      const ig = new THREE.Group();
      const block = new THREE.Mesh(iBlockGeo, iceMat);
      block.position.y = 0.675;
      ig.add(block);
      let h = 1.35;
      if (idx % 2 === 0) {
        const spike = new THREE.Mesh(iSpikeGeo, iceMat);
        spike.position.y = 1.85;
        ig.add(spike);
        h = 2.25;
      }
      ig.position.set(x, 0, z);
      group.add(ig);
      obstacles.push({ x, z, radius: 0.95, h, type: 'crate' });
    });
  }

  function populateCityObstacles(group, obstacles) {
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const coneMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });
    const crateMat = new THREE.MeshLambertMaterial({ color: 0x2563eb });
    const shopColors = [0xe11d48, 0x0284c7, 0x7c3aed];
    const awningMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
    const winMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd });

    // Central City Roundabout Monument (NO bottle)
    const monument = new THREE.Group();
    const mBase = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.0, 0.85, 12), poleMat);
    mBase.position.y = 0.425;
    const mBlock = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.0, 1.3), crateMat);
    mBlock.position.y = 1.75;
    const mCrown = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), yellowLineMat);
    mCrown.position.y = 3.2;
    monument.add(mBase, mBlock, mCrown);
    group.add(monument);
    obstacles.push({ x: 0, z: 0, radius: 1.5, h: 3.4, type: 'pillar' });

    const stripeGeo = new THREE.BoxGeometry(0.55, 0.04, 1.8);
    for (let dir = 0; dir < 4; dir++) {
      const ang = (dir / 4) * Math.PI * 2;
      for (let s = -1; s <= 1; s++) {
        const stripe = new THREE.Mesh(stripeGeo, stripeMat);
        const r = 7.2;
        stripe.position.set(
          Math.cos(ang) * r - Math.sin(ang) * s * 0.95,
          0.04,
          Math.sin(ang) * r + Math.cos(ang) * s * 0.95
        );
        stripe.rotation.y = -ang + Math.PI / 2;
        group.add(stripe);
      }
    }
    const yellowRing = new THREE.Mesh(new THREE.RingGeometry(8.2, 8.45, 28), yellowLineMat);
    yellowRing.rotation.x = -Math.PI / 2;
    yellowRing.position.y = 0.045;
    group.add(yellowRing);

    const lBaseGeo = new THREE.BoxGeometry(1.3, 0.9, 1.3);
    const lPostGeo = new THREE.CylinderGeometry(0.24, 0.28, 3.1, 8);
    const lBulbGeo = new THREE.BoxGeometry(0.75, 0.5, 0.75);
    [0.5, 2.05, 3.65, 5.2].forEach((a) => {
      const x = Math.cos(a) * 8.7;
      const z = Math.sin(a) * 8.7;
      const pg = new THREE.Group();
      const base = new THREE.Mesh(lBaseGeo, poleMat);
      base.position.y = 0.45;
      const post = new THREE.Mesh(lPostGeo, poleMat);
      post.position.y = 2.0;
      const lamp = new THREE.Mesh(lBulbGeo, bulbMat);
      lamp.position.y = 3.65;
      pg.add(base, post, lamp);
      pg.position.set(x, 0, z);
      group.add(pg);
      obstacles.push({ x, z, radius: 0.92, h: 3.9, type: 'pillar' });
    });

    const sWallGeo = new THREE.BoxGeometry(3.2, 2.6, 2.5);
    const sRoofGeo = new THREE.BoxGeometry(3.4, 0.35, 2.7);
    const sAwnGeo = new THREE.BoxGeometry(3.1, 0.25, 0.75);
    const sWinGeo = new THREE.BoxGeometry(2.1, 0.85, 0.12);
    [1.1, 3.2, 5.3].forEach((a, idx) => {
      const x = Math.cos(a) * 14.3;
      const z = Math.sin(a) * 14.3;
      const bg = new THREE.Group();
      const wallMat = new THREE.MeshLambertMaterial({ color: shopColors[idx % shopColors.length] });
      const wall = new THREE.Mesh(sWallGeo, wallMat);
      wall.position.y = 1.3;
      const roof = new THREE.Mesh(sRoofGeo, poleMat);
      roof.position.y = 2.75;
      const awning = new THREE.Mesh(sAwnGeo, awningMat);
      awning.position.set(0, 1.85, 1.5);
      const win = new THREE.Mesh(sWinGeo, winMat);
      win.position.set(0, 1.15, 1.26);
      bg.add(wall, roof, awning, win);
      bg.position.set(x, 0, z);
      bg.rotation.y = -a + Math.PI / 2;
      group.add(bg);
      obstacles.push({ x, z, radius: 1.85, h: 2.95, type: 'building' });
    });

    const boxGeo = new THREE.BoxGeometry(1.4, 1.25, 1.4);
    const coneGeo = new THREE.ConeGeometry(0.36, 0.9, 8);
    [0.05, 1.55, 2.65, 4.15, 4.75, 5.85].forEach((a, idx) => {
      const x = Math.cos(a) * 12.1;
      const z = Math.sin(a) * 12.1;
      const cg = new THREE.Group();
      const box = new THREE.Mesh(boxGeo, crateMat);
      box.position.y = 0.625;
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(idx % 2 === 0 ? 0 : 0.95, idx % 2 === 0 ? 1.7 : 0.45, 0);
      cg.add(box, cone);
      cg.position.set(x, 0, z);
      group.add(cg);
      obstacles.push({ x, z, radius: 0.95, h: idx % 2 === 0 ? 2.1 : 1.25, type: 'crate' });
    });
  }

  function populateLavaObstacles(group, obstacles) {
    const obsidianMat = new THREE.MeshLambertMaterial({ color: 0x2e233b });
    const basaltMat = new THREE.MeshLambertMaterial({ color: 0x4b385c });
    const goldMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b, emissive: 0x451a03 });
    const magmaMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const crystalMat = new THREE.MeshBasicMaterial({ color: 0xfb7185 });

    // Central Molten Rune Monolith (NO bottle)
    const monolith = new THREE.Group();
    const mBase = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.1, 0.6, 8), obsidianMat);
    mBase.position.y = 0.3;
    const mCore = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.4, 1.25), basaltMat);
    mCore.position.y = 1.75;
    const mRing = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.4, 1.42), magmaMat);
    mRing.position.y = 1.8;
    const mTop = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), crystalMat);
    mTop.position.y = 3.55;
    monolith.add(mBase, mCore, mRing, mTop);
    group.add(monolith);
    obstacles.push({ x: 0, z: 0, radius: 1.5, h: 3.8, type: 'pillar' });

    const lavaMoat = new THREE.Mesh(new THREE.RingGeometry(20.6, 24.5, 28), magmaMat);
    lavaMoat.rotation.x = -Math.PI / 2;
    lavaMoat.position.y = -0.35;
    group.add(lavaMoat);

    const pBaseGeo = new THREE.BoxGeometry(1.7, 0.5, 1.7);
    const pShaftGeo = new THREE.BoxGeometry(1.25, 3.1, 1.25);
    const pRuneGeo = new THREE.BoxGeometry(1.32, 0.35, 1.32);
    const pCapGeo = new THREE.BoxGeometry(1.65, 0.4, 1.65);
    [0.5, 2.05, 3.65, 5.2].forEach((a) => {
      const x = Math.cos(a) * 8.6;
      const z = Math.sin(a) * 8.6;
      const pg = new THREE.Group();
      const base = new THREE.Mesh(pBaseGeo, obsidianMat);
      base.position.y = 0.25;
      const shaft = new THREE.Mesh(pShaftGeo, basaltMat);
      shaft.position.y = 2.05;
      const rune = new THREE.Mesh(pRuneGeo, magmaMat);
      rune.position.y = 2.1;
      const cap = new THREE.Mesh(pCapGeo, goldMat);
      cap.position.y = 3.8;
      pg.add(base, shaft, rune, cap);
      pg.position.set(x, 0, z);
      group.add(pg);
      obstacles.push({ x, z, radius: 1.05, h: 4.0, type: 'pillar' });
    });

    const bWallGeo = new THREE.BoxGeometry(3.1, 2.4, 2.5);
    const bTrimGeo = new THREE.BoxGeometry(3.3, 0.3, 2.7);
    const bRoofGeo = new THREE.ConeGeometry(2.3, 1.0, 4);
    const bCoreGeo = new THREE.BoxGeometry(0.8, 1.2, 0.16);
    [1.1, 3.2, 5.3].forEach((a) => {
      const x = Math.cos(a) * 14.3;
      const z = Math.sin(a) * 14.3;
      const bg = new THREE.Group();
      const wall = new THREE.Mesh(bWallGeo, obsidianMat);
      wall.position.y = 1.2;
      const trim = new THREE.Mesh(bTrimGeo, goldMat);
      trim.position.y = 2.45;
      const roof = new THREE.Mesh(bRoofGeo, basaltMat);
      roof.position.y = 3.1;
      roof.rotation.y = Math.PI / 4;
      const core = new THREE.Mesh(bCoreGeo, magmaMat);
      core.position.set(0, 1.0, 1.26);
      bg.add(wall, trim, roof, core);
      bg.position.set(x, 0, z);
      bg.rotation.y = -a + Math.PI / 2;
      group.add(bg);
      obstacles.push({ x, z, radius: 1.85, h: 3.1, type: 'building' });
    });

    const cBaseGeo = new THREE.BoxGeometry(1.4, 1.25, 1.4);
    const cGemGeo = new THREE.OctahedronGeometry(0.65, 0);
    [0.05, 1.55, 2.65, 4.15, 4.75, 5.85].forEach((a, idx) => {
      const x = Math.cos(a) * 12.1;
      const z = Math.sin(a) * 12.1;
      const cg = new THREE.Group();
      const base = new THREE.Mesh(cBaseGeo, obsidianMat);
      base.position.y = 0.625;
      const gem = new THREE.Mesh(cGemGeo, idx % 2 === 0 ? magmaMat : crystalMat);
      gem.position.y = 1.65;
      cg.add(base, gem);
      cg.position.set(x, 0, z);
      group.add(cg);
      obstacles.push({ x, z, radius: 0.95, h: 2.1, type: 'crate' });
    });
  }

  function disposeGroup(group) {
    const geos = new Set();
    const mats = new Set();
    group.traverse((obj) => {
      if (obj.geometry) geos.add(obj.geometry);
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
        else mats.add(obj.material);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }

  function createArena(scene, requestedMapId = 'original') {
    const mapId = resolveMapId(requestedMapId);
    const theme = MAP_THEMES[mapId] || MAP_THEMES.original;
    const mapMeta = getMapMeta(mapId);
    const isBottleMap = mapMeta.mode === 'SPIN_BOTTLE';

    const group = new THREE.Group();
    scene.add(group);

    const clouds = [];
    const obstacles = [];
    addSkyDome(group, theme, clouds);

    if (mapId === 'original') {
      addBasePlatform(group, {
        baseColor: 0x5c3d28, rimColor: 0x4f772d, floorColor: 0x7a7284,
        innerColor: 0x968ea0, ringColor: 0x524c5c, plinthDark: 0x524c5c,
        plinthTopColor: 0x968ea0, includePlinth: true
      });
      addPerimeterFence(group, 0x6b3e1e, 0x8f562b);
      populateOriginalObstacles(group, obstacles);
    } else if (mapId === 'desert') {
      addBasePlatform(group, {
        baseColor: 0x92400e, rimColor: 0xd97706, floorColor: 0xe9c46a,
        innerColor: 0xf3d58d, ringColor: 0xc28538, includePlinth: false
      });
      addPerimeterFence(group, 0x78350f, 0xb45309);
      populateDesertObstacles(group, obstacles);
    } else if (mapId === 'jungle') {
      addBasePlatform(group, {
        baseColor: 0x4a311e, rimColor: 0x15803d, floorColor: 0x4d9c37,
        innerColor: 0x65b84b, ringColor: 0x166534, includePlinth: false
      });
      addPerimeterFence(group, 0x713f12, 0x84cc16);
      populateJungleObstacles(group, obstacles);
    } else if (mapId === 'snow') {
      addBasePlatform(group, {
        baseColor: 0x475569, rimColor: 0x7dd3fc, floorColor: 0xf1f5f9,
        innerColor: 0xe0f2fe, ringColor: 0x93c5fd, includePlinth: false
      });
      addPerimeterFence(group, 0x78350f, 0xe2e8f0);
      populateSnowObstacles(group, obstacles);
    } else if (mapId === 'city') {
      addBasePlatform(group, {
        baseColor: 0x1e293b, rimColor: 0x94a3b8, floorColor: 0x334155,
        innerColor: 0x475569, ringColor: 0xe2e8f0, includePlinth: false
      });
      addPerimeterFence(group, 0x64748b, 0xfacc15, 1.75);
      populateCityObstacles(group, obstacles);
    } else if (mapId === 'lava') {
      addBasePlatform(group, {
        baseColor: 0x1f1124, rimColor: 0xf97316, floorColor: 0x2d2438,
        innerColor: 0x3f3152, ringColor: 0xea580c, emissiveRim: 0x7c2d12,
        includePlinth: false
      });
      addPerimeterFence(group, 0x2e1f3d, 0xf59e0b);
      populateLavaObstacles(group, obstacles);
    }

    let bottlePivot = null;
    let pointerArrow = null;
    if (isBottleMap) {
      const bottle = addCenterBottle(group);
      bottlePivot = bottle.bottlePivot;
      pointerArrow = bottle.pointerArrow;
    }

    return {
      mapId,
      mapMeta,
      isBottleMap,
      theme,
      group,
      bottlePivot,
      pointerArrow,
      clouds,
      obstacles,
      PLAYABLE_RADIUS,
      PLINTH_RADIUS: isBottleMap ? PLINTH_RADIUS : 0,
      update(dt, elapsed) {
        for (let i = 0; i < clouds.length; i++) {
          const c = clouds[i];
          c.userData.angle += c.userData.speed * dt;
          c.position.x = Math.cos(c.userData.angle) * c.userData.dist;
          c.position.z = Math.sin(c.userData.angle) * c.userData.dist;
          c.lookAt(0, c.position.y, 0);
        }
        if (pointerArrow) {
          pointerArrow.position.z = 2.15 + Math.sin(elapsed * 5.0) * 0.1;
        }
      },
      dispose() {
        scene.remove(group);
        disposeGroup(group);
      }
    };
  }

  function createLobbyStage(scene) {
    const group = new THREE.Group();
    scene.add(group);

    const clouds = [];
    addSkyDome(group, MAP_THEMES.original, clouds);

    const floorMat = new THREE.MeshLambertMaterial({ color: 0x1e1633 });
    const podiumMat = new THREE.MeshLambertMaterial({ color: 0x3b2c5c });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
    const neonRingMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const crateMat = new THREE.MeshLambertMaterial({ color: 0x8f562b });
    const darkCrateMat = new THREE.MeshLambertMaterial({ color: 0x5c3618 });

    const ground = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 0.5, 24), floorMat);
    ground.position.y = -0.25;
    group.add(ground);

    const turntable = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.45, 0.3, 24), podiumMat);
    turntable.position.y = 0.15;
    group.add(turntable);

    const goldRing = new THREE.Mesh(new THREE.TorusGeometry(2.18, 0.06, 6, 28), ringMat);
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 0.31;
    group.add(goldRing);

    const outerGlow = new THREE.Mesh(new THREE.RingGeometry(2.75, 2.9, 28), neonRingMat);
    outerGlow.rotation.x = -Math.PI / 2;
    outerGlow.position.y = 0.02;
    group.add(outerGlow);

    const propSpots = [
      { x: -3.8, z: -3.2, s: 1.2 },
      { x: -4.6, z: -2.0, s: 0.9 },
      { x: 4.1, z: -3.4, s: 1.35 }
    ];
    for (const sp of propSpots) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(sp.s, sp.s, sp.s), crateMat);
      box.position.set(sp.x, sp.s * 0.5, sp.z);
      box.rotation.y = sp.x * 0.3;
      group.add(box);
      const band = new THREE.Mesh(new THREE.BoxGeometry(sp.s + 0.05, 0.16, sp.s + 0.05), darkCrateMat);
      band.position.copy(box.position);
      band.rotation.copy(box.rotation);
      group.add(band);
    }

    const trophyPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.9, 10), podiumMat);
    trophyPedestal.position.set(-2.35, 0.45, -1.6);
    group.add(trophyPedestal);

    const bottleMesh = addCenterBottle(group).bottlePivot;
    bottleMesh.position.set(-2.35, 1.25, -1.6);
    bottleMesh.scale.set(0.45, 0.45, 0.45);

    return {
      group,
      bottleMesh,
      update(dt, elapsed) {
        for (let i = 0; i < clouds.length; i++) {
          const c = clouds[i];
          c.userData.angle += c.userData.speed * dt;
          c.position.x = Math.cos(c.userData.angle) * c.userData.dist;
          c.position.z = Math.sin(c.userData.angle) * c.userData.dist;
          c.lookAt(0, c.position.y, 0);
        }
        bottleMesh.rotation.y = elapsed * 1.1;
      },
      dispose() {
        scene.remove(group);
        disposeGroup(group);
      }
    };
  }

  window.ArenaBuilder = {
    MAP_CATALOG,
    MAP_THEMES,
    resolveMapId,
    getMapMeta,
    getMapSvgThumbnail,
    createArena,
    createLobbyStage,
    ARENA_RADIUS,
    PLAYABLE_RADIUS,
    PLINTH_RADIUS
  };
})();
