import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Mic,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { Lesson } from '../../types/curriculum';
import { audioManager } from '../../utils/audio';
import { SaudiCurriculumLessonContext } from '../../utils/saudiCurriculumEngine';
import {
  analyzeReadingPerformance,
  DetailedReadingAnalysis,
  formatTextByTashkeelLevel,
  ReadingTokenStatus,
  TalaqahAttemptRecord,
  TashkeelDisplayMode,
} from '../../utils/talaqahEngine';
import { useAuthPlatform } from '../../context/AuthPlatformContext';

interface TalaqahReadingCoachProps {
  ctx: SaudiCurriculumLessonContext;
  lesson: Lesson;
  tashkeelLevel: TashkeelDisplayMode;
  parentConsentApproved: boolean;
  onApproveConsent: () => void;
  onSaveAttempt: (params: {
    attempt: TalaqahAttemptRecord;
    analysis: DetailedReadingAnalysis;
  }) => void;
}

interface AiCoachFeedback {
  praiseMessageAr: string;
  parentGuidanceAr: string;
  focusWordDrillAr: string;
  recommendedClinicId: string;
  remainingDailyQuota?: number;
}

export const TalaqahReadingCoach: React.FC<TalaqahReadingCoachProps> = ({
  ctx,
  lesson,
  tashkeelLevel,
  parentConsentApproved,
  onApproveConsent,
  onSaveAttempt,
}) => {
  const { getIdToken } = useAuthPlatform();

  const sentences = useMemo(() => {
    if (ctx.targetSentences.length > 0) return ctx.targetSentences;
    return [lesson.text || lesson.title];
  }, [ctx.targetSentences, lesson.text, lesson.title]);

  const [sentenceIdx, setSentenceIdx] = useState(0);
  const activeSentence = sentences[sentenceIdx] || sentences[0] || '';
  const displayedSentence = useMemo(
    () => formatTextByTashkeelLevel(activeSentence, tashkeelLevel),
    [activeSentence, tashkeelLevel]
  );

  // Ephemeral RAM-only recording state
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlobUrl, setAudioBlobUrl] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');
  const [speechConfidence, setSpeechConfidence] = useState<number | null>(null);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [manualOverrides, setManualOverrides] = useState<Record<number, ReadingTokenStatus>>({});
  const [micError, setMicError] = useState('');

  // Gemini feedback state
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiFeedback, setAiFeedback] = useState<AiCoachFeedback | null>(null);
  const [savedNotice, setSavedNotice] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<any>(null);
  const startTimeRef = useRef<number>(0);

  const revokeAudioMemory = () => {
    if (audioBlobUrl) {
      URL.revokeObjectURL(audioBlobUrl);
      setAudioBlobUrl(null);
    }
  };

  useEffect(() => {
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      if (audioBlobUrl) URL.revokeObjectURL(audioBlobUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetAttempt = () => {
    revokeAudioMemory();
    setTranscript('');
    setSpeechConfidence(null);
    setDurationSeconds(0);
    setManualOverrides({});
    setAiFeedback(null);
    setAiError('');
    setMicError('');
    setSavedNotice('');
  };

  const startRecording = async () => {
    resetAttempt();
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMicError('المتصفح لا يدعم تسجيل الميكروفون؛ يمكنك استخدام التقييم اليدوي لكل كلمة بالأسفل.');
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setAudioBlobUrl(url);
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      };

      recorder.start();
      startTimeRef.current = Date.now();
      setIsRecording(true);

      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const rec = new SpeechRecognition();
        rec.lang = 'ar-SA';
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (event: any) => {
          let full = '';
          let confSum = 0;
          let confCount = 0;
          for (let i = 0; i < event.results.length; i++) {
            const alt = event.results[i][0];
            if (alt?.transcript) full += `${alt.transcript} `;
            if (event.results[i].isFinal && typeof alt?.confidence === 'number' && alt.confidence > 0) {
              confSum += alt.confidence;
              confCount++;
            }
          }
          setTranscript(full.trim());
          if (confCount > 0) {
            setSpeechConfidence(confSum / confCount);
          }
        };
        rec.onerror = () => {
          // Graceful fallback: parent can listen to ephemeral audio & toggle word status manually
        };
        recognitionRef.current = rec;
        rec.start();
      }
    } catch {
      setMicError('تعذر الوصول إلى الميكروفون؛ تأكد من السماح للمتصفح أو قيّم القراءة يدوياً.');
      setIsRecording(false);
    }
  };

  const stopRecording = () => {
    setIsRecording(false);
    const elapsed = Math.max(3, Math.round((Date.now() - startTimeRef.current) / 1000));
    setDurationSeconds(elapsed);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const analysis = useMemo<DetailedReadingAnalysis | null>(() => {
    const hasManual = Object.keys(manualOverrides).length > 0;
    if (!transcript.trim() && !audioBlobUrl && !hasManual) return null;
    return analyzeReadingPerformance({
      targetText: activeSentence,
      spokenTranscript: transcript,
      durationSeconds: durationSeconds || 12,
      speechConfidence,
      manualOverrides,
    });
  }, [activeSentence, transcript, audioBlobUrl, durationSeconds, speechConfidence, manualOverrides]);

  const cycleWordManualStatus = (idx: number, current: ReadingTokenStatus) => {
    const order: ReadingTokenStatus[] = ['matched', 'hesitation', 'substituted', 'omitted'];
    const next = order[(order.indexOf(current) + 1) % order.length];
    setManualOverrides((prev) => ({ ...prev, [idx]: next }));
  };

  const spokenWordsCount = transcript.trim() ? transcript.trim().split(/\s+/).filter(Boolean).length : 0;
  const hasManualOverrides = Object.keys(manualOverrides).length > 0;
  const isSpeechReliableForGemini =
    hasManualOverrides || (spokenWordsCount >= 2 && speechConfidence !== null && speechConfidence >= 0.65);

  const handleSaveAndAskGemini = async (withAi: boolean) => {
    if (!analysis) return;
    const isManual = hasManualOverrides;
    const difficultyBand: TalaqahAttemptRecord['difficultyBand'] =
      ctx.lessonOrderInGrade <= 6 ? 'decoding' : activeSentence.split(/\s+/).length <= 8 ? 'short_sentence' : 'passage';

    const attempt: TalaqahAttemptRecord = {
      id: `att_${Date.now()}`,
      dateIso: new Date().toISOString(),
      lessonId: ctx.lessonId,
      lessonTitle: ctx.lessonTitle,
      difficultyBand,
      accuracyPercent: analysis.accuracyPercent,
      wcpm: analysis.wcpm,
      verifiedBy: isManual ? 'parent_teacher_manual' : 'speech_auto',
    };

    onSaveAttempt({ attempt, analysis });
    setSavedNotice('تم حفظ نتيجة هذه المحاولة وتحديث بطاقات المراجعة المتباعدة ✓');

    if (!withAi) return;

    if (!isSpeechReliableForGemini) {
      setAiError(
        'التقاط الصوت التلقائي غير مكتمل أو منخفض الثقة؛ لتفادي أي تقييم غير دقيق، يرجى إعادة القراءة بوضوح أو مراجعة الكلمات يدوياً بالضغط عليها قبل استشارة المعلم الذكي (Gemini).'
      );
      return;
    }

    setLoadingAi(true);
    setAiError('');
    try {
      const token = await getIdToken();
      const res = await fetch('/api/tutor/talaqah-reading-feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          gradeName: ctx.gradeName,
          unitTitle: ctx.unitTitle,
          lessonTitle: ctx.lessonTitle,
          targetText: activeSentence,
          accuracyPercent: analysis.accuracyPercent,
          wcpm: analysis.wcpm,
          omittedCount: analysis.omittedCount,
          substitutedCount: analysis.substitutedCount,
          insertedCount: analysis.insertedCount,
          hesitationCount: analysis.hesitationCount,
          difficultWords: analysis.difficultWords,
          detectedClinicSkills: analysis.detectedClinicSkills,
          confidenceReliable: analysis.confidenceReliable,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.messageAr || 'تعذر الاتصال بالمعلم الذكي حالياً.');
      } else {
        setAiFeedback(data);
      }
    } catch {
      setAiError('تعذر الاتصال بخادم المعلم الذكي؛ تم حفظ تقييمك المحلي بنجاح.');
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* Privacy & Ephemeral Audio Guarantee */}
      <div className="bg-emerald-950 text-white rounded-3xl p-4 sm:p-5 border border-emerald-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-6 h-6 text-amber-300 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs sm:text-sm font-black">
              حماية خصوصية الطفل: الصوت لا يُرفع ولا يُخزّن على الخادم أو قاعدة البيانات
            </p>
            <p className="text-[11px] text-emerald-200 mt-0.5">
              يظل تسجيل صوت الطفل مؤقتاً في ذاكرة المتصفح فقط للاستماع الفوري، ويُحذف بمجرد الإغلاق أو المسح.
            </p>
          </div>
        </div>
        {!parentConsentApproved && (
          <button
            type="button"
            onClick={onApproveConsent}
            className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shrink-0 cursor-pointer"
          >
            تأكيد موافقة ولي الأمر للمتابعة ✓
          </button>
        )}
      </div>

      {/* Target Sentence Card */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              جملة {sentenceIdx + 1} من {sentences.length} • {ctx.lessonTitle}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {sentences.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  resetAttempt();
                  setSentenceIdx((p) => (p + 1) % sentences.length);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
              >
                جملة أخرى من الدرس
              </button>
            )}
            <button
              type="button"
              onClick={() => audioManager.speakArabic(activeSentence, 0.85)}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>اسمع القراءة النموذجية</span>
            </button>
            <button
              type="button"
              onClick={() => audioManager.speakArabic(activeSentence, 0.62)}
              className="px-3.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-black cursor-pointer"
            >
              قراءة بطيئة 0.62x
            </button>
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center">
          <p className="text-2xl sm:text-3xl font-amiri font-black text-slate-950 leading-[2.2]">
            {displayedSentence}
          </p>
        </div>

        {/* Recording Controls */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {!isRecording ? (
            <button
              type="button"
              onClick={startRecording}
              className="px-6 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-black text-sm flex items-center gap-2 shadow-md cursor-pointer"
            >
              <Mic className="w-5 h-5" />
              <span>ابدأ القراءة الجهرية والتسجيل</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="px-6 py-3 rounded-2xl bg-slate-900 text-amber-300 font-black text-sm flex items-center gap-2 animate-pulse cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
              <span>إيقاف وتحليل القراءة الآن</span>
            </button>
          )}

          {audioBlobUrl && (
            <button
              type="button"
              onClick={() => {
                const a = new Audio(audioBlobUrl);
                a.play().catch(() => {});
              }}
              className="px-4 py-3 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>استماع ولي الأمر لتسجيل الطفل</span>
            </button>
          )}

          {(transcript || audioBlobUrl || Object.keys(manualOverrides).length > 0) && (
            <button
              type="button"
              onClick={resetAttempt}
              className="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4 text-rose-600" />
              <span>حذف التسجيل وإعادة المحاولة</span>
            </button>
          )}
        </div>

        {/* Manual Start for browsers without mic/speech */}
        {!analysis && (
          <div className="text-center">
            <button
              type="button"
              onClick={() =>
                setManualOverrides(
                  activeSentence
                    .trim()
                    .split(/\s+/)
                    .filter(Boolean)
                    .reduce<Record<number, ReadingTokenStatus>>((acc, _w, i) => {
                      acc[i] = 'matched';
                      return acc;
                    }, {})
                )
              }
              className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
            >
              أو افتح بطاقة التقييم اليدوي لولي الأمر/المعلم كلمةً بكلمة بدون ميكروفون
            </button>
          </div>
        )}

        {micError && (
          <p className="text-xs font-bold text-rose-700 text-center">{micError}</p>
        )}
      </div>

      {/* Analysis Results + Manual Verification Grid */}
      {analysis && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-5">
          {/* Honesty Warning Banner */}
          <div
            className={`p-4 rounded-2xl border flex items-start gap-2.5 text-xs font-bold ${
              analysis.confidenceReliable
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
            <div className="space-y-1">
              <p>{analysis.confidenceWarningAr}</p>
              {transcript && (
                <p className="text-[11px] text-slate-600">
                  النص الملتقط آلياً: «{transcript}»
                </p>
              )}
            </div>
          </div>

          {/* 4 Honest Metrics */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500">الدقة (أولاً)</span>
              <p className="text-2xl font-black text-emerald-700 mt-1">{analysis.accuracyPercent}٪</p>
              <span className="text-[10px] text-slate-500">
                {analysis.speedRewardUnlocked ? 'مؤهل لاحتساب السرعة ✓' : 'يشترط ٨٥٪ لمكافأة السرعة'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500">الكلمات الصحيحة / دقيقة</span>
              <p className="text-2xl font-black text-slate-900 mt-1">{analysis.wcpm}</p>
              <span className="text-[10px] text-slate-500">WCPM خلال {analysis.durationSeconds} ث</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500">الحذف / الاستبدال</span>
              <p className="text-2xl font-black text-rose-700 mt-1">
                {analysis.omittedCount} / {analysis.substitutedCount}
              </p>
              <span className="text-[10px] text-slate-500">إضافات زائدة: {analysis.insertedCount}</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500">التردد / التكرار</span>
              <p className="text-2xl font-black text-amber-700 mt-1">{analysis.hesitationCount}</p>
              <span className="text-[10px] text-slate-500">صعوبات: {analysis.detectedClinicSkills.length}</span>
            </div>
          </div>

          {/* Per-Word Interactive Parent/Teacher Verification */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-black text-slate-900">
                تحليل الكلمات (اضغط على أي كلمة لتصحيح حالتها يدوياً من ولي الأمر/المعلم):
              </h4>
              <span className="text-[10px] text-slate-500 font-bold">
                أخضر = صحيح • أصفر = تردد • برتقالي = استبدال • أحمر = حذف
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {analysis.wordResults.map((wr) => {
                const styleMap: Record<ReadingTokenStatus, string> = {
                  matched: 'bg-emerald-50 border-emerald-300 text-emerald-950',
                  hesitation: 'bg-amber-50 border-amber-300 text-amber-950',
                  substituted: 'bg-orange-50 border-orange-300 text-orange-950',
                  omitted: 'bg-rose-50 border-rose-300 text-rose-950',
                  inserted: 'bg-purple-50 border-purple-300 text-purple-950',
                };
                const labelMap: Record<ReadingTokenStatus, string> = {
                  matched: 'صحيح',
                  hesitation: 'تردد',
                  substituted: 'استبدال',
                  omitted: 'حذف',
                  inserted: 'إضافة',
                };
                return (
                  <button
                    key={wr.index}
                    type="button"
                    onClick={() => cycleWordManualStatus(wr.index, wr.status)}
                    className={`px-3.5 py-2 rounded-2xl border-2 text-center cursor-pointer transition-all hover:scale-105 ${styleMap[wr.status]}`}
                  >
                    <span className="block font-amiri text-xl font-black">{wr.target}</span>
                    <span className="block text-[10px] font-black">{labelMap[wr.status]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Save & Gemini AI Feedback Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => handleSaveAndAskGemini(false)}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>اعتماد النتيجة وحفظ التقدم</span>
            </button>

            <button
              type="button"
              disabled={loadingAi || !isSpeechReliableForGemini}
              onClick={() => handleSaveAndAskGemini(true)}
              className={`px-5 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors ${
                isSpeechReliableForGemini
                  ? 'bg-slate-900 hover:bg-slate-800 text-amber-300 cursor-pointer'
                  : 'bg-slate-200 text-slate-500 cursor-not-allowed'
              }`}
              title={
                isSpeechReliableForGemini
                  ? 'إرسال التقييم الموثوق للحصول على خطة علاجية من Gemini'
                  : 'يلزم التقاط صوتي موثوق أو مراجعة يدوية لكلمة واحدة على الأقل قبل التحليل'
              }
            >
              <Bot className="w-4 h-4" />
              <span>
                {loadingAi ? 'جارٍ تحليل معلم طلاقة الذكي...' : 'احصل على توجيه المعلم الذكي (Gemini) ✨'}
              </span>
            </button>

            <button
              type="button"
              onClick={resetAttempt}
              className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة القراءة</span>
            </button>
          </div>

          {savedNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
              {savedNotice}
            </div>
          )}

          {aiError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold">
              {aiError}
            </div>
          )}

          {aiFeedback && (
            <div className="p-5 rounded-2xl bg-gradient-to-l from-slate-900 to-emerald-950 text-white space-y-2.5 border border-emerald-500/40">
              <div className="flex items-center justify-between text-xs text-amber-300 font-black">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  <span>ملاحظة مستشار «طلاقة» الذكي</span>
                </span>
                {typeof aiFeedback.remainingDailyQuota === 'number' && (
                  <span>المتبقي اليوم: {aiFeedback.remainingDailyQuota}</span>
                )}
              </div>
              <p className="text-sm font-bold leading-relaxed">{aiFeedback.praiseMessageAr}</p>
              <p className="text-xs text-emerald-100 leading-relaxed">
                <strong>توجيه لولي الأمر/المعلم:</strong> {aiFeedback.parentGuidanceAr}
              </p>
              <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-bold">
                <span className="px-3 py-1 rounded-full bg-white/10">
                  تركيز الآن: {aiFeedback.focusWordDrillAr}
                </span>
                <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950">
                  عيادة القراءة المقترحة: {aiFeedback.recommendedClinicId}
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
