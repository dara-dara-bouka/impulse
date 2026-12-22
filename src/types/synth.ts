// src/types/synth.ts
export type EngineType = 'synth' | 'fm';

export type SynthWave = 'sine' | 'triangle' | 'sawtooth' | 'square';

export type StrumDirection = 'up' | 'down';

export type Inversion = 0 | 1 | 2 | 3;

export type ParentScaleType =
  | 'major'
  | 'melodicMinor'
  | 'harmonicMinor'
  | 'harmonicMajor';

export type ChordType =
  | 'single'
  | 'triad'
  | 'minor'
  | 'sus2'
  | 'sus4'
  | 'dim'
  | 'aug'
  | 'dom7'
  | 'major7'
  | 'minor7'
  | 'minorMajor7'
  | 'augMaj7'
  | 'dim7'
  | 'm7b5'
  | 'add9'
  | 'major9'
  | 'minor9'
  | '7sus4';

export interface SynthParams {
  mode: 'mono' | 'poly';
  waveform: SynthWave;
  chordType: ChordType;
  noteOffset: number;
  inversion: Inversion;
  dropRoot: boolean;
  detuneCents: number;
  cutoffHz: number;
  resonance: number;
  attackMs: number;
  decayMs: number;
  releaseMs: number;
  strumMs: number;
  strumDirection: StrumDirection;
  reverb: number; // 0..1
}

export interface FmParams {
  carrierHz: number;
  modRatio: number;
  modIndex: number;
  modDecayMs: number;
  ampDecayMs: number;
  wavefold: number;
}

export type EngineConfig =
  | { type: 'synth'; params: SynthParams }
  | { type: 'fm'; params: FmParams };

export interface VelocityMap {
  gain: number;
  tone: number;
  snap: number;
  decay: number;
}

export interface MixParams {
  gain: number;
  pan: number;
  drive: number;
  reverbSend: number;
}

export interface VoiceSlot {
  id: string;
  name: string;
  midiNote: number | null;
  muted: boolean;
  engine: EngineConfig;
  velocity: VelocityMap;
  mix: MixParams;
}