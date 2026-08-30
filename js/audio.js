/**
 * Procedural Audio Synthesizer for Cyber Blade Simulator
 * Uses Web Audio API to generate realistic sword sounds without external assets.
 */
class SoundEngine {
    constructor() {
        this.ctx = null;
        this.isMuted = false;
        this.masterVolume = 0.7;

        // Master Gain Node
        this.masterGain = null;

        // Continuous Hum Nodes (for lightsaber / energy hum)
        this.humOsc1 = null;
        this.humOsc2 = null;
        this.humGain = null;
        this.humFilter = null;
        this.isHumming = false;

        // Rate limiting for swing whooshes
        this.lastSwingTime = 0;
        this.swingCooldown = 120; // ms
    }

    init() {
        if (this.ctx) return;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.masterVolume, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);

        this.startHum();
    }

    resume() {
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    setMuted(muted) {
        this.isMuted = muted;
        if (this.masterGain && this.ctx) {
            this.masterGain.gain.setValueAtTime(muted ? 0 : this.masterVolume, this.ctx.currentTime);
        }
    }

    setVolume(volume) {
        this.masterVolume = Math.max(0, Math.min(1, volume));
        if (this.masterGain && this.ctx && !this.isMuted) {
            this.masterGain.gain.setValueAtTime(this.masterVolume, this.ctx.currentTime);
        }
    }

    startHum() {
        if (!this.ctx || this.isHumming) return;

        try {
            // Dual oscillator low-frequency energy drone with harmonic modulation
            this.humOsc1 = this.ctx.createOscillator();
            this.humOsc2 = this.ctx.createOscillator();
            this.humGain = this.ctx.createGain();
            this.humFilter = this.ctx.createBiquadFilter();

            this.humOsc1.type = 'sawtooth';
            this.humOsc1.frequency.setValueAtTime(55, this.ctx.currentTime); // Low A

            this.humOsc2.type = 'sine';
            this.humOsc2.frequency.setValueAtTime(110, this.ctx.currentTime); // Harmonic

            this.humFilter.type = 'lowpass';
            this.humFilter.frequency.setValueAtTime(260, this.ctx.currentTime);
            this.humFilter.Q.setValueAtTime(3.5, this.ctx.currentTime);

            this.humGain.gain.setValueAtTime(0.08, this.ctx.currentTime);

            this.humOsc1.connect(this.humFilter);
            this.humOsc2.connect(this.humFilter);
            this.humFilter.connect(this.humGain);
            this.humGain.connect(this.masterGain);

            this.humOsc1.start();
            this.humOsc2.start();
            this.isHumming = true;
        } catch (e) {
            console.warn("Audio hum init error:", e);
        }
    }

    /**
     * Modulates continuous blade hum based on movement speed
     * @param {number} speed - 0 to 1 normalized speed
     */
    updateHum(speed) {
        if (!this.ctx || !this.isHumming || !this.humOsc1) return;
        const now = this.ctx.currentTime;
        const clampedSpeed = Math.min(Math.max(speed, 0), 1);

        // Pitch up and brighten filter when swinging
        const targetFreq = 55 + clampedSpeed * 75;
        const targetFilter = 260 + clampedSpeed * 800;
        const targetGain = 0.08 + clampedSpeed * 0.12;

        this.humOsc1.frequency.setTargetAtTime(targetFreq, now, 0.05);
        this.humOsc2.frequency.setTargetAtTime(targetFreq * 2, now, 0.05);
        this.humFilter.frequency.setTargetAtTime(targetFilter, now, 0.05);
        this.humGain.gain.setTargetAtTime(targetGain, now, 0.05);
    }

    /**
     * Blade Ignition / Draw sound
     */
    playIgnite() {
        this.init();
        this.resume();
        const now = this.ctx.currentTime;

        // 1. Rising Laser zap
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(80, now);
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.28);
        osc.frequency.exponentialRampToValueAtTime(120, now + 0.5);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(600, now);
        filter.Q.setValueAtTime(4.0, now);

        gain.gain.setValueAtTime(0.01, now);
        gain.gain.linearRampToValueAtTime(0.35, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now);
        osc.stop(now + 0.6);

        // 2. Metallic shimmer
        this.playMetallicChime(now, 880, 0.2, 0.3);
    }

    /**
     * Blade Retract / Sheath sound
     */
    playRetract() {
        if (!this.ctx) return;
        this.resume();
        const now = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(60, now + 0.35);

        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

        osc.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now);
        osc.stop(now + 0.45);
    }

    /**
     * Dynamic Sword Swing Whoosh
     * @param {number} intensity - 0 to 1
     */
    playSwing(intensity = 0.5) {
        if (!this.ctx) return;
        const nowMs = performance.now();
        if (nowMs - this.lastSwingTime < this.swingCooldown) return;
        this.lastSwingTime = nowMs;

        this.resume();
        const now = this.ctx.currentTime;
        const speed = Math.max(0.15, Math.min(1.0, intensity));

        // Noise-based whoosh with sweeping bandpass filter
        const bufferSize = Math.floor(this.ctx.sampleRate * 0.35);
        const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            output[i] = Math.random() * 2 - 1;
        }

        const whiteNoise = this.ctx.createBufferSource();
        whiteNoise.buffer = noiseBuffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        const startFreq = 200 + speed * 300;
        const peakFreq = 800 + speed * 1600;
        filter.frequency.setValueAtTime(startFreq, now);
        filter.frequency.exponentialRampToValueAtTime(peakFreq, now + 0.1);
        filter.frequency.exponentialRampToValueAtTime(150, now + 0.32);
        filter.Q.setValueAtTime(2.5 + speed * 3.0, now);

        const gain = this.ctx.createGain();
        const volume = 0.15 + speed * 0.45;
        gain.gain.setValueAtTime(0.01, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

        whiteNoise.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        whiteNoise.start(now);
        whiteNoise.stop(now + 0.35);
    }

    /**
     * Slice / Impact sound when cutting an object
     * @param {string} type - 'clean' | 'heavy' | 'critical'
     */
    playSlice(type = 'clean') {
        this.init();
        this.resume();
        const now = this.ctx.currentTime;

        // 1. Sharp high-frequency blade snap
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(type === 'critical' ? 1400 : 950, now);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.12);

        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.16);

        // 2. High sizzle burst
        const bufferSize = Math.floor(this.ctx.sampleRate * 0.18);
        const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            output[i] = (Math.random() * 2 - 1);
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = noiseBuffer;

        const noiseFilter = this.ctx.createBiquadFilter();
        noiseFilter.type = 'highpass';
        noiseFilter.frequency.setValueAtTime(2500, now);

        const noiseGain = this.ctx.createGain();
        noiseGain.gain.setValueAtTime(0.3, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(this.masterGain);

        noise.start(now);
        noise.stop(now + 0.2);

        // 3. Resonant metal ping
        this.playMetallicChime(now, 1200, 0.25, 0.25);
    }

    /**
     * Metallic chime resonance helper
     */
    playMetallicChime(time, baseFreq, duration, volume) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq, time);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.85, time + duration);

        gain.gain.setValueAtTime(volume, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

        osc.connect(gain);
        gain.connect(this.masterGain);

        osc.start(time);
        osc.stop(time + duration + 0.05);
    }

    /**
     * Combo increment chime
     * @param {number} combo - Combo count
     */
    playCombo(combo = 1) {
        this.init();
        this.resume();
        const now = this.ctx.currentTime;
        const notes = [440, 493.88, 554.37, 659.25, 739.99, 880, 987.77, 1108.73];
        const freq = notes[(combo - 1) % notes.length];

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);

        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

        osc.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now);
        osc.stop(now + 0.3);
    }

    /**
     * Deflect / Clash Sound
     */
    playDeflect() {
        this.init();
        this.resume();
        const now = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1800, now);
        osc.frequency.exponentialRampToValueAtTime(300, now + 0.25);

        gain.gain.setValueAtTime(0.5, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.26);

        this.playMetallicChime(now, 2200, 0.35, 0.4);
    }

    /**
     * Authentic Badminton Racket Smash / String Hit Sound
     */
    playBadmintonSmash(isHard = true) {
        this.init();
        this.resume();
        const now = this.ctx.currentTime;

        // 1. Sharp string tension "POP / TING"
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(isHard ? 1250 : 980, now);
        osc.frequency.exponentialRampToValueAtTime(160, now + 0.08);

        gain.gain.setValueAtTime(0.6, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.14);

        // 2. High tension cork impact pop
        const bufferSize = Math.floor(this.ctx.sampleRate * 0.12);
        const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            output[i] = (Math.random() * 2 - 1);
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = noiseBuffer;

        const noiseFilter = this.ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.setValueAtTime(1800, now);
        noiseFilter.Q.setValueAtTime(4.0, now);

        const noiseGain = this.ctx.createGain();
        noiseGain.gain.setValueAtTime(0.55, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.10);

        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(this.masterGain);

        noise.start(now);
        noise.stop(now + 0.12);

        // 3. Resonant string vibration ping
        this.playMetallicChime(now, 1650, 0.22, 0.35);
    }

    /**
     * Shuttlecock Serve / Whoosh sound
     */
    playBadmintonServe() {
        if (!this.ctx) return;
        this.resume();
        const now = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(380, now);
        osc.frequency.exponentialRampToValueAtTime(120, now + 0.18);

        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.20);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.22);
    }

    /**
     * Ball Catch Impact Sound (Solid Glove Thwack)
     */
    playBallCatch() {
        this.init();
        this.resume();
        const now = this.ctx.currentTime;

        // 1. Low Thud
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(45, now + 0.14);

        gain.gain.setValueAtTime(0.7, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.18);

        // 2. Leather slap pop
        const bufferSize = Math.floor(this.ctx.sampleRate * 0.1);
        const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            output[i] = (Math.random() * 2 - 1);
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = noiseBuffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1200, now);

        const noiseGain = this.ctx.createGain();
        noiseGain.gain.setValueAtTime(0.6, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

        noise.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(this.masterGain);

        noise.start(now);
        noise.stop(now + 0.1);
    }

    /**
     * Ball Throw Launch Sound (Fast Energy Whoosh)
     */
    playBallThrow() {
        this.init();
        this.resume();
        const now = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.exponentialRampToValueAtTime(650, now + 0.12);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.28);

        gain.gain.setValueAtTime(0.01, now);
        gain.gain.linearRampToValueAtTime(0.4, now + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.3);
    }

    /**
     * Target Hit Explosion / Bullseye chime
     */
    playTargetHit() {
        this.init();
        this.resume();
        const now = this.ctx.currentTime;

        // High crystal chime
        this.playMetallicChime(now, 1500, 0.35, 0.45);
        this.playMetallicChime(now + 0.05, 2000, 0.4, 0.4);
    }
}

window.SoundEngine = SoundEngine;
