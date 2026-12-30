import { clonePose, wave, REST, makeGait } from './rig.js';

/** Duration of the toddler fall-and-recover sequence (the fall + scold animations). */
const SEQ_FALL = 4.5;
/**
 * The bow's cycle: fold down, hold, rise, then stand before the next one.
 *
 * The STAND is what makes it read as repeated bowing rather than as a bobbing idle -- without
 * a real pause the figure just oscillates. Chris asked for "bow, repeatedly".
 */
const BOW_FOLD = 0.5;
const BOW_HOLD = 0.4;
const BOW_RISE = 0.5;
/**
 * 0.6, not the 1.2 this shipped with first.
 *
 * At 1.2 the cycle was 2.6s and a bower stood upright for 46% of it -- and since every bower
 * carries his own phase offset, that meant about half the cast was standing at any instant,
 * indistinguishable from an audience member between claps. Counted on a contact sheet: 4 of 5
 * bowing at one instant, 2 of 3 at another, exactly what the duty cycle predicts.
 *
 * At 0.6 the cycle is 2.0s and he is folded 70% of the time, while 0.6s upright is still a
 * clear beat between bows rather than a continuous bob.
 */
const BOW_STAND = 0.6;
export const BOW_CYCLE = BOW_FOLD + BOW_HOLD + BOW_RISE + BOW_STAND;

/** Ease in and out, so he leans into the bow and settles out of it rather than snapping. */
function bowEase(k) {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
}

/** How deep into the bow he is, 0 standing to 1 fully folded, across one cycle. */
function bowDepth(c) {
  if (c < BOW_FOLD) return bowEase(c / BOW_FOLD);
  if (c < BOW_FOLD + BOW_HOLD) return 1;
  if (c < BOW_FOLD + BOW_HOLD + BOW_RISE) {
    return bowEase(1 - (c - BOW_FOLD - BOW_HOLD) / BOW_RISE);
  }
  return 0;
}

/** Leremy's poses, ported from CTC (which ported them from the original figures rig). */
export const ANIMATIONS = {
  bored: {
    label: "Bored", mood: "…is this still loading?",
    frame(t) {
      const p = clonePose(REST);
      const br = wave(t, 0.28);              // slow breathing
      p.bob = br * 3 + 2;
      p.headTilt = 12 + wave(t, 0.18) * 6;   // head lolls to the side
      p.lean = wave(t, 0.13) * 2;
      p.armRU = 13 + br * 3; p.armRF = 9 + br * 2;
      p.armLU = -13 - br * 2; p.armLF = -9 - br * 2;
      const shift = wave(t, 0.13);
      p.legRU = 7 + shift * 3; p.legLU = -7 + shift * 3;   // idle weight-shift
      return p;
    },
  },
  friendly: {
    label: "Friendly wave", mood: "hey there! 👋",
    frame(t) {
      const p = clonePose(REST);
      p.bob = wave(t, 0.9) * 2.5 + 1;
      p.headTilt = -6 + wave(t, 0.9) * 3;
      // right arm up and waving (up-and-out to the right)
      p.armRU = 150;
      p.armRF = 152 + wave(t, 1.6) * 24;
      p.armLU = -18; p.armLF = -14;
      return p;
    },
  },
  present: {
    label: "Presenting", mood: "…and THAT's the plan.",
    frame(t) {
      const p = clonePose(REST);
      p.lean = -3;
      p.bob = wave(t, 0.5) * 2;
      p.headTilt = -6;
      // right arm extended, pointing out toward the content
      p.armRU = 88 + wave(t, 0.5) * 6;
      p.armRF = 94 + wave(t, 0.5) * 8;
      // left hand on hip (elbow out, hand back toward waist)
      p.armLU = -52; p.armLF = 132;
      return p;
    },
  },
  shrug: {
    label: "Shrug", mood: "don't ask me ¯\\_(ツ)_/¯",
    frame(t) {
      const p = clonePose(REST);
      // shrug pulse every ~3.5s: up, hold a beat, drop
      const c = ((t % 3.5) + 3.5) % 3.5;
      const sh = Math.min(1, Math.max(0, c / 0.5)) * Math.min(1, Math.max(0, (2.2 - c) / 0.6));
      p.bob = 2 - sh * 4;
      p.hunch = -3 - sh * 4;
      p.headTilt = wave(t, 0.2) * 4 + sh * 12;   // head cocks with the shrug
      // elbows pin to the sides, forearms swing out palms-up
      p.armRU = 15 + sh * 30; p.armRF = 11 + sh * 130;
      p.armLU = -15 - sh * 30; p.armLF = -11 - sh * 130;
      return p;
    },
  },
  confused: {
    label: "Confused", mood: "wait… what does this button do?",
    frame(t) {
      const p = clonePose(REST);
      const br = wave(t, 0.3);
      p.bob = br * 2;
      p.lean = -2;
      p.hunch = -5;
      p.headTilt = -10 + wave(t, 0.12) * 8;      // puzzling side to side
      // scratching the crown: elbow flared WAY out, forearm folded back over the head
      p.armRU = 122 + wave(t, 0.25) * 4;
      p.armRF = 218 + wave(t, 2.2) * 9;          // scratch-scratch wiggle
      // left hand on hip
      p.armLU = -52; p.armLF = 132;
      // weight on one leg
      p.legRU = 4; p.legLU = -14; p.legLF = -8;
      return p;
    },
  },
  spent: {
    label: "Spent", mood: "that… was a LOT of research", swirl: true,
    frame(t) {
      // strong still silhouette, minimal motion: doubled over,
      // hands braced on the thighs, catching breath
      const p = clonePose(REST);
      const br = wave(t, 0.25);                  // slow heavy breathing only
      p.lean = 5;
      p.hunch = -(44 + br * 3);                  // deep forward fold
      p.headTilt = -8 + br * 2;                  // head hanging
      p.bob = 4 + br * 1.5;
      // arms straight down, hands braced on the thighs
      p.armRU = 58; p.armRF = 26;
      p.armLU = 46; p.armLF = 18;
      // knees buckled
      p.legRU = 14; p.legRF = -20;
      p.legLU = -4; p.legLF = -16;
      return p;
    },
  },
  notlistening: {
    label: "Not listening", mood: "la la la, can't hear you",
    frame(t) {
      // strong still: both hands clamped over the ears, elbows flared wide.
      // Motion is just breathing + an occasional emphatic head shake.
      const p = clonePose(REST);
      const br = wave(t, 0.28);
      p.bob = 1 + br * 1.5;
      p.hunch = -4;
      // head shake burst every ~3.2s
      const c = ((t % 3.2) + 3.2) % 3.2;
      const win = c < 0.9 ? Math.sin(Math.PI * c / 0.9) : 0;
      p.headTilt = Math.sin(t * 22) * 10 * win;
      // hands ON the ears: elbows flared out horizontally, forearms folded
      // tightly back in so the hands press the sides of the head
      p.armRU = 105 + br * 2; p.armRF = 194;
      p.armLU = -105 - br * 2; p.armLF = -194;
      // planted stance
      p.legRU = 10; p.legLU = -10;
      return p;
    },
  },
  witsend: {
    label: "Wits' end", mood: "you have GOT to be kidding me", seated: true, chair: true, desk: true,
    frame(t) {
      // profile: reclined back in an office chair at a desk, slumped away from
      // the monitor. Every few seconds a hand drags down the face. At wits' end.
      const p = clonePose(REST);
      const br = wave(t, 0.3);
      p.lean = 2;
      p.hunch = 22 + br * 2;                    // reclined back into the chair
      p.bob = 2 + br * 1.2;
      // hand-drag-down-the-face gesture every ~6s
      const c = ((t % 6) + 6) % 6;
      const drag = c < 2.2 ? Math.sin(Math.PI * (c / 2.2)) : 0;   // 0 -> 1 -> 0
      p.headTilt = 24 + br * 3 - drag * 12;     // head thrown back, dips as the hand covers it
      // right arm limp on the armrest, sweeps up to the face during the drag
      p.armRU = 26 + br * 2 + drag * 122;
      p.armRF = 14 + drag * 150;
      // left arm hangs limp
      p.armLU = -30 - br * 2; p.armLF = -18;
      // legs out under the desk, lazy alternating foot bounce
      p.legRU = 82; p.legRF = 18 + wave(t, 0.5) * 4;
      p.legLU = 74; p.legLF = 10 + wave(t, 0.5, Math.PI) * 4;
      return p;
    },
  },
  exhausted: {
    label: "Exhausted", mood: "I. Am. So. Tired.",
    frame(t) {
      const p = clonePose(REST);
      const br = wave(t, 0.35);              // heavy slow breathing
      p.lean = 15 + br * 3;
      p.bob = br * 5 + 6;
      p.headTilt = 26 + br * 5;              // head hangs
      // arms dangle heavily
      p.armRU = 8 + br * 4; p.armRF = 6 + br * 3;
      p.armLU = -8 - br * 4; p.armLF = -6 - br * 3;
      // knees slightly buckled
      p.legRU = 9; p.legRF = -3; p.legLU = -9; p.legLF = 3;
      return p;
    },
  },
  sassy: {
    label: "Sassy", mood: "oh, we're doing THIS?",
    frame(t) {
      const p = clonePose(REST);
      p.lean = -6;
      p.bob = wave(t, 0.7) * 2;
      p.headTilt = -16 + wave(t, 0.7) * 3;
      // left hand firmly on hip
      p.armLU = -52; p.armLF = 132;
      // right arm gestures dismissively now and then
      const g = Math.max(0, wave(t, 0.4));
      p.armRU = 30 + g * 34;
      p.armRF = 24 + g * 54 + wave(t, 1.2) * 10;
      // cocked hip: weight on right leg, left leg kicked out
      p.legRU = 4; p.legLU = -18; p.legLF = -12;
      return p;
    },
  },
  // ── gait explorer: lateral walks, pitched FORWARD (negative hunch = toward travel) ──
  stroll:  makeGait({ label: "Stroll", mood: "just moseying…", speed: 2.0, stride: 24, hunch: -7, knee: 30, arm: 14, bob: 3, head: -5 }),
  shuffle: makeGait({ label: "Shuffle", mood: "five more minutes…", speed: 1.5, stride: 10, hunch: -12, knee: 12, arm: 5, bob: 1.5, head: -9 }),
  strut:   makeGait({ label: "Strut", mood: "yeah, I own this ledge.", speed: 2.2, stride: 30, hunch: -5, knee: 34, arm: 26, bob: 4, head: -6 }),
  scurry:  makeGait({ label: "Scurry", mood: "late late late late", speed: 4.6, stride: 15, hunch: -16, knee: 26, arm: 8, bob: 2, head: -7 }),
  march:   makeGait({ label: "March", mood: "hup, two, three, four", speed: 2.4, stride: 34, hunch: -2, knee: 6, arm: 30, bob: 5, head: 0 }),
  sneak:   makeGait({ label: "Sneak", mood: "shhh… nobody saw that", speed: 1.3, stride: 22, hunch: -22, knee: 52, arm: 10, bob: 6, head: -11 }),
  trudge:  makeGait({ label: "Trudge", mood: "why is this site SO long", speed: 1.1, stride: 13, hunch: -16, knee: 16, arm: 6, bob: 5, head: -15 }),
  carry: (() => {
    const g = makeGait({ label: "Carrying", mood: "beam coming through!", speed: 1.8, stride: 18, hunch: -14, knee: 22, arm: 0, bob: 2.5, head: -6 });
    const base = g.frame;
    g.frame = (t) => { const p = base(t); p.armRU = 16; p.armRF = 6; p.armLU = -16; p.armLF = -6; return p; };
    return g;
  })(),
  // Hauling something far too big for two people: the beam crew's Fallacy Finders button is a
  // ~340x102 slab, wider than four of them and taller than any. Everything here is `carry` pushed
  // toward strain — shorter steps, folded deeper, arms hanging nearly straight so the hands sit as
  // low as the rig reaches, the head lifted relative to the fold (so he is not simply staring at
  // his shoes), and a small sag each time the weight lands on a foot.
  //
  // `head: 8` is relative to a spine already folded 26 forward, so the head still reads net-forward
  // in world space. That is the intent: hunched over the load, not craning over it.
  //
  // Note the speed: the crew walks this load FASTER than the ball or the line, not slower. It
  // covers part of the .meta-row on the way past, and pace is the only thing that keeps that brief.
  // So the strain has to live entirely in the pose — which reads truer anyway. Someone hustling
  // under a load too heavy for them, rather than someone crawling.
  hefty: (() => {
    const g = makeGait({ label: "Heavy haul", mood: "…who ordered the big one?", speed: 1.5, stride: 11, hunch: -26, knee: 16, arm: 0, bob: 2, head: 8 });
    const base = g.frame;
    g.frame = (t) => {
      const p = base(t);
      p.armRU = 2; p.armRF = 1; p.armLU = -2; p.armLF = -1;   // straight down: lowest hands the rig gives
      // A sag onto the weight-bearing leg. Bounded, because makeGait leaves the planted (rear) leg
      // fully straight — `legRF = legRU - max(0, sw) * knee` zeroes the knee bend on that side — so
      // there is no slack to absorb a pelvis drop and the foot goes through the floor instead.
      // Measured lowest ink below the floor line at the crew's S = 0.32, where every shipped gait
      // already sits at 2px because of the round cap on the foot:
      //     sag  0 -> 2px    8 -> 3px    16 -> 6px
      //     sag  4 -> 2px   11 -> 4px    24 -> 8px
      // 8 is the most weight available for 1px past the house baseline.
      const plant = Math.max(0, -Math.sin(t * 1.5 * Math.PI));
      p.bob += plant * 8;
      p.lean = -4;                                            // braced back a touch against the load
      return p;
    };
    return g;
  })(),
  climb: {
    label: "Climb", mood: "up we go…",
    frame(t) {
      const p = clonePose(REST);
      // spiderman wall-climb: limbs spread wide, moving one at a time —
      // right hand → left foot → left hand → right foot
      const step = (ph) => {
        const x = (((t * 0.55 + ph) % 1) + 1) % 1;
        return x < 0.2 ? (1 - Math.cos((x / 0.2) * Math.PI)) / 2 : 1 - (x - 0.2) / 0.8;
      };
      const rh = step(0), lf = step(0.25), lh = step(0.5), rf = step(0.75);
      p.hunch = -10;
      p.headTilt = 16;                         // eyes on the next hold
      p.bob = -(rh + lf + lh + rf) * 1.6;
      // arms out on wide diagonals, each ratcheting up on its beat
      p.armRU = 108 + rh * 52; p.armRF = 124 + rh * 50;
      p.armLU = -108 - lh * 52; p.armLF = -124 - lh * 50;
      // frog-wide legs, knee climbing on its beat
      p.legRU = 34 + rf * 26;
      p.legRF = p.legRU - 46 - rf * 16;
      p.legLU = -34 - lf * 26;
      p.legLF = p.legLU + 46 + lf * 16;
      return p;
    },
  },
  rope: {
    label: "Rope climb", mood: "hand over hand…", rope: true,
    frame(t) {
      const p = clonePose(REST);
      const sw = Math.sin(t * 1.3 * Math.PI);   // hand-over-hand alternation
      p.hunch = -6;
      p.headTilt = 14;                          // looking up the rope
      p.bob = -Math.abs(sw) * 7;                // body hitches up on each pull
      p.lean = sw * 2;                          // slight sway
      // both hands overhead on the rope, alternating grips
      p.armRU = 168 + sw * 12; p.armRF = 176 + sw * 8;
      p.armLU = -168 + sw * 12; p.armLF = -176 + sw * 8;
      // legs wrapped: knees bent, ankles pinching the rope
      p.legRU = 22 + sw * 6; p.legRF = p.legRU - 68;
      p.legLU = -14 - sw * 6; p.legLF = p.legLU + 62;
      return p;
    },
  },
  peek: {
    label: "Peeking over", mood: "how far down IS that…",
    frame(t) {
      const p = clonePose(REST);
      // careful lean-out every ~5s: creep in, hold, pull back
      const c = ((t % 5) + 5) % 5;
      const pk = Math.min(1, Math.max(0, c / 1.2)) * Math.min(1, Math.max(0, (4.2 - c) / 0.8));
      p.bob = pk * 2;
      p.hunch = -(10 + pk * 26);                // craning forward over the edge
      p.headTilt = -(8 + pk * 14) + wave(t, 2.5) * pk * 2;  // looking down, tiny wobble
      // arms trail behind for counterbalance
      p.armRU = -18 - pk * 40; p.armRF = -14 - pk * 30;
      p.armLU = -26 - pk * 45; p.armLF = -20 - pk * 35;
      // front foot toes the edge, back leg planted
      p.legRU = 14 + pk * 6; p.legRF = 8;
      p.legLU = -16 - pk * 10; p.legLF = -6;
      return p;
    },
  },
  jump: {
    label: "Jump", mood: "wheee!",
    frame(t) {
      const p = clonePose(REST);
      const T = 1.6, ph = (((t % T) + T) % T) / T;
      const e = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
      const crouch = e(0.05, 0.3, ph) - e(0.38, 0.52, ph);   // wind up, then release
      const airT = e(0.38, 0.92, ph);
      const air = Math.sin(Math.PI * airT);                   // airborne arc
      const land = Math.sin(Math.PI * e(0.9, 1.0, ph));       // landing absorb
      p.bob = crouch * 14 - air * 48 + land * 6;
      p.hunch = -8 + crouch * -14 + air * 6 - land * 6;
      p.headTilt = crouch * -6 + air * 10;
      // arms swing back on crouch, throw up in the air
      p.armRU = 15 + crouch * 35 - air * 155; p.armRF = 10 + crouch * 20 - air * 150;
      p.armLU = -15 - crouch * 35 + air * 155; p.armLF = -10 - crouch * 20 + air * 150;
      // asymmetric tuck — lead leg pulls high, trail leg stays long (no heel-click)
      p.legRU = 8 + crouch * 30 + air * 46; p.legRF = 4 - crouch * 55 - air * 80 - land * 16;
      p.legLU = -8 - crouch * 30 + air * 14; p.legLF = -4 + crouch * 55 + air * 32 + land * 16;
      return p;
    },
  },
  sit: {
    label: "Hanging out", mood: "nice view up here", seated: true,
    frame(t) {
      const p = clonePose(REST);
      const br = wave(t, 0.3);
      p.lean = 3;
      p.hunch = -(8 + br * 2);                 // relaxed round back (forward)
      p.bob = br * 1.5;
      // bored + curious: slow scan, occasional lean-in peek over the edge
      const peek = Math.max(0, wave(t, 0.07, 1)) ** 6;
      p.hunch -= peek * 18;
      p.headTilt = wave(t, 0.09) * 16 + peek * 12;
      p.armRU = 26 + br * 2; p.armRF = 10;
      p.armLU = -22 - br * 2; p.armLF = -8;
      // seated: thighs out front, shins dangling, lazy alternating kick
      p.legRU = 82; p.legRF = 6 + wave(t, 0.45) * 14;
      p.legLU = 74; p.legLF = 4 + wave(t, 0.45, Math.PI) * 14;
      return p;
    },
  },
  read: {
    label: "Reading", mood: "just one more chapter…", seated: true, book: true,
    frame(t) {
      const p = clonePose(REST);
      const br = wave(t, 0.28);
      p.lean = 4;
      p.hunch = -(22 + br * 3);               // curled FORWARD over the book
      p.bob = br * 1.5;
      p.headTilt = -(12 + br * 2);            // eyes down on the page
      // page-flip twitch every few seconds
      const flip = Math.max(0, wave(t, 0.18)) ** 10;
      // relaxed asymmetric hold in front of the curled body
      p.armRU = 62 + br * 2; p.armRF = 132 + flip * 26;
      p.armLU = 42 - br * 2; p.armLF = 108 + br * 3;
      // seated, one lazy bounce
      p.legRU = 78; p.legRF = 12 + wave(t, 0.3) * 6;
      p.legLU = 70; p.legLF = 5;
      return p;
    },
  },
  holdannoyed: {
    label: "Holding (annoyed)", mood: "you CANNOT be serious",
    frame(t) {
      // still gripping his end of the line, head swiveling in exasperation
      // between the slacker and you
      const p = clonePose(REST);
      const look = Math.min(1, t / 0.35);
      p.bob = 0.5;
      p.armRU = 16; p.armRF = 6;
      p.armLU = -16; p.armLF = -6;
      p.headTilt = wave(t, 0.5) * 20 * look;
      p.hunch = -4 * look;
      p.legRU = 9; p.legLU = -9;
      return p;
    },
  },
  annoyed: {
    label: "Annoyed", mood: "seriously? we're CARRYING here",
    frame(t) {
      // exasperated partner: both hands on hips, head swiveling
      // between the slacker and you
      const p = clonePose(REST);
      const look = Math.min(1, t / 0.35);
      p.bob = 1;
      p.hunch = -6 * look;
      p.headTilt = wave(t, 0.4) * 16 * look;
      p.armRU = 15 + 37 * look; p.armRF = 11 - 143 * look;
      p.armLU = -15 - 37 * look; p.armLF = -11 + 143 * look;
      return p;
    },
  },
  greet: {
    label: "Greet", mood: "oh! hi there",
    // v = { hand:'R'|'L', hz } lets each figure wave with a different hand / speed
    frame(t, v = {}) {
      v = v || {};
      const hz = v.hz || 1.6;
      const p = clonePose(REST);
      const look = Math.min(1, t / 0.35);
      p.bob = 1 + wave(t, 0.9) * 1.5;
      p.hunch = -4 * look;
      p.headTilt = -12 * look + wave(t, 0.5) * 3;
      const wv = Math.min(1, Math.max(0, (t - 0.55) / 0.3));
      const osc = t > 0.9 ? wave(t, hz) * 24 : 0;
      if (v.hand === 'L') { p.armLU = -15 - 137 * wv; p.armLF = -11 - 143 * wv - osc; }
      else { p.armRU = 15 + 137 * wv; p.armRF = 11 + 143 * wv + osc; }
      return p;
    },
  },
  greetseat: {
    label: "Greet (seated)", mood: "oh! hi there", seated: true,
    frame(t, v = {}) {
      v = v || {};
      const hz = v.hz || 1.6;
      const p = clonePose(REST);
      const look = Math.min(1, t / 0.35);
      p.bob = wave(t, 0.9) * 1.2;
      p.hunch = -6 * look;
      p.headTilt = -16 * look + wave(t, 0.5) * 3;
      const wv = Math.min(1, Math.max(0, (t - 0.55) / 0.3));
      const osc = t > 0.9 ? wave(t, hz) * 24 : 0;
      if (v.hand === 'L') { p.armLU = -26 - 126 * wv; p.armLF = -10 - 144 * wv - osc; p.armRU = 22; p.armRF = 8; }
      else { p.armRU = 26 + 126 * wv; p.armRF = 10 + 144 * wv + osc; p.armLU = -22; p.armLF = -8; }
      p.legRU = 82; p.legRF = 10;
      p.legLU = 74; p.legLF = 6;
      return p;
    },
  },
  standstill: {
    label: "Standing by", mood: "\u2026",
    frame(t) {
      const p = clonePose(REST);
      p.bob = wave(t, 0.3) * 1.5;
      p.headTilt = wave(t, 0.08) * 6;
      return p;
    },
  },
  paddleball: {
    label: "Paddleball", mood: "boing\u2026 boing\u2026 boing", paddle: true,
    // the ball's bounce (drawPaddleball) uses the SAME t, so the taps line up
    frame(t) {
      const p = clonePose(REST);
      const tap = Math.abs(Math.sin(t * 1.5 * Math.PI));   // 0 at each tap, 1 between
      const hit = 1 - tap;                                  // spikes to 1 on the tap
      p.lean = 3;
      p.bob = 1 + hit * 2;                                  // tiny dip on each tap
      p.headTilt = -6 - hit * 4;                            // watching the ball, nods on the tap
      // right arm holds the paddle out in front, giving little upward taps
      p.armRU = 92 - hit * 8; p.armRF = 44 - hit * 10;
      // left arm relaxed at the side
      p.armLU = -14; p.armLF = -12;
      return p;
    },
  },
  toddle: {
    label: "Toddle", mood: "wobble wobble!",
    frame(t) {
      const p = clonePose(REST);
      const sw = wave(t, 1.5);                    // quick little steps
      p.bob = -Math.abs(sw) * 5 + 2;
      p.lean = sw * 5;                            // big side-to-side sway
      p.hunch = -6;
      p.headTilt = -2 + sw * 3;
      p.legRU = sw * 16; p.legLU = -sw * 16;
      p.legRF = p.legRU - Math.max(0, sw) * 22;
      p.legLF = p.legLU - Math.max(0, -sw) * 22;
      p.armRU = 42 + sw * 8; p.armRF = 22;        // arms out for balance
      p.armLU = -42 - sw * 8; p.armLF = -22;
      return p;
    },
  },
  elder: {
    label: "Elder", mood: "back in my day\u2026", cane: true,
    frame(t) {
      // Cane held vertical (a planted 3rd leg). The hand stays steady; the body
      // HEAVES down onto the cane each stride and hunches to bear its weight.
      const p = clonePose(REST);
      const s = wave(t, 0.5);                       // slow step cycle
      const w = Math.abs(s);                        // weight-bearing, peaks mid-stride
      p.hunch = -42 - w * 8;                        // deeply stooped over the cane
      p.headTilt = -14;                             // head hangs forward
      p.lean = 5 + s * 3;                           // rocks over the cane
      p.bob = 1 + w * 15;                           // pronounced hitch onto the cane
      p.legRU = s * 9; p.legLU = -s * 9;            // short shuffle steps
      p.legRF = p.legRU - Math.max(0, s) * 7;
      p.legLF = p.legLU - Math.max(0, -s) * 7;
      p.armRU = 66; p.armRF = 34;                   // cane hand reaches well forward, clear of his legs
      p.armLU = -12; p.armLF = -8;                  // free arm hangs
      return p;
    },
  },
  elderangry: {
    label: "Elder (angry)", mood: "get off my lawn!", cane: true,
    frame(t) {
      const p = clonePose(REST);
      p.hunch = -18;                              // straightens up to tell you off
      p.headTilt = -4 + wave(t, 0.7) * 4;         // glaring up at you
      p.lean = 2;
      p.legRU = 10; p.legLU = -12; p.legLF = -6;  // planted stance
      const shake = wave(t, 1.1);                 // BIG, SLOW cane swings
      p.armRU = 140 + shake * 30;
      p.armRF = 118 + shake * 46;
      p.armLU = -18; p.armLF = -10;
      return p;
    },
  },
  fall: {
    label: "Fell down", mood: "whoops!", seated: true,
    // t = elapsed seconds of the ~4.5s fall-and-recover sequence (SEQ_FALL)
    frame(t) {
      const p = clonePose(REST);
      if (t < SEQ_FALL - 0.9) {
        // sitting on the ground \u2014 gentle, slow (no fast flailing)
        p.lean = 6; p.hunch = 8;
        p.headTilt = 8 + wave(t, 0.7) * 4;
        p.legRU = 70; p.legRF = 12; p.legLU = 58; p.legLF = 8;   // sprawled out front
        p.armRU = 50 + wave(t, 0.7) * 4; p.armRF = 26;
        p.armLU = -50 - wave(t, 0.7) * 4; p.armLF = -24;
      } else {
        // being stood back up by the parent
        const k = Math.min(1, (t - (SEQ_FALL - 0.9)) / 0.9);
        p.lean = 6 * (1 - k);
        p.hunch = 8 * (1 - k) - 4 * k;
        p.headTilt = 8 * (1 - k);
        p.legRU = 70 * (1 - k) + 8 * k; p.legRF = 12 * (1 - k) + 3 * k;
        p.legLU = 58 * (1 - k) - 8 * k; p.legLF = 8 * (1 - k) - 3 * k;
        p.armRU = 50 * (1 - k) + 120 * k; p.armLU = -50 * (1 - k) - 120 * k;   // arms lift as he's raised
        p.armRF = 26; p.armLF = -24;
      }
      return p;
    },
  },
  scold: {
    label: "Come on, kid", mood: "up you get\u2026",
    // t = elapsed of the same ~4.5s sequence: gesture -> swoop down -> lift
    frame(t) {
      const p = clonePose(REST);
      if (t < 1.8) {
        // "come on, man" \u2014 arm flung out to the side, exasperated head shake
        const br = wave(t, 0.6);
        p.lean = -3;
        p.headTilt = -6 + wave(t, 0.8) * 5;
        p.armRU = 96 + br * 5; p.armRF = 100 + br * 8;   // arm out and away
        p.armLU = -18; p.armLF = -12;
      } else if (t < SEQ_FALL - 0.9) {
        // swoop DOWN toward the kid \u2014 bend over, reach down
        const k = Math.min(1, (t - 1.8) / (SEQ_FALL - 0.9 - 1.8));
        p.hunch = -46 * k; p.lean = 8 * k; p.headTilt = -20 * k; p.bob = 8 * k;
        p.armRU = 15 + 58 * k; p.armRF = 11 + 34 * k;
        p.armLU = -15 - 58 * k; p.armLF = -11 - 34 * k;
      } else {
        // stand back up, lifting the kid
        const k = Math.min(1, (t - (SEQ_FALL - 0.9)) / 0.9);
        p.hunch = -46 * (1 - k); p.lean = 8 * (1 - k); p.headTilt = -20 * (1 - k); p.bob = 8 * (1 - k);
        p.armRU = 73; p.armRF = 45; p.armLU = -73; p.armLF = -45;   // arms forward, holding him up
      }
      return p;
    },
  },
  toddlemarch: {
    label: "Stiff toddle", mood: "wheee \u2014 whoa!",
    frame(t) {
      const p = clonePose(REST);
      const sw = wave(t, 1.3);
      p.bob = -Math.abs(sw) * 3 + 2;
      p.lean = sw * 7;                          // big wobble, about to topple
      p.hunch = -4;
      p.headTilt = -2 + sw * 4;
      p.legRU = sw * 20; p.legLU = -sw * 20;    // STIFF legs, barely any knee bend
      p.legRF = p.legRU * 0.2; p.legLF = p.legLU * 0.2;
      p.armRU = 72 + sw * 10; p.armRF = 30;     // arms flared out wide for balance
      p.armLU = -72 - sw * 10; p.armLF = -30;
      return p;
    },
  },
  presentup: {
    label: "Presenting (up)", mood: "ta-da — check this one out!",
    frame(t) {
      // proud host pointing up at the feature above him; hand-on-hip, excited bounce
      const p = clonePose(REST);
      p.lean = -3;
      p.bob = 1 + wave(t, 1.1) * 2;                 // proud little bounce
      p.headTilt = -14;                             // looking up at it
      p.armRU = 158 + wave(t, 1.1) * 4;             // right arm up-and-out, pointing
      p.armRF = 150 + wave(t, 1.1) * 4;
      p.armLU = -52; p.armLF = 132;                 // left hand on hip
      return p;
    },
  },
  heave: {
    label: "Pick it up", mood: "…annd, lift.",
    frame(t) {   // straight-back hinge: folds deep at the hips so the HEAD drops toward the line
      const p = clonePose(REST);
      const bend = Math.sin(Math.min(1, t / 1.2) * Math.PI);  // 0 -> 1 (crouch) -> 0
      p.hunch = -42 * bend;                 // deep forward fold — the head bobs well down
      p.bob = 10 * bend;
      p.headTilt = -18 * bend;
      p.legRU = 10 * bend; p.legRF = 8 * bend;      // legs stay nearly straight & PLANTED (shins ~down, 0°=down)
      p.legLU = -10 * bend; p.legLF = -8 * bend;
      p.armRU = 16 + 44 * bend; p.armRF = 6 + 34 * bend;     // reach down to the line, then lift back to carry
      p.armLU = -16 - 44 * bend; p.armLF = -6 - 34 * bend;
      return p;
    },
  },
  heave2: {
    label: "Pick it up (squat)", mood: "…annd, lift.",
    frame(t) {   // knee-bending SQUAT: pelvis sinks, but shins stay near-vertical so the feet stay down
      const p = clonePose(REST);
      const bend = Math.sin(Math.min(1, t / 1.2) * Math.PI);  // 0 -> 1 (squat) -> 0
      p.hunch = -14 * bend;                 // back fairly upright
      p.bob = 22 * bend;                    // pelvis drops into the squat
      p.headTilt = -12 * bend;
      p.legRU = 38 * bend; p.legRF = 10 * bend;     // knee juts forward, shin stays ~down → foot PLANTED
      p.legLU = -38 * bend; p.legLF = -10 * bend;   // (staggered lifting stance)
      p.armRU = 30 * bend; p.armRF = 18 + 26 * bend;
      p.armLU = -30 * bend; p.armLF = -18 - 26 * bend;
      return p;
    },
  },
  painhop: {
    label: "Ow, my foot", mood: "OW ow ow!",
    frame(t) {
      const p = clonePose(REST);
      // hop height varies: a slow envelope plus the odd extra-big hop, so it isn't a metronome
      const hop = Math.abs(Math.sin(t * 3.5 * Math.PI));
      const env = 0.68 + 0.32 * Math.sin(t * 0.9 + 0.5);          // slow rise/fall in bounciness
      const bigHop = Math.pow(Math.max(0, Math.sin(t * 0.6)), 4); // occasional exaggerated leap
      const h = hop * env + bigHop * 0.55;
      p.bob = -h * 14 + 2;
      p.lean = 8 + Math.sin(t * 2.3) * 5;                         // lurches side to side as he hops
      p.hunch = -6 + Math.sin(t * 1.7) * 3;
      p.headTilt = -22 + Math.sin(t * 3.1) * 9;                   // head winces/bobs, sometimes glancing up
      const wig = Math.sin(t * 5.5) * 5;                          // the clutched foot jiggles
      p.legRU = 46 + Math.sin(t * 2.1) * 6; p.legRF = -82 + wig;  // hurt foot yanked up
      p.legLU = -6 + h * 4; p.legLF = -3;                         // good leg pumps with each hop
      p.armRU = 40 + wig * 0.6; p.armRF = 98;                     // hands clutch the foot, jostling
      p.armLU = -40 - wig * 0.6; p.armLF = -98;
      return p;
    },
  },
};

ANIMATIONS.walk = ANIMATIONS.stroll;   // scene walker + old references

/** CTC's additions to the rig, ported from CTC. Built on the ported poses where it makes sense. */
export const EXTRA_ANIMATIONS = {
  // `carry` with the arms reaching in, so two carriers can actually hold the trophy between
  // them. `carry` itself is the original rig's beam-crew pose: its arms hang close to the body
  // because a beam wider than four figures sits UNDER the hands. CTC's trophy is 50 units
  // wide against a 150-unit gap, so those hands had nothing to reach for and the logo floated.
  //
  // NOT symmetric, and it cannot be. `computePose` adds the body-bend term `ub = lean + hunch`
  // (~-16 here, from carry's hunch=-14 plus the walk-cycle wave) to BOTH arm angles, and
  // cos(ub + t) != cos(ub - t), so a mirrored pose puts the two hands at DIFFERENT heights --
  // the earlier symmetric 31/39/-31/-39 left a 26-32 unit vertical split between them (hR.y
  // ~ +15.5, hL.y ~ -13.0). The trophy rides the hands' midpoint, so each hand missed the
  // pedestal base by ~14 units: the lead carrier's hand overlapped the pedestal and the rear
  // carrier's hung clear beneath it. Independent left/right angles are the fix.
  //
  // PER-SIDE, via AnimVars.hand, as `greet` does. One pose served both roles at first and only
  // the INNER arm was ever asserted -- so the outer arm inherited the same near-horizontal
  // reach and both carriers stood in a T-pose, arms held straight out into empty space. The
  // contact test could not see it: it constrains the two gripping hands and nothing else. A
  // screenshot caught it. Pass `{ hand: 'R' }` for the rear carrier (reaches right, toward the
  // trophy) and `{ hand: 'L' }` for the lead (reaches left); the other arm keeps `carry`'s own
  // hang, which is what a person not holding anything with it actually does.
  //
  // The gripping-hand angles below are unchanged from the tuning that fixed the two axes --
  // splitting the pose per side moves no hand, it only stops the idle arm copying the reach.
  //
  // These four angles were TUNED AGAINST CTC's trophy-grip contact test, not derived (its span
  // and level checks are ported to poses.test.js) -- change them only by re-running those
  // checks, which are the arbiter on BOTH axes. Tuning log,
  // 2026-09-09, measured over a 10s sweep of the gait (span = distance between the two inner
  // hands, target 50; split = hR.y - hL.y, target 0):
  //
  //   armRU/armRF/armLU/armLF        span            split    note
  //   33 / 41 / -33 / -41            ~46             ~28      the brief's arithmetic; ignored `ub`
  //   50 / 50 / -50 / -50            ~20             --       corrected geometry; overshot inward
  //   31 / 39 / -31 / -39            49.06 - 51.57   26 - 32  x passed, y was never asserted
  //   6 / 107 / -9 / -68             50.15 - 50.35   <= 6.40  both axes; kept
  //
  // Two IK solutions reach the same hand target; the one kept is elbows-at-the-sides with
  // horizontal forearms (elbow-down). Its mirror, armRU=104/armRF=3/armLU=-67/armLF=-8, lands
  // the hands identically but splays the elbows out above shoulder height -- chicken wings.
  // The hands also sit ~23 units higher than the old pose, which lifts the trophy to about rib
  // height; checked against the canvas at both scales, the heads still top the silhouette.
  carryGrip: {
    label: "Carrying (grip)", mood: "mind the trophy",
    frame(t, v = {}) {
      const p = ANIMATIONS.carry.frame(t);
      // Only the arm named reaches for the pedestal. The other keeps carry's hang.
      // Defaults to 'R' so a caller that forgets the variant still grips with one arm
      // rather than neither.
      if (v?.hand === 'L') { p.armLU = -9; p.armLF = -68; }
      else { p.armRU = 6; p.armRF = 107; }
      return p;
    },
  },
  cheer: {
    label: "Cheer", mood: "yes! got it!",
    frame(t) {
      const p = ANIMATIONS.present.frame(t);
      const s = wave(t, 1.05);
      p.armRU = 150 + s * 6; p.armRF = 150 + s * 9;
      p.armLU = -150 - s * 6; p.armLF = -150 - s * 9;
      p.headTilt = -7;
      p.bob = p.bob - 1.5 - Math.abs(s) * 2;
      return p;
    },
  },
  // Not in the source rig — an original addition. Hands stay up (same silhouette as cheer)
  // but the whole body sways and steps side to side with a bouncy beat, and the arms pump
  // out of sync with each other, so it reads as dancing rather than a held celebration pose.
  dance: {
    label: "Dance", mood: "five for five, baby",
    frame(t) {
      const p = clonePose(REST);
      const sway = wave(t, 1.1);
      const pumpR = wave(t, 2.2);
      const pumpL = wave(t, 2.2, Math.PI * 0.6);
      p.lean = sway * 12;
      p.bob = -Math.abs(wave(t, 2.2)) * 5 + 3;
      p.hunch = -4;
      p.headTilt = sway * 10 + pumpR * 4;
      p.armRU = 150 + pumpR * 14;
      p.armRF = 150 + pumpR * 22;
      p.armLU = -150 - pumpL * 14;
      p.armLF = -150 - pumpL * 22;
      p.legRU = 10 + sway * 20;
      p.legLU = -10 - sway * 20;
      p.legRF = -Math.max(0, sway) * 22;
      p.legLF = Math.max(0, -sway) * 22;
      return p;
    },
  },
  /**
   * A theatrical bow, for a bobit earned in the match the player has just finished.
   *
   * DERIVED FROM `spent`, not invented. `spent` is the rig's proven deep forward fold
   * ("doubled over, hands braced on the thighs") and it already answers the two things that
   * would otherwise be guesswork here:
   *
   *   1. NEGATIVE hunch is forward: the gaits pitch toward travel with negative hunch, and
   *      `read` curls forward over the book at -22, while `witsend` uses +22 for "reclined
   *      back into the chair".
   *   2. At a -44 fold, "arms straight down" is armRU 58 / armRF 26, because arm angles hang
   *      from the ALREADY-CURLED torso (`ub = lean + hunch`). Do not re-derive this; spent
   *      measured it.
   *
   * What differs from `spent`: the knees stay STRAIGHT (spent buckles them -- he is winded,
   * not bowing), and the fold is animated on a cycle rather than held.
   */
  bow: {
    label: "Bow", mood: "thank you, thank you",
    frame(t) {
      const p = clonePose(REST);
      const c = ((t % BOW_CYCLE) + BOW_CYCLE) % BOW_CYCLE;
      const k = bowDepth(c);
      // A little breathing at the bottom so a held bow is not perfectly frozen.
      const br = wave(t, 0.9) * k;

      p.lean = 5 * k;
      p.hunch -= 50 * k + br * 2;          // NEGATIVE is forward
      p.headTilt -= 10 * k;                 // head follows the fold down
      p.bob += 4 * k;
      // Arms sweep down and slightly back as he folds, from spent's measured "straight down".
      p.armRU += 58 * k; p.armRF += 26 * k;
      p.armLU += 46 * k; p.armLF += 18 * k;
      return p;
    },
  },
  // Hands meet in front of the chest and part again. Built on `present` rather than REST so
  // the torso keeps its slight forward address -- a clap from a ramrod-straight body reads as
  // a golf clap, which is the wrong note for a room celebrating you.
  //
  // BOTH angles are measured from the upper-body direction `ub`, not from each other: the
  // forearm's angle is absolute, so it does NOT inherit the upper arm's. 0 deg points straight
  // DOWN, +ve toward the viewer's right. The first draft read armRF as an elbow bend and used
  // +96..+130, which swung both forearms past horizontal and produced a textbook T-POSE -- arms
  // straight out to the sides, hands meeting at the fingertips. The joint tests passed it: they
  // asserted the arms were symmetric and that the forearm angle travelled, and a T-pose
  // satisfies both. A pose sheet caught it, exactly as the trophy-grip T-pose was caught.
  //
  // Tuned 2026-09-13 by solving for the hand gap over a grid (gap = hR.x - hL.x; 0 is hands
  // touching, negative means they have crossed through each other):
  //
  //   armRU  armRF   hand.y   gap     note
  //    58    +96..   --       --      the T-POSE; armRF read as an elbow bend
  //    15    -80     44.8    -46.8    elbows pinned to the ribs, hands cross straight through
  //    38    -50     58.5     +0.4    hands meet -- but at HIP height, elbows splayed: this
  //                                   renders as hands-on-hips akimbo, not as clapping
  //    26   -145      5.0     +0.9    hands meet at CHEST height, elbows down -- KEPT (closed)
  //    26   -169      0.2     +31     the open end of the swing            -- KEPT (open)
  //
  // Note the counter-intuitive direction: pushing armRF FURTHER negative opens the hands
  // rather than closing them, because past about -140 the forearm is swinging up toward
  // vertical and the hand stops travelling inward. y=0 is the shoulder line, so hand.y near 5
  // is upper chest and hand.y near 58 is the hip -- which is what made the second attempt read
  // as akimbo despite the hands genuinely touching.
  clap: {
    label: "Clap", mood: "nice one",
    frame(t) {
      const p = ANIMATIONS.present.frame(t);
      const s = wave(t, 3.4);                 // fast: claps are quicker than a wave
      // Amplitude is set by VISIBILITY at band scale, not by anatomy: the band draws figures
      // at scale 0.2, so a 17-unit hand travel is ~3px and reads as standing still. 25 units
      // of forearm swing moves the hands ~6px.
      const swing = -157 + s * 12;            // -169 apart .. -145 together
      p.armRU = 26; p.armRF = swing;
      p.armLU = -26; p.armLF = -swing;

      // Six pixels of hand travel is still marginal on a 39px figure, and widening the arms
      // further just reads as flapping. What carries at that size is the WHOLE SILHOUETTE
      // moving, so the body dips and folds into each clap rather than only the forearms
      // closing: a nod, a small crouch, and a shoulder curl, all on the clap's own beat.
      const beat = Math.max(0, s);            // 0 between claps, 1 at the moment of contact
      p.headTilt = -4 + s * 3;
      p.hunch = p.hunch - beat * 6;           // folds in as the hands meet
      p.bob = p.bob - beat * 4;               // and dips with it
      return p;
    },
  },
  // One arm up and across, body leaning into the partner. PER-SIDE via AnimVars.hand, the
  // same contract `greet` and `carryGrip` use: pass 'R' for the partner standing to the LEFT
  // (he reaches right) and 'L' for the one standing to the right.
  //
  // The non-slapping arm deliberately keeps its hang. Mirroring both arms reads as surrender,
  // not a high-five -- the same trap `carryGrip` documents at length, where the symmetric pose
  // is the intuitive choice and the wrong one.
  highfive: {
    label: "High five", mood: "up top",
    frame(t, v = {}) {
      const p = clonePose(REST);
      const s = wave(t, 2.6);
      p.hunch = -6;
      p.headTilt = -8;
      if (v?.hand === 'L') {
        p.lean = -9;
        p.armLU = -132 - s * 5; p.armLF = -38 - s * 4;
      } else {
        p.lean = 9;
        p.armRU = 132 + s * 5; p.armRF = 38 + s * 4;
      }
      return p;
    },
  },
  // Held out by both arms and both legs, as if two people are stretching him -- the instant the
  // flash leaves him hanging in mid-air, before he drops.
  //
  // Near-horizontal upper arms are CORRECT here. That is a T-pose, and this is the one pose in
  // the catalogue that wants one: he is being held, not doing something with his hands. Both
  // `carryGrip` and `clap` had to be rescued from exactly this shape, so it is worth saying out
  // loud that here it is the point. Nothing in the tests can tell the deliberate one from a
  // mistake -- only looking at it can.
  splayed: {
    label: "Splayed", mood: "...whoa",
    frame(t) {
      const p = clonePose(REST);
      const tremble = wave(t, 7.5);
      p.armRU = 88 + tremble * 4; p.armRF = 92 + tremble * 5;
      p.armLU = -88 - tremble * 4; p.armLF = -92 - tremble * 5;
      p.legRU = 34 + tremble * 3; p.legRF = 12;
      p.legLU = -34 - tremble * 3; p.legLF = -12;
      p.hunch = 4;
      p.headTilt = tremble * 5;
      p.bob = -2;
      return p;
    },
  },
  // Airborne and panicking: arms windmilling right the way round, out of phase with each other,
  // legs cycling. Used for the whole flight out of the cannon.
  flail: {
    label: "Flailing", mood: "AAAAAA",
    frame(t) {
      const p = clonePose(REST);
      const r = t * 6.5;                       // revolutions, fast
      const l = r + 1.9;                       // out of phase: panic, not a jumping jack
      p.armRU = Math.sin(r) * 120 + 40;
      p.armRF = Math.sin(r + 0.5) * 90 + 30;
      p.armLU = Math.sin(l) * -120 - 40;
      p.armLF = Math.sin(l + 0.5) * -90 - 30;
      p.legRU = 20 + Math.sin(r * 0.8) * 34;
      p.legRF = -20 + Math.sin(r * 0.8 + 1) * 24;
      p.legLU = -20 + Math.sin(l * 0.8) * 34;
      p.legLF = 20 + Math.sin(l * 0.8 + 1) * 24;
      p.hunch = -6;
      p.headTilt = Math.sin(r * 0.5) * 14;
      return p;
    },
  },
  offer: {
    label: "Offer", mood: "pick a collection, any collection",
    frame(t) {
      const p = ANIMATIONS.present.frame(t);
      const s = wave(t, 0.7);
      p.armRU = 78 + s * 3; p.armRF = 92 + s * 3;
      p.headTilt = -3;
      return p;
    },
  },
  ponder: {
    label: "Ponder", mood: "hmm… is it the mayor or the council?",
    frame(t) {
      const p = ANIMATIONS.present.frame(t);
      const s = wave(t, 0.45);
      p.armRU = 34; p.armRF = -162 + s * 3;
      p.headTilt = 11 + s * 2;
      p.hunch = p.hunch - 2;
      return p;
    },
  },
};

/** The full catalogue: Leremy's poses plus the Stick-motion extras. */
export const ALL_ANIMATIONS = { ...ANIMATIONS, ...EXTRA_ANIMATIONS };
export const LOOPS = ALL_ANIMATIONS;
