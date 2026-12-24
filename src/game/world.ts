import {
  BuildingType,
  DX,
  DZ,
  EconomyState,
  GRID_SIZE,
  HALF,
  ITEM_PRICES,
  OreKind,
  ParticleState,
  ResourceCounts,
  SaveDataV2,
  SellableItem,
  TileState,
  UPGRADE_COSTS,
  UpgradeLevels,
  WorkshopRecipeId,
} from './types';

const SAVE_KEY_V2 = 'island_factory_3d_save_v2';
const SAVE_KEY_V1 = 'island_factory_3d_save_v1';

// 24x24 grid: 2-tile expandable ocean ring around a 20x20 organic Builderment island
const ISLAND_LAYOUT: string[] = [
  '........................',
  '........................',
  '........SSSSSSSS........',
  '......SSGGGGGGGGSS......',
  '.....SGGGGGGGGGGGGS.....',
  '....SGGGGGGGGGGGGGGS....',
  '...SGGGGGGGGGGGGGGGGS...',
  '...SGGGGGGGGGGGGGGGGS...',
  '..SGGGGGGGGGGGGGGGGGGS..',
  '..SGGGGGGGGGGGGGGGGGGS..',
  '..SGGGGGGGGGGGGGGGGGGS..',
  '..SGGGGGGGGGGGGGGGGGGS..',
  '..SGGGGGGGGGGGGGGGGGGS..',
  '..SGGGGGGGGGGGGGGGGGGS..',
  '..SGGGGGGGGGGGGGGGGGGS..',
  '..SGGGGGGGGGGGGGGGGGGS..',
  '...SGGGGGGGGGGGGGGGGS...',
  '...SGGGGGGGGGGGGGGGGS...',
  '....SGGGGGGGGGGGGGGS....',
  '.....SGGGGGGGGGGGGS.....',
  '......SSGGGGGGGGSS......',
  '........SSSSSSSS........',
  '........................',
  '........................',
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
    concrete: 0,
  };
  public economy: EconomyState = {
    money: 80,
    sandStock: 3,
    grassStock: 2,
    autoSell: false,
    upgrades: {
      beltSpeed: 0,
      drillSpeed: 0,
      machineSpeed: 0,
    },
  };

  public simSpeed = 1;
  public simTime = 0;
  public dirtyBuildings = true;
  public dirtyTerrain = true;
  public onCountsChanged?: () => void;
  public onEconomyChanged?: () => void;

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

  public isAdjacentToLand(x: number, z: number): boolean {
    for (let d = 0; d < 4; d++) {
      const nb = this.getTile(x + DX[d], z + DZ[d]);
      if (nb && nb.land) return true;
    }
    return false;
  }

  public getBeltSpeedMultiplier(): number {
    return 1 + this.economy.upgrades.beltSpeed * 0.25;
  }

  public getDrillSpeedMultiplier(): number {
    return 1 + this.economy.upgrades.drillSpeed * 0.25;
  }

  public getMachineSpeedMultiplier(): number {
    return 1 + this.economy.upgrades.machineSpeed * 0.25;
  }

  public initDefault(tryRestoreSave = true): boolean {
    this.buildEmptyIsland();
    if (tryRestoreSave && this.loadFromStorage()) {
      this.dirtyBuildings = true;
      this.dirtyTerrain = true;
      return true;
    }
    this.placeStarterFactory();
    this.dirtyBuildings = true;
    this.dirtyTerrain = true;
    return false;
  }

  public resetToStarter(): void {
    localStorage.removeItem(SAVE_KEY_V2);
    localStorage.removeItem(SAVE_KEY_V1);
    this.buildEmptyIsland();
    this.placeStarterFactory();
    this.dirtyBuildings = true;
    this.dirtyTerrain = true;
    this.onCountsChanged?.();
    this.onEconomyChanged?.();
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
      concrete: 0,
    };
    this.economy = {
      money: 80,
      sandStock: 3,
      grassStock: 2,
      autoSell: false,
      upgrades: {
        beltSpeed: 0,
        drillSpeed: 0,
        machineSpeed: 0,
      },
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

    // Shifted +2, +2 from the 20x20 layout so everything stays centered inside 24x24
    setOre([[7, 8], [7, 9], [8, 8], [8, 9]], 'iron_ore');
    setOre([[6, 15], [7, 15], [7, 16], [8, 15]], 'iron_ore');
    setOre([[15, 7], [16, 7], [16, 8], [15, 8]], 'copper_ore');
    setOre([[15, 15], [16, 15], [16, 16]], 'copper_ore');
    setOre([[11, 5], [12, 5], [12, 6], [11, 6]], 'stone');

    const treeCoords: Array<[number, number]> = [
      [7, 4], [8, 4], [9, 3], [14, 3], [15, 4], [16, 4],
      [5, 6], [4, 7], [4, 10], [4, 11], [18, 6], [19, 9], [19, 10],
      [4, 14], [5, 17], [7, 19], [9, 19], [10, 20], [13, 19],
      [14, 19], [17, 18], [18, 17], [19, 13], [19, 14],
    ];
    for (const [x, z] of treeCoords) {
      const t = this.getTile(x, z);
      if (t && t.land && !t.ore) t.tree = true;
    }

    const rockCoords: Array<[number, number]> = [
      [9, 2], [14, 2], [21, 10], [21, 13], [2, 11], [2, 14], [11, 21], [13, 21],
    ];
    for (const [x, z] of rockCoords) {
      const t = this.getTile(x, z);
      if (t && t.land && !t.ore && !t.tree) t.rock = true;
    }
  }

  private placeStarterFactory(): void {
    this.placeBuilding(8, 8, 'extractor', 1);
    this.placeBuilding(9, 8, 'belt', 1);
    this.placeBuilding(10, 8, 'belt', 1);
    this.placeBuilding(11, 8, 'furnace', 1);
    this.placeBuilding(12, 8, 'belt', 0);
    this.placeBuilding(12, 9, 'belt', 0);
    this.placeBuilding(12, 10, 'splitter', 0);
    this.placeBuilding(13, 10, 'belt', 1);
    this.placeBuilding(14, 10, 'storage', 1);
    this.placeBuilding(12, 11, 'workshop', 0, 'iron_gear');
    this.placeBuilding(12, 12, 'belt', 1);
    this.placeBuilding(13, 12, 'belt', 1);
    this.placeBuilding(14, 12, 'storage', 0);
  }

  public canPlaceLand(x: number, z: number, kind: 'sand' | 'grass'): { ok: boolean; reason?: string } {
    const t = this.getTile(x, z);
    if (!t) return { ok: false };

    if (kind === 'sand') {
      if (this.economy.sandStock <= 0) {
        return { ok: false, reason: 'Нет песка — купи его в Магазине (B)!' };
      }
      if (t.land) {
        return { ok: false, reason: 'Песок отсыпается на воду рядом с берегом!' };
      }
      if (!this.isAdjacentToLand(x, z)) {
        return { ok: false, reason: 'Отсыпать можно только воду рядом с сушей!' };
      }
      return { ok: true };
    }

    // grass (soil)
    if (this.economy.grassStock <= 0) {
      return { ok: false, reason: 'Нет грунта — купи его в Магазине (B)!' };
    }
    if (t.biome === 'grass') {
      return { ok: false, reason: 'Здесь уже есть зелёный грунт!' };
    }
    if (!t.land && !this.isAdjacentToLand(x, z)) {
      return { ok: false, reason: 'Грунт можно класть на песок или на воду рядом с сушей!' };
    }
    if (t.building || t.ore) {
      return { ok: false, reason: 'Сначала освободи клетку от постройки!' };
    }
    return { ok: true };
  }

  public placeLand(x: number, z: number, kind: 'sand' | 'grass'): { ok: boolean; reason?: string } {
    const check = this.canPlaceLand(x, z, kind);
    if (!check.ok) return check;
    const t = this.getTile(x, z)!;

    if (kind === 'sand') {
      this.economy.sandStock--;
      t.land = true;
      t.biome = 'sand';
    } else {
      this.economy.grassStock--;
      t.land = true;
      t.biome = 'grass';
      t.rock = false;
    }

    const [wx, wz] = this.tileToWorld(x, z);
    const col = kind === 'sand' ? 0xe6c98a : 0x6dbd54;
    for (let i = 0; i < 6; i++) {
      this.particles.push({
        x: wx + (Math.random() - 0.5) * 0.6,
        y: 0.15,
        z: wz + (Math.random() - 0.5) * 0.6,
        vx: (Math.random() - 0.5) * 1.4,
        vy: 1.4 + Math.random() * 0.9,
        vz: (Math.random() - 0.5) * 1.4,
        size: 0.13,
        life: 0.45,
        maxLife: 0.45,
        color: col,
      });
    }

    this.dirtyTerrain = true;
    this.dirtyBuildings = true;
    this.onEconomyChanged?.();
    return { ok: true };
  }

  public placeBuilding(
    x: number,
    z: number,
    type: BuildingType,
    dir: number,
    recipe: WorkshopRecipeId = 'auto',
  ): { ok: boolean; reason?: string } {
    const t = this.getTile(x, z);
    if (!t || !t.land) return { ok: false, reason: 'Строить можно только на острове (отсыпь берег песком)!' };
    if (type === 'extractor' && !t.ore && t.biome !== 'sand') {
      return { ok: false, reason: 'Бур ставится на руду, камень или песчаный берег!' };
    }
    t.tree = false;
    t.rock = false;
    t.building = {
      type,
      dir: ((dir % 4) + 4) % 4,
      timer: 0,
      item: null,
      inputQueue: [],
      inputBuffer: {},
      recipe,
      processing: null,
      splitIdx: 0,
      pulse: 0,
    };
    this.dirtyBuildings = true;
    return { ok: true };
  }

  public setWorkshopRecipe(x: number, z: number, recipe: WorkshopRecipeId): boolean {
    const t = this.getTile(x, z);
    if (!t?.building || t.building.type !== 'workshop') return false;
    t.building.recipe = recipe;
    // Clear incompatible waiting buffer items when switching recipe
    t.building.inputQueue = [];
    t.building.inputBuffer = {};
    t.building.processing = null;
    this.dirtyBuildings = true;
    return true;
  }

  public removeBuilding(x: number, z: number): boolean {
    const t = this.getTile(x, z);
    if (!t || !t.building) return false;
    t.building = null;
    this.dirtyBuildings = true;
    return true;
  }

  public sellItem(kind: SellableItem, maxAmount?: number): number {
    const have = this.counts[kind];
    if (have <= 0) return 0;
    const qty = maxAmount ? Math.min(have, maxAmount) : have;
    const earned = qty * ITEM_PRICES[kind];
    this.counts[kind] -= qty;
    this.economy.money += earned;
    this.onCountsChanged?.();
    this.onEconomyChanged?.();
    return earned;
  }

  public sellAllItems(): number {
    let total = 0;
    for (const k of Object.keys(ITEM_PRICES) as SellableItem[]) {
      const qty = this.counts[k];
      if (qty > 0) {
        total += qty * ITEM_PRICES[k];
        this.counts[k] = 0;
      }
    }
    if (total > 0) {
      this.economy.money += total;
      this.onCountsChanged?.();
      this.onEconomyChanged?.();
    }
    return total;
  }

  public buyLandPack(kind: 'sand' | 'grass', qty: number, cost: number): boolean {
    if (this.economy.money < cost) return false;
    this.economy.money -= cost;
    if (kind === 'sand') this.economy.sandStock += qty;
    else this.economy.grassStock += qty;
    this.onEconomyChanged?.();
    return true;
  }

  public buyUpgrade(key: keyof UpgradeLevels): boolean {
    const lvl = this.economy.upgrades[key];
    const costs = UPGRADE_COSTS[key];
    if (lvl >= costs.length) return false;
    const cost = costs[lvl];
    if (this.economy.money < cost) return false;
    this.economy.money -= cost;
    this.economy.upgrades[key] = lvl + 1;
    this.onEconomyChanged?.();
    return true;
  }

  public saveToStorage(): boolean {
    try {
      const buildings: SaveDataV2['buildings'] = [];
      const customTerrain: SaveDataV2['customTerrain'] = [];
      const clearedDecor: Array<[number, number]> = [];

      for (const t of this.tiles) {
        if (t.building) {
          buildings.push({
            x: t.x,
            z: t.z,
            type: t.building.type,
            dir: t.building.dir,
            recipe: t.building.type === 'workshop' ? t.building.recipe : undefined,
          });
        }
        const origCh = ISLAND_LAYOUT[t.z][t.x];
        const origBiome = origCh === 'S' ? 'sand' : origCh === 'G' ? 'grass' : 'water';
        if (t.land && t.biome !== origBiome && (t.biome === 'sand' || t.biome === 'grass')) {
          customTerrain.push({ x: t.x, z: t.z, biome: t.biome });
        }
        if (t.land && !t.tree && !t.rock) {
          clearedDecor.push([t.x, t.z]);
        }
      }

      const data: SaveDataV2 = {
        version: 2,
        counts: { ...this.counts },
        economy: {
          ...this.economy,
          upgrades: { ...this.economy.upgrades },
        },
        buildings,
        customTerrain,
        clearedDecor,
      };
      localStorage.setItem(SAVE_KEY_V2, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  public loadFromStorage(): boolean {
    try {
      const rawV2 = localStorage.getItem(SAVE_KEY_V2);
      if (rawV2) {
        const data = JSON.parse(rawV2) as SaveDataV2;
        if (!data || data.version !== 2 || !Array.isArray(data.buildings)) return false;

        if (data.counts) {
          this.counts = {
            iron_ingot: Number(data.counts.iron_ingot) || 0,
            copper_ingot: Number(data.counts.copper_ingot) || 0,
            stone_brick: Number(data.counts.stone_brick) || 0,
            iron_gear: Number(data.counts.iron_gear) || 0,
            copper_coil: Number(data.counts.copper_coil) || 0,
            concrete: Number(data.counts.concrete) || 0,
          };
        }
        if (data.economy) {
          this.economy = {
            money: Number(data.economy.money) || 0,
            sandStock: Number(data.economy.sandStock) || 0,
            grassStock: Number(data.economy.grassStock) || 0,
            autoSell: Boolean(data.economy.autoSell),
            upgrades: {
              beltSpeed: Number(data.economy.upgrades?.beltSpeed) || 0,
              drillSpeed: Number(data.economy.upgrades?.drillSpeed) || 0,
              machineSpeed: Number(data.economy.upgrades?.machineSpeed) || 0,
            },
          };
        }
        if (Array.isArray(data.customTerrain)) {
          for (const ct of data.customTerrain) {
            const t = this.getTile(ct.x, ct.z);
            if (t) {
              t.land = true;
              t.biome = ct.biome;
            }
          }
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
          this.placeBuilding(b.x, b.z, b.type, b.dir, b.recipe ?? 'auto');
        }
        this.onCountsChanged?.();
        this.onEconomyChanged?.();
        return true;
      }

      // Smoothly migrate v1 (20x20) save into v2 (24x24) with +2, +2 offset!
      const rawV1 = localStorage.getItem(SAVE_KEY_V1);
      if (rawV1) {
        const d1 = JSON.parse(rawV1) as {
          version: number;
          counts?: Partial<ResourceCounts>;
          buildings?: Array<{ x: number; z: number; type: BuildingType; dir: number }>;
          clearedDecor?: Array<[number, number]>;
        };
        if (d1?.version === 1 && Array.isArray(d1.buildings)) {
          if (d1.counts) {
            this.counts.iron_ingot = Number(d1.counts.iron_ingot) || 0;
            this.counts.copper_ingot = Number(d1.counts.copper_ingot) || 0;
            this.counts.stone_brick = Number(d1.counts.stone_brick) || 0;
            this.counts.iron_gear = Number(d1.counts.iron_gear) || 0;
            this.counts.copper_coil = Number(d1.counts.copper_coil) || 0;
          }
          if (Array.isArray(d1.clearedDecor)) {
            for (const [x, z] of d1.clearedDecor) {
              const t = this.getTile(x + 2, z + 2);
              if (t) {
                t.tree = false;
                t.rock = false;
              }
            }
          }
          for (const b of d1.buildings) {
            this.placeBuilding(b.x + 2, b.z + 2, b.type, b.dir, 'auto');
          }
          this.onCountsChanged?.();
          this.onEconomyChanged?.();
          return true;
        }
      }
      return false;
    } catch {
      return false;
    }
  }
}
