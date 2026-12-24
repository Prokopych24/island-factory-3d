import {
  BuildingState,
  DX,
  DZ,
  FURNACE_RECIPES,
  ITEM_PRICES,
  ItemKind,
  ResourceCounts,
  SellableItem,
  WORKSHOP_RECIPES,
} from './types';
import { WorldState } from './world';

const BASE_BELT_SPEED = 1.25;

function canWorkshopAccept(nb: BuildingState, kind: ItemKind): boolean {
  if (nb.recipe === 'auto') {
    if (kind !== 'iron_ingot' && kind !== 'copper_ingot') return false;
    return nb.inputQueue.length < 2;
  }
  const def = WORKSHOP_RECIPES[nb.recipe];
  const need = def.inputs[kind];
  if (!need) return false;
  const have = nb.inputBuffer[kind] ?? 0;
  return have < need * 2;
}

function acceptWorkshopItem(nb: BuildingState, kind: ItemKind): void {
  if (nb.recipe === 'auto') {
    nb.inputQueue.push(kind);
  } else {
    nb.inputBuffer[kind] = (nb.inputBuffer[kind] ?? 0) + 1;
  }
}

function tryStartWorkshopJob(nb: BuildingState, machineMult: number): void {
  if (nb.processing) return;

  if (nb.recipe === 'auto') {
    if (nb.inputQueue.length === 0) return;
    const inKind = nb.inputQueue.shift()!;
    const outKind: ItemKind | null =
      inKind === 'iron_ingot' ? 'iron_gear' : inKind === 'copper_ingot' ? 'copper_coil' : null;
    if (outKind) {
      const duration = 1.45 / machineMult;
      nb.processing = { outKind, timeLeft: duration, duration };
    }
    return;
  }

  const def = WORKSHOP_RECIPES[nb.recipe];
  if (!def.output) return;
  const entries = Object.entries(def.inputs) as Array<[ItemKind, number]>;
  for (const [reqKind, reqQty] of entries) {
    if ((nb.inputBuffer[reqKind] ?? 0) < reqQty) return;
  }
  for (const [reqKind, reqQty] of entries) {
    nb.inputBuffer[reqKind] = (nb.inputBuffer[reqKind] ?? 0) - reqQty;
  }
  const duration = def.duration / machineMult;
  nb.processing = { outKind: def.output, timeLeft: duration, duration };
}

function tryDeliver(world: WorldState, nx: number, nz: number, kind: ItemKind, moveDir: number): boolean {
  const tile = world.getTile(nx, nz);
  const nb = tile?.building;
  if (!nb) return false;

  if (nb.type === 'belt' || nb.type === 'splitter') {
    if (nb.item) return false;
    nb.item = { kind, progress: 0, fromDir: (moveDir + 2) % 4 };
    return true;
  }

  if (nb.type === 'furnace') {
    const out = FURNACE_RECIPES[kind];
    if (!out || nb.inputQueue.length >= 2) return false;
    nb.inputQueue.push(kind);
    return true;
  }

  if (nb.type === 'workshop') {
    if (!canWorkshopAccept(nb, kind)) return false;
    acceptWorkshopItem(nb, kind);
    return true;
  }

  if (nb.type === 'storage') {
    let particleCol = 0x34d399;
    if (kind in ITEM_PRICES) {
      const sellKey = kind as SellableItem;
      if (world.economy.autoSell) {
        world.economy.money += ITEM_PRICES[sellKey];
        world.onEconomyChanged?.();
        particleCol = 0xfacc15;
      } else {
        world.counts[sellKey as keyof ResourceCounts]++;
        world.onCountsChanged?.();
      }
    } else if (kind === 'sand_raw' && world.economy.autoSell) {
      world.economy.money += 2;
      world.onEconomyChanged?.();
      particleCol = 0xfacc15;
    }

    nb.pulse = 1.0;
    const [wx, wz] = world.tileToWorld(nx, nz);
    if (world.particles.length < 180) {
      world.particles.push({
        x: wx,
        y: 1.18,
        z: wz,
        vx: (Math.random() - 0.5) * 0.45,
        vy: 1.35,
        vz: (Math.random() - 0.5) * 0.45,
        size: 0.14,
        life: 0.55,
        maxLife: 0.55,
        color: particleCol,
      });
    }
    return true;
  }

  return false;
}

export function stepSimulation(world: WorldState, dt: number): void {
  const sDt = dt * world.simSpeed;
  world.simTime += sDt;

  const beltSpeed = BASE_BELT_SPEED * world.getBeltSpeedMultiplier();
  const drillPeriod = 1.1 / world.getDrillSpeedMultiplier();
  const machineMult = world.getMachineSpeedMultiplier();

  for (let i = 0; i < world.tiles.length; i++) {
    const t = world.tiles[i];
    const b = t.building;
    if (!b) continue;

    if (b.pulse > 0) b.pulse = Math.max(0, b.pulse - dt * 2.5);

    if (b.type === 'extractor') {
      const produced: ItemKind | null = t.ore ?? (t.biome === 'sand' ? 'sand_raw' : null);
      if (produced) {
        b.timer += sDt;
        if (b.timer >= drillPeriod) {
          if (tryDeliver(world, t.x + DX[b.dir], t.z + DZ[b.dir], produced, b.dir)) {
            b.timer = 0;
          } else {
            b.timer = drillPeriod;
          }
        }
      }
    } else if (b.type === 'belt' && b.item) {
      b.item.progress += beltSpeed * sDt;
      if (b.item.progress >= 1.0) {
        if (tryDeliver(world, t.x + DX[b.dir], t.z + DZ[b.dir], b.item.kind, b.dir)) {
          b.item = null;
        } else {
          b.item.progress = 0.92;
        }
      }
    } else if (b.type === 'splitter' && b.item) {
      b.item.progress += beltSpeed * 1.45 * sDt;
      if (b.item.progress >= 0.58) {
        const item = b.item;
        const offsets = [0, 1, 3];
        let delivered = false;
        for (let k = 0; k < 3; k++) {
          const tryIdx = (b.splitIdx + k) % 3;
          const outDir = (b.dir + offsets[tryIdx]) % 4;
          if (tryDeliver(world, t.x + DX[outDir], t.z + DZ[outDir], item.kind, outDir)) {
            b.item = null;
            b.splitIdx = (tryIdx + 1) % 3;
            delivered = true;
            break;
          }
        }
        if (!delivered) item.progress = 0.54;
      }
    } else if (b.type === 'furnace') {
      if (!b.processing && b.inputQueue.length > 0) {
        const inKind = b.inputQueue.shift()!;
        const outKind = FURNACE_RECIPES[inKind];
        if (outKind) {
          const duration = 1.25 / machineMult;
          b.processing = { outKind, timeLeft: duration, duration };
        }
      }
      if (b.processing) {
        b.processing.timeLeft -= sDt;
        if (Math.random() < sDt * 4.5 && world.particles.length < 180) {
          const [wx, wz] = world.tileToWorld(t.x, t.z);
          const rot = (b.dir * Math.PI) / 2;
          const cx = wx - 0.08 * Math.cos(rot) - 0.08 * Math.sin(rot);
          const cz = wz + 0.08 * Math.sin(rot) - 0.08 * Math.cos(rot);
          world.particles.push({
            x: cx + (Math.random() - 0.5) * 0.08,
            y: 1.4,
            z: cz + (Math.random() - 0.5) * 0.08,
            vx: (Math.random() - 0.5) * 0.25 + 0.14,
            vy: 0.72 + Math.random() * 0.25,
            vz: (Math.random() - 0.5) * 0.25,
            size: 0.15 + Math.random() * 0.06,
            life: 1.05,
            maxLife: 1.05,
            color: 0xe2e8f0,
          });
        }
        if (b.processing.timeLeft <= 0) {
          if (tryDeliver(world, t.x + DX[b.dir], t.z + DZ[b.dir], b.processing.outKind, b.dir)) {
            b.processing = null;
          } else {
            b.processing.timeLeft = 0;
          }
        }
      }
    } else if (b.type === 'workshop') {
      tryStartWorkshopJob(b, machineMult);
      if (b.processing) {
        b.processing.timeLeft -= sDt;
        if (b.processing.timeLeft <= 0) {
          if (tryDeliver(world, t.x + DX[b.dir], t.z + DZ[b.dir], b.processing.outKind, b.dir)) {
            b.processing = null;
          } else {
            b.processing.timeLeft = 0;
          }
        }
      }
    }
  }

  for (let i = world.particles.length - 1; i >= 0; i--) {
    const p = world.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      world.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
  }
}
