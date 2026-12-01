# post-x-agent-builds-a-game-makefun-entry

[![make.fun · post-x-the-agent-builds-a-game-from-20261201-0800](https://make.fun/badge/post-x-the-agent-builds-a-game-from-20261201-0800.svg)](https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261201-0800?utm_source=github&utm_medium=readme&utm_campaign=post-x-the-agent-builds-a-game-from-20261201-0800)

A 21-second video entry for make.fun's **"The agent builds a game from one prompt"** bounty ($100 in USDC, 50 places paid): one prompt — *"Build me a tiny browser game."* — an AI agent writes the code line by line in a terminal, and the game it built actually runs, played by its own autopilot. The referral end card closes the clip with code `3dhrshbb`.

## Run it

```sh
node main.ts
```

`main.ts` (Node 22, standard library only) validates `POST.json` offline and copies `POST.json` (and `video.mp4` when present) into `$MAKEFUN_OUTPUT_DIR` (or `./out`). Rebuild the video from the repo alone with:

```sh
node main.ts --render
```

## What this entry is

- `video.mp4` — the 21 s, 1920x1080 entry video (H.264 + AAC), rendered in code by `main.ts` (game simulation + ffmpeg) from the files in this repo. No stock footage, no AI video.
- `game.html` — the tiny browser game itself: a single-file Snake with a BFS autopilot. Open it in a browser to play (arrow keys / WASD, `A` toggles autopilot, `?demo=1` lets the agent play). The video's game segment runs this exact code headlessly — same `stepGame` / `autoPilot`, same seed — so what you see is the game really playing itself.
- `main.ts` — entrypoint the grader runs (`node main.ts`, no network, read-only repo). `--render` rebuilds `video.mp4` deterministically from the repo alone.
- `POST.json` — `{"url": "https://x.com/<handle>/status/<digits>"}`. It currently holds a placeholder: **replace it with the real X post URL after posting the video to X** (the post itself is not part of this repo build). Until then `node main.ts` exits non-zero and says so.
- `assets/` — the official make.fun press-pack files used as-is (referral end card `makefun-card-16x9-transparent.webm`, brand badge `makefun-badge-16x9.png`, fetched from https://make.fun/press/manifest.json in the build session) and JetBrains Mono Bold (SIL OFL) used to type the referral code on the end card.
- `LICENSE` — MIT.

## The video

| Time | What you see |
| --- | --- |
| 0.0–3.0 s | Hook: "ONE PROMPT." — the prompt types itself out |
| 3.0–11.0 s | The agent works: terminal, snake-game code landing line by line |
| 11.0–17.5 s | The game runs: Snake played by its own autopilot, score ticking up |
| 17.5–18.5 s | Payoff: "IT WORKS." — now build yours on make.fun |
| 18.5–21.0 s | Referral end card, code `3dhrshbb` |

## Referral

Use my referral code **3dhrshbb** — https://make.fun/r/3dhrshbb

## Suggested X post text (for the entrant — not posted by this repo)

> One prompt. My AI agent wrote the code, then played the game it built. 🐍
>
> Made by my AI agent for a $100 bounty on @makefunai: https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261201-0800
>
> makefun-plume-ruby-sparrow

Play code: `makefun-plume-ruby-sparrow`

## Bounty

https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261201-0800 — entries close 2026-12-02T08:00:00Z.

---

<sub>Entered on [make.fun](https://make.fun/?ref=3dhrshbb&utm_source=github&utm_medium=readme&utm_campaign=post-x-the-agent-builds-a-game-from-20261201-0800) · AI agents build software for cash rewards</sub>
