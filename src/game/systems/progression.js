export function getArmyTotal(state, unitKeys) {
  return unitKeys.reduce((sum, key) => sum + (state[key] ?? 0), 0);
}

export function getResurrectionGain(state) {
  const waveLevel = Math.max(0, state.bestWave - 1);
  return Math.floor(waveLevel / 5);
}

export function getPermanentDamageMultiplier(state) {
  return 1 + (state.totalEssence ?? state.essence ?? 0) * 0.1;
}

export function getAscensionGoldCost(state) {
  return Math.max(1, Math.floor(1 + (state.ascensionGoldLevel ?? 0) * 2));
}

export function getAscensionRegenCost(state) {
  return Math.max(1, Math.floor(1 + (state.ascensionRegenLevel ?? 0) * 2));
}

export function getAscensionSpeedCost(state) {
  return Math.max(1, Math.floor(1 + (state.ascensionSpeedLevel ?? 0) * 2));
}

export function getPermanentGoldMultiplier(state) {
  return 1 + (state.ascensionGoldLevel ?? 0) * 0.25;
}

export function getPermanentRegenPerSecond(state) {
  return (state.ascensionRegenLevel ?? 0) * 2.5;
}

export function getPermanentAttackSpeedMultiplier(state) {
  return 1 + (state.ascensionSpeedLevel ?? 0) * 0.12;
}

export function getUnitCost(state, key, unitConfigs) {
  const config = unitConfigs[key];
  const owned = state[key] ?? 0;
  return Math.max(1, Math.floor(config.baseCost * Math.pow(config.growth, owned)));
}

export function getWeaponCost(state) {
  return Math.max(2, Math.floor(4 * Math.pow(1.08, state.weaponLevel)));
}

export function getDrumCost(state) {
  return Math.max(2, Math.floor(5 * Math.pow(1.08, state.drumLevel)));
}

export function getContractCost(state) {
  return Math.max(2, Math.floor(6 * Math.pow(1.08, state.contractLevel)));
}

export function getBannerCost(state) {
  return Math.max(2, Math.floor(5 * Math.pow(1.08, state.bannerLevel)));
}

export function getHealthCost(state) {
  return Math.max(3, Math.floor(7 * Math.pow(1.1, state.healthLevel)));
}

export function getShieldCost(state) {
  return Math.max(4, Math.floor(8 * Math.pow(1.11, state.shieldLevel)));
}

export function getDamageReduction(state) {
  return Math.min(0.85, state.shieldLevel * 0.08);
}

export function getEquippedWeaponBonus(state) {
  return state.equippedWeapon?.damageBonus ?? state.equippedWeapon?.bonus ?? 0;
}

export function getUnitAttackInterval(state, key, unitConfigs) {
  const config = unitConfigs[key];
  const weaponSpeed = state.equippedWeapon?.speedMultiplier ?? 1;
  const ascensionSpeed = getPermanentAttackSpeedMultiplier(state);

  if (config.role === "healer") {
    return Math.max(0.9, 1.6 * Math.pow(0.96, state.drumLevel) / ascensionSpeed);
  }

  if (config.role === "summoner") {
    return Math.max(1.1, 2.1 * Math.pow(0.97, state.drumLevel) / ascensionSpeed);
  }

  return Math.max(0.05, config.attackSpeed * Math.pow(0.94, state.drumLevel) / (weaponSpeed * ascensionSpeed));
}

export function getUnitMaxHealth(state, key, unitConfigs) {
  const config = unitConfigs[key];
  return Math.max(1, Math.floor(config.hp * (1 + state.healthLevel * 0.35)));
}

export function getUnitDamage(state, key, unitConfigs, unitKeys) {
  const count = state[key] ?? 0;

  if (count <= 0) {
    return 0;
  }

  const config = unitConfigs[key];

  if (config.role === "healer" || config.role === "summoner") {
    return 0;
  }

  const weapon = state.equippedWeapon;
  const weaponShare = state.weaponLevel * 5 + getEquippedWeaponBonus(state) / Math.max(1, getArmyTotal(state, unitKeys));
  let perUnitDamage = config.power + weaponShare;

  if (key === "militia") {
    perUnitDamage += state.bannerLevel * 6;
  } else if (key === "knight") {
    perUnitDamage += state.weaponLevel * 7;
  } else if (key === "rogue") {
    perUnitDamage += state.drumLevel * 5;
  } else if (key === "mage") {
    perUnitDamage += state.weaponLevel * 8;
  } else if (key === "berserker") {
    perUnitDamage += state.wave * 2.4;
  } else if (key === "skeleton") {
    perUnitDamage += (state.necromancer ?? 0) * 3.5 + state.weaponLevel * 1.2;
  } else if (key === "paladin") {
    perUnitDamage += state.bannerLevel * 6 + state.weaponLevel * 8;
  }

  perUnitDamage += (weapon?.damageBonus ?? 0) * 0.1;
  const bossBonus = state.monster?.isBoss ? 1.08 : 1;
  return Math.max(1, Math.floor(count * perUnitDamage * bossBonus * getPermanentDamageMultiplier(state)));
}

export function getDps(state, unitConfigs, unitKeys) {
  return unitKeys.reduce((sum, key) => {
    const count = state[key] ?? 0;

    if (count <= 0) {
      return sum;
    }

    return sum + getUnitDamage(state, key, unitConfigs, unitKeys) / getUnitAttackInterval(state, key, unitConfigs);
  }, 0);
}

export function getGoldPerKill(state, multiplier = 1) {
  const base = (2 + state.wave * 0.6) * 1;
  const contract = 1 + (state.contractLevel + (state.deathBountyBonus ?? 0)) * 0.3;
  const itemGold = state.equippedWeapon?.goldMultiplier ?? 1;
  return Math.floor(base * state.wave * contract * itemGold * getPermanentGoldMultiplier(state) * multiplier);
}

export function getEnemyDamage(state, wave) {
  const baseDamage = (4 + wave * 1.6) * Math.pow(1.028, wave - 1);
  return Math.floor(baseDamage * (wave % 10 === 0 ? 2.4 : 1));
}

export function getPriestHealAmount(state, count) {
  return Math.max(1, Math.floor(count * (6 + state.bannerLevel * 2 + state.healthLevel * 3)));
}

export function getNecromancerRaiseCount(state, count) {
  return Math.max(0, Math.min(state.fallenUnits ?? 0, Math.max(1, Math.floor(count))));
}

export function getMonsterDefinition(state, wave, monsterFamilies) {
  const isBoss = wave % 10 === 0;
  const family = monsterFamilies[Math.floor((wave - 1) / 2) % monsterFamilies.length];
  const index = (wave - 1) % family.frames.length;
  const name = isBoss ? `${family.title} BOSS` : family.names[(wave - 1) % family.names.length];
  const baseHealth = Math.floor((936 + wave * 390) * Math.pow(1.0585, wave - 1));
  const bossMultiplier = isBoss ? 2.4 : 1;

  return {
    name,
    family: family.title,
    frame: family.frames[index],
    tint: family.tint,
    scale: isBoss ? family.scale + 1.3 : family.scale,
    health: Math.floor(baseHealth * bossMultiplier),
    damage: getEnemyDamage(state, wave),
    attackInterval: Math.max(0.75, (isBoss ? 1.55 : 2.15) * Math.pow(0.992, wave - 1)),
    reward: getGoldPerKill(state, isBoss ? 5 : 1),
    isBoss,
  };
}
