// Ported with permission from keir.is/revving by @probabletrain (https://x.com/probabletrain).
import { firingOrder } from "./cars.js";

let FACE_LIT = "#24272a";

let FACE_MID = "#1a1c1f";

let FACE_DARK = "#121416";

let INK = "#e6e3da";

let INK_DIM = "rgba(230,227,218,0.58)";

let INK_GHOST = "rgba(230,227,218,0.22)";

let INK_FAINT = "rgba(230,227,218,0.08)";

let STEEL = "#6b7076";

let STEEL_DARK = "#45494e";

let HOT = "#ff5a1f";

let AMBER = "#ffb21a";

let FLASH = "#fff1c9";

let DEEP_RED = "#c2160a";

let DEG = Math.PI / 180;

let clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);

let lerp = (t, e, i) => t + (e - t) * i;

function mixHex(t, e, i) {
  let s = parseInt(t.slice(1), 16);
  let a = parseInt(e.slice(1), 16);
  let h = (t) => Math.round(lerp((s >> t) & 255, (a >> t) & 255, clamp01(i)));
  return "rgb(".concat(h(16), ",").concat(h(8), ",").concat(h(0), ")");
}

class Projection {
  setAngles(t, e) {
    this.cy = Math.cos(t * DEG);
    this.sy = Math.sin(t * DEG);
    this.cp = Math.cos(e * DEG);
    this.sp = Math.sin(e * DEG);
  }
  setRock(t, e = 0, i = 0) {
    this.cw = Math.cos(i);
    this.sw = Math.sin(i);
    this.cr = Math.cos(t);
    this.sr = Math.sin(t);
    this.cn = Math.cos(e);
    this.sn = Math.sin(e);
  }
  get view() {
    return [this.sy * this.cp, this.cy * this.cp, this.sp];
  }
  px(t, e, i) {
    let s = t * this.cw - e * this.sw;
    let a = t * this.sw + e * this.cw;
    let h = s * this.cn - i * this.sn;
    let l = s * this.sn + i * this.cn;
    let n = a * this.cr - l * this.sr;
    return this.ox + this.scale * (h * this.cy - n * this.sy);
  }
  py(t, e, i) {
    let s = t * this.cw - e * this.sw;
    let a = t * this.sw + e * this.cw;
    let h = s * this.cn - i * this.sn;
    let l = s * this.sn + i * this.cn;
    let n = a * this.cr - l * this.sr;
    let o = a * this.sr + l * this.cr;
    return this.oy + this.scale * (-o * this.cp + (h * this.sy + n * this.cy) * this.sp);
  }
  depth(t) {
    return (t[0] * this.sy + t[1] * this.cy) * this.cp + t[2] * this.sp;
  }
  constructor(t, e) {
    this.cy = 1;
    this.sy = 0;
    this.cp = 1;
    this.sp = 0;
    this.scale = 30;
    this.ox = 960;
    this.oy = 540;
    this.cr = 1;
    this.sr = 0;
    this.cn = 1;
    this.sn = 0;
    this.cw = 1;
    this.sw = 0;
    this.setAngles(t, e);
  }
}

let addScaled = function (t, e, i = 1) {
  return [t[0] + e[0] * i, t[1] + e[1] * i, t[2] + e[2] * i];
};

let dot = (t, e) => t[0] * e[0] + t[1] * e[1] + t[2] * e[2];

let hullOrder = [];

function convexHull(t) {
  let e = t.length / 2;
  hullOrder.length = 0;
  for (let t = 0; t < e; t++) {
    hullOrder.push(t);
  }
  hullOrder.sort((e, i) => t[2 * e] - t[2 * i] || t[2 * e + 1] - t[2 * i + 1]);
  let i = (e, i, s) =>
    (t[2 * i] - t[2 * e]) * (t[2 * s + 1] - t[2 * e + 1]) -
    (t[2 * i + 1] - t[2 * e + 1]) * (t[2 * s] - t[2 * e]);
  let s = [];
  for (let t of hullOrder) {
    for (; s.length >= 2 && i(s[s.length - 2], s[s.length - 1], t) <= 0;) {
      s.pop();
    }
    s.push(t);
  }
  let a = [];
  for (let t = hullOrder.length - 1; t >= 0; t--) {
    let e = hullOrder[t];
    for (; a.length >= 2 && i(a[a.length - 2], a[a.length - 1], e) <= 0;) {
      a.pop();
    }
    a.push(e);
  }
  s.pop();
  a.pop();
  let h = [];
  for (let e of s.concat(a)) {
    h.push(t[2 * e], t[2 * e + 1]);
  }
  return h;
}

let CIRCLE_COS = [];

let CIRCLE_SIN = [];

for (let t = 0; t < 22; t++) {
  CIRCLE_COS.push(Math.cos((t / 22) * Math.PI * 2));
  CIRCLE_SIN.push(Math.sin((t / 22) * Math.PI * 2));
}

function circlePoints(t, e, i, s, a, h = []) {
  for (let l = 0; l < 22; l++) {
    let n = e[0] + a * (CIRCLE_COS[l] * i[0] + CIRCLE_SIN[l] * s[0]);
    let o = e[1] + a * (CIRCLE_COS[l] * i[1] + CIRCLE_SIN[l] * s[1]);
    let r = e[2] + a * (CIRCLE_COS[l] * i[2] + CIRCLE_SIN[l] * s[2]);
    h.push(t.px(n, o, r), t.py(n, o, r));
  }
  return h;
}

function tracePolygon(t, e) {
  t.beginPath();
  t.moveTo(e[0], e[1]);
  for (let i = 2; i < e.length; i += 2) {
    t.lineTo(e[i], e[i + 1]);
  }
  t.closePath();
}

function drawCylinder(t, e, i, s, a, h, l, n, o, r, c = 1.4) {
  let p = [s[0] - i[0], s[1] - i[1], s[2] - i[2]];
  let d = circlePoints(e, i, a, h, l);
  let u = circlePoints(e, s, a, h, l);
  tracePolygon(t, convexHull(d.concat(u)));
  t.fillStyle = n;
  t.fill();
  if (o) {
    t.strokeStyle = o;
    t.lineWidth = c;
    t.stroke();
  }
  if (r) {
    tracePolygon(t, dot(p, e.view) > 0 ? u : d);
    t.fillStyle = r;
    t.fill();
    if (o) {
      t.stroke();
    }
  }
}

let LIGHT_DIR = [-0.35, 0.45, 0.82];

function drawBox(t, e, i, s, a, h, l, n, o = 1.4) {
  let r = e.view;
  let c = [];
  let p = (t, e) => {
    let i = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]];
    let s = Math.hypot(i[0], i[1], i[2]) || 1;
    return [i[0] / s, i[1] / s, i[2] / s];
  };
  let d = p(a, h);
  let u = p(h, s);
  let f = p(s, a);
  for (let [t, e, l, n] of [
    [addScaled(i, s), a, h, d],
    [i, a, h, [-d[0], -d[1], -d[2]]],
    [addScaled(i, a), s, h, u],
    [i, s, h, [-u[0], -u[1], -u[2]]],
    [addScaled(i, h), s, a, f],
    [i, s, a, [-f[0], -f[1], -f[2]]],
  ]) {
    if (!(dot(n, r) <= 0.001)) {
      c.push([t, e, l, dot(n, LIGHT_DIR)]);
    }
  }
  for (let [i, s, a, h] of c) {
    let r = addScaled(i, s);
    let c = addScaled(addScaled(i, s), a);
    let p = addScaled(i, a);
    t.beginPath();
    t.moveTo(e.px(...i), e.py(...i));
    t.lineTo(e.px(...r), e.py(...r));
    t.lineTo(e.px(...c), e.py(...c));
    t.lineTo(e.px(...p), e.py(...p));
    t.closePath();
    t.fillStyle = typeof l == "string" ? l : h > 0.55 ? l[0] : h > 0.1 ? l[1] : l[2];
    t.fill();
    if (n) {
      t.strokeStyle = n;
      t.lineWidth = o;
      t.lineJoin = "round";
      t.stroke();
    }
  }
}

function bezier(t, e, i, s, a, h = []) {
  for (let l = 0; l <= a; l++) {
    let n = l / a;
    let o = 1 - n;
    let r = o * o * o;
    let c = 3 * o * o * n;
    let p = 3 * o * n * n;
    let d = n * n * n;
    h.push([
      r * t[0] + c * e[0] + p * i[0] + d * s[0],
      r * t[1] + c * e[1] + p * i[1] + d * s[1],
      r * t[2] + c * e[2] + p * i[2] + d * s[2],
    ]);
  }
  return h;
}

let spriteCache = new Map();

function radialSprite(t, e) {
  let i = spriteCache.get(t);
  if (i) {
    return i;
  }
  (i = document.createElement("canvas")).width = i.height = 128;
  let s = i.getContext("2d");
  let a = s.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let [t, i] of e) {
    a.addColorStop(t, i);
  }
  s.fillStyle = a;
  s.fillRect(0, 0, 128, 128);
  spriteCache.set(t, i);
  return i;
}

let glowSprite = () =>
  radialSprite("glow", [
    [0, "rgba(255,180,70,1)"],
    [1, "rgba(255,180,70,0)"],
  ]);

let pulseSprite = () =>
  radialSprite("pulse", [
    [0, "rgba(255,240,200,1)"],
    [0.35, "rgba(255,150,60,0.55)"],
    [1, "rgba(255,80,20,0)"],
  ]);

let hotFlameSprite = () =>
  radialSprite("flamehot", [
    [0, "rgba(255,250,225,1)"],
    [0.5, "rgba(255,180,50,0.45)"],
    [1, "rgba(200,30,10,0)"],
  ]);

let coolFlameSprite = () =>
  radialSprite("flamecool", [
    [0, "rgba(255,150,40,0.9)"],
    [0.5, "rgba(255,70,10,0.4)"],
    [1, "rgba(255,70,10,0)"],
  ]);

let HEAT_STOPS = [
  [0, 63, 64, 68],
  [0.35, 125, 38, 30],
  [0.7, 230, 76, 24],
  [1, 255, 196, 120],
];

function heatColor(t, e = 1) {
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  let i = 1;
  for (; i < HEAT_STOPS.length - 1 && HEAT_STOPS[i][0] < t;) {
    i++;
  }
  let [s, a, h, l] = HEAT_STOPS[i - 1];
  let [n, o, r, c] = HEAT_STOPS[i];
  let p = (t - s) / (n - s);
  return "rgba("
    .concat(Math.round(a + (o - a) * p), ",")
    .concat(Math.round(h + (r - h) * p), ",")
    .concat(Math.round(l + (c - l) * p), ",")
    .concat(e, ")");
}

class Particles {
  get count() {
    return this.x.length;
  }
  spawn(t, e, i, s, a, h, l, n) {
    if (!(this.x.length >= this.cap)) {
      this.x.push(t);
      this.y.push(e);
      this.vx.push(i);
      this.vy.push(s);
      this.age.push(0);
      this.life.push(a);
      this.size.push(h);
      this.grav.push(l);
      this.shrink.push(n);
    }
  }
  clear() {
    for (let t of [
      this.x,
      this.y,
      this.vx,
      this.vy,
      this.age,
      this.life,
      this.size,
      this.grav,
      this.shrink,
    ]) {
      t.length = 0;
    }
  }
  step(t) {
    let e = 0;
    for (let i = 0; i < this.x.length; i++) {
      let s = this.age[i] + t;
      if (!(s >= this.life[i])) {
        this.vy[i] += this.grav[i] * t;
        this.vx[i] *= 1 - 2 * t;
        this.x[e] = this.x[i] + this.vx[i] * t;
        this.y[e] = this.y[i] + this.vy[i] * t;
        this.vx[e] = this.vx[i];
        this.vy[e] = this.vy[i];
        this.age[e] = s;
        this.life[e] = this.life[i];
        this.size[e] = this.size[i];
        this.grav[e] = this.grav[i];
        this.shrink[e] = this.shrink[i];
        e++;
      }
    }
    for (let t of [
      this.x,
      this.y,
      this.vx,
      this.vy,
      this.age,
      this.life,
      this.size,
      this.grav,
      this.shrink,
    ]) {
      t.length = e;
    }
  }
  draw(t) {
    if (this.x.length) {
      t.globalCompositeOperation = "lighter";
      for (let e = 0; e < this.x.length; e++) {
        let i = this.age[e] / this.life[e];
        t.fillStyle = "rgba(255,"
          .concat(Math.round(210 - 150 * i), ",")
          .concat(Math.round(110 - 100 * i), ",")
          .concat((0.95 * (1 - i)).toFixed(3), ")");
        t.beginPath();
        t.arc(
          this.x[e],
          this.y[e],
          Math.max(0.5, this.size[e] * (1 - this.shrink[e] * i)),
          0,
          2 * Math.PI,
        );
        t.fill();
      }
      t.globalCompositeOperation = "source-over";
    }
  }
  constructor(t) {
    this.cap = t;
    this.x = [];
    this.y = [];
    this.vx = [];
    this.vy = [];
    this.age = [];
    this.life = [];
    this.size = [];
    this.grav = [];
    this.shrink = [];
  }
}

let X_AXIS = [1, 0, 0];

let cumulativeLength = (t) => {
  let e = [0];
  for (let i = 1; i < t.length; i++) {
    e.push(
      e[i - 1] + Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1], t[i][2] - t[i - 1][2]),
    );
  }
  let i = e[e.length - 1] || 1;
  return e.map((t) => t / i);
};

let complexMul = (t, e) => [t[0] * e[0] - t[1] * e[1], t[0] * e[1] + t[1] * e[0]];

let compress = (t) => {
  let e = Math.hypot(t[0], t[1]);
  if (e < 1e-6) {
    return [0, 0];
  }
  let i = Math.pow(e, 0.6) / e;
  return [t[0] * i, t[1] * i];
};

function balancePhases(t, e) {
  let i = e.length;
  if (i < 3 || i > 8) {
    return e;
  }
  let s = (e) => {
    let s = 0;
    let a = 0;
    let h = 0;
    let l = 0;
    for (let n = 0; n < i; n++) {
      s += t[n] * Math.cos(e[n]);
      a += t[n] * Math.sin(e[n]);
      h += t[n] * Math.cos(2 * e[n]);
      l += t[n] * Math.sin(2 * e[n]);
    }
    return s * s + a * a + h * h + l * l;
  };
  let a = e.slice();
  let h = a.slice();
  let l = s(a);
  let n = Array(i).fill(0);
  let o = 0;
  for (; o < i;) {
    if (n[o] < o) {
      let t = o % 2 ? n[o] : 0;
      [a[t], a[o]] = [a[o], a[t]];
      let e = s(a);
      if (e < l - 1e-9) {
        l = e;
        h = a.slice();
      }
      n[o]++;
      o = 0;
    } else {
      n[o] = 0;
      o++;
    }
  }
  return h;
}

let SHAKE = Math.sqrt(0.6);

class EngineView {
  build(t, e) {
    let p = [
      t.name,
      t.cylinders,
      t.layout,
      t.bankAngle,
      t.tailLength,
      t.chamber,
      t.headerLength,
      e.map((t) => t.angle).join(","),
    ].join("|");
    if (p === this.key) {
      return;
    }
    this.key = p;
    this.pulses = [];
    this.code = t.name.match(/\(([^)]*)\)/)?.[1]?.split(",")[0] ?? "";
    if (this.code.length > 14) {
      this.code = "";
    }
    let d = t.cylinders;
    this.rotary = t.layout === "rotary";
    let u = t.layout === "inline" || d === 1 || this.rotary;
    this.inline = u;
    this.flat = !u && t.layout === "flat";
    let f = u ? 0 : this.flat ? 90 : Math.max(8, t.bankAngle / 2);
    this.half = f;
    let m = Math.sin(f * DEG);
    let g = Math.cos(f * DEG);
    let v = (t) => e.find((e) => e.cyl === t);
    let b = [];
    let x = (t, e, i) => ({
      a: t,
      out: e,
      near: i,
      cyls: [],
      route: [],
      can: [
        [0, 0, 0],
        [0, 0, 0],
      ],
      headers: [],
      C: [0, 0, 0],
      tip: [0, 0, 0],
    });
    if (this.rotary) {
      b.push(x([0, 0, 1], [1, 0, 0], true));
      for (let t = 0; t < d; t++) {
        b[0].cyls.push({
          cyl: 3 * t,
          x: 0,
          y: (t - (d - 1) / 2) * 3.1,
          fire: v(3 * t)?.angle ?? 0,
        });
      }
    } else if (u) {
      b.push(x([0, 0, 1], [0, 1, 0], true));
      for (let t = 0; t < d; t++) {
        b[0].cyls.push({ cyl: t, x: (t - (d - 1) / 2) * 2.5, fire: v(t)?.angle ?? 0 });
      }
    } else {
      b.push(x([0, -m, g], [0, -g, -m], false));
      b.push(x([0, m, g], [0, g, -m], true));
      let t = Math.ceil(d / 2);
      for (let e = 0; e < d; e++) {
        let i = v(e);
        let s = i?.bank ?? e % 2;
        let a = Math.floor(e / 2);
        b[s].cyls.push({
          cyl: e,
          x: (a - (t - 1) / 2) * 2.5 + (s ? 0.4 : -0.4),
          fire: i?.angle ?? 0,
        });
      }
    }
    this.banks = b.filter((t) => t.cyls.length);
    let y = this.banks.flatMap((t) => t.cyls.map((t) => t.x));
    this.xMin = this.rotary ? -2.01 : Math.min(...y);
    this.xMax = this.rotary ? 2.01 : Math.max(...y);
    this.vib = this.vibration(t);
    let M = 0.7 + 0.7 * t.tailLength;
    let k = 1.5 + 2.4 * t.chamber;
    let w = 1.2 + 0.9 * t.headerLength;
    for (let t of this.banks) {
      let e = (e, i, s) => [
        e + t.a[0] * i + t.out[0] * s,
        t.a[1] * i + t.out[1] * s,
        t.a[2] * i + t.out[2] * s,
      ];
      let i = this.rotary ? -0.55 : this.flat ? -1.35 - w : -2.2;
      let s = this.rotary
        ? 0
        : u
          ? 2.5 + 0.4 * w
          : Math.sign(t.a[1]) *
            (this.flat ? 4.5 : Math.max(2.9, Math.abs(e(0, 2.2, 2.4 + 0.3 * w)[1])));
      let a = [this.xMax + (this.rotary ? 1.6 + 0.5 * w : 1.7), s, i];
      t.C = a;
      let h = addScaled(a, X_AXIS, 2);
      let l = addScaled(h, X_AXIS, k);
      t.can = [h, l];
      t.tip = addScaled(l, X_AXIS, M);
      let n = t.cyls.length;
      t.cyls.forEach((s, o) => {
        let c = this.rotary ? [1.59, s.y ?? 0, i] : e(s.x, 5.3, 1.35);
        let p = n > 3 ? 2 : 1;
        let d = Math.floor(o / p) - (Math.ceil(n / p) - 1) / 2;
        let u = (o % p) - (p - 1) / 2;
        let f = this.rotary
          ? addScaled(a, [0, 1, 0], (o - (n - 1) / 2) * 0.4)
          : addScaled(a, [0, 0.36 * d, 0.4 * u]);
        let m = (function (t, e) {
          let i = [t[0]];
          let s = (t, i) => {
            let s = addScaled(i, t, -1);
            let a = Math.hypot(...s) || 1;
            return addScaled(t, s, Math.min(e, a / 2) / a);
          };
          for (let e = 1; e < t.length - 1; e++) {
            let a = t[e];
            let h = s(a, t[e - 1]);
            let l = s(a, t[e + 1]);
            i.push(
              ...bezier(
                h,
                addScaled(h, addScaled(a, h, -1), 2 / 3),
                addScaled(l, addScaled(a, l, -1), 2 / 3),
                l,
                6,
              ),
            );
          }
          i.push(t[t.length - 1]);
          return i;
        })(
          [
            c,
            addScaled(c, t.out, this.rotary ? 0.45 : this.flat ? w : 0.6 * w),
            addScaled(f, X_AXIS, this.rotary || this.flat ? -0.5 : -0.8),
            f,
          ],
          this.rotary ? 0.35 : 0.55,
        );
        t.headers.push(m);
        let g = m.concat([addScaled(a, X_AXIS, 1.1), h, l, t.tip]);
        t.route.push({ pts: g, cum: cumulativeLength(g) });
      });
    }
  }
  vibration(t) {
    if (this.rotary) {
      return { p1: [0, 0], f2y: [0, 0], f2z: [0, 0], c1: [0, 0], c2y: [0, 0], c2z: [0, 0] };
    }
    let e = t.layout === "flat" && t.cylinders > 1 ? firingOrder({ ...t, crank: "cross" }) : null;
    let i = (t) => {
      return ((((e?.find((e) => e.cyl === t.cyl)?.angle ?? t.fire) % 360) + 360) % 360) * DEG;
    };
    let s = (this.xMin + this.xMax) / 2;
    let a = Math.max(1, (this.xMax - this.xMin) / 2 + 0.4);
    let h = [];
    if (this.flat) {
      let t = new Map();
      for (let e of this.banks) {
        for (let s of e.cyls) {
          let a = Math.round((s.x + (e.a[1] > 0 ? -0.4 : 0.4)) * 100);
          if (!t.has(a)) {
            t.set(a, { x: a / 100, phi: i(s), cyls: [] });
          }
          t.get(a).cyls.push({ b: e, q: s });
        }
      }
      let e = Array.from(t.values()).sort((t, e) => t.x - e.x);
      let l = balancePhases(
        e.map((t) => (t.x - s) / a),
        e.map((t) => t.phi),
      );
      e.forEach((t, e) => {
        for (let { b: i, q: n } of t.cyls) {
          h.push({ bore: [i.a[1], i.a[2]], dx: (n.x - s) / a, phi: l[e] });
        }
      });
    } else {
      for (let t of this.banks) {
        let e = t.cyls.slice().sort((t, e) => t.x - e.x);
        let l = balancePhases(
          e.map((t) => (t.x - s) / a),
          e.map(i),
        );
        e.forEach((e, i) => h.push({ bore: [t.a[1], t.a[2]], dx: (e.x - s) / a, phi: l[i] }));
      }
    }
    let l = [0, 0];
    let o = [0, 0];
    let r = [0, 0];
    let c = [0, 0];
    let p = [0, 0];
    let d = [0, 0];
    let u = [0, 0];
    let f = [0, 0];
    for (let { bore: t, dx: e, phi: i } of h) {
      let s = [Math.cos(-i), Math.sin(-i)];
      let a = [Math.cos(-2 * i), Math.sin(-2 * i)];
      for (let i = 0; i < 2; i++) {
        l[i] += t[0] * s[i];
        o[i] += t[1] * s[i];
        r[i] += 0.3 * t[0] * a[i];
        c[i] += 0.3 * t[1] * a[i];
        p[i] += e * t[0] * s[i];
        d[i] += e * t[1] * s[i];
        u[i] += 0.3 * e * t[0] * a[i];
        f[i] += 0.3 * e * t[1] * a[i];
      }
    }
    let m = Math.max(1, h.length);
    let g = (t, e) => [(t[0] - e[1]) / 2 / m, (t[1] + e[0]) / 2 / m];
    let v = (t) => [t[0] / m, t[1] / m];
    let b = (t) => (Math.hypot(t[0], t[1]) < 0.001 ? [0, 0] : t);
    return {
      p1: compress(b(g(l, o))),
      f2y: compress(b(v(r))),
      f2z: compress(b(v(c))),
      c1: compress(b(g(p, d))),
      c2y: compress(b(v(u))),
      c2z: compress(b(v(f))),
    };
  }
  fit(t, e, i, s, a) {
    let h = this.P;
    h.setRock(0);
    h.scale = 1;
    h.ox = 0;
    h.oy = 0;
    let l = [];
    for (let t of this.banks) {
      for (let e of t.cyls) {
        if (this.rotary) {
          let t = e.y ?? 0;
          l.push([-1.75, t, 3.71], [1.75, t, 3.71]);
          l.push([-2.01 - 0.9, t, -2.05], [2.01, t, -2.05]);
          l.push([0, t - 0.6 - 1.4, 0], [0, t + 0.6 + 1.2, 0]);
        } else {
          l.push(addScaled([e.x, 0, 0], t.a, 6.57));
          l.push(addScaled(addScaled([e.x, 0, 0], t.a, 5.95), t.out, 1.4));
        }
      }
      l.push(t.tip, addScaled(t.C, [0, 0, 1], 0.6));
    }
    l.push([this.xMin - 2.2, 0, -2.2], [this.xMin - 2.2, 0, 2.2], [0, 0, -3.3]);
    let o = 1 / 0;
    let r = -1 / 0;
    let c = 1 / 0;
    let p = -1 / 0;
    for (let t of l) {
      let e = h.px(...t);
      let i = h.py(...t);
      o = Math.min(o, e);
      r = Math.max(r, e);
      c = Math.min(c, i);
      p = Math.max(p, i);
    }
    let d = Math.min(a, i / (r - o), s / (p - c));
    h.scale = d;
    h.ox = t - d * (o + r) * 0.5;
    h.oy = e - d * (c + p) * 0.5;
  }
  fire(t, e, i) {
    let s = Math.max(1, (this.xMax - this.xMin) / 2);
    let a = this.rotary ? 3 * Math.floor(t / 3) : t;
    for (let n = 0; n < this.banks.length; n++) {
      let o = this.banks[n];
      let r = o.cyls.findIndex((t) => t.cyl === a);
      if (r < 0) {
        continue;
      }
      if (this.pulses.length < 160) {
        this.pulses.push({ bank: n, k: r, u: i / PULSE_TIME, hot: 0.3 + 0.7 * e });
      }
      this.cylFlash[t] = 1;
      this.cylRing[t] = 1;
      let c = this.P;
      let p = o.cyls[r];
      let d = this.rotary ? [-1.69, p.y ?? 0, 0] : this.pt(o, p.x, 4.5, 0);
      let u = this.rotary ? [-0.69, p.y ?? 0, 0] : this.pt(o, p.x, 3.5, 0);
      let f = c.px(...d);
      let m = c.py(...d);
      let g = c.px(...u) - f;
      let v = c.py(...u) - m;
      let b = Math.hypot(g, v) || 1;
      g /= b;
      v /= b;
      let x = c.scale / 50;
      let y = 0.9 * c.scale;
      let M = 3 + Math.round(6 * e);
      for (let t = 0; t < M; t++) {
        let t = (Math.random() - 0.5) * 0.6 * y;
        let e = (120 + 260 * Math.random()) * x;
        let i = (Math.random() - 0.5) * 120 * x;
        this.sparks.spawn(
          f - v * t,
          m + g * t,
          g * e - v * i,
          v * e + g * i,
          0.15 + 0.2 * Math.random(),
          (1.5 + 2 * Math.random()) * x,
          300 * x,
          0.6,
        );
      }
      return {
        xn: this.rotary ? 0 : (o.cyls[r].x - (this.xMin + this.xMax) / 2) / s,
        side: Math.sign(o.a[1]),
      };
    }
    return { xn: 0, side: 0 };
  }
  pop(t) {
    let e = this.banks.length > 1 ? (this.flameBank = 1 - this.flameBank) : 0;
    this.flames[e] = Math.min(1, Math.max(this.flames[e], 0.55 + 0.9 * t));
    this.seed[e] = 100 * Math.random();
    this.popQueue[e] = Math.max(this.popQueue[e], 0.001 + t);
  }
  draw(t, e) {
    let a = this.P;
    let { dt: h } = e;
    for (let t of this.pulses) {
      t.u += h / PULSE_TIME;
      t.hot *= 1 - 1.2 * h;
    }
    this.pulses = this.pulses.filter((t) => t.u < 1);
    for (let t = 0; t < 2; t++) {
      this.flames[t] = Math.max(0, this.flames[t] - h / 0.19);
    }
    for (let t = 0; t < 16; t++) {
      this.cylFlash[t] = Math.max(0, this.cylFlash[t] - h / 0.22);
      this.cylRing[t] = Math.max(0, this.cylRing[t] - h / 0.3);
    }
    this.tau += h;
    this.sparks.step(h);
    this.embers.step(h);
    this.turboAngle += 70 * e.turbo * h;
    this.labels.length = 0;
    let l = this.banks.filter((t) => t.near);
    let n = this.banks.filter((t) => !t.near);
    a.scale;
    {
      let e = [];
      let i = this.inline ? 3.2 : 4.4;
      for (let [t, s] of [
        [this.xMin - 2.4, -i],
        [this.xMin - 2.4, i],
        [Math.max(...this.banks.map((t) => t.tip[0])), i],
        [Math.max(...this.banks.map((t) => t.tip[0])), -i],
      ]) {
        e.push(a.px(t, s, -3.3), a.py(t, s, -3.3));
      }
      tracePolygon(t, convexHull(e));
      t.fillStyle = "rgba(255,255,255,0.025)";
      t.fill();
    }
    if (this.rotary) {
      this.drawRotaryIntake(t);
      this.drawRotors(t, e);
    } else {
      this.drawFlywheel(t, e);
      if (this.inline) {
        this.drawIntakeInline(t, e);
      }
      for (let i of n) {
        this.drawExhaust(t, i, e);
      }
      this.drawCrankcase(t);
      this.drawCrank(t, e);
      for (let i of n) {
        this.drawBank(t, i, e);
      }
      if (!this.inline) {
        this.drawVee(t, e);
      }
      for (let i of l) {
        this.drawBank(t, i, e);
      }
    }
    if (this.inline && e.induction === "super") {
      this.drawBlower(t, e, [this.xMin, -3.4, 5.55]);
    }
    this.sparks.draw(t);
    for (let i of l) {
      this.drawExhaust(t, i, e);
    }
    if (!this.rotary) {
      this.drawPulley(t, e);
    }
    this.embers.draw(t);
    let o = l[0] ?? this.banks[0];
    let r = o.headers[Math.floor(o.headers.length / 2)];
    let c = r[Math.floor(0.45 * r.length)];
    this.anchors.header = [a.px(...c), a.py(...c)];
    this.anchors.tip = [a.px(...o.tip), a.py(...o.tip)];
    this.anchors.crank = this.rotary
      ? [a.px(0, -3.1, 0), a.py(0, -3.1, 0)]
      : [a.px(this.xMin - 1.2, 0, 0), a.py(this.xMin - 1.2, 0, 0)];
    let p = o.cyls[0];
    let d = this.rotary
      ? [-0.6, p.y ?? 0, 2.01 + 0.3]
      : addScaled(addScaled([p.x, 0, 0], o.a, 6.57), o.out, -0.6);
    this.anchors.head = [a.px(...d), a.py(...d)];
  }
  pt(t, e, i, s) {
    return [e + t.a[0] * i + t.out[0] * s, t.a[1] * i + t.out[1] * s, t.a[2] * i + t.out[2] * s];
  }
  trochoid(t, e) {
    return [
      0.26 * Math.sin(3 * e) + 1.75 * Math.sin(e),
      t,
      0.26 * Math.cos(3 * e) + 1.75 * Math.cos(e),
    ];
  }
  drawRotors(t, e) {
    let a = this.P;
    let h = a.scale;
    let l = this.banks[0];
    let n = l.cyls.length;
    let o = l.cyls.slice().sort((t, e) => {
      return (t.y ?? 0) - (e.y ?? 0);
    });
    let r = e.crankDeg * DEG;
    let c = [1, 0, 0];
    let p = [0, 0, 1];
    let d = (t) => {
      let e = [];
      for (let i = 0; i < 60; i++) {
        let s = this.trochoid(t, (i / 60) * Math.PI * 2);
        e.push(a.px(...s), a.py(...s));
      }
      return e;
    };
    let u = (o[0].y ?? 0) - 0.6;
    let f = (o[o.length - 1].y ?? 0) + 0.6;
    {
      let i = (1 - e.clutch) * 0.55;
      drawCylinder(
        t,
        a,
        [0, u - 1.9 - i, 0],
        [0, u - 1.6 - i, 0],
        c,
        p,
        1.6,
        STEEL_DARK,
        INK,
        STEEL,
        1.4,
      );
      drawCylinder(
        t,
        a,
        [0, u - 1.5, 0],
        [0, u - 1.1, 0],
        c,
        p,
        1.95,
        FACE_MID,
        INK,
        FACE_LIT,
        1.5,
      );
      let s = blurSteps(e.sweepDeg);
      for (let i = 0; i < s; i++) {
        t.globalAlpha = Math.min(1, 1.4 / s);
        for (let h = 0; h < 6; h++) {
          let l = r - (e.sweepDeg * DEG * i) / s + (h / 6) * Math.PI * 2;
          tracePolygon(
            t,
            circlePoints(a, [1.25 * Math.sin(l), u - 1.09, 1.25 * Math.cos(l)], c, p, 0.26),
          );
          t.fillStyle = INK_DIM;
          t.fill();
        }
      }
      t.globalAlpha = 1;
      this.anchors.flywheel = [a.px(0, u - 1.3, -1.95), a.py(0, u - 1.3, -1.95)];
    }
    t.lineCap = "round";
    t.strokeStyle = INK;
    t.lineWidth = 0.5 * h;
    t.beginPath();
    t.moveTo(a.px(0, u - 1.1, 0), a.py(0, u - 1.1, 0));
    t.lineTo(a.px(0, f + 0.9, 0), a.py(0, f + 0.9, 0));
    t.stroke();
    t.strokeStyle = STEEL;
    t.lineWidth = 0.32 * h;
    t.stroke();
    let m = glowSprite();
    let g = h / 50;
    o.forEach((i) => {
      let l = Math.floor(i.cyl / 3);
      let o = i.y ?? 0;
      let u = o - 0.6;
      let f = o + 0.6;
      let v = r / 3 + (210 - (360 * l) / n / 3) * DEG;
      let b = [0.26 * Math.sin(r), o, 0.26 * Math.cos(r)];
      let x = (t, e) => {
        let i = v + (2 * t * Math.PI) / 3;
        return [b[0] + 1.75 * Math.sin(i), e, b[2] + 1.75 * Math.cos(i)];
      };
      let y = d(u);
      let M = d(f);
      tracePolygon(t, y);
      t.fillStyle = "rgba(18,20,22,0.82)";
      t.fill();
      t.strokeStyle = INK_GHOST;
      t.lineWidth = 1.2;
      t.stroke();
      tracePolygon(t, convexHull(y.concat(M)));
      t.fillStyle = "rgba(255,255,255,0.025)";
      t.fill();
      t.stroke();
      for (let i = 0; i < 3; i++) {
        let s = (3 - i) % 3;
        let n = this.cylFlash[3 * l + s] * (0.45 + 0.55 * e.load);
        if (n < 0.02) {
          continue;
        }
        let r = v + (2 * i * Math.PI) / 3;
        let c = r + (2 * Math.PI) / 3;
        let p = [];
        let d = x(i, o);
        let u = x(i + 1, o);
        p.push(a.px(...d), a.py(...d));
        for (let t = 0; t <= 10; t++) {
          let e = this.trochoid(o, r + ((c - r) * t) / 10);
          p.push(a.px(...e), a.py(...e));
        }
        p.push(a.px(...u), a.py(...u));
        let f = this.trochoid(o, (r + c) / 2);
        let m = t.createRadialGradient(a.px(...f), a.py(...f), 0, a.px(...f), a.py(...f), 1.3 * h);
        m.addColorStop(0, "rgba(255,250,230,".concat((0.98 * n).toFixed(3), ")"));
        m.addColorStop(0.45, "rgba(255,190,80,".concat((0.8 * n).toFixed(3), ")"));
        m.addColorStop(1, "rgba(220,60,20,".concat((0.25 * n).toFixed(3), ")"));
        tracePolygon(t, p);
        t.fillStyle = m;
        t.fill();
      }
      let k = (t) => {
        let e = [];
        for (let i = 0; i < 3; i++) {
          let s = x(i, t);
          let h = x(i + 1, t);
          for (let i = 0; i < 8; i++) {
            let l = i / 8;
            let n = 0.2 * Math.sin(Math.PI * l);
            let o = s[0] + (h[0] - s[0]) * l;
            let r = s[2] + (h[2] - s[2]) * l;
            let c = o - b[0];
            let p = r - b[2];
            let d = Math.hypot(c, p) || 1;
            let u = o + (c / d) * n;
            let f = r + (p / d) * n;
            e.push(a.px(u, t, f), a.py(u, t, f));
          }
        }
        return e;
      };
      let w = k(u + 0.08);
      let S = k(f - 0.08);
      tracePolygon(t, convexHull(w.concat(S)));
      t.fillStyle = STEEL_DARK;
      t.fill();
      t.strokeStyle = INK;
      t.lineWidth = 1.3;
      t.stroke();
      tracePolygon(t, S);
      t.fillStyle = FACE_MID;
      t.fill();
      t.stroke();
      tracePolygon(t, circlePoints(a, [b[0], f - 0.08, b[2]], c, p, 0.62));
      t.fillStyle = FACE_DARK;
      t.fill();
      t.strokeStyle = INK_DIM;
      t.lineWidth = 1.2;
      t.setLineDash([2, 2]);
      t.stroke();
      t.setLineDash([]);
      tracePolygon(t, circlePoints(a, [0, f - 0.07, 0], c, p, 0.3));
      t.fillStyle = STEEL;
      t.fill();
      t.strokeStyle = INK;
      t.stroke();
      tracePolygon(t, M);
      t.strokeStyle = INK;
      t.lineWidth = 1.7;
      t.stroke();
      for (let e of [-1, 1]) {
        tracePolygon(t, circlePoints(a, [0.55 * e, f, 0.74], c, p, 0.22));
        t.fillStyle = FACE_LIT;
        t.fill();
        t.strokeStyle = INK_DIM;
        t.lineWidth = 1;
        t.stroke();
      }
      let P = Math.max(this.cylFlash[3 * l], this.cylFlash[3 * l + 1], this.cylFlash[3 * l + 2]);
      for (let e of [0.33, -0.33]) {
        let i = [-1.54, o, e];
        let s = [-2.04, o, e];
        t.beginPath();
        t.moveTo(a.px(...i), a.py(...i));
        t.lineTo(a.px(...s), a.py(...s));
        t.strokeStyle = INK_DIM;
        t.lineWidth = 0.14 * h + 1;
        t.lineCap = "round";
        t.stroke();
        tracePolygon(t, circlePoints(a, addScaled(s, [-0.12, 0, 0]), [0, 1, 0], p, 0.12));
        t.fillStyle = P > 0.6 ? AMBER : FACE_LIT;
        t.fill();
      }
      let C = P * (0.45 + 0.55 * e.load);
      if (C > 0.02) {
        let e = [-0.99, o, 0];
        let i = a.px(...e);
        let s = a.py(...e);
        t.globalCompositeOperation = "lighter";
        t.globalAlpha = 0.55 * C;
        let h = 300 * g;
        t.drawImage(m, i - h / 2, s - h / 2, h, h);
        t.globalAlpha = 1;
        t.globalCompositeOperation = "source-over";
      }
      let I = [0, o, 2.01 + 0.9];
      this.labels.push({ x: a.px(...I), y: a.py(...I), cyl: l });
    });
  }
  drawRotaryIntake(t) {
    let e = this.P;
    let i = this.banks[0];
    let s = e.scale;
    let a = -(2.01 + 0.9);
    let h = i.cyls.map((t) => {
      return t.y ?? 0;
    });
    for (let h of i.cyls) {
      let i = h.y ?? 0;
      let n = bezier(
        [-0.55, i + 0.6, 0.74],
        [-1.3, i + 0.6 + 0.4, 0.99],
        [a + 0.3, i + 0.3, 1.55],
        [a, i, 1.25],
        6,
      );
      t.beginPath();
      t.moveTo(e.px(...n[0]), e.py(...n[0]));
      for (let i of n) {
        t.lineTo(e.px(...i), e.py(...i));
      }
      t.strokeStyle = INK_DIM;
      t.lineWidth = 0.42 * s + 2.5;
      t.lineCap = "round";
      t.stroke();
      t.strokeStyle = FACE_LIT;
      t.lineWidth = 0.42 * s;
      t.stroke();
    }
    let n = Math.min(...h) - 1;
    let o = Math.max(...h) + 1.1;
    drawCylinder(
      t,
      e,
      [a, n, 1.25],
      [a, o, 1.25],
      [1, 0, 0],
      [0, 0, 1],
      0.5,
      FACE_MID,
      INK_DIM,
      FACE_LIT,
      1.3,
    );
    this.anchors.intake = [e.px(a, o, 1.25), e.py(a, o, 1.25)];
  }
  drawCrankcase(t) {
    let e = this.P;
    let i = this.xMin - 1.4;
    let s = this.xMax - this.xMin + 2.8;
    let a = this.inline ? 1.5 : this.flat ? 2 : 2.1;
    drawBox(
      t,
      e,
      [i, -a, -1.9],
      [s, 0, 0],
      [0, 2 * a, 0],
      [0, 0, this.flat ? 3.8 : 3.4],
      "rgba(255,255,255,0.02)",
      INK_GHOST,
      1.2,
    );
    drawBox(
      t,
      e,
      [i + 0.5, -a + 0.4, -3],
      [s - 1, 0, 0],
      [0, 2 * a - 0.8, 0],
      [0, 0, 1.1],
      [FACE_LIT, FACE_MID, FACE_DARK],
      INK_DIM,
      1.2,
    );
  }
  drawCrank(t, e) {
    let i = this.P;
    let s = i.scale;
    let a = this.xMin - 1.9;
    let h = this.xMax + 1.4;
    t.lineCap = "round";
    t.strokeStyle = INK;
    t.lineWidth = 0.62 * s;
    t.beginPath();
    t.moveTo(i.px(a, 0, 0), i.py(a, 0, 0));
    t.lineTo(i.px(h, 0, 0), i.py(h, 0, 0));
    t.stroke();
    t.strokeStyle = STEEL;
    t.lineWidth = 0.42 * s;
    t.stroke();
    let l = blurSteps(e.sweepDeg);
    let n = Math.min(1, 1.5 / l);
    let o = new Set();
    for (let s of this.banks) {
      for (let a of s.cyls) {
        let h = Math.round(a.x / 2.5);
        if (!o.has(h)) {
          o.add(h);
          for (let o = 0; o < l; o++) {
            let r = (e.crankDeg - a.fire - (e.sweepDeg * o) / l) * DEG;
            let c = 0.85 * (Math.cos(r) * s.a[1] + Math.sin(r) * s.out[1]);
            let p = 0.85 * (Math.cos(r) * s.a[2] + Math.sin(r) * s.out[2]);
            let d = Math.atan2(p, c) + Math.PI;
            let u = [];
            let f = 2.5 * h - 0.75;
            for (let t = -1.15; t <= 1.151; t += 0.23) {
              let e = 1.3 * Math.cos(d + t);
              let s = 1.3 * Math.sin(d + t);
              u.push(i.px(f, e, s), i.py(f, e, s));
            }
            u.push(i.px(f, 0.9 * c, 0.9 * p), i.py(f, 0.9 * c, 0.9 * p));
            t.globalAlpha = n;
            tracePolygon(t, u);
            t.fillStyle = STEEL_DARK;
            t.fill();
            t.strokeStyle = INK;
            t.lineWidth = 1.2;
            t.stroke();
          }
          t.globalAlpha = 1;
        }
      }
    }
  }
  drawBank(t, e, i) {
    let s = this.P;
    let a = s.scale;
    let h = this.xMin - 1.35;
    let l = this.xMax - this.xMin + 2.7;
    drawBox(
      t,
      s,
      this.pt(e, h, 1.6, -1.3),
      [l, 0, 0],
      scaleVec(e.a, 3.15),
      scaleVec(e.out, 2.6),
      "rgba(255,255,255,0.025)",
      INK_GHOST,
      1.2,
    );
    let n = blurSteps(i.sweepDeg);
    let o = Math.min(1, 1.6 / n);
    let r = e.cyls.slice().sort((t, e) => t.x - e.x);
    for (let h of r) {
      let l = [h.x, 0, 0];
      let r = addScaled(l, e.a, 1.9);
      let c = addScaled(l, e.a, 4.75);
      drawCylinder(t, s, r, c, X_AXIS, e.out, 1, "rgba(8,9,10,0.85)", null, null);
      let p = 4.45;
      let d = this.cylFlash[h.cyl] * (0.45 + 0.55 * i.load);
      for (let r = n - 1; r >= 0; r--) {
        let c = (i.crankDeg - h.fire - (i.sweepDeg * r) / n) * DEG;
        let u = Math.sin(c);
        let f = 0.85 * Math.cos(c) + Math.sqrt(2.7 * 2.7 - 0.85 * 0.85 * u * u);
        if (r === 0) {
          p = f + 0.95;
        }
        let m = addScaled(l, addScaled(scaleVec(e.a, 0.85 * Math.cos(c)), e.out, 0.85 * u));
        let g = addScaled(l, e.a, f + 0.3);
        t.globalAlpha = o;
        t.lineCap = "round";
        t.beginPath();
        t.moveTo(s.px(...m), s.py(...m));
        t.lineTo(s.px(...g), s.py(...g));
        t.strokeStyle = INK;
        t.lineWidth = 0.4 * a + 2.4;
        t.stroke();
        t.strokeStyle = STEEL;
        t.lineWidth = 0.4 * a;
        t.stroke();
        drawCylinder(
          t,
          s,
          addScaled(l, e.a, f),
          addScaled(l, e.a, f + 0.95),
          X_AXIS,
          e.out,
          0.92,
          STEEL,
          INK,
          r === 0 && d > 0.3 ? "#a8a197" : FACE_MID,
          1.2,
        );
      }
      t.globalAlpha = 1;
      if (d > 0.02) {
        let i = Math.min(p, 4.6);
        let a = addScaled(l, e.a, 4.75);
        let h = addScaled(l, e.a, i);
        let n = t.createLinearGradient(s.px(...a), s.py(...a), s.px(...h), s.py(...h));
        n.addColorStop(0, "rgba(255,250,230,".concat((0.98 * d).toFixed(3), ")"));
        n.addColorStop(0.3, "rgba(255,190,80,".concat((0.85 * d).toFixed(3), ")"));
        n.addColorStop(1, "rgba(220,60,20,".concat((0.35 * d).toFixed(3), ")"));
        drawCylinder(t, s, h, a, X_AXIS, e.out, 0.9, n, null, null);
      }
      let u = circlePoints(s, r, X_AXIS, e.out, 1);
      let f = circlePoints(s, c, X_AXIS, e.out, 1);
      tracePolygon(t, convexHull(u.concat(f)));
      t.strokeStyle = INK_DIM;
      t.lineWidth = 1.3;
      t.stroke();
    }
    if (e.near && !this.inline) {
      t.globalAlpha = 0.55;
    }
    drawBox(
      t,
      s,
      this.pt(e, h, 4.75, -1.35),
      [l, 0, 0],
      scaleVec(e.a, 1.2),
      scaleVec(e.out, 2.7),
      [FACE_LIT, FACE_MID, FACE_DARK],
      INK,
      1.5,
    );
    let c = i.cam > 0.5;
    drawBox(
      t,
      s,
      this.pt(e, h + 0.25, 5.95, -1.05),
      [l - 0.5, 0, 0],
      scaleVec(e.a, 0.62),
      scaleVec(e.out, 2.1),
      c ? ["#6a4a14", "#4f370f", "#36260b"] : ["#3b3f44", "#2b2e32", "#1e2023"],
      c ? AMBER : INK,
      c ? 2 : 1.5,
    );
    if (i.camFlash > 0.02) {
      let n = this.pt(e, h + l / 2, 6.57, 0);
      let o = (l + 4) * a * (1.2 + 0.6 * (1 - i.camFlash));
      let r = t.globalAlpha;
      t.globalCompositeOperation = "lighter";
      t.globalAlpha = 0.7 * i.camFlash;
      t.drawImage(glowSprite(), s.px(...n) - o / 2, s.py(...n) - o / 2, o, o);
      t.globalAlpha = r;
      t.globalCompositeOperation = "source-over";
    }
    for (let i of r) {
      let a = this.cylFlash[i.cyl] > 0.45 ? 1 : 0;
      drawBox(
        t,
        s,
        this.pt(e, i.x - 0.38, 6.57, -0.38),
        [0.76, 0, 0],
        scaleVec(e.a, 0.32),
        scaleVec(e.out, 0.76),
        a > 0.15 ? [AMBER, HOT, DEEP_RED] : ["#5c6066", "#484c51", "#36393d"],
        INK,
        1,
      );
    }
    t.globalAlpha = 1;
    t.globalCompositeOperation = "lighter";
    let p = glowSprite();
    let d = a / 50;
    for (let h of r) {
      let l = this.cylFlash[h.cyl] * (0.45 + 0.55 * i.load);
      let n = this.cylRing[h.cyl];
      if (l < 0.02 && n < 0.02) {
        continue;
      }
      let o = this.pt(e, h.x, 5.35, 0);
      let r = s.px(...o);
      let c = s.py(...o);
      if (l > 0.02) {
        t.globalAlpha = 0.6 * l;
        let e = 280 * d;
        t.drawImage(p, r - e / 2, c - e / 2, e, e);
      }
      if (n > 0.02) {
        t.globalAlpha = 1;
        t.strokeStyle = "rgba(255,230,180,".concat((0.7 * n).toFixed(3), ")");
        t.lineWidth = 2 + 2 * n;
        t.beginPath();
        t.arc(r, c, 6 + (1 - n) * 0.9 * a * 1.8, 0, 2 * Math.PI);
        t.stroke();
      }
    }
    t.globalAlpha = 1;
    t.globalCompositeOperation = "source-over";
    for (let i of r) {
      let t = this.pt(e, i.x, 7.5200000000000005, e.near ? 0.3 : -0.3);
      this.labels.push({ x: s.px(...t), y: s.py(...t), cyl: i.cyl });
    }
  }
  drawExhaust(t, e, i) {
    let s = this.P;
    let a = s.scale;
    let h = i.heat * (e.near || this.inline ? 1 : 0.85);
    let l = function (e, i, h, l = false) {
      t.beginPath();
      t.moveTo(s.px(...e[0]), s.py(...e[0]));
      for (let i of e) {
        t.lineTo(s.px(...i), s.py(...i));
      }
      t.lineCap = "butt";
      t.lineJoin = "round";
      let n = 2 * i * a;
      if (l && h > 0.05) {
        t.globalCompositeOperation = "lighter";
        t.strokeStyle = heatColor(h, 0.25 * h);
        t.lineWidth = 2.9 * n;
        t.stroke();
        t.globalCompositeOperation = "source-over";
      }
      t.strokeStyle = INK;
      t.lineWidth = n + 3;
      t.stroke();
      t.strokeStyle = heatColor(h);
      t.lineWidth = n;
      t.stroke();
      if (h > 0.05) {
        t.strokeStyle = heatColor(Math.min(1, h + 0.15), 0.6);
        t.lineWidth = 0.33 * n;
        t.stroke();
      }
    };
    let n = (e, i, a, h, l, n) =>
      drawCylinder(
        t,
        s,
        addScaled(e, i, -0.09),
        addScaled(e, i, 0.09),
        a,
        h,
        l,
        heatColor(0.5 * n),
        INK,
        heatColor(0.35 * n),
        1.3,
      );
    let o = [0, 1, 0];
    let r = [0, 0, 1];
    for (let t of e.headers
      .map((t, e) => e)
      .sort((t, i) => s.depth(e.headers[t][0]) - s.depth(e.headers[i][0]) || t - i)) {
      let i = e.headers[t];
      if (this.rotary) {
        n(i[0], X_AXIS, o, r, 0.46, h);
      } else {
        n(i[0], e.out, X_AXIS, e.a, 0.46, h);
      }
      l(i, 0.27, h, true);
    }
    let c = e.headers.length > 1 ? 0.74 : 0.5;
    let p = addScaled(e.C, X_AXIS, 1.1);
    let [d, u] = e.can;
    n(e.C, X_AXIS, o, r, c + 0.1, h);
    tracePolygon(
      t,
      convexHull(
        circlePoints(s, addScaled(e.C, X_AXIS, 0.09), o, r, c).concat(
          circlePoints(s, p, o, r, 0.4),
        ),
      ),
    );
    t.fillStyle = heatColor(0.8 * h);
    t.fill();
    t.strokeStyle = INK;
    t.lineWidth = 1.5;
    t.stroke();
    l([p, d], 0.38, 0.65 * h);
    n(addScaled(p, X_AXIS, 0.35), X_AXIS, o, r, 0.6, 0.65 * h);
    let f = u[0] - d[0];
    let m = (e, i, a, h) =>
      drawBox(
        t,
        s,
        [e, d[1] - 0.95 - a, d[2] - 0.5 - a],
        [i, 0, 0],
        [0, 2 * (0.95 + a), 0],
        [0, 0, 2 * (0.5 + a)],
        [
          mixHex("#4a4e53", "#7a2a12", h),
          mixHex("#33373b", "#5c1d0c", h),
          mixHex("#24272a", "#431407", h),
        ],
        INK,
        1.4,
      );
    m(d[0], f, 0, 0.15 * h);
    m(d[0] + 0.3, 0.1, 0.03, 0.15 * h);
    m(u[0] - 0.4, 0.1, 0.03, 0.15 * h);
    l([u, e.tip], 0.34, 0.32 * h);
    n(addScaled(u, X_AXIS, 0.09), X_AXIS, o, r, 0.5, 0.32 * h);
    tracePolygon(t, circlePoints(s, e.tip, o, r, 0.36));
    t.fillStyle = "#000000";
    t.fill();
    t.strokeStyle = INK;
    t.lineWidth = 2;
    t.stroke();
    let g = (t, e) => {
      e = Math.max(0, Math.min(1, e));
      let i = 1;
      for (; i < t.cum.length - 1 && t.cum[i] < e;) {
        i++;
      }
      let a = (e - t.cum[i - 1]) / (t.cum[i] - t.cum[i - 1] || 1);
      let h = t.pts[i - 1];
      let l = t.pts[i];
      let n = [h[0] + (l[0] - h[0]) * a, h[1] + (l[1] - h[1]) * a, h[2] + (l[2] - h[2]) * a];
      return [s.px(...n), s.py(...n)];
    };
    t.globalCompositeOperation = "lighter";
    let v = pulseSprite();
    let b = 0;
    for (let t of this.pulses) {
      if (this.banks[t.bank] === e) {
        b++;
      }
    }
    let x = Math.sqrt(Math.min(1, 6 / Math.max(1, b)));
    let y = t.getTransform();
    let M = a / 50;
    for (let i of this.pulses) {
      if (this.banks[i.bank] !== e) {
        continue;
      }
      let s = e.route[i.k];
      if (!s) {
        continue;
      }
      let [a, h] = g(s, i.u);
      let [l, n] = g(s, i.u - 0.02);
      let o = a - l;
      let r = h - n;
      let c = Math.hypot(o, r) || 1;
      o /= c;
      r /= c;
      let p = (7 + 8 * i.hot) * 2 * M;
      t.globalAlpha = (0.35 + 0.65 * i.hot) * x;
      t.setTransform(y.a * o, y.a * r, -y.a * r, y.a * o, y.e + y.a * a, y.f + y.a * h);
      t.drawImage(v, -(2.2 * p), -p, 4.4 * p, 2 * p);
    }
    t.setTransform(y);
    t.globalAlpha = 1;
    t.globalCompositeOperation = "source-over";
    if (i.induction === "turbo") {
      this.drawTurbo(t, e, i);
    }
    this.drawFlame(t, e, i);
  }
  drawTurbo(t, e, i) {
    let s = this.P;
    let a = addScaled(e.C, [0.5, 0, 0.9]);
    let h = e.out[1] >= 0 || this.inline ? [0, 1, 0] : [0, -1, 0];
    let l = [1, 0, 0];
    let n = [0, 0, 1];
    drawCylinder(
      t,
      s,
      addScaled(a, h, -0.5),
      addScaled(a, h, 0.15),
      l,
      n,
      1.05,
      STEEL_DARK,
      INK,
      STEEL,
      1.5,
    );
    drawCylinder(
      t,
      s,
      addScaled(a, h, 0.15),
      addScaled(a, h, 0.75),
      l,
      n,
      0.95,
      FACE_MID,
      INK,
      FACE_LIT,
      1.5,
    );
    let o = addScaled(a, h, 0.76);
    let r = i.turbo > 0.25 ? 3 : 1;
    for (let e = 0; e < r; e++) {
      t.globalAlpha = 1 / r + 0.15;
      for (let i = 0; i < 8; i++) {
        let a = this.turboAngle + (i / 8) * Math.PI * 2 - 0.12 * e;
        t.beginPath();
        let h = addScaled(o, addScaled(scaleVec(l, 0.18 * Math.cos(a)), n, 0.18 * Math.sin(a)));
        let r = addScaled(
          o,
          addScaled(scaleVec(l, 0.78 * Math.cos(a + 0.6)), n, 0.78 * Math.sin(a + 0.6)),
        );
        t.moveTo(s.px(...h), s.py(...h));
        t.lineTo(s.px(...r), s.py(...r));
        t.strokeStyle = INK;
        t.lineWidth = 1.6;
        t.stroke();
      }
    }
    t.globalAlpha = 1;
    if (e.near || this.banks.length === 1) {
      this.anchors.turbo = [s.px(...o), s.py(...o)];
    }
  }
  tailAxis(t) {
    let e = this.P;
    let i = [e.cr, e.sr, e.cn, e.sn, e.cw, e.sw];
    e.setRock(0, 0, 0);
    let s = e.px(t.tip[0] + 1, t.tip[1], t.tip[2]) - e.px(...t.tip);
    let a = e.py(t.tip[0] + 1, t.tip[1], t.tip[2]) - e.py(...t.tip);
    [e.cr, e.sr, e.cn, e.sn, e.cw, e.sw] = i;
    let h = Math.hypot(s, a) || 1;
    return [s / h, a / h];
  }
  drawFlame(t, e, i) {
    let a = this.P;
    let h = this.banks.indexOf(e);
    let l = this.flames[h] ?? 0;
    let n = a.px(...e.tip);
    let o = a.py(...e.tip);
    let [r, c] = this.tailAxis(e);
    let p = -c;
    let d = a.scale / 50;
    let u = glowSprite();
    t.globalCompositeOperation = "lighter";
    let f = i.load * Math.min(1, i.rpm / i.cfg.redline + 0.2);
    if (f > 0.03) {
      t.globalAlpha = 0.3 * f;
      let e = 200 * d;
      t.drawImage(u, n - e / 2, o - e / 2, e, e);
    }
    if (this.popQueue[h] > 0) {
      let t = this.popQueue[h];
      this.popQueue[h] = 0;
      let e = 6 + Math.round(14 * t);
      for (let t = 0; t < e; t++) {
        let t = (500 + 700 * Math.random()) * d;
        let e = (Math.random() - 0.5) * 260 * d;
        this.embers.spawn(
          n,
          o,
          r * t + p * e,
          c * t + r * e,
          0.35 + 0.6 * Math.random(),
          (2 + 5 * Math.random()) * d,
          120 * d,
          0.5,
        );
      }
    }
    if (l > 0.02) {
      let e = (180 + 500 * l) * d;
      let i = (28 + 48 * l) * d;
      let s = this.seed[h];
      let a = this.tau;
      let f = hotFlameSprite();
      let m = coolFlameSprite();
      for (let h = 0; h < 34; h++) {
        let u = h / 33;
        let g = Math.sin(Math.PI * Math.sqrt(u)) * (0.75 + 0.25 * Math.sin(s + 43 * a + 2.3 * h));
        let v = Math.max(2, i * (0.45 + 1.3 * u) * g + 8 * d);
        let b = 10 * d + e * u + 8 * d * Math.cos(0.7 * s + 31 * a + 1.3 * h);
        let x = 0.5 * i * u * Math.sin(1.3 * s + 27 * a + 1.7 * h);
        let y = n + r * b + p * x;
        let M = o + c * b + r * x;
        let k = 1 - u;
        t.globalAlpha = Math.min(1, 0.9 * l * (0.4 + 0.6 * k) * k);
        t.drawImage(f, y - v, M - v, 2 * v, 2 * v);
        t.globalAlpha = Math.min(1, 0.9 * l * (0.3 + 0.7 * (1 - k)));
        t.drawImage(m, y - v, M - v, 2 * v, 2 * v);
      }
      t.globalAlpha = 0.3 * l;
      let g = 720 * l * d;
      t.drawImage(u, n + r * e * 0.3 - g / 2, o + c * e * 0.3 - g / 2, g, g);
    }
    t.globalAlpha = 1;
    t.globalCompositeOperation = "source-over";
  }
  drawIntakeInline(t, e) {
    let i = this.P;
    let s = this.banks[0];
    let a = i.scale;
    for (let e of s.cyls) {
      let h = this.pt(s, e.x, 5.25, -1.35);
      let l = bezier(h, addScaled(h, [0, -1, 0], 1), [e.x, -3.2, 5.35], [e.x, -3.3, 4.35], 8);
      t.beginPath();
      t.moveTo(i.px(...l[0]), i.py(...l[0]));
      for (let e of l) {
        t.lineTo(i.px(...e), i.py(...e));
      }
      t.strokeStyle = INK_DIM;
      t.lineWidth = 0.6 * a + 2.5;
      t.lineCap = "round";
      t.stroke();
      t.strokeStyle = FACE_LIT;
      t.lineWidth = 0.6 * a;
      t.stroke();
    }
    drawCylinder(
      t,
      i,
      [this.xMin - 1.4, -3.3, 4.35],
      [this.xMax + 1.3, -3.3, 4.35],
      [0, 1, 0],
      [0, 0, 1],
      0.95,
      FACE_MID,
      INK_DIM,
      FACE_LIT,
      1.3,
    );
    this.anchors.intake = [i.px(this.xMax + 1.3, -3.3, 4.35), i.py(this.xMax + 1.3, -3.3, 4.35)];
  }
  drawVee(t, e) {
    let i = this.P;
    let s = this.half * DEG;
    let a = this.flat ? 2 : Math.max(2.2, 4.75 * Math.cos(s) - 0.9 * Math.sin(s));
    let h = this.flat ? 1.4 : Math.min(1.3, Math.max(0.6, 4.75 * Math.sin(s) - 1.6));
    let l = this.xMin - 1.2;
    let n = this.xMax - this.xMin + 2.4;
    drawBox(
      t,
      i,
      [l, -h, a],
      [n, 0, 0],
      [0, 2 * h, 0],
      [0, 0, 1.2],
      [FACE_LIT, FACE_MID, FACE_DARK],
      INK,
      1.4,
    );
    drawCylinder(
      t,
      i,
      [l + n, 0, a + 0.6],
      [l + n + 0.9, 0, a + 0.6],
      [0, 1, 0],
      [0, 0, 1],
      0.55,
      FACE_MID,
      INK,
      "#23211d",
      1.3,
    );
    this.anchors.intake = [i.px(l + n + 0.9, 0, a + 0.6), i.py(l + n + 0.9, 0, a + 0.6)];
    if (e.induction === "super") {
      this.drawBlower(t, e, [this.xMin - 0.4, 0, a + 1.2]);
    }
  }
  drawBlower(t, e, i) {
    let s = this.P;
    let a = Math.max(3, (this.xMax - this.xMin) * 0.8);
    let h = [i[0], i[1] - 1.1, i[2]];
    drawBox(
      t,
      s,
      h,
      [a, 0, 0],
      [0, 2.2, 0],
      [0, 0, 1.5],
      ["#3b3f44", "#2b2e32", "#1e2023"],
      INK,
      1.5,
    );
    let l = h[0] + a + 0.01;
    let n = (2.2 * e.crankDeg * DEG) % (2 * Math.PI);
    let o = blurSteps(2.2 * e.sweepDeg);
    for (let [a, h] of [
      [i[1] - 0.5, 1],
      [i[1] + 0.5, -1],
    ]) {
      for (let r = 0; r < o; r++) {
        let c = [];
        for (let t = 0; t < 30; t++) {
          let p = (t / 30) * Math.PI * 2;
          let d = 0.34 + 0.13 * Math.cos(3 * (p - h * (n - (2.2 * e.sweepDeg * DEG * r) / o)));
          let u = a + d * Math.cos(p);
          let f = i[2] + 0.75 + d * Math.sin(p);
          c.push(s.px(l, u, f), s.py(l, u, f));
        }
        t.globalAlpha = Math.min(1, 1.5 / o);
        tracePolygon(t, c);
        t.fillStyle = STEEL;
        t.fill();
        t.strokeStyle = INK;
        t.lineWidth = 1;
        t.stroke();
      }
    }
    t.globalAlpha = 1;
  }
  drawFlywheel(t, e) {
    let i = this.P;
    let s = this.xMin - 2;
    let a = [0, 1, 0];
    let h = [0, 0, 1];
    let l = (1 - e.clutch) * 0.55;
    drawCylinder(
      t,
      i,
      [s - 0.75 - l, 0, 0],
      [s - 0.45 - l, 0, 0],
      a,
      h,
      1.75,
      STEEL_DARK,
      INK,
      STEEL,
      1.4,
    );
    drawCylinder(t, i, [s - 0.4, 0, 0], [s, 0, 0], a, h, 2.15, FACE_MID, INK, FACE_LIT, 1.5);
    let n = blurSteps(e.sweepDeg);
    let o = e.crankDeg * DEG;
    for (let l = 0; l < n; l++) {
      t.globalAlpha = Math.min(1, 1.4 / n);
      for (let r = 0; r < 6; r++) {
        let c = o - (e.sweepDeg * DEG * l) / n + (r / 6) * Math.PI * 2;
        tracePolygon(
          t,
          circlePoints(i, [s + 0.01, 1.35 * Math.cos(c), 1.35 * Math.sin(c)], a, h, 0.28),
        );
        t.fillStyle = INK_DIM;
        t.fill();
      }
    }
    t.globalAlpha = 1;
    tracePolygon(t, circlePoints(i, [s + 0.01, 0, 0], a, h, 1.95));
    t.strokeStyle = INK_FAINT;
    t.lineWidth = 3;
    t.setLineDash([2, 3]);
    t.stroke();
    t.setLineDash([]);
    this.anchors.flywheel = [i.px(s - 0.2, 0, -2.15), i.py(s - 0.2, 0, -2.15)];
  }
  drawPulley(t, e) {
    let i = this.P;
    let s = this.xMax + 1.45;
    drawCylinder(
      t,
      i,
      [s, 0, 0],
      [s + 0.5, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
      0.9,
      "#2b2e32",
      INK,
      STEEL,
      1.4,
    );
    let a = e.crankDeg * DEG;
    let h = blurSteps(e.sweepDeg);
    for (let l = 0; l < h; l++) {
      let n = a - (e.sweepDeg * DEG * l) / h;
      t.globalAlpha = Math.min(1, 1.4 / h);
      t.beginPath();
      t.moveTo(i.px(s + 0.51, 0, 0), i.py(s + 0.51, 0, 0));
      t.lineTo(
        i.px(s + 0.51, 0.8 * Math.cos(n), 0.8 * Math.sin(n)),
        i.py(s + 0.51, 0.8 * Math.cos(n), 0.8 * Math.sin(n)),
      );
      t.strokeStyle = INK;
      t.lineWidth = 2.5;
      t.stroke();
    }
    t.globalAlpha = 1;
  }
  constructor() {
    this.vib = { p1: [0, 0], f2y: [0, 0], f2z: [0, 0], c1: [0, 0], c2y: [0, 0], c2z: [0, 0] };
    this.P = new Projection(30, 30);
    this.banks = [];
    this.xMin = 0;
    this.xMax = 0;
    this.key = "";
    this.pulses = [];
    this.flames = [0, 0];
    this.flameBank = 0;
    this.cylFlash = new Float32Array(16);
    this.cylRing = new Float32Array(16);
    this.sparks = new Particles(320);
    this.embers = new Particles(220);
    this.popQueue = [0, 0];
    this.seed = [0, 0];
    this.tau = 0;
    this.turboAngle = 0;
    this.anchors = {
      crank: [0, 0],
      header: [0, 0],
      turbo: null,
      tip: [0, 0],
      flywheel: [0, 0],
      head: [0, 0],
      intake: [0, 0],
    };
    this.labels = [];
    this.flat = false;
    this.inline = true;
    this.rotary = false;
    this.half = 0;
    this.code = "";
  }
}

let PULSE_TIME = 0.34;

let scaleVec = (t, e) => [t[0] * e, t[1] * e, t[2] * e];

function blurSteps(t) {
  return Math.max(1, Math.min(7, Math.ceil(Math.abs(t) / 45)));
}
export {
  clamp01,
  SHAKE,
  HOT,
  INK_DIM,
  complexMul,
  DEG,
  radialSprite,
  INK_GHOST,
  INK_FAINT,
  AMBER,
  INK,
  FLASH,
  glowSprite,
  DEEP_RED,
  FACE_MID,
  drawBox,
  EngineView,
  Projection,
};
