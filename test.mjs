// npm test: fast health check, used by the deploy. Every car must start and make sane sound,
//   and the page's modules must load.
// npm run test:original: full drive, every sample must match the original worklet. Expected to
//   fail once you change the sound on purpose.
import assert from "node:assert";
import fs from "node:fs";
import { EngineSynth } from "./synth.js";
import { ALL_CARS, firingOrder, driveline } from "./cars.js";
import { Driver } from "./phone-driver.js";

const FS = 48000;
const compare = process.argv.includes("--original");
let Original;
class AudioWorkletProcessor {
  port = { postMessage() {} };
}
const source = fs.readFileSync(new URL("reference/worklet.js", import.meta.url), "utf8");
new Function("AudioWorkletProcessor", "sampleRate", "registerProcessor", source)(
  AudioWorkletProcessor,
  FS,
  (_, c) => (Original = c),
);

const SOUND = {
  pops: 0.5,
  popRate: 1,
  popSub: 2,
  popSpread: 40,
  popCrack: 1,
  popThump: 1,
  popBang: 0,
  popPitch: 1,
  popBright: 1,
  popWhump: 1,
  popTone: 0.2,
  popEcho: 0.4,
  popEchoDist: 35,
  induction: "na",
  boost: 0.8,
  whine: 0.3,
  whinePitch: 1,
  lag: 0.6,
  bov: "vent",
  mguk: 0,
  gearWhine: 0,
  gearWhineOrder: 11,
  gearWhineOrderIn: 23,
  gearWhineIn: 0.3,
  idleRough: 1,
  camOverlap: 0,
  chamberGain: 0.5,
  bankBalance: 0,
  blowdownSharp: 0,
  flRate: 14,
  flPitch: 650,
  flPitchEnd: 130,
  flDur: 1.2,
  flHiss: 0.6,
  flLevel: 0.5,
};
const paramsFor = (car, scene, tunnel) => ({
  ...car,
  ...SOUND,
  ...car.sound,
  ...driveline(car),
  firing: firingOrder(car),
  banks: car.layout === "inline" ? 1 : 2,
  cycle: car.layout === "rotary" ? 1080 : 720,
  limCut: car.limCut ?? 0.06,
  brakeG: car.brakeG ?? 0.9 * car.grip,
  vtecRpm: car.vtec ?? 0,
  twoStep: !!car.twoStep,
  mic: 0.3,
  body: 2.5,
  room: 0.4,
  tunnel,
  scene,
  tractionControl: true,
  master: 1,
  clip: 0.15,
  cabin: car.openAir ? 0 : 0.5,
  wind: 1,
  openAir: !!car.openAir,
});
const idle = {
  throttle: 0,
  clutch: 1,
  brake: 0,
  gear: 0,
  ignition: true,
  starter: false,
  launch: 0,
};
const DRIVE = [
  [1.2, { starter: true }],
  [0.4, {}],
  [0.5, { throttle: 1 }],
  [0.4, {}],
  [0.3, { gear: 1, clutch: 0, throttle: 1, launch: 4000 }],
  [1, { gear: 1, clutch: 0.6, throttle: 1 }],
  [0.6, { gear: 2, throttle: 1 }],
  [0.6, { gear: 2 }],
  [0.4, { gear: 1, brake: 1 }],
  [0.4, { ignition: false }],
];
const drive = compare ? DRIVE : DRIVE.slice(0, 4);

ALL_CARS.forEach((car, i) => {
  const scene = ["none", "none", "flyby", "oval"][i % 4];
  const params = paramsFor(car, scene, i % 4 === 1);
  const original = compare && new Original();
  if (compare) original.port.onmessage({ data: { type: "params", params } });
  const port = new EngineSynth(FS, params);
  const a = [new Float32Array(128), new Float32Array(128)],
    b = [new Float32Array(128), new Float32Array(128)];
  let peak = 0,
    maxRpm = 0;
  for (const [seconds, change] of drive) {
    const controls = { ...idle, ...change, gear: Math.min(change.gear ?? 0, car.gears.length) };
    if (compare) original.port.onmessage({ data: { type: "controls", controls } });
    port.setControls(controls);
    for (let n = 0; n < (seconds * FS) / 128; n++) {
      if (compare) original.process([], [a]);
      port.process(b[0], b[1]);
      for (let c = 0; c < 2; c++)
        for (let k = 0; k < 128; k++) {
          if (!Number.isFinite(b[c][k])) assert.fail(`${car.name}: bad sample`);
          if (compare && b[c][k] !== a[c][k]) assert.fail(`${car.name}: differs from the original`);
          peak = Math.max(peak, Math.abs(b[c][k]));
        }
    }
    maxRpm = Math.max(maxRpm, port.getState().rpm);
  }
  assert(peak > 0.01, `${car.name}: silent`);
  assert(maxRpm > car.idleRpm * 0.8, `${car.name}: never started (${maxRpm | 0} rpm)`);
});

// Loading a module links its imports, so a missing file or export fails here.
let registered;
Object.assign(globalThis, {
  AudioWorkletProcessor,
  sampleRate: FS,
  registerProcessor: (name) => (registered = name),
});
await import("./worklet.js");
assert.equal(registered, "engine");
// The page scripts run straight away, so without a browser they must get as far as needing `document`.
await assert.rejects(import("./main.js"), /document is not defined/);
await assert.rejects(import("./phone.js"), /document is not defined/);

// The phone driver must start, launch, shift up and refuse a downshift that would over-rev.
{
  const car = ALL_CARS.find((c) => c.launchRpm && c.gears.length > 3);
  const synth = new EngineSynth(FS, paramsFor(car, "none", false));
  const driver = new Driver(car, (c) => synth.setControls(c), synth.getState());
  const out = [new Float32Array(128), new Float32Array(128)];
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      driver.update(1 / 60);
      for (let n = 0; n < FS / 60 / 128; n++) synth.process(...out);
      driver.state = synth.getState();
    }
  };
  driver.start();
  run(3);
  assert(driver.state.running, "phone: did not start");
  driver.toggleLaunch();
  run(2);
  assert(driver.launchArmed && driver.ctl.gear === 1, "phone: launch did not arm");
  driver.throttle = 1;
  run(4);
  assert(!driver.launchArmed && driver.state.speed > 8, "phone: launch did not finish");
  assert(driver.shift(1), "phone: upshift refused");
  run(8);
  assert.equal(driver.state.gear, 2);
  assert(!driver.shift(-1) && driver.denyFlash > 0, "phone: over-rev downshift allowed");
}

console.log(
  `ok: ${ALL_CARS.length} cars ${compare ? "match the original sample for sample" : "start and run"}`,
);
