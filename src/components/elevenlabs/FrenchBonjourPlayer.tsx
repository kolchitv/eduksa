import React, { useEffect, useRef, useState } from 'react';
import { Volume2, Pause, RotateCcw, Download, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';

interface FrenchBonjourPlayerProps {
  compact?: boolean;
}

export const FrenchBonjourPlayer: React.FC<FrenchBonjourPlayerProps> = ({ compact = false }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [voiceName, setVoiceName] = useState<string>('');
  const [cacheState, setCacheState] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  const fetchAndPlay = async () => {
    setErrorMsg(null);

    if (blobUrl && audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.currentTime = 0;
        await audioRef.current.play().catch((err) => {
          console.error('Playback error:', err);
          setErrorMsg('تعذر تشغيل الصوت في المتصفح. حاول الضغط مجدداً.');
        });
      }
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/elevenlabs/french-bonjour');
      if (!res.ok) {
        let message = 'تعذر توليد الصوت الفرنسي لكلمة Bonjour ! من الخادم.';
        try {
          const errData = await res.json();
          if (errData?.messageAr) message = errData.messageAr;
        } catch {
          // ignore non-JSON error
        }
        setErrorMsg(message);
        return;
      }

      const contentType = res.headers.get('content-type') || 'audio/mpeg';
      const rawVoice = res.headers.get('x-elevenlabs-voice-name');
      const cacheHeader = res.headers.get('x-elevenlabs-cache') || '';
      if (rawVoice) {
        try {
          setVoiceName(decodeURIComponent(rawVoice));
        } catch {
          setVoiceName(rawVoice);
        }
      }
      setCacheState(cacheHeader);

      const blob = await res.blob();
      if (blob.size < 100 || !contentType.includes('audio')) {
        setErrorMsg('الملف الصوتي المستلم غير صالح.');
        return;
      }

      const nextUrl = URL.createObjectURL(blob);
      setBlobUrl(nextUrl);

      requestAnimationFrame(() => {
        if (audioRef.current) {
          audioRef.current.src = nextUrl;
          audioRef.current.play().catch((err) => {
            console.error('Autoplay blocked:', err);
          });
        }
      });
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لتشغيل الصوت الفرنسي.');
    } finally {
      setLoading(false);
    }
  };

  const handleReplay = () => {
    if (!audioRef.current || !blobUrl) return;
    audioRef.current.currentTime = 0;
    audioRef.current.play().catch(() => {});
  };

  const handleDownload = () => {
    if (!blobUrl) return;
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = 'bonjour_elevenlabs.mp3';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      dir="rtl"
      className={`rounded-2xl border border-slate-200 bg-white ${
        compact ? 'p-3' : 'p-4'
      } space-y-2.5`}
    >
      <audio
        ref={audioRef}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-xs font-extrabold text-slate-900">
            اختبار الصوت الفرنسي عبر ElevenLabs:{' '}
            <span dir="ltr" className="font-mono text-emerald-800">
              « Bonjour ! »
            </span>
          </p>
          <p className="text-[11px] text-slate-500">
            يُشغَّل من الخادم باستخدام مفتاح ELEVENLABS_API_KEY مع تخزين مؤقت (لا يستهلك رصيداً عند التكرار).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={fetchAndPlay}
            disabled={loading}
            className="h-9 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
            <span>
              {loading
                ? 'جارٍ التحضير...'
                : isPlaying
                  ? 'إيقاف مؤقت'
                  : 'تشغيل « Bonjour ! »'}
            </span>
          </button>

          {blobUrl && (
            <>
              <button
                type="button"
                onClick={handleReplay}
                className="h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="إعادة التشغيل"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إعادة</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                title="تحميل ملف MP3"
              >
                <Download className="w-3.5 h-3.5" />
                <span>MP3</span>
              </button>
            </>
          )}
        </div>
      </div>

      {blobUrl && !errorMsg && (
        <div className="text-[11px] text-emerald-800 flex flex-wrap items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          <span>
            تم توليد الصوت الفرنسي بنجاح{voiceName ? ` بصوت ${voiceName}` : ''}
            {cacheState === 'HIT' ? ' · من الذاكرة المؤقتة (0 نقطة)' : ' · عبر ElevenLabs API'}
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
};
