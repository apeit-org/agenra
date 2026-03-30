(function () {
  const GAME_WIDTH = 1760;
  const GAME_HEIGHT = 980;
  const TILE_SIZE = 16;
  const SHEET_COLUMNS = 49;
  const SAVE_KEY = "idle-legion-save-v2";
  const SAVE_INTERVAL_MS = 5000;

  const frame = (col, row) => row * SHEET_COLUMNS + col;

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
      this.defaultState = {
        gold: 30,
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
        warlock: 0,
        paladin: 0,
        weaponLevel: 0,
        drumLevel: 0,
        contractLevel: 0,
        bannerLevel: 0,
        essence: 0,
        resurrections: 0,
        soundVolume: 0.4,
        musicVolume: 0.35,
        consumedReincarnationNonces: {},
        unitPriceCounts: {
          militia: 1,
          archer: 0,
          knight: 0,
          rogue: 0,
          mage: 0,
          priest: 0,
          berserker: 0,
          warlock: 0,
          paladin: 0,
        },
        upgradePriceLevels: {
          weapon: 0,
          drum: 0,
          contract: 0,
          banner: 0,
        },
        inventory: [],
        equippedWeapon: null,
      };

      const savedState = this.loadGame();

      this.state = {
        ...this.defaultState,
        ...savedState,
        monster: null,
      };
      this.state.consumedReincarnationNonces = savedState?.consumedReincarnationNonces ?? {};
      this.state.unitPriceCounts = savedState?.unitPriceCounts ?? this.deriveUnitPriceCounts(savedState);
      this.state.upgradePriceLevels = savedState?.upgradePriceLevels ?? this.deriveUpgradePriceLevels(savedState);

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

      this.unitConfigs = {
        militia: { name: "MILITIA", frame: frame(26, 0), tint: 0x86efac, baseCost: 20, growth: 1.35, power: 4, attackSpeed: 1.05 },
        archer: { name: "ARCHER", frame: frame(28, 1), tint: 0x93c5fd, baseCost: 45, growth: 1.4, power: 5, attackSpeed: 0.92 },
        knight: { name: "KNIGHT", frame: frame(28, 0), tint: 0xf8fafc, baseCost: 90, growth: 1.48, power: 9, attackSpeed: 1.35 },
        rogue: { name: "ROGUE", frame: frame(30, 2), tint: 0xfca5a5, baseCost: 135, growth: 1.55, power: 7, attackSpeed: 0.56 },
        mage: { name: "MAGE", frame: frame(30, 1), tint: 0xc084fc, baseCost: 220, growth: 1.62, power: 12, attackSpeed: 1.2 },
        priest: { name: "PRIEST", frame: frame(31, 1), tint: 0xfef08a, baseCost: 320, growth: 1.66, power: 15, attackSpeed: 1.08 },
        berserker: { name: "BERSERKER", frame: frame(25, 9), tint: 0xfb7185, baseCost: 470, growth: 1.72, power: 22, attackSpeed: 0.74 },
        warlock: { name: "WARLOCK", frame: frame(24, 6), tint: 0xa78bfa, baseCost: 680, growth: 1.78, power: 28, attackSpeed: 1.28 },
        paladin: { name: "PALADIN", frame: frame(31, 0), tint: 0x7dd3fc, baseCost: 920, growth: 1.84, power: 36, attackSpeed: 0.88 },
      };

      this.monsterFamilies = [
        {
          title: "SWARM",
          names: ["SWARM BUG", "CAVE MITE", "VENOM NEST", "BROOD HUNTER"],
          frames: [frame(28, 5), frame(29, 5), frame(30, 5), frame(31, 5)],
          tint: 0xf59e0b,
          scale: 6.9,
        },
        {
          title: "BONE",
          names: ["BONE SCOUT", "WRAITH", "CRYPT KNIGHT", "ASH HOUND"],
          frames: [frame(28, 6), frame(29, 6), frame(30, 6), frame(31, 6)],
          tint: 0xf8fafc,
          scale: 7,
        },
        {
          title: "BEAST",
          names: ["ASH BOAR", "FANG STALKER", "RAVAGER", "MIRE BEAST"],
          frames: [frame(28, 7), frame(29, 7), frame(30, 7), frame(31, 7)],
          tint: 0xfb7185,
          scale: 7.3,
        },
        {
          title: "ABYSS",
          names: ["MAW LEECH", "VOID CRAB", "IRON HUSK", "DEEP TERROR"],
          frames: [frame(28, 8), frame(29, 8), frame(30, 8), frame(31, 8)],
          tint: 0x60a5fa,
          scale: 7.1,
        },
        {
          title: "RAIDER",
          names: ["RUST BLADE", "BANDIT EDGE", "IRON CUTTER", "HOLLOW SABRE"],
          frames: [frame(35, 5), frame(36, 5), frame(37, 5), frame(38, 5)],
          tint: 0xf43f5e,
          scale: 7.3,
        },
        {
          title: "FROST",
          names: ["RIME BOW", "ICE CUTLASS", "GLACIER BLADE", "WINTER PIKE"],
          frames: [frame(39, 6), frame(40, 6), frame(41, 6), frame(42, 6)],
          tint: 0x67e8f9,
          scale: 7.2,
        },
        {
          title: "DUNE",
          names: ["SAND SCIMITAR", "SUN SPEAR", "DUST AXE", "EMBER GLAIVE"],
          frames: [frame(35, 7), frame(36, 7), frame(37, 7), frame(38, 7)],
          tint: 0xfbbf24,
          scale: 7.25,
        },
        {
          title: "PLAGUE",
          names: ["ROT DAGGER", "BLIGHT AXE", "VENOM PIKE", "GRIM BOW"],
          frames: [frame(39, 7), frame(40, 7), frame(41, 7), frame(42, 7)],
          tint: 0x86efac,
          scale: 7.15,
        },
        {
          title: "STORM",
          names: ["VOLT LANCE", "SKY FALCHION", "THUNDER AXE", "TEMPEST BOW"],
          frames: [frame(35, 8), frame(36, 8), frame(37, 8), frame(38, 8)],
          tint: 0xa5b4fc,
          scale: 7.35,
        },
        {
          title: "MARAUDER",
          names: ["ROAD BRUTE", "FELL BANDIT", "SCARRED CUTTHROAT", "WAR CAMP HUNTER"],
          frames: [frame(28, 3), frame(29, 3), frame(30, 3), frame(31, 3)],
          tint: 0xfca5a5,
          scale: 7.05,
        },
        {
          title: "COVEN",
          names: ["HEX WITCH", "ASH SEER", "GRAVE PRIEST", "MOON ORACLE"],
          frames: [frame(28, 4), frame(29, 4), frame(30, 4), frame(31, 4)],
          tint: 0xc084fc,
          scale: 7.1,
        },
        {
          title: "LEGION",
          names: ["IRON VETERAN", "BANNER KNIGHT", "KEEP CAPTAIN", "MARCH LORD"],
          frames: [frame(28, 0), frame(29, 0), frame(30, 0), frame(31, 0)],
          tint: 0xe5e7eb,
          scale: 7.2,
        },
      ];

      this.uiFrames = {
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
      window.addEventListener("agenra:web3-reincarnate", this.handleWeb3Reincarnate);
      window.addEventListener("focus", this.handleWindowFocus);
      document.addEventListener("visibilitychange", this.handleVisibilityChange);

      this.scale.on("resize", () => this.refreshUi(true));
      this.events.on("shutdown", () => this.saveGame());
      this.events.on("shutdown", () => window.removeEventListener("agenra:web3-reincarnate", this.handleWeb3Reincarnate));
      this.events.on("shutdown", () => window.removeEventListener("focus", this.handleWindowFocus));
      this.events.on("shutdown", () => document.removeEventListener("visibilitychange", this.handleVisibilityChange));
      window.addEventListener("beforeunload", this.handleBeforeUnload);
    }

    handleWeb3Reincarnate = async (event) => {
      const verified = await this.verifyWeb3Reincarnation(event?.detail);

      if (!verified) {
        this.saveStatusLabel?.setText("BURN VERIFY FAIL");
        this.saveStatusLabel?.setTintColor(0xf87171);
        this.time.delayedCall(1800, () => {
          this.saveStatusLabel?.setText("SAVE READY");
          this.saveStatusLabel?.setTintColor(0x86efac);
        });
        return;
      }

      this.applyWeb3Reincarnation();
    };

    handleBeforeUnload = () => {
      this.saveGame();
    };

    handleWindowFocus = () => {
      this.flushBackgroundLootNotice();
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
      this.spawnFloatingText(1180, 688, `LOOT STORED +$${this.formatNumber(notice.gold)}`, 0xfbbf24);
      this.spawnFloatingText(1180, 724, notice.strongestWeapon.name, notice.strongestWeapon.tint);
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
      this.add.rectangle(36, 138, 1182, 796, 0x020202, 0.9).setOrigin(0).setStrokeStyle(2, 0x374151, 0.55);
      this.add.rectangle(54, 156, 1146, 760, 0x040404, 0.96).setOrigin(0).setStrokeStyle(2, 0x1f2937, 0.45);

      this.stageLabel = new SpriteText(this, 92, 180, "AGENRA", {
        scale: 2,
        tint: 0xe5e7eb,
      });

      this.waveLabel = new SpriteText(this, 968, 180, "WAVE 1", {
        scale: 2,
        tint: 0xf8fafc,
      });

      this.enemyTag = new SpriteText(this, 972, 220, "", {
        scale: 1,
        tint: 0xf87171,
      });

      this.soldierZone = this.add.container(92, 566);
      this.soldierCountLabel = new SpriteText(this, 100, 850, "", {
        scale: 1,
        tint: 0x93c5fd,
      });

      this.enemyShadow = this.add.ellipse(896, 744, 336, 70, 0x000000, 0.5);
      this.monsterSprite = this.add.image(896, 578, "sheet", frame(28, 5)).setScale(7.1).setTint(0xf8fafc);
      this.monsterGlow = this.add.image(896, 578, "sheet", frame(28, 5)).setScale(7.6).setTint(0xef4444).setAlpha(0.08);

      this.monsterName = new SpriteText(this, 620, 812, "", {
        scale: 2,
        tint: 0xfca5a5,
      });

      this.monsterHpLabel = new SpriteText(this, 620, 852, "", {
        scale: 1,
        tint: 0xf8fafc,
      });

      this.hpBarBack = this.add.rectangle(620, 886, 432, 24, 0x111111, 1).setOrigin(0);
      this.hpBarFill = this.add.rectangle(624, 890, 424, 16, 0xef4444, 1).setOrigin(0);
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
        warlock: { frequency: 260, endFrequency: 180, type: "triangle" },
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

      if (!dt || this.lootModalOpen || this.settingsModalOpen) {
        return;
      }

      this.getUnitKeys().forEach((key) => {
        if ((this.state[key] ?? 0) <= 0) {
          this.unitAttackTimers[key] = this.getUnitAttackInterval(key);
          return;
        }

        this.unitAttackTimers[key] -= dt;

        while (this.unitAttackTimers[key] <= 0) {
          this.unitAttackTimers[key] += this.getUnitAttackInterval(key);
          this.attackMonsterWithUnit(key, { silent });

          if (!this.state.monster || this.state.monster.health <= 0) {
            break;
          }
        }
      });

      if (Date.now() - this.lastSaveTime >= SAVE_INTERVAL_MS) {
        this.saveGame();
      }
    }

    createCursor() {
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
        priest: "Holy support caster boosted by banner and bounty.",
        berserker: "Slow heavy bruiser that grows with wave level.",
        warlock: "Dark caster empowered by crystal income.",
        paladin: "Elite holy knight with strong mixed scaling.",
      }[unitKey] ?? "Army unit.";

      return {
        title: config.name,
        lines: [
          role,
          `OWN ${count}  DMG ${this.formatNumber(damage)}`,
          `HITS EVERY ${interval.toFixed(2)}S`,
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
            "Increases the gold earned from every kill.",
            `LEVEL ${this.state.contractLevel}  COST $${this.formatNumber(this.getContractCost())}`,
            `CURRENT KILL GOLD $${this.formatNumber(this.getGoldPerKill())}`,
          ],
        },
        banner: {
          title: "BANNER",
          lines: [
            "Boosts front-line and holy unit performance.",
            `LEVEL ${this.state.bannerLevel}  COST $${this.formatNumber(this.getBannerCost())}`,
            "Militia, priest, and paladin gain extra value from it.",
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
            "Boss chests can place weapons here.",
            "Click a stored weapon to equip it.",
          ],
        };
      }

      const sellValue = Math.max(10, weapon.bonus * 12);
      return {
        title: weapon.name,
        lines: [
          `POWER +${weapon.bonus}`,
          this.state.equippedWeapon?.id === weapon.id ? "CURRENTLY EQUIPPED" : "CLICK TO EQUIP",
          `DRAG TO SELL FOR $${this.formatNumber(sellValue)}`,
        ],
      };
    }

    deriveUnitPriceCounts(savedState = {}) {
      const source = savedState ?? {};

      return {
        militia: source.militia ?? 1,
        archer: source.archer ?? 0,
        knight: source.knight ?? 0,
        rogue: source.rogue ?? 0,
        mage: source.mage ?? 0,
        priest: source.priest ?? 0,
        berserker: source.berserker ?? 0,
        warlock: source.warlock ?? 0,
        paladin: source.paladin ?? 0,
      };
    }

    deriveUpgradePriceLevels(savedState = {}) {
      const source = savedState ?? {};

      return {
        weapon: source.weaponLevel ?? 0,
        drum: source.drumLevel ?? 0,
        contract: source.contractLevel ?? 0,
        banner: source.bannerLevel ?? 0,
      };
    }

    getUnitPriceCount(key) {
      return this.state.unitPriceCounts?.[key] ?? 0;
    }

    getUpgradePriceLevel(key) {
      return this.state.upgradePriceLevels?.[key] ?? 0;
    }

    increaseUnitPriceCount(key) {
      this.state.unitPriceCounts[key] = this.getUnitPriceCount(key) + 1;
    }

    increaseUpgradePriceLevel(key) {
      this.state.upgradePriceLevels[key] = this.getUpgradePriceLevel(key) + 1;
    }

    applyWeb3Reincarnation() {
      this.state.unitPriceCounts = {
        militia: 0,
        archer: 0,
        knight: 0,
        rogue: 0,
        mage: 0,
        priest: 0,
        berserker: 0,
        warlock: 0,
        paladin: 0,
      };
      this.state.upgradePriceLevels = {
        weapon: 0,
        drum: 0,
        contract: 0,
        banner: 0,
      };
      this.saveStatusLabel?.setText("AGE BURNED");
      this.saveStatusLabel?.setTintColor(0xfbbf24);
      this.time.delayedCall(1600, () => {
        this.saveStatusLabel?.setText("SAVE READY");
        this.saveStatusLabel?.setTintColor(0x86efac);
      });
      this.saveGame();
      this.refreshUi(true);
      this.spawnFloatingText(1180, 688, "PRICE RESET", 0xfbbf24);
    }

    async verifyWeb3Reincarnation(detail) {
      const { ethers } = window;
      const runtimeConfig = window.AGENRA_WEB3_RUNTIME?.config;
      const txHash = detail?.txHash;
      const contractAddress = detail?.contractAddress;
      const wallet = detail?.wallet;
      const nonce = BigInt(detail?.nonce ?? 0);

      if (!ethers || !runtimeConfig?.rpcUrl || !txHash || !contractAddress || !wallet || nonce <= 0n) {
        return false;
      }

      try {
        const provider = new ethers.JsonRpcProvider(runtimeConfig.rpcUrl);
        const receipt = await provider.getTransactionReceipt(txHash);

        if (!receipt || receipt.status !== 1 || receipt.to?.toLowerCase() !== contractAddress.toLowerCase()) {
          return false;
        }

        const iface = new ethers.Interface([
          "event Reincarnated(address indexed account, uint256 burnedAmount, uint256 nonce)",
          "function reincarnationNonce(address account) view returns (uint256)",
        ]);
        const eventTopic = iface.getEvent("Reincarnated").topicHash;
        const targetAmount = ethers.parseUnits("1", 18);
        const contract = new ethers.Contract(contractAddress, iface, provider);
        const currentNonce = await contract.reincarnationNonce(wallet);
        const consumedNonce = BigInt(this.state.consumedReincarnationNonces?.[wallet.toLowerCase()] ?? 0);

        if (currentNonce < nonce || nonce <= consumedNonce) {
          return false;
        }

        const matched = receipt.logs.some((log) => {
          if (log.address.toLowerCase() !== contractAddress.toLowerCase() || log.topics[0] !== eventTopic) {
            return false;
          }

          const decoded = iface.decodeEventLog("Reincarnated", log.data, log.topics);
          return decoded.account.toLowerCase() === wallet.toLowerCase()
            && decoded.burnedAmount === targetAmount
            && decoded.nonce === nonce;
        });

        if (matched) {
          this.state.consumedReincarnationNonces[wallet.toLowerCase()] = nonce.toString();
        }

        return matched;
      } catch (_) {
        return false;
      }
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
      this.shopContentHeight = 2140;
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

      this.shopContent.add(new SpriteText(this, 24, 1572, "ASCENSION", {
        scale: 1,
        tint: 0xe5e7eb,
      }));

      const buttonSpecs = [
        {
          key: "militia",
          x: 20,
          y: 30,
          width: 430,
          height: 96,
          icon: this.unitConfigs.militia.frame,
          tint: this.unitConfigs.militia.tint,
          title: "MILITIA",
          description: "FRONT CORE",
          cost: () => this.getUnitCost("militia"),
          canBuy: () => this.state.gold >= this.getUnitCost("militia"),
          onBuy: () => {
            this.state.gold -= this.getUnitCost("militia");
            this.state.militia += 1;
            this.increaseUnitPriceCount("militia");
            this.refreshArmy();
          },
        },
        {
          key: "archer",
          x: 20,
          y: 142,
          width: 430,
          height: 96,
          icon: this.unitConfigs.archer.frame,
          tint: this.unitConfigs.archer.tint,
          title: "ARCHER",
          description: "RANGED VOLLEY",
          cost: () => this.getUnitCost("archer"),
          canBuy: () => this.state.gold >= this.getUnitCost("archer"),
          onBuy: () => {
            this.state.gold -= this.getUnitCost("archer");
            this.state.archer += 1;
            this.increaseUnitPriceCount("archer");
            this.refreshArmy();
          },
        },
        {
          key: "knight",
          x: 20,
          y: 254,
          width: 430,
          height: 96,
          icon: this.unitConfigs.knight.frame,
          tint: this.unitConfigs.knight.tint,
          title: "KNIGHT",
          description: "ELITE WALL",
          cost: () => this.getUnitCost("knight"),
          canBuy: () => this.state.gold >= this.getUnitCost("knight"),
          onBuy: () => {
            this.state.gold -= this.getUnitCost("knight");
            this.state.knight += 1;
            this.increaseUnitPriceCount("knight");
            this.refreshArmy();
          },
        },
        {
          key: "rogue",
          x: 20,
          y: 366,
          width: 430,
          height: 96,
          icon: this.unitConfigs.rogue.frame,
          tint: this.unitConfigs.rogue.tint,
          title: "ROGUE",
          description: "FAST BURST",
          cost: () => this.getUnitCost("rogue"),
          canBuy: () => this.state.gold >= this.getUnitCost("rogue"),
          onBuy: () => {
            this.state.gold -= this.getUnitCost("rogue");
            this.state.rogue += 1;
            this.increaseUnitPriceCount("rogue");
            this.refreshArmy();
          },
        },
        {
          key: "mage",
          x: 20,
          y: 478,
          width: 430,
          height: 96,
          icon: this.unitConfigs.mage.frame,
          tint: this.unitConfigs.mage.tint,
          title: "MAGE",
          description: "ARCANE BLAST",
          cost: () => this.getUnitCost("mage"),
          canBuy: () => this.state.gold >= this.getUnitCost("mage"),
          onBuy: () => {
            this.state.gold -= this.getUnitCost("mage");
            this.state.mage += 1;
            this.increaseUnitPriceCount("mage");
            this.refreshArmy();
          },
        },
        {
          key: "priest",
          x: 20,
          y: 590,
          width: 430,
          height: 96,
          icon: this.unitConfigs.priest.frame,
          tint: this.unitConfigs.priest.tint,
          title: "PRIEST",
          description: "HOLY FIRE",
          cost: () => this.getUnitCost("priest"),
          canBuy: () => this.state.gold >= this.getUnitCost("priest"),
          onBuy: () => {
            this.state.gold -= this.getUnitCost("priest");
            this.state.priest += 1;
            this.increaseUnitPriceCount("priest");
            this.refreshArmy();
          },
        },
        {
          key: "berserker",
          x: 20,
          y: 702,
          width: 430,
          height: 96,
          icon: this.unitConfigs.berserker.frame,
          tint: this.unitConfigs.berserker.tint,
          title: "BERSERKER",
          description: "RAGE CLEAVE",
          cost: () => this.getUnitCost("berserker"),
          canBuy: () => this.state.gold >= this.getUnitCost("berserker"),
          onBuy: () => {
            this.state.gold -= this.getUnitCost("berserker");
            this.state.berserker += 1;
            this.increaseUnitPriceCount("berserker");
            this.refreshArmy();
          },
        },
        {
          key: "warlock",
          x: 20,
          y: 814,
          width: 430,
          height: 96,
          icon: this.unitConfigs.warlock.frame,
          tint: this.unitConfigs.warlock.tint,
          title: "WARLOCK",
          description: "CURSE BOLT",
          cost: () => this.getUnitCost("warlock"),
          canBuy: () => this.state.gold >= this.getUnitCost("warlock"),
          onBuy: () => {
            this.state.gold -= this.getUnitCost("warlock");
            this.state.warlock += 1;
            this.increaseUnitPriceCount("warlock");
            this.refreshArmy();
          },
        },
        {
          key: "paladin",
          x: 20,
          y: 926,
          width: 430,
          height: 96,
          icon: this.unitConfigs.paladin.frame,
          tint: this.unitConfigs.paladin.tint,
          title: "PALADIN",
          description: "VOW STRIKE",
          cost: () => this.getUnitCost("paladin"),
          canBuy: () => this.state.gold >= this.getUnitCost("paladin"),
          onBuy: () => {
            this.state.gold -= this.getUnitCost("paladin");
            this.state.paladin += 1;
            this.increaseUnitPriceCount("paladin");
            this.refreshArmy();
          },
        },
        {
          key: "blade",
          x: 20,
          y: 1120,
          width: 430,
          height: 96,
          icon: this.uiFrames.sword,
          tint: 0x93c5fd,
          title: "FORGE",
          description: "ALL DMG UP",
          cost: () => this.getWeaponCost(),
          canBuy: () => this.state.gold >= this.getWeaponCost(),
          onBuy: () => {
            this.state.gold -= this.getWeaponCost();
            this.state.weaponLevel += 1;
            this.increaseUpgradePriceLevel("weapon");
          },
        },
        {
          key: "drum",
          x: 20,
          y: 1232,
          width: 430,
          height: 96,
          icon: this.uiFrames.drum,
          tint: 0xfca5a5,
          title: "WAR DRUM",
          description: "ATK SPEED",
          cost: () => this.getDrumCost(),
          canBuy: () => this.state.gold >= this.getDrumCost(),
          onBuy: () => {
            this.state.gold -= this.getDrumCost();
            this.state.drumLevel += 1;
            this.increaseUpgradePriceLevel("drum");
          },
        },
        {
          key: "contract",
          x: 20,
          y: 1344,
          width: 430,
          height: 96,
          icon: this.uiFrames.coin,
          tint: 0xfcd34d,
          title: "BOUNTY",
          description: "MORE GOLD",
          cost: () => this.getContractCost(),
          canBuy: () => this.state.gold >= this.getContractCost(),
          onBuy: () => {
            this.state.gold -= this.getContractCost();
            this.state.contractLevel += 1;
            this.increaseUpgradePriceLevel("contract");
          },
        },
        {
          key: "banner",
          x: 20,
          y: 1456,
          width: 430,
          height: 96,
          icon: this.uiFrames.banner,
          tint: 0x86efac,
          title: "BANNER",
          description: "FRONT BONUS",
          cost: () => this.getBannerCost(),
          canBuy: () => this.state.gold >= this.getBannerCost(),
          onBuy: () => {
            this.state.gold -= this.getBannerCost();
            this.state.bannerLevel += 1;
            this.increaseUpgradePriceLevel("banner");
          },
        },
        {
          key: "resurrection",
          x: 20,
          y: 1604,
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
      ];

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
      this.inventoryPanel = this.add.container(20, 1740);
      const panelBg = this.add.rectangle(0, 0, 430, 328, 0x090909, 1).setOrigin(0).setStrokeStyle(2, 0x374151, 0.8);
      const title = new SpriteText(this, 16, 10, "ARMORY", {
        scale: 1,
        tint: 0xf8fafc,
      });
      const hint = new SpriteText(this, 16, 28, "CLICK TO EQUIP", {
        scale: 1,
        tint: 0x94a3b8,
      });
      this.sellDropLabel = new SpriteText(this, 16, 52, "DROP HERE TO SELL", {
        scale: 1,
        tint: 0xfca5a5,
      });
      this.sellZone = this.add.rectangle(16, 74, 398, 42, 0x150909, 1).setOrigin(0).setStrokeStyle(2, 0xf87171, 0.8);
      this.sellZoneIcon = this.add.image(28, 84, "sheet", frame(44, 11)).setOrigin(0).setScale(1.25).setTint(0xf87171);
      this.sellZoneText = new SpriteText(this, 56, 86, "SELL", {
        scale: 1,
        tint: 0xf87171,
      });
      this.sellZoneHit = this.add.zone(16, 74, 398, 42).setOrigin(0).setInteractive(new Phaser.Geom.Rectangle(0, 0, 398, 42), Phaser.Geom.Rectangle.Contains);

      this.inventorySlots = [];
      this.inventoryPanel.add([panelBg, title, hint, this.sellZone, this.sellZoneIcon, this.sellZoneText, this.sellDropLabel, this.sellZoneHit]);
      this.attachTooltip(this.sellZoneHit, () => ({
        title: "SELL ZONE",
        lines: [
          "Drag a weapon here to convert it into gold.",
          "Selling removes it from the armory.",
        ],
      }));

      for (let index = 0; index < 4; index += 1) {
        const x = 14;
        const y = 130 + index * 46;
        const slot = this.add.container(x, y);
        const bg = this.add.rectangle(0, 0, 402, 40, 0x050505, 1).setOrigin(0).setStrokeStyle(2, 0x1f2937, 0.8);
        const icon = this.add.image(10, 11, "sheet", this.uiFrames.blade).setOrigin(0).setScale(1.45).setTint(0x64748b);
        const label = new SpriteText(this, 40, 16, "EMPTY", {
          scale: 1,
          tint: 0x64748b,
        });
        const hit = this.add.zone(0, 0, 402, 40).setOrigin(0).setInteractive(new Phaser.Geom.Rectangle(0, 0, 402, 40), Phaser.Geom.Rectangle.Contains);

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

      const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.7).setOrigin(0);
      const panel = this.add.rectangle(480, 220, 640, 280, 0x020202, 0.98).setOrigin(0).setStrokeStyle(2, 0x475569, 0.8);
      const title = new SpriteText(this, 550, 258, "BOSS CHEST", {
        scale: 2,
        tint: 0xfbbf24,
      });
      this.lootNameText = new SpriteText(this, 550, 322, "", {
        scale: 1,
        tint: 0xf8fafc,
      });
      this.lootStatText = new SpriteText(this, 550, 362, "", {
        scale: 1,
        tint: 0x93c5fd,
      });
      this.lootChestHint = new SpriteText(this, 550, 402, "CLAIM TO STORE OR EQUIP", {
        scale: 1,
        tint: 0x94a3b8,
      });
      this.lootIcon = this.add.image(508, 314, "sheet", this.uiFrames.blade).setOrigin(0).setScale(3.2).setTint(0xfbbf24);

      const claimButton = this.add.container(706, 444);
      const claimBg = this.add.rectangle(0, 0, 188, 44, 0x090909, 1).setOrigin(0).setStrokeStyle(2, 0xfbbf24, 0.8);
      const claimLabel = new SpriteText(this, 28, 12, "CLAIM", {
        scale: 1,
        tint: 0xfbbf24,
      });
      const claimHit = this.add.zone(0, 0, 188, 44).setOrigin(0).setInteractive(new Phaser.Geom.Rectangle(0, 0, 188, 44), Phaser.Geom.Rectangle.Contains);
      claimButton.add([claimBg, claimLabel, claimHit]);
      claimButton.setSize(188, 44);
      claimHit.on("pointerdown", () => {
        this.playUiClickSound();
        this.claimChestReward();
      });
      claimHit.on("pointerover", () => claimBg.setFillStyle(0x151515, 1));
      claimHit.on("pointerout", () => claimBg.setFillStyle(0x090909, 1));
      this.attachTooltip(claimHit, () => ({
        title: "CLAIM CHEST",
        lines: [
          "Takes the boss reward weapon and bonus gold.",
          "The weapon is stored in the armory and can auto-equip if stronger.",
        ],
      }));

      this.lootModal.add([shade, panel, title, this.lootNameText, this.lootStatText, this.lootChestHint, this.lootIcon, claimButton]);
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

    refreshArmy() {
      this.soldierZone.removeAll(true);
      this.soldierSprites = [];
      this.soldierSlotsByKey = {};
      this.resetUnitAttackTimers();

      const unitOrder = this.getUnitKeys();
      const total = this.getArmyTotal();

      unitOrder.forEach((unitKey, index) => {
        const config = this.unitConfigs[unitKey];
        const count = this.state[unitKey] ?? 0;
        const col = index % 3;
        const row = Math.floor(index / 3);
        const slot = this.add.container(col * 194, row * 108);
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
        this.fitText(name, config.name, 92);

        slot.add([icon, name, number, hit]);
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

      this.soldierCountLabel.setText(`ARMY ${total}`);
    }

    playUnitAnimation(slot, unitKey) {
      const baseX = slot.x + 18;
      const baseY = slot.y + 22;
      const attackFrame = this.getUnitAttackFrame(unitKey);

      switch (unitKey) {
        case "militia":
          this.spawnUnitEffect(attackFrame, baseX + 24, baseY + 8, 0xf8fafc, 1.55, {
            angle: -36,
            x: baseX + 64,
            y: baseY - 24,
          });
          break;
        case "archer":
          this.spawnUnitEffect(attackFrame, baseX + 18, baseY + 4, 0x93c5fd, 1.5, {
            x: baseX + 90,
            y: baseY - 6,
          });
          break;
        case "knight":
          this.tweens.add({
            targets: slot.icon,
            x: 8,
            duration: 120,
            yoyo: true,
            ease: "Quad.easeOut",
          });
          this.spawnUnitEffect(attackFrame, baseX + 18, baseY + 12, 0xf8fafc, 1.35, {
            scale: 1.7,
          });
          break;
        case "rogue":
          this.tweens.add({
            targets: slot.icon,
            alpha: 0.2,
            duration: 90,
            yoyo: true,
          });
          this.spawnUnitEffect(attackFrame, baseX + 36, baseY - 6, 0xfca5a5, 1.35, {
            angle: 24,
            x: baseX + 64,
            y: baseY - 20,
          });
          break;
        case "mage":
          this.spawnUnitEffect(attackFrame, baseX + 30, baseY + 8, 0xc084fc, 1.35, {
            x: baseX + 72,
            y: baseY - 28,
            scale: 1.75,
          });
          break;
        case "priest":
          this.spawnUnitEffect(attackFrame, baseX + 28, baseY + 8, 0xfef08a, 1.35, {
            x: baseX + 68,
            y: baseY - 30,
            scale: 1.7,
          });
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
          this.spawnUnitEffect(attackFrame, baseX + 44, baseY + 10, 0xfb7185, 1.15, {
            x: baseX + 74,
            y: baseY + 4,
            scale: 1.45,
          });
          break;
        case "warlock":
          this.spawnUnitEffect(attackFrame, baseX + 30, baseY + 10, 0xa78bfa, 1.3, {
            x: baseX + 76,
            y: baseY - 18,
            scale: 1.85,
          });
          break;
        case "paladin":
          this.tweens.add({
            targets: slot.icon,
            y: -4,
            duration: 120,
            yoyo: true,
            ease: "Sine.easeOut",
          });
          this.spawnUnitEffect(attackFrame, baseX + 26, baseY + 4, 0x7dd3fc, 1.55, {
            angle: -24,
            x: baseX + 72,
            y: baseY - 20,
            scale: 1.9,
          });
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
        warlock: frame(34, 12),
        paladin: frame(34, 8),
      };

      return attackFrames[unitKey] ?? this.uiFrames.sword;
    }

    createWeaponReward() {
      const pool = [
        { name: "IRON SWORD", icon: this.uiFrames.sword, tint: 0xe2e8f0, min: 4, max: 8 },
        { name: "HUNTER BOW", icon: this.uiFrames.bow, tint: 0x93c5fd, min: 5, max: 9 },
        { name: "MOON BLADE", icon: this.uiFrames.moonBlade, tint: 0xfbbf24, min: 7, max: 12 },
        { name: "WAR AXE", icon: this.uiFrames.axe, tint: 0xf87171, min: 8, max: 13 },
      ];

      const base = Phaser.Utils.Array.GetRandom(pool);
      const bonus = Phaser.Math.Between(base.min, base.max) + Math.floor(this.state.wave / 5);

      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: base.name,
        icon: base.icon,
        tint: base.tint,
        bonus,
      };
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

    getEquippedWeaponBonus() {
      return this.state.equippedWeapon?.bonus ?? 0;
    }

    storeWeaponReward(weapon) {
      this.state.inventory = [weapon, ...this.state.inventory].slice(0, 4);

      if (!this.state.equippedWeapon || weapon.bonus > this.state.equippedWeapon.bonus) {
        this.state.equippedWeapon = weapon;
      }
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

      const sellValue = Math.max(10, weapon.bonus * 12);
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
      const resurrections = this.state.resurrections + 1;

      this.resetRunState({
        essence,
        resurrections,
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
      this.pendingChestReward = reward;
      this.lootModalOpen = true;
      this.lootModal.setVisible(true);
      this.lootIcon.setFrame(reward.weapon.icon).setTint(reward.weapon.tint);
      this.fitText(this.lootNameText, reward.weapon.name, 420);
      this.fitText(this.lootStatText, `POWER +${reward.weapon.bonus}  GOLD +${this.formatNumber(reward.bonusGold)}`, 500);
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
      const config = this.unitConfigs[key];
      const priceCount = this.getUnitPriceCount(key);
      return Math.floor(config.baseCost * Math.pow(config.growth, priceCount));
    }

    getWeaponCost() {
      return Math.floor(45 * Math.pow(1.72, this.getUpgradePriceLevel("weapon")));
    }

    getDrumCost() {
      return Math.floor(80 * Math.pow(1.82, this.getUpgradePriceLevel("drum")));
    }

    getContractCost() {
      return Math.floor(120 * Math.pow(1.92, this.getUpgradePriceLevel("contract")));
    }

    getBannerCost() {
      return Math.floor(95 * Math.pow(1.82, this.getUpgradePriceLevel("banner")));
    }

    getResurrectionGain() {
      const waveLevel = Math.max(0, this.state.bestWave - 1);
      return Math.floor(waveLevel / 5);
    }

    getPermanentDamageMultiplier() {
      return 1 + this.state.essence * 0.1;
    }

    getUnitKeys() {
      return ["militia", "archer", "knight", "rogue", "mage", "priest", "berserker", "warlock", "paladin"];
    }

    getArmyTotal() {
      return this.getUnitKeys().reduce((sum, key) => sum + (this.state[key] ?? 0), 0);
    }

    getUnitAttackInterval(key) {
      const config = this.unitConfigs[key];
      return Math.max(0.18, config.attackSpeed * Math.pow(0.9, this.state.drumLevel));
    }

    getUnitDamage(key) {
      const count = this.state[key] ?? 0;

      if (count <= 0) {
        return 0;
      }

      const config = this.unitConfigs[key];
      const weaponShare = this.state.weaponLevel * 0.8 + this.getEquippedWeaponBonus() / Math.max(1, this.getArmyTotal());
      let perUnitDamage = config.power + weaponShare;

      if (key === "militia") {
        perUnitDamage += this.state.bannerLevel;
      } else if (key === "knight") {
        perUnitDamage += this.state.weaponLevel;
      } else if (key === "rogue") {
        perUnitDamage += this.state.drumLevel * 0.8;
      } else if (key === "mage") {
        perUnitDamage += this.state.weaponLevel * 1.3;
      } else if (key === "priest") {
        perUnitDamage += this.state.bannerLevel * 0.8 + this.state.contractLevel * 0.6;
      } else if (key === "berserker") {
        perUnitDamage += this.state.wave * 0.22;
      } else if (key === "warlock") {
        perUnitDamage += this.state.crystals * 1.6;
      } else if (key === "paladin") {
        perUnitDamage += this.state.bannerLevel + this.state.weaponLevel * 1.2;
      }

      const bossBonus = this.state.monster?.isBoss ? 1.08 : 1;
      return Math.max(1, Math.floor(count * perUnitDamage * bossBonus * this.getPermanentDamageMultiplier()));
    }

    getDps() {
      return this.getUnitKeys().reduce((sum, key) => {
        const count = this.state[key] ?? 0;

        if (count <= 0) {
          return sum;
        }

        return sum + this.getUnitDamage(key) / this.getUnitAttackInterval(key);
      }, 0);
    }

    resetUnitAttackTimers() {
      this.unitAttackTimers = {};
      this.getUnitKeys().forEach((key) => {
        this.unitAttackTimers[key] = this.getUnitAttackInterval(key);
      });
    }

    getGoldPerKill(multiplier = 1) {
      const base = 8 + this.state.wave * 3;
      const contract = 1 + this.state.contractLevel * 0.22;
      return Math.floor(base * contract * multiplier);
    }

    getMonsterDefinition(wave) {
      const isBoss = wave % 10 === 0;
      const family = this.monsterFamilies[Math.floor((wave - 1) / 3) % this.monsterFamilies.length];
      const index = (wave - 1) % family.frames.length;
      const name = isBoss
        ? `${family.title} BOSS`
        : family.names[(wave - 1) % family.names.length];
      const baseHealth = Math.floor(36 * Math.pow(1.21, wave - 1));
      const bossMultiplier = isBoss ? 6.5 : 1;

      return {
        name,
        family: family.title,
        frame: family.frames[index],
        tint: family.tint,
        scale: isBoss ? family.scale + 1.3 : family.scale,
        health: Math.floor(baseHealth * bossMultiplier),
        reward: this.getGoldPerKill(isBoss ? 5 : 1),
        isBoss,
      };
    }

    spawnMonster() {
      const monster = this.getMonsterDefinition(this.state.wave);
      this.state.bestWave = Math.max(this.state.bestWave, this.state.wave);
      this.state.monster = {
        ...monster,
        maxHealth: monster.health,
      };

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
      this.hpBarFill.width = 424 * ratio;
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
          x: 920,
          y: 568,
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
        .image(850 + Phaser.Math.Between(-60, 40), 540 + Phaser.Math.Between(-50, 40), "sheet", attackFrame)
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
          weapon: this.createWeaponReward(),
          bonusGold: Math.floor(reward * 0.5),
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
        this.pendingSpawn = this.time.delayedCall(500, () => {
          this.spawnMonster();
          if (chestReward) {
            this.openLootModal(chestReward);
          }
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
        this.state.warlock,
        this.state.paladin,
        this.state.weaponLevel,
        this.state.drumLevel,
        this.state.contractLevel,
        this.state.bannerLevel,
        this.state.essence,
        this.state.resurrections,
        this.state.monster?.health ?? 0,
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
      this.fitText(this.essenceLabel, `ESSENCE ${this.formatNumber(this.state.essence)}`, 120);

      this.shopButtons.forEach((button) => {
        const isUnit = ["militia", "archer", "knight", "rogue", "mage", "priest", "berserker", "warlock", "paladin"].includes(button.spec.key);
        const levelValue = isUnit
          ? (this.state[button.spec.key] ?? 0)
          : button.spec.key === "blade"
            ? this.state.weaponLevel
            : button.spec.key === "drum"
              ? this.state.drumLevel
              : button.spec.key === "contract"
                ? this.state.contractLevel
                : this.state.bannerLevel;

        const levelLabel = isUnit ? "COUNT" : "LVL";
        const descWidth = button.compact ? button.widthValue - 70 : button.widthValue - 100;
        const levelWidth = button.compact ? 54 : 120;
        const priceWidth = button.compact ? 48 : 100;
        this.fitText(button.descriptionText, button.spec.description, descWidth);
        this.fitText(
          button.levelText,
          button.spec.key === "resurrection"
            ? `GAIN ${this.formatNumber(this.getResurrectionGain())}`
            : `${levelLabel} ${this.formatNumber(levelValue)}`,
          levelWidth
        );
        this.fitText(
          button.priceText,
          button.spec.key === "resurrection"
            ? `BONUS ${Math.floor((this.getPermanentDamageMultiplier() - 1) * 100)}%`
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
        this.fitText(slot.label, `POWER +${weapon.bonus}`, 348);
        slot.bg.setStrokeStyle(2, this.state.equippedWeapon?.id === weapon.id ? weapon.tint : 0x475569, 0.9);
      });
    }

    formatNumber(value) {
      const numeric = Number(value);

      if (numeric < 1000) {
        return `${Math.floor(numeric)}`;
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
      const payload = {
        gold: this.state.gold,
        crystals: this.state.crystals,
        kills: this.state.kills,
        wave: this.state.wave,
        bestWave: this.state.bestWave,
        militia: this.state.militia,
        archer: this.state.archer,
        knight: this.state.knight,
        rogue: this.state.rogue,
        mage: this.state.mage,
        priest: this.state.priest,
        berserker: this.state.berserker,
        warlock: this.state.warlock,
        paladin: this.state.paladin,
        weaponLevel: this.state.weaponLevel,
        drumLevel: this.state.drumLevel,
        contractLevel: this.state.contractLevel,
        bannerLevel: this.state.bannerLevel,
        essence: this.state.essence,
        resurrections: this.state.resurrections,
        soundVolume: this.state.soundVolume,
        musicVolume: this.state.musicVolume,
        consumedReincarnationNonces: this.state.consumedReincarnationNonces,
        unitPriceCounts: this.state.unitPriceCounts,
        upgradePriceLevels: this.state.upgradePriceLevels,
        inventory: this.state.inventory,
        equippedWeapon: this.state.equippedWeapon,
        savedAt: Date.now(),
      };

      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
        this.lastSaveTime = payload.savedAt;
      } catch (_) {
        if (this.saveStatusLabel) {
          this.saveStatusLabel.setText("SAVE BLOCKED");
          this.saveStatusLabel.setTintColor(0xf87171);
        }
      }
    }

    loadGame() {
      try {
        const raw = localStorage.getItem(SAVE_KEY);

        if (!raw) {
          return null;
        }

        const parsed = JSON.parse(raw);

        if (parsed && typeof parsed === "object" && typeof parsed.soldiers === "number" && typeof parsed.militia !== "number") {
          parsed.militia = parsed.soldiers;
        }

        return parsed && typeof parsed === "object" ? parsed : null;
      } catch (_) {
        return null;
      }
    }

    resetRunState(overrides = {}) {
      this.state = {
        ...this.defaultState,
        ...overrides,
        monster: null,
      };
      this.state.unitPriceCounts = overrides.unitPriceCounts ?? this.deriveUnitPriceCounts(this.state);
      this.state.upgradePriceLevels = overrides.upgradePriceLevels ?? this.deriveUpgradePriceLevels(this.state);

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

      if (this.lootModalOpen || this.settingsModalOpen) {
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
})();
