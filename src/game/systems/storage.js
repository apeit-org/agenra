export function loadStoredGame(saveKey) {
  try {
    const raw = localStorage.getItem(saveKey);

    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw);

    if (parsed && typeof parsed === "object" && typeof parsed.soldiers === "number" && typeof parsed.militia !== "number") {
      parsed.militia = parsed.soldiers;
    }

    if (parsed && typeof parsed === "object" && typeof parsed.warlock === "number" && typeof parsed.necromancer !== "number") {
      parsed.necromancer = parsed.warlock;
    }

    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (_) {
    return null;
  }
}

export function saveStoredGame(saveKey, payload) {
  localStorage.setItem(saveKey, JSON.stringify(payload));
}

export function buildSavePayload(state) {
  return {
    gold: state.gold,
    crystals: state.crystals,
    kills: state.kills,
    wave: state.wave,
    bestWave: state.bestWave,
    militia: state.militia,
    archer: state.archer,
    knight: state.knight,
    rogue: state.rogue,
    mage: state.mage,
    priest: state.priest,
    berserker: state.berserker,
    necromancer: state.necromancer,
    paladin: state.paladin,
    skeleton: state.skeleton,
    weaponLevel: state.weaponLevel,
    drumLevel: state.drumLevel,
    contractLevel: state.contractLevel,
    bannerLevel: state.bannerLevel,
    healthLevel: state.healthLevel,
    shieldLevel: state.shieldLevel,
    essence: state.essence,
    totalEssence: state.totalEssence,
    resurrections: state.resurrections,
    ascensionGoldLevel: state.ascensionGoldLevel,
    ascensionRegenLevel: state.ascensionRegenLevel,
    ascensionSpeedLevel: state.ascensionSpeedLevel,
    fallenUnits: state.fallenUnits,
    deathBountyBonus: state.deathBountyBonus,
    soundVolume: state.soundVolume,
    musicVolume: state.musicVolume,
    unitHealth: state.unitHealth,
    inventory: state.inventory,
    equippedWeapon: state.equippedWeapon,
    savedAt: Date.now(),
  };
}
