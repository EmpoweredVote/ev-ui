// Built-in props, ported from CTC's leremyRig.ts. Each draws onto whatever context it is given,
// so the drawer can re-run it on a "cut" context to rim it (see draw.js `makeCut`).
// Hard-coded white (book pages, phone and monitor screens) is ev-ui's `colors.white` token.
import { colors } from '../tokens.js';

const WHITE = colors.white;   // '#FFFFFF'

export function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// paddleball toy in the right hand: a flat paddle held face-up, with a small ball
// bouncing on a string above it — synced to the `paddleball` animation via opts.time.
export function drawPaddleball(ctx, j, color, time) {
  const h = j.hR, e = j.eR;
  const dx = h.x - e.x, dy = h.y - e.y, len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;              // forearm direction (hand points this way)
  const cx = h.x + ux * 6, cy = h.y + uy * 6;      // paddle face just past the grip
  ctx.save();
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineCap = 'round';
  // short handle from the hand to the paddle face
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(cx, cy); ctx.stroke();
  // paddle face — a flat horizontal oval (seen edge-on)
  ctx.beginPath(); ctx.ellipse(cx, cy - 2, 16, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  // ball bounces above the paddle: d = 0 at each tap, up to A between taps
  const f = 1.5, A = 34;
  const d = A * Math.abs(Math.sin(time * f * Math.PI));
  const bx = cx, by = cy - 6 - d;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(bx, by); ctx.stroke();   // string
  ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2); ctx.fill();             // ball
  ctx.restore();
}

// rigid cane from the right hand, extended along the forearm direction: when the hand is low
// it reaches all the way to the ground; when raised it's a brandished stick.
export function drawCane(ctx, j, color) {
  const hR = j.hR;
  const groundY = Math.max(j.fR.y, j.fL.y) + 8;
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  if (hR.y < j.N.y - 4) {
    // hand raised → brandished stick, rigid along the forearm
    const eR = j.eR, dx = hR.x - eR.x, dy = hR.y - eR.y, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len, L = 90;
    ctx.beginPath(); ctx.moveTo(hR.x, hR.y); ctx.lineTo(hR.x + ux * L, hR.y + uy * L); ctx.stroke();
    const px = -uy, py = ux;
    ctx.beginPath();
    ctx.moveTo(hR.x - ux * 6, hR.y - uy * 6);
    ctx.quadraticCurveTo(hR.x - ux * 12, hR.y - uy * 12, hR.x - ux * 10 + px * 9, hR.y - uy * 10 + py * 9);
    ctx.stroke();
  } else {
    // walking → cane straight down, PERPENDICULAR to the ground, planted at the foot line
    ctx.beginPath(); ctx.moveTo(hR.x, hR.y); ctx.lineTo(hR.x, groundY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hR.x, hR.y); ctx.quadraticCurveTo(hR.x - 3, hR.y - 10, hR.x - 11, hR.y - 8); ctx.stroke();  // crook handle
  }
  ctx.restore();
}

// office swivel chair, seen in profile behind a seated figure facing right.
// backrest rises up-and-back (left); a post drops to a splayed castor base.
export function drawChair(ctx, j, color) {
  const P = j.P;                       // pelvis = seat center
  ctx.save();
  ctx.strokeStyle = color; ctx.fillStyle = color;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // seat pad
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(P.x - 26, P.y + 12); ctx.lineTo(P.x + 20, P.y + 12); ctx.stroke();
  // backrest, reclined slightly back
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(P.x - 22, P.y + 10); ctx.lineTo(P.x - 34, P.y - 52); ctx.stroke();
  // gas post
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(P.x - 3, P.y + 14); ctx.lineTo(P.x - 3, P.y + 46); ctx.stroke();
  // splayed base legs to castors
  ctx.lineWidth = 5;
  const base = { x: P.x - 3, y: P.y + 46 };
  const cast = [[-34, 60], [2, 64], [34, 60]];
  cast.forEach(function (c) {
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(P.x + c[0], P.y + c[1]); ctx.stroke();
    ctx.beginPath(); ctx.arc(P.x + c[0], P.y + c[1], 4, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
}

// a desk in front of a seated figure (facing right): tabletop over the knees,
// a front leg to the floor, and a monitor angled back toward the figure.
export function drawDesk(ctx, j, color, screenColor) {
  const kneeY = Math.min(j.kR.y, j.kL.y);
  const topY = kneeY - 10;
  const x0 = 40, x1 = 98;               // desk spans out in front of the figure
  const groundY = Math.max(j.fR.y, j.fL.y) + 6;
  ctx.save();
  ctx.strokeStyle = color; ctx.fillStyle = color;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // tabletop
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(x0, topY); ctx.lineTo(x1, topY); ctx.stroke();
  // front leg
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x1 - 4, topY + 3); ctx.lineTo(x1 - 4, groundY); ctx.stroke();
  // monitor: stand + screen tilted back toward the figure
  const mx = x0 + 30;
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(mx, topY); ctx.lineTo(mx, topY - 14); ctx.stroke();
  ctx.save();
  ctx.translate(mx, topY - 14);
  ctx.rotate(-0.18);
  ctx.fillStyle = screenColor || WHITE;
  ctx.strokeStyle = color; ctx.lineWidth = 3.5;
  roundRectPath(ctx, -6, -30, 34, 30, 4);
  ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

export function drawSwirl(ctx, H, R, color, t) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  const cx = H.x, cy = H.y - R - 24;
  const rot = t * 1.1;
  ctx.beginPath();
  for (let a = 0; a <= Math.PI * 4.6; a += 0.14) {
    const r = 3 + a * 1.5;
    const x = cx + Math.cos(a + rot) * r;
    const y = cy + Math.sin(a + rot) * r * 0.55;   // squashed scribble-spiral
    if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawLaptop(ctx, kR, kL, color) {
  const x = (kR.x + kL.x) / 2, y = Math.min(kR.y, kL.y) - 6;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  // base on the knees
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x - 18, y); ctx.lineTo(x + 24, y); ctx.stroke();
  // screen tilted away from the figure
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x + 22, y); ctx.lineTo(x + 32, y - 38); ctx.stroke();
  ctx.restore();
}

export function drawBook(ctx, x, y, color, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  ctx.fillStyle = WHITE;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  // near page slightly larger — cheap perspective
  ctx.beginPath();
  ctx.moveTo(0, -2); ctx.lineTo(-21, -12); ctx.lineTo(-21, 4); ctx.lineTo(0, 13); ctx.closePath();
  ctx.moveTo(0, -2); ctx.lineTo(27, -9); ctx.lineTo(27, 8); ctx.lineTo(0, 13); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

export function drawPhone(ctx, x, y, color, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  // slim portrait body — coloured bezel (50% larger, held upright)
  ctx.fillStyle = color;
  ctx.fillRect(-11.25, -17.25, 22.5, 34.5);
  // lit screen
  ctx.fillStyle = WHITE;
  ctx.fillRect(-8.25, -13.5, 16.5, 27);
  ctx.restore();
}

export function drawMegaphone(ctx, hand, _elbow, head, color) {
  // orient the cone from the hand toward the mouth (near head)
  const dx = head.x - hand.x, dy = (head.y + 6) - hand.y;
  const ang = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(ang);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineJoin = 'round';
  // handle stub
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-6, -7, 14, 14, 4); else ctx.rect(-6, -7, 14, 14);
  ctx.fill();
  // cone opening away from mouth (bell points out, mouth end small)
  const L = 40, r0 = 7, r1 = 22;
  ctx.beginPath();
  ctx.moveTo(6, -r0);
  ctx.lineTo(6 + L, -r1);
  ctx.lineTo(6 + L, r1);
  ctx.lineTo(6, r0);
  ctx.closePath();
  ctx.lineWidth = 3; ctx.stroke(); ctx.fill();
  ctx.restore();
}
