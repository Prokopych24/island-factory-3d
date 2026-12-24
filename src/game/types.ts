export const GRID_SIZE = 20;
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
  | 'iron_ingot'
  | 'copper_ingot'
  | 'stone_brick'
  | 'iron_gear'
  | 'copper_coil';

export type BuildingType = 'belt' | 'extractor' | 'furnace' | 'workshop' | 'splitter' | 'storage';
export type ToolType = BuildingType | 'delete';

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
}

export const RECIPES: Record<'furnace' | 'workshop', Partial<Record<ItemKind, ItemKind>>> = {
  furnace: {
    iron_ore: 'iron_ingot',
    copper_ore: 'copper_ingot',
    stone: 'stone_brick',
  },
  workshop: {
    iron_ingot: 'iron_gear',
    copper_ingot: 'copper_coil',
  },
};

export interface SaveDataV1 {
  version: 1;
  counts: ResourceCounts;
  buildings: Array<{ x: number; z: number; type: BuildingType; dir: number }>;
  clearedDecor: Array<[number, number]>;
}
