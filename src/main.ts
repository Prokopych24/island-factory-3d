import './style.css';
import { InputController } from './game/input';
import { FactoryRenderer } from './game/renderer';
import { stepSimulation } from './game/simulation';
import {
  ITEM_LABELS,
  ITEM_PRICES,
  ItemKind,
  LAND_PRICES,
  ResourceCounts,
  SellableItem,
  ToolType,
  UPGRADE_COSTS,
  UpgradeLevels,
  WORKSHOP_RECIPES,
  WorkshopRecipeId,
} from './game/types';
import { WorldState } from './game/world';

const canvas = document.getElementById('glCanvas') as HTMLCanvasElement;
const fpsLabel = document.getElementById('fpsLabel') as HTMLElement;
const toastEl = document.getElementById('toast') as HTMLElement;
const dirArrow = document.getElementById('dirArrow') as HTMLElement;
const moneyVal = document.getElementById('moneyVal') as HTMLElement;
const shopMoneyVal = document.getElementById('shopMoneyVal') as HTMLElement;
const pillSand = document.getElementById('pill-sand') as HTMLElement;
const pillGrass = document.getElementById('pill-grass') as HTMLElement;
const shopSandStock = document.getElementById('shopSandStock') as HTMLElement;
const shopGrassStock = document.getElementById('shopGrassStock') as HTMLElement;

const btnSpeed = document.getElementById('btnSpeed') as HTMLButtonElement;
const btnSave = document.getElementById('btnSave') as HTMLButtonElement;
const btnHelp = document.getElementById('btnHelp') as HTMLButtonElement;
const btnReset = document.getElementById('btnReset') as HTMLButtonElement;
const btnRotate = document.getElementById('btnRotate') as HTMLButtonElement;
const btnShop = document.getElementById('btnShop') as HTMLButtonElement;
const camTilt = document.getElementById('camTilt') as HTMLButtonElement;

const helpModal = document.getElementById('helpModal') as HTMLElement;
const closeHelp = document.getElementById('closeHelp') as HTMLButtonElement;
const shopModal = document.getElementById('shopModal') as HTMLElement;
const closeShop = document.getElementById('closeShop') as HTMLButtonElement;
const tabSell = document.getElementById('tabSell') as HTMLButtonElement;
const tabBuy = document.getElementById('tabBuy') as HTMLButtonElement;
const shopSellPane = document.getElementById('shopSellPane') as HTMLElement;
const shopBuyPane = document.getElementById('shopBuyPane') as HTMLElement;
const chkAutoSell = document.getElementById('chkAutoSell') as HTMLInputElement;
const btnSellAll = document.getElementById('btnSellAll') as HTMLButtonElement;
const sellAllVal = document.getElementById('sellAllVal') as HTMLElement;
const sellList = document.getElementById('sellList') as HTMLElement;
const upgradeList = document.getElementById('upgradeList') as HTMLElement;

const workshopModal = document.getElementById('workshopModal') as HTMLElement;
const closeWorkshop = document.getElementById('closeWorkshop') as HTMLButtonElement;
const workshopStatus = document.getElementById('workshopStatus') as HTMLElement;
const workshopRecipeList = document.getElementById('workshopRecipeList') as HTMLElement;
const wsRotateBtn = document.getElementById('wsRotateBtn') as HTMLButtonElement;
const wsDeleteBtn = document.getElementById('wsDeleteBtn') as HTMLButtonElement;

let activeWorkshopPos: { x: number; z: number } | null = null;

let toastTimer: number | undefined;
function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2300);
}

const world = new WorldState();

function updateCountsUI(): void {
  for (const key of Object.keys(world.counts) as Array<keyof ResourceCounts>) {
    const el = document.getElementById(`cnt-${key}`);
    if (el) el.textContent = String(world.counts[key]);
  }
  if (!shopModal.classList.contains('hidden')) {
    renderSellTab();
  }
}

function updateEconomyUI(): void {
  const m = String(world.economy.money);
  moneyVal.textContent = m;
  shopMoneyVal.textContent = m;
  pillSand.textContent = String(world.economy.sandStock);
  pillGrass.textContent = String(world.economy.grassStock);
  shopSandStock.textContent = String(world.economy.sandStock);
  shopGrassStock.textContent = String(world.economy.grassStock);
  chkAutoSell.checked = world.economy.autoSell;

  if (!shopModal.classList.contains('hidden')) {
    renderBuyButtons();
    renderUpgrades();
  }
}

world.onCountsChanged = updateCountsUI;
world.onEconomyChanged = updateEconomyUI;

const restored = world.initDefault(true);
updateCountsUI();
updateEconomyUI();

const renderer = new FactoryRenderer(canvas, world);

function isAnyModalOpen(): boolean {
  return (
    !helpModal.classList.contains('hidden') ||
    !shopModal.classList.contains('hidden') ||
    !workshopModal.classList.contains('hidden')
  );
}

function closeAllModals(): void {
  helpModal.classList.add('hidden');
  shopModal.classList.add('hidden');
  workshopModal.classList.add('hidden');
  activeWorkshopPos = null;
}

function updateDirArrow(): void {
  const deg = ((renderer.yaw - (input.buildDir * Math.PI) / 2) * 180) / Math.PI;
  dirArrow.style.transform = `rotate(${deg.toFixed(0)}deg)`;
}

function updateToolbarUI(tool: ToolType): void {
  document.querySelectorAll<HTMLButtonElement>('#toolbar .tool-btn').forEach((btn) => {
    btn.classList.remove('active', 'active-del', 'active-land');
    if (btn.dataset.tool === tool) {
      if (tool === 'delete') btn.classList.add('active-del');
      else if (tool === 'place_sand' || tool === 'place_grass') btn.classList.add('active-land');
      else btn.classList.add('active');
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

// =========================================================================
// MARKET / SHOP MODAL LOGIC
// =========================================================================
const SELL_ITEMS: Array<{ key: SellableItem; icon: string }> = [
  { key: 'iron_ingot', icon: '⬜' },
  { key: 'copper_ingot', icon: '🟧' },
  { key: 'stone_brick', icon: '🧱' },
  { key: 'iron_gear', icon: '⚙️' },
  { key: 'copper_coil', icon: '🟡' },
  { key: 'concrete', icon: '🏗️' },
];

function renderSellTab(): void {
  let totalValue = 0;
  sellList.innerHTML = '';

  for (const item of SELL_ITEMS) {
    const qty = world.counts[item.key];
    const price = ITEM_PRICES[item.key];
    totalValue += qty * price;

    const row = document.createElement('div');
    row.className = 'shop-row';

    const info = document.createElement('div');
    info.className = 'shop-row-info';
    info.innerHTML = `<div class="shop-row-title">${item.icon} ${ITEM_LABELS[item.key]}</div>
      <div class="shop-row-sub">На складе: <b>${qty}</b> · Цена: <b>${price} 🪙</b> / шт</div>`;

    const actions = document.createElement('div');
    actions.className = 'shop-row-actions';

    const btn10 = document.createElement('button');
    btn10.className = 'action-btn';
    btn10.textContent = '×10';
    btn10.disabled = qty === 0;
    btn10.addEventListener('click', () => {
      const earned = world.sellItem(item.key, 10);
      if (earned > 0) showToast(`Продано на +${earned} 🪙`);
    });

    const btnAll = document.createElement('button');
    btnAll.className = 'action-btn btn-gold';
    btnAll.textContent = qty > 0 ? `Всё (+${qty * price} 🪙)` : 'Нет';
    btnAll.disabled = qty === 0;
    btnAll.addEventListener('click', () => {
      const earned = world.sellItem(item.key);
      if (earned > 0) showToast(`Продано на +${earned} 🪙`);
    });

    actions.append(btn10, btnAll);
    row.append(info, actions);
    sellList.appendChild(row);
  }

  sellAllVal.textContent = String(totalValue);
  btnSellAll.disabled = totalValue === 0;
}

const UPGRADE_META: Array<{ key: keyof UpgradeLevels; icon: string; name: string }> = [
  { key: 'beltSpeed', icon: '⚡', name: 'Скорость конвейеров' },
  { key: 'drillSpeed', icon: '⛏️', name: 'Скорость буров' },
  { key: 'machineSpeed', icon: '🔥', name: 'Скорость печей и цехов' },
];

function renderBuyButtons(): void {
  const m = world.economy.money;
  (document.getElementById('buySand1') as HTMLButtonElement).disabled = m < LAND_PRICES.sand1;
  (document.getElementById('buySand5') as HTMLButtonElement).disabled = m < LAND_PRICES.sand5;
  (document.getElementById('buyGrass1') as HTMLButtonElement).disabled = m < LAND_PRICES.grass1;
  (document.getElementById('buyGrass5') as HTMLButtonElement).disabled = m < LAND_PRICES.grass5;
}

function renderUpgrades(): void {
  upgradeList.innerHTML = '';
  for (const u of UPGRADE_META) {
    const lvl = world.economy.upgrades[u.key];
    const costs = UPGRADE_COSTS[u.key];
    const maxed = lvl >= costs.length;
    const nextCost = maxed ? 0 : costs[lvl];

    const row = document.createElement('div');
    row.className = 'shop-row';

    const info = document.createElement('div');
    info.className = 'shop-row-info';
    info.innerHTML = `<div class="shop-row-title">${u.icon} ${u.name}</div>
      <div class="shop-row-sub">Уровень: <b>${lvl} / ${costs.length}</b> · Бонус: <b>+${lvl * 25}%</b></div>`;

    const btn = document.createElement('button');
    btn.className = 'action-btn btn-sky';
    btn.textContent = maxed ? 'Макс.' : `Улучшить (${nextCost} 🪙)`;
    btn.disabled = maxed || world.economy.money < nextCost;
    btn.addEventListener('click', () => {
      if (world.buyUpgrade(u.key)) {
        showToast(`${u.name}: уровень ${lvl + 1}!`);
        saveNow(true);
      }
    });

    row.append(info, btn);
    upgradeList.appendChild(row);
  }
}

function openShop(tab: 'sell' | 'buy' = 'sell'): void {
  closeAllModals();
  shopModal.classList.remove('hidden');
  setShopTab(tab);
  updateEconomyUI();
  renderSellTab();
}

function setShopTab(tab: 'sell' | 'buy'): void {
  const isSell = tab === 'sell';
  tabSell.classList.toggle('active', isSell);
  tabBuy.classList.toggle('active', !isSell);
  shopSellPane.classList.toggle('hidden', !isSell);
  shopBuyPane.classList.toggle('hidden', isSell);
  if (isSell) renderSellTab();
  else {
    renderBuyButtons();
    renderUpgrades();
  }
}

// =========================================================================
// WORKSHOP RECIPE MODAL LOGIC
// =========================================================================
const RECIPE_ORDER: Array<{ id: WorkshopRecipeId; icon: string; priceText: string }> = [
  { id: 'concrete', icon: '🏗️', priceText: '32 🪙' },
  { id: 'iron_gear', icon: '⚙️', priceText: '14 🪙' },
  { id: 'copper_coil', icon: '🟡', priceText: '18 🪙' },
  { id: 'auto', icon: '✨', priceText: '14–18 🪙' },
];

function refreshWorkshopModal(): void {
  if (!activeWorkshopPos) return;
  const t = world.getTile(activeWorkshopPos.x, activeWorkshopPos.z);
  const b = t?.building;
  if (!b || b.type !== 'workshop') {
    closeAllModals();
    return;
  }

  const def = WORKSHOP_RECIPES[b.recipe];
  const bufParts: string[] = [];
  if (b.recipe === 'auto') {
    bufParts.push(`Очередь слитков: ${b.inputQueue.length}/2`);
  } else {
    for (const [k, req] of Object.entries(def.inputs) as Array<[ItemKind, number]>) {
      const have = b.inputBuffer[k] ?? 0;
      bufParts.push(`${ITEM_LABELS[k]}: ${have}/${req * 2}`);
    }
  }
  const procText = b.processing
    ? `Крафтится: ${ITEM_LABELS[b.processing.outKind]}`
    : 'Ожидает сырьё с конвейеров';
  workshopStatus.innerHTML = `<div><b>Текущий рецепт:</b> ${def.name}</div>
    <div style="margin-top:3px;color:#94a3b8">${bufParts.join(' · ')} — ${procText}</div>`;

  workshopRecipeList.innerHTML = '';
  for (const r of RECIPE_ORDER) {
    const rDef = WORKSHOP_RECIPES[r.id];
    const btn = document.createElement('button');
    btn.className = `ws-recipe-btn${b.recipe === r.id ? ' selected' : ''}`;
    btn.innerHTML = `<div class="ws-recipe-main">
        <div class="ws-recipe-name">${r.icon} ${rDef.name}</div>
        <div class="ws-recipe-desc">${rDef.desc}</div>
      </div>
      <div class="ws-recipe-price">${r.priceText}</div>`;
    btn.addEventListener('click', () => {
      if (!activeWorkshopPos) return;
      world.setWorkshopRecipe(activeWorkshopPos.x, activeWorkshopPos.z, r.id);
      showToast(`Цех: выбран рецепт «${rDef.name}»`);
      refreshWorkshopModal();
      saveNow(true);
    });
    workshopRecipeList.appendChild(btn);
  }
}

function openWorkshopModal(x: number, z: number): void {
  closeAllModals();
  activeWorkshopPos = { x, z };
  workshopModal.classList.remove('hidden');
  refreshWorkshopModal();
}

// =========================================================================
// WIRE INPUT & UI EVENTS
// =========================================================================
const input = new InputController(canvas, world, renderer, {
  onToolChanged: updateToolbarUI,
  onDirChanged: updateDirArrow,
  onToast: showToast,
  onToggleSpeed: toggleSpeed,
  onToggleTilt: toggleTilt,
  onToggleShop: () => {
    if (!shopModal.classList.contains('hidden')) closeAllModals();
    else openShop('sell');
  },
  onOpenWorkshop: openWorkshopModal,
  onSave: () => saveNow(false),
  onEscape: closeAllModals,
  isModalOpen: isAnyModalOpen,
});

document.querySelectorAll<HTMLButtonElement>('#toolbar .tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tool = btn.dataset.tool as ToolType | undefined;
    if (tool) input.selectTool(tool);
  });
});

btnRotate.addEventListener('click', () => input.rotateDir(1));
btnSpeed.addEventListener('click', toggleSpeed);
btnSave.addEventListener('click', () => saveNow(false));
btnShop.addEventListener('click', () => openShop('sell'));
btnReset.addEventListener('click', () => {
  world.resetToStarter();
  input.clearBeltChain();
  closeAllModals();
  showToast('Остров сброшен к стартовой базе');
});

btnHelp.addEventListener('click', () => {
  closeAllModals();
  helpModal.classList.remove('hidden');
});
closeHelp.addEventListener('click', closeAllModals);
helpModal.addEventListener('click', (e) => {
  if (e.target === helpModal) closeAllModals();
});

closeShop.addEventListener('click', closeAllModals);
shopModal.addEventListener('click', (e) => {
  if (e.target === shopModal) closeAllModals();
});
tabSell.addEventListener('click', () => setShopTab('sell'));
tabBuy.addEventListener('click', () => setShopTab('buy'));

chkAutoSell.addEventListener('change', () => {
  world.economy.autoSell = chkAutoSell.checked;
  saveNow(true);
  showToast(world.economy.autoSell ? 'Автопродажа включена' : 'Автопродажа выключена');
});

btnSellAll.addEventListener('click', () => {
  const earned = world.sellAllItems();
  if (earned > 0) {
    showToast(`Продано всё на +${earned} 🪙!`);
    saveNow(true);
  }
});

document.getElementById('buySand1')?.addEventListener('click', () => {
  if (world.buyLandPack('sand', 1, LAND_PRICES.sand1)) {
    showToast('Куплено: +1 Песок (инструмент 8)');
    saveNow(true);
  }
});
document.getElementById('buySand5')?.addEventListener('click', () => {
  if (world.buyLandPack('sand', 5, LAND_PRICES.sand5)) {
    showToast('Куплено: +5 Песка (инструмент 8)');
    saveNow(true);
  }
});
document.getElementById('buyGrass1')?.addEventListener('click', () => {
  if (world.buyLandPack('grass', 1, LAND_PRICES.grass1)) {
    showToast('Куплено: +1 Грунт (инструмент 9)');
    saveNow(true);
  }
});
document.getElementById('buyGrass5')?.addEventListener('click', () => {
  if (world.buyLandPack('grass', 5, LAND_PRICES.grass5)) {
    showToast('Куплено: +5 Грунта (инструмент 9)');
    saveNow(true);
  }
});

closeWorkshop.addEventListener('click', closeAllModals);
workshopModal.addEventListener('click', (e) => {
  if (e.target === workshopModal) closeAllModals();
});
wsRotateBtn.addEventListener('click', () => {
  if (!activeWorkshopPos) return;
  const t = world.getTile(activeWorkshopPos.x, activeWorkshopPos.z);
  if (t?.building) {
    t.building.dir = (t.building.dir + 1) % 4;
    world.dirtyBuildings = true;
    showToast('Цех повёрнут на 90°');
  }
});
wsDeleteBtn.addEventListener('click', () => {
  if (!activeWorkshopPos) return;
  world.removeBuilding(activeWorkshopPos.x, activeWorkshopPos.z);
  closeAllModals();
  showToast('Цех снесён');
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
  renderer.dist = Math.min(40, renderer.dist + 2.4);
});
camTilt.addEventListener('click', toggleTilt);

window.addEventListener('resize', () => renderer.resize());
window.addEventListener('beforeunload', () => saveNow(true));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveNow(true);
});
window.setInterval(() => saveNow(true), 8000);

updateDirArrow();
if (restored) {
  showToast('Сохранение загружено');
}

// Main 60 FPS loop
let lastTime = performance.now();
let fpsFrames = 0;
let fpsAccum = 0;
let wsUiAccum = 0;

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

  // Live-refresh Workshop buffer readout while modal is open
  if (activeWorkshopPos && !workshopModal.classList.contains('hidden')) {
    wsUiAccum += dt;
    if (wsUiAccum >= 0.35) {
      wsUiAccum = 0;
      refreshWorkshopModal();
    }
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
