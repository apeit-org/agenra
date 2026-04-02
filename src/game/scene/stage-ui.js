import { GAME_HEIGHT, GAME_WIDTH } from "../constants.js";
import { frame } from "../data.js";

export function createBackdrop(scene) {
  const floorFrames = [
    frame(0, 0),
    frame(1, 0),
    frame(2, 0),
    frame(3, 0),
    frame(4, 0),
    frame(5, 0),
    frame(0, 1),
    frame(1, 1),
    frame(2, 1),
    frame(4, 2),
  ];

  scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 1).setOrigin(0);

  for (let y = 0; y < GAME_HEIGHT; y += 32) {
    for (let x = 0; x < GAME_WIDTH; x += 32) {
      const alpha = y < 220 ? 0.06 : y < 600 ? 0.045 : 0.03;
      const bg = scene.add
        .image(x, y, "sheet", Phaser.Utils.Array.GetRandom(floorFrames))
        .setOrigin(0, 0)
        .setScale(2)
        .setTint(0xffffff)
        .setAlpha(alpha);

      bg.angle = (x / 32 + y / 32) % 2 === 0 ? 0 : 90;
    }
  }

  scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.88).setOrigin(0);
  scene.add.rectangle(0, 590, GAME_WIDTH, 310, 0x000000, 0.97).setOrigin(0);
}

export function createStage(scene) {
  const SpriteText = scene.SpriteTextClass;
  scene.battleCenterX = 626;
  scene.battleCenterY = 552;
  scene.add.rectangle(36, 138, 1182, 796, 0x010101, 0.95).setOrigin(0).setStrokeStyle(2, 0x475569, 0.72);
  scene.add.rectangle(54, 156, 1146, 760, 0x030303, 0.985).setOrigin(0).setStrokeStyle(2, 0x334155, 0.6);

  scene.stageLabel = new SpriteText(scene, 92, 180, "AGENRA", {
    scale: 2,
    tint: 0xf8fafc,
  });

  scene.waveLabel = new SpriteText(scene, 920, 180, "WAVE 1", {
    scale: 2,
    tint: 0xf8fafc,
  });

  scene.enemyTag = new SpriteText(scene, 924, 220, "", {
    scale: 1,
    tint: 0xfca5a5,
  });

  scene.soldierZone = scene.add.container(0, 0);
  scene.soldierCountLabel = new SpriteText(scene, 100, 856, "", {
    scale: 1,
    tint: 0xbfdbfe,
  });

  scene.enemyShadow = scene.add.ellipse(scene.battleCenterX, 738, 336, 70, 0x000000, 0.5);
  scene.monsterSprite = scene.add.image(scene.battleCenterX, scene.battleCenterY, "sheet", frame(28, 5)).setScale(7.1).setTint(0xf8fafc);
  scene.monsterGlow = scene.add.image(scene.battleCenterX, scene.battleCenterY, "sheet", frame(28, 5)).setScale(7.6).setTint(0xef4444).setAlpha(0.08);

  scene.monsterName = new SpriteText(scene, 500, 704, "", {
    scale: 1.3,
    tint: 0xfecaca,
  });

  scene.monsterHpLabel = new SpriteText(scene, 520, 734, "", {
    scale: 0.85,
    tint: 0xf8fafc,
  });

  scene.hpBarBack = scene.add.rectangle(486, 760, 280, 16, 0x050505, 1).setOrigin(0).setStrokeStyle(1, 0x334155, 0.8);
  scene.hpBarFill = scene.add.rectangle(489, 763, 274, 10, 0xef4444, 1).setOrigin(0);
}

export function createHud(scene) {
  const SpriteText = scene.SpriteTextClass;
  scene.hudPanel = scene.add.container(42, 26);
  scene.hudPanel.add(scene.add.rectangle(0, 0, 1172, 112, 0x010101, 0.985).setOrigin(0).setStrokeStyle(2, 0x475569, 0.82));

  const cards = [
    { x: 12, width: 182, icon: scene.uiFrames.coin, tint: 0xfacc15, key: "goldLabel" },
    { x: 204, width: 182, icon: scene.uiFrames.sword, tint: 0x93c5fd, key: "dpsLabel" },
    { x: 396, width: 182, icon: scene.uiFrames.kills, tint: 0xf87171, key: "killLabel" },
    { x: 588, width: 182, icon: scene.uiFrames.contract, tint: 0xf8fafc, key: "incomeLabel" },
    { x: 780, width: 182, icon: scene.uiFrames.crystal, tint: 0xc084fc, key: "crystalLabel" },
    { x: 972, width: 182, icon: scene.uiFrames.banner, tint: 0xfbbf24, key: "essenceLabel" },
  ];

  cards.forEach((card) => {
    scene.hudPanel.add(scene.add.rectangle(card.x, 16, card.width, 80, 0x050505, 1).setOrigin(0).setStrokeStyle(2, 0x334155, 0.72));
    scene.hudPanel.add(scene.add.image(card.x + 14, 28, "sheet", card.icon).setOrigin(0).setScale(1.8).setTint(card.tint));
    scene[card.key] = new SpriteText(scene, card.x + 54, 40, "", {
      scale: 1,
      tint: 0xf8fafc,
    });
    scene.hudPanel.add(scene[card.key]);
  });
}
