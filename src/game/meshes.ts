import * as THREE from 'three';
import { BuildingType, ItemKind, OreKind } from './types';

function mat(color: number, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity,
    roughness: 0.78,
    metalness: 0.08,
    flatShading: true,
  });
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  material: THREE.Material,
  castShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addCyl(
  parent: THREE.Object3D,
  rTop: number,
  rBot: number,
  h: number,
  segs: number,
  x: number,
  y: number,
  z: number,
  material: THREE.Material,
  castShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addOcta(
  parent: THREE.Object3D,
  rx: number,
  ry: number,
  rz: number,
  x: number,
  y: number,
  z: number,
  material: THREE.Material,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), material);
  mesh.scale.set(rx, ry, rz);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export interface BuildingMeshBundle {
  group: THREE.Group;
  drill?: THREE.Object3D;
  gear?: THREE.Object3D;
  recipeMat?: THREE.MeshStandardMaterial;
  fireMat?: THREE.MeshStandardMaterial;
  beacon?: THREE.Object3D;
  beaconMat?: THREE.MeshStandardMaterial;
  chevrons?: THREE.Object3D[];
}

export function createBuildingMesh(type: BuildingType): BuildingMeshBundle {
  const g = new THREE.Group();

  if (type === 'belt') {
    const bedMat = mat(0x334155);
    const railMat = mat(0x94a3b8);
    const capMat = mat(0xcbd5e1);
    const chevMat = mat(0xfbbf24, 0xf59e0b, 0.2);

    addBox(g, 0.66, 0.14, 1.0, 0, 0.07, 0, bedMat, false);
    addBox(g, 0.10, 0.18, 1.0, -0.37, 0.11, 0, railMat);
    addBox(g, 0.10, 0.18, 1.0, 0.37, 0.11, 0, railMat);
    addBox(g, 0.12, 0.03, 1.0, -0.37, 0.21, 0, capMat, false);
    addBox(g, 0.12, 0.03, 1.0, 0.37, 0.21, 0, capMat, false);

    const chevrons: THREE.Object3D[] = [];
    for (let i = 0; i < 2; i++) {
      const ch = new THREE.Group();
      const left = addBox(ch, 0.24, 0.025, 0.07, -0.11, 0.155, -0.04, chevMat, false);
      left.rotation.y = -0.44;
      const right = addBox(ch, 0.24, 0.025, 0.07, 0.11, 0.155, -0.04, chevMat, false);
      right.rotation.y = 0.44;
      g.add(ch);
      chevrons.push(ch);
    }
    return { group: g, chevrons };
  }

  if (type === 'extractor') {
    const baseMat = mat(0x475569);
    const legMat = mat(0x334155);
    const bodyMat = mat(0xf59e0b);
    const capMat = mat(0x64748b);
    const arrowMat = mat(0xfef08a, 0xfacc15, 0.25);

    addBox(g, 0.90, 0.08, 0.90, 0, 0.04, 0, baseMat);
    for (const sx of [-0.34, 0.34]) {
      for (const sz of [-0.34, 0.34]) {
        addBox(g, 0.12, 0.54, 0.12, sx, 0.34, sz, legMat);
      }
    }
    const hood = addCyl(g, 0.50, 0.58, 0.28, 4, 0, 0.66, 0, bodyMat);
    hood.rotation.y = Math.PI / 4;
    addCyl(g, 0.20, 0.25, 0.16, 8, 0, 0.87, 0, capMat);
    addBox(g, 0.40, 0.20, 0.22, 0, 0.21, 0.42, capMat);
    addBox(g, 0.26, 0.12, 0.14, 0, 0.22, 0.46, mat(0x0f172a), false);
    addBox(g, 0.14, 0.04, 0.24, 0, 0.82, 0.22, arrowMat, false);

    const drill = new THREE.Group();
    const steel = mat(0xcbd5e1);
    const blade = mat(0x94a3b8);
    addCyl(drill, 0.22, 0.03, 0.48, 6, 0, 0.28, 0, steel);
    addBox(drill, 0.36, 0.08, 0.10, 0, 0.36, 0, blade);
    addBox(drill, 0.10, 0.08, 0.36, 0, 0.36, 0, blade);
    g.add(drill);

    return { group: g, drill };
  }

  if (type === 'furnace') {
    const stoneDark = mat(0x57534e);
    const stoneMid = mat(0x78716c);
    const brickMat = mat(0xb45338);
    const recessMat = mat(0x1c1917);
    const chuteMat = mat(0x475569);
    const fireMat = mat(0xff7b00, 0xff5500, 0.7);

    addBox(g, 0.92, 0.12, 0.92, 0, 0.06, 0, stoneDark);
    addBox(g, 0.82, 0.50, 0.82, 0, 0.36, 0, brickMat);
    for (const sx of [-0.38, 0.38]) {
      for (const sz of [-0.38, 0.38]) {
        addBox(g, 0.14, 0.54, 0.14, sx, 0.36, sz, stoneMid);
      }
    }
    const hood = addCyl(g, 0.34, 0.60, 0.30, 4, 0, 0.75, 0, stoneMid);
    hood.rotation.y = Math.PI / 4;
    addBox(g, 0.28, 0.48, 0.28, -0.08, 1.09, -0.08, stoneDark);
    addBox(g, 0.34, 0.07, 0.34, -0.08, 1.34, -0.08, mat(0x44403c));

    // Fireboxes on left & right sides
    addBox(g, 0.06, 0.26, 0.34, 0.41, 0.28, 0, recessMat, false);
    addBox(g, 0.06, 0.26, 0.34, -0.41, 0.28, 0, recessMat, false);
    addBox(g, 0.05, 0.18, 0.24, 0.43, 0.26, 0, fireMat, false);
    addBox(g, 0.05, 0.18, 0.24, -0.43, 0.26, 0, fireMat, false);

    // Output (+Z) & Input (-Z) chutes
    addBox(g, 0.38, 0.20, 0.18, 0, 0.20, 0.44, chuteMat);
    addBox(g, 0.20, 0.08, 0.08, 0, 0.24, 0.46, fireMat, false);
    addBox(g, 0.38, 0.20, 0.18, 0, 0.20, -0.44, mat(0x64748b));

    return { group: g, fireMat };
  }

  if (type === 'workshop') {
    const baseMat = mat(0x475569);
    const wallMat = mat(0x0284c7);
    const trimMat = mat(0xe2e8f0);
    const roofMat = mat(0x334155);
    const winMat = mat(0xbae6fd, 0x38bdf8, 0.35);

    addBox(g, 0.92, 0.12, 0.92, 0, 0.06, 0, baseMat);
    addBox(g, 0.82, 0.52, 0.82, 0, 0.38, 0, wallMat);
    addBox(g, 0.86, 0.08, 0.86, 0, 0.60, 0, trimMat);
    addBox(g, 0.84, 0.22, 0.42, 0, 0.74, -0.18, roofMat);
    addBox(g, 0.04, 0.18, 0.22, 0.42, 0.40, 0.12, winMat, false);
    addBox(g, 0.04, 0.18, 0.22, -0.42, 0.40, 0.12, winMat, false);
    addBox(g, 0.38, 0.20, 0.18, 0, 0.20, 0.44, roofMat);
    addBox(g, 0.38, 0.20, 0.18, 0, 0.20, -0.44, mat(0x64748b));

    const recipeMat = mat(0x38bdf8, 0x38bdf8, 0.45);
    addBox(g, 0.64, 0.06, 0.14, 0, 0.86, -0.18, recipeMat, false);

    const gear = new THREE.Group();
    gear.position.set(0, 0.70, 0.22);
    const gearMat = mat(0xfacc15, 0xeab308, 0.15);
    addCyl(gear, 0.16, 0.16, 0.08, 8, 0, 0, 0, gearMat);
    addBox(gear, 0.42, 0.07, 0.09, 0, 0, 0, gearMat);
    addBox(gear, 0.09, 0.07, 0.42, 0, 0, 0, gearMat);
    addCyl(gear, 0.06, 0.06, 0.10, 6, 0, 0.02, 0, baseMat);
    g.add(gear);

    return { group: g, gear, recipeMat };
  }

  if (type === 'splitter') {
    const baseMat = mat(0x475569);
    const bodyMat = mat(0x6366f1);
    const topMat = mat(0x818cf8);
    const outMat = mat(0xfbbf24);

    addBox(g, 0.90, 0.10, 0.90, 0, 0.05, 0, baseMat);
    addBox(g, 0.72, 0.32, 0.72, 0, 0.24, 0, bodyMat);
    const cap = addCyl(g, 0.38, 0.50, 0.14, 4, 0, 0.47, 0, topMat);
    cap.rotation.y = Math.PI / 4;
    addBox(g, 0.30, 0.14, 0.16, 0, 0.16, 0.42, outMat);
    addBox(g, 0.16, 0.14, 0.30, 0.42, 0.16, 0, outMat);
    addBox(g, 0.16, 0.14, 0.30, -0.42, 0.16, 0, outMat);
    addBox(g, 0.32, 0.14, 0.16, 0, 0.16, -0.42, mat(0x334155));

    return { group: g };
  }

  // Storage hub
  const baseMat = mat(0x334155);
  const bodyMat = mat(0x10b981);
  const roofMat = mat(0x047857);
  const portMat = mat(0x0f172a);
  const beaconMat = mat(0x34d399, 0x10b981, 0.6);

  addBox(g, 0.94, 0.12, 0.94, 0, 0.06, 0, baseMat);
  addBox(g, 0.84, 0.50, 0.84, 0, 0.36, 0, bodyMat);
  const roof = addCyl(g, 0.36, 0.64, 0.26, 4, 0, 0.73, 0, roofMat);
  roof.rotation.y = Math.PI / 4;
  addBox(g, 0.32, 0.20, 0.10, 0, 0.20, 0.43, portMat, false);
  addBox(g, 0.32, 0.20, 0.10, 0, 0.20, -0.43, portMat, false);
  addBox(g, 0.10, 0.20, 0.32, 0.43, 0.20, 0, portMat, false);
  addBox(g, 0.10, 0.20, 0.32, -0.43, 0.20, 0, portMat, false);
  addCyl(g, 0.07, 0.07, 0.24, 6, 0, 0.96, 0, mat(0xe2e8f0));

  const beacon = addOcta(g, 0.14, 0.14, 0.14, 0, 1.14, 0, beaconMat);
  return { group: g, beacon, beaconMat };
}

export function createTreeMesh(): THREE.Group {
  const g = new THREE.Group();
  addCyl(g, 0.07, 0.10, 0.40, 6, 0, 0.20, 0, mat(0x78492a));
  addCyl(g, 0.02, 0.35, 0.48, 6, 0, 0.56, 0, mat(0x2e7d32));
  addCyl(g, 0.01, 0.26, 0.40, 6, 0, 0.84, 0, mat(0x388e3c));
  return g;
}

export function createRockMesh(): THREE.Group {
  const g = new THREE.Group();
  addOcta(g, 0.28, 0.18, 0.24, 0, 0.12, 0, mat(0x78716c));
  addOcta(g, 0.15, 0.11, 0.15, 0.16, 0.08, 0.10, mat(0xa8a29e));
  return g;
}

export function createOreDepositMesh(ore: OreKind): THREE.Group {
  const g = new THREE.Group();
  if (ore === 'iron_ore') {
    addOcta(g, 0.18, 0.14, 0.16, -0.18, 0.09, -0.12, mat(0x64748b));
    addOcta(g, 0.20, 0.18, 0.18, 0.18, 0.11, 0.14, mat(0x94a3b8));
    addOcta(g, 0.14, 0.12, 0.14, 0.05, 0.07, -0.22, mat(0x475569));
  } else if (ore === 'copper_ore') {
    addOcta(g, 0.19, 0.16, 0.17, -0.16, 0.10, 0.14, mat(0xc2410c));
    addOcta(g, 0.18, 0.18, 0.18, 0.18, 0.12, -0.10, mat(0xf97316));
    addOcta(g, 0.13, 0.11, 0.13, -0.08, 0.07, -0.22, mat(0x9a3412));
  } else {
    addOcta(g, 0.22, 0.16, 0.20, -0.14, 0.10, -0.10, mat(0xa8a29e));
    addOcta(g, 0.18, 0.14, 0.18, 0.18, 0.09, 0.14, mat(0xd6d3d1));
    addOcta(g, 0.14, 0.11, 0.14, 0.08, 0.07, -0.22, mat(0x78716c));
  }
  return g;
}

export function createItemPrototype(kind: ItemKind): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'iron_ore') {
    addOcta(g, 0.14, 0.11, 0.14, 0, 0.10, 0, mat(0x64748b));
    addOcta(g, 0.08, 0.08, 0.08, 0.06, 0.09, 0.04, mat(0x94a3b8));
  } else if (kind === 'copper_ore') {
    addOcta(g, 0.14, 0.11, 0.14, 0, 0.10, 0, mat(0xc2410c));
    addOcta(g, 0.08, 0.08, 0.08, -0.05, 0.09, 0.04, mat(0xfb923c));
  } else if (kind === 'stone') {
    addOcta(g, 0.15, 0.11, 0.14, 0, 0.10, 0, mat(0xa8a29e));
  } else if (kind === 'sand_raw') {
    addCyl(g, 0.03, 0.17, 0.13, 6, 0, 0.07, 0, mat(0xe6c98a));
    addOcta(g, 0.09, 0.06, 0.09, 0.08, 0.05, 0.05, mat(0xd4b16a));
  } else if (kind === 'iron_ingot') {
    addBox(g, 0.24, 0.10, 0.14, 0, 0.07, 0, mat(0xe2e8f0));
  } else if (kind === 'copper_ingot') {
    addBox(g, 0.24, 0.10, 0.14, 0, 0.07, 0, mat(0xf97316));
  } else if (kind === 'stone_brick') {
    addBox(g, 0.24, 0.11, 0.15, 0, 0.07, 0, mat(0xd6d3d1));
  } else if (kind === 'iron_gear') {
    const gm = mat(0x38bdf8);
    addCyl(g, 0.11, 0.11, 0.06, 8, 0, 0.06, 0, gm);
    addBox(g, 0.28, 0.05, 0.06, 0, 0.06, 0, gm);
    addBox(g, 0.06, 0.05, 0.28, 0, 0.06, 0, gm);
  } else if (kind === 'copper_coil') {
    addCyl(g, 0.11, 0.11, 0.14, 8, 0, 0.09, 0, mat(0xfacc15));
    addCyl(g, 0.05, 0.05, 0.17, 6, 0, 0.09, 0, mat(0x475569));
  } else if (kind === 'concrete') {
    addBox(g, 0.25, 0.15, 0.22, 0, 0.09, 0, mat(0x94a3b8));
    addBox(g, 0.27, 0.04, 0.24, 0, 0.16, 0, mat(0xcbd5e1));
    addBox(g, 0.26, 0.03, 0.05, 0, 0.09, 0, mat(0x475569), false);
  }
  return g;
}
