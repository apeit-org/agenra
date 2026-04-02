import { GAME_HEIGHT, GAME_WIDTH, INVENTORY_SIZE, SAVE_INTERVAL_MS, SAVE_KEY, TILE_SIZE } from "./game/constants.js";
import { BUYABLE_UNIT_KEYS, createDefaultState, createMonsterFamilies, createUiFrames, createUnitConfigs, frame, ITEM_TIERS, UNIT_KEYS } from "./game/data.js";
import {
  getAscensionGoldCost,
  getAscensionRegenCost,
  getAscensionSpeedCost,
  getArmyTotal,
  getBannerCost,
  getContractCost,
  getDps,
  getDamageReduction,
  getDrumCost,
  getEnemyDamage,
  getGoldPerKill,
  getHealthCost,
  getShieldCost,
  getMonsterDefinition,
  getNecromancerRaiseCount,
  getPermanentAttackSpeedMultiplier,
  getPermanentDamageMultiplier,
  getPermanentGoldMultiplier,
  getPermanentRegenPerSecond,
  getPriestHealAmount,
  getResurrectionGain,
  getUnitAttackInterval,
  getUnitCost,
  getUnitDamage,
  getUnitMaxHealth,
  getWeaponCost,
} from "./game/systems/progression.js";
import { createItemReward, getItemScore, getItemSellValue, storeItemReward } from "./game/systems/items.js";
import { buildSavePayload, loadStoredGame, saveStoredGame } from "./game/systems/storage.js";

  const FONT_FRAMES = (() => {
    const map = {
      " ": null,
      ":": frame(45, 17),
      ".": frame(46, 17),
      "%": frame(47, 17),
      "#": frame(35, 20),
      "+": frame(36, 20),
      "-": frame(37, 20),
      X: frame(38, 20),
      "/": frame(39, 20),
      "=": frame(40, 20),
      "@": frame(41, 20),
      "!": frame(45, 21),
      "?": frame(46, 21),
      "$": frame(35, 16),
    };

    "0123456789".split("").forEach((char, index) => {
      map[char] = frame(35 + index, 17);
    });

    "ABCDEFGHIJKLM".split("").forEach((char, index) => {
      map[char] = frame(35 + index, 18);
    });

    "NOPQRSTUVWXYZ".split("").forEach((char, index) => {
      map[char] = frame(35 + index, 19);
    });

    return map;
  })();

  const FONT_ADVANCE_CACHE = new Map();

  function getGlyphAdvance(scene, char, scaleFactor, glyphSpacing) {
    if (char === " ") {
      return Math.round((TILE_SIZE * 0.45 + glyphSpacing) * scaleFactor);
    }

    const glyphFrame = FONT_FRAMES[char] ?? FONT_FRAMES["?"];
    const cacheKey = `${glyphFrame}:${scaleFactor}:${glyphSpacing}`;

    if (FONT_ADVANCE_CACHE.has(cacheKey)) {
      return FONT_ADVANCE_CACHE.get(cacheKey);
    }

    const texture = scene.textures.get("sheet");
    const frameData = texture?.get(glyphFrame);
    const source = texture?.getSourceImage?.();

    if (!frameData || !source) {
      const fallback = Math.round((TILE_SIZE + glyphSpacing) * scaleFactor);
      FONT_ADVANCE_CACHE.set(cacheKey, fallback);
      return fallback;
    }

    const canvas = document.createElement("canvas");
    canvas.width = frameData.cutWidth;
    canvas.height = frameData.cutHeight;
    const context = canvas.getContext("2d", { willReadFrequently: true });

    if (!context) {
      const fallback = Math.round((TILE_SIZE + glyphSpacing) * scaleFactor);
      FONT_ADVANCE_CACHE.set(cacheKey, fallback);
      return fallback;
    }

    context.drawImage(
      source,
      frameData.cutX,
      frameData.cutY,
      frameData.cutWidth,
      frameData.cutHeight,
      0,
      0,
      frameData.cutWidth,
      frameData.cutHeight
    );

    const pixels = context.getImageData(0, 0, frameData.cutWidth, frameData.cutHeight).data;
    let minX = frameData.cutWidth;
    let maxX = -1;

    for (let y = 0; y < frameData.cutHeight; y += 1) {
      for (let x = 0; x < frameData.cutWidth; x += 1) {
        const alpha = pixels[(y * frameData.cutWidth + x) * 4 + 3];

        if (alpha > 0) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
        }
      }
    }

    const glyphWidth = maxX >= minX ? maxX - minX + 1 : Math.round(TILE_SIZE * 0.7);
    const advance = Math.round((glyphWidth + 2 + glyphSpacing) * scaleFactor);
    FONT_ADVANCE_CACHE.set(cacheKey, advance);
    return advance;
  }

  class SpriteText extends Phaser.GameObjects.Container {
    constructor(scene, x, y, text, options = {}) {
      super(scene, x, y);
      this.scene = scene;
      this.scaleFactor = options.scale ?? 2;
      this.glyphSpacing = options.spacing ?? 1;
      this.tintColor = options.tint ?? 0xf8fafc;
      this.align = options.align ?? "left";
      this.text = "";
      scene.add.existing(this);
      this.setText(text);
    }

    setTintColor(tintColor) {
      this.tintColor = tintColor;
      this.iterate((child) => child.setTint(this.tintColor));
      return this;
    }

    setText(nextText) {
      const normalized = String(nextText ?? "").toUpperCase();

      if (normalized === this.text) {
        return this;
      }

      this.text = normalized;
      this.removeAll(true);

      const lines = normalized.split("\n");
      const metrics = lines.map((line) => this.measureLine(line));
      const widest = Math.max(...metrics, 0);

      lines.forEach((line, lineIndex) => {
        const lineWidth = metrics[lineIndex];
        let cursorX = 0;

        if (this.align === "center") {
          cursorX = Math.floor((widest - lineWidth) / 2);
        } else if (this.align === "right") {
          cursorX = widest - lineWidth;
        }

        for (const char of line) {
          if (char === " ") {
            cursorX += Math.round((TILE_SIZE * 0.6 + this.glyphSpacing) * this.scaleFactor);
            continue;
          }

          const glyphFrame = FONT_FRAMES[char] ?? FONT_FRAMES["?"];
          const glyph = this.scene.add
            .image(cursorX, lineIndex * TILE_SIZE * this.scaleFactor, "sheet", glyphFrame)
            .setOrigin(0, 0)
            .setScale(this.scaleFactor)
            .setTint(this.tintColor);

          this.add(glyph);
          cursorX += getGlyphAdvance(this.scene, char, this.scaleFactor, this.glyphSpacing);
        }
      });

      this.width = widest;
      this.height = lines.length * TILE_SIZE * this.scaleFactor;

      return this;
    }

    measureLine(line) {
      let width = 0;

      for (const char of line) {
        width += getGlyphAdvance(this.scene, char, this.scaleFactor, this.glyphSpacing);
      }

      return width;
    }
  }

  class IdleLegionScene extends Phaser.Scene {
    constructor() {
      super("IdleLegionScene");
      this.lastUiSnapshot = "";
      this.lastSaveTime = 0;
    }

    preload() {
      this.load.spritesheet("sheet", "./monochrome_packed.png", {
        frameWidth: TILE_SIZE,
        frameHeight: TILE_SIZE,
      });
      this.load.audio("bgm", "./Idle Crown Circuit.mp3");
    }

    create() {
      this.defaultState = createDefaultState();

      const savedState = this.loadGame();

      this.state = {
        ...this.defaultState,
        ...savedState,
        monster: null,
      };
      this.state.totalEssence ??= this.state.essence ?? 0;
      this.state.essence = Math.max(this.state.essence ?? 0, this.state.totalEssence - this.getAscensionSpentEssenceFromState(this.state));
      this.state.unitHealth = savedState?.unitHealth ?? {};
      this.unitFrames = {
        soldiers: [
          frame(29, 0),
          frame(30, 0),
          frame(31, 0),
          frame(28, 1),
          frame(29, 1),
          frame(30, 1),
          frame(31, 1),
          frame(28, 2),
        ],
      };

      this.unitConfigs = createUnitConfigs();
      this.itemTiers = ITEM_TIERS;
      this.monsterFamilies = createMonsterFamilies();
      this.uiFrames = createUiFrames();

      this.pendingSpawn = null;
      this.pendingChestReward = null;
      this.lootModalOpen = false;
      this.shopScroll = 0;
      this.soldierSprites = [];
      this.soldierSlotsByKey = {};
      this.unitAttackTimers = {};
      this.shopButtons = [];
      this.tooltipTarget = null;
      this.tooltipProvider = null;
      this.settingsModalOpen = false;
      this.audioContext = null;
      this.nextAttackSoundAt = 0;
      this.lastSimulationTime = Date.now();
      this.backgroundTickId = null;
      this.music = null;
      this.pendingBackgroundLootNotice = null;
      this.enemyAttackTimer = 0;
      this.passiveRegenBuffer = 0;

      this.initializeUnitHealthPools();

      this.createBackdrop();
      this.createStage();
      this.createHud();
      this.createShop();
      this.createLootModal();
      this.createSettingsModal();
      this.createTooltip();
      this.createAudio();
      this.createCursor();
      this.spawnMonster();
      this.refreshArmy();
      this.refreshUi(true);
      this.startBackgroundLoop();
      window.addEventListener("keydown", this.handleUnitHotkeys);
      window.addEventListener("focus", this.handleWindowFocus);
      document.addEventListener("visibilitychange", this.handleVisibilityChange);

      this.scale.on("resize", () => this.refreshUi(true));
      this.events.on("shutdown", () => this.saveGame());
      this.events.on("shutdown", () => window.removeEventListener("keydown", this.handleUnitHotkeys));
      this.events.on("shutdown", () => window.removeEventListener("focus", this.handleWindowFocus));
      this.events.on("shutdown", () => document.removeEventListener("visibilitychange", this.handleVisibilityChange));
      window.addEventListener("beforeunload", this.handleBeforeUnload);
    }

    handleBeforeUnload = () => {
      this.saveGame();
    };

    handleWindowFocus = () => {
      this.flushBackgroundLootNotice();
    };

    handleUnitHotkeys = (event) => {
      if (this.settingsModalOpen) {
        return;
      }

      const key = String(event.key ?? "").toLowerCase();
      const upgradeHotkeys = {
        q: "weapon",
        w: "drum",
        e: "contract",
        r: "banner",
        t: "health",
        y: "shield",
      };

      if (upgradeHotkeys[key]) {
        this.buyUpgradeByKey(upgradeHotkeys[key]);
        return;
      }

      const index = Number(key);

      if (!Number.isInteger(index) || index < 1 || index > BUYABLE_UNIT_KEYS.length) {
        return;
      }

      const targetKey = BUYABLE_UNIT_KEYS[index - 1];

      if (!targetKey) {
        return;
      }

      const activeTag = document.activeElement?.tagName;

      if (activeTag === "INPUT" || activeTag === "TEXTAREA" || document.activeElement?.isContentEditable) {
        return;
      }

      this.buyUnitByKey(targetKey);
    };

    handleVisibilityChange = () => {
      if (!document.hidden) {
        this.flushBackgroundLootNotice();
      }
    };

    queueBackgroundLootNotice(reward) {
      if (!reward?.weapon) {
        return;
      }

      if (!this.pendingBackgroundLootNotice) {
        this.pendingBackgroundLootNotice = {
          count: 0,
          gold: 0,
          strongestWeapon: reward.weapon,
        };
      }

      this.pendingBackgroundLootNotice.count += 1;
      this.pendingBackgroundLootNotice.gold += reward.bonusGold;

      if (reward.weapon.bonus > this.pendingBackgroundLootNotice.strongestWeapon.bonus) {
        this.pendingBackgroundLootNotice.strongestWeapon = reward.weapon;
      }
    }

    flushBackgroundLootNotice() {
      if (!this.pendingBackgroundLootNotice || document.hidden || !document.hasFocus()) {
        return;
      }

      const notice = this.pendingBackgroundLootNotice;
      this.pendingBackgroundLootNotice = null;
      this.saveStatusLabel?.setText(`BOSS LOOT X${notice.count}`);
      this.saveStatusLabel?.setTintColor(0xfbbf24);
      this.spawnFloatingText(182, 778, `LOOT STORED +$${this.formatNumber(notice.gold)}`, 0xfbbf24);
      this.spawnFloatingText(182, 814, notice.strongestWeapon.name, notice.strongestWeapon.tint);
      this.time.delayedCall(2200, () => {
        this.saveStatusLabel?.setText("SAVE READY");
        this.saveStatusLabel?.setTintColor(0x86efac);
      });
    }

    createBackdrop() {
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

      this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 1).setOrigin(0);

      for (let y = 0; y < GAME_HEIGHT; y += 32) {
        for (let x = 0; x < GAME_WIDTH; x += 32) {
          const alpha = y < 220 ? 0.06 : y < 600 ? 0.045 : 0.03;
          const bg = this.add
            .image(x, y, "sheet", Phaser.Utils.Array.GetRandom(floorFrames))
            .setOrigin(0, 0)
            .setScale(2)
            .setTint(0xffffff)
            .setAlpha(alpha);

          bg.angle = (x / 32 + y / 32) % 2 === 0 ? 0 : 90;
        }
      }

      this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.82).setOrigin(0);
      this.add.rectangle(0, 590, GAME_WIDTH, 310, 0x000000, 0.95).setOrigin(0);
    }

    createStage() {
      this.battleCenterX = 626;
      this.battleCenterY = 552;
      this.add.rectangle(36, 138, 1182, 796, 0x020202, 0.9).setOrigin(0).setStrokeStyle(2, 0x374151, 0.55);
      this.add.rectangle(54, 156, 1146, 760, 0x040404, 0.96).setOrigin(0).setStrokeStyle(2, 0x1f2937, 0.45);

      this.stageLabel = new SpriteText(this, 92, 180, "AGENRA", {
        scale: 2,
        tint: 0xe5e7eb,
      });

      this.waveLabel = new SpriteText(this, 920, 180, "WAVE 1", {
        scale: 2,
        tint: 0xf8fafc,
      });

      this.enemyTag = new SpriteText(this, 924, 220, "", {
        scale: 1,
        tint: 0xf87171,
      });

      this.soldierZone = this.add.container(0, 0);
      this.soldierCountLabel = new SpriteText(this, 100, 856, "", {
        scale: 1,
        tint: 0x93c5fd,
      });

      this.enemyShadow = this.add.ellipse(this.battleCenterX, 738, 336, 70, 0x000000, 0.5);
      this.monsterSprite = this.add.image(this.battleCenterX, this.battleCenterY, "sheet", frame(28, 5)).setScale(7.1).setTint(0xf8fafc);
      this.monsterGlow = this.add.image(this.battleCenterX, this.battleCenterY, "sheet", frame(28, 5)).setScale(7.6).setTint(0xef4444).setAlpha(0.08);

      this.monsterName = new SpriteText(this, 500, 704, "", {
        scale: 1.3,
        tint: 0xfca5a5,
      });

      this.monsterHpLabel = new SpriteText(this, 520, 734, "", {
        scale: 0.85,
        tint: 0xf8fafc,
      });

      this.hpBarBack = this.add.rectangle(486, 760, 280, 16, 0x111111, 1).setOrigin(0);
      this.hpBarFill = this.add.rectangle(489, 763, 274, 10, 0xef4444, 1).setOrigin(0);
    }

    createHud() {
      this.hudPanel = this.add.container(42, 26);
      this.hudPanel.add(this.add.rectangle(0, 0, 1172, 112, 0x020202, 0.96).setOrigin(0).setStrokeStyle(2, 0x374151, 0.7));

      const cards = [
        { x: 12, width: 182, icon: this.uiFrames.coin, tint: 0xfacc15, key: "goldLabel" },
        { x: 204, width: 182, icon: this.uiFrames.sword, tint: 0x93c5fd, key: "dpsLabel" },
        { x: 396, width: 182, icon: this.uiFrames.kills, tint: 0xf87171, key: "killLabel" },
        { x: 588, width: 182, icon: this.uiFrames.contract, tint: 0xf8fafc, key: "incomeLabel" },
        { x: 780, width: 182, icon: this.uiFrames.crystal, tint: 0xc084fc, key: "crystalLabel" },
        { x: 972, width: 182, icon: this.uiFrames.banner, tint: 0xfbbf24, key: "essenceLabel" },
      ];

      cards.forEach((card) => {
        this.hudPanel.add(this.add.rectangle(card.x, 16, card.width, 80, 0x090909, 1).setOrigin(0).setStrokeStyle(2, 0x374151, 0.45));
        this.hudPanel.add(this.add.image(card.x + 14, 28, "sheet", card.icon).setOrigin(0).setScale(1.8).setTint(card.tint));
        this[card.key] = new SpriteText(this, card.x + 54, 40, "", {
          scale: 1,
          tint: 0xf8fafc,
        });
        this.hudPanel.add(this[card.key]);
      });
    }

    fitText(label, text, maxWidth) {
      label.setScale(1);
      label.setText(text);

      if (label.width > maxWidth) {
        label.setScale(Math.max(0.58, maxWidth / label.width));
      }

      return label;
    }

    createAudio() {
      this.input.on("pointerdown", () => {
        this.ensureAudioContext();
        this.ensureMusicPlayback();
      });
    }

    ensureAudioContext() {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;

      if (!AudioContextCtor) {
        return null;
      }

      if (!this.audioContext) {
        this.audioContext = new AudioContextCtor();
      }

      if (this.audioContext.state === "suspended") {
        this.audioContext.resume().catch(() => {});
      }

      return this.audioContext;
    }

    ensureMusicPlayback() {
      if (!this.sound || !this.cache.audio.exists("bgm")) {
        return;
      }

      if (!this.music) {
        this.music = this.sound.add("bgm", {
          loop: true,
          volume: this.state.musicVolume,
        });
      }

      this.music.setVolume(this.state.musicVolume);

      if (!this.music.isPlaying) {
        this.music.play();
      }
    }

    refreshMusicVolume() {
      if (this.music) {
        this.music.setVolume(this.state.musicVolume);
      }
    }

    playChipTone({ frequency, endFrequency = frequency, duration = 0.06, volume = 0.03, type = "square" }) {
      const context = this.ensureAudioContext();

      if (!context || this.state.soundVolume <= 0) {
        return;
      }

      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();

      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, now);
      oscillator.frequency.linearRampToValueAtTime(endFrequency, now + duration);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(2400, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * this.state.soundVolume), now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      oscillator.connect(filter);
      filter.connect(gain);
      gain.connect(context.destination);

      oscillator.start(now);
      oscillator.stop(now + duration + 0.02);
    }

    playUiClickSound() {
      this.playChipTone({
        frequency: 820,
        endFrequency: 620,
        duration: 0.045,
        volume: 0.042,
        type: "square",
      });
    }

    playAttackSound(unitKey, isBoss = false) {
      if (this.time.now < this.nextAttackSoundAt) {
        return;
      }

      this.nextAttackSoundAt = this.time.now + 55;

      const attackTones = {
        militia: { frequency: 180, endFrequency: 130, type: "square" },
        archer: { frequency: 560, endFrequency: 420, type: "square" },
        knight: { frequency: 220, endFrequency: 160, type: "square" },
        rogue: { frequency: 760, endFrequency: 520, type: "square" },
        mage: { frequency: 420, endFrequency: 680, type: "triangle" },
        priest: { frequency: 380, endFrequency: 560, type: "triangle" },
        berserker: { frequency: 140, endFrequency: 100, type: "square" },
        necromancer: { frequency: 260, endFrequency: 180, type: "triangle" },
        skeleton: { frequency: 200, endFrequency: 140, type: "square" },
        paladin: { frequency: 260, endFrequency: 210, type: "square" },
      };

      const tone = attackTones[unitKey] ?? { frequency: 220, endFrequency: 160, type: "square" };
      this.playChipTone({
        ...tone,
        duration: isBoss ? 0.08 : 0.055,
        volume: isBoss ? 0.051 : 0.03,
      });
    }

    startBackgroundLoop() {
      if (this.backgroundTickId) {
        window.clearInterval(this.backgroundTickId);
      }

      this.backgroundTickId = window.setInterval(() => {
        if (!document.hidden) {
          return;
        }

        this.stepSimulationClock();
      }, 250);

      this.events.on("shutdown", () => {
        if (this.backgroundTickId) {
          window.clearInterval(this.backgroundTickId);
          this.backgroundTickId = null;
        }
      });
    }

    stepSimulationClock() {
      const now = Date.now();
      const dt = Math.max(0, (now - this.lastSimulationTime) / 1000);
      this.lastSimulationTime = now;
      const silent = document.hidden || !document.hasFocus();
      let remaining = dt;
      let visualDt = 0;

      while (remaining > 0) {
        const step = Math.min(remaining, silent ? 1 : 0.25);
        this.runSimulation(step, { silent });
        remaining -= step;
        visualDt += step;
      }

      return Math.min(visualDt, 0.25);
    }

    runSimulation(dt, options = {}) {
      const { silent = false } = options;

      if (!dt || this.settingsModalOpen) {
        return;
      }

      this.applyPassiveRegeneration(dt, { silent });

      this.getUnitKeys().forEach((key) => {
        if ((this.state[key] ?? 0) <= 0) {
          this.unitAttackTimers[key] = this.getUnitAttackInterval(key);
          return;
        }

        this.unitAttackTimers[key] -= dt;

        while (this.unitAttackTimers[key] <= 0) {
          this.unitAttackTimers[key] += this.getUnitAttackInterval(key);
          if (key === "priest") {
            this.performPriestHeal({ silent });
          } else if (key === "necromancer") {
            this.performNecromancerRaise({ silent });
          } else {
            this.attackMonsterWithUnit(key, { silent });
          }

          if (!this.state.monster || this.state.monster.health <= 0) {
            break;
          }
        }
      });

      if (this.state.monster && this.getArmyTotal() > 0) {
        this.enemyAttackTimer -= dt;

        while (this.enemyAttackTimer <= 0 && this.state.monster && this.getArmyTotal() > 0) {
          this.enemyAttackTimer += this.state.monster.attackInterval;
          this.applyEnemyAttack(this.state.monster.damage, { silent });
        }
      }

      if (Date.now() - this.lastSaveTime >= SAVE_INTERVAL_MS) {
        this.saveGame();
      }
    }

    createCursor() {
      if (document.body.dataset.siteCursor === "enabled") {
        this.input.setDefaultCursor("none");
        return;
      }

      this.input.setDefaultCursor("none");
      const cursorFrame = this.uiFrames.blade;
      this.cursorSprite = this.add.image(0, 0, "sheet", cursorFrame).setOrigin(0.12, 0.1).setAngle(-22).setScale(2.7).setTint(0xf8fafc).setDepth(2000);
      this.cursorShadow = this.add.image(0, 0, "sheet", cursorFrame).setOrigin(0.12, 0.1).setAngle(-22).setScale(2.86).setTint(0x0f172a).setAlpha(0.55).setDepth(1999);
      this.input.on("gameout", () => {
        this.cursorSprite.setVisible(false);
        this.cursorShadow.setVisible(false);
      });
      this.input.on("gameover", () => {
        this.cursorSprite.setVisible(true);
        this.cursorShadow.setVisible(true);
      });
    }

    createTooltip() {
      this.tooltip = this.add.container(0, 0);
      this.tooltip.setDepth(1800);
      this.tooltip.setVisible(false);

      this.tooltipBg = this.add.rectangle(0, 0, 420, 82, 0x020202, 0.97).setOrigin(0).setStrokeStyle(2, 0x475569, 0.92);
      this.tooltipTitle = new SpriteText(this, 12, 10, "", {
        scale: 1.05,
        tint: 0xf8fafc,
      });
      this.tooltipLines = [];

      for (let index = 0; index < 10; index += 1) {
        const line = new SpriteText(this, 12, 38 + index * 20, "", {
          scale: 1,
          tint: index === 0 ? 0xcbd5e1 : 0x94a3b8,
        });
        this.tooltipLines.push(line);
      }

      this.tooltip.add([this.tooltipBg, this.tooltipTitle, ...this.tooltipLines]);
    }

    attachTooltip(target, provider) {
      target.on("pointerover", (pointer) => this.showTooltip(target, provider, pointer));
      target.on("pointermove", (pointer) => this.showTooltip(target, provider, pointer));
      target.on("pointerout", () => {
        if (this.tooltipTarget === target) {
          this.hideTooltip();
        }
      });
      target.on("pointerdown", () => {
        if (this.tooltipTarget === target) {
          this.hideTooltip();
        }
      });
    }

    showTooltip(target, provider, pointer = this.input.activePointer) {
      this.tooltipTarget = target;
      this.tooltipProvider = provider;
      this.updateTooltipContent();
      this.tooltip.setVisible(true);
      this.updateTooltipPosition(pointer);
    }

    hideTooltip() {
      this.tooltipTarget = null;
      this.tooltipProvider = null;
      this.tooltip.setVisible(false);
    }

    updateTooltipContent() {
      if (!this.tooltipProvider) {
        return;
      }

      const content = typeof this.tooltipProvider === "function"
        ? this.tooltipProvider()
        : this.tooltipProvider;

      const maxContentWidth = 484;
      const wrappedLines = (content.lines ?? []).flatMap((line) => this.wrapTooltipText(line ?? "", maxContentWidth));
      const visibleLines = Math.min(this.tooltipLines.length, wrappedLines.length);
      const displayedLines = wrappedLines.slice(0, this.tooltipLines.length);

      this.tooltipTitle.setText(content.title ?? "");
      this.fitText(this.tooltipTitle, content.title ?? "", maxContentWidth + 4);

      this.tooltipLines.forEach((line, index) => {
        const value = displayedLines[index] ?? "";
        line.y = 40 + index * 20;
        line.setVisible(Boolean(value));
        if (value) {
          line.setScale(1);
          line.setText(value);
          this.fitText(line, value, maxContentWidth + 4);
        } else {
          line.setText("");
        }
      });

      const titleWidth = this.measureTooltipLine(content.title ?? "", 1.05);
      const lineWidth = displayedLines.reduce((max, line) => Math.max(max, this.measureTooltipLine(line, 1)), 0);
      const contentWidth = Math.max(titleWidth, lineWidth);
      const panelWidth = Phaser.Math.Clamp(contentWidth + 28, 280, 520);
      const height = 48 + visibleLines * 20 + 16;
      this.tooltipBg.setSize(panelWidth, Math.max(76, height));
      this.tooltipBg.width = panelWidth;
      this.tooltipBg.height = Math.max(76, height);
    }

    wrapTooltipText(text, maxWidth) {
      if (!text) {
        return [];
      }

      const words = text.split(" ");
      const lines = [];
      let current = "";

      words.forEach((word) => {
        const next = current ? `${current} ${word}` : word;

        if (!current || this.measureTooltipLine(next) <= maxWidth) {
          current = next;
          return;
        }

        lines.push(current);
        current = word;
      });

      if (current) {
        lines.push(current);
      }

      return lines;
    }

    measureTooltipLine(text, scale = 1) {
      let width = 0;

      for (const char of String(text ?? "").toUpperCase()) {
        width += getGlyphAdvance(this, char, scale, 1);
      }

      return width;
    }

    updateTooltipPosition(pointer = this.input.activePointer) {
      if (!this.tooltip?.visible || !pointer) {
        return;
      }

      const margin = 18;
      const width = this.tooltipBg.width;
      const height = this.tooltipBg.height;
      let x = pointer.worldX + 26;
      let y = pointer.worldY + 18;

      if (x + width > GAME_WIDTH - margin) {
        x = pointer.worldX - width - 18;
      }

      if (y + height > GAME_HEIGHT - margin) {
        y = pointer.worldY - height - 18;
      }

      this.tooltip.setPosition(
        Phaser.Math.Clamp(x, margin, GAME_WIDTH - width - margin),
        Phaser.Math.Clamp(y, margin, GAME_HEIGHT - height - margin)
      );
    }

    getUnitTooltip(unitKey) {
      const config = this.unitConfigs[unitKey];
      const count = this.state[unitKey] ?? 0;
      const interval = this.getUnitAttackInterval(unitKey);
      const damage = this.getUnitDamage(unitKey);
      const role = {
        militia: "Cheap frontliner that scales from banner bonus.",
        archer: "Fast ranged damage with steady volleys.",
        knight: "Heavy melee unit with strong weapon scaling.",
        rogue: "Very fast burst attacker with drum scaling.",
        mage: "Arcane caster with high forge scaling.",
        priest: "Cleric support that heals wounded allies.",
        berserker: "Slow heavy bruiser that grows with wave level.",
        necromancer: "Raises fallen troops into weak skeletons.",
        paladin: "Elite holy knight with strong mixed scaling.",
        skeleton: "Weak undead soldier raised from your dead units.",
      }[unitKey] ?? "Army unit.";

      return {
        title: config.name,
        lines: [
          role,
          unitKey === "priest"
            ? `OWN ${count}  HEAL ${this.formatNumber(getPriestHealAmount(this.state, count))}`
            : unitKey === "necromancer"
              ? `OWN ${count}  RAISE ${this.formatNumber(getNecromancerRaiseCount(this.state, count))}`
              : `OWN ${count}  DMG ${this.formatNumber(damage)}`,
          `ACTS EVERY ${interval.toFixed(2)}S  HP ${this.formatNumber(this.getUnitHealthPool(unitKey).reduce((sum, value) => sum + value, 0))} / ${this.formatNumber((this.state[unitKey] ?? 0) * this.getUnitMaxHealth(unitKey))}`,
        ],
      };
    }

    getShopTooltip(spec) {
      if (this.unitConfigs[spec.key]) {
        return {
          title: spec.title,
          lines: [
            this.getUnitTooltip(spec.key).lines[0],
            `COST $${this.formatNumber(this.getUnitCost(spec.key))}`,
            `OWN ${this.state[spec.key] ?? 0}`,
          ],
        };
      }

      const tooltips = {
        blade: {
          title: "FORGE",
          lines: [
            "Raises damage for every class in the army.",
            `LEVEL ${this.state.weaponLevel}  COST $${this.formatNumber(this.getWeaponCost())}`,
            "Also strengthens some class-specific damage bonuses.",
          ],
        },
        drum: {
          title: "WAR DRUM",
          lines: [
            "Makes every class attack and animate faster.",
            `LEVEL ${this.state.drumLevel}  COST $${this.formatNumber(this.getDrumCost())}`,
            "Lower attack interval means more hits per second.",
          ],
        },
        contract: {
          title: "BOUNTY",
          lines: [
            "Increases the gold earned from every kill. Dead units also raise it.",
            `LEVEL ${this.state.contractLevel}  COST $${this.formatNumber(this.getContractCost())}`,
            `FALLEN BONUS ${this.formatNumber(this.state.deathBountyBonus)}`,
            `CURRENT KILL GOLD $${this.formatNumber(this.getGoldPerKill())}`,
          ],
        },
        banner: {
          title: "BANNER",
          lines: [
            "Boosts front-line and holy support performance.",
            `LEVEL ${this.state.bannerLevel}  COST $${this.formatNumber(this.getBannerCost())}`,
            "Militia, cleric, and paladin gain extra value from it.",
          ],
        },
        health: {
          title: "FORTIFY",
          lines: [
            "Raises max health so enemies need more hits to kill units.",
            `LEVEL ${this.state.healthLevel}  COST $${this.formatNumber(this.getHealthCost())}`,
            `ARMY HP ${this.formatNumber(this.getArmyCurrentHealth())} / ${this.formatNumber(this.getArmyMaxHealth())}`,
          ],
        },
        shield: {
          title: "SHIELD",
          lines: [
            "Reduces enemy damage dealt to your units.",
            `LEVEL ${this.state.shieldLevel}  COST $${this.formatNumber(this.getShieldCost())}`,
            `REDUCTION ${Math.round(getDamageReduction(this.state) * 100)}%`,
          ],
        },
        resurrection: {
          title: "RESURRECTION",
          lines: [
            "Resets the run back to the start.",
            `GAIN ${this.getResurrectionGain()} ESSENCE FROM BEST WAVE ${this.state.bestWave}`,
            `PERMANENT DMG BONUS ${Math.floor((this.getPermanentDamageMultiplier() - 1) * 100)}%`,
          ],
        },
        ascensionGold: {
          title: "HOARD",
          lines: [
            "Permanent gold gain bought with essence.",
            `LEVEL ${this.state.ascensionGoldLevel}  COST ${this.formatNumber(this.getAscensionGoldCost())} ESSENCE`,
            `AVAILABLE ${this.formatNumber(this.state.essence ?? 0)} ESSENCE`,
            `CURRENT BONUS +${Math.round((this.getPermanentGoldMultiplier() - 1) * 100)}% GOLD`,
          ],
        },
        ascensionRegen: {
          title: "RENEWAL",
          lines: [
            "Permanent life regeneration for the whole army.",
            `LEVEL ${this.state.ascensionRegenLevel}  COST ${this.formatNumber(this.getAscensionRegenCost())} ESSENCE`,
            `AVAILABLE ${this.formatNumber(this.state.essence ?? 0)} ESSENCE`,
            `CURRENT REGEN ${this.formatNumber(this.getPermanentRegenPerSecond())} HP/S`,
          ],
        },
        ascensionSpeed: {
          title: "HASTE",
          lines: [
            "Permanent attack speed for all units.",
            `LEVEL ${this.state.ascensionSpeedLevel}  COST ${this.formatNumber(this.getAscensionSpeedCost())} ESSENCE`,
            `AVAILABLE ${this.formatNumber(this.state.essence ?? 0)} ESSENCE`,
            `CURRENT BONUS +${Math.round((this.getPermanentAttackSpeedMultiplier() - 1) * 100)}% SPEED`,
          ],
        },
      };

      return tooltips[spec.key] ?? {
        title: spec.title,
        lines: [spec.description],
      };
    }

    getActionTooltip(key) {
      return {
        "config-run": {
          title: "CONFIG",
          lines: [
            "Open sound and save options.",
            "You can change volume and erase the run here.",
          ],
        },
        "save-run": {
          title: "SAVE",
          lines: [
            "Writes the current run to local storage.",
            "Use this if you want to keep your current progress.",
          ],
        },
        "reset-run": {
          title: "RESET RUN",
          lines: [
            "Deletes the current save and starts over at wave 1.",
            "This is a full reset, not a resurrection reward.",
          ],
        },
      }[key];
    }

    getInventoryTooltip(index) {
      const weapon = this.state.inventory[index];

      if (!weapon) {
        return {
          title: "EMPTY ARMORY SLOT",
          lines: [
            "Bosses always drop legendary items here.",
            "Items can boost damage, gold, and attack speed.",
          ],
        };
      }

      const sellValue = this.getItemSellValue(weapon);
      return {
        title: `${weapon.tier.title} ${weapon.name}`,
        lines: [
          `DMG +${this.formatNumber(weapon.damageBonus)}  GOLD +${Math.round((weapon.goldMultiplier - 1) * 100)}%`,
          `SPEED +${Math.round((weapon.speedMultiplier - 1) * 100)}%  SCORE ${this.formatNumber(this.getItemScore(weapon))}`,
          this.state.equippedWeapon?.id === weapon.id ? "CURRENTLY EQUIPPED" : "CLICK TO EQUIP",
          `DRAG TO SELL FOR $${this.formatNumber(sellValue)}`,
        ],
      };
    }

    createUnitShopSpec(key, y, description) {
      const config = this.unitConfigs[key];

      return {
        key,
        x: 20,
        y,
        width: 430,
        height: 96,
        icon: config.frame,
        tint: config.tint,
        title: config.name,
        description,
        cost: () => this.getUnitCost(key),
        canBuy: () => this.state.gold >= this.getUnitCost(key),
        onBuy: () => this.buyUnitByKey(key, { commitUi: false }),
      };
    }

    buyUnitByKey(key, options = {}) {
      const { commitUi = true } = options;

      if (!this.unitConfigs[key]) {
        return false;
      }

      const cost = this.getUnitCost(key);

      if (this.state.gold < cost) {
        return false;
      }

      this.state.gold -= cost;
      this.state[key] += 1;
      this.syncUnitHealthForAddedUnits(key, 1);
      this.refreshArmy();

      if (commitUi) {
        this.saveGame();
        this.refreshUi(true);
      }

      return true;
    }

    buyUpgradeByKey(key, options = {}) {
      const { commitUi = true } = options;
      const upgradeMap = {
        weapon: { cost: () => this.getWeaponCost(), levelField: "weaponLevel" },
        drum: { cost: () => this.getDrumCost(), levelField: "drumLevel" },
        contract: { cost: () => this.getContractCost(), levelField: "contractLevel" },
        banner: { cost: () => this.getBannerCost(), levelField: "bannerLevel" },
        health: { cost: () => this.getHealthCost(), levelField: "healthLevel" },
        shield: { cost: () => this.getShieldCost(), levelField: "shieldLevel" },
      };

      const config = upgradeMap[key];

      if (!config) {
        return false;
      }

      const cost = config.cost();

      if (this.state.gold < cost) {
        return false;
      }

      this.state.gold -= cost;
      this.state[config.levelField] += 1;

      if (key === "health") {
        this.initializeUnitHealthPools();
      }

      if (commitUi) {
        this.saveGame();
        this.refreshUi(true);
      }

      return true;
    }

    buyAscensionByKey(key, options = {}) {
      const { commitUi = true } = options;
      const ascensionMap = {
        ascensionGold: { cost: () => this.getAscensionGoldCost(), levelField: "ascensionGoldLevel" },
        ascensionRegen: { cost: () => this.getAscensionRegenCost(), levelField: "ascensionRegenLevel" },
        ascensionSpeed: { cost: () => this.getAscensionSpeedCost(), levelField: "ascensionSpeedLevel" },
      };

      const config = ascensionMap[key];

      if (!config) {
        return false;
      }

      const cost = config.cost();

      if ((this.state.essence ?? 0) < cost) {
        return false;
      }

      this.state.essence -= cost;
      this.state[config.levelField] += 1;

      if (commitUi) {
        this.saveGame();
        this.refreshUi(true);
      }

      return true;
    }

    createUpgradeShopSpec({ key, y, icon, tint, title, description, cost, levelField }) {
      return {
        key,
        x: 20,
        y,
        width: 430,
        height: 96,
        icon,
        tint,
        title,
        description,
        cost,
        canBuy: () => this.state.gold >= cost(),
        onBuy: () => this.buyUpgradeByKey(key, { commitUi: false }),
      };
    }

    createShopSpecs() {
      return [
        this.createUnitShopSpec("militia", 30, "FRONT CORE"),
        this.createUnitShopSpec("archer", 142, "RANGED VOLLEY"),
        this.createUnitShopSpec("knight", 254, "ELITE WALL"),
        this.createUnitShopSpec("rogue", 366, "FAST BURST"),
        this.createUnitShopSpec("mage", 478, "ARCANE BLAST"),
        this.createUnitShopSpec("priest", 590, "CLERIC HEAL"),
        this.createUnitShopSpec("berserker", 702, "RAGE CLEAVE"),
        this.createUnitShopSpec("necromancer", 814, "RAISE DEAD"),
        this.createUnitShopSpec("paladin", 926, "VOW STRIKE"),
        this.createUpgradeShopSpec({
          key: "blade",
          y: 1120,
          icon: this.uiFrames.sword,
          tint: 0x93c5fd,
          title: "FORGE",
          description: "ALL DMG UP",
          cost: () => this.getWeaponCost(),
          levelField: "weaponLevel",
        }),
        this.createUpgradeShopSpec({
          key: "drum",
          y: 1232,
          icon: this.uiFrames.drum,
          tint: 0xfca5a5,
          title: "WAR DRUM",
          description: "ATK SPEED",
          cost: () => this.getDrumCost(),
          levelField: "drumLevel",
        }),
        this.createUpgradeShopSpec({
          key: "contract",
          y: 1344,
          icon: this.uiFrames.coin,
          tint: 0xfcd34d,
          title: "BOUNTY",
          description: "MORE GOLD",
          cost: () => this.getContractCost(),
          levelField: "contractLevel",
        }),
        this.createUpgradeShopSpec({
          key: "banner",
          y: 1456,
          icon: this.uiFrames.banner,
          tint: 0x86efac,
          title: "BANNER",
          description: "FRONT BONUS",
          cost: () => this.getBannerCost(),
          levelField: "bannerLevel",
        }),
        this.createUpgradeShopSpec({
          key: "health",
          y: 1568,
          icon: this.uiFrames.recruit,
          tint: 0x7dd3fc,
          title: "FORTIFY",
          description: "UNIT HP UP",
          cost: () => this.getHealthCost(),
          levelField: "healthLevel",
        }),
        this.createUpgradeShopSpec({
          key: "shield",
          y: 1680,
          icon: this.uiFrames.cardAlt,
          tint: 0x93c5fd,
          title: "SHIELD",
          description: "DMG REDUCTION",
          cost: () => this.getShieldCost(),
          levelField: "shieldLevel",
        }),
        {
          key: "resurrection",
          x: 20,
          y: 1828,
          width: 430,
          height: 108,
          icon: frame(40, 1),
          tint: 0xfbbf24,
          title: "RESURRECTION",
          description: "RESET RUN FOR PERM DMG",
          cost: () => this.getResurrectionGain(),
          canBuy: () => this.getResurrectionGain() > 0,
          onBuy: () => this.doResurrection(),
        },
        {
          key: "ascensionGold",
          x: 20,
          y: 1952,
          width: 430,
          height: 96,
          icon: this.uiFrames.coin,
          tint: 0xfacc15,
          title: "HOARD",
          description: "PERM GOLD",
          cost: () => this.getAscensionGoldCost(),
          canBuy: () => (this.state.essence ?? 0) >= this.getAscensionGoldCost(),
          onBuy: () => this.buyAscensionByKey("ascensionGold", { commitUi: false }),
        },
        {
          key: "ascensionRegen",
          x: 20,
          y: 2064,
          width: 430,
          height: 96,
          icon: this.uiFrames.recruit,
          tint: 0x86efac,
          title: "RENEWAL",
          description: "HP REGEN",
          cost: () => this.getAscensionRegenCost(),
          canBuy: () => (this.state.essence ?? 0) >= this.getAscensionRegenCost(),
          onBuy: () => this.buyAscensionByKey("ascensionRegen", { commitUi: false }),
        },
        {
          key: "ascensionSpeed",
          x: 20,
          y: 2176,
          width: 430,
          height: 96,
          icon: this.uiFrames.drum,
          tint: 0xc084fc,
          title: "HASTE",
          description: "ATK SPEED",
          cost: () => this.getAscensionSpeedCost(),
          canBuy: () => (this.state.essence ?? 0) >= this.getAscensionSpeedCost(),
          onBuy: () => this.buyAscensionByKey("ascensionSpeed", { commitUi: false }),
        },
      ];
    }

    createShop() {
      this.shopRoot = this.add.container(1250, 34);
      this.shopRoot.add(this.add.rectangle(0, 0, 470, 886, 0x020202, 0.97).setOrigin(0).setStrokeStyle(2, 0x374151, 0.7));
      this.shopHeader = this.add.container(1250, 34);
      this.shopHeader.setDepth(80);
      this.shopHeader.add(this.add.rectangle(20, 16, 430, 144, 0x020202, 0.995).setOrigin(0).setStrokeStyle(2, 0x374151, 0.78));
      this.shopHeader.add(this.add.rectangle(20, 162, 430, 2, 0x1f2937, 1).setOrigin(0));

      const title = new SpriteText(this, 24, 20, "WAR CAMP", {
        scale: 2,
        tint: 0xf8fafc,
      });
      this.shopHeader.add(title);
      this.shopHeader.add(this.add.image(368, 18, "sheet", this.uiFrames.card).setOrigin(0).setScale(2.6).setTint(0x111827).setAlpha(0.7));
      this.shopHeader.add(this.add.image(380, 28, "sheet", this.uiFrames.arrow).setOrigin(0).setScale(2).setTint(0x93c5fd).setAlpha(0.8));

      const subtitle = new SpriteText(this, 24, 62, "BUILD YOUR IDLE ARMY", {
        scale: 1,
        tint: 0x94a3b8,
      });
      this.shopHeader.add(subtitle);

      this.saveStatusLabel = new SpriteText(this, 24, 134, "SAVE READY", {
        scale: 1,
        tint: 0x86efac,
      });
      this.shopHeader.add(this.saveStatusLabel);

      const actionSpecs = [
        {
          key: "config-run",
          x: 196,
          y: 88,
          width: 74,
          icon: this.uiFrames.settings,
          tint: 0x93c5fd,
          onClick: () => this.openSettingsModal(),
        },
        {
          key: "save-run",
          x: 282,
          y: 88,
          width: 74,
          icon: this.uiFrames.save,
          tint: 0x86efac,
          onClick: () => {
            this.saveGame();
            this.saveStatusLabel.setText("SAVE DONE");
            this.time.delayedCall(1500, () => this.saveStatusLabel.setText("SAVE READY"));
          },
        },
        {
          key: "reset-run",
          x: 368,
          y: 88,
          width: 74,
          icon: this.uiFrames.reset,
          tint: 0xf87171,
          onClick: () => this.resetGame(),
        },
      ];

      actionSpecs.forEach((spec) => {
        const button = this.add.container(spec.x, spec.y);
        const bg = this.add.rectangle(0, 0, spec.width, 42, 0x090909, 1).setOrigin(0).setStrokeStyle(2, 0x374151, 0.75);
        const icon = this.add.image(21, 11, "sheet", spec.icon).setOrigin(0).setScale(1.3).setTint(spec.tint);
        const hit = this.add.zone(0, 0, spec.width, 42).setOrigin(0).setInteractive(new Phaser.Geom.Rectangle(0, 0, spec.width, 42), Phaser.Geom.Rectangle.Contains);
        button.add([bg, icon, hit]);
        button.setSize(spec.width, 42);
        hit.on("pointerdown", () => {
          this.playUiClickSound();
          spec.onClick();
        });
        hit.on("pointerover", () => bg.setFillStyle(0x111111, 1));
        hit.on("pointerout", () => bg.setFillStyle(0x090909, 1));
        this.attachTooltip(hit, () => this.getActionTooltip(spec.key));
        this.shopHeader.add(button);
      });

      this.shopViewportTop = 182;
      this.shopViewportHeight = 678;
      this.shopContentHeight = 3120;
      this.shopContent = this.add.container(0, this.shopViewportTop);
      this.shopRoot.add(this.shopContent);

      const maskGraphics = this.make.graphics({ x: 0, y: 0, add: false });
      maskGraphics.fillRect(1250 + 20, 34 + this.shopViewportTop, 430, this.shopViewportHeight);
      this.shopContent.setMask(maskGraphics.createGeometryMask());

      this.shopContent.add(new SpriteText(this, 24, 0, "UNITS", {
        scale: 1,
        tint: 0xe5e7eb,
      }));

      this.shopContent.add(new SpriteText(this, 24, 1088, "UPGRADES", {
        scale: 1,
        tint: 0xe5e7eb,
      }));

      this.shopContent.add(new SpriteText(this, 24, 1796, "ASCENSION", {
        scale: 1,
        tint: 0xe5e7eb,
      }));

      const buttonSpecs = this.createShopSpecs();

      buttonSpecs.forEach((spec) => {
        const button = this.createShopButton(spec);
        this.shopButtons.push(button);
      });

      this.createInventoryPanel();

      this.input.on("wheel", (pointer, _objects, _dx, dy) => {
        if (
          pointer.worldX >= 1230 &&
          pointer.worldX <= 1700 &&
          pointer.worldY >= 34 + this.shopViewportTop &&
          pointer.worldY <= 34 + this.shopViewportTop + this.shopViewportHeight
        ) {
          this.setShopScroll(this.shopScroll + dy * 0.35);
        }
      });
    }

    setShopScroll(nextScroll) {
      const maxScroll = Math.max(0, this.shopContentHeight - this.shopViewportHeight);
      this.shopScroll = Phaser.Math.Clamp(nextScroll, 0, maxScroll);
      this.shopContent.y = this.shopViewportTop - this.shopScroll;
    }

    createShopButton(spec) {
      const button = this.add.container(spec.x, spec.y);
      const width = spec.width ?? 370;
      const height = spec.height ?? 118;
      const compact = width <= 190;
      const bg = this.add.rectangle(0, 0, width, height, 0x090909, 1).setOrigin(0).setStrokeStyle(2, 0x374151, 0.8);
      const strip = this.add.rectangle(0, 0, 12, height, spec.tint, 1).setOrigin(0).setAlpha(0.95);
      const iconFrame = this.add
        .image(compact ? 18 : 28, compact ? 16 : 22, "sheet", spec.icon)
        .setOrigin(0)
        .setScale(compact ? 1.8 : 2.2)
        .setTint(spec.tint);
      const title = new SpriteText(this, compact ? 62 : 84, compact ? 10 : 14, spec.title, {
        scale: 1,
        tint: 0xf8fafc,
      });
      const description = new SpriteText(this, compact ? 62 : 84, compact ? 28 : 44, spec.description, {
        scale: 1,
        tint: 0x94a3b8,
      });
      const level = new SpriteText(this, compact ? 62 : 84, compact ? 52 : 76, "", {
        scale: 1,
        tint: 0xcbd5e1,
      });
      const price = new SpriteText(this, compact ? 122 : 300, compact ? 52 : 76, "", {
        scale: 1,
        tint: 0xfacc15,
      });
      const hit = this.add.zone(0, 0, width, height).setOrigin(0).setInteractive(new Phaser.Geom.Rectangle(0, 0, width, height), Phaser.Geom.Rectangle.Contains);

      button.add([bg, strip, iconFrame, title, description, level, price, hit]);
      button.setSize(width, height);

      hit.on("pointerover", () => {
        if (button.canBuy()) {
          bg.setFillStyle(0x111111, 1);
        }
      });

      hit.on("pointerout", () => {
        this.syncButtonState(button);
      });

      hit.on("pointerdown", () => {
        if (!button.canBuy()) {
          return;
        }

        this.playUiClickSound();
        spec.onBuy();
        this.flashButton(button, spec.tint);
        this.saveGame();
        this.refreshUi(true);
      });

      button.canBuy = spec.canBuy;
      button.cost = spec.cost;
      button.levelText = level;
      button.priceText = price;
      button.descriptionText = description;
      button.bg = bg;
      button.spec = spec;
      button.strip = strip;
      button.hit = hit;
      button.widthValue = width;
      button.heightValue = height;
      button.compact = compact;
      this.attachTooltip(hit, () => this.getShopTooltip(spec));
      this.shopContent.add(button);

      return button;
    }

    createInventoryPanel() {
      this.inventoryPanel = this.add.container(20, 2340);
      const panelBg = this.add.rectangle(0, 0, 430, 418, 0x090909, 1).setOrigin(0).setStrokeStyle(2, 0x374151, 0.8);
      const title = new SpriteText(this, 16, 10, "ARMORY", {
        scale: 1,
        tint: 0xf8fafc,
      });
      const hint = new SpriteText(this, 16, 28, "CLICK TO EQUIP OR DRAG TO SELL", {
        scale: 1,
        tint: 0x94a3b8,
      });
      this.armoryStatusLabel = new SpriteText(this, 16, 52, "EQUIPPED NONE", {
        scale: 1,
        tint: 0xfbbf24,
      });
      this.sellDropLabel = new SpriteText(this, 16, 52, "DROP HERE TO SELL", {
        scale: 1,
        tint: 0xfca5a5,
      });
      this.sellDropLabel.y = 76;
      this.sellZone = this.add.rectangle(16, 98, 398, 42, 0x150909, 1).setOrigin(0).setStrokeStyle(2, 0xf87171, 0.8);
      this.sellZoneIcon = this.add.image(28, 108, "sheet", frame(44, 11)).setOrigin(0).setScale(1.25).setTint(0xf87171);
      this.sellZoneText = new SpriteText(this, 56, 110, "SELL", {
        scale: 1,
        tint: 0xf87171,
      });
      this.sellZoneHit = this.add.zone(16, 98, 398, 42).setOrigin(0).setInteractive(new Phaser.Geom.Rectangle(0, 0, 398, 42), Phaser.Geom.Rectangle.Contains);

      this.inventorySlots = [];
      this.inventoryPanel.add([panelBg, title, hint, this.armoryStatusLabel, this.sellZone, this.sellZoneIcon, this.sellZoneText, this.sellDropLabel, this.sellZoneHit]);
      this.attachTooltip(this.sellZoneHit, () => ({
        title: "SELL ZONE",
        lines: [
          "Drag a weapon here to convert it into gold.",
          "Selling removes it from the armory.",
        ],
      }));

      for (let index = 0; index < INVENTORY_SIZE; index += 1) {
        const x = 14;
        const y = 154 + index * 42;
        const slot = this.add.container(x, y);
        const bg = this.add.rectangle(0, 0, 402, 36, 0x050505, 1).setOrigin(0).setStrokeStyle(2, 0x1f2937, 0.8);
        const icon = this.add.image(8, 9, "sheet", this.uiFrames.blade).setOrigin(0).setScale(1.25).setTint(0x64748b);
        const label = new SpriteText(this, 34, 6, "EMPTY", {
          scale: 1,
          tint: 0x64748b,
        });
        const hit = this.add.zone(0, 0, 402, 36).setOrigin(0).setInteractive(new Phaser.Geom.Rectangle(0, 0, 402, 36), Phaser.Geom.Rectangle.Contains);

        slot.add([bg, icon, label, hit]);
        slot.setSize(402, 40);
        hit.on("pointerup", () => {
          if (!this.armoryDrag) {
            this.playUiClickSound();
            this.equipWeaponFromSlot(index);
          }
        });
        hit.on("pointerover", () => bg.setFillStyle(0x111111, 1));
        hit.on("pointerout", () => this.refreshInventoryUi());
        hit.on("pointerdown", (pointer) => this.beginArmoryDrag(index, slot, pointer));
        this.attachTooltip(hit, () => this.getInventoryTooltip(index));

        slot.bg = bg;
        slot.icon = icon;
        slot.label = label;
        slot.homeX = x;
        slot.homeY = y;
        this.inventorySlots.push(slot);
        this.inventoryPanel.add(slot);
      }

      this.shopContent.add(this.inventoryPanel);
    }

    createLootModal() {
      this.lootModal = this.add.container(0, 0);
      this.lootModal.setDepth(1000);
      this.lootModal.setVisible(false);

      const shade = this.add.rectangle(28, 700, 520, 180, 0x000000, 0.05).setOrigin(0);
      const panel = this.add.rectangle(28, 700, 520, 180, 0x020202, 0.98).setOrigin(0).setStrokeStyle(2, 0x475569, 0.8);
      const title = new SpriteText(this, 60, 722, "LOOT DROP", {
        scale: 2,
        tint: 0xfbbf24,
      });
      this.lootNameText = new SpriteText(this, 112, 770, "", {
        scale: 1,
        tint: 0xf8fafc,
      });
      this.lootStatText = new SpriteText(this, 112, 808, "", {
        scale: 1,
        tint: 0x93c5fd,
      });
      this.lootChestHint = new SpriteText(this, 112, 846, "AUTO STORED IN ARMORY", {
        scale: 1,
        tint: 0x94a3b8,
      });
      this.lootIcon = this.add.image(56, 770, "sheet", this.uiFrames.blade).setOrigin(0).setScale(2.2).setTint(0xfbbf24);

      this.lootModal.add([shade, panel, title, this.lootNameText, this.lootStatText, this.lootChestHint, this.lootIcon]);
    }

    createSettingsModal() {
      this.settingsModal = this.add.container(0, 0);
      this.settingsModal.setDepth(1100);
      this.settingsModal.setVisible(false);

      const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.72).setOrigin(0).setInteractive();
      const panel = this.add.rectangle(470, 198, 700, 380, 0x020202, 0.985).setOrigin(0).setStrokeStyle(2, 0x475569, 0.88);
      const title = new SpriteText(this, 534, 236, "CONFIG", {
        scale: 2,
        tint: 0xf8fafc,
      });
      const hint = new SpriteText(this, 534, 280, "AUDIO AND SAVE OPTIONS", {
        scale: 1,
        tint: 0x94a3b8,
      });

      const sfxLabel = new SpriteText(this, 534, 336, "SOUND", {
        scale: 1,
        tint: 0xe5e7eb,
      });
      this.sfxValueLabel = new SpriteText(this, 800, 336, "", {
        scale: 1,
        tint: 0x93c5fd,
      });

      const musicLabel = new SpriteText(this, 534, 394, "MUSIC", {
        scale: 1,
        tint: 0xe5e7eb,
      });
      this.musicValueLabel = new SpriteText(this, 800, 394, "", {
        scale: 1,
        tint: 0xc084fc,
      });

      const buttons = [
        this.createConfigButton(680, 324, 48, "-", 0xf8fafc, () => this.adjustSoundVolume(-0.1), "LOWER SOUND"),
        this.createConfigButton(968, 324, 48, "+", 0xf8fafc, () => this.adjustSoundVolume(0.1), "RAISE SOUND"),
        this.createConfigButton(680, 382, 48, "-", 0xf8fafc, () => this.adjustMusicVolume(-0.1), "LOWER MUSIC"),
        this.createConfigButton(968, 382, 48, "+", 0xf8fafc, () => this.adjustMusicVolume(0.1), "RAISE MUSIC"),
        this.createConfigButton(534, 474, 222, "ERASE SAVE", 0xf87171, () => this.eraseSaveAndRestart(), "ERASE SAVE"),
        this.createConfigButton(824, 474, 168, "CLOSE", 0x93c5fd, () => this.closeSettingsModal(), "CLOSE"),
      ];

      this.settingsModal.add([shade, panel, title, hint, sfxLabel, this.sfxValueLabel, musicLabel, this.musicValueLabel, ...buttons]);
      this.refreshSettingsUi();
    }

    createConfigButton(x, y, width, labelText, tint, onClick, tooltipTitle) {
      const button = this.add.container(x, y);
      const bg = this.add.rectangle(0, 0, width, 44, 0x090909, 1).setOrigin(0).setStrokeStyle(2, tint, 0.82);
      const label = new SpriteText(this, 12, 12, labelText, {
        scale: 1,
        tint,
      });
      this.fitText(label, labelText, width - 24);
      const hit = this.add.zone(0, 0, width, 44).setOrigin(0).setInteractive(new Phaser.Geom.Rectangle(0, 0, width, 44), Phaser.Geom.Rectangle.Contains);
      button.add([bg, label, hit]);
      button.setSize(width, 44);
      hit.on("pointerover", () => bg.setFillStyle(0x121212, 1));
      hit.on("pointerout", () => bg.setFillStyle(0x090909, 1));
      hit.on("pointerdown", () => {
        this.playUiClickSound();
        onClick();
      });
      this.attachTooltip(hit, () => ({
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

    openSettingsModal() {
      this.settingsModalOpen = true;
      this.settingsModal.setVisible(true);
      this.refreshSettingsUi();
      this.hideTooltip();
    }

    closeSettingsModal() {
      this.settingsModalOpen = false;
      this.settingsModal.setVisible(false);
      this.hideTooltip();
    }

    adjustSoundVolume(delta) {
      this.state.soundVolume = Phaser.Math.Clamp(Math.round((this.state.soundVolume + delta) * 10) / 10, 0, 1);
      this.refreshSettingsUi();
      this.saveGame();
    }

    adjustMusicVolume(delta) {
      this.state.musicVolume = Phaser.Math.Clamp(Math.round((this.state.musicVolume + delta) * 10) / 10, 0, 1);
      this.refreshMusicVolume();
      this.refreshSettingsUi();
      this.saveGame();
    }

    refreshSettingsUi() {
      if (!this.sfxValueLabel || !this.musicValueLabel) {
        return;
      }

      this.fitText(this.sfxValueLabel, `${Math.round(this.state.soundVolume * 100)}%`, 120);
      this.fitText(this.musicValueLabel, `${Math.round(this.state.musicVolume * 100)}%`, 120);
    }

    eraseSaveAndRestart() {
      const soundVolume = this.state.soundVolume;
      const musicVolume = this.state.musicVolume;
      localStorage.removeItem(SAVE_KEY);
      this.resetRunState({
        soundVolume,
        musicVolume,
      });
      this.closeSettingsModal();
      this.saveStatusLabel.setText("SAVE ERASED");
      this.saveStatusLabel.setTintColor(0xf87171);
      this.time.delayedCall(1500, () => {
        this.saveStatusLabel.setText("SAVE READY");
        this.saveStatusLabel.setTintColor(0x86efac);
      });
      this.saveGame();
    }

    initializeUnitHealthPools() {
      this.state.unitHealth ??= {};

      this.getUnitKeys().forEach((key) => {
        const count = this.state[key] ?? 0;
        const maxHealth = this.getUnitMaxHealth(key);
        const current = this.state.unitHealth[key];
        const normalizePool = (totalHealth) => {
          const pool = [];
          let remaining = Phaser.Math.Clamp(Number(totalHealth) || 0, 0, count * maxHealth);

          for (let index = 0; index < count; index += 1) {
            const value = Math.min(maxHealth, remaining);
            pool.push(value > 0 ? value : maxHealth);
            remaining -= value;
          }

          return pool.length ? pool : Array.from({ length: count }, () => maxHealth);
        };

        if (Array.isArray(current)) {
          const nextPool = current
            .slice(0, count)
            .map((value) => Phaser.Math.Clamp(Number(value) || 0, 0, maxHealth));

          while (nextPool.length < count) {
            nextPool.push(maxHealth);
          }

          this.state.unitHealth[key] = nextPool;
          return;
        }

        if (typeof current === "number" && !Number.isNaN(current)) {
          this.state.unitHealth[key] = normalizePool(current);
          return;
        }

        this.state.unitHealth[key] = Array.from({ length: count }, () => maxHealth);
      });
    }

    getUnitHealthPool(key) {
      const pool = this.state.unitHealth?.[key];
      return Array.isArray(pool) ? pool : [];
    }

    getUnitMaxHealth(key) {
      return getUnitMaxHealth(this.state, key, this.unitConfigs);
    }

    getArmyCurrentHealth() {
      return this.getUnitKeys().reduce((sum, key) => sum + this.getUnitHealthPool(key).reduce((hp, value) => hp + value, 0), 0);
    }

    getArmyMaxHealth() {
      return this.getUnitKeys().reduce((sum, key) => sum + (this.state[key] ?? 0) * this.getUnitMaxHealth(key), 0);
    }

    syncUnitHealthForAddedUnits(key, addedCount = 1) {
      const pool = this.getUnitHealthPool(key);
      const maxHealth = this.getUnitMaxHealth(key);

      for (let index = 0; index < addedCount; index += 1) {
        pool.push(maxHealth);
      }

      this.state.unitHealth[key] = pool;
    }

    applyHealing(amount) {
      if (amount <= 0) {
        return { healed: 0, targets: [] };
      }

      let remaining = amount;
      let healed = 0;
      const healedTargets = [];
      const targets = [];

      this.getUnitKeys().forEach((key) => {
        const maxHealth = this.getUnitMaxHealth(key);
        this.getUnitHealthPool(key).forEach((value, index) => {
          const missing = maxHealth - value;

          if (missing > 0) {
            targets.push({ key, index, missing });
          }
        });
      });

      targets.sort((left, right) => right.missing - left.missing);

      targets.forEach(({ key, index }) => {
        if (remaining <= 0) {
          return;
        }

        const maxHealth = this.getUnitMaxHealth(key);
        const pool = this.getUnitHealthPool(key);
        const current = pool[index] ?? 0;
        const missing = Math.max(0, maxHealth - current);

        if (missing <= 0) {
          return;
        }

        const applied = Math.min(missing, remaining);
        pool[index] = current + applied;
        this.state.unitHealth[key] = pool;
        remaining -= applied;
        healed += applied;
        healedTargets.push({ key, amount: applied, index });
      });

      return { healed, targets: healedTargets };
    }

    applyPassiveRegeneration(dt, options = {}) {
      const { silent = false } = options;
      const regenPerSecond = this.getPermanentRegenPerSecond();

      if (regenPerSecond <= 0 || dt <= 0 || this.getArmyTotal() <= 0) {
        return;
      }

      this.passiveRegenBuffer += regenPerSecond * dt;
      const healAmount = Math.floor(this.passiveRegenBuffer);

      if (healAmount <= 0) {
        return;
      }

      this.passiveRegenBuffer -= healAmount;
      const result = this.applyHealing(healAmount);

      if (!silent && result.healed > 0) {
        this.spawnBattleNotice(0, 0, `REGEN +${this.formatNumber(result.healed)}`, 0x86efac);
      }
    }

    spawnBattleNotice(offsetX, offsetY, text, tint) {
      this.spawnFloatingText(this.battleCenterX - 78 + offsetX, this.battleCenterY - 188 + offsetY, text, tint);
    }

    applyEnemyAttack(damage, options = {}) {
      const { silent = false } = options;

      if (damage <= 0 || this.getArmyTotal() <= 0) {
        return;
      }

      const livingKeys = this.getUnitKeys().filter((key) => this.getUnitHealthPool(key).length > 0);

      if (!livingKeys.length) {
        return;
      }

      const targetKey = Phaser.Utils.Array.GetRandom(livingKeys);
      const targetPool = this.getUnitHealthPool(targetKey);
      const targetIndex = Phaser.Math.Between(0, targetPool.length - 1);
      const currentHealth = targetPool[targetIndex] ?? this.getUnitMaxHealth(targetKey);
      const reducedDamage = Math.max(1, Math.floor(damage * (1 - getDamageReduction(this.state))));
      const nextHealth = Math.max(0, currentHealth - reducedDamage);
      const hadNecromancer = (this.state.necromancer ?? 0) > 0;
      const targetSlot = this.soldierSlotsByKey[targetKey];
      let deaths = 0;

      if (nextHealth <= 0) {
        targetPool.splice(targetIndex, 1);
        this.state[targetKey] = Math.max(0, (this.state[targetKey] ?? 0) - 1);
        deaths = 1;
      } else {
        targetPool[targetIndex] = nextHealth;
      }

      this.state.unitHealth[targetKey] = targetPool;

      if (!silent && targetSlot) {
        const strike = this.add
          .image(this.battleCenterX, this.battleCenterY + 10, "sheet", this.uiFrames.arrow)
          .setScale(2.2)
          .setTint(0xf87171)
          .setAngle(Phaser.Math.Between(-12, 12));
        this.soldierZone.add(strike);

        this.tweens.add({
          targets: strike,
          x: targetSlot.x + 42,
          y: targetSlot.y + 22,
          alpha: 0,
          scale: 1.1,
          duration: 220,
          ease: "Cubic.easeOut",
          onComplete: () => strike.destroy(),
        });
      }

      if (deaths > 0) {
        if (hadNecromancer && targetKey !== "skeleton") {
          this.state.skeleton += deaths;
          this.syncUnitHealthForAddedUnits("skeleton", deaths);
        } else {
          this.state.fallenUnits += deaths;
        }
        this.state.deathBountyBonus += deaths;
        this.refreshArmy();

        if (!silent) {
          this.spawnBattleNotice(-44, -24, `${deaths} ${this.unitConfigs[targetKey].name} LOST`, 0xf87171);
          this.spawnBattleNotice(-18, 10, `BOUNTY +${deaths}`, 0xfbbf24);
          if (hadNecromancer && targetKey !== "skeleton") {
            const necromancerSlot = this.soldierSlotsByKey.necromancer;
            const skeletonSlot = this.soldierSlotsByKey.skeleton;

            if (necromancerSlot && skeletonSlot) {
              this.spawnUnitEffect(
                this.getUnitAttackFrame("necromancer"),
                necromancerSlot.x + 44,
                necromancerSlot.y + 28,
                0xa78bfa,
                1.3,
                {
                  x: skeletonSlot.x + 42,
                  y: skeletonSlot.y + 26,
                  scale: 1.72,
                }
              );
            }
            this.spawnBattleNotice(26, 42, "RAISED 1 SKELETON", 0xe5e7eb);
          }
        }
      } else if (!silent) {
        this.spawnFloatingText(targetSlot ? targetSlot.x + 20 : 258, targetSlot ? targetSlot.y - 4 : 208, `-${this.formatNumber(reducedDamage)}`, 0xfca5a5);
      }
    }

    performPriestHeal(options = {}) {
      const { silent = false } = options;
      const count = this.state.priest ?? 0;

      if (count <= 0) {
        return;
      }

      const healResult = this.applyHealing(getPriestHealAmount(this.state, count));

      if (healResult.healed > 0 && !silent) {
        this.spawnBattleNotice(0, -40, `HEAL +${this.formatNumber(healResult.healed)}`, 0xfef08a);
        const clericSlot = this.soldierSlotsByKey.priest;

        healResult.targets.forEach(({ key, amount }) => {
          const targetSlot = this.soldierSlotsByKey[key];

          if (!clericSlot || !targetSlot) {
            return;
          }

          this.spawnUnitEffect(
            this.getUnitAttackFrame("priest"),
            clericSlot.x + 44,
            clericSlot.y + 28,
            0xfef08a,
            1.2,
            {
              x: targetSlot.x + 42,
              y: targetSlot.y + 24,
              scale: 1.55,
            }
          );
          this.spawnFloatingText(targetSlot.x + 26, targetSlot.y + 8, `+${this.formatNumber(amount)}`, 0xfef08a);
        });

        this.playChipTone({
          frequency: 480,
          endFrequency: 620,
          duration: 0.08,
          volume: 0.03,
          type: "triangle",
        });
      }
    }

    performNecromancerRaise(options = {}) {
      const { silent = false } = options;
      const count = this.state.necromancer ?? 0;
      const raised = getNecromancerRaiseCount(this.state, count);

      if (raised <= 0) {
        return;
      }

      this.state.fallenUnits -= raised;
      this.state.skeleton += raised;
      this.syncUnitHealthForAddedUnits("skeleton", raised);
      this.refreshArmy();

      if (!silent) {
        const necromancerSlot = this.soldierSlotsByKey.necromancer;
        const skeletonSlot = this.soldierSlotsByKey.skeleton;

        if (necromancerSlot && skeletonSlot) {
          this.spawnUnitEffect(
            this.getUnitAttackFrame("necromancer"),
            necromancerSlot.x + 44,
            necromancerSlot.y + 28,
            0xa78bfa,
            1.3,
            {
              x: skeletonSlot.x + 42,
              y: skeletonSlot.y + 26,
              scale: 1.72,
            }
          );
        }

        this.spawnBattleNotice(24, 42, `RAISE ${raised} SKELETON`, 0xe5e7eb);
      }
    }

    refreshArmy() {
      this.soldierZone.removeAll(true);
      this.soldierSprites = [];
      this.soldierSlotsByKey = {};
      this.resetUnitAttackTimers();

      const unitOrder = this.getUnitKeys();
      const total = this.getArmyTotal();

      const radiusX = 404;
      const radiusY = 282;

      unitOrder.forEach((unitKey, index) => {
        const config = this.unitConfigs[unitKey];
        const count = this.state[unitKey] ?? 0;
        const angle = (-Math.PI * 0.9) + (index / Math.max(1, unitOrder.length - 1)) * Math.PI * 1.8;
        const slot = this.add.container(
          this.battleCenterX + Math.cos(angle) * radiusX - 72,
          this.battleCenterY + Math.sin(angle) * radiusY - 38
        );
        const icon = this.add.image(0, 0, "sheet", config.frame).setOrigin(0, 0).setScale(3.2).setTint(config.tint).setAlpha(count > 0 ? 1 : 0.35);
        const name = new SpriteText(this, 56, 4, config.name, {
          scale: 0.9,
          tint: count > 0 ? 0xf8fafc : 0x64748b,
        });
        const number = new SpriteText(this, 56, 34, `${count}`, {
          scale: 2,
          tint: count > 0 ? config.tint : 0x64748b,
        });
        const hit = this.add.zone(0, 0, 170, 76).setOrigin(0).setInteractive(new Phaser.Geom.Rectangle(0, 0, 170, 76), Phaser.Geom.Rectangle.Contains);
        const bars = this.add.container(16, 92);
        const pool = this.getUnitHealthPool(unitKey);
        const maxHealth = this.getUnitMaxHealth(unitKey);
        const totalHealth = pool.reduce((sum, value) => sum + value, 0);
        const totalMaxHealth = Math.max(1, pool.length * maxHealth);
        const ratio = Phaser.Math.Clamp(totalHealth / totalMaxHealth, 0, 1);
        const barWidth = 122;
        const barHeight = 6;
        this.fitText(name, config.name, 92);

        bars.add(this.add.rectangle(0, 0, barWidth, barHeight, 0x1f2937, 1).setOrigin(0));
        bars.add(this.add.rectangle(0, 0, Math.max(1, Math.floor(barWidth * ratio)), barHeight, config.tint, 1).setOrigin(0));

        if (pool.length > 1) {
          for (let tick = 1; tick < pool.length; tick += 1) {
            const x = Math.floor((tick / pool.length) * barWidth);
            bars.add(this.add.rectangle(x, 0, 1, barHeight, 0x0f172a, 0.9).setOrigin(0));
          }
        }

        if (!pool.length) {
          bars.add(this.add.rectangle(0, 0, barWidth, barHeight, 0x111827, 1).setOrigin(0));
        }

        slot.add([icon, name, number, bars, hit]);
        slot.unitKey = unitKey;
        slot.icon = icon;
        slot.homeX = slot.x;
        slot.homeY = slot.y;
        slot.hit = hit;
        this.attachTooltip(hit, () => this.getUnitTooltip(unitKey));
        this.soldierZone.add(slot);
        this.soldierSprites.push(slot);
        this.soldierSlotsByKey[unitKey] = slot;
      });

      this.soldierCountLabel.setText(`ARMY ${total}  HP ${this.formatNumber(this.getArmyCurrentHealth())}/${this.formatNumber(this.getArmyMaxHealth())}`);
    }

    playUnitAnimation(slot, unitKey) {
      const baseX = slot.x + 18;
      const baseY = slot.y + 22;
      const attackFrame = this.getUnitAttackFrame(unitKey);
      const shortArc = (tint, scale = 1.5, target = {}) => {
        this.spawnUnitEffect(attackFrame, baseX + 38, baseY + 10, tint, scale, {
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
          this.tweens.add({
            targets: slot.icon,
            x: 8,
            duration: 120,
            yoyo: true,
            ease: "Quad.easeOut",
          });
          shortArc(0xf8fafc, 1.45, { angle: -16, x: baseX + 70, y: baseY + 2, scale: 1.76 });
          break;
        case "rogue":
          this.tweens.add({
            targets: slot.icon,
            alpha: 0.2,
            duration: 90,
            yoyo: true,
          });
          shortArc(0xfca5a5, 1.45, { angle: 18, x: baseX + 72, y: baseY - 10, scale: 1.72 });
          break;
        case "mage":
          shortArc(0xc084fc, 1.5, { x: baseX + 74, y: baseY - 12, scale: 1.82 });
          break;
        case "priest":
          shortArc(0xfef08a, 1.4, { x: baseX + 60, y: baseY - 18, scale: 1.72 });
          break;
        case "berserker":
          this.tweens.add({
            targets: slot.icon,
            x: 12,
            angle: -10,
            scale: 3.55,
            duration: 90,
            yoyo: true,
            ease: "Sine.easeOut",
          });
          shortArc(0xfb7185, 1.32, { angle: -10, x: baseX + 78, y: baseY + 4, scale: 1.62 });
          break;
        case "necromancer":
          shortArc(0xa78bfa, 1.45, { x: baseX + 76, y: baseY - 8, scale: 1.88 });
          break;
        case "skeleton":
          shortArc(0xe5e7eb, 1.2, { x: baseX + 64, y: baseY - 6, scale: 1.42 });
          break;
        case "paladin":
          this.tweens.add({
            targets: slot.icon,
            y: -4,
            duration: 120,
            yoyo: true,
            ease: "Sine.easeOut",
          });
          shortArc(0x7dd3fc, 1.65, { angle: -20, x: baseX + 76, y: baseY - 10, scale: 1.96 });
          break;
        default:
          break;
      }
    }

    spawnUnitEffect(frameId, x, y, tint, scale, target = {}) {
      const effect = this.add.image(x, y, "sheet", frameId).setScale(scale).setTint(tint).setAlpha(0.95);
      this.soldierZone.add(effect);

      this.tweens.add({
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

    getUnitAttackFrame(unitKey) {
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

      return attackFrames[unitKey] ?? this.uiFrames.sword;
    }

    createWeaponReward(isBoss = false) {
      return createItemReward({
        wave: this.state.wave,
        itemTiers: this.itemTiers,
        uiFrames: this.uiFrames,
        isBoss,
      });
    }

    getItemScore(item) {
      return getItemScore(item);
    }

    getItemSellValue(item) {
      return getItemSellValue(item);
    }

    beginArmoryDrag(index, slot, pointer) {
      if (!this.state.inventory[index]) {
        return;
      }

      this.armoryDrag = {
        index,
        slot,
        offsetX: pointer.worldX - (this.shopRoot.x + this.inventoryPanel.x + slot.x),
        offsetY: pointer.worldY - (this.shopRoot.y + this.shopContent.y + this.inventoryPanel.y + slot.y),
      };
      slot.setDepth(50);
      this.sellZone.setFillStyle(0x2a0d0d, 1);
    }

    finishArmoryDrag(pointer) {
      if (!this.armoryDrag) {
        return;
      }

      const { index, slot } = this.armoryDrag;
      const sellBounds = new Phaser.Geom.Rectangle(
        this.shopRoot.x + this.inventoryPanel.x + this.sellZone.x,
        this.shopRoot.y + this.shopContent.y + this.inventoryPanel.y + this.sellZone.y,
        this.sellZone.width,
        this.sellZone.height
      );

      slot.x = slot.homeX;
      slot.y = slot.homeY;
      slot.setDepth(0);
      this.sellZone.setFillStyle(0x150909, 1);

      if (pointer && Phaser.Geom.Rectangle.Contains(sellBounds, pointer.worldX, pointer.worldY)) {
        this.sellWeaponFromSlot(index);
      }

      this.armoryDrag = null;
    }

    storeWeaponReward(weapon) {
      const next = storeItemReward({
        inventory: this.state.inventory,
        equippedWeapon: this.state.equippedWeapon,
        weapon,
        inventorySize: INVENTORY_SIZE,
      });
      this.state.inventory = next.inventory;
      this.state.equippedWeapon = next.equippedWeapon;
    }

    equipWeaponFromSlot(index) {
      const weapon = this.state.inventory[index];

      if (!weapon) {
        return;
      }

      this.state.equippedWeapon = weapon;
      this.saveGame();
      this.refreshUi(true);
      this.spawnFloatingText(1180, 736, `EQUIP ${weapon.name}`, weapon.tint);
    }

    sellWeaponFromSlot(index) {
      const weapon = this.state.inventory[index];

      if (!weapon) {
        return;
      }

      const sellValue = this.getItemSellValue(weapon);
      this.state.gold += sellValue;
      this.state.inventory.splice(index, 1);

      if (this.state.equippedWeapon?.id === weapon.id) {
        this.state.equippedWeapon = this.state.inventory[0] ?? null;
      }

      this.saveGame();
      this.refreshUi(true);
      this.spawnFloatingText(1280, 760, `+$${this.formatNumber(sellValue)}`, 0xf87171);
    }

    doResurrection() {
      const gain = this.getResurrectionGain();

      if (gain <= 0) {
        return;
      }

      const essence = this.state.essence + gain;
      const totalEssence = (this.state.totalEssence ?? this.state.essence ?? 0) + gain;
      const resurrections = this.state.resurrections + 1;

      this.resetRunState({
        essence,
        totalEssence,
        resurrections,
        ascensionGoldLevel: this.state.ascensionGoldLevel,
        ascensionRegenLevel: this.state.ascensionRegenLevel,
        ascensionSpeedLevel: this.state.ascensionSpeedLevel,
      });

      this.saveStatusLabel.setText(`REBORN +${gain} ESSENCE`);
      this.saveStatusLabel.setTintColor(0xfbbf24);
      this.setShopScroll(0);
      this.saveGame();
      this.time.delayedCall(1800, () => {
        this.saveStatusLabel.setText("SAVE READY");
        this.saveStatusLabel.setTintColor(0x86efac);
      });
    }

    openLootModal(reward) {
      if (!reward) {
        return;
      }

      this.pendingChestReward = null;
      this.lootModalOpen = false;
      this.lootIcon.setFrame(reward.weapon.icon).setTint(reward.weapon.tint);
      this.fitText(this.lootNameText, `${reward.weapon.tier.title} ${reward.weapon.name}`, 420);
      this.fitText(
        this.lootStatText,
        `DMG +${this.formatNumber(reward.weapon.damageBonus)}  GOLD +${Math.round((reward.weapon.goldMultiplier - 1) * 100)}%  SPD +${Math.round((reward.weapon.speedMultiplier - 1) * 100)}%`,
        500
      );
      this.lootModal.setVisible(true);
      this.lootModal.setAlpha(1);

      this.claimChestRewardDirect(reward);

      this.spawnFloatingText(182, 706, `${reward.weapon.tier.title} DROP`, reward.weapon.tint);
      this.spawnFloatingText(182, 742, reward.weapon.name, reward.weapon.tint);
      this.spawnFloatingText(182, 778, `+$${this.formatNumber(reward.bonusGold)}`, 0xfacc15);

      this.tweens.killTweensOf(this.lootModal);
      this.tweens.add({
        targets: this.lootModal,
        alpha: 0,
        y: -24,
        duration: 1400,
        ease: "Cubic.easeOut",
        onStart: () => {
          this.lootModal.y = 0;
        },
        onComplete: () => {
          this.lootModal.setVisible(false);
          this.lootModal.setAlpha(1);
          this.lootModal.y = 0;
        },
      });
    }

    claimChestReward() {
      if (!this.pendingChestReward) {
        return;
      }

      const reward = this.pendingChestReward;
      this.state.gold += reward.bonusGold;
      this.storeWeaponReward(reward.weapon);
      this.pendingChestReward = null;
      this.lootModalOpen = false;
      this.lootModal.setVisible(false);
      this.saveGame();
      this.refreshUi(true);
    }

    claimChestRewardDirect(reward) {
      if (!reward) {
        return;
      }

      this.state.gold += reward.bonusGold;
      this.storeWeaponReward(reward.weapon);
      this.queueBackgroundLootNotice(reward);
    }

    getUnitCost(key) {
      return getUnitCost(this.state, key, this.unitConfigs);
    }

    getWeaponCost() {
      return getWeaponCost(this.state);
    }

    getDrumCost() {
      return getDrumCost(this.state);
    }

    getContractCost() {
      return getContractCost(this.state);
    }

    getBannerCost() {
      return getBannerCost(this.state);
    }

    getHealthCost() {
      return getHealthCost(this.state);
    }

    getShieldCost() {
      return getShieldCost(this.state);
    }

    getResurrectionGain() {
      return getResurrectionGain(this.state);
    }

    getPermanentDamageMultiplier() {
      return getPermanentDamageMultiplier(this.state);
    }

    getAscensionSpentEssenceFromState(state) {
      const goldLevels = state.ascensionGoldLevel ?? 0;
      const regenLevels = state.ascensionRegenLevel ?? 0;
      const speedLevels = state.ascensionSpeedLevel ?? 0;
      return goldLevels * goldLevels + regenLevels * regenLevels + speedLevels * speedLevels;
    }

    getAscensionSpentEssence() {
      return this.getAscensionSpentEssenceFromState(this.state);
    }

    getAscensionGoldCost() {
      return getAscensionGoldCost(this.state);
    }

    getAscensionRegenCost() {
      return getAscensionRegenCost(this.state);
    }

    getAscensionSpeedCost() {
      return getAscensionSpeedCost(this.state);
    }

    getPermanentGoldMultiplier() {
      return getPermanentGoldMultiplier(this.state);
    }

    getPermanentRegenPerSecond() {
      return getPermanentRegenPerSecond(this.state);
    }

    getPermanentAttackSpeedMultiplier() {
      return getPermanentAttackSpeedMultiplier(this.state);
    }

    getUnitKeys() {
      return UNIT_KEYS;
    }

    getArmyTotal() {
      return getArmyTotal(this.state, UNIT_KEYS);
    }

    getUnitAttackInterval(key) {
      return getUnitAttackInterval(this.state, key, this.unitConfigs);
    }

    getUnitDamage(key) {
      return getUnitDamage(this.state, key, this.unitConfigs, UNIT_KEYS);
    }

    getDps() {
      return getDps(this.state, this.unitConfigs, UNIT_KEYS);
    }

    resetUnitAttackTimers() {
      this.unitAttackTimers = {};
      this.getUnitKeys().forEach((key) => {
        this.unitAttackTimers[key] = this.getUnitAttackInterval(key);
      });
      this.enemyAttackTimer = this.state.monster?.attackInterval ?? 0;
    }

    getGoldPerKill(multiplier = 1) {
      return getGoldPerKill(this.state, multiplier);
    }

    getMonsterDefinition(wave) {
      return getMonsterDefinition(this.state, wave, this.monsterFamilies);
    }

    spawnMonster() {
      const monster = this.getMonsterDefinition(this.state.wave);
      this.state.bestWave = Math.max(this.state.bestWave, this.state.wave);
      this.state.monster = {
        ...monster,
        maxHealth: monster.health,
      };
      this.enemyAttackTimer = monster.attackInterval;

      this.monsterSprite
        .setFrame(monster.frame)
        .setScale(monster.scale)
        .setAlpha(1)
        .setTint(0xf8fafc);

      this.monsterGlow
        .setFrame(monster.frame)
        .setScale(monster.scale + 0.4)
        .setAlpha(monster.isBoss ? 0.18 : 0.08)
        .setTint(monster.tint);

      this.monsterName.setText(monster.name);
      this.enemyTag.setText(monster.isBoss ? "BOSS WAVE" : `${monster.family} MOB`);
      this.enemyTag.setTintColor(monster.isBoss ? 0xfbbf24 : monster.tint);
      this.waveLabel.setText(`WAVE ${this.state.wave}`);
      this.refreshMonsterUi();
    }

    refreshMonsterUi() {
      const monster = this.state.monster;

      if (!monster) {
        return;
      }

      const ratio = Phaser.Math.Clamp(monster.health / monster.maxHealth, 0, 1);
      this.hpBarFill.width = 274 * ratio;
      this.hpBarFill.fillColor = monster.isBoss ? 0xf59e0b : 0xef4444;
    }

    attackMonsterWithUnit(key, options = {}) {
      const { silent = false } = options;
      const monster = this.state.monster;

      if (!monster || monster.health <= 0 || this.getArmyTotal() <= 0) {
        return;
      }

      const damage = this.getUnitDamage(key);

      if (damage <= 0) {
        return;
      }

      monster.health = Math.max(0, monster.health - damage);
      this.refreshMonsterUi();

      if (!silent) {
        this.playUnitAttack(key, monster.isBoss);
        this.spawnFloatingText(790, 410, `-${this.formatNumber(damage)}`, monster.isBoss ? 0xfbbf24 : 0xfca5a5);

        this.tweens.add({
          targets: this.monsterSprite,
          x: this.battleCenterX + 24,
          y: this.battleCenterY - 10,
          duration: 80,
          yoyo: true,
          ease: "Quad.easeOut",
        });
      }

      if (monster.health <= 0) {
        this.onMonsterKilled({ silent });
      }
    }

    playUnitAttack(key, isBoss) {
      const slot = this.soldierSlotsByKey[key];
      const attackFrame = this.getUnitAttackFrame(key);

      if (slot && (this.state[key] ?? 0) > 0) {
        this.playUnitAnimation(slot, key);
      }

      this.playAttackSound(key, isBoss);

      const slash = this.add
        .image(
          this.battleCenterX + Phaser.Math.Between(-54, 54),
          this.battleCenterY + Phaser.Math.Between(-42, 42),
          "sheet",
          attackFrame
        )
        .setScale(isBoss ? 5.2 : 4.4)
        .setTint(isBoss ? 0xfbbf24 : 0xf8fafc)
        .setAngle(Phaser.Math.Between(-30, 30));

      this.tweens.add({
        targets: slash,
        alpha: 0,
        scale: slash.scale + 1.4,
        duration: 220,
        onComplete: () => slash.destroy(),
      });
    }

    onMonsterKilled(options = {}) {
      const { silent = false } = options;
      const reward = this.state.monster.reward;
      const isBoss = this.state.monster.isBoss;

      this.state.gold += reward;
      this.state.kills += 1;
      this.state.wave += 1;

      if (this.state.kills % 8 === 0) {
        this.state.crystals += 1;
        if (!silent) {
          this.spawnFloatingText(260, 124, "+1 CRYSTAL", 0xc084fc);
        }
      }

      if (isBoss) {
        this.state.crystals += 2;
        if (!silent) {
          this.spawnFloatingText(246, 164, "+2 BOSS CRYSTAL", 0xfbbf24);
        }
      }

      if (!silent) {
        this.spawnFloatingText(246, 124, `+$${this.formatNumber(reward)}`, 0xfacc15);
      }

      let chestReward = null;

      if (isBoss) {
        chestReward = {
          weapon: this.createWeaponReward(true),
          bonusGold: Math.floor(reward * 1.2),
        };
      } else if (this.state.wave % 4 === 0) {
        chestReward = {
          weapon: this.createWeaponReward(false),
          bonusGold: Math.floor(reward * 0.35),
        };
      }

      if (!silent) {
        this.tweens.add({
          targets: [this.monsterSprite, this.monsterGlow],
          alpha: 0,
          scale: this.monsterSprite.scale + 1.2,
          duration: 280,
          ease: "Cubic.easeIn",
        });
      }

      this.saveGame();

      if (silent) {
        if (chestReward) {
          this.claimChestRewardDirect(chestReward);
        }
        this.spawnMonster();
      } else {
        if (chestReward) {
          this.openLootModal(chestReward);
        }
        this.pendingSpawn = this.time.delayedCall(500, () => {
          this.spawnMonster();
          this.refreshUi(true);
        });
      }

      if (!silent) {
        this.refreshUi(true);
      }
    }

    spawnFloatingText(x, y, text, tint) {
      const floating = new SpriteText(this, x, y, text, {
        scale: 1,
        tint,
      });

      this.tweens.add({
        targets: floating,
        y: y - 42,
        alpha: 0,
        duration: 720,
        ease: "Sine.easeOut",
        onComplete: () => floating.destroy(),
      });
    }

    syncButtonState(button) {
      const enabled = button.canBuy();
      button.bg.setFillStyle(enabled ? 0x090909 : 0x050505, 1);
      button.bg.setStrokeStyle(2, enabled ? 0x475569 : 0x1f2937, 0.9);
      button.strip.setAlpha(enabled ? 1 : 0.42);
      button.alpha = enabled ? 1 : 0.68;
    }

    flashButton(button, tint) {
      button.bg.setFillStyle(0x161616, 1);
      this.tweens.add({
        targets: button,
        scaleX: 0.985,
        scaleY: 0.985,
        duration: 70,
        yoyo: true,
      });

      const pulse = this.add.rectangle(button.x, button.y, button.widthValue, button.heightValue, tint, 0.16).setOrigin(0);
      this.shopContent.add(pulse);
      this.tweens.add({
        targets: pulse,
        alpha: 0,
        duration: 260,
        onComplete: () => pulse.destroy(),
      });
    }

    refreshUi(force = false) {
      const snapshot = [
        this.state.gold,
        this.state.crystals,
        this.state.kills,
        this.state.wave,
        this.state.bestWave,
        this.state.militia,
        this.state.archer,
        this.state.knight,
        this.state.rogue,
        this.state.mage,
        this.state.priest,
        this.state.berserker,
        this.state.necromancer,
        this.state.paladin,
        this.state.skeleton,
        this.state.weaponLevel,
        this.state.drumLevel,
        this.state.contractLevel,
        this.state.bannerLevel,
        this.state.healthLevel,
        this.state.shieldLevel,
        this.state.essence,
        this.state.totalEssence,
        this.state.resurrections,
        this.state.ascensionGoldLevel,
        this.state.ascensionRegenLevel,
        this.state.ascensionSpeedLevel,
        this.state.fallenUnits,
        this.state.deathBountyBonus,
        this.state.monster?.health ?? 0,
        this.getArmyCurrentHealth(),
      ].join("|");

      if (!force && snapshot === this.lastUiSnapshot) {
        return;
      }

      this.lastUiSnapshot = snapshot;
      this.fitText(this.goldLabel, `GOLD ${this.formatNumber(this.state.gold)}`, 120);
      this.fitText(this.dpsLabel, `DPS ${this.formatNumber(this.getDps())}`, 120);
      this.fitText(this.killLabel, `KILLS ${this.formatNumber(this.state.kills)}`, 120);
      this.fitText(this.incomeLabel, `BOUNTY ${this.formatNumber(this.getGoldPerKill())}`, 120);
      this.fitText(this.crystalLabel, `CRYSTAL ${this.formatNumber(this.state.crystals)}`, 120);
      this.fitText(this.essenceLabel, `ESSENCE ${this.formatNumber(this.state.essence ?? 0)}`, 120);

      this.shopButtons.forEach((button) => {
        const isUnit = BUYABLE_UNIT_KEYS.includes(button.spec.key);
        const levelValue = isUnit
          ? (this.state[button.spec.key] ?? 0)
          : button.spec.key === "blade"
            ? this.state.weaponLevel
            : button.spec.key === "drum"
              ? this.state.drumLevel
              : button.spec.key === "contract"
                ? this.state.contractLevel
                : button.spec.key === "banner"
                ? this.state.bannerLevel
                : button.spec.key === "health"
                  ? this.state.healthLevel
                  : button.spec.key === "shield"
                    ? this.state.shieldLevel
                    : button.spec.key === "ascensionGold"
                      ? this.state.ascensionGoldLevel
                      : button.spec.key === "ascensionRegen"
                        ? this.state.ascensionRegenLevel
                        : button.spec.key === "ascensionSpeed"
                          ? this.state.ascensionSpeedLevel
                          : 0;

        const levelLabel = isUnit ? "COUNT" : "LVL";
        const descWidth = button.compact ? button.widthValue - 70 : button.widthValue - 100;
        const levelWidth = button.compact ? 54 : 120;
        const priceWidth = button.compact ? 48 : 100;
        this.fitText(button.descriptionText, button.spec.description, descWidth);
        this.fitText(
          button.levelText,
          button.spec.key === "resurrection"
            ? `GAIN ${this.formatNumber(this.getResurrectionGain())}`
            : button.spec.key.startsWith("ascension")
              ? `RANK ${this.formatNumber(levelValue)}`
              : `${levelLabel} ${this.formatNumber(levelValue)}`,
          levelWidth
        );
        this.fitText(
          button.priceText,
          button.spec.key === "resurrection"
            ? `BONUS ${Math.floor((this.getPermanentDamageMultiplier() - 1) * 100)}%`
            : button.spec.key.startsWith("ascension")
              ? `${this.formatNumber(button.cost())} ESS`
              : `$${this.formatNumber(button.cost())}`,
          priceWidth
        );
        this.syncButtonState(button);
      });

      this.fitText(this.waveLabel, `WAVE ${this.state.wave}`, 220);
      this.fitText(this.enemyTag, this.state.monster?.isBoss ? "BOSS WAVE" : `${this.state.monster?.family ?? ""} MOB`, 190);
      this.fitText(this.monsterName, this.state.monster?.name ?? "", 420);
      this.fitText(
        this.monsterHpLabel,
        `HP ${this.formatNumber(this.state.monster?.health ?? 0)} / ${this.formatNumber(this.state.monster?.maxHealth ?? 0)}`,
        410
      );

      this.refreshInventoryUi();
      this.refreshMonsterUi();

      if (this.tooltip.visible) {
        this.updateTooltipContent();
      }
    }

    refreshInventoryUi() {
      if (!this.inventorySlots) {
        return;
      }

      this.inventorySlots.forEach((slot, index) => {
        const weapon = this.state.inventory[index];

        if (!weapon) {
          slot.icon.setFrame(this.uiFrames.blade).setTint(0x475569);
          this.fitText(slot.label, "EMPTY", 348);
          slot.bg.setStrokeStyle(2, 0x1f2937, 0.8);
          return;
        }

        slot.icon.setFrame(weapon.icon).setTint(weapon.tint);
        const status = this.state.equippedWeapon?.id === weapon.id ? "EQUIPPED" : weapon.tier.title;
        this.fitText(
          slot.label,
          `${status} ${weapon.name} D+${this.formatNumber(weapon.damageBonus)} G+${Math.round((weapon.goldMultiplier - 1) * 100)}%`,
          348
        );
        slot.bg.setStrokeStyle(2, this.state.equippedWeapon?.id === weapon.id ? weapon.tint : 0x475569, 0.9);
      });

      const equipped = this.state.equippedWeapon;
      this.fitText(
        this.armoryStatusLabel,
        equipped
          ? `EQUIPPED ${equipped.tier.title} ${equipped.name} D+${this.formatNumber(equipped.damageBonus)}`
          : "EQUIPPED NONE",
        398
      );
    }

    formatNumber(value) {
      const numeric = Number(value);

      if (numeric < 1000) {
        return numeric >= 100 ? `${numeric.toFixed(0)}` : `${numeric.toFixed(numeric >= 10 ? 1 : 2).replace(/\.?0+$/, "")}`;
      }

      if (numeric < 1000000) {
        return `${(numeric / 1000).toFixed(numeric >= 100000 ? 0 : 1)}K`;
      }

      if (numeric < 1000000000) {
        return `${(numeric / 1000000).toFixed(numeric >= 100000000 ? 0 : 1)}M`;
      }

      return `${(numeric / 1000000000).toFixed(1)}B`;
    }

    saveGame() {
      const payload = buildSavePayload(this.state);

      try {
        saveStoredGame(SAVE_KEY, payload);
        this.lastSaveTime = payload.savedAt;
      } catch (_) {
        if (this.saveStatusLabel) {
          this.saveStatusLabel.setText("SAVE BLOCKED");
          this.saveStatusLabel.setTintColor(0xf87171);
        }
      }
    }

    loadGame() {
      return loadStoredGame(SAVE_KEY);
    }

    resetRunState(overrides = {}) {
      this.state = {
        ...this.defaultState,
        ...overrides,
        monster: null,
      };
      this.state.totalEssence ??= this.state.essence ?? 0;
      this.passiveRegenBuffer = 0;
      this.initializeUnitHealthPools();

      this.lastUiSnapshot = "";
      this.lastSimulationTime = Date.now();
      this.pendingChestReward = null;
      this.lootModalOpen = false;
      this.lootModal.setVisible(false);
      this.settingsModalOpen = false;
      this.settingsModal.setVisible(false);
      this.pendingBackgroundLootNotice = null;

      if (this.pendingSpawn) {
        this.pendingSpawn.remove(false);
        this.pendingSpawn = null;
      }

      this.refreshArmy();
      this.spawnMonster();
      this.refreshUi(true);
    }

    resetGame() {
      localStorage.removeItem(SAVE_KEY);
      this.resetRunState();
      this.saveStatusLabel.setText("RUN RESET");
      this.saveStatusLabel.setTintColor(0xf87171);
      this.time.delayedCall(1500, () => {
        this.saveStatusLabel.setText("SAVE READY");
        this.saveStatusLabel.setTintColor(0x86efac);
      });
    }

    update() {
      const dt = this.stepSimulationClock();
      const pointer = this.input.activePointer;

      if (this.cursorSprite && this.cursorShadow) {
        this.cursorShadow.setPosition(pointer.worldX + 8, pointer.worldY + 6);
        this.cursorSprite.setPosition(pointer.worldX + 6, pointer.worldY + 4);
        this.cursorSprite.setScale(pointer.isDown ? 2.45 : 2.7);
        this.cursorShadow.setScale(pointer.isDown ? 2.62 : 2.86);
      }

      if (this.armoryDrag) {
        this.armoryDrag.slot.x = pointer.worldX - this.shopRoot.x - this.inventoryPanel.x - this.armoryDrag.offsetX;
        this.armoryDrag.slot.y = pointer.worldY - this.shopRoot.y - this.shopContent.y - this.inventoryPanel.y - this.armoryDrag.offsetY;

        if (!pointer.isDown) {
          this.finishArmoryDrag(pointer);
        }
      }

      if (this.settingsModalOpen) {
        this.updateTooltipPosition(pointer);
        return;
      }

      this.monsterGlow.rotation += dt * 0.2;
      this.updateTooltipPosition(pointer);
      this.refreshUi();
    }
  }

  new Phaser.Game({
    type: Phaser.AUTO,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    parent: "game-root",
    backgroundColor: "#000000",
    pixelArt: true,
    disableVisibilityChange: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [IdleLegionScene],
  });
