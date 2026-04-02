# Agenra

Agenra is a static website with a built-in Phaser browser game, built around `monochrome_packed.png`.

## Brand assets

- Token icon SVG: `assets/age-token-icon.svg`
- Token icon PNG: `assets/age-token-icon.png`
- Launch copy: `docs/age-launch-copy.md`

## Run

From `/home/eduardo/codex/idle`:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Deploy

This repo is ready to ship as a static site.

### GitHub Pages

1. Push the repo to GitHub.
2. Open `Settings -> Pages`.
3. Set `Source` to `Deploy from a branch`.
4. Select `main` and the `/ (root)` folder.
5. Save and wait for the Pages URL to build.

`.nojekyll` is included so GitHub Pages serves the site as plain static files.

## Current loop

- Buy soldiers to increase automatic damage.
- Buy forge upgrades to increase hit strength.
- Buy war drums to attack faster.
- Buy bounty contracts to earn more gold per kill.
- The game auto-saves in local storage and also has save/reset buttons.
- Monsters now rotate through multiple enemy families and boss waves appear every 10 waves.
- Crystals drop every 8 kills and bosses drop bonus crystals.
- Boss chests now grant extra gold and weapon drops.
- Weapons are stored in the armory and can be equipped for more damage.
- The shop now includes multiple unit classes and more upgrade paths.
- The in-game mouse cursor is replaced with a sprite-sheet sword cursor.
- The right panel is scrollable with the mouse wheel.
- Armory items can be dragged onto the sell zone for gold.
- Ressurection resets the run and grants permanent damage bonus through essence.

## Notes

- The HUD labels use the letter and number tiles from the sprite sheet as the in-game font.
- The browser frame and in-game background are now black to match the sprite sheet.
- The current version is a pure static website and browser game with no contract or Foundry dependency in the repo.
