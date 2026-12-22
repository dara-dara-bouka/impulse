// src/midi/useMidi.ts
import { useEffect, useRef, useState } from 'react';

export interface MidiMessageEventData {
  note: number;
  velocity: number;
  channel: number;
}

interface UseMidiOptions {
  /** 通常演奏時に Note On を受け取ったときの処理 */
  onNoteOn: (data: MidiMessageEventData) => void;
  /** Learn MIDI 中にノートを受け取ったときの処理（割り当て完了） */
  onLearnNote?: (note: number) => void;
  /** 現在 Learn MIDI モードが有効かどうか */
  isLearning: boolean;
}

export function useMidi({ onNoteOn, onLearnNote, isLearning }: UseMidiOptions) {
  const [isSupported] = useState<boolean>(() => typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator);
  const [isConnected, setIsConnected] = useState(false);
  const [deviceNames, setDeviceNames] = useState<string[]>([]);
  const [lastEvent, setLastEvent] = useState<MidiMessageEventData | null>(null);
  const [error, setError] = useState<string | null>(null);

  // MIDIイベントリスナー内で常に最新のコールバックと状態を参照するための ref
  const onNoteOnRef = useRef(onNoteOn);
  const onLearnNoteRef = useRef(onLearnNote);
  const isLearningRef = useRef(isLearning);

  useEffect(() => {
    onNoteOnRef.current = onNoteOn;
  }, [onNoteOn]);

  useEffect(() => {
    onLearnNoteRef.current = onLearnNote;
  }, [onLearnNote]);

  useEffect(() => {
    isLearningRef.current = isLearning;
  }, [isLearning]);

  useEffect(() => {
    if (!isSupported) {
      setError('このブラウザは Web MIDI API に対応していません（Chrome / Edge 推奨）。');
      return;
    }

    let midiAccess: MIDIAccess | null = null;

    const handleMidiMessage = (event: MIDIMessageEvent) => {
      const data = event.data;
      if (!data || data.length < 3) return;

      const status = data[0];
      const command = status & 0xf0;
      const channel = (status & 0x0f) + 1; // 1〜16
      const note = data[1];
      const velocity = data[2];

      // Note On (0x90) かつ velocity > 0 を検出（velocity === 0 は Note Off 扱い）
      if (command === 0x90 && velocity > 0) {
        const msg: MidiMessageEventData = { note, velocity, channel };
        setLastEvent(msg);

        if (isLearningRef.current && onLearnNoteRef.current) {
          // Learnモード中ならノート割り当てを実行
          onLearnNoteRef.current(note);
        } else {
          // 通常演奏モードなら音を鳴らす
          onNoteOnRef.current(msg);
        }
      }
    };

    const bindInputs = (access: MIDIAccess) => {
      const names: string[] = [];
      access.inputs.forEach((input) => {
        names.push(input.name || 'Unknown MIDI Device');
        input.onmidimessage = handleMidiMessage;
      });
      setDeviceNames(names);
      setIsConnected(names.length > 0);
    };

    navigator
      .requestMIDIAccess()
      .then((access) => {
        midiAccess = access;
        setError(null);
        bindInputs(access);

        // ケーブルの抜き差しをリアルタイムで検知
        access.onstatechange = () => {
          bindInputs(access);
        };
      })
      .catch((err) => {
        setError(`MIDIアクセスが拒否されたか、エラーが発生しました: ${String(err)}`);
      });

    return () => {
      if (midiAccess) {
        midiAccess.inputs.forEach((input) => {
          input.onmidimessage = null;
        });
        midiAccess.onstatechange = null;
      }
    };
  }, [isSupported]);

  return {
    isSupported,
    isConnected,
    deviceNames,
    lastEvent,
    error,
  };
}