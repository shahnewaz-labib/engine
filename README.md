# engine

Live at https://engine.kurohane.xyz

Browser engine-sound synth: no samples, every sound is a cylinder firing into a pipe.
Ported with permission from [keir.is/revving](https://keir.is/revving) by [@probabletrain](https://x.com/probabletrain).

![The desktop dash: a Ferrari 458 at 8,279 rpm in second gear](docs/desktop.png)

<img src="docs/phone.png" width="260" alt="The phone version: a Nissan GT-R in the middle of a launch" />

    npm start   # then open http://localhost:8137
    npm test              # fast health check
    npm run test:original # compares with the original, sample for sample (a few minutes)

- `synth.js`: the engine: combustion, driveline, pipes, turbo, room
- `worklet.js`: runs the synth on the audio thread
- `cars.js`: car specs and firing-order calculation
- `engine-view.js`, `dash.js`: the 3D engine drawing and the dashboard
- `main.js`: controls, gearbox, launch, recording
- `phone.html`, `phone.js`, `phone-driver.js`, `phone-dash.js`: the phone version. Phones and windows under
  1000 px go there by themselves; `?desktop` and `?mobile` override that
- `reference/worklet.js`: the original engine, used only by the test

## How it works

There are no recordings. `synth.js` simulates the engine once per audio sample (48,000 times a second at
48 kHz) on the browser's audio thread, and what comes out of the simulated pipes is the sound.

1. **Crank.** The crank angle advances with the revs. Each cylinder fires at its own angle, worked out in
   `cars.js` from the layout, bank angle and crank type. That spacing gives an engine its character: even
   gaps sing, uneven gaps burble. The pitch follows from it too: a V8 at 9,000 rpm fires 600 times a second.
2. **Exhaust pulse.** Firing sets the cylinder pressure, which falls as the piston goes down. When the
   exhaust valve opens, what is left escapes as a short burst, with a little random variation and noise.
3. **Pipes.** The burst goes through a header, a collector, a muffler and a tailpipe. Each is a delay line
   as long as the time sound needs to travel down the pipe and back, with part of the signal fed back, so
   pipe lengths in metres decide which notes ring. Soft clipping adds the rasp at full throttle.
4. **Torque and driveline.** The same cylinder pressure also turns the crank. Friction, the clutch, the
   gearbox, tyre grip and air drag act on it, so the revs, limiter, wheelspin and shifts come from the
   physics and are heard, not triggered as effects.
5. **Everything else.** Intake noise, turbo and supercharger whine, blow-off valve, gear whine, pops on
   the overrun, wind and tyres are added, then the cabin, room or tunnel. Flyby delays the sound by the
   distance to the microphone, which gives the Doppler shift by itself.

The page and the audio thread only exchange messages: the page sends the pedals, gear and car settings,
and the synth sends back revs, speed and which cylinders fired. The drawings are made from those, so each
flash is a cylinder that really fired.

## Deploy

    git push

Pushing `main` runs the health check on horlicks. If it fails, the push is rejected and the live site stays
as it is. If it passes, https://engine.kurohane.xyz switches to the new version, and switches back if
that version does not load. To undo a deploy: `git revert HEAD && git push`.

The hooks are `deploy/pre-receive` and `deploy/post-receive`. Pushing does not update them; after an
edit, run `scp deploy/*-receive horlicks:Projects/engine.git/hooks/`.
