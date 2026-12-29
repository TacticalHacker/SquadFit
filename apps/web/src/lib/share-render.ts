import { withVariant } from "@calci/shared";
import type { ShareSummary } from "@calci/shared";
import { coverScale, type LoadedPhoto, type PhotoTransform } from "./share-photo";
import {
  FINALE_COPY,
  NEW_PB,
  SHARE_SITE,
  WRAPPED_SHARE_COPY,
  exercisesCount,
  liftsImproved,
  minutes,
  moreRows,
  ordinal,
  shareDate,
  sharePrValue,
  shareRowValue,
  shareStreak,
  squadPlaceLine,
  stepsCount,
  weeksLeadLine,
  workoutDaysUnit,
} from "./plain";

/**
 * Feature 016: draws the 1080 × 1920 story image on a canvas, in the browser only. One layout routine (a stack of
 * measured blocks) serves all three templates; the templates differ only in background, colours and where the stack sits.
 * Instagram covers the top ~250 px and bottom ~340 px with its own UI, so nothing is drawn there except backgrounds.
 */

export const SHARE_W = 1080;
export const SHARE_H = 1920;
const SAFE_TOP = 250;
const SAFE_BOTTOM = SHARE_H - 340;

export type ShareTemplate = "card" | "photo" | "sticker";
export interface ShareOptions {
  exercises: boolean;
  prs: boolean;
  streak: boolean;
  duration: boolean;
  improved: boolean;
  steps: boolean;
}
export const DEFAULT_SHARE_OPTIONS: ShareOptions = { exercises: true, prs: true, streak: true, duration: true, improved: true, steps: false };

/** The site's dark tokens (globals.css, prefers-color-scheme: dark). The Card is always dark; canvas can't read CSS variables per theme. */
const DARK = { bg: "#141310", surface: "#1f1c15", border: "#3b3529", text: "#f5f2ea", muted: "#a39882", accent: "#f5b82e" };

interface Palette {
  text: string;
  muted: string;
  accent: string;
  line: string;
  shadow: boolean;
}
const PALETTE: Record<ShareTemplate, Palette> = {
  card: { text: DARK.text, muted: DARK.muted, accent: DARK.accent, line: DARK.border, shadow: false },
  photo: { text: "#ffffff", muted: "rgba(255,255,255,0.74)", accent: DARK.accent, line: "rgba(255,255,255,0.22)", shadow: false },
  sticker: { text: "#ffffff", muted: "rgba(255,255,255,0.96)", accent: DARK.accent, line: "rgba(255,255,255,0.6)", shadow: true },
};

// ---------------------------------------------------------------- fonts

export interface ShareFonts {
  sans: string;
  mono: string;
}
const FALLBACK: ShareFonts = { sans: "'IBM Plex Sans', system-ui, sans-serif", mono: "'IBM Plex Mono', ui-monospace, monospace" };

/** The real family names next/font registered (hashed), loaded in every weight the card uses before drawing. */
export async function loadShareFonts(): Promise<ShareFonts> {
  const css = getComputedStyle(document.body);
  const fonts: ShareFonts = {
    sans: css.getPropertyValue("--font-plex-sans").trim() || FALLBACK.sans,
    mono: css.getPropertyValue("--font-plex-mono").trim() || FALLBACK.mono,
  };
  try {
    await Promise.all(
      ["400", "500", "600"].map((w) => document.fonts.load(`${w} 40px ${fonts.sans}`)),
    );
    await document.fonts.ready;
  } catch {
    // Draw with whatever is available rather than not at all.
  }
  return fonts;
}

// ---------------------------------------------------------------- text helpers

type Ctx = CanvasRenderingContext2D;
const font = (weight: number, size: number, family: string) => `${weight} ${size}px ${family}`;

/** Fit `text` in `maxW`: shrink down to 85% of `size`, then cut with "…". */
export function fitText(ctx: Ctx, text: string, maxW: number, weight: number, size: number, family: string): { text: string; size: number } {
  for (let s = size; s >= Math.ceil(size * 0.85); s -= 2) {
    ctx.font = font(weight, s, family);
    if (ctx.measureText(text).width <= maxW) return { text, size: s };
  }
  const s = Math.ceil(size * 0.85);
  ctx.font = font(weight, s, family);
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${text.slice(0, mid).trimEnd()}…`).width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return { text: `${text.slice(0, lo).trimEnd()}…`, size: s };
}

function drawText(ctx: Ctx, text: string, x: number, y: number, weight: number, size: number, family: string, color: string, align: CanvasTextAlign = "left") {
  ctx.font = font(weight, size, family);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, x, y);
}

/** Lucide "trophy" (24 × 24, stroke 1.75), drawn at `size`. */
const TROPHY = [
  "M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2",
  "M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2",
  "M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3",
  "M4 22h16",
  "M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z",
  "M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3",
];
function drawTrophy(ctx: Ctx, x: number, y: number, size: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.75;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const d of TROPHY) ctx.stroke(new Path2D(d));
  ctx.restore();
}

// ---------------------------------------------------------------- the stack of blocks

interface Block {
  h: number;
  draw: (ctx: Ctx, x: number, y: number, w: number) => void;
}

/** "69 min" → ["69", "min"]: the big number and its plain word under it (wording stays in plain.ts). */
const split = (phrase: string): [string, string] => {
  const i = phrase.indexOf(" ");
  return [phrase.slice(0, i), phrase.slice(i + 1)];
};

function buildBlocks(s: ShareSummary, o: ShareOptions, p: Palette, f: ShareFonts, template: ShareTemplate): Block[] {
  const blocks: Block[] = [];
  const gap = (h: number): Block => ({ h, draw: () => {} });
  const divider: Block = {
    h: 2,
    draw: (ctx, x, y, w) => {
      ctx.fillStyle = p.line;
      ctx.fillRect(x, y, w, 2);
    },
  };

  const brand: Block = {
    h: 48,
    draw: (ctx, x, y, w) => {
      ctx.font = font(600, 40, f.sans);
      const squadW = ctx.measureText("Squad").width;
      drawText(ctx, "Squad", x, y + 38, 600, 40, f.sans, p.text);
      drawText(ctx, "Fit", x + squadW, y + 38, 600, 40, f.sans, p.accent);
      const site = fitText(ctx, SHARE_SITE, w - squadW - 140, 400, 26, f.sans);
      drawText(ctx, site.text, x + w, y + 36, 400, site.size, f.sans, p.muted, "right");
    },
  };

  const head: Block = {
    h: s.label ? 124 : 56,
    draw: (ctx, x, y, w) => {
      drawText(ctx, shareDate(s.date), x, y + 38, 500, 36, f.sans, p.muted);
      if (s.label) {
        const t = fitText(ctx, s.label, w, 600, 64, f.sans);
        drawText(ctx, t.text, x, y + 112, 600, t.size, f.sans, p.text);
      }
    },
  };

  const stats: [string, string][] = [];
  if (o.duration && s.durationMin > 0) stats.push(split(minutes(s.durationMin)));
  stats.push(split(exercisesCount(s.exerciseCount)));
  if (o.improved && s.liftsImproved > 0) stats.push(split(liftsImproved(s.liftsImproved)));
  const headline: Block = {
    h: 150,
    draw: (ctx, x, y, w) => {
      const col = w / stats.length;
      stats.forEach(([value, word], i) => {
        const cx = x + col * i;
        const v = fitText(ctx, value, col - 24, 600, 108, f.sans);
        drawText(ctx, v.text, cx, y + 96, 600, v.size, f.sans, p.text);
        const t = fitText(ctx, word, col - 24, 400, 32, f.sans);
        drawText(ctx, t.text, cx, y + 142, 400, t.size, f.sans, p.muted);
      });
    },
  };

  /** Name on the left, value on the right; the name gives way (shrinks, then "…") to the value. */
  const pairRow = (name: string, value: string, size: number, h: number, valueColor: string): Block => ({
    h,
    draw: (ctx, x, y, w) => {
      ctx.font = font(500, size, f.sans);
      const vw = Math.min(ctx.measureText(value).width, w * 0.66);
      const v = fitText(ctx, value, vw, 500, size, f.sans);
      drawText(ctx, v.text, x + w, y + h - 20, 500, v.size, f.sans, valueColor, "right");
      const n = fitText(ctx, name, w - vw - 32, 400, size, f.sans);
      drawText(ctx, n.text, x, y + h - 20, 400, n.size, f.sans, p.text);
    },
  });
  const note = (text: string): Block => ({ h: 48, draw: (ctx, x, y) => drawText(ctx, text, x, y + 36, 400, 32, f.sans, p.muted) });

  if (template === "card") blocks.push(brand, gap(48));
  blocks.push(head, gap(40));
  blocks.push(headline);

  if (o.exercises && s.rows.length) {
    blocks.push(gap(36), divider, gap(20));
    for (const r of s.rows) blocks.push(pairRow(r.name, shareRowValue(r), 40, 66, p.text));
    if (s.moreCount > 0) blocks.push(note(moreRows(s.moreCount)));
  }

  if (o.prs && s.prs.length) {
    blocks.push(gap(36), divider, gap(28));
    blocks.push({
      h: 56,
      draw: (ctx, x, y) => {
        drawTrophy(ctx, x, y + 6, 40, p.accent);
        drawText(ctx, NEW_PB, x + 56, y + 40, 600, 36, f.sans, p.accent);
      },
    });
    for (const pr of s.prs.slice(0, 3)) blocks.push(pairRow(withVariant(pr.name, pr), sharePrValue(pr), 38, 62, p.text));
    if (s.prs.length > 3) blocks.push(note(moreRows(s.prs.length - 3)));
  }

  const footer = [o.streak ? shareStreak(s.streak) : "", o.steps && s.steps !== null ? stepsCount(s.steps) : ""].filter(Boolean).join(" · ");
  if (footer) {
    blocks.push(gap(36), divider, gap(24));
    blocks.push({
      h: 48,
      draw: (ctx, x, y, w) => {
        const t = fitText(ctx, footer, w, 500, 36, f.sans);
        drawText(ctx, t.text, x, y + 38, 500, t.size, f.sans, p.text);
      },
    });
  }

  if (template !== "card") blocks.push(gap(44), brand);
  return blocks;
}

// ---------------------------------------------------------------- drawing

export interface ShareDrawInput {
  template: ShareTemplate;
  summary: ShareSummary;
  options: ShareOptions;
  fonts: ShareFonts;
  photo: (LoadedPhoto & { transform: PhotoTransform }) | null;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function drawShare(ctx: Ctx, input: ShareDrawInput) {
  const { template, summary, options, fonts, photo } = input;
  const p = PALETTE[template];
  ctx.clearRect(0, 0, SHARE_W, SHARE_H);

  // Background.
  if (template === "card") {
    ctx.fillStyle = DARK.bg;
    ctx.fillRect(0, 0, SHARE_W, SHARE_H);
  } else if (template === "photo") {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, SHARE_W, SHARE_H);
    if (photo) {
      const s = coverScale(photo, SHARE_W, SHARE_H) * photo.transform.zoom;
      const w = photo.width * s;
      const h = photo.height * s;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(photo.source, photo.transform.cx - w / 2, photo.transform.cy - h / 2, w, h);
    }
  }

  const blocks = buildBlocks(summary, options, p, fonts, template);
  const pad = template === "sticker" ? 0 : 56;
  const margin = 72;
  const innerX = margin + pad;
  const innerW = SHARE_W - 2 * innerX;
  const natural = blocks.reduce((t, b) => t + b.h, 0);
  const room = SAFE_BOTTOM - SAFE_TOP - 2 * pad;
  const k = Math.min(1, room / natural); // a very full day shrinks as a whole rather than overflowing
  const height = natural * k + 2 * pad;

  // Where the stack sits: Card centred, Photo at the bottom of the safe area, Sticker centred.
  const top = template === "photo" ? SAFE_BOTTOM - height : SAFE_TOP + (SAFE_BOTTOM - SAFE_TOP - height) / 2;

  if (template === "card") {
    roundRect(ctx, margin, top, SHARE_W - 2 * margin, height, 24);
    ctx.fillStyle = DARK.surface;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = DARK.border;
    ctx.stroke();
  } else if (template === "photo") {
    // A scrim only behind the text, so the rest of the photo stays untouched.
    roundRect(ctx, margin, top, SHARE_W - 2 * margin, height, 24);
    ctx.fillStyle = "rgba(12,12,11,0.62)";
    ctx.fill();
  }

  const passes = p.shadow
    ? [
        { color: "rgba(0,0,0,0.38)", blur: 28, dy: 4 },
        { color: "rgba(0,0,0,0.6)", blur: 5, dy: 1 },
      ]
    : [null];
  for (const shadow of passes) {
    ctx.save();
    if (shadow) {
      ctx.shadowColor = shadow.color;
      ctx.shadowBlur = shadow.blur;
      ctx.shadowOffsetY = shadow.dy;
    }
    ctx.translate(innerX + (innerW - innerW * k) / 2, top + pad);
    ctx.scale(k, k);
    let y = 0;
    for (const b of blocks) {
      b.draw(ctx, 0, y, innerW);
      y += b.h;
    }
    ctx.restore();
  }
}

export const shareFileName = (date: string, template: ShareTemplate) => `squadfit-${date}.${template === "sticker" ? "png" : "jpg"}`;

/** JPEG (q 0.9) for Card and Photo, transparent PNG for Sticker. */
export function exportShare(canvas: HTMLCanvasElement, template: ShareTemplate, date: string): Promise<File> {
  const type = template === "sticker" ? "image/png" : "image/jpeg";
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(new File([blob], shareFileName(date, template), { type })) : reject(new Error("Couldn't make the image."))), type, 0.9),
  );
}

// ---------------------------------------------------------------- Feature 027: program finale card

export interface ProgramFinaleInput {
  name: string;
  countedDays: number;
  windowDays: number;
  cleared: boolean;
  /** Only when the member ticked "Show my weight change" (off by default, FR-021). */
  weightChangeKg: number | null;
  /** Earned sticker labels, e.g. ["7 days", "14 days", "Cleared"]. */
  stickers: readonly string[];
  fonts: ShareFonts;
}

/** Dark Card template; everything inside the safe area. Never calories, targets or absolute weight. */
export function drawProgramFinale(ctx: Ctx, input: ProgramFinaleInput) {
  const { fonts } = input;
  ctx.clearRect(0, 0, SHARE_W, SHARE_H);
  ctx.fillStyle = DARK.bg;
  ctx.fillRect(0, 0, SHARE_W, SHARE_H);

  const margin = 72;
  const x = margin + 56;
  const w = SHARE_W - 2 * x;
  const top = SAFE_TOP + 120;
  const height = SAFE_BOTTOM - SAFE_TOP - 240;
  roundRect(ctx, margin, top, SHARE_W - 2 * margin, height, 24);
  ctx.fillStyle = DARK.surface;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = DARK.border;
  ctx.stroke();

  let y = top + 130;
  drawText(ctx, input.cleared ? FINALE_COPY.cleared : FINALE_COPY.finished, x, y, 600, 34, fonts.sans, DARK.accent);
  y += 100;
  const title = fitText(ctx, input.name, w, 600, 72, fonts.sans);
  drawText(ctx, title.text, x, y, 600, title.size, fonts.sans, DARK.text);
  if (input.cleared) drawTrophy(ctx, x + w - 96, top + 70, 96, DARK.accent);

  y += 230;
  drawText(ctx, String(input.countedDays), x, y, 600, 200, fonts.sans, DARK.text);
  y += 80;
  drawText(ctx, FINALE_COPY.countedOf(input.windowDays), x, y, 400, 44, fonts.sans, DARK.muted);

  if (input.weightChangeKg !== null) {
    y += 150;
    const n = input.weightChangeKg;
    const sign = n > 0 ? "+" : n < 0 ? "−" : "±";
    drawText(ctx, `${sign}${Math.abs(n).toFixed(1)} kg`, x, y, 600, 96, fonts.sans, DARK.text);
    y += 64;
    drawText(ctx, FINALE_COPY.weightNote, x, y, 400, 40, fonts.sans, DARK.muted);
  }

  if (input.stickers.length) {
    y += 140;
    let cx = x;
    for (const label of input.stickers) {
      ctx.font = font(500, 36, fonts.sans);
      const tw = ctx.measureText(label).width + 56;
      roundRect(ctx, cx, y - 54, tw, 76, 38);
      ctx.lineWidth = 3;
      ctx.strokeStyle = DARK.accent;
      ctx.stroke();
      drawText(ctx, label, cx + 28, y - 4, 500, 36, fonts.sans, DARK.accent);
      cx += tw + 20;
    }
  }

  drawText(ctx, SHARE_SITE, SHARE_W / 2, top + height - 70, 500, 36, fonts.sans, DARK.muted, "center");
}

export function exportProgramFinale(canvas: HTMLCanvasElement, programId: string): Promise<File> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(new File([blob], `squadfit-${programId}.jpg`, { type: "image/jpeg" })) : reject(new Error("Couldn't make the image."))), "image/jpeg", 0.9),
  );
}

// ---------------------------------------------------------------- Feature 038: SquadFit Wrapped

/**
 * Feature 045: Wrapped's colours, the chalkboard dark tokens (`.theme-chalk-dark` in globals.css). Canvas can't read
 * CSS variables per theme, so keep these in step with that block. The day and program cards keep `DARK` above.
 */
const CHALK = { bg: "#111315", border: "#2c3136", text: "#f2f0e9", muted: "#9aa2a9", accent: "#c6ff3d" };

/**
 * Wrapped also draws its big numbers in the display face (Barlow Condensed 800, feature 045), whose CSS variable
 * `--font-barlow` is set on the Wrapped root, not on <body>.
 */
export async function loadWrappedFonts(root: Element): Promise<ShareFonts & { display: string }> {
  const fonts = await loadShareFonts();
  const display = getComputedStyle(root).getPropertyValue("--font-barlow").trim() || fonts.sans;
  try {
    await document.fonts.load(`800 40px ${display}`);
  } catch {
    // Draw with whatever is available.
  }
  return { ...fonts, display };
}

export interface WrappedShareInput {
  /** Null when the member has no place (hidden, or fewer than two runners): then no place and no race line. */
  place: number | null;
  of: number;
  weeks: number;
  leadChanges: number;
  /** One per finishing place, spaced evenly: never anyone's total. */
  dots: readonly { x: number; isYou: boolean }[];
  totalDays: number;
  roast: { big: string; unit: string; line: string } | null;
  show: { place: boolean; days: boolean; roast: boolean };
  fonts: ShareFonts & { display: string };
}

/** `text` in at most two lines of `maxW`; the second is cut with "…". */
function twoLines(ctx: Ctx, text: string, maxW: number, weight: number, size: number, family: string): string[] {
  ctx.font = font(weight, size, family);
  const words = text.split(" ");
  let first = words.shift() ?? "";
  while (words.length && ctx.measureText(`${first} ${words[0]}`).width <= maxW) first += ` ${words.shift()}`;
  if (!words.length) return [first];
  return [first, fitText(ctx, words.join(" "), maxW, weight, size, family).text];
}

/**
 * The 9:16 Wrapped card, always chalkboard dark, everything between the top 250 px and the bottom 340 px. Only the member's own
 * figures: other runners are unnamed grey dots (SC-005). The blocks that are switched on are centred as a stack.
 */
export function drawWrapped(ctx: Ctx, input: WrappedShareInput) {
  const { fonts, show } = input;
  ctx.clearRect(0, 0, SHARE_W, SHARE_H);
  ctx.fillStyle = CHALK.bg;
  ctx.fillRect(0, 0, SHARE_W, SHARE_H);

  const x = 72;
  const w = SHARE_W - 2 * x;
  drawText(ctx, WRAPPED_SHARE_COPY.imageTitle, SHARE_W / 2, SAFE_TOP + 60, 600, 34, fonts.sans, CHALK.accent, "center");
  drawText(ctx, SHARE_SITE, SHARE_W / 2, SAFE_BOTTOM - 10, 500, 34, fonts.sans, CHALK.muted, "center");

  const blocks: { height: number; draw: (top: number) => void }[] = [];
  const place = input.place;

  if (show.place && place !== null) {
    blocks.push({
      height: 280,
      draw: (top) => {
        drawText(ctx, ordinal(place), SHARE_W / 2, top + 200, 800, 260, fonts.display, CHALK.accent, "center");
        drawText(ctx, squadPlaceLine(input.of), SHARE_W / 2, top + 268, 600, 48, fonts.sans, CHALK.text, "center");
      },
    });
    // The race line: last on the left, first at the finish on the right.
    blocks.push({
      height: 130,
      draw: (top) => {
        const lineY = top + 40;
        const start = x + 40;
        const length = w - 80;
        ctx.fillStyle = CHALK.border;
        ctx.fillRect(start, lineY - 4, length, 8);
        for (const dot of [...input.dots].sort((a, b) => Number(a.isYou) - Number(b.isYou))) {
          ctx.beginPath();
          ctx.arc(start + dot.x * length, lineY, dot.isYou ? 28 : 18, 0, Math.PI * 2);
          ctx.fillStyle = dot.isYou ? CHALK.accent : CHALK.muted;
          ctx.fill();
        }
        drawText(ctx, weeksLeadLine(input.weeks, input.leadChanges), SHARE_W / 2, top + 115, 400, 38, fonts.sans, CHALK.muted, "center");
      },
    });
  }

  if (show.days) {
    blocks.push({
      height: 220,
      draw: (top) => {
        drawText(ctx, String(input.totalDays), SHARE_W / 2, top + 145, 800, 190, fonts.display, CHALK.text, "center");
        drawText(ctx, workoutDaysUnit(input.totalDays), SHARE_W / 2, top + 208, 400, 44, fonts.sans, CHALK.muted, "center");
      },
    });
  }

  const roast = show.roast ? input.roast : null;
  if (roast) {
    blocks.push({
      height: 370,
      draw: (top) => {
        ctx.fillStyle = CHALK.border;
        ctx.fillRect(x + 40, top + 10, w - 80, 2);
        drawText(ctx, roast.big, SHARE_W / 2, top + 155, 800, 140, fonts.display, CHALK.accent, "center");
        const unit = fitText(ctx, roast.unit, w, 400, 40, fonts.sans);
        drawText(ctx, unit.text, SHARE_W / 2, top + 215, 400, unit.size, fonts.sans, CHALK.muted, "center");
        twoLines(ctx, roast.line, w, 700, 56, fonts.display).forEach((line, i) => {
          drawText(ctx, line, SHARE_W / 2, top + 295 + i * 64, 700, 56, fonts.display, CHALK.text, "center");
        });
      },
    });
  }

  const gap = 30;
  const space = { top: SAFE_TOP + 100, bottom: SAFE_BOTTOM - 70 };
  const stack = blocks.reduce((sum, b) => sum + b.height, 0) + gap * Math.max(0, blocks.length - 1);
  let top = space.top + Math.max(0, (space.bottom - space.top - stack) / 2);
  for (const block of blocks) {
    block.draw(top);
    top += block.height + gap;
  }
}

export function exportWrapped(canvas: HTMLCanvasElement): Promise<File> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(new File([blob], "squadfit-wrapped-2026.jpg", { type: "image/jpeg" })) : reject(new Error(WRAPPED_SHARE_COPY.imageError))),
      "image/jpeg",
      0.9,
    ),
  );
}
