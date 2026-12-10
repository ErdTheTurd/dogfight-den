# Dogfight Den

An original top-down dogfight for the browser. You fly a plane that never stops moving. Bank to steer and burn to close or escape. The sky has no edge: fly in any direction for as long as you like, and the fight comes with you. Crates change your guns for a few seconds. Other pilots have habits: some hunt, some dodge, some grab crates, some run.

The name, the ink-and-gouache chart, the planes, and the sounds are original. Nothing here is taken from another dogfight game. Sound is synthesized in the browser. The type is self-hosted: [Gloock](https://github.com/duartp/gloock) for the titles and [Kalam](https://github.com/googlefonts/kalam) for the instruments, both under the SIL Open Font License (see `public/licenses/`).

## Play

```bash
npm install
npm run dev
```

Then open the URL Vite prints (the site uses relative asset paths).

A production build is `npm run build` (output in `dist/`). `npm run build:preview` writes the same build into `preview/` for a raw-file review.

| Input | Action |
| --- | --- |
| Mouse, or drag on a touch screen | Steer toward the pointer |
| Click, hold, Space, W, or the Burn button | Burn (a short burst of speed) |
| S, Down, right click, or the Brake button | Brake and turn tighter |
| A D or Left Right | Bank |
| Guns | Fire on their own |

A call sign is stored in `localStorage` on this machine, along with your best score and whether sound is muted. Coins, owned liveries, owned kits, and the equipped loadout live in a separate versioned record (`dogfight-den-hangar`). There is no account, no shop that takes money, no chat, and no other data.

Adding `?qa=coins` to the page URL grants 1000 coins for that load only. Nothing from a QA session is written: purchases, the equipped loadout, and coins stay in memory until the page reloads. The hangar shows a small “QA, not saved” note.

`prefers-reduced-motion` turns off screen shake, shortens trails, and cuts the particle count.

## GitHub Pages

Pages is a Vite build with `base: './'`, so the asset paths stay relative. That same build works on GitHub Pages and on a raw preview such as githack.

`.github/workflows/pages.yml` builds from source on every push to `main` (`npm ci`, `npm run build`) and deploys the `dist/` folder with `actions/upload-pages-artifact` and `actions/deploy-pages`.

In the repository settings, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. Do not use **Deploy from a branch**. A branch deploy serves the raw `index.html`, which is the Vite source page, and the game stays blank.

The `preview/` folder is a built copy committed for review. It is not what Pages publishes. A pinned preview looks like:

`https://rawcdn.githack.com/ErdTheTurd/dogfight-den/<commit-sha>/preview/index.html`

## Layout

Rendering, input, and the simulation do not share duties, so a peer-to-peer host can be added later without rewriting the view:

- `js/sim.js` is the authoritative world. It has no DOM and no canvas.
- `js/ai.js` steers bots. Personalities are weights, not random wandering.
- `js/input.js` samples the keyboard, mouse, and touch into one command.
- `js/session.js` is the only object that steps the world. A future host would replace it, ship those commands, and broadcast snapshots.
- `js/render.js` draws. `js/ink.js` is the hand-inked linework. Particles and shake live in the renderer.
- `js/ui.js` is the paper HUD. `js/audio.js` synthesizes every sound.

`tools/smoke.mjs` runs a headless sortie (`node tools/smoke.mjs`) and checks that planes stay finite, guns cycle, kills credit, and crates apply. It also flies two minutes in a straight line on full upgrades and checks that nothing turns you back, the local coordinates stay small, bots and crates keep up, and the bots still fight a billion units from Home.

## The endless sky

- **No edge.** There is no wall, no out-of-bounds damage, and no pushback.
- **Floating origin.** The sim keeps positions near local (0, 0). When the player is 3 chunks (3072 units) out on an axis, every position shifts back by whole chunks and `chunkX`/`chunkY` record where local (0, 0) sits in the endless sky. Numbers stay small, so nothing jitters however far you fly. The renderer moves its camera and particles by the same amount, so the shift cannot be seen.
- **The map.** `paintGround` in `js/ink.js` draws 1024-unit chunks seeded by their index: field patches, ponds, contour hills, hatched plots, trees, villages, and tracks that join from chunk to chunk. Nothing is stored, so the same place always looks the same and memory does not grow. The ground moves at 0.82 of the camera's speed, under the planes and clouds. Faint sector lines carry chart names like `E3 N2`, and a compass rose marks Home.
- **The fight follows you.** Bots respawn just off screen, 650 to 1300 units out. Bots that fall more than 2100 units behind are moved ahead of you, and bots more than 800 units out fly faster until they catch up. Past 1200 units they turn back toward you. Crates spawn around you and are cleared once they are left far behind. The 24 clouds wrap inside a square that follows you.
- **Radar.** The radar is centred on you with north up and a range of 2200 units. It shows bots, crates, and the leader (circled; the house ace before anyone scores). Pilots out of range sit on the rim as ticks. On phones it sits above the Burn button. Edge arrows always include the leader, who also wears a small inked crown.
