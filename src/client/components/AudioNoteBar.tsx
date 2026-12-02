import React, { useRef, useState } from 'react';
import { Mic, Pause, Play, Square, Trash2 } from 'lucide-react';
import { CrossPlatformRecorder, type AudioRecordingResult } from '../lib/mediaUtils.js';

interface AudioRecorderButtonProps {
  onRecorded: (res: AudioRecordingResult) => void;
  onError: (msg: string) => void;
}

export const AudioRecorderButton: React.FC<AudioRecorderButtonProps> = ({ onRecorded, onError }) => {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const recorderRef = useRef<CrossPlatformRecorder | null>(null);
  const timerRef = useRef<number | null>(null);

  const start = async () => {
    try {
      const rec = new CrossPlatformRecorder();
      await rec.start();
      recorderRef.current = rec;
      setRecording(true);
      setElapsed(0);
      timerRef.current = window.setInterval(() => {
        setElapsed((s) => s + 1);
      }, 1000);
    } catch {
      onError('未能打开麦克风，请在手机或浏览器设置中允许录音权限');
    }
  };

  const stop = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setRecording(false);
    if (!recorderRef.current) return;
    try {
      const result = await recorderRef.current.stop();
      onRecorded(result);
    } catch {
      onError('语音保存失败，请重试');
    }
  };

  if (recording) {
    return (
      <button
        type="button"
        onClick={stop}
        className="btn-primary"
        style={{ background: '#C84B31', padding: '7px 13px', fontSize: 13 }}
      >
        <Square size={14} fill="currentColor" />
        点击完成 ({elapsed}s)
      </button>
    );
  }

  return (
    <button type="button" onClick={start} className="btn-soft" style={{ fontSize: 13 }}>
      <Mic size={15} />
      录语音小纸条
    </button>
  );
};

interface AudioPlayerPillProps {
  src: string;
  durationSec?: number | null;
  label?: string;
  onRemove?: () => void;
}

export const AudioPlayerPill: React.FC<AudioPlayerPillProps> = ({ src, durationSec, label, onRemove }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  const toggle = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.play().catch(() => {});
      setPlaying(true);
    }
  };

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 10,
        background: '#FAF1E4',
        border: '1px solid rgba(224, 122, 95, 0.25)',
        borderRadius: 999,
        padding: '6px 12px',
        maxWidth: '100%'
      }}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onEnded={() => setPlaying(false)}
        onPause={() => setPlaying(false)}
      />
      <button
        type="button"
        onClick={toggle}
        style={{
          width: 28,
          height: 28,
          borderRadius: '50%',
          background: 'var(--accent-peach)',
          color: '#fff',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0
        }}
      >
        {playing ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
      </button>
      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-primary)' }}>
        {label || '语音小纸条'}
        {durationSec ? ` · ${Math.round(durationSec)}"` : ''}
      </div>
      {onRemove && (
        <button type="button" onClick={onRemove} style={{ color: 'var(--ink-muted)', padding: 2 }}>
          <Trash2 size={14} />
        </button>
      )}
    </div>
  );
};
