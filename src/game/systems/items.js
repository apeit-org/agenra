export function getTierForWave(wave, itemTiers, isBoss = false) {
  if (isBoss) {
    return itemTiers.find((tier) => tier.key === "legendary");
  }

  const unlocked = itemTiers.filter((tier) => tier.key !== "legendary" && wave >= tier.minWave);
  return unlocked[Math.min(unlocked.length - 1, Math.floor(Math.random() * unlocked.length))];
}

export function createItemReward({ wave, itemTiers, uiFrames, isBoss = false }) {
  const pool = [
    { name: "IRON SWORD", icon: uiFrames.sword, tint: 0xe2e8f0, damageBias: 1.15, goldBias: 1, speedBias: 1 },
    { name: "HUNTER BOW", icon: uiFrames.bow, tint: 0x93c5fd, damageBias: 1, goldBias: 1.18, speedBias: 1.08 },
    { name: "MOON BLADE", icon: uiFrames.moonBlade, tint: 0xfbbf24, damageBias: 1.22, goldBias: 1.08, speedBias: 1.05 },
    { name: "WAR AXE", icon: uiFrames.axe, tint: 0xf87171, damageBias: 1.35, goldBias: 1, speedBias: 0.96 },
  ];

  const base = pool[Math.floor(Math.random() * pool.length)];
  const tier = getTierForWave(wave, itemTiers, isBoss);
  const waveFactor = 1 + wave * 0.14;
  const damageBonus = Math.round((6 + wave * 2.4) * tier.multiplier * base.damageBias);
  const goldMultiplier = 1 + (tier.goldMultiplier - 1) * base.goldBias + wave * 0.006;
  const speedMultiplier = 1 + (tier.speedMultiplier - 1) * base.speedBias;

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: base.name,
    icon: base.icon,
    tint: tier.tint,
    tier,
    damageBonus,
    goldMultiplier: Number(goldMultiplier.toFixed(2)),
    speedMultiplier: Number(speedMultiplier.toFixed(2)),
    score: Math.round(damageBonus * 2 + goldMultiplier * 50 + speedMultiplier * 70 + waveFactor * 10),
  };
}

export function getItemScore(item) {
  if (!item) {
    return 0;
  }

  return item.score ?? Math.round(
    (item.damageBonus ?? item.bonus ?? 0) * 2
      + (item.goldMultiplier ?? 1) * 50
      + (item.speedMultiplier ?? 1) * 70
  );
}

export function getItemSellValue(item) {
  return Math.max(20, Math.floor(getItemScore(item) * 2.5));
}

export function storeItemReward({ inventory, equippedWeapon, weapon, inventorySize }) {
  const nextInventory = [weapon, ...inventory].slice(0, inventorySize);
  const nextEquippedWeapon = !equippedWeapon || getItemScore(weapon) > getItemScore(equippedWeapon)
    ? weapon
    : equippedWeapon;

  return {
    inventory: nextInventory,
    equippedWeapon: nextEquippedWeapon,
  };
}
