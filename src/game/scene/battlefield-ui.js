import { frame } from "../data.js";

export function refreshArmy(scene) {
  scene.soldierZone.removeAll(true);
  scene.soldierSprites = [];
  scene.soldierSlotsByKey = {};
  scene.resetUnitAttackTimers();

  const unitOrder = scene.getUnitKeys();
  const total = scene.getArmyTotal();
  const radiusX = 404;
  const radiusY = 282;

  unitOrder.forEach((unitKey, index) => {
    const config = scene.unitConfigs[unitKey];
    const count = scene.state[unitKey] ?? 0;
    const angle = (-Math.PI * 0.9) + (index / Math.max(1, unitOrder.length - 1)) * Math.PI * 1.8;
    const slot = scene.add.container(
      scene.battleCenterX + Math.cos(angle) * radiusX - 72,
      scene.battleCenterY + Math.sin(angle) * radiusY - 38
    );
    const icon = scene.add.image(0, 0, "sheet", config.frame).setOrigin(0, 0).setScale(3.2).setTint(config.tint).setAlpha(count > 0 ? 1 : 0.35);
    const name = new scene.SpriteTextClass(scene, 56, 4, config.name, {
      scale: 0.9,
      tint: count > 0 ? 0xf8fafc : 0x64748b,
    });
    const number = new scene.SpriteTextClass(scene, 56, 34, `${count}`, {
      scale: 2,
      tint: count > 0 ? config.tint : 0x64748b,
    });
    const hit = scene.add.zone(0, 0, 170, 76).setOrigin(0).setInteractive(new Phaser.Geom.Rectangle(0, 0, 170, 76), Phaser.Geom.Rectangle.Contains);
    const bars = scene.add.container(16, 92);
    const pool = scene.getUnitHealthPool(unitKey);
    const maxHealth = scene.getUnitMaxHealth(unitKey);
    const totalHealth = pool.reduce((sum, value) => sum + value, 0);
    const totalMaxHealth = Math.max(1, pool.length * maxHealth);
    const ratio = Phaser.Math.Clamp(totalHealth / totalMaxHealth, 0, 1);
    const barWidth = 122;
    const barHeight = 6;
    scene.fitText(name, config.name, 92);

    bars.add(scene.add.rectangle(0, 0, barWidth, barHeight, 0x1f2937, 1).setOrigin(0));
    bars.add(scene.add.rectangle(0, 0, Math.max(1, Math.floor(barWidth * ratio)), barHeight, config.tint, 1).setOrigin(0));

    if (pool.length > 1) {
      for (let tick = 1; tick < pool.length; tick += 1) {
        const x = Math.floor((tick / pool.length) * barWidth);
        bars.add(scene.add.rectangle(x, 0, 1, barHeight, 0x0f172a, 0.9).setOrigin(0));
      }
    }

    if (!pool.length) {
      bars.add(scene.add.rectangle(0, 0, barWidth, barHeight, 0x111827, 1).setOrigin(0));
    }

    slot.add([icon, name, number, bars, hit]);
    slot.unitKey = unitKey;
    slot.icon = icon;
    slot.homeX = slot.x;
    slot.homeY = slot.y;
    slot.hit = hit;
    scene.attachTooltip(hit, () => scene.getUnitTooltip(unitKey));
    scene.soldierZone.add(slot);
    scene.soldierSprites.push(slot);
    scene.soldierSlotsByKey[unitKey] = slot;
  });

  scene.soldierCountLabel.setText(`ARMY ${total}  HP ${scene.formatNumber(scene.getArmyCurrentHealth())}/${scene.formatNumber(scene.getArmyMaxHealth())}`);
}

export function playUnitAnimation(scene, slot, unitKey) {
  const baseX = slot.x + 18;
  const baseY = slot.y + 22;
  const attackFrame = scene.getUnitAttackFrame(unitKey);
  const shortArc = (tint, scale = 1.5, target = {}) => {
    scene.spawnUnitEffect(attackFrame, baseX + 38, baseY + 10, tint, scale, {
      angle: target.angle ?? 0,
      x: target.x ?? baseX + 68,
      y: target.y ?? baseY - 8,
      scale: target.scale ?? scale + 0.22,
    });
  };

  switch (unitKey) {
    case "militia":
      shortArc(0xf8fafc, 1.6, { angle: -28, x: baseX + 72, y: baseY - 12, scale: 1.85 });
      break;
    case "archer":
      shortArc(0x93c5fd, 1.55, { x: baseX + 82, y: baseY + 2, scale: 1.8 });
      break;
    case "knight":
      scene.tweens.add({ targets: slot.icon, x: 8, duration: 120, yoyo: true, ease: "Quad.easeOut" });
      shortArc(0xf8fafc, 1.45, { angle: -16, x: baseX + 70, y: baseY + 2, scale: 1.76 });
      break;
    case "rogue":
      scene.tweens.add({ targets: slot.icon, alpha: 0.2, duration: 90, yoyo: true });
      shortArc(0xfca5a5, 1.45, { angle: 18, x: baseX + 72, y: baseY - 10, scale: 1.72 });
      break;
    case "mage":
      shortArc(0xc084fc, 1.5, { x: baseX + 74, y: baseY - 12, scale: 1.82 });
      break;
    case "priest":
      shortArc(0xfef08a, 1.4, { x: baseX + 60, y: baseY - 18, scale: 1.72 });
      break;
    case "berserker":
      scene.tweens.add({ targets: slot.icon, x: 12, angle: -10, scale: 3.55, duration: 90, yoyo: true, ease: "Sine.easeOut" });
      shortArc(0xfb7185, 1.32, { angle: -10, x: baseX + 78, y: baseY + 4, scale: 1.62 });
      break;
    case "necromancer":
      shortArc(0xa78bfa, 1.45, { x: baseX + 76, y: baseY - 8, scale: 1.88 });
      break;
    case "skeleton":
      shortArc(0xe5e7eb, 1.2, { x: baseX + 64, y: baseY - 6, scale: 1.42 });
      break;
    case "paladin":
      scene.tweens.add({ targets: slot.icon, y: -4, duration: 120, yoyo: true, ease: "Sine.easeOut" });
      shortArc(0x7dd3fc, 1.65, { angle: -20, x: baseX + 76, y: baseY - 10, scale: 1.96 });
      break;
    default:
      break;
  }
}

export function spawnUnitEffect(scene, frameId, x, y, tint, scale, target = {}) {
  const effect = scene.add.image(x, y, "sheet", frameId).setScale(scale).setTint(tint).setAlpha(0.95);
  scene.soldierZone.add(effect);

  scene.tweens.add({
    targets: effect,
    x: target.x ?? x,
    y: target.y ?? y - 18,
    angle: target.angle ?? 0,
    alpha: 0,
    scale: target.scale ?? scale + 0.35,
    duration: 320,
    ease: "Sine.easeOut",
    onComplete: () => effect.destroy(),
  });
}

export function getUnitAttackFrame(scene, unitKey) {
  const attackFrames = {
    militia: frame(32, 3),
    archer: frame(37, 5),
    knight: frame(32, 7),
    rogue: frame(34, 6),
    mage: frame(29, 11),
    priest: frame(27, 11),
    berserker: frame(24, 11),
    necromancer: frame(34, 12),
    skeleton: frame(32, 6),
    paladin: frame(34, 8),
  };

  return attackFrames[unitKey] ?? scene.uiFrames.sword;
}

export function spawnMonster(scene) {
  const monster = scene.getMonsterDefinition(scene.state.wave);
  scene.state.bestWave = Math.max(scene.state.bestWave, scene.state.wave);
  scene.state.monster = { ...monster, maxHealth: monster.health };
  scene.enemyAttackTimer = monster.attackInterval;

  scene.monsterSprite.setFrame(monster.frame).setScale(monster.scale).setAlpha(1).setTint(0xf8fafc);
  scene.monsterGlow.setFrame(monster.frame).setScale(monster.scale + 0.4).setAlpha(monster.isBoss ? 0.18 : 0.08).setTint(monster.tint);
  scene.monsterName.setText(monster.name);
  scene.enemyTag.setText(monster.isBoss ? "BOSS WAVE" : `${monster.family} MOB`);
  scene.enemyTag.setTintColor(monster.isBoss ? 0xfbbf24 : monster.tint);
  scene.waveLabel.setText(`WAVE ${scene.state.wave}`);
  scene.refreshMonsterUi();
}

export function refreshMonsterUi(scene) {
  const monster = scene.state.monster;
  if (!monster) return;
  const ratio = Phaser.Math.Clamp(monster.health / monster.maxHealth, 0, 1);
  scene.hpBarFill.width = 274 * ratio;
  scene.hpBarFill.fillColor = monster.isBoss ? 0xf59e0b : 0xef4444;
}

export function attackMonsterWithUnit(scene, key, options = {}) {
  const { silent = false } = options;
  const monster = scene.state.monster;
  if (!monster || monster.health <= 0 || scene.getArmyTotal() <= 0) return;
  const damage = scene.getUnitDamage(key);
  if (damage <= 0) return;

  monster.health = Math.max(0, monster.health - damage);
  scene.refreshMonsterUi();

  if (!silent) {
    scene.playUnitAttack(key, monster.isBoss);
    scene.spawnFloatingText(790, 410, `-${scene.formatNumber(damage)}`, monster.isBoss ? 0xfbbf24 : 0xfca5a5);
    scene.tweens.add({
      targets: scene.monsterSprite,
      x: scene.battleCenterX + 24,
      y: scene.battleCenterY - 10,
      duration: 80,
      yoyo: true,
      ease: "Quad.easeOut",
    });
  }

  if (monster.health <= 0) {
    scene.onMonsterKilled({ silent });
  }
}

export function playUnitAttack(scene, key, isBoss) {
  const slot = scene.soldierSlotsByKey[key];
  const attackFrame = scene.getUnitAttackFrame(key);
  if (slot && (scene.state[key] ?? 0) > 0) {
    scene.playUnitAnimation(slot, key);
  }
  scene.playAttackSound(key, isBoss);

  const slash = scene.add
    .image(scene.battleCenterX + Phaser.Math.Between(-54, 54), scene.battleCenterY + Phaser.Math.Between(-42, 42), "sheet", attackFrame)
    .setScale(isBoss ? 5.2 : 4.4)
    .setTint(isBoss ? 0xfbbf24 : 0xf8fafc)
    .setAngle(Phaser.Math.Between(-30, 30));

  scene.tweens.add({
    targets: slash,
    alpha: 0,
    scale: slash.scale + 1.4,
    duration: 220,
    onComplete: () => slash.destroy(),
  });
}

export function onMonsterKilled(scene, options = {}) {
  const { silent = false } = options;
  const reward = scene.state.monster.reward;
  const isBoss = scene.state.monster.isBoss;

  scene.state.gold += reward;
  scene.state.kills += 1;
  scene.state.wave += 1;

  if (scene.state.kills % 8 === 0) {
    scene.state.crystals += 1;
    if (!silent) {
      scene.spawnFloatingText(260, 124, "+1 CRYSTAL", 0xc084fc);
    }
  }

  if (isBoss) {
    scene.state.crystals += 2;
    if (!silent) {
      scene.spawnFloatingText(246, 164, "+2 BOSS CRYSTAL", 0xfbbf24);
    }
  }

  if (!silent) {
    scene.spawnFloatingText(246, 124, `+$${scene.formatNumber(reward)}`, 0xfacc15);
  }

  let chestReward = null;
  if (isBoss) {
    chestReward = { weapon: scene.createWeaponReward(true), bonusGold: Math.floor(reward * 1.2) };
  } else if (scene.state.wave % 4 === 0) {
    chestReward = { weapon: scene.createWeaponReward(false), bonusGold: Math.floor(reward * 0.35) };
  }

  if (!silent) {
    scene.tweens.add({
      targets: [scene.monsterSprite, scene.monsterGlow],
      alpha: 0,
      scale: scene.monsterSprite.scale + 1.2,
      duration: 280,
      ease: "Cubic.easeIn",
    });
  }

  scene.saveGame();

  if (silent) {
    if (chestReward) {
      scene.claimChestRewardDirect(chestReward);
    }
    scene.spawnMonster();
  } else {
    if (chestReward) {
      scene.openLootModal(chestReward);
    }
    scene.pendingSpawn = scene.time.delayedCall(500, () => {
      scene.spawnMonster();
      scene.refreshUi(true);
    });
  }

  if (!silent) {
    scene.refreshUi(true);
  }
}
