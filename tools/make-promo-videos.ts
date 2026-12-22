/**
 * Make Not Yours's promo videos into `store/`, to the family's promo plan: one idea, *Know what
 * Buy means.*, opened on the viewer's own problem rather than the logo, with the family's brand
 * codes (the icon in the corner from the first frame, the subtract blade that cuts the old thing in
 * two, the shared end card with "An extension by Nick Harder"):
 *
 * - `promo-trailer.mp4`: 30 seconds, 1920x1080, with music (`tools/promo-music.ts`, in D major),
 *   for the listing's YouTube video: a library of things you bought, emptying one by one ("Then
 *   the store took it back."); the line at the Buy button; the subtract, which cuts the bare
 *   purchase box in two and brings in the one with the line ("Know what Buy means."); the rental
 *   count; the stores; the end card.
 * - `promo-video.mp4`: 15 seconds, 1280x720, with music, for X and LinkedIn: the library, the
 *   subtract, the end card.
 * - `promo-short.mp4`: the same 15 seconds upright, 1080x1920, for Shorts, Reels and TikTok.
 *
 * The purchase box and the film page are pictures of the real, built extension on made-up store
 * pages (`tools/promo-shots.ts`); the library's titles are made up. Run after `npm run build`:
 *
 *     node tools/make-promo-videos.ts [--stills <directory>]
 *
 * --stills saves two stills of every scene of every cut and encodes nothing, to check the framing.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { STORE_NAMES } from "../src/store-ids.ts";
import { beatSeconds, type MusicPlan, promoMusicWav } from "./promo-music.ts";
import { takeShots } from "./promo-shots.ts";
import {
  cameraMovedIn,
  cornerIconHtml,
  cornerIconShown,
  endCardAnimations,
  endCardHtml,
  type FamilyBrand,
  type Filming,
  familyStageCss,
  film,
  flownIn,
  poppedIn,
  type StageAnimation,
  sceneShown,
  shownOnCut,
  slammedIn,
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

/** A PNG's width in CSS pixels: half its width in device pixels, from its header. */
function cssWidthOf(png: Buffer): number {
  return png.readUInt32BE(16) / 2;
}

/** A PNG's height in CSS pixels. */
function cssHeightOf(png: Buffer): number {
  return png.readUInt32BE(20) / 2;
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
  detail: "On Kindle, Steam, PlayStation and more.",
};

/** The made-up library: a title, what it is, and its cover's two colours. */
const LIBRARY = [
  { title: "Example Dungeon", kind: "Game", colors: ["#7a2e2e", "#2b0f12"] },
  { title: "The Example Voyage", kind: "Ebook", colors: ["#20456b", "#0d1f33"] },
  { title: "Example Heist", kind: "Film", colors: ["#3c3c3c", "#111"] },
  { title: "Example Nights", kind: "Series", colors: ["#4b2a6b", "#1a0f2b"] },
  { title: "Example Racer", kind: "Game", colors: ["#a0521d", "#3a1a06"] },
  { title: "Example Atlas", kind: "Audiobook", colors: ["#2f6b4a", "#0f2b1d"] },
] as const;

/** The stores, as the sites scene's pills. */
const PLACES = Object.values(STORE_NAMES);

/** The scenes, in order; a cut plays some of them. */
const SCENE_NAMES = ["library", "swap", "control", "sites", "close"] as const;
type SceneName = (typeof SCENE_NAMES)[number];

/** A cut of the video: when each scene starts and ends, its stage, its size and its file. */
interface Cut {
  readonly fileName: string;
  readonly totalSeconds: number;
  readonly upright: boolean;
  readonly scale: number;
  /** Each scene's start and end, in seconds; a scene a cut leaves out is absent. */
  readonly sceneSeconds: Partial<Record<SceneName, readonly [number, number]>>;
}

/** The trailer: the plan's beat sheet. */
const TRAILER_CUT: Cut = {
  fileName: "promo-trailer.mp4",
  totalSeconds: 30,
  upright: false,
  scale: 1.5,
  sceneSeconds: {
    library: [0, 5],
    swap: [5, 13],
    control: [13, 19],
    sites: [19, 25],
    close: [25, 30],
  },
};

/** The 15-second cuts: the library, the swap, the end card. */
const SHORT_SCENES = { library: [0, 4], swap: [4, 10], close: [10, 15] } as const;
const SHORT_CUT: Cut = {
  fileName: "promo-video.mp4",
  totalSeconds: 15,
  upright: false,
  scale: 1,
  sceneSeconds: SHORT_SCENES,
};
const UPRIGHT_CUT: Cut = {
  fileName: "promo-short.mp4",
  totalSeconds: 15,
  upright: true,
  scale: 1.5,
  sceneSeconds: SHORT_SCENES,
};

/** The swap scene's moments, in seconds from its start in the trailer. */
const SWAP_MOMENTS = { subtract: 0.6, after: 1.2, sub: 3.2, second: 4.6 } as const;

/** How long `flownIn` and `slammedIn` take to land, in seconds (`tools/promo-stage.ts`). */
const FLY_IN_SECONDS = 0.5;
const SLAM_SECONDS = 0.15;

/** The music: D major, its parts on the trailer's cuts; B minor under the library emptying. */
function musicPlanOf(cut: Cut): MusicPlan {
  const swap = cut.sceneSeconds.swap ?? [0, 0];
  const close = cut.sceneSeconds.close ?? [cut.totalSeconds, cut.totalSeconds];
  const trailerSwap = TRAILER_CUT.sceneSeconds.swap ?? [0, 7];
  const pace = (swap[1] - swap[0]) / (trailerSwap[1] - trailerSwap[0]);
  const subtractAt = swap[0] + SWAP_MOMENTS.subtract * pace;
  return {
    totalSeconds: cut.totalSeconds,
    problemSeconds: 0,
    fixSeconds: Math.ceil((subtractAt + 0.6) / beatSeconds) * beatSeconds,
    closeSeconds: close[0],
    subtractSeconds: subtractAt,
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

/** Where things sit on a stage, wide or upright. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly captionTop: number;
  readonly captionSize: number;
  /** The library grid: its top, columns, tile size and gap. */
  readonly library: {
    top: number;
    columns: number;
    tileWidth: number;
    tileHeight: number;
    gap: number;
  };
  /** The purchase box in the swap: its top and width. */
  readonly box: { top: number; width: number };
  /** Where the line under the picture goes. */
  readonly subTop: number;
}

const WIDE_LAYOUT: Layout = {
  width: stageSize.width,
  height: stageSize.height,
  captionTop: 64,
  captionSize: 58,
  library: { top: 172, columns: 3, tileWidth: 340, tileHeight: 208, gap: 24 },
  box: { top: 180, width: 1060 },
  subTop: 640,
};
const UPRIGHT_LAYOUT: Layout = {
  width: uprightStageSize.width,
  height: uprightStageSize.height,
  captionTop: 190,
  captionSize: 52,
  library: { top: 340, columns: 2, tileWidth: 300, tileHeight: 200, gap: 24 },
  box: { top: 420, width: 664 },
  subTop: 1000,
};

/** The library grid, each tile a made-up cover with a title, and a "Removed" stamp. */
function libraryHtml(layout: Layout): string {
  const { top, columns, tileWidth, tileHeight, gap } = layout.library;
  const gridWidth = columns * tileWidth + (columns - 1) * gap;
  const left = (layout.width - gridWidth) / 2;
  return LIBRARY.map((item, itemIndex) => {
    const column = itemIndex % columns;
    const row = Math.floor(itemIndex / columns);
    const style = `left:${left + column * (tileWidth + gap)}px;top:${top + row * (tileHeight + gap)}px;width:${tileWidth}px;height:${tileHeight}px`;
    return `<div class="at tile" id="tile-${itemIndex}" style="${style};background:linear-gradient(160deg,${item.colors[0]},${item.colors[1]})">
      <div class="tile-kind">${item.kind}</div><div class="tile-title">${item.title}</div>
      <div class="stamp-place pop" id="stamp-${itemIndex}"><div class="stamp">Removed</div></div></div>`;
  }).join("");
}

/** The purchase box picture, centred, before or after. */
function boxHtml(id: string, picture: Buffer, layout: Layout, hidden: boolean): string {
  const left = (layout.width - layout.box.width) / 2;
  return `<img class="at window" id="${id}" src="${dataAddressOf(picture, "image/png")}" alt=""
    style="left:${left}px;top:${layout.box.top}px;width:${layout.box.width}px${hidden ? ";opacity:0" : ""}">`;
}

/** The purchase box pictures for a layout: from a phone-wide window when it is upright. */
function boxPicturesOn(layout: Layout): { before: Buffer; after: Buffer } {
  return layout.width < layout.height
    ? { before: shots.narrowBoxBefore, after: shots.narrowBoxAfter }
    : { before: shots.boxBefore, after: shots.boxAfter };
}

/** The height of the purchase box picture on a layout. */
function boxHeightOn(layout: Layout): number {
  const { before } = boxPicturesOn(layout);
  return (cssHeightOf(before) * layout.box.width) / cssWidthOf(before);
}

/** The film page's width in the control scene: wide enough to read the rental count on a phone. */
const FILM_PICTURE_WIDTH = 980;

/** The part of the film page the control scene shows: the title, the buttons and the line. */
const FILM_CROP = { x: 20, y: 205, width: 520, height: 245 } as const;
const FILM_SCALE = FILM_PICTURE_WIDTH / FILM_CROP.width;

/** The stage for a layout: every scene, the corner icon. */
function stageHtmlOf(layout: Layout, upright: boolean): string {
  const caption = (id: string, text: string, extraStyle = ""): string =>
    `<div class="at centered caption pop" id="${id}" style="top:${layout.captionTop}px;${extraStyle}">${text}</div>`;
  const boxLeft = (layout.width - layout.box.width) / 2;
  const strokeBox = {
    left: boxLeft,
    top: layout.box.top,
    width: layout.box.width,
    height: boxHeightOn(layout),
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
  ${familyFontFaceCss(REPOSITORY_ROOT)}
  ${familyStageCss(layout.width, layout.height)}
  .tile { border-radius: 12px; color: #fff; padding: 14px; box-shadow: 0 18px 40px rgba(40, 36, 28, .22); overflow: hidden; }
  .tile-kind { font-size: 15px; font-weight: 600; opacity: .75; text-transform: uppercase; letter-spacing: .06em; }
  .tile-title { position: absolute; left: 14px; right: 14px; bottom: 16px; font-size: 22px; font-weight: 800; line-height: 1.1; }
  .stamp-place { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
  .stamp { transform: rotate(-12deg); border: 3px solid #fff; border-radius: 8px; padding: 4px 10px; font-size: 22px; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; background: rgba(31,36,48,.55); }
</style></head><body>
  ${cornerIconHtml(BRAND)}

  <div class="scene" id="library">
    ${caption("library-question", "You bought it.")}
    ${caption("library-answer", "Then the store took it back.")}
    ${libraryHtml(layout)}
    <div class="at centered sub pop" id="library-sub" style="top:${layout.subTop}px">Often, Buy only gets you a license.</div>
  </div>

  <div class="scene" id="swap">
    ${boxHtml("swap-before", boxPicturesOn(layout).before, layout, false)}
    <div class="at" id="swap-camera" style="inset:0">${boxHtml("swap-after", boxPicturesOn(layout).after, layout, true)}</div>
    ${upright ? "" : `<div class="at" id="swap-second-camera" style="inset:0">${boxHtml("swap-second", shots.bookBox, layout, true)}</div>`}
    ${subtractStrokeHtml("swap-stroke", BRAND, strokeBox)}
    ${caption("swap-caption", "Know what Buy means.")}
    <div class="at" id="swap-sub-place" style="inset:0"><div class="at centered sub pop" id="swap-sub" style="top:${layout.subTop}px">It never blocks the button. It just tells you.</div></div>
    <div class="at centered sub pop" id="swap-second-sub" style="top:${layout.subTop}px">The same line on games, books and films.</div>
  </div>

  ${
    upright
      ? ""
      : `<div class="scene" id="control">
    ${caption("control-caption", "See what renting costs instead.")}
    <div class="at centered sub pop" id="control-sub" style="top:${layout.subTop}px">On films, it counts the rentals a purchase costs.</div>
    <div class="at window pop" id="control-film" style="left:${(layout.width - FILM_PICTURE_WIDTH) / 2}px;top:156px;width:${FILM_PICTURE_WIDTH}px;height:${FILM_CROP.height * FILM_SCALE}px"><img id="control-film-page" src="${dataAddressOf(shots.filmPage, "image/png")}" alt="" style="position:absolute;left:${-FILM_CROP.x * FILM_SCALE}px;top:${-FILM_CROP.y * FILM_SCALE}px;width:${cssWidthOf(shots.filmPage) * FILM_SCALE}px"></div>
  </div>

  <div class="scene" id="sites">
    ${caption("sites-caption", "Eight stores. One plain line.")}
    <div class="at centered" style="top:200px;padding:0 90px">
      ${PLACES.map((name, placeIndex) => `<span class="place pop" id="place-${placeIndex}">${name}</span>`).join("")}
    </div>
    <div class="at centered sub pop" id="sites-sub" style="top:560px">Turn any store off from the toolbar.</div>
  </div>`
  }

  ${endCardHtml(BRAND, upright)}

  <div class="at" style="left:0;right:0;bottom:0;height:10px;background:${ACCENT_COLOR};z-index:20"></div>
</body></html>`;
}

/** Shows an element at once from one time and hides it at once at another. */
function shownUntil(selector: string, startSeconds: number, endSeconds: number): StageAnimation {
  return {
    selector,
    keyframes: [
      ...(startSeconds > 0 ? [{ at: startSeconds - 0.001, opacity: 0 }] : []),
      { at: startSeconds, opacity: 1 },
      { at: endSeconds - 0.001, opacity: 1 },
      { at: endSeconds, opacity: 0 },
    ],
  };
}

/** Every animation of a cut. A scene's moments are seconds from its start in the trailer. */
function animationsOf(cut: Cut): StageAnimation[] {
  const animations: StageAnimation[] = [];
  const closeStart = cut.sceneSeconds.close?.[0] ?? cut.totalSeconds;
  animations.push(cornerIconShown(closeStart));
  for (const sceneName of SCENE_NAMES) {
    const sceneTimes = cut.sceneSeconds[sceneName];
    if (sceneTimes === undefined) continue;
    const [startSeconds, endSeconds] = sceneTimes;
    const trailerTimes = TRAILER_CUT.sceneSeconds[sceneName] ?? sceneTimes;
    // A shorter cut plays a scene's moments closer together, in the same proportions.
    const pace = (endSeconds - startSeconds) / (trailerTimes[1] - trailerTimes[0]);
    const at = (trailerOffsetSeconds: number): number => startSeconds + trailerOffsetSeconds * pace;
    animations.push(sceneShown(`#${sceneName}`, startSeconds, endSeconds, cut.totalSeconds));
    if (sceneName === "library") {
      // Each item goes at least six frames after the last, so they read as a sequence.
      const removalGap = Math.max(6 / 30, 0.33 * pace);
      const removedAt = (itemIndex: number): number => at(0.8) + itemIndex * removalGap;
      const answerAt = removedAt(LIBRARY.length - 1) + 0.4 * pace;
      animations.push(shownUntil("#library-question", startSeconds, answerAt));
      LIBRARY.forEach((_item, itemIndex) => {
        const removal = removedAt(itemIndex);
        animations.push(
          poppedIn(
            `#stamp-${itemIndex}`,
            removal,
            "translate(-50%, -50%) rotate(-12deg) scale(1.6)",
          ),
        );
        animations.push({
          selector: `#tile-${itemIndex}`,
          keyframes: [
            { at: removal + 0.15, opacity: 1, filter: "grayscale(0)" },
            { at: removal + 0.45, opacity: 0.35, filter: "grayscale(1)" },
          ],
        });
      });
      animations.push(slammedIn("#library-answer", answerAt));
      animations.push(poppedIn("#library-sub", answerAt + 0.5 * pace));
    }
    if (sceneName === "swap") {
      animations.push(
        ...subtractAnimations("swap-stroke", at(SWAP_MOMENTS.subtract), ["#swap-before"]),
      );
      animations.push(flownIn("#swap-after", at(SWAP_MOMENTS.after)));
      // The caption slams down in the frame the new box lands.
      const landsAt = at(SWAP_MOMENTS.after) + FLY_IN_SECONDS;
      animations.push(slammedIn("#swap-caption", landsAt - SLAM_SECONDS));
      animations.push(poppedIn("#swap-sub", at(SWAP_MOMENTS.sub)));
      if (cut === TRAILER_CUT) {
        // Halfway, another store's item takes its place: this isn't only about games.
        const secondAt = at(SWAP_MOMENTS.second);
        animations.push(shownUntil("#swap-camera", startSeconds, secondAt + FLY_IN_SECONDS));
        animations.push(flownIn("#swap-second", secondAt));
        animations.push(shownUntil("#swap-sub-place", startSeconds, secondAt));
        animations.push(poppedIn("#swap-second-sub", secondAt + FLY_IN_SECONDS));
        animations.push(
          cameraMovedIn("#swap-second-camera", at(6), at(7.6), { x: 50, y: 62 }, 1.05),
        );
        continue;
      }
      // Then the camera goes in on the line itself, so its words can be read.
      const cameraStarts = at(SWAP_MOMENTS.sub) + 1;
      animations.push(
        cut.upright
          ? cameraMovedIn("#swap-camera", cameraStarts, cameraStarts + 1.6, { x: 50, y: 50 }, 1.08)
          : cameraMovedIn("#swap-camera", cameraStarts, cameraStarts + 1.6, { x: 50, y: 60 }, 1.08),
      );
    }
    if (sceneName === "control") {
      animations.push(shownOnCut("#control-caption", startSeconds));
      animations.push(poppedIn("#control-film", at(0.4), "translateY(60px) scale(.94)"));
      animations.push(poppedIn("#control-sub", at(1.8)));
      animations.push(cameraMovedIn("#control-film-page", at(2.4), at(4), { x: 50, y: 85 }, 1.03));
    }
    if (sceneName === "sites") {
      animations.push(shownOnCut("#sites-caption", startSeconds));
      PLACES.forEach((_name, placeIndex) => {
        animations.push(poppedIn(`#place-${placeIndex}`, at(0.5 + placeIndex * 0.25)));
      });
      animations.push(poppedIn("#sites-sub", at(3.4)));
    }
    if (sceneName === "close") {
      animations.push(...endCardAnimations(startSeconds, BRAND.detail !== null));
    }
  }
  return animations;
}

/** Save two stills of every scene of a cut. */
async function saveStills(cut: Cut, filming: Filming, stillsFolder: string): Promise<void> {
  mkdirSync(stillsFolder, { recursive: true });
  const moments = SCENE_NAMES.flatMap((sceneName) => {
    const sceneTimes = cut.sceneSeconds[sceneName];
    if (sceneTimes === undefined) return [];
    const [startSeconds, endSeconds] = sceneTimes;
    return [
      { name: `${sceneName}-a`, seconds: startSeconds + (endSeconds - startSeconds) * 0.3 },
      { name: `${sceneName}-b`, seconds: endSeconds - 0.3 },
    ];
  });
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

for (const cut of [TRAILER_CUT, SHORT_CUT, UPRIGHT_CUT]) {
  const layout = cut.upright ? UPRIGHT_LAYOUT : WIDE_LAYOUT;
  const filming: Filming = {
    stageHtml: stageHtmlOf(layout, cut.upright),
    animations: animationsOf(cut),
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
