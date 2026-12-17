import React, { useState, useRef } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Ear,
  Layers,
  MessageSquare,
  Mic,
  MicOff,
  PenLine,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Timer,
  Volume2,
} from 'lucide-react';
import { GradeId } from '../../types/curriculum';
import { useAuthPlatform } from '../../context/AuthPlatformContext';
import { audioManager } from '../../utils/audio';
import {
  compareDictation,
  compareReadingAloud,
  DIAGNOSTIC_QUESTIONS_BANK,
  FLUENCY_PASSAGES_BANK,
  MINIMAL_PAIRS_BANK,
  segmentWordToLettersAndSyllables,
  VOWELS_DRILLS_BANK,
} from '../../utils/arabicPhonicsEngine';

type TutorActivityId =
  | 'shadowing'
  | 'conversation'
  | 'reading_aloud'
  | 'syllables'
  | 'vowels'
  | 'minimal_pairs'
  | 'fluency'
  | 'dictation'
  | 'diagnostic'
  | 'support_plan'
  | 'review_words';

interface SmartArabicTutorStudioProps {
  currentGrade: GradeId;
}

const ACTIVITIES: Array<{ id: TutorActivityId; label: string; badge: string; usesAi?: boolean }> = [
  { id: 'shadowing', label: 'الاستماع والترديد', badge: 'محلي' },
  { id: 'conversation', label: 'المحادثة بالفصحى', badge: 'AI', usesAi: true },
  { id: 'reading_aloud', label: 'القراءة الجهرية', badge: 'محلي' },
  { id: 'syllables', label: 'تحليل الحروف والمقاطع', badge: 'محلي' },
  { id: 'vowels', label: 'الحركات والمدود والشدة', badge: 'محلي' },
  { id: 'minimal_pairs', label: 'الأصوات المتقاربة', badge: 'محلي' },
  { id: 'fluency', label: 'الطلاقة القرائية', badge: 'محلي' },
  { id: 'dictation', label: 'الإملاء التفاعلي', badge: 'محلي' },
  { id: 'diagnostic', label: 'الاختبار التشخيصي', badge: 'محلي' },
  { id: 'support_plan', label: 'خطة الدعم الفردية', badge: 'AI', usesAi: true },
  { id: 'review_words', label: 'مراجعة الكلمات الصعبة', badge: 'تكيفي' },
];

export const SmartArabicTutorStudio: React.FC<SmartArabicTutorStudioProps> = ({ currentGrade }) => {
  const {
    firebaseUser,
    profile,
    progress,
    entitlement,
    getIdToken,
    recordLearningActivity,
    openPricingModal,
  } = useAuthPlatform();

  const [activeActivity, setActiveActivity] = useState<TutorActivityId>('shadowing');
  const [frenchSupport, setFrenchSupport] = useState(profile?.preferredTrack === 'non_native');
  const [saveFeedback, setSaveFeedback] = useState('');

  // Shared Ephemeral Web Speech Recognition (Zero Audio Recording Retention)
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  const startEphemeralSpeechRecognition = (onTranscript: (text: string) => void) => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSaveFeedback('متصفحك لا يدعم التعرف التلقائي على الصوت؛ يمكنك كتابة ما قرأته أو نطقته مباشرة للتقييم.');
      return;
    }
    try {
      const rec = new SpeechRecognition();
      rec.lang = 'ar-SA';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript) onTranscript(transcript);
        setIsListening(false);
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const stopSpeechRecognition = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
  };

  const notifySaved = (msg: string) => {
    setSaveFeedback(msg);
    setTimeout(() => setSaveFeedback(''), 3500);
  };

  // --- 1. Shadowing State ---
  const shadowingBank = [
    'أَنَا أُحِبُّ القِرَاءَةَ بِاللُّغَةِ الْعَرَبِيَّةِ',
    'يَذْهَبُ الطَّالِبُ إِلَى الْمَدْرَسَةِ مُبَكِّراً',
    'السَّمَاءُ صَافِيَةٌ وَالشَّمْسُ مُشْرِقَةٌ',
    'السَّلامُ عَلَيْكُمْ، كَيْفَ حَالُكُمْ الْيَوْمَ؟',
  ];
  const [shadowIndex, setShadowIndex] = useState(0);
  const [shadowTranscript, setShadowTranscript] = useState('');
  const [shadowResult, setShadowResult] = useState<ReturnType<typeof compareReadingAloud> | null>(null);

  // --- 2. Interactive Fusha Conversation State ---
  const [convInput, setConvInput] = useState('');
  const [convLoading, setConvLoading] = useState(false);
  const [convResponse, setConvResponse] = useState<{
    replyArabic?: string;
    shadowingSentence?: string;
    correctionNote?: string;
    frenchHint?: string;
    recommendedDrill?: string;
    error?: string;
  } | null>(null);

  // --- 3. Reading Aloud State ---
  const [readingTarget, setReadingTarget] = useState(
    'قَرَأَ فَوَّازٌ قِصَّةً جَمِيلَةً عَنِ الشَّجَرَةِ وَالْعُصْفُورِ الصَّغِيرِ'
  );
  const [readingTranscript, setReadingTranscript] = useState('');
  const [readingEvaluation, setReadingEvaluation] = useState<ReturnType<typeof compareReadingAloud> | null>(null);

  // --- 4. Syllables Breakdown State ---
  const [wordToAnalyze, setWordToAnalyze] = useState('مَدْرَسَتُنَا');
  const breakdown = segmentWordToLettersAndSyllables(wordToAnalyze || 'مَدْرَسَة');

  // --- 5. Vowels Drills State ---
  const [selectedVowelDrill, setSelectedVowelDrill] = useState(VOWELS_DRILLS_BANK[0]);

  // --- 6. Minimal Pairs State ---
  const [pairIdx, setPairIdx] = useState(0);
  const [targetPairWord, setTargetPairWord] = useState<'A' | 'B'>('A');
  const [pairFeedback, setPairFeedback] = useState('');

  // --- 7. Fluency State ---
  const [fluencyIdx, setFluencyIdx] = useState(0);
  const [fluencyStartMs, setFluencyStartMs] = useState<number | null>(null);
  const [fluencyWpm, setFluencyWpm] = useState<number | null>(null);

  // --- 8. Interactive Dictation State ---
  const dictationWords = ['مَدْرَسَةٌ', 'الشَّمْسُ', 'عُصْفُورٌ', 'حَدِيقَةٌ جَمِيلَةٌ', 'قَرَأَ الطَّالِبُ'];
  const [dictIdx, setDictIdx] = useState(0);
  const [dictInput, setDictInput] = useState('');
  const [dictResult, setDictResult] = useState<ReturnType<typeof compareDictation> | null>(null);

  // --- 9. Diagnostic Test State ---
  const [diagAnswers, setDiagAnswers] = useState<Record<string, number>>({});
  const [diagSummary, setDiagSummary] = useState<{
    scorePercent: number;
    weakSkills: string[];
    difficultWords: string[];
    masteredWords: string[];
  } | null>(null);

  // --- 10. AI Support Plan State ---
  const [planLoading, setPlanLoading] = useState(false);
  const [supportPlan, setSupportPlan] = useState<{
    summaryTitle?: string;
    encouragementMessage?: string;
    focusSkill?: string;
    dailySteps?: Array<{ day: string; goal: string; exerciseWords: string[]; minutes: number }>;
    error?: string;
  } | null>(null);

  // Handlers
  const handleCheckShadowing = async () => {
    const target = shadowingBank[shadowIndex];
    const evalRes = compareReadingAloud(target, shadowTranscript);
    setShadowResult(evalRes);
    await recordLearningActivity({
      activityType: 'shadowing',
      track: profile?.preferredTrack || 'saudi',
      titleAr: `الاستماع والترديد: ${target.slice(0, 28)}`,
      scorePercent: evalRes.accuracyPercent,
      durationMinutes: 2,
      difficultWords: evalRes.difficultWords,
      masteredWords: evalRes.masteredWords,
      weakSkills: evalRes.detectedDifficulties,
      usedGeminiApi: false,
    });
    notifySaved('تم تقييم الترديد محلياً وحفظ النتيجة في لوحة ولي الأمر.');
  };

  const handleSendConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convInput.trim() || convLoading) return;
    setConvLoading(true);
    setConvResponse(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/tutor/conversation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: convInput.trim(),
          ageGroup: profile?.ageGroup || 'early',
          track: profile?.preferredTrack === 'non_native' ? 'non_native' : 'saudi',
          cefrLevel: profile?.cefrLevel || 'A1',
          frenchSupport,
          scenario: `درس منهجي (${currentGrade})`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setConvResponse({ error: data.messageAr || 'تعذر الرد الآن.' });
        return;
      }
      setConvResponse(data);
      if (data.replyArabic) {
        audioManager.speakArabic(data.replyArabic, 0.9);
      }
      await recordLearningActivity({
        activityType: 'conversation',
        track: profile?.preferredTrack || 'saudi',
        titleAr: 'محادثة تفاعلية بالفصحى',
        scorePercent: 90,
        durationMinutes: 3,
        difficultWords: [],
        masteredWords: [],
        weakSkills: [],
        usedGeminiApi: true,
      });
    } catch {
      setConvResponse({ error: 'حدث خطأ في الاتصال بالمعلم الذكي.' });
    } finally {
      setConvLoading(false);
    }
  };

  const handleCheckReadingAloud = async () => {
    const evalRes = compareReadingAloud(readingTarget, readingTranscript);
    setReadingEvaluation(evalRes);
    await recordLearningActivity({
      activityType: 'reading_aloud',
      track: profile?.preferredTrack || 'saudi',
      titleAr: 'القراءة الجهرية وتصحيح الأخطاء',
      scorePercent: evalRes.accuracyPercent,
      durationMinutes: 3,
      difficultWords: evalRes.difficultWords,
      masteredWords: evalRes.masteredWords,
      weakSkills: evalRes.detectedDifficulties,
      usedGeminiApi: false,
    });
    notifySaved('تم تحليل القراءة الجهرية وحفظ الصعوبات والكلمات المتقنة.');
  };

  const handleCheckDictation = async () => {
    const target = dictationWords[dictIdx];
    const res = compareDictation(target, dictInput);
    setDictResult(res);
    await recordLearningActivity({
      activityType: 'dictation',
      track: profile?.preferredTrack || 'saudi',
      titleAr: `إملاء: ${target}`,
      scorePercent: res.accuracyPercent,
      durationMinutes: 2,
      difficultWords: res.isExact ? [] : [target],
      masteredWords: res.isExact ? [target] : [],
      weakSkills: res.errorCategories,
      usedGeminiApi: false,
    });
    notifySaved('تم تسجيل نتيجة الإملاء التفاعلي في التقرير.');
  };

  const handleSubmitDiagnostic = async () => {
    let correct = 0;
    const weakSkills: string[] = [];
    const difficultWords: string[] = [];
    const masteredWords: string[] = [];

    DIAGNOSTIC_QUESTIONS_BANK.forEach((q) => {
      if (diagAnswers[q.id] === q.correctIndex) {
        correct++;
        masteredWords.push(q.targetWord);
      } else {
        weakSkills.push(q.skill);
        difficultWords.push(q.targetWord);
      }
    });

    const scorePercent = Math.round((correct / DIAGNOSTIC_QUESTIONS_BANK.length) * 100);
    setDiagSummary({ scorePercent, weakSkills, difficultWords, masteredWords });

    await recordLearningActivity({
      activityType: 'diagnostic',
      track: profile?.preferredTrack || 'saudi',
      titleAr: 'الاختبار التشخيصي الشامل',
      scorePercent,
      durationMinutes: 4,
      difficultWords,
      masteredWords,
      weakSkills,
      usedGeminiApi: false,
    });
    notifySaved('تم حفظ نتائج الاختبار التشخيصي وتحديث المهارات التي تحتاج دعماً.');
  };

  const handleGenerateSupportPlan = async () => {
    setPlanLoading(true);
    setSupportPlan(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/tutor/support-plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          learnerName: profile?.displayName || 'البطل',
          difficultWords: progress.difficultWords,
          weakSkills: progress.skillsNeedingSupport,
          dictationAverage: progress.dictationAverage,
          track: profile?.preferredTrack || 'saudi',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSupportPlan({ error: data.messageAr || 'تعذر توليد الخطة الآن.' });
        return;
      }
      setSupportPlan(data);
      await recordLearningActivity({
        activityType: 'support_plan',
        track: profile?.preferredTrack || 'saudi',
        titleAr: 'توليد خطة دعم فردية',
        scorePercent: 100,
        durationMinutes: 2,
        difficultWords: [],
        masteredWords: [],
        weakSkills: [],
        usedGeminiApi: true,
      });
    } catch {
      setSupportPlan({ error: 'تعذر الاتصال بالمعلم الذكي لتوليد خطة الدعم.' });
    } finally {
      setPlanLoading(false);
    }
  };

  const currentPair = MINIMAL_PAIRS_BANK[pairIdx];
  const currentFluency = FLUENCY_PASSAGES_BANK[fluencyIdx];

  return (
    <div className="space-y-6 text-right" dir="rtl">
      {/* Privacy & Cost Optimization Strip */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 border border-emerald-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-[10px] font-black">
              AI Arabic Tutor • Perfect Talk Engine
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white text-emerald-900 border border-emerald-200 text-[10px] font-bold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>لا يتم حفظ تسجيلات الأطفال الصوتية افتراضياً</span>
            </span>
          </div>
          <p className="text-xs text-slate-700">
            الأنشطة الصوتية وتحليل الكلمات والإملاء تعمل <strong>محلياً بتكلفة صفر</strong> مع صوت{' '}
            <strong>ElevenLabs التعليمي</strong>، ورصيد Gemini AI اليومي المتبقي:{' '}
            <strong>
              {entitlement.dailyAiRemaining}/{entitlement.dailyAiLimit}
            </strong>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-white px-3 py-1.5 rounded-xl border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={frenchSupport}
              onChange={(e) => setFrenchSupport(e.target.checked)}
              className="accent-emerald-700"
            />
            <span>دعم الفرنسية (Français)</span>
          </label>
          {!firebaseUser && (
            <button
              type="button"
              onClick={openPricingModal}
              className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer"
            >
              تجربة ٧ أيام
            </button>
          )}
        </div>
      </div>

      {saveFeedback && (
        <div className="p-3 rounded-2xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-2 shadow-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{saveFeedback}</span>
        </div>
      )}

      {/* 11 Activities Selector Pills */}
      <div className="flex flex-wrap gap-2">
        {ACTIVITIES.map((act) => (
          <button
            key={act.id}
            type="button"
            onClick={() => setActiveActivity(act.id)}
            className={`px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer border ${
              activeActivity === act.id
                ? 'bg-emerald-700 text-white border-emerald-800 shadow-md'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
            }`}
          >
            <span>{act.label}</span>
            <span
              className={`text-[9px] px-1.5 py-0.2 rounded-full ${
                act.usesAi
                  ? 'bg-amber-400 text-slate-950'
                  : activeActivity === act.id
                  ? 'bg-emerald-900 text-emerald-100'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {act.badge}
            </span>
          </button>
        ))}
      </div>

      {/* 1. Shadowing */}
      {activeActivity === 'shadowing' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h3 className="font-black text-slate-900 text-lg flex items-center gap-2">
                <Ear className="w-5 h-5 text-emerald-600" />
                <span>الاستماع والترديد (Shadowing)</span>
              </h3>
              <p className="text-xs text-slate-500">استمع للنطق التعليمي الفصيح ثم ردّد الجملة بصوتك.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShadowIndex((i) => (i + 1) % shadowingBank.length)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold cursor-pointer"
              >
                جملة أخرى
              </button>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-4">
            <p className="text-2xl sm:text-3xl font-amiri font-bold text-emerald-950">
              {shadowingBank[shadowIndex]}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => audioManager.speakArabic(shadowingBank[shadowIndex], 0.92)}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>استماع طبيعي (ElevenLabs)</span>
              </button>
              <button
                type="button"
                onClick={() => audioManager.speakArabic(shadowingBank[shadowIndex], 0.65)}
                className="px-4 py-2 rounded-xl bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold cursor-pointer"
              >
                🐢 نطق بطيء للترديد
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() =>
                isListening
                  ? stopSpeechRecognition()
                  : startEphemeralSpeechRecognition((t) => setShadowTranscript(t))
              }
              className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                isListening
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'bg-sky-600 hover:bg-sky-700 text-white'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{isListening ? 'إيقاف الميكروفون' : 'ترديد بالميكروفون (لا يُسجَّل)'}</span>
            </button>
            <input
              type="text"
              value={shadowTranscript}
              onChange={(e) => setShadowTranscript(e.target.value)}
              placeholder="النص المنطوق يظهر هنا (أو اكتبه للتحقق)..."
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-amiri"
            />
            <button
              type="button"
              onClick={handleCheckShadowing}
              disabled={!shadowTranscript.trim()}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer"
            >
              تحقق
            </button>
          </div>

          {shadowResult && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <p className="font-black text-sm text-emerald-900">
                دقة الترديد: {shadowResult.accuracyPercent}%
              </p>
              <div className="flex flex-wrap gap-2">
                {shadowResult.wordResults.map((w, i) => (
                  <span
                    key={i}
                    className={`px-2.5 py-1 rounded-lg text-sm font-amiri font-bold border ${
                      w.status === 'matched'
                        ? 'bg-emerald-100 border-emerald-300 text-emerald-950'
                        : 'bg-rose-100 border-rose-300 text-rose-950'
                    }`}
                  >
                    {w.target}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Interactive Fusha Conversation */}
      {activeActivity === 'conversation' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-black text-slate-900 text-lg flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-emerald-600" />
            <span>المحادثة التفاعلية بالفصحى (معلم Arabicksa الذكي)</span>
          </h3>
          <p className="text-xs text-slate-500">
            تحدث أو اكتب جملة بالعربية الفصحى؛ سيشجعك المعلم، يصحح الأخطاء بلطف، ويقترح جملة ترديد صوتية.
          </p>

          <form onSubmit={handleSendConversation} className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() =>
                isListening
                  ? stopSpeechRecognition()
                  : startEphemeralSpeechRecognition((t) => setConvInput(t))
              }
              className={`px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                isListening ? 'bg-rose-600 text-white' : 'bg-sky-600 text-white'
              }`}
            >
              <Mic className="w-4 h-4" />
              <span>{isListening ? 'جارٍ الاستماع...' : 'تحدث'}</span>
            </button>
            <input
              type="text"
              value={convInput}
              onChange={(e) => setConvInput(e.target.value)}
              placeholder="مثال: ذَهَبْتُ أَنَا وَأَخِي إِلَى الْمَكْتَبَةِ..."
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <button
              type="submit"
              disabled={convLoading || !convInput.trim()}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer"
            >
              {convLoading ? 'جارٍ الرد...' : 'إرسال للمعلم'}
            </button>
          </form>

          {convResponse && (
            <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3">
              {convResponse.error ? (
                <p className="text-xs font-bold text-rose-700">{convResponse.error}</p>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-base font-amiri font-bold text-emerald-950">
                      {convResponse.replyArabic}
                    </p>
                    <button
                      type="button"
                      onClick={() => audioManager.speakArabic(convResponse.replyArabic || '', 0.9)}
                      className="p-2 rounded-xl bg-white border border-emerald-200 text-emerald-700 shrink-0 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                  {convResponse.correctionNote && (
                    <p className="text-xs text-slate-700">
                      <strong>ملاحظة التصحيح:</strong> {convResponse.correctionNote}
                    </p>
                  )}
                  {convResponse.shadowingSentence && (
                    <div className="p-3 rounded-xl bg-white border border-emerald-200 flex items-center justify-between gap-2">
                      <span className="text-sm font-amiri font-bold text-slate-900">
                        ردّد خلفي: {convResponse.shadowingSentence}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          audioManager.speakArabic(convResponse.shadowingSentence || '', 0.85)
                        }
                        className="px-3 py-1 rounded-lg bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        اسمع
                      </button>
                    </div>
                  )}
                  {convResponse.frenchHint && (
                    <p className="text-xs text-sky-900 bg-sky-50 p-2.5 rounded-xl border border-sky-200" dir="ltr">
                      <strong>FR:</strong> {convResponse.frenchHint}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. Reading Aloud */}
      {activeActivity === 'reading_aloud' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-black text-slate-900 text-lg flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-emerald-600" />
            <span>القراءة الجهرية وتصحيح الأخطاء</span>
          </h3>
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-600 block">الجملة المستهدفة (يمكنك تعديلها):</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={readingTarget}
                onChange={(e) => setReadingTarget(e.target.value)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 font-amiri text-lg font-bold"
              />
              <button
                type="button"
                onClick={() => audioManager.speakArabic(readingTarget, 0.9)}
                className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-black cursor-pointer"
              >
                نطق نموذجي
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() =>
                isListening
                  ? stopSpeechRecognition()
                  : startEphemeralSpeechRecognition((t) => setReadingTranscript(t))
              }
              className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                isListening ? 'bg-rose-600 text-white' : 'bg-sky-600 text-white'
              }`}
            >
              <Mic className="w-4 h-4" />
              <span>{isListening ? 'جارٍ القراءة...' : 'ابدأ القراءة بالميكروفون'}</span>
            </button>
            <input
              type="text"
              value={readingTranscript}
              onChange={(e) => setReadingTranscript(e.target.value)}
              placeholder="ما تم التقاطه من القراءة..."
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-amiri"
            />
            <button
              type="button"
              onClick={handleCheckReadingAloud}
              disabled={!readingTranscript.trim()}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer"
            >
              تحليل الأخطاء
            </button>
          </div>

          {readingEvaluation && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <p className="font-black text-sm text-slate-900">
                نسبة الإتقان: {readingEvaluation.accuracyPercent}%
              </p>
              <div className="flex flex-wrap gap-2">
                {readingEvaluation.wordResults.map((w, i) => (
                  <span
                    key={i}
                    className={`px-3 py-1 rounded-xl text-base font-amiri font-bold border ${
                      w.status === 'matched'
                        ? 'bg-emerald-100 border-emerald-300 text-emerald-950'
                        : 'bg-rose-100 border-rose-300 text-rose-950'
                    }`}
                  >
                    {w.target}
                  </span>
                ))}
              </div>
              {readingEvaluation.detectedDifficulties.length > 0 && (
                <p className="text-xs text-rose-800 font-bold">
                  صعوبات مكتشفة: {readingEvaluation.detectedDifficulties.join(' • ')}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. Word to Letters & Syllables Breakdown */}
      {activeActivity === 'syllables' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5">
          <h3 className="font-black text-slate-900 text-lg flex items-center gap-2">
            <Layers className="w-5 h-5 text-emerald-600" />
            <span>تحليل الكلمات إلى حروف ومقاطع صوتية (محلي بدون تكلفة)</span>
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={wordToAnalyze}
              onChange={(e) => setWordToAnalyze(e.target.value)}
              placeholder="اكتب أي كلمة عربية بالتشكيل..."
              className="flex-1 min-w-[200px] px-4 py-2.5 rounded-xl border border-slate-300 font-amiri text-xl font-bold"
            />
            {['مَدْرَسَتُنَا', 'عُصْفُورٌ', 'يَلْعَبُونَ', 'الشَّمْسُ', 'مُعَلِّمٌ'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setWordToAnalyze(sample)}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-emerald-50 text-sm font-amiri font-bold cursor-pointer"
              >
                {sample}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <p className="text-xs font-black text-emerald-800">المقاطع الصوتية (انقر لسماع المقطع):</p>
            <div className="flex flex-wrap gap-2">
              {breakdown.syllables.map((syl, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => audioManager.speakArabic(syl, 0.75)}
                  className="px-5 py-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border-2 border-emerald-300 text-2xl font-amiri font-bold text-emerald-950 cursor-pointer"
                >
                  {syl}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-3 border-t border-slate-100">
            <p className="text-xs font-black text-sky-800">تفكيك الحروف والحركات:</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {breakdown.letters.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => audioManager.speakArabic(item.combined, 0.75)}
                  className="p-3 rounded-2xl bg-slate-50 hover:bg-sky-50 border border-slate-200 text-center cursor-pointer"
                >
                  <div className="text-2xl font-amiri font-bold text-slate-900">{item.combined}</div>
                  <div className="text-[10px] font-bold text-sky-700 mt-1">{item.labelAr}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. Vowels, Tanween, Sukoon & Shadda */}
      {activeActivity === 'vowels' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5">
          <h3 className="font-black text-slate-900 text-lg flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-500" />
            <span>التدرب على الحركات القصيرة والطويلة والتنوين والسكون والشدة</span>
          </h3>

          <div className="flex flex-wrap gap-2">
            {VOWELS_DRILLS_BANK.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedVowelDrill(d)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer border ${
                  selectedVowelDrill.id === d.id
                    ? 'bg-emerald-700 text-white border-emerald-800'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {d.title}
              </button>
            ))}
          </div>

          <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
            <p className="text-xs font-bold text-amber-950">{selectedVowelDrill.ruleTip}</p>
            <div className="flex flex-wrap gap-3">
              {selectedVowelDrill.examples.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => audioManager.speakArabic(ex, 0.8)}
                  className="px-4 py-2.5 rounded-2xl bg-white hover:bg-emerald-50 border border-amber-300 text-xl font-amiri font-bold text-slate-900 flex items-center gap-2 cursor-pointer"
                >
                  <span>{ex}</span>
                  <Volume2 className="w-4 h-4 text-emerald-700" />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={async () => {
                await recordLearningActivity({
                  activityType: 'vowels_drills',
                  track: profile?.preferredTrack || 'saudi',
                  titleAr: selectedVowelDrill.title,
                  scorePercent: 100,
                  durationMinutes: 2,
                  difficultWords: [],
                  masteredWords: selectedVowelDrill.examples,
                  weakSkills: [],
                  usedGeminiApi: false,
                });
                notifySaved('تم توثيق إتمام تدريب الحركات!');
              }}
              className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-black cursor-pointer"
            >
              توثيق إتمام التدريب ✓
            </button>
          </div>
        </div>
      )}

      {/* 6. Minimal Pairs Discrimination */}
      {activeActivity === 'minimal_pairs' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-black text-slate-900 text-lg flex items-center gap-2">
              <Activity className="w-5 h-5 text-emerald-600" />
              <span>التمييز بين الأصوات المتقاربة ({currentPair.pairTitle})</span>
            </h3>
            <button
              type="button"
              onClick={() => {
                setPairIdx((i) => (i + 1) % MINIMAL_PAIRS_BANK.length);
                setTargetPairWord(Math.random() > 0.5 ? 'A' : 'B');
                setPairFeedback('');
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-bold cursor-pointer"
            >
              الزوج التالي
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-sky-50 border border-sky-200 text-center space-y-3">
            <p className="text-xs font-bold text-sky-900">استمع للصوت ثم اختر الكلمة الصحيحة التي سمعتها:</p>
            <button
              type="button"
              onClick={() =>
                audioManager.speakArabic(
                  targetPairWord === 'A' ? currentPair.wordA : currentPair.wordB,
                  0.82
                )
              }
              className="px-5 py-3 rounded-2xl bg-sky-700 hover:bg-sky-800 text-white font-black text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>تشغيل الكلمة الصوتية</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(['A', 'B'] as const).map((choice) => {
              const word = choice === 'A' ? currentPair.wordA : currentPair.wordB;
              const meaning = choice === 'A' ? currentPair.meaningA : currentPair.meaningB;
              return (
                <button
                  key={choice}
                  type="button"
                  onClick={async () => {
                    const correct = choice === targetPairWord;
                    setPairFeedback(
                      correct
                        ? `أحسنت! الإجابة صحيحة: ${word} (${meaning})`
                        : `حاول مرة أخرى! الكلمة الصحيحة كانت: ${
                            targetPairWord === 'A' ? currentPair.wordA : currentPair.wordB
                          }`
                    );
                    await recordLearningActivity({
                      activityType: 'minimal_pairs',
                      track: profile?.preferredTrack || 'saudi',
                      titleAr: currentPair.skillName,
                      scorePercent: correct ? 100 : 40,
                      durationMinutes: 1,
                      difficultWords: correct ? [] : [currentPair.wordA, currentPair.wordB],
                      masteredWords: correct ? [word] : [],
                      weakSkills: correct ? [] : [currentPair.skillName],
                      usedGeminiApi: false,
                    });
                  }}
                  className="p-5 rounded-2xl bg-slate-50 hover:bg-emerald-50 border-2 border-slate-200 hover:border-emerald-400 text-center space-y-1 cursor-pointer"
                >
                  <div className="text-3xl font-amiri font-bold text-slate-900">{word}</div>
                  <div className="text-xs text-slate-500">{meaning}</div>
                </button>
              );
            })}
          </div>

          {pairFeedback && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
              {pairFeedback}
            </div>
          )}
        </div>
      )}

      {/* 7. Reading Fluency Pacing */}
      {activeActivity === 'fluency' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="font-black text-slate-900 text-lg flex items-center gap-2">
              <Timer className="w-5 h-5 text-emerald-600" />
              <span>تنمية الطلاقة القرائية ({currentFluency.level})</span>
            </h3>
            <button
              type="button"
              onClick={() => {
                setFluencyIdx((i) => (i + 1) % FLUENCY_PASSAGES_BANK.length);
                setFluencyStartMs(null);
                setFluencyWpm(null);
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-bold cursor-pointer"
            >
              تغيير النص
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <p className="text-xs font-bold text-emerald-800">{currentFluency.title}</p>
            <p className="text-xl sm:text-2xl font-amiri leading-loose font-bold text-slate-900">
              {currentFluency.text}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => audioManager.speakArabic(currentFluency.text, 0.92)}
              className="px-4 py-2.5 rounded-xl bg-white border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>سماع النموذج</span>
            </button>

            {!fluencyStartMs ? (
              <button
                type="button"
                onClick={() => {
                  setFluencyWpm(null);
                  setFluencyStartMs(Date.now());
                }}
                className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-black cursor-pointer"
              >
                ابدأ مؤقت القراءة ⏱️
              </button>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  const elapsedMin = Math.max(0.1, (Date.now() - fluencyStartMs) / 60000);
                  const words = currentFluency.text.split(/\s+/).filter(Boolean).length;
                  const wpm = Math.round(words / elapsedMin);
                  setFluencyWpm(wpm);
                  setFluencyStartMs(null);
                  const score = Math.min(100, Math.round((wpm / currentFluency.targetWpm) * 100));
                  await recordLearningActivity({
                    activityType: 'fluency',
                    track: profile?.preferredTrack || 'saudi',
                    titleAr: `طلاقة قرائية: ${currentFluency.title}`,
                    scorePercent: score,
                    durationMinutes: 2,
                    difficultWords: [],
                    masteredWords: [],
                    weakSkills: score < 80 ? ['السرعة والطلاقة القرائية'] : [],
                    usedGeminiApi: false,
                  });
                }}
                className="px-5 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-black animate-pulse cursor-pointer"
              >
                أنهيت القراءة! احسب السرعة
              </button>
            )}

            {fluencyWpm !== null && (
              <span className="px-4 py-2 rounded-xl bg-emerald-100 text-emerald-950 text-xs font-black">
                سرعتك: {fluencyWpm} كلمة / دقيقة (الهدف: {currentFluency.targetWpm})
              </span>
            )}
          </div>
        </div>
      )}

      {/* 8. Interactive Dictation */}
      {activeActivity === 'dictation' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-black text-slate-900 text-lg flex items-center gap-2">
              <PenLine className="w-5 h-5 text-emerald-600" />
              <span>الإملاء التفاعلي الذكي ({dictIdx + 1} / {dictationWords.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => {
                setDictIdx((i) => (i + 1) % dictationWords.length);
                setDictInput('');
                setDictResult(null);
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-bold cursor-pointer"
            >
              الكلمة التالية
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-bold text-amber-950">استمع جيداً للكلمة أو الجملة ثم اكتبها غيباً في المربع أدناه:</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => audioManager.speakArabic(dictationWords[dictIdx], 0.85)}
                className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>نطق الإملاء</span>
              </button>
              <button
                type="button"
                onClick={() => audioManager.speakArabic(dictationWords[dictIdx], 0.6)}
                className="px-3 py-2 rounded-xl bg-white border border-amber-300 text-amber-950 text-xs font-bold cursor-pointer"
              >
                🐢 ببطء
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={dictInput}
              onChange={(e) => setDictInput(e.target.value)}
              placeholder="اكتب ما سمعته هنا..."
              className="flex-1 px-4 py-3 rounded-xl border border-slate-300 font-amiri text-xl font-bold"
            />
            <button
              type="button"
              onClick={handleCheckDictation}
              className="px-6 py-3 rounded-xl bg-emerald-700 text-white text-xs font-black cursor-pointer"
            >
              تصحيح الإملاء
            </button>
          </div>

          {dictResult && (
            <div
              className={`p-4 rounded-2xl border text-xs font-bold ${
                dictResult.isExact
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-rose-50 border-rose-200 text-rose-950'
              }`}
            >
              {dictResult.feedbackAr}
            </div>
          )}
        </div>
      )}

      {/* 9. Diagnostic Assessment */}
      {activeActivity === 'diagnostic' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5">
          <h3 className="font-black text-slate-900 text-lg flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-emerald-600" />
            <span>الاختبار التشخيصي السريع (تحديد المهارات بدقة)</span>
          </h3>

          <div className="space-y-4">
            {DIAGNOSTIC_QUESTIONS_BANK.map((q, qIdx) => (
              <div key={q.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-sm text-slate-900 font-amiri">
                    {qIdx + 1}. {q.question}
                  </p>
                  <button
                    type="button"
                    onClick={() => audioManager.speakArabic(q.question, 0.9)}
                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-emerald-700 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, optIdx) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setDiagAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                      className={`p-2.5 rounded-xl text-xs font-bold text-right border cursor-pointer ${
                        diagAnswers[q.id] === optIdx
                          ? 'bg-emerald-700 text-white border-emerald-800'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleSubmitDiagnostic}
            className="px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs cursor-pointer"
          >
            اعتماد النتيجة التشخيصية
          </button>

          {diagSummary && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1.5 text-xs">
              <p className="font-black text-emerald-950 text-sm">
                النتيجة: {diagSummary.scorePercent}%
              </p>
              <p className="text-slate-700">
                المهارات التي تحتاج دعماً:{' '}
                <strong>
                  {diagSummary.weakSkills.length > 0
                    ? diagSummary.weakSkills.join('، ')
                    : 'أداء ممتاز في جميع مهارات الاختبار!'}
                </strong>
              </p>
            </div>
          )}
        </div>
      )}

      {/* 10. Individual Support Plan */}
      {activeActivity === 'support_plan' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-black text-slate-900 text-lg flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-emerald-600" />
                <span>توليد خطة دعم فردية حسب أخطاء المتعلم (٥ أيام)</span>
              </h3>
              <p className="text-xs text-slate-500">
                تبني خطة مخصصة بالذكاء الاصطناعي استناداً إلى كلماتك الصعبة ونتائج الإملاء الحقيقية.
              </p>
            </div>
            <button
              type="button"
              disabled={planLoading}
              onClick={handleGenerateSupportPlan}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${planLoading ? 'animate-spin' : ''}`} />
              <span>{planLoading ? 'جارٍ إعداد الخطة...' : 'توليد خطة الدعم الفردية'}</span>
            </button>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
            الكلمات الصعبة المرصودة حالياً:{' '}
            <strong>
              {progress.difficultWords.length > 0
                ? progress.difficultWords.join('، ')
                : 'لا توجد كلمات متعثرة بعد (ستنشئ خطة تعزيز قرائي)'}
            </strong>
          </div>

          {supportPlan?.error && (
            <div className="p-3 rounded-xl bg-rose-50 text-rose-800 text-xs font-bold">
              {supportPlan.error}
            </div>
          )}

          {supportPlan && !supportPlan.error && (
            <div className="space-y-4 p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-black text-emerald-950 text-base">{supportPlan.summaryTitle}</h4>
                <span className="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black">
                  المهارة المستهدفة: {supportPlan.focusSkill}
                </span>
              </div>
              <p className="text-xs text-emerald-900">{supportPlan.encouragementMessage}</p>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                {supportPlan.dailySteps?.map((step, i) => (
                  <div key={i} className="p-3 rounded-xl bg-white border border-emerald-200 space-y-2">
                    <div className="flex items-center justify-between text-xs font-black text-emerald-800">
                      <span>{step.day}</span>
                      <span>{step.minutes} د</span>
                    </div>
                    <p className="text-xs text-slate-700 font-bold">{step.goal}</p>
                    <div className="flex flex-wrap gap-1">
                      {step.exerciseWords?.map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => audioManager.speakArabic(w, 0.85)}
                          className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 text-xs font-amiri font-bold cursor-pointer"
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 11. Difficult Words Review Deck */}
      {activeActivity === 'review_words' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-black text-slate-900 text-lg flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500" />
            <span>مراجعة الكلمات التي لم يتقنها الطفل ({progress.difficultWords.length})</span>
          </h3>

          {progress.difficultWords.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
              <p className="text-sm font-bold text-slate-700">لا توجد كلمات متعثرة مسجلة حالياً!</p>
              <p className="text-xs text-slate-500">
                عند حدوث أي خطأ في القراءة الجهرية أو الإملاء أو الاختبار التشخيصي، ستُضاف الكلمة هنا تلقائياً لمراجعتها وإتقانها.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {progress.difficultWords.map((word) => (
                <div
                  key={word}
                  className="p-4 rounded-2xl bg-rose-50/60 border border-rose-200 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-2xl font-amiri font-bold text-slate-900">{word}</p>
                    <p className="text-[10px] text-slate-500">
                      المقاطع: {segmentWordToLettersAndSyllables(word).syllables.join(' - ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => audioManager.speakArabic(word, 0.8)}
                      className="p-2 rounded-xl bg-white border border-rose-200 text-emerald-700 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await recordLearningActivity({
                          activityType: 'review_words',
                          track: profile?.preferredTrack || 'saudi',
                          titleAr: `إتقان كلمة: ${word}`,
                          scorePercent: 100,
                          durationMinutes: 1,
                          difficultWords: [],
                          masteredWords: [word],
                          weakSkills: [],
                          usedGeminiApi: false,
                        });
                        notifySaved(`أحسنت! تم نقل «${word}» إلى قائمة الكلمات المتقنة.`);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-700 text-white text-[11px] font-black cursor-pointer"
                    >
                      أتقنتها ✓
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
