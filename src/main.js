import {
  GAME_VERSION,
  FACTIONS,
  FACTION_MAP,
  STARTER_DECK_IDS,
  CHAMPIONS,
  CHAMPION_MAP,
  TRANSCENDENT_MODES,
  SEASONAL_BLESSINGS,
  SKILL_TREE,
  PRESET_DECKS,
  ARENA_BOARDS,
  BOSS_TYPES,
  COMMANDERS,
  MODES,
  AI_DIFFICULTIES,
  COOP_PARTNERS,
  getChampionSprite,
  getCounterpartId,
  getActiveDeckSynergies,
  getChampionSynergyPartners,
  computeGlobalCritPct,
  GLOBAL_CRIT_PER_LEVEL,
  BASE_GLOBAL_CRIT_PCT,
  STAR_TIER_PERKS,
  TIER_KEYS,
  KAELIS_GEAR_TIERS,
  TRANSCENDENT_TIER_TEXT,
  computeSkillBonuses, UTILITY_COOLDOWNS,
  ROLE_SCALING,
  getRoleGroup,
  isSupportChampion,
  rolePillInfo,
  championProgMult,
  roleBattleLevelAtkMult,
  championCoreAtk,
  supportSkillMult,
  supportSkillInfo } from "./data.js?v=0.7.5";
import { MatchController } from "./engine.js?v=0.7.5";
import { GameRenderer, preloadDeckSprites } from "./renderer.js?v=0.7.5";
import { attachLiveStage, setStageChampion, popLiveStage, initMotionSensors, addBattleMotionImpulse } from "./live25d.js?v=0.7.5";
import { drawSpriteSheetFrame, hasSpriteSheet, preloadSpriteSheets } from "./spritesheets.js?v=0.7.5";
import { mountChampionStage, isRig3DAvailable, has3DChampionRig } from "./rig3d.js?v=0.7.5";
import {
  SKILL_WEB_NODES,
  SKILL_WEB_NODE_MAP,
  ensureDefaultWebRanks,
  getWebNodeRank,
  getWebNodeCost,
  isWebNodeAvailable,
  computeWebBonuses,
  createSkillWebView,
} from "./skillWeb.js?v=0.7.5";
import { createConstellation3DView } from "./constellation3d.js?v=0.7.5";

const STORAGE_BEST_WAVE = "starforge_best_endless_wave";
const STORAGE_BEST_COOP = "starforge_best_coop_wave";
const STORAGE_PROGRESSION = "starforge_progression_v2";

function loadProgression() {
  try {
    const raw = localStorage.getItem(STORAGE_PROGRESSION);
    if (raw) {
      const parsed = JSON.parse(raw);
      const unlocked = Array.isArray(parsed.unlocked) && parsed.unlocked.length > 0 ? parsed.unlocked : [...STARTER_DECK_IDS];
      const hasWeb = parsed.webRanks && typeof parsed.webRanks === "object";
      const webRanks = ensureDefaultWebRanks(hasWeb ? { ...parsed.webRanks } : {}, unlocked);
      let gold = typeof parsed.gold === "number" ? parsed.gold : 1200;
      if (!hasWeb && gold < 300) gold += 600;
      return {
        sandbox: parsed.sandbox !== undefined ? Boolean(parsed.sandbox) : true,
        gold,
        skillPoints: typeof parsed.skillPoints === "number" ? parsed.skillPoints : 10,
        unlocked,
        levels: parsed.levels && typeof parsed.levels === "object" ? parsed.levels : {},
        skillRanks: parsed.skillRanks && typeof parsed.skillRanks === "object" ? parsed.skillRanks : {},
        webRanks,
        seasonIdx: typeof parsed.seasonIdx === "number" ? parsed.seasonIdx % SEASONAL_BLESSINGS.length : 0,
        gems: typeof parsed.gems === "number" ? parsed.gems : 250,
      };
    }
  } catch (_e) {}
  return {
    sandbox: true,
    gold: 1200,
    skillPoints: 10,
    unlocked: [...STARTER_DECK_IDS],
    levels: {},
    skillRanks: {},
    webRanks: ensureDefaultWebRanks({}, STARTER_DECK_IDS),
    seasonIdx: 0,
    gems: 250,
  };
}

const progression = loadProgression();

function saveProgression() {
  try {
    localStorage.setItem(STORAGE_PROGRESSION, JSON.stringify(progression));
  } catch (_e) {}
}

function getActiveSeason() {
  return SEASONAL_BLESSINGS[progression.seasonIdx % SEASONAL_BLESSINGS.length];
}

function getCardLevel(id) {
  return Math.max(1, Math.min(10, Number(progression.levels[id] || 1)));
}

function getCardUpgradeCost(c, curLv) {
  if (curLv >= 10) return null;
  const base = c.rarity === "transcendent" ? 220 : c.rarity === "legendary" ? 150 : c.rarity === "rare" ? 100 : 70;
  return base * curLv;
}

function isChampionUnlocked(c) {
  if (!c) return false;
  if (progression.sandbox) return true;
  if (c.isTranscendentCard) {
    return (progression.webRanks["trans:" + c.baseId] || 0) >= 1 || getCardLevel(c.baseId) >= 10;
  }
  if (c.starter) return true;
  return (progression.webRanks["champ:" + c.id] || 0) >= 1 || progression.unlocked.includes(c.id);
}

function openSkillWebForChampion(c) {
  const targetNodeId = c.isTranscendentCard ? "trans:" + c.baseId : "champ:" + c.id;
  showScreen("skills");
  if (skillWebView && SKILL_WEB_NODE_MAP[targetNodeId]) {
    requestAnimationFrame(() => skillWebView.focusNode(targetNodeId));
  }
}

function unlockBaseChampion(c) {
  if (c.isTranscendentCard || isChampionUnlocked(c)) return false;
  const node = SKILL_WEB_NODE_MAP["champ:" + c.id];
  if (node && !isWebNodeAvailable(node, progression.webRanks, progression.sandbox)) {
    openSkillWebForChampion(c);
    showDeckToast("🕸️ Unlock connected nodes on the Skill Web first!");
    return false;
  }
  const cost = node ? getWebNodeCost(node, 0, progression.sandbox) : (c.unlockCost || 250);
  if (!progression.sandbox && progression.gold < cost) return false;
  if (!progression.sandbox) progression.gold -= cost;
  if (!progression.unlocked.includes(c.id)) progression.unlocked.push(c.id);
  progression.webRanks["champ:" + c.id] = 1;
  saveProgression();
  return true;
}

const loadoutState = {
  deck: [...STARTER_DECK_IDS],
  boardId: PRESET_DECKS[0].board,
  commanderId: PRESET_DECKS[0].commander,
  modeId: "blitz",
  soloSubMode: "blitz",
  aiDifficulty: "normal",
  coopPartnerId: "support",
  factionFilter: "all",
  collectionSort: "faction",
  selectedSynergyId: null,
  activeScreen: "home",
};

let match = null;
let renderer = null;
let rafId = 0;
let loopRunning = false;
let loopFrames = 0;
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
  aiInspectDown: -1,
  inspectAiIdx: -1, // v0.6.9: Rival (PvP) / Partner (Co-op) tile being inspected (read-only)
};

// Shared Header & Screens
const hubHeader = document.getElementById("hub-header");
const versionBadge = document.getElementById("version-badge");
const hubNavBtns = document.querySelectorAll(".hub-nav-btn");
const homeScreen = document.getElementById("home-screen");
const marketScreen = document.getElementById("market-screen");
const modesScreen = document.getElementById("modes-screen");
const clansScreen = document.getElementById("clans-screen");
const bottomNav = document.getElementById("bottom-nav");
const loadoutScreen = document.getElementById("loadout-screen");
const skillTreeScreen = document.getElementById("skill-tree-screen");
const battleScreen = document.getElementById("battle-screen");

const btnSeasonPill = document.getElementById("btn-season-pill");
const btnProgMode = document.getElementById("btn-prog-mode");
const globalCritPill = document.getElementById("global-crit-pill");
const goldPill = document.getElementById("gold-pill");
const spTreePill = document.getElementById("sp-tree-pill");

// Home Screen elements (cartoon squash-and-stretch & tilt parallax driven by src/live25d.js)
const homeHeroStage = document.getElementById("home-hero-stage");
const homeHeroImg = document.getElementById("home-hero-img");
const homeHeroFaction = document.getElementById("home-hero-faction");
const homeHeroRole = document.getElementById("home-hero-role");
const homeHeroName = document.getElementById("home-hero-name");
const homeHeroSub = document.getElementById("home-hero-sub");
const homeDeckMeta = document.getElementById("home-deck-meta");
const homeDeckStrip = document.getElementById("home-deck-strip");
const homeSynergyPills = document.getElementById("home-synergy-pills");
const btnHomeEditDeck = document.getElementById("btn-home-edit-deck");
const seasonTitle = document.getElementById("season-title");
const seasonPerk = document.getElementById("season-perk");
const seasonChampsRow = document.getElementById("season-champs-row");
const btnRotateSeason = document.getElementById("btn-rotate-season");
const homeBestEndless = document.getElementById("home-best-endless");
const homeBestCoop = document.getElementById("home-best-coop");
const homeSkillSummary = document.getElementById("home-skill-summary");
const homeGlobalCrit = document.getElementById("home-global-crit");

const btnPlaySolo = document.getElementById("btn-play-solo");
const btnPlayCoop = document.getElementById("btn-play-coop");
const btnPlayPvp = document.getElementById("btn-play-pvp");

// Deck Builder elements
const activeDeckEl = document.getElementById("active-deck-slots");
const deckSynergyBarEl = document.getElementById("deck-synergy-bar");
const deckToastEl = document.getElementById("deck-toast");
const deckCountEl = document.getElementById("deck-count");
const presetRowEl = document.getElementById("preset-buttons");
const boardListEl = document.getElementById("board-list");
const commanderListEl = document.getElementById("commander-list");
const rosterGridEl = document.getElementById("roster-grid");
const rosterTitleEl = document.getElementById("roster-title");
const btnDeckHome = document.getElementById("btn-deck-home");
const btnStartMatch = document.getElementById("btn-start-match");

// Skill Tree elements

// Battle elements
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
const bossPreviewStrip = document.getElementById("boss-preview-strip");
const bossRoundBanner = document.getElementById("boss-round-banner");
const bossBannerImg = document.getElementById("boss-banner-img");
const bossBannerKicker = document.getElementById("boss-banner-kicker");
const bossBannerName = document.getElementById("boss-banner-name");
const bossBannerDesc = document.getElementById("boss-banner-desc");
const upgradeBar = document.getElementById("upgrade-bar");
const btnSpeed = document.getElementById("btn-speed");
const btnPause = document.getElementById("btn-pause");
const btnToHome = document.getElementById("btn-to-home");
const btnToDeck = document.getElementById("btn-to-deck");

// Modals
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
const btnResultHome = document.getElementById("btn-result-home");

if (versionBadge) versionBadge.textContent = GAME_VERSION;

function getBestWave(key) {
  try {
    return Number(localStorage.getItem(key) || "0");
  } catch {
    return 0;
  }
}

function saveBestWave(key, w) {
  try {
    const cur = getBestWave(key);
    if (w > cur) localStorage.setItem(key, String(w));
  } catch {}
}

function getTotalSkillRanks() {
  const b = computeWebBonuses(progression.webRanks);
  return { sum: b.totalRanks, max: b.maxRanks };
}

function showDeckToast(msg) {
  if (!deckToastEl) return;
  deckToastEl.textContent = msg;
  deckToastEl.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => deckToastEl.classList.add("hidden"), 2800);
}

function showScreen(name) {
  loadoutState.activeScreen = name;
  homeScreen.classList.toggle("active", name === "home");
  loadoutScreen.classList.toggle("active", name === "deck");
  skillTreeScreen.classList.toggle("active", name === "skills");
  battleScreen.classList.toggle("active", name === "battle");
  if (marketScreen) marketScreen.classList.toggle("active", name === "market");
  if (modesScreen) modesScreen.classList.toggle("active", name === "modes");
  if (clansScreen) clansScreen.classList.toggle("active", name === "clans");
  hubHeader.classList.toggle("hidden", name === "battle" || name === "skills");
  if (bottomNav) bottomNav.classList.toggle("hidden", name === "battle" || name === "skills");
  document.body.classList.toggle("in-battle", name === "battle");
  document.body.classList.toggle("home-active", name === "home");

  // Skill Tree lives inside the Deck tab, so keep Deck highlighted there.
  const navName = name === "skills" ? "deck" : name;
  hubNavBtns.forEach((b) => b.classList.toggle("active", b.dataset.screen === navName));
  syncHubHeader();
  if (name === "home") renderHome();
  else if (name === "deck") renderLoadout();
  else if (name === "skills") renderSkillTree();
  else if (name === "market") renderMarket();
  else if (name === "modes") renderModes();
  else if (name === "clans") renderClans();
}

function syncHubHeader() {
  const season = getActiveSeason();
  if (btnSeasonPill) {
    btnSeasonPill.textContent = season.icon + " Season";
    btnSeasonPill.title = season.name + " — " + season.perkText + " (click to rotate)";
  }
  if (btnProgMode) {
    btnProgMode.textContent = progression.sandbox ? "🧪 Sandbox: ON" : "🏆 Progression";
    btnProgMode.classList.toggle("sandbox", progression.sandbox);
  }
  if (globalCritPill) {
    const webB = computeWebBonuses(progression.webRanks);
    const critPct = computeGlobalCritPct(progression.levels) + Math.round((webB.global.critDmg || 0) * 100);
    globalCritPill.textContent = "💥 Crit " + critPct + "%";
  }
  if (goldPill) {
    goldPill.textContent = "🪙 " + progression.gold.toLocaleString();
  }
  if (spTreePill) {
    spTreePill.textContent = progression.sandbox ? "⚡ ∞ SP" : "⚡ " + progression.skillPoints + " SP";
  }
  const gemsPill = document.getElementById("gems-pill");
  if (gemsPill) gemsPill.textContent = "💎 " + (typeof progression.gems === "number" ? progression.gems : 250).toLocaleString();
  const rankLv = document.getElementById("hub-rank-lv");
  if (rankLv) rankLv.textContent = "Lv." + computePlayerRank();
}

function rotateSeason() {
  progression.seasonIdx = (progression.seasonIdx + 1) % SEASONAL_BLESSINGS.length;
  saveProgression();
  syncHubHeader();
  refreshActiveScreen();
}

// ==================== HOME SCREEN RENDER ====================
let homeFeaturedId = null;
const homeHeroThumbs = document.getElementById("home-hero-thumbs");
const homeHeroLevel = document.getElementById("home-hero-level");
const homeHeroPanel = document.querySelector(".hero-showcase-panel");

function renderHome() {
  syncHubHeader();
  const season = getActiveSeason();
  const blessedSet = new Set(season.champions);
  const deckIds = loadoutState.deck.filter((id) => CHAMPION_MAP[id]);

  // Featured Hero Showcase (defaults to Slot 1 Carry; thumbnails switch it)
  if (!homeFeaturedId || !deckIds.includes(homeFeaturedId)) {
    homeFeaturedId = deckIds[0] || STARTER_DECK_IDS[0];
  }
  const heroId = homeFeaturedId;
  const hero = CHAMPION_MAP[heroId] || CHAMPIONS[0];
  const fDef = FACTION_MAP[hero.factionId] || FACTIONS[0];
  const heroSrc = getChampionSprite(hero.id, hero.isTranscendentCard ? 7 : 7);
  setStageChampion(homeHeroStage, hero.id, heroSrc);
  if (homeHeroImg.getAttribute("src") !== heroSrc) {
    homeHeroImg.src = heroSrc;
    if (homeHeroStage) {
      homeHeroStage.classList.remove("hero-swap");
      void homeHeroStage.offsetWidth;
      homeHeroStage.classList.add("hero-swap");
    }
    popLiveStage(homeHeroStage, 1.0);
  }
  homeHeroImg.alt = hero.name;
  homeHeroFaction.textContent = fDef.icon + " " + fDef.name;
  homeHeroRole.textContent = hero.role;
  homeHeroName.textContent = hero.name;
  const slotIdx = deckIds.indexOf(hero.id);
  homeHeroSub.textContent = slotIdx === 0 ? "Slot 1 • Carry" : "Slot " + (slotIdx + 1);
  if (homeHeroLevel) homeHeroLevel.textContent = "★ Lv." + getCardLevel(hero.id);
  if (homeHeroPanel) homeHeroPanel.style.setProperty("--hero-faction", fDef.color || "#38bdf8");
  if (homeHeroStage) homeHeroStage.style.setProperty("--hero-faction", fDef.color || "#38bdf8");

  // Featured hero switcher thumbnails (one per Active Deck Champion)
  if (homeHeroThumbs) {
    homeHeroThumbs.innerHTML = "";
    deckIds.forEach((id) => {
      const c = CHAMPION_MAP[id];
      const cf = FACTION_MAP[c.factionId];
      const th = document.createElement("button");
      th.type = "button";
      th.className = "hero-thumb" + (id === hero.id ? " active" : "");
      th.style.setProperty("--fac", (cf && cf.color) || "#f5b942");
      th.title = c.name;
      th.setAttribute("aria-label", "Feature " + c.name);
      th.innerHTML = '<img src="' + getChampionSprite(c.id, 7) + '" alt="' + c.name + '" />';
      th.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (homeFeaturedId === id) return;
        homeFeaturedId = id;
        renderHome();
      });
      homeHeroThumbs.appendChild(th);
    });
  }

  // Active Deck Strip
  const board = ARENA_BOARDS.find((b) => b.id === loadoutState.boardId) || ARENA_BOARDS[0];
  const cmd = COMMANDERS.find((c) => c.id === loadoutState.commanderId) || COMMANDERS[0];
  homeDeckMeta.textContent = board.icon + " " + board.name + " • " + cmd.icon + " " + cmd.name;

  homeDeckStrip.innerHTML = "";
  for (const id of loadoutState.deck) {
    const c = CHAMPION_MAP[id];
    if (!c) continue;
    const cf = FACTION_MAP[c.factionId];
    const isBlessed = blessedSet.has(c.id);
    const tile = document.createElement("div");
    tile.className = "home-deck-mini" + (isBlessed ? " blessed" : "") + (c.id === hero.id ? " featured" : "");
    tile.style.setProperty("--fac", (cf && cf.color) || "#94a3b8");
    tile.innerHTML =
      '<img src="' + getChampionSprite(c.id, 7) + '" alt="' + c.name + '" />' +
      '<span class="home-deck-mini-tag">' + (isBlessed ? "🌸" : (cf ? cf.icon : "")) + "</span>" +
      '<span class="home-deck-lv">Lv.' + getCardLevel(c.id) + "</span>" +
      '<div class="home-deck-mini-label">' + c.name.split(" ")[0] + "</div>";
    tile.addEventListener("click", () => openChampionModal(c));
    homeDeckStrip.appendChild(tile);
  }

  // Synergies
  const activeSyns = getActiveDeckSynergies(loadoutState.deck);
  homeSynergyPills.innerHTML = activeSyns.length > 0
    ? activeSyns.map((s) => '<span class="home-syn-pill" title="' + s.desc + '">' + s.icon + " " + s.name + "</span>").join("")
    : '<span class="hint">No synergies yet • pair factions in Deck Builder</span>';

  // Seasonal Blessings Banner
  seasonTitle.textContent = season.icon + " " + season.name;
  const buffs = [];
  if (season.atkBonus) buffs.push("🔥 +" + Math.round(season.atkBonus * 100) + "% ATK");
  if (season.speedBonus) buffs.push("⚡ +" + Math.round(season.speedBonus * 100) + "% SPD");
  if (season.mergeSpBonus) buffs.push("✦ +" + season.mergeSpBonus + " SP");
  seasonPerk.textContent = buffs.join(" • ");
  seasonPerk.title = season.perkText;
  seasonChampsRow.innerHTML = "";
  for (const cid of season.champions) {
    const c = CHAMPION_MAP[cid];
    if (!c) continue;
    const chip = document.createElement("div");
    chip.className = "season-champ-chip";
    chip.innerHTML =
      '<img src="' + getChampionSprite(c.id, 7) + '" alt="' + c.name + '" />' +
      "<span>" + c.name.split(" ")[0] + "</span>";
    chip.title = c.name;
    chip.style.cursor = "pointer";
    chip.addEventListener("click", () => openChampionModal(c));
    seasonChampsRow.appendChild(chip);
  }

  // Stats strip
  const { sum, max } = getTotalSkillRanks();
  homeBestEndless.textContent = "Wave " + getBestWave(STORAGE_BEST_WAVE);
  homeBestCoop.textContent = "Wave " + getBestWave(STORAGE_BEST_COOP);
  homeSkillSummary.textContent = sum + " / " + max + " Ranks";
  if (homeGlobalCrit) homeGlobalCrit.textContent = computeGlobalCritPct(progression.levels) + "%";
  renderPofHome(); // v0.5.17
  renderStageHome(); // v0.6.6
}

// 2.5D Live spring physics on Home Hero Showcase (v0.5.9)
// Tapping the mascot triggers a bouncy cartoon hop on the Home Screen; the nameplate / Details badge opens Character Info.
if (homeHeroStage) {
  attachLiveStage(homeHeroStage, homeHeroImg, { champId: homeFeaturedId || loadoutState.deck[0] || STARTER_DECK_IDS[0] });
  initMotionSensors();
  const openFeaturedHero = () => {
    const heroId = homeFeaturedId || loadoutState.deck[0] || STARTER_DECK_IDS[0];
    const hero = CHAMPION_MAP[heroId];
    if (hero) openChampionModal(hero);
  };
  const heroDetailsTargets = [document.getElementById("home-hero-caption"), document.getElementById("home-hero-details")];
  heroDetailsTargets.forEach((el) => {
    if (!el) return;
    el.setAttribute("data-no-jiggle", "1");
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openFeaturedHero();
    });
  });
  homeHeroStage.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") openFeaturedHero();
  });
}

// ==================== v0.6.3: RADIAL SPIDER-WEB SKILL TREE ====================
let skillWebView = null;

function initSkillWeb() {
  if (skillWebView || !skillTreeScreen) return;
  skillWebView = createConstellation3DView(skillTreeScreen, {
    getState: () => ({
      webRanks: progression.webRanks,
      sandbox: progression.sandbox,
      gold: progression.gold,
    }),
    onUpgradeNode: (node) => {
      const rank = getWebNodeRank(node, progression.webRanks);
      if (rank >= node.maxRank) return false;
      if (!isWebNodeAvailable(node, progression.webRanks, progression.sandbox)) return false;
      const cost = getWebNodeCost(node, rank, progression.sandbox);
      if (!progression.sandbox && progression.gold < cost) return false;
      if (!progression.sandbox) progression.gold -= cost;
      progression.webRanks[node.id] = rank + 1;
      if (node.kind === "champion" && !progression.unlocked.includes(node.champId)) {
        progression.unlocked.push(node.champId);
        showDeckToast("🎉 Unlocked " + node.name + " on the Skill Web!");
      } else if (node.kind === "transcendent") {
        showDeckToast("👑 Awakened " + node.name + "!");
      }
      saveProgression();
      syncHubHeader();
      return true;
    },
    onUnlockAllSandbox: () => {
      if (!progression.sandbox) return;
      for (const node of SKILL_WEB_NODES) {
        progression.webRanks[node.id] = node.maxRank;
        if (node.kind === "champion" && !progression.unlocked.includes(node.champId)) {
          progression.unlocked.push(node.champId);
        }
      }
      saveProgression();
      syncHubHeader();
      showDeckToast("✨ All Skill Web nodes & Champions unlocked (Sandbox)!");
    },
    onResetWeb: () => {
      let refunded = 0;
      for (const node of SKILL_WEB_NODES) {
        const cur = getWebNodeRank(node, progression.webRanks);
        if (node.id === "core-hub") {
          for (let r = 1; r < cur; r++) refunded += getWebNodeCost(node, r, false);
          progression.webRanks[node.id] = 1;
        } else if (node.isStarter) {
          progression.webRanks[node.id] = 1;
        } else if (cur > 0) {
          for (let r = 0; r < cur; r++) refunded += getWebNodeCost(node, r, false);
          delete progression.webRanks[node.id];
        }
      }
      progression.unlocked = [...STARTER_DECK_IDS];
      if (!progression.sandbox) progression.gold += refunded;
      // Keep Active Deck valid in Progression mode
      if (!progression.sandbox) {
        loadoutState.deck = loadoutState.deck.filter((id) => isChampionUnlocked(CHAMPION_MAP[id]));
        for (const sid of STARTER_DECK_IDS) {
          if (loadoutState.deck.length >= 5) break;
          if (!loadoutState.deck.includes(sid)) loadoutState.deck.push(sid);
        }
      }
      saveProgression();
      syncHubHeader();
      showDeckToast(progression.sandbox ? "↻ Skill Web reset!" : "↻ Skill Web reset! Refunded 🪙 " + refunded.toLocaleString());
    },
    onViewInDeck: (champId) => {
      showScreen("deck");
      const c = CHAMPION_MAP[champId];
      if (c) openChampionModal(c);
    },
    onBackToDeck: () => showScreen("deck"),
    onClose: () => showScreen("home"),
  });
}

function renderSkillTree() {
  syncHubHeader();
  initSkillWeb();
  if (skillWebView) skillWebView.render();
}

// ==================== v0.5.13: DECK COLLECTION + DECK BUILDER ====================
const deckSwapBannerEl = document.getElementById("deck-swap-banner");
// When set, the next tapped Active Deck slot is replaced by this Champion.
let pendingSwapId = null;

function deckActionLabel(c) {
  if (!isChampionUnlocked(c)) return "🕸️ Skill Web";
  if (loadoutState.deck.includes(c.id)) return "✓ In Deck";
  if (pendingSwapId === c.id) return "⇄ Pick slot";
  return loadoutState.deck.length < 5 ? "+ Add" : "⇄ Swap";
}

// Adds / removes / starts a swap for Champion c. Returns true if the deck changed.
function toggleDeckMembership(c) {
  if (!isChampionUnlocked(c)) {
    openSkillWebForChampion(c);
    return false;
  }
  if (loadoutState.deck.includes(c.id)) {
    loadoutState.deck = loadoutState.deck.filter((x) => x !== c.id);
    if (pendingSwapId === c.id) pendingSwapId = null;
    showDeckToast("Removed " + c.name + " from your Active Deck");
    return true;
  }
  const counterpart = getCounterpartId(c.id);
  if (counterpart && loadoutState.deck.includes(counterpart)) {
    const cpName = CHAMPION_MAP[counterpart].name;
    loadoutState.deck = loadoutState.deck.map((x) => (x === counterpart ? c.id : x));
    pendingSwapId = null;
    showDeckToast("Swapped " + cpName + " → " + c.name + " (can't field both forms together)");
    return true;
  }
  if (loadoutState.deck.length < 5) {
    loadoutState.deck.push(c.id);
    pendingSwapId = null;
    showDeckToast("➕ Added " + c.name + " to your Active Deck");
    return true;
  }
  pendingSwapId = pendingSwapId === c.id ? null : c.id;
  if (pendingSwapId) showDeckToast("⇄ Deck full — tap the Active Deck slot to replace with " + c.name);
  return false;
}

function completeSwap(slotIdx) {
  const incoming = CHAMPION_MAP[pendingSwapId];
  if (!incoming) { pendingSwapId = null; return; }
  const outgoingId = loadoutState.deck[slotIdx];
  const counterpart = getCounterpartId(incoming.id);
  if (counterpart && loadoutState.deck.includes(counterpart) && outgoingId !== counterpart) {
    showDeckToast("Can't field both " + incoming.name + " and " + CHAMPION_MAP[counterpart].name + " — replace " + CHAMPION_MAP[counterpart].name + "'s slot");
    return;
  }
  if (outgoingId) loadoutState.deck[slotIdx] = incoming.id;
  else loadoutState.deck.push(incoming.id);
  pendingSwapId = null;
  showDeckToast("⇄ " + incoming.name + " replaced " + (outgoingId ? CHAMPION_MAP[outgoingId].name : "an empty slot") + " in Slot " + (slotIdx + 1));
  renderLoadout();
}

function renderLoadout() {
  syncHubHeader();
  if (pendingSwapId && (loadoutState.deck.includes(pendingSwapId) || loadoutState.deck.length < 5)) pendingSwapId = null;
  deckCountEl.textContent = String(loadoutState.deck.length);
  btnStartMatch.disabled = loadoutState.deck.length !== 5;

  const unlockedCount = CHAMPIONS.filter((c) => isChampionUnlocked(c)).length;
  rosterTitleEl.textContent = "Collection (" + unlockedCount + "/" + CHAMPIONS.length + ")";
  const deckCritEl = document.getElementById("deck-crit-pill");
  if (deckCritEl) {
    const gCrit = computeGlobalCritPct(progression.levels);
    deckCritEl.textContent = "💥 " + Math.round(gCrit) + "% Crit";
  }

  const season = getActiveSeason();
  const blessedSet = new Set(season.champions);

  activeDeckEl.innerHTML = "";
  activeDeckEl.classList.toggle("swap-mode", Boolean(pendingSwapId));
  for (let i = 0; i < 5; i++) {
    const id = loadoutState.deck[i];
    const slot = document.createElement("div");
    if (id) {
      const c = CHAMPION_MAP[id];
      const fDef = FACTION_MAP[c.factionId];
      slot.className = "deck-slot" + (c.isTranscendentCard ? " transcendent-slot" : "") + (pendingSwapId ? " swap-target" : "");
      slot.innerHTML =
        '<img src="' + getChampionSprite(id, 7) + '" alt="' + c.name + '" />' +
        '<span class="slot-badge">' + (c.isTranscendentCard ? "✦" : (fDef ? fDef.icon : "") + " " + (i + 1)) + "</span>" +
        (pendingSwapId ? '<span class="slot-swap-hint">⇄</span>' : '<span class="slot-remove" title="Remove">✕</span>') +
        '<div class="slot-name">' + (blessedSet.has(id) ? "🌸 " : "") + c.name.split(" ")[0] + "</div>" +
        '<span class="slot-role role-' + rolePillInfo(c).cls + '">' + rolePillInfo(c).icon + "</span>";
      const rm = slot.querySelector(".slot-remove");
      if (rm) {
        rm.addEventListener("click", (e) => {
          e.stopPropagation();
          loadoutState.deck.splice(i, 1);
          renderLoadout();
        });
      }
      slot.addEventListener("click", () => {
        if (pendingSwapId) completeSwap(i);
        else openChampionModal(c);
      });
    } else {
      slot.className = "deck-slot empty" + (pendingSwapId ? " swap-target" : "");
      slot.textContent = pendingSwapId ? "⇄ Here" : "+ Slot " + (i + 1);
      slot.addEventListener("click", () => { if (pendingSwapId) completeSwap(i); });
    }
    activeDeckEl.appendChild(slot);
  }
  renderDeckRoleMix();

  if (deckSwapBannerEl) {
    if (pendingSwapId && CHAMPION_MAP[pendingSwapId]) {
      deckSwapBannerEl.classList.remove("hidden");
      deckSwapBannerEl.innerHTML = '<span>⇄ Tap a slot above to swap in <strong>' + CHAMPION_MAP[pendingSwapId].name + "</strong></span>" +
        '<button class="swap-cancel-btn" id="btn-cancel-swap">Cancel</button>';
      deckSwapBannerEl.querySelector("#btn-cancel-swap").addEventListener("click", () => {
        pendingSwapId = null;
        renderLoadout();
      });
    } else {
      deckSwapBannerEl.classList.add("hidden");
      deckSwapBannerEl.innerHTML = "";
    }
  }

  // Cross-Champion Deck Synergies bar
  const activeSyns = getActiveDeckSynergies(loadoutState.deck);
  if (activeSyns.length > 0) {
    if (!activeSyns.some((s) => s.id === loadoutState.selectedSynergyId)) {
      loadoutState.selectedSynergyId = activeSyns[0].id;
    }
    const sel = activeSyns.find((s) => s.id === loadoutState.selectedSynergyId) || activeSyns[0];
    deckSynergyBarEl.innerHTML =
      '<div class="syn-label">⚡ Deck Synergies (' + activeSyns.length + "):</div>" +
      '<div class="syn-pills">' +
      activeSyns
        .map(
          (s) =>
            '<button class="syn-pill' + (s.id === sel.id ? " active" : "") + '" data-syn-id="' + s.id + '" style="--syn-col:' + s.color + ';">' +
            s.icon + " " + s.name +
            "</button>"
        )
        .join("") +
      "</div>" +
      '<div class="syn-detail">' + sel.desc + "</div>";
    deckSynergyBarEl.querySelectorAll(".syn-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        loadoutState.selectedSynergyId = btn.dataset.synId;
        renderLoadout();
      });
    });
  } else {
    deckSynergyBarEl.innerHTML =
      '<div class="syn-empty">💡 Mix Faction multipliers (e.g. Frostling + Isolde, Sylvara + Ravelle, Kaelis + Iron Striker) to activate cross-Champion synergies!</div>';
  }

  // Presets
  presetRowEl.innerHTML = "";
  for (const p of PRESET_DECKS) {
    const btn = document.createElement("button");
    btn.className = "preset-btn";
    btn.textContent = p.name;
    btn.title = p.desc;
    btn.addEventListener("click", () => {
      const hasLocked = p.champions.some((id) => !isChampionUnlocked(CHAMPION_MAP[id]));
      if (hasLocked) {
        showDeckToast("Switch Sandbox ON or unlock all preset Champions in Progression Mode!");
        return;
      }
      loadoutState.deck = [...p.champions];
      loadoutState.boardId = p.board;
      loadoutState.commanderId = p.commander;
      pendingSwapId = null;
      renderLoadout();
    });
    presetRowEl.appendChild(btn);
  }

  // Boards (compact selectors)
  boardListEl.innerHTML = "";
  for (const b of ARENA_BOARDS) {
    const chip = document.createElement("button");
    chip.className = "chip compact-chip" + (loadoutState.boardId === b.id ? " active" : "");
    chip.title = b.desc;
    chip.innerHTML = '<div class="chip-title">' + b.icon + " " + b.name + "</div>";
    chip.addEventListener("click", () => {
      loadoutState.boardId = b.id;
      renderLoadout();
    });
    boardListEl.appendChild(chip);
  }

  // Commanders (compact selectors)
  commanderListEl.innerHTML = "";
  for (const c of COMMANDERS) {
    const chip = document.createElement("button");
    chip.className = "chip compact-chip" + (loadoutState.commanderId === c.id ? " active" : "");
    chip.title = c.desc;
    chip.innerHTML = '<div class="chip-title">' + c.icon + " " + c.name + "</div>";
    chip.addEventListener("click", () => {
      loadoutState.commanderId = c.id;
      renderLoadout();
    });
    commanderListEl.appendChild(chip);
  }

  // v0.6.4: Champion Collection — Grouped & Sorted by Faction or Rarity with separate Unlocked & Locked sections
  const RARITY_GROUPS = [
    { id: "transcendent", label: "✦ Transcendent", color: "#e879f9" },
    { id: "mythic", label: "🌟 Mythic", color: "#fb7185" },
    { id: "legendary", label: "👑 Legendary", color: "#facc15" },
    { id: "epic", label: "🔮 Epic", color: "#c084fc" },
    { id: "rare", label: "💎 Rare", color: "#38bdf8" },
    { id: "common", label: "🛡️ Common", color: "#94a3b8" },
  ];
  const rarityRank = (r) => {
    const idx = RARITY_GROUPS.findIndex((g) => g.id === r);
    return idx >= 0 ? idx : 99;
  };
  const factionRank = (fid) => {
    const idx = FACTIONS.findIndex((f) => f.id === fid);
    return idx >= 0 ? idx : 99;
  };

  const filtered = CHAMPIONS.filter((c) => loadoutState.factionFilter === "all" || c.factionId === loadoutState.factionFilter);
  const unlockedList = filtered.filter((c) => isChampionUnlocked(c));
  const lockedList = filtered.filter((c) => !isChampionUnlocked(c));

  const unlockedCountBadge = document.getElementById("roster-unlocked-count");
  const lockedCountBadge = document.getElementById("roster-locked-count");
  if (unlockedCountBadge) unlockedCountBadge.textContent = unlockedList.length + " Ready";
  if (lockedCountBadge) lockedCountBadge.textContent = lockedList.length + " Locked";

  const sortMode = loadoutState.collectionSort || "faction";
  document.querySelectorAll("#collection-sort-toggle .sort-pill-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.sort === sortMode);
  });

  const buildChampCard = (c, unlocked) => {
    const inDeck = loadoutState.deck.includes(c.id);
    const cardLv = getCardLevel(c.id);
    const fDef = FACTION_MAP[c.factionId];
    const isBlessed = blessedSet.has(c.id);
    const card = document.createElement("div");
    card.dataset.champId = c.id;
    card.className =
      "champ-card collection-card v064-champ-card rarity-" + (c.rarity || "common") +
      (inDeck ? " in-deck" : "") +
      (c.isTranscendentCard ? " transcendent-card" : "") +
      (!unlocked ? " locked-card" : "") +
      (pendingSwapId === c.id ? " swap-pending" : "");

    const thumbStage = 7;
    const lvBadge = unlocked
      ? (!progression.sandbox ? '<span class="v064-lv-badge">Lv.' + cardLv + "</span>" : '<span class="v064-lv-badge">' + (c.isTranscendentCard ? "✦" : "★7") + "</span>")
      : '<span class="v064-lock-pill">🔒</span>';

    const actionHtml = unlocked
      ? '<button class="card-btn toggle-btn' + (inDeck ? " is-in" : "") + '">' + deckActionLabel(c) + "</button>"
      : '<button class="card-btn web-unlock-btn">🕸️ Unlock</button>';

    card.innerHTML =
      '<div class="thumb-wrap">' +
      '<img class="thumb" src="' + getChampionSprite(c.id, thumbStage) + '" alt="' + c.name + '" loading="lazy" />' +
      '<span class="faction-chip-badge" style="color:' + (fDef ? fDef.color : "#fff") + ';">' + (isBlessed ? "🌸 " : "") + (fDef ? fDef.icon : "") + "</span>" +
      (inDeck ? '<span class="in-deck-badge">IN</span>' : "") +
      (c.isTranscendentCard ? '<span class="trans-badge-corner" title="Transcendent">✦</span>' : "") +
      lvBadge +
      "</div>" +
      '<div class="champ-card-body">' +
      '<div class="champ-name">' + c.name + "</div>" +
      rolePillHtml(c, "card-role-pill") +
      '<div class="champ-role">' + c.role + "</div>" +
      '<div class="card-actions">' + actionHtml + "</div>" +
      "</div>";

    const toggleBtn = card.querySelector(".toggle-btn");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleDeckMembership(c);
        renderLoadout();
      });
    }
    const webBtn = card.querySelector(".web-unlock-btn");
    if (webBtn) {
      webBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openSkillWebForChampion(c);
      });
    }
    card.addEventListener("click", () => openChampionModal(c));
    return card;
  };

  const renderGroupedSection = (container, items, unlocked) => {
    if (!container) return;
    container.innerHTML = "";
    if (items.length === 0) {
      const empty = document.createElement("div");
      empty.className = "v064-empty-group";
      empty.textContent = unlocked
        ? "No unlocked Champions match this filter yet."
        : "✨ All Champions in this filter are unlocked! Toggle Progression mode on Home to unlock along the Skill Web.";
      container.appendChild(empty);
      return;
    }

    const groups = sortMode === "rarity"
      ? RARITY_GROUPS.map((g) => ({
          key: g.id,
          label: g.label,
          color: g.color,
          items: items
            .filter((c) => (c.rarity || "common") === g.id)
            .sort((a, b) => factionRank(a.factionId) - factionRank(b.factionId) || a.name.localeCompare(b.name)),
        })).filter((g) => g.items.length > 0)
      : FACTIONS.map((f) => ({
          key: f.id,
          label: f.icon + " " + f.name,
          color: f.color,
          items: items
            .filter((c) => c.factionId === f.id)
            .sort((a, b) => rarityRank(a.rarity) - rarityRank(b.rarity) || a.name.localeCompare(b.name)),
        })).filter((g) => g.items.length > 0);

    for (const grp of groups) {
      const block = document.createElement("div");
      block.className = "v064-roster-group";
      const head = document.createElement("div");
      head.className = "v064-group-head";
      head.style.setProperty("--grp-col", grp.color);
      head.innerHTML = '<span class="v064-group-title">' + grp.label + '</span><span class="v064-group-count">' + grp.items.length + "</span>";
      const grid = document.createElement("div");
      grid.className = "v064-card-grid";
      for (const c of grp.items) {
        grid.appendChild(buildChampCard(c, unlocked));
      }
      block.appendChild(head);
      block.appendChild(grid);
      container.appendChild(block);
    }
  };

  renderGroupedSection(rosterGridEl, unlockedList, true);
  const lockedGridEl = document.getElementById("roster-locked-grid");
  renderGroupedSection(lockedGridEl, lockedList, false);
}

const sortToggleEl = document.getElementById("collection-sort-toggle");
if (sortToggleEl) {
  sortToggleEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".sort-pill-btn");
    if (!btn) return;
    loadoutState.collectionSort = btn.dataset.sort === "rarity" ? "rarity" : "faction";
    renderLoadout();
  });
}
const btnDeckOpenWeb = document.getElementById("btn-deck-open-web");
if (btnDeckOpenWeb) {
  btnDeckOpenWeb.addEventListener("click", () => showScreen("skills"));
}

document.getElementById("faction-filters").addEventListener("click", (e) => {
  const btn = e.target.closest(".filter-btn");
  if (!btn) return;
  document.querySelectorAll("#faction-filters .filter-btn").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  loadoutState.factionFilter = btn.dataset.faction;
  renderLoadout();
});

// ==================== 2.5D ANIMATED CHAMPION PREVIEW MODAL ====================
let modalSheetRaf = 0;
let homeSheetRaf = 0;
let homeSheetActive = false;
let currentHomeBossId = "king-chomper";

let modal3dStage = null;
function stopModalPuppet() {
  if (modal3dStage) {
    modal3dStage.destroy();
    modal3dStage = null;
  }
  if (modalSheetRaf) {
    cancelAnimationFrame(modalSheetRaf);
    modalSheetRaf = 0;
  }
}

function stopHomePuppet() {
  if (homeSheetRaf) {
    cancelAnimationFrame(homeSheetRaf);
    homeSheetRaf = 0;
  }
  homeSheetActive = false;
}

function startHomeBossSheet(bossId) {
  currentHomeBossId = bossId || "king-chomper";
  preloadSpriteSheets([currentHomeBossId]);
  const cvs = document.getElementById("stage-boss-canvas");
  if (!cvs) return;
  if (homeSheetRaf) return;
  homeSheetActive = true;
  const ctx = cvs.getContext("2d");
  const t0 = performance.now();
  function tick(now) {
    if (!homeSheetActive) { homeSheetRaf = 0; return; }
    const homeEl = document.getElementById("home-screen");
    if (homeEl && homeEl.classList.contains("hidden")) {
      homeSheetRaf = requestAnimationFrame(tick);
      return;
    }
    const rect = cvs.getBoundingClientRect();
    const cw = Math.max(120, Math.round(rect.width || 220));
    const ch = Math.max(120, Math.round(rect.height || 200));
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    if (cvs.width !== Math.round(cw * dpr) || cvs.height !== Math.round(ch * dpr)) {
      cvs.width = Math.round(cw * dpr);
      cvs.height = Math.round(ch * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    const t = (now - t0) / 1000;
    const bossSize = Math.min(cw * 0.90, ch * 0.92);
    ctx.fillStyle = "rgba(15, 23, 42, 0.34)";
    ctx.beginPath();
    ctx.ellipse(cw * 0.5, ch * 0.93, bossSize * 0.34, bossSize * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    drawSpriteSheetFrame(ctx, currentHomeBossId, cw * 0.5, ch * 0.93, bossSize, t, {
      phaseOffset: 0.1,
      fps: 5.0,
      anchor: "bottom",
    });
    homeSheetRaf = requestAnimationFrame(tick);
  }
  homeSheetRaf = requestAnimationFrame(tick);
}

function startModalChampSheet(cvs, champId) {
  stopModalPuppet();
  if (!cvs || !champId) return;
  preloadSpriteSheets([champId]);
  const ctx = cvs.getContext("2d");
  const t0 = performance.now();
  function tick(now) {
    if (!cvs.isConnected) { modalSheetRaf = 0; return; }
    const rect = cvs.getBoundingClientRect();
    const cw = Math.max(140, Math.round(rect.width || 220));
    const ch = Math.max(140, Math.round(rect.height || 220));
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    if (cvs.width !== Math.round(cw * dpr) || cvs.height !== Math.round(ch * dpr)) {
      cvs.width = Math.round(cw * dpr);
      cvs.height = Math.round(ch * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    const t = (now - t0) / 1000;
    const spriteSize = Math.min(cw * 0.88, ch * 0.72);
    ctx.fillStyle = "rgba(15, 23, 42, 0.36)";
    ctx.beginPath();
    ctx.ellipse(cw * 0.5, ch * 0.82, spriteSize * 0.34, ch * 0.04, 0, 0, Math.PI * 2);
    ctx.fill();
    drawSpriteSheetFrame(ctx, champId, cw * 0.5, ch * 0.81, spriteSize, t, {
      phaseOffset: 0.05,
      fps: 5.4,
      anchor: "bottom",
    });
    modalSheetRaf = requestAnimationFrame(tick);
  }
  modalSheetRaf = requestAnimationFrame(tick);
}

function stopModalParticles() {
  if (modalParticleRaf) {
    cancelAnimationFrame(modalParticleRaf);
    modalParticleRaf = 0;
  }
  stopModalPuppet();
}

function getParticleTheme(c, modeColor = null) {
  if (modeColor) return { colors: [modeColor, "#fde047", "#e879f9"], shape: "star", dirY: -0.45 };
  if (c.isTranscendentCard) return { colors: ["#e879f9", "#fde047", "#38bdf8"], shape: "star", dirY: -0.5 };
  switch (c.factionId) {
    case "magic": return { colors: ["#c084fc", "#fb923c", "#fde047"], shape: "ember", dirY: -0.65 };
    case "nature": return { colors: ["#7dd3fc", "#4ade80", "#a3e635"], shape: "petal", dirY: 0.38 };
    case "engineer": return { colors: ["#38bdf8", "#22d3ee", "#ffd166"], shape: "spark", dirY: -0.3 };
    case "order": return { colors: ["#fde047", "#f5b942", "#e2e8f0"], shape: "star", dirY: -0.4 };
    case "chaos": return { colors: ["#c084fc", "#f43f5e", "#a855f7"], shape: "wisp", dirY: -0.5 };
    default: return { colors: [c.color, "#fde047"], shape: "ember", dirY: -0.4 };
  }
}

function startStageParticles(backCanvas, frontCanvas, theme) {
  stopModalParticles();
  const w = 220;
  const h = 390;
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
      alpha: 0.55 + Math.random() * 0.43,
      phase: Math.random() * Math.PI * 2,
      color: theme.colors[Math.floor(Math.random() * theme.colors.length)],
    }));

  const backPool = makePool(26, 1.8, 4.2);
  const frontPool = makePool(18, 2.2, 4.8);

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
      ctx.shadowBlur = 11;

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


// ==================== CHARACTER INFO PAGE ====================
const INFO_ASSET_V = "?v=0.7.5";

function isKaelisGearChamp(c) {
  return c.id === "kaelis-gearhart";
}

// Tier options for a Champion's Info page.
function getInfoTiers(c) {
  if (isKaelisGearChamp(c)) return KAELIS_GEAR_TIERS.map((g) => ({ key: g.key, label: g.label, statStar: g.statStar, art: g.art }));
  return TIER_KEYS.map((s) => ({ key: String(s), label: s + "★", statStar: s, art: s }));
}

function hasTranscendentTier(c) {
  return Boolean(c.isTranscendentCard || (c.transcendentId && CHAMPION_MAP[c.transcendentId]));
}

function getTranscendentIdFor(c) {
  return c.isTranscendentCard ? c.id : c.transcendentId || null;
}

// Portrait for a tier. There is no _s2.jpg, so 2★ reuses the 1★ art.
function getInfoPortrait(c, tier) {
  if (c.isTranscendentCard || tier.key === "T") {
    const baseId = c.isTranscendentCard ? c.baseId : c.id;
    return "assets/champions/" + baseId + "_sT.jpg" + INFO_ASSET_V;
  }
  const art = tier.art;
  const suffix = art >= 6 ? "s7" : art >= 4 ? "s5" : art >= 3 ? "s3" : "s1";
  return "assets/champions/" + c.id + "_" + suffix + ".jpg" + INFO_ASSET_V;
}

function computeTierStats(c, tier, cardLv) {
  const star = tier.statStar;
  const webB = computeWebBonuses(progression.webRanks);
  const gWeb = webB.global || {};
  const cWeb = (webB.byChamp && webB.byChamp[c.id]) || {};
  // v0.6.9: role-driven star scaling (in-match Lv.1 reference copy)
  let atk = championCoreAtk(c, { star, battleLv: 1, cardLv, skipMilestones: true }) * (1 + (gWeb.atk || 0) + (cWeb.atk || 0));
  let rate = c.fireRate * (1 + (star - 1) * 0.48) * (1 + (gWeb.speed || 0) + (cWeb.speed || 0));
  if (isKaelisGearChamp(c)) {
    const g = KAELIS_GEAR_TIERS.find((x) => x.key === tier.key) || KAELIS_GEAR_TIERS[0];
    atk *= 1 + Math.max(0, g.gears - 1) * 0.30;
  }
  return { atk, rate, dps: atk * rate };
}

function tierBadgeText(c, tier) {
  if (tier.key === "T") return "✦ Transcendent";
  if (isKaelisGearChamp(c)) return "⚙️ " + tier.label + " Connected";
  return tier.label + " Preview";
}

function fmtNum(n, d = 0) {
  return n.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
}

function renderTierReadout(c, tier, cardLv) {
  const tiers = getInfoTiers(c);
  const base = computeTierStats(c, tiers[0], cardLv);
  const isT = tier.key === "T";
  const st = computeTierStats(c, isT ? tiers[tiers.length - 1] : tier, cardLv);
  const perkMap = STAR_TIER_PERKS[c.id] || {};
  const tId = getTranscendentIdFor(c);
  let trait;
  if (isT) {
    const tp = STAR_TIER_PERKS[tId] || {};
    trait = c.isTranscendentCard ? (perkMap[tiers[tiers.length - 1].key] || {}).trait : (tp["1"] || {}).trait;
  } else {
    trait = (perkMap[tier.key] || {}).trait || c.role;
  }
  const showDelta = isT ? true : tier.key !== tiers[0].key;
  const delta = (val, baseVal, d) => {
    if (!showDelta) return "";
    const diff = val - baseVal;
    if (Math.abs(diff) < 0.005) return "";
    const pct = baseVal > 0 ? Math.round((diff / baseVal) * 100) : 0;
    return '<span class="tier-delta">+' + fmtNum(diff, d) + " (+" + pct + "%)</span>";
  };
  const vsLabel = isKaelisGearChamp(c) ? "vs 1 Gear" : "vs 1★";
  const support = isSupportChampion(c);
  const tierStar = isT ? tiers[tiers.length - 1].statStar : tier.statStar;
  const skill = support ? supportSkillInfo(c, tierStar, 1, cardLv) : null;
  const baseSkill = support ? supportSkillInfo(c, tiers[0].statStar, 1, cardLv) : null;
  let skillDelta = "";
  if (skill && baseSkill && showDelta) {
    const diff = skill.raw - baseSkill.raw;
    if (Math.abs(diff) > 0.0001) {
      const mag = skill.kind === "pct" ? Math.round(Math.abs(diff) * 100) + "%" : skill.kind === "cd" ? fmtNum(Math.abs(diff), 1) + "s" : fmtNum(Math.abs(diff), 0);
      skillDelta = '<span class="tier-delta skill-delta">' + (diff > 0 ? "+" : "−") + mag + "</span>";
    }
  }
  const roleNote = support
    ? '<div class="tier-role-note support">🛡️ ' + rolePillInfo(c).tag + ": ATK grows only +" + Math.round(ROLE_SCALING.support.starAtk * 100) + "% per ★ — its Support Skill scales with ★ instead.</div>"
    : '<div class="tier-role-note carry">⚔️ Damage Carry: ATK grows +' + Math.round(ROLE_SCALING.carry.starAtk * 100) + '% per ★ (steep damage scaling).</div>';
  const lastCell = skill
    ? '<div class="tier-stat tier-stat-skill"><span class="tier-stat-lbl">✨ ' + skill.label + '</span><span class="tier-stat-val" data-stat="skill">' + skill.value + "</span>" + skillDelta + "</div>"
    : '<div class="tier-stat tier-stat-trait"><span class="tier-stat-lbl">✨ Special</span><span class="tier-stat-val trait-val" data-stat="trait">' + trait + "</span></div>";
  const traitLine = skill ? '<div class="tier-trait-line"><span>✨ ' + trait + "</span><span class='tier-delta'>Crit " + Math.round(computeGlobalCritPct(progression.levels)) + "%</span></div>" : "";
  return (
    roleNote +
    '<div class="tier-readout-head"><span>📊 Live Stats — <strong id="tier-readout-label">' + (isT ? "✦ Transcendent" : tier.label) + "</strong></span>" +
    '<span class="tier-readout-note">Champion Lv.' + cardLv + (showDelta ? " • gains " + vsLabel : " • base tier") + "</span></div>" +
    '<div class="tier-stats-grid v064-stat-grid-2x2" id="tier-stats-grid">' +
    '<div class="tier-stat"><span class="tier-stat-lbl">⚔️ ATK</span><span class="tier-stat-val" data-stat="atk">' + fmtNum(st.atk, 1) + "</span>" + delta(st.atk, base.atk, 1) + "</div>" +
    '<div class="tier-stat"><span class="tier-stat-lbl">⚡ Speed</span><span class="tier-stat-val" data-stat="rate">' + fmtNum(st.rate, 2) + '/s</span>' + delta(st.rate, base.rate, 2) + "</div>" +
    '<div class="tier-stat"><span class="tier-stat-lbl">💥 Crit • DPS</span><span class="tier-stat-val" data-stat="dps">' + fmtNum(st.dps, 1) + '</span><span class="tier-delta">Crit ' + Math.round(computeGlobalCritPct(progression.levels)) + "%</span></div>" +
    lastCell +
    "</div>" + traitLine
  );
}

function renderTierProgression(c, tier) {
  const tiers = getInfoTiers(c);
  const perkMap = STAR_TIER_PERKS[c.id] || {};
  const isT = tier.key === "T";
  const selIdx = isT ? tiers.length : tiers.findIndex((t) => t.key === tier.key);
  const rows = tiers.map((t, idx) => {
    const p = perkMap[t.key] || { trait: "", text: "" };
    const state = idx === selIdx ? "selected" : idx < selIdx ? "reached" : "locked";
    const tag = idx === 0 ? "Base" : idx === selIdx ? "NEW" : idx < selIdx ? "✓" : "🔒";
    return (
      '<div class="tier-prog-row ' + state + '" data-tier-row="' + t.key + '">' +
      '<span class="tier-prog-badge">' + t.label + "</span>" +
      '<div class="tier-prog-text"><strong>' + p.trait + "</strong><span>" + p.text + "</span></div>" +
      '<span class="tier-prog-state">' + tag + "</span>" +
      "</div>"
    );
  });
  const tId = getTranscendentIdFor(c);
  if (tId && TRANSCENDENT_TIER_TEXT[tId]) {
    const state = isT ? "selected" : "locked trans-row";
    rows.push(
      '<div class="tier-prog-row ' + state + '" data-tier-row="T">' +
      '<span class="tier-prog-badge">✦ T</span>' +
      '<div class="tier-prog-text"><strong>Transcendent Form</strong><span>' + TRANSCENDENT_TIER_TEXT[tId] + "</span></div>" +
      '<span class="tier-prog-state">' + (isT ? "NEW" : "🔒") + "</span>" +
      "</div>"
    );
  }
  return (
    '<div class="tier-prog-section"><div class="tier-prog-head"><h3>⭐ ' + (isKaelisGearChamp(c) ? "Connected Gear Progression" : "Star / Merge Progression") + "</h3>" +
    '<span class="tier-prog-legend">Highlighted = selected tier</span></div>' +
    '<div class="tier-prog-list" id="tier-prog-list">' + rows.join("") + "</div></div>"
  );
}


// ==================== v0.7.3: COMBAT STRIP (ATK / ATK INTERVAL / TARGET) + BOARD SYNERGY ====================
const BOARD_SYNERGY = {
  "solenne-pyra": "Solar Overdrive ignites at exactly 1, 4, or 7 Solenne copies — pair with splash-friendly slows.",
  "mimelle-jinx": "Drag onto ANY same-★ Champion to become an exact copy — duplicate your strongest carry.",
  "cassia-combo": "Every Cassia merge raises the global Combo counter, multiplying ALL Cassia shots on the board.",
  "ember-scout": "Merging Ember Scout spawns a free random 1★ Champion + refunds SP — fuels merges for every ally.",
  "t-solenne-pyra": "Rolls Flare (AoE splash) or Lance (boss beam); Solar Overdrive still keys off Solenne copies.",
  "sylvara-thorn": "Marks enemies with Corruption so they take bonus damage from ALL Champions on the board.",
  "petalia-lume": "Board-wide attack-speed aura for every ally, with an extra bonus to adjacent allies.",
  "brinelle-frost": "Blizzards freeze and clump waves so splash and AoE carries hit more enemies at once.",
  "frostling": "Banks bonus ATK onto your highest-★ Champion each wave clear and merge — feed your main carry.",
  "t-sylvara-thorn": "Massive Corruption for the whole team, plus Acid pools or Neurotoxin crit amp.",
  "kaelis-gearhart": "Links with adjacent Kaelis units — more connected Gears boost ATK & Speed.",
  "spark-link": "Drag onto ANY same-★ ally to swap tiles — snap Kaelis chains and Lunessa adjacency into place.",
  "mintara-coil": "Generates SP over time and grants team haste when merged — funds upgrades for every carry.",
  "orbitra-vale": "Orbiting spheres shred % current HP of nearby enemies — best beside slow and freeze allies.",
  "t-kaelis-gearhart": "Links with other T-Kaelis; rolls Speed Core or Power Core to supercharge the Gear chain.",
  "aurelia-verdant": "Auto-evolves into a random deck Champion over time, climbing the board toward 6★ and 7★.",
  "lunessa-moon": "Massively boosts adjacent allies' speed & crit — place your carry right beside her.",
  "yinelle-harmony": "A full row boosts her DMG and a full column boosts her Speed; both trigger Harmony Overdrive.",
  "coin-sprite": "Drag onto ANY same-★ ally to add +1★ without changing it — safely upgrade your key carry.",
  "t-aurelia-verdant": "Faster auto star-jumps with Double-Jump or Siphon; even at 7★ she radiates SP.",
  "ravelle-nocturne": "Permanently gains ATK on every elimination — snowballs beside allies that clump or slow waves.",
  "iron-striker": "Drag onto ANY ally to swap Star counts — move high ★ onto your strongest carry.",
  "isolde-solace": "Multiplies her ATK, including Frostling's banked ATK, and gains Overcharge when you spend SP.",
  "nyxara-blade": "Merging strikes PvP foes, boosts your Co-op partner, or executes Boss HP and boosts your board.",
  "t-ravelle-nocturne": "Rolls Reaper (execute low-HP foes) or Berserker (speed & crit per kill) — kill-scaling carry.",
};

function championTargetLabel(c, tier) {
  const id = c.id;
  const star = tier ? tier.statStar : 1;
  if (id === "orbitra-vale") return "Nearby";
  if (id === "t-solenne-pyra") return "Front Line • Boss";
  if (id === "coin-sprite") return "Front Line";
  if ((id === "aurelia-verdant" || id === "t-aurelia-verdant") && tier && tier.key !== "T" && star < 7 && tier.key !== "7") return "Front Line";
  if (id === "mintara-coil" && star < 5) return "Support Aura";
  return "Front Line";
}

function renderCombatStrip(c, tier, cardLv) {
  const tiers = getInfoTiers(c);
  const isT = tier.key === "T";
  const st = computeTierStats(c, isT ? tiers[tiers.length - 1] : tier, cardLv);
  const interval = st.rate > 0 ? 1 / st.rate : 0;
  const target = championTargetLabel(c, tier);
  const synergy = BOARD_SYNERGY[c.id] || c.summary || "";
  return (
    '<div class="combat-strip" id="combat-strip">' +
    '<div class="combat-pill"><span class="combat-pill-lbl">⚔️ ATK</span><span class="combat-pill-val" data-strip="atk">' + fmtNum(st.atk, 1) + "</span></div>" +
    '<div class="combat-pill"><span class="combat-pill-lbl">⏱️ ATK Interval</span><span class="combat-pill-val" data-strip="interval">' + fmtNum(interval, 2) + "s</span></div>" +
    '<div class="combat-pill"><span class="combat-pill-lbl">🎯 Target</span><span class="combat-pill-val target-val" data-strip="target">' + target + "</span></div>" +
    "</div>" +
    '<div class="board-synergy" id="board-synergy"><span class="board-synergy-lbl">🔗 Board Synergy</span><span class="board-synergy-txt">' + synergy + "</span></div>"
  );
}

function openChampionModal(c, initialStar = null) {
  stopModalParticles();
  const isTrans = Boolean(c.isTranscendentCard);
  const tModes = TRANSCENDENT_MODES[c.id] || null;
  const tiers = getInfoTiers(c);
  // v0.5.18: Default view opens on the pinnacle glossy anime portrait (7★ / 5-Gear), while keeping 1★–7★/T tier tabs.
  let tier = tiers[tiers.length - 1];
  if (initialStar && initialStar !== "T") {
    const found = tiers.find((t) => t.key === String(initialStar));
    if (found) tier = found;
  }
  if (isTrans && (initialStar === null || initialStar === "T")) tier = { key: "T", label: "✦ Transcendent", statStar: 7, art: 7 };
  let activeModeIdx = 0;

  const partners = getChampionSynergyPartners(c.id);
  // v0.7.3: stylized 3D humanoid rig prototype for base Kaelis Gearhart (all Gear tiers).
  const use3D = has3DChampionRig(c.id) && isRig3DAvailable();
  const perksHtml = c.perks.map((p) => "<li>" + p + "</li>").join("");

  const cardLv = getCardLevel(c.id);
  const unlocked = isChampionUnlocked(c);
  const upgCost = getCardUpgradeCost(c, cardLv);
  const baseDef = c.baseId ? CHAMPION_MAP[c.baseId] : null;
  const baseLv = c.baseId ? getCardLevel(c.baseId) : 0;

  // Champion Level (compact) — no account-wide boost numbers here.
  let progHtml = "";
  if (!unlocked && isTrans && baseDef) {
    progHtml =
      '<div class="prog-upgrade-box compact-level-box">' +
      '<div><strong>🔒 Transcendent Locked</strong><br/><span style="color:#94a3b8;">Upgrade ' + baseDef.name + " to Lv.10 (" + baseLv + "/10) to unlock!</span></div>" +
      '<button class="prog-upgrade-btn" id="btn-jump-base">View Base</button>' +
      "</div>";
  } else if (!unlocked && !isTrans) {
    const uCost = c.unlockCost || 250;
    progHtml =
      '<div class="prog-upgrade-box compact-level-box">' +
      '<div><strong>🔒 Champion Locked</strong><br/><span style="color:#94a3b8;">Unlock permanently for Progression Mode (🪙 ' + progression.gold.toLocaleString() + " available)</span></div>" +
      '<button class="prog-upgrade-btn" id="btn-unlock-card"' + (progression.gold < uCost ? " disabled" : "") + ">Unlock 🪙 " + uCost + "</button>" +
      "</div>";
  } else {
    const actionBtns = progression.sandbox
      ? '<div class="prog-upgrade-actions">' +
        (cardLv < 10 ? '<button class="prog-upgrade-btn" id="btn-upgrade-card">⬆ Lv.' + (cardLv + 1) + " (Free)</button>" : '<span style="color:#4ade80;font-weight:900;font-size:11px;">✦ MAX LV.10</span>') +
        (cardLv < 10 ? '<button class="prog-upgrade-btn secondary" id="btn-max-card">MAX</button>' : "") +
        (cardLv > 1 ? '<button class="prog-upgrade-btn secondary" id="btn-reset-card">Reset Lv.1</button>' : "") +
        "</div>"
      : (upgCost
        ? '<button class="prog-upgrade-btn" id="btn-upgrade-card"' + (progression.gold < upgCost ? " disabled" : "") + ">⬆ Lv." + (cardLv + 1) + " • 🪙 " + upgCost + "</button>"
        : '<span style="color:#4ade80;font-weight:900;font-size:11px;">✦ MAX LV.10</span>');
    progHtml =
      '<div class="prog-upgrade-box compact-level-box">' +
      '<div><strong>Champion Level: Lv.' + cardLv + '/10</strong><br/><span style="color:#cbd5e1;">+' + ((cardLv - 1) * 3) + "% Base ATK from her Champion Level</span></div>" +
      actionBtns +
      "</div>";
  }

  const mDef = c.milestones || {};
  const milestoneRows = [
    { lv: 3, text: mDef.lv3 },
    { lv: 6, text: mDef.lv6 },
    { lv: 9, text: mDef.lv9 },
    { lv: 10, text: mDef.lv10 },
  ].filter((m) => m.text);
  const milestonesHtml = milestoneRows.length > 0
    ? '<div class="milestone-section compact-milestones">' +
      '<div class="milestone-header"><h3>✦ Ability Milestones (Lv. 3 / 6 / 9 / 10)</h3></div>' +
      '<div class="milestone-list">' +
      milestoneRows.map((m) => {
        const isOn = cardLv >= m.lv;
        return '<div class="milestone-row' + (isOn ? " unlocked" : "") + '">' +
          '<span class="milestone-lv-tag">Lv.' + m.lv + "</span>" +
          "<span>" + m.text + "</span>" +
          '<span class="milestone-status">' + (isOn ? "✓" : "🔒") + "</span>" +
          "</div>";
      }).join("") +
      "</div></div>"
    : "";

  // Star / Merge tier selector pills
  let stageButtonsHtml = tiers
    .map((t) => '<button class="stage-pill-btn tier-pill' + (t.key === tier.key ? " active" : "") + '" data-tier="' + t.key + '">' + t.label + "</button>")
    .join("");
  if (hasTranscendentTier(c)) {
    stageButtonsHtml += '<button class="stage-pill-btn tier-pill trans-jump' + (tier.key === "T" ? " active" : "") + '" data-tier="T">✦ Transcendent</button>';
  }
  const modeButtonsHtml = isTrans && tModes
    ? '<div class="stage-pills mode-pills">' +
      tModes.map((m, idx) => '<button class="stage-pill-btn mode-pill' + (idx === 0 ? " active" : "") + '" data-mode-idx="' + idx + '" style="border-color:' + m.color + ';">' + m.icon + " " + m.name + "</button>").join("") +
      '<button class="stage-pill-btn" id="btn-view-base-card">← Base Form</button></div>'
    : "";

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
            '<img src="' + getChampionSprite(pc.id, 7) + '" alt="' + pc.name + '" />' +
            "<span>" + pc.name + "</span>" +
            "</button>"
          );
        })
        .join("") +
      "</div></div>"
    : "";

  const accentColor = isTrans && tModes ? tModes[0].color : c.color;
  const fDef = FACTION_MAP[c.factionId];
  const inDeck = loadoutState.deck.includes(c.id);

  const renderV070StatHexes = (ch, tObj, lv) => {
    const starNum = tObj && tObj.statStar ? tObj.statStar : 1;
    const lvMult = 1 + Math.max(0, (lv || 1) - 1) * 0.03;
    const starMult = 1 + Math.max(0, starNum - 1) * 0.35;
    const atkVal = Math.round((ch.baseDmg || 40) * lvMult * starMult);
    const spdVal = ((ch.attackSpeed || 1.0) * (1 + Math.max(0, starNum - 1) * 0.08)).toFixed(1) + "/s";
    const critVal = Math.round(((ch.critChance || 0.12) + Math.max(0, starNum - 1) * 0.01) * 100) + "%";
    return (
      '<div class="v070-stat-hexes" id="v070-stat-hexes">' +
      '<div class="v070-hex-badge"><span class="hex-ico">⚔️</span><span class="hex-lbl">ATK</span><strong class="hex-val">' + atkVal + '</strong></div>' +
      '<div class="v070-hex-badge"><span class="hex-ico">⚡</span><span class="hex-lbl">SPD</span><strong class="hex-val">' + spdVal + '</strong></div>' +
      '<div class="v070-hex-badge"><span class="hex-ico">🎯</span><span class="hex-lbl">CRIT</span><strong class="hex-val">' + critVal + '</strong></div>' +
      '</div>'
    );
  };
  const shortPowerLine = (c.summary || "").split(/(?<=[.!?])\s+/)[0] || c.role || "Tactical Champion";
  const mergePerkLine = (c.perks && c.perks[0]) ? c.perks[0] : "Merging boosts attack speed and star power.";

  champModalBody.innerHTML =
    '<div class="v070-char-banner">' +
    '<h2 class="info-name v070-char-title">' + c.name + "</h2>" +
    '<div class="v070-char-subrow">' +
    '<span class="rarity-tag ' + c.rarity + '">' + (isTrans ? "✦ TRANSCENDENT" : (fDef ? fDef.icon + " " + fDef.name : c.faction)) + "</span>" +
    '<span class="info-role">' + c.role + "</span>" +
    (inDeck ? '<span class="in-deck-badge inline">IN DECK</span>' : "") +
    "</div></div>" +
    '<div class="stage-25d-wrap info-stage-wrap v070-workshop-stage">' +
    '<div class="stage-25d-card' + (isTrans ? " is-trans" : "") + (hasSpriteSheet(c.id) ? " is-puppet-stage" : "") + '" id="stage-25d-card" style="--stage-accent:' + accentColor + ";--stage-glow:" + accentColor + '66;">' +
    '<canvas class="stage-particles back" id="stage-p-back"></canvas>' +
    (use3D
      ? '<img class="stage-25d-img puppet-hidden" id="stage-25d-img" src="' + getInfoPortrait(c, tier) + '" alt="' + c.name + '" />' +
        '<canvas class="stage-3d-canvas" id="stage-3d-canvas" aria-label="' + c.name + ' interactive 3D model"></canvas>' +
        '<div class="rig3d-pill" id="rig3d-pill">✨ 3D Rig • Drag to Spin</div>'
      : hasSpriteSheet(c.id)
      ? '<img class="stage-25d-img puppet-hidden" id="stage-25d-img" src="' + getInfoPortrait(c, tier) + '" alt="' + c.name + '" />' +
        '<canvas class="stage-puppet-canvas" id="stage-puppet-canvas" aria-label="' + c.name + ' animated sprite"></canvas>'
      : '<img class="stage-25d-img" id="stage-25d-img" src="' + getInfoPortrait(c, tier) + '" alt="' + c.name + '" />') +
    '<canvas class="stage-particles front" id="stage-p-front"></canvas>' +
    '<div class="stage-holo-sheen"></div>' +
    '<div class="stage-badge-bottom" id="stage-badge-bottom">' + tierBadgeText(c, tier) + "</div>" +
    "</div>" +
    "</div>" +
    '<div class="stage-pills tier-pills v070-tier-bar" id="tier-pills" role="tablist" aria-label="Star / merge tier">' + stageButtonsHtml + "</div>" +
    modeButtonsHtml +
    '<div id="combat-strip-wrap">' + renderV070StatHexes(c, tier, cardLv) + "</div>" +
    '<div class="v070-power-card">' +
    '<div class="v070-power-ico">' + (fDef ? fDef.icon : "⚙️") + "</div>" +
    '<div class="v070-power-lines">' +
    '<div class="v070-power-line"><strong>' + c.role + ":</strong> " + shortPowerLine + "</div>" +
    '<div class="v070-power-line sub"><strong>Merge perk:</strong> ' + mergePerkLine + "</div>" +
    "</div></div>" +
    '<div class="info-deck-actions" id="info-deck-actions"></div>' +
    progHtml +
    dualModeHtml +
    '<details class="info-sp-perks v070-more-details"><summary>More Details, Milestones &amp; Synergies ▾</summary>' +
    '<div class="tier-readout" id="tier-readout">' + renderTierReadout(c, tier, cardLv) + "</div>" +
    '<div id="tier-progression">' + renderTierProgression(c, tier) + "</div>" +
    milestonesHtml +
    partnerHtml +
    '<ul class="perk-list">' + perksHtml + "</ul></details>";

  const stageCard = champModalBody.querySelector("#stage-25d-card");
  const stageImg = champModalBody.querySelector("#stage-25d-img");
  const stageBadge = champModalBody.querySelector("#stage-badge-bottom");
  const backCanvas = champModalBody.querySelector("#stage-p-back");
  const frontCanvas = champModalBody.querySelector("#stage-p-front");

  startStageParticles(backCanvas, frontCanvas, getParticleTheme(c, isTrans && tModes ? tModes[0].color : null));

  const stagePuppetCvs = champModalBody.querySelector("#stage-puppet-canvas");
  const stage3dCvs = champModalBody.querySelector("#stage-3d-canvas");
  if (stage3dCvs) {
    stopModalPuppet();
    modal3dStage = mountChampionStage(stage3dCvs, c.id);
    if (!modal3dStage) startModalChampSheet(stage3dCvs, c.id);
  } else if (stagePuppetCvs) {
    startModalChampSheet(stagePuppetCvs, c.id);
  } else if (stageCard && stageImg) {
    attachLiveStage(stageCard, stageImg, { champId: c.id });
  }

  const refreshTier = () => {
    const nextSrc = getInfoPortrait(c, tier);
    stageImg.src = nextSrc;
    setStageChampion(stageCard, c.id, nextSrc);
    stageBadge.textContent = tierBadgeText(c, tier);
    champModalBody.querySelector("#tier-readout").innerHTML = renderTierReadout(c, tier, cardLv);
    champModalBody.querySelector("#tier-progression").innerHTML = renderTierProgression(c, tier);
    const stripWrap = champModalBody.querySelector("#combat-strip-wrap");
    if (stripWrap) stripWrap.innerHTML = renderV070StatHexes(c, tier, cardLv);
    champModalBody.querySelectorAll(".tier-pill").forEach((b) => b.classList.toggle("active", b.dataset.tier === tier.key));
    stageCard.classList.toggle("is-trans", isTrans || tier.key === "T");
    champModalBody.dataset.tier = tier.key;
    popLiveStage(stageCard, 1.0);
  };
  champModalBody.dataset.tier = tier.key;
  champModalBody.dataset.champId = c.id;

  champModalBody.querySelectorAll(".tier-pill[data-tier]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.tier;
      if (key === "T") {
        if (isTrans) {
          tier = { key: "T", label: "✦ Transcendent", statStar: 7, art: 7 };
          refreshTier();
          return;
        }
        const tc = CHAMPION_MAP[c.transcendentId];
        if (tc) openChampionModal(tc, "T");
        return;
      }
      const found = tiers.find((t) => t.key === key);
      if (!found) return;
      if (isTrans) {
        // Star tiers on a Transcendent card preview that star of her Transcendent form.
        tier = found;
        refreshTier();
        // keep the Transcendent art on every star of the T card
        const tSrc = getInfoPortrait(c, { key: "T" });
        stageImg.src = tSrc;
        setStageChampion(stageCard, c.id, tSrc);
        return;
      }
      tier = found;
      refreshTier();
    });
  });

  // Equip / Swap in Deck button
  const actionsEl = champModalBody.querySelector("#info-deck-actions");
  const renderDeckActions = () => {
    const nowIn = loadoutState.deck.includes(c.id);
    let label;
    let cls = "btn-primary";
    if (!unlocked) {
      label = c.isTranscendentCard ? "🔒 Transcendent Locked" : "🪙 Unlock to Equip";
      cls = "btn-secondary";
    } else if (nowIn) {
      label = "✓ In Deck — Remove";
      cls = "btn-secondary in-deck-remove";
    } else if (loadoutState.deck.length < 5) {
      label = "➕ Equip in Deck";
    } else {
      label = "⇄ Swap into Deck";
    }
    const swapPicker = pendingSwapId === c.id && !nowIn
      ? '<div class="modal-swap-picker"><span>⇄ Tap a slot to replace with <strong>' + c.name + "</strong>:</span><div class=\"modal-swap-slots\">" +
        loadoutState.deck.map((id, i) => {
          const dc = CHAMPION_MAP[id];
          return '<button class="modal-swap-slot" data-slot="' + i + '"><img src="' + getChampionSprite(id, 7) + '" alt="' + dc.name + '" /><span>' + dc.name.split(" ")[0] + "</span></button>";
        }).join("") +
        '</div><button class="swap-cancel-btn" id="btn-modal-cancel-swap">Cancel</button></div>'
      : "";
    actionsEl.innerHTML = '<button class="' + cls + ' info-equip-btn" id="btn-info-equip">' + label + "</button>" + swapPicker;
    const eq = actionsEl.querySelector("#btn-info-equip");
    eq.addEventListener("click", () => {
      if (!unlocked) {
        closeChampModal();
        openSkillWebForChampion(c);
        return;
      }
      toggleDeckMembership(c);
      renderLoadout();
      openChampionModal(c, tier.key);
    });
    actionsEl.querySelectorAll(".modal-swap-slot").forEach((b) => {
      b.addEventListener("click", () => {
        completeSwap(Number(b.dataset.slot));
        openChampionModal(c, tier.key);
      });
    });
    const cancel = actionsEl.querySelector("#btn-modal-cancel-swap");
    if (cancel) {
      cancel.addEventListener("click", () => {
        pendingSwapId = null;
        renderLoadout();
        openChampionModal(c, tier.key);
      });
    }
  };
  renderDeckActions();

  champModalBody.querySelectorAll(".stage-pill-btn[data-mode-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeModeIdx = Number(btn.dataset.modeIdx);
      const m = tModes[activeModeIdx];
      stageCard.style.setProperty("--stage-accent", m.color);
      stageCard.style.setProperty("--stage-glow", m.color + "66");
      const box = champModalBody.querySelector("#dual-mode-box");
      if (box) box.innerHTML = "<strong>" + m.icon + " Dual-Mode Twist (" + m.name + "):</strong> " + m.desc;
      champModalBody.querySelectorAll(".stage-pill-btn[data-mode-idx]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      startStageParticles(backCanvas, frontCanvas, getParticleTheme(c, m.color));
      popLiveStage(stageCard, 0.9);
    });
  });

  const btnViewBase = champModalBody.querySelector("#btn-view-base-card") || champModalBody.querySelector("#btn-jump-base");
  if (btnViewBase && baseDef) {
    btnViewBase.addEventListener("click", () => openChampionModal(baseDef));
  }

  const btnUnlockCard = champModalBody.querySelector("#btn-unlock-card");
  if (btnUnlockCard) {
    btnUnlockCard.addEventListener("click", () => {
      if (unlockBaseChampion(c)) {
        renderLoadout();
        openChampionModal(c, tier.key);
      }
    });
  }

  const refreshAfterLevelChange = () => {
    saveProgression();
    syncHubHeader();
    if (loadoutState.activeScreen === "home") renderHome();
    else renderLoadout();
    openChampionModal(c, tier.key);
  };
  const btnUpgradeCard = champModalBody.querySelector("#btn-upgrade-card");
  if (btnUpgradeCard && cardLv < 10) {
    btnUpgradeCard.addEventListener("click", () => {
      if (!progression.sandbox) {
        if (!upgCost || progression.gold < upgCost) return;
        progression.gold -= upgCost;
      }
      progression.levels[c.id] = cardLv + 1;
      refreshAfterLevelChange();
    });
  }
  const btnMaxCard = champModalBody.querySelector("#btn-max-card");
  if (btnMaxCard && progression.sandbox) {
    btnMaxCard.addEventListener("click", () => {
      progression.levels[c.id] = 10;
      refreshAfterLevelChange();
    });
  }
  const btnResetCard = champModalBody.querySelector("#btn-reset-card");
  if (btnResetCard && progression.sandbox) {
    btnResetCard.addEventListener("click", () => {
      progression.levels[c.id] = 1;
      refreshAfterLevelChange();
    });
  }

  champModalBody.querySelectorAll(".partner-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pc = CHAMPION_MAP[btn.dataset.partnerId];
      if (pc) openChampionModal(pc);
    });
  });

  champModal.classList.remove("hidden");
}

function closeChampModal() {
  stopModalParticles();
  champModal.classList.add("hidden");
}

champModalClose.addEventListener("click", closeChampModal);
champModal.addEventListener("click", (e) => {
  if (e.target === champModal) closeChampModal();
});

// ==================== BATTLE LIFECYCLE ====================
function startBattle(forcedModeId = null) {
  if (loadoutState.deck.length !== 5) {
    showScreen("deck");
    showDeckToast("Pick 5 Champions for your Active Deck first!");
    return;
  }
  if (forcedModeId) loadoutState.modeId = forcedModeId;

  const season = getActiveSeason();
  showScreen("battle");
  playBattleLaunchFlourish(); // v0.6.12: quick non-blocking "DEFEND!" launch flourish
  resultModal.classList.add("hidden");
  resultShown = false;
  paused = false;
  speedMult = 1;
  btnSpeed.textContent = "1×";
  btnSpeed.classList.remove("active");
  btnPause.textContent = "⏸";
  btnPause.classList.remove("active");
  resetInteraction();

  match = new MatchController({
    deck: loadoutState.deck,
    boardId: loadoutState.boardId,
    commanderId: loadoutState.commanderId,
    modeId: loadoutState.modeId,
    aiDifficulty: loadoutState.aiDifficulty,
    coopPartnerId: loadoutState.coopPartnerId,
    cardLevels: progression.levels,
    skillRanks: progression.skillRanks,
    webRanks: progression.webRanks,
    season,
  });

  preloadDeckSprites(loadoutState.deck);
  if (match.ai) preloadDeckSprites(match.ai.deck);

  renderer = new GameRenderer(canvas);
  renderer.resize();

  hudCmdIcon.textContent = match.player.commanderDef.icon;
  hudCmdName.textContent = match.player.commanderDef.name;
  if (match.player.boardId === "quantum-core") btnBoardSkill.classList.remove("hidden");
  else btnBoardSkill.classList.add("hidden");

  buildUpgradeBar();
  closeBattleUpgradePopup();
  hideFieldInspector();
  syncHud();
  lastTs = performance.now();
  cancelAnimationFrame(rafId);
  loopRunning = true;
  rafId = requestAnimationFrame(loop);
}

function resetInteraction() {
  uiState.selectedIdx = -1;
  uiState.inspectAiIdx = -1;
  hideFieldInspector();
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
      '<img class="upg-thumb" src="' + getChampionSprite(id, 7) + '" alt="' + c.name + '" />' +
      '<span class="upg-lv">Lv.1</span>' +
      '<span class="upg-cost">100 SP</span>';
    btn.addEventListener("click", () => {
      // v0.5.16: open the In-Battle Upgrade Popup instead of spending SP instantly
      openBattleUpgradePopup(id);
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

  // v0.6.5: Upcoming Boss preview strip
  if (bossPreviewStrip && eng.getNextBossInfo) {
    const bi = eng.getNextBossInfo();
    if (bi && bi.bossDef) {
      bossPreviewStrip.classList.remove("hidden");
      bossPreviewStrip.classList.toggle("is-boss-wave", bi.isBossWave);
      if (bi.isBossWave) {
        bossPreviewStrip.innerHTML =
          '<span class="bp-tag">👑 BOSS ROUND</span><span>' +
          bi.bossDef.icon + " " + bi.bossDef.name + " — " + bi.bossDef.abilityName +
          "</span>";
      } else {
        const wLbl = bi.wavesUntil === 1 ? "Next Wave" : "in " + bi.wavesUntil + " waves";
        bossPreviewStrip.innerHTML =
          '<span class="bp-tag">👑 Boss ' + wLbl + "</span><span>" +
          bi.bossDef.icon + " " + bi.bossDef.name + " (" + bi.bossDef.abilityName + ")" +
          "</span>";
      }
    } else {
      bossPreviewStrip.classList.add("hidden");
    }
  }

  // v0.6.5: Snappy non-blocking BOSS ROUND banner
  if (bossRoundBanner) {
    const bb = eng.bossBanner;
    if (bb && bb.bossDef) {
      bossRoundBanner.style.setProperty("--boss-accent", bb.bossDef.color || "#f97316");
      if (bossBannerImg && bossBannerImg.getAttribute("src") !== bb.bossDef.sprite) {
        bossBannerImg.src = bb.bossDef.sprite;
      }
      if (bossBannerKicker) bossBannerKicker.textContent = "👑 BOSS ROUND • WAVE " + bb.wave;
      if (bossBannerName) bossBannerName.textContent = bb.bossDef.icon + " " + bb.bossDef.name;
      if (bossBannerDesc) bossBannerDesc.textContent = bb.bossDef.abilityName + ": " + bb.bossDef.abilityDesc;
      bossRoundBanner.classList.remove("hidden");
    } else {
      bossRoundBanner.classList.add("hidden");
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
  // v0.5.16: keep open popups in sync with live SP / levels / buffs
  if (battleUpgradeChampId) renderBattleUpgradePopup();
  renderFieldInspector();
}

function showResultModal() {
  resultShown = true;
  const eng = match.player;
  if (match.modeId === "endless") saveBestWave(STORAGE_BEST_WAVE, match.wave);
  if (match.modeId === "coop") saveBestWave(STORAGE_BEST_COOP, match.wave);
  recordStageBest(match.modeId, match.wave); // v0.6.6: per-stage best wave for the Home milestone bar

  const won = match.status === "victory";
  const webB = computeWebBonuses(progression.webRanks);
  const rawGold = match.wave * 50 + eng.kills * 2 + (won ? 280 : 0) + (eng.bossBountyGold || 0);
  const goldEarned = Math.round(rawGold * (1 + (webB.global.goldGain || 0)));
  const gemsEarned = eng.bossBountyGems || 0;
  const spEarned = Math.max(1, Math.floor(match.wave / 2) + (won ? 3 : 0));
  progression.gold += goldEarned;
  if (gemsEarned > 0) progression.gems = (typeof progression.gems === "number" ? progression.gems : 250) + gemsEarned;
  progression.skillPoints += spEarned;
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
  resultStats.innerHTML =
    '<div class="stat-box"><div class="val">' + match.wave + '</div><div class="lbl">Wave</div></div>' +
    '<div class="stat-box"><div class="val">+' + goldEarned + ' 🪙</div><div class="lbl">Gold</div></div>' +
    (gemsEarned > 0
      ? '<div class="stat-box"><div class="val">+' + gemsEarned + ' 💎</div><div class="lbl">Boss Bounty</div></div>'
      : '<div class="stat-box"><div class="val">+' + spEarned + ' ⚡</div><div class="lbl">Skill Pts</div></div>');

  const entries = Object.entries(eng.damageByChamp).sort((a, b) => b[1] - a[1]);
  const maxDmg = Math.max(1, entries[0] ? entries[0][1] : 1);
  resultDmgList.innerHTML = entries
    .map(([id, dmg]) => {
      const c = CHAMPION_MAP[id];
      const pct = Math.round((dmg / maxDmg) * 100);
      return (
        '<div class="dmg-row">' +
        '<span class="dmg-name">' + (c ? c.name : id) + "</span>" +
        '<div class="dmg-bar-wrap"><div class="dmg-bar" style="width:' + pct + "%;background:" + (c ? c.color : "#38bdf8") + ';"></div></div>' +
        '<span class="dmg-val">' + Math.round(dmg).toLocaleString() + "</span>" +
        "</div>"
      );
    })
    .join("") +
    '<div style="font-size:11px;color:#94a3b8;text-align:center;margin-top:6px;">Total DMG: ' + Math.round(pTotalDmg).toLocaleString() + " • Peak Star: " + eng.peakStar + "★" + (eng.peakKaelisChain >= 2 ? " • Peak Kaelis Chain: ×" + eng.peakKaelisChain : "") + "</div>";

  resultModal.classList.remove("hidden");
}

function loop(ts) {
  if (!loopRunning) return;
  loopFrames++;
  const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;

  if (match && !paused && match.status === "playing") {
    match.update(rawDt * speedMult);
    syncHud();
    if (match.status !== "playing" && !resultShown) {
      closeBattleUpgradePopup();
      hideFieldInspector();
      showResultModal();
    }
  }
  if (match && renderer) {
    // GameRenderer exposes draw(); render() kept as an alias for safety.
    if (typeof renderer.draw === "function") renderer.draw(match, uiState);
    else if (typeof renderer.render === "function") renderer.render(match, uiState);
  }
  rafId = requestAnimationFrame(loop);
}


// ==================== v0.5.16: IN-BATTLE READABILITY POPUPS ====================
const battleUpgradeModal = document.getElementById("battle-upgrade-modal");
const battleUpgradeCard = document.getElementById("battle-upgrade-card");
const fieldInspector = document.getElementById("field-inspector");
let battleUpgradeChampId = null;
let inspectorUid = null;
let inspectorHtml = "";

function escHtml(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
}

function factionOf(c) {
  return FACTION_MAP[c.factionId] || { name: c.faction || "", icon: "" };
}

function pctTxt(x) {
  return Math.round(x * 100) + "%";
}

function resizeBattleCanvas() {
  if (renderer && typeof renderer.resize === "function") renderer.resize();
}

// Reference stats for one copy of this Champion at a given in-match level (1★ base copy).
function inMatchRefStats(c, lv) {
  const cardLv = getCardLevel(c.isTranscendentCard ? c.baseId : c.id);
  const atk = championCoreAtk(c, { star: 1, battleLv: lv, cardLv });
  const rate = c.fireRate;
  return { atk, rate, dps: atk * rate, mult: roleBattleLevelAtkMult(c, lv) };
}

function perkLines(c) {
  return (c.perks || []).map((p, i) => {
    const m = /^Lv\.(\d+)\s*:\s*(.*)$/.exec(p);
    return { lv: m ? Number(m[1]) : i + 1, text: m ? m[2] : p };
  });
}

function renderBattleUpgradePopup() {
  if (!match || !battleUpgradeChampId) return;
  const eng = match.player;
  const id = battleUpgradeChampId;
  const c = CHAMPION_MAP[id];
  if (!c) return;
  const f = factionOf(c);
  const lv = eng.levels[id] || 1;
  const cost = eng.getUpgradeCost(id);
  const isMax = !cost;
  const nextLv = isMax ? lv : lv + 1;
  const cur = inMatchRefStats(c, lv);
  const nxt = inMatchRefStats(c, nextLv);
  const onBoard = eng.grid.filter((u) => u && u.id === id);
  const lines = perkLines(c);

  const abilities = lines
    .map((p) => {
      const cls = p.lv === lv ? "current" : !isMax && p.lv === nextLv ? "next" : p.lv > lv ? "locked" : "";
      const tag = p.lv === lv ? " ◀ active" : !isMax && p.lv === nextLv ? " ◀ unlocks next" : "";
      return '<li class="' + cls + '"><b>Lv.' + p.lv + ":</b> " + escHtml(p.text) + tag + "</li>";
    })
    .join("");

  const buCardLv = getCardLevel(c.isTranscendentCard ? c.baseId : c.id);
  const buStar = onBoard.length ? Math.max(...onBoard.map((u) => u.star)) : 1;
  const skillAt = (lvl) => (isSupportChampion(c) ? supportSkillInfo(c, buStar, lvl, buCardLv, eng.grid) : null);
  const statCol = (label, s, cls, lvl) => {
    const sk = skillAt(lvl);
    return '<div class="bu-lv-col ' + cls + '"><div class="bu-lv-title">' + label + "</div>" +
    '<div class="bu-stat"><span>⚔️ ATK</span><b>' + fmtNum(s.atk, 1) + "</b></div>" +
    '<div class="bu-stat"><span>⏱️ Fire Rate</span><b>' + fmtNum(s.rate, 2) + "/s</b></div>" +
    '<div class="bu-stat"><span>💥 Est. DPS</span><b>' + fmtNum(s.dps, 1) + "</b></div>" +
    '<div class="bu-stat"><span>📈 Lv. Mult</span><b>×' + fmtNum(s.mult, 2) + "</b></div>" +
    (sk ? '<div class="bu-stat bu-stat-skill"><span>✨ ' + escHtml(sk.label) + "</span><b>" + escHtml(sk.value) + "</b></div>" : "") +
    "</div>";
  };

  let deltas = "";
  if (!isMax) {
    const dAtk = nxt.atk - cur.atk;
    const dDps = nxt.dps - cur.dps;
    deltas =
      '<div class="bu-deltas">' +
      '<span class="bu-delta">⚔️ ATK +' + fmtNum(dAtk, 1) + " (+" + Math.round((dAtk / cur.atk) * 100) + "%)</span>" +
      '<span class="bu-delta">💥 DPS +' + fmtNum(dDps, 1) + " (+" + Math.round((dDps / cur.dps) * 100) + "%)</span>" +
      (isSupportChampion(c)
        ? (() => { const a = skillAt(lv); const b = skillAt(nextLv); return '<span class="bu-delta bu-delta-support">✨ ' + escHtml(a.label) + ": " + escHtml(a.value) + " → " + escHtml(b.value) + " (Support Skill +" + Math.round(ROLE_SCALING.support.skillPerBattleLevel * 100) + "% potency)</span>"; })() +
          '<span class="bu-delta bu-delta-low">⚔️ Only +' + Math.round(ROLE_SCALING.support.battleLevelAtk * 100) + "% ATK per level (Support)</span>"
        : '<span class="bu-delta bu-delta-carry">📈 +' + Math.round(ROLE_SCALING.carry.battleLevelAtk * 100) + "% base ATK per level (Carry)</span>") +
      "</div>";
  }

  const boardTxt = onBoard.length
    ? "On board now: " + onBoard.length + " cop" + (onBoard.length === 1 ? "y" : "ies") + " (" + onBoard.map((u) => u.star + "★").join(", ") + ") — every copy of her levels up together."
    : "Not on the board yet — the upgrade applies to every copy you summon or merge.";

  let btnLabel;
  let disabled = false;
  if (isMax) {
    btnLabel = "✦ MAX Lv.5";
    disabled = true;
  } else if (eng.sp < cost) {
    btnLabel = "Need " + cost + " SP for Lv." + nextLv + " (have " + Math.floor(eng.sp) + ")";
    disabled = true;
  } else {
    btnLabel = "Upgrade to Lv." + nextLv + " (" + cost + " SP)";
  }

  battleUpgradeCard.style.setProperty("--fc", c.color || "#38bdf8");
  battleUpgradeCard.innerHTML =
    '<button class="bu-close" id="bu-close" aria-label="Close">✕</button>' +
    '<div class="bu-head">' +
    '<img class="bu-thumb" src="' + getChampionSprite(id, 7) + '" alt="' + escHtml(c.name) + '" />' +
    '<div><div class="bu-name">' + escHtml(c.name) + "</div>" +
    '<div class="bu-badges"><span class="bu-badge faction">' + escHtml((f.icon ? f.icon + " " : "") + (f.name || c.faction)) + "</span>" +
    rolePillHtml(c) +
    '<span class="bu-badge">' + escHtml(c.role || "") + "</span>" +
    '<span class="bu-badge">In-Match Lv.' + lv + (isMax ? " (MAX)" : "") + "</span></div></div></div>" +
    '<p class="bu-desc">' + escHtml(c.summary || "") + (c.starNotes ? " <i>" + escHtml(c.starNotes) + "</i>" : "") + "</p>" +
    '<div class="bu-section-title">✨ Abilities & SP Upgrade Perks</div>' +
    '<ul class="bu-abilities">' + abilities + "</ul>" +
    '<div class="bu-section-title">⬆ ' + (isMax ? "Current Level" : "Lv." + lv + " → Lv." + nextLv) + ' <span style="font-weight:600;text-transform:none;color:#94a3b8;">(1★ base copy)</span></div>' +
    '<div class="bu-levels">' + statCol("Now • Lv." + lv, cur, "cur", lv) + (isMax ? "" : '<div class="bu-arrow">➜</div>' + statCol("Next • Lv." + nextLv, nxt, "next", nextLv)) + "</div>" +
    deltas +
    '<div class="bu-onboard">' + escHtml(boardTxt) + "</div>" +
    '<div class="bu-actions"><button class="bu-upgrade-btn" id="bu-upgrade"' + (disabled ? " disabled" : "") + ">" + btnLabel + "</button></div>" +
    '<div class="bu-sp-note">Your SP: ⚡ ' + Math.floor(eng.sp) + (isMax ? "" : " • tap again to keep upgrading") + "</div>";

  battleUpgradeCard.querySelector("#bu-close").addEventListener("click", closeBattleUpgradePopup);
  const upBtn = battleUpgradeCard.querySelector("#bu-upgrade");
  upBtn.addEventListener("click", () => {
    if (match && match.player.upgradeChampion(id)) {
      syncHud();
      renderBattleUpgradePopup();
    }
  });
}

function openBattleUpgradePopup(id) {
  if (!match || match.status !== "playing") return;
  battleUpgradeChampId = id;
  battleUpgradeModal.classList.add("battle-upgrade-overlay");
  battleUpgradeModal.classList.remove("hidden");
  renderBattleUpgradePopup();
}

function closeBattleUpgradePopup() {
  battleUpgradeChampId = null;
  battleUpgradeModal.classList.add("hidden");
}

battleUpgradeModal.addEventListener("click", (ev) => {
  if (ev.target === battleUpgradeModal) closeBattleUpgradePopup();
});

// Live combat stats for a unit standing on tile idx (mirrors engine fireUnit / update math).
// v0.6.9: Role identity helpers (Carry vs Support)
function rolePillHtml(c, extraCls = "") {
  const p = rolePillInfo(c);
  return '<span class="role-pill role-' + p.cls + " " + extraCls + '" title="' + (p.group === "carry" ? "Damage Carry — high ATK, steep scaling" : p.tag + " — low ATK, strong skill scaling") + '">' + p.icon + " " + p.tag + "</span>";
}

function scalingTagHtml(c) {
  return isSupportChampion(c)
    ? '<span class="scaling-tag scaling-support">✨ Utility Scaling • Low ATK</span>'
    : '<span class="scaling-tag scaling-carry">📈 High Damage Scaling</span>';
}

function renderDeckRoleMix() {
  const el = document.getElementById("deck-role-mix");
  if (!el) return;
  const ids = (loadoutState.deck || []).filter((id) => CHAMPION_MAP[id]);
  const carries = ids.filter((id) => getRoleGroup(id) === "carry").length;
  const supports = ids.length - carries;
  let tip = "";
  let tipCls = "";
  if (ids.length && carries === 0) { tip = "Tip: Add a Damage Carry for high-wave DPS"; tipCls = " warn"; }
  else if (ids.length >= 3 && supports === 0) { tip = "Tip: Supports add slows, auras, SP & star boosts that power up your Carries"; }
  else if (carries >= 1 && supports >= 1) { tip = "Balanced: Carries deal the damage, Supports amplify & feed them"; tipCls = " good"; }
  el.innerHTML =
    '<div class="deck-role-mix-row"><span class="drm-title">Deck Roles</span>' +
    '<span class="role-pill role-carry">⚔️ ' + carries + " Carr" + (carries === 1 ? "y" : "ies") + "</span>" +
    '<span class="drm-dot">•</span>' +
    '<span class="role-pill role-support">🛡️ ' + supports + " Support" + (supports === 1 ? "" : "s") + "</span></div>" +
    (tip ? '<div class="deck-role-tip' + tipCls + '">' + tip + "</div>" : "");
}

function progLvOf(eng, id) {
  return eng && typeof eng.cardLv === "function" ? eng.cardLv(id) : 1;
}

function liveUnitStats(eng, idx) {
  const u = eng.grid[idx];
  const def = CHAMPION_MAP[u.id];
  const lv = eng.levels[u.id] || 1;
  const stats = (eng.synergy && eng.synergy.unitStats && eng.synergy.unitStats[idx]) || { speedMult: 1, dmgMult: 1, critChance: 0.08 };
  const progLv = eng.cardLv(u.id);
  const progMult = championProgMult(def, progLv);
  let flatBonus = 0;
  let maxBoardStar = 1;
  if (eng.frostlingBankedAtk > 0) {
    for (const cell of eng.grid) if (cell && cell.star > maxBoardStar) maxBoardStar = cell.star;
    if (u.star >= maxBoardStar || u.id === "isolde-solace") {
      const statExplode = u.id === "isolde-solace" && eng.activeDeckSynergies.has("stat-explosion") ? 1.35 : 1.0;
      flatBonus += eng.frostlingBankedAtk * statExplode;
    }
  }
  if (u.id === "isolde-solace" && eng.isoldeOvercharge > 0) {
    const ocRate = ((lv >= 2 ? 6.5 : 4.8) + (lv - 1) * 1.8) * (progLv >= 3 ? 1.25 : 1.0);
    flatBonus += eng.isoldeOvercharge * ocRate;
  }
  let atk = (championCoreAtk(def, { star: u.star, battleLv: lv, cardLv: progLv }) + flatBonus) * stats.dmgMult;
  if (u.id === "ravelle-nocturne" || u.id === "t-ravelle-nocturne") atk += eng.ravelleBonusDmg || 0;
  else if (u.id === "cassia-combo") {
    const comboScale = (lv >= 4 ? 0.27 : lv >= 2 ? 0.22 : 0.18) * (1 + (u.star - 1) * 0.25) * (progLv >= 3 ? 1.2 : 1.0);
    atk *= 1 + (eng.cassiaCombo || 0) * comboScale;
  } else if (u.id === "solenne-pyra" || u.id === "t-solenne-pyra") {
    const isT = u.id === "t-solenne-pyra";
    const maxHeatBonus = isT ? (lv >= 4 ? 3.1 : 2.2) : lv >= 4 ? 2.4 : 1.7;
    atk *= 1 + ((u.heatStacks || 0) / 10) * maxHeatBonus;
  }
  const globalHaste = (eng.overchargerBuffTimer > 0 ? 1.6 : 1.0) * (eng.mintaraHasteTimer > 0 ? 1.15 : 1.0);
  const unitHaste = globalHaste * stats.speedMult * (u.speedBuffTimer > 0 ? 1.45 : 1.0);
  const aps = def.fireRate * (1 + (u.star - 1) * 0.48) * unitHaste;

  let crit = stats.critChance;
  if (progLv >= 10 && !def.transcendentId) crit += 0.1;
  if (u.id === "spark-link" && (u.star >= 5 || lv >= 5)) crit += 0.22;
  if (u.id === "spark-link" && progLv >= 9) crit += 0.15;
  if (u.id === "mimelle-jinx" && progLv >= 9) crit += 0.15;
  if (u.id === "iron-striker" && progLv >= 9) crit += 0.15;
  if (u.id === "nyxara-blade" && progLv >= 9) crit += 0.15;
  if (u.id === "ravelle-nocturne" && progLv >= 6) crit += 0.15;
  if (u.id === "t-ravelle-nocturne" && progLv >= 9) crit += 0.15;
  if ((u.id === "ravelle-nocturne" || u.id === "t-ravelle-nocturne") && lv >= 4) crit += u.id === "t-ravelle-nocturne" ? 0.2 : 0.15;
  if (u.id === "cassia-combo" && lv >= 5 && eng.cassiaCombo >= 15) crit += 0.15;
  if (u.id === "cassia-combo" && progLv >= 9) crit += Math.min(0.2, (eng.cassiaCombo || 0) * 0.01);
  crit = Math.min(0.95, crit);
  let critMult = (eng.globalCritMult || 1.5) + (stats.critDmgBonus || 0);
  const avgHit = atk * (1 + crit * (critMult - 1));
  return { atk, aps, dps: avgHit * aps, crit, critMult, stats };
}

function activeUnitBuffs(eng, idx, stats) {
  const u = eng.grid[idx];
  const def = CHAMPION_MAP[u.id];
  const buffs = [];
  const r = Math.floor(idx / 5);
  const c = idx % 5;
  if (u.id === "kaelis-gearhart" || u.id === "t-kaelis-gearhart") {
    const chain = stats.kaelisChainSize || 1;
    buffs.push("⚙️ Connected Gears ×" + chain);
  }
  if (eng.boardId === "apex-furnace" && r === 1 && c >= 1 && c <= 3) buffs.push("🔥 Apex Furnace tile +35% ATK");
  if (eng.boardId === "overclock-grid" && (r === 0 || r === 2) && (c === 0 || c === 4)) buffs.push("⚡ Overclock Grid tile +20% Speed");
  const board = ARENA_BOARDS.find((b) => b.id === eng.boardId);
  for (const syn of eng.activeDeckSynergyDefs || []) {
    if ((syn.groups || []).some((g) => g.includes(u.id))) buffs.push((syn.icon ? syn.icon + " " : "✦ ") + syn.name);
  }
  if (eng.season && eng.blessedSet && eng.blessedSet.has(u.id)) {
    const sb = [];
    if (eng.season.atkBonus) sb.push("+" + pctTxt(eng.season.atkBonus) + " ATK");
    if (eng.season.speedBonus) sb.push("+" + pctTxt(eng.season.speedBonus) + " Speed");
    buffs.push((eng.season.icon ? eng.season.icon + " " : "🌸 ") + "Blessed" + (sb.length ? " " + sb.join(", ") : ""));
  }
  const fBonus = (def.factionId && eng.skillBonuses && eng.skillBonuses[def.factionId]) || null;
  if (fBonus && (fBonus.atk || fBonus.speed || fBonus.crit)) {
    const parts = [];
    if (fBonus.atk) parts.push("+" + pctTxt(fBonus.atk) + " ATK");
    if (fBonus.speed) parts.push("+" + pctTxt(fBonus.speed) + " Speed");
    if (fBonus.crit) parts.push("+" + pctTxt(fBonus.crit) + " Crit");
    buffs.push("🌳 Skill Tree " + parts.join(", "));
  }
  if (u.speedBuffTimer > 0) buffs.push("💨 Haste burst +45% Speed");
  if (eng.overchargerBuffTimer > 0) buffs.push("⚡ Overcharge +60% Speed");
  if (eng.mintaraHasteTimer > 0) buffs.push("🔋 Mintara haste +15% Speed");
  if (stats.dmgMult && Math.abs(stats.dmgMult - 1) > 0.005) buffs.push("Total ATK ×" + fmtNum(stats.dmgMult, 2));
  if (stats.speedMult && Math.abs(stats.speedMult - 1) > 0.005) buffs.push("Total Speed ×" + fmtNum(stats.speedMult, 2));
  return buffs;
}

function starPerkKeyFor(star) {
  if (star >= 7) return 7;
  if (star >= 5) return 5;
  if (star >= 3) return 3;
  if (star >= 2) return 2;
  return 1;
}

function unitAbilityHtml(u) {
  const c = CHAMPION_MAP[u.id];
  const perkMap = STAR_TIER_PERKS[u.id] || {};
  const key = starPerkKeyFor(u.star);
  const unlocked = [1, 2, 3, 5, 7].filter((k) => k <= key).map((k) => perkMap[k]).filter(Boolean);
  const cur = perkMap[key];
  let html = "<b>✨ " + escHtml((cur && cur.trait) || c.role || "Ability") + ":</b> " + escHtml((cur && cur.text) || c.summary || "");
  if (c.isTranscendentCard) {
    const mode = (TRANSCENDENT_MODES[u.id] || []).find((m) => m.id === u.tMode);
    if (mode) html += "<br/><b>✦ Mode:</b> " + escHtml(mode.name + (mode.desc ? " — " + mode.desc : ""));
    if (TRANSCENDENT_TIER_TEXT[u.id]) html += "<br/>" + escHtml(TRANSCENDENT_TIER_TEXT[u.id]);
  }
  const earlier = unlocked.filter((p) => p !== cur).map((p) => p.trait);
  if (earlier.length) html += '<br/><span style="color:#94a3b8;">Also active: ' + escHtml(earlier.join(" • ")) + "</span>";
  const lv = match ? match.player.levels[u.id] || 1 : 1;
  const spPerk = perkLines(c).filter((p) => p.lv <= lv).pop();
  if (spPerk) html += "<br/><b>⬆ Lv." + spPerk.lv + " perk:</b> " + escHtml(spPerk.text);
  return html;
}

// Top-docked field inspector helpers
function unitTargetLabel(u, eng, lv, stats) {
  const progLv = eng.cardLv(u.id);
  if (u.id === "coin-sprite") return "— (SP Mine)";
  if (u.id === "mintara-coil") return u.star >= 5 ? (lv >= 4 ? "Multi ×3" : "Front") : "— (SP Gen)";
  if (u.id === "aurelia-verdant" && u.star < 7) return "— (Growth)";
  if (u.id === "t-aurelia-verdant" && u.star < 7) return "— (Growth)";
  if (u.id === "orbitra-vale") return "Area (orbit)";
  if (u.id === "spark-link") return "Multi ×" + (u.star + 1 + (lv >= 4 ? 1 : 0) + (progLv >= 3 ? 1 : 0));
  if ((u.id === "kaelis-gearhart" && (u.star >= 7 || (progLv >= 9 && (stats.kaelisChainSize || 1) >= 5))) || (u.id === "t-kaelis-gearhart" && u.star >= 5)) {
    const isT = u.id === "t-kaelis-gearhart";
    return "Multi ×" + ((isT && lv >= 5 ? 5 : 4) + (isT && progLv >= 9 ? 1 : 0));
  }
  if (u.id === "t-solenne-pyra" && eng.synergy && eng.synergy.solenneActive && u.tMode === "lance") return "Boss / Front";
  return "Front";
}

function unitSpecialStat(u, eng, lv, stats) {
  const id = u.id;
  if (id === "kaelis-gearhart" || id === "t-kaelis-gearhart") return { k: "⚙️ Connected Gears", v: "×" + (stats.kaelisChainSize || 1) };
  if (id === "solenne-pyra" || id === "t-solenne-pyra") return { k: "🔥 Heat Stacks", v: (u.heatStacks || 0) + (id === "solenne-pyra" && u.star >= 7 ? " / 14" : " / 10") };
  if (id === "cassia-combo") return { k: "🥊 Combo Stacks", v: "×" + (eng.cassiaCombo || 0) };
  if (id === "frostling" || id === "brinelle-frost") {
    if (id === "brinelle-frost") {
      const fz = supportSkillInfo(id, u.star, lv, progLvOf(eng, id));
      return { k: "❄️ Freeze Chance", v: fz.value };
    }
    const slow = Math.min(0.75, (0.22 + u.star * 0.04 + (lv >= 2 ? 0.06 : 0) + (lv >= 5 ? 0.1 : 0)) * supportSkillMult(id, u.star, lv, progLvOf(eng, id)));
    return { k: "❄️ Frost Slow", v: pctTxt(slow) };
  }
  if (id === "isolde-solace") return { k: "💠 Overcharge Stacks", v: "×" + (eng.isoldeOvercharge || 0) };
  if (id === "ravelle-nocturne" || id === "t-ravelle-nocturne") return { k: "🩸 Devour Bonus ATK", v: "+" + fmtNum(eng.ravelleBonusDmg || 0, 1) };
  if (id === "yinelle-harmony") return { k: "☯️ Row+Col Harmony", v: stats.yinelleHarmony ? "Active" : "Inactive" };
  if (id === "aurelia-verdant" || id === "t-aurelia-verdant") return { k: "🌱 Growth Timer", v: fmtNum(u.timer || 0, 1) + "s" };
  if (id === "orbitra-vale") return { k: "🛰️ Orbit Hits / Pulse", v: "≤ " + u.star };
  // v0.6.11: live cooldown status of THIS specific inspected unit (Player, Rival & Partner boards)
  if (UTILITY_COOLDOWNS[id]) {
    const cdLeft = u.abilityCd || 0;
    return cdLeft > 0 ? { k: "⏳ Ability CD", v: cdLeft.toFixed(1) + "s" } : { k: "✨ Ability", v: "Ready ✦" };
  }
  return { k: "🎯 Shots Fired", v: String(u.shots || 0) };
}

function unitKeywordTags(u, eng, lv, stats) {
  const c = CHAMPION_MAP[u.id];
  const tags = [];
  const tgt = unitTargetLabel(u, eng, lv, stats);
  if (tgt.startsWith("Multi")) tags.push("Multi Target");
  else if (tgt.startsWith("Area")) tags.push("AoE");
  else if (tgt.startsWith("Boss")) tags.push("Boss Shred");
  else if (tgt === "Front") tags.push("Single Target");
  const txt = [c.role, c.summary, c.starNotes, (c.perks || []).join(" "), Object.values(STAR_TIER_PERKS[u.id] || {}).map((p) => p.trait + " " + p.text).join(" ")].join(" ").toLowerCase();
  const kw = [
    ["gear", "Gear Link"], ["splash", "Splash"], ["slow", "Slow"], ["freeze", "Freeze"], ["frost", "Frost"],
    ["burn", "Burn"], ["heat", "Heat"], ["crit", "Crit"], ["combo", "Combo"], ["haste", "Haste"],
    [" sp", "SP Gen"], ["copy", "Copy"], ["merge", "Merge"], ["boss", "Boss DMG"], ["adjacent", "Adjacent Buff"],
    ["aura", "Aura"], ["devour", "Devour"], ["overcharge", "Overcharge"], ["swap", "Swap"],
  ];
  for (const [needle, label] of kw) if (txt.includes(needle) && !tags.includes(label)) tags.push(label);
  return tags.slice(0, 6);
}

function bbHtml(base, bonus, digits, suffix = "") {
  const b = Math.abs(bonus) < 0.05 ? 0 : bonus;
  const cls = b > 0 ? "fi-bonus up" : b < 0 ? "fi-bonus down" : "fi-bonus zero";
  const sign = b < 0 ? "−" : "+";
  return '<span class="fi-base">' + fmtNum(base, digits) + suffix + '</span> <span class="' + cls + '">(' + sign + fmtNum(Math.abs(b), digits) + suffix + ")</span>";
}

function renderFieldInspector() {
  if (!match || !renderer) return hideFieldInspector();
  // v0.6.9: Rival / Partner unit inspection takes precedence while an AI tile is selected
  const aiSide = uiState.inspectAiIdx >= 0 && Boolean(match.ai) && (match.modeId === "pvp" || match.modeId === "coop");
  const eng = aiSide ? match.ai : match.player;
  const idx = aiSide ? uiState.inspectAiIdx : uiState.selectedIdx;
  const u = idx >= 0 ? eng.grid[idx] : null;
  if (!u || match.status !== "playing" || uiState.targetingMode) {
    uiState.inspectAiIdx = aiSide && !u ? -1 : uiState.inspectAiIdx;
    return hideFieldInspector();
  }
  inspectorUid = (aiSide ? "ai:" : "p:") + u.uid;
  const c = CHAMPION_MAP[u.id];
  const f = factionOf(c);
  const live = liveUnitStats(eng, idx);
  const stats = live.stats;
  const buffs = activeUnitBuffs(eng, idx, stats);
  const lv = eng.levels[u.id] || 1;
  const progLv = eng.cardLv(u.id);

  // Base = this unit's own star + in-match level + card progression, before battlefield buffs / links / stacks
  const baseAtk = championCoreAtk(c, { star: u.star, battleLv: lv, cardLv: progLv });
  const baseAps = c.fireRate * (1 + (u.star - 1) * 0.48);

  let baseCrit = 0.08;
  if (progLv >= 10 && !c.transcendentId) baseCrit += 0.1;
  if (u.id === "spark-link" && (u.star >= 5 || lv >= 5)) baseCrit += 0.22;
  if (u.id === "spark-link" && progLv >= 9) baseCrit += 0.15;
  if (["mimelle-jinx", "iron-striker", "nyxara-blade"].includes(u.id) && progLv >= 9) baseCrit += 0.15;
  if (u.id === "ravelle-nocturne" && progLv >= 6) baseCrit += 0.15;
  if (u.id === "t-ravelle-nocturne" && progLv >= 9) baseCrit += 0.15;
  if ((u.id === "ravelle-nocturne" || u.id === "t-ravelle-nocturne") && lv >= 4) baseCrit += u.id === "t-ravelle-nocturne" ? 0.2 : 0.15;
  baseCrit = Math.min(0.95, baseCrit);
  const baseCritMult = eng.globalCritMult || 1.5;

  const isEcon = u.id === "coin-sprite" || (u.id === "mintara-coil" && u.star < 5) || (u.id === "aurelia-verdant" && u.star < 7);
  const special = unitSpecialStat(u, eng, lv, stats);
  const tags = unitKeywordTags(u, eng, lv, stats);
  const perkMap = STAR_TIER_PERKS[u.id] || {};
  const key = starPerkKeyFor(u.star);
  let cur = perkMap[key];
  let perkTierLabel = u.star + "★ Perk";
  if (!cur && (u.id === "kaelis-gearhart")) {
    // Kaelis perks are keyed by connected Gear count (g1 / g2 / g34 / g5)
    const g = stats.kaelisChainSize || 1;
    cur = g >= 5 ? perkMap.g5 : g >= 3 ? perkMap.g34 : g >= 2 ? perkMap.g2 : perkMap.g1;
    perkTierLabel = "⚙️ " + g + " Gear" + (g === 1 ? "" : "s");
  }
  if (!cur) cur = { trait: c.role || "Ability", text: c.summary || "" };
  const spPerk = perkLines(c).filter((p) => p.lv <= lv).pop();
  const ability = (cur && cur.text) || c.summary || "";

  const critBonus = live.crit - baseCrit;
  const cmBonus = live.critMult - baseCritMult;
  const signed = (x, txt) => (x > 0 ? "+" : "−") + txt;
  const critCell =
    '<span class="fi-base">' + pctTxt(live.crit) + "</span>" +
    (Math.abs(critBonus) > 0.004 ? ' <span class="fi-bonus ' + (critBonus > 0 ? "up" : "down") + '">(' + signed(critBonus, pctTxt(Math.abs(critBonus))) + ")</span>" : "") +
    ' <span class="fi-mult">×' + fmtNum(live.critMult, 2) + "</span>" +
    (Math.abs(cmBonus) > 0.004 ? '<span class="fi-bonus ' + (cmBonus > 0 ? "up" : "down") + '">(' + signed(cmBonus, fmtNum(Math.abs(cmBonus), 2)) + ")</span>" : "");

  // v0.6.9: side + ownership context badges for Rival / Partner units
  const coop = match.modeId === "coop";
  const owned = isChampionUnlocked(c);
  const sideHtml = aiSide
    ? '<div class="fi-side-row"><span class="fi-side ' + (coop ? "partner" : "rival") + '">' + (coop ? "🤝 Partner Unit" : "⚔️ Rival Unit") + "</span>" +
      (owned ? "" : '<span class="fi-side locked">🔒 Not Unlocked</span>') +
      '<span class="fi-side-note">Read-only</span></div>'
    : "";
  const rp = rolePillInfo(c);
  const roleHtml = '<span class="fi-pill role role-' + rp.cls + '">' + rp.icon + " " + escHtml(rp.tag) + "</span>";

  const html =
    '<div class="fi-card' + (aiSide ? " fi-ai " + (coop ? "fi-partner" : "fi-rival") : "") + '">' +
    '<button class="fi-close" id="fi-close" aria-label="Close inspector">✕</button>' +
    sideHtml +
    '<div class="fi-head"><img class="fi-thumb" src="' + getChampionSprite(u.id, u.star) + '" alt="" />' +
    '<div class="fi-title"><div class="fi-name">' + escHtml(c.name) + "</div>" +
    '<div class="fi-meta"><span class="fi-pill faction">' + escHtml((f.icon ? f.icon + " " : "") + (f.name || c.faction)) + "</span>" +
    (aiSide ? roleHtml : "") +
    '<span class="fi-pill star">' + u.star + "★</span>" +
    '<span class="fi-pill lv">Lv.' + lv + "</span></div></div></div>" +
    (aiSide && c.summary && c.summary !== ability ? '<div class="fi-overview"><b>Overview:</b> ' + escHtml(c.summary) + "</div>" : "") +
    '<div class="fi-ability"><b>' + escHtml((cur && cur.trait) || c.role || "Ability") + ":</b> " + escHtml(ability) + "</div>" +
    '<div class="fi-tags">' + tags.map((t) => '<span class="fi-tag">' + escHtml(t) + "</span>").join("") + "</div>" +
    '<div class="fi-stats">' +
    '<div class="fi-stat"><span class="k">⚔️ Attack Power</span><span class="v">' + (isEcon ? '<span class="fi-base">—</span>' : bbHtml(baseAtk, live.atk - baseAtk, 1)) + "</span></div>" +
    '<div class="fi-stat"><span class="k">⏱️ Attack Speed</span><span class="v">' + (isEcon ? '<span class="fi-base">—</span>' : bbHtml(baseAps, live.aps - baseAps, 2, "/s")) + "</span></div>" +
    '<div class="fi-stat"><span class="k">🎯 Target</span><span class="v"><span class="fi-base">' + escHtml(unitTargetLabel(u, eng, lv, stats)) + "</span></span></div>" +
    '<div class="fi-stat"><span class="k">💥 Crit / Skill Mult</span><span class="v">' + critCell + "</span></div>" +
    '<div class="fi-stat fi-special"><span class="k">' + escHtml(special.k) + '</span><span class="v"><span class="fi-base">' + escHtml(special.v) + "</span></span></div>" +
    "</div>" +
    "</div>" +
    '<div class="fi-perk"><span class="fi-perk-tag">' + perkTierLabel + "</span> <b>" + escHtml((cur && cur.trait) || "Star perk") + "</b>" +
    (spPerk ? ' <span class="fi-perk-lv">• Lv.' + spPerk.lv + ": " + escHtml(spPerk.text) + "</span>" : "") + "</div>";

  if (html === inspectorHtml && !fieldInspector.classList.contains("hidden")) return;
  inspectorHtml = html;
  fieldInspector.style.setProperty("--fc", c.color || "#38bdf8");
  fieldInspector.innerHTML = html;
  fieldInspector.classList.remove("hidden");
  fieldInspector.classList.toggle("inspecting-ai", aiSide);
  fieldInspector.classList.toggle("inspecting-coop", aiSide && match.modeId === "coop");
  positionAiInspector(aiSide);
  fieldInspector.querySelector("#fi-close").addEventListener("click", (ev) => {
    ev.stopPropagation();
    uiState.selectedIdx = -1;
    uiState.inspectAiIdx = -1;
    hideFieldInspector();
  });
}

// v0.6.9: dock the Rival / Partner inspector in the open lane between the top AI board and the player's bottom board
function positionAiInspector(aiSide) {
  if (!fieldInspector) return;
  if (!aiSide || !match || !renderer) {
    fieldInspector.style.removeProperty("top");
    return;
  }
  try {
    const aiRect = renderer.getAiBoardPixelRect(match.modeId);
    const plRect = renderer.getPlayerBoardPixelRect(match.modeId);
    const bs = fieldInspector.offsetParent || fieldInspector.parentElement;
    if (!aiRect || !plRect || !bs) return;
    const cvTop = canvas.getBoundingClientRect().top - bs.getBoundingClientRect().top;
    const cardH = fieldInspector.getBoundingClientRect().height; // already scaled by transform
    const gapTop = cvTop + aiRect.y + aiRect.h + 12;
    const gapBottom = cvTop + plRect.y - 16; // clear the raised board frame rim
    let top;
    if (gapBottom - gapTop >= cardH) {
      // PvP: roomy lane between the Rival board and the player board
      top = gapTop + (gapBottom - gapTop - cardH) / 2;
    } else {
      // Co-op: narrow shared lane -> dock in the meadow above the Partner's top board
      const aboveTop = cvTop + 4;
      const aboveBottom = cvTop + aiRect.y - 14;
      top = aboveTop + Math.max(0, (aboveBottom - aboveTop - cardH) / 2);
    }
    fieldInspector.style.top = Math.round(top) + "px";
  } catch (_e) {
    fieldInspector.style.removeProperty("top");
  }
}

function hideFieldInspector() {
  inspectorUid = null;
  if (fieldInspector) fieldInspector.classList.remove("inspecting-ai");
  if (fieldInspector) fieldInspector.classList.remove("inspecting-coop");
  if (fieldInspector) fieldInspector.style.removeProperty("top");
  if (!fieldInspector || fieldInspector.classList.contains("hidden")) return;
  fieldInspector.classList.add("hidden");
  inspectorHtml = "";
}

// ==================== CANVAS POINTER & DRAG-DROP ====================
function getCanvasCoords(ev) {
  const rect = canvas.getBoundingClientRect();
  // The arena buffer can stay at the authored 390x728 layout while CSS stretches it
  // to the visible arena-wrap (banners change that height). Map displayed pixels
  // back into the logical canvas space used by worldToScreen / screenToWorld.
  const cssX = ev.clientX - rect.left;
  const cssY = ev.clientY - rect.top;
  const logicalW = renderer && renderer.width ? renderer.width : rect.width;
  const logicalH = renderer && renderer.height ? renderer.height : rect.height;
  const sx = rect.width > 0 ? logicalW / rect.width : 1;
  const sy = rect.height > 0 ? logicalH / rect.height : 1;
  return { x: cssX * sx, y: cssY * sy };
}

canvas.addEventListener("pointerdown", (ev) => {
  if (!match || match.status !== "playing") return;
  const eng = match.player;
  canvas.setPointerCapture(ev.pointerId);
  const pt = getCanvasCoords(ev);
  const idx = renderer.hitTestTile(pt.x, pt.y, match.modeId);
  // v0.6.9: tapping the Rival (PvP) / Partner (Co-op) board only opens the read-only inspector
  if (idx < 0 && match.ai && (match.modeId === "pvp" || match.modeId === "coop") && !uiState.targetingMode) {
    const aiIdx = renderer.hitTestAiTile(pt.x, pt.y, match.modeId);
    if (aiIdx >= 0 && match.ai.grid[aiIdx]) {
      uiState.aiInspectDown = aiIdx;
      uiState.aiInspectX = pt.x;
      uiState.aiInspectY = pt.y;
      return;
    }
    if (aiIdx >= 0) {
      uiState.selectedIdx = -1;
      uiState.inspectAiIdx = -1;
      renderFieldInspector();
      return;
    }
  }
  uiState.aiInspectDown = -1;
  if (idx < 0) {
    uiState.selectedIdx = -1;
    uiState.inspectAiIdx = -1;
    renderFieldInspector();
    return;
  }
  uiState.inspectAiIdx = -1;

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

  // v0.6.2: utility ability still cooling down -> brief feedback, nothing is consumed or swapped
  if (uiState.selectedIdx >= 0 && uiState.selectedIdx !== idx && !eng.canMerge(uiState.selectedIdx, idx) && eng.notifyUtilityBlocked(uiState.selectedIdx, idx)) {
    syncHud();
    return;
  }

  if (uiState.selectedIdx >= 0 && uiState.selectedIdx !== idx && eng.canMerge(uiState.selectedIdx, idx)) {
    eng.merge(uiState.selectedIdx, idx);
    uiState.selectedIdx = -1;
    hideFieldInspector();
    syncHud();
    return;
  }

  if (eng.grid[idx]) {
    if (eng.isTileFrozen && eng.isTileFrozen(idx)) {
      eng.showBanner("❄️ Frozen Champion — cannot merge until ice thaws!", 1.4);
      syncHud();
      return;
    }
    uiState.dragFromIdx = idx;
    uiState.dragX = pt.x;
    uiState.dragY = pt.y;
    uiState.dragMoved = false;
  } else {
    uiState.selectedIdx = -1;
    uiState.inspectAiIdx = -1;
    renderFieldInspector();
  }
});

// v0.6.1: pointer/touch sway — swiping a finger across the battlefield gives the Chibis a playful cartoon sway
let battleSwayLast = null;
canvas.addEventListener("pointermove", (ev) => {
  {
    const now = performance.now();
    if (battleSwayLast && now - battleSwayLast.t < 120) {
      const dx = ev.clientX - battleSwayLast.x;
      const dy = ev.clientY - battleSwayLast.y;
      if (Math.abs(dx) + Math.abs(dy) > 1.5) addBattleMotionImpulse(Math.max(-4, Math.min(4, dx * 0.07)), Math.max(-4, Math.min(4, dy * 0.06)));
    }
    battleSwayLast = { x: ev.clientX, y: ev.clientY, t: now };
  }
  if (uiState.dragFromIdx < 0) return;
  const pt = getCanvasCoords(ev);
  if (Math.hypot(pt.x - uiState.dragX, pt.y - uiState.dragY) > 6) uiState.dragMoved = true;
  uiState.dragX = pt.x;
  uiState.dragY = pt.y;
});

canvas.addEventListener("pointerup", (ev) => {
  // v0.6.9: finish a Rival / Partner tap — never drags, merges or swaps their units
  if (uiState.aiInspectDown >= 0) {
    const aiIdx = uiState.aiInspectDown;
    uiState.aiInspectDown = -1;
    if (match && match.ai && match.ai.status === "playing" && match.ai.grid[aiIdx]) {
      uiState.selectedIdx = -1;
      uiState.inspectAiIdx = uiState.inspectAiIdx === aiIdx ? -1 : aiIdx;
      renderFieldInspector();
    }
    return;
  }
  if (uiState.dragFromIdx < 0) return;
  const eng = match.player;
  const pt = getCanvasCoords(ev);
  const dropIdx = renderer.hitTestTile(pt.x, pt.y, match.modeId);
  const fromIdx = uiState.dragFromIdx;
  uiState.dragFromIdx = -1;

  if (dropIdx >= 0 && dropIdx !== fromIdx && !eng.canMerge(fromIdx, dropIdx) && eng.notifyUtilityBlocked(fromIdx, dropIdx)) {
    // v0.6.2: blocked by a utility cooldown — show feedback and keep the unit where it was
    syncHud();
  } else if (dropIdx >= 0 && dropIdx !== fromIdx && eng.canMerge(fromIdx, dropIdx)) {
    eng.merge(fromIdx, dropIdx);
    uiState.selectedIdx = -1;
    hideFieldInspector();
    syncHud();
  } else if (!uiState.dragMoved) {
    uiState.selectedIdx = uiState.selectedIdx === fromIdx ? -1 : fromIdx;
    renderFieldInspector();
  }
});

canvas.addEventListener("pointercancel", () => {
  uiState.dragFromIdx = -1;
  uiState.aiInspectDown = -1;
});

// ==================== NAVIGATION & MODE HUB EVENTS ====================
hubNavBtns.forEach((btn) => {
  btn.addEventListener("click", () => showScreen(btn.dataset.screen));
});

btnSeasonPill.addEventListener("click", rotateSeason);
btnRotateSeason.addEventListener("click", rotateSeason);

btnProgMode.addEventListener("click", () => {
  progression.sandbox = !progression.sandbox;
  // When switching to Progression, replace any locked deck cards with Starter 5
  if (!progression.sandbox) {
    const valid = loadoutState.deck.filter((id) => isChampionUnlocked(CHAMPION_MAP[id]));
    if (valid.length < 5) {
      for (const sid of STARTER_DECK_IDS) {
        if (!valid.includes(sid) && valid.length < 5) valid.push(sid);
      }
      loadoutState.deck = valid;
    }
  }
  saveProgression();
  syncHubHeader();
  refreshActiveScreen();
});

btnHomeEditDeck.addEventListener("click", () => showScreen("deck"));
btnDeckHome.addEventListener("click", () => showScreen("home"));

// Home Mode Sub-pickers
document.getElementById("home-solo-picker").addEventListener("click", (e) => {
  const btn = e.target.closest(".subpick-btn");
  if (!btn) return;
  document.querySelectorAll("#home-solo-picker .subpick-btn").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  loadoutState.soloSubMode = btn.dataset.solo;
});

document.getElementById("home-coop-picker").addEventListener("click", (e) => {
  const btn = e.target.closest(".subpick-btn");
  if (!btn) return;
  document.querySelectorAll("#home-coop-picker .subpick-btn").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  loadoutState.coopPartnerId = btn.dataset.coop;
});

document.getElementById("home-pvp-picker").addEventListener("click", (e) => {
  const btn = e.target.closest(".subpick-btn");
  if (!btn) return;
  document.querySelectorAll("#home-pvp-picker .subpick-btn").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  loadoutState.aiDifficulty = btn.dataset.pvp;
});

btnPlaySolo.addEventListener("click", () => startBattle(loadoutState.soloSubMode));
btnPlayCoop.addEventListener("click", () => startBattle("coop"));
btnPlayPvp.addEventListener("click", () => startBattle("pvp"));

btnStartMatch.addEventListener("click", () => startBattle());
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

function exitBattleTo(target) {
  loopRunning = false;
  cancelAnimationFrame(rafId);
  rafId = 0;
  match = null;
  renderer = null;
  closeBattleUpgradePopup();
  hideFieldInspector();
  paused = false;
  resultModal.classList.add("hidden");
  showScreen(target);
}

btnToHome.addEventListener("click", () => exitBattleTo("home"));
btnToDeck.addEventListener("click", () => exitBattleTo("deck"));
btnResultHome.addEventListener("click", () => exitBattleTo("home"));
btnResultDeck.addEventListener("click", () => exitBattleTo("deck"));
btnPlayAgain.addEventListener("click", () => startBattle());
window.addEventListener("resize", () => { if (renderer) renderer.resize(); });


// ==================== v0.5.7: REFRESH / MODES / MARKET / CLANS ====================
function refreshActiveScreen() {
  const n = loadoutState.activeScreen;
  if (n === "home") renderHome();
  else if (n === "deck") renderLoadout();
  else if (n === "skills") renderSkillTree();
  else if (n === "market") renderMarket();
  else if (n === "modes") renderModes();
  else if (n === "clans") renderClans();
  else syncHubHeader();
}

function renderModes() {
  // renderHome fills the season banner, blessed champion chips and skill summary.
  renderHome();
  const fill = document.getElementById("modes-skill-fill");
  if (fill) {
    const { sum, max } = getTotalSkillRanks();
    fill.style.width = (max > 0 ? Math.round((sum / max) * 100) : 0) + "%";
  }
  const boardStrip = document.getElementById("modes-board-strip");
  const boardActiveName = document.getElementById("modes-board-active-name");
  if (boardStrip) {
    boardStrip.innerHTML = "";
    const activeBoard = ARENA_BOARDS.find((b) => b.id === loadoutState.boardId) || ARENA_BOARDS[0];
    if (boardActiveName && activeBoard) boardActiveName.textContent = activeBoard.icon + " " + activeBoard.name;
    for (const b of ARENA_BOARDS) {
      const btn = document.createElement("button");
      btn.className = "v064-board-chip" + (loadoutState.boardId === b.id ? " active" : "");
      btn.innerHTML =
        '<span class="v064-bchip-ico">' + b.icon + "</span>" +
        '<span class="v064-bchip-body"><strong>' + b.name + "</strong><small>" + b.desc + "</small></span>";
      btn.addEventListener("click", () => {
        loadoutState.boardId = b.id;
        renderModes();
      });
      boardStrip.appendChild(btn);
    }
  }
  document.querySelectorAll("#modes-pvp-picker .subpick-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.pvpDiff === loadoutState.aiDifficulty);
  });
}

const btnModesBlitz = document.getElementById("btn-modes-blitz");
if (btnModesBlitz) btnModesBlitz.addEventListener("click", () => startBattle("blitz"));
const btnModesLong = document.getElementById("btn-modes-long");
if (btnModesLong) btnModesLong.addEventListener("click", () => startBattle("endless")); // v0.6.6: Long Run = Endless
const btnModesPvp = document.getElementById("btn-modes-pvp");
if (btnModesPvp) btnModesPvp.addEventListener("click", () => startBattle("pvp"));
document.querySelectorAll("#modes-pvp-picker .subpick-btn").forEach((b) => {
  b.addEventListener("click", () => {
    loadoutState.aiDifficulty = b.dataset.pvpDiff || "normal";
    renderModes();
  });
});

document.querySelectorAll(".deck-seg-btn").forEach((b) => {
  b.addEventListener("click", () => showScreen(b.dataset.deckView === "skills" ? "skills" : "deck"));
});
const btnModesSkillTree = document.getElementById("btn-modes-skilltree");
if (btnModesSkillTree) btnModesSkillTree.addEventListener("click", () => showScreen("skills"));
const btnPlayBlessed = document.getElementById("btn-play-blessed");
if (btnPlayBlessed) btnPlayBlessed.addEventListener("click", () => startBattle("blitz"));

// ---------- Marketplace ----------
const STORAGE_MARKET = "starforge_market_v1";
const MARKET_POOLS = {
  free: [
    { kind: "free", icon: "🎁", title: "Daily Gift Chest", desc: "+250 Gold, free every day", gold: 250 },
    { kind: "free", icon: "🧧", title: "Daily Star Parcel", desc: "+3 Skill Points, free every day", sp: 3 },
  ],
  crate: [
    { kind: "crate", icon: "📦", title: "Champion Upgrade Crate", desc: "+1 Level for a random Active Deck Champion", cost: 350 },
    { kind: "crate", icon: "🗃️", title: "Carry's Upgrade Crate", desc: "+1 Level for your Slot 1 Carry", cost: 450, carry: true },
    { kind: "crate", icon: "🧰", title: "Roster Upgrade Crate", desc: "+1 Level for your lowest-level unlocked Champion", cost: 300, lowest: true },
  ],
  sp: [
    { kind: "sp", icon: "⚡", title: "Skill Point Bundle", desc: "+5 Skill Points for the Faction Skill Tree", cost: 400, sp: 5 },
    { kind: "sp", icon: "🌟", title: "Skill Point Satchel", desc: "+3 Skill Points for the Faction Skill Tree", cost: 260, sp: 3 },
    { kind: "sp", icon: "💫", title: "Grand Skill Point Crate", desc: "+8 Skill Points for the Faction Skill Tree", cost: 600, sp: 8 },
  ],
  gold: [
    { kind: "gold", icon: "💰", title: "Gold Chest", desc: "+600 Gold (costs 3 Skill Points)", spCost: 3, gold: 600 },
    { kind: "gold", icon: "🏆", title: "Royal Gold Vault", desc: "+1,000 Gold (costs 5 Skill Points)", spCost: 5, gold: 1000 },
    { kind: "gold", icon: "👝", title: "Gold Pouch", desc: "+350 Gold (costs 2 Skill Points)", spCost: 2, gold: 350 },
  ],
};
const MARKET_REFRESH_COST = 50;

function todayKey() {
  const d = new Date();
  return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
}

function loadMarket() {
  let m = { day: "", refresh: 0, bought: [], freeClaimedDay: "" };
  try {
    const raw = localStorage.getItem(STORAGE_MARKET);
    if (raw) m = Object.assign(m, JSON.parse(raw));
  } catch (_e) {}
  if (m.day !== todayKey()) {
    m.day = todayKey();
    m.refresh = 0;
    m.bought = [];
  }
  if (!Array.isArray(m.bought)) m.bought = [];
  return m;
}
const market = loadMarket();
function saveMarket() {
  try { localStorage.setItem(STORAGE_MARKET, JSON.stringify(market)); } catch (_e) {}
}

function marketOffer(slot) {
  const pool = MARKET_POOLS[slot];
  const dayNum = Math.floor(new Date(market.day + "T00:00:00").getTime() / 86400000) || 0;
  return pool[Math.abs(dayNum + market.refresh) % pool.length];
}

let marketToastTimer = 0;
function showMarketToast(msg, bad) {
  const el = document.getElementById("market-toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle("bad", Boolean(bad));
  el.classList.remove("hidden");
  clearTimeout(marketToastTimer);
  marketToastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
}

function levelUpChampion(id) {
  const lv = getCardLevel(id);
  if (lv >= 10) return false;
  progression.levels[id] = lv + 1;
  return true;
}

function buyMarketOffer(slot) {
  const offer = marketOffer(slot);
  const key = slot + ":" + market.refresh;
  if (slot === "free") {
    if (market.freeClaimedDay === todayKey()) return showMarketToast("Daily gift already claimed — come back tomorrow!", true);
    market.freeClaimedDay = todayKey();
    if (offer.gold) progression.gold += offer.gold;
    if (offer.sp) progression.skillPoints += offer.sp;
    saveMarket(); saveProgression();
    showMarketToast("Claimed " + offer.title + "! " + offer.desc);
    renderMarket();
    return;
  }
  if (market.bought.includes(key)) return showMarketToast("Already purchased — refresh stock for new deals.", true);
  if (offer.cost && progression.gold < offer.cost) return showMarketToast("Not enough Gold (" + offer.cost + " needed).", true);
  if (offer.spCost && !progression.sandbox && progression.skillPoints < offer.spCost) return showMarketToast("Not enough Skill Points.", true);

  let detail = "";
  if (offer.kind === "crate") {
    let targetId = null;
    if (offer.carry) targetId = loadoutState.deck[0];
    else if (offer.lowest) {
      const pool = CHAMPIONS.filter((c) => !c.isTranscendentCard && isChampionUnlocked(c) && getCardLevel(c.id) < 10);
      pool.sort((a, b) => getCardLevel(a.id) - getCardLevel(b.id));
      targetId = pool.length ? pool[0].id : null;
    } else {
      const pool = loadoutState.deck.filter((id) => CHAMPION_MAP[id] && !CHAMPION_MAP[id].isTranscendentCard && getCardLevel(id) < 10);
      targetId = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
    }
    if (!targetId || !levelUpChampion(targetId)) {
      // Nothing to level: refund as Gold instead of wasting the purchase.
      progression.gold += 200;
      detail = "All eligible Champions are Lv.10 — refunded as +200 Gold.";
    } else {
      detail = CHAMPION_MAP[targetId].name + " is now Lv." + getCardLevel(targetId) + "!";
    }
    progression.gold -= offer.cost;
  } else if (offer.kind === "sp") {
    progression.gold -= offer.cost;
    progression.skillPoints += offer.sp;
    detail = "+" + offer.sp + " SP added.";
  } else if (offer.kind === "gold") {
    if (!progression.sandbox) progression.skillPoints -= offer.spCost;
    progression.gold += offer.gold;
    detail = "+" + offer.gold + " Gold added.";
  }
  market.bought.push(key);
  saveMarket(); saveProgression();
  showMarketToast(offer.title + " purchased! " + detail);
  renderMarket();
}

function renderMarket() {
  syncHubHeader();
  const vGold = document.getElementById("vault-gold");
  const vSp = document.getElementById("vault-sp");
  const vCrit = document.getElementById("vault-crit");
  if (vGold) vGold.textContent = progression.gold.toLocaleString();
  if (vSp) vSp.textContent = progression.sandbox ? "∞" : String(progression.skillPoints);
  if (vCrit) vCrit.textContent = Math.round(computeGlobalCritPct(progression.levels)) + "%";
  const wrap = document.getElementById("market-deals");
  if (!wrap) return;
  wrap.innerHTML = "";
  const slots = ["free", "crate", "sp", "gold"];
  for (const slot of slots) {
    const offer = marketOffer(slot);
    const key = slot + ":" + market.refresh;
    const claimed = slot === "free" ? market.freeClaimedDay === todayKey() : market.bought.includes(key);
    const card = document.createElement("div");
    card.className = "deal-card deal-" + slot + (claimed ? " claimed" : "");
    let priceHtml;
    if (slot === "free") priceHtml = '<span class="deal-price free">FREE</span>';
    else if (offer.cost) priceHtml = '<span class="deal-price">🪙 ' + offer.cost + "</span>";
    else priceHtml = '<span class="deal-price">⚡ ' + offer.spCost + " SP</span>";
    const label = claimed ? (slot === "free" ? "✓ Claimed Today" : "✓ Purchased") : slot === "free" ? "🎁 Claim Free" : "Buy";
    card.innerHTML =
      '<div class="deal-ribbon">' + (slot === "free" ? "DAILY FREE" : slot === "crate" ? "UPGRADE" : slot === "sp" ? "SKILLS" : "TREASURY") + "</div>" +
      '<div class="deal-icon">' + offer.icon + "</div>" +
      '<div class="deal-title">' + offer.title + "</div>" +
      '<div class="deal-desc">' + offer.desc + "</div>" +
      priceHtml +
      '<button class="deal-buy-btn' + (slot === "free" ? " free" : "") + '"' + (claimed ? " disabled" : "") + ">" + label + "</button>";
    card.querySelector(".deal-buy-btn").addEventListener("click", () => buyMarketOffer(slot));
    wrap.appendChild(card);
  }
  const lbl = document.getElementById("market-stock-label");
  if (lbl) lbl.textContent = "Stock #" + (market.refresh + 1) + " • " + market.day;
  const rc = document.getElementById("market-refresh-cost");
  if (rc) rc.textContent = "🪙 " + MARKET_REFRESH_COST;

  // Season Pass preview: XP from Champion levels + Skill Tree ranks + best waves.
  let totalLv = 0;
  for (const c of CHAMPIONS) if (!c.isTranscendentCard) totalLv += getCardLevel(c.id) - 1;
  const { sum } = getTotalSkillRanks();
  const xp = totalLv * 20 + sum * 10 + getBestWave(STORAGE_BEST_WAVE) * 5 + getBestWave(STORAGE_BEST_COOP) * 5;
  const tierSize = 100;
  const tier = Math.min(30, Math.floor(xp / tierSize) + 1);
  const inTier = tier >= 30 ? tierSize : xp % tierSize;
  const tierEl = document.getElementById("pass-tier");
  if (tierEl) tierEl.textContent = String(tier);
  const fill = document.getElementById("pass-progress-fill");
  if (fill) fill.style.width = Math.round((inTier / tierSize) * 100) + "%";
  const txt = document.getElementById("pass-progress-txt");
  if (txt) txt.textContent = inTier + " / " + tierSize + " XP to Tier " + Math.min(30, tier + 1);
  const track = document.getElementById("pass-track");
  if (track) {
    const freeRewards = ["🪙 200", "⚡ 2 SP", "🪙 350", "🎁 Crate", "🪙 500", "⚡ 4 SP"];
    const premRewards = ["🃏 Epic", "⚡ 6", "🪙 1.2k", "✦ Shard", "🃏 Leg.", "👑 Skin"];
    track.innerHTML = "";
    for (let i = 0; i < 6; i++) {
      const t = tier + i;
      const col = document.createElement("div");
      col.className = "pass-col" + (i === 0 ? " current" : "");
      col.innerHTML =
        '<div class="pass-chip prem">' + premRewards[(t - 1) % premRewards.length] + "</div>" +
        '<div class="pass-tier-num">' + t + "</div>" +
        '<div class="pass-chip free' + (i === 0 ? " ready" : "") + '">' + freeRewards[(t - 1) % freeRewards.length] + "</div>";
      track.appendChild(col);
    }
  }
}

const btnMarketRefresh = document.getElementById("btn-market-refresh");
if (btnMarketRefresh) {
  btnMarketRefresh.addEventListener("click", () => {
    if (progression.gold < MARKET_REFRESH_COST) return showMarketToast("Not enough Gold to refresh stock.", true);
    progression.gold -= MARKET_REFRESH_COST;
    market.refresh += 1;
    market.bought = [];
    saveMarket(); saveProgression();
    showMarketToast("Stock refreshed! New deals are in.");
    renderMarket();
  });
}

// ---------- Clans (local preview, stored in localStorage) ----------
const STORAGE_CLAN = "starforge_clan_v1";
function loadClan() {
  try {
    const raw = localStorage.getItem(STORAGE_CLAN);
    if (raw) return JSON.parse(raw);
  } catch (_e) {}
  return null;
}
let clanState = loadClan();
let clanEmblemPick = "🛡️";
function saveClan() {
  try {
    if (clanState) localStorage.setItem(STORAGE_CLAN, JSON.stringify(clanState));
    else localStorage.removeItem(STORAGE_CLAN);
  } catch (_e) {}
}

const CLAN_ROSTER = [
  { name: "You", role: "Member", champ: null, trophies: 0 },
  { name: "Lyra V.", role: "Leader", champ: "lunessa-moon", trophies: 4120 },
  { name: "Dax Orbit", role: "Elder", champ: "kaelis-gearhart", trophies: 3560 },
  { name: "Mira Thorn", role: "Elder", champ: "sylvara-thorn", trophies: 2980 },
  { name: "Sol Aegis", role: "Member", champ: "aurelia-verdant", trophies: 2210 },
  { name: "Nyx Hollow", role: "Member", champ: "nyxara-blade", trophies: 1875 },
];

function renderClans() {
  syncHubHeader();
  const joined = Boolean(clanState);
  const name = joined ? clanState.name : "Starforge Vanguard";
  const emblem = joined ? clanState.emblem : "🛡️";
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set("clan-name", name);
  set("clan-crest", emblem);
  set("clan-kicker", joined ? (clanState.custom ? "🛡️ YOUR CLAN" : "🛡️ YOUR CLAN • STARFORGE VANGUARD") : "🛡️ CLAN HALL • FEATURED CLAN");
  set("clan-members", joined && clanState.custom ? "👥 1 / 30" : "👥 24 / 30");
  set("clan-level", joined && clanState.custom ? "Lv. 1" : "Lv. 7");
  set("clan-trophies", joined && clanState.custom ? "🏆 0" : "🏆 18,420");
  set("clan-motto", joined ? '"Forge together, hold the line." — Welcome, ' + name + "!" : '"Forge together, hold the line."');
  set("clan-perk-status", joined ? "✓ Active for your clan" : "Join a clan to activate");
  document.querySelectorAll(".clan-perk").forEach((p) => p.classList.toggle("active", joined));
  const joinBtn = document.getElementById("btn-clan-join-vanguard");
  const leaveBtn = document.getElementById("btn-clan-leave");
  if (joinBtn) joinBtn.classList.toggle("hidden", joined);
  if (leaveBtn) leaveBtn.classList.toggle("hidden", !joined);
  const banner = document.getElementById("clan-banner");
  if (banner) banner.classList.toggle("joined", joined);

  const crowns = Math.min(5000, 1400 + getBestWave(STORAGE_BEST_WAVE) * 60 + getBestWave(STORAGE_BEST_COOP) * 80 + (joined ? 900 : 0));
  const cf = document.getElementById("clan-chest-fill");
  if (cf) cf.style.width = Math.round((crowns / 5000) * 100) + "%";
  set("clan-chest-txt", crowns.toLocaleString() + " / 5,000 Clan Crowns");
  set("clan-chest-tier", crowns >= 4000 ? "Tier III" : crowns >= 2000 ? "Tier II" : "Tier I");

  const roster = document.getElementById("clan-roster");
  if (roster) {
    roster.innerHTML = "";
    const list = CLAN_ROSTER.filter((m) => m.name !== "You" || joined);
    for (const m of list) {
      const cid = m.champ && CHAMPION_MAP[m.champ] ? m.champ : loadoutState.deck[0];
      const row = document.createElement("div");
      row.className = "clan-member" + (m.name === "You" ? " you" : "");
      const trophies = m.name === "You" ? getBestWave(STORAGE_BEST_WAVE) * 10 : m.trophies;
      row.innerHTML =
        '<img src="' + getChampionSprite(cid, 7) + '" alt="" />' +
        '<div class="clan-member-info"><strong>' + (m.name === "You" ? "You (" + (joined ? name : "") + ")" : m.name) + "</strong><span>" + (m.name === "You" ? "Member" : m.role) + "</span></div>" +
        '<span class="clan-member-trophies">🏆 ' + trophies.toLocaleString() + "</span>";
      roster.appendChild(row);
    }
  }
}

(function wireClans() {
  const form = document.getElementById("clan-form");
  const joinV = document.getElementById("btn-clan-join-vanguard");
  const custom = document.getElementById("btn-clan-customize");
  const leave = document.getElementById("btn-clan-leave");
  const cancel = document.getElementById("btn-clan-cancel");
  const save = document.getElementById("btn-clan-save");
  const input = document.getElementById("clan-name-input");
  if (joinV) joinV.addEventListener("click", () => {
    clanState = { name: "Starforge Vanguard", emblem: "🛡️", custom: false };
    saveClan(); renderClans();
  });
  if (custom) custom.addEventListener("click", () => {
    if (!form) return;
    form.classList.remove("hidden");
    if (input) { input.value = clanState && clanState.custom ? clanState.name : ""; input.focus(); }
  });
  if (cancel) cancel.addEventListener("click", () => form && form.classList.add("hidden"));
  document.querySelectorAll("#clan-emblem-picker .emblem-btn").forEach((b) => {
    b.addEventListener("click", () => {
      clanEmblemPick = b.dataset.emblem;
      document.querySelectorAll("#clan-emblem-picker .emblem-btn").forEach((x) => x.classList.toggle("active", x === b));
    });
  });
  if (save) save.addEventListener("click", () => {
    const nm = (input && input.value.trim()) || "Starforge Clan";
    clanState = { name: nm.slice(0, 24), emblem: clanEmblemPick, custom: true };
    saveClan();
    if (form) form.classList.add("hidden");
    renderClans();
  });
  if (leave) leave.addEventListener("click", () => { clanState = null; saveClan(); renderClans(); });
})();

// Debug hooks for automated verification
window.__sf = {
  get loopRunning() { return loopRunning; },
  get loopFrames() { return loopFrames; },
  get match() { return match; },
  get screen() { return loadoutState.activeScreen; },
};

// Boot onto the new Home Screen Hub!
// ==================== HOME HUB ====================
let pofKind = "solo"; // solo | coop | pvp

function computePlayerRank() {
  let totalLv = 0;
  for (const c of CHAMPIONS) if (!c.isTranscendentCard) totalLv += getCardLevel(c.id) - 1;
  const { sum } = getTotalSkillRanks();
  const xp = totalLv * 20 + sum * 10 + getBestWave(STORAGE_BEST_WAVE) * 5 + getBestWave(STORAGE_BEST_COOP) * 5;
  return Math.min(30, Math.floor(xp / 100) + 1);
}

function cycleHomeHero(dir) {
  const deckIds = loadoutState.deck.filter((id) => CHAMPION_MAP[id]);
  if (deckIds.length < 2) return;
  const cur = Math.max(0, deckIds.indexOf(homeFeaturedId));
  homeFeaturedId = deckIds[(cur + dir + deckIds.length) % deckIds.length];
  renderHome();
}

function syncPofLaunch() {
  const len = loadoutState.soloSubMode === "endless" ? "endless" : "blitz";
  document.querySelectorAll("#pof-length-seg .pof-seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.len === len));
  document.querySelectorAll("#pof-mode-seg .pof-seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.kind === pofKind));
  const lenSeg = document.getElementById("pof-length-seg");
  if (lenSeg) lenSeg.classList.toggle("dimmed", pofKind !== "solo");
  ["solo", "coop", "pvp"].forEach((k) => {
    const el = document.getElementById("pof-sub-" + k);
    if (el) el.classList.toggle("hidden", k !== pofKind);
  });
  const soloDesc = document.getElementById("pof-solo-desc");
  if (soloDesc) soloDesc.textContent = len === "endless" ? "♾️ Endless • Survive as long as you can" : "⚡ Quick Blitz • 10 Waves • Fast Gold";
  const sub = document.getElementById("pof-battle-sub");
  if (sub) {
    if (pofKind === "solo") sub.textContent = "Solo • " + (len === "endless" ? "Endless" : "Quick Blitz");
    else if (pofKind === "coop") sub.textContent = "Co-op (AI) • " + (loadoutState.coopPartnerId === "carry" ? "Carry AI" : "Support AI");
    else {
      const d = loadoutState.aiDifficulty || "normal";
      sub.textContent = "PvP (AI) • " + d.charAt(0).toUpperCase() + d.slice(1);
    }
  }
}

function buildPofSubPickers() {
  // Mirror the existing Co-op partner / PvP difficulty pickers into the home launch dock.
  const pairs = [["pof-sub-coop", "home-coop-picker"], ["pof-sub-pvp", "home-pvp-picker"]];
  for (const [dstId, srcId] of pairs) {
    const dst = document.getElementById(dstId);
    const src = document.getElementById(srcId);
    if (!dst || !src || dst.childElementCount) continue;
    dst.classList.add("pof-mirror-picker");
    src.querySelectorAll(".subpick-btn").forEach((orig) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "subpick-btn";
      b.innerHTML = orig.innerHTML;
      const key = orig.dataset.coop !== undefined ? "coop" : "pvp";
      b.dataset[key] = orig.dataset[key];
      b.addEventListener("click", () => { orig.click(); syncPofMirrors(); syncPofLaunch(); });
      dst.appendChild(b);
    });
  }
  syncPofMirrors();
}

function syncPofMirrors() {
  document.querySelectorAll("#pof-sub-coop .subpick-btn").forEach((b) => {
    const o = document.querySelector('#home-coop-picker .subpick-btn[data-coop="' + b.dataset.coop + '"]');
    b.classList.toggle("active", !!(o && o.classList.contains("active")));
  });
  document.querySelectorAll("#pof-sub-pvp .subpick-btn").forEach((b) => {
    const o = document.querySelector('#home-pvp-picker .subpick-btn[data-pvp="' + b.dataset.pvp + '"]');
    b.classList.toggle("active", !!(o && o.classList.contains("active")));
  });
}

function renderPofHome() {
  const rank = computePlayerRank();
  const rankEl = document.getElementById("hub-rank-lv");
  if (rankEl) rankEl.textContent = "Lv." + rank;
  const gemsEl = document.getElementById("gems-pill");
  if (gemsEl) gemsEl.textContent = "💎 " + (typeof progression.gems === "number" ? progression.gems : 250).toLocaleString();
  const season = getActiveSeason();
  const passTier = document.getElementById("rail-pass-tier");
  if (passTier) passTier.textContent = "T" + rank;
  const blessIco = document.getElementById("rail-bless-ico");
  if (blessIco) blessIco.textContent = season.icon || "🌸";
  const blessCount = document.getElementById("rail-bless-count");
  if (blessCount) blessCount.textContent = String((season.champions || []).length);
  const railBless = document.getElementById("btn-rail-blessings");
  if (railBless) railBless.title = season.name + " — " + season.perkText;
  const skillCount = document.getElementById("rail-skill-count");
  if (skillCount) skillCount.textContent = String(getTotalSkillRanks().sum);
  const synCount = document.getElementById("rail-syn-count");
  if (synCount) synCount.textContent = String(getActiveDeckSynergies(loadoutState.deck).length);
  const progIco = document.getElementById("rail-prog-ico");
  const progLbl = document.getElementById("rail-prog-lbl");
  if (progIco) progIco.textContent = progression.sandbox ? "🧪" : "🏆";
  if (progLbl) progLbl.textContent = progression.sandbox ? "Sandbox" : "Progress";
  const seasonIco = document.getElementById("rail-season-ico");
  if (seasonIco) seasonIco.textContent = season.icon || "🌸";
  const hero = CHAMPION_MAP[homeFeaturedId];
  if (hero && homeHeroLevel) {
    const stars = hero.isTranscendentCard ? "✦ Transcendent" : "★ Lv." + getCardLevel(hero.id);
    homeHeroLevel.textContent = stars;
  }
  syncPofMirrors();
  syncPofLaunch();
}

(function initPofHome() {
  buildPofSubPickers();
  const prev = document.getElementById("home-hero-prev");
  const next = document.getElementById("home-hero-next");
  if (prev) prev.addEventListener("click", (e) => { e.stopPropagation(); cycleHomeHero(-1); });
  if (next) next.addEventListener("click", (e) => { e.stopPropagation(); cycleHomeHero(1); });

  const railPass = document.getElementById("btn-rail-season-pass");
  if (railPass) railPass.addEventListener("click", () => {
    showScreen("market");
    requestAnimationFrame(() => {
      const panel = document.querySelector("#market-screen .season-pass-panel");
      if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
  const railBless = document.getElementById("btn-rail-blessings");
  if (railBless) railBless.addEventListener("click", () => {
    showScreen("modes");
    requestAnimationFrame(() => {
      const panel = document.querySelector("#modes-screen .modes-season-panel");
      if (panel) panel.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  });
  const railSkill = document.getElementById("btn-rail-skilltree");
  if (railSkill) railSkill.addEventListener("click", () => showScreen("skills"));
  const railDeck = document.getElementById("btn-rail-deck");
  if (railDeck) railDeck.addEventListener("click", () => showScreen("deck"));
  const railProg = document.getElementById("btn-rail-prog");
  if (railProg) railProg.addEventListener("click", () => btnProgMode.click());
  const railSeason = document.getElementById("btn-rail-season");
  if (railSeason) railSeason.addEventListener("click", () => btnSeasonPill.click());

  const lenSeg = document.getElementById("pof-length-seg");
  if (lenSeg) lenSeg.addEventListener("click", (e) => {
    const b = e.target.closest(".pof-seg-btn");
    if (!b) return;
    const orig = document.querySelector('#home-solo-picker .subpick-btn[data-solo="' + b.dataset.len + '"]');
    if (orig) orig.click();
    else loadoutState.soloSubMode = b.dataset.len;
    syncPofLaunch();
  });
  const modeSeg = document.getElementById("pof-mode-seg");
  if (modeSeg) modeSeg.addEventListener("click", (e) => {
    const b = e.target.closest(".pof-seg-btn");
    if (!b) return;
    pofKind = b.dataset.kind;
    syncPofLaunch();
  });
  // Keep the dock in sync when the legacy pickers change.
  ["home-solo-picker", "home-coop-picker", "home-pvp-picker"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", () => setTimeout(() => { syncPofMirrors(); syncPofLaunch(); renderStageHome(); }, 0));
  });

  const battle = document.getElementById("btn-home-battle");
  if (battle) battle.addEventListener("click", () => {
    launchHomeStage(); // v0.6.6: launch the selected Stage/Mode
  });
})();


// ==================== v0.6.6: CHAPTER / STAGE BATTLE HOME SCREEN ====================
const STORAGE_HOME_STAGE = "starforge_home_stage_v066";
const STORAGE_BEST_PREFIX = "starforge_best_";
const HOME_STAGES = [
  { id: "blitz", num: 1, place: "Sunlit Meadow", mode: "Quick Blitz", modeIcon: "⚡", info: "10 Waves • 3 Bosses", cta: "Quick Blitz • 10 Waves", kind: "solo", bossIdx: 0, goal: 10, rounds: "👑 3 Rounds", theme: "meadow" },
  { id: "endless", num: 2, place: "Endless Frontier", mode: "Long Run", modeIcon: "♾️", info: "25+ Waves • Endless", cta: "Long Run • 25+ Waves", kind: "solo", bossIdx: 1, goal: 25, rounds: "👑 Endless", theme: "frontier" },
  { id: "coop", num: 3, place: "Twin Gardens", mode: "Co-op Defense", modeIcon: "🤝", info: "Partner AI • Raids", cta: "Co-op Defense • Boss Raids", kind: "coop", bossIdx: 3, goal: 20, rounds: "👑 Raids", theme: "twin" },
  { id: "pvp", num: 4, place: "Rival Arena", mode: "PvP Duel", modeIcon: "👑", info: "Rival AI • Duel", cta: "PvP Duel • Head-to-Head", kind: "pvp", bossIdx: 2, goal: 15, rounds: "👑 Rounds", theme: "arena" },
];

function stageIdFromState() {
  const m = loadoutState.modeId;
  if (m === "coop") return "coop";
  if (m === "pvp") return "pvp";
  if (m === "endless" || m === "long") return "endless";
  if (m === "blitz") return loadoutState.soloSubMode === "endless" ? "endless" : "blitz";
  return "blitz";
}

let homeStageId = (() => {
  try {
    const saved = localStorage.getItem(STORAGE_HOME_STAGE);
    if (HOME_STAGES.some((s) => s.id === saved)) return saved;
  } catch {}
  return stageIdFromState();
})();

function getHomeStage() {
  return HOME_STAGES.find((s) => s.id === homeStageId) || HOME_STAGES[0];
}

function applyStageToState(st) {
  if (st.kind === "solo") {
    pofKind = "solo";
    loadoutState.soloSubMode = st.id === "endless" ? "endless" : "blitz";
    loadoutState.modeId = loadoutState.soloSubMode;
    document.querySelectorAll("#home-solo-picker .subpick-btn").forEach((b) => b.classList.toggle("active", b.dataset.solo === loadoutState.soloSubMode));
  } else {
    pofKind = st.kind;
    loadoutState.modeId = st.kind;
  }
}

function setHomeStage(id, opts = {}) {
  const st = HOME_STAGES.find((s) => s.id === id) || HOME_STAGES[0];
  homeStageId = st.id;
  try { localStorage.setItem(STORAGE_HOME_STAGE, st.id); } catch {}
  applyStageToState(st);
  if (opts.rerender !== false) {
    renderHome();
    if (loadoutState.activeScreen === "modes") renderModesStageHighlight();
  }
}

function cycleHomeStage(dir) {
  const cur = Math.max(0, HOME_STAGES.findIndex((s) => s.id === homeStageId));
  setHomeStage(HOME_STAGES[(cur + dir + HOME_STAGES.length) % HOME_STAGES.length].id);
  const card = document.getElementById("home-stage-card");
  if (card) {
    card.classList.remove("stage-swap");
    void card.offsetWidth;
    card.classList.add("stage-swap");
  }
}

function getStageBest(stageId) {
  let best = getBestWave(STORAGE_BEST_PREFIX + stageId + "_wave");
  if (stageId === "endless") best = Math.max(best, getBestWave(STORAGE_BEST_WAVE));
  if (stageId === "coop") best = Math.max(best, getBestWave(STORAGE_BEST_COOP));
  return best;
}

function recordStageBest(modeId, wave) {
  let id = modeId;
  if (modeId === "long") id = "endless";
  if (!HOME_STAGES.some((s) => s.id === id)) return;
  saveBestWave(STORAGE_BEST_PREFIX + id + "_wave", wave);
}

function renderStageBossIcons(featuredId) {
  const wrap = document.getElementById("stage-boss-icons");
  if (!wrap) return;
  if (wrap.childElementCount !== BOSS_TYPES.length) {
    wrap.innerHTML = "";
    BOSS_TYPES.forEach((b) => {
      const ic = document.createElement("span");
      ic.className = "stage-boss-ico";
      ic.dataset.boss = b.id;
      ic.title = b.name + " • " + b.abilityName;
      ic.style.setProperty("--boss", b.color || "#f97316");
      ic.innerHTML = '<img src="' + b.sprite + '" alt="' + b.name + '" />';
      wrap.appendChild(ic);
    });
  }
  wrap.querySelectorAll(".stage-boss-ico").forEach((ic) => ic.classList.toggle("featured", ic.dataset.boss === featuredId));
}

function renderStageDots() {
  const dots = document.getElementById("stage-dots");
  if (!dots) return;
  if (!dots.childElementCount) {
    HOME_STAGES.forEach((s) => {
      const d = document.createElement("button");
      d.type = "button";
      d.className = "stage-dot";
      d.dataset.stage = s.id;
      d.setAttribute("aria-label", "Stage " + s.num + " " + s.place);
      d.addEventListener("click", () => setHomeStage(s.id));
      dots.appendChild(d);
    });
  }
  dots.querySelectorAll(".stage-dot").forEach((d) => d.classList.toggle("active", d.dataset.stage === homeStageId));
}

function renderStageAiRow(st) {
  const row = document.getElementById("stage-ai-row");
  const pills = document.getElementById("stage-ai-pills");
  const lbl = document.getElementById("stage-ai-lbl");
  if (!row || !pills) return;
  const show = st.kind === "coop" || st.kind === "pvp";
  row.classList.toggle("hidden", !show);
  if (!show) { pills.innerHTML = ""; pills.dataset.kind = ""; return; }
  if (st.kind === "coop") {
    if (lbl) lbl.textContent = "🤝 Partner AI";
    if (pills.dataset.kind !== "coop") {
      pills.dataset.kind = "coop";
      pills.innerHTML = "";
      document.querySelectorAll("#home-coop-picker .subpick-btn").forEach((orig) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "stage-ai-pill";
        b.dataset.coop = orig.dataset.coop;
        b.innerHTML = orig.querySelector("strong") ? orig.querySelector("strong").innerHTML : orig.textContent;
        b.addEventListener("click", () => { orig.click(); renderStageHome(); });
        pills.appendChild(b);
      });
    }
    pills.querySelectorAll(".stage-ai-pill").forEach((b) => b.classList.toggle("active", b.dataset.coop === loadoutState.coopPartnerId));
  } else {
    if (lbl) lbl.textContent = "👑 Rival AI";
    if (pills.dataset.kind !== "pvp") {
      pills.dataset.kind = "pvp";
      pills.innerHTML = "";
      const opts = [];
      document.querySelectorAll("#modes-pvp-picker .subpick-btn").forEach((o) => opts.push({ el: o, id: o.dataset.pvpDiff, label: o.querySelector("strong") ? o.querySelector("strong").innerHTML : o.textContent }));
      opts.forEach((o) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "stage-ai-pill";
        b.dataset.pvp = o.id;
        b.innerHTML = o.label;
        b.addEventListener("click", () => { o.el.click(); renderStageHome(); });
        pills.appendChild(b);
      });
    }
    pills.querySelectorAll(".stage-ai-pill").forEach((b) => b.classList.toggle("active", b.dataset.pvp === (loadoutState.aiDifficulty || "normal")));
  }
}

function renderSquadStrip() {
  const wrap = document.getElementById("home-squad-champs");
  if (wrap) {
    const season = getActiveSeason();
    const blessed = new Set(season.champions || []);
    wrap.innerHTML = "";
    loadoutState.deck.filter((id) => CHAMPION_MAP[id]).slice(0, 5).forEach((id, i) => {
      const c = CHAMPION_MAP[id];
      const cf = FACTION_MAP[c.factionId];
      const t = document.createElement("button");
      t.type = "button";
      t.className = "squad-champ" + (blessed.has(id) ? " blessed" : "") + (i === 0 ? " carry" : "");
      t.style.setProperty("--fac", (cf && cf.color) || "#f5b942");
      t.title = c.name + " • Lv." + getCardLevel(id) + (i === 0 ? " • Carry" : "");
      t.setAttribute("aria-label", c.name);
      t.innerHTML = '<img src="' + getChampionSprite(id, 7) + '" alt="' + c.name + '" />' + (blessed.has(id) ? '<span class="squad-bless">🌸</span>' : "");
      t.addEventListener("click", () => openChampionModal(c));
      wrap.appendChild(t);
    });
  }
  const boardChip = document.getElementById("home-squad-board");
  if (boardChip) {
    const board = ARENA_BOARDS.find((b) => b.id === loadoutState.boardId) || ARENA_BOARDS[0];
    boardChip.innerHTML = '<span class="squad-board-ico">' + board.icon + '</span><span class="squad-board-name">' + board.name + "</span>";
    boardChip.title = "Board Ability: " + board.name + " — " + board.desc + " (tap to change on Modes)";
  }
}

function renderModesStageHighlight() {
  const map = { blitz: "#modes-screen .blitz-card", endless: "#modes-screen .long-card", coop: "#modes-screen .coop-card", pvp: "#modes-screen .pvp-card" };
  Object.entries(map).forEach(([id, sel]) => {
    const el = document.querySelector(sel);
    if (el) el.classList.toggle("stage-selected", id === homeStageId);
  });
}

function renderStageHome() {
  const st = getHomeStage();
  const card = document.getElementById("home-stage-card");
  if (!card) return;
  card.dataset.stage = st.id;
  card.dataset.theme = st.theme;
  const kicker = document.getElementById("stage-kicker");
  if (kicker) kicker.textContent = "Stage " + st.num + " • " + st.place;
  const modeName = document.getElementById("stage-mode-name");
  if (modeName) modeName.textContent = st.modeIcon + " " + st.mode + " • " + st.info;

  const boss = BOSS_TYPES[st.bossIdx % BOSS_TYPES.length] || BOSS_TYPES[0];
  const dio = document.getElementById("stage-diorama");
  if (dio) dio.dataset.boss = boss.id; // v0.6.12: per-Boss ambient idle FX
  const dioBg = document.getElementById("stage-diorama-bg");
  if (dioBg) {
    const targetSrc = "assets/ui/diorama-stage" + st.num + ".jpg?v=0.7.5";
    if (dioBg.getAttribute("src") !== targetSrc) dioBg.setAttribute("src", targetSrc);
  }
  const img = document.getElementById("stage-boss-img");
  const bossCvs = document.getElementById("stage-boss-canvas");
  // v0.7.5: Stage diorama shows the new 2.5D boss cutout <img> instead of the old cartoony boss sprite sheet.
  if (false && hasSpriteSheet(boss.id) && bossCvs) {
    if (img) img.classList.add("puppet-hidden");
    bossCvs.classList.remove("hidden");
    startHomeBossSheet(boss.id);
  } else {
    stopHomePuppet();
    if (bossCvs) bossCvs.classList.add("hidden");
    if (img) {
      img.classList.remove("puppet-hidden");
      if (img.getAttribute("src") !== boss.sprite) {
        img.src = boss.sprite;
        img.classList.remove("boss-pop");
        void img.offsetWidth;
        img.classList.add("boss-pop");
      }
      img.alt = boss.name;
    }
  }
  const bn = document.getElementById("stage-boss-name");
  if (bn) bn.textContent = boss.name;
  const ba = document.getElementById("stage-boss-ability");
  if (ba) ba.textContent = (boss.icon || "👑") + " " + boss.abilityName;
  card.style.setProperty("--boss-color", boss.color || "#f97316");
  const rounds = document.getElementById("stage-boss-rounds");
  if (rounds) rounds.textContent = st.rounds;
  renderStageBossIcons(boss.id);
  renderStageDots();

  // Milestone progress
  const best = getStageBest(st.id);
  const pct = Math.max(0, Math.min(100, Math.round((best / st.goal) * 100)));
  const fill = document.getElementById("stage-ms-fill");
  if (fill) fill.style.width = pct + "%";
  const txt = document.getElementById("stage-ms-txt");
  if (txt) txt.textContent = st.id === "blitz" ? "Best: Wave " + Math.min(best, 10) + " / 10" : "Best: Wave " + best + " • Goal " + st.goal;
  const chest = document.getElementById("stage-ms-chest");
  if (chest) chest.classList.toggle("ready", best >= st.goal);
  const tip = document.getElementById("stage-ms-tip");
  if (tip) {
    const reward = st.id === "blitz" ? "🪙 300 Gold + 💎 10 Gems" : st.id === "endless" ? "🪙 600 Gold + 💎 20 Gems" : st.id === "coop" ? "🪙 500 Gold + 💎 15 Gems" : "🪙 450 Gold + 💎 15 Gems";
    tip.textContent = best >= st.goal
      ? "🏆 Milestone reached! Wave " + st.goal + " cleared • Reward: " + reward
      : "🎁 Reach Wave " + st.goal + " in " + st.mode + " • Reward: " + reward;
  }

  // BATTLE CTA
  const sub = document.getElementById("pof-battle-sub");
  if (sub) {
    let extra = "";
    if (st.kind === "coop") extra = " • " + (loadoutState.coopPartnerId === "carry" ? "Carry AI" : "Support AI");
    if (st.kind === "pvp") { const d = loadoutState.aiDifficulty || "normal"; extra = " • " + d.charAt(0).toUpperCase() + d.slice(1) + " Rival"; }
    sub.textContent = "Stage " + st.num + " • " + st.cta + extra;
  }
  renderStageAiRow(st);
  renderSquadStrip();
  renderModesStageHighlight();
}

function launchHomeStage() {
  const st = getHomeStage();
  applyStageToState(st);
  if (st.id === "coop") startBattle("coop");
  else if (st.id === "pvp") startBattle("pvp");
  else if (st.id === "endless") startBattle("endless");
  else startBattle("blitz");
}

(function initStageHome() {
  applyStageToState(getHomeStage());
  const prev = document.getElementById("stage-prev");
  const next = document.getElementById("stage-next");
  if (prev) prev.addEventListener("click", () => cycleHomeStage(-1));
  if (next) next.addEventListener("click", () => cycleHomeStage(1));
  const dio = document.getElementById("stage-diorama");
  if (dio) {
    let sx = null;
    dio.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
    dio.addEventListener("touchend", (e) => {
      if (sx === null) return;
      const dx = e.changedTouches[0].clientX - sx;
      sx = null;
      if (Math.abs(dx) > 45) cycleHomeStage(dx < 0 ? 1 : -1);
    }, { passive: true });
  }
  const chest = document.getElementById("stage-ms-chest");
  const tip = document.getElementById("stage-ms-tip");
  if (chest && tip) chest.addEventListener("click", () => tip.classList.toggle("hidden"));
  const deckBtn = document.getElementById("btn-home-squad-deck");
  if (deckBtn) deckBtn.addEventListener("click", () => showScreen("deck"));
  const boardChip = document.getElementById("home-squad-board");
  if (boardChip) boardChip.addEventListener("click", () => {
    showScreen("modes");
    requestAnimationFrame(() => {
      const panel = document.querySelector("#modes-screen .v064-board-panel");
      if (panel) panel.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  });
  const railChests = document.getElementById("btn-rail-chests");
  if (railChests) railChests.addEventListener("click", () => {
    showScreen("market");
    requestAnimationFrame(() => {
      const head = document.querySelector("#market-screen .market-section-head");
      if (head) head.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
  const railModes = document.getElementById("btn-rail-modes");
  if (railModes) railModes.addEventListener("click", () => showScreen("modes"));

  // Modes tab launches remember the chosen stage so Home stays in sync.
  const remember = (id) => { homeStageId = id; try { localStorage.setItem(STORAGE_HOME_STAGE, id); } catch {} };
  const mb = document.getElementById("btn-modes-blitz");
  if (mb) mb.addEventListener("click", () => remember("blitz"), true);
  const ml = document.getElementById("btn-modes-long");
  if (ml) ml.addEventListener("click", () => remember("endless"), true);
  if (btnPlayCoop) btnPlayCoop.addEventListener("click", () => remember("coop"), true);
  const mp = document.getElementById("btn-modes-pvp");
  if (mp) mp.addEventListener("click", () => remember("pvp"), true);
  renderStageHome();
})();


showScreen("home");


// v0.6.5: Clean read/test hook for verification
window.__STARFORGE_TEST__ = {
  getMatch: () => match,
  getRenderer: () => renderer,
  syncHud: () => syncHud(),
  forceBossRound: (waveNum = 3, bossId = null) => {
    if (!match || !match.player) return null;
    const eng = match.player;
    if (bossId && Array.isArray(eng.bossOrder)) {
      const idx = eng.bossOrder.findIndex((b) => b.id === bossId);
      if (idx >= 0) {
        const targetSlot = Math.max(0, Math.floor(waveNum / 3 - 1)) % eng.bossOrder.length;
        const tmp = eng.bossOrder[targetSlot];
        eng.bossOrder[targetSlot] = eng.bossOrder[idx];
        eng.bossOrder[idx] = tmp;
      }
    }
    eng.enemies = [];
    eng.bossTelegraphs = [];
    eng.tileFreeze.fill(0);
    eng.tileScorch.fill(0);
    match.wave = waveNum;
    eng.startWave(waveNum);
    eng.update(0.05);
    syncHud();
    return eng.getActiveBoss();
  },
};


// ==================== v0.6.12: BATTLE-START LAUNCH FLOURISH ====================
let battleFlourishTimer = 0;
function playBattleLaunchFlourish() {
  const fl = document.getElementById("battle-launch-flourish");
  if (!fl) return;
  const squad = document.getElementById("blf-squad");
  if (squad) {
    squad.innerHTML = loadoutState.deck.filter((id) => CHAMPION_MAP[id]).slice(0, 5)
      .map((id, i) => '<img style="--i:' + i + '" src="' + getChampionSprite(id, 7) + '" alt="" />').join("");
  }
  fl.hidden = true;
  void fl.offsetWidth;
  fl.hidden = false;
  clearTimeout(battleFlourishTimer);
  battleFlourishTimer = setTimeout(() => { fl.hidden = true; }, 680);
}
