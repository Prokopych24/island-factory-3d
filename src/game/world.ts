import {
  BuildingType,
  GRID_SIZE,
  HALF,
  OreKind,
  ParticleState,
  ResourceCounts,
  SaveDataV1,
  TileState,
} from './types';

const SAVE_KEY = 'island_factory_3d_save_v1';

// 20x20 organic Builderment-style island surrounded by ocean
// '.' = water, 'S' = sandy beach (buildable), 'G' = lush grass
const ISLAND_LAYOUT: string[] = [
  '......SSSSSSSS......',
  '....SSGGGGGGGGSS....',
  '...SGGGGGGGGGGGGS...',
  '..SGGGGGGGGGGGGGGS..',
  '.SGGGGGGGGGGGGGGGGS.',
  '.SGGGGGGGGGGGGGGGGS.',
  'SGGGGGGGGGGGGGGGGGGS',
  'SGGGGGGGGGGGGGGGGGGS',
  'SGGGGGGGGGGGGGGGGGGS',
  'SGGGGGGGGGGGGGGGGGGS',
  'SGGGGGGGGGGGGGGGGGGS',
  'SGGGGGGGGGGGGGGGGGGS',
  'SGGGGGGGGGGGGGGGGGGS',
  'SGGGGGGGGGGGGGGGGGGS',
  '.SGGGGGGGGGGGGGGGGS.',
  '.SGGGGGGGGGGGGGGGGS.',
  '..SGGGGGGGGGGGGGGS..',
  '...SGGGGGGGGGGGGS...',
  '....SSGGGGGGGGSS....',
  '......SSSSSSSS......',
];

export class WorldState {
  public tiles: TileState[] = [];
  public particles: ParticleState[] = [];
  public counts: ResourceCounts = {
    iron_ingot: 0,
    copper_ingot: 0,
    stone_brick: 0,
    iron_gear: 0,
    copper_coil: 0,
  };
  public simSpeed = 1;
  public simTime = 0;
  public dirtyBuildings = true;
  public onCountsChanged?: () => void;

  public idx(x: number, z: number): number {
    return z * GRID_SIZE + x;
  }

  public inBounds(x: number, z: number): boolean {
    return x >= 0 && x < GRID_SIZE && z >= 0 && z < GRID_SIZE;
  }

  public tileToWorld(x: number, z: number): [number, number] {
    return [x - HALF + 0.5, z - HALF + 0.5];
  }

  public worldToTile(wx: number, wz: number): { x: number; z: number } | null {
    const x = Math.floor(wx + HALF);
    const z = Math.floor(wz + HALF);
    return this.inBounds(x, z) ? { x, z } : null;
  }

  public getTile(x: number, z: number): TileState | null {
    return this.inBounds(x, z) ? this.tiles[this.idx(x, z)] : null;
  }

  public initDefault(tryRestoreSave = true): boolean {
    this.buildEmptyIsland();
    if (tryRestoreSave && this.loadFromStorage()) {
      this.dirtyBuildings = true;
      return true;
    }
    this.placeStarterFactory();
    this.dirtyBuildings = true;
    return false;
  }

  public resetToStarter(): void {
    localStorage.removeItem(SAVE_KEY);
    this.buildEmptyIsland();
    this.placeStarterFactory();
    this.dirtyBuildings = true;
    this.onCountsChanged?.();
  }

  private buildEmptyIsland(): void {
    this.tiles = [];
    this.particles = [];
    this.counts = {
      iron_ingot: 0,
      copper_ingot: 0,
      stone_brick: 0,
      iron_gear: 0,
      copper_coil: 0,
    };

    for (let z = 0; z < GRID_SIZE; z++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        const ch = ISLAND_LAYOUT[z][x];
        this.tiles.push({
          x,
          z,
          land: ch !== '.',
          biome: ch === 'S' ? 'sand' : ch === 'G' ? 'grass' : 'water',
          ore: null,
          tree: false,
          rock: false,
          building: null,
        });
      }
    }

    const setOre = (coords: Array<[number, number]>, ore: OreKind) => {
      for (const [x, z] of coords) {
        const t = this.getTile(x, z);
        if (t && t.land) t.ore = ore;
      }
    };

    // Iron #1 (starter line)
    setOre([[5, 6], [5, 7], [6, 6], [6, 7]], 'iron_ore');
    // Iron #2 (south-west expansion)
    setOre([[4, 13], [5, 13], [5, 14], [6, 13]], 'iron_ore');
    // Copper #1 (east)
    setOre([[13, 5], [14, 5], [14, 6], [13, 6]], 'copper_ore');
    // Copper #2 (south-east)
    setOre([[13, 13], [14, 13], [14, 14]], 'copper_ore');
    // Stone deposit (north)
    setOre([[9, 3], [10, 3], [10, 4], [9, 4]], 'stone');

    // Low-poly pine trees around the perimeter
    const treeCoords: Array<[number, number]> = [
      [5, 2], [6, 2], [7, 1], [12, 1], [13, 2], [14, 2],
      [3, 4], [2, 5], [2, 8], [2, 9], [16, 4], [17, 7], [17, 8],
      [2, 12], [3, 15], [5, 17], [7, 17], [8, 18], [11, 17],
      [12, 17], [15, 16], [16, 15], [17, 11], [17, 12],
    ];
    for (const [x, z] of treeCoords) {
      const t = this.getTile(x, z);
      if (t && t.land && !t.ore) t.tree = true;
    }

    // Coastal boulders
    const rockCoords: Array<[number, number]> = [
      [7, 0], [12, 0], [19, 8], [19, 11], [0, 9], [0, 12], [9, 19], [11, 19],
    ];
    for (const [x, z] of rockCoords) {
      const t = this.getTile(x, z);
      if (t && t.land && !t.ore && !t.tree) t.rock = true;
    }
  }

  private placeStarterFactory(): void {
    // Working iron -> ingot -> splitter -> (storage + workshop -> gear -> storage)
    this.placeBuilding(6, 6, 'extractor', 1);
    this.placeBuilding(7, 6, 'belt', 1);
    this.placeBuilding(8, 6, 'belt', 1);
    this.placeBuilding(9, 6, 'furnace', 1);
    this.placeBuilding(10, 6, 'belt', 0);
    this.placeBuilding(10, 7, 'belt', 0);
    this.placeBuilding(10, 8, 'splitter', 0);
    this.placeBuilding(11, 8, 'belt', 1);
    this.placeBuilding(12, 8, 'storage', 1);
    this.placeBuilding(10, 9, 'workshop', 0);
    this.placeBuilding(10, 10, 'belt', 1);
    this.placeBuilding(11, 10, 'belt', 1);
    this.placeBuilding(12, 10, 'storage', 0);
  }

  public placeBuilding(
    x: number,
    z: number,
    type: BuildingType,
    dir: number,
  ): { ok: boolean; reason?: string } {
    const t = this.getTile(x, z);
    if (!t || !t.land) return { ok: false, reason: 'Строить можно только на острове!' };
    if (type === 'extractor' && !t.ore) {
      return { ok: false, reason: 'Бур ставится только на жилу руды или камня!' };
    }
    t.tree = false;
    t.rock = false;
    t.building = {
      type,
      dir: ((dir % 4) + 4) % 4,
      timer: 0,
      item: null,
      inputQueue: [],
      processing: null,
      splitIdx: 0,
      pulse: 0,
    };
    this.dirtyBuildings = true;
    return { ok: true };
  }

  public removeBuilding(x: number, z: number): boolean {
    const t = this.getTile(x, z);
    if (!t || !t.building) return false;
    t.building = null;
    this.dirtyBuildings = true;
    return true;
  }

  public saveToStorage(): boolean {
    try {
      const buildings: SaveDataV1['buildings'] = [];
      const clearedDecor: Array<[number, number]> = [];
      for (const t of this.tiles) {
        if (t.building) {
          buildings.push({ x: t.x, z: t.z, type: t.building.type, dir: t.building.dir });
        }
        if (t.land && !t.tree && !t.rock) {
          clearedDecor.push([t.x, t.z]);
        }
      }
      const data: SaveDataV1 = {
        version: 1,
        counts: { ...this.counts },
        buildings,
        clearedDecor,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  public loadFromStorage(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw) as SaveDataV1;
      if (!data || data.version !== 1 || !Array.isArray(data.buildings)) return false;

      if (data.counts) {
        this.counts = {
          iron_ingot: Number(data.counts.iron_ingot) || 0,
          copper_ingot: Number(data.counts.copper_ingot) || 0,
          stone_brick: Number(data.counts.stone_brick) || 0,
          iron_gear: Number(data.counts.iron_gear) || 0,
          copper_coil: Number(data.counts.copper_coil) || 0,
        };
      }
      if (Array.isArray(data.clearedDecor)) {
        for (const [x, z] of data.clearedDecor) {
          const t = this.getTile(x, z);
          if (t) {
            t.tree = false;
            t.rock = false;
          }
        }
      }
      for (const b of data.buildings) {
        this.placeBuilding(b.x, b.z, b.type, b.dir);
      }
      this.onCountsChanged?.();
      return true;
    } catch {
      return false;
    }
  }
}
