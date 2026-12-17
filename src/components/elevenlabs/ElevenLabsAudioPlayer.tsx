import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Download, Volume2 } from 'lucide-react';
import { downloadMp3FromBase64, formatBytes } from '../../utils/elevenlabsHelpers';

interface ElevenLabsAudioPlayerProps {
  blobUrl: string;
  audioBase64?: string;
  title: string;
  byteLength?: number;
  compact?: boolean;
  onDownloadFallback?: () => void;
}

export const ElevenLabsAudioPlayer: React.FC<ElevenLabsAudioPlayerProps> = ({
  blobUrl,
  audioBase64,
  title,
  byteLength,
  compact = false,
  onDownloadFallback,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.playbackRate = playbackRate;
    }
  }, [blobUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
    } else {
      try {
        await audio.play();
      } catch (err) {
        console.error('Audio playback failed:', err);
      }
    }
  };

  const handleReplay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    try {
      await audio.play();
    } catch (err) {
      console.error('Audio replay failed:', err);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (audioRef.current && Number.isFinite(val)) {
      audioRef.current.currentTime = val;
      setCurrentTime(val);
    }
  };

  const handleDownload = () => {
    if (audioBase64) {
      downloadMp3FromBase64(audioBase64, title);
    } else if (onDownloadFallback) {
      onDownloadFallback();
    } else if (blobUrl) {
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${title.slice(0, 40) || 'lughati_audio'}.mp3`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  const formatTime = (sec: number): string => {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const mins = Math.floor(sec / 60);
    const secs = Math.floor(sec % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const cycleSpeed = () => {
    const next = playbackRate === 1 ? 0.85 : playbackRate === 0.85 ? 1.15 : 1;
    setPlaybackRate(next);
  };

  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-slate-50 ${
        compact ? 'p-3' : 'p-4'
      } space-y-2.5`}
      dir="rtl"
    >
      <audio
        ref={audioRef}
        src={blobUrl}
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل الصوت'}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}</span>
          </button>

          <button
            type="button"
            onClick={handleReplay}
            className="h-10 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="إعادة التشغيل من البداية"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة</span>
          </button>

          <button
            type="button"
            onClick={cycleSpeed}
            className="h-10 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-mono text-xs font-bold tabular-nums transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="تغيير سرعة التشغيل"
          >
            {playbackRate}x
          </button>
        </div>

        <div className="flex items-center gap-2">
          {typeof byteLength === 'number' && byteLength > 0 && (
            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
              {formatBytes(byteLength)}
            </span>
          )}
          <button
            type="button"
            onClick={handleDownload}
            className="h-10 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="تحميل ملف MP3 للاستخدام في الفيديوهات والدروس"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل MP3</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3" dir="ltr">
        <span className="text-[11px] font-mono tabular-nums text-slate-500 w-9 text-left">
          {formatTime(currentTime)}
        </span>
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.05}
          value={Math.min(currentTime, duration || 1)}
          onChange={handleSeek}
          aria-label="تقديم أو تأخير الصوت"
          className="flex-1 accent-emerald-700 cursor-pointer h-1.5"
        />
        <span className="text-[11px] font-mono tabular-nums text-slate-500 w-9 text-right">
          {formatTime(duration)}
        </span>
        <Volume2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </div>
    </div>
  );
};
