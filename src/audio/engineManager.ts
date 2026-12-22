// src/audio/engineManager.ts
import { getVoicedIntervals } from '../constants/chords';
import type { EngineConfig, FmParams, SynthParams, VoiceSlot } from '../types/synth';

function midiToFreq(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

function makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = amount * 50;
  const n = 44100;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = k === 0 ? x : ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

/** 自然なステレオ残響用のインパルス応答を生成 */
function createReverbImpulse(ctx: BaseAudioContext, seconds = 2.2, decay = 2.4): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

class EngineManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private reverbNode: ConvolverNode | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.ratio.value = 4;

      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = createReverbImpulse(this.ctx, 2.2, 2.4);
      this.reverbNode.connect(this.compressor);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public triggerSlot(slot: VoiceSlot, velocity = 100): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const vel = Math.max(0.05, Math.min(1, velocity / 127));

    const gainScale = 1 - slot.velocity.gain + slot.velocity.gain * vel;
    const toneScale = 1 - slot.velocity.tone + slot.velocity.tone * vel;
    const snapScale = 1 - slot.velocity.snap + slot.velocity.snap * vel;
    const decayScale = 1 - slot.velocity.decay + slot.velocity.decay * vel;

    const slotOut = ctx.createGain();
    slotOut.gain.value = slot.mix.gain * gainScale;

    const panner = ctx.createStereoPanner();
    panner.pan.value = slot.mix.pan;

    if (slot.mix.drive > 0.01) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeDriveCurve(slot.mix.drive);
      shaper.oversample = '2x';
      slotOut.connect(shaper);
      shaper.connect(panner);
    } else {
      slotOut.connect(panner);
    }

    // Dry
    panner.connect(this.compressor!);

    // Wet (Reverb)
    const reverbAmount =
      slot.engine.type === 'synth' ? slot.engine.params.reverb : slot.mix.reverbSend;
    if (reverbAmount > 0.01 && this.reverbNode) {
      const wetGain = ctx.createGain();
      wetGain.gain.value = reverbAmount * 0.65;
      panner.connect(wetGain);
      wetGain.connect(this.reverbNode);
    }

    const scales = { toneScale, snapScale, decayScale };
    const midiNote = slot.midiNote ?? 60;
    this.dispatchEngine(ctx, slot.engine, slotOut, now, scales, midiNote);
  }

  private dispatchEngine(
    ctx: AudioContext,
    engine: EngineConfig,
    dest: AudioNode,
    now: number,
    scales: { toneScale: number; snapScale: number; decayScale: number },
    midiNote: number
  ): void {
    switch (engine.type) {
      case 'synth':
        this.playSynth(ctx, engine.params, dest, now, scales, midiNote);
        break;
      case 'fm':
        this.playFm(ctx, engine.params, dest, now, scales);
        break;
    }
  }

  private playSynth(
    ctx: AudioContext,
    p: SynthParams,
    dest: AudioNode,
    now: number,
    s: { toneScale: number; snapScale: number; decayScale: number },
    midiNote: number
  ): void {
    const attackSec = Math.max(0.002, p.attackMs / 1000);
    const decaySec = Math.max(0.05, (p.decayMs / 1000) * s.decayScale);
    const releaseSec = Math.max(0.05, p.releaseMs / 1000);
    const noteDurSec = attackSec + decaySec + releaseSec;
    const strumSec = Math.max(0, p.strumMs / 1000);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(18000, p.cutoffHz * (0.4 + s.toneScale * 0.9)), now);
    filter.Q.value = 0.7 + p.resonance * 10;
    filter.connect(dest);

    const baseIntervals =
      p.mode === 'mono' ? [0] : getVoicedIntervals(p.chordType, p.inversion, p.dropRoot);
    const intervals = p.strumDirection === 'down' ? [...baseIntervals].reverse() : baseIntervals;
    const baseNote = midiNote + p.noteOffset;
    const voiceAmp = 0.5 / Math.sqrt(intervals.length);

    intervals.forEach((semi, idx) => {
      const startTime = now + idx * strumSec;
      const freq = midiToFreq(baseNote + semi);

      const noteEnv = ctx.createGain();
      noteEnv.gain.setValueAtTime(0.001, startTime);
      noteEnv.gain.linearRampToValueAtTime(voiceAmp, startTime + attackSec);
      noteEnv.gain.exponentialRampToValueAtTime(voiceAmp * 0.5, startTime + attackSec + decaySec);
      noteEnv.gain.exponentialRampToValueAtTime(0.001, startTime + noteDurSec);
      noteEnv.connect(filter);

      const osc1 = ctx.createOscillator();
      osc1.type = p.waveform;
      osc1.frequency.setValueAtTime(freq, startTime);
      osc1.detune.value = -p.detuneCents * 0.5;
      osc1.connect(noteEnv);
      osc1.start(startTime);
      osc1.stop(startTime + noteDurSec + 0.05);

      if (p.detuneCents > 0) {
        const osc2 = ctx.createOscillator();
        osc2.type = p.waveform;
        osc2.frequency.setValueAtTime(freq, startTime);
        osc2.detune.value = p.detuneCents * 0.5;
        osc2.connect(noteEnv);
        osc2.start(startTime);
        osc2.stop(startTime + noteDurSec + 0.05);
      }
    });
  }

  private playFm(
    ctx: AudioContext,
    p: FmParams,
    dest: AudioNode,
    now: number,
    s: { toneScale: number; snapScale: number; decayScale: number }
  ): void {
    const ampDecay = Math.max(0.03, (p.ampDecayMs / 1000) * s.decayScale);
    const modDecay = Math.max(0.01, (p.modDecayMs / 1000) * s.decayScale);

    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(p.carrierHz, now);

    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(p.carrierHz * p.modRatio, now);

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(p.carrierHz * p.modIndex * s.toneScale, now);
    modGain.gain.exponentialRampToValueAtTime(0.01, now + modDecay);

    const ampGain = ctx.createGain();
    ampGain.gain.setValueAtTime(0.001, now);
    ampGain.gain.linearRampToValueAtTime(0.75, now + 0.003);
    ampGain.gain.exponentialRampToValueAtTime(0.001, now + ampDecay);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(ampGain);
    ampGain.connect(dest);

    mod.start(now);
    carrier.start(now);
    mod.stop(now + ampDecay + 0.05);
    carrier.stop(now + ampDecay + 0.05);
  }
}

export const engineManager = new EngineManager();