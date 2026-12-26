// Ported with permission from keir.is/revving by @probabletrain (https://x.com/probabletrain).
import {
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
} from "./engine-view.js";
import { gearbox } from "./cars.js";
import { TRACK_LENGTH, trackPoint } from "./synth.js";

let monoFont = { v: "monospace" };

let TUNNEL_SLAPS = [17, 31, 44];

let fmt = function (t, e = 0) {
  return Number.isFinite(t) ? t.toFixed(e) : "-";
};

let signed = function (t, e = 0) {
  return (t >= 0 ? "+" : "") + fmt(t, e);
};

class Dash {
  resize() {
    let t = this.canvas;
    let e = Math.min(2, window.devicePixelRatio || 1);
    let i = Math.max(1, Math.round(t.clientWidth * e));
    let s = Math.max(1, Math.round(t.clientHeight * e));
    if (t.width !== i || t.height !== s) {
      t.width = i;
      t.height = s;
    }
    this.k = i / 1920;
    this.bg = null;
  }
  onState(t, e, i, s) {
    let a = this.body;
    let h = Math.max(0.004, Math.min(0.05, (e - this.lastMsg) / 1e3));
    let l = ((t.rpm - this.lastRpm) * 2 * Math.PI) / 60 / h;
    this.alpha += (l - this.alpha) * Math.min(1, h / 0.02);
    this.lastRpm = t.rpm;
    this.lastMsg = e;
    let n = s.inertia * this.alpha + t.shaftT;
    for (
      this.rockTarget = 0.6 * Math.max(-0.17, Math.min(0.17, (-0.11 * n) / s.peakTorque)),
        this.crankAt = t.crank,
        this.crankT = e,
        this.rpmAt = t.rpm;
      this.msgT.length && e - this.msgT[0] > 1e3;
    ) {
      this.msgT.shift();
    }
    this.msgT.push(e);
    let o = Math.max(0.001, (6 * t.rpm) / 1e3);
    if (t.fired) {
      for (let h = 0; h < 16; h++) {
        if (!(t.fired & (1 << h))) {
          continue;
        }
        let l = i.find((t) => t.cyl === h);
        let n = 0;
        if (l) {
          let e = s.layout === "rotary" ? 1080 : 720;
          if ((n = ((((t.crank - l.angle) % e) + e) % e) / o) > 30) {
            n = 0;
          }
        }
        let p = 4095 & this.evN++;
        this.evT[p] = e - n;
        this.evC[p] = h;
        if (t.missed & (1 << h)) {
          this.evM[p] = 1;
          a.rockV += 0.72 * (Math.random() - 0.5);
          continue;
        }
        this.evM[p] = 0;
        let d = this.engine.fire(h, t.load, n / 1e3);
        let u = clamp01(1.8 - t.rpm / s.idleRpm);
        let f = s.sound?.idleRough ?? 1;
        let m =
          0.6 *
          (s.layout === "rotary" ? 0.7 : Math.max(0.6, Math.min(1.6, Math.sqrt(4 / s.cylinders)))) *
          (0.3 + 0.7 * t.load) *
          (1 + (Math.random() - 0.5) * 1.5 * f * u) *
          (1 / (1 + t.rpm / 1400)) *
          (t.running ? 1 : 0.6);
        a.rockV -= 4 * m;
        a.nodV -= 2.6 * m * d.xn;
        a.vx += 260 * d.side * m;
        a.vy -= 380 * m;
        this.cam.vx += (Math.random() - 0.5) * 60 * m;
        this.cam.vy -= 70 * m;
      }
    }
    if (t.pops > 0) {
      this.engine.pop(t.popSize);
      this.popT.push(e);
      this.popN += t.pops;
      let i = SHAKE * (200 + 900 * t.popSize);
      this.cam.vx += (Math.random() - 0.5) * i;
      this.cam.vy += (Math.random() - 0.5) * i;
      a.vx += (Math.random() - 0.5) * i * 0.6;
      a.vy -= 0.3 * i;
      a.nodV += SHAKE * (1.2 + 2 * t.popSize);
    }
    if (t.cut !== this.wasCut) {
      this.cutFlips++;
      let e = (t.cut ? 1 : -1) * SHAKE;
      a.rockV += e * (2.5 + 2 * Math.random());
      a.vx += (Math.random() - 0.5) * 260 * SHAKE;
      a.vy += (Math.random() - 0.5) * 200 * SHAKE;
      this.cam.vx += (Math.random() - 0.5) * 380 * SHAKE;
      this.cam.vy += (Math.random() - 0.5) * 300 * SHAKE;
    }
    if (t.cut && !this.wasCut) {
      this.cutSpans.push([e, 1 / 0]);
    }
    if (!t.cut && this.wasCut && this.cutSpans.length) {
      this.cutSpans[this.cutSpans.length - 1][1] = e;
    }
    this.wasCut = t.cut;
    if (t.hiCam && !this.wasHi) {
      this.camSpans.push([e, 1 / 0]);
      this.camFlash = 1;
      a.nodV += 1.5 * SHAKE;
      this.cam.vy += 160 * SHAKE;
    }
    if (!t.hiCam && this.wasHi && this.camSpans.length) {
      this.camSpans[this.camSpans.length - 1][1] = e;
    }
    this.wasHi = t.hiCam;
  }
  draw(t) {
    let { g: e } = this;
    let { cfg: i, state: s, dt: a } = t;
    let h = performance.now();
    for (this.t += a, this.frameT.push(h); this.frameT.length && h - this.frameT[0] > 1e3;) {
      this.frameT.shift();
    }
    for (; this.msgT.length && h - this.msgT[0] > 1e3;) {
      this.msgT.shift();
    }
    e.setTransform(this.k, 0, 0, this.k, 0, 0);
    if (!this.bg) {
      this.bg = this.grid();
    }
    e.drawImage(this.bg, 0, 0, 1920, 1080);
    let l = Math.max(0, s.rpm);
    this.needle += (l - this.needle) * Math.min(1, a / 0.035);
    if (l >= this.peak || h - this.peakT > 1500) {
      this.peak = l;
      this.peakT = h;
    }
    let n = i.layout === "rotary" ? 1080 : 720;
    let o = (this.crankAt + 6 * this.rpmAt * ((h - this.crankT) / 1e3) + 10800) % n;
    let r = o - this.lastCrank;
    if (r < 0) {
      r += n;
    }
    if (!s.running && l < 30) {
      r = 0;
    }
    r = Math.max(r, 6 * l * a);
    this.lastCrank = o;
    this.shake(t, l, o, a);
    let c = s.running ? clamp01(0.75 * s.load + (l / i.redline) * 0.55 - 0.12) : 0;
    this.heat += (c - this.heat) * Math.min(1, a / (c > this.heat ? 2.2 : 7));
    this.dtLast = a;
    this.tunnelS += ((t.tunnel ? 1 : 0) - this.tunnelS) * Math.min(1, a / 0.45);
    this.tunnelOff = (this.tunnelOff + s.speed * a) % 6;
    if (s.gear !== this.lastGear) {
      this.gearFrom = this.lastGear;
      this.gearDir = s.gear > this.lastGear ? 1 : -1;
      this.gearAnim = 0;
      this.body.rockV += SHAKE * this.gearDir * (4 + 4 * s.load);
      this.body.vy += 260 * SHAKE;
      this.cam.vy += SHAKE * (520 + 300 * s.load);
      this.cam.vx += SHAKE * this.gearDir * 300;
      if (s.gear > this.lastGear && this.lastGear > 0) {
        this.wash = 1;
      }
      this.lastGear = s.gear;
    }
    this.gearAnim = Math.min(1, this.gearAnim + a / 0.16);
    this.wash = Math.max(0, this.wash - a / 0.25);
    this.camS += ((s.hiCam ? 1 : 0) - this.camS) * Math.min(1, a / 0.05);
    this.camFlash = Math.max(0, this.camFlash - a / 0.45);
    if (s.scene !== this.scene) {
      this.scene = s.scene;
      this.rings = [];
    }
    if (this.tunnelS > 0.01) {
      this.tunnel(s.scene !== "none");
    }
    this.scale(t);
    if (s.scene === "none") {
      let h = this.engine;
      h.build(i, t.firing);
      if (this.fitKey !== h.key) {
        this.fitKey = h.key;
        h.fit(970, 474, 760, 540, 70);
      }
      let n = h.P.ox;
      let c = h.P.oy;
      h.P.ox += this.body.x + this.imb[0];
      h.P.oy += this.body.y + this.imb[1];
      h.P.setRock(this.body.rock, this.body.nod + this.free[0], this.free[1]);
      h.draw(e, {
        cfg: i,
        induction: t.induction,
        flash: t.flash,
        crankDeg: o,
        sweepDeg: r,
        rpm: l,
        load: s.load,
        turbo: s.turbo,
        clutch: s.clutch,
        heat: this.heat,
        cam: this.camS,
        camFlash: this.camFlash,
        dt: a,
      });
      h.P.ox = n;
      h.P.oy = c;
      for (let d of h.labels) {
        let e = t.flash[d.cyl] ?? 0;
        this.mono(String(d.cyl + 1), d.x, d.y, e > 0.15 ? HOT : INK_DIM, "center", 13, 600);
      }
    } else {
      this.drawScene(t, a, h);
    }
    this.needleDraw(t);
    this.readouts(t, l);
    this.tape(t, h, o, r);
    this.live(t, r);
    this.spectrum(t);
    this.gearChart(t);
    this.scope(t);
    this.mono("keir.is/revving  \xb7  @probabletrain", 960, 918, INK_DIM, "center", 15, 500);
    this.corner(t);
    if (this.wash > 0) {
      e.globalCompositeOperation = "lighter";
      e.fillStyle = "rgba(255,90,31,".concat(0.09 * this.wash, ")");
      e.fillRect(0, 0, 1920, 1080);
      e.globalCompositeOperation = "source-over";
    }
    if (this.camFlash > 0) {
      e.globalCompositeOperation = "lighter";
      e.fillStyle = "rgba(255,178,26,".concat(
        (0.08 * this.camFlash * this.camFlash).toFixed(3),
        ")",
      );
      e.fillRect(0, 0, 1920, 1080);
      e.globalCompositeOperation = "source-over";
    }
    if (s.cut) {
      e.fillStyle = "rgba(255,42,26,".concat((0.04 + 0.03 * Math.sin(60 * this.t)).toFixed(3), ")");
      e.fillRect(0, 0, 1920, 1080);
    }
  }
  shake(t, e, i, s) {
    let { cfg: a, state: h } = t;
    let l = this.body;
    let n = this.cam;
    let o = s / 4;
    let r = (t, e, i, s, a) => {
      let h = 2 * Math.PI * s;
      return -h * h * (t - i) - 2 * a * h * e;
    };
    for (let t = 0; t < 4; t++) {
      l.rockV += r(l.rock, l.rockV, this.rockTarget, 6.5, 0.2) * o;
      l.rock += l.rockV * o;
      l.nodV += r(l.nod, l.nodV, 0, 8, 0.22) * o;
      l.nod += l.nodV * o;
      l.vx += r(l.x, l.vx, 0, 11, 0.22) * o;
      l.vy += r(l.y, l.vy, 0, 11, 0.22) * o;
      l.x += l.vx * o;
      l.y += l.vy * o;
      n.vx += r(n.x, n.vx, 0, 9, 0.3) * o;
      n.vy += r(n.y, n.vy, 0, 9, 0.3) * o;
      n.x += n.vx * o;
      n.y += n.vy * o;
    }
    l.rock = Math.max(-0.3, Math.min(0.3, l.rock));
    l.nod = Math.max(-0.14, Math.min(0.14, l.nod));
    l.x = Math.max(-36, Math.min(36, l.x));
    l.y = Math.max(-36, Math.min(36, l.y));
    n.x = Math.max(-16, Math.min(16, n.x));
    n.y = Math.max(-16, Math.min(16, n.y));
    if (h.cut) {
      n.vx += (Math.random() - 0.5) * 140 * SHAKE;
      n.vy += (Math.random() - 0.5) * 140 * SHAKE;
    }
    let c = clamp01(e / a.redline);
    let p = e > 60 ? 0.6 * (0.3 + 0.7 * c) * (0.75 + 0.25 * h.load) : 0;
    let d = (function (t, e) {
      let i = [Math.cos(e), Math.sin(e)];
      let s = [Math.cos(2 * e), Math.sin(2 * e)];
      let a = complexMul(t.p1, i);
      let h = complexMul(t.c1, i);
      return {
        y: a[0] + complexMul(t.f2y, s)[0],
        z: a[1] + complexMul(t.f2z, s)[0],
        yaw: h[0] + complexMul(t.c2y, s)[0],
        pitch: h[1] + complexMul(t.c2z, s)[0],
      };
    })(this.engine.vib, i * DEG);
    let u = this.engine.P;
    let f = 0.45 * d.y * p;
    let m = 0.45 * d.z * p;
    this.free = [0.13 * d.pitch * p, 0.13 * d.yaw * p];
    this.imb = [u.px(0, f, m) - u.px(0, 0, 0), u.py(0, f, m) - u.py(0, 0, 0)];
    let g = Math.max(0.6, Math.min(1.6, Math.sqrt(4 / a.cylinders)));
    let v = h.running ? 0.6 * g * (0.3 + 2 * c * (0.2 + 0.8 * h.load)) : 0;
    let b = (i * DEG * a.cylinders) / 2;
    let x = n.x + 0.15 * l.x + 0.35 * this.imb[0] + v * Math.sin(0.5 * b + 0.7);
    let y =
      n.y + 0.15 * l.y + 0.35 * this.imb[1] + 40 * (l.rock - this.rockTarget) + v * Math.cos(b);
    if (this.stage) {
      let t = this.stage.clientWidth / 1920;
      this.stage.style.transform = "translate3d("
        .concat((x * t).toFixed(2), "px, ")
        .concat((y * t).toFixed(2), "px, 0)");
    }
  }
  tunnel(t) {
    let e = this.g;
    let i = this.tunnelS;
    e.fillStyle = "rgba(120,52,10,".concat((0.22 * i).toFixed(3), ")");
    e.fillRect(0, 0, 1920, 1080);
    let s = radialSprite("sodium", [
      [0, "rgba(255,170,60,1)"],
      [0.25, "rgba(255,120,30,0.35)"],
      [1, "rgba(255,90,20,0)"],
    ]);
    let a = (t) => {
      e.beginPath();
      e.moveTo(960 - 4.5 * t, 460 + 1.3 * t);
      e.lineTo(960 - 4.5 * t, 460 - 2.2 * t);
      e.arc(960, 460 - 2.2 * t, 4.5 * t, Math.PI, 0);
      e.lineTo(960 + 4.5 * t, 460 + 1.3 * t);
    };
    e.strokeStyle = "rgba(230,227,218,".concat((0.12 * i).toFixed(3), ")");
    e.lineWidth = 1;
    e.beginPath();
    for (let [t, s] of [
      [-4.5, -1.3],
      [4.5, -1.3],
      [-4.5, 2.2],
      [4.5, 2.2],
      [-3.18, 5.38],
      [3.18, 5.38],
      [0, 6.7],
    ]) {
      e.moveTo(960 + (520 * t) / 1.4, 460 - (520 * s) / 1.4);
      e.lineTo(960, 460);
    }
    e.stroke();
    for (let t = 26; t >= 0; t--) {
      let h = 1.4 + 6 * t - this.tunnelOff;
      if (h < 1.1) {
        continue;
      }
      let l = 520 / h;
      let n = clamp01((h - 1.1) / 2.5) * clamp01(1 - h / 150) * i;
      if (!(n < 0.01)) {
        a(l);
        e.strokeStyle = "rgba(230,227,218,".concat((0.3 * n).toFixed(3), ")");
        e.lineWidth = Math.max(1, 0.06 * l);
        e.stroke();
        e.globalCompositeOperation = "lighter";
        for (let t of [-3.18, 3.18]) {
          let i = 960 + l * t;
          let a = 460 - 5.38 * l;
          let h = Math.min(300, 2.4 * l);
          e.globalAlpha = 0.85 * n;
          e.drawImage(s, i - h / 2, a - h / 2, h, h);
          e.fillStyle = "rgba(255,220,150,1)";
          e.fillRect(i - 0.12 * l, a - 0.05 * l, 0.24 * l, 0.1 * l);
        }
        e.globalAlpha = 1;
        e.globalCompositeOperation = "source-over";
      }
    }
    this.mono(
      "in the tunnel \xb7 walls 9 m \xb7 slaps 17 31 44 ms \xb7 flutter 26.4 ms \xb7 RT60 ≈ 3.9 s",
      1872,
      116,
      "rgba(255,170,80,".concat(i.toFixed(3), ")"),
      "right",
      13,
      600,
    );
  }
  grid() {
    let t = document.createElement("canvas");
    t.width = Math.round(1920 * this.k);
    t.height = Math.round(1080 * this.k);
    let e = t.getContext("2d");
    e.scale(this.k, this.k);
    e.fillStyle = "#0a0b0c";
    e.fillRect(0, 0, 1920, 1080);
    e.fillStyle = "rgba(230,227,218,0.07)";
    for (let t = 24; t < 1920; t += 24) {
      for (let i = 24; i < 1080; i += 24) {
        e.fillRect(t, i, 1, 1);
      }
    }
    e.fillStyle = "rgba(230,227,218,0.16)";
    for (let t = 120; t < 1920; t += 120) {
      for (let i = 120; i < 1080; i += 120) {
        e.fillRect(t - 3, i, 7, 1);
        e.fillRect(t, i - 3, 1, 7);
      }
    }
    return t;
  }
  head(t, e, i, s, a = "") {
    let h = this.g;
    this.mono(t, e, i, INK_DIM, "left", 12, 500);
    if (a) {
      this.mono(a, e + s, i, INK_GHOST, "right", 12, 500);
    }
    h.fillStyle = INK_FAINT;
    h.fillRect(e, i + 10, s, 1);
  }
  rmax(t) {
    let e = t.redline > 1e4 ? 2e3 : 1e3;
    return Math.ceil((1.08 * t.redline) / e) * e;
  }
  ang(t, e) {
    return (135 + 270 * clamp01(t / e)) * DEG;
  }
  scale(t) {
    let i = this.g;
    let { cfg: s } = t;
    let a = this.rmax(s);
    let h = (a > 1e4 ? 2e3 : 1e3) / 10;
    let l = s.redline;
    let n = this.needle;
    for (let t = 0; t <= a + 1; t += h) {
      let e = this.ang(t, a);
      let s = Math.round(t / h);
      let o = s % 10 == 0;
      let r = s % 5 == 0;
      let c = t <= n;
      let p = o ? 26 : r ? 16 : 9;
      let d = Math.cos(e);
      let u = Math.sin(e);
      i.beginPath();
      i.moveTo(960 + 350 * d, 470 + 350 * u);
      i.lineTo(960 + d * (350 + p), 470 + u * (350 + p));
      i.strokeStyle = t >= l ? (c ? AMBER : HOT) : c ? INK : INK_GHOST;
      i.lineWidth = o ? 3 : c ? 2 : 1.2;
      i.stroke();
      if (o) {
        this.mono(
          String(t / 1e3),
          960 + 396 * d,
          470 + 396 * u,
          t >= l ? HOT : c ? INK : INK_DIM,
          "center",
          20,
          600,
        );
      }
    }
    let o = this.ang(n, a);
    i.lineCap = "butt";
    i.beginPath();
    i.arc(960, 470, 342, this.ang(0, a), this.ang(a, a));
    i.strokeStyle = INK_FAINT;
    i.lineWidth = 6;
    i.stroke();
    i.beginPath();
    i.arc(960, 470, 342, this.ang(0, a), Math.min(o, this.ang(l, a)));
    i.strokeStyle = INK;
    i.stroke();
    i.beginPath();
    i.arc(960, 470, 342, this.ang(l, a), this.ang(a, a));
    i.strokeStyle = "rgba(255,90,31,0.35)";
    i.stroke();
    if (n > l) {
      i.beginPath();
      i.arc(960, 470, 342, this.ang(l, a), o);
      i.strokeStyle = HOT;
      i.lineWidth = 10;
      i.stroke();
    }
    let r = s.vtec ?? 0;
    if (r > 0) {
      let t = this.ang(r, a);
      let e = this.ang(l, a);
      i.beginPath();
      i.arc(960, 470, 328, t, e);
      i.strokeStyle = this.camS > 0.5 ? "rgba(255,178,26,0.5)" : INK_GHOST;
      i.lineWidth = 2;
      i.setLineDash([2, 5]);
      i.stroke();
      i.setLineDash([]);
      if (this.camS > 0.01 && n > r) {
        i.beginPath();
        i.arc(960, 470, 342, t, Math.min(o, e));
        i.strokeStyle = AMBER;
        i.globalAlpha = this.camS;
        i.lineWidth = 6 + 6 * this.camFlash;
        i.setLineDash([7, 3]);
        i.stroke();
        i.setLineDash([]);
        i.globalAlpha = 1;
      }
      let s = Math.cos(t);
      let h = Math.sin(t);
      i.beginPath();
      i.moveTo(960 + 316 * s, 470 + 316 * h);
      i.lineTo(960 + 380 * s, 470 + 380 * h);
      i.strokeStyle = this.camS > 0.5 ? AMBER : INK_DIM;
      i.lineWidth = 2.5;
      i.stroke();
      this.mono(
        "vtec",
        960 + 296 * s,
        470 + 296 * h,
        this.camS > 0.5 ? AMBER : INK_DIM,
        "center",
        12,
        600,
      );
    }
    this.mono("\xd71000 rpm", 760, 760, INK_GHOST, "center", 12);
  }
  needleDraw(t) {
    let e = this.g;
    let { cfg: i, state: s } = t;
    let a = this.rmax(i);
    let h = this.needle;
    let l = this.ang(h, a);
    let n = this.ang(this.needlePrev, a);
    e.globalCompositeOperation = "lighter";
    if (Math.abs(l - n) > 0.004) {
      e.beginPath();
      e.moveTo(960 + 320 * Math.cos(n), 470 + 320 * Math.sin(n));
      e.arc(960, 470, 380, n, l, l < n);
      e.arc(960, 470, 320, l, n, l >= n);
      e.closePath();
      e.fillStyle = "rgba(255,90,31,0.35)";
      e.fill();
    }
    this.needlePrev = h;
    let o = Math.cos(l);
    let r = Math.sin(l);
    e.beginPath();
    e.moveTo(960 + 310 * o, 470 + 310 * r);
    e.lineTo(960 + 384 * o, 470 + 384 * r);
    e.strokeStyle = HOT;
    e.lineWidth = 5;
    e.lineCap = "round";
    e.stroke();
    e.strokeStyle = FLASH;
    e.lineWidth = 1.5;
    e.stroke();
    e.globalCompositeOperation = "source-over";
    let c = this.ang(this.peak, a);
    e.fillStyle = INK;
    e.fillRect(960 + 380 * Math.cos(c) - 2, 470 + 380 * Math.sin(c) - 2, 4, 4);
    this.revMatch(t, a, this.dtLast);
    if (t.launch && t.ctl.launch > 0) {
      let i = this.ang(t.ctl.launch, a);
      e.beginPath();
      e.moveTo(960 + 328 * Math.cos(i), 470 + 328 * Math.sin(i));
      e.lineTo(960 + 378 * Math.cos(i), 470 + 378 * Math.sin(i));
      e.strokeStyle = AMBER;
      e.lineWidth = 2;
      e.setLineDash([3, 3]);
      e.stroke();
      e.setLineDash([]);
    }
    let p = 0.7 * i.redline;
    let d = 0.95 * i.redline;
    let u = this.needle >= d && s.gear > 0 && s.gear < i.gears.length;
    let f = u && Math.floor(16 * this.t) % 2 == 0;
    for (let t = 0; t < 15; t++) {
      let i = 960 + (t - 7) * 17;
      let s = this.needle >= p + ((d - p) * t) / 14;
      e.fillStyle = u ? (f ? FLASH : INK_FAINT) : s ? (t >= 11 ? HOT : INK) : INK_FAINT;
      e.fillRect(i - 6, 732, 12, 8);
    }
  }
  revMatch(t, e, i) {
    let { cfg: s, state: a } = t;
    let h = this.g;
    let l = s.gears;
    let n = a.gear;
    let o = Math.max(0, a.rpm - (60 * a.slip) / (2 * Math.PI));
    let r = Math.min(1, i / 0.06);
    let c = [
      n >= 2 ? (o * l[n - 2]) / l[n - 1] : 0,
      n >= 1 && n < l.length ? (o * l[n]) / l[n - 1] : 0,
    ];
    for (let t = 0; t < 2; t++) {
      let i = c[t];
      if (i < 0.6 * s.idleRpm || !a.running) {
        this.match[t] = 0;
        continue;
      }
      this.match[t] = this.match[t] ? this.match[t] + (i - this.match[t]) * r : i;
      let l = this.match[t] > s.redline;
      let n = this.ang(Math.min(this.match[t], s.redline), e);
      let o = 960 + 380 * Math.cos(n);
      let p = 470 + 380 * Math.sin(n);
      if (l) {
        h.strokeStyle = "rgba(255,90,31,0.6)";
        h.lineWidth = 1.2;
        h.strokeRect(o - 2.5, p - 2.5, 5, 5);
      } else {
        if (t === 0) {
          h.fillStyle = INK_DIM;
          h.fillRect(o - 2, p - 2, 4, 4);
        } else {
          h.strokeStyle = INK_DIM;
          h.lineWidth = 1;
          h.strokeRect(o - 2, p - 2, 4, 4);
        }
      }
    }
  }
  readouts(t, e) {
    let s = this.g;
    let { state: a } = t;
    let h = (t) => (t === 0 ? "N" : String(t));
    s.textAlign = "center";
    s.textBaseline = "alphabetic";
    s.font = "700 104px ".concat(monoFont.v);
    s.fillStyle = a.cut ? HOT : INK;
    s.fillText(String(Math.round(e)).padStart(5, " "), 960, 830);
    this.mono("rpm", 1128, 820, INK_DIM, "left", 14);
    if ((t.cfg.vtec ?? 0) > 0) {
      this.camFlag(1128, 764);
    }
    s.save();
    s.beginPath();
    s.rect(530, 670, 160, 190);
    s.clip();
    s.textBaseline = "alphabetic";
    let l = 1 - Math.pow(1 - this.gearAnim, 3);
    s.font = "700 150px ".concat(monoFont.v);
    s.textAlign = "center";
    if (l < 1) {
      s.fillStyle = INK_GHOST;
      s.fillText(h(this.gearFrom), 610, 836 - 170 * this.gearDir * l);
    }
    s.fillStyle = a.gear === 0 ? INK_DIM : INK;
    s.fillText(h(a.gear), 610, 836 + 170 * this.gearDir * (1 - l));
    s.restore();
    this.mono("gear", 610, 870, INK_DIM, "center", 12);
    s.textBaseline = "alphabetic";
    s.font = "700 64px ".concat(monoFont.v);
    s.textAlign = "center";
    s.fillStyle = INK;
    s.fillText(String(Math.round(3.6 * a.speed)), 1290, 820);
    this.mono("km/h", 1290, 870, INK_DIM, "center", 12);
  }
  camFlag(t, e) {
    let i = this.g;
    let s = this.camS > 0.5;
    let a = this.camFlash;
    let h = 1 + 0.25 * a * a;
    i.save();
    i.translate(t + 39, e + 15);
    i.scale(h, h);
    if (s) {
      if (a > 0.02) {
        i.globalCompositeOperation = "lighter";
        i.globalAlpha = 0.8 * a;
        i.drawImage(glowSprite(), -130, -130, 260, 260);
        i.globalAlpha = 1;
        i.globalCompositeOperation = "source-over";
      }
      i.fillStyle = a > 0.5 ? FLASH : AMBER;
      i.fillRect(-39, -15, 78, 30);
    } else {
      i.strokeStyle = INK_GHOST;
      i.lineWidth = 1.5;
      i.strokeRect(-38.25, -14.25, 76.5, 28.5);
    }
    i.restore();
    this.mono(
      s ? "VTEC" : "vtec",
      t + 39,
      e + 15 + 1,
      s ? "#0b0c0d" : INK_GHOST,
      "center",
      s ? 18 + 4 * a * a : 15,
      700,
    );
  }
  tape(t, e, i, s) {
    let a = this.g;
    let { firing: h, cfg: l } = t;
    let n = l.layout === "rotary" ? 1080 : 720;
    let o = (t) =>
      l.layout === "rotary"
        ? `${Math.floor(t.cyl / 3) + 1}`.concat("abc"[t.cyl % 3])
        : `${t.cyl + 1}`.concat(l.layout === "inline" ? "" : "LR"[t.bank]);
    let r = h.slice().sort((t, e) => t.angle - e.angle);
    let c = r.length;
    let p = Math.min(24, 250 / c);
    let d = new Int8Array(16).fill(-1);
    r.forEach((t, e) => (d[t.cyl] = e));
    this.head("firing", 48, 152, 360, `${500} ms →`);
    for (let [t, i] of this.cutSpans) {
      let s = 408 - ((e - t) / 1e3 / 0.5) * 320;
      let h = i === 1 / 0 ? 408 : 408 - ((e - i) / 1e3 / 0.5) * 320;
      if (!(h < 88)) {
        a.fillStyle = "rgba(255,90,31,0.16)";
        a.fillRect(Math.max(88, s), 178, h - Math.max(88, s), c * p + 8);
      }
    }
    for (let [t, i] of this.camSpans) {
      let s = Math.max(88, 408 - ((e - t) / 1e3 / 0.5) * 320);
      let h = i === 1 / 0 ? 408 : 408 - ((e - i) / 1e3 / 0.5) * 320;
      if (!(h < 88)) {
        a.fillStyle = "rgba(255,178,26,0.07)";
        a.fillRect(s, 178, h - s, c * p + 8);
        a.fillStyle = AMBER;
        a.fillRect(s, 174, h - s, 2);
        if (s > 90) {
          this.mono("vtec", s + 4, 167, AMBER, "left", 11, 600);
        }
      }
    }
    this.camSpans = this.camSpans.filter((t) => t[1] === 1 / 0 || e - t[1] < 500);
    this.cutSpans = this.cutSpans.filter((t) => t[1] === 1 / 0 || e - t[1] < 500);
    for (let t = 0; t < c; t++) {
      let e = 182 + t * p + p / 2;
      this.mono(o(r[t]), 48, e, INK_DIM, "left", Math.min(12, 0.8 * p));
      a.fillStyle = INK_FAINT;
      a.fillRect(88, e, 320, 1);
    }
    let u = Math.min(this.evN, 4096);
    a.globalCompositeOperation = "lighter";
    if (this.tunnelS > 0.05) {
      let t = TUNNEL_SLAPS.map((t, e) => [t, 0.45 * Math.pow(0.7, e)]);
      for (let e = 2; e <= 6; e++) {
        t.push([26.4 * e, 0.3 * Math.pow(0.72, e)]);
      }
      for (let i = 0; i < u; i++) {
        let s = (this.evN - 1 - i) & 4095;
        let h = (e - this.evT[s]) / 1e3;
        if (h > 0.7) {
          break;
        }
        let l = d[this.evC[s]];
        if (l < 0) {
          continue;
        }
        let n = 182 + l * p + 0.3 * p;
        for (let [e, i] of t) {
          let t = h - e / 1e3;
          if (!(t < 0 || t > 0.5)) {
            a.fillStyle = "rgba(255,140,40,".concat((i * this.tunnelS).toFixed(3), ")");
            a.fillRect(408 - (t / 0.5) * 320 - 0.5, n, 1.5, 0.4 * p);
          }
        }
      }
    }
    for (let t = 0; t < u; t++) {
      let i = (this.evN - 1 - t) & 4095;
      let s = (e - this.evT[i]) / 1e3;
      if (s > 0.5) {
        break;
      }
      let h = d[this.evC[i]];
      if (h < 0) {
        continue;
      }
      let l = 408 - (s / 0.5) * 320;
      let n = 182 + h * p + 0.12 * p;
      if (this.evM[i]) {
        a.fillStyle = INK_DIM;
        a.fillRect(l - 1, n, 2.5, 0.14 * p);
        a.fillRect(l - 1, n + 0.62 * p, 2.5, 0.14 * p);
        continue;
      }
      a.fillStyle = s < 0.05 ? AMBER : s < 0.15 ? HOT : DEEP_RED;
      a.fillRect(l - 1, n, 2.5, 0.76 * p);
    }
    a.globalCompositeOperation = "source-over";
    let f = 182 + c * p + 14;
    this.mono("pop", 48, f, INK_DIM, "left", 12);
    a.fillStyle = INK_FAINT;
    a.fillRect(88, f, 320, 1);
    this.popT = this.popT.filter((t) => e - t < 500);
    for (let t of this.popT) {
      let i = 408 - ((e - t) / 1e3 / 0.5) * 320;
      a.fillStyle = AMBER;
      a.fillRect(i - 3, f - 6, 6, 12);
    }
    let m = r.map((t, e) => (e + 1 < c ? r[e + 1].angle : r[0].angle + n) - t.angle);
    let g = f + 30;
    this.mono(
      "order  ".concat(r.map((t) => (l.layout === "rotary" ? o(t) : t.cyl + 1)).join("-")),
      48,
      g,
      INK,
      "left",
      13,
      500,
      360,
    );
    this.mono(
      "gaps   ".concat(m.map((t) => t.toFixed(0)).join(" "), "\xb0"),
      48,
      g + 20,
      INK,
      "left",
      13,
      500,
      360,
    );
    let v = g + 70;
    this.head("crank", 48, v - 24, 360, `${fmt(i, 1)}°`);
    let b = (t) => 48 + (t / n) * 360;
    for (let t = 0; t <= n; t += 30) {
      a.fillStyle = t % 180 == 0 ? INK_DIM : INK_FAINT;
      a.fillRect(b(t), v + 6, 1, t % 180 == 0 ? 12 : 6);
      if (t % 180 == 0) {
        this.mono(String(t), b(t), v + 30, INK_GHOST, "center", 11);
      }
    }
    for (let e of r) {
      let i = t.flash[e.cyl] ?? 0;
      a.fillStyle = i > 0.1 ? HOT : INK_DIM;
      a.beginPath();
      a.moveTo(b(e.angle), v + 6);
      a.lineTo(b(e.angle) - 4, v - 2);
      a.lineTo(b(e.angle) + 4, v - 2);
      a.fill();
    }
    let y = Math.min(n, s);
    if (y > 10) {
      a.fillStyle = "rgba(230,227,218,0.18)";
      let t = i - y;
      if (t >= 0) {
        a.fillRect(b(t), v + 2, b(i) - b(t), 3);
      } else {
        a.fillRect(b(0), v + 2, b(i) - b(0), 3);
        a.fillRect(b(n + t), v + 2, b(n) - b(n + t), 3);
      }
    }
    a.fillStyle = INK;
    a.fillRect(b(i) - 1, v - 4, 2, 14);
    this.leftY = Math.max(560, v + 80);
  }
  live(t, e) {
    let { state: i, ctl: s, foot: a } = t;
    let h = this.leftY;
    this.head("state", 48, h - 24, 360, "worklet → main");
    let l = [
      ["throttle", `${fmt(s.throttle, 2)}  foot `.concat(fmt(a, 2)), s.throttle > 0.95],
      ["brake", fmt(s.brake, 2), s.brake > 0.05],
      ["clutch", fmt(i.clutch, 3), i.clutch < 0.97 && i.clutch > 0.03],
      ["load", fmt(i.load, 3)],
      [
        "slip",
        `${signed((60 * i.slip) / (2 * Math.PI))} rpm`,
        Math.abs(i.slip) > 5 && i.clutch > 0.02,
      ],
      ["shaft", `${signed(i.shaftT)} Nm`],
      ["twist", `${signed(i.twist, 4)} rad`],
      ["boost", `${signed(i.boost, 2)} bar  spool `.concat(fmt(100 * i.turbo), "%"), i.bov > 0.05],
      ["dθ/frame", `${fmt(e)}°`],
      ["running", i.running ? "1" : "0"],
      ["ign cut", i.cut ? "LIMITER" : i.tc ? "TC" : "0", i.cut || i.tc],
      ["wheelspin", i.wheelspin ? "1" : "0", i.wheelspin],
      ["valve", i.valveOpen ? "open" : "shut"],
      ["cam", i.hiCam ? "HIGH" : "low", i.hiCam],
      ["pops", String(this.popN)],
    ];
    if (t.state.ers > 0.01) {
      l.push(["mgu-k", fmt(i.ers, 2), true]);
    }
    l.forEach((t, e) => {
      let [i, s, a] = t;
      let l = h + 18 * e;
      this.mono(i, 48, l, INK_DIM, "left", 12);
      this.mono(s, 158, l, a ? HOT : INK, "left", 13, 500);
    });
  }
  spectrum(t) {
    let e = this.g;
    let { state: i, cfg: s } = t;
    this.head("fft", 1512, 152, 360, "0 – 2 kHz  log");
    let a = t.spectrum;
    let h = a ? Math.min(a.length, Math.floor(2e3 / t.spectrumHz)) : 0;
    let l = (t) => 1512 + (Math.log(Math.max(20, t) / 20) / Math.log(100)) * 360;
    if (a) {
      let i = Math.floor(120) + 1;
      if (!(this.specHold && this.specHold.length === i)) {
        this.specHold = new Float32Array(i);
      }
      let s = this.specHold;
      let l = (60 / 3.9) * (255 / 70) * this.dtLast;
      e.beginPath();
      e.moveTo(1512, 322);
      for (let i = 0, r = 0; i <= 360; i += 3, r++) {
        let c = Math.min(h - 1, Math.round((20 * Math.pow(100, i / 360)) / t.spectrumHz));
        let p = Math.max(a[c] ?? 0, a[c + 1] ?? 0);
        s[r] = this.tunnelS > 0.05 ? Math.max(p, s[r] - l) : p;
        e.lineTo(1512 + i, 322 - (p / 255) * 150);
      }
      e.lineTo(1872, 322);
      e.closePath();
      e.fillStyle = "rgba(230,227,218,0.08)";
      e.fill();
      e.strokeStyle = INK;
      e.lineWidth = 1.3;
      e.stroke();
      if (this.tunnelS > 0.05) {
        e.beginPath();
        for (let t = 0, i = 0; t <= 360; t += 3, i++) {
          let a = 322 - (s[i] / 255) * 150;
          if (i === 0) {
            e.moveTo(1512 + t, a);
          } else {
            e.lineTo(1512 + t, a);
          }
        }
        e.strokeStyle = "rgba(255,140,40,".concat((0.9 * this.tunnelS).toFixed(3), ")");
        e.lineWidth = 1.5;
        e.stroke();
        this.mono(
          "tail",
          1518,
          184,
          "rgba(255,140,40,".concat(this.tunnelS.toFixed(3), ")"),
          "left",
          12,
          600,
        );
      }
    }
    for (let t of [50, 100, 200, 500, 1e3, 2e3]) {
      e.fillStyle = INK_FAINT;
      e.fillRect(l(t), 172, 1, 150);
      this.mono(t >= 1e3 ? `${t / 1e3}k` : String(t), l(t), 334, INK_GHOST, "center", 11);
    }
    let r = (i.rpm / 60) * (s.cylinders / 2);
    if (r > 5) {
      for (let t = 1; t <= 3; t++) {
        let i = l(r * t);
        if (i > 1872) {
          break;
        }
        e.fillStyle = t === 1 ? HOT : "rgba(255,90,31,0.4)";
        e.fillRect(i - 0.5, 172, t === 1 ? 2 : 1, 150);
      }
      this.mono("f₀ ".concat(fmt(r), " Hz"), 1872, 184, HOT, "right", 12, 600);
    }
  }
  gearChart(t) {
    let i = this.g;
    let { cfg: s, state: a } = t;
    let h = (60 * s.finalDrive) / (2 * Math.PI * s.wheelRadius);
    let l = s.gears[s.gears.length - 1] ?? 1;
    let o = Math.max(10, (s.redline / (l * h)) * 1.05);
    this.head(
      "rpm \xd7 speed",
      1512,
      376,
      360,
      `${gearbox(s).label}, `.concat(s.gears.length, " gears"),
    );
    let r = (t) => 1512 + (t / o) * 360;
    let c = (t) => 600 - (t / (1.1 * s.redline)) * 200;
    i.fillStyle = "rgba(255,90,31,0.25)";
    i.fillRect(1512, c(s.redline), 360, 1);
    i.strokeStyle = INK_GHOST;
    i.lineWidth = 1;
    i.strokeRect(1512.5, 400.5, 360, 200);
    s.gears.forEach((t, e) => {
      let l = a.gear === e + 1;
      let n = s.redline / (t * h);
      i.beginPath();
      i.moveTo(r(0), c(0));
      i.lineTo(r(Math.min(o, n)), c(Math.min(o, n) * t * h));
      i.strokeStyle = l ? INK : INK_GHOST;
      i.lineWidth = l ? 2 : 1;
      i.stroke();
      if (n < o) {
        this.mono(String(e + 1), r(n) + 2, c(s.redline) - 10, l ? INK : INK_GHOST, "center", 11);
      }
    });
    let p = [r(Math.min(o, a.speed)), c(Math.max(0, a.rpm))];
    this.trail.push(p);
    if (this.trail.length > 90) {
      this.trail.shift();
    }
    i.globalCompositeOperation = "lighter";
    for (let t = 1; t < this.trail.length; t++) {
      i.fillStyle = "rgba(255,90,31,".concat((t / this.trail.length) * 0.6, ")");
      i.fillRect(this.trail[t][0] - 1, this.trail[t][1] - 1, 2, 2);
    }
    i.globalCompositeOperation = "source-over";
    i.fillStyle = HOT;
    i.beginPath();
    i.arc(p[0], p[1], 5, 0, 2 * Math.PI);
    i.fill();
    this.mono("km/h →", 1872, 614, INK_GHOST, "right", 11);
    this.mono(String(Math.round(3.6 * o)), 1814, 614, INK_GHOST, "right", 11);
    this.head("pedals", 1512, 636, 360);
    [
      ["thr", Math.max(t.foot, t.ctl.throttle), HOT],
      ["brk", t.ctl.brake, INK],
      ["clu", 1 - a.clutch, INK],
    ].forEach((t, e) => {
      let [s, a] = t;
      let h = 660 + 22 * e;
      this.mono(s, 1512, h, INK_DIM, "left", 12);
      i.fillStyle = INK_FAINT;
      i.fillRect(1552, h - 6, 270, 12);
      i.fillStyle = e === 0 ? HOT : INK;
      i.fillRect(1552, h - 6, 270 * clamp01(a), 12);
      this.mono(fmt(100 * clamp01(a)), 1872, h, INK, "right", 12);
    });
    this.head("model", 1512, 748, 360);
    [
      [
        s.layout === "rotary" ? "rotors" : "cyl",
        s.layout === "rotary"
          ? `${s.cylinders} wankel, 3 faces each`
          : `${s.cylinders} `
              .concat(
                s.layout === "inline"
                  ? "inline"
                  : s.layout === "flat"
                    ? "flat"
                    : "V".concat(s.bankAngle, "\xb0"),
                " ",
              )
              .concat(s.crank),
      ],
      ["redline", `${s.redline}  idle `.concat(s.idleRpm)],
      ["torque", `${s.peakTorque} Nm  I `.concat(s.inertia, " kg\xb7m\xb2")],
      [
        "pipes",
        "hdr "
          .concat(s.headerLength, " col ")
          .concat(s.collectorLength, " tail ")
          .concat(s.tailLength, " m"),
      ],
      ["mass", `${s.mass} kg  fd `.concat(s.finalDrive)],
    ].forEach((t, e) => {
      let [i, s] = t;
      this.mono(i, 1512, 772 + 18 * e, INK_DIM, "left", 12);
      this.mono(s, 1592, 772 + 18 * e, INK, "left", 12, 500, 280);
    });
  }
  scope(t) {
    let s = this.g;
    let a = t.wave;
    s.fillStyle = INK_FAINT;
    s.fillRect(48, 962, 1824, 1);
    this.mono("out", 48, 910, INK_DIM, "left", 12);
    this.mono(
      `${fmt((1536 / t.sampleRate) * 1e3, 1)} ms  ×`.concat(fmt(this.scopeGain, 1), "  triggered"),
      1872,
      910,
      INK_GHOST,
      "right",
      12,
    );
    if (!a) {
      return;
    }
    let h = 0;
    for (let t = 1; t < a.length - 1536; t++) {
      if (a[t - 1] < 0 && a[t] >= 0) {
        h = t;
        break;
      }
    }
    let l = 0;
    for (let t = 0; t < 1536; t++) {
      l = Math.max(l, Math.abs(a[h + t] ?? 0));
    }
    let n = 0.9 / Math.max(0.05, l);
    this.scopeGain += (n - this.scopeGain) * (n < this.scopeGain ? 0.5 : 0.05);
    let o = new Float32Array(768);
    for (let t = 0; t < 1536; t += 2) {
      o[t / 2] = 962 - 46 * Math.max(-1, Math.min(1, (a[h + t] ?? 0) * this.scopeGain));
    }
    if (this.tunnelS > 0.05) {
      this.scopeHist.unshift(o);
      if (this.scopeHist.length > 14) {
        this.scopeHist.pop();
      }
      for (let t = this.scopeHist.length - 1; t >= 1; t--) {
        let e = this.scopeHist[t];
        s.beginPath();
        for (let t = 0; t < e.length; t++) {
          let i = 48 + ((2 * t) / 1536) * 1824;
          if (t === 0) {
            s.moveTo(i, e[t]);
          } else {
            s.lineTo(i, e[t]);
          }
        }
        s.strokeStyle = "rgba(255,140,40,".concat(
          (0.35 * (1 - t / 14) * this.tunnelS).toFixed(3),
          ")",
        );
        s.lineWidth = 1.2;
        s.stroke();
      }
    } else {
      this.scopeHist.length = 0;
    }
    s.beginPath();
    for (let t = 0; t < o.length; t++) {
      let e = 48 + ((2 * t) / 1536) * 1824;
      if (t === 0) {
        s.moveTo(e, o[t]);
      } else {
        s.lineTo(e, o[t]);
      }
    }
    s.strokeStyle = l > 0.97 ? HOT : INK;
    s.lineWidth = 1.4;
    s.stroke();
  }
  corner(t) {
    let e = this.frameT.length;
    let i = this.msgT.length;
    let s = [
      `${e} fps  `.concat(i, " msg/s"),
      `${(t.sampleRate / 1e3).toFixed(1)} kHz  `.concat(t.firing.length, " cyl"),
    ];
    this.mono(s.join("   "), 1872, 92, INK_GHOST, "right", 11);
  }
  drawScene(t, e, i) {
    let s = this.g;
    let { state: a } = t;
    let h = a.scene === "oval";
    let l = this.sceneP;
    l.setAngles(8, 52);
    l.setRock(0);
    l.scale = h ? 1.75 : 3;
    l.ox = 960;
    l.oy = 470;
    let n = h ? -50 : 10;
    l.ox -= l.px(0, n, 0) - 960;
    l.oy -= l.py(0, n, 0) - 470;
    let o = function (t, e, i = 0) {
      return [l.px(t, e, i), l.py(t, e, i)];
    };
    s.save();
    s.beginPath();
    s.arc(960, 470, 336, 0, 2 * Math.PI);
    s.clip();
    s.lineCap = "butt";
    s.lineJoin = "round";
    s.beginPath();
    if (h) {
      for (let t = 0; t <= TRACK_LENGTH + 1; t += 6) {
        let e = trackPoint(t);
        let [i, a] = o(e.x, e.y);
        if (t === 0) {
          s.moveTo(i, a);
        } else {
          s.lineTo(i, a);
        }
      }
      s.closePath();
    } else {
      let [t, e] = o(-400, 0);
      let [i, a] = o(400, 0);
      s.moveTo(t, e);
      s.lineTo(i, a);
    }
    s.strokeStyle = INK_GHOST;
    s.lineWidth = 12 * l.scale + 2;
    s.stroke();
    s.strokeStyle = FACE_MID;
    s.lineWidth = 12 * l.scale;
    s.stroke();
    s.setLineDash([8, 10]);
    s.strokeStyle = INK_DIM;
    s.lineWidth = 1;
    s.stroke();
    s.setLineDash([]);
    if (this.tunnelS > 0.02 && !h) {
      s.strokeStyle = "rgba(255,150,60,".concat((0.8 * this.tunnelS).toFixed(3), ")");
      s.lineWidth = 1.5;
      for (let t of [-7.5, 7.5]) {
        let [e, i] = o(-400, t);
        let [a, h] = o(400, t);
        s.beginPath();
        s.moveTo(e, i);
        s.lineTo(a, h);
        s.stroke();
        for (let e = -400 + (this.tunnelOff % 6); e < 400; e += 6) {
          let [i, a] = o(e, t);
          let [h, l] = o(e, t, 7);
          s.beginPath();
          s.moveTo(i, a);
          s.lineTo(h, l);
          s.stroke();
        }
      }
    }
    for (let t = -150; t <= 150; t += 50) {
      let [e, i] = o(t, 10);
      s.fillStyle = INK_DIM;
      s.fillRect(e - 0.5, i - 4, 1, 8);
      this.mono(`${t > 0 ? "+" : ""}`.concat(t), e, i + 14, INK_GHOST, "center", 11);
    }
    this.ringClock += e;
    if (this.ringClock > 0.035 && a.speed > 0.5) {
      this.ringClock = 0;
      this.rings.push({ x: a.carX, y: a.carY, t: i });
    }
    this.rings = this.rings.filter((t) => i - t.t < 900);
    for (let t of this.rings) {
      let e = (i - t.t) / 1e3;
      let a = 343 * e * l.scale;
      let [h, n] = o(t.x, t.y);
      s.beginPath();
      s.ellipse(h, n, a, a * l.sp, 0, 0, 2 * Math.PI);
      s.strokeStyle = "rgba(255,90,31,".concat(0.5 * (1 - e / 0.9), ")");
      s.lineWidth = 1.2;
      s.stroke();
    }
    let [r, d] = o(0, 20);
    let [u, f] = o(0, 20, 6);
    s.strokeStyle = INK;
    s.lineWidth = 1.5;
    s.beginPath();
    s.moveTo(r, d);
    s.lineTo(u, f);
    s.stroke();
    s.fillStyle = INK;
    s.fillRect(u - 4, f - 4, 8, 8);
    this.mono("mic", u + 10, f, INK, "left", 12);
    let m = a.carH;
    let g = Math.cos(m);
    let v = Math.sin(m);
    drawBox(
      s,
      l,
      [a.carX - (4.6 * g) / 2 + (2 * v) / 2, a.carY - (4.6 * v) / 2 - (2 * g) / 2, 0],
      [4.6 * g, 4.6 * v, 0],
      [-(2 * v), 2 * g, 0],
      [0, 0, 1.3],
      ["#6b7076", "#45494e", "#2b2e32"],
      INK,
      1,
    );
    let [b, x] = o(a.carX, a.carY, 1.3);
    s.strokeStyle = INK_DIM;
    s.lineWidth = 1;
    s.beginPath();
    s.moveTo(b, x);
    s.lineTo(b + 18, x - 26);
    s.lineTo(b + 30, x - 26);
    s.stroke();
    this.mono(`${Math.round(3.6 * a.speed)} km/h`, b + 34, x - 26, INK, "left", 12, 600);
    s.restore();
    let y = -a.carX;
    let M = 20 - a.carY;
    let k = Math.hypot(y, M) || 1;
    let w = 343 / Math.max(50, 343 - (a.speed * (g * y + v * M)) / k);
    this.mono(h ? "oval  lap ".concat(a.lap + 1) : "flyby", 960, 220, INK, "center", 14, 600);
    this.mono(
      `${fmt(k)} m to mic   doppler ×`.concat(fmt(w, 3)),
      960,
      242,
      w > 1.003 ? HOT : INK_DIM,
      "center",
      13,
    );
  }
  mono(t, e, i, s, a, h = 13, l = 400, n) {
    let o = this.g;
    o.fillStyle = s;
    o.font = `${l} `.concat(h, "px ").concat(monoFont.v);
    o.textAlign = a;
    o.textBaseline = "middle";
    if (n) {
      o.fillText(t, e, i, n);
    } else {
      o.fillText(t, e, i);
    }
  }
  constructor(t) {
    this.canvas = t;
    this.bg = null;
    this.engine = new EngineView();
    this.k = 1;
    this.t = 0;
    this.crankAt = 0;
    this.crankT = 0;
    this.rpmAt = 0;
    this.lastCrank = 0;
    this.needle = 0;
    this.needlePrev = 0;
    this.peak = 0;
    this.peakT = 0;
    this.body = { rock: 0, rockV: 0, nod: 0, nodV: 0, x: 0, y: 0, vx: 0, vy: 0 };
    this.rockTarget = 0;
    this.alpha = 0;
    this.lastRpm = 0;
    this.lastMsg = 0;
    this.cutFlips = 0;
    this.cam = { x: 0, y: 0, vx: 0, vy: 0 };
    this.stage = null;
    this.heat = 0;
    this.wash = 0;
    this.lastGear = 0;
    this.gearAnim = 1;
    this.gearFrom = 0;
    this.gearDir = 1;
    this.evT = new Float64Array(4096);
    this.evC = new Int8Array(4096);
    this.evM = new Uint8Array(4096);
    this.evN = 0;
    this.popT = [];
    this.popN = 0;
    this.cutSpans = [];
    this.wasCut = false;
    this.camSpans = [];
    this.wasHi = false;
    this.camS = 0;
    this.camFlash = 0;
    this.match = [0, 0];
    this.msgT = [];
    this.frameT = [];
    this.trail = [];
    this.rings = [];
    this.ringClock = 0;
    this.scene = "none";
    this.sceneP = new Projection(10, 40);
    this.fitKey = "";
    this.leftY = 600;
    this.tunnelS = 0;
    this.tunnelOff = 0;
    this.specHold = null;
    this.scopeHist = [];
    this.dtLast = 1 / 60;
    this.scopeGain = 1;
    this.imb = [0, 0];
    this.free = [0, 0];
    this.g = t.getContext("2d");
    this.stage = t.parentElement;
    let e = getComputedStyle(t).getPropertyValue("--font-mono").trim();
    if (e) {
      monoFont.v = e;
    }
    this.resize();
  }
}
export { Dash };
