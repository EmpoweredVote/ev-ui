import type * as React from "react";

// ---- Rig ------------------------------------------------------------------------------
export interface Point { x: number; y: number }

/** Skeleton proportions, in rig units (pelvis stands 112 units above the ground). */
export interface Cfg {
  R: number; gap: number; torsoLen: number; torsoW: number; neckW: number; armW: number;
  upperArm: number; foreArm: number; legW: number; thigh: number; shin: number;
  shoulderHalf: number; hipHalf: number;
}
/** Joint angles in degrees: 0 = straight down, + toward the viewer's right, relative to the lean. */
export interface Pose {
  lean?: number; headTilt?: number; bob?: number; hunch?: number;
  armRU: number; armRF: number; armLU: number; armLF: number;
  legRU: number; legRF: number; legLU: number; legLF: number;
}
/** World positions from `computePose` (and `actJoints`). */
export interface Joints {
  P: Point; M: Point; N: Point; H: Point; shoulderC: Point;
  sR: Point; sL: Point; eR: Point; hR: Point; eL: Point; hL: Point;
  hipR: Point; hipL: Point; kR: Point; kL: Point; fR: Point; fL: Point;
  lean: number; spineA: number;
}
export declare const CFG: Cfg;
export declare const REST: Pose;
export declare function clonePose(p: Pose): Pose;
export declare function wave(t: number, f: number, ph?: number): number;
export declare function computePose(pose: Pose, cfg?: Cfg, origin?: Point): Joints;
export interface GaitSpec {
  label?: string; mood?: string; speed: number; bob: number; hunch: number; head: number;
  stride: number; knee: number; arm: number;
}
export declare function makeGait(g: GaitSpec): Animation;
export declare function heaveBend(t: number): number;

// ---- Loops ----------------------------------------------------------------------------
/**
 * Per-figure variant for loops that take one (greet, carryGrip, highfive): `hand` picks the
 * arm, `hz` the wave rate. Loops without variants ignore it.
 */
export interface AnimVars { hand?: "R" | "L"; hz?: number }
/** A Leremy loop: `frame(t, vars?)` returns the pose at `t` seconds. Staging flags are optional. */
export interface Animation {
  label?: string;
  mood?: string;
  frame(t: number, vars?: AnimVars): Pose;
  seated?: boolean; rope?: boolean;
  swirl?: boolean; book?: boolean; cane?: boolean; paddle?: boolean;
  chair?: boolean; desk?: boolean; mega?: boolean; phone?: boolean; laptop?: boolean;
  [flag: string]: unknown;
}
export declare const LOOPS: Record<string, Animation>;
export declare const ANIMATIONS: Record<string, Animation>;
export declare const EXTRA_ANIMATIONS: Record<string, Animation>;
export declare const ALL_ANIMATIONS: Record<string, Animation>;
export declare const BOW_CYCLE: number;

// ---- Motion tools ---------------------------------------------------------------------
export declare const DEG: number;
export declare function clamp(v: number, a: number, b: number): number;
export declare function lerp(a: number, b: number, k: number): number;
export declare function smooth(u: number): number;
export type EaseName = "lin" | "io" | "in" | "out" | "snap" | "back" | "step";
export declare const EASE: Record<EaseName, (u: number) => number>;
/** One key: `[time, values, ease?]` (values may be a full `ActKeys` such as `R0`), or `[time, "hold"]`. */
export type TrackKey =
  | [t: number, values: Partial<ActKeys> | Record<string, number>, ease?: EaseName | "auto"]
  | [t: number, hold: "hold"];
export interface Track {
  channels: string[];
  end: number;
  get(channel: string, t: number): number | undefined;
  at(t: number): Record<string, number>;
}
export declare function track(keys: TrackKey[]): Track;
export interface TimeStop { t: number; hold: number }
export interface TimeMap { toAnim(real: number): number; toReal(anim: number): number; extra: number }
export declare function timeMap(stops: TimeStop[]): TimeMap;
export declare function spring(tr: Track, channel: string, dur: number, f?: number, z?: number, rate?: number): (t: number) => number;
export declare function ik(S: Point, T: Point, a: number, b: number, sign: number): { j: Point; e: Point };

// ---- Keyed acts -----------------------------------------------------------------------
/**
 * The keyed channels of an act (elbow/knee relative, degrees unless noted).
 * Which leg channels count depends on the act's `legs`:
 * - `"ik"` (planted feet): the legs follow the foot targets `fRx`/`fRy`/`fLx`/`fLy` and the
 *   pelvis (`bob`, `air`); the knees are solved. `lRU`/`lRK`/`lLU`/`lLK` are ignored.
 * - `"fk"`: the legs follow `lRU`/`lRK`/`lLU`/`lLK`, with the lowest foot kept on the ground;
 *   the foot targets are ignored.
 */
export interface ActKeys {
  /** Slide the whole figure sideways (rig units). */
  x: number;
  lean: number; head: number; hunch: number;
  /** Pelvis down (rig units, + = lower). With IK legs the feet stay planted and the knees bend. */
  bob: number;
  /** Pelvis and foot targets up together (rig units): a jump. */
  air: number;
  aRU: number; aRE: number; aLU: number; aLE: number;
  /** FK legs only: thigh and knee, right and left. */
  lRU: number; lRK: number; lLU: number; lLK: number;
  /** IK legs only: each foot's x offset from the pelvis line (rest 17 / -17, rig units). */
  fRx: number; fLx: number;
  /** IK legs only: each foot's height above the ground (rest 0, rig units). */
  fRy: number; fLy: number;
}
export interface Act {
  leremy?: string;
  dur: number;
  /** Real (wall) duration including hit-stops. */
  real: number;
  knees: "forward" | "outward";
  legs: "ik" | "fk";
  /** Still pose time in real seconds. */
  still?: number;
  sample(tReal: number): ActKeys;
  [extra: string]: unknown;
}
export declare const ACTS: Record<string, Act>;
export declare const ACT_REST_KEYS: ActKeys;
export declare const R0: ActKeys;
export declare function actJoints(keys: ActKeys, act: Act | { legs?: string; knees?: string }, cfg?: Cfg, origin?: Point): Joints;

// ---- Drawing --------------------------------------------------------------------------
export interface DrawOpts {
  color?: string;
  /** Which arm holds a prop (the near arm). Default "R". */
  arm?: "L" | "R";
  mega?: boolean; megaColor?: string;
  book?: boolean;
  phone?: boolean; phoneRot?: number;
  swirl?: boolean; laptop?: boolean;
  chair?: boolean; chairColor?: string;
  desk?: boolean; deskColor?: string; screenColor?: string;
  cane?: boolean; paddle?: boolean;
  /** Seconds, for animated props (swirl, paddle). */
  time?: number;
  /** Rim width in CSS px. Default 2; 0 = off. */
  rim?: number;
  /** Figure units to CSS px. Default 1. */
  scale?: number;
  /** Device pixel ratio. Default 1. */
  dpr?: number;
  order?: "rim" | "leremy";
  cutFirst?: boolean;
  groundY?: number;
  /**
   * The app's own prop, called once per figure. `e` is the rim in figure units (0 when off);
   * `cut(pathFn)` runs `pathFn` on a cutting context so the prop's rim is erased around it.
   * Where it runs is set by `propLayer`.
   */
  prop?: (g: CanvasRenderingContext2D, e: number, cut: (pathFn: (c: CanvasRenderingContext2D) => void) => void) => void;
  /**
   * Where `prop` draws. `"under"` (default): after the near arm's cut and before its fill, so
   * the near arm covers the prop. `"over"`: after the whole figure (near arm and head), where
   * the built-in props draw, so the prop gets a rim against the figure.
   */
  propLayer?: "under" | "over";
}
export declare const DEFAULT_COLOR: { light: string; dark: string };
/**
 * Draw one figure. For single figures only: with rims on, each call clears and composites a
 * canvas-sized offscreen surface, so for crowds use `createLayer`.
 */
export declare function draw(ctx: CanvasRenderingContext2D, j: Joints, cfg?: Cfg, opts?: DrawOpts): void;
export declare function drawFigure(g: CanvasRenderingContext2D, j: Joints, cfg?: Cfg, opts?: DrawOpts): void;
export declare function drawBatched(ctx: CanvasRenderingContext2D, j: Joints, cfg?: Cfg, color?: string): void;
export declare function canBatch(opts?: DrawOpts): boolean;
export declare function rimUnits(opts?: DrawOpts): number;
export declare function drawShadow(ctx: CanvasRenderingContext2D, cx: number, groundY: number, w: number, color?: string): void;
export declare function drawSmoke(ctx: CanvasRenderingContext2D, x: number, y: number, spread: number, alpha: number, seed: number, t: number, color?: string): void;
export declare function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void;
export interface Surface {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
}
export declare function createSurface(w: number, h: number): Surface | null;

// ---- Crowds ---------------------------------------------------------------------------
/** A 2D affine transform: `[a, b, c, d, e, f]` as in `setTransform`, or a DOMMatrix-like object. */
export type Transform2D =
  | [a: number, b: number, c: number, d: number, e: number, f: number]
  | { a: number; b: number; c: number; d: number; e: number; f: number };
export interface LayerFigureOpts extends DrawOpts {
  /** Depth: figures draw back to front by ascending groundY. */
  groundY?: number;
  /**
   * The figure's own transform in CSS px, applied on top of the layer's (main) transform.
   * With it, give joints in figure units; `scale` defaults to the transform's scale,
   * `sqrt(|ad - bc|)`, so rims stay `rim` CSS px (an explicit `scale` wins). Built-in props
   * draw at the figure's scale.
   */
  transform?: Transform2D;
}
export interface Layer {
  /** Start a frame: clears the queue and the layer. Call it every frame, before `add`. */
  begin(): void;
  add(joints: Joints, cfg?: Cfg, opts?: LayerFigureOpts): void;
  end(): void;
}
/**
 * A shared offscreen layer for crowds (up to ~100 rimmed figures); one surface per layer.
 * Direct mode: `createSurface: () => null` draws straight onto `canvas`, with no offscreen
 * copy. The canvas must then be empty when `end()` runs, because rims erase what is beneath;
 * paint backgrounds and shadows after `end()` with `globalCompositeOperation =
 * "destination-over"`.
 */
export declare function createLayer(
  canvas: HTMLCanvasElement,
  options?: { createSurface?: (w: number, h: number) => Surface | null },
): Layer;

// ---- Moves and stills -----------------------------------------------------------------
export interface LoopMove extends Animation { kind: "loop"; still: number }
export interface ActMove extends Act { kind: "act" }
export type Move = LoopMove | ActMove;
export declare const STILLS: Record<string, number>;
/** A loop name ("friendly") or a keyed act ("act:wave"). Null for an unknown name. */
export declare function getMove(name: string): Move | null;
export declare function stillTime(name: string): number | null;
export declare function stillJoints(name: string, cfg?: Cfg, origin?: Point): Joints;

// ---- Component ------------------------------------------------------------------------
export interface BobitProps {
  /** Loop name ("friendly") or keyed act ("act:wave"). Unknown names draw the rest pose. */
  move?: string;
  /**
   * Figure colour: an ev-ui token name (a key of `colors`, e.g. "evMutedBlue") or a CSS colour.
   * Default `DEFAULT_COLOR` for light or dark.
   */
  color?: string;
  dark?: boolean;
  /** Canvas height in CSS px (width follows the motion envelope, 7:9). Default 120. */
  size?: number;
  /** Rim width in CSS px. Default 2; 0 = off. */
  rim?: number;
  className?: string;
  /** Accessible name. Without it the canvas is aria-hidden. */
  label?: string;
}
export declare function Bobit(props: BobitProps): React.JSX.Element;
