/* Authentic Nokia 3310 piezo buzzer sound synthesizer (zero external assets). */
(function (root) {
  "use strict";

  class NokiaAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = root.AudioContext || root.webkitAudioContext;
        if (!AudioCtx) return false;
        try {
          this.ctx = new AudioCtx();
        } catch (_err) {
          return false;
        }
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    tone(freq, durationSec, volume = 0.08, delaySec = 0, type = "square") {
      if (!this.enabled) return;
      if (!this.unlock() || !this.ctx) return;

      const start = this.ctx.currentTime + delaySec;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.004);
      gain.gain.setValueAtTime(volume, Math.max(start + 0.005, start + durationSec - 0.008));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(start);
      osc.stop(start + durationSec + 0.01);
    }

    click() {
      this.tone(1480, 0.022, 0.03);
    }

    menuMove() {
      this.tone(1100, 0.03, 0.04);
    }

    eat() {
      this.tone(880, 0.045, 0.075, 0);
      this.tone(1320, 0.055, 0.075, 0.04);
    }

    bonus() {
      this.tone(1046, 0.05, 0.08, 0);
      this.tone(1318, 0.05, 0.08, 0.05);
      this.tone(1568, 0.06, 0.085, 0.1);
      this.tone(2093, 0.09, 0.08, 0.155);
    }

    bonusSpawn() {
      this.tone(1760, 0.035, 0.045, 0);
      this.tone(2093, 0.035, 0.045, 0.05);
    }

    warn() {
      this.tone(280, 0.045, 0.06);
    }

    crash() {
      this.tone(330, 0.09, 0.09, 0);
      this.tone(247, 0.1, 0.09, 0.085);
      this.tone(196, 0.13, 0.095, 0.18);
      this.tone(130, 0.24, 0.1, 0.3);
    }

    win() {
      const notes = [659, 784, 988, 1319, 988, 1319];
      const times = [0, 0.09, 0.18, 0.27, 0.39, 0.48];
      const durs = [0.08, 0.08, 0.08, 0.1, 0.08, 0.22];
      notes.forEach((n, idx) => this.tone(n, durs[idx], 0.08, times[idx]));
    }

    newBest() {
      this.tone(988, 0.07, 0.075, 0);
      this.tone(1175, 0.07, 0.075, 0.075);
      this.tone(1568, 0.16, 0.08, 0.15);
    }
  }

  root.NokiaAudio = NokiaAudio;
})(typeof window !== "undefined" ? window : globalThis);
