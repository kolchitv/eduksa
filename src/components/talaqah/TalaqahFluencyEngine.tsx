import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Crown,
  Ear,
  Eye,
  Flame,
  Grid,
  HelpCircle,
  Layers,
  Lock,
  Play,
  RefreshCw,
  Repeat,
  RotateCcw,
  Sparkles,
  Square,
  Timer,
  TrainFront,
  TrendingUp,
  Volume2,
  Zap,
} from 'lucide-react';
import { Lesson } from '../../types/curriculum';
import { audioManager } from '../../utils/audio';
import { segmentWordToLettersAndSyllables } from '../../utils/arabicPhonicsEngine';
import { SaudiCurriculumLessonContext } from '../../utils/saudiCurriculumEngine';
import {
  buildCumulativeReadingPyramid,
  buildWordFamiliesForContext,
  CONFUSABLE_PAIRS_BANK,
  formatTextByTashkeelLevel,
  TashkeelDisplayMode,
} from '../../utils/talaqahEngine';

export type FluencyStageId =
  | 'sounds'
  | 'syllables'
  | 'words'
  | 'phrases'
  | 'sentences'
  | 'texts'
  | 'comprehension';

export const TALAQAH_SEVEN_STAGES: Array<{
  id: FluencyStageId;
  order: number;
  label: string;
}> = [
  { id: 'sounds', order: 1, label: 'الأصوات' },
  { id: 'syllables', order: 2, label: 'المقاطع' },
  { id: 'words', order: 3, label: 'الكلمات' },
  { id: 'phrases', order: 4, label: 'العبارات' },
  { id: 'sentences', order: 5, label: 'الجمل' },
  { id: 'texts', order: 6, label: 'النصوص' },
  { id: 'comprehension', order: 7, label: 'الفهم القرائي' },
];

export type FluencyActivityId =
  | 'vowel_street'
  | 'syllable_train'
  | 'flashcards'
  | 'word_grid'
  | 'word_families'
  | 'confusable_words'
  | 'phrase_reading'
  | 'reading_pyramid'
  | 'model_reading'
  | 'echo_reading'
  | 'synced_reading'
  | 'repeated_reading'
  | 'independent_reading'
  | 'minute_challenge'
  | 'expressive_reading'
  | 'comprehension';

export const FLUENCY_STATIONS: Array<{
  id: FluencyActivityId;
  stage: FluencyStageId;
  title: string;
  badge: string;
  freeAllowed: boolean;
}> = [
  { id: 'vowel_street', stage: 'sounds', title: '١. شارع الأصوات القصيرة والطويلة', badge: 'مجاني', freeAllowed: true },
  { id: 'syllable_train', stage: 'syllables', title: '٢. قطار المقاطع والدمج الصوتي', badge: 'مجاني', freeAllowed: true },
  { id: 'flashcards', stage: 'words', title: '٣. بطاقات الكلمات الخاطفة', badge: 'مجاني', freeAllowed: true },
  { id: 'word_grid', stage: 'words', title: '٤. شبكة الكلمات', badge: 'مميز', freeAllowed: false },
  { id: 'word_families', stage: 'words', title: '٥. عائلات الكلمات', badge: 'مميز', freeAllowed: false },
  { id: 'confusable_words', stage: 'words', title: '٦. المتشابهات صوتياً وبصرياً', badge: 'مميز', freeAllowed: false },
  { id: 'phrase_reading', stage: 'phrases', title: '٧. قراءة العبارات المتصلة', badge: 'مجاني', freeAllowed: true },
  { id: 'reading_pyramid', stage: 'sentences', title: '٨. هرم القراءة التراكمي', badge: 'مميز', freeAllowed: false },
  { id: 'model_reading', stage: 'sentences', title: '٩. القراءة النموذجية للجمل', badge: 'مجاني', freeAllowed: true },
  { id: 'echo_reading', stage: 'sentences', title: '١٠. القراءة بالصدى', badge: 'مميز', freeAllowed: false },
  { id: 'synced_reading', stage: 'texts', title: '١١. القراءة المتزامنة مع الصوت', badge: 'مميز', freeAllowed: false },
  { id: 'repeated_reading', stage: 'texts', title: '١٢. القراءة المتكررة', badge: 'مميز', freeAllowed: false },
  { id: 'independent_reading', stage: 'texts', title: '١٣. القراءة المستقلة', badge: 'مميز', freeAllowed: false },
  { id: 'minute_challenge', stage: 'texts', title: '١٤. تحدي الدقيقة (الدقة أولاً)', badge: 'مميز', freeAllowed: false },
  { id: 'expressive_reading', stage: 'texts', title: '١٥. القراءة التعبيرية', badge: 'مميز', freeAllowed: false },
  { id: 'comprehension', stage: 'comprehension', title: '١٦. أسئلة الفهم القرائي', badge: 'مميز', freeAllowed: false },
];

interface TalaqahFluencyEngineProps {
  ctx: SaudiCurriculumLessonContext;
  lesson: Lesson;
  tashkeelLevel: TashkeelDisplayMode;
  onChangeTashkeelLevel: (lvl: TashkeelDisplayMode) => void;
  hasPremiumAccess: boolean;
  onOpenPricing: () => void;
  onActivityCompleted: (params: {
    activityId: FluencyActivityId;
    titleAr: string;
    accuracyPercent: number;
    wcpm?: number;
    wordsPracticed: string[];
    difficultWords?: string[];
  }) => void;
  completedActivityIds: string[];
}

export const TalaqahFluencyEngine: React.FC<TalaqahFluencyEngineProps> = ({
  ctx,
  lesson,
  tashkeelLevel,
  onChangeTashkeelLevel,
  hasPremiumAccess,
  onOpenPricing,
  onActivityCompleted,
  completedActivityIds,
}) => {
  const [activeId, setActiveId] = useState<FluencyActivityId>('vowel_street');

  const mainText = useMemo(
    () => (ctx.targetSentences.join(' ') || lesson.text || lesson.title).trim(),
    [ctx.targetSentences, lesson.text, lesson.title]
  );

  const displayedText = useMemo(
    () => formatTextByTashkeelLevel(mainText, tashkeelLevel),
    [mainText, tashkeelLevel]
  );

  const primaryLetter = ctx.targetLetters[0] || ctx.allowedDecodingLetters[0] || 'م';

  // --- 1. Vowel Street State ---
  const [selectedStreetLetter, setSelectedStreetLetter] = useState<string>(primaryLetter);
  useEffect(() => {
    setSelectedStreetLetter(primaryLetter);
  }, [primaryLetter]);

  // --- 2. Syllable Train State ---
  const decodableWords = ctx.decodableTargetWords.map((w) => w.word);
  const [trainIdx, setTrainIdx] = useState(0);
  const activeTrainWord = decodableWords[trainIdx] || ctx.targetWords[0]?.word || 'بَلَدُ';
  const trainSyllables = segmentWordToLettersAndSyllables(activeTrainWord).syllables;

  // --- 3. Flashcards State ---
  const flashWords = ctx.targetWords.map((w) => w.word);
  const [flashIdx, setFlashIdx] = useState(0);
  const [flashHidden, setFlashHidden] = useState(false);
  const [flashSpeedMs, setFlashSpeedMs] = useState(2200);
  const [flashKnown, setFlashKnown] = useState<string[]>([]);
  const [flashNeedReview, setFlashNeedReview] = useState<string[]>([]);

  useEffect(() => {
    if (activeId !== 'flashcards') return;
    setFlashHidden(false);
    const t = window.setTimeout(() => setFlashHidden(true), flashSpeedMs);
    return () => window.clearTimeout(t);
  }, [activeId, flashIdx, flashSpeedMs]);

  // --- 4. Word Grid State ---
  const gridWords = useMemo(() => {
    const base = flashWords.slice(0, 9);
    while (base.length < 6) {
      base.push(CONFUSABLE_PAIRS_BANK[base.length % CONFUSABLE_PAIRS_BANK.length].a);
    }
    return base.slice(0, 9);
  }, [flashWords]);
  const [gridTargetIdx, setGridTargetIdx] = useState(0);
  const [gridFeedback, setGridFeedback] = useState('');

  // --- 5. Word Families ---
  const wordFamilies = useMemo(() => buildWordFamiliesForContext(ctx), [ctx]);

  // --- 6. Confusable Pairs ---
  const [pairIdx, setPairIdx] = useState(0);
  const [pairTarget, setPairTarget] = useState<'a' | 'b'>('a');
  const [pairResult, setPairResult] = useState('');

  // --- 6b. Phrase Reading Stage ---
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [masteredPhrases, setMasteredPhrases] = useState<string[]>([]);

  // --- 7. Reading Pyramid ---
  const [sentenceIdx, setSentenceIdx] = useState(0);
  const currentSentence = ctx.targetSentences[sentenceIdx] || mainText;
  const pyramidRows = useMemo(
    () => buildCumulativeReadingPyramid(formatTextByTashkeelLevel(currentSentence, tashkeelLevel)),
    [currentSentence, tashkeelLevel]
  );

  // --- 9. Echo Reading ---
  const [echoIdx, setEchoIdx] = useState(0);

  // --- 10. Synced Choral Reading ---
  const syncWords = useMemo(
    () => displayedText.split(/\s+/).filter(Boolean).slice(0, 28),
    [displayedText]
  );
  const [syncCursor, setSyncCursor] = useState(-1);
  const syncTimerRef = useRef<number | null>(null);

  const stopSyncedReading = () => {
    if (syncTimerRef.current) {
      window.clearInterval(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    audioManager.stopSpeaking();
    setSyncCursor(-1);
  };

  useEffect(() => {
    return () => {
      if (syncTimerRef.current) window.clearInterval(syncTimerRef.current);
    };
  }, []);

  const startSyncedReading = () => {
    stopSyncedReading();
    const joined = syncWords.join(' ');
    audioManager.speakArabic(joined, 0.72);
    let idx = 0;
    setSyncCursor(0);
    syncTimerRef.current = window.setInterval(() => {
      idx++;
      if (idx >= syncWords.length) {
        if (syncTimerRef.current) window.clearInterval(syncTimerRef.current);
        syncTimerRef.current = null;
        setSyncCursor(-1);
      } else {
        setSyncCursor(idx);
      }
    }, 620);
  };

  // --- 11. Repeated Reading (Same Passage Attempts 1..3) ---
  const [repAttempts, setRepAttempts] = useState<Array<{ attempt: number; seconds: number; wcpm: number }>>([]);
  const [repStartMs, setRepStartMs] = useState<number | null>(null);

  // --- 13. One-Minute Challenge (Accuracy-Before-Speed) ---
  const minuteWords = useMemo(() => displayedText.split(/\s+/).filter(Boolean), [displayedText]);
  const [minRunning, setMinRunning] = useState(false);
  const [minSecondsLeft, setMinSecondsLeft] = useState(60);
  const [minWordsRead, setMinWordsRead] = useState(0);
  const [minErrorsMarked, setMinErrorsMarked] = useState(0);
  const minTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!minRunning) return;
    minTimerRef.current = window.setInterval(() => {
      setMinSecondsLeft((s) => {
        if (s <= 1) {
          setMinRunning(false);
          if (minTimerRef.current) window.clearInterval(minTimerRef.current);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => {
      if (minTimerRef.current) window.clearInterval(minTimerRef.current);
    };
  }, [minRunning]);

  // --- 15. Comprehension Questions ---
  const [compAnswers, setCompAnswers] = useState<Record<string, number>>({});

  const activeStationMeta = FLUENCY_STATIONS.find((s) => s.id === activeId)!;
  const isLocked = !hasPremiumAccess && !activeStationMeta.freeAllowed;

  return (
    <div className="space-y-5" dir="rtl">
      {/* Curriculum Context + Gradual Diacritic Control Strip */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-emerald-200 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900">
                {ctx.gradeName} • {ctx.unitTitle}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-900">
                {ctx.lessonTitle}
              </span>
              {ctx.allowedDecodingLetters.length > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-950">
                  الحروف المسموحة لفك الرموز حتى الآن ({ctx.allowedDecodingLetters.length}):{' '}
                  {ctx.allowedDecodingLetters.join('، ')}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-1.5">
              <strong>{ctx.bookEdition}</strong> — {ctx.academicYear} ({ctx.termLabel})
            </p>
          </div>

          {/* Progressive Tashkeel Toggle */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200 shrink-0">
            <span className="text-[11px] font-bold text-slate-600 px-2">الضبط بالشكل:</span>
            {[
              { id: 'full' as TashkeelDisplayMode, label: 'تشكيل كامل' },
              { id: 'partial' as TashkeelDisplayMode, label: 'تخفيف تدريجي' },
              { id: 'none' as TashkeelDisplayMode, label: 'بدون تشكيل' },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => onChangeTashkeelLevel(mode.id)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black cursor-pointer transition-all ${
                  tashkeelLevel === mode.id
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 7-Stage Pedagogical Progression Strip */}
      <div className="bg-gradient-to-l from-emerald-50 via-teal-50 to-amber-50 rounded-3xl p-4 border border-emerald-200 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs sm:text-sm font-black text-emerald-950">
            التدرج التربوي للطلاقة (اضغط على المرحلة للانتقال المباشر):
          </h4>
          <span className="text-[11px] font-bold text-emerald-800">
            المرحلة الحالية: {TALAQAH_SEVEN_STAGES.find((st) => st.id === activeStationMeta.stage)?.label}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {TALAQAH_SEVEN_STAGES.map((stage, sIdx) => {
            const isCurrentStage = activeStationMeta.stage === stage.id;
            return (
              <React.Fragment key={stage.id}>
                <button
                  type="button"
                  onClick={() => {
                    const firstInStage = FLUENCY_STATIONS.find((x) => x.stage === stage.id);
                    if (firstInStage) {
                      stopSyncedReading();
                      setActiveId(firstInStage.id);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                    isCurrentStage
                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                      : 'bg-white text-slate-800 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  {stage.order}. {stage.label}
                </button>
                {sIdx < TALAQAH_SEVEN_STAGES.length - 1 && (
                  <span className="text-emerald-600 font-black text-xs select-none">←</span>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* 16 Stations Selector */}
      <div className="bg-white rounded-3xl p-4 border border-slate-200 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-black text-slate-900">
            أنشطة محرك الطلاقة القرائية (١٦ محطة عبر المراحل الـ ٧)
          </h4>
          <span className="text-xs font-bold text-emerald-800">
            منجز: {completedActivityIds.length} / {FLUENCY_STATIONS.length}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {FLUENCY_STATIONS.map((st) => {
            const active = activeId === st.id;
            const locked = !hasPremiumAccess && !st.freeAllowed;
            const done = completedActivityIds.includes(st.id);
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  stopSyncedReading();
                  setActiveId(st.id);
                }}
                className={`p-2.5 rounded-2xl text-right border transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                  active
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                    : done
                    ? 'bg-emerald-50 text-emerald-950 border-emerald-200 hover:bg-emerald-100'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded-full font-black ${
                      active
                        ? 'bg-amber-400 text-slate-950'
                        : st.freeAllowed
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {st.badge}
                  </span>
                  {locked ? (
                    <Lock className="w-3.5 h-3.5 text-amber-500" />
                  ) : done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  ) : null}
                </div>
                <span className="text-[11px] font-bold leading-snug">{st.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Active Station Panel */}
      {isLocked ? (
        <div className="bg-gradient-to-br from-slate-900 to-emerald-950 text-white rounded-3xl p-8 text-center border border-amber-400/40 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-400 text-slate-950 mx-auto flex items-center justify-center">
            <Crown className="w-7 h-7" />
          </div>
          <h4 className="text-xl font-black font-alexandria">{activeStationMeta.title}</h4>
          <p className="text-sm text-emerald-100 max-w-lg mx-auto leading-relaxed">
            هذا النشاط من مسار الطلاقة الشخصي المتكامل ضمن الباقة المميزة (٥ ريالات شهرياً أو ٤٩ ريالاً سنوياً). يمكنك تفعيل تجربة مجانية لمدة ٧ أيام بدون أي خصم تلقائي.
          </p>
          <button
            type="button"
            onClick={onOpenPricing}
            className="px-6 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm cursor-pointer shadow-lg"
          >
            عرض خطط الاشتراك والتجربة المجانية ٧ أيام
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
          {/* 1. VOWEL STREET */}
          {activeId === 'vowel_street' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-black text-slate-900">
                    شارع الأصوات القصيرة والطويلة (الحروف المدروسة فقط)
                  </h4>
                  <p className="text-xs text-slate-500">
                    قارن بين زمن الحركة القصيرة وزمن المد الطويل للحروف التي درسها الطالب في المنهاج.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(ctx.allowedDecodingLetters.length > 0
                    ? ctx.allowedDecodingLetters
                    : ['م', 'ب', 'ل', 'د']
                  ).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => {
                        setSelectedStreetLetter(ch);
                        audioManager.speakArabic(ch, 0.85);
                      }}
                      className={`w-9 h-9 rounded-xl font-amiri text-xl font-black border cursor-pointer ${
                        selectedStreetLetter === ch
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-emerald-50'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 space-y-3">
                  <span className="text-xs font-black text-sky-950 block">
                    حارة الأصوات القصيرة (حركة واحدة)
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: 'فتحة', txt: `${selectedStreetLetter}َ` },
                      { label: 'ضمة', txt: `${selectedStreetLetter}ُ` },
                      { label: 'كسرة', txt: `${selectedStreetLetter}ِ` },
                    ].map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => audioManager.speakArabic(s.txt, 0.85)}
                        className="p-4 rounded-2xl bg-white hover:bg-sky-100 border border-sky-300 text-center cursor-pointer"
                      >
                        <p className="text-4xl font-amiri font-black text-sky-950">{s.txt}</p>
                        <p className="text-[11px] font-bold text-slate-500 mt-1">{s.label}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
                  <span className="text-xs font-black text-amber-950 block">
                    حارة الأصوات الطويلة — المدود (حركتان)
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: 'مد بالألف', txt: `${selectedStreetLetter}َا` },
                      { label: 'مد بالواو', txt: `${selectedStreetLetter}ُو` },
                      { label: 'مد بالياء', txt: `${selectedStreetLetter}ِي` },
                    ].map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => audioManager.speakArabic(s.txt, 0.8)}
                        className="p-4 rounded-2xl bg-white hover:bg-amber-100 border border-amber-300 text-center cursor-pointer"
                      >
                        <p className="text-4xl font-amiri font-black text-amber-950">{s.txt}</p>
                        <p className="text-[11px] font-bold text-slate-500 mt-1">{s.label}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onActivityCompleted({
                    activityId: 'vowel_street',
                    titleAr: `شارع الأصوات لحرف (${selectedStreetLetter})`,
                    accuracyPercent: 100,
                    wordsPracticed: [
                      `${selectedStreetLetter}َ`,
                      `${selectedStreetLetter}ُ`,
                      `${selectedStreetLetter}ِ`,
                      `${selectedStreetLetter}َا`,
                    ],
                  })
                }
                className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black cursor-pointer"
              >
                حفظ إتقان شارع الأصوات ✓
              </button>
            </div>
          )}

          {/* 2. SYLLABLE TRAIN & PHONEMIC BLENDING */}
          {activeId === 'syllable_train' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <TrainFront className="w-5 h-5 text-emerald-700" />
                    <span>قطار المقاطع والدمج الصوتي (مبني من الحروف المدروسة)</span>
                  </h4>
                  <p className="text-xs text-slate-500">
                    اضغط كل عربة لسماع مقطعها، ثم اضغط قاطرة الدمج لقراءة الكلمة كاملة.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTrainIdx((p) => (p + 1) % Math.max(1, decodableWords.length))}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>كلمة تالية</span>
                </button>
              </div>

              <div className="p-5 rounded-2xl bg-gradient-to-l from-emerald-50 to-teal-50 border border-emerald-200 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    audioManager.speakArabic(activeTrainWord, 0.85);
                    onActivityCompleted({
                      activityId: 'syllable_train',
                      titleAr: `قطار الدمج (${activeTrainWord})`,
                      accuracyPercent: 100,
                      wordsPracticed: [activeTrainWord],
                    });
                  }}
                  className="px-5 py-4 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white shadow-md text-center cursor-pointer"
                >
                  <span className="text-[10px] block text-emerald-200 font-bold">قاطرة الكلمة المدمجة</span>
                  <span className="text-3xl font-amiri font-black">
                    {formatTextByTashkeelLevel(activeTrainWord, tashkeelLevel)}
                  </span>
                </button>

                <span className="text-2xl font-black text-emerald-700">=</span>

                {trainSyllables.map((syl, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => audioManager.speakArabic(syl, 0.72)}
                    className="px-5 py-4 rounded-2xl bg-amber-100 hover:bg-amber-200 border-2 border-amber-300 text-amber-950 text-center cursor-pointer shadow-xs"
                  >
                    <span className="text-[10px] block text-amber-800 font-bold">عربة {i + 1}</span>
                    <span className="text-3xl font-amiri font-black">{syl}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 3. FLASHCARDS */}
          {activeId === 'flashcards' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-black text-slate-900">
                    بطاقات الكلمات الخاطفة (الالتقاط البصري السريع)
                  </h4>
                  <p className="text-xs text-slate-500">
                    اقرأ الكلمة قبل اختفائها لبناء التعرف التلقائي دون تهجئة بطيئة.
                  </p>
                </div>
                <select
                  value={flashSpeedMs}
                  onChange={(e) => setFlashSpeedMs(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold"
                >
                  <option value={3000}>٣ ثوانٍ (هادئ)</option>
                  <option value={2200}>٢.٢ ثانية (متوسط)</option>
                  <option value={1200}>١.٢ ثانية (سريع)</option>
                </select>
              </div>

              <div className="p-8 rounded-3xl bg-slate-900 text-white text-center space-y-4">
                <p className="text-xs text-amber-300 font-bold">
                  بطاقة {flashIdx + 1} من {Math.max(1, flashWords.length)}
                </p>
                <div className="min-h-20 flex items-center justify-center">
                  {!flashHidden ? (
                    <span className="text-5xl font-amiri font-black text-white">
                      {formatTextByTashkeelLevel(flashWords[flashIdx] || 'أُسْرَتِي', tashkeelLevel)}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFlashHidden(false)}
                      className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <span>إظهار الكلمة مجدداً</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => audioManager.speakArabic(flashWords[flashIdx] || 'أُسْرَتِي', 0.85)}
                    className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
                  >
                    استمع لنطقها
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const w = flashWords[flashIdx] || 'أُسْرَتِي';
                      const nextKnown = Array.from(new Set([...flashKnown, w]));
                      setFlashKnown(nextKnown);
                      if (flashIdx + 1 >= flashWords.length) {
                        const acc = Math.round(
                          (nextKnown.length / Math.max(1, nextKnown.length + flashNeedReview.length)) * 100
                        );
                        onActivityCompleted({
                          activityId: 'flashcards',
                          titleAr: 'بطاقات الكلمات الخاطفة',
                          accuracyPercent: acc,
                          wordsPracticed: nextKnown,
                          difficultWords: flashNeedReview,
                        });
                      }
                      setFlashIdx((p) => (p + 1) % Math.max(1, flashWords.length));
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer"
                  >
                    قرأتها بسرعة ✓
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const w = flashWords[flashIdx] || 'أُسْرَتِي';
                      const nextReview = Array.from(new Set([...flashNeedReview, w]));
                      setFlashNeedReview(nextReview);
                      onActivityCompleted({
                        activityId: 'flashcards',
                        titleAr: `مراجعة بطاقة (${w})`,
                        accuracyPercent: 65,
                        wordsPracticed: flashKnown,
                        difficultWords: [w],
                      });
                      setFlashIdx((p) => (p + 1) % Math.max(1, flashWords.length));
                    }}
                    className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-black cursor-pointer"
                  >
                    أحتاج مراجعتها
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 4. MODEL READING */}
          {activeId === 'model_reading' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-base font-black text-slate-900">القراءة النموذجية بالصوت الفصيح</h4>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => audioManager.speakArabic(mainText, 0.9)}
                    className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>قراءة بسرعة طبيعية</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => audioManager.speakArabic(mainText, 0.65)}
                    className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer"
                  >
                    قراءة تعليمية متأنية (0.65x)
                  </button>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-emerald-50/60 border border-emerald-200">
                <p className="text-xl sm:text-2xl font-amiri font-bold text-slate-900 leading-[2.3]">
                  {displayedText}
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  onActivityCompleted({
                    activityId: 'model_reading',
                    titleAr: `القراءة النموذجية: ${ctx.lessonTitle}`,
                    accuracyPercent: 100,
                    wordsPracticed: flashWords.slice(0, 5),
                  })
                }
                className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-black cursor-pointer"
              >
                أنهيت الاستماع والمتابعة بعيني ✓
              </button>
            </div>
          )}

          {/* 5. WORD GRID */}
          {activeId === 'word_grid' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-black text-slate-900 flex items-center gap-1.5">
                    <Grid className="w-5 h-5 text-sky-600" />
                    <span>شبكة الكلمات السريعة</span>
                  </h4>
                  <p className="text-xs text-slate-500">استمع للكلمة ثم التقطها فوراً من الشبكة.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = (gridTargetIdx + 1) % gridWords.length;
                    setGridTargetIdx(nextIdx);
                    setGridFeedback('');
                    audioManager.speakArabic(gridWords[nextIdx], 0.82);
                  }}
                  className="px-4 py-2 rounded-xl bg-sky-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>اسمع الكلمة المطلوبة</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {gridWords.map((w, i) => (
                  <button
                    key={w + i}
                    type="button"
                    onClick={() => {
                      if (i === gridTargetIdx) {
                        audioManager.play('correct');
                        setGridFeedback(`أحسنت! التقطت كلمة «${w}» بنجاح.`);
                        onActivityCompleted({
                          activityId: 'word_grid',
                          titleAr: `شبكة الكلمات (${w})`,
                          accuracyPercent: 100,
                          wordsPracticed: [w],
                        });
                      } else {
                        audioManager.play('wrong');
                        setGridFeedback(`هذه «${w}»، استمع جيداً وابحث عن الكلمة المنطوقة.`);
                      }
                    }}
                    className="p-4 rounded-2xl bg-slate-50 hover:bg-sky-50 border-2 border-slate-200 hover:border-sky-400 font-amiri text-2xl font-black text-slate-900 cursor-pointer"
                  >
                    {formatTextByTashkeelLevel(w, tashkeelLevel)}
                  </button>
                ))}
              </div>
              {gridFeedback && <p className="text-xs font-black text-sky-900">{gridFeedback}</p>}
            </div>
          )}

          {/* 6. WORD FAMILIES */}
          {activeId === 'word_families' && (
            <div className="space-y-4">
              <h4 className="text-base font-black text-slate-900">عائلات الكلمات والأنماط المشتركة</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {wordFamilies.map((fam) => (
                  <div key={fam.title} className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2.5">
                    <h5 className="text-sm font-black text-indigo-950">{fam.title}</h5>
                    <p className="text-xs text-indigo-800">{fam.rule}</p>
                    <div className="flex flex-wrap gap-2">
                      {fam.words.map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => audioManager.speakArabic(w, 0.85)}
                          className="px-3.5 py-2 rounded-xl bg-white hover:bg-indigo-100 border border-indigo-300 font-amiri text-xl font-black text-slate-900 cursor-pointer"
                        >
                          {formatTextByTashkeelLevel(w, tashkeelLevel)}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  onActivityCompleted({
                    activityId: 'word_families',
                    titleAr: 'عائلات الكلمات',
                    accuracyPercent: 100,
                    wordsPracticed: wordFamilies[0]?.words || [],
                  })
                }
                className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-black cursor-pointer"
              >
                حفظ إتقان عائلات الكلمات ✓
              </button>
            </div>
          )}

          {/* 7. CONFUSABLE WORDS */}
          {activeId === 'confusable_words' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-base font-black text-slate-900">
                  الكلمات المتشابهة صوتياً وبصرياً ({CONFUSABLE_PAIRS_BANK[pairIdx].pair})
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = (pairIdx + 1) % CONFUSABLE_PAIRS_BANK.length;
                    setPairIdx(nextIdx);
                    setPairTarget(nextIdx % 2 === 0 ? 'a' : 'b');
                    setPairResult('');
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-100 text-xs font-bold cursor-pointer"
                >
                  ثنائي آخر
                </button>
              </div>
              <p className="text-xs font-bold text-slate-600">{CONFUSABLE_PAIRS_BANK[pairIdx].note}</p>
              <button
                type="button"
                onClick={() =>
                  audioManager.speakArabic(
                    pairTarget === 'a'
                      ? CONFUSABLE_PAIRS_BANK[pairIdx].a
                      : CONFUSABLE_PAIRS_BANK[pairIdx].b,
                    0.78
                  )
                }
                className="px-5 py-2.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>اسمع الكلمة واختر المطابقة</span>
              </button>
              <div className="grid grid-cols-2 gap-4">
                {(['a', 'b'] as const).map((side) => {
                  const word = CONFUSABLE_PAIRS_BANK[pairIdx][side];
                  return (
                    <button
                      key={side}
                      type="button"
                      onClick={() => {
                        const ok = side === pairTarget;
                        setPairResult(ok ? `صحيح! «${word}»` : `غير مطابق — الكلمة هي «${CONFUSABLE_PAIRS_BANK[pairIdx][pairTarget]}»`);
                        onActivityCompleted({
                          activityId: 'confusable_words',
                          titleAr: `التمييز (${CONFUSABLE_PAIRS_BANK[pairIdx].pair})`,
                          accuracyPercent: ok ? 100 : 60,
                          wordsPracticed: ok ? [word] : [],
                          difficultWords: ok ? [] : [CONFUSABLE_PAIRS_BANK[pairIdx][pairTarget]],
                        });
                      }}
                      className="p-6 rounded-2xl bg-slate-50 hover:bg-emerald-50 border-2 border-slate-200 font-amiri text-3xl font-black cursor-pointer"
                    >
                      {word}
                    </button>
                  );
                })}
              </div>
              {pairResult && <p className="text-xs font-black text-emerald-800">{pairResult}</p>}
            </div>
          )}

          {/* 7b. PHRASE READING (العبارات المتصلة) */}
          {activeId === 'phrase_reading' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-black text-slate-900">
                    قراءة العبارات المتصلة (الربط بين الكلمات بدون تقطيع)
                  </h4>
                  <p className="text-xs text-slate-500">
                    يتدرب الطفل هنا على الانتقال من قراءة كلمة واحدة إلى قراءة عبارة من ٢–٣ كلمات بسلاسة ونفس واحد.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-black text-emerald-900">
                  عبارة {(phraseIdx % Math.max(1, ctx.targetPhrases.length)) + 1} من{' '}
                  {ctx.targetPhrases.length}
                </span>
              </div>

              {(() => {
                const phrases = ctx.targetPhrases.length > 0 ? ctx.targetPhrases : [mainText];
                const currentPhrase = phrases[phraseIdx % phrases.length];
                return (
                  <div className="p-6 rounded-3xl bg-gradient-to-br from-emerald-50 to-teal-50 border-2 border-emerald-200 text-center space-y-4">
                    <p className="font-amiri text-3xl sm:text-4xl font-black text-emerald-950 leading-relaxed">
                      {formatTextByTashkeelLevel(currentPhrase, tashkeelLevel)}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => audioManager.speakArabic(currentPhrase, 0.78)}
                        className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>اسمع العبارة متصلة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const nextMastered = Array.from(new Set([...masteredPhrases, currentPhrase]));
                          setMasteredPhrases(nextMastered);
                          const nextIdx = (phraseIdx + 1) % phrases.length;
                          setPhraseIdx(nextIdx);
                          if (nextMastered.length >= Math.min(3, phrases.length)) {
                            onActivityCompleted({
                              activityId: 'phrase_reading',
                              titleAr: 'قراءة العبارات المتصلة',
                              accuracyPercent: 100,
                              wordsPracticed: nextMastered.slice(0, 4),
                            });
                          }
                        }}
                        className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer"
                      >
                        قرأت العبارة بسلاسة ✓ التالي
                      </button>
                    </div>
                    <div className="flex flex-wrap justify-center gap-1.5 pt-2">
                      {phrases.map((ph, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setPhraseIdx(i)}
                          className={`px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
                            i === phraseIdx % phrases.length
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : masteredPhrases.includes(ph)
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {formatTextByTashkeelLevel(ph, tashkeelLevel)}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* 8. CUMULATIVE READING PYRAMID */}
          {activeId === 'reading_pyramid' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h4 className="text-base font-black text-slate-900">هرم القراءة التراكمي لجمل الدرس</h4>
                <button
                  type="button"
                  onClick={() => setSentenceIdx((p) => (p + 1) % Math.max(1, ctx.targetSentences.length))}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-100 text-xs font-bold cursor-pointer"
                >
                  جملة أخرى
                </button>
              </div>
              <div className="space-y-2 flex flex-col items-center py-2">
                {pyramidRows.map((row, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => audioManager.speakArabic(row, 0.85)}
                    className="px-6 py-2.5 rounded-2xl bg-gradient-to-l from-emerald-50 to-teal-50 hover:from-emerald-100 border border-emerald-300 font-amiri text-xl font-black text-emerald-950 text-center cursor-pointer transition-all"
                  >
                    {row}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  onActivityCompleted({
                    activityId: 'reading_pyramid',
                    titleAr: 'هرم القراءة التراكمي',
                    accuracyPercent: 100,
                    wordsPracticed: flashWords.slice(0, 4),
                  })
                }
                className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-black cursor-pointer"
              >
                أتممت قراءة الهرم بنجاح ✓
              </button>
            </div>
          )}

          {/* 9. ECHO READING */}
          {activeId === 'echo_reading' && (
            <div className="space-y-4">
              <h4 className="text-base font-black text-slate-900 flex items-center gap-1.5">
                <Ear className="w-5 h-5 text-emerald-600" />
                <span>القراءة بالصدى (جملة المعلم ← ترديد الطالب)</span>
              </h4>
              <div className="p-6 rounded-2xl bg-teal-50 border border-teal-200 text-center space-y-4">
                <span className="text-xs font-bold text-teal-800">
                  جملة {echoIdx + 1} من {ctx.targetSentences.length}
                </span>
                <p className="text-2xl font-amiri font-black text-slate-900">
                  {formatTextByTashkeelLevel(ctx.targetSentences[echoIdx] || mainText, tashkeelLevel)}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      audioManager.speakArabic(ctx.targetSentences[echoIdx] || mainText, 0.8)
                    }
                    className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-black cursor-pointer"
                  >
                    استمع ثم ردّد كالصدى 🔊
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = (echoIdx + 1) % ctx.targetSentences.length;
                      setEchoIdx(next);
                      if (next === 0) {
                        onActivityCompleted({
                          activityId: 'echo_reading',
                          titleAr: 'القراءة بالصدى',
                          accuracyPercent: 100,
                          wordsPracticed: flashWords.slice(0, 4),
                        });
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-black cursor-pointer"
                  >
                    ردّدتُها — الجملة التالية ◀
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 10. SYNCED READING */}
          {activeId === 'synced_reading' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-base font-black text-slate-900">القراءة المتزامنة مع الصوت</h4>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={startSyncedReading}
                    className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-black flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    <span>تشغيل التزامن</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopSyncedReading}
                    className="px-3 py-2 rounded-xl bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    إيقاف
                  </button>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap gap-2 leading-loose">
                {syncWords.map((w, i) => (
                  <span
                    key={i}
                    className={`px-2 py-1 rounded-xl font-amiri text-2xl font-bold transition-all ${
                      syncCursor === i
                        ? 'bg-amber-300 text-slate-950 scale-105 shadow-xs'
                        : 'text-slate-800'
                    }`}
                  >
                    {w}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  onActivityCompleted({
                    activityId: 'synced_reading',
                    titleAr: 'القراءة المتزامنة',
                    accuracyPercent: 100,
                    wordsPracticed: flashWords.slice(0, 4),
                  })
                }
                className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-black cursor-pointer"
              >
                حفظ إتمام القراءة المتزامنة ✓
              </button>
            </div>
          )}

          {/* 11. REPEATED READING */}
          {activeId === 'repeated_reading' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-base font-black text-slate-900 flex items-center gap-1.5">
                  <Repeat className="w-5 h-5 text-emerald-700" />
                  <span>القراءة المتكررة (قارن تحسّنك بين المحاولة ١ و ٢ و ٣)</span>
                </h4>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 font-amiri text-xl font-bold text-slate-900 leading-loose">
                {displayedText}
              </div>
              <div className="flex flex-wrap gap-2">
                {!repStartMs ? (
                  <button
                    type="button"
                    onClick={() => setRepStartMs(Date.now())}
                    className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-black cursor-pointer"
                  >
                    بدء المحاولة رقم {repAttempts.length + 1}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const sec = Math.max(3, Math.round((Date.now() - repStartMs) / 1000));
                      const wordCount = displayedText.split(/\s+/).filter(Boolean).length;
                      const wcpm = Math.round((wordCount / sec) * 60);
                      const next = [
                        ...repAttempts,
                        { attempt: repAttempts.length + 1, seconds: sec, wcpm },
                      ];
                      setRepAttempts(next);
                      setRepStartMs(null);
                      onActivityCompleted({
                        activityId: 'repeated_reading',
                        titleAr: `القراءة المتكررة (محاولة ${next.length})`,
                        accuracyPercent: 92,
                        wcpm,
                        wordsPracticed: flashWords.slice(0, 4),
                      });
                    }}
                    className="px-5 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-black animate-pulse cursor-pointer"
                  >
                    إيقاف واحتساب المحاولة
                  </button>
                )}
              </div>
              {repAttempts.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {repAttempts.map((a) => (
                    <div key={a.attempt} className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold">
                      <p className="text-emerald-950 font-black">المحاولة {a.attempt}</p>
                      <p>الزمن: {a.seconds} ثانية • السرعة: {a.wcpm} كلمة/دقيقة</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 12. INDEPENDENT READING */}
          {activeId === 'independent_reading' && (
            <div className="space-y-4">
              <h4 className="text-base font-black text-slate-900">القراءة المستقلة الصامتة والجهرية</h4>
              <div className="p-6 rounded-3xl bg-amber-50/40 border-2 border-amber-200">
                <p className="text-2xl font-amiri font-bold text-slate-950 leading-[2.4]">
                  {displayedText}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onActivityCompleted({
                    activityId: 'independent_reading',
                    titleAr: 'القراءة المستقلة',
                    accuracyPercent: 95,
                    wordsPracticed: flashWords.slice(0, 5),
                  })
                }
                className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-black cursor-pointer"
              >
                قرأت النص بمفردي بثقة ✓
              </button>
            </div>
          )}

          {/* 13. ONE-MINUTE CHALLENGE (ACCURACY BEFORE SPEED) */}
          {activeId === 'minute_challenge' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-black text-slate-900 flex items-center gap-1.5">
                    <Timer className="w-5 h-5 text-rose-600" />
                    <span>تحدي الدقيقة — الدقة قبل السرعة</span>
                  </h4>
                  <p className="text-xs text-slate-500">
                    لا نكافئ السرعة إذا رافقتها أخطاء كثيرة (يشترط تحقيق دقة ٨٥٪ فأكثر).
                  </p>
                </div>
                <span className="px-4 py-1.5 rounded-2xl bg-slate-900 text-amber-300 text-sm font-black">
                  الوقت المتبقي: {minSecondsLeft} ث
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 font-amiri text-xl font-bold text-slate-900 leading-loose">
                {displayedText}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {!minRunning ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMinSecondsLeft(60);
                      setMinWordsRead(minuteWords.length);
                      setMinErrorsMarked(0);
                      setMinRunning(true);
                    }}
                    className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-black cursor-pointer"
                  >
                    ابدأ تحدي الـ ٦٠ ثانية
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setMinRunning(false)}
                    className="px-5 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-black cursor-pointer"
                  >
                    انتهيت الآن
                  </button>
                )}

                <div className="flex items-center gap-2 text-xs font-bold bg-slate-100 px-3 py-2 rounded-xl">
                  <span>كلمات مقروءة:</span>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={minWordsRead}
                    onChange={(e) => setMinWordsRead(Math.max(0, Number(e.target.value)))}
                    className="w-16 rounded-lg border px-2 py-1 text-center bg-white"
                  />
                  <span>أخطاء مرصودة:</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={minErrorsMarked}
                    onChange={(e) => setMinErrorsMarked(Math.max(0, Number(e.target.value)))}
                    className="w-16 rounded-lg border px-2 py-1 text-center bg-white"
                  />
                </div>
              </div>

              {(() => {
                const elapsedSec = Math.max(5, 60 - minSecondsLeft);
                const correctWords = Math.max(0, minWordsRead - minErrorsMarked);
                const accuracy =
                  minWordsRead > 0 ? Math.round((correctWords / minWordsRead) * 100) : 0;
                const wcpm = Math.round((correctWords / elapsedSec) * 60);
                const unlocked = accuracy >= 85;
                return (
                  <div
                    className={`p-4 rounded-2xl border text-xs font-bold space-y-2 ${
                      unlocked
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : 'bg-amber-50 border-amber-300 text-amber-950'
                    }`}
                  >
                    <p>
                      الكلمات الصحيحة في الدقيقة (WCPM): <strong>{wcpm}</strong> • الدقة:{' '}
                      <strong>{accuracy}٪</strong>
                    </p>
                    {!unlocked && minWordsRead > 0 && (
                      <p className="flex items-center gap-1.5 text-rose-700">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          الدقة أقل من ٨٥٪ — القراءة المتأنية الصحيحة مقدمة على السرعة! أعد القراءة بهدوء.
                        </span>
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onActivityCompleted({
                          activityId: 'minute_challenge',
                          titleAr: 'تحدي الدقيقة',
                          accuracyPercent: accuracy,
                          wcpm: unlocked ? wcpm : undefined,
                          wordsPracticed: unlocked ? flashWords.slice(0, 4) : [],
                        })
                      }
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-black cursor-pointer"
                    >
                      حفظ النتيجة الحقيقية
                    </button>
                  </div>
                );
              })()}
            </div>
          )}

          {/* 14. EXPRESSIVE READING */}
          {activeId === 'expressive_reading' && (
            <div className="space-y-4">
              <h4 className="text-base font-black text-slate-900">
                القراءة التعبيرية (تمثيل علامات الترقيم والمعنى)
              </h4>
              <p className="text-xs text-slate-500">
                انتبه للون العلامة: السؤال (؟) يُقرأ بنبرة تساؤل، التعجب (!) بحماسة، والنقطة (.) بوقف تام.
              </p>
              <div className="space-y-2">
                {ctx.targetSentences.map((s, i) => (
                  <div
                    key={i}
                    className="p-3.5 rounded-2xl bg-purple-50/70 border border-purple-200 flex items-center justify-between gap-2"
                  >
                    <p className="font-amiri text-xl font-bold text-slate-900">
                      {formatTextByTashkeelLevel(s, tashkeelLevel)}
                    </p>
                    <button
                      type="button"
                      onClick={() => audioManager.speakArabic(s, 0.88)}
                      className="p-2 rounded-xl bg-purple-700 text-white shrink-0 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  onActivityCompleted({
                    activityId: 'expressive_reading',
                    titleAr: 'القراءة التعبيرية',
                    accuracyPercent: 100,
                    wordsPracticed: flashWords.slice(0, 3),
                  })
                }
                className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-black cursor-pointer"
              >
                أتممت القراءة التعبيرية ✓
              </button>
            </div>
          )}

          {/* 15. COMPREHENSION */}
          {activeId === 'comprehension' && (
            <div className="space-y-4">
              <h4 className="text-base font-black text-slate-900 flex items-center gap-1.5">
                <HelpCircle className="w-5 h-5 text-emerald-600" />
                <span>أسئلة الفهم القرائي للدرس</span>
              </h4>
              {lesson.comprehensionQuestions && lesson.comprehensionQuestions.length > 0 ? (
                <div className="space-y-3">
                  {lesson.comprehensionQuestions.map((q, idx) => (
                    <div key={q.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <p className="text-sm font-black text-slate-900">
                        {idx + 1}. {q.question}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, oIdx) => {
                          const chosen = compAnswers[q.id];
                          const isSelected = chosen === oIdx;
                          const ok = oIdx === q.correctIndex;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => {
                                setCompAnswers((prev) => ({ ...prev, [q.id]: oIdx }));
                                if (ok) audioManager.play('correct');
                                else audioManager.play('wrong');
                              }}
                              className={`text-right px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                                isSelected
                                  ? ok
                                    ? 'bg-emerald-600 text-white border-emerald-700'
                                    : 'bg-rose-600 text-white border-rose-700'
                                  : 'bg-white text-slate-800 border-slate-200'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {compAnswers[q.id] !== undefined && (
                        <p className="text-xs font-bold text-emerald-800">{q.explanation}</p>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      const qs = lesson.comprehensionQuestions || [];
                      const correct = qs.filter((q) => compAnswers[q.id] === q.correctIndex).length;
                      const acc = Math.round((correct / Math.max(1, qs.length)) * 100);
                      onActivityCompleted({
                        activityId: 'comprehension',
                        titleAr: 'الفهم القرائي للدرس',
                        accuracyPercent: acc,
                        wordsPracticed: flashWords.slice(0, 3),
                        difficultWords: acc < 80 ? ['فهم المقروء بالدرس'] : [],
                      });
                    }}
                    className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-black cursor-pointer"
                  >
                    اعتماد نتيجة الفهم القرائي
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  هذا الدرس من الأناشيد/التدريبات الصوتية؛ يمكنك حفظ قراءته الصوتية من محطة القراءة المستقلة.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
