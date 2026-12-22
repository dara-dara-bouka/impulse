// src/App.tsx
import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_ENGINE_CONFIGS, DEFAULT_SLOTS } from './constants/defaults';
import { CHORD_DEFS, NOTE_NAMES, PARENT_SCALE_TYPES, PARENT_SCALES } from './constants/chords';
import { engineManager } from './audio/engineManager';
import { useMidi } from './midi/useMidi';
import { exportSlotToWav } from './audio/wavExporter';
import { EngineEditor } from './components/EngineEditor';
import type { EngineConfig, EngineType, ParentScaleType, VoiceSlot } from './types/synth';

const ENGINE_TYPES: EngineType[] = ['synth', 'fm'];
const GRADIENT = 'linear-gradient(135deg, #10b981, #eab308)';

export function App() {
  const [slots, setSlots] = useState<VoiceSlot[]>(DEFAULT_SLOTS);
  const [selectedId, setSelectedId] = useState<string>(DEFAULT_SLOTS[0].id);
  const [learningSlotId, setLearningSlotId] = useState<string | null>(null);
  const [activeNote, setActiveNote] = useState<number | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [selectedKey, setSelectedKey] = useState<number>(0); // 0 = C
  const [selectedScale, setSelectedScale] = useState<ParentScaleType>('major');

  const slotsRef = useRef(slots);
  useEffect(() => {
    slotsRef.current = slots;
  }, [slots]);

  const handleNoteOn = useCallback(({ note, velocity }: { note: number; velocity: number }) => {
    setActiveNote(note);
    setTimeout(() => setActiveNote((prev) => (prev === note ? null : prev)), 120);

    const matched = slotsRef.current.filter((s) => s.midiNote === note && !s.muted);
    matched.forEach((slot) => {
      engineManager.triggerSlot(slot, velocity);
    });
  }, []);

  const handleLearnNote = useCallback(
    (note: number) => {
      if (!learningSlotId) return;
      setSlots((prev) =>
        prev.map((slot) => (slot.id === learningSlotId ? { ...slot, midiNote: note } : slot))
      );
      setLearningSlotId(null);
    },
    [learningSlotId]
  );

  const { isConnected, deviceNames, lastEvent, error } = useMidi({
    onNoteOn: handleNoteOn,
    onLearnNote: handleLearnNote,
    isLearning: learningSlotId !== null,
  });

  const selectedSlot = slots.find((s) => s.id === selectedId) ?? slots[0];

  const handleAddSlot = () => {
    const id = `slot-${Date.now()}`;
    const newSlot: VoiceSlot = {
      id,
      name: `Chord Voice ${slots.length + 1}`,
      midiNote: null,
      muted: false,
      engine: structuredClone(DEFAULT_ENGINE_CONFIGS.synth),
      velocity: { gain: 0.85, tone: 0.6, snap: 0.2, decay: 0.3 },
      mix: { gain: 0.8, pan: 0, drive: 0.05, reverbSend: 0.25 },
    };
    setSlots((prev) => [...prev, newSlot]);
    setSelectedId(id);
  };

  /** 指定キー・ペアレントスケールのダイアトニック7和音を一括生成 */
  const handleGenerateDiatonic = () => {
    const scaleDef = PARENT_SCALES[selectedScale];
    const baseMidi = 60 + selectedKey; // C4〜B4 を基準
    const generated: VoiceSlot[] = scaleDef.chords.map((d, idx) => {
      const rootName = NOTE_NAMES[(selectedKey + d.semi) % 12];
      const suffix = CHORD_DEFS[d.chordType].suffix;
      return {
        id: `dia-${selectedScale}-${selectedKey}-${d.degree}-${Date.now()}`,
        name: `${d.degree}: ${rootName}${suffix}`,
        midiNote: 40 + idx,
        muted: false,
        engine: {
          type: 'synth',
          params: {
            mode: 'poly',
            waveform: 'triangle',
            chordType: d.chordType,
            noteOffset: baseMidi + d.semi - (40 + idx),
            inversion: idx === 0 ? 0 : idx % 3 === 0 ? 1 : 2,
            dropRoot: true,
            detuneCents: 10,
            cutoffHz: 1900,
            resonance: 0.2,
            attackMs: 18,
            decayMs: 550,
            releaseMs: 950,
            strumMs: 22,
            strumDirection: 'up',
            reverb: 0.32,
          },
        },
        velocity: { gain: 0.85, tone: 0.55, snap: 0.2, decay: 0.3 },
        mix: { gain: 0.8, pan: 0, drive: 0.04, reverbSend: 0.3 },
      };
    });
    setSlots(generated);
    setSelectedId(generated[0].id);
  };

  const handleToggleMute = (id: string) => {
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, muted: !s.muted } : s)));
  };

  const handleChangeEngineType = (type: EngineType) => {
    setSlots((prev) =>
      prev.map((s) =>
        s.id === selectedSlot.id ? { ...s, engine: structuredClone(DEFAULT_ENGINE_CONFIGS[type]) } : s
      )
    );
  };

  const handleChangeEngineConfig = (nextEngine: EngineConfig) => {
    setSlots((prev) =>
      prev.map((s) => (s.id === selectedSlot.id ? { ...s, engine: nextEngine } : s))
    );
  };

  const handleTestPlay = (slot: VoiceSlot) => {
    engineManager.triggerSlot(slot, 100);
    if (slot.midiNote !== null) {
      setActiveNote(slot.midiNote);
      setTimeout(() => setActiveNote((prev) => (prev === slot.midiNote ? null : prev)), 120);
    }
  };

  const handleExportWav = async () => {
    setIsExporting(true);
    try {
      await exportSlotToWav(selectedSlot, 110);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <img src="/favicon.png" alt="IMPULSE" style={styles.logoImg} />
          <h1 style={styles.title}>IMPULSE</h1>
          <span style={styles.badge}>
            <span
              style={{
                ...styles.dot,
                backgroundColor: isConnected ? '#22c55e' : '#52525b',
                boxShadow: isConnected ? '0 0 8px rgba(34, 197, 94, 0.8)' : 'none',
              }}
            />
            {isConnected ? deviceNames[0] : 'MIDI 未接続'}
          </span>
        </div>

        <div style={styles.midiInfo}>
          {lastEvent ? `Note ${lastEvent.note} / Vel ${lastEvent.velocity}` : '待機中'}
        </div>
      </header>

      {error && <div style={styles.errorBanner}>{error}</div>}

      <main style={styles.main}>
        {/* 左カラム：スロット一覧 & 4ペアレントスケール・ダイアトニック生成 */}
        <section style={styles.sidebar}>
          <div style={styles.diatonicBox}>
            <span style={styles.sectionLabel}>DIATONIC PRESET (4 PARENT SCALES)</span>
            <select
              value={selectedScale}
              onChange={(e) => setSelectedScale(e.target.value as ParentScaleType)}
              style={{ ...styles.smallSelect, width: '100%', marginTop: '8px' }}
            >
              {PARENT_SCALE_TYPES.map((scaleKey) => (
                <option key={scaleKey} value={scaleKey}>
                  {PARENT_SCALES[scaleKey].label}
                </option>
              ))}
            </select>
            <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
              <select
                value={selectedKey}
                onChange={(e) => setSelectedKey(Number(e.target.value))}
                style={{ ...styles.smallSelect, flex: 1 }}
              >
                {NOTE_NAMES.map((name, idx) => (
                  <option key={name} value={idx}>
                    Key: {name}
                  </option>
                ))}
              </select>
              <button style={styles.generateBtn} onClick={handleGenerateDiatonic}>
                7和音生成
              </button>
            </div>
          </div>

          <div style={styles.sidebarHeader}>
            <span style={styles.sectionLabel}>VOICE SLOTS</span>
            <button style={styles.smallBtn} onClick={handleAddSlot}>
              + Add
            </button>
          </div>

          <div style={styles.slotList}>
            {slots.map((slot) => {
              const isSelected = slot.id === selectedSlot.id;
              const isLearning = slot.id === learningSlotId;
              const isActive = slot.midiNote !== null && slot.midiNote === activeNote;

              return (
                <div
                  key={slot.id}
                  onClick={() => setSelectedId(slot.id)}
                  style={{
                    ...styles.slotCard,
                    borderColor: isLearning
                      ? '#facc15'
                      : isSelected
                      ? '#22c55e'
                      : '#222730',
                    backgroundColor: isActive
                      ? 'rgba(34, 197, 94, 0.14)'
                      : isSelected
                      ? '#171c24'
                      : '#12161c',
                    boxShadow: isSelected
                      ? '0 0 0 1px rgba(34, 197, 94, 0.25), 0 6px 20px rgba(0,0,0,0.35)'
                      : 'none',
                  }}
                >
                  <div style={styles.slotTop}>
                    <span style={{ fontWeight: 600, fontSize: '14px', color: '#f3f4f6' }}>{slot.name}</span>
                    <span style={styles.noteChip}>
                      {isLearning ? '叩いて...' : slot.midiNote !== null ? `[${slot.midiNote}]` : '[--]'}
                    </span>
                  </div>

                  <div style={styles.slotMeta}>
                    <span style={styles.engineLabel}>{slot.engine.type}</span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        style={styles.miniBtn}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTestPlay(slot);
                        }}
                      >
                        Play
                      </button>
                      <button
                        style={{
                          ...styles.miniBtn,
                          background: isLearning ? GRADIENT : '#1f242c',
                          color: isLearning ? '#0b0d10' : '#e5e7eb',
                          fontWeight: isLearning ? 700 : 500,
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setLearningSlotId(isLearning ? null : slot.id);
                        }}
                      >
                        {isLearning ? 'Cancel' : 'Learn'}
                      </button>
                      <button
                        style={{
                          ...styles.miniBtn,
                          opacity: slot.muted ? 0.45 : 1,
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleMute(slot.id);
                        }}
                      >
                        {slot.muted ? 'Muted' : 'Mute'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 右カラム：選択中スロットの操作 */}
        <section style={styles.editor}>
          <div style={styles.editorHeader}>
            <div>
              <div style={styles.sectionLabel}>SELECTED SLOT</div>
              <h2 style={{ margin: '4px 0 0', fontSize: '22px', color: '#ffffff' }}>{selectedSlot.name}</h2>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button style={styles.smallBtn} onClick={handleExportWav} disabled={isExporting}>
                {isExporting ? 'Exporting...' : 'Export WAV'}
              </button>
              <button style={styles.playBtn} onClick={() => handleTestPlay(selectedSlot)}>
                Play (Test)
              </button>
            </div>
          </div>

          <div style={{ marginTop: '20px' }}>
            <div style={styles.sectionLabel}>ENGINE TYPE</div>
            <div style={styles.tabRow}>
              {ENGINE_TYPES.map((type) => {
                const active = selectedSlot.engine.type === type;
                return (
                  <button
                    key={type}
                    onClick={() => handleChangeEngineType(type)}
                    style={{
                      ...styles.tabBtn,
                      background: active ? GRADIENT : '#1b2028',
                      color: active ? '#0b0d10' : '#9ca3af',
                      fontWeight: active ? 700 : 500,
                    }}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </div>

          <EngineEditor
            engine={selectedSlot.engine}
            midiNote={selectedSlot.midiNote}
            onChange={handleChangeEngineConfig}
          />

          <div style={styles.infoBox}>
            <div style={{ fontSize: '13px', color: '#9ca3af', lineHeight: 1.6 }}>
              <div>
                <strong style={{ color: '#e5e7eb' }}>割り当てノート:</strong>{' '}
                {selectedSlot.midiNote !== null ? `MIDI Note ${selectedSlot.midiNote}` : '未割当'}
              </div>
              <div>
                <strong style={{ color: '#e5e7eb' }}>使い方:</strong> 左上のスケールと Key を選んで <code>7和音生成</code> を押すと、ダイアトニック7和音が一発で並びます。
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    backgroundColor: '#0b0d10',
    color: '#f3f4f6',
    display: 'flex',
    flexDirection: 'column',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '14px 24px',
    borderBottom: '1px solid #1e232b',
    backgroundColor: '#0f1217',
  },
  logoImg: {
    width: '32px',
    height: '32px',
    objectFit: 'contain',
    display: 'block',
    filter: 'drop-shadow(0 0 8px rgba(16, 185, 129, 0.35))',
  },
  
  title: {
    margin: 0,
    fontSize: '16px',
    letterSpacing: '0.16em',
    fontWeight: 800,
    background: GRADIENT,
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
  },
  badge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '7px',
    fontSize: '12px',
    padding: '4px 11px',
    borderRadius: '999px',
    backgroundColor: '#171c24',
    border: '1px solid #262c36',
    color: '#d1d5db',
  },
  dot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
  },
  midiInfo: {
    fontSize: '12px',
    color: '#a3e635',
    fontFamily: 'monospace',
  },
  errorBanner: {
    padding: '10px 24px',
    backgroundColor: 'rgba(185, 28, 28, 0.2)',
    color: '#fca5a5',
    fontSize: '13px',
    borderBottom: '1px solid rgba(248, 113, 113, 0.3)',
  },
  main: {
    flex: 1,
    display: 'grid',
    gridTemplateColumns: '320px 1fr',
    gap: '24px',
    padding: '24px',
    maxWidth: '1120px',
    width: '100%',
    margin: '0 auto',
  },
  sidebar: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  diatonicBox: {
    padding: '14px',
    borderRadius: '10px',
    backgroundColor: '#12161c',
    border: '1px solid #222730',
  },
  smallSelect: {
    padding: '6px 9px',
    fontSize: '12px',
    borderRadius: '6px',
    border: '1px solid #2b313c',
    backgroundColor: '#171c24',
    color: '#f3f4f6',
    outline: 'none',
  },
  generateBtn: {
    padding: '6px 14px',
    fontSize: '12px',
    fontWeight: 700,
    borderRadius: '6px',
    border: 'none',
    background: GRADIENT,
    color: '#0b0d10',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  sidebarHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: '4px',
  },
  sectionLabel: {
    fontSize: '10px',
    letterSpacing: '0.1em',
    color: '#6b7280',
    fontWeight: 700,
  },
  slotList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  slotCard: {
    padding: '12px',
    borderRadius: '9px',
    border: '1px solid #222730',
    cursor: 'pointer',
    transition: 'border-color 0.14s, background-color 0.14s, box-shadow 0.14s',
  },
  slotTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  noteChip: {
    fontSize: '12px',
    fontFamily: 'monospace',
    color: '#fde047',
  },
  slotMeta: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: '10px',
  },
  engineLabel: {
    fontSize: '11px',
    color: '#4ade80',
    textTransform: 'uppercase',
    fontWeight: 600,
  },
  smallBtn: {
    padding: '6px 12px',
    fontSize: '12px',
    fontWeight: 600,
    borderRadius: '6px',
    border: '1px solid #2b313c',
    backgroundColor: '#171c24',
    color: '#e5e7eb',
    cursor: 'pointer',
  },
  miniBtn: {
    padding: '3px 8px',
    fontSize: '11px',
    borderRadius: '4px',
    border: 'none',
    backgroundColor: '#1f242c',
    color: '#d1d5db',
    cursor: 'pointer',
  },
  editor: {
    backgroundColor: '#12161c',
    border: '1px solid #222730',
    borderRadius: '12px',
    padding: '24px',
    height: 'fit-content',
    boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
  },
  editorHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: '16px',
    borderBottom: '1px solid #1e232b',
  },
  playBtn: {
    padding: '8px 18px',
    fontSize: '13px',
    fontWeight: 700,
    borderRadius: '6px',
    border: 'none',
    background: GRADIENT,
    color: '#0b0d10',
    cursor: 'pointer',
  },
  tabRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px',
    marginTop: '10px',
  },
  tabBtn: {
    padding: '6px 14px',
    fontSize: '12px',
    borderRadius: '6px',
    border: 'none',
    cursor: 'pointer',
    textTransform: 'uppercase',
  },
  infoBox: {
    marginTop: '24px',
    padding: '14px',
    borderRadius: '8px',
    backgroundColor: '#0f1217',
    border: '1px solid #1e232b',
  },
};

export default App;