// src/audio/wavExporter.ts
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

function estimateDurationSec(engine: EngineConfig, reverbAmount: number): number {
  const reverbTail = reverbAmount > 0.01 ? 1.8 : 0.2;
  switch (engine.type) {
    case 'synth': {
      const extraStrumSec = (engine.params.strumMs * 5) / 1000;
      return Math.max(
        0.6,
        (engine.params.attackMs + engine.params.decayMs + engine.params.releaseMs) / 1000 +
          extraStrumSec +
          reverbTail
      );
    }
    case 'fm':
      return Math.max(0.5, engine.params.ampDecayMs / 1000 + reverbTail);
  }
}

function encodeWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const bitDepth = 16;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = buffer.length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function exportSlotToWav(slot: VoiceSlot, velocity = 110): Promise<void> {
  const sampleRate = 44100;
  const reverbAmount =
    slot.engine.type === 'synth' ? slot.engine.params.reverb : slot.mix.reverbSend;
  const durationSec = estimateDurationSec(slot.engine, reverbAmount);
  const frameCount = Math.ceil(sampleRate * durationSec);
  const ctx = new OfflineAudioContext(2, frameCount, sampleRate);
  const now = 0;
  const vel = Math.max(0.05, Math.min(1, velocity / 127));

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.ratio.value = 4;
  compressor.connect(ctx.destination);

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
  panner.connect(compressor);

  // Wet (Reverb)
  if (reverbAmount > 0.01) {
    const reverb = ctx.createConvolver();
    reverb.buffer = createReverbImpulse(ctx, 2.2, 2.4);
    const wetGain = ctx.createGain();
    wetGain.gain.value = reverbAmount * 0.65;
    panner.connect(wetGain);
    wetGain.connect(reverb);
    reverb.connect(compressor);
  }

  const scales = { toneScale, snapScale, decayScale };
  const midiNote = slot.midiNote ?? 60;

  switch (slot.engine.type) {
    case 'synth':
      renderSynth(ctx, slot.engine.params, slotOut, now, scales, midiNote);
      break;
    case 'fm':
      renderFm(ctx, slot.engine.params, slotOut, now, scales);
      break;
  }

  const renderedBuffer = await ctx.startRendering();
  const wavBlob = encodeWav(renderedBuffer);

  const safeName =
    slot.name
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .toLowerCase() || 'chord';
  const url = URL.createObjectURL(wavBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.wav`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function renderSynth(
  ctx: BaseAudioContext,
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

function renderFm(
  ctx: BaseAudioContext,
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