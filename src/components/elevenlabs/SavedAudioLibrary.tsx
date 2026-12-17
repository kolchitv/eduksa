import React, { useEffect, useState } from 'react';
import {
  Search,
  RefreshCw,
  Trash2,
  Play,
  Download,
  CheckCircle2,
  CircleOff,
  Loader2,
  FileAudio,
  BookOpen,
} from 'lucide-react';
import { ElevenLabsSavedClip } from '../../types/elevenlabs';
import {
  deleteClipFromCloud,
  listSavedClips,
  loadClipBlobUrl,
  updateClipMetadata,
} from '../../utils/elevenlabsCloudStore';
import { downloadMp3FromBase64, formatBytes } from '../../utils/elevenlabsHelpers';
import { ElevenLabsAudioPlayer } from './ElevenLabsAudioPlayer';

interface SavedAudioLibraryProps {
  isFirebaseAdmin: boolean;
  refreshSignal: number;
  onSelectClipForEditor?: (clip: ElevenLabsSavedClip) => void;
}

export const SavedAudioLibrary: React.FC<SavedAudioLibraryProps> = ({
  isFirebaseAdmin,
  refreshSignal,
  onSelectClipForEditor,
}) => {
  const [clips, setClips] = useState<ElevenLabsSavedClip[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'standard' | 'phonics'>('all');

  const [activeClipHash, setActiveClipHash] = useState<string | null>(null);
  const [loadedAudioMap, setLoadedAudioMap] = useState<
    Record<string, { blobUrl: string; audioBase64: string }>
  >({});
  const [loadingClipHash, setLoadingClipHash] = useState<string | null>(null);
  const [busyClipHash, setBusyClipHash] = useState<string | null>(null);

  const fetchClips = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const items = await listSavedClips(isFirebaseAdmin);
      setClips(items);
    } catch (err) {
      console.error('Failed to list saved ElevenLabs clips:', err);
      setErrorMsg('تعذر تحميل مكتبة الصوتيات المحفوظة من السحابة حالياً.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClips();
  }, [isFirebaseAdmin, refreshSignal]);

  const ensureLoadedAudio = async (clipHash: string) => {
    if (loadedAudioMap[clipHash]) return loadedAudioMap[clipHash];
    setLoadingClipHash(clipHash);
    try {
      const loaded = await loadClipBlobUrl(clipHash);
      if (loaded) {
        setLoadedAudioMap((prev) => ({ ...prev, [clipHash]: loaded }));
        return loaded;
      }
    } catch (err) {
      console.error('Failed to load clip audio bytes:', err);
      setErrorMsg('تعذر تحميل ملف الصوت من السحابة.');
    } finally {
      setLoadingClipHash(null);
    }
    return null;
  };

  const handleOpenPlayer = async (clipHash: string) => {
    if (activeClipHash === clipHash) {
      setActiveClipHash(null);
      return;
    }
    const loaded = await ensureLoadedAudio(clipHash);
    if (loaded) {
      setActiveClipHash(clipHash);
    }
  };

  const handleQuickDownload = async (clip: ElevenLabsSavedClip) => {
    const loaded = await ensureLoadedAudio(clip.clipHash);
    if (loaded) {
      downloadMp3FromBase64(loaded.audioBase64, clip.title || clip.text);
    }
  };

  const handleToggleLessonActive = async (clip: ElevenLabsSavedClip) => {
    if (!isFirebaseAdmin) return;
    setBusyClipHash(clip.clipHash);
    try {
      const nextState = !clip.isLessonActive;
      await updateClipMetadata(clip.clipHash, { isLessonActive: nextState });
      setClips((prev) =>
        prev.map((c) =>
          c.clipHash === clip.clipHash ? { ...c, isLessonActive: nextState } : c
        )
      );
    } catch (err) {
      console.error('Failed to update clip lesson status:', err);
      setErrorMsg('تعذر تحديث حالة التشغيل في الدروس. تأكد من تسجيل الدخول بحساب المشرف.');
    } finally {
      setBusyClipHash(null);
    }
  };

  const handleDelete = async (clip: ElevenLabsSavedClip) => {
    if (!isFirebaseAdmin) return;
    setBusyClipHash(clip.clipHash);
    try {
      await deleteClipFromCloud(clip.clipHash);
      setClips((prev) => prev.filter((c) => c.clipHash !== clip.clipHash));
      if (activeClipHash === clip.clipHash) {
        setActiveClipHash(null);
      }
    } catch (err) {
      console.error('Failed to delete clip:', err);
      setErrorMsg('تعذر حذف المقطع من السحابة.');
    } finally {
      setBusyClipHash(null);
    }
  };

  const filteredClips = clips.filter((c) => {
    if (filterMode !== 'all' && c.mode !== filterMode) return false;
    if (!searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase();
    return (
      c.text.toLowerCase().includes(q) ||
      c.title.toLowerCase().includes(q) ||
      c.voiceName.toLowerCase().includes(q) ||
      c.lessonTag.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4" dir="rtl">
      {/* Search and Filter Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ابحث بالنص العربي أو اسم الصوت أو وسم الدرس..."
            className="w-full pr-10 pl-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
          {(['all', 'standard', 'phonics'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setFilterMode(m)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                filterMode === m
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m === 'all' ? 'الكل' : m === 'standard' ? 'نصوص وقصص' : 'صوتيات الحروف'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={fetchClips}
          disabled={loading}
          className="h-10 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
          <p className="text-xs font-semibold">جارٍ تحميل مكتبة الصوتيات السحابية...</p>
        </div>
      ) : filteredClips.length === 0 ? (
        <div className="py-12 px-6 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 space-y-2">
          <FileAudio className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-800">
            لا توجد مقاطع صوتية محفوظة مطابقة حالياً
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            عند توليد أي نص عربي عبر ElevenLabs وحفظه في السحابة، سيظهر هنا لإعادة استخدامه مجاناً في الدروس التفاعلية وتحميله كملف MP3 للفيديوهات التعليمية.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredClips.map((clip) => {
            const isExpanded = activeClipHash === clip.clipHash;
            const loadedAudio = loadedAudioMap[clip.clipHash];
            const isLoadingThis = loadingClipHash === clip.clipHash;
            const isBusy = busyClipHash === clip.clipHash;

            return (
              <div
                key={clip.clipHash}
                className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <p className="text-base font-amiri font-bold text-slate-900 leading-relaxed break-words">
                      {clip.text}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-700">{clip.voiceName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{clip.modelId}</span>
                      <span aria-hidden="true">·</span>
                      <span>{clip.mode === 'phonics' ? 'مقطع صوتي للحروف' : 'سرد قياسي'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatBytes(clip.byteLength)}</span>
                      {clip.lessonTag && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{clip.lessonTag}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenPlayer(clip.clipHash)}
                      disabled={isLoadingThis}
                      className="h-9 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      {isLoadingThis ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>{isExpanded ? 'إخفاء المشغّل' : 'استماع'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQuickDownload(clip)}
                      disabled={isLoadingThis}
                      className="h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      title="تحميل MP3 للفيديوهات والدروس"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>MP3</span>
                    </button>

                    {onSelectClipForEditor && (
                      <button
                        type="button"
                        onClick={() => onSelectClipForEditor(clip)}
                        className="h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        title="فتح النص في المحرر"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>استخدام النص</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Admin lesson-activation & delete controls */}
                {isFirebaseAdmin && (
                  <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleLessonActive(clip)}
                      className={`inline-flex items-center gap-1.5 font-semibold cursor-pointer transition-colors ${
                        clip.isLessonActive
                          ? 'text-emerald-700 hover:text-emerald-900'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {clip.isLessonActive ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <CircleOff className="w-4 h-4" />
                      )}
                      <span>
                        {clip.isLessonActive
                          ? 'مفعّل تلقائياً في الدروس التفاعلية للطلاب (مجاناً)'
                          : 'محفوظ في المكتبة فقط (غير مفعّل في الدروس)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(clip)}
                      className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-800 font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                )}

                {isExpanded && loadedAudio && (
                  <ElevenLabsAudioPlayer
                    blobUrl={loadedAudio.blobUrl}
                    audioBase64={loadedAudio.audioBase64}
                    title={clip.title || clip.text}
                    byteLength={clip.byteLength}
                    compact
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
