// src/constants/chords.ts
import type { ChordType, Inversion, ParentScaleType } from '../types/synth';

export const NOTE_NAMES = [
  'C',
  'C#/Db',
  'D',
  'D#/Eb',
  'E',
  'F',
  'F#/Gb',
  'G',
  'G#/Ab',
  'A',
  'A#/Bb',
  'B',
] as const;

export interface ChordDefinition {
  label: string;
  suffix: string;
  intervals: number[];
}

export const CHORD_DEFS: Record<ChordType, ChordDefinition> = {
  single: { label: 'Single Note', suffix: '', intervals: [0] },
  triad: { label: 'Major Triad', suffix: '', intervals: [0, 4, 7] },
  minor: { label: 'Minor Triad', suffix: 'm', intervals: [0, 3, 7] },
  sus2: { label: 'Sus2', suffix: 'sus2', intervals: [0, 2, 7] },
  sus4: { label: 'Sus4', suffix: 'sus4', intervals: [0, 5, 7] },
  dim: { label: 'Diminished', suffix: 'dim', intervals: [0, 3, 6] },
  aug: { label: 'Augmented', suffix: 'aug', intervals: [0, 4, 8] },
  dom7: { label: 'Dominant 7th', suffix: '7', intervals: [0, 4, 7, 10] },
  major7: { label: 'Major 7th', suffix: 'Maj7', intervals: [0, 4, 7, 11] },
  minor7: { label: 'Minor 7th', suffix: 'm7', intervals: [0, 3, 7, 10] },
  minorMajor7: { label: 'Minor Major 7th', suffix: 'm(Maj7)', intervals: [0, 3, 7, 11] },
  augMaj7: { label: 'Aug Major 7th', suffix: 'Maj7(#5)', intervals: [0, 4, 8, 11] },
  dim7: { label: 'Diminished 7th', suffix: 'dim7', intervals: [0, 3, 6, 9] },
  m7b5: { label: 'Half-Dim (m7b5)', suffix: 'm7(b5)', intervals: [0, 3, 6, 10] },
  add9: { label: 'Add9', suffix: 'add9', intervals: [0, 4, 7, 14] },
  major9: { label: 'Major 9th', suffix: 'Maj9', intervals: [0, 4, 7, 11, 14] },
  minor9: { label: 'Minor 9th', suffix: 'm9', intervals: [0, 3, 7, 10, 14] },
  '7sus4': { label: '7sus4', suffix: '7sus4', intervals: [0, 5, 7, 10] },
};

export const CHORD_TYPES = Object.keys(CHORD_DEFS) as ChordType[];

export interface DiatonicStep {
  degree: string;
  semi: number;
  chordType: ChordType;
}

export const PARENT_SCALES: Record<ParentScaleType, { label: string; chords: DiatonicStep[] }> = {
  major: {
    label: 'Major Scale',
    chords: [
      { degree: 'I', semi: 0, chordType: 'major7' },
      { degree: 'IIm', semi: 2, chordType: 'minor7' },
      { degree: 'IIIm', semi: 4, chordType: 'minor7' },
      { degree: 'IV', semi: 5, chordType: 'major7' },
      { degree: 'V', semi: 7, chordType: 'dom7' },
      { degree: 'VIm', semi: 9, chordType: 'minor7' },
      { degree: 'VIIø', semi: 11, chordType: 'm7b5' },
    ],
  },
  melodicMinor: {
    label: 'Melodic Minor',
    chords: [
      { degree: 'Im', semi: 0, chordType: 'minorMajor7' },
      { degree: 'IIm', semi: 2, chordType: 'minor7' },
      { degree: 'bIII+', semi: 3, chordType: 'augMaj7' },
      { degree: 'IV', semi: 5, chordType: 'dom7' },
      { degree: 'V', semi: 7, chordType: 'dom7' },
      { degree: 'VIø', semi: 9, chordType: 'm7b5' },
      { degree: 'VIIø', semi: 11, chordType: 'm7b5' },
    ],
  },
  harmonicMinor: {
    label: 'Harmonic Minor',
    chords: [
      { degree: 'Im', semi: 0, chordType: 'minorMajor7' },
      { degree: 'IIø', semi: 2, chordType: 'm7b5' },
      { degree: 'bIII+', semi: 3, chordType: 'augMaj7' },
      { degree: 'IVm', semi: 5, chordType: 'minor7' },
      { degree: 'V', semi: 7, chordType: 'dom7' },
      { degree: 'bVI', semi: 8, chordType: 'major7' },
      { degree: 'VII°', semi: 11, chordType: 'dim7' },
    ],
  },
  harmonicMajor: {
    label: 'Harmonic Major',
    chords: [
      { degree: 'I', semi: 0, chordType: 'major7' },
      { degree: 'IIø', semi: 2, chordType: 'm7b5' },
      { degree: 'IIIm', semi: 4, chordType: 'minor7' },
      { degree: 'IVm', semi: 5, chordType: 'minorMajor7' },
      { degree: 'V', semi: 7, chordType: 'dom7' },
      { degree: 'bVI+', semi: 8, chordType: 'augMaj7' },
      { degree: 'VII°', semi: 11, chordType: 'dim7' },
    ],
  },
};

export const PARENT_SCALE_TYPES = Object.keys(PARENT_SCALES) as ParentScaleType[];

/** 転回形と Drop Root（ベース音を1オクターブ下に）を適用した半音リストを返す */
export function getVoicedIntervals(
  chordType: ChordType,
  inversion: Inversion = 0,
  dropRoot = false
): number[] {
  const base = [...CHORD_DEFS[chordType].intervals];
  if (base.length <= 1) return base;

  const inv = Math.min(inversion, base.length - 1);
  for (let i = 0; i < inv; i++) {
    const first = base.shift()!;
    base.push(first + 12);
  }

  if (dropRoot) {
    return [-12, ...base];
  }
  return base;
}

/** MIDIノート番号から音名（例: 60 -> "C4"）を返す */
export function midiToNoteName(midiNote: number): string {
  const clamped = Math.max(0, Math.min(127, Math.round(midiNote)));
  const name = NOTE_NAMES[clamped % 12];
  const octave = Math.floor(clamped / 12) - 1;
  return `${name}${octave}`;
}

/** 実際に鳴るコード名と構成音を返す */
export function describeChord(
  baseMidiNote: number,
  chordType: ChordType,
  inversion: Inversion = 0,
  dropRoot = false
): {
  chordName: string;
  notesText: string;
} {
  const def = CHORD_DEFS[chordType];
  const rootName = NOTE_NAMES[((baseMidiNote % 12) + 12) % 12];
  const invLabel = inversion > 0 && def.intervals.length > 1 ? ` (inv ${inversion})` : '';
  const chordName =
    chordType === 'single' ? midiToNoteName(baseMidiNote) : `${rootName}${def.suffix}${invLabel}`;
  const voiced = getVoicedIntervals(chordType, inversion, dropRoot);
  const notesText = voiced.map((semi) => midiToNoteName(baseMidiNote + semi)).join(' - ');
  return { chordName, notesText };
}