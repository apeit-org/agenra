# Agenra

Simple Phaser browser idle game built around `monochrome_packed.png`.

## Run

From `/home/eduardo/codex/idle`:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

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
- The current version is a pure browser game. Web3 hooks can be layered on later without changing the core combat loop.
