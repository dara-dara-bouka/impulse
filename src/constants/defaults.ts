// src/constants/defaults.ts
import type { EngineConfig, EngineType, VoiceSlot } from '../types/synth';

export const DEFAULT_ENGINE_CONFIGS: Record<EngineType, EngineConfig> = {
  synth: {
    type: 'synth',
    params: {
      mode: 'poly',
      waveform: 'sawtooth',
      chordType: 'major7',
      noteOffset: 24,
      inversion: 0,
      dropRoot: true,
      detuneCents: 12,
      cutoffHz: 1800,
      resonance: 0.25,
      attackMs: 30,
      decayMs: 500,
      releaseMs: 900,
      strumMs: 0,
      strumDirection: 'up',
      reverb: 0.25,
    },
  },
  fm: {
    type: 'fm',
    params: {
      carrierHz: 440,
      modRatio: 2.0,
      modIndex: 4.5,
      modDecayMs: 180,
      ampDecayMs: 800,
      wavefold: 0.1,
    },
  },
};

export const DEFAULT_SLOTS: VoiceSlot[] = [
  {
    id: 'slot-maj7',
    name: 'Warm Maj7 Pad',
    midiNote: 40,
    muted: false,
    engine: structuredClone(DEFAULT_ENGINE_CONFIGS.synth),
    velocity: { gain: 0.85, tone: 0.6, snap: 0.2, decay: 0.3 },
    mix: { gain: 0.8, pan: 0, drive: 0.05, reverbSend: 0.25 },
  },
  {
    id: 'slot-m9',
    name: 'Neo Soul m9',
    midiNote: 41,
    muted: false,
    engine: {
      type: 'synth',
      params: {
        mode: 'poly',
        waveform: 'triangle',
        chordType: 'minor9',
        noteOffset: 22,
        inversion: 1,
        dropRoot: true,
        detuneCents: 10,
        cutoffHz: 1400,
        resonance: 0.2,
        attackMs: 15,
        decayMs: 650,
        releaseMs: 1100,
        strumMs: 35,
        strumDirection: 'up',
        reverb: 0.35,
      },
    },
    velocity: { gain: 0.85, tone: 0.55, snap: 0.2, decay: 0.3 },
    mix: { gain: 0.85, pan: 0, drive: 0.0, reverbSend: 0.3 },
  },
  {
    id: 'slot-fm',
    name: 'FM Bell / EP',
    midiNote: 42,
    muted: false,
    engine: structuredClone(DEFAULT_ENGINE_CONFIGS.fm),
    velocity: { gain: 0.9, tone: 0.7, snap: 0.4, decay: 0.2 },
    mix: { gain: 0.75, pan: 0, drive: 0.08, reverbSend: 0.2 },
  },
];