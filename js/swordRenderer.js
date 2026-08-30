/**
 * 3D Sword Renderer & Visual FX using Three.js
 * Generates modular 3D swords, dynamic ribbon slash trails, and particle effects.
 */
class SwordRenderer {
    constructor(scene) {
        this.scene = scene;

        // Current sword configuration
        this.currentType = 'katana'; // 'katana' | 'lightsaber' | 'flame' | 'frost' | 'thunder'
        this.currentColorHex = 0x00f0ff;
        this.currentBladeLength = 2.15; // Sleek and compact blade length
        this.bladeScale = 1.0;

        // Active sword instances for Left and Right hands
        this.swords = {
            Right: this.createSwordInstance('Right'),
            Left: this.createSwordInstance('Left')
        };

        // Global spark particle system for hit/slash impacts
        this.impactParticles = [];
        this.initParticlePool();
    }

    createSwordInstance(handedness) {
        const root = new THREE.Group();
        root.name = `Sword_${handedness}`;
        root.visible = false;
        this.scene.add(root);

        // Sub-groups
        const modelGroup = new THREE.Group();
        root.add(modelGroup);

        // Blade Point Light for dynamic glow
        const light = new THREE.PointLight(this.currentColorHex, 2.5, 5.0);
        light.position.set(0, 1.2, 0);
        root.add(light);

        // Slash Trail setup
        const trailHistoryMax = 22;
        const trailPositions = [];
        for (let i = 0; i < trailHistoryMax; i++) {
            trailPositions.push({
                base: new THREE.Vector3(),
                tip: new THREE.Vector3(),
                time: 0,
                active: false
            });
        }

        // Ribbon Geometry & Mesh
        // Each segment has 2 triangles (4 vertices) -> (trailHistoryMax - 1) * 6 vertices
        const segmentCount = trailHistoryMax - 1;
        const vertexCount = segmentCount * 6;
        const positions = new Float32Array(vertexCount * 3);
        const uvs = new Float32Array(vertexCount * 2);
        const colors = new Float32Array(vertexCount * 4); // RGBA or RGB

        const trailGeo = new THREE.BufferGeometry();
        trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        trailGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        trailGeo.setAttribute('color', new THREE.BufferAttribute(colors, 4));

        const trailMat = new THREE.MeshBasicMaterial({
            color: this.currentColorHex,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false,
            vertexColors: true
        });

        const trailMesh = new THREE.Mesh(trailGeo, trailMat);
        trailMesh.frustumCulled = false;
        this.scene.add(trailMesh);

        // Elemental particle system for this sword
        const auraParticles = this.createAuraParticleSystem();
        root.add(auraParticles.mesh);

        return {
            handedness,
            root,
            modelGroup,
            light,
            trailHistoryMax,
            trailPositions,
            trailGeo,
            trailMat,
            trailMesh,
            auraParticles,
            // Animation states
            ignitionProgress: 1.0, // 0 = retracted, 1 = fully extended
            targetIgnition: 1.0,
            bladeMesh: null,
            tipMarker: new THREE.Vector3(0, 2.4, 0),
            baseMarker: new THREE.Vector3(0, 0.2, 0),
            currentWorldTip: new THREE.Vector3(),
            currentWorldBase: new THREE.Vector3(),
            lockedPosition: null,
            lockedQuaternion: null,
            wasFist: false
        };
    }

    createAuraParticleSystem() {
        const count = 60;
        const geo = new THREE.BufferGeometry();
        const positions = new Float32Array(count * 3);
        const velocities = [];
        const lifetimes = new Float32Array(count);

        for (let i = 0; i < count; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 0.1;
            positions[i * 3 + 1] = Math.random() * 2.2;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 0.1;
            velocities.push(new THREE.Vector3(
                (Math.random() - 0.5) * 0.3,
                Math.random() * 0.6 + 0.2,
                (Math.random() - 0.5) * 0.3
            ));
            lifetimes[i] = Math.random();
        }

        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        const mat = new THREE.PointsMaterial({
            size: 0.12,
            color: this.currentColorHex,
            transparent: true,
            opacity: 0.7,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        const mesh = new THREE.Points(geo, mat);
        return { mesh, geo, mat, count, velocities, lifetimes };
    }

    initParticlePool() {
        const maxImpacts = 300;
        const geo = new THREE.BufferGeometry();
        const positions = new Float32Array(maxImpacts * 3);
        const colors = new Float32Array(maxImpacts * 3);
        const sizes = new Float32Array(maxImpacts);

        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

        const mat = new THREE.PointsMaterial({
            size: 0.15,
            vertexColors: true,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.impactSystem = {
            mesh: new THREE.Points(geo, mat),
            geo,
            mat,
            maxParticles: maxImpacts,
            particles: []
        };
        this.scene.add(this.impactSystem.mesh);
    }

    /**
     * Spawn burst of impact sparks when sword cuts target
     */
    spawnImpactSparks(worldPos, count = 35, colorHex = null) {
        const color = new THREE.Color(colorHex || this.currentColorHex);
        for (let i = 0; i < count; i++) {
            const speed = Math.random() * 4.0 + 1.5;
            const theta = Math.random() * Math.PI * 2;
            const phi = (Math.random() - 0.5) * Math.PI;

            this.impactSystem.particles.push({
                x: worldPos.x + (Math.random() - 0.5) * 0.2,
                y: worldPos.y + (Math.random() - 0.5) * 0.2,
                z: worldPos.z + (Math.random() - 0.5) * 0.2,
                vx: Math.cos(phi) * Math.cos(theta) * speed,
                vy: Math.sin(phi) * speed + 1.2,
                vz: Math.cos(phi) * Math.sin(theta) * speed,
                r: color.r,
                g: color.g,
                b: color.b,
                size: Math.random() * 0.18 + 0.08,
                life: 1.0,
                decay: Math.random() * 2.0 + 1.8
            });
        }
    }

    /**
     * Build 3D models for the chosen sword type
     */
    rebuildSwords() {
        for (const key in this.swords) {
            const sword = this.swords[key];
            // Clear existing models
            while (sword.modelGroup.children.length > 0) {
                const child = sword.modelGroup.children[0];
                sword.modelGroup.remove(child);
                if (child.geometry) child.geometry.dispose();
                if (child.material) {
                    if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
                    else child.material.dispose();
                }
            }

            // Update materials & colors
            sword.light.color.setHex(this.currentColorHex);
            sword.trailMat.color.setHex(this.currentColorHex);
            sword.auraParticles.mesh.visible = (this.currentType !== 'racket' && this.currentType !== 'glove');

            // Construct new sword geometry
            this.buildSwordModel(sword);
        }
    }

    buildSwordModel(sword) {
        const type = this.currentType;
        const color = this.currentColorHex;

        if (type === 'katana') {
            this.buildCyberKatana(sword, color);
        } else if (type === 'lightsaber') {
            this.buildLightsaber(sword, color);
        } else if (type === 'flame') {
            this.buildFlameBlade(sword, color);
        } else if (type === 'frost') {
            this.buildFrostGreatsword(sword, color);
        } else if (type === 'thunder') {
            this.buildThunderRapier(sword, color);
        } else if (type === 'racket') {
            this.buildBadmintonRacket(sword, color);
        } else if (type === 'glove') {
            this.buildCyberGlove(sword, color);
        }
    }

    buildCyberGlove(sword, colorHex) {
        const group = sword.modelGroup;
        const isLeft = (sword.handedness === 'Left');

        // 1. Forearm / Wrist Bracer Cuff (Glove sleeve)
        const cuffGeo = new THREE.CylinderGeometry(0.048, 0.056, 0.22, 14);
        const cuffMat = new THREE.MeshStandardMaterial({
            color: 0x161822,
            metalness: 0.85,
            roughness: 0.25
        });
        const cuff = new THREE.Mesh(cuffGeo, cuffMat);
        cuff.position.y = -0.18;
        group.add(cuff);

        // Neon Cuff Power Band
        const cuffRingGeo = new THREE.TorusGeometry(0.052, 0.005, 6, 20);
        const cuffRingMat = new THREE.MeshBasicMaterial({ color: colorHex });
        const cuffRing = new THREE.Mesh(cuffRingGeo, cuffRingMat);
        cuffRing.rotation.x = Math.PI / 2;
        cuffRing.position.y = -0.15;
        group.add(cuffRing);

        // 2. Anatomical Palm Body (Padded athletic cyber glove)
        const palmGroup = new THREE.Group();
        group.add(palmGroup);

        const palmGeo = new THREE.BoxGeometry(0.14, 0.16, 0.065);
        const palmMat = new THREE.MeshStandardMaterial({
            color: 0x1e2230,
            roughness: 0.5,
            metalness: 0.4
        });
        const palmMesh = new THREE.Mesh(palmGeo, palmMat);
        palmMesh.position.set(0, 0.04, -0.01);
        palmGroup.add(palmMesh);

        // Palm Back Armor Shell (Cybernetic hand plate)
        const plateGeo = new THREE.BoxGeometry(0.13, 0.13, 0.02);
        const plateMat = new THREE.MeshStandardMaterial({
            color: 0x0f1118,
            metalness: 0.95,
            roughness: 0.15
        });
        const plateMesh = new THREE.Mesh(plateGeo, plateMat);
        plateMesh.position.set(0, 0.04, -0.045);
        palmGroup.add(plateMesh);

        // Glowing Magnetic Core in Center of Palm
        const coreGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.015, 16);
        const coreMat = new THREE.MeshBasicMaterial({ color: colorHex });
        const core = new THREE.Mesh(coreGeo, coreMat);
        core.rotation.x = Math.PI / 2;
        core.position.set(0, 0.035, 0.025);
        palmGroup.add(core);

        // Magnetic Pulse Ring
        const ringGeo = new THREE.TorusGeometry(0.042, 0.004, 6, 20);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(0, 0.035, 0.027);
        palmGroup.add(ring);

        // 3. Articulated 5 Fingers
        sword.fingerJoints = {};

        const fingerConfigs = [
            { name: 'index',  x: isLeft ? 0.045 : -0.045,  y: 0.12, z: 0, length: 0.052, width: 0.022 },
            { name: 'middle', x: isLeft ? 0.015 : -0.015,  y: 0.128, z: 0, length: 0.058, width: 0.023 },
            { name: 'ring',   x: isLeft ? -0.015 : 0.015,  y: 0.12, z: 0, length: 0.052, width: 0.022 },
            { name: 'pinky',  x: isLeft ? -0.045 : 0.045,  y: 0.108, z: 0, length: 0.042, width: 0.020 }
        ];

        const skinMat = new THREE.MeshStandardMaterial({
            color: 0x282c3c,
            roughness: 0.45,
            metalness: 0.5
        });

        const tipNeonMat = new THREE.MeshBasicMaterial({ color: colorHex });

        // Build 4 Fingers (Index, Middle, Ring, Pinky)
        fingerConfigs.forEach(cfg => {
            const mcpPivot = new THREE.Group();
            mcpPivot.position.set(cfg.x, cfg.y, cfg.z);
            palmGroup.add(mcpPivot);

            // Proximal Phalanx
            const proxGeo = new THREE.CylinderGeometry(cfg.width * 0.5, cfg.width * 0.55, cfg.length, 8);
            const proxMesh = new THREE.Mesh(proxGeo, skinMat);
            proxMesh.position.y = cfg.length * 0.5;
            mcpPivot.add(proxMesh);

            // Knuckle Armor Guard
            const knuckGeo = new THREE.BoxGeometry(cfg.width * 1.1, cfg.width * 0.8, cfg.width * 1.1);
            const knuckMesh = new THREE.Mesh(knuckGeo, plateMat);
            knuckMesh.position.set(0, 0.005, -0.015);
            mcpPivot.add(knuckMesh);

            // PIP Pivot (Middle joint)
            const pipPivot = new THREE.Group();
            pipPivot.position.y = cfg.length;
            mcpPivot.add(pipPivot);

            const distGeo = new THREE.CylinderGeometry(cfg.width * 0.42, cfg.width * 0.5, cfg.length * 0.85, 8);
            const distMesh = new THREE.Mesh(distGeo, skinMat);
            distMesh.position.y = (cfg.length * 0.85) * 0.5;
            pipPivot.add(distMesh);

            // Fingertip Glowing Pad
            const tipGeo = new THREE.SphereGeometry(cfg.width * 0.42, 8, 8);
            const tipMesh = new THREE.Mesh(tipGeo, tipNeonMat);
            tipMesh.position.y = cfg.length * 0.85;
            pipPivot.add(tipMesh);

            sword.fingerJoints[cfg.name] = { mcp: mcpPivot, pip: pipPivot };
        });

        // 4. Build Articulated Thumb
        const thumbMcp = new THREE.Group();
        const thumbX = isLeft ? 0.075 : -0.075;
        thumbMcp.position.set(thumbX, 0.015, 0.01);
        thumbMcp.rotation.z = isLeft ? -0.45 : 0.45;
        thumbMcp.rotation.y = isLeft ? -0.3 : 0.3;
        palmGroup.add(thumbMcp);

        const thumbProxGeo = new THREE.CylinderGeometry(0.013, 0.015, 0.048, 8);
        const thumbProx = new THREE.Mesh(thumbProxGeo, skinMat);
        thumbProx.position.y = 0.024;
        thumbMcp.add(thumbProx);

        const thumbIp = new THREE.Group();
        thumbIp.position.y = 0.048;
        thumbMcp.add(thumbIp);

        const thumbDistGeo = new THREE.CylinderGeometry(0.011, 0.013, 0.042, 8);
        const thumbDist = new THREE.Mesh(thumbDistGeo, skinMat);
        thumbDist.position.y = 0.021;
        thumbIp.add(thumbDist);

        const thumbTipGeo = new THREE.SphereGeometry(0.011, 8, 8);
        const thumbTip = new THREE.Mesh(thumbTipGeo, tipNeonMat);
        thumbTip.position.y = 0.042;
        thumbIp.add(thumbTip);

        sword.fingerJoints['thumb'] = { mcp: thumbMcp, pip: thumbIp };

        sword.bladeMesh = core;
        sword.tipMarker.set(0, 0.22, 0);
        sword.baseMarker.set(0, -0.10, 0);
    }

    buildBadmintonRacket(sword, colorHex) {
        const group = sword.modelGroup;

        // 1. Grip / Handle (Grip tape wrap)
        const gripGeo = new THREE.CylinderGeometry(0.024, 0.027, 0.36, 10);
        const gripMat = new THREE.MeshStandardMaterial({
            color: 0x141418,
            roughness: 0.85,
            metalness: 0.1
        });
        const grip = new THREE.Mesh(gripGeo, gripMat);
        grip.position.y = -0.20;
        group.add(grip);

        // Grip wrap rings (neon accent)
        for (let i = 0; i < 4; i++) {
            const ringGeo = new THREE.TorusGeometry(0.028, 0.0035, 6, 16);
            const ringMat = new THREE.MeshBasicMaterial({ color: colorHex });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.rotation.x = Math.PI / 2;
            ring.position.y = -0.32 + i * 0.07;
            group.add(ring);
        }

        // Butt Cap (bottom of handle)
        const capGeo = new THREE.CylinderGeometry(0.030, 0.025, 0.04, 10);
        const capMat = new THREE.MeshStandardMaterial({ color: 0x08080c, metalness: 0.8 });
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.y = -0.39;
        group.add(cap);

        // Cone Collar (top of grip)
        const collarGeo = new THREE.CylinderGeometry(0.013, 0.024, 0.05, 12);
        const collarMat = new THREE.MeshStandardMaterial({ color: 0x202028, metalness: 0.9 });
        const collar = new THREE.Mesh(collarGeo, collarMat);
        collar.position.y = -0.005;
        group.add(collar);

        // 2. Slim Carbon Shaft
        const shaftGeo = new THREE.CylinderGeometry(0.008, 0.009, 0.50, 12);
        const shaftMat = new THREE.MeshStandardMaterial({
            color: 0x181820,
            metalness: 0.95,
            roughness: 0.15
        });
        const shaft = new THREE.Mesh(shaftGeo, shaftMat);
        shaft.position.y = 0.265;
        group.add(shaft);

        // 3. T-Joint Connector
        const tJointGeo = new THREE.CylinderGeometry(0.014, 0.009, 0.05, 12);
        const tJointMat = new THREE.MeshStandardMaterial({ color: 0x30303c, metalness: 0.9 });
        const tJoint = new THREE.Mesh(tJointGeo, tJointMat);
        tJoint.position.y = 0.53;
        group.add(tJoint);

        // 4. Isometric Racket Head Frame
        const headGroup = new THREE.Group();
        headGroup.position.y = 0.85;
        group.add(headGroup);
        sword.bladeMesh = headGroup;

        // Outer Metallic Frame (Oval Torus)
        const frameGeo = new THREE.TorusGeometry(0.23, 0.010, 12, 32);
        const frameMat = new THREE.MeshStandardMaterial({
            color: 0x1e2028,
            metalness: 0.9,
            roughness: 0.2
        });
        const frame = new THREE.Mesh(frameGeo, frameMat);
        frame.scale.set(1.0, 1.34, 1.0);
        headGroup.add(frame);

        // Neon Glow Frame Outer Ring
        const glowFrameGeo = new THREE.TorusGeometry(0.236, 0.006, 8, 32);
        const glowFrameMat = new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending
        });
        const glowFrame = new THREE.Mesh(glowFrameGeo, glowFrameMat);
        glowFrame.scale.set(1.0, 1.34, 1.0);
        headGroup.add(glowFrame);

        // 5. String Bed (Senar Raket Grid)
        const stringMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending
        });

        // Vertical Strings
        for (let vx = -3; vx <= 3; vx++) {
            const sx = vx * 0.052;
            const h = Math.sqrt(Math.max(0, (0.23 * 0.23) - (sx * sx))) * 1.34 * 1.9;
            if (h > 0.1) {
                const strGeo = new THREE.CylinderGeometry(0.0018, 0.0018, h, 4);
                const strMesh = new THREE.Mesh(strGeo, stringMat);
                strMesh.position.x = sx;
                headGroup.add(strMesh);
            }
        }

        // Horizontal Strings
        for (let hy = -4; hy <= 4; hy++) {
            const sy = hy * 0.062;
            const w = Math.sqrt(Math.max(0, 1.0 - Math.pow(sy / (0.23 * 1.34), 2))) * 0.23 * 1.9;
            if (w > 0.08) {
                const strGeo = new THREE.CylinderGeometry(0.0018, 0.0018, w, 4);
                const strMesh = new THREE.Mesh(strGeo, stringMat);
                strMesh.rotation.z = Math.PI / 2;
                strMesh.position.y = sy;
                headGroup.add(strMesh);
            }
        }

        // 6. Tip Marker (top of racket head) & Base Marker
        sword.tipMarker.set(0, 1.18, 0);
        sword.baseMarker.set(0, 0.53, 0);
    }

    buildCyberKatana(sword, colorHex) {
        const group = sword.modelGroup;

        // 1. Hilt (Tsuka) - Sleek & Compact
        const hiltGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.42, 12);
        const hiltMat = new THREE.MeshStandardMaterial({
            color: 0x111115,
            roughness: 0.7,
            metalness: 0.3
        });
        const hilt = new THREE.Mesh(hiltGeo, hiltMat);
        hilt.position.y = -0.21;
        group.add(hilt);

        // Hilt Wrap Rings (Neon Cyber Accent)
        for (let i = 0; i < 5; i++) {
            const ringGeo = new THREE.TorusGeometry(0.034, 0.006, 8, 16);
            const ringMat = new THREE.MeshBasicMaterial({ color: colorHex });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.rotation.x = Math.PI / 2;
            ring.position.y = -0.35 + i * 0.07;
            group.add(ring);
        }

        // Pommel (Kashira)
        const pommelGeo = new THREE.CylinderGeometry(0.036, 0.025, 0.06, 12);
        const pommelMat = new THREE.MeshStandardMaterial({ color: 0x222228, metalness: 0.8, roughness: 0.2 });
        const pommel = new THREE.Mesh(pommelGeo, pommelMat);
        pommel.position.y = -0.44;
        group.add(pommel);

        // 2. Guard (Tsuba)
        const tsubaGeo = new THREE.BoxGeometry(0.16, 0.02, 0.11);
        const tsubaMat = new THREE.MeshStandardMaterial({
            color: 0x1e1e24,
            metalness: 0.9,
            roughness: 0.2
        });
        const tsuba = new THREE.Mesh(tsubaGeo, tsubaMat);
        tsuba.position.y = 0.01;
        group.add(tsuba);

        // Tsuba Glow Ring
        const tsubaGlowGeo = new THREE.BoxGeometry(0.175, 0.008, 0.125);
        const tsubaGlowMat = new THREE.MeshBasicMaterial({ color: colorHex });
        const tsubaGlow = new THREE.Mesh(tsubaGlowGeo, tsubaGlowMat);
        tsubaGlow.position.y = 0.01;
        group.add(tsubaGlow);

        // 3. Katana Blade
        const bladeLength = this.currentBladeLength;
        const bladeGroup = new THREE.Group();
        bladeGroup.position.y = 0.02;
        group.add(bladeGroup);
        sword.bladeMesh = bladeGroup;

        // Metallic Steel Spine
        const spineGeo = new THREE.BoxGeometry(0.02, bladeLength, 0.055);
        const spineMat = new THREE.MeshStandardMaterial({
            color: 0x2a2c35,
            metalness: 0.95,
            roughness: 0.15
        });
        const spine = new THREE.Mesh(spineGeo, spineMat);
        spine.position.y = bladeLength / 2;
        spine.position.z = -0.008;
        bladeGroup.add(spine);

        // Glowing Laser Edge (Hamon)
        const edgeGeo = new THREE.BoxGeometry(0.008, bladeLength * 0.98, 0.028);
        const edgeMat = new THREE.MeshBasicMaterial({
            color: colorHex
        });
        const edge = new THREE.Mesh(edgeGeo, edgeMat);
        edge.position.y = (bladeLength * 0.98) / 2;
        edge.position.z = 0.028;
        bladeGroup.add(edge);

        // Outer Glow Aura
        const auraGeo = new THREE.BoxGeometry(0.028, bladeLength, 0.08);
        const auraMat = new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.25,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const aura = new THREE.Mesh(auraGeo, auraMat);
        aura.position.y = bladeLength / 2;
        bladeGroup.add(aura);

        // Tip Marker Position
        sword.tipMarker.set(0, bladeLength + 0.03, 0.015);
        sword.baseMarker.set(0, 0.03, 0);
    }

    buildLightsaber(sword, colorHex) {
        const group = sword.modelGroup;

        // 1. Chrome / Carbon Hilt - Compact & Slim
        const hiltGeo = new THREE.CylinderGeometry(0.036, 0.04, 0.38, 20);
        const hiltMat = new THREE.MeshStandardMaterial({
            color: 0x33353c,
            metalness: 0.95,
            roughness: 0.18
        });
        const hilt = new THREE.Mesh(hiltGeo, hiltMat);
        hilt.position.y = -0.19;
        group.add(hilt);

        // Emitter Shroud (Top angled cut)
        const shroudGeo = new THREE.CylinderGeometry(0.046, 0.038, 0.09, 20);
        const shroudMat = new THREE.MeshStandardMaterial({ color: 0x111216, metalness: 0.8, roughness: 0.3 });
        const shroud = new THREE.Mesh(shroudGeo, shroudMat);
        shroud.position.y = 0.015;
        group.add(shroud);

        // Activation Switch
        const switchGeo = new THREE.BoxGeometry(0.022, 0.06, 0.03);
        const switchMat = new THREE.MeshBasicMaterial({ color: colorHex });
        const sw = new THREE.Mesh(switchGeo, switchMat);
        sw.position.set(0, -0.12, 0.042);
        group.add(sw);

        // 2. Plasma Blade
        const bladeLength = this.currentBladeLength;
        const bladeGroup = new THREE.Group();
        group.add(bladeGroup);
        sword.bladeMesh = bladeGroup;

        // Inner Super-Bright White Core
        const coreGeo = new THREE.CylinderGeometry(0.018, 0.018, bladeLength, 16);
        const coreMat = new THREE.MeshBasicMaterial({
            color: 0xffffff
        });
        const core = new THREE.Mesh(coreGeo, coreMat);
        core.position.y = bladeLength / 2;
        bladeGroup.add(core);

        // Rounded Tip Core
        const tipGeo = new THREE.SphereGeometry(0.018, 14, 14);
        const tipMesh = new THREE.Mesh(tipGeo, coreMat);
        tipMesh.position.y = bladeLength;
        bladeGroup.add(tipMesh);

        // Outer Translucent Energy Aura
        const outerGeo = new THREE.CylinderGeometry(0.042, 0.042, bladeLength, 18);
        const outerMat = new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const outer = new THREE.Mesh(outerGeo, outerMat);
        outer.position.y = bladeLength / 2;
        bladeGroup.add(outer);

        // Outer Tip Glow
        const outerTipGeo = new THREE.SphereGeometry(0.042, 14, 14);
        const outerTip = new THREE.Mesh(outerTipGeo, outerMat);
        outerTip.position.y = bladeLength;
        bladeGroup.add(outerTip);

        sword.tipMarker.set(0, bladeLength, 0);
        sword.baseMarker.set(0, 0.02, 0);
    }

    buildFlameBlade(sword, colorHex) {
        const group = sword.modelGroup;

        // 1. Dragon Bone Hilt - Compact
        const hiltGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.38, 8);
        const hiltMat = new THREE.MeshStandardMaterial({ color: 0x1f140e, roughness: 0.9 });
        const hilt = new THREE.Mesh(hiltGeo, hiltMat);
        hilt.position.y = -0.19;
        group.add(hilt);

        // Dragon Claw Guard
        const guardGeo = new THREE.BoxGeometry(0.22, 0.045, 0.09);
        const guardMat = new THREE.MeshStandardMaterial({ color: 0x5a2d0c, metalness: 0.6, roughness: 0.4 });
        const guard = new THREE.Mesh(guardGeo, guardMat);
        guard.position.y = 0.015;
        group.add(guard);

        // 2. Serrated Flame Blade
        const bladeLength = this.currentBladeLength;
        const bladeGroup = new THREE.Group();
        group.add(bladeGroup);
        sword.bladeMesh = bladeGroup;

        const bladeGeo = new THREE.ConeGeometry(0.08, bladeLength, 5);
        const bladeMat = new THREE.MeshStandardMaterial({
            color: 0x3d0b00,
            emissive: 0xff3300,
            emissiveIntensity: 0.6,
            roughness: 0.3,
            metalness: 0.5
        });
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.position.y = bladeLength / 2;
        bladeGroup.add(blade);

        // Flame Energy Aura
        const flameAuraGeo = new THREE.ConeGeometry(0.12, bladeLength * 1.03, 6);
        const flameAuraMat = new THREE.MeshBasicMaterial({
            color: 0xff6600,
            transparent: true,
            opacity: 0.5,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const flameAura = new THREE.Mesh(flameAuraGeo, flameAuraMat);
        flameAura.position.y = bladeLength / 2;
        bladeGroup.add(flameAura);

        sword.tipMarker.set(0, bladeLength, 0);
        sword.baseMarker.set(0, 0.02, 0);
    }

    buildFrostGreatsword(sword, colorHex) {
        const group = sword.modelGroup;

        // 1. Ice Crystal Hilt
        const hiltGeo = new THREE.CylinderGeometry(0.03, 0.034, 0.4, 6);
        const hiltMat = new THREE.MeshStandardMaterial({ color: 0x0a1c2a, metalness: 0.7, roughness: 0.3 });
        const hilt = new THREE.Mesh(hiltGeo, hiltMat);
        hilt.position.y = -0.20;
        group.add(hilt);

        // 2. Crystalline Diamond Blade
        const bladeLength = this.currentBladeLength * 1.05;
        const bladeGroup = new THREE.Group();
        group.add(bladeGroup);
        sword.bladeMesh = bladeGroup;

        const bladeGeo = new THREE.BoxGeometry(0.042, bladeLength, 0.12);
        const bladeMat = new THREE.MeshPhysicalMaterial({
            color: 0x88e5ff,
            emissive: 0x0088cc,
            emissiveIntensity: 0.4,
            roughness: 0.1,
            metalness: 0.1,
            transmission: 0.6,
            transparent: true,
            opacity: 0.85
        });
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.position.y = bladeLength / 2;
        bladeGroup.add(blade);

        // Glacial Glow Edge
        const edgeGeo = new THREE.BoxGeometry(0.015, bladeLength, 0.15);
        const edgeMat = new THREE.MeshBasicMaterial({
            color: 0xddffff,
            transparent: true,
            opacity: 0.6,
            blending: THREE.AdditiveBlending
        });
        const edge = new THREE.Mesh(edgeGeo, edgeMat);
        edge.position.y = bladeLength / 2;
        bladeGroup.add(edge);

        sword.tipMarker.set(0, bladeLength, 0);
        sword.baseMarker.set(0, 0.02, 0);
    }

    buildThunderRapier(sword, colorHex) {
        const group = sword.modelGroup;

        // 1. Basket Hilt
        const basketGeo = new THREE.SphereGeometry(0.08, 12, 12, 0, Math.PI);
        const basketMat = new THREE.MeshStandardMaterial({ color: 0x22222a, metalness: 0.9, roughness: 0.2, side: THREE.DoubleSide });
        const basket = new THREE.Mesh(basketGeo, basketMat);
        basket.rotation.x = Math.PI / 2;
        basket.position.y = -0.015;
        group.add(basket);

        const hiltGeo = new THREE.CylinderGeometry(0.024, 0.028, 0.32, 12);
        const hilt = new THREE.Mesh(hiltGeo, basketMat);
        hilt.position.y = -0.17;
        group.add(hilt);

        // 2. Needle Blade
        const bladeLength = this.currentBladeLength * 1.1;
        const bladeGroup = new THREE.Group();
        group.add(bladeGroup);
        sword.bladeMesh = bladeGroup;

        const bladeGeo = new THREE.ConeGeometry(0.018, bladeLength, 8);
        const bladeMat = new THREE.MeshStandardMaterial({
            color: 0xeeeeff,
            metalness: 0.98,
            roughness: 0.1
        });
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.position.y = bladeLength / 2;
        bladeGroup.add(blade);

        // Electric Core
        const lightningMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending
        });
        const lightning = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.003, bladeLength, 6), lightningMat);
        lightning.position.y = bladeLength / 2;
        bladeGroup.add(lightning);

        sword.tipMarker.set(0, bladeLength, 0);
        sword.baseMarker.set(0, 0.01, 0);
    }

    /**
     * Update sword transforms, blade ignition, slash trails, and particle aura
     */
    update(handsData, dt, soundEngine) {
        const now = performance.now();

        // 1. Update each hand's sword
        for (const key in this.swords) {
            const sword = this.swords[key];
            const hand = handsData[key];

            if (!hand || !hand.detected) {
                // If hand not seen for a short time, smoothly hide
                if (now - hand.lastSeenTime > 400) {
                    sword.root.visible = false;
                }
                this.decaySlashTrail(sword);
                continue;
            }

            sword.root.visible = true;

            sword.root.visible = true;

            // Handle Fist Lock Mechanic:
            // Khusus pedang: Saat telapak tangan terbuka: Pedang bergerak bebas. Saat mengepal: Pedang terkunci untuk menebas.
            // Untuk Raket & Sarung Tangan (Glove): Tangan bergerak bebas secara alami untuk tangkis & lempar tangkap.
            const isFistLocked = (this.currentType !== 'racket' && this.currentType !== 'glove') && hand.isFist;

            if (isFistLocked) {
                if (!sword.wasFist) {
                    sword.lockedPosition = sword.root.position.clone();
                    sword.lockedQuaternion = sword.root.quaternion.clone();
                    sword.wasFist = true;
                    if (soundEngine) soundEngine.playSwing(0.9);
                }

                if (sword.lockedPosition) {
                    sword.root.position.copy(sword.lockedPosition);
                    sword.root.quaternion.copy(sword.lockedQuaternion);
                }

                sword.light.intensity = 4.5;
                if (sword.bladeMesh) {
                    sword.bladeMesh.scale.set(1.18, 1.0, 1.18);
                }
            } else {
                // Telapak Tangan Terbuka -> Bebas bergerak
                sword.wasFist = false;
                sword.lockedPosition = null;
                sword.lockedQuaternion = null;

                sword.root.position.copy(hand.position);
                sword.root.quaternion.copy(hand.quaternion);

                sword.light.intensity = 2.5;
                if (sword.bladeMesh) {
                    sword.bladeMesh.scale.set(1.0, 1.0, 1.0);
                }
            }

            // Handle Animated Glove Fingers Clenching / Opening
            if (this.currentType === 'glove' && sword.fingerJoints) {
                const targetCurl = hand.isFist ? 1.0 : (hand.fistClench || 0.0);
                sword.gloveCurl = THREE.MathUtils.lerp(sword.gloveCurl || 0.0, targetCurl, dt * 16.0);

                const curl = sword.gloveCurl;
                const isLeft = (sword.handedness === 'Left');

                // Curl 4 fingers (Index, Middle, Ring, Pinky)
                ['index', 'middle', 'ring', 'pinky'].forEach(name => {
                    const f = sword.fingerJoints[name];
                    if (f) {
                        f.mcp.rotation.x = -curl * 1.50; // bend forward into palm
                        f.pip.rotation.x = -curl * 1.55; // bend distal segment
                    }
                });

                // Curl Thumb over fingers
                const th = sword.fingerJoints['thumb'];
                if (th) {
                    th.mcp.rotation.z = (isLeft ? -1 : 1) * (0.45 + curl * 0.65);
                    th.mcp.rotation.x = -curl * 0.95;
                    th.pip.rotation.x = -curl * 1.25;
                }
            }

            // Keep sword ALWAYS fully extended and long (100% full length)
            sword.targetIgnition = 1.0;
            sword.ignitionProgress = 1.0;

            // Calculate current world tip & base positions for slash trails and hit tests
            const localTip = sword.tipMarker.clone();
            sword.currentWorldTip.copy(localTip).applyQuaternion(sword.root.quaternion).add(sword.root.position);
            sword.currentWorldBase.copy(sword.baseMarker).applyQuaternion(sword.root.quaternion).add(sword.root.position);

            // Update Slash Ribbon Trail
            this.updateSlashTrail(sword, hand.speed, dt);

            // Update Aura Particles
            this.updateAuraParticles(sword, dt);

            // Trigger Swing Whoosh audio if speed is high
            if (soundEngine && hand.speed > 4.5) {
                const intensity = Math.min(1.0, (hand.speed - 4.5) / 10.0);
                soundEngine.playSwing(intensity);
            }
        }

        // 2. Update Global Impact Particles
        this.updateImpactParticles(dt);
    }

    updateSlashTrail(sword, handSpeed, dt) {
        const isSwinging = (this.currentType !== 'glove') && handSpeed > 1.2 && sword.ignitionProgress > 0.4;
        const positions = sword.trailGeo.attributes.position.array;
        const colors = sword.trailGeo.attributes.color.array;
        const uvs = sword.trailGeo.attributes.uv.array;
        const color = new THREE.Color(this.currentColorHex);

        // Shift existing history
        for (let i = sword.trailHistoryMax - 1; i > 0; i--) {
            sword.trailPositions[i].base.copy(sword.trailPositions[i - 1].base);
            sword.trailPositions[i].tip.copy(sword.trailPositions[i - 1].tip);
            sword.trailPositions[i].active = sword.trailPositions[i - 1].active;
            sword.trailPositions[i].time = sword.trailPositions[i - 1].time;
        }

        // Add current frame
        sword.trailPositions[0].base.copy(sword.currentWorldBase);
        sword.trailPositions[0].tip.copy(sword.currentWorldTip);
        sword.trailPositions[0].active = isSwinging;
        sword.trailPositions[0].time = performance.now();

        // Build triangle strips connecting segment pairs
        let vIdx = 0;
        let cIdx = 0;
        let uvIdx = 0;

        for (let i = 0; i < sword.trailHistoryMax - 1; i++) {
            const p0 = sword.trailPositions[i];
            const p1 = sword.trailPositions[i + 1];

            const alpha0 = p0.active ? Math.max(0, 1.0 - (i / sword.trailHistoryMax)) : 0;
            const alpha1 = p1.active ? Math.max(0, 1.0 - ((i + 1) / sword.trailHistoryMax)) : 0;

            // Two triangles for quad: (Base0, Tip0, Base1) and (Tip0, Tip1, Base1)
            // Vertex 1: Base0
            positions[vIdx++] = p0.base.x; positions[vIdx++] = p0.base.y; positions[vIdx++] = p0.base.z;
            colors[cIdx++] = color.r; colors[cIdx++] = color.g; colors[cIdx++] = color.b; colors[cIdx++] = alpha0 * 0.7;
            uvs[uvIdx++] = 0; uvs[uvIdx++] = i / sword.trailHistoryMax;

            // Vertex 2: Tip0
            positions[vIdx++] = p0.tip.x; positions[vIdx++] = p0.tip.y; positions[vIdx++] = p0.tip.z;
            colors[cIdx++] = color.r * 1.5; colors[cIdx++] = color.g * 1.5; colors[cIdx++] = color.b * 1.5; colors[cIdx++] = alpha0;
            uvs[uvIdx++] = 1; uvs[uvIdx++] = i / sword.trailHistoryMax;

            // Vertex 3: Base1
            positions[vIdx++] = p1.base.x; positions[vIdx++] = p1.base.y; positions[vIdx++] = p1.base.z;
            colors[cIdx++] = color.r; colors[cIdx++] = color.g; colors[cIdx++] = color.b; colors[cIdx++] = alpha1 * 0.7;
            uvs[uvIdx++] = 0; uvs[uvIdx++] = (i + 1) / sword.trailHistoryMax;

            // Vertex 4: Tip0
            positions[vIdx++] = p0.tip.x; positions[vIdx++] = p0.tip.y; positions[vIdx++] = p0.tip.z;
            colors[cIdx++] = color.r * 1.5; colors[cIdx++] = color.g * 1.5; colors[cIdx++] = color.b * 1.5; colors[cIdx++] = alpha0;
            uvs[uvIdx++] = 1; uvs[uvIdx++] = i / sword.trailHistoryMax;

            // Vertex 5: Tip1
            positions[vIdx++] = p1.tip.x; positions[vIdx++] = p1.tip.y; positions[vIdx++] = p1.tip.z;
            colors[cIdx++] = color.r * 1.5; colors[cIdx++] = color.g * 1.5; colors[cIdx++] = color.b * 1.5; colors[cIdx++] = alpha1;
            uvs[uvIdx++] = 1; uvs[uvIdx++] = (i + 1) / sword.trailHistoryMax;

            // Vertex 6: Base1
            positions[vIdx++] = p1.base.x; positions[vIdx++] = p1.base.y; positions[vIdx++] = p1.base.z;
            colors[cIdx++] = color.r; colors[cIdx++] = color.g; colors[cIdx++] = color.b; colors[cIdx++] = alpha1 * 0.7;
            uvs[uvIdx++] = 0; uvs[uvIdx++] = (i + 1) / sword.trailHistoryMax;
        }

        sword.trailGeo.attributes.position.needsUpdate = true;
        sword.trailGeo.attributes.color.needsUpdate = true;
        sword.trailGeo.attributes.uv.needsUpdate = true;
    }

    decaySlashTrail(sword) {
        for (let i = 0; i < sword.trailHistoryMax; i++) {
            sword.trailPositions[i].active = false;
        }
        this.updateSlashTrail(sword, 0, 0.016);
    }

    updateAuraParticles(sword, dt) {
        if (this.currentType === 'racket') {
            sword.auraParticles.mesh.visible = false;
            return;
        }
        sword.auraParticles.mesh.visible = true;

        const aura = sword.auraParticles;
        const posArray = aura.geo.attributes.position.array;

        for (let i = 0; i < aura.count; i++) {
            aura.lifetimes[i] += dt * 1.5;
            if (aura.lifetimes[i] > 1.0) {
                aura.lifetimes[i] = 0;
                posArray[i * 3] = (Math.random() - 0.5) * 0.08;
                posArray[i * 3 + 1] = Math.random() * (this.currentBladeLength * sword.ignitionProgress);
                posArray[i * 3 + 2] = (Math.random() - 0.5) * 0.08;
            } else {
                const vel = aura.velocities[i];
                posArray[i * 3] += vel.x * dt;
                posArray[i * 3 + 1] += vel.y * dt;
                posArray[i * 3 + 2] += vel.z * dt;
            }
        }
        aura.geo.attributes.position.needsUpdate = true;
    }

    updateImpactParticles(dt) {
        const sys = this.impactSystem;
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
            p.vy -= 9.8 * dt * 0.6; // Gravity
        }

        // Fill buffer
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

    setSwordType(type) {
        this.currentType = type;
        this.rebuildSwords();
    }

    setColor(colorHex) {
        this.currentColorHex = colorHex;
        this.rebuildSwords();
    }

    setBladeLength(length) {
        this.currentBladeLength = Math.max(1.2, Math.min(3.5, length));
        this.rebuildSwords();
    }
}

window.SwordRenderer = SwordRenderer;
