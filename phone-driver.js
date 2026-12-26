// Ported with permission from keir.is/revving by @probabletrain (https://x.com/probabletrain).
// The phone's driver: works the clutch, shifts, start and launch from two pedals and two paddles.
import { gearbox } from "./cars.js";

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

class Driver {
  constructor(car, send, state) {
    this.send = send;
    this.state = state;
    this.ctl = {
      throttle: 0,
      clutch: 1,
      brake: 0,
      gear: 0,
      ignition: true,
      starter: false,
      launch: 0,
    };
    this.throttle = 0;
    this.brake = 0;
    this.autoClutch = 1;
    this.clutchTarget = 1;
    this.startTimer = 0;
    this.flareTimer = 0;
    this.denyFlash = 0;
    this.setCar(car);
  }
  setCar(car) {
    this.car = car;
    this.engageTime = gearbox(car).engage;
    this.ctl.gear = 0;
    this.ctl.launch = 0;
    this.launchArmed = false;
    this.launchGo = false;
    this.shiftTimer = 0;
    this.shifting = false;
    this.blipping = false;
  }
  get starting() {
    return this.startTimer > 0;
  }
  get launchRpm() {
    return this.car.launchRpm ?? 0;
  }
  get flareRpm() {
    return this.car.startFlare ?? Math.max(1500, 2.1 * this.car.idleRpm);
  }
  rpmInGear(gear = this.ctl.gear) {
    const { wheelRadius, gears, finalDrive } = this.car;
    return gear === 0
      ? 0
      : ((this.state.speed / wheelRadius) * gears[gear - 1] * finalDrive * 60) / (2 * Math.PI);
  }
  start() {
    this.startTimer = 3;
  }
  toggleLaunch() {
    if (this.launchArmed) {
      this.launchArmed = false;
      this.launchGo = false;
      this.ctl.launch = 0;
    } else if (this.launchRpm && this.state.running && !(this.state.speed > 1)) {
      this.launchArmed = true;
      this.launchGo = false;
      if (this.ctl.gear === 0) this.ctl.gear = 1;
    }
  }
  // Returns whether the gear changed.
  shift(step) {
    const { car, ctl } = this;
    const moving = this.state.speed > 1;
    const gear = clamp(ctl.gear + step, 0, car.gears.length);
    if (gear === ctl.gear) return false;
    if (step < 0 && gear > 0 && this.rpmInGear(gear) > 1.02 * car.redline) {
      this.denyFlash = 0.5;
      return false;
    }
    const box = gearbox(car);
    ctl.gear = gear;
    this.blipping = step < 0 && gear > 0 && moving;
    this.shiftTimer = this.blipping ? 0.7 : box.shift;
    this.engageTime = moving ? Math.min(0.18, box.engage) : box.engage;
    this.shifting = moving;
    return true;
  }
  update(dt) {
    const { car, state, ctl } = this;
    ctl.throttle = this.throttle;
    ctl.brake = this.brake;

    if (this.startTimer > 0) {
      this.startTimer -= dt;
      ctl.starter = true;
      if (state.running) {
        this.startTimer = 0;
        this.flareTimer = this.flareRpm ? 0.6 : 0;
      }
      if (this.startTimer <= 0) ctl.starter = false;
    }
    if (this.denyFlash > 0) this.denyFlash -= dt;
    if (this.flareTimer > 0) {
      this.flareTimer -= dt;
      if (state.rpm > this.flareRpm) this.flareTimer = 0;
    }
    if (this.launchArmed) this.updateLaunch(dt);

    let clutch = this.launchArmed && !this.launchGo ? 0 : 1;
    let blip = 0;
    if (this.shiftTimer > 0) {
      this.shiftTimer -= dt;
      clutch = 0;
      if (this.blipping && ctl.gear > 0) {
        const target = this.rpmInGear();
        if (target < car.redline) {
          blip = clamp((1.02 * target - state.rpm) / 800 + 0.15, 0, 1);
          if (Math.abs(state.rpm - target) < 0.03 * target) {
            this.shiftTimer = 0;
            this.engageTime = Math.min(0.12, gearbox(car).engage);
          }
        } else {
          this.blipping = false;
        }
      }
    }
    if (this.launchGo) {
      clutch = Math.min(clutch, this.autoClutch);
      this.clutchTarget = this.autoClutch;
    } else if (ctl.gear > 0) {
      const bite = 1.25 * car.idleRpm;
      const x = clamp(
        (Math.max(state.rpm, this.rpmInGear()) - bite) / (0.25 * (car.redline - bite)),
        0,
        1,
      );
      this.clutchTarget = x * x * (3 - 2 * x);
      this.autoClutch += Math.max(
        -dt / 0.05,
        Math.min(dt / this.engageTime, this.clutchTarget - this.autoClutch),
      );
      clutch = Math.min(clutch, this.autoClutch);
    } else {
      this.autoClutch = clutch;
    }
    ctl.clutch = clutch;

    if (
      ctl.gear === 0 ||
      (this.shiftTimer <= 0 && (this.autoClutch >= this.clutchTarget - 0.02 || state.speed < 1))
    ) {
      this.shifting = false;
    }
    const throttle = this.shifting
      ? blip
      : Math.max(ctl.throttle, blip, this.flareTimer > 0 ? 0.55 : 0, this.launchArmed ? 1 : 0);
    this.send({ ...ctl, throttle });
  }
  // Holds launch rpm, then slips the clutch so the revs do not bog until the wheels catch up.
  updateLaunch(dt) {
    const { car, state, ctl } = this;
    if (
      !this.launchGo &&
      ctl.throttle > 0.5 &&
      state.clutch < 0.05 &&
      state.rpm > 0.8 * this.launchRpm
    ) {
      this.launchGo = true;
      this.autoClutch = 0;
      this.launchRpmSmooth = state.rpm;
      this.launchRpmPrev = state.rpm;
      this.launchTime = 0;
      this.launchHookRpm = 0;
    }
    ctl.launch = this.launchRpm;
    if (!this.launchGo) return;

    this.launchTime += dt;
    const road = this.rpmInGear();
    const rising = Math.min(
      0.95 * car.redline,
      this.launchRpm + Math.max(0.45 * road, 0.08 * car.redline * this.launchTime),
    );
    if (this.launchHookRpm === 0 && road > 0.9 * rising) this.launchHookRpm = rising;
    const target = this.launchHookRpm || rising;
    const hooked = this.launchHookRpm > 0 && road > 0.97 * this.launchHookRpm;
    ctl.launch = hooked ? 0 : target;

    const engage = Math.max(0.35, gearbox(car).engage);
    this.launchRpmSmooth = Math.min(
      state.rpm,
      this.launchRpmSmooth + (state.rpm - this.launchRpmSmooth) * Math.min(1, dt / 0.12),
    );
    const sag = (target - this.launchRpmSmooth) / target;
    const drop = Math.max(0, (this.launchRpmPrev - state.rpm) / target / dt);
    this.launchRpmPrev = state.rpm;
    const rate = hooked ? 1 / engage : clamp(10 * (0.105 - sag) - 0.6 * drop, -1 / 0.6, 1 / engage);
    this.autoClutch = clamp(this.autoClutch + rate * dt, 0.1, 1);
    if ((hooked && this.autoClutch >= 0.98) || 3.6 * state.speed > 70) {
      this.launchArmed = false;
      this.launchGo = false;
      ctl.launch = 0;
    }
  }
}

export { Driver };
