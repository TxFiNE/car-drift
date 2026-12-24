# REAL DRIVE

A 3D open-world driving game built with Three.js, running entirely on **GitHub Pages**.
It loads **your own** `map.glb` and `car.glb`. No substitute geometry is ever generated.

## Your two model files (required)

Place your files here, with these exact lowercase names:

    assets/models/map.glb   (your environment)
    assets/models/car.glb   (your player vehicle)

The game normalizes scale, orientation and ground alignment automatically.
If the car faces backwards: **Garage > MODEL FIT > Flip forward axis**.
If the car is the wrong size: **Garage > CAR SCALE**. Both persist locally.

## Deploy to GitHub Pages

1. Create a repository and upload ALL files, preserving the folder structure.
   Make sure both GLB files are committed (prefer keeping GLBs under 100 MB).
2. Repo **Settings > Pages > Source: Deploy from a branch**, Branch `main`, folder `/ (root)`. Save.
3. Wait about 1 minute, then open `https://USERNAME.github.io/REPO/`.
4. Paths are relative and `.nojekyll` is included, so subdirectory deployment works.

**Do not open index.html via file://** because ES modules require HTTP.
Local testing: run `python -m http.server 8080` in the project folder, then open
`http://localhost:8080`, or use VS Code Live Server.

## Controls

| Input | Action |
|---|---|
| W / Up | Accelerate |
| S / Down | Brake, then reverse |
| A / Left, D / Right | Steer |
| SPACE | Handbrake / drift |
| C | Cycle camera (chase, cockpit, hood, bumper, free orbit) |
| L | Headlights |
| R | Reset vehicle |
| ESC | Pause |
| F3 | Debug overlay |
| M | Mute |
| Mouse drag / wheel | Orbit / zoom in free-orbit camera |
| Gamepad | Left stick steer, RT accel, LT brake, A handbrake, Y camera, B reset, Start pause |
| Touch | On-screen steering, pedals, handbrake (auto on mobile) |

## Modes

- **Free Roam**: explore the whole map, trip odometer, reset anywhere.
- **Drift**: slip-angle scoring, multiplier x1 to x5, bank on clean exit,
  lose the chain on hard impact. Tire smoke + persistent skid marks.
- **Drag Race**: 201 / 402 / 804 m along your spawn heading. Light tree,
  false-start detection, reaction time, live timer, trap speed, best-time records.

## Verification

Open `https://USERNAME.github.io/REPO/?selftest=1`. An automated runtime test
drives the car and reports PASS/FAIL for: both GLB loads, spawn placement,
acceleration, steering, braking, reverse, handbrake slip, reset, all 5 cameras,
drift scoring, drag countdown, GO transition, finish detection, results screen.
Results also print via console.table. F3 shows live physics telemetry.

Runtime behavior was NOT verified in the delivery environment (no browser/GPU);
the self-test exists so every claim is verifiable on your machine in about 20 seconds.

## Performance (Intel UHD / 8 GB target)

- Fixed 120 Hz physics, render-decoupled accumulator with spiral guard.
- Collision rays traverse a uniform grid over your map triangles.
- Minimap baked once from a real top-down render of your map.
- Pooled particles (220 smoke points, 900 instanced skids).
- Presets Low to Ultra; start with Medium, lower RESOLUTION SCALE first if FPS dips.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Asset load failure screen | Check exact paths/case; commit GLBs; do not use file:// |
| Car faces backwards | Garage > Flip forward axis |
| Car too big/small | Garage > CAR SCALE |
| Car spawns floating/sunk | Garage > SPAWN HEIGHT OFFSET, then Pause > SET SPAWN HERE |
| Low FPS | Settings > Low preset, resolution scale 70%, shadows off |