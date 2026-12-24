import { HALF, ToolType } from './types';
import { FactoryRenderer } from './renderer';
import { WorldState } from './world';

export interface InputCallbacks {
  onToolChanged: (tool: ToolType) => void;
  onDirChanged: () => void;
  onToast: (msg: string) => void;
  onToggleSpeed: () => void;
  onToggleTilt: () => void;
  onSave: () => void;
  onEscape: () => void;
}

interface PointerData {
  x: number;
  y: number;
  startX: number;
  startY: number;
  button: number;
}

export class InputController {
  public selectedTool: ToolType = 'belt';
  public buildDir = 1;
  public hoverTile: { x: number; z: number } | null = null;
  public isMouseHover = false;

  private lastTapTile: { x: number; z: number } | null = null;
  private lastTapTimer = 0;
  private lastPlacedBelt: { x: number; z: number } | null = null;

  private readonly keysDown = new Set<string>();
  private readonly pointers = new Map<number, PointerData>();
  private gestureMoved = false;
  private prevCenter: { x: number; y: number } | null = null;
  private prevPinchDist: number | null = null;
  private prevPinchAngle: number | null = null;
  private mouseMode: 'paint' | 'pan' | 'orbit' | 'click' | null = null;
  private lastPaintKey: string | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly world: WorldState,
    private readonly renderer: FactoryRenderer,
    private readonly cb: InputCallbacks,
  ) {
    this.bindEvents();
  }

  public selectTool(tool: ToolType): void {
    this.selectedTool = tool;
    this.lastPlacedBelt = null;
    this.cb.onToolChanged(tool);
  }

  public rotateDir(delta = 1): void {
    this.buildDir = (((this.buildDir + delta) % 4) + 4) % 4;
    this.cb.onDirChanged();
  }

  public clearBeltChain(): void {
    this.lastPlacedBelt = null;
  }

  public step(dt: number): void {
    if (this.lastTapTimer > 0) this.lastTapTimer = Math.max(0, this.lastTapTimer - dt);

    const panSpeed = this.renderer.dist * 0.72 * dt;
    const cy = Math.cos(this.renderer.yaw);
    const sy = Math.sin(this.renderer.yaw);

    let moveRight = 0;
    let moveFwd = 0;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) moveRight += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) moveRight -= 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) moveFwd += 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) moveFwd -= 1;

    if (moveRight || moveFwd) {
      const len = Math.hypot(moveRight, moveFwd);
      moveRight /= len;
      moveFwd /= len;
      this.renderer.targetX += (moveRight * cy - moveFwd * sy) * panSpeed;
      this.renderer.targetZ += (-moveRight * sy - moveFwd * cy) * panSpeed;
      this.renderer.targetX = Math.max(-HALF, Math.min(HALF, this.renderer.targetX));
      this.renderer.targetZ = Math.max(-HALF, Math.min(HALF, this.renderer.targetZ));
    }

    let rot = 0;
    if (this.keysDown.has('KeyQ')) rot -= 1;
    if (this.keysDown.has('KeyE')) rot += 1;
    if (rot) {
      this.renderer.yaw += rot * 1.9 * dt;
      this.cb.onDirChanged();
    }

    if (this.keysDown.has('Equal') || this.keysDown.has('NumpadAdd')) {
      this.renderer.dist = Math.max(6, this.renderer.dist - 12 * dt);
    }
    if (this.keysDown.has('Minus') || this.keysDown.has('NumpadSubtract')) {
      this.renderer.dist = Math.min(34, this.renderer.dist + 12 * dt);
    }

    const activeCursor = this.hoverTile ?? (this.lastTapTimer > 0 ? this.lastTapTile : null);
    this.renderer.updateHoverGhost(activeCursor, this.selectedTool, this.buildDir, this.isMouseHover);
  }

  private applyToolAt(tile: { x: number; z: number } | null, isDragPaint: boolean): void {
    if (!tile) return;
    const key = `${tile.x},${tile.z}`;
    if (isDragPaint && key === this.lastPaintKey) return;
    this.lastPaintKey = key;

    const t = this.world.getTile(tile.x, tile.z);
    if (!t) return;
    this.lastTapTile = { x: tile.x, z: tile.z };
    this.lastTapTimer = 1.4;

    if (this.selectedTool === 'delete') {
      if (this.world.removeBuilding(tile.x, tile.z)) {
        this.lastPlacedBelt = null;
      }
      return;
    }

    // Single click on same building rotates it 90 deg
    if (!isDragPaint && t.building && t.building.type === this.selectedTool) {
      t.building.dir = (t.building.dir + 1) % 4;
      this.buildDir = t.building.dir;
      this.world.dirtyBuildings = true;
      this.cb.onDirChanged();
      return;
    }

    // Smart auto-turning belts when building adjacent tiles
    if (this.selectedTool === 'belt' && this.lastPlacedBelt) {
      const dx = tile.x - this.lastPlacedBelt.x;
      const dz = tile.z - this.lastPlacedBelt.z;
      if (Math.abs(dx) + Math.abs(dz) === 1) {
        let newDir = this.buildDir;
        if (dz === 1) newDir = 0;
        else if (dx === 1) newDir = 1;
        else if (dz === -1) newDir = 2;
        else if (dx === -1) newDir = 3;

        const prev = this.world.getTile(this.lastPlacedBelt.x, this.lastPlacedBelt.z);
        if (prev?.building?.type === 'belt') {
          prev.building.dir = newDir;
          this.world.dirtyBuildings = true;
        }
        this.buildDir = newDir;
        this.cb.onDirChanged();
      }
    }

    const res = this.world.placeBuilding(tile.x, tile.z, this.selectedTool, this.buildDir);
    if (res.ok) {
      this.lastPlacedBelt = this.selectedTool === 'belt' ? { x: tile.x, z: tile.z } : null;
    } else if (!isDragPaint && res.reason) {
      this.cb.onToast(res.reason);
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') {
        e.preventDefault();
        this.cb.onSave();
        return;
      }
      this.keysDown.add(e.code);

      if (e.code === 'KeyR') {
        this.rotateDir(e.shiftKey ? -1 : 1);
      } else if (e.code === 'Digit1') {
        this.selectTool('belt');
      } else if (e.code === 'Digit2') {
        this.selectTool('extractor');
      } else if (e.code === 'Digit3') {
        this.selectTool('furnace');
      } else if (e.code === 'Digit4') {
        this.selectTool('workshop');
      } else if (e.code === 'Digit5') {
        this.selectTool('splitter');
      } else if (e.code === 'Digit6') {
        this.selectTool('storage');
      } else if (e.code === 'Digit7' || e.code === 'KeyX' || e.code === 'Delete' || e.code === 'Backspace') {
        this.selectTool('delete');
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.cb.onToggleSpeed();
      } else if (e.code === 'KeyV') {
        this.cb.onToggleTilt();
      } else if (e.code === 'Escape') {
        this.lastPlacedBelt = null;
        this.cb.onEscape();
      }
    });

    window.addEventListener('keyup', (e) => this.keysDown.delete(e.code));
    window.addEventListener('blur', () => this.keysDown.clear());

    this.canvas.addEventListener('pointerdown', (e) => {
      this.canvas.setPointerCapture(e.pointerId);

      if (e.pointerType === 'mouse') {
        this.isMouseHover = true;
        this.pointers.set(e.pointerId, {
          x: e.clientX,
          y: e.clientY,
          startX: e.clientX,
          startY: e.clientY,
          button: e.button,
        });
        this.gestureMoved = false;
        this.prevCenter = { x: e.clientX, y: e.clientY };
        this.lastPaintKey = null;

        if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
          this.mouseMode = 'pan';
        } else if (e.button === 2) {
          this.mouseMode = 'orbit';
        } else if (e.button === 0) {
          if (this.selectedTool === 'belt' || this.selectedTool === 'delete') {
            this.mouseMode = 'paint';
            this.applyToolAt(this.renderer.pickGroundTile(e.clientX, e.clientY), false);
          } else {
            this.mouseMode = 'click';
          }
        }
        return;
      }

      // Touch
      this.isMouseHover = false;
      this.hoverTile = null;
      this.pointers.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        button: 0,
      });

      if (this.pointers.size === 1) {
        this.gestureMoved = false;
        this.prevCenter = { x: e.clientX, y: e.clientY };
      } else if (this.pointers.size === 2) {
        this.gestureMoved = true;
        const pts = [...this.pointers.values()];
        this.prevCenter = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        this.prevPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.prevPinchAngle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        this.isMouseHover = true;
        this.hoverTile = this.renderer.pickGroundTile(e.clientX, e.clientY);
      }

      const pt = this.pointers.get(e.pointerId);
      if (!pt) return;
      pt.x = e.clientX;
      pt.y = e.clientY;

      if (e.pointerType === 'mouse') {
        const moved = Math.hypot(pt.x - pt.startX, pt.y - pt.startY);
        if (moved > 6) this.gestureMoved = true;
        const dx = pt.x - (this.prevCenter?.x ?? pt.x);
        const dy = pt.y - (this.prevCenter?.y ?? pt.y);
        this.prevCenter = { x: pt.x, y: pt.y };

        if (this.mouseMode === 'orbit') {
          this.renderer.yaw -= dx * 0.008;
          this.cb.onDirChanged();
        } else if (this.mouseMode === 'pan') {
          this.renderer.pan(dx, dy);
        } else if (this.mouseMode === 'paint') {
          this.applyToolAt(this.hoverTile, true);
        } else if (this.mouseMode === 'click' && moved > 10) {
          this.mouseMode = 'pan';
          this.renderer.pan(dx, dy);
        }
        return;
      }

      // Touch drag / pinch / twist
      if (this.pointers.size === 1) {
        const moved = Math.hypot(pt.x - pt.startX, pt.y - pt.startY);
        if (moved > 10) this.gestureMoved = true;
        if (this.gestureMoved && this.prevCenter) {
          this.renderer.pan(pt.x - this.prevCenter.x, pt.y - this.prevCenter.y);
          this.prevCenter = { x: pt.x, y: pt.y };
        }
      } else if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        const cx = (pts[0].x + pts[1].x) / 2;
        const cy = (pts[0].y + pts[1].y) / 2;
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
        if (this.prevCenter) this.renderer.pan(cx - this.prevCenter.x, cy - this.prevCenter.y);
        if (this.prevPinchDist && dist > 10) {
          this.renderer.dist = Math.max(6, Math.min(34, this.renderer.dist * (this.prevPinchDist / dist)));
        }
        if (this.prevPinchAngle !== null) {
          let da = angle - this.prevPinchAngle;
          if (da > Math.PI) da -= Math.PI * 2;
          if (da < -Math.PI) da += Math.PI * 2;
          this.renderer.yaw += da * 0.85;
          this.cb.onDirChanged();
        }
        this.prevCenter = { x: cx, y: cy };
        this.prevPinchDist = dist;
        this.prevPinchAngle = angle;
      }
    });

    const onPointerEnd = (e: PointerEvent) => {
      const pt = this.pointers.get(e.pointerId);
      const wasSingle = this.pointers.size === 1;
      this.pointers.delete(e.pointerId);

      if (e.pointerType === 'mouse') {
        if (!this.gestureMoved && pt) {
          const tile = this.renderer.pickGroundTile(pt.x, pt.y);
          if (pt.button === 0 && this.mouseMode === 'click') {
            this.applyToolAt(tile, false);
          } else if (pt.button === 2 && tile) {
            if (this.world.removeBuilding(tile.x, tile.z)) {
              this.lastPlacedBelt = null;
            }
          }
        }
        this.mouseMode = null;
        this.lastPaintKey = null;
        this.prevCenter = null;
        return;
      }

      if (wasSingle && !this.gestureMoved && pt) {
        this.applyToolAt(this.renderer.pickGroundTile(pt.x, pt.y), false);
      }
      if (this.pointers.size < 2) {
        this.prevPinchDist = null;
        this.prevPinchAngle = null;
      }
      if (this.pointers.size === 1) {
        const rem = [...this.pointers.values()][0];
        this.prevCenter = { x: rem.x, y: rem.y };
      } else {
        this.prevCenter = null;
      }
    };

    this.canvas.addEventListener('pointerup', onPointerEnd);
    this.canvas.addEventListener('pointercancel', onPointerEnd);
    this.canvas.addEventListener('pointerleave', () => {
      this.hoverTile = null;
      this.isMouseHover = false;
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.renderer.dist = Math.max(6, Math.min(34, this.renderer.dist * (1 + e.deltaY * 0.001)));
      },
      { passive: false },
    );
  }
}
