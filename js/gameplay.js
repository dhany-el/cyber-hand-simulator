/**
 * Cyber Gameplay Manager - Dual Game Mode Engine
 * Supports:
 * 1. Mode 'fruit'     : Cyber Fruit Slicer 3D (Fruits falling from top to bottom, +10 points)
 * 2. Mode 'badminton' : Cyber Badminton Smash (Shuttlecocks served towards player, tangkis & smash back, +20 points)
 */
class GameplayManager {
    constructor(scene, camera, swordRenderer, soundEngine) {
        this.scene = scene;
        this.camera = camera;
        this.swordRenderer = swordRenderer;
        this.soundEngine = soundEngine;

        // Current Active Game Mode: 'fruit' | 'badminton' | 'catch_throw'
        this.currentMode = 'fruit';

        // Duration & Timer Configuration
        this.durationSetting = 60; // 30, 60, 90, 120, or 0 (endless)
        this.timeRemaining = 60;
        this.isGameActive = true;
        this.isEndless = false;

        // Stats
        this.score = 0;
        this.itemsHit = 0; // fruits sliced, shuttlecocks returned, or balls caught/scored
        this.combo = 0;
        this.maxCombo = 0;
        this.comboTimer = 0;
        this.comboDuration = 2.0;

        // Active Objects
        this.fruits = [];
        this.debris = [];
        this.shuttlecocks = [];
        this.balls = [];
        this.targets = [];
        this.heldBall = null;
        this.catchThrowPhase = 'catch'; // 'catch' | 'throw'
        this.lastHandFistState = { Right: false, Left: false };
        this.juiceParticles = [];

        // Spawning Timers
        this.spawnTimer = 0;
        this.spawnInterval = 0.9;
        this.pitchCooldown = 0.8;

        // Callbacks for UI
        this.onScoreUpdate = null;
        this.onComboUpdate = null;
        this.onTimeUpdate = null;
        this.onItemCountUpdate = null;
        this.onGameOver = null;
        this.onFloatingText = null;
        this.onPhaseChange = null;

        // Juice particle pool for fruit mode
        this.initJuiceParticles();

        // Trajectory guide (Angry Birds style dashed curve) for Throw Phase
        this.initTrajectoryGuide();
    }

    initJuiceParticles() {
        const count = 400;
        const geo = new THREE.BufferGeometry();
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const sizes = new Float32Array(count);

        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

        const mat = new THREE.PointsMaterial({
            size: 0.2,
            vertexColors: true,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.juiceSystem = {
            mesh: new THREE.Points(geo, mat),
            geo,
            mat,
            maxParticles: count,
            particles: []
        };
        this.scene.add(this.juiceSystem.mesh);
    }

    initTrajectoryGuide() {
        this.trajGuideGroup = new THREE.Group();
        this.trajGuideGroup.visible = false;
        this.scene.add(this.trajGuideGroup);

        this.trajDots = [];
        this.trajDotCount = 30;

        for (let i = 0; i < this.trajDotCount; i++) {
            const size = THREE.MathUtils.lerp(0.07, 0.032, i / this.trajDotCount);
            const geo = new THREE.SphereGeometry(size, 10, 10);
            const mat = new THREE.MeshBasicMaterial({
                color: 0xffaa00,
                transparent: true,
                opacity: 0.9,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            });
            const mesh = new THREE.Mesh(geo, mat);
            this.trajGuideGroup.add(mesh);
            this.trajDots.push({ mesh, baseSize: size, mat });
        }

        // End-of-arc Aim Reticle (Targeting Ring Indicator)
        const reticleGeo = new THREE.RingGeometry(0.20, 0.26, 24);
        const reticleMat = new THREE.MeshBasicMaterial({
            color: 0xffaa00,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending
        });
        this.aimReticle = new THREE.Mesh(reticleGeo, reticleMat);
        this.aimReticle.rotation.x = Math.PI / 2;
        this.trajGuideGroup.add(this.aimReticle);
    }

    updateTrajectoryGuide(handsData, dt) {
        if (this.currentMode !== 'catch_throw' || this.catchThrowPhase !== 'throw' || !this.heldBall) {
            if (this.trajGuideGroup) this.trajGuideGroup.visible = false;
            return;
        }

        const hand = handsData[this.heldBall.handKey] || handsData.Right || handsData.Left;
        if (!hand || !hand.detected) {
            if (this.trajGuideGroup) this.trajGuideGroup.visible = false;
            return;
        }

        this.trajGuideGroup.visible = true;

        // Calculate Aiming & Throw Physics
        const forwardSpeed = Math.max(16.0, 16.0 + hand.speed * 2.2);
        const vx = hand.velocity.x * 0.9;
        const vy = Math.max(1.2, hand.velocity.y * 0.8 + 2.0);
        const vz = -forwardSpeed;

        const p0 = hand.position.clone();
        const v0 = new THREE.Vector3(vx, vy, vz);
        const g = -3.2; // Gravity constant in updateBalls

        const totalFlightTime = 0.95; // seconds
        this.trajAnimOffset = (this.trajAnimOffset || 0) + dt * 4.5;

        // Check if trajectory intersects/points near any targets (Lock-on effect)
        let isLockedOn = false;

        for (let i = 0; i < this.trajDotCount; i++) {
            const alpha = i / (this.trajDotCount - 1);
            const t = alpha * totalFlightTime;

            const dotPos = new THREE.Vector3(
                p0.x + v0.x * t,
                p0.y + v0.y * t + 0.5 * g * t * t,
                p0.z + v0.z * t
            );

            // Check collision with any target
            for (const target of this.targets) {
                if (dotPos.distanceTo(target.mesh.position) < target.radius + 0.40) {
                    isLockedOn = true;
                    target.mesh.scale.lerp(new THREE.Vector3(1.25, 1.25, 1.25), 0.2);
                    break;
                }
            }
            if (isLockedOn) break;
        }

        // Update all trajectory dots along the curve
        const guideColor = isLockedOn ? 0x00ff88 : 0xffaa00; // Green lock-on VS Angry birds neon orange
        let lastPos = p0.clone();

        for (let i = 0; i < this.trajDotCount; i++) {
            const alpha = i / (this.trajDotCount - 1);
            const t = alpha * totalFlightTime;

            const dotPos = new THREE.Vector3(
                p0.x + v0.x * t,
                p0.y + v0.y * t + 0.5 * g * t * t,
                p0.z + v0.z * t
            );

            const dotObj = this.trajDots[i];
            dotObj.mesh.position.copy(dotPos);
            dotObj.mat.color.setHex(guideColor);

            // Animated marching pulse along the curve like Angry Birds
            const wave = Math.sin(alpha * 18.0 - this.trajAnimOffset * 6.0);
            const pulse = (wave + 1.0) * 0.5;
            const s = THREE.MathUtils.lerp(0.7, 1.35, pulse);
            dotObj.mesh.scale.set(s, s, s);
            dotObj.mat.opacity = THREE.MathUtils.lerp(0.35, 0.95, pulse);

            lastPos.copy(dotPos);
        }

        // Reticle at the end of arc
        if (this.aimReticle) {
            this.aimReticle.position.copy(lastPos);
            this.aimReticle.material.color.setHex(guideColor);
            const retScale = isLockedOn ? 1.35 : 1.0;
            this.aimReticle.scale.set(retScale, retScale, retScale);
            this.aimReticle.rotation.z += dt * 3.0;
        }
    }

    setGameMode(mode) {
        this.currentMode = mode;
        if (mode === 'badminton') {
            this.spawnInterval = 1.15;
            this.swordRenderer.setSwordType('racket');
        } else if (mode === 'catch_throw') {
            this.spawnInterval = 1.6;
            this.swordRenderer.setSwordType('glove');
            this.catchThrowPhase = 'catch';
            this.pitchCooldown = 0.6;
        } else {
            this.spawnInterval = 0.9;
            if (this.swordRenderer.currentType === 'racket' || this.swordRenderer.currentType === 'glove') {
                this.swordRenderer.setSwordType('katana');
            }
        }
        this.restartGame();
    }

    setDuration(seconds) {
        this.durationSetting = seconds;
        this.isEndless = (seconds === 0);
        this.restartGame();
    }

    restartGame() {
        this.clearAllObjects();
        this.score = 0;
        this.itemsHit = 0;
        this.combo = 0;
        this.maxCombo = 0;
        this.timeRemaining = this.durationSetting;
        this.isGameActive = true;
        this.spawnTimer = 0.3;
        this.catchThrowPhase = 'catch';
        this.pitchCooldown = 0.6;

        if (this.currentMode === 'catch_throw') {
            this.spawnTargets();
            if (this.onPhaseChange) this.onPhaseChange('catch');
        }

        if (this.onScoreUpdate) this.onScoreUpdate(this.score);
        if (this.onComboUpdate) this.onComboUpdate(this.combo);
        if (this.onItemCountUpdate) this.onItemCountUpdate(this.itemsHit, this.currentMode);
        if (this.onTimeUpdate) this.onTimeUpdate(this.timeRemaining, this.isEndless);
    }

    clearAllObjects() {
        // Clear fruits
        for (const f of this.fruits) {
            this.scene.remove(f.mesh);
            this.disposeObject(f.mesh);
        }
        this.fruits = [];

        // Clear fruit debris
        for (const d of this.debris) {
            this.scene.remove(d.mesh);
            this.disposeObject(d.mesh);
        }
        this.debris = [];

        // Clear shuttlecocks
        for (const s of this.shuttlecocks) {
            this.scene.remove(s.mesh);
            this.disposeObject(s.mesh);
        }
        this.shuttlecocks = [];

        // Clear balls
        for (const b of this.balls) {
            this.scene.remove(b.mesh);
            this.disposeObject(b.mesh);
        }
        this.balls = [];

        // Clear targets
        for (const t of this.targets) {
            this.scene.remove(t.mesh);
            this.disposeObject(t.mesh);
        }
        this.targets = [];

        if (this.heldBall && this.heldBall.ball) {
            this.scene.remove(this.heldBall.ball.mesh);
            this.disposeObject(this.heldBall.ball.mesh);
        }
        this.heldBall = null;

        if (this.trajGuideGroup) this.trajGuideGroup.visible = false;
    }

    disposeObject(obj) {
        if (!obj) return;
        obj.traverse((child) => {
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
                if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
                else child.material.dispose();
            }
        });
    }

    update(dt, handsData) {
        if (!this.isGameActive) return;

        // 1. Timer Countdown
        if (!this.isEndless) {
            this.timeRemaining -= dt;
            if (this.timeRemaining <= 0) {
                this.timeRemaining = 0;
                this.isGameActive = false;
                if (this.onTimeUpdate) this.onTimeUpdate(0, false);
                if (this.onGameOver) {
                    this.onGameOver({
                        mode: this.currentMode,
                        score: this.score,
                        itemsHit: this.itemsHit,
                        maxCombo: this.maxCombo
                    });
                }
                return;
            }
            if (this.onTimeUpdate) this.onTimeUpdate(this.timeRemaining, false);
        }

        // 2. Combo Timer Decay
        if (this.combo > 0) {
            this.comboTimer -= dt;
            if (this.comboTimer <= 0) {
                this.combo = 0;
                if (this.onComboUpdate) this.onComboUpdate(this.combo);
            }
        }

        // 3. Spawning based on active mode
        if (this.currentMode === 'fruit') {
            this.spawnTimer += dt;
            if (this.spawnTimer >= this.spawnInterval) {
                this.spawnTimer = 0;
                this.spawnFruitWave();
            }
            this.updateFruits(dt);
            this.updateDebris(dt);
            this.updateJuiceParticles(dt);
        } else if (this.currentMode === 'badminton') {
            this.spawnTimer += dt;
            if (this.spawnTimer >= this.spawnInterval) {
                this.spawnTimer = 0;
                this.spawnShuttlecock();
            }
            this.updateShuttlecocks(dt);
        } else if (this.currentMode === 'catch_throw') {
            // Mode Lempar Tangkap Bola
            if (this.catchThrowPhase === 'catch' && !this.heldBall && this.balls.length === 0) {
                this.pitchCooldown -= dt;
                if (this.pitchCooldown <= 0) {
                    this.spawnPitchedBall();
                    this.pitchCooldown = 1.4;
                }
            }

            this.updateBalls(dt);
            this.updateTargets(dt);
            this.updateHeldBall(handsData);
            this.updateTrajectoryGuide(handsData, dt);
        }

        // 4. Weapon / Glove / Collision Check
        this.checkWeaponCollisions(handsData);
    }

    /* =========================================================================
       FRUIT SLICER MODE (JATUH DARI ATAS)
       ========================================================================= */

    spawnFruitWave() {
        const count = Math.random() < 0.4 ? 2 : (Math.random() < 0.15 ? 3 : 1);
        const fruitTypes = ['watermelon', 'orange', 'apple', 'banana', 'strawberry', 'pineapple', 'coconut'];

        for (let i = 0; i < count; i++) {
            const type = fruitTypes[Math.floor(Math.random() * fruitTypes.length)];
            const startX = (Math.random() - 0.5) * 6.0;
            const startY = 3.6 + Math.random() * 0.8;
            const startZ = (Math.random() - 0.5) * 0.8;

            const fallSpeed = -(Math.random() * 1.8 + 2.0);
            const driftX = (Math.random() - 0.5) * 0.8;

            this.createFruit(type, new THREE.Vector3(startX, startY, startZ), new THREE.Vector3(driftX, fallSpeed, 0));
        }
    }

    createFruit(type, position, velocity) {
        const group = new THREE.Group();
        group.position.copy(position);

        let outerColor = 0x22aa33;
        let innerColor = 0xff1133;
        let radius = 0.38;

        if (type === 'watermelon') {
            outerColor = 0x1e7e34;
            innerColor = 0xff1e42;
            radius = 0.44;

            const geo = new THREE.SphereGeometry(radius, 20, 20);
            const mat = new THREE.MeshStandardMaterial({ color: outerColor, roughness: 0.35, metalness: 0.1 });
            group.add(new THREE.Mesh(geo, mat));

            for (let s = 0; s < 4; s++) {
                const stripeGeo = new THREE.TorusGeometry(radius * 0.99, 0.03, 6, 24);
                const stripeMat = new THREE.MeshBasicMaterial({ color: 0x0a3d16 });
                const stripe = new THREE.Mesh(stripeGeo, stripeMat);
                stripe.rotation.x = (s / 4) * Math.PI;
                group.add(stripe);
            }
        } else if (type === 'orange') {
            outerColor = 0xff7700;
            innerColor = 0xffaa00;
            radius = 0.36;

            const geo = new THREE.SphereGeometry(radius, 18, 18);
            const mat = new THREE.MeshStandardMaterial({ color: outerColor, roughness: 0.5 });
            group.add(new THREE.Mesh(geo, mat));

            const leafGeo = new THREE.ConeGeometry(0.08, 0.18, 5);
            const leafMat = new THREE.MeshStandardMaterial({ color: 0x228822 });
            const leaf = new THREE.Mesh(leafGeo, leafMat);
            leaf.position.y = radius * 0.95;
            leaf.rotation.z = 0.5;
            group.add(leaf);
        } else if (type === 'apple') {
            outerColor = 0xdc143c;
            innerColor = 0xfff8dc;
            radius = 0.35;

            const geo = new THREE.SphereGeometry(radius, 18, 18);
            geo.scale(1, 0.92, 1);
            const mat = new THREE.MeshStandardMaterial({ color: outerColor, roughness: 0.15, metalness: 0.15 });
            group.add(new THREE.Mesh(geo, mat));

            const stemGeo = new THREE.CylinderGeometry(0.02, 0.025, 0.16, 6);
            const stemMat = new THREE.MeshStandardMaterial({ color: 0x4a2e18 });
            const stem = new THREE.Mesh(stemGeo, stemMat);
            stem.position.y = radius * 0.9;
            group.add(stem);
        } else if (type === 'banana') {
            outerColor = 0xffe600;
            innerColor = 0xfffae0;
            radius = 0.40;

            const curve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(-0.35, -0.15, 0),
                new THREE.Vector3(0, 0.15, 0),
                new THREE.Vector3(0.35, -0.15, 0)
            ]);
            const geo = new THREE.TubeGeometry(curve, 16, 0.09, 8, false);
            const mat = new THREE.MeshStandardMaterial({ color: outerColor, roughness: 0.4 });
            group.add(new THREE.Mesh(geo, mat));
        } else if (type === 'strawberry') {
            outerColor = 0xff0044;
            innerColor = 0xff5577;
            radius = 0.32;

            const geo = new THREE.ConeGeometry(radius, 0.55, 14);
            geo.rotateX(Math.PI);
            const mat = new THREE.MeshStandardMaterial({ color: outerColor, roughness: 0.35 });
            group.add(new THREE.Mesh(geo, mat));

            const capGeo = new THREE.CylinderGeometry(0.18, 0.05, 0.06, 6);
            const capMat = new THREE.MeshStandardMaterial({ color: 0x009933 });
            const cap = new THREE.Mesh(capGeo, capMat);
            cap.position.y = 0.28;
            group.add(cap);
        } else if (type === 'pineapple') {
            outerColor = 0xcc8800;
            innerColor = 0xffea00;
            radius = 0.42;

            const geo = new THREE.CylinderGeometry(0.24, 0.22, 0.65, 12);
            const mat = new THREE.MeshStandardMaterial({ color: outerColor, roughness: 0.7, metalness: 0.1 });
            group.add(new THREE.Mesh(geo, mat));

            const leafGeo = new THREE.ConeGeometry(0.22, 0.45, 6);
            const leafMat = new THREE.MeshStandardMaterial({ color: 0x117722 });
            const leaf = new THREE.Mesh(leafGeo, leafMat);
            leaf.position.y = 0.5;
            group.add(leaf);
        } else if (type === 'coconut') {
            outerColor = 0x5c3a21;
            innerColor = 0xffffff;
            radius = 0.38;

            const geo = new THREE.SphereGeometry(radius, 16, 16);
            const mat = new THREE.MeshStandardMaterial({ color: outerColor, roughness: 0.8 });
            group.add(new THREE.Mesh(geo, mat));
        }

        this.scene.add(group);

        this.fruits.push({
            mesh: group,
            type: type,
            outerColor: outerColor,
            innerColor: innerColor,
            radius: radius,
            velocity: velocity,
            rotVelocity: new THREE.Vector3(
                (Math.random() - 0.5) * 3.5,
                (Math.random() - 0.5) * 3.5,
                (Math.random() - 0.5) * 3.5
            )
        });
    }

    updateFruits(dt) {
        for (let i = this.fruits.length - 1; i >= 0; i--) {
            const f = this.fruits[i];
            f.mesh.position.addScaledVector(f.velocity, dt);

            f.mesh.rotation.x += f.rotVelocity.x * dt;
            f.mesh.rotation.y += f.rotVelocity.y * dt;
            f.mesh.rotation.z += f.rotVelocity.z * dt;

            if (f.mesh.position.y < -3.8) {
                this.scene.remove(f.mesh);
                this.disposeObject(f.mesh);
                this.fruits.splice(i, 1);
            }
        }
    }

    updateDebris(dt) {
        for (let i = this.debris.length - 1; i >= 0; i--) {
            const d = this.debris[i];
            d.life -= dt * 1.6;

            if (d.life <= 0) {
                this.scene.remove(d.mesh);
                this.disposeObject(d.mesh);
                this.debris.splice(i, 1);
                continue;
            }

            d.mesh.position.addScaledVector(d.velocity, dt);
            d.velocity.y -= 9.8 * dt * 1.1;
            d.mesh.rotation.x += d.rotVelocity.x * dt;
            d.mesh.rotation.y += d.rotVelocity.y * dt;
            d.mesh.rotation.z += d.rotVelocity.z * dt;
            d.mesh.scale.multiplyScalar(Math.max(0.01, 1.0 - dt * 0.4));
        }
    }

    updateJuiceParticles(dt) {
        const sys = this.juiceSystem;
        const posArr = sys.geo.attributes.position.array;
        const colArr = sys.geo.attributes.color.array;
        const sizeArr = sys.geo.attributes.size.array;

        for (let i = sys.particles.length - 1; i >= 0; i--) {
            const p = sys.particles[i];
            p.life -= p.decay * dt;

            if (p.life <= 0) {
                sys.particles.splice(i, 1);
                continue;
            }

            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.z += p.vz * dt;
            p.vy -= 9.8 * dt * 0.7;
        }

        for (let i = 0; i < sys.maxParticles; i++) {
            if (i < sys.particles.length) {
                const p = sys.particles[i];
                posArr[i * 3] = p.x;
                posArr[i * 3 + 1] = p.y;
                posArr[i * 3 + 2] = p.z;
                colArr[i * 3] = p.r * p.life;
                colArr[i * 3 + 1] = p.g * p.life;
                colArr[i * 3 + 2] = p.b * p.life;
                sizeArr[i] = p.size * p.life;
            } else {
                posArr[i * 3] = 0; posArr[i * 3 + 1] = -1000; posArr[i * 3 + 2] = 0;
                sizeArr[i] = 0;
            }
        }

        sys.geo.attributes.position.needsUpdate = true;
        sys.geo.attributes.color.needsUpdate = true;
        sys.geo.attributes.size.needsUpdate = true;
    }

    spawnJuiceSplash(pos, outerColorHex, innerColorHex, count = 35) {
        const color = new THREE.Color(innerColorHex);
        for (let i = 0; i < count; i++) {
            const speed = Math.random() * 4.5 + 1.8;
            const theta = Math.random() * Math.PI * 2;
            const phi = (Math.random() - 0.5) * Math.PI;

            this.juiceSystem.particles.push({
                x: pos.x + (Math.random() - 0.5) * 0.15,
                y: pos.y + (Math.random() - 0.5) * 0.15,
                z: pos.z + (Math.random() - 0.5) * 0.15,
                vx: Math.cos(phi) * Math.cos(theta) * speed,
                vy: Math.sin(phi) * speed + 1.0,
                vz: Math.cos(phi) * Math.sin(theta) * speed,
                r: color.r,
                g: color.g,
                b: color.b,
                size: Math.random() * 0.22 + 0.1,
                life: 1.0,
                decay: Math.random() * 2.2 + 1.8
            });
        }
    }

    /* =========================================================================
       BADMINTON SMASH MODE (TANGKIS KOK DARI DEPAN)
       ========================================================================= */

    spawnShuttlecock() {
        const group = new THREE.Group();

        // 1. Cork Base (Kepala Kok)
        const corkGeo = new THREE.SphereGeometry(0.11, 14, 14);
        const corkMat = new THREE.MeshStandardMaterial({
            color: 0xeeece8,
            roughness: 0.6,
            metalness: 0.1
        });
        const cork = new THREE.Mesh(corkGeo, corkMat);
        cork.position.y = 0.12;
        group.add(cork);

        // Red Ribbon Tape on Cork
        const tapeGeo = new THREE.TorusGeometry(0.108, 0.012, 6, 16);
        const tapeMat = new THREE.MeshBasicMaterial({ color: 0xcc1122 });
        const tape = new THREE.Mesh(tapeGeo, tapeMat);
        tape.rotation.x = Math.PI / 2;
        tape.position.y = 0.07;
        group.add(tape);

        // 2. Feather Skirt (Bulu Kok Bulu Tangkis)
        const skirtGeo = new THREE.ConeGeometry(0.22, 0.38, 16, 1, true);
        const skirtMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.3,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.95
        });
        const skirt = new THREE.Mesh(skirtGeo, skirtMat);
        skirt.position.y = -0.10;
        group.add(skirt);

        // Feather Ribbon Bands
        const band1Geo = new THREE.TorusGeometry(0.15, 0.005, 4, 20);
        const bandMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
        const band1 = new THREE.Mesh(band1Geo, bandMat);
        band1.rotation.x = Math.PI / 2;
        band1.position.y = -0.06;
        group.add(band1);

        const band2Geo = new THREE.TorusGeometry(0.19, 0.005, 4, 20);
        const band2 = new THREE.Mesh(band2Geo, bandMat);
        band2.rotation.x = Math.PI / 2;
        band2.position.y = -0.16;
        group.add(band2);

        // Spawning position in front (deep 3D court)
        const startZ = -10.5 - Math.random() * 2.5;
        const startX = (Math.random() - 0.5) * 4.5;
        const startY = Math.random() * 2.5 + 0.6;
        group.position.set(startX, startY, startZ);

        // Target aiming near the player's camera screen
        const targetX = (Math.random() - 0.5) * 3.4;
        const targetY = Math.random() * 2.2 - 0.4;
        const targetZ = 0.0;

        const flightDuration = Math.random() * 0.4 + 0.95; // 0.95 to 1.35s
        const vx = (targetX - startX) / flightDuration;
        const vy = (targetY - startY) / flightDuration + 1.8; // High arc
        const vz = (targetZ - startZ) / flightDuration;

        this.scene.add(group);

        this.shuttlecocks.push({
            mesh: group,
            velocity: new THREE.Vector3(vx, vy, vz),
            radius: 0.38,
            smashed: false,
            spinSpeed: Math.random() * 12.0 + 8.0
        });

        if (this.soundEngine) this.soundEngine.playBadmintonServe();
    }

    updateShuttlecocks(dt) {
        for (let i = this.shuttlecocks.length - 1; i >= 0; i--) {
            const cock = this.shuttlecocks[i];

            // Apply velocity & aerodynamic gravity arc
            cock.mesh.position.addScaledVector(cock.velocity, dt);
            if (!cock.smashed) {
                cock.velocity.y -= 4.2 * dt; // Gravity arc
            } else {
                cock.velocity.y -= 6.5 * dt;
            }

            // Aerodynamic nose orientation: Cork points towards flight velocity
            const dir = cock.velocity.clone().normalize();
            if (dir.lengthSq() > 0.01) {
                cock.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
            }

            // Spin rotation along axis
            cock.mesh.rotateY(cock.spinSpeed * dt);

            // Remove when passed behind player or flown far back
            if (cock.mesh.position.z > 2.5 || (cock.smashed && cock.mesh.position.z < -18.0)) {
                this.scene.remove(cock.mesh);
                this.disposeObject(cock.mesh);
                this.shuttlecocks.splice(i, 1);
            }
        }
    }

    /* =========================================================================
       GAME 3: CYBER BALL CATCH & THROW SIMULATOR (LEMPAR TANGKAP BOLA 🏀)
       ========================================================================= */

    createCyberBall(position, velocity, isThrownByPlayer = false) {
        const group = new THREE.Group();
        group.position.copy(position);

        const radius = 0.28;

        // 1. Core Sphere (Glowing Cyber Basketball / Energy Ball)
        const coreGeo = new THREE.SphereGeometry(radius, 20, 20);
        const coreMat = new THREE.MeshStandardMaterial({
            color: isThrownByPlayer ? 0xff6600 : 0x00e5ff,
            roughness: 0.25,
            metalness: 0.6,
            emissive: isThrownByPlayer ? 0xcc3300 : 0x005577,
            emissiveIntensity: 0.6
        });
        const core = new THREE.Mesh(coreGeo, coreMat);
        group.add(core);

        // 2. Neon Circuit Ribbons / Grip Seams
        const seamMat = new THREE.MeshBasicMaterial({
            color: isThrownByPlayer ? 0xffea00 : 0xffffff,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending
        });

        for (let i = 0; i < 3; i++) {
            const seamGeo = new THREE.TorusGeometry(radius * 1.01, 0.009, 6, 24);
            const seam = new THREE.Mesh(seamGeo, seamMat);
            if (i === 0) seam.rotation.x = Math.PI / 2;
            if (i === 1) seam.rotation.y = Math.PI / 2;
            if (i === 2) seam.rotation.z = Math.PI / 4;
            group.add(seam);
        }

        // 3. Pulsing Outer Aura Glow
        const auraGeo = new THREE.SphereGeometry(radius * 1.15, 14, 14);
        const auraMat = new THREE.MeshBasicMaterial({
            color: isThrownByPlayer ? 0xff4400 : 0x00f0ff,
            transparent: true,
            opacity: 0.35,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const aura = new THREE.Mesh(auraGeo, auraMat);
        group.add(aura);

        this.scene.add(group);

        return {
            mesh: group,
            velocity: velocity || new THREE.Vector3(),
            radius: radius,
            thrownByPlayer: isThrownByPlayer,
            spin: new THREE.Vector3((Math.random() - 0.5) * 8.0, (Math.random() - 0.5) * 8.0, (Math.random() - 0.5) * 8.0),
            life: 0
        };
    }

    spawnPitchedBall() {
        // Pitch/Throw ball from deep background towards player
        const startZ = -14.0 - Math.random() * 3.0;
        const startX = (Math.random() - 0.5) * 5.5;
        const startY = Math.random() * 2.2 + 0.8;

        const targetX = (Math.random() - 0.5) * 3.2;
        const targetY = Math.random() * 2.2 - 0.2;
        const targetZ = 0.0;

        const flightDuration = Math.random() * 0.3 + 1.1; // 1.1 to 1.4s
        const vx = (targetX - startX) / flightDuration;
        const vy = (targetY - startY) / flightDuration + 1.2;
        const vz = (targetZ - startZ) / flightDuration;

        const ball = this.createCyberBall(
            new THREE.Vector3(startX, startY, startZ),
            new THREE.Vector3(vx, vy, vz),
            false
        );

        this.balls.push(ball);
        if (this.soundEngine) this.soundEngine.playBadmintonServe();
    }

    updateBalls(dt) {
        for (let i = this.balls.length - 1; i >= 0; i--) {
            const ball = this.balls[i];
            ball.life += dt;

            // Apply movement & gravity
            ball.mesh.position.addScaledVector(ball.velocity, dt);
            ball.velocity.y -= 3.2 * dt;

            // Spin animation
            ball.mesh.rotation.x += ball.spin.x * dt;
            ball.mesh.rotation.y += ball.spin.y * dt;
            ball.mesh.rotation.z += ball.spin.z * dt;

            // 1. If ball pitched by opponent passes behind player without being caught:
            if (!ball.thrownByPlayer && ball.mesh.position.z > 2.5) {
                this.scene.remove(ball.mesh);
                this.disposeObject(ball.mesh);
                this.balls.splice(i, 1);

                // Reset pitch timer so opponent throws next ball
                this.pitchCooldown = 0.6;
                continue;
            }

            // 2. If ball thrown by player flies far into the arena without hitting target:
            if (ball.thrownByPlayer && ball.mesh.position.z < -22.0) {
                this.scene.remove(ball.mesh);
                this.disposeObject(ball.mesh);
                this.balls.splice(i, 1);

                // Switch back to catch turn
                this.catchThrowPhase = 'catch';
                this.pitchCooldown = 0.8;
                if (this.onPhaseChange) this.onPhaseChange('catch');
                continue;
            }
        }
    }

    updateHeldBall(handsData) {
        if (!this.heldBall) return;

        const hand = handsData[this.heldBall.handKey] || handsData.Right || handsData.Left;
        if (hand && hand.detected) {
            // Ball rests snugly inside the player's palm / clenched cyber glove
            const offset = new THREE.Vector3(0, 0.05, 0.02).applyQuaternion(hand.quaternion);
            this.heldBall.ball.mesh.position.copy(hand.position).add(offset);
            this.heldBall.ball.mesh.quaternion.copy(hand.quaternion);
        }
    }

    spawnTargets() {
        // Clear old targets
        for (const t of this.targets) {
            this.scene.remove(t.mesh);
            this.disposeObject(t.mesh);
        }
        this.targets = [];

        // Spawn 2-3 floating holographic goal targets at random depths
        const count = Math.random() < 0.5 ? 2 : 3;
        for (let i = 0; i < count; i++) {
            const posX = (i === 0 ? -2.2 : (i === 1 ? 2.2 : 0)) + (Math.random() - 0.5) * 1.2;
            const posY = Math.random() * 2.0 + 0.8;
            const posZ = -9.0 - Math.random() * 5.0;

            this.createTarget(new THREE.Vector3(posX, posY, posZ));
        }
    }

    createTarget(position) {
        const group = new THREE.Group();
        group.position.copy(position);

        // 1. Outer Neon Hologram Ring
        const ringGeo = new THREE.TorusGeometry(0.60, 0.035, 10, 32);
        const ringMat = new THREE.MeshBasicMaterial({
            color: 0x00f0ff,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        group.add(ring);

        // 2. Inner Bullseye Core
        const coreGeo = new THREE.SphereGeometry(0.18, 14, 14);
        const coreMat = new THREE.MeshBasicMaterial({
            color: 0xff0055,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending
        });
        const core = new THREE.Mesh(coreGeo, coreMat);
        group.add(core);

        // 3. Rotating Crosshair Brackets
        const bracketGeo = new THREE.BoxGeometry(0.04, 0.35, 0.02);
        const bracketMat = new THREE.MeshBasicMaterial({ color: 0xffea00 });
        for (let b = 0; b < 4; b++) {
            const bracket = new THREE.Mesh(bracketGeo, bracketMat);
            bracket.rotation.z = (b / 4) * Math.PI * 2;
            bracket.position.x = Math.cos((b / 4) * Math.PI * 2) * 0.45;
            bracket.position.y = Math.sin((b / 4) * Math.PI * 2) * 0.45;
            group.add(bracket);
        }

        this.scene.add(group);

        this.targets.push({
            mesh: group,
            baseY: position.y,
            radius: 0.72,
            rotSpeed: (Math.random() - 0.5) * 2.0 + 1.2,
            floatSpeed: Math.random() * 2.0 + 1.5,
            timeOffset: Math.random() * Math.PI * 2
        });
    }

    updateTargets(dt) {
        const now = performance.now() * 0.001;
        for (let i = this.targets.length - 1; i >= 0; i--) {
            const t = this.targets[i];
            t.mesh.rotation.z += t.rotSpeed * dt;
            t.mesh.position.y = t.baseY + Math.sin(now * t.floatSpeed + t.timeOffset) * 0.25;
        }
    }

    /* =========================================================================
       COLLISION HANDLING & CATCH / THROW INTERACTION
       ========================================================================= */

    checkWeaponCollisions(handsData) {
        for (const key in this.swordRenderer.swords) {
            const weapon = this.swordRenderer.swords[key];
            const hand = handsData[key];

            if (!weapon.root.visible || !hand) continue;

            const pBaseCurr = weapon.currentWorldBase;
            const pTipCurr = weapon.currentWorldTip;

            if (!weapon.prevWorldBase) weapon.prevWorldBase = pBaseCurr.clone();
            if (!weapon.prevWorldTip) weapon.prevWorldTip = pTipCurr.clone();

            // 1. Fruit Mode Collision (Wajib Mengepalkan Tangan untuk Menebas)
            if (this.currentMode === 'fruit') {
                for (let i = this.fruits.length - 1; i >= 0; i--) {
                    const fruit = this.fruits[i];
                    const fPos = fruit.mesh.position;
                    const hitRadius = fruit.radius + 0.22;

                    let isTouching = false;
                    let hitBase = pBaseCurr;
                    let hitTip = pTipCurr;

                    for (let step = 0; step <= 3; step++) {
                        const alpha = step / 3.0;
                        const pBase = new THREE.Vector3().lerpVectors(weapon.prevWorldBase, pBaseCurr, alpha);
                        const pTip = new THREE.Vector3().lerpVectors(weapon.prevWorldTip, pTipCurr, alpha);

                        const dist = this.pointToSegmentDistance(fPos, pBase, pTip);
                        if (dist < hitRadius) {
                            isTouching = true;
                            hitBase = pBase;
                            hitTip = pTip;
                            break;
                        }
                    }

                    if (isTouching) {
                        if (hand.isFist) {
                            this.sliceFruit(fruit, i, hand.velocity, hitBase, hitTip);
                        } else {
                            fruit.mesh.scale.set(1.18, 1.18, 1.18);
                            if (Math.random() < 0.25) {
                                this.swordRenderer.spawnImpactSparks(fPos, 2, 0xffd700);
                            }
                        }
                    } else {
                        fruit.mesh.scale.lerp(new THREE.Vector3(1, 1, 1), 0.15);
                    }
                }
            }

            // 2. Badminton Mode Collision (Tangkis & Smash Shuttlecock)
            if (this.currentMode === 'badminton') {
                for (let i = this.shuttlecocks.length - 1; i >= 0; i--) {
                    const cock = this.shuttlecocks[i];
                    if (cock.smashed) continue;

                    const cPos = cock.mesh.position;
                    const hitRadius = cock.radius + 0.28;

                    let isHit = false;
                    for (let step = 0; step <= 3; step++) {
                        const alpha = step / 3.0;
                        const pBase = new THREE.Vector3().lerpVectors(weapon.prevWorldBase, pBaseCurr, alpha);
                        const pTip = new THREE.Vector3().lerpVectors(weapon.prevWorldTip, pTipCurr, alpha);

                        const dist = this.pointToSegmentDistance(cPos, pBase, pTip);
                        if (dist < hitRadius) {
                            isHit = true;
                            this.smashShuttlecock(cock, hand.velocity, pBase, pTip);
                            break;
                        }
                    }
                }
            }

            // 3. Catch & Throw Mode Collision (Lempar & Tangkap Bola 🏀)
            if (this.currentMode === 'catch_throw') {
                // A. TAHAP TANGKAP (Catch Mode)
                if (this.catchThrowPhase === 'catch' && !this.heldBall) {
                    for (let i = this.balls.length - 1; i >= 0; i--) {
                        const ball = this.balls[i];
                        if (ball.thrownByPlayer) continue;

                        const bPos = ball.mesh.position;
                        const catchDist = bPos.distanceTo(hand.position);

                        // If ball is within catch range near screen:
                        if (catchDist < 0.70 && bPos.z >= -1.1 && bPos.z <= 1.5) {
                            // Player clenches hand into a FIST (✊) to catch the ball!
                            if (hand.isFist) {
                                this.catchBall(ball, i, key, hand);
                                break;
                            }
                        }
                    }
                }

                // B. TAHAP LEMPAR (Throw Mode)
                if (this.catchThrowPhase === 'throw' && this.heldBall && this.heldBall.handKey === key) {
                    const lastWasFist = this.lastHandFistState[key] || false;
                    const isFistNow = hand.isFist;

                    // Player was holding ball in fist and now OPENS HAND (✋) or thrusts forward with speed:
                    const releasedFist = (lastWasFist && !isFistNow);
                    const fastThrust = (!isFistNow && (hand.speed > 3.2 || hand.velocity.z < -2.2));

                    if (releasedFist || fastThrust) {
                        this.throwBall(hand);
                    }
                }
            }

            this.lastHandFistState[key] = hand.isFist;
            weapon.prevWorldBase.copy(pBaseCurr);
            weapon.prevWorldTip.copy(pTipCurr);
        }

        // C. Check Collisions between Player-Thrown Balls and Targets
        if (this.currentMode === 'catch_throw') {
            for (let b = this.balls.length - 1; b >= 0; b--) {
                const ball = this.balls[b];
                if (!ball.thrownByPlayer) continue;

                for (let t = this.targets.length - 1; t >= 0; t--) {
                    const target = this.targets[t];
                    const dist = ball.mesh.position.distanceTo(target.mesh.position);

                    if (dist < target.radius + ball.radius) {
                        this.hitTarget(ball, b, target, t);
                        break;
                    }
                }
            }
        }
    }

    catchBall(ball, ballIndex, handKey, hand) {
        // Remove from flying balls array
        this.balls.splice(ballIndex, 1);

        // Attach as held ball
        this.heldBall = {
            ball: ball,
            handKey: handKey
        };

        // Switch to Throw turn
        this.catchThrowPhase = 'throw';
        if (this.onPhaseChange) this.onPhaseChange('throw');

        // Score & combo
        const pointGain = 20;
        this.score += pointGain;
        this.itemsHit++;

        this.combo++;
        this.comboTimer = this.comboDuration;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;

        if (this.onScoreUpdate) this.onScoreUpdate(this.score);
        if (this.onItemCountUpdate) this.onItemCountUpdate(this.itemsHit, 'catch_throw');
        if (this.onComboUpdate) this.onComboUpdate(this.combo);

        // Sound & Impact Sparks
        if (this.soundEngine) this.soundEngine.playBallCatch();
        this.swordRenderer.spawnImpactSparks(hand.position, 35, 0x00ff88);

        const text = this.combo > 1 ? `+20 CATCH! (${this.combo}x)` : `+20 CATCH! 🧤`;
        if (this.onFloatingText) this.onFloatingText(text, hand.position, '#00ff88');

        // Ensure targets are ready in background
        if (this.targets.length === 0) {
            this.spawnTargets();
        }
    }

    throwBall(hand) {
        if (!this.heldBall) return;

        const ball = this.heldBall.ball;
        const throwPos = hand.position.clone();
        ball.mesh.position.copy(throwPos);

        // Calculate 3D Throw Velocity (Forward towards targets + hand momentum)
        const forwardSpeed = Math.max(16.0, 16.0 + hand.speed * 2.2);
        const vx = hand.velocity.x * 0.9 + (Math.random() - 0.5) * 0.5;
        const vy = Math.max(1.2, hand.velocity.y * 0.8 + 2.0);
        const vz = -forwardSpeed;

        ball.velocity.set(vx, vy, vz);
        ball.thrownByPlayer = true;
        ball.spin.set((Math.random() - 0.5) * 16.0, (Math.random() - 0.5) * 16.0, 10.0);

        // Flash energy burst on throw release
        this.swordRenderer.spawnImpactSparks(throwPos, 35, 0xffaa00);
        this.swordRenderer.spawnImpactSparks(throwPos, 20, 0x00f0ff);

        // Add back to active flying balls
        this.balls.push(ball);
        this.heldBall = null;

        if (this.trajGuideGroup) this.trajGuideGroup.visible = false;

        if (this.soundEngine) this.soundEngine.playBallThrow();
        if (this.onFloatingText) this.onFloatingText('LEMPAR! 🎯', throwPos, '#ffaa00');
    }

    hitTarget(ball, ballIndex, target, targetIndex) {
        const hitPos = target.mesh.position.clone();

        // 1. Remove Target and Ball
        this.scene.remove(target.mesh);
        this.disposeObject(target.mesh);
        this.targets.splice(targetIndex, 1);

        this.scene.remove(ball.mesh);
        this.disposeObject(ball.mesh);
        this.balls.splice(ballIndex, 1);

        // 2. Score & Stats (+30 Points for Target Hit!)
        const pointGain = 30;
        this.score += pointGain;
        this.itemsHit++;

        this.combo++;
        this.comboTimer = this.comboDuration;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;

        if (this.onScoreUpdate) this.onScoreUpdate(this.score);
        if (this.onItemCountUpdate) this.onItemCountUpdate(this.itemsHit, 'catch_throw');
        if (this.onComboUpdate) this.onComboUpdate(this.combo);

        // 3. Audio & Explosion Sparks
        if (this.soundEngine) {
            this.soundEngine.playTargetHit();
            if (this.combo > 1) this.soundEngine.playCombo(this.combo);
        }
        this.swordRenderer.spawnImpactSparks(hitPos, 50, 0x00f0ff);
        this.swordRenderer.spawnImpactSparks(hitPos, 30, 0xff0055);

        const text = this.combo > 1 ? `+30 BULLSEYE! (${this.combo}x)` : `+30 BULLSEYE! 🎯`;
        if (this.onFloatingText) this.onFloatingText(text, hitPos, '#00f0ff');

        // 4. Switch Phase back to CATCH
        this.catchThrowPhase = 'catch';
        this.pitchCooldown = 0.7;
        if (this.onPhaseChange) this.onPhaseChange('catch');
    }

    sliceFruit(fruit, index, handVelocity, pBase, pTip) {
        this.fruits.splice(index, 1);

        const cutPos = fruit.mesh.position.clone();
        const cutNormal = new THREE.Vector3().subVectors(pTip, pBase).normalize();

        const pointGain = 10;
        this.score += pointGain;
        this.itemsHit++;

        this.combo++;
        this.comboTimer = this.comboDuration;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;

        if (this.onScoreUpdate) this.onScoreUpdate(this.score);
        if (this.onItemCountUpdate) this.onItemCountUpdate(this.itemsHit, 'fruit');
        if (this.onComboUpdate) this.onComboUpdate(this.combo);

        if (this.soundEngine) {
            this.soundEngine.playSlice(this.combo > 4 ? 'critical' : 'clean');
            if (this.combo > 1) this.soundEngine.playCombo(this.combo);
        }

        const comboText = this.combo > 1 ? `+10 (${this.combo}x COMBO!)` : `+10`;
        if (this.onFloatingText) this.onFloatingText(comboText, cutPos, fruit.innerColor);

        this.createFruitHalves(fruit, cutNormal, handVelocity);
        this.spawnJuiceSplash(cutPos, fruit.outerColor, fruit.innerColor, 40);

        this.scene.remove(fruit.mesh);
        this.disposeObject(fruit.mesh);
    }

    createFruitHalves(fruit, cutNormal, handVel) {
        const radius = fruit.radius;
        const halfGeo = new THREE.SphereGeometry(radius * 0.95, 16, 12, 0, Math.PI);
        const outerMat = new THREE.MeshStandardMaterial({ color: fruit.outerColor, roughness: 0.4 });
        const innerMat = new THREE.MeshStandardMaterial({ color: fruit.innerColor, roughness: 0.3, side: THREE.DoubleSide });

        let splitDir = new THREE.Vector3().crossVectors(cutNormal, new THREE.Vector3(0, 0, 1)).normalize();
        if (splitDir.lengthSq() < 0.1) splitDir.set(1, 0, 0);

        for (let i = 0; i < 2; i++) {
            const side = (i === 0 ? 1 : -1);
            const halfGroup = new THREE.Group();
            halfGroup.position.copy(fruit.mesh.position);
            halfGroup.rotation.copy(fruit.mesh.rotation);

            const outerMesh = new THREE.Mesh(halfGeo, outerMat);
            if (i === 1) outerMesh.rotation.y = Math.PI;
            halfGroup.add(outerMesh);

            const discGeo = new THREE.CircleGeometry(radius * 0.93, 16);
            const discMesh = new THREE.Mesh(discGeo, innerMat);
            discMesh.rotation.y = (i === 0 ? Math.PI / 2 : -Math.PI / 2);
            halfGroup.add(discMesh);

            this.scene.add(halfGroup);

            this.debris.push({
                mesh: halfGroup,
                velocity: new THREE.Vector3()
                    .copy(handVel)
                    .multiplyScalar(0.3)
                    .addScaledVector(splitDir, side * 2.8)
                    .add(new THREE.Vector3(0, 1.2, 0)),
                rotVelocity: new THREE.Vector3((Math.random() - 0.5) * 6.0, (Math.random() - 0.5) * 6.0, (Math.random() - 0.5) * 6.0),
                life: 1.4
            });
        }
    }

    smashShuttlecock(cock, handVel, pBase, pTip) {
        cock.smashed = true;

        // Smash return trajectory (high speed back to the arena!)
        const returnSpeed = 16.0 + Math.random() * 5.0;
        const smashX = (Math.random() - 0.5) * 6.0;
        const smashY = Math.random() * 3.5 + 1.2;

        cock.velocity.set(smashX, smashY, -returnSpeed);
        cock.spinSpeed = 25.0;

        // Points & Stats
        const pointGain = 20;
        this.score += pointGain;
        this.itemsHit++;

        this.combo++;
        this.comboTimer = this.comboDuration;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;

        if (this.onScoreUpdate) this.onScoreUpdate(this.score);
        if (this.onItemCountUpdate) this.onItemCountUpdate(this.itemsHit, 'badminton');
        if (this.onComboUpdate) this.onComboUpdate(this.combo);

        // Sound & FX
        if (this.soundEngine) {
            this.soundEngine.playBadmintonSmash(true);
            if (this.combo > 1) this.soundEngine.playCombo(this.combo);
        }

        // Impact spark shockwave
        this.swordRenderer.spawnImpactSparks(cock.mesh.position, 45, 0x00f0ff);

        const text = this.combo > 1 ? `+20 SMASH! (${this.combo}x)` : `+20 SMASH!`;
        if (this.onFloatingText) this.onFloatingText(text, cock.mesh.position, '#00f0ff');
    }

    pointToSegmentDistance(point, a, b) {
        const ab = new THREE.Vector3().subVectors(b, a);
        const ap = new THREE.Vector3().subVectors(point, a);
        const abLenSq = ab.lengthSq();

        if (abLenSq === 0) return ap.length();

        const t = Math.max(0, Math.min(1, ap.dot(ab) / abLenSq));
        const closestPoint = new THREE.Vector3().copy(a).addScaledVector(ab, t);

        return point.distanceTo(closestPoint);
    }
}

window.GameplayManager = GameplayManager;
