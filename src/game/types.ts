export const GRID_SIZE = 24;
export const HALF = GRID_SIZE / 2;

// Directions: 0 = +Z (South), 1 = +X (East), 2 = -Z (North), 3 = -X (West)
export const DX = [0, 1, 0, -1] as const;
export const DZ = [1, 0, -1, 0] as const;

export type Biome = 'water' | 'sand' | 'grass';
export type OreKind = 'iron_ore' | 'copper_ore' | 'stone';

export type ItemKind =
  | 'iron_ore'
  | 'copper_ore'
  | 'stone'
  | 'sand_raw'
  | 'iron_ingot'
  | 'copper_ingot'
  | 'stone_brick'
  | 'iron_gear'
  | 'copper_coil'
  | 'concrete';

export type SellableItem =
  | 'iron_ingot'
  | 'copper_ingot'
  | 'stone_brick'
  | 'iron_gear'
  | 'copper_coil'
  | 'concrete';

export type WorkshopRecipeId = 'auto' | 'iron_gear' | 'copper_coil' | 'concrete';

export type BuildingType = 'belt' | 'extractor' | 'furnace' | 'workshop' | 'splitter' | 'storage';
export type ToolType = BuildingType | 'delete' | 'place_sand' | 'place_grass';

export interface BeltItem {
  kind: ItemKind;
  progress: number;
  fromDir: number;
}

export interface ProcessingJob {
  outKind: ItemKind;
  timeLeft: number;
  duration: number;
}

export interface BuildingState {
  type: BuildingType;
  dir: number;
  timer: number;
  item: BeltItem | null;
  inputQueue: ItemKind[];
  inputBuffer: Partial<Record<ItemKind, number>>;
  recipe: WorkshopRecipeId;
  processing: ProcessingJob | null;
  splitIdx: number;
  pulse: number;
}

export interface TileState {
  x: number;
  z: number;
  land: boolean;
  biome: Biome;
  ore: OreKind | null;
  tree: boolean;
  rock: boolean;
  building: BuildingState | null;
}

export interface ParticleState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
  maxLife: number;
  color: number;
}

export interface ResourceCounts {
  iron_ingot: number;
  copper_ingot: number;
  stone_brick: number;
  iron_gear: number;
  copper_coil: number;
  concrete: number;
}

export interface UpgradeLevels {
  beltSpeed: number;    // 0..5
  drillSpeed: number;   // 0..5
  machineSpeed: number; // 0..5
}

export interface EconomyState {
  money: number;
  sandStock: number;
  grassStock: number;
  autoSell: boolean;
  upgrades: UpgradeLevels;
}

export const FURNACE_RECIPES: Partial<Record<ItemKind, ItemKind>> = {
  iron_ore: 'iron_ingot',
  copper_ore: 'copper_ingot',
  stone: 'stone_brick',
};

export interface WorkshopRecipeDef {
  id: WorkshopRecipeId;
  name: string;
  desc: string;
  inputs: Partial<Record<ItemKind, number>>;
  output: ItemKind | null;
  duration: number;
  indicatorColor: number;
}

export const WORKSHOP_RECIPES: Record<WorkshopRecipeId, WorkshopRecipeDef> = {
  auto: {
    id: 'auto',
    name: 'Авто (Слитки → Детали)',
    desc: 'Железный слиток → Шестерня; Медный → Катушка',
    inputs: {},
    output: null,
    duration: 1.45,
    indicatorColor: 0x38bdf8,
  },
  iron_gear: {
    id: 'iron_gear',
    name: 'Железная шестерня',
    desc: '1 × Железный слиток → 1 × Шестерня',
    inputs: { iron_ingot: 1 },
    output: 'iron_gear',
    duration: 1.35,
    indicatorColor: 0x0ea5e9,
  },
  copper_coil: {
    id: 'copper_coil',
    name: 'Медная катушка',
    desc: '1 × Медный слиток → 1 × Катушка',
    inputs: { copper_ingot: 1 },
    output: 'copper_coil',
    duration: 1.45,
    indicatorColor: 0xfacc15,
  },
  concrete: {
    id: 'concrete',
    name: 'Бетон',
    desc: '1 × Кирпич + 1 × Песок (с пляжа) → 1 × Бетон',
    inputs: { stone_brick: 1, sand_raw: 1 },
    output: 'concrete',
    duration: 1.55,
    indicatorColor: 0xd6d3d1,
  },
};

export const ITEM_PRICES: Record<SellableItem, number> = {
  iron_ingot: 6,
  copper_ingot: 8,
  stone_brick: 7,
  iron_gear: 14,
  copper_coil: 18,
  concrete: 32,
};

export const ITEM_LABELS: Record<ItemKind, string> = {
  iron_ore: 'Железная руда',
  copper_ore: 'Медная руда',
  stone: 'Камень',
  sand_raw: 'Песок',
  iron_ingot: 'Железный слиток',
  copper_ingot: 'Медный слиток',
  stone_brick: 'Кирпич',
  iron_gear: 'Шестерня',
  copper_coil: 'Медная катушка',
  concrete: 'Бетон',
};

export const LAND_PRICES = {
  sand1: 20,
  sand5: 90,
  grass1: 35,
  grass5: 160,
} as const;

export const UPGRADE_COSTS: Record<keyof UpgradeLevels, number[]> = {
  beltSpeed: [250, 500, 900, 1500, 2400],
  drillSpeed: [300, 600, 1100, 1800, 2800],
  machineSpeed: [350, 700, 1250, 2000, 3200],
};

export interface SaveDataV2 {
  version: 2;
  counts: ResourceCounts;
  economy: EconomyState;
  buildings: Array<{
    x: number;
    z: number;
    type: BuildingType;
    dir: number;
    recipe?: WorkshopRecipeId;
  }>;
  customTerrain: Array<{ x: number; z: number; biome: 'sand' | 'grass' }>;
  clearedDecor: Array<[number, number]>;
}
