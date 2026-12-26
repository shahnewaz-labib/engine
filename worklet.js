// Ported with permission from keir.is/revving by @probabletrain (https://x.com/probabletrain).
import { EngineSynth } from "./synth.js";
class EngineProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.synth = null;
    this.blocks = 0;
    this.port.onmessage = (e) => {
      let t = e.data;
      if (t.type === "params") {
        if (this.synth) {
          this.synth.setParams(t.params, t.swap);
        } else {
          this.synth = new EngineSynth(sampleRate, t.params);
        }
      } else {
        if (t.type === "controls" && this.synth) {
          this.synth.setControls(t.controls);
        }
      }
    };
  }
  process(e, t) {
    let n = t[0];
    if (!n || n.length === 0) {
      return true;
    }
    if (!this.synth) {
      for (let r of n) {
        r.fill(0);
      }
      return true;
    }
    this.synth.process(n[0], n[1] ?? n[0]);
    for (let r = 2; r < n.length; r++) {
      n[r].set(n[r & 1]);
    }
    if (++this.blocks % 4 === 0) {
      this.port.postMessage({ type: "state", state: this.synth.getState() });
    }
    return true;
  }
}
registerProcessor("engine", EngineProcessor);
