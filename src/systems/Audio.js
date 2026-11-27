export class SoundFX {
    constructor() {
        this.ctx = null;
        this.muted = false;
        this.engOsc = null;
        this.engGain = null;
        this.lastRallyBeat = 0;
    }

    unlock() {
        try {
            if (!this.ctx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return;
                this.ctx = new AC();
                this.engOsc = this.ctx.createOscillator();
                const lp = this.ctx.createBiquadFilter();
                lp.type = 'lowpass';
                lp.frequency.value = 230;
                this.engGain = this.ctx.createGain();
                this.engGain.gain.value = 0.0001;
                this.engOsc.type = 'sawtooth';
                this.engOsc.frequency.value = 50;
                this.engOsc.connect(lp);
                lp.connect(this.engGain);
                this.engGain.connect(this.ctx.destination);
                this.engOsc.start();
            }
            if (this.ctx.state === 'suspended') this.ctx.resume();
        } catch (e) { }
    }

    toggleMute() {
        this.muted = !this.muted;
        if (this.muted && this.engGain && this.ctx) {
            this.engGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
        }
        return this.muted;
    }

    setEngine(active, speedRatio, kind) {
        if (!this.ctx || !this.engOsc || !this.engGain) return;
        const now = this.ctx.currentTime;
        if (this.muted || !active || kind === 'cycle') {
            this.engGain.gain.setTargetAtTime(0.0001, now, 0.06);
            return;
        }
        const pitchMap = { truck: 34, jcb: 36, suv: 52, police: 56, car: 58, auto: 74, bike: 92 };
        const base = pitchMap[kind] || 52;
        const freq = base + Math.abs(speedRatio) * (kind === 'bike' ? 115 : (kind === 'truck' || kind === 'jcb' ? 42 : 78));
        const vol = 0.018 + Math.abs(speedRatio) * 0.028;
        this.engOsc.frequency.setTargetAtTime(freq, now, 0.05);
        this.engGain.gain.setTargetAtTime(vol, now, 0.06);
    }

    tone(freq, type, dur, vol = 0.14, slide = null, delay = 0) {
        if (this.muted || !this.ctx) return;
        try {
            const t = this.ctx.currentTime + delay;
            const o = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            o.type = type;
            o.frequency.setValueAtTime(freq, t);
            if (slide !== null) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
            g.gain.setValueAtTime(0.001, t);
            g.gain.linearRampToValueAtTime(vol, t + 0.012);
            g.gain.exponentialRampToValueAtTime(0.001, t + dur);
            o.connect(g); g.connect(this.ctx.destination);
            o.start(t); o.stop(t + dur + 0.02);
        } catch (e) { }
    }

    noise(dur, vol = 0.14, freq = 900, delay = 0) {
        if (this.muted || !this.ctx) return;
        try {
            const t = this.ctx.currentTime + delay;
            const len = Math.floor(this.ctx.sampleRate * dur);
            const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
            const d = buf.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
            const src = this.ctx.createBufferSource();
            src.buffer = buf;
            const f = this.ctx.createBiquadFilter();
            f.type = 'bandpass'; f.frequency.value = freq;
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(vol, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + dur);
            src.connect(f); f.connect(g); g.connect(this.ctx.destination);
            src.start(t);
        } catch (e) { }
    }

    swing(isLathi) {
        this.noise(isLathi ? 0.14 : 0.09, 0.11, isLathi ? 1200 : 1800);
    }

    hit(isLathi) {
        this.tone(isLathi ? 140 : 190, 'square', isLathi ? 0.14 : 0.09, 0.18, 45);
        this.noise(isLathi ? 0.12 : 0.08, 0.16, isLathi ? 950 : 1400);
    }

    bell() {
        this.tone(1980, 'sine', 0.14, 0.14, 1940, 0);
        this.tone(2640, 'sine', 0.12, 0.08, null, 0.01);
        this.tone(1980, 'sine', 0.16, 0.14, 1940, 0.11);
        this.tone(2640, 'sine', 0.14, 0.08, null, 0.12);
    }

    truckHorn() {
        this.tone(220, 'sawtooth', 0.22, 0.14, null, 0);
        this.tone(277, 'sawtooth', 0.22, 0.12, null, 0.02);
        this.tone(330, 'sawtooth', 0.28, 0.13, null, 0.18);
    }

    carHorn(kind) {
        if (kind === 'bell') { this.bell(); return; }
        if (kind === 'truck') { this.truckHorn(); return; }
        if (kind === 'siren' || kind === 'police') {
            this.tone(520, 'sawtooth', 0.18, 0.12, 860, 0);
            this.tone(860, 'sawtooth', 0.18, 0.12, 520, 0.18);
            return;
        }
        if (kind === 'bike') {
            this.tone(620, 'square', 0.12, 0.1, null, 0);
            this.tone(620, 'square', 0.12, 0.1, null, 0.15);
            return;
        }
        if (kind === 'auto') {
            this.tone(490, 'sawtooth', 0.11, 0.11, null, 0);
            this.tone(540, 'sawtooth', 0.14, 0.11, null, 0.13);
            return;
        }
        this.tone(390, 'sawtooth', 0.2, 0.11, null, 0);
        this.tone(490, 'sawtooth', 0.2, 0.11, null, 0);
    }

    cash() {
        this.tone(880, 'sine', 0.09, 0.13, null, 0);
        this.tone(1320, 'triangle', 0.18, 0.15, null, 0.06);
    }

    throwBribe() {
        this.noise(0.09, 0.12, 2200);
        this.tone(640, 'triangle', 0.08, 0.1, 960, 0.02);
    }

    bandhFlare() {
        this.noise(0.28, 0.16, 1500);
        this.tone(310, 'triangle', 0.18, 0.12, 600, 0.06);
        this.noise(0.32, 0.1, 650, 0.2);
    }

    crash(heavy = false) {
        this.tone(heavy ? 105 : 155, 'square', heavy ? 0.24 : 0.12, heavy ? 0.2 : 0.12, 34);
        this.noise(heavy ? 0.22 : 0.11, heavy ? 0.22 : 0.14, heavy ? 520 : 1200);
    }

    doorHijack() {
        this.tone(240, 'triangle', 0.09, 0.13, 380, 0);
        this.noise(0.07, 0.1, 900, 0.04);
    }

    whistle() {
        this.tone(2350, 'sine', 0.13, 0.08, 2850, 0);
        this.tone(2850, 'sine', 0.14, 0.08, 2250, 0.13);
    }

    tenderWin() {
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 'triangle', 0.16, 0.15, null, i * 0.085));
    }

    bribeSuccess() {
        this.tenderWin();
    }

    rallyDrum(nowSec) {
        if (nowSec - this.lastRallyBeat < 0.36) return;
        this.lastRallyBeat = nowSec;
        this.tone(110, 'sine', 0.1, 0.11, 52, 0);
        this.tone(210, 'triangle', 0.07, 0.07, 140, 0.17);
    }

    gunshot() {
        this.tone(850, 'sawtooth', 0.08, 0.28, 60, 0);
        this.noise(0.18, 0.32, 2800, 0);
        this.noise(0.28, 0.22, 450, 0.06);
        this.tone(90, 'triangle', 0.22, 0.22, 30, 0.04);
    }

    explosion() {
        this.tone(140, 'sawtooth', 0.45, 0.38, 24, 0);
        this.noise(0.65, 0.42, 350, 0);
        this.noise(0.45, 0.28, 1200, 0.08);
        this.tone(55, 'sine', 0.55, 0.35, 18, 0.05);
    }

    scream() {
        this.tone(780, 'sawtooth', 0.22, 0.16, 280, 0);
        this.noise(0.18, 0.12, 1600, 0.04);
    }

    shout() {
        this.tone(260, 'sawtooth', 0.16, 0.18, 140, 0);
        this.tone(360, 'square', 0.12, 0.12, null, 0.02);
    }

    bulletRicochet() {
        this.tone(1800, 'sine', 0.14, 0.12, 900, 0);
    }

    reloadClick() {
        this.tone(520, 'triangle', 0.08, 0.05, 760, 0);
        this.tone(860, 'square', 0.07, 0.06, 1180, 0.12);
    }

    bombBeep() {
        this.tone(1320, 'sine', 0.07, 0.06, 1180, 0);
    }

    wasted() {
        this.tone(190, 'sawtooth', 0.16, 0.55, 65, 0);
        this.tone(130, 'triangle', 0.14, 0.6, 48, 0.12);
    }
}

export const sfx = new SoundFX();

