import { SHEET_COLUMNS } from "./constants.js";

export const frame = (col, row) => row * SHEET_COLUMNS + col;

export const BUYABLE_UNIT_KEYS = ["militia", "archer", "knight", "rogue", "mage", "priest", "berserker", "necromancer", "paladin"];
export const UNIT_KEYS = [...BUYABLE_UNIT_KEYS, "skeleton"];

export const ITEM_TIERS = [
  { key: "common", title: "COMMON", tint: 0x94a3b8, multiplier: 1, goldMultiplier: 1, speedMultiplier: 1, minWave: 1 },
  { key: "rare", title: "RARE", tint: 0x60a5fa, multiplier: 1.7, goldMultiplier: 1.4, speedMultiplier: 1.1, minWave: 4 },
  { key: "magical", title: "MAGICAL", tint: 0xc084fc, multiplier: 2.7, goldMultiplier: 2, speedMultiplier: 1.18, minWave: 8 },
  { key: "legendary", title: "LEGENDARY", tint: 0xfbbf24, multiplier: 4.3, goldMultiplier: 3.2, speedMultiplier: 1.28, minWave: 1 },
];

export function createDefaultState() {
  return {
    gold: 120,
    crystals: 0,
    kills: 0,
    wave: 1,
    bestWave: 1,
    militia: 1,
    archer: 0,
    knight: 0,
    rogue: 0,
    mage: 0,
    priest: 0,
    berserker: 0,
    necromancer: 0,
    paladin: 0,
    skeleton: 0,
    weaponLevel: 0,
    drumLevel: 0,
    contractLevel: 0,
    bannerLevel: 0,
    healthLevel: 0,
    shieldLevel: 0,
    essence: 0,
    totalEssence: 0,
    resurrections: 0,
    ascensionGoldLevel: 0,
    ascensionRegenLevel: 0,
    ascensionSpeedLevel: 0,
    fallenUnits: 0,
    deathBountyBonus: 0,
    soundVolume: 0.4,
    musicVolume: 0.35,
    unitHealth: {},
    inventory: [],
    equippedWeapon: null,
  };
}

export function createUnitConfigs() {
  return {
    militia: { name: "MILITIA", frame: frame(26, 0), tint: 0x86efac, baseCost: 1, growth: 1.3, power: 1.2, attackSpeed: 0.0005, hp: 30, role: "fighter" },
    archer: { name: "ARCHER", frame: frame(28, 1), tint: 0x93c5fd, baseCost: 1, growth: 1.32, power: 1.5, attackSpeed: 0.00045, hp: 24, role: "fighter" },
    knight: { name: "KNIGHT", frame: frame(28, 0), tint: 0xf8fafc, baseCost: 2, growth: 1.34, power: 2.7, attackSpeed: 0.00065, hp: 48, role: "fighter" },
    rogue: { name: "ROGUE", frame: frame(30, 2), tint: 0xfca5a5, baseCost: 3, growth: 1.35, power: 2.1, attackSpeed: 0.0003, hp: 22, role: "fighter" },
    mage: { name: "MAGE", frame: frame(30, 1), tint: 0xc084fc, baseCost: 5, growth: 1.36, power: 3.6, attackSpeed: 0.0006, hp: 26, role: "fighter" },
    priest: { name: "CLERIC", frame: frame(31, 1), tint: 0xfef08a, baseCost: 7, growth: 1.37, power: 0, attackSpeed: 0.9, hp: 28, role: "healer" },
    berserker: { name: "BERSERKER", frame: frame(25, 9), tint: 0xfb7185, baseCost: 10, growth: 1.38, power: 6.6, attackSpeed: 0.00037, hp: 42, role: "fighter" },
    necromancer: { name: "NECROMANCER", frame: frame(24, 6), tint: 0xa78bfa, baseCost: 14, growth: 1.39, power: 0, attackSpeed: 1.1, hp: 24, role: "summoner" },
    paladin: { name: "PALADIN", frame: frame(31, 0), tint: 0x7dd3fc, baseCost: 18, growth: 1.4, power: 10.8, attackSpeed: 0.00044, hp: 56, role: "fighter" },
    skeleton: { name: "SKELETON", frame: frame(29, 6), tint: 0xe5e7eb, baseCost: 0, growth: 1, power: 0.35, attackSpeed: 0.22, hp: 10, role: "fighter" },
  };
}

export function createMonsterFamilies() {
  return [
    { title: "SWARM", names: ["SWARM BUG", "CAVE MITE", "VENOM NEST", "BROOD HUNTER"], frames: [frame(28, 5), frame(29, 5), frame(30, 5), frame(31, 5)], tint: 0xf59e0b, scale: 6.9 },
    { title: "BONE", names: ["BONE SCOUT", "WRAITH", "CRYPT KNIGHT", "ASH HOUND"], frames: [frame(28, 6), frame(29, 6), frame(30, 6), frame(31, 6)], tint: 0xf8fafc, scale: 7 },
    { title: "BEAST", names: ["ASH BOAR", "FANG STALKER", "RAVAGER", "MIRE BEAST"], frames: [frame(28, 7), frame(29, 7), frame(30, 7), frame(31, 7)], tint: 0xfb7185, scale: 7.3 },
    { title: "ABYSS", names: ["MAW LEECH", "VOID CRAB", "IRON HUSK", "DEEP TERROR"], frames: [frame(28, 8), frame(29, 8), frame(30, 8), frame(31, 8)], tint: 0x60a5fa, scale: 7.1 },
    { title: "RAIDER", names: ["RUST BLADE", "BANDIT EDGE", "IRON CUTTER", "HOLLOW SABRE"], frames: [frame(35, 5), frame(36, 5), frame(37, 5), frame(38, 5)], tint: 0xf43f5e, scale: 7.3 },
    { title: "FROST", names: ["RIME BOW", "ICE CUTLASS", "GLACIER BLADE", "WINTER PIKE"], frames: [frame(39, 6), frame(40, 6), frame(41, 6), frame(42, 6)], tint: 0x67e8f9, scale: 7.2 },
    { title: "DUNE", names: ["SAND SCIMITAR", "SUN SPEAR", "DUST AXE", "EMBER GLAIVE"], frames: [frame(35, 7), frame(36, 7), frame(37, 7), frame(38, 7)], tint: 0xfbbf24, scale: 7.25 },
    { title: "PLAGUE", names: ["ROT DAGGER", "BLIGHT AXE", "VENOM PIKE", "GRIM BOW"], frames: [frame(39, 7), frame(40, 7), frame(41, 7), frame(42, 7)], tint: 0x86efac, scale: 7.15 },
    { title: "STORM", names: ["VOLT LANCE", "SKY FALCHION", "THUNDER AXE", "TEMPEST BOW"], frames: [frame(35, 8), frame(36, 8), frame(37, 8), frame(38, 8)], tint: 0xa5b4fc, scale: 7.35 },
    { title: "MARAUDER", names: ["ROAD BRUTE", "FELL BANDIT", "SCARRED CUTTHROAT", "WAR CAMP HUNTER"], frames: [frame(28, 3), frame(29, 3), frame(30, 3), frame(31, 3)], tint: 0xfca5a5, scale: 7.05 },
    { title: "COVEN", names: ["HEX WITCH", "ASH SEER", "GRAVE PRIEST", "MOON ORACLE"], frames: [frame(28, 4), frame(29, 4), frame(30, 4), frame(31, 4)], tint: 0xc084fc, scale: 7.1 },
    { title: "LEGION", names: ["IRON VETERAN", "BANNER KNIGHT", "KEEP CAPTAIN", "MARCH LORD"], frames: [frame(28, 0), frame(29, 0), frame(30, 0), frame(31, 0)], tint: 0xe5e7eb, scale: 7.2 },
    { title: "EMBER", names: ["CINDER HOUND", "ASH STALKER", "CHAR SPIRE", "PYRE FIEND"], frames: [frame(35, 9), frame(36, 9), frame(37, 9), frame(38, 9)], tint: 0xfb923c, scale: 7.25 },
    { title: "GLOOM", names: ["DUSK TALON", "NIGHT MAW", "SHADE CUTTER", "GRIM TIDE"], frames: [frame(39, 9), frame(40, 9), frame(41, 9), frame(42, 9)], tint: 0xa78bfa, scale: 7.3 },
    { title: "JUNGLE", names: ["VINE CLAW", "ROOT MAULER", "CANOPY LURKER", "FERN TITAN"], frames: [frame(35, 10), frame(36, 10), frame(37, 10), frame(38, 10)], tint: 0x4ade80, scale: 7.15 },
    { title: "TEMPLE", names: ["IDOL GUARD", "GOLDEN HUSK", "RUNE CRUSHER", "SUN WARDEN"], frames: [frame(39, 10), frame(40, 10), frame(41, 10), frame(42, 10)], tint: 0xfacc15, scale: 7.35 },
  ];
}

export function createUiFrames() {
  return {
    coin: frame(35, 16),
    sword: frame(35, 6),
    drum: frame(43, 4),
    skull: frame(44, 11),
    recruit: frame(28, 0),
    blade: frame(36, 6),
    moonBlade: frame(37, 6),
    bow: frame(40, 6),
    axe: frame(41, 6),
    kills: frame(29, 6),
    contract: frame(45, 16),
    card: frame(48, 18),
    cardAlt: frame(48, 17),
    arrow: frame(42, 6),
    save: frame(43, 3),
    reset: frame(45, 3),
    settings: frame(44, 3),
    boss: frame(40, 1),
    crystal: frame(39, 10),
    banner: frame(39, 2),
  };
}
