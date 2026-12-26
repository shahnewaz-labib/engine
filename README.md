# engine

Live at https://engine.kurohane.xyz

Browser engine-sound synth: no samples, every sound is a cylinder firing into a pipe.
Ported with permission from [keir.is/revving](https://keir.is/revving) by [@probabletrain](https://x.com/probabletrain).

    npm start   # then open http://localhost:8137
    npm test              # fast health check
    npm run test:original # compares with the original, sample for sample (a few minutes)

- `synth.js`: the engine: combustion, driveline, pipes, turbo, room
- `worklet.js`: runs the synth on the audio thread
- `cars.js`: car specs and firing-order calculation
- `engine-view.js`, `dash.js`: the 3D engine drawing and the dashboard
- `main.js`: controls, gearbox, launch, recording
- `reference/worklet.js`: the original engine, used only by the test

## Deploy

    git push

Pushing `main` runs the health check on horlicks. If it fails, the push is rejected and the live site stays
as it is. If it passes, https://engine.kurohane.xyz switches to the new version, and switches back if
that version does not load. To undo a deploy: `git revert HEAD && git push`.

The hooks are `deploy/pre-receive` and `deploy/post-receive`. Pushing does not update them; after an
edit, run `scp deploy/*-receive horlicks:Projects/engine.git/hooks/`.
