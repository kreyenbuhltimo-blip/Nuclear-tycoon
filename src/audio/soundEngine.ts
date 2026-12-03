import type { CrisisPhase } from '../sim/types';

export interface ContinuousAudioState {
  isPlaying: boolean;
  avgRpm: number;
  avgPumpPct: number;
  maxCavitationPct: number;
  steamVentIntensity: number; // 0..1
  highestCrisisPhase: CrisisPhase;
  hasMelted: boolean;
  isNearMelted: boolean;
  isRebuilding: boolean;
}

export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private humOsc: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private pumpOsc: OscillatorNode | null = null;
  private pumpGain: GainNode | null = null;
  private steamSource: AudioBufferSourceNode | null = null;
  private steamFilter: BiquadFilterNode | null = null;
  private steamGain: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private alarmTimer = 0;
  private cavitationTimer = 0;
  private geigerTimer = 0;
  private rebuildTimer = 0;

  public unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
      this.setupAmbientChannels();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer() {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.06 * white) / 1.06;
      data[i] = white * 0.55 + lastOut * 0.85;
    }
    this.noiseBuffer = buffer;
  }

  private setupAmbientChannels() {
    if (!this.ctx) return;

    // Turbine hum
    const humOsc = this.ctx.createOscillator();
    const humGain = this.ctx.createGain();
    const humFilter = this.ctx.createBiquadFilter();
    humOsc.type = 'sawtooth';
    humOsc.frequency.value = 55;
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 170;
    humGain.gain.value = 0;
    humOsc.connect(humFilter);
    humFilter.connect(humGain);
    humGain.connect(this.ctx.destination);
    humOsc.start();
    this.humOsc = humOsc;
    this.humGain = humGain;

    // Cooling pump whine/rumble
    const pumpOsc = this.ctx.createOscillator();
    const pumpGain = this.ctx.createGain();
    const pumpFilter = this.ctx.createBiquadFilter();
    pumpOsc.type = 'triangle';
    pumpOsc.frequency.value = 82;
    pumpFilter.type = 'bandpass';
    pumpFilter.frequency.value = 210;
    pumpFilter.Q.value = 1.6;
    pumpGain.gain.value = 0;
    pumpOsc.connect(pumpFilter);
    pumpFilter.connect(pumpGain);
    pumpGain.connect(this.ctx.destination);
    pumpOsc.start();
    this.pumpOsc = pumpOsc;
    this.pumpGain = pumpGain;

    // Steam & pressure relief hiss loop
    if (this.noiseBuffer) {
      const steamSource = this.ctx.createBufferSource();
      steamSource.buffer = this.noiseBuffer;
      steamSource.loop = true;
      const steamFilter = this.ctx.createBiquadFilter();
      steamFilter.type = 'bandpass';
      steamFilter.frequency.value = 1850;
      steamFilter.Q.value = 0.9;
      const steamGain = this.ctx.createGain();
      steamGain.gain.value = 0;
      steamSource.connect(steamFilter);
      steamFilter.connect(steamGain);
      steamGain.connect(this.ctx.destination);
      steamSource.start();
      this.steamSource = steamSource;
      this.steamFilter = steamFilter;
      this.steamGain = steamGain;

      // Low rumble / disaster wind ambience
      const windSource = this.ctx.createBufferSource();
      windSource.buffer = this.noiseBuffer;
      windSource.loop = true;
      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 260;
      const windGain = this.ctx.createGain();
      windGain.gain.value = 0;
      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(this.ctx.destination);
      windSource.start();
      this.windSource = windSource;
      this.windGain = windGain;
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (m && this.ctx) {
      const now = this.ctx.currentTime;
      this.humGain?.gain.setTargetAtTime(0, now, 0.05);
      this.pumpGain?.gain.setTargetAtTime(0, now, 0.05);
      this.steamGain?.gain.setTargetAtTime(0, now, 0.05);
      this.windGain?.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateContinuous(dt: number, state: ContinuousAudioState) {
    if (!this.ctx || !this.humOsc || !this.humGain) return;
    const now = this.ctx.currentTime;
    if (this.muted || !state.isPlaying) {
      this.humGain.gain.setTargetAtTime(0, now, 0.08);
      this.pumpGain?.gain.setTargetAtTime(0, now, 0.08);
      this.steamGain?.gain.setTargetAtTime(0, now, 0.08);
      this.windGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const rpmNorm = Math.min(1, Math.max(0, state.avgRpm / 3200));
    this.humOsc.frequency.setTargetAtTime(46 + rpmNorm * 72, now, 0.14);
    this.humGain.gain.setTargetAtTime(rpmNorm * 0.028, now, 0.14);

    const pumpNorm = Math.min(1, Math.max(0, state.avgPumpPct / 100));
    if (this.pumpOsc && this.pumpGain) {
      this.pumpOsc.frequency.setTargetAtTime(68 + pumpNorm * 95, now, 0.12);
      this.pumpGain.gain.setTargetAtTime(pumpNorm * 0.022, now, 0.12);
    }

    if (this.steamGain && this.steamFilter) {
      const steamAmt = Math.min(1, Math.max(0, state.steamVentIntensity));
      this.steamFilter.frequency.setTargetAtTime(1400 + steamAmt * 1400, now, 0.1);
      this.steamGain.gain.setTargetAtTime(steamAmt * 0.045, now, 0.1);
    }

    if (this.windGain) {
      const disasterWind = state.isNearMelted ? 0.048 : state.hasMelted ? 0.026 : 0.005;
      this.windGain.gain.setTargetAtTime(disasterWind, now, 0.25);
    }

    // Cavitation rattle pulse
    if (state.maxCavitationPct >= 22) {
      this.cavitationTimer -= dt;
      if (this.cavitationTimer <= 0) {
        this.cavitationTimer = Math.max(0.14, 0.45 - (state.maxCavitationPct / 100) * 0.28);
        this.playCavitationKnock(Math.min(1, state.maxCavitationPct / 80));
      }
    }

    // 5-Stage escalating alarm tones (Phases 2, 3, 4; Phase 5 handled by explosion + post-disaster ambience)
    if (state.highestCrisisPhase >= 2 && state.highestCrisisPhase <= 4) {
      this.alarmTimer -= dt;
      if (this.alarmTimer <= 0) {
        if (state.highestCrisisPhase === 4) {
          this.alarmTimer = 0.68;
          this.playPhaseAlarm(4);
        } else if (state.highestCrisisPhase === 3) {
          this.alarmTimer = 1.65;
          this.playPhaseAlarm(3);
        } else {
          this.alarmTimer = 3.8;
          this.playPhaseAlarm(2);
        }
      }
    } else {
      this.alarmTimer = 0.25;
    }

    // Post-explosion Geiger counter clicks & smolder near melted reactor
    if (state.hasMelted) {
      this.geigerTimer -= dt;
      if (this.geigerTimer <= 0) {
        this.geigerTimer = state.isNearMelted ? 0.06 + Math.random() * 0.18 : 0.28 + Math.random() * 0.55;
        this.playGeigerClick(state.isNearMelted ? 0.055 : 0.02);
      }
    }

    // Visible reconstruction crane/welding sound
    if (state.isRebuilding) {
      this.rebuildTimer -= dt;
      if (this.rebuildTimer <= 0) {
        this.rebuildTimer = 0.55 + Math.random() * 0.65;
        this.playConstructionPulse();
      }
    }
  }

  private playCavitationKnock(intensity: number) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 + Math.random() * 70, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.06);
    gain.gain.setValueAtTime(0.035 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  private playPhaseAlarm(phase: 2 | 3 | 4) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (phase === 2) {
      // Subtle twin console warning chirp
      [0, 0.14].forEach((offset) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(560, now + offset);
        gain.gain.setValueAtTime(0.035, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.12);
      });
    } else if (phase === 3) {
      // Medium plant klaxon
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.linearRampToValueAtTime(480, now + 0.34);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
    } else {
      // Phase 4: urgent dual-tone siren + low metallic groan
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(840, now);
      osc.frequency.linearRampToValueAtTime(540, now + 0.28);
      gain.gain.setValueAtTime(0.095, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.33);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);

      const groan = this.ctx.createOscillator();
      const gGain = this.ctx.createGain();
      groan.type = 'triangle';
      groan.frequency.setValueAtTime(68, now);
      groan.frequency.linearRampToValueAtTime(42, now + 0.42);
      gGain.gain.setValueAtTime(0.055, now);
      gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      groan.connect(gGain);
      gGain.connect(this.ctx.destination);
      groan.start(now);
      groan.stop(now + 0.46);
    }
  }

  private playGeigerClick(vol: number) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2400 + Math.random() * 900, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.012);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.015);
  }

  private playConstructionPulse() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140 + Math.random() * 120, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.14);
    gain.gain.setValueAtTime(0.028, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playEmergencyCoolingBurst() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1200, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.85);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.92);
    }
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.45);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  public playSwitchClick(heavy = false) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = heavy ? 'triangle' : 'square';
    osc.frequency.setValueAtTime(heavy ? 180 : 620, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 55 : 210, now + (heavy ? 0.09 : 0.04));

    gain.gain.setValueAtTime(heavy ? 0.14 : 0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.1 : 0.045));

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playTouchscreenBeep() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1240, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.045);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playDoorToggle(isOpen: boolean) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isOpen ? 95 : 140, now);
    osc.frequency.exponentialRampToValueAtTime(isOpen ? 165 : 62, now + 0.22);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playResearchComplete() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.075);
      gain.gain.setValueAtTime(0.08, now + idx * 0.075);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.26);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 0.28);
    });
  }

  public playPurchaseChime() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.08, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.2);
    });
  }

  public playScramSlam() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.35);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playMeltdownExplosion() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Layer 1: Sub-bass pressure shockwave sweep
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(96, now);
    subOsc.frequency.exponentialRampToValueAtTime(17, now + 1.8);
    subGain.gain.setValueAtTime(0.42, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.9);
    subOsc.connect(subGain);
    subGain.connect(this.ctx.destination);
    subOsc.start(now);
    subOsc.stop(now + 1.95);

    // Layer 2: Broadband shockwave blast noise
    if (this.noiseBuffer) {
      const blast = this.ctx.createBufferSource();
      blast.buffer = this.noiseBuffer;
      const blastFilter = this.ctx.createBiquadFilter();
      blastFilter.type = 'lowpass';
      blastFilter.frequency.setValueAtTime(2200, now);
      blastFilter.frequency.exponentialRampToValueAtTime(160, now + 2.1);
      const blastGain = this.ctx.createGain();
      blastGain.gain.setValueAtTime(0.48, now);
      blastGain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
      blast.connect(blastFilter);
      blastFilter.connect(blastGain);
      blastGain.connect(this.ctx.destination);
      blast.start(now);
      blast.stop(now + 2.25);

      // Layer 3: Delayed structural collapse / concrete rumble
      const collapse = this.ctx.createBufferSource();
      collapse.buffer = this.noiseBuffer;
      const cFilter = this.ctx.createBiquadFilter();
      cFilter.type = 'bandpass';
      cFilter.frequency.setValueAtTime(420, now + 0.45);
      cFilter.frequency.exponentialRampToValueAtTime(90, now + 2.4);
      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.001, now);
      cGain.gain.setValueAtTime(0.28, now + 0.48);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 2.45);
      collapse.connect(cFilter);
      cFilter.connect(cGain);
      cGain.connect(this.ctx.destination);
      collapse.start(now + 0.45);
      collapse.stop(now + 2.5);
    }

    // Layer 4: Electrical transformer arc snap
    [0.08, 0.26, 0.62].forEach((offset) => {
      if (!this.ctx) return;
      const arc = this.ctx.createOscillator();
      const aGain = this.ctx.createGain();
      arc.type = 'square';
      arc.frequency.setValueAtTime(340, now + offset);
      arc.frequency.exponentialRampToValueAtTime(55, now + offset + 0.14);
      aGain.gain.setValueAtTime(0.11, now + offset);
      aGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
      arc.connect(aGain);
      aGain.connect(this.ctx.destination);
      arc.start(now + offset);
      arc.stop(now + offset + 0.17);
    });
  }

  public dispose() {
    try {
      this.humOsc?.stop();
      this.pumpOsc?.stop();
      this.steamSource?.stop();
      this.windSource?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
