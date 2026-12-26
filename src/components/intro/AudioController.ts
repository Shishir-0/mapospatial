/**
 * Original procedural Web Audio API soundscape synchronized to the Mapo Spatial
 * LiDAR brand introduction timeline. Respects browser autoplay restrictions
 * cleanly without console warnings or errors.
 */

export type AudioCueId =
  | 'scene1_activation'
  | 'scene2_scan'
  | 'scene3_reconstruct'
  | 'scene3_complete_signature'
  | 'scene4_transition';

export class IntroAudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private enabled = false;
  private triggeredCues = new Set<AudioCueId>();
  private activeNodes: AudioNode[] = [];

  public isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Attempts to initialize/resume AudioContext. Returns true if audio is running.
   */
  public async enable(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(0.32, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);
      }

      if (this.ctx.state === 'suspended') {
        await Promise.race([
          this.ctx.resume(),
          new Promise<void>((resolve) => setTimeout(resolve, 120)),
        ]);
      }

      this.enabled = this.ctx.state === 'running';
      if (this.enabled && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0.32, this.ctx.currentTime, 0.04);
      }
      return this.enabled;
    } catch {
      this.enabled = false;
      return false;
    }
  }

  public disable(): void {
    this.enabled = false;
    if (this.ctx && this.masterGain) {
      try {
        this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
      } catch {
        // Ignore cleanup state errors
      }
    }
  }

  /**
   * Triggers time-synced cues exactly once per timeline run.
   */
  public syncToTime(elapsedSec: number): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') {
      return;
    }

    if (elapsedSec >= 0.08 && !this.triggeredCues.has('scene1_activation')) {
      this.triggeredCues.add('scene1_activation');
      this.playActivationCue();
    }

    if (elapsedSec >= 0.72 && !this.triggeredCues.has('scene2_scan')) {
      this.triggeredCues.add('scene2_scan');
      this.playScanningCue();
    }

    if (elapsedSec >= 2.02 && !this.triggeredCues.has('scene3_reconstruct')) {
      this.triggeredCues.add('scene3_reconstruct');
      this.playReconstructionCue();
    }

    // Plays right before the 400ms Brand Reveal Hold (4.10s)
    if (elapsedSec >= 4.02 && !this.triggeredCues.has('scene3_complete_signature')) {
      this.triggeredCues.add('scene3_complete_signature');
      this.playBrandSignatureCue();
    }

    if (elapsedSec >= 4.52 && !this.triggeredCues.has('scene4_transition')) {
      this.triggeredCues.add('scene4_transition');
      this.playTransitionCue();
    }
  }

  /**
   * Scene 01 (0–0.7s): Precision mechanical servo latch & subtle optical chime.
   */
  private playActivationCue(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Micro-mechanical precision click (filtered impulse)
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(190, now);
    clickOsc.frequency.exponentialRampToValueAtTime(75, now + 0.07);
    clickGain.gain.setValueAtTime(0.001, now);
    clickGain.gain.linearRampToValueAtTime(0.22, now + 0.006);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    clickOsc.connect(clickGain).connect(this.masterGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.1);

    // Subtle servo power-up harmonic
    const servoOsc = this.ctx.createOscillator();
    const servoFilter = this.ctx.createBiquadFilter();
    const servoGain = this.ctx.createGain();
    servoOsc.type = 'sine';
    servoOsc.frequency.setValueAtTime(220, now + 0.05);
    servoOsc.frequency.exponentialRampToValueAtTime(440, now + 0.45);
    servoFilter.type = 'lowpass';
    servoFilter.frequency.setValueAtTime(900, now);
    servoGain.gain.setValueAtTime(0.0001, now + 0.05);
    servoGain.gain.linearRampToValueAtTime(0.09, now + 0.18);
    servoGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

    servoOsc.connect(servoFilter).connect(servoGain).connect(this.masterGain);
    servoOsc.start(now + 0.05);
    servoOsc.stop(now + 0.65);

    this.activeNodes.push(clickOsc, servoOsc);
  }

  /**
   * Scene 02 (0.7–2.0s): Refined high-frequency laser scan sweep & precision pings.
   */
  private playScanningCue(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Bandpass-filtered airy noise sweep representing LiDAR beam travel
    const bufferSize = Math.floor(this.ctx.sampleRate * 1.25);
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(6.0, now);
    filter.frequency.setValueAtTime(2800, now);
    filter.frequency.exponentialRampToValueAtTime(1150, now + 1.15);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.11, now + 0.18);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.22);

    noise.connect(filter).connect(noiseGain).connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 1.25);

    // Subtle spatial measurement pulses (3 delicate crystal ticks)
    const tickTimes = [0.05, 0.42, 0.82];
    const tickFreqs = [1318.5, 1567.98, 1760.0]; // E6, G6, A6
    tickTimes.forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(tickFreqs[idx], now + offset);
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(0.055, now + offset + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.24);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.26);
      this.activeNodes.push(osc);
    });

    this.activeNodes.push(noise);
  }

  /**
   * Scene 03 (2.0–4.0s): Layered digital reconstruction sound with rising crystalline harmonics.
   */
  private playReconstructionCue(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Warm ascending architectural pad (D4 -> A4 -> E5)
    const padFreqs = [293.66, 440.0, 659.25];
    padFreqs.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq * 0.985, now);
      osc.frequency.linearRampToValueAtTime(freq, now + 1.6);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(600, now);
      filter.frequency.exponentialRampToValueAtTime(2200, now + 1.75);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.065, now + 0.55);
      g.gain.setValueAtTime(0.065, now + 1.45);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.05);

      osc.connect(filter).connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 2.1);
      this.activeNodes.push(osc);
    });

    // Delicate bottom-to-top rasterizing micro-arpeggio pulses
    const pulseOffsets = [0.08, 0.35, 0.62, 0.9, 1.18, 1.46, 1.74];
    const pulseFreqs = [587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    pulseOffsets.forEach((offset, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pulseFreqs[i], now + offset);
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(0.042, now + offset + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.22);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.25);
      this.activeNodes.push(osc);
    });
  }

  /**
   * Synchronised final audio signature upon logo completion, right before the 400ms hold.
   */
  private playBrandSignatureCue(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Clean, resolved architectural chord lock (D major 9th precision voicing: D4 + A4 + E5 + F#5)
    const chord = [293.66, 440.0, 659.25, 739.99];
    chord.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.095 : 0.055, now + 0.028);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.88);
      osc.connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.92);
      this.activeNodes.push(osc);
    });
  }

  /**
   * Scene 04 (4.5–5.5s): Soft airy dissolution into the main website.
   */
  private playTransitionCue(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.85);
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.8);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.07, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.82);

    noise.connect(filter).connect(g).connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.85);
    this.activeNodes.push(noise);
  }

  public dispose(): void {
    this.enabled = false;
    this.triggeredCues.clear();
    this.activeNodes = [];
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
