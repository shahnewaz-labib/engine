// Ported with permission from keir.is/revving by @probabletrain (https://x.com/probabletrain).
import {
  ALL_CARS,
  DEFAULT_LIM_CUT,
  driveline,
  firingOrder,
  listCars,
  loadCar,
  loadVolume,
  saveCar,
  saveVolume,
  volumeToGain,
} from "./cars.js";
import { Driver } from "./phone-driver.js";
import { PhoneDash } from "./phone-dash.js";

const byId = (id) => document.getElementById(id);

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
  popTone: 0,
  popEcho: 0,
  popEchoDist: 35,
  induction: "na",
  boost: 0.8,
  whine: 0.5,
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
  wind: 1,
};

const paramsFor = (car) => ({
  firing: firingOrder(car),
  banks: car.layout === "inline" ? 1 : 2,
  cycle: car.layout === "rotary" ? 1080 : 720,
  redline: car.redline,
  limiter: car.limiter,
  limCut: car.limCut ?? DEFAULT_LIM_CUT,
  idleRpm: car.idleRpm,
  peakTorque: car.peakTorque,
  inertia: car.inertia,
  headerLength: car.headerLength,
  headerSpread: car.headerSpread,
  collectorLength: car.collectorLength,
  tailLength: car.tailLength,
  muffler: car.muffler,
  valve: car.valve,
  valveRpm: car.valveRpm,
  valveCold: car.valveCold,
  chamber: car.chamber,
  intakeLength: car.intakeLength,
  gears: car.gears,
  finalDrive: car.finalDrive,
  mass: car.mass,
  wheelRadius: car.wheelRadius,
  grip: car.grip,
  brakeG: car.brakeG ?? 0.9 * car.grip,
  ...driveline(car),
  vtecRpm: car.vtec ?? 0,
  twoStep: false,
  drag: car.drag,
  downforce: car.downforce,
  mic: 0.3,
  body: 2.5,
  room: 0.4,
  tunnel: false,
  scene: "none",
  tractionControl: true,
  master: 1,
  clip: 0.15,
  cabin: car.openAir ? 0 : 0.5,
  openAir: !!car.openAir,
  ...SOUND,
  ...car.sound,
});

let car = loadCar() ?? ALL_CARS.find((c) => c.name === "Toyota Supra MkIV (2JZ-GTE)");
let state = { rpm: 0, speed: 0, gear: 0, load: 0, running: false, clutch: 1, crank: 0, boost: 0 };
const flash = new Float32Array(16);
let audio = null;
let synth = null;
let volumeNode = null;
let volume = loadVolume();
let lastControls = "";

const driver = new Driver(
  car,
  (controls) => {
    const json = JSON.stringify(controls);
    if (synth && json !== lastControls) {
      synth.port.postMessage({ type: "controls", controls });
      lastControls = json;
    }
  },
  state,
);
const vibrate = (pattern) => navigator.vibrate?.(pattern);
const sendParams = (swap = false) =>
  synth?.port.postMessage({ type: "params", params: paramsFor(car), swap });

// iPhones mute Web Audio with the silent switch unless the page also plays a media element,
// so loop 0.1 s of silence.
let silence = null;
function playSilence() {
  if (!silence) {
    const header = "UklGRmQGAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YUAG";
    silence = new Audio(`data:audio/wav;base64,${header.padEnd(2192, "A")}`);
    silence.loop = true;
    silence.volume = 0.01;
  }
  silence.play().catch(() => {});
}

async function startAudio() {
  playSilence();
  audio = new AudioContext({ latencyHint: "interactive" });
  const resumed = audio.resume();
  await audio.audioWorklet.addModule("./worklet.js");
  synth = new AudioWorkletNode(audio, "engine", { outputChannelCount: [2] });
  synth.port.onmessage = ({ data }) => {
    if (data.type !== "state") return;
    state = driver.state = data.state;
    for (let i = 0; i < 16; i++) if (state.fired & (1 << i)) flash[i] = 1;
  };
  volumeNode = audio.createGain();
  volumeNode.gain.value = volumeToGain(volume);
  synth.connect(volumeNode).connect(audio.destination);
  // Some phones leave resume() pending until another tap, so do not wait for it forever.
  await Promise.race([resumed, new Promise((done) => setTimeout(done, 1000))]);
  sendParams();
  lastControls = "";
}

const begin = byId("begin");
begin.onclick = async () => {
  begin.disabled = true;
  try {
    if (!audio) {
      begin.textContent = "starting…";
      await startAudio();
    } else {
      playSilence();
      audio.resume();
      await new Promise((done) => setTimeout(done, 300));
    }
    if (audio.state === "running") {
      byId("overlay").hidden = true;
      driver.start();
      return;
    }
    begin.textContent = "tap again";
    byId("audiostatus").textContent = `audio ${audio.state}`;
  } catch (error) {
    begin.textContent = "audio failed - tap to retry";
    byId("audiostatus").textContent = String(error);
    audio?.close();
    audio = synth = null;
  } finally {
    begin.disabled = false;
  }
};
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") audio?.resume();
});

const volumeInput = byId("volume");
volumeInput.value = String(volume);
volumeInput.oninput = () => {
  volume = Number(volumeInput.value);
  saveVolume(volume);
  volumeNode?.gain.setTargetAtTime(volumeToGain(volume), audio.currentTime, 0.02);
};

const picker = byId("preset");
picker.replaceChildren(...listCars().map((c) => new Option(c.name)));
picker.value = car.name;
picker.onchange = () => {
  car = ALL_CARS.find((c) => c.name === picker.value);
  saveCar(car.name);
  driver.setCar(car);
  sendParams(true);
  picker.blur();
};

const held = { throttle: false, brake: false };
for (const name of ["throttle", "brake"]) {
  const pedal = byId(name);
  const release = () => {
    held[name] = false;
    pedal.classList.remove("down");
  };
  pedal.onpointerdown = (e) => {
    e.preventDefault();
    pedal.setPointerCapture(e.pointerId);
    held[name] = true;
    pedal.classList.add("down");
  };
  pedal.onpointerup = pedal.onpointercancel = pedal.onlostpointercapture = release;
}
for (const [id, step] of [
  ["gup", 1],
  ["gdown", -1],
]) {
  const paddle = byId(id);
  paddle.onpointerdown = (e) => {
    e.preventDefault();
    paddle.classList.add("down");
    if (driver.shift(step)) vibrate(12);
    setTimeout(() => paddle.classList.remove("down"), 120);
  };
}
document.querySelector(".controls").oncontextmenu = (e) => e.preventDefault();
window.addEventListener("blur", () => (held.throttle = held.brake = false));

const launch = byId("launch");
const start = byId("start");
launch.onclick = () => driver.toggleLaunch();
start.onclick = () => driver.start();

const dash = new PhoneDash(byId("dash"));
let last = performance.now();
let wasCut = false;
let wasGo = false;
requestAnimationFrame(function frame(now) {
  const dt = Math.max(0.001, Math.min(0.1, (now - last) / 1000));
  last = now;
  for (let i = 0; i < 16; i++) flash[i] = Math.max(0, flash[i] - dt / 0.12);
  driver.throttle = held.throttle
    ? Math.min(1, driver.throttle + dt / 0.18)
    : Math.max(0, driver.throttle - dt / 0.2);
  driver.brake = held.brake
    ? Math.min(1, driver.brake + dt / 0.15)
    : Math.max(0, driver.brake - dt / 0.15);
  driver.update(dt);
  if (state.cut && !wasCut) vibrate(8);
  if (driver.launchGo && !wasGo) vibrate([30, 40, 30]);
  wasCut = state.cut;
  wasGo = driver.launchGo;

  dash.draw({ car, state, ctl: driver.ctl, flash, denyFlash: driver.denyFlash, dt });
  byId("gearlbl").textContent = driver.ctl.gear || "N";
  launch.classList.toggle("on", driver.launchArmed);
  launch.textContent = !driver.launchArmed
    ? "launch"
    : driver.launchGo
      ? "GO"
      : `launch ${driver.launchRpm}`;
  launch.hidden = !driver.launchRpm;
  launch.disabled = !driver.launchArmed && (!state.running || state.speed > 1);
  start.hidden = state.running || driver.starting;
  requestAnimationFrame(frame);
});
