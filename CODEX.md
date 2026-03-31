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
- Unit roster now extends beyond the base five classes; the army panel and shop support a larger roster.
- The roster target is currently nine player units.
- Ascension actions should live in their own section instead of being mixed into standard upgrades.
- Animal sprites are allowed in the game only as enemies, not as UI/cursor/effect sprites.

## Assets

- Main sprite sheet: `monochrome_packed.png`
- Favicon: `favicon.png`
- Extra image present in repo: `Imagem colada.png`
- AGE token branding should reuse `favicon.png` as the visible token logo in the site UI and as the hosted image URL for explorer/listing metadata.
- Deployment docs should favor one explicit path over abstract hosting advice: GitHub Pages from the repo root with `.nojekyll`, custom-domain setup on `agenra.xyz`, and exact Base Sepolia faucet/network steps.
- The wallet panel should keep the web3 UX minimal for players; do not expose internal fee values in the visible frontend unless there is a concrete gameplay reason.
- Base docs links can move; the deployment guide should always include a manual Base Sepolia fallback with the raw network values so setup does not depend on one changing docs URL.
- Claim pricing is now oracle-based: the contract derives the required wei amount for a fixed 1-cent USD target from an ETH/USD feed with stale-price protection, and the frontend should keep using the view function without showing the fee publicly.
- Current Base mainnet example feed for the oracle-based claim price is Chainlink ETH/USD at `0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70`; treat it as mainnet-only and do not reuse it for Base Sepolia.
- `.env.example` should be a fill-in template with comments and a ready-to-paste deploy command so the required shell variables are obvious before running `forge create`.

## Implementation Notes

- Save key in local storage: `idle-legion-save-v2`
- Auto-save interval: `5000` ms
- The game uses sprite-sheet glyphs for HUD text instead of normal DOM fonts.
- The page shell is simple static HTML/CSS with Phaser rendering into `#game-root`.
- The stage also includes decorative NPC sprites for world flavor.
- The top HUD and armory need generous spacing because late-game values and weapon names quickly overflow compact cards.
- Unit combat is now intended to run on per-class timers instead of one shared army timer so each class can animate and hit at its own speed.
- HUD stat cards should not render decorative overlay boxes behind the value text.
- Sprite-font rendering benefits from per-glyph advance widths instead of full-tile spacing.
- Interactive UI should expose hover tooltips for units, upgrades, armory items, sell/equip actions, and other important buttons so the game explains itself in-place.
- Tooltip panels need generous width and wrapped sprite-font lines so long explanatory text stays inside the box.
- Tooltip readability is better with near-full-size sprite-font body text and a wide panel; increase the box before shrinking the text.
- Tooltip sizing should be driven by the wrapped content with enough available line slots; avoid small fixed-height assumptions.
- Tooltip frame width should also follow the measured wrapped text so the outer border does not leave a large empty overhang.
- Audio is generated in-code for now: keep attack and menu click sounds low-volume and chip-like, and persist `soundVolume` / `musicVolume` in save data through the config menu.
- The shop header controls should live above the scrollable shop content so scrolling never steals clicks from config/save/reset, and combat simulation should continue from a real-time clock while the tab remains open in the background.
- The shop header needs its own non-scrolling layout band; keep status text below the action buttons and start the scroll viewport beneath that header.
- Music now comes from `Idle Crown Circuit.mp3`; start it on first interaction, tie it to `musicVolume`, and use wall-clock catch-up plus hidden-tab silent simulation so the run continues while the game stays open.
- Web3 layer now exists in three parts: a self-contained Foundry contract in `contracts/src/AgenraToken.sol`, a static wallet panel in `src/web3.js`, and a game-side `agenra:web3-reincarnate` hook that resets price counters without deleting units.
- Security note: the contract and burn receipt verification can be hardened, but the browser game remains client-side state; true anti-cheat requires authoritative backend or on-chain gameplay state, not just frontend checks.
- Current hardening: claim fees are accumulated and withdrawn separately, and reincarnation burns now carry a nonce so the game can reject replayed burn receipts.
- The deployment guide should include an explicit frontend publish flow: set the deployed token address, verify locally, upload the static root unchanged, and test wallet behavior again on the live HTTPS domain.
- Boss weapon rewards must not be lost during silent/background simulation; if a boss dies while the tab is hidden or unfocused, auto-claim the chest reward instead of discarding it.
- Background boss loot should surface when the player returns: use the existing status area plus short floating text instead of silently storing rewards with no feedback.

## Working Notes

- This is a plain static web project with no package manager or build step.
- The project is now a git repository on `main`.
- If adding tooling later, keep the zero-build local workflow working unless there is a reason to change it.
- Workflow rule: make a git commit before starting a new requested batch of edits.
