import type { VinylTrack } from '../types/room';

/**
 * Cozy Web Audio API engine:
 * - Plays authentic procedural vinyl needle-drop & warm vinyl crackle SFX
 * - Plays custom MP3/OGG audioUrl if provided on a track
 * - Falls back to a lush, warm lo-fi Rhodes/pad chord synth so the demo works out of the box
 * - Uses stereo panning to simulate left/right speakers in the room
 */
class VinylAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private crackleNode: AudioBufferSourceNode | null = null;
  private crackleGain: GainNode | null = null;
  private htmlAudio: HTMLAudioElement | null = null;
  private synthInterval: number | null = null;
  private chordIndex = 0;
  private currentTrackId: string | null = null;
  private onEndedCallback: (() => void) | null = null;

  public setOnEnded(cb: (() => void) | null) {
    this.onEndedCallback = cb;
  }

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.7;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setVolume(volume: number, muted: boolean) {
    if (this.masterGain && this.ctx) {
      const target = muted ? 0 : Math.max(0, Math.min(1, volume));
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }
    if (this.htmlAudio) {
      this.htmlAudio.volume = muted ? 0 : Math.max(0, Math.min(1, volume));
    }
  }

  /** Short vinyl needle drop thump + micro-scratch SFX */
  public playNeedleDropSfx() {
    this.ensureContext();
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    // Low warm thump
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);

    // Subtle high-frequency needle contact scratch
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.25);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2600;
    filter.Q.value = 1.4;

    const nGain = this.ctx.createGain();
    nGain.gain.value = 0.16;

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
  }

  private startCrackleLoop() {
    if (!this.ctx || !this.masterGain || this.crackleNode) return;
    const duration = 3;
    const sampleRate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, sampleRate * duration, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < data.length; i++) {
      const dust = Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.65 : 0;
      const hiss = (Math.random() * 2 - 1) * 0.012;
      data[i] = dust + hiss;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1200;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.18;

    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.crackleNode = src;
    this.crackleGain = gain;
  }

  private stopCrackleLoop() {
    if (this.crackleNode) {
      try {
        this.crackleNode.stop();
      } catch {
        // ignore if already stopped
      }
      this.crackleNode.disconnect();
      this.crackleNode = null;
    }
    if (this.crackleGain) {
      this.crackleGain.disconnect();
      this.crackleGain = null;
    }
  }

  private playSynthChord(freqs: number[], durationSec: number) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1150, now);
    lp.frequency.exponentialRampToValueAtTime(620, now + durationSec);
    lp.connect(this.masterGain);

    freqs.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const panner = this.ctx.createStereoPanner();

      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      // Slight analog tape detune
      osc.detune.setValueAtTime((idx - 1.5) * 4, now);

      panner.pan.value = idx % 2 === 0 ? -0.35 : 0.35;

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.095, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      osc.connect(gain);
      gain.connect(panner);
      panner.connect(lp);

      osc.start(now + idx * 0.03);
      osc.stop(now + durationSec + 0.05);
    });
  }

  public startCrackleOnly(volume: number, muted: boolean) {
    this.ensureContext();
    this.stopMusicOnly();
    this.setVolume(volume * 0.55, muted);
    this.startCrackleLoop();
  }

  public playTrack(track: VinylTrack, volume: number, muted: boolean) {
    this.ensureContext();
    this.setVolume(volume, muted);

    if (this.currentTrackId !== track.id) {
      this.stopMusicOnly();
      this.currentTrackId = track.id;
      this.chordIndex = 0;
    }

    this.startCrackleLoop();

    if (track.audioUrl) {
      if (!this.htmlAudio) {
        this.htmlAudio = new Audio(track.audioUrl);
        this.htmlAudio.loop = false;
        this.htmlAudio.onended = () => {
          if (this.onEndedCallback) {
            this.onEndedCallback();
          } else {
            this.htmlAudio?.play().catch(() => undefined);
          }
        };
      }
      this.htmlAudio.volume = muted ? 0 : volume;
      void this.htmlAudio.play();
      return;
    }

    // Cozy lo-fi chord progression synth fallback
    if (this.synthInterval === null) {
      const beatMs = (60 / track.bpm) * 1000 * 2; // 2 beats per chord
      const trigger = () => {
        const chord = track.synthChords[this.chordIndex % track.synthChords.length];
        this.playSynthChord(chord, beatMs / 1000);
        this.chordIndex += 1;
      };
      trigger();
      this.synthInterval = window.setInterval(trigger, beatMs);
    }
  }

  public pause() {
    this.stopCrackleLoop();
    if (this.htmlAudio) {
      this.htmlAudio.pause();
    }
    if (this.synthInterval !== null) {
      window.clearInterval(this.synthInterval);
      this.synthInterval = null;
    }
  }

  private stopMusicOnly() {
    if (this.htmlAudio) {
      this.htmlAudio.pause();
      this.htmlAudio.currentTime = 0;
      this.htmlAudio = null;
    }
    if (this.synthInterval !== null) {
      window.clearInterval(this.synthInterval);
      this.synthInterval = null;
    }
  }

  public stop() {
    this.stopCrackleLoop();
    this.stopMusicOnly();
    this.currentTrackId = null;
    this.chordIndex = 0;
  }
}

export const vinylAudio = new VinylAudioEngine();
