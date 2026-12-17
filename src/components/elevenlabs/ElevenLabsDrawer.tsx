import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  AudioLines,
  Lock,
  Unlock,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Play,
  Square,
  Sliders,
  Sparkles,
  Cloud,
  CloudUpload,
  Download,
  LogOut,
  Volume2,
  SplitSquareHorizontal,
} from 'lucide-react';
import { useElevenLabs } from '../../context/ElevenLabsContext';
import {
  ElevenLabsApiError,
  ElevenLabsModelId,
  ElevenLabsSavedClip,
  ElevenLabsVoiceSettings,
  GeneratedAudioSegment,
  GenerationMode,
  NarrationPresetId,
  SpeechLanguageCode,
} from '../../types/elevenlabs';
import {
  ARABIC_DIACRITIC_SHORTCUTS,
  ARABIC_ELEVENLABS_MODELS,
  ARABIC_PRONUNCIATION_SAMPLES,
  CHILD_NARRATION_PRESETS,
  base64ToMp3BlobUrl,
  computeClipHash,
  detectPhonicsCandidates,
  downloadMp3FromBase64,
  estimateElevenLabsCredits,
} from '../../utils/elevenlabsHelpers';
import {
  findSavedClipByHash,
  loadClipBlobUrl,
  saveClipToCloud,
} from '../../utils/elevenlabsCloudStore';
import { ADMIN_EMAIL } from '../../firebase';
import { ElevenLabsAudioPlayer } from './ElevenLabsAudioPlayer';
import { SavedAudioLibrary } from './SavedAudioLibrary';
import { FrenchBonjourPlayer } from './FrenchBonjourPlayer';

type StudioTab = 'generate' | 'phonics_lab' | 'library';

export const ElevenLabsDrawer: React.FC = () => {
  const {
    isOpen,
    request,
    closeStudio,
    status,
    statusLoading,
    refreshStatus,
    claimAdminPasscode,
    loginWithPasscode,
    logoutAdmin,
    voices,
    voicesLoading,
    voicesError,
    loadVoices,
    subscription,
    subscriptionLoading,
    subscriptionError,
    loadSubscription,
    authorizedFetch,
    firebaseUser,
    isFirebaseAdmin,
    signInFirebaseAdmin,
    signOutFirebaseAdmin,
  } = useElevenLabs();

  const [activeTab, setActiveTab] = useState<StudioTab>('generate');

  // Admin Passcode Form
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<ElevenLabsApiError | null>(null);

  // Text & Diacritics Editor
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [lessonTag, setLessonTag] = useState('gemini-output');
  const [mode, setMode] = useState<GenerationMode>('standard');
  const [activateInLessons, setActivateInLessons] = useState(true);

  // Voice, Model & Child Narration Settings
  const [voiceFilter, setVoiceFilter] = useState<'all' | 'custom' | 'arabic' | 'french'>('all');
  const [languageCode, setLanguageCode] = useState<SpeechLanguageCode>('auto');
  const [selectedVoiceId, setSelectedVoiceId] = useState('');
  const [selectedModelId, setSelectedModelId] = useState<ElevenLabsModelId>('eleven_multilingual_v2');
  const [selectedPresetId, setSelectedPresetId] = useState<NarrationPresetId>('child_storyteller');
  const [voiceSettings, setVoiceSettings] = useState<ElevenLabsVoiceSettings>(
    CHILD_NARRATION_PRESETS[0].settings
  );
  const [showAdvancedSliders, setShowAdvancedSliders] = useState(false);

  // Voice preview playback (uses ElevenLabs free preview_url — 0 credits)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);

  // Cache Check + Paid Confirmation + Generation State
  const [checkingCache, setCheckingCache] = useState(false);
  const [exactCachedClip, setExactCachedClip] = useState<ElevenLabsSavedClip | null>(null);
  const [showPaidConfirm, setShowPaidConfirm] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<ElevenLabsApiError | null>(null);
  const [generatedSegments, setGeneratedSegments] = useState<GeneratedAudioSegment[]>([]);
  const [savingToCloud, setSavingToCloud] = useState(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [libraryRefreshSignal, setLibraryRefreshSignal] = useState(0);

  // Sequential phonics playback state
  const [playingSequenceIndex, setPlayingSequenceIndex] = useState<number | null>(null);
  const sequenceStopRef = useRef(false);

  // Sync incoming studio request
  useEffect(() => {
    if (!isOpen || !request) return;
    const incomingText = request.text || '';
    setText(incomingText);
    setTitle(request.title || incomingText.slice(0, 60));
    setLessonTag(request.lessonTag || 'gemini-output');
    setActiveTab(request.initialTab || 'generate');
    const shouldBePhonics =
      typeof request.autoPhonics === 'boolean'
        ? request.autoPhonics
        : detectPhonicsCandidates(incomingText);
    setMode(shouldBePhonics ? 'phonics' : 'standard');
    if (shouldBePhonics) {
      const phonicsPreset = CHILD_NARRATION_PRESETS.find((p) => p.id === 'phonics_teacher');
      if (phonicsPreset) {
        setSelectedPresetId('phonics_teacher');
        setVoiceSettings(phonicsPreset.settings);
      }
    }
    setGeneratedSegments([]);
    setShowPaidConfirm(false);
    setGenerationError(null);
    setCloudNotice(null);
  }, [isOpen, request]);

  // Select default voice once account voices load
  useEffect(() => {
    if (voices.length > 0 && !voices.some((v) => v.voiceId === selectedVoiceId)) {
      setSelectedVoiceId(voices[0].voiceId);
    }
  }, [voices, selectedVoiceId]);

  // Stop preview audio on close
  useEffect(() => {
    if (!isOpen && previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPreviewingVoiceId(null);
    }
  }, [isOpen]);

  const estimate = useMemo(
    () => estimateElevenLabsCredits(text, selectedModelId, mode),
    [text, selectedModelId, mode]
  );

  const selectedVoice = useMemo(
    () => voices.find((v) => v.voiceId === selectedVoiceId) || null,
    [voices, selectedVoiceId]
  );

  const filteredVoices = useMemo(() => {
    return voices.filter((v) => {
      if (voiceFilter === 'custom') return v.isCustom;
      if (voiceFilter === 'arabic') return v.isArabicFriendly || v.isCustom;
      if (voiceFilter === 'french') return Boolean(v.isFrenchFriendly) || v.isCustom;
      return true;
    });
  }, [voices, voiceFilter]);

  // Check Firestore cloud cache whenever text, voice, model, settings, or mode change (standard mode)
  useEffect(() => {
    let cancelled = false;

    const checkExactCache = async () => {
      setShowPaidConfirm(false);
      if (!isOpen || !text.trim() || !selectedVoiceId) {
        setExactCachedClip(null);
        return;
      }

      if (mode === 'standard') {
        setCheckingCache(true);
        try {
          const hash = await computeClipHash({
            text,
            voiceId: selectedVoiceId,
            modelId: selectedModelId,
            settings: voiceSettings,
            mode: 'standard',
          });
          const saved = await findSavedClipByHash(hash);
          if (!cancelled) {
            setExactCachedClip(saved);
          }
        } catch {
          if (!cancelled) setExactCachedClip(null);
        } finally {
          if (!cancelled) setCheckingCache(false);
        }
      } else {
        setExactCachedClip(null);
      }
    };

    const timer = setTimeout(checkExactCache, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, text, selectedVoiceId, selectedModelId, voiceSettings, mode]);

  if (!isOpen) return null;

  const insertDiacritic = (char: string) => {
    const el = textareaRef.current;
    if (!el) {
      setText((prev) => prev + char);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = text.slice(0, start) + char + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + char.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const applyPreset = (presetId: NarrationPresetId) => {
    setSelectedPresetId(presetId);
    const found = CHILD_NARRATION_PRESETS.find((p) => p.id === presetId);
    if (found) {
      setVoiceSettings(found.settings);
    }
  };

  const handleToggleVoicePreview = (voiceId: string, previewUrl: string) => {
    if (!previewUrl) return;
    if (previewingVoiceId === voiceId && previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPreviewingVoiceId(null);
      return;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    const audio = new Audio(previewUrl);
    previewAudioRef.current = audio;
    setPreviewingVoiceId(voiceId);
    audio.onended = () => setPreviewingVoiceId(null);
    audio.onerror = () => setPreviewingVoiceId(null);
    audio.play().catch(() => setPreviewingVoiceId(null));
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (status.authMode === 'claim_required') {
      if (passcodeInput.trim().length < 8) {
        setAuthError({
          code: 'WEAK_PASSCODE',
          messageAr: 'يرجى اختيار رمز مشرف قوي لا يقل عن 8 أحرف.',
          messageEn: 'Please choose an admin passcode with at least 8 characters.',
        });
        return;
      }
      if (passcodeInput !== confirmPasscodeInput) {
        setAuthError({
          code: 'MISMATCH',
          messageAr: 'تأكيد رمز المشرف غير متطابق.',
          messageEn: 'Passcode confirmation does not match.',
        });
        return;
      }
      setAuthSubmitting(true);
      const res = await claimAdminPasscode(passcodeInput.trim());
      setAuthSubmitting(false);
      if (!res.ok && res.error) {
        setAuthError(res.error);
      } else {
        setPasscodeInput('');
        setConfirmPasscodeInput('');
      }
      return;
    }

    setAuthSubmitting(true);
    const res = await loginWithPasscode(passcodeInput.trim());
    setAuthSubmitting(false);
    if (!res.ok && res.error) {
      setAuthError(res.error);
    } else {
      setPasscodeInput('');
    }
  };

  const handleLoadExactCachedClip = async () => {
    if (!exactCachedClip) return;
    setGenerating(true);
    setGenerationError(null);
    setCloudNotice(null);
    try {
      const loaded = await loadClipBlobUrl(exactCachedClip.clipHash);
      if (!loaded) {
        setGenerationError({
          code: 'CACHE_LOAD_FAILED',
          messageAr: 'تعذر استرجاع الملف المحفوظ من السحابة. يمكنك إعادة التوليد.',
          messageEn: 'Could not load cached MP3 chunks from Firestore.',
        });
        return;
      }
      setGeneratedSegments([
        {
          index: 0,
          text: exactCachedClip.text,
          clipHash: exactCachedClip.clipHash,
          audioBase64: loaded.audioBase64,
          blobUrl: loaded.blobUrl,
          byteLength: exactCachedClip.byteLength,
          charCount: exactCachedClip.charCount,
          estimatedCredits: 0,
          reusedFromCache: true,
          savedToCloud: true,
        },
      ]);
      setCloudNotice('تم تحميل التسجيل المحفوظ مسبقاً من السحابة بنجاح دون استهلاك أي نقطة من رصيد ElevenLabs.');
    } finally {
      setGenerating(false);
    }
  };

  const handleConfirmAndGenerate = async () => {
    if (!selectedVoice || estimate.segments.length === 0) return;

    setGenerating(true);
    setGenerationError(null);
    setCloudNotice(null);
    setShowPaidConfirm(false);

    const results: GeneratedAudioSegment[] = [];
    let paidGeneratedCount = 0;
    let reusedCount = 0;
    let savedToCloudCount = 0;

    try {
      const parentGroupId =
        mode === 'phonics' && estimate.segments.length > 1
          ? await computeClipHash({
              text,
              voiceId: selectedVoice.voiceId,
              modelId: selectedModelId,
              settings: voiceSettings,
              mode: 'phonics',
            })
          : '';

      for (let i = 0; i < estimate.segments.length; i++) {
        const segText = estimate.segments[i];
        setGenerationProgress(
          estimate.segments.length > 1
            ? `جارٍ معالجة المقطع ${i + 1} من ${estimate.segments.length}: "${segText}"`
            : 'جارٍ توليد الصوت العربي عبر ElevenLabs...'
        );

        const segHash = await computeClipHash({
          text: segText,
          voiceId: selectedVoice.voiceId,
          modelId: selectedModelId,
          settings: voiceSettings,
          mode,
        });

        // 1. Check Firebase Cloud Library first to avoid duplicate credit spend
        const existingClip = await findSavedClipByHash(segHash);
        if (existingClip) {
          const loaded = await loadClipBlobUrl(existingClip.clipHash);
          if (loaded) {
            reusedCount++;
            results.push({
              index: i,
              text: segText,
              clipHash: existingClip.clipHash,
              audioBase64: loaded.audioBase64,
              blobUrl: loaded.blobUrl,
              byteLength: existingClip.byteLength,
              charCount: existingClip.charCount,
              estimatedCredits: 0,
              reusedFromCache: true,
              savedToCloud: true,
            });
            continue;
          }
        }

        // 2. Paid server-side ElevenLabs generation (explicitly confirmed by user)
        const res = await authorizedFetch('/api/elevenlabs/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: segText,
            voiceId: selectedVoice.voiceId,
            modelId: selectedModelId,
            mode,
            languageCode,
            voiceSettings,
            confirmedPaid: true,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          setGenerationError({
            code: data.code || 'GENERATION_FAILED',
            messageAr: data.messageAr || 'تعذر توليد الصوت من ElevenLabs.',
            messageEn: data.messageEn || 'ElevenLabs audio generation failed.',
          });
          if (res.status === 401 && data.code === 'UNAUTHORIZED') {
            await refreshStatus();
          }
          break;
        }

        if (data.fromServerCache) {
          reusedCount++;
        } else {
          paidGeneratedCount++;
        }

        const blobUrl = base64ToMp3BlobUrl(data.audioBase64, data.mimeType || 'audio/mpeg');
        let savedToCloud = false;

        // 3. Auto-save to Firebase Cloud Library if admin is signed into Firebase
        if (isFirebaseAdmin) {
          try {
            await saveClipToCloud({
              clipHash: data.clipHash || segHash,
              text: segText,
              title:
                estimate.segments.length > 1
                  ? `${title || 'مقطع صوتي'} (${i + 1}: ${segText})`
                  : title || segText.slice(0, 60),
              voiceId: selectedVoice.voiceId,
              voiceName: selectedVoice.name,
              modelId: selectedModelId,
              presetId: selectedPresetId,
              mode,
              settings: voiceSettings,
              charCount: data.charCount,
              estimatedCredits: data.estimatedCredits,
              byteLength: data.byteLength,
              mimeType: data.mimeType || 'audio/mpeg',
              lessonTag,
              isLessonActive: activateInLessons,
              segmentIndex: estimate.segments.length > 1 ? i : -1,
              parentGroupId,
              audioBase64: data.audioBase64,
            });
            savedToCloud = true;
            savedToCloudCount++;
          } catch (cloudErr) {
            console.error('Auto-save to Firebase failed:', cloudErr);
          }
        }

        results.push({
          index: i,
          text: segText,
          clipHash: data.clipHash || segHash,
          audioBase64: data.audioBase64,
          blobUrl,
          byteLength: data.byteLength,
          charCount: data.charCount,
          estimatedCredits: data.fromServerCache ? 0 : data.estimatedCredits,
          reusedFromCache: Boolean(data.fromServerCache),
          savedToCloud,
        });
      }

      if (results.length > 0) {
        setGeneratedSegments(results);
        if (savedToCloudCount > 0) {
          setLibraryRefreshSignal((n) => n + 1);
          setCloudNotice(
            `تم حفظ ${savedToCloudCount} مقطع في السحابة بنجاح${
              activateInLessons ? ' وتفعيله للتشغيل التلقائي في الدروس التفاعلية.' : '.'
            }${reusedCount > 0 ? ` (تمت إعادة استخدام ${reusedCount} من الذاكرة بدون تكلفة).` : ''}`
          );
        } else if (!isFirebaseAdmin) {
          setCloudNotice(
            'تم توليد الصوت وجاهز للتشغيل وتحميل MP3. لحفظه تلقائياً في السحابة وإعادة استخدامه في الدروس، سجّل الدخول بحساب Google المشرف أدناه.'
          );
        }
      }

      if (paidGeneratedCount > 0) {
        loadSubscription();
      }
    } finally {
      setGenerating(false);
      setGenerationProgress(null);
    }
  };

  const handleManualSaveUnsavedToCloud = async () => {
    if (!isFirebaseAdmin || !selectedVoice) return;
    const unsaved = generatedSegments.filter((s) => !s.savedToCloud);
    if (unsaved.length === 0) return;

    setSavingToCloud(true);
    setGenerationError(null);
    try {
      const parentGroupId =
        mode === 'phonics' && generatedSegments.length > 1
          ? await computeClipHash({
              text,
              voiceId: selectedVoice.voiceId,
              modelId: selectedModelId,
              settings: voiceSettings,
              mode: 'phonics',
            })
          : '';

      for (const seg of unsaved) {
        await saveClipToCloud({
          clipHash: seg.clipHash,
          text: seg.text,
          title:
            generatedSegments.length > 1
              ? `${title || 'مقطع صوتي'} (${seg.index + 1}: ${seg.text})`
              : title || seg.text.slice(0, 60),
          voiceId: selectedVoice.voiceId,
          voiceName: selectedVoice.name,
          modelId: selectedModelId,
          presetId: selectedPresetId,
          mode,
          settings: voiceSettings,
          charCount: seg.charCount,
          estimatedCredits: seg.estimatedCredits,
          byteLength: seg.byteLength,
          lessonTag,
          isLessonActive: activateInLessons,
          segmentIndex: generatedSegments.length > 1 ? seg.index : -1,
          parentGroupId,
          audioBase64: seg.audioBase64,
        });
      }

      setGeneratedSegments((prev) => prev.map((s) => ({ ...s, savedToCloud: true })));
      setLibraryRefreshSignal((n) => n + 1);
      setCloudNotice('تم حفظ جميع المقاطع في قاعدة بيانات Firebase السحابية بنجاح.');
    } catch (err) {
      console.error('Manual cloud save failed:', err);
      setGenerationError({
        code: 'CLOUD_SAVE_FAILED',
        messageAr: 'تعذر حفظ المقاطع في السحابة. تأكد من تسجيل الدخول بحساب المشرف المعتمد.',
        messageEn: 'Failed to save clips to Firebase Firestore.',
      });
    } finally {
      setSavingToCloud(false);
    }
  };

  const handlePlayAllSegmentsSequentially = async () => {
    if (playingSequenceIndex !== null) {
      sequenceStopRef.current = true;
      setPlayingSequenceIndex(null);
      return;
    }

    sequenceStopRef.current = false;
    for (let i = 0; i < generatedSegments.length; i++) {
      if (sequenceStopRef.current) break;
      setPlayingSequenceIndex(i);
      await new Promise<void>((resolve) => {
        const audio = new Audio(generatedSegments[i].blobUrl);
        audio.onended = () => setTimeout(resolve, 320);
        audio.onerror = () => resolve();
        audio.play().catch(() => resolve());
      });
    }
    setPlayingSequenceIndex(null);
  };

  const insufficientCredits =
    subscription !== null &&
    !exactCachedClip &&
    estimate.estimatedCredits > subscription.remainingCharacters;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-end"
      onClick={closeStudio}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl h-full bg-white shadow-2xl border-r border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Drawer Header */}
        <div className="px-5 sm:px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
              <AudioLines className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold font-alexandria truncate">
                استوديو الصوت العربي — ElevenLabs
              </h2>
              <p className="text-xs text-slate-300 truncate">
                مراجعة التشكيل · اختيار الأصوات · حفظ سحابي وإعادة استخدام بدون استهلاك رصيد
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeStudio}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="إغلاق الاستوديو"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('generate')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'generate'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              التحرير والتوليد
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('phonics_lab')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'phonics_lab'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              مختبر نطق الحروف والتشكيل
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'library'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              المكتبة السحابية (MP3)
            </button>
          </div>

          {/* Admin Session Status */}
          <div className="flex items-center gap-2 text-xs">
            {status.isAuthenticated ? (
              <>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                  <Unlock className="w-3.5 h-3.5" />
                  <span>جلسة المشرف نشطة</span>
                </span>
                <button
                  type="button"
                  onClick={logoutAdmin}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-700 font-semibold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>قفل</span>
                </button>
              </>
            ) : (
              <span className="inline-flex items-center gap-1 text-slate-600 font-semibold">
                <Lock className="w-3.5 h-3.5" />
                <span>التوليد محمي للمشرف فقط</span>
              </span>
            )}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Quick French "Bonjour !" Server-Side Verification Player */}
          <FrenchBonjourPlayer compact />

          {/* TAB 1: GENERATE & EDIT */}
          {activeTab === 'generate' && (
            <>
              {/* Step 1: Server-side Admin Passcode Gate */}
              {!status.isAuthenticated ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:p-6 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-base font-extrabold text-slate-900">
                        {status.authMode === 'claim_required'
                          ? 'إعداد رمز المشرف لأول مرة'
                          : 'تسجيل دخول المشرف لحماية رصيد ElevenLabs'}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {status.authMode === 'claim_required'
                          ? 'لم يُعيَّن متغير ELEVENLABS_ADMIN_PASSCODE على الخادم بعد. يمكنك الآن تعيين رمز مشرف مؤقت (8 أحرف على الأقل) لحماية التوليد من الزوار، أو إضافته كمتغير بيئة دائم على الخادم.'
                          : 'أدخل رمز المشرف لفتح قائمة أصوات حسابك وتوليد ملفات صوتية جديدة. يمكن للزوار الاستماع للمقاطع المحفوظة في تبويب "المكتبة السحابية" دون استهلاك أي رصيد.'}
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleAuthSubmit} className="space-y-3">
                    <input
                      type="password"
                      value={passcodeInput}
                      onChange={(e) => setPasscodeInput(e.target.value)}
                      placeholder={
                        status.authMode === 'claim_required'
                          ? 'اختر رمز مشرف قوي (8 أحرف فأكثر)...'
                          : 'أدخل رمز المشرف...'
                      }
                      autoComplete="current-password"
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />

                    {status.authMode === 'claim_required' && (
                      <input
                        type="password"
                        value={confirmPasscodeInput}
                        onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                        placeholder="أعد كتابة رمز المشرف للتأكيد..."
                        autoComplete="new-password"
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    )}

                    {authError && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <p>{authError.messageAr}</p>
                          <p className="text-[11px] text-rose-700/80 mt-0.5" dir="ltr">
                            {authError.messageEn}
                          </p>
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={authSubmitting || statusLoading || !passcodeInput.trim()}
                      className="h-10 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      {authSubmitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Unlock className="w-4 h-4" />
                      )}
                      <span>
                        {status.authMode === 'claim_required'
                          ? 'حفظ رمز المشرف وفتح الاستوديو'
                          : 'فتح استوديو ElevenLabs'}
                      </span>
                    </button>
                  </form>
                </div>
              ) : (
                <>
                  {/* Missing Server API Key Guidance (Zero browser key input!) */}
                  {!status.configured && (
                    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 space-y-2">
                      <div className="flex items-center gap-2 font-extrabold text-sm">
                        <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>مفتاح ELEVENLABS_API_KEY غير مضاف في الخادم بعد</span>
                      </div>
                      <p className="text-xs leading-relaxed text-amber-900">
                        لأمان حسابك، لا يُدخل المفتاح داخل المتصفح أبداً. أضف المتغير السري{' '}
                        <code className="font-mono font-bold bg-amber-100 px-1.5 py-0.5 rounded">
                          ELEVENLABS_API_KEY
                        </code>{' '}
                        في إعدادات الأسرار (Secrets / Environment Variables) على الخادم ثم أعد التحقق.
                      </p>
                      <button
                        type="button"
                        onClick={refreshStatus}
                        className="h-9 px-3.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>إعادة التحقق من إعداد الخادم</span>
                      </button>
                    </div>
                  )}

                  {/* Firebase Cloud Save Connection Bar */}
                  <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs">
                      <Cloud className="w-4 h-4 text-emerald-700 shrink-0" />
                      <div>
                        <p className="font-bold text-slate-900">
                          {isFirebaseAdmin
                            ? `الحفظ السحابي مفعّل (${firebaseUser?.email})`
                            : 'ربط حساب المشرف للحفظ التلقائي في السحابة'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {isFirebaseAdmin
                            ? 'يُحفظ كل صوت مولّد تلقائياً في Firebase لإعادة استخدامه في الدروس بدون استهلاك رصيد.'
                            : `سجّل الدخول بحساب Google المعتمد (${ADMIN_EMAIL}) لحفظ المقاطع في قاعدة البيانات السحابية.`}
                        </p>
                      </div>
                    </div>

                    {isFirebaseAdmin ? (
                      <button
                        type="button"
                        onClick={signOutFirebaseAdmin}
                        className="h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
                      >
                        فصل حساب Google
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => signInFirebaseAdmin().catch(console.error)}
                        className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
                      >
                        تسجيل دخول المشرف (Google)
                      </button>
                    )}
                  </div>

                  {/* Arabic Text & Diacritics Editor */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-sm font-extrabold text-slate-900">
                        مراجعة وتعديل النص العربي والتشكيل قبل التوليد
                      </label>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        {text.trim().length} / 5000 حرف
                      </span>
                    </div>

                    {/* Diacritics Quick-Insert Toolbar */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-500 ml-1">
                        إدراج حركة:
                      </span>
                      {ARABIC_DIACRITIC_SHORTCUTS.map((d) => (
                        <button
                          key={d.label}
                          type="button"
                          onClick={() => insertDiacritic(d.char)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-xs font-bold text-slate-800 flex items-center gap-1 cursor-pointer"
                          title={`إدراج ${d.label}`}
                        >
                          <span className="font-amiri text-base text-emerald-800">{d.example}</span>
                          <span className="text-[10px] text-slate-500">{d.label}</span>
                        </button>
                      ))}
                    </div>

                    <textarea
                      ref={textareaRef}
                      rows={4}
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="اكتب أو عدّل النص العربي مع الحركات التامة هنا..."
                      className="w-full p-4 rounded-2xl border border-slate-300 bg-white font-amiri text-xl leading-loose text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />

                    {/* Title & Lesson Tag */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          عنوان المقطع (لاسم ملف MP3 والمكتبة)
                        </label>
                        <input
                          type="text"
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="مثال: فقرة الصديقان 1"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          وسم الدرس / المصدر
                        </label>
                        <input
                          type="text"
                          value={lessonTag}
                          onChange={(e) => setLessonTag(e.target.value)}
                          placeholder="مثال: grade2-unit1-alsadiqan"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Phonics Segmentation Mode */}
                  <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <SplitSquareHorizontal className="w-4 h-4 text-emerald-700" />
                        <div>
                          <p className="text-xs font-extrabold text-slate-900">
                            وضع تجزئة الصوتيات والحروف (مثال: بَ، بِ، بُ)
                          </p>
                          <p className="text-[11px] text-slate-500">
                            يفصل الأصوات القصيرة إلى مقاطع مستقلة لتحسين دقة النطق والتمييز بين الحركات.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setMode('standard')}
                          className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                            mode === 'standard' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                          }`}
                        >
                          نص متصل
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMode('phonics');
                            applyPreset('phonics_teacher');
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                            mode === 'phonics' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                          }`}
                        >
                          مقاطع منفصلة
                        </button>
                      </div>
                    </div>

                    {mode === 'phonics' && estimate.segments.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 space-y-1.5">
                        <p className="text-[11px] font-bold text-slate-600">
                          المقاطع التي سيُولَّد كل منها بصوت مستقل ({estimate.segments.length}):
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {estimate.segments.map((seg, idx) => (
                            <span
                              key={`${seg}-${idx}`}
                              className="px-3 py-1 rounded-lg bg-white border border-slate-300 font-amiri font-bold text-base text-emerald-900"
                            >
                              {idx + 1}. {seg}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Voice Selection (Account & Authorized Custom Voices) */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-sm font-extrabold text-slate-900">
                        اختيار الصوت من حسابك في ElevenLabs
                      </label>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                          {(['all', 'custom', 'arabic', 'french'] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => setVoiceFilter(f)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                                voiceFilter === f
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600'
                              }`}
                            >
                              {f === 'all'
                                ? `الكل (${voices.length})`
                                : f === 'custom'
                                  ? `مخصصة (${voices.filter((v) => v.isCustom).length})`
                                  : f === 'arabic'
                                    ? 'عربي'
                                    : 'فرنسي'}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => loadVoices(true)}
                          disabled={voicesLoading || !status.configured}
                          className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                          title="تحديث الأصوات من ElevenLabs"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${voicesLoading ? 'animate-spin' : ''}`} />
                          <span>تحديث</span>
                        </button>
                      </div>
                    </div>

                    {voicesError && (
                      <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-1">
                        <p className="font-bold">{voicesError.messageAr}</p>
                        <p className="text-[11px] text-rose-700" dir="ltr">
                          [{voicesError.code}] {voicesError.messageEn}
                        </p>
                      </div>
                    )}

                    {voicesLoading ? (
                      <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2 text-xs text-slate-600">
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                        <span>جارٍ جلب الأصوات المتاحة في حساب ElevenLabs...</span>
                      </div>
                    ) : filteredVoices.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pl-1">
                        {filteredVoices.map((voice) => {
                          const isSelected = voice.voiceId === selectedVoiceId;
                          const isPreviewing = previewingVoiceId === voice.voiceId;
                          return (
                            <div
                              key={voice.voiceId}
                              onClick={() => setSelectedVoiceId(voice.voiceId)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedVoiceId(voice.voiceId);
                                }
                              }}
                              className={`p-3 rounded-xl border text-right transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                                isSelected
                                  ? 'border-emerald-700 bg-emerald-50/70'
                                  : 'border-slate-200 bg-white hover:bg-slate-50'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold text-slate-900 truncate">
                                  {voice.name}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {voice.isCustom ? 'صوت مخصص من حسابك' : 'صوت مكتبة ElevenLabs'}
                                  {voice.labels.accent ? ` · ${voice.labels.accent}` : ''}
                                  {voice.labels.gender ? ` · ${voice.labels.gender}` : ''}
                                </p>
                              </div>

                              {voice.previewUrl && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleVoicePreview(voice.voiceId, voice.previewUrl);
                                  }}
                                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                                  title="معاينة مجانية لنبرة الصوت (0 نقطة)"
                                >
                                  {isPreviewing ? (
                                    <Square className="w-3 h-3 text-rose-600" />
                                  ) : (
                                    <Play className="w-3 h-3 text-emerald-700" />
                                  )}
                                  <span>{isPreviewing ? 'إيقاف' : 'معاينة'}</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      status.configured && (
                        <p className="text-xs text-slate-500 p-3 rounded-xl border border-slate-200 bg-slate-50">
                          لا توجد أصوات مطابقة لهذا التصفية. اختر "الكل" لعرض جميع أصوات حسابك.
                        </p>
                      )
                    )}
                  </div>

                  {/* Arabic / French Model & Child-Friendly Narration Presets */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-extrabold text-slate-800">
                        لغة النطق
                      </label>
                      <select
                        value={languageCode}
                        onChange={(e) => setLanguageCode(e.target.value as SpeechLanguageCode)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        <option value="auto">تلقائي (متعدد اللغات)</option>
                        <option value="ar">العربية (Arabic)</option>
                        <option value="fr">الفرنسية (Français)</option>
                      </select>
                      <p className="text-[11px] text-slate-500">
                        يتعرف Multilingual v2 تلقائياً على العربية والفرنسية بدقة عالية.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-extrabold text-slate-800">
                        نموذج النطق متعدد اللغات
                      </label>
                      <select
                        value={selectedModelId}
                        onChange={(e) => setSelectedModelId(e.target.value as ElevenLabsModelId)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        {ARABIC_ELEVENLABS_MODELS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.nameAr}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-slate-500">
                        {ARABIC_ELEVENLABS_MODELS.find((m) => m.id === selectedModelId)?.descriptionAr}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-extrabold text-slate-800">
                        أسلوب السرد التعليمي للأطفال
                      </label>
                      <select
                        value={selectedPresetId}
                        onChange={(e) => applyPreset(e.target.value as NarrationPresetId)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        {CHILD_NARRATION_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nameAr}
                          </option>
                        ))}
                        <option value="custom">إعدادات مخصصة</option>
                      </select>
                      <p className="text-[11px] text-slate-500">
                        {CHILD_NARRATION_PRESETS.find((p) => p.id === selectedPresetId)?.descriptionAr ||
                          'تحكم يدوي في الثبات والوضوح والتعبير والسرعة.'}
                      </p>
                    </div>
                  </div>

                  {/* Advanced Sliders & Lesson Activation */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedSliders((s) => !s)}
                      className="text-xs font-bold text-slate-700 hover:text-emerald-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>{showAdvancedSliders ? 'إخفاء الضبط الدقيق للصوت' : 'إظهار الضبط الدقيق للصوت'}</span>
                    </button>

                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activateInLessons}
                        onChange={(e) => setActivateInLessons(e.target.checked)}
                        className="accent-emerald-700 w-4 h-4 rounded"
                      />
                      <span>تفعيل التشغيل التلقائي لهذا الصوت في الدروس التفاعلية</span>
                    </label>
                  </div>

                  {showAdvancedSliders && (
                    <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <label className="space-y-1">
                        <div className="flex justify-between font-bold text-slate-700">
                          <span>الثبات (Stability)</span>
                          <span className="font-mono tabular-nums">{voiceSettings.stability.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={voiceSettings.stability}
                          onChange={(e) => {
                            setSelectedPresetId('custom');
                            setVoiceSettings((prev) => ({ ...prev, stability: Number(e.target.value) }));
                          }}
                          className="w-full accent-emerald-700"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between font-bold text-slate-700">
                          <span>نقاء وتشابه الصوت (Similarity)</span>
                          <span className="font-mono tabular-nums">{voiceSettings.similarityBoost.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={voiceSettings.similarityBoost}
                          onChange={(e) => {
                            setSelectedPresetId('custom');
                            setVoiceSettings((prev) => ({
                              ...prev,
                              similarityBoost: Number(e.target.value),
                            }));
                          }}
                          className="w-full accent-emerald-700"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between font-bold text-slate-700">
                          <span>التعبير القصصي (Style)</span>
                          <span className="font-mono tabular-nums">{voiceSettings.style.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={voiceSettings.style}
                          onChange={(e) => {
                            setSelectedPresetId('custom');
                            setVoiceSettings((prev) => ({ ...prev, style: Number(e.target.value) }));
                          }}
                          className="w-full accent-emerald-700"
                        />
                      </label>

                      <label className="space-y-1">
                        <div className="flex justify-between font-bold text-slate-700">
                          <span>سرعة الإلقاء (Speed)</span>
                          <span className="font-mono tabular-nums">{voiceSettings.speed.toFixed(2)}x</span>
                        </div>
                        <input
                          type="range"
                          min={0.7}
                          max={1.2}
                          step={0.02}
                          value={voiceSettings.speed}
                          onChange={(e) => {
                            setSelectedPresetId('custom');
                            setVoiceSettings((prev) => ({ ...prev, speed: Number(e.target.value) }));
                          }}
                          className="w-full accent-emerald-700"
                        />
                      </label>
                    </div>
                  )}

                  {/* Credit Estimation, Live Balance & Cache Reuse Banner */}
                  <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="space-y-0.5">
                        <p className="font-extrabold text-slate-900">
                          تقدير استهلاك الرصيد قبل التوليد
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 text-slate-600">
                          <span className="font-mono tabular-nums">{estimate.totalChars} حرف</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {estimate.segments.length}{' '}
                            {estimate.segments.length === 1 ? 'مقطع' : 'مقاطع'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-emerald-800 font-mono tabular-nums">
                            التكلفة التقديرية:{' '}
                            {exactCachedClip ? '0 نقطة (محفوظ مسبقاً)' : `~${estimate.estimatedCredits} نقطة`}
                          </span>
                        </div>
                      </div>

                      <div className="text-left sm:text-right">
                        {subscriptionLoading ? (
                          <span className="text-[11px] text-slate-500">جارٍ فحص الرصيد...</span>
                        ) : subscription ? (
                          <div className="text-[11px] text-slate-600">
                            <span className="font-bold text-slate-900 font-mono tabular-nums">
                              الرصيد المتبقي: {subscription.remainingCharacters.toLocaleString('en-US')}
                            </span>{' '}
                            <span className="font-mono tabular-nums">
                              / {subscription.characterLimit.toLocaleString('en-US')}
                            </span>
                            <span className="mr-1.5 text-slate-400">({subscription.tier})</span>
                          </div>
                        ) : subscriptionError ? (
                          <span className="text-[11px] text-rose-700 font-semibold">
                            {subscriptionError.messageAr}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Exact Cloud Cache Match Detected */}
                    {checkingCache && (
                      <div className="text-xs text-slate-500 flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>جارٍ البحث عن نسخة محفوظة مسبقاً لتوفير الرصيد...</span>
                      </div>
                    )}

                    {exactCachedClip && !checkingCache && (
                      <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2 text-xs text-emerald-950">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-extrabold">
                              هذا النص بنفس الصوت والإعدادات محفوظ بالفعل في السحابة!
                            </p>
                            <p className="text-[11px] text-emerald-800">
                              يمكنك تشغيله وتحميله الآن مباشرة دون استهلاك أي نقطة من رصيد ElevenLabs.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleLoadExactCachedClip}
                          disabled={generating}
                          className="h-9 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
                        >
                          تحميل النسخة المحفوظة (0 نقطة)
                        </button>
                      </div>
                    )}

                    {/* Insufficient Credits Warning */}
                    {insufficientCredits && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
                        <span>
                          رصيدك المتبقي ({subscription?.remainingCharacters.toLocaleString('en-US')}) أقل من التكلفة التقديرية ({estimate.estimatedCredits}). يرجى تقصير النص أو اختيار نموذج Flash v2.5 أو شحن حساب ElevenLabs.
                        </span>
                      </div>
                    )}

                    {/* Primary Action or Mandatory Paid Confirmation Box */}
                    {!exactCachedClip && (
                      <>
                        {!showPaidConfirm ? (
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={
                                generating ||
                                !status.configured ||
                                !selectedVoice ||
                                estimate.segments.length === 0 ||
                                insufficientCredits
                              }
                              onClick={() => setShowPaidConfirm(true)}
                              className="h-11 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
                            >
                              <Sparkles className="w-4 h-4" />
                              <span>مراجعة التكلفة وتوليد الصوت عبر ElevenLabs</span>
                            </button>
                          </div>
                        ) : (
                          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3">
                            <div className="flex items-start gap-2.5 text-xs text-amber-950">
                              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                              <div className="space-y-1">
                                <p className="font-extrabold text-sm">
                                  تأكيد استهلاك رصيد ElevenLabs المدفوع
                                </p>
                                <p className="leading-relaxed">
                                  أنت على وشك توليد{' '}
                                  <strong className="font-mono tabular-nums">{estimate.segments.length}</strong>{' '}
                                  {estimate.segments.length === 1 ? 'مقطع صوتي' : 'مقاطع صوتية'} بصوت{' '}
                                  <strong>{selectedVoice?.name}</strong> (نموذج{' '}
                                  <span className="font-mono">{selectedModelId}</span>) بتكلفة تقديرية{' '}
                                  <strong className="font-mono tabular-nums">
                                    ~{estimate.estimatedCredits} نقطة
                                  </strong>
                                  . سيتم حفظ الصوت تلقائياً لتجنب أي تكلفة متكررة مستقبلاً.
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setShowPaidConfirm(false)}
                                className="h-9 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                              >
                                إلغاء
                              </button>
                              <button
                                type="button"
                                onClick={handleConfirmAndGenerate}
                                disabled={generating}
                                className="h-9 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                <span>تأكيد استهلاك الرصيد وتوليد الصوت الآن</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Generation Progress */}
                  {generating && (
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-xs font-bold text-emerald-900">
                      <Loader2 className="w-5 h-5 animate-spin text-emerald-700 shrink-0" />
                      <span>{generationProgress || 'جارٍ توليد الصوت العربي...'}</span>
                    </div>
                  )}

                  {/* Detailed Actionable Error Alert */}
                  {generationError && (
                    <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-950 space-y-1.5">
                      <div className="flex items-center gap-2 text-sm font-extrabold text-rose-800">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>تعذر إكمال التوليد ({generationError.code})</span>
                      </div>
                      <p className="text-xs leading-relaxed">{generationError.messageAr}</p>
                      <p className="text-[11px] text-rose-700/80" dir="ltr">
                        {generationError.messageEn}
                      </p>
                    </div>
                  )}

                  {/* Cloud Notice */}
                  {cloudNotice && (
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>{cloudNotice}</span>
                    </div>
                  )}

                  {/* Generated Audio Output & Phonics Segments Player */}
                  {generatedSegments.length > 0 && (
                    <div className="space-y-4 pt-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-extrabold text-slate-900">
                          {generatedSegments.length > 1
                            ? `المقاطع الصوتية المولّدة (${generatedSegments.length} مقاطع مستقلة)`
                            : 'الصوت العربي المولّد (جاهز للاستماع والتحميل)'}
                        </h4>

                        <div className="flex flex-wrap items-center gap-2">
                          {generatedSegments.length > 1 && (
                            <button
                              type="button"
                              onClick={handlePlayAllSegmentsSequentially}
                              className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {playingSequenceIndex !== null ? (
                                <Square className="w-3.5 h-3.5" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {playingSequenceIndex !== null
                                  ? 'إيقاف التشغيل المتتابع'
                                  : 'تشغيل جميع المقاطع بالتتابع'}
                              </span>
                            </button>
                          )}

                          {generatedSegments.some((s) => !s.savedToCloud) && isFirebaseAdmin && (
                            <button
                              type="button"
                              disabled={savingToCloud}
                              onClick={handleManualSaveUnsavedToCloud}
                              className="h-9 px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {savingToCloud ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CloudUpload className="w-3.5 h-3.5" />
                              )}
                              <span>حفظ في السحابة</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-3">
                        {generatedSegments.map((seg) => (
                          <div
                            key={seg.clipHash + seg.index}
                            className={`space-y-2 rounded-2xl border p-3.5 ${
                              playingSequenceIndex === seg.index
                                ? 'border-emerald-600 bg-emerald-50/40'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-amiri font-bold text-lg text-slate-900">
                                {generatedSegments.length > 1 ? `${seg.index + 1}. ` : ''}
                                {seg.text}
                              </p>
                              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                                <span>
                                  {seg.reusedFromCache ? 'مُعاد استخدامه (0 نقطة)' : `~${seg.estimatedCredits} نقطة`}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{seg.savedToCloud ? 'محفوظ في السحابة' : 'محلي فقط'}</span>
                              </div>
                            </div>
                            <ElevenLabsAudioPlayer
                              blobUrl={seg.blobUrl}
                              audioBase64={seg.audioBase64}
                              title={
                                generatedSegments.length > 1
                                  ? `${title || 'phonics'}_${seg.index + 1}_${seg.text}`
                                  : title || seg.text
                              }
                              byteLength={seg.byteLength}
                              compact={generatedSegments.length > 1}
                              onDownloadFallback={() =>
                                downloadMp3FromBase64(seg.audioBase64, seg.text)
                              }
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {/* TAB 2: ARABIC PHONICS & DIACRITICS LAB */}
          {activeTab === 'phonics_lab' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-slate-900">
                  مختبر اختبار نطق الحروف والحركات والتشكيل
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  اختر أي نموذج جاهز لاختبار جودة نطق صوتك المختار في ElevenLabs على الحركات القصيرة (بَ، بِ، بُ) والمدود والشدة والتنوين والقصص التعليمية قبل إنتاج دروس كاملة. لا يتم استهلاك أي رصيد إلا بعد التأكيد الصريح.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ARABIC_PRONUNCIATION_SAMPLES.map((sample) => (
                  <div
                    key={sample.id}
                    className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold text-slate-500">
                        {sample.category} · {sample.recommendedMode === 'phonics' ? 'مقاطع منفصلة' : 'سرد متصل'}
                      </p>
                      <h4 className="text-sm font-extrabold text-slate-900">{sample.title}</h4>
                      <p className="font-amiri text-xl font-bold text-emerald-950 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
                        {sample.text}
                      </p>
                      <p className="text-[11px] text-slate-600 leading-relaxed">{sample.noteAr}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setText(sample.text);
                        setTitle(sample.title);
                        setLessonTag(`phonics-lab-${sample.id}`);
                        setMode(sample.recommendedMode);
                        applyPreset(sample.recommendedPreset);
                        setGeneratedSegments([]);
                        setShowPaidConfirm(false);
                        setActiveTab('generate');
                      }}
                      className="h-9 px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <AudioLines className="w-3.5 h-3.5" />
                      <span>تحميل في المحرر للاختبار</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: SAVED CLOUD AUDIO LIBRARY */}
          {activeTab === 'library' && (
            <SavedAudioLibrary
              isFirebaseAdmin={isFirebaseAdmin}
              refreshSignal={libraryRefreshSignal}
              onSelectClipForEditor={(clip) => {
                setText(clip.text);
                setTitle(clip.title);
                setLessonTag(clip.lessonTag);
                setMode(clip.mode);
                setActiveTab('generate');
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};
