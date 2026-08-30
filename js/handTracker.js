/**
 * High-Speed AI Hand Tracker using MediaPipe Hands
 * Optimized for ultra-fast motion tracking, zero latency, velocity extrapolation, and adaptive smoothing.
 */
class HandTracker {
    constructor(options = {}) {
        this.videoElement = null;
        this.hands = null;
        this.isRunning = false;
        this.isMirrored = true;
        this.onResultsCallback = null;

        this.reachMultiplier = 1.85; // Amplification factor so hand movements reach full screen edges
        this.isProcessingFrame = false;

        // State for up to 2 hands (Left, Right)
        this.handsData = {
            Right: this.createHandState('Right'),
            Left: this.createHandState('Left')
        };

        this.lastFrameTime = performance.now();
    }

    createHandState(handedness) {
        return {
            handedness: handedness,
            detected: false,
            lastSeenTime: 0,
            rawLandmarks: null,
            // 3D World Transform (Smoothed)
            position: new THREE.Vector3(),
            targetPosition: new THREE.Vector3(),
            quaternion: new THREE.Quaternion(),
            targetQuaternion: new THREE.Quaternion(),
            velocity: new THREE.Vector3(),
            speed: 0, // units per second
            // Grip state
            isGripped: true,
            gripConfidence: 1.0,
            // Direction vectors
            forward: new THREE.Vector3(0, 1, 0),
            up: new THREE.Vector3(0, 0, 1),
            right: new THREE.Vector3(1, 0, 0)
        };
    }

    async init(videoElement, onResultsCallback) {
        this.videoElement = videoElement;
        this.onResultsCallback = onResultsCallback;

        if (!window.Hands) {
            throw new Error("MediaPipe Hands library not loaded.");
        }

        this.hands = new Hands({
            locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
        });

        // Fast Lite model for maximum FPS and rapid motion tracking
        this.hands.setOptions({
            maxNumHands: 2,
            modelComplexity: 0, // 0 = Lite (ultra-fast 60fps tracking)
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        });

        this.hands.onResults((results) => this.processResults(results));

        return this.startWebcam();
    }

    async startWebcam() {
        try {
            // Request optimal resolution for low-latency AI inference
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                    frameRate: { ideal: 60, min: 30 },
                    facingMode: 'user'
                },
                audio: false
            });

            this.videoElement.srcObject = stream;
            await new Promise((resolve) => {
                this.videoElement.onloadedmetadata = () => {
                    this.videoElement.play();
                    resolve();
                };
            });

            this.isRunning = true;
            this.startCameraLoop();
            return true;
        } catch (err) {
            console.error("Webcam access error:", err);
            throw err;
        }
    }

    startCameraLoop() {
        const processFrame = async () => {
            if (!this.isRunning) return;

            // Send frame if ready and not congested
            if (!this.isProcessingFrame && this.videoElement && this.videoElement.readyState >= 2) {
                this.isProcessingFrame = true;
                try {
                    await this.hands.send({ image: this.videoElement });
                } catch (e) {
                    console.warn("Hand processing frame error:", e);
                } finally {
                    this.isProcessingFrame = false;
                }
            }

            requestAnimationFrame(processFrame);
        };
        requestAnimationFrame(processFrame);
    }

    processResults(results) {
        const now = performance.now();
        const dt = Math.max(0.001, Math.min(0.1, (now - this.lastFrameTime) / 1000.0));
        this.lastFrameTime = now;

        const detectedLabels = new Set();

        if (results.multiHandLandmarks && results.multiHandedness) {
            for (let i = 0; i < results.multiHandLandmarks.length; i++) {
                const landmarks = results.multiHandLandmarks[i];
                const handednessInfo = results.multiHandedness[i];
                
                let label = handednessInfo.label;
                if (this.isMirrored) {
                    label = label === 'Right' ? 'Right' : 'Left';
                }

                detectedLabels.add(label);
                const hand = this.handsData[label] || this.handsData.Right;
                hand.detected = true;
                hand.lastSeenTime = now;
                hand.rawLandmarks = landmarks;

                this.calculateHandPose(hand, landmarks, dt);
            }
        }

        // Smart Inertial Extrapolation for temporary frame drops / motion blur
        for (const key in this.handsData) {
            const hand = this.handsData[key];
            if (!detectedLabels.has(key)) {
                const timeSinceSeen = now - hand.lastSeenTime;
                if (timeSinceSeen < 180 && hand.speed > 2.0) {
                    // Extrapolate position along velocity vector so rapid swings continue seamlessly!
                    hand.position.addScaledVector(hand.velocity, dt * 0.9);
                    hand.velocity.multiplyScalar(0.92);
                    hand.speed = hand.velocity.length();
                    hand.detected = true; // Keep active for brief blur
                } else {
                    hand.detected = false;
                    hand.speed *= 0.8;
                }
            }
        }

        if (this.onResultsCallback) {
            this.onResultsCallback(this.handsData);
        }
    }

    calculateHandPose(hand, landmarks, dt) {
        const wrist = landmarks[0];
        const indexMCP = landmarks[5];
        const middleMCP = landmarks[9];
        const pinkyMCP = landmarks[17];

        // 1. Calculate Palm Center and World Position
        const palmCenterX = (wrist.x + middleMCP.x + indexMCP.x + pinkyMCP.x) * 0.25;
        const palmCenterY = (wrist.y + middleMCP.y + indexMCP.y + pinkyMCP.y) * 0.25;
        const palmCenterZ = (wrist.z + middleMCP.z) * 0.5;

        // Expanded screen span (reaches all four edges of display easily)
        const spanX = 10.2 * this.reachMultiplier;
        const spanY = 6.6 * this.reachMultiplier;

        const normX = this.isMirrored ? (1.0 - palmCenterX - 0.5) : (palmCenterX - 0.5);
        const normY = -(palmCenterY - 0.5);

        const mappedX = normX * spanX;
        const mappedY = normY * spanY;
        const mappedZ = -(palmCenterZ * 4.5) - 0.2;

        hand.targetPosition.set(mappedX, mappedY, mappedZ);

        // Instant velocity & speed calculation
        const displacement = new THREE.Vector3().subVectors(hand.targetPosition, hand.position);
        const currentSpeed = displacement.length() / dt;
        hand.velocity.copy(displacement.divideScalar(dt));
        hand.speed = hand.speed * 0.5 + currentSpeed * 0.5;

        // Adaptive Dynamic Smoothing:
        // Slow movement -> smooth filter (0.5) for rock-solid stability
        // Fast swing -> instant tracking (0.85 - 0.95) for ZERO lag!
        const adaptiveFactor = Math.min(0.95, Math.max(0.50, 0.50 + (hand.speed / 12.0) * 0.45));
        hand.position.lerp(hand.targetPosition, adaptiveFactor);

        // 2. Calculate Hand Orientation Vectors
        const vWrist = new THREE.Vector3(
            (this.isMirrored ? (1.0 - wrist.x - 0.5) : (wrist.x - 0.5)) * spanX,
            -(wrist.y - 0.5) * spanY,
            -wrist.z * 4.5
        );

        const vIndexMCP = new THREE.Vector3(
            (this.isMirrored ? (1.0 - indexMCP.x - 0.5) : (indexMCP.x - 0.5)) * spanX,
            -(indexMCP.y - 0.5) * spanY,
            -indexMCP.z * 4.5
        );

        const vPinkyMCP = new THREE.Vector3(
            (this.isMirrored ? (1.0 - pinkyMCP.x - 0.5) : (pinkyMCP.x - 0.5)) * spanX,
            -(pinkyMCP.y - 0.5) * spanY,
            -pinkyMCP.z * 4.5
        );

        const vMiddleMCP = new THREE.Vector3(
            (this.isMirrored ? (1.0 - middleMCP.x - 0.5) : (middleMCP.x - 0.5)) * spanX,
            -(middleMCP.y - 0.5) * spanY,
            -middleMCP.z * 4.5
        );

        const vArmToFist = new THREE.Vector3().subVectors(vMiddleMCP, vWrist).normalize();
        const vAcrossKnuckles = new THREE.Vector3().subVectors(vIndexMCP, vPinkyMCP).normalize();

        const vNormal = new THREE.Vector3().crossVectors(vArmToFist, vAcrossKnuckles).normalize();
        if (hand.handedness === 'Left' && !this.isMirrored) {
            vNormal.negate();
        }

        const swordDir = new THREE.Vector3()
            .copy(vArmToFist)
            .multiplyScalar(0.7)
            .add(new THREE.Vector3().subVectors(vIndexMCP, vWrist).normalize().multiplyScalar(0.3))
            .normalize();

        const bladeY = swordDir.clone();
        const bladeX = new THREE.Vector3().crossVectors(bladeY, vNormal).normalize();
        const bladeZ = new THREE.Vector3().crossVectors(bladeX, bladeY).normalize();

        const rotMatrix = new THREE.Matrix4().makeBasis(bladeX, bladeY, bladeZ);
        hand.targetQuaternion.setFromRotationMatrix(rotMatrix);

        // Adaptive rotation SLERP (instant follow on fast swings)
        hand.quaternion.slerp(hand.targetQuaternion, adaptiveFactor);

        // 3. Calculate Fist Clench Gesture (Telapak Tangan Mengepal)
        let curledFingers = 0;
        const fingers = [
            { tip: landmarks[8], mcp: landmarks[5], pip: landmarks[6] },   // Index
            { tip: landmarks[12], mcp: landmarks[9], pip: landmarks[10] }, // Middle
            { tip: landmarks[16], mcp: landmarks[13], pip: landmarks[14] },// Ring
            { tip: landmarks[20], mcp: landmarks[17], pip: landmarks[18] } // Pinky
        ];

        for (const f of fingers) {
            const distTipWrist = Math.hypot(f.tip.x - wrist.x, f.tip.y - wrist.y, (f.tip.z || 0) - (wrist.z || 0));
            const distMcpWrist = Math.hypot(f.mcp.x - wrist.x, f.mcp.y - wrist.y, (f.mcp.z || 0) - (wrist.z || 0));
            const distTipMcp = Math.hypot(f.tip.x - f.mcp.x, f.tip.y - f.mcp.y, (f.tip.z || 0) - (f.mcp.z || 0));

            // Finger is curled if tip is close to MCP or closer to wrist than extended MCP
            if (distTipMcp < 0.13 || distTipWrist < distMcpWrist * 1.15) {
                curledFingers++;
            }
        }

        hand.fistClench = curledFingers / 4.0;
        hand.isFist = (curledFingers >= 3);
        hand.isGripped = true;
    }

    setMirrored(mirrored) {
        this.isMirrored = mirrored;
    }

    setReachMultiplier(val) {
        this.reachMultiplier = Math.max(0.8, Math.min(3.0, val));
    }
}

window.HandTracker = HandTracker;
