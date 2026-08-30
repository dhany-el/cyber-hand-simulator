<div align="center">

# ⚡ CYBER HAND 3D SIMULATOR
### *Next-Gen Browser-Based AI Hand Tracking & 3D Interactive Multi-Game Engine*

[![Play Online](https://img.shields.io/badge/Play%20Online-Live%20Demo-00f0ff?style=for-the-badge&logo=google-chrome&logoColor=black)](https://dhany-el.github.io/cyber-hand-simulator/)
[![Three.js](https://img.shields.io/badge/Three.js-r128-black?style=for-the-badge&logo=three.js&logoColor=white)](https://threejs.org/)
[![MediaPipe](https://img.shields.io/badge/MediaPipe-Hands%20AI-00f0ff?style=for-the-badge&logo=google&logoColor=black)](https://developers.google.com/mediapipe)
[![WebGL](https://img.shields.io/badge/WebGL-2.0%20Hardware%20Accelerated-990000?style=for-the-badge&logo=webgl&logoColor=white)](https://www.khronos.org/webgl/)
[![Web Audio API](https://img.shields.io/badge/Web%20Audio-Procedural%20Synth-ff0055?style=for-the-badge&logo=audio)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
[![License: MIT](https://img.shields.io/badge/License-MIT-00ff66?style=for-the-badge)](LICENSE)

<p align="center">
  <b>Transform your standard webcam into a high-precision 6DoF spatial controller with zero external hardware or wearable sensors.</b>
</p>

### 🚀 **[👉 CLICK HERE TO PLAY LIVE DEMO IN BROWSER 👈](https://dhany-el.github.io/cyber-hand-simulator/)**

[🎮 Live Demo](#-live-demo--preview) • [✨ Key Features](#-features--capabilities) • [🕹️ Mini-Games](#-the-3-game-modes) • [📐 Architecture](#-system-architecture) • [🚀 Quickstart](#-installation--quickstart)

---

</div>

## 🌌 Overview

**Cyber Hand 3D Simulator** is an advanced, hardware-accelerated computer vision web application that merges **Google MediaPipe Hands AI**, **Three.js WebGL rendering**, and **procedural Web Audio synthesis** into a seamless, low-latency 60 FPS interactive experience.

Designed with a sleek cyberpunk aesthetic and responsive glassmorphism HUD, the system translates real-world hand positions and finger gestures into fully articulated 3D weapons, sports equipment, and skeletal robotic hands.

---

## ✨ Features & Capabilities

- 🖐️ **6DoF Optical Hand Tracking**: Real-time kinematic tracking calculating 3D position $(x, y, z)$, yaw, pitch, roll, and fingertip flexion.
- ✊ **Intelligent Gesture Recognition**: Dynamically differentiates between open palms (`✋`), gripping actions, and clenched fists (`✊`) with zero latency.
- 🧤 **3D Articulated Skeletal Hand Rigging**: A fully rigged 5-finger anatomical cyber glove whose fingers flex and extend in real-time matching the user's actual hand movement.
- 🎯 **Angry Birds-Style Parabolic Trajectory Aiming**: Real-time predictive physics arc forecasting ball flight paths with gravity compensation and target lock-on indicators.
- 🔊 **100% Procedural Web Audio Engine**: Zero external audio files (`.mp3`/`.wav`). All lightsaber hums, blade whooshes, aerodynamic smashes, catches, and bullseye chimes are synthesized on-the-fly using Web Audio API oscillators and gain envelopes.
- 🪞 **Seamless Dual Rendering Modes**:
  - **Augmented Reality (AR Mirror)**: Overlays 3D cyber equipment directly on your webcam video feed.
  - **Virtual 3D Cyber Dojo**: Enters an immersive 3D sci-fi arena with hexagonal columns and floating particle drift.
- ⚔️ **Customizable Equipment & Aura Colors**: 7 weapon types (Katana, Racket, Glove, Saber, Flame Blade, Frost Greatsword, Thunder Rapier) with 5 neon aura colorways.

---

## 🕹️ The 3 Game Modes

```
+-----------------------------------------------------------------------------------+
|                            CYBER HAND MULTI-GAME MODES                            |
+-------------------------+-------------------------------+-------------------------+
| 🍉 1. FRUIT SLICER 3D   | 🏸 2. BADMINTON SMASH 3D      | 🏀 3. CATCH & THROW 3D  |
+-------------------------+-------------------------------+-------------------------+
| • Aim with Open Palm ✋ | • Isometric Carbon Racket 🏸  | • Articulated Glove 🧤  |
| • Freeze & Slash on ✊  | • Aerodynamic Shuttlecock     | • Fist ✊ to Catch (+20)|
| • Real-time Juice FX    | • High-Velocity Smash Return  | • Aim with Dashed Arc 🎯|
| • 7 Exotic Fruit Types  | • Spatial Contact Physics     | • Open ✋ to Throw (+30)|
+-------------------------+-------------------------------+-------------------------+
```

### 1. 🍉 Fruit Slicer 3D
- Juicy 3D fruits (*Watermelons, Oranges, Apples, Bananas, Strawberries, Pineapples, Coconuts*) spawn and fall through the virtual airspace.
- **Gesture Mechanic**: Move your sword freely with an **open hand (`✋`)** to aim; **clench your fist (`✊`)** to lock the blade in position and trigger a high-energy stationary slice strike!
- **Physics**: Fruits split cleanly into 3D halves with directional juice splashes and combo multipliers.

### 2. 🏸 Cyber Badminton Smash 3D
- Shuttlecocks are served towards the player from deep within the 3D court with randomized high-arc trajectories.
- Equipped with a high-tension isometric cyber racket, players perform rapid physical swings to smash the shuttlecock back into the opponent's court.
- Aerodynamic cork-first alignment and collision shockwave particles.

### 3. 🏀 Cyber Ball Catch & Throw Simulator
- **Phase 1 (Catch 🧤)**: An opponent pitches dynamic cyber balls toward you. Clench your hand into a **fist (`✊`)** right as the ball arrives to magnetically lock it inside your palm (**+20 pts**).
- **Phase 2 (Throw 🎯)**: Once held, a dashed **Angry Birds-style parabolic trajectory arc** appears, predicting your throw trajectory in real-time. Aim at floating holographic target rings, then **open your hand (`✋`)** or thrust forward to launch the ball with explosive velocity (**+30 pts** on Bullseye)!

---

## 📐 System Architecture

```mermaid
graph TD
    A[Webcam Video Stream] --> B[MediaPipe Hands ML Pipeline]
    B --> C[Kinematic Extrapolation & Smoothing]
    C --> D{Gesture Classifier}
    
    D -->|Fist / Clench Detection| E[Hand State: Clenched ✊]
    D -->|Open Palm Detection| F[Hand State: Open ✋]
    
    E --> G[Three.js 3D Scene Engine]
    F --> G
    
    G --> H[Articulated Glove Rigging]
    G --> I[Blade / Racket Collisions]
    G --> J[Angry Birds Trajectory Predictor]
    
    I --> K[Procedural Web Audio Engine]
    J --> K
    
    K --> L[Canvas & Screen Output @ 60 FPS]
```

### Technical Highlights
- **Smoothing & Extrapolation**: Utilizes exponential moving average filtering and velocity extrapolation to guarantee zero perceptible jitter and fluid 60 FPS swings even during rapid movements.
- **Parabolic Math**: Trajectory guide computes $P(t) = P_0 + V_0 t + \frac{1}{2} g t^2$ across 30 sampled nodes, updating in real-time with lock-on target intersection detection.
- **Pure Client-Side**: No backend server processing or cloud API dependencies required for computer vision processing.

---

## 🎮 Live Demo & Preview

To run the live demo locally:
1. Ensure your webcam is connected.
2. Clone and launch with any local web server (or the included lightweight Python runner).

```bash
# 1. Clone repository
git clone https://github.com/dhany-el/cyber-hand-simulator.git
cd cyber-hand-simulator

# 2. Start local server
python server.py
```
> The application will automatically open your default browser at `http://localhost:8080`.

---

## 🕹️ Gestures & Controls Matrix

| Action | Hand Gesture | Visual Feedback |
| :--- | :---: | :--- |
| **Fruit Slice** | Clench Fist (`✊`) | Sword freezes in strike stance, blade flares, cuts fruit cleanly |
| **Racket Swing** | Natural Hand Swing | Isometric racket tracks velocity and returns shuttlecocks |
| **Catch Ball** | Clench Fist (`✊`) | Glove fingers curl shut, ball magnetically attaches to palm |
| **Aim Throw** | Hold Ball + Aim | Glowing dashed parabolic arc projects forward with lock-on ring |
| **Release Throw**| Open Hand (`✋`) | Energy burst flash, ball launches forward toward target |
| **Toggle AR / 3D**| Click Camera Icon | Switches between webcam background and 3D Cyber Dojo |

---

## 🛠️ Built With

- **Language**: JavaScript (ES6+), HTML5, CSS3 Glassmorphism
- **Computer Vision**: [Google MediaPipe Hands](https://developers.google.com/mediapipe/solutions/vision/hand_landmarker)
- **3D Graphics Engine**: [Three.js (WebGL)](https://threejs.org/)
- **Audio Engine**: Native Web Audio API (OscillatorNode, BiquadFilter, GainNode)
- **Icons & Typography**: [FontAwesome 6 Pro](https://fontawesome.com/), Orbitron & Rajdhani Google Fonts

---

## 👨‍💻 Author & Portfolio

**Muhammad Dhany Erlangga**
- GitHub: [@dhany-el](https://github.com/dhany-el)
- Passionate about Computer Vision, Interactive 3D WebGL, Game Physics, and Creative Web Engineering.

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

