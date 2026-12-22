// src/components/EngineEditor.tsx
import { CHORD_DEFS, CHORD_TYPES, describeChord } from '../constants/chords';
import type { ChordType, EngineConfig, Inversion, StrumDirection, SynthWave } from '../types/synth';

interface EngineEditorProps {
  engine: EngineConfig;
  midiNote: number | null;
  onChange: (next: EngineConfig) => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (val: number) => void;
}

function SliderRow({ label, value, min, max, step = 1, unit = '', onChange }: SliderRowProps) {
  return (
    <label style={styles.row}>
      <span style={styles.label}>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={styles.slider}
      />
      <span style={styles.value}>
        {step < 1 ? value.toFixed(2) : Math.round(value)}
        {unit}
      </span>
    </label>
  );
}

export function EngineEditor({ engine, midiNote, onChange }: EngineEditorProps) {
  if (engine.type === 'synth') {
    const p = engine.params;
    const set = (patch: Partial<typeof p>) => onChange({ type: 'synth', params: { ...p, ...patch } });
    const waves: SynthWave[] = ['sine', 'triangle', 'sawtooth', 'square'];
    const effectiveRoot = (midiNote ?? 60) + p.noteOffset;
    const { chordName, notesText } = describeChord(effectiveRoot, p.chordType, p.inversion, p.dropRoot);

    return (
      <div style={styles.grid}>
        <div style={styles.chordBanner}>
          <span style={styles.chordName}>{chordName}</span>
          <span style={styles.notesText}>{notesText}</span>
        </div>

        <div style={styles.row}>
          <span style={styles.label}>Waveform</span>
          <select value={p.waveform} onChange={(e) => set({ waveform: e.target.value as SynthWave })} style={styles.select}>
            {waves.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
          <span />
        </div>
        <div style={styles.row}>
          <span style={styles.label}>Chord</span>
          <select value={p.chordType} onChange={(e) => set({ chordType: e.target.value as ChordType })} style={styles.select}>
            {CHORD_TYPES.map((c) => (
              <option key={c} value={c}>
                {CHORD_DEFS[c].label}
              </option>
            ))}
          </select>
          <span />
        </div>
        <div style={styles.row}>
          <span style={styles.label}>Inversion</span>
          <select
            value={p.inversion}
            onChange={(e) => set({ inversion: Number(e.target.value) as Inversion })}
            style={styles.select}
          >
            <option value={0}>Root Position</option>
            <option value={1}>1st Inversion</option>
            <option value={2}>2nd Inversion</option>
            <option value={3}>3rd Inversion</option>
          </select>
          <label style={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={p.dropRoot}
              onChange={(e) => set({ dropRoot: e.target.checked })}
            />
            Drop Root
          </label>
        </div>

        <SliderRow label="Note Offset" value={p.noteOffset} min={-24} max={36} step={1} unit=" st" onChange={(noteOffset) => set({ noteOffset })} />
        <SliderRow label="Detune" value={p.detuneCents} min={0} max={50} unit=" ct" onChange={(detuneCents) => set({ detuneCents })} />
        <SliderRow label="Cutoff" value={p.cutoffHz} min={100} max={12000} step={50} unit=" Hz" onChange={(cutoffHz) => set({ cutoffHz })} />
        <SliderRow label="Resonance" value={p.resonance} min={0} max={1} step={0.01} onChange={(resonance) => set({ resonance })} />
        <SliderRow label="Attack" value={p.attackMs} min={1} max={1000} unit=" ms" onChange={(attackMs) => set({ attackMs })} />
        <SliderRow label="Decay" value={p.decayMs} min={50} max={3000} unit=" ms" onChange={(decayMs) => set({ decayMs })} />
        <SliderRow label="Release" value={p.releaseMs} min={30} max={4000} unit=" ms" onChange={(releaseMs) => set({ releaseMs })} />
        <SliderRow label="Strum (Arp)" value={p.strumMs} min={0} max={250} step={1} unit=" ms" onChange={(strumMs) => set({ strumMs })} />
        <div style={styles.row}>
          <span style={styles.label}>Strum Dir</span>
          <select
            value={p.strumDirection}
            onChange={(e) => set({ strumDirection: e.target.value as StrumDirection })}
            style={styles.select}
          >
            <option value="up">Up (Low → High)</option>
            <option value="down">Down (High → Low)</option>
          </select>
          <span />
        </div>
        <SliderRow label="Reverb" value={p.reverb} min={0} max={1} step={0.01} onChange={(reverb) => set({ reverb })} />
      </div>
    );
  }

  // fm
  const p = engine.params;
  const set = (patch: Partial<typeof p>) => onChange({ type: 'fm', params: { ...p, ...patch } });
  return (
    <div style={styles.grid}>
      <SliderRow label="Carrier Freq" value={p.carrierHz} min={40} max={2000} unit=" Hz" onChange={(carrierHz) => set({ carrierHz })} />
      <SliderRow label="Mod Ratio" value={p.modRatio} min={0.5} max={12} step={0.1} onChange={(modRatio) => set({ modRatio })} />
      <SliderRow label="Mod Index" value={p.modIndex} min={0} max={20} step={0.1} onChange={(modIndex) => set({ modIndex })} />
      <SliderRow label="Mod Decay" value={p.modDecayMs} min={10} max={1000} unit=" ms" onChange={(modDecayMs) => set({ modDecayMs })} />
      <SliderRow label="Amp Decay" value={p.ampDecayMs} min={30} max={2000} unit=" ms" onChange={(ampDecayMs) => set({ ampDecayMs })} />
      <SliderRow label="Wavefold" value={p.wavefold} min={0} max={1} step={0.01} onChange={(wavefold) => set({ wavefold })} />
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  grid: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    marginTop: '18px',
  },
  chordBanner: {
    padding: '12px 16px',
    borderRadius: '10px',
    background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(250, 204, 21, 0.12))',
    border: '1px solid rgba(74, 222, 128, 0.3)',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  chordName: {
    fontSize: '20px',
    fontWeight: 800,
    letterSpacing: '0.02em',
    background: 'linear-gradient(90deg, #34d399, #facc15)',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
  },
  notesText: {
    fontSize: '12px',
    fontFamily: 'monospace',
    color: '#d1d5db',
  },
  row: {
    display: 'grid',
    gridTemplateColumns: '130px 1fr 88px',
    alignItems: 'center',
    gap: '12px',
    fontSize: '13px',
  },
  label: {
    color: '#9ca3af',
    fontWeight: 500,
  },
  slider: {
    width: '100%',
    cursor: 'pointer',
  },
  select: {
    padding: '6px 10px',
    borderRadius: '6px',
    border: '1px solid #2b313c',
    backgroundColor: '#161a20',
    color: '#f3f4f6',
    fontSize: '13px',
    outline: 'none',
  },
  checkboxLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: '5px',
    fontSize: '11px',
    color: '#d1d5db',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  value: {
    fontFamily: 'monospace',
    fontSize: '12px',
    color: '#e5e7eb',
    textAlign: 'right',
  },
};