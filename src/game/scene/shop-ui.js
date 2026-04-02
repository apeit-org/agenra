import { GAME_HEIGHT, GAME_WIDTH, INVENTORY_SIZE } from "../constants.js";
import { frame } from "../data.js";

export function createInventoryPanel(scene) {
  const SpriteText = scene.SpriteTextClass;
  scene.inventoryPanel = scene.add.container(20, 2340);
  const panelBg = scene.add.rectangle(0, 0, 430, 418, 0x090909, 1).setOrigin(0).setStrokeStyle(2, 0x374151, 0.8);
  const title = new SpriteText(scene, 16, 10, "ARMORY", {
    scale: 1,
    tint: 0xf8fafc,
  });
  const hint = new SpriteText(scene, 16, 28, "CLICK TO EQUIP OR DRAG TO SELL", {
    scale: 1,
    tint: 0x94a3b8,
  });
  scene.armoryStatusLabel = new SpriteText(scene, 16, 52, "EQUIPPED NONE", {
    scale: 1,
    tint: 0xfbbf24,
  });
  scene.sellDropLabel = new SpriteText(scene, 16, 52, "DROP HERE TO SELL", {
    scale: 1,
    tint: 0xfca5a5,
  });
  scene.sellDropLabel.y = 76;
  scene.sellZone = scene.add.rectangle(16, 98, 398, 42, 0x150909, 1).setOrigin(0).setStrokeStyle(2, 0xf87171, 0.8);
  scene.sellZoneIcon = scene.add.image(28, 108, "sheet", frame(44, 11)).setOrigin(0).setScale(1.25).setTint(0xf87171);
  scene.sellZoneText = new SpriteText(scene, 56, 110, "SELL", {
    scale: 1,
    tint: 0xf87171,
  });
  scene.sellZoneHit = scene.add.zone(16, 98, 398, 42).setOrigin(0).setInteractive(new Phaser.Geom.Rectangle(0, 0, 398, 42), Phaser.Geom.Rectangle.Contains);

  scene.inventorySlots = [];
  scene.inventoryPanel.add([panelBg, title, hint, scene.armoryStatusLabel, scene.sellZone, scene.sellZoneIcon, scene.sellZoneText, scene.sellDropLabel, scene.sellZoneHit]);
  scene.attachTooltip(scene.sellZoneHit, () => ({
    title: "SELL ZONE",
    lines: [
      "Drag a weapon here to convert it into gold.",
      "Selling removes it from the armory.",
    ],
  }));

  for (let index = 0; index < INVENTORY_SIZE; index += 1) {
    const x = 14;
    const y = 154 + index * 42;
    const slot = scene.add.container(x, y);
    const bg = scene.add.rectangle(0, 0, 402, 36, 0x050505, 1).setOrigin(0).setStrokeStyle(2, 0x1f2937, 0.8);
    const icon = scene.add.image(8, 9, "sheet", scene.uiFrames.blade).setOrigin(0).setScale(1.25).setTint(0x64748b);
    const label = new SpriteText(scene, 34, 6, "EMPTY", {
      scale: 1,
      tint: 0x64748b,
    });
    const hit = scene.add.zone(0, 0, 402, 36).setOrigin(0).setInteractive(new Phaser.Geom.Rectangle(0, 0, 402, 36), Phaser.Geom.Rectangle.Contains);

    slot.add([bg, icon, label, hit]);
    slot.setSize(402, 40);
    hit.on("pointerup", () => {
      if (!scene.armoryDrag) {
        scene.playUiClickSound();
        scene.equipWeaponFromSlot(index);
      }
    });
    hit.on("pointerover", () => bg.setFillStyle(0x111111, 1));
    hit.on("pointerout", () => scene.refreshInventoryUi());
    hit.on("pointerdown", (pointer) => scene.beginArmoryDrag(index, slot, pointer));
    scene.attachTooltip(hit, () => scene.getInventoryTooltip(index));

    slot.bg = bg;
    slot.icon = icon;
    slot.label = label;
    slot.homeX = x;
    slot.homeY = y;
    scene.inventorySlots.push(slot);
    scene.inventoryPanel.add(slot);
  }

  scene.shopContent.add(scene.inventoryPanel);
}

export function createLootModal(scene) {
  const SpriteText = scene.SpriteTextClass;
  scene.lootModal = scene.add.container(0, 0);
  scene.lootModal.setDepth(1000);
  scene.lootModal.setVisible(false);

  const shade = scene.add.rectangle(28, 700, 520, 180, 0x000000, 0.05).setOrigin(0);
  const panel = scene.add.rectangle(28, 700, 520, 180, 0x020202, 0.98).setOrigin(0).setStrokeStyle(2, 0x475569, 0.8);
  const title = new SpriteText(scene, 60, 722, "LOOT DROP", {
    scale: 2,
    tint: 0xfbbf24,
  });
  scene.lootNameText = new SpriteText(scene, 112, 770, "", {
    scale: 1,
    tint: 0xf8fafc,
  });
  scene.lootStatText = new SpriteText(scene, 112, 808, "", {
    scale: 1,
    tint: 0x93c5fd,
  });
  scene.lootChestHint = new SpriteText(scene, 112, 846, "AUTO STORED IN ARMORY", {
    scale: 1,
    tint: 0x94a3b8,
  });
  scene.lootIcon = scene.add.image(56, 770, "sheet", scene.uiFrames.blade).setOrigin(0).setScale(2.2).setTint(0xfbbf24);

  scene.lootModal.add([shade, panel, title, scene.lootNameText, scene.lootStatText, scene.lootChestHint, scene.lootIcon]);
}

export function createConfigButton(scene, x, y, width, labelText, tint, onClick, tooltipTitle) {
  const SpriteText = scene.SpriteTextClass;
  const button = scene.add.container(x, y);
  const bg = scene.add.rectangle(0, 0, width, 44, 0x090909, 1).setOrigin(0).setStrokeStyle(2, tint, 0.82);
  const label = new SpriteText(scene, 12, 12, labelText, {
    scale: 1,
    tint,
  });
  scene.fitText(label, labelText, width - 24);
  const hit = scene.add.zone(0, 0, width, 44).setOrigin(0).setInteractive(new Phaser.Geom.Rectangle(0, 0, width, 44), Phaser.Geom.Rectangle.Contains);
  button.add([bg, label, hit]);
  button.setSize(width, 44);
  hit.on("pointerover", () => bg.setFillStyle(0x121212, 1));
  hit.on("pointerout", () => bg.setFillStyle(0x090909, 1));
  hit.on("pointerdown", () => {
    scene.playUiClickSound();
    onClick();
  });
  scene.attachTooltip(hit, () => ({
    title: tooltipTitle,
    lines: [
      labelText === "ERASE SAVE"
        ? "Delete the saved run and restart from the beginning."
        : labelText === "CLOSE"
          ? "Close the configuration panel."
          : "Adjust this audio setting.",
    ],
  }));
  return button;
}

export function createSettingsModal(scene) {
  const SpriteText = scene.SpriteTextClass;
  scene.settingsModal = scene.add.container(0, 0);
  scene.settingsModal.setDepth(1100);
  scene.settingsModal.setVisible(false);

  const shade = scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.72).setOrigin(0).setInteractive();
  const panel = scene.add.rectangle(470, 198, 700, 380, 0x020202, 0.985).setOrigin(0).setStrokeStyle(2, 0x475569, 0.88);
  const title = new SpriteText(scene, 534, 236, "CONFIG", {
    scale: 2,
    tint: 0xf8fafc,
  });
  const hint = new SpriteText(scene, 534, 280, "AUDIO AND SAVE OPTIONS", {
    scale: 1,
    tint: 0x94a3b8,
  });

  const sfxLabel = new SpriteText(scene, 534, 336, "SOUND", {
    scale: 1,
    tint: 0xe5e7eb,
  });
  scene.sfxValueLabel = new SpriteText(scene, 800, 336, "", {
    scale: 1,
    tint: 0x93c5fd,
  });

  const musicLabel = new SpriteText(scene, 534, 394, "MUSIC", {
    scale: 1,
    tint: 0xe5e7eb,
  });
  scene.musicValueLabel = new SpriteText(scene, 800, 394, "", {
    scale: 1,
    tint: 0xc084fc,
  });

  const buttons = [
    createConfigButton(scene, 680, 324, 48, "-", 0xf8fafc, () => scene.adjustSoundVolume(-0.1), "LOWER SOUND"),
    createConfigButton(scene, 968, 324, 48, "+", 0xf8fafc, () => scene.adjustSoundVolume(0.1), "RAISE SOUND"),
    createConfigButton(scene, 680, 382, 48, "-", 0xf8fafc, () => scene.adjustMusicVolume(-0.1), "LOWER MUSIC"),
    createConfigButton(scene, 968, 382, 48, "+", 0xf8fafc, () => scene.adjustMusicVolume(0.1), "RAISE MUSIC"),
    createConfigButton(scene, 534, 474, 222, "ERASE SAVE", 0xf87171, () => scene.eraseSaveAndRestart(), "ERASE SAVE"),
    createConfigButton(scene, 824, 474, 168, "CLOSE", 0x93c5fd, () => scene.closeSettingsModal(), "CLOSE"),
  ];

  scene.settingsModal.add([shade, panel, title, hint, sfxLabel, scene.sfxValueLabel, musicLabel, scene.musicValueLabel, ...buttons]);
  scene.refreshSettingsUi();
}

export function refreshSettingsUi(scene) {
  if (!scene.sfxValueLabel || !scene.musicValueLabel) {
    return;
  }

  scene.fitText(scene.sfxValueLabel, `${Math.round(scene.state.soundVolume * 100)}%`, 120);
  scene.fitText(scene.musicValueLabel, `${Math.round(scene.state.musicVolume * 100)}%`, 120);
}
