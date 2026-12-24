import * as THREE from 'three';
import {
  BuildingMeshBundle,
  createBuildingMesh,
  createItemPrototype,
  createOreDepositMesh,
  createRockMesh,
  createTreeMesh,
} from './meshes';
import { BuildingType, DX, DZ, HALF, ItemKind, ToolType, WORKSHOP_RECIPES } from './types';
import { WorldState } from './world';

export class FactoryRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  public targetX = -0.2;
  public targetZ = -0.2;
  public yaw = Math.PI * 0.25;
  public pitch = 0.76;
  public dist = 19.0;
  public topView = false;

  private readonly world: WorldState;
  private readonly terrainGroup = new THREE.Group();
  private readonly decorGroup = new THREE.Group();
  private readonly buildingGroup = new THREE.Group();
  private readonly itemGroup = new THREE.Group();
  private readonly particleGroup = new THREE.Group();
  private readonly ghostGroup = new THREE.Group();

  private readonly buildingBundles = new Map<number, BuildingMeshBundle>();
  private readonly itemPrototypes: Record<ItemKind, THREE.Group>;
  private readonly ghostMeshes: Record<BuildingType, THREE.Group>;
  private readonly landGhostMesh: THREE.Mesh;
  private readonly landGhostMat: THREE.MeshStandardMaterial;

  private readonly activeItemPool: Array<{ kind: ItemKind; obj: THREE.Group }> = [];
  private readonly particlePool: THREE.Mesh[] = [];
  private readonly particleGeo = new THREE.BoxGeometry(1, 1, 1);

  private readonly cursorFrame: THREE.Group;
  private readonly cursorArrow: THREE.Mesh;
  private readonly cursorFrameMat: THREE.MeshBasicMaterial;
  private readonly cursorArrowMat: THREE.MeshBasicMaterial;
  private readonly oceanRimMeshes: THREE.Mesh[] = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(canvas: HTMLCanvasElement, world: WorldState) {
    this.world = world;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x3a92cc);
    this.scene.fog = new THREE.Fog(0x3a92cc, 38, 82);

    this.camera = new THREE.PerspectiveCamera(44, 1, 0.3, 150);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x6b5848, 0.92);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7e6, 1.45);
    sun.position.set(18, 28, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 72;
    const d = 18;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0x93c5fd, 0.35);
    fill.position.set(-14, 10, -12);
    this.scene.add(fill);

    const oceanGeo = new THREE.PlaneGeometry(180, 180);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x2679b3,
      roughness: 0.45,
      metalness: 0.05,
    });
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.58;
    ocean.receiveShadow = true;
    this.scene.add(ocean);

    this.scene.add(
      this.terrainGroup,
      this.decorGroup,
      this.buildingGroup,
      this.itemGroup,
      this.particleGroup,
      this.ghostGroup,
    );

    const itemKinds: ItemKind[] = [
      'iron_ore',
      'copper_ore',
      'stone',
      'sand_raw',
      'iron_ingot',
      'copper_ingot',
      'stone_brick',
      'iron_gear',
      'copper_coil',
      'concrete',
    ];
    this.itemPrototypes = {} as Record<ItemKind, THREE.Group>;
    for (const k of itemKinds) {
      this.itemPrototypes[k] = createItemPrototype(k);
    }

    const bTypes: BuildingType[] = ['belt', 'extractor', 'furnace', 'workshop', 'splitter', 'storage'];
    this.ghostMeshes = {} as Record<BuildingType, THREE.Group>;
    for (const bt of bTypes) {
      const b = createBuildingMesh(bt).group;
      b.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = false;
          m.receiveShadow = false;
          const orig = m.material as THREE.MeshStandardMaterial;
          const clone = orig.clone();
          clone.transparent = true;
          clone.opacity = 0.52;
          clone.depthWrite = false;
          m.material = clone;
        }
      });
      b.visible = false;
      this.ghostGroup.add(b);
      this.ghostMeshes[bt] = b;
    }

    // Translucent 3D land reclamation ghost block
    this.landGhostMat = new THREE.MeshStandardMaterial({
      color: 0xe6c98a,
      transparent: true,
      opacity: 0.65,
      roughness: 0.85,
      flatShading: true,
    });
    this.landGhostMesh = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.62, 0.98), this.landGhostMat);
    this.landGhostMesh.visible = false;
    this.ghostGroup.add(this.landGhostMesh);

    // Tile cursor frame + directional arrow
    this.cursorFrame = new THREE.Group();
    this.cursorFrameMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.8,
    });
    const barGeoX = new THREE.BoxGeometry(0.96, 0.03, 0.06);
    const barGeoZ = new THREE.BoxGeometry(0.06, 0.03, 0.96);
    const b1 = new THREE.Mesh(barGeoX, this.cursorFrameMat);
    b1.position.set(0, 0.025, 0.45);
    const b2 = new THREE.Mesh(barGeoX, this.cursorFrameMat);
    b2.position.set(0, 0.025, -0.45);
    const b3 = new THREE.Mesh(barGeoZ, this.cursorFrameMat);
    b3.position.set(0.45, 0.025, 0);
    const b4 = new THREE.Mesh(barGeoZ, this.cursorFrameMat);
    b4.position.set(-0.45, 0.025, 0);
    this.cursorFrame.add(b1, b2, b3, b4);

    this.cursorArrowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.36);
    arrowShape.lineTo(-0.20, 0.10);
    arrowShape.lineTo(-0.07, 0.10);
    arrowShape.lineTo(-0.07, -0.30);
    arrowShape.lineTo(0.07, -0.30);
    arrowShape.lineTo(0.07, 0.10);
    arrowShape.lineTo(0.20, 0.10);
    arrowShape.closePath();
    this.cursorArrow = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), this.cursorArrowMat);
    this.cursorArrow.rotation.x = Math.PI / 2;
    this.cursorArrow.position.y = 0.04;
    this.cursorFrame.add(this.cursorArrow);
    this.cursorFrame.visible = false;
    this.ghostGroup.add(this.cursorFrame);

    this.buildStaticIsland();
    this.resize();
  }

  public resize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private buildStaticIsland(): void {
    this.terrainGroup.clear();
    this.oceanRimMeshes.length = 0;

    const grassA = new THREE.MeshStandardMaterial({ color: 0x6dbd54, roughness: 0.9, flatShading: true });
    const grassB = new THREE.MeshStandardMaterial({ color: 0x62b04b, roughness: 0.9, flatShading: true });
    const sandA = new THREE.MeshStandardMaterial({ color: 0xe6c98a, roughness: 0.92, flatShading: true });
    const sandB = new THREE.MeshStandardMaterial({ color: 0xdcc080, roughness: 0.92, flatShading: true });
    const ironGround = new THREE.MeshStandardMaterial({ color: 0x607368, roughness: 0.88, flatShading: true });
    const copperGround = new THREE.MeshStandardMaterial({ color: 0x7d6b56, roughness: 0.88, flatShading: true });
    const stoneGround = new THREE.MeshStandardMaterial({ color: 0x7a7874, roughness: 0.9, flatShading: true });
    const foamMat = new THREE.MeshBasicMaterial({ color: 0x67d5e8, transparent: true, opacity: 0.42 });

    const tileGeo = new THREE.BoxGeometry(1.0, 0.62, 1.0);
    const foamGeo = new THREE.PlaneGeometry(1.55, 1.55);
    const gridPoints: number[] = [];

    for (const t of this.world.tiles) {
      if (!t.land) continue;
      const [wx, wz] = this.world.tileToWorld(t.x, t.z);
      const even = (t.x + t.z) % 2 === 0;

      let topMat = even ? grassA : grassB;
      if (t.biome === 'sand') topMat = even ? sandA : sandB;
      if (t.ore === 'iron_ore') topMat = ironGround;
      else if (t.ore === 'copper_ore') topMat = copperGround;
      else if (t.ore === 'stone') topMat = stoneGround;

      const block = new THREE.Mesh(tileGeo, topMat);
      block.position.set(wx, -0.31, wz);
      block.receiveShadow = true;
      this.terrainGroup.add(block);

      // Show turquoise shallow water foam around any tile bordering ocean
      let bordersWater = false;
      for (let d = 0; d < 4; d++) {
        const nb = this.world.getTile(t.x + DX[d], t.z + DZ[d]);
        if (!nb || !nb.land) {
          bordersWater = true;
          break;
        }
      }
      if (bordersWater) {
        const foam = new THREE.Mesh(foamGeo, foamMat);
        foam.rotation.x = -Math.PI / 2;
        foam.position.set(wx, -0.55, wz);
        this.terrainGroup.add(foam);
        this.oceanRimMeshes.push(foam);
      }

      const x0 = wx - 0.5, x1 = wx + 0.5, z0 = wz - 0.5, z1 = wz + 0.5, y = 0.005;
      gridPoints.push(
        x0, y, z0, x1, y, z0,
        x1, y, z0, x1, y, z1,
        x1, y, z1, x0, y, z1,
        x0, y, z1, x0, y, z0,
      );
    }

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPoints, 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x1e3f1a,
      transparent: true,
      opacity: 0.26,
    });
    this.terrainGroup.add(new THREE.LineSegments(lineGeo, lineMat));
    this.world.dirtyTerrain = false;
  }

  public syncStaticEntities(): void {
    this.decorGroup.clear();
    this.buildingGroup.clear();
    this.buildingBundles.clear();

    for (let i = 0; i < this.world.tiles.length; i++) {
      const t = this.world.tiles[i];
      if (!t.land) continue;
      const [wx, wz] = this.world.tileToWorld(t.x, t.z);

      if (t.ore && !t.building) {
        const oreMesh = createOreDepositMesh(t.ore);
        oreMesh.position.set(wx, 0, wz);
        this.decorGroup.add(oreMesh);
      }
      if (t.tree) {
        const tree = createTreeMesh();
        tree.position.set(wx, 0, wz);
        tree.rotation.y = t.x * 1.7 + t.z * 2.3;
        this.decorGroup.add(tree);
      }
      if (t.rock) {
        const rock = createRockMesh();
        rock.position.set(wx, 0, wz);
        rock.rotation.y = t.x * 2.1 + t.z;
        this.decorGroup.add(rock);
      }
      if (t.building) {
        const bundle = createBuildingMesh(t.building.type);
        bundle.group.position.set(wx, 0, wz);
        bundle.group.rotation.y = (t.building.dir * Math.PI) / 2;
        if (t.building.type === 'workshop' && bundle.recipeMat) {
          const col = WORKSHOP_RECIPES[t.building.recipe].indicatorColor;
          bundle.recipeMat.color.setHex(col);
          bundle.recipeMat.emissive.setHex(col);
        }
        this.buildingGroup.add(bundle.group);
        this.buildingBundles.set(i, bundle);
      }
    }

    this.world.dirtyBuildings = false;
  }

  public updateCamera(): void {
    const targetPitch = this.topView ? 1.38 : 0.76;
    this.pitch += (targetPitch - this.pitch) * 0.16;

    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const ex = this.targetX + Math.sin(this.yaw) * cp * this.dist;
    const ey = sp * this.dist;
    const ez = this.targetZ + Math.cos(this.yaw) * cp * this.dist;

    this.camera.position.set(ex, ey, ez);
    this.camera.lookAt(this.targetX, 0, this.targetZ);
  }

  public pan(dxPx: number, dyPx: number): void {
    const scale = this.dist * 0.0017;
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);
    this.targetX += (-dxPx * cy - dyPx * sy) * scale;
    this.targetZ += (dxPx * sy - dyPx * cy) * scale;
    this.targetX = Math.max(-HALF, Math.min(HALF, this.targetX));
    this.targetZ = Math.max(-HALF, Math.min(HALF, this.targetZ));
  }

  public pickGroundTile(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((clientY - rect.top) / rect.height) * 2,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;
    return this.world.worldToTile(hit.x, hit.z);
  }

  public updateHoverGhost(
    tile: { x: number; z: number } | null,
    tool: ToolType,
    dir: number,
    showGhostMesh: boolean,
  ): void {
    for (const k of Object.keys(this.ghostMeshes) as BuildingType[]) {
      this.ghostMeshes[k].visible = false;
    }
    this.landGhostMesh.visible = false;

    if (!tile) {
      this.cursorFrame.visible = false;
      return;
    }

    const t = this.world.getTile(tile.x, tile.z);
    if (!t) {
      this.cursorFrame.visible = false;
      return;
    }

    const [wx, wz] = this.world.tileToWorld(tile.x, tile.z);

    // Land reclamation tools (Sand / Grass)
    if (tool === 'place_sand' || tool === 'place_grass') {
      const kind = tool === 'place_sand' ? 'sand' : 'grass';
      const check = this.world.canPlaceLand(tile.x, tile.z, kind);
      this.cursorFrame.visible = true;
      this.cursorFrame.position.set(wx, 0, wz);
      this.cursorFrame.rotation.y = 0;
      this.cursorFrameMat.color.setHex(check.ok ? (kind === 'sand' ? 0xfbbf24 : 0x4ade80) : 0xf87171);
      this.cursorArrow.visible = false;

      if (showGhostMesh) {
        this.landGhostMesh.visible = true;
        this.landGhostMesh.position.set(wx, -0.3, wz);
        this.landGhostMat.color.setHex(
          check.ok ? (kind === 'sand' ? 0xe6c98a : 0x6dbd54) : 0xef4444,
        );
      }
      return;
    }

    const isDel = tool === 'delete';
    const invalid =
      !t.land || (tool === 'extractor' && !t.ore && t.biome !== 'sand');

    this.cursorFrame.visible = true;
    this.cursorFrame.position.set(wx, 0, wz);
    this.cursorFrame.rotation.y = (dir * Math.PI) / 2;
    this.cursorFrameMat.color.setHex(isDel || invalid ? 0xf87171 : 0x38bdf8);
    this.cursorArrow.visible = !isDel && t.land;
    this.cursorArrowMat.color.setHex(invalid ? 0xf87171 : 0xfef08a);

    if (showGhostMesh && !isDel && t.land && !t.building) {
      const ghost = this.ghostMeshes[tool];
      ghost.visible = true;
      ghost.position.set(wx, 0, wz);
      ghost.rotation.y = (dir * Math.PI) / 2;
      ghost.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
          m.emissive.setHex(invalid ? 0xff4444 : 0x0c4a6e);
          m.emissiveIntensity = invalid ? 0.55 : 0.22;
        }
      });
    }
  }

  public render(time: number): void {
    if (this.world.dirtyTerrain) {
      this.buildStaticIsland();
    }
    if (this.world.dirtyBuildings) {
      this.syncStaticEntities();
    }

    this.updateCamera();

    const foamScale = 1 + Math.sin(time * 2.1) * 0.05;
    for (let i = 0; i < this.oceanRimMeshes.length; i++) {
      this.oceanRimMeshes[i].scale.set(foamScale, foamScale, 1);
    }

    const beltPhase = (this.world.simTime * 1.25 * this.world.getBeltSpeedMultiplier()) % 0.5;
    let usedItems = 0;

    for (const [tileIdx, bundle] of this.buildingBundles) {
      const t = this.world.tiles[tileIdx];
      const b = t.building;
      if (!b) continue;

      if (b.type === 'belt') {
        if (bundle.chevrons) {
          for (let c = 0; c < 2; c++) {
            const localZ = -0.35 + ((beltPhase + c * 0.5) % 1.0) * 0.72;
            bundle.chevrons[c].position.z = localZ;
          }
        }
        if (b.item) {
          const [wx, wz] = this.world.tileToWorld(t.x, t.z);
          const p = b.item.progress;
          const fd = b.item.fromDir;
          const sx = DX[fd] * 0.5;
          const sz = DZ[fd] * 0.5;
          const ex = DX[b.dir] * 0.5;
          const ez = DZ[b.dir] * 0.5;
          const u = 1 - p;
          const ix = wx + u * u * sx + p * p * ex;
          const iz = wz + u * u * sz + p * p * ez;

          let slot = this.activeItemPool[usedItems];
          if (!slot || slot.kind !== b.item.kind) {
            if (slot) this.itemGroup.remove(slot.obj);
            const clone = this.itemPrototypes[b.item.kind].clone();
            this.itemGroup.add(clone);
            slot = { kind: b.item.kind, obj: clone };
            this.activeItemPool[usedItems] = slot;
          }
          slot.obj.visible = true;
          slot.obj.position.set(ix, 0.16, iz);
          slot.obj.rotation.y = (b.dir * Math.PI) / 2;
          usedItems++;
        }
      } else if (b.type === 'extractor' && bundle.drill) {
        bundle.drill.rotation.y = this.world.simTime * 4.5 * this.world.getDrillSpeedMultiplier();
      } else if (b.type === 'furnace' && bundle.fireMat) {
        bundle.fireMat.emissiveIntensity = b.processing
          ? 0.9 + Math.sin(time * 12) * 0.35
          : 0.25;
      } else if (b.type === 'workshop' && bundle.gear) {
        if (b.processing) bundle.gear.rotation.y = this.world.simTime * 5.0 * this.world.getMachineSpeedMultiplier();
      } else if (b.type === 'storage' && bundle.beacon && bundle.beaconMat) {
        bundle.beacon.rotation.y = time * 1.6;
        bundle.beaconMat.emissiveIntensity = 0.35 + b.pulse * 1.2;
      }
    }

    for (let i = usedItems; i < this.activeItemPool.length; i++) {
      this.activeItemPool[i].obj.visible = false;
    }

    for (let i = 0; i < this.world.particles.length; i++) {
      const p = this.world.particles[i];
      let mesh = this.particlePool[i];
      if (!mesh) {
        const m = new THREE.MeshStandardMaterial({
          color: p.color,
          roughness: 0.9,
          flatShading: true,
        });
        mesh = new THREE.Mesh(this.particleGeo, m);
        this.particleGroup.add(mesh);
        this.particlePool.push(mesh);
      }
      mesh.visible = true;
      const ratio = p.life / p.maxLife;
      const s = p.size * (0.4 + ratio * 0.9);
      mesh.position.set(p.x, p.y, p.z);
      mesh.scale.set(s, s, s);
      mesh.rotation.set(p.life * 1.8, p.life * 2.2, 0);
      (mesh.material as THREE.MeshStandardMaterial).color.setHex(p.color);
    }
    for (let i = this.world.particles.length; i < this.particlePool.length; i++) {
      this.particlePool[i].visible = false;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
