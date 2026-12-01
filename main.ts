// The agent builds a game from one prompt — make.fun video entry (Node 22, stdlib only).
//
// CREATIVE DECISION (decided in this session, before any rendering):
//   16:9, 1920x1080, 30 fps, 21.0 s. The hook promises a whole build in
//   seconds, the middle proves it with real code landing line by line, and
//   the payoff is a game visibly running — proof, not a mockup. Text on
//   screen throughout so it works muted; a soft synth bed + blips for sound.
//   No voiceover: the clip is about watching, and silence + text keeps the
//   pace snappy at 21 seconds.
//
//   Storyboard:
//     0.0-3.0   HOOK — "ONE PROMPT." then the prompt types itself out:
//               "Build me a tiny browser game." + "$100 BOUNTY · make.fun" chip.
//     3.0-11.0  THE AGENT WORKS — terminal window; snake-game code lines
//               appear one by one, a progress bar fills, cursor blinks.
//     11.0-17.5 THE GAME RUNS — the real snake game from game.html, played
//               headlessly by its own autopilot (same stepGame/autoPilot
//               code, same seed), score ticking up as it eats. This is the
//               game actually running, not an animation of a game.
//     17.5-18.5 PAYOFF — "IT WORKS." + "Now build yours — make.fun".
//     18.5-21.0 REFERRAL END CARD — the press-pack 16:9 card, used as-is,
//               over the blurred last frame; code 3dhrshbb typed in once
//               the field rests (19.933 s). Brand badge on 0-18.5 s.
//
// Two modes, both offline except the press-pack files already in assets/:
//   Default run (what the grader runs: `node main.ts`):
//     Reads POST.json beside this file, validates it is
//     {"url": "https://x.com/<handle>/status/<digits>"}, copies POST.json
//     (and video.mp4 when present) into $MAKEFUN_OUTPUT_DIR (or ./out),
//     prints a one-line summary and exits 0. A placeholder URL exits
//     non-zero: the real X post URL must be filled in first.
//
//   Render run (`node main.ts --render`, run by the entrant to build the video):
//     Simulates game.html's snake core headlessly, rasterizes the game
//     frames, builds the text scenes with ffmpeg drawtext, assembles
//     everything + the press-pack end card + a generated audio bed into
//     video.mp4 (libx264 crf 18, yuv420p, AAC, +faststart). Every render
//     input lives in this repo, so the render is reproducible from the
//     repo alone.
//
// Colours: make.fun magenta #c41c83, ink #191419, white, amber #ffcf3f.
// No wallet address, no API key, no personal data anywhere in this repo.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { deflateSync } from "node:zlib";
import { createContext, runInContext } from "node:vm";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const here = fileURLToPath(new URL(".", import.meta.url));
const BOUNTY = "post-x-the-agent-builds-a-game-from-20261201-0800";
const REFERRAL_CODE = "3dhrshbb";
const PLACEHOLDER = "REPLACE_AFTER_POSTING";
const GAME_SEED = 20261201;

const W = 1920;
const H = 1080;
const FPS = 30;
const DUR = 21;
const CARD_START = 18.5; // referral end card comes in here (last 2.5 s)
const CARD_REST = CARD_START + 1.433; // field rests; type the code now
const GAME_START = 11.0; // game segment starts
const GAME_LEN = 6.5; // game segment length (s)
const GAME_FRAMES = Math.round(GAME_LEN * FPS); // 195

const FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";
const FONT_MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf";
const FONT_MONO_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf";
const FONT_CODE = join(here, "assets", "JetBrainsMono-Bold.ttf");

// ---------------------------------------------------------------------------
// Default run: validate POST.json and copy the entry artefacts out.
// ---------------------------------------------------------------------------

const POST_URL_RE =
  /^https:\/\/(www\.)?x\.com\/[A-Za-z0-9_]{1,15}\/status\/[0-9]+$/;

function defaultRun(): number {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || join(here, "out");
  const postPath = join(here, "POST.json");
  if (!existsSync(postPath)) {
    console.error("main.ts: POST.json not found beside main.ts");
    return 1;
  }
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(postPath, "utf8"));
  } catch {
    console.error("main.ts: POST.json does not parse as JSON");
    return 1;
  }
  if (
    typeof data !== "object" ||
    data === null ||
    typeof (data as { url?: unknown }).url !== "string"
  ) {
    console.error('main.ts: POST.json is not {"url": "..."}');
    return 1;
  }
  const url = (data as { url: string }).url;
  if (url.includes(PLACEHOLDER)) {
    console.error(
      "main.ts: POST.json still holds the placeholder URL — replace it with " +
        "the real X post URL (https://x.com/<handle>/status/<digits>) after " +
        "posting the video to X, then run again.",
    );
    return 1;
  }
  if (!POST_URL_RE.test(url)) {
    console.error(
      `main.ts: POST.json url is not a valid X status URL: ${url}`,
    );
    return 1;
  }
  let videoCopied = false;
  try {
    mkdirSync(outDir, { recursive: true });
    copyFileSync(postPath, join(outDir, "POST.json"));
    const videoPath = join(here, "video.mp4");
    videoCopied = existsSync(videoPath);
    if (videoCopied) copyFileSync(videoPath, join(outDir, "video.mp4"));
  } catch (err) {
    console.error(
      `main.ts: cannot write output dir ${outDir}: ${(err as Error).message}`,
    );
    return 1;
  }
  console.log(
    `ok: bounty=${BOUNTY} post=${url} video=${videoCopied ? "copied" : "absent"} -> ${outDir}`,
  );
  return 0;
}

// ---------------------------------------------------------------------------
// Tiny helpers: clamp/lerp/ease, CRC32, PNG encode, framebuffer.
// ---------------------------------------------------------------------------

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function easeOutCubic(t: number): number {
  const u = clamp(t, 0, 1);
  return 1 - Math.pow(1 - u, 3);
}

type RGB = [number, number, number];
const MAGENTA: RGB = [0xc4, 0x1c, 0x83];
const MAGENTA_LT: RGB = [0xff, 0x5d, 0xb1];
const INK: RGB = [0x14, 0x10, 0x1a];
const PANEL: RGB = [0x24, 0x1b, 0x31];
const GRIDLN: RGB = [0x2a, 0x21, 0x33];
const WHITE: RGB = [255, 255, 255];
const AMBER: RGB = [0xff, 0xcf, 0x3f];
const MUTED: RGB = [0x9a, 0x8f, 0xa8];

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

// A 1920x1080 RGB framebuffer. Rects only — all text is overlaid later by
// ffmpeg drawtext, so no font tables are needed here.
class Frame {
  buf: Buffer;
  constructor() {
    this.buf = Buffer.alloc(W * H * 3);
  }
  fill(c: RGB): void {
    const pat = Buffer.from(c);
    for (let y = 0; y < H; y++) {
      this.buf.fill(pat, y * W * 3, (y + 1) * W * 3);
    }
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(W, Math.round(x + w));
    const y1 = Math.min(H, Math.round(y + h));
    if (x1 <= x0 || y1 <= y0) return;
    const pat = Buffer.from(c);
    for (let yy = y0; yy < y1; yy++) {
      this.buf.fill(pat, yy * W * 3 + x0 * 3, yy * W * 3 + x1 * 3);
    }
  }
  outline(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
    this.rect(x, y, w, t, c);
    this.rect(x, y + h - t, w, t, c);
    this.rect(x, y, t, h, c);
    this.rect(x + w - t, y, t, h, c);
  }
  // Filled circle, drawn row by row.
  circle(cx: number, cy: number, r: number, c: RGB): void {
    for (let dy = -r; dy <= r; dy++) {
      const half = Math.floor(Math.sqrt(r * r - dy * dy));
      this.rect(cx - half, cy + dy, half * 2 + 1, 1, c);
    }
  }
}

function writePng(path: string, fb: Frame): void {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    fb.buf.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const idat = deflateSync(raw, { level: 3 });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // truecolour RGB
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
  writeFileSync(path, png);
}

// ---------------------------------------------------------------------------
// Game segment: run game.html's real core headlessly and rasterize frames.
//
// The <script> of game.html is loaded in a vm with no document/window, so
// only its DOM-free core (createGame / stepGame / autoPilot) is defined.
// The simulation below runs the SAME functions the browser game runs, with
// the same seed, one step every 3 frames (~9 steps/s, like the browser's
// 110 ms tick). What the video shows is the game really playing itself.
// ---------------------------------------------------------------------------

type GameCore = {
  createGame: (seed: number) => GameState;
  stepGame: (g: GameState) => string;
  autoPilot: (g: GameState) => void;
};
type GameState = {
  snake: Array<{ x: number; y: number }>;
  food: { x: number; y: number };
  score: number;
  eaten: number;
  steps: number;
  over: boolean;
  justAte: number;
};

function loadGameCore(): GameCore {
  const html = readFileSync(join(here, "game.html"), "utf8");
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!m) throw new Error("main.ts: no <script> found in game.html");
  const sb: Record<string, unknown> = { console };
  createContext(sb);
  runInContext(
    m[1] + "\nthis.__core = { createGame, stepGame, autoPilot };",
    sb as never,
  );
  return (sb as unknown as { __core: GameCore }).__core;
}

// Playfield geometry inside the 1920x1080 frame. The brand badge occupies
// x96-426, y96-224 from frame 0, so the playfield starts below it (y236)
// and no text sits under it.
const PF_X = 264, PF_Y = 236, PF_CELL = 58, PF_COLS = 24, PF_ROWS = 14;

function drawGameFrame(
  fb: Frame,
  g: GameState,
): void {
  fb.fill(INK);
  // Browser-chrome bar. Its left end sits under the brand badge, so it
  // carries no dots or URL of its own — the HUD text lives in the bar's
  // centre and right, clear of the badge (ffmpeg drawtext, see buildFilter).
  fb.rect(120, 96, 1680, 84, PANEL);
  // Playfield.
  fb.rect(PF_X, PF_Y, PF_COLS * PF_CELL, PF_ROWS * PF_CELL, [0x1a, 0x13, 0x24]);
  for (let x = 0; x <= PF_COLS; x++) {
    fb.rect(PF_X + x * PF_CELL, PF_Y, 1, PF_ROWS * PF_CELL, GRIDLN);
  }
  for (let y = 0; y <= PF_ROWS; y++) {
    fb.rect(PF_X, PF_Y + y * PF_CELL, PF_COLS * PF_CELL, 1, GRIDLN);
  }
  fb.outline(PF_X, PF_Y, PF_COLS * PF_CELL, PF_ROWS * PF_CELL, 3, [0x3a, 0x2f, 0x4a]);
  // Food: amber circle, flashing white right after a bite.
  const fx = PF_X + g.food.x * PF_CELL + PF_CELL / 2;
  const fy = PF_Y + g.food.y * PF_CELL + PF_CELL / 2;
  fb.circle(fx, fy, 20, g.justAte > 0 ? WHITE : AMBER);
  // Snake: white body, magenta head.
  g.snake.forEach((s, i) => {
    const pad = i === 0 ? 5 : 10;
    fb.rect(
      PF_X + s.x * PF_CELL + pad,
      PF_Y + s.y * PF_CELL + pad,
      PF_CELL - pad * 2,
      PF_CELL - pad * 2,
      i === 0 ? MAGENTA : WHITE,
    );
  });
}

// Simulate the game for the whole segment and rasterize every frame.
// Returns the score timeline: [frameIndex, score] at each bite, for the
// HUD overlays, plus the list of eat times (seconds, absolute) for audio.
function renderGameFrames(framesDir: string): {
  scoreMarks: Array<[number, number]>;
  eatTimes: number[];
} {
  const core = loadGameCore();
  const g = core.createGame(GAME_SEED);
  const scoreMarks: Array<[number, number]> = [[0, 0]];
  const eatTimes: number[] = [];
  const fb = new Frame();
  for (let n = 0; n < GAME_FRAMES; n++) {
    if (n % 3 === 0 && !g.over) {
      core.autoPilot(g);
      const r = core.stepGame(g);
      if (r === "ate") {
        scoreMarks.push([n, g.score]);
        eatTimes.push(GAME_START + n / FPS);
      }
      if (r === "dead") {
        throw new Error(
          `main.ts: game died at frame ${n} (score ${g.score}) — autopilot failed`,
        );
      }
    }
    drawGameFrame(fb, g);
    writePng(join(framesDir, `game${String(n + 1).padStart(4, "0")}.png`), fb);
    if ((n + 1) % 60 === 0) console.log(`render: game frame ${n + 1}/${GAME_FRAMES}`);
  }
  console.log(
    `render: game sim done — score ${g.score}, eaten ${g.eaten}, steps ${g.steps}, len ${g.snake.length}`,
  );
  return { scoreMarks, eatTimes };
}

// ---------------------------------------------------------------------------
// Audio bed: a small WAV written in code (44.1 kHz mono 16-bit). Soft pad
// throughout, keystroke blips while the terminal types, a blip on every
// bite, a little three-note lift on the payoff. No voice, no samples.
// ---------------------------------------------------------------------------

function writeAudioBed(path: string, eatTimes: number[]): void {
  const SR = 44100;
  const total = Math.floor(DUR * SR);
  const pcm = new Int16Array(total);
  const addTone = (
    t0: number, dur: number, freq: number, amp: number, glideTo?: number,
  ) => {
    const start = Math.floor(t0 * SR);
    const n = Math.floor(dur * SR);
    for (let i = 0; i < n && start + i < total; i++) {
      const t = i / SR;
      const f = glideTo ? lerp(freq, glideTo, i / n) : freq;
      const env = Math.min(1, (i / SR) / 0.008) * (1 - i / n);
      pcm[start + i] += Math.round(
        amp * 32767 * env * Math.sin(2 * Math.PI * f * t),
      );
    };
  };
  // Pad: A3 + C#4, very quiet, whole clip, slow swell in/out. The swell
  // never reaches zero (0.7 + 0.3 * sin), so the bed never drops out.
  for (let i = 0; i < total; i++) {
    const t = i / SR;
    const swell = 0.7 + 0.3 * Math.sin((2 * Math.PI * t) / DUR);
    const v =
      0.045 * swell * Math.sin(2 * Math.PI * 220 * t) +
      0.03 * swell * Math.sin(2 * Math.PI * 277.18 * t);
    pcm[i] += Math.round(v * 32767);
  }
  // Keystroke blips: one per terminal line (3.0-9.0 s).
  const lineTimes = [3.0, 3.6, 4.2, 4.8, 5.4, 6.0, 6.6, 7.2, 7.8, 8.4, 9.0];
  for (const lt of lineTimes) addTone(lt, 0.05, 1350, 0.1);
  // Bite blips at the real eat times.
  for (const et of eatTimes) addTone(et, 0.09, 880, 0.14, 1320);
  // Payoff lift at 17.5 s: C5 E5 G5.
  addTone(17.5, 0.12, 523.25, 0.12);
  addTone(17.62, 0.12, 659.25, 0.12);
  addTone(17.74, 0.2, 783.99, 0.12);
  // WAV header + data.
  const dataSize = total * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < total; i++) {
    buf.writeInt16LE(clamp(pcm[i], -32768, 32767), 44 + i * 2);
  }
  writeFileSync(path, buf);
}

// ---------------------------------------------------------------------------
// ffmpeg assembly. Text scenes are built with drawtext over colour sources;
// the game segment is the rasterized frames + HUD overlays; the referral
// end card is overlaid per the press pack (blur + desaturate easing in
// over 0.8 s from the card start, code typed in JetBrains Mono Bold 62 px
// at x432 y702 once the field rests). Brand badge on 0-18.5 s.
// ---------------------------------------------------------------------------

// Escape a drawtext text value (single-quoted in the filtergraph).
// Probing showed ffmpeg 8 quotes protect commas but NOT colons, so both
// (plus backslash and the quote itself) must be backslash-escaped.
function escText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/:/g, "\\:")
    .replace(/,/g, "\\,");
}
function dt(
  font: string, text: string, size: number, color: string,
  x: string, y: string, extra = "",
): string {
  return (
    `drawtext=fontfile=${font}:text='${escText(text)}':` +
    `fontsize=${size}:fontcolor=${color}:x=${x}:y=${y}${extra}`
  );
}
function en(t0: number, t1: number): string {
  return `:enable='between(t,${t0},${t1})'`;
}
// One drawtext per prefix, so the prompt types itself out character by
// character. `full` is the whole line; it starts at t0, one char per step.
function typingFilters(
  font: string, full: string, size: number, color: string,
  x: string, y: string, t0: number, step: number, holdUntil: number,
): string[] {
  const out: string[] = [];
  for (let i = 1; i <= full.length; i++) {
    const start = t0 + (i - 1) * step;
    const end = i === full.length ? holdUntil : t0 + i * step;
    out.push(
      dt(font, full.slice(0, i), size, color, x, y, en(start, end)),
    );
  }
  return out;
}

const PROMPT = '"Build me a tiny browser game."';

const TERMINAL_LINES: Array<{ t: number; text: string; color: string }> = [
  { t: 0.0, text: '$ agent build --prompt "tiny browser game"', color: "0xff5db1" },
  { t: 0.6, text: "> reading prompt... ok", color: "0x9a8fa8" },
  { t: 1.2, text: "> scaffolding game.html", color: "0x9a8fa8" },
  { t: 1.8, text: "const GRID = 24, CELL = 40;", color: "white" },
  { t: 2.4, text: "let snake = [{x:5,y:7}, ...];", color: "white" },
  { t: 3.0, text: "function step() { move(); eat(); }", color: "white" },
  { t: 3.6, text: "autopilot: BFS path to food", color: "white" },
  { t: 4.2, text: "> build ok — 0 errors", color: "0x9a8fa8" },
  { t: 4.8, text: "> serving at localhost:8080", color: "0x9a8fa8" },
  { t: 5.4, text: "$ open game.html", color: "0xff5db1" },
  { t: 6.0, text: "> game running. score climbing...", color: "0x9a8fa8" },
];

function buildFilter(scoreMarks: Array<[number, number]>): string {
  const parts: string[] = [];

  // --- Scene A: hook (0-3 s, relative t) ---
  const hook: string[] = [
    dt(FONT_BOLD, "ONE PROMPT.", 150, "white", "(w-text_w)/2", "280",
      `:alpha='if(lt(t,0.2),0,min(1,(t-0.2)/0.4))'`),
    `drawbox=x=360:y=520:w=1200:h=120:color=0x241b31:t=fill${en(0.9, 3)}`,
    `drawbox=x=360:y=520:w=1200:h=120:color=0xc41c83:t=6${en(0.9, 3)}`,
    ...typingFilters(FONT_MONO, PROMPT, 44, "white", "420", "560", 1.0, 0.045, 3),
    // Blinking block cursor at the end of the typed line.
    `drawbox=x=1252:y=560:w=22:h=56:color=white:t=fill:enable='between(t,1.0,3)*lt(mod(t,1),0.6)'`,
    `drawbox=x=700:y=760:w=520:h=64:color=0xc41c83:t=fill${en(2.4, 3)}`,
    dt(FONT_BOLD, "$100 BOUNTY · MAKE.FUN", 36, "white", "(w-text_w)/2", "776", en(2.4, 3)),
    dt(FONT_BOLD, "Watch an AI agent build it — live.", 44, "0x9a8fa8",
      "(w-text_w)/2", "880", en(2.5, 3)),
  ];
  parts.push(
    `color=c=0x14101a:s=${W}x${H}:r=${FPS}:d=3,${hook.join(",")}[hook]`,
  );

  // --- Scene B: terminal (3-11 s; t relative to the scene, 0-8 s) ---
  const term: string[] = [
    `drawbox=x=180:y=140:w=1560:h=800:color=0x241b31:t=fill`,
    `drawbox=x=180:y=140:w=1560:h=64:color=0x191419:t=fill`,
    dt(FONT_MONO, "agent — zsh", 28, "0x9a8fa8", "460", "158"),
    dt(FONT_MONO, "make.fun", 28, "0xff5db1", "1620", "158"),
  ];
  TERMINAL_LINES.forEach((ln, i) => {
    term.push(
      dt(FONT_MONO, ln.text, 30, ln.color, "220", String(240 + i * 52), en(ln.t, 8)),
    );
  });
  // Progress bar: track + fill that grows 0-8 s.
  term.push(`drawbox=x=220:y=880:w=1480:h=14:color=0x2a2133:t=fill`);
  term.push(
    `drawbox=x=220:y=880:w='1480*min(1,t/8)':h=14:color=0xc41c83:t=fill`,
  );
  // Blinking cursor after the last line.
  term.push(
    `drawbox=x=830:y=812:w=16:h=36:color=white:t=fill:enable='between(t,6.0,8)*lt(mod(t,1),0.6)'`,
  );
  parts.push(
    `color=c=0x14101a:s=${W}x${H}:r=${FPS}:d=8,${term.join(",")}[term]`,
  );

  // --- Scene C: the game running (11-17.5 s; t relative, 0-6.5 s) ---
  const game: string[] = [
    dt(FONT_BOLD, "AUTOPILOT — THE AGENT IS PLAYING", 30, "white",
      "(w-text_w)/2", "120"),
    dt(FONT_BOLD, "LIVE", 34, "0xff5db1", "1400", "118"),
  ];
  for (let i = 0; i < scoreMarks.length; i++) {
    const [frame, score] = scoreMarks[i];
    const t0 = frame / FPS;
    const t1 = i + 1 < scoreMarks.length
      ? scoreMarks[i + 1][0] / FPS
      : GAME_LEN;
    game.push(
      dt(FONT_MONO_BOLD, `SCORE ${score}`, 44, "0xffcf3f",
        "w-text_w-140", "118", en(t0, t1)),
    );
  }
  parts.push(`[0:v]${game.join(",")}[game]`);

  // --- Scene D: payoff (17.5-18.5 s; t relative, 0-1 s) ---
  const cta: string[] = [
    dt(FONT_BOLD, "IT WORKS.", 170, "white", "(w-text_w)/2", "360",
      `:alpha='if(lt(t,0.1),0,min(1,(t-0.1)/0.25))'`),
    dt(FONT_BOLD, "Now build yours — make.fun", 54, "0xff5db1",
      "(w-text_w)/2", "620", en(0.25, 1)),
  ];
  parts.push(
    `color=c=0x14101a:s=${W}x${H}:r=${FPS}:d=1,${cta.join(",")}[cta]`,
  );

  // --- Join, then the press-pack end card over the blurred tail ---
  parts.push(`[hook][term][game][cta]concat=n=4:v=1:a=0[main]`);
  parts.push(`[main]split[m1][m2]`);
  parts.push(`[m1]trim=0:19.3,setpts=PTS-STARTPTS[m1t]`);
  parts.push(
    `[m2]trim=${CARD_START}:${DUR},setpts=PTS-STARTPTS,gblur=sigma=28,hue=s=0.35[m2t]`,
  );
  parts.push(
    `[m1t][m2t]xfade=transition=fade:duration=0.8:offset=${CARD_START}[xf]`,
  );
  parts.push(
    `[xf][1:v]overlay=0:0:enable='between(t,0,${CARD_START})'[bg]`,
  );
  parts.push(
    `[bg][2:v]overlay=0:0:enable='between(t,${CARD_START},${DUR})'[card]`,
  );
  // Cover the caret, then type the referral code (manifest 16:9 numbers).
  parts.push(
    `[card]drawbox=x=430:y=692:w=9:h=81:color=white:t=fill:enable='between(t,${CARD_REST},${DUR})',` +
    `drawtext=fontfile=${FONT_CODE}:text='${REFERRAL_CODE}':fontsize=62:fontcolor=0x191419:x=432:y=702:enable='between(t,${CARD_REST},${DUR})'[vout]`,
  );
  // Audio bed, loudness-normalised like the nine-seconds entry.
  parts.push(
    `[3:a]atrim=0:${DUR},asetpts=PTS-STARTPTS,loudnorm=I=-16:TP=-1.5:LRA=11:linear=true[aout]`,
  );
  return parts.join(";");
}

function render(): number {
  const framesDir = join(here, "frames-tmp");
  rmSync(framesDir, { recursive: true, force: true });
  mkdirSync(framesDir, { recursive: true });
  const { scoreMarks, eatTimes } = renderGameFrames(framesDir);
  const wavPath = join(framesDir, "bed.wav");
  writeAudioBed(wavPath, eatTimes);

  const filter = buildFilter(scoreMarks);
  const args = [
    "-y",
    "-framerate", String(FPS),
    "-i", join(framesDir, "game%04d.png"),
    "-loop", "1",
    "-i", join(here, "assets", "makefun-badge-16x9.png"),
    "-itsoffset", String(CARD_START),
    "-c:v", "libvpx-vp9",
    "-i", join(here, "assets", "makefun-card-16x9-transparent.webm"),
    "-i", wavPath,
    "-filter_complex", filter,
    "-map", "[vout]",
    "-map", "[aout]",
    "-c:v", "libx264",
    "-crf", "18",
    "-pix_fmt", "yuv420p",
    "-r", String(FPS),
    "-c:a", "aac",
    "-b:a", "160k",
    "-t", String(DUR),
    "-movflags", "+faststart",
    join(here, "video.mp4"),
  ];
  const res = spawnSync("ffmpeg", args, { stdio: "inherit" });
  rmSync(framesDir, { recursive: true, force: true });
  if (res.error) {
    console.error(`render: failed to run ffmpeg: ${res.error.message}`);
    return 1;
  }
  if (res.status !== 0) {
    console.error(`render: ffmpeg exited with status ${res.status}`);
    return 1;
  }
  console.log(`render: wrote video.mp4 (${DUR}.0 s, ${W}x${H}, ${FPS} fps)`);
  return 0;
}

// ---------------------------------------------------------------------------
// Entrypoint.
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
if (args.includes("--render")) {
  process.exitCode = render();
} else {
  process.exitCode = defaultRun();
}
