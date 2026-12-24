import { DX, DZ, ItemKind, RECIPES, ResourceCounts } from './types';
import { WorldState } from './world';

const BELT_SPEED = 1.25;

function tryDeliver(world: WorldState, nx: number, nz: number, kind: ItemKind, moveDir: number): boolean {
  const tile = world.getTile(nx, nz);
  const nb = tile?.building;
  if (!nb) return false;

  if (nb.type === 'belt' || nb.type === 'splitter') {
    if (nb.item) return false;
    nb.item = { kind, progress: 0, fromDir: (moveDir + 2) % 4 };
    return true;
  }

  if (nb.type === 'furnace' || nb.type === 'workshop') {
    const out = RECIPES[nb.type][kind];
    if (!out || nb.inputQueue.length >= 2) return false;
    nb.inputQueue.push(kind);
    return true;
  }

  if (nb.type === 'storage') {
    if (kind in world.counts) {
      const key = kind as keyof ResourceCounts;
      world.counts[key]++;
      world.onCountsChanged?.();
    }
    nb.pulse = 1.0;
    const [wx, wz] = world.tileToWorld(nx, nz);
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
      color: 0x34d399,
    });
    return true;
  }

  return false;
}

export function stepSimulation(world: WorldState, dt: number): void {
  const sDt = dt * world.simSpeed;
  world.simTime += sDt;

  for (let i = 0; i < world.tiles.length; i++) {
    const t = world.tiles[i];
    const b = t.building;
    if (!b) continue;

    if (b.pulse > 0) b.pulse = Math.max(0, b.pulse - dt * 2.5);

    if (b.type === 'extractor' && t.ore) {
      b.timer += sDt;
      if (b.timer >= 1.1) {
        if (tryDeliver(world, t.x + DX[b.dir], t.z + DZ[b.dir], t.ore, b.dir)) {
          b.timer = 0;
        } else {
          b.timer = 1.1;
        }
      }
    } else if (b.type === 'belt' && b.item) {
      b.item.progress += BELT_SPEED * sDt;
      if (b.item.progress >= 1.0) {
        if (tryDeliver(world, t.x + DX[b.dir], t.z + DZ[b.dir], b.item.kind, b.dir)) {
          b.item = null;
        } else {
          b.item.progress = 0.92;
        }
      }
    } else if (b.type === 'splitter' && b.item) {
      b.item.progress += BELT_SPEED * 1.45 * sDt;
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
    } else if (b.type === 'furnace' || b.type === 'workshop') {
      if (!b.processing && b.inputQueue.length > 0) {
        const inKind = b.inputQueue.shift()!;
        const outKind = RECIPES[b.type][inKind];
        if (outKind) {
          const duration = b.type === 'furnace' ? 1.25 : 1.45;
          b.processing = { outKind, timeLeft: duration, duration };
        }
      }

      if (b.processing) {
        b.processing.timeLeft -= sDt;
        if (b.type === 'furnace' && Math.random() < sDt * 4.5 && world.particles.length < 180) {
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
    }
  }

  // Update smoke and sparkle particles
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
