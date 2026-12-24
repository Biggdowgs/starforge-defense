import {
  CHAMPIONS,
  CHAMPION_MAP,
  PRESET_DECKS,
  ARENA_BOARDS,
  COMMANDERS,
  MODES,
  getChampionSprite,
} from "./data.js";
import { GameEngine } from "./engine.js";
import { GameRenderer, preloadDeckSprites } from "./renderer.js";

const STORAGE_BEST_WAVE = "starforge_best_endless_wave";

const loadoutState = {
  deck: [...PRESET_DECKS[0].champions],
  boardId: PRESET_DECKS[0].board,
  commanderId: PRESET_DECKS[0].commander,
  modeId: "blitz",
  rarityFilter: "all",
};

let engine = null;
let renderer = null;
let rafId = 0;
let lastTs = 0;
let paused = false;
let speedMult = 1;
let resultShown = false;

const uiState = {
  selectedIdx: -1,
  dragFromIdx: -1,
  dragX: 0,
  dragY: 0,
  dragMoved: false,
  targetingMode: null, // "commander" | "swap" | null
  swapFirstIdx: -1,
};

// DOM refs
const loadoutScreen = document.getElementById("loadout-screen");
const battleScreen = document.getElementById("battle-screen");
const activeDeckEl = document.getElementById("active-deck-slots");
const deckCountEl = document.getElementById("deck-count");
const presetRowEl = document.getElementById("preset-buttons");
const modeListEl = document.getElementById("mode-list");
const boardListEl = document.getElementById("board-list");
const commanderListEl = document.getElementById("commander-list");
const rosterGridEl = document.getElementById("roster-grid");
const bestWavePill = document.getElementById("best-wave-pill");
const btnStartMatch = document.getElementById("btn-start-match");

const canvas = document.getElementById("game-canvas");
const hudWave = document.getElementById("hud-wave");
const hudHearts = document.getElementById("hud-hearts");
const hudSp = document.getElementById("hud-sp");
const hudSummonCost = document.getElementById("hud-summon-cost");
const btnSummon = document.getElementById("btn-summon");
const btnCommander = document.getElementById("btn-commander");
const hudCmdIcon = document.getElementById("hud-cmd-icon");
const hudCmdName = document.getElementById("hud-cmd-name");
const hudCmdCd = document.getElementById("hud-cmd-cd");
const btnBoardSkill = document.getElementById("btn-board-skill");
const hudBoardCd = document.getElementById("hud-board-cd");
const statusBanner = document.getElementById("status-banner");
const upgradeBar = document.getElementById("upgrade-bar");
const btnSpeed = document.getElementById("btn-speed");
const btnPause = document.getElementById("btn-pause");
const btnToDeck = document.getElementById("btn-to-deck");

const champModal = document.getElementById("champ-modal");
const champModalBody = document.getElementById("champ-modal-body");
const champModalClose = document.getElementById("champ-modal-close");

const resultModal = document.getElementById("result-modal");
const resultBadge = document.getElementById("result-badge");
const resultTitle = document.getElementById("result-title");
const resultStats = document.getElementById("result-stats");
const resultDmgList = document.getElementById("result-dmg-list");
const btnPlayAgain = document.getElementById("btn-play-again");
const btnResultDeck = document.getElementById("btn-result-deck");

function getBestWave() {
  return Number(localStorage.getItem(STORAGE_BEST_WAVE) || 0);
}

function updateBestWave(wave) {
  const prev = getBestWave();
  if (wave > prev) localStorage.setItem(STORAGE_BEST_WAVE, String(wave));
  bestWavePill.textContent = "Best Endless: Wave " + Math.max(prev, wave);
}

// ==================== LOADOUT RENDERING ====================
function renderLoadout() {
  bestWavePill.textContent = "Best Endless: Wave " + getBestWave();
  deckCountEl.textContent = String(loadoutState.deck.length);
  btnStartMatch.disabled = loadoutState.deck.length !== 5;

  // Active 5 deck slots
  activeDeckEl.innerHTML = "";
  for (let i = 0; i < 5; i++) {
    const id = loadoutState.deck[i];
    const div = document.createElement("div");
    if (id && CHAMPION_MAP[id]) {
      const c = CHAMPION_MAP[id];
      div.className = "deck-slot rarity-" + c.rarity;
      div.title = "Tap to remove " + c.name;
      div.innerHTML =
        '<img src="' + getChampionSprite(id, c.transcendent ? 7 : 5) + '" alt="' + c.name + '" />' +
        '<span class="slot-num">#' + (i + 1) + "</span>" +
        '<span class="slot-name">' + c.name + "</span>";
      div.addEventListener("click", () => {
        loadoutState.deck = loadoutState.deck.filter((x) => x !== id);
        renderLoadout();
      });
    } else {
      div.className = "deck-slot empty";
      div.textContent = "Slot " + (i + 1);
    }
    activeDeckEl.appendChild(div);
  }

  // Preset buttons
  presetRowEl.innerHTML = "";
  for (const p of PRESET_DECKS) {
    const btn = document.createElement("button");
    const isMatch = loadoutState.deck.length === 5 && p.champions.every((c, idx) => loadoutState.deck[idx] === c);
    btn.className = "preset-btn" + (isMatch ? " active" : "");
    btn.textContent = p.name;
    btn.title = p.desc;
    btn.addEventListener("click", () => {
      loadoutState.deck = [...p.champions];
      loadoutState.boardId = p.board;
      loadoutState.commanderId = p.commander;
      renderLoadout();
    });
    presetRowEl.appendChild(btn);
  }

  // Modes
  modeListEl.innerHTML = "";
  for (const m of MODES) {
    const btn = document.createElement("button");
    btn.className = "choice-chip" + (loadoutState.modeId === m.id ? " selected" : "");
    btn.innerHTML = '<div class="chip-title">' + m.name + '</div><div class="chip-desc">' + m.subtitle + "</div>";
    btn.addEventListener("click", () => {
      loadoutState.modeId = m.id;
      renderLoadout();
    });
    modeListEl.appendChild(btn);
  }

  // Arena Boards
  boardListEl.innerHTML = "";
  for (const b of ARENA_BOARDS) {
    const btn = document.createElement("button");
    btn.className = "choice-chip" + (loadoutState.boardId === b.id ? " selected" : "");
    btn.innerHTML = '<div class="chip-title">' + b.icon + " " + b.name + '</div><div class="chip-desc">' + b.desc + "</div>";
    btn.addEventListener("click", () => {
      loadoutState.boardId = b.id;
      renderLoadout();
    });
    boardListEl.appendChild(btn);
  }

  // Commanders
  commanderListEl.innerHTML = "";
  for (const cmd of COMMANDERS) {
    const btn = document.createElement("button");
    btn.className = "choice-chip" + (loadoutState.commanderId === cmd.id ? " selected" : "");
    btn.innerHTML = '<div class="chip-title">' + cmd.icon + " " + cmd.name + '</div><div class="chip-desc">' + cmd.desc + "</div>";
    btn.addEventListener("click", () => {
      loadoutState.commanderId = cmd.id;
      renderLoadout();
    });
    commanderListEl.appendChild(btn);
  }

  // Roster grid
  rosterGridEl.innerHTML = "";
  const list = loadoutState.rarityFilter === "all" ? CHAMPIONS : CHAMPIONS.filter((c) => c.rarity === loadoutState.rarityFilter);
  for (const c of list) {
    const inDeck = loadoutState.deck.includes(c.id);
    const card = document.createElement("div");
    card.className = "champ-card rarity-" + c.rarity + (inDeck ? " in-deck" : "");
    const previewStar = c.transcendent ? 7 : 5;
    card.innerHTML =
      '<div class="card-img-wrap">' +
      '<img src="' + getChampionSprite(c.id, previewStar) + '" alt="' + c.name + '" loading="lazy" />' +
      '<div class="badge-row">' +
      '<span class="rarity-tag ' + c.rarity + '">' + c.rarity + "</span>" +
      (c.transcendent ? '<span class="trans-tag">TRANSCEND</span>' : "") +
      "</div>" +
      '<button class="info-btn" title="Details">i</button>' +
      "</div>" +
      '<div class="card-body">' +
      '<div class="card-name">' + c.name + "</div>" +
      '<div class="card-role">' + c.faction + " · " + c.role + "</div>" +
      "</div>";

    card.querySelector(".info-btn").addEventListener("click", (ev) => {
      ev.stopPropagation();
      openChampionModal(c);
    });

    card.addEventListener("click", () => {
      if (inDeck) {
        loadoutState.deck = loadoutState.deck.filter((x) => x !== c.id);
      } else if (loadoutState.deck.length < 5) {
        loadoutState.deck.push(c.id);
      }
      renderLoadout();
    });
    rosterGridEl.appendChild(card);
  }
}

function openChampionModal(c) {
  const stages = [
    { label: "1★", star: 1 },
    { label: "3★", star: 3 },
    { label: "5★", star: 5 },
    { label: "7★", star: c.transcendent ? 6 : 7 },
  ];
  if (c.transcendent) stages.push({ label: "✦ Transcend", star: 7 });

  const evoHtml = stages
    .map((s) => '<div class="evo-item"><img src="' + getChampionSprite(c.id, s.star) + '" /><span>' + s.label + "</span></div>")
    .join("");
  const perksHtml = c.perks.map((p) => "<li>" + p + "</li>").join("");

  champModalBody.innerHTML =
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">' +
    '<span class="rarity-tag ' + c.rarity + '">' + c.rarity + "</span>" +
    (c.transcendent ? '<span class="trans-tag">TRANSCENDENT</span>' : "") +
    "</div>" +
    '<h2 style="font-size:19px;margin-bottom:2px;">' + c.name + "</h2>" +
    '<p style="font-size:12px;color:#94a3b8;margin-bottom:8px;">' + c.faction + " · " + c.role + "</p>" +
    '<div class="evo-strip">' + evoHtml + "</div>" +
    '<p style="font-size:13px;line-height:1.4;margin-bottom:6px;">' + c.summary + "</p>" +
    '<p style="font-size:11.5px;color:#fde047;margin-bottom:8px;">★ ' + c.starNotes + "</p>" +
    '<h3 style="font-size:12px;color:#f5b942;text-transform:uppercase;">In-Match SP Upgrades (Lv.1–Lv.5)</h3>' +
    '<ul class="perk-list">' + perksHtml + "</ul>";
  champModal.classList.remove("hidden");
}

document.querySelectorAll("#rarity-filters .filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#rarity-filters .filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    loadoutState.rarityFilter = btn.dataset.rarity;
    renderLoadout();
  });
});

champModalClose.addEventListener("click", () => champModal.classList.add("hidden"));
champModal.addEventListener("click", (e) => {
  if (e.target === champModal) champModal.classList.add("hidden");
});

// ==================== BATTLE LIFECYCLE ====================
function startBattle() {
  if (loadoutState.deck.length !== 5) return;
  preloadDeckSprites(loadoutState.deck);
  engine = new GameEngine({
    deck: loadoutState.deck,
    boardId: loadoutState.boardId,
    commanderId: loadoutState.commanderId,
    modeId: loadoutState.modeId,
  });
  paused = false;
  resultShown = false;
  resetInteraction();

  loadoutScreen.classList.remove("active");
  battleScreen.classList.add("active");
  resultModal.classList.add("hidden");

  if (!renderer) renderer = new GameRenderer(canvas);
  renderer.resize();

  // Setup commander & Quantum Core buttons
  hudCmdIcon.textContent = engine.commanderDef.icon;
  hudCmdName.textContent = engine.commanderDef.name;
  if (engine.boardId === "quantum-core") {
    btnBoardSkill.classList.remove("hidden");
  } else {
    btnBoardSkill.classList.add("hidden");
  }

  buildUpgradeBar();
  syncHud();
  lastTs = performance.now();
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(loop);
}

function resetInteraction() {
  uiState.selectedIdx = -1;
  uiState.dragFromIdx = -1;
  uiState.dragMoved = false;
  uiState.targetingMode = null;
  uiState.swapFirstIdx = -1;
  btnCommander.classList.remove("targeting");
  btnBoardSkill.classList.remove("targeting");
}

function buildUpgradeBar() {
  upgradeBar.innerHTML = "";
  for (const id of engine.deck) {
    const c = CHAMPION_MAP[id];
    const btn = document.createElement("button");
    btn.className = "upg-card";
    btn.dataset.champId = id;
    btn.innerHTML =
      '<img class="upg-thumb" src="' + getChampionSprite(id, c.transcendent ? 7 : 5) + '" alt="' + c.name + '" />' +
      '<span class="upg-lv">Lv.1</span>' +
      '<span class="upg-cost">100 SP</span>';
    btn.addEventListener("click", () => {
      if (engine && engine.upgradeChampion(id)) syncHud();
    });
    upgradeBar.appendChild(btn);
  }
}

function syncHud() {
  if (!engine) return;
  hudWave.textContent = engine.modeId === "blitz" ? engine.wave + "/10" : String(engine.wave);
  hudHearts.textContent = "❤️".repeat(engine.lives) + "🖤".repeat(Math.max(0, 3 - engine.lives));
  hudSp.textContent = String(Math.floor(engine.sp));

  const summonCost = engine.getSummonCost();
  hudSummonCost.textContent = String(summonCost);
  const hasSpace = engine.grid.some((x) => !x);
  btnSummon.disabled = !hasSpace || engine.sp < summonCost;

  // Commander cooldown
  if (engine.commanderCd > 0) {
    hudCmdCd.textContent = Math.ceil(engine.commanderCd) + "s";
    btnCommander.disabled = true;
  } else {
    hudCmdCd.textContent = uiState.targetingMode === "commander" ? "TAP UNIT" : "READY";
    btnCommander.disabled = false;
  }

  // Board skill cooldown (Quantum Core)
  if (engine.boardId === "quantum-core") {
    if (engine.boardSkillCd > 0) {
      hudBoardCd.textContent = Math.ceil(engine.boardSkillCd) + "s";
      btnBoardSkill.disabled = true;
    } else {
      hudBoardCd.textContent = uiState.targetingMode === "swap" ? "TAP 2 TILES" : "READY";
      btnBoardSkill.disabled = false;
    }
  }

  // Banner
  if (engine.bannerText) {
    statusBanner.textContent = engine.bannerText;
    statusBanner.classList.remove("hidden");
  } else {
    statusBanner.classList.add("hidden");
  }

  // Upgrade cards
  upgradeBar.querySelectorAll(".upg-card").forEach((btn) => {
    const id = btn.dataset.champId;
    const lv = engine.levels[id] || 1;
    const cost = engine.getUpgradeCost(id);
    btn.querySelector(".upg-lv").textContent = "Lv." + lv;
    btn.querySelector(".upg-cost").textContent = cost ? cost + " SP" : "MAX";
    btn.classList.toggle("can-afford", Boolean(cost && engine.sp >= cost));
    btn.classList.toggle("maxed", !cost);
  });
}

function showResultModal() {
  resultShown = true;
  if (engine.modeId === "endless") updateBestWave(engine.wave);
  const won = engine.status === "victory";
  resultBadge.textContent = won ? "VICTORY" : "DEFEAT";
  resultTitle.textContent = won ? "Quick Blitz Conquered!" : "Reached Wave " + engine.wave;

  resultStats.innerHTML =
    '<div class="stat-box"><div class="val">' + engine.wave + '</div><div class="lbl">Wave</div></div>' +
    '<div class="stat-box"><div class="val">' + engine.peakStar + '★</div><div class="lbl">Peak Star</div></div>' +
    '<div class="stat-box"><div class="val">' + engine.transcendentCount + '</div><div class="lbl">Transcendents</div></div>';

  const entries = Object.entries(engine.damageByChamp).sort((a, b) => b[1] - a[1]);
  resultDmgList.innerHTML = entries
    .map(([id, dmg]) => {
      const name = CHAMPION_MAP[id] ? CHAMPION_MAP[id].name : id;
      return '<div class="dmg-row"><span>' + name + "</span><strong>" + Math.round(dmg).toLocaleString() + " DMG</strong></div>";
    })
    .join("");
  resultModal.classList.remove("hidden");
}

function loop(ts) {
  const rawDt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (engine && !paused) {
    if (engine.status === "playing") {
      const steps = speedMult;
      for (let s = 0; s < steps; s++) engine.update(rawDt);
      syncHud();
    } else if (!resultShown) {
      syncHud();
      showResultModal();
    }
  }
  if (engine && renderer) renderer.draw(engine, uiState);
  rafId = requestAnimationFrame(loop);
}

// ==================== BOARD POINTER INPUT (DRAG + TAP-TO-MERGE) ====================
function getCanvasCoords(ev) {
  const rect = canvas.getBoundingClientRect();
  return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
}

canvas.addEventListener("pointerdown", (ev) => {
  if (!engine || engine.status !== "playing") return;
  canvas.setPointerCapture(ev.pointerId);
  const pt = getCanvasCoords(ev);
  const idx = renderer.hitTestTile(pt.x, pt.y);
  if (idx < 0) {
    uiState.selectedIdx = -1;
    return;
  }

  // Commander targeting (Downgrader / Shatter)
  if (uiState.targetingMode === "commander") {
    if (engine.useCommander(idx)) {
      resetInteraction();
      syncHud();
    }
    return;
  }

  // Quantum Core tile swap targeting
  if (uiState.targetingMode === "swap") {
    if (uiState.swapFirstIdx < 0) {
      uiState.swapFirstIdx = idx;
    } else {
      engine.swapTiles(uiState.swapFirstIdx, idx);
      resetInteraction();
      syncHud();
    }
    return;
  }

  // Tap-to-merge if another tile was already selected
  if (uiState.selectedIdx >= 0 && uiState.selectedIdx !== idx && engine.canMerge(uiState.selectedIdx, idx)) {
    engine.merge(uiState.selectedIdx, idx);
    uiState.selectedIdx = -1;
    syncHud();
    return;
  }

  if (engine.grid[idx]) {
    uiState.dragFromIdx = idx;
    uiState.dragX = pt.x;
    uiState.dragY = pt.y;
    uiState.dragMoved = false;
  } else {
    uiState.selectedIdx = -1;
  }
});

canvas.addEventListener("pointermove", (ev) => {
  if (uiState.dragFromIdx < 0) return;
  const pt = getCanvasCoords(ev);
  if (Math.hypot(pt.x - uiState.dragX, pt.y - uiState.dragY) > 6) uiState.dragMoved = true;
  uiState.dragX = pt.x;
  uiState.dragY = pt.y;
});

canvas.addEventListener("pointerup", (ev) => {
  if (uiState.dragFromIdx < 0) return;
  const pt = getCanvasCoords(ev);
  const dropIdx = renderer.hitTestTile(pt.x, pt.y);
  const fromIdx = uiState.dragFromIdx;
  uiState.dragFromIdx = -1;

  if (dropIdx >= 0 && dropIdx !== fromIdx && engine.canMerge(fromIdx, dropIdx)) {
    engine.merge(fromIdx, dropIdx);
    uiState.selectedIdx = -1;
    syncHud();
  } else if (!uiState.dragMoved) {
    uiState.selectedIdx = uiState.selectedIdx === fromIdx ? -1 : fromIdx;
  }
});

// ==================== BUTTON WIRING ====================
btnStartMatch.addEventListener("click", startBattle);
btnSummon.addEventListener("click", () => {
  if (engine && engine.summon()) syncHud();
});

btnCommander.addEventListener("click", () => {
  if (!engine || engine.commanderCd > 0) return;
  if (engine.commanderDef.needsTile) {
    const next = uiState.targetingMode === "commander" ? null : "commander";
    resetInteraction();
    uiState.targetingMode = next;
    if (next) btnCommander.classList.add("targeting");
    syncHud();
  } else {
    engine.useCommander();
    syncHud();
  }
});

btnBoardSkill.addEventListener("click", () => {
  if (!engine || engine.boardSkillCd > 0) return;
  const next = uiState.targetingMode === "swap" ? null : "swap";
  resetInteraction();
  uiState.targetingMode = next;
  if (next) btnBoardSkill.classList.add("targeting");
  syncHud();
});

btnSpeed.addEventListener("click", () => {
  speedMult = speedMult === 1 ? 2 : 1;
  btnSpeed.textContent = speedMult + "×";
  btnSpeed.classList.toggle("active", speedMult === 2);
});

btnPause.addEventListener("click", () => {
  paused = !paused;
  btnPause.textContent = paused ? "▶" : "⏸";
  btnPause.classList.toggle("active", paused);
});

function returnToDeck() {
  cancelAnimationFrame(rafId);
  engine = null;
  battleScreen.classList.remove("active");
  resultModal.classList.add("hidden");
  loadoutScreen.classList.add("active");
  renderLoadout();
}

btnToDeck.addEventListener("click", returnToDeck);
btnResultDeck.addEventListener("click", returnToDeck);
btnPlayAgain.addEventListener("click", startBattle);

window.addEventListener("resize", () => {
  if (renderer) renderer.resize();
});

// Initial render
renderLoadout();