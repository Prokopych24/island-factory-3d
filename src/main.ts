import './style.css';
import { InputController } from './game/input';
import { FactoryRenderer } from './game/renderer';
import { stepSimulation } from './game/simulation';
import { ResourceCounts, ToolType } from './game/types';
import { WorldState } from './game/world';

const canvas = document.getElementById('glCanvas') as HTMLCanvasElement;
const fpsLabel = document.getElementById('fpsLabel') as HTMLElement;
const toastEl = document.getElementById('toast') as HTMLElement;
const dirArrow = document.getElementById('dirArrow') as HTMLElement;
const btnSpeed = document.getElementById('btnSpeed') as HTMLButtonElement;
const btnSave = document.getElementById('btnSave') as HTMLButtonElement;
const btnHelp = document.getElementById('btnHelp') as HTMLButtonElement;
const btnReset = document.getElementById('btnReset') as HTMLButtonElement;
const btnRotate = document.getElementById('btnRotate') as HTMLButtonElement;
const camTilt = document.getElementById('camTilt') as HTMLButtonElement;
const helpModal = document.getElementById('helpModal') as HTMLElement;
const closeHelp = document.getElementById('closeHelp') as HTMLButtonElement;

let toastTimer: number | undefined;
function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2200);
}

const world = new WorldState();

function updateCountsUI(): void {
  for (const key of Object.keys(world.counts) as Array<keyof ResourceCounts>) {
    const el = document.getElementById(`cnt-${key}`);
    if (el) el.textContent = String(world.counts[key]);
  }
}
world.onCountsChanged = updateCountsUI;

const restored = world.initDefault(true);
updateCountsUI();

const renderer = new FactoryRenderer(canvas, world);

function updateDirArrow(): void {
  const deg = ((renderer.yaw - (input.buildDir * Math.PI) / 2) * 180) / Math.PI;
  dirArrow.style.transform = `rotate(${deg.toFixed(0)}deg)`;
}

function updateToolbarUI(tool: ToolType): void {
  document.querySelectorAll<HTMLButtonElement>('#toolbar .tool-btn').forEach((btn) => {
    btn.classList.remove('active', 'active-del');
    if (btn.dataset.tool === tool) {
      btn.classList.add(tool === 'delete' ? 'active-del' : 'active');
    }
  });
}

function toggleSpeed(): void {
  world.simSpeed = world.simSpeed === 1 ? 2 : world.simSpeed === 2 ? 0 : 1;
  btnSpeed.textContent = world.simSpeed === 0 ? '⏸' : `${world.simSpeed}×`;
}

function toggleTilt(): void {
  renderer.topView = !renderer.topView;
  camTilt.textContent = renderer.topView ? '2D' : '3D';
}

function saveNow(quiet = false): void {
  const ok = world.saveToStorage();
  if (!quiet) showToast(ok ? 'Фабрика сохранена!' : 'Не удалось сохранить');
}

const input = new InputController(canvas, world, renderer, {
  onToolChanged: updateToolbarUI,
  onDirChanged: updateDirArrow,
  onToast: showToast,
  onToggleSpeed: toggleSpeed,
  onToggleTilt: toggleTilt,
  onSave: () => saveNow(false),
  onEscape: () => helpModal.classList.add('hidden'),
});

// Wire toolbar & HUD buttons
document.querySelectorAll<HTMLButtonElement>('#toolbar .tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tool = btn.dataset.tool as ToolType | undefined;
    if (tool) input.selectTool(tool);
  });
});

btnRotate.addEventListener('click', () => input.rotateDir(1));
btnSpeed.addEventListener('click', toggleSpeed);
btnSave.addEventListener('click', () => saveNow(false));
btnReset.addEventListener('click', () => {
  world.resetToStarter();
  input.clearBeltChain();
  showToast('Остров сброшен к стартовой базе');
});
btnHelp.addEventListener('click', () => helpModal.classList.remove('hidden'));
closeHelp.addEventListener('click', () => helpModal.classList.add('hidden'));
helpModal.addEventListener('click', (e) => {
  if (e.target === helpModal) helpModal.classList.add('hidden');
});

document.getElementById('camRotL')?.addEventListener('click', () => {
  renderer.yaw -= Math.PI / 4;
  updateDirArrow();
});
document.getElementById('camRotR')?.addEventListener('click', () => {
  renderer.yaw += Math.PI / 4;
  updateDirArrow();
});
document.getElementById('camZoomIn')?.addEventListener('click', () => {
  renderer.dist = Math.max(6, renderer.dist - 2.4);
});
document.getElementById('camZoomOut')?.addEventListener('click', () => {
  renderer.dist = Math.min(34, renderer.dist + 2.4);
});
camTilt.addEventListener('click', toggleTilt);

window.addEventListener('resize', () => renderer.resize());
window.addEventListener('beforeunload', () => saveNow(true));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveNow(true);
});

// Auto-save every 8 seconds silently
window.setInterval(() => saveNow(true), 8000);

updateDirArrow();
if (restored) {
  showToast('Сохранение загружено');
}

// Main 60 FPS loop
let lastTime = performance.now();
let fpsFrames = 0;
let fpsAccum = 0;

function loop(now: number): void {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(rawDt, 0.05);

  fpsFrames++;
  fpsAccum += rawDt;
  if (fpsAccum >= 0.5) {
    fpsLabel.textContent = `${Math.round(fpsFrames / fpsAccum)} FPS`;
    fpsFrames = 0;
    fpsAccum = 0;
  }

  input.step(dt);
  stepSimulation(world, dt);
  renderer.render(now / 1000);
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
