// Ported with permission from keir.is/revving by @probabletrain (https://x.com/probabletrain).
// The phone dashboard: shift lights, tachometer, readouts and a flat drawing of the engine.
import { firingOrder } from "./cars.js";

const BG = "#0a0b0c";
const PANEL = "#1b1d20";
const EDGE = "#2a2d31";
const INK = "#e6e3da";
const DIM = "rgba(230,227,218,0.58)";
const GHOST = "rgba(230,227,218,0.24)";
const AMBER = "#ffb21a";
const HOT = "#ff5a1f";
const BLUE = "#6ab0f0";
const GREEN = "#5ad06a";
const DEG = Math.PI / 180;
const TAU = 2 * Math.PI;

class PhoneDash {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d");
    this.font = getComputedStyle(canvas).fontFamily;
    this.t = 0;
    this.needleRpm = 0;
    this.flame = 0;
  }
  resize() {
    const box = this.canvas.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    this.w = Math.round(box.width);
    this.h = Math.round(box.height);
    const w = Math.round(this.w * dpr);
    const h = Math.round(this.h * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
  draw(frame) {
    this.resize();
    const { g, w, h } = this;
    const { car, state, ctl, dt } = frame;
    if (this.car !== car) {
      this.car = car;
      this.firing = firingOrder(car);
    }
    this.t += dt;
    this.needleRpm += (state.rpm - this.needleRpm) * Math.min(1, dt / 0.04);
    if (state.pops > 0) {
      this.flame = Math.min(1, Math.max(this.flame, 0.6 + 0.8 * state.popSize));
    }
    this.flame = Math.max(0, this.flame - dt / 0.16);

    g.fillStyle = BG;
    g.fillRect(0, 0, w, h);
    const shake = state.running
      ? (state.rpm / car.redline) * (0.4 + state.load) * 1.4 +
        (state.cut ? 3 : 0) +
        (ctl.launch > 0 ? 1.5 : 0)
      : 0;
    g.save();
    g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    const r = Math.min(0.34 * w, 0.22 * h);
    const readoutsY = 50 + 2 * r + 8;
    this.drawTach(frame, w / 2, 50 + r, r);
    this.drawReadouts(frame, w / 2, readoutsY, r);
    if (h - (readoutsY + 0.72 * r) >= 150) this.drawEngine(frame, w / 2, h - 68);
    g.restore();
    if (state.cut) {
      g.fillStyle = "rgba(255,90,31,0.07)";
      g.fillRect(0, 0, w, h);
    }
  }
  drawTach({ car, state, ctl, denyFlash }, x, y, r) {
    const { g } = this;
    const max = 1000 * Math.ceil((car.redline + 800) / 1000);
    const from = 0.75 * Math.PI;
    const to = 2.25 * Math.PI;
    const angle = (rpm) => from + (to - from) * Math.min(1, rpm / max);
    const band = 0.12 * r;
    const arc = (style, a, b, radius = r) => {
      g.strokeStyle = style;
      g.beginPath();
      g.arc(x, y, radius, a, b);
      g.stroke();
    };
    const spoke = (a, inner, outer) => {
      g.beginPath();
      g.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
      g.lineTo(x + Math.cos(a) * outer, y + Math.sin(a) * outer);
      g.stroke();
    };

    g.lineWidth = band;
    g.lineCap = "butt";
    arc(GHOST, from, to);
    arc(HOT, angle(car.redline), to);
    const sweep = g.createLinearGradient(x - r, y, x + r, y);
    sweep.addColorStop(0, "rgba(255,178,26,0.15)");
    sweep.addColorStop(1, "rgba(255,90,31,0.7)");
    arc(sweep, from, angle(this.needleRpm));

    g.lineWidth = 2;
    g.strokeStyle = DIM;
    for (let rpm = 0; rpm <= max; rpm += max > 12000 ? 2000 : 1000) {
      const a = angle(rpm);
      spoke(a, r - 2 * band, r - 1.1 * band);
      const label = r - 3.3 * band;
      this.text(rpm / 1000, x + Math.cos(a) * label, y + Math.sin(a) * label, DIM, 0.12 * r);
    }
    const needle = angle(this.needleRpm);
    g.strokeStyle = state.cut ? HOT : AMBER;
    g.lineWidth = 4;
    g.lineCap = "round";
    spoke(needle, -0.12 * r, r - 2.4 * band);
    g.lineCap = "butt";
    this.disc(x, y, 0.08 * r, PANEL);

    const box = 0.42 * r;
    g.fillStyle = BG;
    g.fillRect(x - box / 2, y - 0.62 * r, box, box);
    g.strokeStyle = EDGE;
    g.lineWidth = 1;
    g.strokeRect(x - box / 2, y - 0.62 * r, box, box);
    this.text(
      state.gear || "N",
      x,
      y - 0.62 * r + box / 2 + 1,
      state.gear ? INK : DIM,
      0.7 * box,
      600,
    );
    this.text(Math.round(state.rpm), x, y + 0.5 * r, INK, 0.26 * r, 600);
    this.text("rpm", x, y + 0.7 * r, DIM, 0.11 * r);

    const lit = Math.floor(
      10 * Math.max(0, Math.min(1, (this.needleRpm - 0.7 * car.redline) / (0.3 * car.redline))) +
        1e-6,
    );
    const shiftNow =
      state.rpm > 0.97 * car.redline && ctl.gear > 0 && Math.floor(14 * this.t) % 2 === 0;
    const gap = Math.min(26, 0.22 * r);
    const lightsY = y - r - 24;
    for (let i = 0; i < 10; i++) {
      const on = shiftNow || i < lit;
      const color = shiftNow ? BLUE : i < 4 ? GREEN : i < 7 ? AMBER : HOT;
      const lightX = x + (i - 4.5) * gap;
      this.disc(lightX, lightsY, 0.3 * gap, on ? color : PANEL);
      if (on) {
        g.globalAlpha = 0.25;
        this.disc(lightX, lightsY, 0.54 * gap, color);
        g.globalAlpha = 1;
      }
    }
    if (shiftNow) this.label("shift", x, lightsY - 16, BLUE);

    if (denyFlash > 0) {
      const on = (0.5 - denyFlash) % 0.25 < 0.12;
      if (on) {
        g.lineWidth = band;
        arc(HOT, from, to);
      }
      this.label("no downshift", x, y + 0.86 * r, on ? HOT : DIM);
    } else if (ctl.launch > 0) {
      const a = angle(ctl.launch);
      g.lineWidth = 4;
      arc(BLUE, a - 0.06, a + 0.06, r + 0.9 * band);
      this.label("launch", x, y + 0.86 * r, Math.floor(6 * this.t) % 2 ? BLUE : INK);
    } else if (state.cut) {
      this.label("limiter", x, y + 0.86 * r, HOT);
    }
  }
  drawReadouts({ state, ctl }, x, y, r) {
    const { g } = this;
    this.text(Math.round(3.6 * state.speed), x, y + 0.2 * r, INK, 0.34 * r, 600);
    this.text("km/h", x, y + 0.44 * r, DIM, 0.11 * r);
    this.text("keir.is/revving \xb7 @probabletrain", x, y + 0.94 * r, DIM, Math.max(13, 0.1 * r));

    const flags = [];
    if (ctl.starter) flags.push(["CRANKING", AMBER]);
    else if (!state.running && state.rpm < 100) flags.push(["STALLED", HOT]);
    if (state.hiCam) flags.push(["VTEC", AMBER]);
    if (state.wheelspin) flags.push(["WHEELSPIN", HOT]);
    else if (state.tc) flags.push(["TC", Math.floor(12 * this.t) % 2 ? AMBER : DIM]);
    if (state.boost > 0.3) flags.push([`${state.boost.toFixed(1)} BAR`, AMBER]);
    if (state.bov > 0.1) flags.push(["PSSSH", INK]);
    const size = 0.11 * r;
    g.font = `600 ${Math.round(size)}px ${this.font}`;
    const widths = flags.map(([text]) => g.measureText(text).width);
    let left = x - (widths.reduce((a, b) => a + b, 0) + (flags.length - 1) * size * 1.4) / 2;
    flags.forEach(([text, color], i) => {
      this.text(text, left + widths[i] / 2, y + 0.66 * r, color, size, 600);
      left += widths[i] + 1.4 * size;
    });
  }
  drawEngine({ car, state, flash }, x, y) {
    const { g } = this;
    const inline = car.layout === "inline";
    const banks = inline
      ? [0]
      : car.layout === "flat"
        ? [-90, 90]
        : [-car.bankAngle / 2, car.bankAngle / 2];
    const spacing = inline ? 34 : 4;
    const width = inline ? (car.cylinders - 1) * 34 * 0.62 + 24.12 : 0;
    g.save();
    g.translate(x, y);
    g.scale(0.62 * Math.min(1, (this.w - 24) / width), 0.62);
    if (inline) {
      const half = ((car.cylinders - 1) / 2) * spacing + 0.45 * spacing;
      this.line(-half, 0, half, 0, EDGE, 9, "round");
    } else {
      this.disc(0, 0, 30, PANEL);
      g.strokeStyle = GHOST;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, 30, 0, TAU);
      g.stroke();
    }
    banks.forEach((tilt, bank) => {
      const up = { x: Math.sin(tilt * DEG), y: -Math.cos(tilt * DEG) };
      const along = { x: Math.cos(tilt * DEG), y: Math.sin(tilt * DEG) };
      const cylinders = this.firing
        .filter((c) => c.bank === bank)
        .sort((a, b) => a.cyl - b.cyl);
      cylinders.forEach((cyl, i) => {
        const front = inline || i === cylinders.length - 1;
        const offset = (i - (cylinders.length - 1) / 2) * spacing;
        const base = { x: along.x * offset, y: along.y * offset };
        const phase = (((state.crank - cyl.angle) % 720) + 720) % 720;
        const cos = Math.cos(phase * DEG);
        const sin = Math.sin(phase * DEG);
        const piston = 22 * cos + Math.sqrt(110 * 110 - 22 * 22 * sin * sin);
        const fire = flash[cyl.cyl];

        g.save();
        g.translate(base.x, base.y);
        g.rotate(tilt * DEG);
        g.globalAlpha = front ? 1 : 0.55;
        g.fillStyle = PANEL;
        g.fillRect(-17, -150, 34, 92);
        g.fillStyle = BG;
        g.fillRect(-13, -146, 26, 86);
        if (fire > 0) {
          const glow = g.createLinearGradient(0, -146, 0, -piston);
          glow.addColorStop(0, `rgba(255,200,90,${0.9 * fire})`);
          glow.addColorStop(1, `rgba(255,90,30,${0.5 * fire})`);
          g.fillStyle = glow;
          g.fillRect(-13, -146, 26, 146 - piston);
        }
        const exhaustOpen = phase >= 135 && phase < 375;
        const intakeOpen = phase >= 345 && phase < 585;
        const side = !inline && bank === 0 ? -1 : 1;
        g.fillStyle = exhaustOpen ? HOT : EDGE;
        g.fillRect(7 * side - 4, exhaustOpen ? -150 : -154, 8, 5);
        g.fillStyle = intakeOpen ? BLUE : EDGE;
        g.fillRect(-7 * side - 4, intakeOpen ? -150 : -154, 8, 5);
        g.fillStyle = fire > 0.3 ? DIM : "#3a3d42";
        g.fillRect(-12, -piston, 24, 14);
        g.restore();

        const pin = inline
          ? { x: base.x, y: -22 * cos }
          : { x: 22 * (up.x * cos + along.x * sin), y: 22 * (up.y * cos + along.y * sin) };
        const wrist = { x: base.x + up.x * (piston - 7), y: base.y + up.y * (piston - 7) };
        if (inline) this.line(base.x, base.y, pin.x, pin.y, EDGE, 8, "round");
        else g.globalAlpha = front ? 0.9 : 0.5;
        this.line(pin.x, pin.y, wrist.x, wrist.y, GHOST, 5);
        this.disc(pin.x, pin.y, 4, DIM);
        g.globalAlpha = 1;
      });
    });
    if (!inline) this.disc(0, 0, 6, DIM);
    g.restore();

    if (this.flame > 0.05) {
      const flameX = x + (inline ? 37.2 : 0);
      const size = 10 + 26 * this.flame;
      const glow = g.createRadialGradient(flameX, y + 36, 2, flameX, y + 36, size);
      glow.addColorStop(0, `rgba(255,220,120,${0.9 * this.flame})`);
      glow.addColorStop(0.5, `rgba(255,120,40,${0.6 * this.flame})`);
      glow.addColorStop(1, "rgba(255,80,20,0)");
      this.disc(flameX, y + 36, size, glow);
    }
    const n = car.cylinders;
    const name =
      car.layout === "rotary"
        ? `${n}-rotor wankel`
        : `${car.layout === "v" ? `v${n} \xb7 ${car.bankAngle}\xb0` : `${car.layout} ${n}`} \xb7 ${car.crank} crank`;
    this.label(name, x, y + 52, DIM);
  }
  disc(x, y, r, style) {
    const { g } = this;
    g.fillStyle = style;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }
  line(x1, y1, x2, y2, style, width, cap = "butt") {
    const { g } = this;
    g.strokeStyle = style;
    g.lineWidth = width;
    g.lineCap = cap;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  }
  label(text, x, y, color) {
    this.text(text.toUpperCase(), x, y, color, 11, 600);
  }
  text(text, x, y, color, size, weight = 400) {
    const { g } = this;
    g.fillStyle = color;
    g.font = `${weight} ${Math.round(size)}px ${this.font}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, x, y);
  }
}

export { PhoneDash };
