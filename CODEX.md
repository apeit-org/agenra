# CODEX Memory

## Project

- Name: Agenra
- Type: browser idle game
- Engine: Phaser 3 loaded from CDN in `index.html`
- Entry points:
  - `index.html`
  - `src/game.js`
  - `src/style.css`

## Run

From the project root:

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000`.

## Current Game Loop

- Buy units to increase automatic damage.
- Buy upgrades for damage, attack speed, and rewards.
- Fight rotating enemy families with boss waves.
- Collect gold, crystals, weapons, and essence.
- Use resurrection to reset progress for permanent damage scaling.

## Assets

- Main sprite sheet: `monochrome_packed.png`
- Favicon: `favicon.png`
- Extra image present in repo: `Imagem colada.png`

## Implementation Notes

- Save key in local storage: `idle-legion-save-v2`
- Auto-save interval: `5000` ms
- The game uses sprite-sheet glyphs for HUD text instead of normal DOM fonts.
- The page shell is simple static HTML/CSS with Phaser rendering into `#game-root`.

## Working Notes

- This is a plain static web project with no package manager or build step.
- The current repo did not start as a git repository; initialize and branch from here.
- If adding tooling later, keep the zero-build local workflow working unless there is a reason to change it.
