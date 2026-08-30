/**
 * Cyber Simulator 3D - Main Application Controller
 * Orchestrates Three.js 3D rendering, Hand Tracking, Web Audio, Fruit Slicer & Badminton Game Modes.
 */
class App {
    constructor() {
        this.container = document.getElementById('app-container');
        this.videoElement = document.getElementById('webcam-video');
        this.canvasElement = document.getElementById('webgl-canvas');
        this.floatingTextContainer = document.getElementById('floating-text-container');

        // Subsystems
        this.soundEngine = new SoundEngine();
        this.handTracker = new HandTracker();
        this.swordRenderer = null;
        this.gameplay = null;

        // Three.js Core
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.clock = new THREE.Clock();

        // Dojo Environment
        this.dojoGroup = null;
        this.isARMode = true;

        // UI State
        this.isStarted = false;

        this.initThreeJS();
        this.initSubsystems();
        this.initUIEventListeners();
    }

    initThreeJS() {
        const width = window.innerWidth;
        const height = window.innerHeight;

        // 1. Scene
        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.FogExp2(0x0a0c14, 0.08);

        // 2. Camera (FOV 60)
        this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 100);
        this.camera.position.set(0, 0, 4.5);
        this.camera.lookAt(0, 0, 0);

        // 3. Renderer with Alpha for AR Webcam overlay
        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvasElement,
            alpha: true,
            antialias: true,
            powerPreference: 'high-performance'
        });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.25;

        // 4. Lighting
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
        this.scene.add(ambientLight);

        const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
        dirLight.position.set(5, 10, 7);
        this.scene.add(dirLight);

        // 5. Virtual Cyber Dojo Environment (Visible when AR mode is off)
        this.initCyberDojo();

        // 6. Handle Window Resize
        window.addEventListener('resize', () => this.onWindowResize());
    }

    initCyberDojo() {
        this.dojoGroup = new THREE.Group();
        this.dojoGroup.visible = !this.isARMode;
        this.scene.add(this.dojoGroup);

        // Cyber Grid Floor
        const gridHelper = new THREE.GridHelper(30, 30, 0x00f0ff, 0x1a233a);
        gridHelper.position.y = -2.2;
        this.dojoGroup.add(gridHelper);

        // Surrounding Hexagonal Pillar Arena
        for (let i = 0; i < 16; i++) {
            const angle = (i / 16) * Math.PI * 2;
            const radius = 9.0;
            const h = Math.random() * 6.0 + 3.0;

            const pillarGeo = new THREE.CylinderGeometry(0.4, 0.5, h, 6);
            const pillarMat = new THREE.MeshStandardMaterial({
                color: 0x0c101c,
                metalness: 0.8,
                roughness: 0.3
            });
            const pillar = new THREE.Mesh(pillarGeo, pillarMat);
            pillar.position.set(Math.cos(angle) * radius, -2.2 + h / 2, Math.sin(angle) * radius - 2.0);
            this.dojoGroup.add(pillar);

            // Neon top cap
            const capGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 6);
            const capMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
            const cap = new THREE.Mesh(capGeo, capMat);
            cap.position.y = h / 2;
            pillar.add(cap);
        }

        // Ambient Floating Particles
        const particleCount = 200;
        const geo = new THREE.BufferGeometry();
        const positions = new Float32Array(particleCount * 3);
        for (let i = 0; i < particleCount * 3; i += 3) {
            positions[i] = (Math.random() - 0.5) * 16;
            positions[i + 1] = Math.random() * 8 - 2;
            positions[i + 2] = (Math.random() - 0.5) * 16 - 2;
        }
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const mat = new THREE.PointsMaterial({
            color: 0x00f0ff,
            size: 0.08,
            transparent: true,
            opacity: 0.5,
            blending: THREE.AdditiveBlending
        });
        this.dojoParticles = new THREE.Points(geo, mat);
        this.dojoGroup.add(this.dojoParticles);
    }

    initSubsystems() {
        this.swordRenderer = new SwordRenderer(this.scene);
        this.swordRenderer.rebuildSwords();

        this.gameplay = new GameplayManager(
            this.scene,
            this.camera,
            this.swordRenderer,
            this.soundEngine
        );

        // Gameplay callbacks for UI
        this.gameplay.onScoreUpdate = (score) => {
            document.getElementById('score-display').textContent = score;
        };

        this.gameplay.onItemCountUpdate = (count, mode) => {
            document.getElementById('item-count-display').textContent = count;
            let label = 'Buah';
            if (mode === 'badminton') label = 'Kok';
            if (mode === 'catch_throw') label = 'Bola';
            document.getElementById('item-stat-label').textContent = label;
        };

        this.gameplay.onComboUpdate = (combo) => {
            const comboEl = document.getElementById('combo-display');
            comboEl.textContent = combo;
        };

        this.gameplay.onPhaseChange = (phase) => {
            const statusBadge = document.getElementById('system-status');
            if (this.gameplay.currentMode === 'catch_throw') {
                if (phase === 'catch') {
                    statusBadge.textContent = "Tahap 1: Tangkap Bola! 🧤";
                    statusBadge.style.color = "#00ff88";
                } else {
                    statusBadge.textContent = "Tahap 2: Bidik & Lempar! 🎯";
                    statusBadge.style.color = "#ffaa00";
                }
            }
        };

        this.gameplay.onTimeUpdate = (seconds, isEndless) => {
            const timeEl = document.getElementById('time-display');
            const timerBadge = document.getElementById('timer-badge');

            if (isEndless) {
                timeEl.textContent = "∞ BEBAS";
                timerBadge.classList.remove('urgent');
            } else {
                const mins = Math.floor(seconds / 60);
                const secs = Math.floor(seconds % 60);
                timeEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

                if (seconds <= 10 && seconds > 0) {
                    timerBadge.classList.add('urgent');
                } else {
                    timerBadge.classList.remove('urgent');
                }
            }
        };

        this.gameplay.onGameOver = (summary) => {
            document.getElementById('final-score').textContent = summary.score;
            document.getElementById('final-items').textContent = summary.itemsHit;
            let label = 'BUAH TERPOTONG';
            if (summary.mode === 'badminton') label = 'KOK TERTANGKIS';
            if (summary.mode === 'catch_throw') label = 'BOLA BERHASIL';
            document.getElementById('final-item-label').textContent = label;
            document.getElementById('final-combo').textContent = `${summary.maxCombo} HIT`;
            document.getElementById('gameover-modal').classList.remove('hidden');
        };

        this.gameplay.onFloatingText = (text, worldPos, color) => {
            this.showFloatingText(text, worldPos, color);
        };
    }

    initUIEventListeners() {
        // Start Button
        const startBtn = document.getElementById('btn-start');
        startBtn.addEventListener('click', () => this.startApp());

        // Play Again Button (from Game Over modal)
        const playAgainBtn = document.getElementById('btn-play-again');
        playAgainBtn.addEventListener('click', () => {
            document.getElementById('gameover-modal').classList.add('hidden');
            this.gameplay.restartGame();
            this.soundEngine.playIgnite();
        });

        // Restart Game Button (Top bar)
        const restartBtn = document.getElementById('btn-restart-game');
        restartBtn.addEventListener('click', () => {
            this.gameplay.restartGame();
            this.soundEngine.playIgnite();
        });

        // Game Mode Switcher Tabs (Potong Buah VS Tangkis Kok)
        document.querySelectorAll('.game-mode-tab').forEach((tab) => {
            tab.addEventListener('click', (e) => {
                document.querySelectorAll('.game-mode-tab').forEach(t => t.classList.remove('active'));
                const target = e.currentTarget;
                target.classList.add('active');
                const mode = target.getAttribute('data-gamemode');
                
                this.switchGameMode(mode);
            });
        });

        // Duration Selector Buttons (30s, 60s, 90s, 120s, Endless)
        document.querySelectorAll('.dur-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.dur-btn').forEach(b => b.classList.remove('active'));
                const target = e.currentTarget;
                target.classList.add('active');
                const seconds = parseInt(target.getAttribute('data-time'));
                this.gameplay.setDuration(seconds);
                this.soundEngine.playIgnite();
            });
        });

        // Weapon Selector Buttons
        document.querySelectorAll('.sword-pill').forEach((pill) => {
            pill.addEventListener('click', (e) => {
                document.querySelectorAll('.sword-pill').forEach(p => p.classList.remove('active'));
                const target = e.currentTarget;
                target.classList.add('active');
                const swordType = target.getAttribute('data-sword');
                this.swordRenderer.setSwordType(swordType);
                this.soundEngine.playIgnite();
            });
        });

        // Color Swatches
        document.querySelectorAll('.color-dot').forEach((dot) => {
            dot.addEventListener('click', (e) => {
                document.querySelectorAll('.color-dot').forEach(d => d.classList.remove('active'));
                const target = e.currentTarget;
                target.classList.add('active');
                const hexColor = parseInt(target.getAttribute('data-color'));
                this.swordRenderer.setColor(hexColor);
            });
        });

        // Reach / Sensitivity Slider
        const reachSlider = document.getElementById('reach-slider');
        const reachVal = document.getElementById('reach-val');
        if (reachSlider && reachVal) {
            reachSlider.addEventListener('input', (e) => {
                const val = parseFloat(e.target.value);
                reachVal.textContent = `${val.toFixed(1)}x`;
                this.handTracker.setReachMultiplier(val);
            });
        }

        // AR Background Toggle
        const arBtn = document.getElementById('btn-ar-toggle');
        arBtn.addEventListener('click', () => {
            this.isARMode = !this.isARMode;
            arBtn.classList.toggle('active', this.isARMode);
            this.videoElement.classList.toggle('hidden', !this.isARMode);
            this.dojoGroup.visible = !this.isARMode;
        });

        // Mirror Toggle
        const mirrorBtn = document.getElementById('btn-mirror-toggle');
        let isMirrored = true;
        mirrorBtn.addEventListener('click', () => {
            isMirrored = !isMirrored;
            mirrorBtn.classList.toggle('active', !isMirrored);
            this.handTracker.setMirrored(isMirrored);
            this.videoElement.style.transform = isMirrored ? 'scaleX(-1)' : 'scaleX(1)';
        });

        // Sound Toggle
        const soundBtn = document.getElementById('btn-sound-toggle');
        let isMuted = false;
        soundBtn.addEventListener('click', () => {
            isMuted = !isMuted;
            this.soundEngine.setMuted(isMuted);
            soundBtn.classList.toggle('active', !isMuted);
            soundBtn.innerHTML = isMuted ? '<i class="fa-solid fa-volume-xmark"></i>' : '<i class="fa-solid fa-volume-high"></i>';
        });
    }

    switchGameMode(mode) {
        const titleEl = document.getElementById('game-title-text');
        const logoIcon = document.getElementById('main-logo-icon');
        const statusBadge = document.getElementById('system-status');
        const itemStatLabel = document.getElementById('item-stat-label');

        if (mode === 'badminton') {
            titleEl.textContent = "BADMINTON 3D";
            logoIcon.className = "fa-solid fa-table-tennis-paddle-ball logo-icon";
            statusBadge.textContent = "Tangkis Kok! (+20 pt)";
            statusBadge.style.color = "#00f0ff";
            itemStatLabel.textContent = "Kok";

            // Update active weapon pill to racket
            document.querySelectorAll('.sword-pill').forEach(p => {
                p.classList.toggle('active', p.getAttribute('data-sword') === 'racket');
            });
        } else if (mode === 'catch_throw') {
            titleEl.textContent = "LEMPAR TANGKAP 3D";
            logoIcon.className = "fa-solid fa-basketball logo-icon";
            statusBadge.textContent = "Tahap 1: Tangkap Bola! 🧤";
            statusBadge.style.color = "#00ff88";
            itemStatLabel.textContent = "Bola";

            // Update active weapon pill to glove
            document.querySelectorAll('.sword-pill').forEach(p => {
                p.classList.toggle('active', p.getAttribute('data-sword') === 'glove');
            });
        } else {
            titleEl.textContent = "FRUIT SLICER 3D";
            logoIcon.className = "fa-solid fa-apple-whole logo-icon";
            statusBadge.textContent = "Tebas Buah Jatuh! (+10 pt)";
            statusBadge.style.color = "#00f0ff";
            itemStatLabel.textContent = "Buah";

            // Update active weapon pill to katana
            document.querySelectorAll('.sword-pill').forEach(p => {
                p.classList.toggle('active', p.getAttribute('data-sword') === 'katana');
            });
        }

        this.gameplay.setGameMode(mode);
        this.soundEngine.playIgnite();
    }

    async startApp() {
        const startBtn = document.getElementById('btn-start');
        startBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> MEMBUKA KAMERA...';
        startBtn.disabled = true;

        try {
            // 1. Initialize Audio Engine
            this.soundEngine.init();
            this.soundEngine.resume();

            // 2. Initialize Hand Tracker with Webcam
            await this.handTracker.init(this.videoElement, (handsData) => {
                this.onHandTrackingUpdate(handsData);
            });

            // 3. Hide start modal
            document.getElementById('start-modal').classList.add('hidden');
            this.isStarted = true;

            // 4. Play Ignite flourish & start game
            this.soundEngine.playIgnite();
            this.gameplay.restartGame();

            // 5. Start Render Loop
            this.animate();
        } catch (err) {
            console.error("Failed to start:", err);
            alert("Tidak dapat mengakses kamera webcam. Pastikan webcam terpasang dan izinkan akses di browser.");
            startBtn.innerHTML = '<i class="fa-solid fa-play"></i> COBA LAGI';
            startBtn.disabled = false;
        }
    }

    onHandTrackingUpdate(handsData) {
        const indicator = document.getElementById('hand-indicator');
        const statusText = document.getElementById('hand-status-text');

        const rightHand = handsData.Right;
        const leftHand = handsData.Left;
        const rightDetected = rightHand && rightHand.detected;
        const leftDetected = leftHand && leftHand.detected;

        if (rightDetected || leftDetected) {
            indicator.classList.add('active');
            const activeHand = rightDetected ? rightHand : leftHand;
            const handName = (rightDetected && leftDetected) ? "2 Tangan" : (rightDetected ? "Kanan" : "Kiri");
            
            if (this.gameplay && this.gameplay.currentMode === 'fruit') {
                if (activeHand.isFist) {
                    statusText.innerHTML = `<span style="color: #00ff66; font-weight:800;">✊ [${handName}] Mengepal (SIAP TEBAS!)</span>`;
                } else {
                    statusText.innerHTML = `<span style="color: #00f0ff;">✋ [${handName}] Terbuka (Kepalkan untuk menebas)</span>`;
                }
            } else if (this.gameplay && this.gameplay.currentMode === 'catch_throw') {
                if (this.gameplay.catchThrowPhase === 'throw') {
                    statusText.innerHTML = `<span style="color: #ffaa00; font-weight:800;">🎯 [${handName}] Pegang Bola (Ayun & BUKA tangan untuk melempar)</span>`;
                } else {
                    if (activeHand.isFist) {
                        statusText.innerHTML = `<span style="color: #00ff66; font-weight:800;">✊ [${handName}] Mengepal (Menangkap)</span>`;
                    } else {
                        statusText.innerHTML = `<span style="color: #00f0ff;">🧤 [${handName}] Sarung Tangan Siap (Kepalkan saat bola datang)</span>`;
                    }
                }
            } else {
                statusText.textContent = `${handName} - Raket Siap Ayun (Tangkis Kok)`;
            }
        } else {
            indicator.classList.remove('active');
            statusText.textContent = "Mencari Tangan...";
        }
    }

    showFloatingText(text, worldPos, color) {
        const screenPos = worldPos.clone().project(this.camera);
        const x = (screenPos.x * 0.5 + 0.5) * window.innerWidth;
        const y = (-(screenPos.y * 0.5) + 0.5) * window.innerHeight;

        const el = document.createElement('div');
        el.className = 'floating-score';
        el.textContent = text;
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        el.style.color = typeof color === 'string' ? color : `#${color.toString(16).padStart(6, '0')}`;
        el.style.textShadow = `0 0 14px ${el.style.color}`;

        this.floatingTextContainer.appendChild(el);
        setTimeout(() => {
            if (el.parentElement) el.parentElement.removeChild(el);
        }, 950);
    }

    onWindowResize() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
    }

    animate() {
        requestAnimationFrame(() => this.animate());

        const dt = Math.min(0.1, this.clock.getDelta());
        const handsData = this.handTracker.handsData;

        // 1. Update Continuous Audio Hum modulation
        const maxHandSpeed = Math.max(handsData.Right.speed, handsData.Left.speed);
        this.soundEngine.updateHum(maxHandSpeed / 8.0);

        // 2. Update 3D Swords/Rackets & Slash Trails
        this.swordRenderer.update(handsData, dt, this.soundEngine);

        // 3. Update Gameplay (Fruits / Shuttlecocks Physics & Collisions)
        this.gameplay.update(dt, handsData);

        // 4. Update Dojo Background Particle Drift
        if (this.dojoParticles && !this.isARMode) {
            this.dojoParticles.rotation.y += dt * 0.04;
        }

        // 5. Render Scene
        this.renderer.render(this.scene, this.camera);
    }
}

// Start application when DOM is ready
window.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
});
