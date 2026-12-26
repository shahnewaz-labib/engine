// Ported with permission from keir.is/revving by @probabletrain (https://x.com/probabletrain).
import {
  loadCar,
  ALL_CARS,
  firingOrder,
  DEFAULT_LIM_CUT,
  driveline,
  listCars,
  saveCar,
  gearbox,
  volumeToGain,
  loadVolume,
  saveVolume,
} from "./cars.js";
import { mapRpm } from "./synth.js";
import { Dash } from "./dash.js";

function mount(root) {
  let byId = (e) => root.querySelector("#".concat(e));
  let cleanups = [];
  let disposed = false;
  let savedCar =
    loadCar() ?? ALL_CARS.find((t) => t.name === "Toyota Supra MkIV (2JZ-GTE)") ?? ALL_CARS[0];
  let car = { ...savedCar, gears: [...savedCar.gears] };
  let mic = 0.3;
  let body = 2.5;
  let room = 0.4;
  let tunnel = false;
  let scene = "none";
  let tractionControl = true;
  let drive = 1;
  let clip = 0.15;
  let cabin = 0.5;
  let wind = 1;
  let sound = {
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
  let CAR_SLIDERS = [
    "cylinders",
    "bankAngle",
    "redline",
    "idleRpm",
    "peakTorque",
    "inertia",
    "headerLength",
    "collectorLength",
    "tailLength",
    "muffler",
    "valveRpm",
    "valveCold",
    "chamber",
    "intakeLength",
    "mass",
    "finalDrive",
  ];
  let formatters = {
    bankAngle: (t) => `${t}°`,
    redline: (t) => `${t}`,
    idleRpm: (t) => `${t}`,
    peakTorque: (t) => `${t} Nm`,
    inertia: (t) => `${t.toFixed(3)}`,
    headerLength: (t) => `${t.toFixed(2)} m`,
    collectorLength: (t) => `${t.toFixed(2)} m`,
    tailLength: (t) => `${t.toFixed(2)} m`,
    muffler: (t) => (t < 0.05 ? "straight" : t.toFixed(2)),
    valveRpm: (t) => `${t}`,
    valveCold: (t) => `${t} s`,
    chamber: (t) => `${Math.round(343 / (2 * t))} Hz`,
    intakeLength: (t) => `${t.toFixed(2)} m`,
    mass: (t) => `${t} kg`,
    finalDrive: (t) => t.toFixed(2),
  };
  let firing = firingOrder(car);
  function sendParams(swap = false) {
    if (
      car.cylinders > 1 &&
      car.layout !== "inline" &&
      car.cylinders % 2 == 1 &&
      car.crank !== "even"
    ) {
      car.crank = "even";
    }
    firing = firingOrder(car);
    if (synthNode) {
      synthNode.port.postMessage({
        type: "params",
        params: {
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
          twoStep: car.twoStep ?? false,
          drag: car.drag,
          downforce: car.downforce,
          ...sound,
          mic: mic,
          body: body,
          room: room,
          tunnel: tunnel,
          scene: scene,
          tractionControl: tractionControl,
          master: drive,
          clip: clip,
          cabin: car.openAir ? 0 : cabin,
          wind: wind * (car.sound?.wind ?? 1),
          openAir: !!car.openAir,
        },
        swap,
      });
    }
    (function () {
      for (let i of CAR_SLIDERS) {
        byId(i).value = String(car[i]);
        let s = root.querySelector("#".concat(i, "-val"));
        if (s) {
          s.textContent = (formatters[i] ?? String)(car[i]);
        }
      }
      byId("layout").value = car.layout;
      byId("crank").value = car.crank;
      byId("limiter").value = car.limiter;
      byId("valve").value = car.valve;
      byId("bankAngle").disabled = car.layout !== "v";
      if (car.layout === "inline" && car.crank === "shared") {
        byId("crank").value = "even";
      }
    })();
    (function () {
      let i = car.name.replace(/\s*\(.*\)\s*$/, "");
      let s = car.name.match(/\((.*)\)/)?.[1] ?? "";
      byId("carname").textContent = i;
      byId("carspec").textContent = [
        s,
        car.layout === "rotary"
          ? `${layoutName(car)} wankel`
          : `${layoutName(car)}`
              .concat(car.layout === "v" ? " ".concat(car.bankAngle, "\xb0") : "", " ")
              .concat(
                car.crank === "cross"
                  ? "crossplane"
                  : car.crank === "shared"
                    ? "shared-pin"
                    : "even-fire",
              ),
        `${sound.induction === "na" ? "n/a" : sound.induction}`,
        `${car.redline} rpm`,
      ]
        .filter(Boolean)
        .join(" \xb7 ");
      for (let t of Array.from(carList.children)) {
        t.classList.toggle("on", t.dataset.name === car.name);
      }
    })();
  }
  let layoutName = (t) =>
    t.layout === "rotary"
      ? `${t.cylinders}-rotor`
      : t.cylinders === 1
        ? "single"
        : `${t.layout === "inline" ? "I" : t.layout === "flat" ? "F" : "V"}`.concat(t.cylinders);
  let carList = byId("carlist");
  carList.replaceChildren();
  let cars = listCars();
  byId("carcount").textContent = `${cars.length}`;
  for (let t of cars) {
    let e = document.createElement("button");
    e.dataset.name = t.name;
    e.dataset.search = `${t.name} `
      .concat(layoutName(t), " ")
      .concat(t.sound?.induction ?? "")
      .toLowerCase();
    let i = document.createElement("b");
    i.textContent = layoutName(t);
    let s = document.createElement("span");
    s.textContent = t.name;
    let l = document.createElement("small");
    l.textContent = `${t.redline}`;
    e.append(i, s, l);
    e.onclick = () => {
      selectCar(t.name);
      closePicker();
    };
    carList.appendChild(e);
  }
  let picker = byId("picker");
  let carFilter = byId("carfilter");
  function openPicker() {
    keys.clear();
    picker.hidden = false;
    carFilter.value = "";
    filterCars();
    carFilter.focus();
  }
  function closePicker() {
    picker.hidden = true;
    carFilter.blur();
  }
  function filterCars() {
    let t = carFilter.value.trim().toLowerCase();
    for (let e of Array.from(carList.children)) {
      e.hidden = !!t && !t.split(/\s+/).every((t) => e.dataset.search.includes(t));
    }
  }
  function stepCar(t) {
    let e = Math.max(
      0,
      cars.findIndex((t) => t.name === car.name),
    );
    selectCar(cars[(e + t + cars.length) % cars.length].name);
  }
  carFilter.oninput = filterCars;
  carFilter.onkeydown = (t) => {
    if (t.key === "Escape") {
      closePicker();
    }
    if (t.key === "Enter") {
      let t = Array.from(carList.children).find((t) => !t.hidden);
      if (t) {
        t.click();
      }
    }
    t.stopPropagation();
  };
  picker.onclick = (t) => {
    if (t.target === picker) {
      closePicker();
    }
  };
  byId("carbtn").onclick = openPicker;
  byId("carall").onclick = openPicker;
  byId("carprev").onclick = () => stepCar(-1);
  byId("carnext").onclick = () => stepCar(1);
  let SOUND_DEFAULTS = {
    induction: "na",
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
    bov: "vent",
  };
  function applySound(e) {
    Object.assign(sound, e);
    for (let t of [
      "pops",
      "popRate",
      "popSub",
      "popSpread",
      "popCrack",
      "popThump",
      "popBang",
      "popPitch",
      "popBright",
      "popWhump",
      "popTone",
      "popEcho",
      "popEchoDist",
      "boost",
      "whine",
      "whinePitch",
      "lag",
      "mguk",
    ]) {
      byId(t).value = String(sound[t]);
      byId(`${t}-val`).textContent = sound[t].toFixed(2);
    }
    byId("induction").value = sound.induction;
    byId("bov").value = sound.bov;
    root.dataset.induction = sound.induction;
  }
  function showCabin() {
    byId("cabin").disabled = !!car.openAir;
    byId("cabin-val").textContent = car.openAir
      ? "open air"
      : cabin === 0
        ? "off"
        : cabin.toFixed(2);
  }
  function selectCar(t) {
    let e = ALL_CARS.find((e) => e.name === t);
    let i = car;
    car = { ...e, gears: [...e.gears] };
    saveCar(e.name);
    applySound({ ...SOUND_DEFAULTS, ...e.sound });
    showCabin();
    if (controls.gear > car.gears.length) {
      controls.gear = car.gears.length;
    }
    if (controls.gear > 0 && state.speed > 1) {
      let t = mapRpm(state.rpm, i, car);
      let e = car.gears.length;
      let s = 1 / 0;
      for (let i = 1; i <= car.gears.length; i++) {
        let a = rpmInGear(i);
        if (!(a > car.redline || Math.abs(a - t) >= s)) {
          e = i;
          s = Math.abs(a - t);
        }
      }
      controls.gear = e;
    }
    launchArmed = false;
    launching = false;
    controls.launch = 0;
    sendParams(true);
    updateControls(0);
  }
  applySound({ ...SOUND_DEFAULTS, ...car.sound });
  showCabin();
  for (let t of CAR_SLIDERS) {
    byId(t).oninput = (e) => {
      let i = Number(e.target.value);
      if (Number.isFinite(i)) {
        car[t] = t === "cylinders" ? Math.max(1, Math.min(16, Math.round(i))) : i;
        sendParams();
      }
    };
  }
  byId("layout").onchange = (t) => {
    car.layout = t.target.value;
    if (car.layout === "flat") {
      car.bankAngle = 180;
    } else {
      if (car.layout === "v" && car.bankAngle === 180) {
        car.bankAngle = 90;
      }
    }
    sendParams();
  };
  byId("crank").onchange = (t) => {
    car.crank = t.target.value;
    sendParams();
  };
  byId("valve").onchange = (t) => {
    car.valve = t.target.value;
    sendParams();
  };
  byId("limiter").onchange = (t) => {
    car.limiter = t.target.value;
    sendParams();
  };
  byId("mic").oninput = (t) => {
    mic = Number(t.target.value);
    byId("mic-val").textContent = mic < 0.33 ? "tail" : mic < 0.66 ? "mixed" : "bay";
    sendParams();
  };
  byId("body").oninput = (t) => {
    body = Number(t.target.value);
    byId("body-val").textContent = body.toFixed(2);
    sendParams();
  };
  byId("room").oninput = (t) => {
    room = Number(t.target.value);
    byId("room-val").textContent = room.toFixed(2);
    sendParams();
  };
  for (let t of [
    "pops",
    "popRate",
    "popSub",
    "popSpread",
    "popCrack",
    "popThump",
    "popBang",
    "popPitch",
    "popBright",
    "popWhump",
    "popTone",
    "popEcho",
    "popEchoDist",
    "boost",
    "whine",
    "whinePitch",
    "lag",
    "mguk",
    "flRate",
    "flPitch",
    "flPitchEnd",
    "flDur",
    "flHiss",
    "flLevel",
  ]) {
    byId(t).oninput = (e) => {
      sound[t] = Number(e.target.value);
      byId(`${t}-val`).textContent = sound[t].toFixed(2);
      sendParams();
    };
  }
  function toggleScene(t) {
    scene = scene === t ? "none" : t;
    byId("flyby").classList.toggle("on", scene === "flyby");
    byId("oval").classList.toggle("on", scene === "oval");
    byId("flyexit").hidden = scene === "none";
    byId("flyexit").textContent = scene === "oval" ? "exit oval (O)" : "exit flyby (F)";
    sendParams();
  }
  byId("induction").onchange = (e) => {
    sound.induction = e.target.value;
    root.dataset.induction = sound.induction;
    sendParams();
  };
  byId("bov").onchange = (t) => {
    sound.bov = t.target.value;
    sendParams();
  };
  root.dataset.induction = sound.induction;
  byId("tc").onchange = (t) => {
    tractionControl = t.target.checked;
    sendParams();
  };
  byId("flyby").onclick = () => toggleScene("flyby");
  byId("oval").onclick = () => toggleScene("oval");
  byId("flyexit").onclick = () => toggleScene(scene);
  byId("tunnel").onchange = (t) => {
    tunnel = t.target.checked;
    sendParams();
  };
  byId("cabin").oninput = (t) => {
    cabin = Number(t.target.value);
    byId("cabin-val").textContent = cabin === 0 ? "off" : cabin.toFixed(2);
    sendParams();
  };
  byId("wind").oninput = (t) => {
    wind = Number(t.target.value);
    byId("wind-val").textContent = wind === 0 ? "off" : wind.toFixed(2);
    sendParams();
  };
  byId("clip").oninput = (t) => {
    clip = Number(t.target.value);
    byId("clip-val").textContent = clip === 0 ? "off" : clip.toFixed(2);
    sendParams();
  };
  byId("master").oninput = (t) => {
    drive = Number(t.target.value);
    byId("master-val").textContent = drive.toFixed(2);
    sendParams();
  };
  byId("master-val").textContent = drive.toFixed(2);
  let controls = {
    throttle: 0,
    clutch: 1,
    brake: 0,
    gear: 0,
    ignition: false,
    starter: false,
    launch: 0,
  };
  let launchArmed = false;
  let shiftDenied = 0;
  let launching = false;
  let launchRpmSmooth = 0;
  let launchRpmPrev = 0;
  let launchTime = 0;
  let launchHookRpm = 0;
  let lastControls = "";
  let keys = new Set();
  let hasShiftedUp = false;
  let audioReady = false;
  let shiftTimer = 0;
  let clutchPos = 0;
  let downshifting = false;
  let shiftSettling = false;
  let clutchTarget = 1;
  let engageTime = 0.6;
  let crankTimer = 0;
  let flareTimer = 0;
  let state = {
    valveOpen: true,
    hiCam: false,
    missed: 0,
    rpm: 0,
    speed: 0,
    gear: 0,
    load: 0,
    running: false,
    cut: false,
    slip: 0,
    shaftT: 0,
    twist: 0,
    clutch: 1,
    crank: 0,
    fired: 0,
    boost: 0,
    turbo: 0,
    bov: 0,
    pops: 0,
    popSize: 0,
    tc: false,
    wheelspin: false,
    ers: 0,
    scene: "none",
    carX: 0,
    carY: 0,
    carH: 0,
    lap: 0,
  };
  let flash = new Float32Array(16);
  function shift(t) {
    let e = Math.max(0, Math.min(car.gears.length, controls.gear + t));
    if (e !== controls.gear) {
      if (t < 0 && e > 0 && rpmInGear(e) > 1.02 * car.redline) {
        shiftDenied = 0.5;
        return;
      }
      controls.gear = e;
      if (byId("autoclutch").checked) {
        shiftTimer = (downshifting = t < 0 && e > 0 && state.speed > 1) ? 0.7 : gearbox(car).shift;
        engageTime = state.speed > 1 ? Math.min(0.18, gearbox(car).engage) : gearbox(car).engage;
        shiftSettling = state.speed > 1;
      }
      if (t > 0 && e > 1) {
        hasShiftedUp = true;
      }
    }
  }
  function toggleTune() {
    let e = root.classList.toggle("tuning");
    byId("tune").classList.toggle("on", e);
  }
  function setIgnition(t) {
    controls.ignition = t;
    if (!t) {
      crankTimer = 0;
      controls.starter = false;
    }
  }
  byId("tune").onclick = toggleTune;
  let engineButton = byId("engine");
  let enginePressedAt = 0;
  function pressEngine() {
    if (state.running && controls.ignition) {
      setIgnition(false);
      return;
    }
    setIgnition(true);
    controls.starter = true;
    enginePressedAt = performance.now();
  }
  function releaseEngine() {
    if (enginePressedAt) {
      controls.starter = false;
      if (performance.now() - enginePressedAt < 300 && !state.running) {
        crankTimer = 3;
      }
      enginePressedAt = 0;
    }
  }
  engineButton.onpointerdown = (t) => {
    t.preventDefault();
    pressEngine();
  };
  engineButton.onpointerup = releaseEngine;
  engineButton.onpointerleave = releaseEngine;
  setIgnition(true);
  let keyHints = Array.from(root.querySelectorAll("[data-k]"));
  for (let t of keyHints) {
    let e = t.dataset.k;
    t.onpointerdown = (t) => {
      t.preventDefault();
      keys.add(e);
      if (e === "e") {
        shift(1);
      }
      if (e === "q") {
        shift(-1);
      }
    };
    t.onpointerup = t.onpointerleave = () => keys.delete(e);
  }
  let isTextInput = (t) =>
    t instanceof HTMLInputElement && (t.type === "number" || t.type === "text");
  for (let e of Array.from(root.querySelectorAll("input[type=range]"))) {
    e.addEventListener("pointerup", () => setTimeout(() => e.blur(), 0));
    e.addEventListener("change", () => e.blur());
  }
  root.addEventListener("change", (t) => t.target.blur());
  root.addEventListener("click", (t) => {
    let e = t.target.closest("button, input[type=checkbox]");
    if (e) {
      e.blur();
    }
  });
  let onKeyDown = (e) => {
    if (
      isTextInput(e.target) ||
      ((e.key === " " || e.key.startsWith("Arrow")) && e.preventDefault(), e.repeat)
    ) {
      return;
    }
    let i = e.key.toLowerCase();
    keys.add(i);
    if (i === "e" || i === "arrowright") {
      shift(1);
    }
    if (i === "q" || i === "arrowleft") {
      shift(-1);
    }
    if (i === "i") {
      setIgnition(!controls.ignition);
    }
    if (i === "l") {
      toggleLaunch();
    }
    if (i === "enter") {
      pressEngine();
    }
    if (i === "f") {
      toggleScene("flyby");
    }
    if (i === "o") {
      toggleScene("oval");
    }
    if (i === "t") {
      let t = byId("tunnel");
      t.checked = !t.checked;
      t.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (i === "r") {
      toggleRecording();
    }
    if (i === "c") {
      e.preventDefault();
      openPicker();
    }
    if (i === "[") {
      stepCar(-1);
    }
    if (i === "]") {
      stepCar(1);
    }
    if (i === "escape" && root.classList.contains("tuning")) {
      toggleTune();
    }
  };
  let onKeyUp = (t) => {
    let e = t.key.toLowerCase();
    if (isTextInput(t.target)) {
      return void keys.delete(e);
    }
    keys.delete(e);
    if (e === "enter") {
      releaseEngine();
    }
  };
  let clearKeys = () => keys.clear();
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", clearKeys);
  cleanups.push(() => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", clearKeys);
  });
  let hiddenTimer = 0;
  let hiddenAt = 0;
  let onVisibility = () => {
    if (document.hidden) {
      keys.clear();
      controls.throttle = 0;
      controls.brake = 0;
      throttleHeld = false;
      brakeHeld = false;
      padThrottle = false;
      padBrake = false;
      padClutch = false;
      launchArmed = false;
      launching = false;
      controls.launch = 0;
      hiddenAt = performance.now();
      if (!hiddenTimer) {
        hiddenTimer = window.setInterval(() => {
          let t = performance.now();
          updateControls(Math.min(1, (t - hiddenAt) / 1e3));
          hiddenAt = t;
          checkAudioClock();
        }, 250);
      }
    } else {
      clearInterval(hiddenTimer);
      hiddenTimer = 0;
      if (audioReady && audio?.state === "suspended") {
        audio.resume();
      }
      checkAudioClock();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);
  cleanups.push(() => {
    document.removeEventListener("visibilitychange", onVisibility);
    clearInterval(hiddenTimer);
  });
  let wallClock = Date.now();
  let audioClock = 0;
  let restarting = false;
  function checkAudioClock() {
    if (!audio || !audioReady) {
      return;
    }
    let t = (Date.now() - wallClock) / 1e3;
    let e = audio.currentTime - audioClock;
    wallClock = Date.now();
    audioClock = audio.currentTime;
    if (t > 2 && t - e > 1.5) {
      restartAudio();
    }
  }
  async function restartAudio() {
    let t = audio;
    if (t && !restarting && t.state === "running") {
      restarting = true;
      try {
        await t.suspend();
        await t.resume();
      } finally {
        restarting = false;
        audioClock = t.currentTime;
        wallClock = Date.now();
      }
    }
  }
  let onDeviceChange = () => void restartAudio();
  navigator.mediaDevices?.addEventListener("devicechange", onDeviceChange);
  cleanups.push(() => {
    return navigator.mediaDevices?.removeEventListener("devicechange", onDeviceChange);
  });
  let padButtons = [];
  let padThrottle = false;
  let padBrake = false;
  let padClutch = false;
  function startFlareRpm() {
    return car.startFlare ?? Math.max(1500, 2.1 * car.idleRpm);
  }
  function launchRpm() {
    return car.launchRpm ?? 0;
  }
  function rpmInGear(t = controls.gear) {
    return t === 0
      ? 0
      : ((state.speed / car.wheelRadius) * car.gears[t - 1] * car.finalDrive * 60) / (2 * Math.PI);
  }
  function toggleLaunch() {
    if (launchArmed) {
      launchArmed = false;
      launching = false;
      controls.launch = 0;
      return;
    }
    if (launchRpm() && !(state.speed > 1) && state.running) {
      launchArmed = true;
      launching = false;
      if (controls.gear === 0) {
        controls.gear = 1;
      }
    }
  }
  function updateControls(t) {
    let e = keys.has("w") || keys.has("arrowup");
    let i = keys.has("s") || keys.has("arrowdown");
    if (e) {
      controls.throttle = Math.min(1, controls.throttle + t / 0.18);
    } else {
      if (throttleHeld) {
        controls.throttle = Math.max(0, controls.throttle - t / 0.2);
      }
    }
    throttleHeld = e || (throttleHeld && controls.throttle > 0);
    if (i) {
      controls.brake = Math.min(1, controls.brake + t / 0.15);
    } else {
      if (brakeHeld) {
        controls.brake = Math.max(0, controls.brake - t / 0.15);
      }
    }
    brakeHeld = i || (brakeHeld && controls.brake > 0);
    (function (t) {
      let n = navigator.getGamepads?.()[0];
      if (!n) {
        return;
      }
      let o = (t) => {
        return !!n.buttons[t]?.pressed;
      };
      let r = n.buttons[7]?.value ?? 0;
      let c = n.buttons[6]?.value ?? 0;
      if (r > 0.02 || padThrottle) {
        controls.throttle = r;
        padThrottle = r > 0.02;
      }
      if (c > 0.02 || padBrake) {
        controls.brake = c;
        padBrake = c > 0.02;
      }
      if (o(5) && !padButtons[5]) {
        shift(1);
      }
      if (o(4) && !padButtons[4]) {
        shift(-1);
      }
      if (o(0) && !padButtons[0]) {
        setIgnition(true);
        crankTimer = 3;
      }
      padClutch = !!o(2);
      padButtons = n.buttons.map((t) => t.pressed);
    })(0);
    if (crankTimer > 0) {
      crankTimer -= t;
      controls.starter = true;
      if (state.running) {
        crankTimer = 0;
        controls.starter = false;
        flareTimer = startFlareRpm() ? 0.6 : 0;
      }
      if (crankTimer <= 0) {
        controls.starter = false;
      }
    }
    if (shiftDenied > 0) {
      shiftDenied -= t;
    }
    if (flareTimer > 0) {
      flareTimer -= t;
      if (state.rpm > startFlareRpm()) {
        flareTimer = 0;
      }
    }
    if (
      launchArmed &&
      (!launching &&
        controls.throttle > 0.5 &&
        state.clutch < 0.05 &&
        state.rpm > 0.8 * launchRpm() &&
        ((launching = true),
        (clutchPos = 0),
        (launchRpmSmooth = state.rpm),
        (launchRpmPrev = state.rpm),
        (launchTime = 0),
        (launchHookRpm = 0)),
      (controls.launch = launchRpm()),
      launching)
    ) {
      launchTime += t;
      let e = rpmInGear();
      let i = Math.min(
        0.95 * car.redline,
        launchRpm() + Math.max(0.45 * e, 0.08 * car.redline * launchTime),
      );
      if (launchHookRpm === 0 && e > 0.9 * i) {
        launchHookRpm = i;
      }
      let s = launchHookRpm || i;
      let a = launchHookRpm > 0 && e > 0.97 * launchHookRpm;
      controls.launch = a ? 0 : s;
      let h = Math.max(0.35, gearbox(car).engage);
      let l =
        (s -
          (launchRpmSmooth = Math.min(
            state.rpm,
            launchRpmSmooth + (state.rpm - launchRpmSmooth) * Math.min(1, t / 0.12),
          ))) /
        s;
      let o = Math.max(0, (launchRpmPrev - state.rpm) / s / t);
      launchRpmPrev = state.rpm;
      clutchPos = Math.max(
        0.1,
        Math.min(
          1,
          clutchPos +
            (a ? 1 / h : Math.max(-1 / 0.6, Math.min(1 / h, 10 * (0.105 - l) - 0.6 * o))) * t,
        ),
      );
      if ((a && clutchPos >= 0.98) || 3.6 * state.speed > 70) {
        launchArmed = false;
        launching = false;
        controls.launch = 0;
      }
    }
    let s = byId("launch");
    s.hidden = !launchRpm();
    s.classList.toggle("on", launchArmed);
    byId("launchlbl").textContent = launchArmed
      ? launching
        ? "go"
        : "launch ".concat(launchRpm())
      : "launch";
    let a = state.running
      ? state.speed > 1
        ? "only from a standstill"
        : ""
      : "engine not running";
    s.disabled = !launchArmed && a !== "";
    s.title = a || "hold ".concat(launchRpm(), " rpm, throttle to go (L)");
    let h =
      state.running && controls.ignition
        ? "running"
        : controls.starter || crankTimer > 0
          ? "cranking"
          : !controls.ignition && state.rpm > 150
            ? "stopping"
            : "start";
    if (engineButton.dataset.state !== h) {
      engineButton.dataset.state = h;
      byId("enginelbl").textContent =
        h === "running"
          ? "stop"
          : h === "cranking"
            ? "cranking…"
            : h === "stopping"
              ? "stopping…"
              : "start";
      engineButton.title =
        h === "running" ? "stop the engine (Enter)" : "tap to start, hold to crank (Enter)";
    }
    let o = 1;
    if (keys.has(" ") || padClutch) {
      o = 0;
    }
    if (launchArmed && !launching) {
      o = 0;
    }
    let r = 0;
    if (shiftTimer > 0 && ((shiftTimer -= t), (o = 0), downshifting && controls.gear > 0)) {
      let t = rpmInGear();
      if (t < car.redline) {
        r = Math.max(0, Math.min(1, (1.02 * t - state.rpm) / 800 + 0.15));
        if (Math.abs(state.rpm - t) < 0.03 * t) {
          shiftTimer = 0;
          engageTime = Math.min(0.12, gearbox(car).engage);
        }
      } else {
        downshifting = false;
      }
    }
    if (launching) {
      o = Math.min(o, clutchPos);
      clutchTarget = clutchPos;
    } else if (byId("autoclutch").checked && controls.gear > 0) {
      let e = 1.25 * car.idleRpm;
      let i = Math.max(
        0,
        Math.min(1, (Math.max(state.rpm, rpmInGear()) - e) / (0.25 * (car.redline - e))),
      );
      let s = i * i * (3 - 2 * i);
      clutchTarget = s;
      let a = engageTime;
      clutchPos += Math.max(-t / 0.05, Math.min(t / a, s - clutchPos));
      o = Math.min(o, clutchPos);
    } else {
      clutchPos = o;
    }
    controls.clutch = o;
    if (
      shiftSettling &&
      shiftTimer <= 0 &&
      (clutchPos >= clutchTarget - 0.02 || state.speed < 1 || keys.has(" ") || padClutch)
    ) {
      shiftSettling = false;
    }
    if (controls.gear === 0) {
      shiftSettling = false;
    }
    let c = shiftSettling
      ? r
      : Math.max(controls.throttle, r, flareTimer > 0 ? 0.55 : 0, launchArmed ? 1 : 0);
    let p = { ...controls, throttle: c };
    let u = JSON.stringify(p);
    if (u !== lastControls && synthNode) {
      synthNode.port.postMessage({ type: "controls", controls: p });
      lastControls = u;
    }
  }
  byId("launch").onclick = toggleLaunch;
  let throttleHeld = false;
  let brakeHeld = false;
  let synthNode = null;
  async function startAudio() {
    audio = new AudioContext({ latencyHint: "interactive" });
    let e = audio.resume(); // resolves once the context is running
    await audio.audioWorklet.addModule("./worklet.js");
    synthNode = new AudioWorkletNode(audio, "engine", { outputChannelCount: [2] });
    (analyser = audio.createAnalyser()).fftSize = 2048;
    analyser.smoothingTimeConstant = 0.6;
    spectrum = new Uint8Array(analyser.frequencyBinCount);
    wave = new Float32Array(analyser.fftSize);
    synthNode.connect(analyser);
    synthNode.port.onmessage = (t) => {
      if (t.data.type === "state") {
        state = t.data.state;
        for (let t = 0; t < 16; t++) {
          if (state.fired & (1 << t)) {
            flash[t] = 1;
          }
        }
        dash.onState(state, performance.now(), firing, car);
      }
    };
    (volumeNode = audio.createGain()).gain.value = volumeToGain(volume);
    synthNode.connect(volumeNode);
    volumeNode.connect(audio.destination);
    await e;
    sendParams();
    lastControls = "";
    wallClock = Date.now();
    audioClock = audio.currentTime;
  }
  let audio = null;
  let volumeNode = null;
  let recorder = null;
  let recordPending = false;
  let recordChunks = [];
  let recordStart = 0;
  let recordAudio = null;
  let RECORD_TYPES = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1,opus",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  async function captureTab() {
    let t = navigator.mediaDevices;
    if (!t?.getDisplayMedia) {
      return null;
    }
    try {
      let i = await t.getDisplayMedia({
        video: { frameRate: 60, width: { ideal: 3840 }, height: { ideal: 2160 } },
        audio: false,
        preferCurrentTab: true,
        selfBrowserSurface: "include",
        surfaceSwitching: "exclude",
        monitorTypeSurfaces: "exclude",
      });
      return i.getVideoTracks()[0] ?? null;
    } catch (t) {
      return null;
    }
  }
  async function steadySize(t) {
    let e = window;
    if (!e.MediaStreamTrackProcessor || !e.MediaStreamTrackGenerator) {
      return t;
    }
    let i = new e.MediaStreamTrackGenerator({ kind: "video" });
    let s = new OffscreenCanvas(2, 2);
    let a = s.getContext("2d", { alpha: false });
    let h = performance.now();
    let l = h;
    let n = 0;
    let o = 0;
    let r = false;
    return new Promise((c) => {
      let p = new TransformStream({
        transform(t, e) {
          let p = t.displayWidth;
          let d = t.displayHeight;
          let u = performance.now();
          if (!r) {
            if (p !== n || d !== o) {
              n = p;
              o = d;
              l = u;
            }
            if (u - l < 500 && u - h < 3e3) {
              return t.close();
            }
            r = true;
            s.width = n;
            s.height = o;
            c(i);
          }
          if (p === n && d === o) {
            return e.enqueue(t);
          }
          let f = Math.min(n / p, o / d);
          a.fillRect(0, 0, n, o);
          a.drawImage(t, (n - p * f) / 2, (o - d * f) / 2, p * f, d * f);
          e.enqueue(new VideoFrame(s, { timestamp: t.timestamp }));
          t.close();
        },
        flush: () => c(i),
      });
      new e.MediaStreamTrackProcessor({ track: t }).readable
        .pipeThrough(p)
        .pipeTo(i.writable)
        .catch(() => c(i));
    });
  }
  async function toggleRecording() {
    if (recorder) {
      recorder.stop();
      return;
    }
    if (recordPending || !audio || !synthNode || typeof MediaRecorder == "undefined") {
      return;
    }
    let t = RECORD_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    if (!t) {
      return;
    }
    recordPending = true;
    byId("reclbl").textContent = "share tab…";
    let e = await captureTab();
    let i = e != null ? e : byId("dash").captureStream(60).getVideoTracks()[0];
    let s = await steadySize(i);
    recordPending = false;
    if (!audio || !synthNode || i.readyState === "ended") {
      i.stop();
      byId("reclbl").textContent = "record";
      return;
    }
    recordAudio = audio.createMediaStreamDestination();
    synthNode.connect(recordAudio);
    let a = new MediaStream([s, ...recordAudio.stream.getAudioTracks()]);
    i.onended = () => recorder?.stop();
    let h = new MediaRecorder(a, {
      mimeType: t,
      videoBitsPerSecond: 16e6,
      audioBitsPerSecond: 256e3,
    });
    recordChunks = [];
    h.ondataavailable = (t) => {
      if (t.data.size) {
        recordChunks.push(t.data);
      }
    };
    h.onstop = () => {
      let e = t.startsWith("video/mp4") ? "mp4" : "webm";
      let s = new Blob(recordChunks, { type: t.split(";")[0] });
      let h = document.createElement("a");
      h.href = URL.createObjectURL(s);
      let n = car.name
        .replace(/\(.*$/, "")
        .trim()
        .replace(/[^a-z0-9]+/gi, "-")
        .toLowerCase();
      h.download = "revving-".concat(n, ".").concat(e);
      h.click();
      setTimeout(() => URL.revokeObjectURL(h.href), 1e4);
      for (let t of [i, ...a.getTracks()]) {
        t.stop();
      }
      if (synthNode) {
        synthNode.disconnect(recordAudio);
      }
      recordAudio = null;
      recorder = null;
      byId("record").classList.remove("on");
      byId("reclbl").textContent = "record";
    };
    h.start(1e3);
    recorder = h;
    recordStart = performance.now();
    byId("record").classList.add("on");
    byId("record").title = "recording "
      .concat(e ? "the tab" : "the dash only", " as ")
      .concat(t, " (R to stop)");
  }
  byId("record").onclick = () => void toggleRecording();
  let volume = loadVolume();
  let volumeInput = byId("volume");
  volumeInput.value = String(volume);
  volumeInput.oninput = () => {
    volume = Number(volumeInput.value);
    saveVolume(volume);
    if (volumeNode && audio) {
      volumeNode.gain.setTargetAtTime(volumeToGain(volume), audio.currentTime, 0.02);
    }
  };
  let starting = false;
  async function begin() {
    if (audio) {
      if (audio.state !== "running") {
        audio.resume();
      }
      return;
    }
    if (!starting) {
      starting = true;
      await startAudio();
      audioReady = true;
      window.removeEventListener("keydown", onFirstKey, true);
      byId("overlay").remove();
      setIgnition(true);
      crankTimer = 3;
    }
  }
  let onFirstKey = (t) => {
    if (!(t.metaKey || t.ctrlKey || t.altKey)) {
      t.preventDefault();
      t.stopPropagation();
      begin();
    }
  };
  window.addEventListener("keydown", onFirstKey, true);
  cleanups.push(() => window.removeEventListener("keydown", onFirstKey, true));
  byId("overlay").onclick = () => void begin();
  let dash = new Dash(byId("dash"));
  let onResize = () => dash.resize();
  window.addEventListener("resize", onResize);
  cleanups.push(() => window.removeEventListener("resize", onResize));
  let analyser = null;
  let spectrum = null;
  let wave = null;
  let neutralPeakRpm = 0;
  let coachHtml = "";
  let drivingTime = 0;
  let lastFrame = performance.now();
  sendParams();
  requestAnimationFrame(function t(e) {
    if (disposed) {
      return;
    }
    let i = Math.min(0.1, (e - lastFrame) / 1e3);
    lastFrame = e;
    for (let t = 0; t < 16; t++) {
      flash[t] = Math.max(0, flash[t] - i / 0.12);
    }
    checkAudioClock();
    updateControls(i);
    (function (t) {
      let i;
      if (analyser && spectrum) {
        analyser.getByteFrequencyData(spectrum);
      }
      if (analyser && wave) {
        analyser.getFloatTimeDomainData(wave);
      }
      dash.draw({
        cfg: car,
        induction: sound.induction,
        boostMax: sound.boost,
        state: state,
        ctl: { ...controls, launch: launchArmed ? launchRpm() : 0 },
        foot: controls.throttle,
        firing: firing,
        flash: flash,
        spectrum: spectrum,
        spectrumHz: analyser ? analyser.context.sampleRate / analyser.fftSize : 1,
        wave: wave,
        sampleRate: audio?.sampleRate ?? 48e3,
        denyFlash: shiftDenied,
        launch: launchArmed,
        tunnel: tunnel,
        dt: t,
      });
      if (state.gear === 0) {
        neutralPeakRpm = Math.max(neutralPeakRpm, state.rpm);
      }
      i = "";
      if (audioReady) {
        if (state.running || !(state.rpm > 150) || controls.ignition) {
          if (state.running || !(crankTimer <= 0) || controls.starter) {
            if (state.running) {
              if (controls.gear === 0 && neutralPeakRpm < 0.6 * car.redline) {
                i = "hold <kbd>W</kbd> to rev it";
              } else {
                if (controls.gear === 0) {
                  i = "<kbd>E</kbd> first gear, then hold <kbd>W</kbd>";
                } else {
                  if (!hasShiftedUp || state.speed < 8) {
                    i = "<kbd>E</kbd> up &nbsp;<kbd>Q</kbd> down &nbsp;<kbd>S</kbd> brake";
                  } else {
                    if (drivingTime < 6) {
                      i =
                        "<kbd>[</kbd><kbd>]</kbd> another engine &nbsp;<kbd>F</kbd> flyby &nbsp;<kbd>T</kbd> tunnel";
                    }
                  }
                }
              }
            } else {
              i = "<i>cranking…</i>";
            }
          } else {
            i = "<kbd>Enter</kbd> start the engine";
          }
        } else {
          i = "<i>running down…</i>";
        }
      } else {
        i = "";
      }
      if (hasShiftedUp && state.speed >= 8) {
        drivingTime += 1 / 60;
      }
      if (i !== coachHtml) {
        coachHtml = i;
        byId("coach").innerHTML = i;
        byId("coach").dataset.pulse = i.includes("hold <kbd>W") ? "1" : "0";
      }
      for (let s of keyHints) {
        let t = s.dataset.k;
        if (
          keys.has(t) ||
          (t === "w" && controls.throttle > 0.05) ||
          (t === "s" && controls.brake > 0.05) ||
          (t === " " && keys.has(" "))
        ) {
          s.dataset.down = "";
        } else {
          delete s.dataset.down;
        }
      }
      let s = [];
      if (controls.ignition) {
        if (controls.starter) {
          s.push("cranking");
        } else {
          if (audioReady && !state.running && state.rpm < 100 && crankTimer <= 0) {
            s.push("stalled");
          }
        }
      } else {
        s.push("ignition off");
      }
      if (state.cut) {
        s.push("rev limiter");
      }
      if (shiftDenied > 0) {
        s.push("downshift refused - would over-rev");
      }
      if (state.scene === "flyby") {
        s.push(
          state.carX < 0
            ? "flyby - mic ".concat(Math.round(-state.carX), " m ahead")
            : "flyby - ".concat(Math.round(state.carX), " m past the mic (toggle Flyby to reset)"),
        );
      }
      if (state.scene === "oval") {
        s.push("oval - lap ".concat(state.lap + 1));
      }
      if (state.tc) {
        s.push("traction control");
      }
      if (state.wheelspin) {
        s.push("wheelspin");
      }
      if (
        Math.abs(state.slip) > 5 &&
        state.clutch > 0.02 &&
        controls.gear > 0 &&
        !state.wheelspin
      ) {
        s.push("clutch slipping ".concat(Math.round((60 * state.slip) / (2 * Math.PI)), " rpm"));
      }
      byId("status").textContent = s.join("  \xb7  ");
    })(i);
    if (recorder) {
      let t = Math.floor((e - recordStart) / 1e3);
      byId("reclbl").textContent = "rec "
        .concat(Math.floor(t / 60), ":")
        .concat(String(t % 60).padStart(2, "0"));
    }
    requestAnimationFrame(t);
  });
  return () => {
    disposed = true;
    for (let t of cleanups) {
      t();
    }
    if (synthNode) {
      synthNode.disconnect();
    }
    if (!(audio == null)) {
      audio.close();
    }
  };
}
mount(document.querySelector(".root"));
