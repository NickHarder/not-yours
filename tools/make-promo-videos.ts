/**
 * Make Not Yours's promo videos into `store/`, in the family's slow, plain style (the brand kit's
 * "Fourth update"): one film's story, for someone who has never heard of the problem.
 *
 * - `promo-trailer.mp4`: 30 seconds, 1920x1080, with music (`tools/promo-music.ts`, in D major),
 *   for the listing's YouTube video: someone buys a film and thinks "Mine."; the store takes it
 *   back; Not Yours tells them before they pay (the blade cuts "Mine.", and the real line lands
 *   under the Buy button); the line, large; the end card.
 * - `promo-video.mp4`: 15 seconds, 1280x720, with music, for X and LinkedIn: the same story from
 *   the film being taken back.
 * - `promo-short.mp4`: the same 15 seconds upright, 1080x1920, for Shorts, Reels and TikTok.
 *
 * The Buy button and the line are pictures of the real, built extension on a made-up film page
 * (`tools/promo-shots.ts`); the film and the library are made up. Run after `npm run build`:
 *
 *     node tools/make-promo-videos.ts [--stills <directory>]
 *
 * --stills saves stills of every scene of every cut and encodes nothing, to check the framing.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { beatSeconds, type MusicPlan, promoMusicWav } from "./promo-music.ts";
import { takeShots } from "./promo-shots.ts";
import {
  cornerIconHtml,
  cornerIconShown,
  easings,
  endCardAnimations,
  endCardHtml,
  type FamilyBrand,
  type Filming,
  familyStageCss,
  film,
  pointerPath,
  pointerPresses,
  pointerSvg,
  type StageAnimation,
  shownPlainly,
  stageSize,
  stills,
  subtractAnimations,
  subtractStrokeHtml,
  uprightStageSize,
} from "./promo-stage.ts";
import { familyFontFaceCss } from "./store-frames.ts";

/** The repository's root, one folder above this tool, and where the videos go. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");
const STORE_FOLDER = join(REPOSITORY_ROOT, "store");

/** Where `--stills` asks the stills to go, if it does. */
const STILLS_ARGUMENT_INDEX = process.argv.indexOf("--stills");
const STILLS_FOLDER =
  STILLS_ARGUMENT_INDEX >= 0 ? process.argv[STILLS_ARGUMENT_INDEX + 1] : undefined;

/** Not Yours's slate and pale slate (`src/icons/icon.svg`). */
const ACCENT_COLOR = "#4a5568";
const BRIGHT_ACCENT_COLOR = "#c3ccd9";

/** A PNG or SVG as a data address, for an `<img>`. */
function dataAddressOf(bytes: Buffer, mimeType: string): string {
  return `data:${mimeType};base64,${bytes.toString("base64")}`;
}

/** A PNG's height for each pixel of its width, from its header. */
function heightPerWidthOf(png: Buffer): number {
  return png.readUInt32BE(20) / png.readUInt32BE(16);
}

const BRAND: FamilyBrand = {
  name: "Not Yours",
  iconAddress: dataAddressOf(
    readFileSync(join(REPOSITORY_ROOT, "src/icons/icon.svg")),
    "image/svg+xml",
  ),
  deepAccent: ACCENT_COLOR,
  brightAccent: BRIGHT_ACCENT_COLOR,
  tagline: "Know what Buy means.",
  detail: "Shows when Buy doesn\u2019t mean own.",
};

/** The scenes, in order; the 15-second cuts leave out the first. */
type SceneName = "buy" | "gone" | "tell" | "know";

/** A scene's place in a cut: its start and end, in seconds, and its caption there. */
interface SceneTime {
  readonly start: number;
  readonly end: number;
  readonly caption: string;
}

/** A cut of the video: its scenes, its stage, its size and its file. */
interface Cut {
  readonly fileName: string;
  readonly totalSeconds: 30 | 15;
  readonly upright: boolean;
  readonly scale: number;
  readonly scenes: Partial<Record<SceneName, SceneTime>>;
  /** When the store takes the film back, the blade falls, and the second sentence lights up. */
  readonly goneSeconds: number;
  readonly bladeSeconds: number;
  readonly lightSeconds: number;
}

const TRAILER_CUT: Cut = {
  fileName: "promo-trailer.mp4",
  totalSeconds: 30,
  upright: false,
  scale: 1.5,
  scenes: {
    buy: { start: 0, end: 6, caption: "You buy a film online." },
    gone: { start: 6, end: 11, caption: "Later, the store can take it back." },
    tell: { start: 11, end: 20, caption: "Not Yours tells you before you pay." },
    know: { start: 20, end: 25, caption: "So you know what you\u2019re paying for." },
  },
  goneSeconds: 8,
  bladeSeconds: 12.8,
  lightSeconds: 16.4,
};

/** The 15-second cuts' scenes: the problem, what it does, the result. */
const SHORT_TIMES = {
  totalSeconds: 15,
  scenes: {
    gone: { start: 0, end: 3.6, caption: "Bought films can be taken back." },
    tell: { start: 3.6, end: 7.6, caption: "Not Yours tells you first." },
    know: { start: 7.6, end: 10, caption: "Before you pay." },
  },
  goneSeconds: 0.9,
  bladeSeconds: 4.4,
  lightSeconds: 6.4,
} as const;
const CUTS: readonly Cut[] = [
  TRAILER_CUT,
  { ...SHORT_TIMES, fileName: "promo-video.mp4", upright: false, scale: 1 },
  { ...SHORT_TIMES, fileName: "promo-short.mp4", upright: true, scale: 1.5 },
];

/** How long after the blade the line starts to land: when what it cut has fallen away. */
const LINE_AFTER_BLADE_SECONDS = 0.9;

/** The music: D major, B minor until the blade; its parts on the cut's scenes. */
function musicPlanOf(cut: Cut): MusicPlan {
  return {
    totalSeconds: cut.totalSeconds,
    problemSeconds: 0,
    fixSeconds: Math.ceil((cut.bladeSeconds + 0.6) / beatSeconds) * beatSeconds,
    closeSeconds: cut.totalSeconds - 5,
    subtractSeconds: cut.bladeSeconds,
    problemChords: [
      [59, 62, 66],
      [55, 59, 62],
      [59, 62, 66],
      [54, 58, 61],
    ],
    grooveChords: [
      [62, 66, 69],
      [57, 61, 64],
      [59, 62, 66],
      [55, 59, 62],
    ],
    closingChord: [62, 66, 69],
  };
}

const shots = await takeShots();

/** A box on the stage, in its pixels. */
interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Where things sit on a stage, wide or upright. */
interface Layout {
  readonly captionTop: number;
  readonly card: Box;
  /** The poster and the Buy button's picture, inside the card. */
  readonly poster: Box;
  readonly pane: Box;
  /** The library's posters. */
  readonly shelf: { top: number; width: number; height: number; gap: number };
  /** The line alone, large, at the trailer's end. */
  readonly line: { left: number; top: number; width: number };
  /** Where the shopper thinks "Mine.": under the Buy button, where the line will land. */
  readonly mine: { left: number; top: number };
  readonly reply: { left: number; top: number };
}

/** The Buy button picture's box at a place and width. */
function paneAt(left: number, top: number, width: number): Box {
  return { left, top, width, height: width * heightPerWidthOf(shots.buyBefore) };
}

const WIDE_PANE = paneAt(270, 0, 830);
const WIDE_LAYOUT: Layout = {
  captionTop: 52,
  card: { left: 90, top: 190, width: 1100, height: WIDE_PANE.height },
  poster: { left: 0, top: 0, width: 270, height: WIDE_PANE.height },
  pane: WIDE_PANE,
  shelf: { top: 84, width: 226, height: 286, gap: 40 },
  line: { left: 100, top: 200, width: 1080 },
  mine: { left: 660, top: 390 },
  reply: { left: 720, top: 540 },
};
const UPRIGHT_PANE = paneAt(0, 300, 640);
const UPRIGHT_LAYOUT: Layout = {
  captionTop: 190,
  card: { left: 40, top: 360, width: 640, height: 300 + UPRIGHT_PANE.height },
  poster: { left: 0, top: 0, width: 640, height: 300 },
  pane: UPRIGHT_PANE,
  shelf: { top: 150, width: 184, height: 270, gap: 20 },
  line: { left: 30, top: 440, width: 660 },
  mine: { left: 240, top: 800 },
  reply: { left: 330, top: 700 },
};

/** A box as an element's style. */
function styleOf({ left, top, width, height }: Box): string {
  return `left:${left}px;top:${top}px;width:${width}px;height:${height}px`;
}

/** The made-up film's poster: a safe's dial over the title. */
const POSTER_HTML = `<svg viewBox="0 0 100 100" class="dial"><circle cx="50" cy="50" r="44" fill="none" stroke="#e8b04a" stroke-width="7"/>
  <circle cx="50" cy="50" r="15" fill="#e8b04a"/><path d="M50 6v22M50 72v22M6 50h22M72 50h22" stroke="#e8b04a" stroke-width="7"/></svg><b>Example Heist</b>`;

/** Someone's thought, in a bubble beside a plain figure. */
function bubbleHtml(id: string, words: string, place: { left: number; top: number }): string {
  return `<div class="at bubble" id="${id}" style="left:${place.left}px;top:${place.top}px">
    <svg viewBox="0 0 76 76" width="76" height="76"><circle cx="38" cy="38" r="38" fill="${ACCENT_COLOR}"/><circle cx="38" cy="30" r="12" fill="#fff"/><path d="M15 62a23 19 0 0 1 46 0Z" fill="#fff"/></svg>
    <div>${words}</div></div>`;
}

/** The film for sale: its poster, and its Buy button as the store shows it. */
function filmCardHtml(layout: Layout, inside = ""): string {
  return `<div class="at window film" style="${styleOf(layout.card)}">
    <div class="at poster" style="${styleOf(layout.poster)}">${POSTER_HTML}</div>
    <img class="at" alt="" src="${dataAddressOf(shots.buyBefore, "image/png")}" style="${styleOf(layout.pane)}">${inside}</div>`;
}

/** The stage for a cut: its scenes, the corner icon and the end card. */
function stageHtmlOf(cut: Cut, layout: Layout): string {
  const { width, height } = cut.upright ? uprightStageSize : stageSize;
  const scene = (name: SceneName, inside: string): string => {
    const time = cut.scenes[name];
    return time === undefined
      ? ""
      : `<div class="scene" id="${name}"><div class="at centered caption" style="top:${layout.captionTop}px">${time.caption}</div>${inside}</div>`;
  };
  const shelfWidth = 3 * layout.shelf.width + 2 * layout.shelf.gap;
  const shelfHtml = [0, 1, 2]
    .map((place) => {
      const left =
        (layout.card.width - shelfWidth) / 2 + place * (layout.shelf.width + layout.shelf.gap);
      const box = { ...layout.shelf, left };
      return place === 1
        ? `<div class="at poster" id="gone-poster" style="${styleOf(box)}">${POSTER_HTML}</div>
           <div class="at stamp-place" id="gone-stamp" style="${styleOf(box)}"><span>Removed</span></div>`
        : `<div class="at" style="${styleOf(box)};border-radius:10px;background:${place === 0 ? "linear-gradient(160deg,#4b2a6b,#1a0f2b)" : "linear-gradient(160deg,#2f6b4a,#0f2b1d)"}"></div>`;
    })
    .join("");
  const lineHeight = layout.line.width * heightPerWidthOf(shots.line);
  const lightsHtml = (id: string): string =>
    `<div class="at lights" id="${id}" style="inset:0">${shots.takeBackRows
      .map(
        (row) =>
          `<i style="left:${row.left * 100}%;top:${row.top * 100}%;width:${row.width * 100}%;height:${row.height * 100}%"></i>`,
      )
      .join("")}</div>`;
  const paneScale = layout.pane.width / shots.buyBefore.readUInt32BE(16);
  const lineInPane = {
    left: ((shots.buyBefore.readUInt32BE(16) - shots.line.readUInt32BE(16)) / 2) * paneScale,
    top: shots.buyLineTop * layout.pane.height,
    width: shots.line.readUInt32BE(16) * paneScale,
    height: shots.line.readUInt32BE(20) * paneScale,
  };
  const linePicture = `<img alt="" src="${dataAddressOf(shots.line, "image/png")}" style="display:block;width:100%">`;
  const landedLineHtml = (id: string, lightsId: string): string =>
    `<div class="at" style="${styleOf(layout.pane)}"><div class="at line-place" id="${id}" style="${styleOf(lineInPane)}">${linePicture}${lightsHtml(lightsId)}</div></div>`;
  const bubbleBox = { ...layout.mine, width: 250, height: 76 };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
  ${familyFontFaceCss(REPOSITORY_ROOT)}
  ${familyStageCss(width, height)}
  .film { background: #0f171e; }
  .poster { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; border-radius: 10px; background: linear-gradient(160deg, #7a2e2e, #2b0f12); color: #fff; font-size: 32px; font-weight: 800; line-height: 1.1; text-align: center; }
  .film .poster { border-radius: 0; }
  .poster b { max-width: 180px; } .dial { width: 110px; }
  .library { background: #fff; }
  .library > h2 { margin: 26px 0 0; text-align: center; font-size: 32px; font-weight: 700; }
  .stamp-place { display: flex; align-items: center; justify-content: center; }
  .stamp-place span { transform: rotate(-10deg); border: 5px solid #b3261e; border-radius: 10px; padding: 6px 14px; background: #fff; color: #b3261e; font-size: ${cut.upright ? 34 : 42}px; font-weight: 800; }
  .bubble { display: flex; align-items: center; gap: 18px; margin: -40px; padding: 40px; }
  .bubble div { background: #fff; border-radius: 6px 24px 24px 24px; padding: 14px 28px 16px; font-size: 42px; font-weight: 700; line-height: 1.15; box-shadow: 0 14px 34px rgba(40, 36, 28, .18); }
  .line-place { border-radius: 10px; overflow: hidden; }
  .line-place { isolation: isolate; } .lights { mix-blend-mode: multiply; }
  .line-place i { position: absolute; background: ${BRIGHT_ACCENT_COLOR}; border-radius: 4px; }
  .alone { border-radius: ${cut.upright ? 12 : 18}px; }
  .pointer { position: absolute; left: 0; top: 0; opacity: 0; z-index: 10; }
  .pointer svg { display: block; width: 48px; height: 66px; filter: drop-shadow(0 3px 4px rgba(0, 0, 0, .35)); }
</style></head><body>
  ${cornerIconHtml(BRAND)}
  ${scene("buy", `${filmCardHtml(layout)}${bubbleHtml("buy-thought", "Mine.", layout.mine)}<div class="pointer" id="pointer"><div id="press">${pointerSvg}</div></div>`)}
  ${scene("gone", `<div class="at window library" style="${styleOf({ ...layout.card, height: layout.shelf.top + layout.shelf.height + 40 })}"><h2>Your library</h2>${shelfHtml}</div>`)}
  ${scene("tell", `${filmCardHtml(layout, landedLineHtml("tell-line", "tell-lights"))}${bubbleHtml("tell-thought", "Mine.", layout.mine)}${subtractStrokeHtml("tell-stroke", BRAND, bubbleBox)}`)}
  ${scene(
    "know",
    cut === TRAILER_CUT
      ? `<div class="at window line-place alone" style="${styleOf({ ...layout.line, height: lineHeight })}">${linePicture}${lightsHtml("know-lights")}</div>${bubbleHtml("know-thought", "Good to know.", layout.reply)}`
      : filmCardHtml(layout, landedLineHtml("know-line", "know-lights")),
  )}
  ${endCardHtml(BRAND, cut.upright)}
  <div class="at" style="left:0;right:0;bottom:0;height:10px;background:${ACCENT_COLOR};z-index:20"></div>
</body></html>`;
}

/** Brings something in once, from a little below, and leaves it at rest. */
function settledIn(selector: string, atSeconds: number, fromPixels = 20): StageAnimation {
  return {
    selector,
    keyframes: [
      {
        at: atSeconds,
        opacity: 0,
        transform: `translateY(${fromPixels}px)`,
        easing: easings.settle,
      },
      { at: atSeconds + 0.5, opacity: 1, transform: "none" },
    ],
  };
}

/** Every animation of a cut: one thing at a time, then a rest. */
function animationsOf(cut: Cut, layout: Layout): StageAnimation[] {
  const closeSeconds = cut.totalSeconds - 5;
  const animations: StageAnimation[] = [cornerIconShown(closeSeconds)];
  for (const [name, { start, end }] of Object.entries(cut.scenes)) {
    animations.push(shownPlainly(`#${name}`, start, end, cut.totalSeconds));
  }
  if (cut.scenes.buy !== undefined) {
    // The pointer comes in, presses Buy once, and the shopper thinks it is theirs.
    const button = {
      x: layout.card.left + layout.pane.left + layout.pane.width * 0.55,
      y: layout.card.top + layout.pane.top + layout.pane.height * 0.24,
    };
    animations.push(
      pointerPath("#pointer", [
        { at: 0.4, x: 1080, y: 640, shown: true },
        { at: 2.2, ...button, shown: true },
        { at: cut.scenes.buy.end, ...button, shown: true },
      ]),
      pointerPresses("#press", [3]),
      settledIn("#buy-thought", 3.6),
    );
  }
  animations.push(
    {
      selector: "#gone-poster",
      keyframes: [
        { at: cut.goneSeconds, opacity: 1, filter: "grayscale(0)" },
        { at: cut.goneSeconds + 0.5, opacity: 0.3, filter: "grayscale(1)" },
      ],
    },
    settledIn("#gone-stamp", cut.goneSeconds + 0.5, 0),
    ...subtractAnimations("tell-stroke", cut.bladeSeconds, ["#tell-thought"]),
    settledIn("#tell-line", cut.bladeSeconds + LINE_AFTER_BLADE_SECONDS, 60),
    settledIn("#tell-lights", cut.lightSeconds, 0),
    ...endCardAnimations(closeSeconds, true),
    shownPlainly("#close", closeSeconds, cut.totalSeconds, cut.totalSeconds),
  );
  if (cut === TRAILER_CUT && cut.scenes.know !== undefined) {
    animations.push(settledIn("#know-thought", cut.scenes.know.start + 1.6));
  }
  return animations;
}

/** Save stills of a cut: early, midway and at the end of each scene, and the end card. */
async function saveStills(cut: Cut, filming: Filming, stillsFolder: string): Promise<void> {
  mkdirSync(stillsFolder, { recursive: true });
  const moments = Object.entries(cut.scenes).flatMap(([name, { start, end }]) => [
    { name: `${name}-a`, seconds: start + 0.3 },
    { name: `${name}-b`, seconds: (start + end) / 2 },
    { name: `${name}-c`, seconds: end - 0.1 },
  ]);
  moments.push({ name: "tell-cut", seconds: cut.bladeSeconds + 0.35 });
  moments.push({ name: "close", seconds: cut.totalSeconds - 0.2 });
  const pictures = await stills(
    filming,
    moments.map((moment) => moment.seconds),
  );
  pictures.forEach((picture, pictureIndex) => {
    const moment = moments[pictureIndex];
    if (moment !== undefined) {
      writeFileSync(join(stillsFolder, `${cut.fileName}-${moment.name}.png`), picture);
    }
  });
}

for (const cut of CUTS) {
  const layout = cut.upright ? UPRIGHT_LAYOUT : WIDE_LAYOUT;
  const filming: Filming = {
    stageHtml: stageHtmlOf(cut, layout),
    animations: animationsOf(cut, layout),
    totalSeconds: cut.totalSeconds,
    framesPerSecond: 30,
    scale: cut.scale,
    outputPath: join(STORE_FOLDER, cut.fileName),
    ...(cut.upright ? { stage: uprightStageSize } : {}),
    ...(STILLS_FOLDER === undefined ? { musicWav: promoMusicWav(musicPlanOf(cut)) } : {}),
  };
  if (STILLS_FOLDER !== undefined) {
    await saveStills(cut, filming, STILLS_FOLDER);
    continue;
  }
  await film(filming);
  console.log(`store/${cut.fileName}`);
}
