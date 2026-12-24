import {
  CHAMPIONS,
  CHAMPION_MAP,
  TRANSCENDENT_MODES,
  PRESET_DECKS,
  ARENA_BOARDS,
  COMMANDERS,
  MODES,
  AI_DIFFICULTIES,
  COOP_PARTNERS,
  getChampionSprite,
  getCounterpartId,
  getActiveDeckSynergies,
  getChampionSynergyPartners,
} from "./data.js";
import { MatchController } from "./engine.js";
import { GameRenderer, preloadDeckSprites } from "./renderer.js";

const STORAGE_BEST_WAVE = "starforge_best_endless_wave";
const STORAGE_BEST_COOP = "starforge_best_coop_wave";
const STORAGE_PROGRESSION = "starforge_progression_v1";

function loadProgression() {
  try {
    const raw = localStorage.getItem(STORAGE_PROGRESSION);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        sandbox: parsed.sandbox !== undefined ? Boolean(parsed.sandbox) : true,
        gold: typeof parsed.gold === "number" ? parsed.gold : 1200,
        levels: parsed.levels && typeof parsed.levels === "object" ? parsed.levels : {},
      };
    }
  } catch (_e) {}
  return { sandbox: true, gold: 1200, levels: {} };
}

const progression = loadProgression();

function saveProgression() {
  try {
    localStorage.setItem(STORAGE_PROGRESSION, JSON.stringify(progression));
  } catch (_e) {}
}

function getCardLevel(id) {
  return Math.max(1, Math.min(10, Number(progression.levels[id] || 1)));
}

function getCardUpgradeCost(c, curLv) {
  if (curLv >= 10) return null;
  const base = c.rarity === "transcendent" ? 250 : c.rarity === "legendary" ? 180 : c.rarity === "rare" ? 120 : 80;
  return base * curLv;
}

function isChampionUnlocked(c) {
  if (progression.sandbox) return true;
  if (!c.isTranscendentCard) return true;
  return getCardLevel(c.baseId) >= 10;
}

const loadoutState = {
  deck: [...PRESET_DECKS[0].champions],
  boardId: PRESET_DECKS[0].board,
  commanderId: PRESET_DECKS[0].commander,
  modeId: "blitz",
  aiDifficulty: "normal",
  coopPartnerId: "support",
  rarityFilter: "all",
  selectedSynergyId: null,
};

let match = null;
let renderer = null;
let rafId = 0;
let lastTs = 0;
let paused = false;
let speedMult = 1;
let resultShown = false;
let toastTimer = 0;
let modalParticleRaf = 0;

const uiState = {
  selectedIdx: -1,
  dragFromIdx: -1,
  dragX: 0,
  dragY: 0,
  dragMoved: false,
  targetingMode: null,
  swapFirstIdx: -1,
};

const loadoutScreen = document.getElementById("loadout-screen");
const battleScreen = document.getElementById("battle-screen");
const activeDeckEl = document.getElementById("active-deck-slots");
const deckSynergyBarEl = document.getElementById("deck-synergy-bar");
const deckToastEl = document.getElementById("deck-toast");
const deckCountEl = document.getElementById("deck-count");
const presetRowEl = document.getElementById("preset-buttons");
const modeListEl = document.getElementById("mode-list");
const modeSubEl = document.getElementById("mode-suboptions");
const boardListEl = document.getElementById("board-list");
const commanderListEl = document.getElementById("commander-list");
const rosterGridEl = document.getElementById("roster-grid");
const rosterTitleEl = document.getElementById("roster-title");
const bestWavePill = document.getElementById("best-wave-pill");
const btnProgMode = document.getElementById("btn-prog-mode");
const goldPill = document.getElementById("gold-pill");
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

function showDeckToast(msg) {
  if (!deckToastEl) return;
  deckToastEl.textContent = msg;
  deckToastEl.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => deckToastEl.classList.add("hidden"), 3200);
}

function getBestWave(key) {
  return Number(localStorage.getItem(key) || 0);
}

function updateBestPill() {
  const endW = getBestWave(STORAGE_BEST_WAVE);
  const coopW = getBestWave(STORAGE_BEST_COOP);
  bestWavePill.textContent = coopW > 0 ? "Endless W" + endW + " • Co-op W" + coopW : "Best Endless: Wave " + endW;
}

function saveBestWave(key, wave) {
  if (wave > getBestWave(key)) localStorage.setItem(key, String(wave));
  updateBestPill();
}

function sanitizeDeckForProgression() {
  if (progression.sandbox) return;
  let swapped = false;
  loadoutState.deck = loadoutState.deck.map((id) => {
    const c = CHAMPION_MAP[id];
    if (c && !isChampionUnlocked(c)) {
      swapped = true;
      return c.baseId;
    }
    return id;
  });
  // Deduplicate if base was already present
  loadoutState.deck = [...new Set(loadoutState.deck)];
  if (swapped) showDeckToast("Progression Mode: Locked Transcendents swapped to Base cards (max Base to Lv.10 to unlock).");
}

function renderProgressionHeader() {
  if (progression.sandbox) {
    btnProgMode.textContent = "🧪 Sandbox: ON";
    btnProgMode.className = "prog-toggle-pill sandbox";
    goldPill.classList.add("hidden");
  } else {
    btnProgMode.textContent = "🏆 Progression Mode";
    btnProgMode.className = "prog-toggle-pill progression";
    goldPill.textContent = "🪙 " + progression.gold.toLocaleString();
    goldPill.classList.remove("hidden");
  }
  const unlockedCount = CHAMPIONS.filter((c) => isChampionUnlocked(c)).length;
  rosterTitleEl.textContent = "Champion Roster (" + unlockedCount + "/25 Unlocked)";
}

function renderSynergyBar() {
  const activeSyns = getActiveDeckSynergies(loadoutState.deck);
  deckSynergyBarEl.innerHTML = "";
  if (activeSyns.length === 0) {
    const hint = document.createElement("span");
    hint.className = "synergy-empty-hint";
    hint.textContent = "Tip: Mix Fire + Ice, Venom + Freeze, Aura + Carry, or Aurelia + Mimelle + Cassia to activate Deck Synergies!";
    deckSynergyBarEl.appendChild(hint);
    loadoutState.selectedSynergyId = null;
    return;
  }

  for (const syn of activeSyns) {
    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "synergy-pill";
    pill.style.setProperty("--syn-color", syn.color);
    pill.title = syn.desc;
    pill.innerHTML = "<span>" + syn.icon + "</span><span>" + syn.name + "</span>";
    pill.addEventListener("click", () => {
      loadoutState.selectedSynergyId = loadoutState.selectedSynergyId === syn.id ? null : syn.id;
      renderSynergyBar();
    });
    deckSynergyBarEl.appendChild(pill);
  }

  const chosen = activeSyns.find((s) => s.id === loadoutState.selectedSynergyId);
  if (chosen) {
    const box = document.createElement("div");
    box.className = "synergy-detail-box";
    box.style.borderLeftColor = chosen.color;
    box.innerHTML = "<strong>" + chosen.icon + " " + chosen.name + ":</strong> " + chosen.desc;
    deckSynergyBarEl.appendChild(box);
  }
}

function renderLoadout() {
  updateBestPill();
  renderProgressionHeader();
  deckCountEl.textContent = String(loadoutState.deck.length);
  btnStartMatch.disabled = loadoutState.deck.length !== 5;

  activeDeckEl.innerHTML = "";
  for (let i = 0; i < 5; i++) {
    const id = loadoutState.deck[i];
    const div = document.createElement("div");
    if (id && CHAMPION_MAP[id]) {
      const c = CHAMPION_MAP[id];
      div.className = "deck-slot rarity-" + c.rarity;
      div.title = "Tap to remove " + c.name;
      div.innerHTML =
        '<img src="' + getChampionSprite(id, c.isTranscendentCard ? 7 : 5) + '" alt="' + c.name + '" />' +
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

  renderSynergyBar();

  presetRowEl.innerHTML = "";
  for (const p of PRESET_DECKS) {
    const btn = document.createElement("button");
    const isMatch = loadoutState.deck.length === 5 && p.champions.every((c, idx) => loadoutState.deck[idx] === c);
    btn.className = "preset-btn" + (isMatch ? " active" : "");
    btn.textContent = p.name;
    btn.title = p.desc;
    btn.addEventListener("click", () => {
      if (!progression.sandbox && p.champions.some((id) => !isChampionUnlocked(CHAMPION_MAP[id]))) {
        progression.sandbox = true;
        saveProgression();
        showDeckToast("Enabled Sandbox Mode so you can test " + p.name + " right away!");
      }
      loadoutState.deck = [...p.champions];
      loadoutState.boardId = p.board;
      loadoutState.commanderId = p.commander;
      renderLoadout();
    });
    presetRowEl.appendChild(btn);
  }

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

  modeSubEl.innerHTML = "";
  if (loadoutState.modeId === "pvp") {
    modeSubEl.classList.remove("hidden");
    modeSubEl.innerHTML = '<div class="subopt-label">AI Opponent Difficulty</div><div class="subopt-grid" id="subopt-grid"></div>';
    const grid = modeSubEl.querySelector("#subopt-grid");
    for (const d of AI_DIFFICULTIES) {
      const btn = document.createElement("button");
      btn.className = "choice-chip" + (loadoutState.aiDifficulty === d.id ? " selected" : "");
      btn.innerHTML = '<div class="chip-title">' + d.icon + " " + d.name + '</div><div class="chip-desc">' + d.desc + "</div>";
      btn.addEventListener("click", () => {
        loadoutState.aiDifficulty = d.id;
        renderLoadout();
      });
      grid.appendChild(btn);
    }
  } else if (loadoutState.modeId === "coop") {
    modeSubEl.classList.remove("hidden");
    modeSubEl.innerHTML = '<div class="subopt-label">Choose AI Co-op Partner</div><div class="subopt-grid" id="subopt-grid"></div>';
    const grid = modeSubEl.querySelector("#subopt-grid");
    for (const p of COOP_PARTNERS) {
      const btn = document.createElement("button");
      btn.className = "choice-chip" + (loadoutState.coopPartnerId === p.id ? " selected" : "");
      btn.innerHTML = '<div class="chip-title">' + p.icon + " " + p.name + '</div><div class="chip-desc">' + p.desc + "</div>";
      btn.addEventListener("click", () => {
        loadoutState.coopPartnerId = p.id;
        renderLoadout();
      });
      grid.appendChild(btn);
    }
  } else {
    modeSubEl.classList.add("hidden");
  }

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

  rosterGridEl.innerHTML = "";
  const list = loadoutState.rarityFilter === "all" ? CHAMPIONS : CHAMPIONS.filter((c) => c.rarity === loadoutState.rarityFilter);
  for (const c of list) {
    const inDeck = loadoutState.deck.includes(c.id);
    const unlocked = isChampionUnlocked(c);
    const cardLv = getCardLevel(c.id);
    const card = document.createElement("div");
    card.className = "champ-card rarity-" + c.rarity + (inDeck ? " in-deck" : "") + (!unlocked ? " locked" : "");
    const previewStar = c.isTranscendentCard ? 7 : 5;
    const baseName = c.baseId && CHAMPION_MAP[c.baseId] ? CHAMPION_MAP[c.baseId].name : "";
    card.innerHTML =
      '<div class="card-img-wrap">' +
      '<img src="' + getChampionSprite(c.id, previewStar) + '" alt="' + c.name + '" loading="lazy" />' +
      '<div class="badge-row">' +
      '<span class="rarity-tag ' + c.rarity + '">' + (c.isTranscendentCard ? "✦ TRANSCEND" : c.rarity) + "</span>" +
      (!c.isTranscendentCard && c.transcendentId ? '<span class="trans-tag">HAS ✦</span>' : "") +
      "</div>" +
      (!progression.sandbox ? '<span class="card-lv-badge">Lv.' + cardLv + "</span>" : "") +
      (!unlocked ? '<div class="lock-overlay"><span class="lock-ico">🔒</span><span>Max ' + baseName + " Lv.10</span></div>" : "") +
      '<button class="info-btn" title="2.5D Preview & Details">i</button>' +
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
      if (!unlocked) {
        showDeckToast("🔒 Unlock " + c.name + " by upgrading " + baseName + " to Lv.10 (or toggle Sandbox ON)!");
        openChampionModal(c);
        return;
      }
      if (inDeck) {
        loadoutState.deck = loadoutState.deck.filter((x) => x !== c.id);
      } else {
        const counterpart = getCounterpartId(c.id);
        if (counterpart && loadoutState.deck.includes(counterpart)) {
          const cpIdx = loadoutState.deck.indexOf(counterpart);
          loadoutState.deck[cpIdx] = c.id;
          showDeckToast("Swapped " + CHAMPION_MAP[counterpart].name + " → " + c.name + " (cannot equip both Base & Transcendent).");
        } else if (loadoutState.deck.length < 5) {
          loadoutState.deck.push(c.id);
        } else {
          showDeckToast("Deck is full (5/5). Tap a slot above to make room.");
        }
      }
      renderLoadout();
    });
    rosterGridEl.appendChild(card);
  }
}

// ==================== 2.5D ANIMATED CHAMPION MODAL ====================
function stopModalParticles() {
  if (modalParticleRaf) {
    cancelAnimationFrame(modalParticleRaf);
    modalParticleRaf = 0;
  }
}

function closeChampionModal() {
  stopModalParticles();
  champModal.classList.add("hidden");
}

function getParticleTheme(c, modeColor = null) {
  if (modeColor) return { colors: [modeColor, "#fde047", "#e879f9"], shape: "star", dirY: -0.45 };
  if (c.isTranscendentCard) return { colors: ["#e879f9", "#fde047", "#38bdf8"], shape: "star", dirY: -0.5 };
  switch (c.faction) {
    case "Arcane": return { colors: ["#ff6b35", "#fb923c", "#fde047"], shape: "ember", dirY: -0.65 };
    case "Nature": return { colors: ["#7dd3fc", "#4ade80", "#a3e635"], shape: "petal", dirY: 0.38 };
    case "Tech": return { colors: ["#38bdf8", "#22d3ee", "#ffd166"], shape: "spark", dirY: -0.3 };
    case "Order": return { colors: ["#fde047", "#f5b942", "#e2e8f0"], shape: "star", dirY: -0.4 };
    case "Chaos": return { colors: ["#c084fc", "#f43f5e", "#a855f7"], shape: "wisp", dirY: -0.5 };
    default: return { colors: [c.color, "#fde047"], shape: "ember", dirY: -0.4 };
  }
}

function startStageParticles(backCanvas, frontCanvas, theme) {
  stopModalParticles();
  const w = 210;
  const h = 256;
  backCanvas.width = w;
  backCanvas.height = h;
  frontCanvas.width = w;
  frontCanvas.height = h;
  const bCtx = backCanvas.getContext("2d");
  const fCtx = frontCanvas.getContext("2d");

  const makePool = (count, sizeMin, sizeMax) =>
    Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.45,
      vy: theme.dirY * (0.5 + Math.random() * 0.9),
      r: sizeMin + Math.random() * (sizeMax - sizeMin),
      alpha: 0.35 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      color: theme.colors[Math.floor(Math.random() * theme.colors.length)],
    }));

  const backPool = makePool(18, 1.5, 3.6);
  const frontPool = makePool(12, 1.8, 4.2);

  function drawPool(ctx, pool, t) {
    ctx.clearRect(0, 0, w, h);
    for (const p of pool) {
      p.x += p.vx + Math.sin(t * 1.8 + p.phase) * 0.22;
      p.y += p.vy;
      if (p.y < -8) { p.y = h + 8; p.x = Math.random() * w; }
      if (p.y > h + 8) { p.y = -8; p.x = Math.random() * w; }
      if (p.x < -8) p.x = w + 8;
      if (p.x > w + 8) p.x = -8;

      const twinkle = 0.65 + 0.35 * Math.sin(t * 4 + p.phase);
      ctx.save();
      ctx.globalAlpha = p.alpha * twinkle;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 7;

      if (theme.shape === "star") {
        ctx.translate(p.x, p.y);
        ctx.rotate(t + p.phase);
        ctx.beginPath();
        ctx.moveTo(0, -p.r * 1.5);
        ctx.lineTo(p.r * 0.45, -p.r * 0.45);
        ctx.lineTo(p.r * 1.5, 0);
        ctx.lineTo(p.r * 0.45, p.r * 0.45);
        ctx.lineTo(0, p.r * 1.5);
        ctx.lineTo(-p.r * 0.45, p.r * 0.45);
        ctx.lineTo(-p.r * 1.5, 0);
        ctx.lineTo(-p.r * 0.45, -p.r * 0.45);
        ctx.closePath();
        ctx.fill();
      } else if (theme.shape === "spark") {
        ctx.fillRect(p.x - p.r * 0.5, p.y - p.r * 1.4, p.r, p.r * 2.8);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  let t = 0;
  function tick() {
    t += 0.02;
    drawPool(bCtx, backPool, t);
    drawPool(fCtx, frontPool, t);
    modalParticleRaf = requestAnimationFrame(tick);
  }
  modalParticleRaf = requestAnimationFrame(tick);
}

function openChampionModal(c, initialStar = null) {
  stopModalParticles();
  const isTrans = Boolean(c.isTranscendentCard);
  const tModes = TRANSCENDENT_MODES[c.id] || null;
  let previewStar = initialStar || (isTrans ? 7 : 5);
  let activeModeIdx = 0;

  const partners = getChampionSynergyPartners(c.id);
  const perksHtml = c.perks.map((p) => "<li>" + p + "</li>").join("");

  const cardLv = getCardLevel(c.id);
  const unlocked = isChampionUnlocked(c);
  const upgCost = getCardUpgradeCost(c, cardLv);
  const baseDef = c.baseId ? CHAMPION_MAP[c.baseId] : null;
  const baseLv = c.baseId ? getCardLevel(c.baseId) : 0;

  let progHtml = "";
  if (!unlocked && baseDef) {
    progHtml =
      '<div class="prog-upgrade-box">' +
      '<div><strong>🔒 Transcendent Locked</strong><br/><span style="color:#94a3b8;">Upgrade ' + baseDef.name + " to Lv.10 (" + baseLv + "/10) to unlock!</span></div>" +
      '<button class="prog-upgrade-btn" id="btn-jump-base">View Base</button>' +
      "</div>";
  } else {
    progHtml =
      '<div class="prog-upgrade-box">' +
      '<div><strong>Card Skill Level: Lv.' + cardLv + '/10</strong><br/><span style="color:#94a3b8;">+' + ((cardLv - 1) * 3) + '% Base DMG' + (progression.sandbox ? " (Sandbox: All Unlocked)" : " • 🪙 " + progression.gold.toLocaleString()) + "</span></div>" +
      (upgCost
        ? '<button class="prog-upgrade-btn" id="btn-upgrade-card"' + (progression.gold < upgCost ? " disabled" : "") + ">Upgrade 🪙 " + upgCost + "</button>"
        : '<span style="color:#4ade80;font-weight:900;font-size:11px;">✦ MAX LV.10</span>') +
      "</div>";
  }

  let stageButtonsHtml = "";
  if (isTrans && tModes) {
    stageButtonsHtml =
      tModes
        .map(
          (m, idx) =>
            '<button class="stage-pill-btn' + (idx === 0 ? " active" : "") + '" data-mode-idx="' + idx + '" style="border-color:' + m.color + ';">' +
            m.icon + " " + m.name +
            "</button>"
        )
        .join("") +
      '<button class="stage-pill-btn" id="btn-view-base-card">← Base Form</button>';
  } else {
    const stages = [
      { label: "1★", star: 1 },
      { label: "3★", star: 3 },
      { label: "5★", star: 5 },
      { label: "7★", star: 7 },
    ];
    stageButtonsHtml = stages
      .map(
        (s) =>
          '<button class="stage-pill-btn' + (s.star === previewStar ? " active" : "") + '" data-star="' + s.star + '">' + s.label + "</button>"
      )
      .join("");
    if (c.transcendentId && CHAMPION_MAP[c.transcendentId]) {
      stageButtonsHtml += '<button class="stage-pill-btn trans-jump" id="btn-view-trans-card">✦ View Transcendent</button>';
    }
  }

  const dualModeHtml = tModes
    ? '<div class="dual-mode-box" id="dual-mode-box"><strong>' + tModes[0].icon + " Dual-Mode Twist (" + tModes[0].name + "):</strong> " + tModes[0].desc + "</div>"
    : "";

  const partnerHtml = partners.length > 0
    ? '<div class="partner-section"><h3 style="font-size:12px;color:#34d399;text-transform:uppercase;">Plays Great With (Deck Synergies)</h3><div class="partner-chips">' +
      partners
        .map((p) => {
          const pc = CHAMPION_MAP[p.id];
          if (!pc) return "";
          const synNames = p.synergies.map((s) => s.icon + " " + s.name).join(", ");
          return (
            '<button class="partner-chip" data-partner-id="' + pc.id + '" title="' + synNames + '">' +
            '<img src="' + getChampionSprite(pc.id, pc.isTranscendentCard ? 7 : 5) + '" alt="' + pc.name + '" />' +
            '<span>' + pc.name + "</span>" +
            "</button>"
          );
        })
        .join("") +
      "</div></div>"
    : "";

  const accentColor = isTrans && tModes ? tModes[0].color : c.color;

  champModalBody.innerHTML =
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">' +
    '<span class="rarity-tag ' + c.rarity + '">' + (isTrans ? "✦ TRANSCENDENT" : c.rarity) + "</span>" +
    '<span style="font-size:11px;color:#94a3b8;">' + c.faction + " · " + c.role + "</span>" +
    "</div>" +
    '<h2 style="font-size:19px;margin-bottom:2px;">' + c.name + "</h2>" +
    '<div class="stage-25d-wrap">' +
    '<div class="stage-25d-card' + (isTrans ? " is-trans" : "") + '" id="stage-25d-card" style="--stage-accent:' + accentColor + ';--stage-glow:' + accentColor + '66;">' +
    '<div class="stage-layer stage-backdrop"></div>' +
    '<canvas class="stage-layer stage-particles-back" id="stage-p-back"></canvas>' +
    '<div class="stage-layer stage-aura-ring"></div>' +
    '<div class="stage-layer stage-portrait-box"><img class="stage-portrait-img" id="stage-portrait-img" src="' + getChampionSprite(c.id, previewStar) + '" alt="' + c.name + '" /></div>' +
    '<div class="stage-layer stage-sheen" id="stage-sheen"></div>' +
    '<canvas class="stage-layer stage-particles-front" id="stage-p-front"></canvas>' +
    '<div class="stage-layer stage-frame"></div>' +
    '<div class="stage-badge-bottom" id="stage-badge-bottom">' + (isTrans ? "✦ TRANSCENDENT • " + tModes[0].icon + " " + tModes[0].name : previewStar + "★ Evolution • Drag to Tilt") + "</div>" +
    "</div>" +
    "</div>" +
    '<div class="stage-toggle-row" id="stage-toggle-row">' + stageButtonsHtml + "</div>" +
    dualModeHtml +
    progHtml +
    '<p style="font-size:13px;line-height:1.4;margin-bottom:6px;">' + c.summary + "</p>" +
    '<p style="font-size:11.5px;color:#fde047;margin-bottom:8px;">★ ' + c.starNotes + "</p>" +
    '<h3 style="font-size:12px;color:#f5b942;text-transform:uppercase;">In-Match SP Upgrades (Lv.1–Lv.5)</h3>' +
    '<ul class="perk-list">' + perksHtml + "</ul>" +
    partnerHtml;

  champModal.classList.remove("hidden");

  // Wire 2.5D pointer/touch parallax tilt
  const cardEl = document.getElementById("stage-25d-card");
  const backCanvas = document.getElementById("stage-p-back");
  const frontCanvas = document.getElementById("stage-p-front");
  const portraitImg = document.getElementById("stage-portrait-img");
  const badgeEl = document.getElementById("stage-badge-bottom");

  function handleTilt(ev) {
    const rect = cardEl.getBoundingClientRect();
    const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((ev.clientY - rect.top) / rect.height) * 2 - 1;
    const rotY = Math.max(-15, Math.min(15, nx * 14));
    const rotX = Math.max(-15, Math.min(15, -ny * 14));
    const angle = Math.round(125 + nx * 35);
    cardEl.style.transform = "rotateX(" + rotX.toFixed(1) + "deg) rotateY(" + rotY.toFixed(1) + "deg)";
    cardEl.style.setProperty("--sheen-angle", angle + "deg");
  }
  function resetTilt() {
    cardEl.style.transform = "rotateX(0deg) rotateY(0deg)";
    cardEl.style.setProperty("--sheen-angle", "125deg");
  }
  cardEl.addEventListener("pointermove", handleTilt);
  cardEl.addEventListener("pointerdown", handleTilt);
  cardEl.addEventListener("pointerleave", resetTilt);
  cardEl.addEventListener("pointerup", resetTilt);

  startStageParticles(backCanvas, frontCanvas, getParticleTheme(c, isTrans && tModes ? tModes[0].color : null));

  // Wire stage toggle buttons
  champModalBody.querySelectorAll("[data-star]").forEach((btn) => {
    btn.addEventListener("click", () => {
      previewStar = Number(btn.dataset.star);
      portraitImg.src = getChampionSprite(c.id, previewStar);
      badgeEl.textContent = previewStar + "★ Evolution • Drag to Tilt";
      champModalBody.querySelectorAll("[data-star]").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  // Wire Transcendent Dual-Mode preview pills
  champModalBody.querySelectorAll("[data-mode-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeModeIdx = Number(btn.dataset.modeIdx);
      const m = tModes[activeModeIdx];
      cardEl.style.setProperty("--stage-accent", m.color);
      cardEl.style.setProperty("--stage-glow", m.color + "66");
      badgeEl.textContent = "✦ TRANSCENDENT • " + m.icon + " " + m.name;
      const box = document.getElementById("dual-mode-box");
      if (box) box.innerHTML = "<strong>" + m.icon + " Dual-Mode Twist (" + m.name + "):</strong> " + m.desc;
      champModalBody.querySelectorAll("[data-mode-idx]").forEach((b) => b.classList.toggle("active", b === btn));
      startStageParticles(backCanvas, frontCanvas, getParticleTheme(c, m.color));
    });
  });

  // Jump between Base & Transcendent cards
  const btnViewTrans = document.getElementById("btn-view-trans-card");
  if (btnViewTrans) {
    btnViewTrans.addEventListener("click", () => openChampionModal(CHAMPION_MAP[c.transcendentId]));
  }
  const btnViewBase = document.getElementById("btn-view-base-card") || document.getElementById("btn-jump-base");
  if (btnViewBase && baseDef) {
    btnViewBase.addEventListener("click", () => openChampionModal(baseDef));
  }

  // Upgrade Card Lv.1-10
  const btnUpgradeCard = document.getElementById("btn-upgrade-card");
  if (btnUpgradeCard && upgCost) {
    btnUpgradeCard.addEventListener("click", () => {
      if (progression.gold < upgCost) return;
      progression.gold -= upgCost;
      progression.levels[c.id] = cardLv + 1;
      saveProgression();
      renderLoadout();
      openChampionModal(c, previewStar);
    });
  }

  // Partner chips
  champModalBody.querySelectorAll("[data-partner-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = CHAMPION_MAP[btn.dataset.partnerId];
      if (target) openChampionModal(target);
    });
  });
}

btnProgMode.addEventListener("click", () => {
  progression.sandbox = !progression.sandbox;
  saveProgression();
  sanitizeDeckForProgression();
  renderLoadout();
});

document.querySelectorAll("#rarity-filters .filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#rarity-filters .filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    loadoutState.rarityFilter = btn.dataset.rarity;
    renderLoadout();
  });
});

champModalClose.addEventListener("click", closeChampionModal);
champModal.addEventListener("click", (e) => { if (e.target === champModal) closeChampionModal(); });

function startBattle() {
  if (loadoutState.deck.length !== 5) return;
  closeChampionModal();
  const cardLevels = progression.sandbox ? {} : progression.levels;
  match = new MatchController({
    deck: loadoutState.deck,
    boardId: loadoutState.boardId,
    commanderId: loadoutState.commanderId,
    modeId: loadoutState.modeId,
    aiDifficulty: loadoutState.aiDifficulty,
    coopPartnerId: loadoutState.coopPartnerId,
    cardLevels,
  });
  preloadDeckSprites(match.player.deck);
  if (match.ai) preloadDeckSprites(match.ai.deck);
  paused = false;
  resultShown = false;
  resetInteraction();

  loadoutScreen.classList.remove("active");
  battleScreen.classList.add("active");
  resultModal.classList.add("hidden");

  if (!renderer) renderer = new GameRenderer(canvas);
  renderer.resize();

  hudCmdIcon.textContent = match.player.commanderDef.icon;
  hudCmdName.textContent = match.player.commanderDef.name;
  if (match.player.boardId === "quantum-core") btnBoardSkill.classList.remove("hidden");
  else btnBoardSkill.classList.add("hidden");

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
  for (const id of match.player.deck) {
    const c = CHAMPION_MAP[id];
    const btn = document.createElement("button");
    btn.className = "upg-card";
    btn.dataset.champId = id;
    btn.innerHTML =
      '<img class="upg-thumb" src="' + getChampionSprite(id, c.isTranscendentCard ? 7 : 5) + '" alt="' + c.name + '" />' +
      '<span class="upg-lv">Lv.1</span>' +
      '<span class="upg-cost">100 SP</span>';
    btn.addEventListener("click", () => {
      if (match && match.player.upgradeChampion(id)) syncHud();
    });
    upgradeBar.appendChild(btn);
  }
}

function syncHud() {
  if (!match) return;
  const eng = match.player;
  hudWave.textContent = match.modeId === "blitz" ? match.wave + "/10" : String(match.wave);
  hudHearts.textContent = "❤️".repeat(eng.lives) + "🖤".repeat(Math.max(0, 3 - eng.lives));
  hudSp.textContent = String(Math.floor(eng.sp));

  const summonCost = eng.getSummonCost();
  hudSummonCost.textContent = String(summonCost);
  const hasSpace = eng.grid.some((x) => !x);
  btnSummon.disabled = !hasSpace || eng.sp < summonCost;

  if (eng.commanderCd > 0) {
    hudCmdCd.textContent = Math.ceil(eng.commanderCd) + "s";
    btnCommander.disabled = true;
  } else {
    hudCmdCd.textContent = uiState.targetingMode === "commander" ? "TAP UNIT" : "READY";
    btnCommander.disabled = false;
  }

  if (eng.boardId === "quantum-core") {
    if (eng.boardSkillCd > 0) {
      hudBoardCd.textContent = Math.ceil(eng.boardSkillCd) + "s";
      btnBoardSkill.disabled = true;
    } else {
      hudBoardCd.textContent = uiState.targetingMode === "swap" ? "TAP 2 TILES" : "READY";
      btnBoardSkill.disabled = false;
    }
  }

  if (eng.bannerText) {
    statusBanner.textContent = eng.bannerText;
    statusBanner.classList.remove("hidden");
  } else {
    statusBanner.classList.add("hidden");
  }

  upgradeBar.querySelectorAll(".upg-card").forEach((btn) => {
    const id = btn.dataset.champId;
    const lv = eng.levels[id] || 1;
    const cost = eng.getUpgradeCost(id);
    btn.querySelector(".upg-lv").textContent = "Lv." + lv;
    btn.querySelector(".upg-cost").textContent = cost ? cost + " SP" : "MAX";
    btn.classList.toggle("can-afford", Boolean(cost && eng.sp >= cost));
    btn.classList.toggle("maxed", !cost);
  });
}

function showResultModal() {
  resultShown = true;
  const eng = match.player;
  if (match.modeId === "endless") saveBestWave(STORAGE_BEST_WAVE, match.wave);
  if (match.modeId === "coop") saveBestWave(STORAGE_BEST_COOP, match.wave);

  const won = match.status === "victory";
  const goldEarned = match.wave * 45 + eng.kills * 2 + (won ? 250 : 0);
  progression.gold += goldEarned;
  saveProgression();

  resultBadge.textContent = won ? "VICTORY" : match.modeId === "coop" ? "CO-OP COMPLETE" : "DEFEAT";
  if (match.modeId === "pvp") {
    resultTitle.textContent = won ? "You Defeated " + match.aiLabel + "!" : match.aiLabel + " Outlasted You";
  } else if (match.modeId === "coop") {
    resultTitle.textContent = "Co-op Reached Wave " + match.wave + "!";
  } else {
    resultTitle.textContent = won ? "Quick Blitz Conquered!" : "Reached Wave " + match.wave;
  }

  const pTotalDmg = Object.values(eng.damageByChamp).reduce((a, b) => a + b, 0);
  const aiTotalDmg = match.ai ? Object.values(match.ai.damageByChamp).reduce((a, b) => a + b, 0) : 0;

  if (match.modeId === "pvp" || match.modeId === "coop") {
    resultStats.innerHTML =
      '<div class="stat-box"><div class="val">' + match.wave + '</div><div class="lbl">Wave</div></div>' +
      '<div class="stat-box"><div class="val">+' + goldEarned + ' 🪙</div><div class="lbl">Gold Earned</div></div>' +
      '<div class="stat-box"><div class="val">' + Math.round(aiTotalDmg).toLocaleString() + '</div><div class="lbl">AI Total DMG</div></div>';
  } else {
    resultStats.innerHTML =
      '<div class="stat-box"><div class="val">' + match.wave + '</div><div class="lbl">Wave</div></div>' +
      '<div class="stat-box"><div class="val">' + eng.peakStar + '★</div><div class="lbl">Peak Star</div></div>' +
      '<div class="stat-box"><div class="val">+' + goldEarned + ' 🪙</div><div class="lbl">Gold Earned</div></div>';
  }

  const entries = Object.entries(eng.damageByChamp).sort((a, b) => b[1] - a[1]);
  let rowsHtml = entries
    .map(([id, dmg]) => {
      const name = CHAMPION_MAP[id] ? CHAMPION_MAP[id].name : id;
      return '<div class="dmg-row"><span>' + name + "</span><strong>" + Math.round(dmg).toLocaleString() + " DMG</strong></div>";
    })
    .join("");
  if (match.ai) {
    rowsHtml = '<div class="dmg-row" style="border-left:3px solid #f5b942;"><span>Your Total DMG</span><strong>' + Math.round(pTotalDmg).toLocaleString() + "</strong></div>" + rowsHtml;
  }
  resultDmgList.innerHTML = rowsHtml;
  resultModal.classList.remove("hidden");
}

function loop(ts) {
  const rawDt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (match && !paused) {
    if (match.status === "playing") {
      for (let s = 0; s < speedMult; s++) match.update(rawDt);
      syncHud();
    } else if (!resultShown) {
      syncHud();
      showResultModal();
    }
  }
  if (match && renderer) renderer.draw(match, uiState);
  rafId = requestAnimationFrame(loop);
}

function getCanvasCoords(ev) {
  const rect = canvas.getBoundingClientRect();
  return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
}

canvas.addEventListener("pointerdown", (ev) => {
  if (!match || match.status !== "playing") return;
  const eng = match.player;
  canvas.setPointerCapture(ev.pointerId);
  const pt = getCanvasCoords(ev);
  const idx = renderer.hitTestTile(pt.x, pt.y, match.modeId);
  if (idx < 0) {
    uiState.selectedIdx = -1;
    return;
  }

  if (uiState.targetingMode === "commander") {
    if (match.useCommanderFor(eng, idx)) {
      resetInteraction();
      syncHud();
    }
    return;
  }

  if (uiState.targetingMode === "swap") {
    if (uiState.swapFirstIdx < 0) {
      uiState.swapFirstIdx = idx;
    } else {
      eng.swapTiles(uiState.swapFirstIdx, idx);
      resetInteraction();
      syncHud();
    }
    return;
  }

  if (uiState.selectedIdx >= 0 && uiState.selectedIdx !== idx && eng.canMerge(uiState.selectedIdx, idx)) {
    eng.merge(uiState.selectedIdx, idx);
    uiState.selectedIdx = -1;
    syncHud();
    return;
  }

  if (eng.grid[idx]) {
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
  const eng = match.player;
  const pt = getCanvasCoords(ev);
  const dropIdx = renderer.hitTestTile(pt.x, pt.y, match.modeId);
  const fromIdx = uiState.dragFromIdx;
  uiState.dragFromIdx = -1;

  if (dropIdx >= 0 && dropIdx !== fromIdx && eng.canMerge(fromIdx, dropIdx)) {
    eng.merge(fromIdx, dropIdx);
    uiState.selectedIdx = -1;
    syncHud();
  } else if (!uiState.dragMoved) {
    uiState.selectedIdx = uiState.selectedIdx === fromIdx ? -1 : fromIdx;
  }
});

btnStartMatch.addEventListener("click", startBattle);
btnSummon.addEventListener("click", () => { if (match && match.player.summon()) syncHud(); });

btnCommander.addEventListener("click", () => {
  if (!match || match.player.commanderCd > 0) return;
  if (match.player.commanderDef.needsTile) {
    const next = uiState.targetingMode === "commander" ? null : "commander";
    resetInteraction();
    uiState.targetingMode = next;
    if (next) btnCommander.classList.add("targeting");
    syncHud();
  } else {
    match.useCommanderFor(match.player);
    syncHud();
  }
});

btnBoardSkill.addEventListener("click", () => {
  if (!match || match.player.boardSkillCd > 0) return;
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
  match = null;
  battleScreen.classList.remove("active");
  resultModal.classList.add("hidden");
  loadoutScreen.classList.add("active");
  renderLoadout();
}

btnToDeck.addEventListener("click", returnToDeck);
btnResultDeck.addEventListener("click", returnToDeck);
btnPlayAgain.addEventListener("click", startBattle);
window.addEventListener("resize", () => { if (renderer) renderer.resize(); });

renderLoadout();
