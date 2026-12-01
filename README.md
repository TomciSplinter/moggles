# MOGGLES · 1,000,000

PS2-style 3D site built with three.js + Vite.

How it plays: the intro types 1,000,000 into the staking screen, Moggles climbs out of the CRT and sits down at the desk.
ENTER (or scroll) dives into the screen. After that the site is one VHS tape: scrolling scrubs the action of the
current channel forward and back, and scrolling past the end of a channel cuts to the next one
(bedroom, backrooms, trench, the block, 3 AM). Arrow keys and the nav play to the next stop on their own.

## Run locally
```
npm install
npm run dev
```

## Deploy on Vercel
Import the repo in Vercel. It detects Vite automatically (build `npm run build`, output `dist`).

## Edit the brand
Name, ticker, contract address and links live in the `CONFIG` block at the top of `src/main.js`.
Assets (models, textures, music, memes) are in `public/a/`. All character clips live in `public/a/anims.json`.
Each channel's timeline (clips, camera keys, captions, cues) is in `src/world.js`.
