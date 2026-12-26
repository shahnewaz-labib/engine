// Ported with permission from keir.is/revving by @probabletrain (https://x.com/probabletrain).
// One call to EngineSynth.process() renders a block: engine, driveline, pipes, induction, room.
function mapRpm(l, i, e) {
  if (l <= 0) {
    return 0;
  }
  if (l < i.idleRpm) {
    return (l * e.idleRpm) / i.idleRpm;
  }
  let t = (l - i.idleRpm) / Math.max(1, i.redline - i.idleRpm);
  return e.idleRpm + t * (e.redline - e.idleRpm);
}
const DEG = Math.PI / 180;
const SPEED_OF_SOUND = 343;
const STRAIGHT = 200;
const TURN_RADIUS = 60;
const TRACK_LENGTH = 2 * STRAIGHT + 2 * Math.PI * TURN_RADIUS;
function trackPoint(l) {
  let i = STRAIGHT;
  let e = TURN_RADIUS;
  let t = i / 2;
  let n = Math.PI * e;
  let r = l % TRACK_LENGTH;
  if (r < 0) {
    r += TRACK_LENGTH;
  }
  if (r < i) {
    return { x: -t + r, y: 0, h: 0 };
  }
  r -= i;
  if (r < n) {
    let h = r / e;
    return { x: t + e * Math.sin(h), y: -e + e * Math.cos(h), h: -h };
  }
  r -= n;
  if (r < i) {
    return { x: t - r, y: -2 * e, h: Math.PI };
  }
  r -= i;
  let o = r / e;
  return { x: -t - e * Math.sin(o), y: -e - e * Math.cos(o), h: Math.PI - o };
}
const EVO = 135;
const EVO_ROTARY = 112;
const EXHAUST_CLOSE = 375;
const INTAKE_OPEN = 345;
const INTAKE_CLOSE = 600;
const PLENUM_DECAY = 1.8;
const PLENUM_FILL = 1;
const MISFIRE_BELOW = 0.3;
const PLENUM_FILL_ROTARY = 0.25;
const PLENUM_KEEP_ROTARY = 0.9;
const ROTARY_MISS_BELOW = 0.3;
const ROTARY_FIRE_ABOVE = 0.62;
const MIN_BURN_RPM = 250;
const CLUTCH_CAPACITY = 1.7;
const OUT_GAIN = 3.5;
const CRACK_GAIN = 3;
const CRACK_DECAY = 5e-4;
const POP_TO_PIPE = 0.25;
const POP_GAIN = 2.4;
const DUCK_DEPTH = 0.55;
const BALANCE_RANGE = (Math.pow(10, 8 / 20) - 1) / (Math.pow(10, 8 / 20) + 1);
function clamp(l, i, e) {
  return l < i ? i : l > e ? e : l;
}
function intakeLift(l, i, e) {
  if (l < i || l >= e) {
    return 0;
  }
  let t = Math.sin((Math.PI * (l - i)) / (e - i));
  return t * t;
}
function exhaustLift(l, i = 14, e = EVO) {
  if (l < e || l >= EXHAUST_CLOSE) {
    return 0;
  }
  let t = (l - e) / i;
  if (t < 1) {
    return t * t * (3 - 2 * t);
  }
  let n = (EXHAUST_CLOSE - l) / 70;
  return n < 1 ? n * n * (3 - 2 * n) : 1;
}
function expansion(l) {
  return Math.pow(1 + 4.5 * (1 - Math.cos(l * DEG)), -1.3);
}
const TORQUE_NORM = (() => {
  let l = 0;
  for (let i = 0; i < 180; i++) {
    l += expansion(i + 0.5) * Math.sin((i + 0.5) * DEG);
  }
  return l / 720;
})();
class Pipe {
  constructor() {
    this.buf = new Float32Array(8192);
    this.w = 0;
    this.len = 100;
    this.delay = 100;
    this.fb = -0.5;
    this.lp = 0;
    this.lpCoef = 0.5;
  }
  set(i, e, t) {
    this.len = clamp(i, 2, 8e3);
    this.delay = this.len;
    this.fb = e;
    this.lpCoef = t;
  }
  stretch(i) {
    this.delay = clamp(this.len * i, 2, 8e3);
  }
  process(i) {
    let e = this.w - this.delay;
    let t = Math.floor(e);
    let n = e - t;
    let r = this.buf[(t + 8192) & 8191];
    let o = this.buf[(t + 8193) & 8191];
    let h = r + (o - r) * n;
    this.lp += this.lpCoef * (h - this.lp);
    this.buf[this.w] = i + this.fb * this.lp;
    this.w = (this.w + 1) & 8191;
    return h;
  }
}
class Noise {
  constructor() {
    this.s = 2654435769;
  }
  next() {
    let i = this.s;
    i ^= i << 13;
    i ^= i >>> 17;
    i ^= i << 5;
    this.s = i >>> 0;
    return (this.s / 4294967296) * 2 - 1;
  }
}
class Biquad {
  constructor() {
    this.b0 = 1;
    this.b1 = 0;
    this.b2 = 0;
    this.a1 = 0;
    this.a2 = 0;
    this.z1 = 0;
    this.z2 = 0;
  }
  setLowpass(i, e, t) {
    let n = (2 * Math.PI * e) / i;
    let r = Math.cos(n);
    let o = Math.sin(n) / (2 * t);
    let h = 1 + o;
    this.b0 = (1 - r) / 2 / h;
    this.b1 = (1 - r) / h;
    this.b2 = this.b0;
    this.a1 = (-2 * r) / h;
    this.a2 = (1 - o) / h;
  }
  setPeak(i, e, t, n) {
    let r = Math.pow(10, n / 40);
    let o = (2 * Math.PI * e) / i;
    let h = Math.cos(o);
    let f = Math.sin(o) / (2 * t);
    let k = 1 + f / r;
    this.b0 = (1 + f * r) / k;
    this.b1 = (-2 * h) / k;
    this.b2 = (1 - f * r) / k;
    this.a1 = (-2 * h) / k;
    this.a2 = (1 - f / r) / k;
  }
  setBandpass(i, e, t) {
    let n = (2 * Math.PI * e) / i;
    let r = Math.cos(n);
    let o = Math.sin(n) / (2 * t);
    let h = 1 + o;
    this.b0 = o / h;
    this.b1 = 0;
    this.b2 = -o / h;
    this.a1 = (-2 * r) / h;
    this.a2 = (1 - o) / h;
  }
  process(i) {
    let e = this.b0 * i + this.z1;
    this.z1 = this.b1 * i - this.a1 * e + this.z2;
    this.z2 = this.b2 * i - this.a2 * e;
    return e;
  }
}
const MAX_CRACKS = 8;
class Bang {
  constructor() {
    this.active = false;
    this.bank = 0;
    this.t = 0;
    this.n = 0;
    this.end = 0;
    this.at = new Int32Array(MAX_CRACKS);
    this.amp = new Float64Array(MAX_CRACKS);
    this.hold = new Float64Array(MAX_CRACKS);
    this.kFall = new Float64Array(MAX_CRACKS);
    this.env = new Float64Array(MAX_CRACKS);
    this.tear = new Float64Array(MAX_CRACKS);
    this.kHi = new Float64Array(MAX_CRACKS);
    this.kLo = new Float64Array(MAX_CRACKS);
    this.hi = new Float64Array(MAX_CRACKS);
    this.hi2 = new Float64Array(MAX_CRACKS);
    this.lo = new Float64Array(MAX_CRACKS);
    this.out = new Float64Array(MAX_CRACKS);
    this.heave = new Float64Array(MAX_CRACKS);
    this.kT = new Float64Array(MAX_CRACKS);
    this.rng = new Noise();
  }
  start(i, e, t, n, r, o) {
    this.active = true;
    this.t = 0;
    let h = t / (t + 2);
    let f = clamp(Math.round(n.popSub * (0.3 + 0.6 * e + 0.6 * r())), 1, MAX_CRACKS);
    this.n = f;
    let k = n.popSpread * 0.001 * i;
    let I = Math.max(0.2, n.popPitch);
    let D = r();
    let _ = (v) => 1 - Math.exp((-2 * Math.PI * Math.min(v, i * 0.4)) / i);
    let u = o;
    for (let v = 0; v < f; v++) {
      let c = v === 0 ? 1 : 0.3 + 0.6 * r();
      let B = h * c;
      let V = clamp(e * c * (0.7 + 0.6 * r()), 0.03, 1);
      this.at[v] = u;
      u += Math.round(k * (0.35 + 1.3 * r()));
      this.amp[v] = B;
      this.hold[v] = ((0.0012 + 0.009 * V) * i) / Math.sqrt(I);
      this.kFall[v] = Math.exp(-1 / ((9e-4 + 0.0022 * V) * i));
      this.env[v] = 0;
      this.tear[v] = 2.5 + 5 * B * n.popCrack;
      this.kHi[v] = _((1500 + 3e3 * D * D) * I * Math.max(0.1, n.popBright));
      this.kLo[v] = _((160 + 260 * (1 - V)) * I);
      this.hi[v] = 0;
      this.hi2[v] = 0;
      this.lo[v] = 0;
      this.out[v] = 0;
      this.heave[v] = B * (0.7 + 0.8 * V) * n.popWhump;
      this.kT[v] = I / ((9e-4 + 0.0012 * V) * i);
    }
    this.bank = r() < 0.5 ? 0 : 1;
    this.end = u + Math.round(0.08 * i);
  }
  process() {
    let i = this.t++;
    let e = 0;
    for (let t = 0; t < this.n; t++) {
      let n = i - this.at[t];
      if (n < 0) {
        continue;
      }
      let r = this.rng.next();
      if (n < this.hold[t]) {
        this.env[t] = 1;
      } else {
        this.env[t] *= this.kFall[t];
      }
      this.hi[t] += this.kHi[t] * (r - this.hi[t]);
      this.hi2[t] += this.kHi[t] * (this.hi[t] - this.hi2[t]);
      this.lo[t] += this.kLo[t] * (this.hi2[t] - this.lo[t]);
      let o = this.env[t];
      let h = o > 1e-4 ? Math.tanh((this.hi2[t] - this.lo[t]) * this.tear[t] * o) : 0;
      this.out[t] += this.kHi[t] * (h - this.out[t]);
      let f = (n - 0.8 * this.hold[t]) * this.kT[t];
      let k = n < 24 ? (1 - n / 24) * this.amp[t] : 0;
      let I = f > 0 && f < 20 ? this.heave[t] * 1.6 * Math.sin(f) * Math.exp(-0.32 * f) : 0;
      e += this.amp[t] * 1.4 * this.out[t] + I + 0.6 * k;
    }
    if (i > this.end) {
      this.active = false;
    }
    return e;
  }
}
class PopReport {
  constructor(i) {
    this.fs = i;
    this.pipe = [new Pipe(), new Pipe()];
    this.body = [new Biquad(), new Biquad()];
    this.muf = [0, 0];
    this.ground = new Float32Array(1024);
    this.gi = 0;
    this.outdoors = null;
    this.groundAt = null;
    this.live = 0;
    this.l = 0;
    this.r = 0;
    this.tail = new Float32Array(2);
    this.outdoors = new OutdoorEcho(i);
    this.groundAt = Math.round(0.0029 * i);
  }
  set(i) {
    this.outdoors.set(i.popEchoDist);
    let e = 1 - Math.exp((-2 * Math.PI * 1800) / this.fs);
    for (let t = 0; t < 2; t++) {
      let n = (i.collectorLength + i.tailLength) * (t ? 1.035 : 1);
      this.pipe[t].set((2 * n * this.fs) / SPEED_OF_SOUND, -0.4, e);
      this.body[t].setBandpass(this.fs, (t ? 92 : 98) * i.popPitch, 0.9);
    }
  }
  wake() {
    this.live = Math.round(2.5 * this.fs);
  }
  process(i, e, t, n) {
    if (this.live <= 0) {
      return false;
    }
    this.live--;
    let r = (I, D) => {
      let _ = this.pipe[D].process(I);
      let u = I + 0.3 * _ + 1.5 * t.popWhump * this.body[D].process(I);
      this.muf[D] += (0.85 - 0.72 * n) * (u - this.muf[D]);
      return this.muf[D] * (1 - 0.6 * n);
    };
    let o = r(i, 0);
    let h = t.banks > 1 ? r(e, 1) : o;
    let f = (o + h) * 0.5;
    this.ground[this.gi] = f;
    let k = this.ground[(this.gi - this.groundAt + 1024) & 1023];
    this.gi = (this.gi + 1) & 1023;
    this.l = o * 0.7 + h * 0.3 + k * 0.35;
    this.r = o * 0.3 + h * 0.7 + k * 0.35;
    this.outdoors.process(f, this.tail);
    return true;
  }
}
class ExhaustChain {
  constructor() {
    this.collector = new Pipe();
    this.mufflerTube = new Pipe();
    this.tail = new Pipe();
    this.mufLp = 0;
    this.mufLpCoef = 0.1;
    this.prev = 0;
    this.muffler = 0.5;
    this.air = 0;
    this.airCoef = 0.5;
    this.radLp = 0;
    this.radCoef = 0.02;
    this.tailLen = 100;
    this.chamberGain = 0.5;
  }
  set(i, e, t) {
    let n = (o) => (2 * o * i) / SPEED_OF_SOUND;
    let r = (o) => 1 - Math.exp((-2 * Math.PI * o) / i);
    this.collector.set(n(e.collectorLength * t), -0.45, r(4500));
    this.mufflerTube.set(n(e.chamber * t), 0.6, r(2500));
    this.airCoef = r(5e3);
    this.radCoef = r(150);
    this.tailLen = n(e.tailLength * t);
    this.chamberGain = e.chamberGain;
    this.setMuffler(i, e.muffler);
  }
  stretch(i) {
    this.collector.stretch(i);
    this.mufflerTube.stretch(i);
    this.tail.stretch(i);
  }
  setMuffler(i, e) {
    let t = (n) => 1 - Math.exp((-2 * Math.PI * n) / i);
    this.tail.set(this.tailLen, -0.38, t(5e3 - 2500 * e));
    this.mufLpCoef = t(1e4 - 7500 * e);
    this.muffler = e;
  }
  process(i, e) {
    let t = this.collector.process(i);
    this.mufLp += this.mufLpCoef * (t - this.mufLp);
    let n = this.mufflerTube.process(this.mufLp);
    let r = t + this.chamberGain * n + this.muffler * (0.5 * this.mufLp - t);
    let o = this.tail.process(r);
    let h = o + (1.4 + 2 * e) * (o - this.prev);
    this.prev = o;
    let f = 1.6 + 1.4 * (1 - this.muffler);
    let k = h * f;
    let I = 2.2;
    let D = k > 0 ? I * Math.tanh(k / I) : (I * Math.tanh((k * 0.7) / I)) / 0.7;
    this.air += this.airCoef * (D - this.air);
    this.radLp += this.radCoef * (this.air - this.radLp);
    return (this.air - this.radLp) * (0.55 - 0.22 * this.muffler) * (1 - 0.55 * this.muffler);
  }
}
class Allpass {
  constructor(i, e, t = 8192) {
    this.len = i;
    this.k = e;
    this.buf = null;
    this.w = 0;
    this.buf = new Float32Array(t);
  }
  process(i) {
    let e = (this.w - this.len + this.buf.length) % this.buf.length;
    let t = this.buf[e];
    let n = i - this.k * t;
    this.buf[this.w] = n;
    this.w = (this.w + 1) % this.buf.length;
    return t + this.k * n;
  }
}
class ModDelay {
  constructor(i, e, t, n, r) {
    this.len = i;
    this.depth = e;
    this.rate = t;
    this.fs = r;
    this.buf = new Float32Array(16384);
    this.w = 0;
    this.ph = null;
    this.ph = n;
  }
  write(i) {
    this.buf[this.w] = i;
    this.w = (this.w + 1) & 16383;
  }
  tap(i) {
    let e = this.w - i;
    let t = Math.floor(e);
    let n = e - t;
    let r = this.buf[(t + 16384) & 16383];
    let o = this.buf[(t + 16385) & 16383];
    return r + (o - r) * n;
  }
  read() {
    this.ph += (this.rate / this.fs) * 2 * Math.PI;
    if (this.ph > Math.PI) {
      this.ph -= 2 * Math.PI;
    }
    return this.tap(this.len + this.depth * Math.sin(this.ph));
  }
}
class TunnelReverb {
  constructor(i) {
    this.preLen = null;
    this.pre = null;
    this.in1 = null;
    this.in2 = null;
    this.apA = null;
    this.apB = null;
    this.dA = null;
    this.dB = null;
    this.ap2A = null;
    this.ap2B = null;
    this.d2A = null;
    this.d2B = null;
    this.lpA = 0;
    this.lpB = 0;
    this.lpCoef = null;
    this.decay = 0.78;
    this.flutter = null;
    this.flLp = 0;
    this.flCoef = null;
    this.slap = null;
    this.tapsL = null;
    this.tapsR = null;
    this.out = [0, 0];
    let e = (t) => (t * i) / 1e3;
    this.preLen = Math.round(e(12));
    this.pre = new ModDelay(this.preLen, 0, 0, 0, i);
    this.in1 = new Allpass(Math.round(e(4.77)), 0.5);
    this.in2 = new Allpass(Math.round(e(3.6)), 0.5);
    this.apA = new Allpass(Math.round(e(22.6)), -0.6);
    this.apB = new Allpass(Math.round(e(30.5)), -0.6);
    this.dA = new ModDelay(e(149.6), e(0.6), 0.7, 0, i);
    this.dB = new ModDelay(e(125), e(0.6), 0.9, 2.1, i);
    this.ap2A = new Allpass(Math.round(e(60.5)), 0.5);
    this.ap2B = new Allpass(Math.round(e(89.2)), 0.5);
    this.d2A = new ModDelay(e(106.3), e(0.4), 1.1, 1, i);
    this.d2B = new ModDelay(e(141.7), e(0.4), 0.55, 3.3, i);
    this.lpCoef = 1 - Math.exp((-2 * Math.PI * 4200) / i);
    this.flutter = new ModDelay(e(26.4), e(0.15), 0.3, 0.5, i);
    this.flCoef = 1 - Math.exp((-2 * Math.PI * 1800) / i);
    this.slap = [e(17), e(31), e(44)].map(Math.round);
    this.tapsL = [e(8.9), e(99.8), e(64.2), e(67), e(6.3), e(35.8)].map(Math.round);
    this.tapsR = [e(11.8), e(121.7), e(41.3), e(89.7), e(70.9), e(11.2)].map(Math.round);
  }
  process(i, e) {
    this.pre.write(i);
    let t = this.pre.tap(this.preLen);
    let n = this.flutter.read();
    this.flLp += this.flCoef * (n - this.flLp);
    this.flutter.write(t * 0.6 + this.flLp * 0.62);
    let r = 0;
    let o = 0;
    for (let B = 0; B < 3; B++) {
      let V = this.pre.tap(this.slap[B]);
      r += V * (B === 1 ? 0.3 : 0.45);
      o += V * (B === 1 ? 0.45 : 0.3);
    }
    let h = this.in2.process(this.in1.process(t + this.flLp * 0.5));
    let f = h + this.d2B.read() * this.decay;
    let k = h + this.d2A.read() * this.decay;
    let I = this.apA.process(f);
    this.dA.write(I);
    this.lpA += this.lpCoef * (this.dA.read() - this.lpA);
    let D = this.ap2A.process(this.lpA * this.decay);
    this.d2A.write(D);
    let _ = this.apB.process(k);
    this.dB.write(_);
    this.lpB += this.lpCoef * (this.dB.read() - this.lpB);
    let u = this.ap2B.process(this.lpB * this.decay);
    this.d2B.write(u);
    let v =
      this.dA.tap(this.tapsL[0]) +
      this.dA.tap(this.tapsL[1]) -
      this.d2A.tap(this.tapsL[2]) +
      this.dB.tap(this.tapsL[3]) -
      this.d2B.tap(this.tapsL[4]) -
      this.d2B.tap(this.tapsL[5]);
    let c =
      this.dB.tap(this.tapsR[0]) +
      this.dB.tap(this.tapsR[1]) -
      this.d2B.tap(this.tapsR[2]) +
      this.dA.tap(this.tapsR[3]) -
      this.d2A.tap(this.tapsR[4]) -
      this.d2A.tap(this.tapsR[5]);
    e[0] = r * 0.9 + this.flLp * 0.8 + v * 0.6;
    e[1] = o * 0.9 + this.flLp * 0.8 + c * 0.6;
  }
}
const ECHO_GAIN = 0.55;
class OutdoorEcho {
  constructor(i) {
    this.fs = i;
    this.buf = null;
    this.w = 0;
    this.at = [0, 0, 0, 0, 0];
    this.lp = [0, 0, 0, 0];
    this.lpCoef = 0.2;
    this.smear = null;
    this.buf = new Float32Array(1 << Math.ceil(Math.log2(1.5 * i)));
    this.smear = [11.3, 23.9, 13.7, 19.1].map((e) => new Allpass(Math.round((e * i) / 1e3), 0.55));
  }
  set(i) {
    let e = clamp(i, 5, 80);
    this.at = OutdoorEcho.FAR.map((n) => Math.round(((2 * e * n) / SPEED_OF_SOUND) * this.fs));
    let t = clamp(65e3 / e, 700, 4e3);
    this.lpCoef = 1 - Math.exp((-2 * Math.PI * t) / this.fs);
  }
  process(i, e) {
    let t = this.buf.length - 1;
    this.buf[this.w] = i;
    let n = 0;
    let r = 0;
    for (let h = 0; h < 5; h++) {
      let f = this.buf[(this.w - this.at[h]) & t] / OutdoorEcho.FAR[h];
      n += f * (1 - OutdoorEcho.PAN[h]);
      r += f * OutdoorEcho.PAN[h];
    }
    this.w = (this.w + 1) & t;
    let o = this.lp;
    o[0] += this.lpCoef * (n - o[0]);
    o[1] += this.lpCoef * (o[0] - o[1]);
    o[2] += this.lpCoef * (r - o[2]);
    o[3] += this.lpCoef * (o[2] - o[3]);
    e[0] = this.smear[1].process(this.smear[0].process(o[1]));
    e[1] = this.smear[3].process(this.smear[2].process(o[3]));
  }
}
OutdoorEcho.FAR = [1, 1.31, 1.73, 2.19, 2.83];
OutdoorEcho.PAN = [0.25, 0.8, 0.6, 0.1, 0.9];
class RoomReverb {
  constructor(i) {
    this.buf = new Float32Array(4096);
    this.idx = 0;
    this.fb = Array.from({ length: 6 }, () => new Float32Array(8192));
    this.fbLen = [2e3, 2300, 2600, 2100, 2400, 2700];
    this.lp = new Float64Array(6);
    this.fi = 0;
    this.apL = new Float32Array(1024);
    this.apR = new Float32Array(1024);
    this.apLen = [241, 307];
    this.ai = 0;
    this.tapsL = [];
    this.tapsR = [];
    this.gains = [0.4, 0.28, 0.2, 0.14];
    this.lpCoef = 0.2;
    this.g = 0.35;
    this.tailGain = 0.6;
    this.fs = null;
    this.fs = i;
    this.setTunnel(false);
  }
  setTunnel(i) {
    let e = this.fs;
    let t = (n) => Math.round((n * e) / 1e3);
    if (i) {
      this.tapsL = [19.3, 41.7, 63.1, 84.9].map(t);
      this.tapsR = [27.1, 49.3, 70.7, 92.3].map(t);
      this.gains = [0.9, 0.8, 0.7, 0.6];
      this.fbLen = [61.7, 83.3, 109.1, 71.3, 97.9, 127.7].map(t);
      this.g = 0.72;
      this.tailGain = 1.6;
      this.lpCoef = 1 - Math.exp((-2 * Math.PI * 3800) / e);
    } else {
      this.tapsL = [7.1, 17.3, 29.9, 43.7].map(t);
      this.tapsR = [10.3, 21.1, 34.3, 51.9].map(t);
      this.gains = [0.4, 0.28, 0.2, 0.14];
      this.fbLen = [41.3, 61.3, 79.9, 47.7, 74.9, 91.1].map(t);
      this.g = 0.42;
      this.tailGain = 0.6;
      this.lpCoef = 1 - Math.exp((-2 * Math.PI * 2500) / e);
    }
  }
  process(i, e) {
    this.buf[this.idx] = i;
    let t = 0;
    let n = 0;
    for (let u = 0; u < 4; u++) {
      t += this.gains[u] * this.buf[(this.idx - this.tapsL[u] + 4096) & 4095];
      n += this.gains[u] * this.buf[(this.idx - this.tapsR[u] + 4096) & 4095];
    }
    this.idx = (this.idx + 1) & 4095;
    let r = 0;
    let o = 0;
    for (let u = 0; u < 6; u++) {
      let v = this.fb[u][(this.fi - this.fbLen[u] + 8192) & 8191];
      this.lp[u] += this.lpCoef * (v - this.lp[u]);
      if (u < 3) {
        r += this.lp[u];
      } else {
        o += this.lp[u];
      }
    }
    for (let u = 0; u < 6; u++) {
      this.fb[u][this.fi] =
        (u < 3 ? t + (this.g * o) / 3 : n + (this.g * r) / 3) * (u % 3 === 1 ? -1 : 1);
    }
    this.fi = (this.fi + 1) & 8191;
    let h = (r * this.tailGain) / 3;
    let f = (o * this.tailGain) / 3;
    let k = this.apL[(this.ai - this.apLen[0] + 1024) & 1023];
    let I = this.apR[(this.ai - this.apLen[1] + 1024) & 1023];
    let D = h - 0.5 * k;
    let _ = f - 0.5 * I;
    this.apL[this.ai] = D;
    this.apR[this.ai] = _;
    this.ai = (this.ai + 1) & 1023;
    e[0] = t + k + 0.5 * D;
    e[1] = n + I + 0.5 * _;
  }
}
class EngineSynth {
  constructor(i, e) {
    this.fs = null;
    this.dt = null;
    this.p = null;
    this.c = {
      throttle: 0,
      clutch: 1,
      brake: 0,
      gear: 0,
      ignition: false,
      starter: false,
      launch: 0,
    };
    this.n = 0;
    this.phi = new Float64Array(16);
    this.bank = new Int8Array(16);
    this.prevPsi = new Float64Array(16);
    this.p0 = new Float64Array(16);
    this.pe = new Float64Array(16);
    this.crack = new Float64Array(16);
    this.evoJit = new Float64Array(16);
    this.wet = new Float64Array(16);
    this.plenum = 0;
    this.huntN = 0;
    this.missMask = 0;
    this.huff = 0;
    this.isc = 0;
    this.missing = false;
    this.fired = 0;
    this.theta = 0;
    this.omega = 0;
    this.omegaIn = 0;
    this.speed = 0;
    this.locked = false;
    this.twist = 0;
    this.lastRatio = 0;
    this.shaftT = 0;
    this.meshPhase = 0;
    this.meshWob = 0;
    this.meshPhase2 = 0;
    this.meshPhaseIn = 0;
    this.shaftPhO = 0;
    this.shaftPhI = 0;
    this.cabin1 = new Biquad();
    this.fmt = [[], [], [], []];
    this.fmtLp = [0, 0, 0, 0];
    this.fmtCabin = -1;
    this.meshNz = new Biquad();
    this.meshNzN = 0;
    this.cabin2 = new Biquad();
    this.cabinBuf = new Float32Array(1);
    this.cabinI = 0;
    this.cabinLp = 0;
    this.whineAm = 0;
    this.whineOut = 0;
    this.tcMaxLoad = 1;
    this.tyreSlid = false;
    this.popCount = 0;
    this.popMax = 0;
    this.driven = 0;
    this.cut = false;
    this.cutT = 0;
    this.throttleS = 0;
    this.clutchS = 1;
    this.loadS = 0;
    this.afterglow = 0;
    this.hiCam = false;
    this.aliveFor = 0;
    this.stillFor = 0;
    this.wasAlive = false;
    this.windLp = 0;
    this.windLo = new Biquad();
    this.windMid = new Biquad();
    this.windHi = new Biquad();
    this.windGlass = new Biquad();
    this.windRum = 0;
    this.wk0 = 0;
    this.wk1 = 0;
    this.wk2 = 0;
    this.wkA = 0;
    this.wkL = 0;
    this.wkR = 0;
    this.gust = 0;
    this.pk0 = 0;
    this.pk1 = 0;
    this.pk2 = 0;
    this.pk3 = 0;
    this.pk4 = 0;
    this.pk5 = 0;
    this.pk6 = 0;
    this.tyreBp = new Biquad();
    this.tyreHum = 0;
    this.windN = 0;
    this.popLp = [0, 0];
    this.report = null;
    this.duck = 0;
    this.flyBang = new Float32Array(65536);
    this.flyBangLp = 0;
    this.driftN = 0;
    this.driftA = 0;
    this.driftB = 0;
    this.driftPh = 0;
    this.charge = 1;
    this.running = false;
    this.valveOpen = true;
    this.valveCold = 0;
    this.mufEff = -1;
    this.crankTime = 0;
    this.rng = new Noise();
    this.header = Array.from({ length: 16 }, () => new Pipe());
    this.chains = [new ExhaustChain(), new ExhaustChain()];
    this.body = new Biquad();
    this.body2 = new Biquad();
    this.room = null;
    this.tunnelRoom = null;
    this.tunnelOut = new Float32Array(2);
    this.tunnelS = 0;
    this.roomOut = new Float32Array(2);
    this.sceneS = 0;
    this.sceneOn = "none";
    this.carX = 0;
    this.carY = 0;
    this.carH = 0;
    this.flyBuf = new Float32Array(65536);
    this.flyFilled = 0;
    this.flyW = 0;
    this.flyLp = 0;
    this.flyShadow = 0;
    this.intakeTube = new Pipe();
    this.headerOut = new Float64Array(2);
    this.intakeLp = 0;
    this.intakeLpCoef = 0.1;
    this.blockLp = 0;
    this.blockLpCoef = 0.01;
    this.bangs = Array.from({ length: 12 }, () => new Bang());
    this.bangOut = new Float64Array(2);
    this.bangRefractory = 0;
    this.popCluster = 0;
    this.cutBurst = 0;
    this.throttlePrev = 0;
    this.liftTime = 0;
    this.boost = 0;
    this.turbo = 0;
    this.bovEnv = 0;
    this.bovStart = 1;
    this.bovPhase = 0;
    this.bovGate = 0;
    this.bovBp = new Biquad();
    this.bovBp2 = new Biquad();
    this.surgeT = 0;
    this.surgeN0 = 1;
    this.surgePh = 0;
    this.surgeFade = 0;
    this.ventP = 0;
    this.ventV = 0;
    this.jetS = 0;
    this.sFlow = 0;
    this.sPress = 0;
    this.revS = 0;
    this.bovTick = 0;
    this.whinePhase = 0;
    this.whinePhase2 = 0;
    this.ersPhase = 0;
    this.ersLevel = 0;
    this.whooshLp = 0;
    this.turboLp = new Float64Array(2);
    this.turboLpCoef = 0.3;
    this.tick = 0;
    this.tickDecay = 0.99;
    this.dcX = new Float64Array(2);
    this.dcY = new Float64Array(2);
    this.kBlow = 0.01;
    this.crackDecay = 0.9;
    this.clipEnv = [0, 0];
    this.fs = i;
    this.dt = 1 / i;
    this.p = e;
    this.room = new RoomReverb(i);
    this.tunnelRoom = new TunnelReverb(i);
    this.report = new PopReport(i);
    this.cabin1.setBandpass(i, 820, 2.5);
    this.cabin2.setBandpass(i, 1650, 3);
    this.cabinBuf = new Float32Array(Math.round(i * 0.0043));
    this.body.setLowpass(i, 110, 0.75);
    this.body2.setLowpass(i, 240, 0.7);
    this.kBlow = 1 / (0.0015 * i);
    this.crackDecay = Math.exp(-1 / (CRACK_DECAY * i));
    this.turboLpCoef = 1 - Math.exp((-2 * Math.PI * 2200) / i);
    this.tickDecay = Math.exp(-1 / (7e-4 * i));
    this.setParams(e);
  }
  placeCar() {
    if (this.sceneOn === "flyby") {
      this.carX = -150 + this.sceneS;
      this.carY = 0;
      this.carH = 0;
    } else if (this.sceneOn === "oval") {
      let i = trackPoint(this.sceneS - STRAIGHT / 2);
      this.carX = i.x;
      this.carY = i.y;
      this.carH = i.h;
    }
  }
  setParams(i, e = false) {
    let t = this.p;
    this.p = i;
    if (e) {
      let h = (this.omega * 60) / (2 * Math.PI);
      this.omega = (mapRpm(h, t, i) * 2 * Math.PI) / 60;
      let f = i.gears[i.gears.length - 1] * i.finalDrive;
      let k = ((i.redline * 2 * Math.PI) / 60 / f) * i.wheelRadius;
      if (this.speed > k) {
        this.speed = k;
      }
      this.locked = false;
    }
    this.n = Math.min(i.firing.length, 16);
    for (let h = 0; h < this.n; h++) {
      this.phi[h] = i.firing[h].angle;
      this.bank[h] = i.firing[h].collector ?? i.firing[h].bank;
    }
    let n = this.fs;
    let r = (h) => (2 * h * n) / SPEED_OF_SOUND;
    let o = (h) => 1 - Math.exp((-2 * Math.PI * h) / n);
    for (let h = 0; h < this.n; h++) {
      let f = i.headerSpread?.[h] ?? 1 + 0.2 * (((h * 7919) % 97) / 97 - 0.5);
      this.header[h].set(r(i.headerLength * f), -0.55, o(5500));
    }
    this.chains[0].set(n, i, 1);
    this.chains[1].set(n, i, 1.035);
    this.report.set(i);
    this.intakeTube.set(r(i.intakeLength), -0.5, o(2500));
    if (i.scene !== this.sceneOn) {
      this.sceneS = 0;
      this.flyBuf.fill(0);
      this.flyBang.fill(0);
      this.flyBangLp = 0;
      this.flyW = 0;
      this.flyLp = 0;
      this.flyFilled = 0;
      this.sceneOn = i.scene;
      this.placeCar();
    }
    this.intakeLpCoef = o(900);
    this.blockLpCoef = o(140);
    if (this.c.gear > i.gears.length) {
      this.c.gear = i.gears.length;
    }
  }
  setControls(i) {
    if (i.gear !== void 0 && i.gear !== this.c.gear) {
      this.locked = false;
    }
    Object.assign(this.c, i);
    if (this.c.gear > this.p.gears.length) {
      this.c.gear = this.p.gears.length;
    }
  }
  getState() {
    let i = {
      rpm: (this.omega * 60) / (2 * Math.PI),
      speed: this.speed,
      scene: this.sceneOn,
      carX: this.carX,
      carY: this.carY,
      carH: this.carH,
      lap: Math.floor(this.sceneS / TRACK_LENGTH),
      gear: this.c.gear,
      load: this.loadS,
      running: this.running,
      cut: this.cut,
      slip: this.omega - this.omegaIn,
      shaftT: this.shaftT,
      twist: this.twist,
      clutch: this.clutchS,
      crank: this.theta,
      fired: this.fired,
      boost: this.boost,
      turbo: this.turbo,
      bov: this.bovEnv,
      pops: this.popCount,
      popSize: this.popMax,
      tc: this.p.tractionControl && this.throttleS > this.tcMaxLoad + 0.02,
      wheelspin: this.tyreSlid,
      ers: this.ersLevel,
      valveOpen: this.valveOpen,
      hiCam: this.hiCam,
      missed: this.missMask,
    };
    this.fired = 0;
    this.missMask = 0;
    this.popCount = 0;
    this.popMax = 0;
    return i;
  }
  setCabin(i) {
    for (let e = 0; e < 4; e++) {
      this.fmt[e] = EngineSynth.FORMANTS.map(([t, n, r]) => {
        let o = new Biquad();
        o.setPeak(this.fs, t, n, r * i);
        return o;
      });
    }
    this.fmtCabin = i;
  }
  throughCabin(i, e, t) {
    let n = i;
    for (let r of this.fmt[e]) {
      n = r.process(n);
    }
    this.fmtLp[e] += (n - this.fmtLp[e]) * 0.3;
    return (this.fmtLp[e] + (n - this.fmtLp[e]) * (1 - 0.45 * t)) / (1 + 0.2 * t);
  }
  out(i, e, t) {
    if (t.clip <= 0) {
      return Math.tanh(i * t.master * OUT_GAIN);
    }
    let n = Math.abs(i);
    let r = this.clipEnv[e];
    this.clipEnv[e] = n > r ? r + (n - r) * 0.02 : r + (n - r) * 3e-4;
    let o = Math.max(0.001, this.clipEnv[e]);
    let h = o * (1 - 0.8 * t.clip);
    let f = clamp(i, -h, h) * Math.pow(o / h, 0.8);
    return Math.tanh(f * t.master * OUT_GAIN);
  }
  process(outL, outR = outL) {
    let params = this.p;
    let rand = () => (this.rng.next() + 1) * 0.5;
    let ctl = this.c;
    let fs = this.fs;
    let dt = this.dt;
    let cylCount = this.n;
    let kThrottleUp = 1 - Math.exp(-1 / (0.05 * fs));
    let kThrottleDown = 1 - Math.exp(-1 / (0.012 * fs));
    let kClutchIn = 1 - Math.exp(-1 / (0.03 * fs));
    let kClutchOut = 1 - Math.exp(-1 / (0.004 * fs));
    this.driftN++;
    if ((this.driftN & 3) === 0) {
      let u = (4 * outL.length) / fs;
      this.driftA += ((this.rng.next() - this.driftA) * u) / 0.6;
      this.driftB += ((this.rng.next() - this.driftB) * u) / 2.5;
      this.driftPh += u * 0.23;
      let v =
        1 + 0.006 * this.driftA + 0.01 * this.driftB + 0.004 * Math.sin(this.driftPh * 2 * Math.PI);
      for (let c = 0; c < this.n; c++) {
        this.header[c].stretch(v);
      }
      this.chains[0].stretch(v);
      this.chains[1].stretch(1 / v);
      this.intakeTube.stretch(1 + 0.008 * this.driftB);
    }
    for (let u = 0; u < outL.length; u++) {
      this.throttleS +=
        (ctl.throttle < this.throttleS ? kThrottleDown : kThrottleUp) *
        (ctl.throttle - this.throttleS);
      this.clutchS +=
        (ctl.clutch < this.clutchS ? kClutchOut : kClutchIn) * (ctl.clutch - this.clutchS);
      this.driven += ((ctl.gear > 0 && this.clutchS > 0.5 ? 1 : 0) - this.driven) * (dt / 0.15);
      let throttle = params.tractionControl
        ? Math.min(this.throttleS, this.tcMaxLoad)
        : this.throttleS;
      let rpm = (this.omega * 60) / (2 * Math.PI);
      let revs = Math.max(0, rpm) / params.redline;
      let launching = ctl.launch > 0;
      let limitRpm = launching ? Math.min(ctl.launch, params.redline) : params.redline;
      let limiterMode = launching ? (this.clutchS < 0.1 ? "bang" : "hold") : params.limiter;
      let limiterBand =
        launching && limiterMode === "hold" ? limitRpm * 0.12 : Math.max(150, limitRpm * 0.025);
      let softCut = 0;
      if (limiterMode === "bang") {
        if (rpm > limitRpm) {
          if (!this.cut) {
            this.cutT = 0;
          }
          this.cut = true;
        } else {
          if (this.cut) {
            this.cutT += dt;
            if (this.cutT >= params.limCut && rpm < limitRpm - Math.max(30, limitRpm * 0.005)) {
              this.cut = false;
            }
          }
        }
      } else {
        softCut = clamp((rpm - (limitRpm - limiterBand)) / limiterBand, 0, 1);
        this.cut = softCut > 0.3;
      }
      if (rpm < 50) {
        this.crankTime = 0;
      } else {
        if (!this.running) {
          this.crankTime += dt;
        }
      }
      let alive = ctl.ignition && rpm > MIN_BURN_RPM && this.crankTime > 0.3;
      if (alive) {
        this.afterglow = 0.35;
      } else {
        if (this.afterglow > 0) {
          this.afterglow -= dt;
        }
      }
      let runningDown = !alive && this.afterglow > 0 && rpm > MIN_BURN_RPM;
      let fuelOn = (alive || runningDown) && rpm < limitRpm + limiterBand;
      if (params.cycle > 720) {
        let a = clamp((1.5 * (params.idleRpm - rpm)) / params.idleRpm, -0.08, 0.3);
        this.isc += (a - this.isc) * Math.min(1, dt / 0.22);
      } else {
        this.isc = 0;
      }
      let idleThrottle = clamp(
        (params.cycle > 720
          ? (0.4 * (params.idleRpm - rpm)) / params.idleRpm + this.isc
          : (1.3 * (params.idleRpm - rpm)) / params.idleRpm) + 0.06,
        0,
        0.4,
      );
      let load = fuelOn ? Math.min(Math.max(throttle, idleThrottle), 1 - softCut) : throttle;
      this.loadS = load;
      let overrun = throttle < 0.03 && rpm > params.idleRpm * 1.4;
      if (throttle > 0.1) {
        this.liftTime = 0;
      } else {
        this.liftTime += dt;
      }
      if (this.throttlePrev > 0.3 && ctl.throttle < 0.05 && rpm > params.idleRpm * 1.6) {
        this.cutBurst = 1;
      }
      this.throttlePrev += (ctl.throttle - this.throttlePrev) * Math.min(1, dt / 0.08);
      this.cutBurst *= 1 - dt / 0.22;
      this.popCluster *= 1 - dt / 0.18;
      if (this.bangRefractory > 0) {
        this.bangRefractory--;
      }
      let fading = overrun || runningDown;
      this.aliveFor = alive ? this.aliveFor + dt : 0;
      let justStarted = alive && this.aliveFor < 0.5;
      this.charge +=
        ((fading ? 0 : 1) - this.charge) *
        (dt / (fading ? (runningDown ? 0.3 : 0.1) : justStarted ? 0.35 : 0.05));
      if (alive && !this.wasAlive) {
        this.charge = Math.min(this.charge, 0.15);
      }
      this.wasAlive = alive;
      let combusting = fuelOn && (!fading || this.charge > 0.03);
      let airCharge = 0.3 + 0.7 * load;
      let flow = Math.min(1, rpm / 2500);
      let cycle = params.cycle;
      let to720 = 720 / cycle;
      let idleness =
        cycle > 720 ? Math.pow(clamp(1 - load / 0.2, 0, 1), 1.5) : (1 - load) * (1 - load);
      let overlap =
        params.camOverlap > 0
          ? params.camOverlap *
            idleness *
            clamp(1 - (rpm - 1.3 * params.idleRpm) / (1.3 * params.idleRpm), 0, 1) *
            (0.7 + 0.45 * this.huntN)
          : 0;
      if (this.plenum > 1e-4) {
        let a = 120 / (Math.max(300, rpm) * cylCount * to720);
        if (cycle === 720) {
          this.plenum *= 1 - dt / (PLENUM_DECAY * a);
        } else {
          if (overlap <= 0) {
            this.plenum *= 1 - dt / 0.1;
          }
        }
      } else {
        this.plenum = 0;
      }
      this.huff *= 1 - dt / 0.012;
      let blowdown = params.blowdownSharp * clamp((load - 0.12) / 0.88, 0, 1);
      let valveRamp = Math.min(
        14 / (1 + 1.33 * blowdown),
        (0.001 * 6 * Math.max(300, rpm)) / (1 + 2 * blowdown),
      );
      let crackAmount = CRACK_GAIN * Math.sqrt(blowdown);
      if (params.vtecRpm > 0) {
        if (!this.hiCam && rpm > params.vtecRpm && throttle > 0.35) {
          this.hiCam = true;
        } else {
          if (this.hiCam && (rpm < params.vtecRpm - 250 || throttle < 0.15)) {
            this.hiCam = false;
          }
        }
      } else {
        this.hiCam = false;
      }
      let camShift = this.hiCam ? 18 : 0;
      let evo = (cycle > 720 ? EVO_ROTARY : EVO) - camShift;
      let intakeGain = this.hiCam ? 1.7 : 1;
      let wasRunning = this.running;
      this.running = alive && rpm > Math.max(params.idleRpm * 0.45, 350);
      if (this.running && !wasRunning) {
        this.valveCold = params.valveCold;
      }
      if (this.valveCold > 0) {
        this.valveCold -= dt;
      }
      if (params.valve === "open") {
        this.valveOpen = true;
      } else {
        if (params.valve === "closed") {
          this.valveOpen = false;
        } else {
          if (this.valveCold > 0) {
            this.valveOpen = true;
          } else {
            if (rpm > params.valveRpm) {
              this.valveOpen = true;
            } else {
              if (rpm < params.valveRpm - 500) {
                this.valveOpen = false;
              }
            }
          }
        }
      }
      let mufflerTarget = this.valveOpen ? params.muffler : Math.min(1, params.muffler + 0.55);
      if (this.mufEff < 0) {
        this.mufEff = mufflerTarget;
      }
      if (Math.abs(mufflerTarget - this.mufEff) > 0.002) {
        this.mufEff += (mufflerTarget - this.mufEff) * Math.min(1, dt / 0.25);
        for (let a of this.chains) {
          a.setMuffler(fs, this.mufEff);
        }
      }
      this.theta += rpm * 6 * dt;
      if (this.theta >= cycle) {
        this.theta -= cycle;
      }
      let theta = this.theta;
      this.headerOut[0] = 0;
      this.headerOut[1] = 0;
      let intakeFlow = 0;
      let pressureSum = 0;
      let powerSum = 0;
      let compressionSum = 0;
      for (let a = 0; a < cylCount; a++) {
        let p = theta - this.phi[a];
        if (p < 0) {
          p += cycle;
        }
        p *= to720;
        let w = this.prevPsi[a];
        this.prevPsi[a] = p;
        let A = Math.sin(p * DEG);
        if (p < w - 360) {
          this.fired |= 1 << a;
          this.evoJit[a] = 3 * this.rng.next();
          let x = limiterMode === "bang" ? this.cut : rpm > limitRpm;
          let R = fading ? this.charge : 1;
          let g = cycle > 720 ? Math.floor(a / 3) : -1;
          let E = overlap > 0 ? clamp(1 - this.plenum * (1.1 + 0.4 * rand()), 0, 1) : 1;
          let W;
          if (g >= 0) {
            let d = 1 - this.plenum * 1.25;
            if (overlap > 0 && !this.missing && d < ROTARY_MISS_BELOW + 0.08 * this.huntN) {
              this.missing = true;
            }
            if (this.missing && (overlap <= 0 || d > ROTARY_FIRE_ABOVE + 0.08 * this.huntN)) {
              this.missing = false;
            }
            W = this.missing;
            if (overlap > 0) {
              this.plenum *= PLENUM_KEEP_ROTARY;
            }
          } else {
            W = overlap > 0 && this.wet[a] < 0.5 && E < MISFIRE_BELOW + 0.2 * rand();
          }
          if (overlap > 0) {
            this.huntN += (1.5 * this.rng.next() - this.huntN) * 0.025;
          }
          if (combusting && !x && !W && rand() < (overrun ? 0.3 * R : 1)) {
            let d = 0.08 + 0.22 * params.idleRough * (1 - load) * (1 - load) + 0.5 * (1 - R);
            let P = fading ? 0.1 + 0.35 * this.charge : airCharge * (0.35 + 0.65 * this.charge);
            let S =
              (0.3 + 0.7 * E) * (1 + 0.6 * this.wet[a]) * (g >= 0 && this.wet[a] > 0.5 ? 1.4 : 1);
            this.wet[a] = 0;
            this.p0[a] = P * S * (1 + d * this.rng.next());
            if (overlap > 0) {
              let O = overlap * Math.min(1.6, this.p0[a] / airCharge);
              this.plenum = Math.min(
                1.2,
                this.plenum + (g >= 0 ? PLENUM_FILL_ROTARY : PLENUM_FILL) * O,
              );
              this.huff = Math.max(this.huff, O);
            }
          } else if (W && combusting && !x) {
            this.p0[a] = 0;
            this.wet[a] = 1;
            this.missMask |= 1 << a;
            if (g < 0) {
              this.plenum *= 0.5;
            } else {
              for (let d = g * 3; d < g * 3 + 3; d++) {
                this.wet[d] = 1;
              }
            }
            if (
              g >= 0 &&
              params.pops > 0 &&
              this.bangRefractory <= 0 &&
              rand() < 0.12 * params.pops
            ) {
              let d = 0.15 + 0.2 * rand();
              let P = this.bangs.find((O) => !O.active) ?? this.bangs[0];
              let S = Math.round(((evo / 360) * 60 * fs) / Math.max(300, rpm));
              P.start(fs, d, (0.7 + 4.5 * d) * params.popThump * 0.7, params, rand, S);
              this.popCount++;
              if (d > this.popMax) {
                this.popMax = d;
              }
              this.bangRefractory = Math.round(0.03 * fs);
            }
          } else {
            this.p0[a] = 0;
            if (x && ctl.launch > 0 && params.twoStep && this.bangRefractory <= 0 && rand() < 0.6) {
              let d = 0.75 + 0.25 * rand();
              let P = this.bangs.find((O) => !O.active) ?? this.bangs[0];
              let S = Math.round(((evo / 360) * 60 * fs) / Math.max(300, rpm));
              P.start(fs, d, (0.7 + 4.5 * d) * 1.3, params, rand, S);
              this.popCount++;
              this.popMax = 1;
              this.bangRefractory = Math.round((0.035 + 0.03 * rand()) * fs);
            } else if (
              overrun &&
              rpm > params.idleRpm * 1.5 &&
              params.pops > 0 &&
              this.bangRefractory <= 0
            ) {
              let d = Math.exp(-this.liftTime / 0.7) + 0.012 * revs;
              let P =
                params.pops *
                params.popRate *
                (1 + 1.5 * params.popBang) *
                ((0.03 + 0.09 * revs) * d * (1 + 4 * this.popCluster) + 0.35 * this.cutBurst);
              if (rand() < P) {
                let S = Math.min(
                  1,
                  Math.pow(rand(), 1.6) +
                    0.35 * this.cutBurst +
                    params.popBang * (0.5 + 0.5 * rand()),
                );
                let O =
                  (0.7 + 4.5 * S) *
                  params.popThump *
                  (0.6 + 0.4 * params.pops) *
                  (1 + 0.6 * params.popBang);
                let z = this.bangs.find((G) => !G.active) ?? this.bangs[0];
                let q = Math.round(((evo / 360) * 60 * fs) / Math.max(300, rpm));
                z.start(fs, S, O, params, rand, q);
                this.popCount++;
                if (S > this.popMax) {
                  this.popMax = S;
                }
                this.popCluster = Math.min(1, this.popCluster + 0.35);
                this.bangRefractory = Math.round((0.01 + 0.05 * S) * (0.4 + 1.2 * rand()) * fs);
              }
            }
          }
        }
        let m = this.evoJit[a];
        if (w < evo + m && p >= evo + m) {
          this.pe[a] = this.p0[a] > 0 ? this.p0[a] * expansion(evo) : -0.02 * (1 - 0.6 * airCharge);
          this.crack[a] = crackAmount * this.pe[a];
          this.tick += 0.5;
        }
        if (w < INTAKE_OPEN && p >= INTAKE_OPEN) {
          this.tick += 0.3;
        }
        let M = exhaustLift(p - m, valveRamp, evo);
        let F = this.pe[a] * M;
        this.pe[a] -= F * this.kBlow;
        let L = p > 180 && p < 360 ? M * -A * (0.004 + 0.01 * airCharge) * flow : 0;
        let T = F + L + this.crack[a] * M;
        this.crack[a] *= this.crackDecay;
        let C = T + this.rng.next() * M * (F * 0.22 + 3e-4 * airCharge * flow);
        this.headerOut[this.bank[a]] += this.header[a].process(C * 9);
        if (this.huff > 0.002 && p > INTAKE_OPEN - 20 && p < INTAKE_OPEN + 40) {
          intakeFlow += this.huff * (0.6 + 0.5 * this.rng.next()) * 0.012;
        }
        intakeFlow +=
          intakeLift(p, INTAKE_OPEN - camShift * 0.7, INTAKE_CLOSE + camShift * 0.7) *
          (A > 0 ? A : 0) *
          (0.3 + 0.7 * load) *
          flow *
          intakeGain;
        if (p < 180) {
          let x = this.p0[a] * expansion(p);
          pressureSum += x;
          powerSum += x * A;
        }
        if (p >= 540 || p < 180) {
          let x = 0.3 * airCharge * expansion(p >= 540 ? 720 - p : p);
          compressionSum += x * A;
          if (p >= 540) {
            pressureSum += x;
          }
        }
      }
      let torqueCurve =
        (0.5 + 0.5 * Math.sin(Math.PI * clamp((revs - 0.1) / 0.9, 0, 1))) *
        (params.vtecRpm > 0 ? (this.hiCam ? 1.12 : 0.94) : 1);
      if (params.induction === "super") {
        this.boost = params.boost * Math.min(1.1, 0.45 + revs * 1.1) * load;
        this.turbo = 0;
      } else if (params.induction === "turbo") {
        let a = clamp(load * Math.pow(revs * 2.2, 1.2), 0, 1);
        let p = a > this.turbo ? params.lag : params.lag * 2.5;
        this.turbo += ((a - this.turbo) * dt) / p;
        let A = params.boost * this.turbo * clamp(load * 3, 0, 1);
        if (
          A < this.boost - 0.15 &&
          this.boost > 0.25 &&
          params.bov !== "none" &&
          this.bovEnv < 0.3 * this.boost
        ) {
          this.bovEnv = this.boost;
          this.bovStart = this.boost;
          this.bovPhase = 0;
          this.surgeT = 0;
          this.surgeN0 = Math.max(0.05, this.turbo);
          let m = Math.max(0.1, this.turbo);
          this.sFlow = 1 * m;
          this.sPress = 0.15 * m * m + 1.9 * 0.6 * m * m;
          this.surgeFade = 0;
          this.revS = 0;
          this.ventP = this.boost;
          this.ventV = 0;
          this.jetS = 0;
        }
        this.boost += (A - this.boost) * (A > this.boost ? dt / 0.08 : dt / 0.03);
      } else {
        this.boost = 0;
        this.turbo = 0;
      }
      let torqueTarget = combusting
        ? Math.pow(load, 0.8) *
          torqueCurve *
          params.peakTorque *
          (1 + 0.9 * this.boost) *
          (fading || justStarted ? this.charge : 1)
        : 0;
      let gasTorque =
        cylCount > 0 ? torqueTarget * (powerSum / (cylCount * to720 * airCharge * TORQUE_NORM)) : 0;
      let friction =
        params.peakTorque *
        (0.05 + 0.1 * revs + 0.12 * revs * revs * (1 - load)) *
        (!alive && !ctl.starter && rpm < 250 ? 0.12 + 0.88 * (rpm / 250) : 1);
      let starterTorque = ctl.starter
        ? Math.max(params.peakTorque * 0.4, params.inertia * 80) * Math.max(0, 1 - rpm / 350)
        : 0;
      let engineTorque =
        gasTorque +
        compressionSum * params.peakTorque * 0.5 -
        friction * (this.omega < 0 ? -2 : 1) +
        starterTorque;
      let wheelRadius = params.wheelRadius;
      let ratio = ctl.gear > 0 ? params.gears[ctl.gear - 1] * params.finalDrive : 0;
      let speed = this.speed;
      let roadLoad =
        speed > 0.02
          ? params.drag * speed * speed +
            0.012 * params.mass * 9.81 +
            Math.min(
              params.brakeG * params.mass * 9.81,
              params.grip * (params.mass * 9.81 + params.downforce * speed * speed) * 0.9,
            ) *
              ctl.brake
          : 0;
      if (ratio !== this.lastRatio) {
        this.twist = 0;
        this.lastRatio = ratio;
        if (ratio > 0) {
          this.omegaIn = (speed / wheelRadius) * ratio;
          this.locked = false;
        }
      }
      if (ratio > 0 && this.clutchS > 0.002) {
        let a = params.mass * (wheelRadius / ratio) * (wheelRadius / ratio);
        let p = 0.08 * params.inertia;
        let w = (roadLoad * wheelRadius) / ratio;
        let A = params.peakTorque * (params.induction === "na" ? 1 : 1 + 0.9 * this.boost);
        let m = this.clutchS * this.clutchS * CLUTCH_CAPACITY * A;
        let M =
          (params.grip * (params.mass * 9.81 + params.downforce * speed * speed) * wheelRadius) /
          ratio;
        let F = Math.abs(this.omega - this.omegaIn);
        let L = !this.locked && m >= M && F > (this.tyreSlid ? 5 : 15);
        this.tyreSlid = L;
        let T = Math.min(m, L ? M * 0.7 : M);
        let C = torqueCurve * params.peakTorque * (1 + 0.9 * this.boost);
        let x = L ? Math.min(1, F / 60) : 0;
        let R = (L ? 0.6 - 0.15 * x : 0.9) * M + friction;
        let g = C > 0 ? Math.pow(clamp(R / C, 0, 1), 1 / 0.8) : 1;
        this.tcMaxLoad += (g - this.tcMaxLoad) * (dt / 0.05);
        let E = (speed / wheelRadius) * ratio;
        let W = (params.dlStiffness * 1e3) / (ratio * ratio);
        let d = (params.dlLash * DEG * ratio) / 2;
        let P = Math.abs(this.twist) < d;
        let S = P ? 0 : this.twist - Math.sign(this.twist) * d;
        let O = this.locked ? params.inertia + p : p;
        let z = (O * a) / (O + a);
        let q = 2 * params.dlDamping * Math.sqrt(W * z);
        let G = W * S + (P ? 0 : q * (this.omegaIn - E));
        this.shaftT = G;
        if (this.locked && Math.abs(this.omega - this.omegaIn) > 2) {
          this.locked = false;
        }
        if (this.locked) {
          let J = (engineTorque - G) / (params.inertia + p);
          let bt = engineTorque - params.inertia * J;
          if (Math.abs(bt) > T * 1.05) {
            this.locked = false;
          } else {
            this.omega += J * dt;
            this.omegaIn = this.omega;
          }
        }
        if (!this.locked) {
          let J = this.omega - this.omegaIn;
          let bt = T * Math.tanh(J / 3);
          this.omega += ((engineTorque - bt) / params.inertia) * dt;
          this.omegaIn += ((bt - G) / p) * dt;
          let Pt = this.omega - this.omegaIn;
          if (Math.abs(Pt) < 3 || J * Pt < 0) {
            let St = (engineTorque - G) / (params.inertia + p);
            let Bt = engineTorque - params.inertia * St;
            let Ft = P && Math.abs(this.omegaIn - E) > 3;
            if (Math.abs(Bt) <= T && !Ft) {
              this.locked = true;
              let Cs = (params.inertia * this.omega + p * this.omegaIn) / (params.inertia + p);
              this.omega = Cs;
              this.omegaIn = Cs;
            }
          }
        }
        if (this.omegaIn < 0) {
          this.omegaIn = 0;
        }
        let tt = (G * ratio) / wheelRadius;
        this.speed = Math.max(0, speed + ((tt - roadLoad) / params.mass) * dt);
        let U = (this.speed / wheelRadius) * ratio;
        this.twist += (this.omegaIn - U) * dt;
        let ft = d + (3 * A) / Math.max(1, W);
        this.twist = clamp(this.twist, -ft, ft);
      } else {
        this.locked = false;
        this.tyreSlid = false;
        this.tcMaxLoad += (1 - this.tcMaxLoad) * (dt / 0.05);
        this.omega += (engineTorque / params.inertia) * dt;
        this.speed = Math.max(0, speed - (roadLoad / params.mass) * dt);
        this.omegaIn = ratio > 0 ? (this.speed / wheelRadius) * ratio : this.omega;
        this.twist *= 1 - dt * 20;
        this.shaftT = 0;
      }
      if (this.omega < 0 && (alive || ctl.starter)) {
        this.omega = 0;
      }
      if (this.omega < -4) {
        this.omega = -4;
      }
      if (Math.abs(this.omega) < 0.4 && !ctl.starter) {
        this.stillFor += dt;
        if (this.stillFor > 0.15) {
          this.omega = 0;
        }
      } else {
        this.stillFor = 0;
      }
      let popL = 0;
      let popR = 0;
      for (let a of this.bangs) {
        if (!a.active) {
          continue;
        }
        let p = a.process();
        if (a.bank === 0 || params.banks === 1) {
          popL += p;
        } else {
          popR += p;
        }
        this.report.wake();
        this.duck = Math.max(this.duck, Math.min(1, Math.abs(p)));
      }
      this.duck *= 1 - dt / 0.07;
      if (params.popTone !== 0) {
        this.popLp[0] += (popL - this.popLp[0]) * 0.1;
        this.popLp[1] += (popR - this.popLp[1]) * 0.1;
        let a = 1 + 1.5 * params.popTone;
        popL = this.popLp[0] * (2 - a) + (popL - this.popLp[0]) * a;
        popR = this.popLp[1] * (2 - a) + (popR - this.popLp[1]) * a;
      }
      let exhL = this.headerOut[0];
      let exhR = params.banks > 1 ? this.headerOut[1] : exhL;
      let exhSum = exhL + exhR;
      if (params.induction === "turbo") {
        let a = this.turboLp;
        if (params.banks > 1) {
          a[0] += this.turboLpCoef * (exhL - a[0]);
          a[1] += this.turboLpCoef * (exhR - a[1]);
          exhL = a[0] * 0.55;
          exhR = a[1] * 0.55;
        } else {
          a[0] += this.turboLpCoef * (exhSum - a[0]);
          exhL = a[0] * 0.45;
          exhR = exhL;
        }
      }
      exhL += popL * POP_TO_PIPE;
      exhR += (params.banks > 1 ? popR : popL) * POP_TO_PIPE;
      if (params.banks > 1 && params.bankBalance !== 0) {
        let a = clamp(params.bankBalance, -1, 1) * BALANCE_RANGE;
        let p = 1 / Math.sqrt(1 + a * a);
        exhL *= (1 + a) * p;
        exhR *= (1 - a) * p;
      }
      let tailL = this.chains[0].process(exhL, load);
      let tailR = this.chains[1].process(exhR, load);
      let reportLive = this.report.process(popL, popR, params, this.mufEff);
      let duckGain = 1 - DUCK_DEPTH * this.duck;
      let bodyRumble = this.body2.process(this.body.process(exhSum)) * 0.55 * params.body;
      let noise = this.rng.next();
      this.intakeLp += this.intakeLpCoef * (noise * intakeFlow - this.intakeLp);
      let intakeSound = (this.intakeTube.process(this.intakeLp) + this.intakeLp) * 0.08;
      this.blockLp += this.blockLpCoef * (pressureSum - this.blockLp);
      let blockSound = this.blockLp * 1.2;
      let valveTicks = this.tick * noise * 0.012 * (1 - flow) * (1 - flow);
      this.tick *= this.tickDecay;
      let induction = 0;
      this.whineOut = 0;
      if (params.gearWhine > 0 && ratio > 0 && this.omegaIn > 1) {
        let a = params.gears[ctl.gear - 1];
        let p = this.omegaIn / a / (2 * Math.PI);
        let w = this.omegaIn / (2 * Math.PI);
        let A = p * params.gearWhineOrder;
        this.shaftPhO += p * dt;
        if (this.shaftPhO >= 1) {
          this.shaftPhO -= 1;
        }
        this.shaftPhI += w * dt;
        if (this.shaftPhI >= 1) {
          this.shaftPhI -= 1;
        }
        let m = this.shaftPhO * 2 * Math.PI;
        let M = this.shaftPhI * 2 * Math.PI;
        let F = 0.3 * Math.sin(m) + 0.15 * Math.sin(2 * m + 1.3) + 0.12 * Math.sin(M + 0.5);
        this.meshWob += (noise - this.meshWob) * 0.002;
        this.meshPhase += A * (1 + 0.003 * this.meshWob + 0.004 * Math.sin(m + 2)) * dt;
        if (this.meshPhase >= 1) {
          this.meshPhase -= 1;
        }
        this.meshPhase2 += A * 1.12 * (1 + 0.003 * Math.sin(M)) * dt;
        if (this.meshPhase2 >= 1) {
          this.meshPhase2 -= 1;
        }
        let L = this.meshPhase * 2 * Math.PI;
        let T = this.meshPhase2 * 2 * Math.PI;
        let C = clamp(Math.abs(this.shaftT) / params.peakTorque, 0, 1.5);
        let x = this.shaftT > 0 ? 1 : 0.45;
        this.whineAm += (noise * 0.5 - this.whineAm) * 7e-4;
        let R = clamp(1 + 9 * this.whineAm, 0.3, 1.8) * (1 + F);
        let g = Math.min(1.4, Math.pow(p / 68, p < 68 ? 3 : 1.3));
        let E = clamp(1 - A / 1e3, 0, 1);
        let W = params.gearWhine * g * (0.03 + 0.36 * Math.pow(C, 0.7) * x) * R;
        if ((this.meshNzN++ & 63) === 0) {
          this.meshNz.setBandpass(fs, Math.min(A, fs * 0.4), 6);
        }
        let d =
          this.meshNz.process(noise) *
          params.gearWhine *
          g *
          (0.08 + 0.1 * E + 0.25 * Math.pow(1 - Math.min(1, C), 2)) *
          clamp(R, 0.5, 1.5);
        let P = w * (params.gearWhineTeeth?.[ctl.gear - 1] ?? params.gearWhineOrderIn);
        this.meshPhaseIn += P * (1 + 0.003 * Math.sin(M + 1.7)) * dt;
        if (this.meshPhaseIn >= 1) {
          this.meshPhaseIn -= 1;
        }
        let S = this.meshPhaseIn * 2 * Math.PI;
        let O = Math.min(1.4, Math.pow(P / 1500, 1.3));
        let z =
          params.gearWhine *
          params.gearWhineIn *
          O *
          Math.min(1, g) *
          (0.03 + 0.36 * Math.pow(C, 0.7) * x) *
          (1 + 0.25 * Math.sin(M)) *
          clamp(R, 0.5, 1.5);
        let q =
          W *
            (Math.sin(L) +
              (0.08 + 0.45 * E) * Math.sin(2 * L + 0.4) +
              (0.035 + 0.35 * E) * Math.sin(3 * L + 1.1) +
              (0.05 + 0.25 * E) * Math.sin(4 * L + 2) +
              0.2 * E * Math.sin(5 * L + 2.6) +
              0.25 * Math.sin(T)) +
          z * (Math.sin(S) + 0.1 * Math.sin(2 * S + 0.9)) +
          d;
        let G = this.cabin1.process(q) * 2.2 + this.cabin2.process(q) * 1.6;
        let tt = this.cabinBuf[this.cabinI];
        let U = q * 0.6 + G + tt * 0.45;
        this.cabinBuf[this.cabinI] = this.cabinLp + (U - this.cabinLp) * 0.35;
        this.cabinLp = this.cabinBuf[this.cabinI];
        this.cabinI = (this.cabinI + 1) % this.cabinBuf.length;
        this.whineOut = U * 0.36;
      }
      if (params.induction === "super" && params.whine > 0) {
        let a = (rpm / 60) * 2.8 * 4 * params.whinePitch;
        this.whinePhase += a * dt;
        if (this.whinePhase >= 1) {
          this.whinePhase -= 1;
        }
        this.whinePhase2 += a * 1.004 * dt;
        if (this.whinePhase2 >= 1) {
          this.whinePhase2 -= 1;
        }
        let p = this.whinePhase * 2 * Math.PI;
        let w = this.whinePhase2 * 2 * Math.PI;
        let A =
          Math.sin(p) +
          load * (0.6 * Math.sin(2 * w) + 0.35 * Math.sin(3 * p) + 0.25 * Math.sin(4 * w));
        let m = clamp((load - 0.08) / 0.25, 0, 1) * this.driven;
        induction +=
          A *
          params.whine *
          m *
          Math.pow(load, 1.2) *
          Math.pow(Math.min(1, revs * 1.1), 2.2) *
          0.16;
      } else if (params.induction === "turbo") {
        let a = this.turbo;
        if (params.whine > 0 && a > 0.02) {
          let m = (200 + 3200 * a) * params.whinePitch;
          this.whinePhase += m * dt;
          if (this.whinePhase >= 1) {
            this.whinePhase -= 1;
          }
          let M = this.whinePhase * 2 * Math.PI;
          induction += (Math.sin(M) + 0.3 * Math.sin(2 * M)) * params.whine * a * a * 0.03;
        }
        this.whooshLp += 0.25 * (noise - this.whooshLp);
        let p = 0.3 + 0.7 * Math.min(1, load * 1.5);
        let w = 0;
        if (this.bovEnv > 0.002 && params.bov === "flutter") {
          let m = clamp(a, 0, 1.2);
          let M = 0.5 * m + 0.02;
          let F = 0.6 * m * m;
          let L = 0.15 * m * m;
          let T = this.sFlow / M - 1;
          let C =
            this.sFlow >= 0
              ? L + F * (1 + 1.5 * T - 0.5 * T * T * T)
              : L + 0.5 * F * (this.sFlow / M) * (this.sFlow / M);
          let x = 1.5 * (0.5 + 0.5 * m);
          let R = 2 * Math.PI * params.flRate * 1.25 * (0.35 + 0.65 * m) * dt;
          let g = (0.06 + 3 * load) * Math.sqrt(Math.max(0, this.sPress));
          let E = x * (C - this.sPress) * R;
          let W = ((this.sFlow - g) / x) * R;
          this.sFlow = clamp(this.sFlow + E, -3, 3);
          this.sPress = clamp(this.sPress + W, -0.5, 3);
          let d = Math.max(0, -this.sFlow);
          let P = Math.max(0, this.sFlow);
          this.revS += (d - this.revS) * Math.min(1, dt / (d > this.revS ? 0.009 : 0.014));
          let S = load > 0.2 || a < 0.06;
          this.surgeFade += ((S ? 0 : 1) - this.surgeFade) * Math.min(1, dt / (S ? 0.06 : 0.01));
          let O = this.surgeFade;
          p = p + (0.35 + this.revS * 1 + P * 0.3 - p) * O;
          let z = params.flPitch * (0.3 + 0.7 * a);
          if ((this.bovTick++ & 63) === 0) {
            this.bovBp.setBandpass(fs, z, 5);
            this.bovBp2.setBandpass(fs, params.flPitchEnd, 4);
          }
          this.surgePh += z * dt;
          if (this.surgePh >= 1) {
            this.surgePh -= 1;
          }
          let q = this.surgePh * 2 * Math.PI;
          let G =
            Math.sin(q) + 0.45 * Math.sin(2 * q) + 0.2 * Math.sin(3 * q) + 0.1 * Math.sin(4 * q);
          let tt = (this.whooshLp * 0.6 + G * 0.25 * this.revS) * p * a * a;
          let U = this.bovBp.process(tt) * 4;
          let ft = (noise - this.whooshLp) * p * a * a * 0.6 * params.flHiss;
          let J = this.bovBp2.process(Math.max(0, -W) * 25 * a);
          w = (U + ft + J) * Math.min(1, this.bovStart / 0.6) * 1.8 * O * params.flLevel;
          this.turbo *= 1 - dt / (1 + 0.6 * (1 - Math.min(1, d)));
          if (S && O < 0.02) {
            this.bovEnv = 0;
          }
        } else if (this.bovEnv > 0.002) {
          let m = params.boost * a * a * 1.1;
          let M = 2.5 * a * Math.max(0, 1 - this.ventP / Math.max(0.05, m));
          let F = Math.sqrt(Math.max(0, this.ventP));
          let L = 6 * this.ventV * F;
          let T = 8 * load * F;
          this.ventP = clamp(this.ventP + (M - L - T) * dt, 0, 3);
          let C = load < 0.12 && this.ventP > 0.04 ? 1 : 0;
          this.ventV += (C - this.ventV) * Math.min(1, dt / (C > this.ventV ? 0.025 : 0.05));
          let x = this.ventV * Math.pow(this.ventP, 0.75);
          this.jetS += (x - this.jetS) * Math.min(1, dt / 0.004);
          if ((this.bovTick++ & 63) === 0) {
            this.bovBp.setBandpass(
              fs,
              1200 + 3500 * Math.sqrt(Math.min(1, this.ventP / Math.max(0.1, params.boost))),
              0.6,
            );
          }
          let R = noise - this.whooshLp;
          induction +=
            (this.bovBp.process(noise) * 2.2 + R * 0.35) * this.jetS * 0.62 * params.flLevel;
          if (this.ventV < 0.01 && this.ventP < 0.02) {
            this.bovEnv = 0;
          }
        } else {
          this.revS = 0;
        }
        induction += this.whooshLp * p * a * a * 0.06 + w;
      }
      if (params.mguk > 0) {
        let a = rpm * 0.16;
        this.ersPhase += a * dt;
        if (this.ersPhase >= 1) {
          this.ersPhase -= 1;
        }
        let p = this.ersPhase * 2 * Math.PI;
        let w = overrun ? 0.6 : load > 0.5 ? load * load : 0.03;
        this.ersLevel += ((w - this.ersLevel) * dt) / 0.15;
        induction +=
          (Math.sin(p) + 0.12 * Math.sin(2 * p)) *
          params.mguk *
          this.ersLevel *
          Math.min(1, revs * 1.5) *
          0.022;
      }
      let bay = blockSound + intakeSound + valveTicks + (exhL + exhR) * 0.02 + induction;
      if (params.scene !== "none") {
        this.sceneS += this.speed * dt;
        this.placeCar();
        let a = -this.carX;
        let p = 20 - this.carY;
        let w = Math.min(450, Math.sqrt(a * a + p * p));
        let m = 0.5 - 0.5 * ((Math.cos(this.carH) * a + Math.sin(this.carH) * p) / w);
        let M = (tailL + tailR) * 0.5;
        this.flyShadow += (M - this.flyShadow) * (1 - Math.exp((-2 * Math.PI * 1200) / fs));
        let F =
          (bay * 0.9 + this.flyShadow * 0.4) * (1 - m) +
          (M * 1.1 + bay * 0.25) * m +
          bodyRumble * 0.3;
        this.flyBuf[this.flyW] = F;
        this.flyBang[this.flyW] = reportLive
          ? (this.report.l + this.report.r) * 0.5 * (0.35 + 0.65 * m) +
            (this.report.tail[0] + this.report.tail[1]) *
              0.5 *
              ECHO_GAIN *
              params.popEcho *
              params.popEcho
          : 0;
        let L = (w / SPEED_OF_SOUND) * fs;
        let T = this.flyW - L;
        let C = Math.floor(T);
        let x = T - C;
        let R = this.flyBuf.length - 1;
        let g = this.flyBuf[(C + this.flyBuf.length) & R];
        let E = this.flyBuf[(C + 1 + this.flyBuf.length) & R];
        let W = this.flyBang[(C + this.flyBang.length) & R];
        let d = this.flyBang[(C + 1 + this.flyBang.length) & R];
        this.flyW = (this.flyW + 1) & R;
        let P = g + (E - g) * x;
        if (this.flyFilled < L) {
          let Ft = this.flyFilled / L;
          P = P * Ft + F * (1 - Ft);
        }
        if (this.flyFilled < 1e7) {
          this.flyFilled++;
        }
        let S = 14e3 / (1 + w / 20);
        let O = 1 - Math.exp((-2 * Math.PI * S) / fs);
        let z = Math.pow(Math.min(1, 20 / w), 0.8);
        this.flyLp += (P - this.flyLp) * O;
        P = this.flyLp * z * 2.8;
        this.flyBangLp += (W + (d - W) * x - this.flyBangLp) * O;
        let q = this.flyBangLp * z * POP_GAIN * params.master;
        let G = (Math.atan2(this.carX, Math.max(1, p)) + Math.PI / 2) / 2;
        let tt = P * Math.cos(G);
        let U = P * Math.sin(G);
        this.room.process(P * 0.5, this.roomOut);
        tt += this.roomOut[0] * 0.12;
        U += this.roomOut[1] * 0.12;
        let ft = tt - this.dcX[0] + 0.995 * this.dcY[0];
        this.dcX[0] = tt;
        this.dcY[0] = ft;
        let J = U - this.dcX[1] + 0.995 * this.dcY[1];
        this.dcX[1] = U;
        this.dcY[1] = J;
        let bt = this.out(ft, 0, params);
        let Pt = this.out(J, 1, params);
        let St = Math.tanh(q * Math.cos(G));
        let Bt = Math.tanh(q * Math.sin(G));
        outL[u] = (bt + St) / (1 + bt * St);
        outR[u] = (Pt + Bt) / (1 + Pt * Bt);
        continue;
      }
      let mic = params.mic;
      let roadL = 0;
      let roadR = 0;
      if (params.wind > 0 && this.speed > 0.5) {
        let a = this.speed * 3.6;
        let p = this.rng.next();
        this.pk0 = 0.99886 * this.pk0 + p * 0.0555179;
        this.pk1 = 0.99332 * this.pk1 + p * 0.0750759;
        this.pk2 = 0.969 * this.pk2 + p * 0.153852;
        this.pk3 = 0.8665 * this.pk3 + p * 0.3104856;
        this.pk4 = 0.55 * this.pk4 + p * 0.5329522;
        this.pk5 = -0.7616 * this.pk5 - p * 0.016898;
        let w =
          (this.pk0 +
            this.pk1 +
            this.pk2 +
            this.pk3 +
            this.pk4 +
            this.pk5 +
            this.pk6 +
            p * 0.5362) *
          0.11;
        this.pk6 = p * 0.115926;
        if ((this.windN++ & 63) === 0) {
          let g = 64 / fs;
          this.wk0 += ((this.rng.next() - this.wk0) * g) / 0.35;
          this.wk1 += ((this.rng.next() - this.wk1) * g) / 0.8;
          this.wk2 += ((this.rng.next() - this.wk2) * g) / 1.6;
          this.wkA += ((this.rng.next() - this.wkA) * g) / 0.5;
          this.wkL += ((this.rng.next() - this.wkL) * g) / 0.9;
          this.wkR += ((this.rng.next() - this.wkR) * g) / 0.9;
          this.gust *= 1 - g / 0.6;
          if (this.rng.next() > 0.985 - 0.01 * Math.min(1, a / 200)) {
            this.gust = Math.min(1, this.gust + 0.5 + 0.5 * Math.abs(this.rng.next()));
          }
          let E = Math.sqrt(Math.max(0.2, a / 120));
          let W = clamp(170 * E * (1 + 0.18 * this.wk2), 100, 600);
          let d = clamp(520 * E * (1 + 0.22 * this.wk1), 250, 1600);
          let P = clamp(1250 * E * (1 + 0.3 * this.wk0 + 0.15 * this.gust), 500, 4200);
          this.windLo.setBandpass(fs, W, 2.2);
          this.windMid.setBandpass(fs, d, 3.5);
          this.windHi.setBandpass(fs, P, 6);
          this.windGlass.setBandpass(fs, 240 + 60 * this.wk2, 1.8);
          this.tyreBp.setBandpass(fs, clamp(110 + 1.2 * a, 110, 420), 1.2);
        }
        let A = params.openAir;
        let m = Math.pow(Math.min(1, a / 320), 3);
        let M = params.wind * m * (0.75 + 0.25 * this.wkA + 0.6 * this.gust);
        let F = this.windLo.process(w);
        let L = this.windMid.process(w);
        let T = this.windHi.process(w);
        let C;
        if (A) {
          this.windRum += (w - this.windRum) * 0.012;
          let g = Math.tanh(this.windRum * 6) * 0.5;
          C = (F * 2.6 + L * 2.2 + T * 1.3 * (0.6 + 0.4 * this.gust) + g) * M * 1.1;
        } else {
          let g = F * 2.2 + L * 1.2 + this.windGlass.process(w) * 2.5;
          this.windLp += (g - this.windLp) * 0.09;
          C = (this.windLp * 1.4 + L * 0.25) * M * 0.9;
        }
        this.tyreHum += (clamp(30 + 0.6 * a, 30, 150) / fs) * 2 * Math.PI;
        if (this.tyreHum > Math.PI) {
          this.tyreHum -= 2 * Math.PI;
        }
        let x = params.wind * Math.min(1, a / 220) * (A ? 0.45 : 0.4) * (0.85 + 0.15 * this.wkA);
        let R = (this.tyreBp.process(w) * 2 + 0.12 * Math.sin(this.tyreHum)) * x * 0.4;
        roadL = C * (1 + 0.25 * this.wkL) + R;
        roadR = C * (1 + 0.25 * this.wkR) + R;
      }
      let tailGain = 1 - 0.75 * mic;
      let bayGain = 0.35 + 0.65 * mic;
      let pan = params.banks > 1 ? 0.7 : 0.6;
      let gearSound = this.whineOut * (0.45 + 0.55 * mic);
      let mixL =
        (tailL * pan + tailR * (1 - pan)) * tailGain +
        bay * bayGain +
        bodyRumble +
        gearSound +
        roadL;
      let mixR =
        (tailR * pan + tailL * (1 - pan)) * tailGain +
        bay * bayGain +
        bodyRumble +
        gearSound +
        roadR;
      if (params.cabin > 0) {
        if (params.cabin !== this.fmtCabin) {
          this.setCabin(params.cabin);
        }
        mixL = this.throughCabin(mixL, 0, params.cabin);
        mixR = this.throughCabin(mixR, 1, params.cabin);
      }
      let reportL = 0;
      let reportR = 0;
      if (reportLive) {
        let a = 1 - 0.6 * mic;
        let p = ECHO_GAIN * params.popEcho * params.popEcho * (1 - this.tunnelS);
        reportL = (this.report.l + this.report.tail[0] * p) * a;
        reportR = (this.report.r + this.report.tail[1] * p) * a;
        if (params.cabin > 0) {
          reportL = this.throughCabin(reportL, 2, params.cabin);
          reportR = this.throughCabin(reportR, 3, params.cabin);
        }
      }
      this.tunnelS += ((params.tunnel ? 1 : 0) - this.tunnelS) * (dt / 0.45);
      let tunnelMix = this.tunnelS;
      let roomIn = (mixL + mixR) * 0.5 + (reportL + reportR) * 0.3 * tunnelMix;
      this.room.process(roomIn, this.roomOut);
      if (tunnelMix > 0.002) {
        this.tunnelRoom.process(roomIn, this.tunnelOut);
        let a = 1 + 0.8 * tunnelMix;
        mixL =
          mixL * a +
          this.roomOut[0] * params.room * (1 - 0.5 * tunnelMix) +
          this.tunnelOut[0] * params.room * 3 * tunnelMix;
        mixR =
          mixR * a +
          this.roomOut[1] * params.room * (1 - 0.5 * tunnelMix) +
          this.tunnelOut[1] * params.room * 3 * tunnelMix;
      } else {
        mixL += this.roomOut[0] * params.room;
        mixR += this.roomOut[1] * params.room;
      }
      let dcL = mixL - this.dcX[0] + 0.995 * this.dcY[0];
      this.dcX[0] = mixL;
      this.dcY[0] = dcL;
      let dcR = mixR - this.dcX[1] + 0.995 * this.dcY[1];
      this.dcX[1] = mixR;
      this.dcY[1] = dcR;
      let popGain = POP_GAIN * params.master;
      outL[u] = Math.tanh(this.out(dcL, 0, params) * duckGain + reportL * popGain);
      outR[u] = Math.tanh(this.out(dcR, 1, params) * duckGain + reportR * popGain);
    }
  }
}
EngineSynth.FORMANTS = [
  [42, 1.8, 6],
  [205, 2.6, 8],
  [400, 3.5, 7],
  [550, 4.5, 6],
  [750, 4.5, 6],
];

export { mapRpm, trackPoint, TRACK_LENGTH, EngineSynth };
