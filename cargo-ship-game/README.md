# CARGO SHIP: BALANCE THE OCEAN

A complete 2D maritime physics, cargo management, and balance strategy browser game built with HTML5 Canvas, CSS3, ES6+ JavaScript, Matter.js, LocalStorage, and procedural Web Audio API.

## How to Play

1. Open `index.html` directly in any modern desktop web browser (or serve the `cargo-ship-game/` folder via a local HTTP server).
2. Click **Play Game** or **Level Selection** to choose one of 10 maritime missions.
3. **Drag and drop** containers from the port staging quay onto the cargo ship's deck using your mouse (or use keyboard crane controls: `Tab` / `Q` / `E` to select, `Space` / `Enter` to grab or release, `Arrow Keys` / `WASD` to move).
4. Monitor the **Ship Stability Meter**, **Left/Right Weight Distribution**, and **Tilt Angle** in real time. Keep the vessel balanced through calm seas, moderate swells, gales, and storms!

## Project Structure

```
cargo-ship-game/
  index.html
  style.css
  game.js
  physics.js
  ship.js
  container.js
  missions.js
  ui.js
  audio.js
  levels.js
  assets/
    images/
      emblem.svg
    lib/
      matter.min.js
    sounds/
    fonts/
  README.md
```

## Features

- **Real Matter.js Physics & Buoyancy**: Containers have distinct masses (8t–42t), dimensions, friction, and restitution, exerting real physical torque and draft on the vessel.
- **10 Progressive Levels & 5 Ship Classes**: Includes center-bridge split-hold vessels (`MV Pacific Horizon`) and storm flagship challenges (`MV Sovereign Sea`).
- **3 Difficulty Modes**: Easy, Medium, and Hard alter ocean wave intensity, stability limits, cargo variance, and timers.
- **Procedural Web Audio Engine**: Synthesized ocean ambiance, menu music, crane clicks, metallic collisions, warning klaxons, splashes, and sinking sound effects.
- **Saved Progress**: Unlocks, high scores, star ratings, and settings persist automatically via `localStorage`.
