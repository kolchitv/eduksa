import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Bot,
  CheckCircle2,
  Crown,
  Ear,
  Gamepad2,
  Layers,
  Mic,
  MicOff,
  PenLine,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Stethoscope,
  Timer,
  Volume2,
  X,
} from 'lucide-react';
import { GradeCurriculum, Lesson, Unit } from '../../types/curriculum';
import { useAuthPlatform } from '../../context/AuthPlatformContext';
import { audioManager } from '../../utils/audio';
import {
  compareDictation,
  compareReadingAloud,
  segmentWordToLettersAndSyllables,
} from '../../utils/arabicPhonicsEngine';
import {
  buildLessonDiagnostic,
  detectLessonTargetLetter,
  extractLessonFullText,
  extractLessonSentences,
  extractLessonTargetWords,
  generatePhonemeHunterRound,
  generateSyllablePuzzles,
  generateVocabMissingLetterChallenges,
  getAutoReviewItems,
  LessonProgressRecord,
  LessonSmartStepKey,
  loadLessonProgressMap,
  saveLessonStepCompletion,
} from '../../utils/lessonSmartEngine';

export type SmartPathwayTabId = LessonSmartStepKey;

interface LessonSmartPathwayModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: SmartPathwayTabId;
  curriculum: GradeCurriculum;
  unit: Unit;
  lesson: Lesson;
  onLessonProgressUpdated?: (map: Record<string, LessonProgressRecord>) => void;
}

const PATHWAY_TABS: Array<{
  id: SmartPathwayTabId;
  label: string;
  shortLabel: string;
  isAi?: boolean;
}> = [
  { id: 'tutor', label: 'معلمي الذكي (AI)', shortLabel: 'معلمي الذكي', isAi: true },
  { id: 'shadowing', label: 'الاستماع والترديد', shortLabel: 'الترديد' },
  { id: 'recording', label: 'تسجيل الصوت وتحليل القراءة', shortLabel: 'تحليل القراءة' },
  { id: 'phonics', label: 'الوعي الصوتي والمقاطع', shortLabel: 'المقاطع' },
  { id: 'fluency_dictation', label: 'الطلاقة والإملاء التفاعلي', shortLabel: 'الطلاقة والإملاء' },
  { id: 'games', label: 'ألعاب أهداف الدرس', shortLabel: 'الألعاب' },
  { id: 'diagnostic', label: 'التقويم وخطة الدعم والمراجعة', shortLabel: 'التقويم والدعم' },
];

export const LessonSmartPathwayModal: React.FC<LessonSmartPathwayModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'tutor',
  curriculum,
  unit,
  lesson,
  onLessonProgressUpdated,
}) => {
  const {
    firebaseUser,
    profile,
    progress,
    entitlement,
    getIdToken,
    recordLearningActivity,
    openPricingModal,
    openAuthModal,
  } = useAuthPlatform();

  const [activeTab, setActiveTab] = useState<SmartPathwayTabId>(initialTab);
  const [lessonMap, setLessonMap] = useState<Record<string, LessonProgressRecord>>(() =>
    loadLessonProgressMap()
  );
  const [toastMsg, setToastMsg] = useState('');

  // Lesson-derived datasets
  const lessonFullText = useMemo(() => extractLessonFullText(lesson), [lesson]);
  const sentences = useMemo(() => extractLessonSentences(lesson), [lesson]);
  const targetWords = useMemo(() => extractLessonTargetWords(lesson), [lesson]);
  const targetLetter = useMemo(() => detectLessonTargetLetter(lesson), [lesson]);
  const syllablePuzzles = useMemo(() => generateSyllablePuzzles(lesson), [lesson]);
  const phonemeRound = useMemo(() => generatePhonemeHunterRound(lesson), [lesson]);
  const vocabChallenges = useMemo(() => generateVocabMissingLetterChallenges(lesson), [lesson]);
  const diagnosticQuestions = useMemo(() => buildLessonDiagnostic(lesson, unit), [lesson, unit]);
  const autoReview = useMemo(
    () =>
      getAutoReviewItems(
        lesson,
        progress.difficultWords,
        progress.skillsNeedingSupport,
        lessonMap
      ),
    [lesson, progress.difficultWords, progress.skillsNeedingSupport, lessonMap]
  );

  // --- 1. Gemini Lesson AI Tutor State ---
  const [tutorInput, setTutorInput] = useState('');
  const [tutorLoading, setTutorLoading] = useState(false);
  const [tutorResponse, setTutorResponse] = useState<{
    replyArabic?: string;
    shadowingSentence?: string;
    phoneticFocusTip?: string;
    nextRecommendedStep?: string;
    encouragement?: string;
    practiceQuestion?: string;
    error?: string;
  } | null>(null);

  // --- 2. Shadowing State ---
  const [shadowIdx, setShadowIdx] = useState(0);
  const [shadowTranscript, setShadowTranscript] = useState('');
  const [shadowResult, setShadowResult] = useState<ReturnType<typeof compareReadingAloud> | null>(null);

  // --- 3. Ephemeral Voice Recording & Reading Analysis State ---
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [readingTargetIdx, setReadingTargetIdx] = useState(0);
  const [readingTranscript, setReadingTranscript] = useState('');
  const [readingResult, setReadingResult] = useState<ReturnType<typeof compareReadingAloud> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);

  // Shared Speech Recognition (ar-SA)
  const [isListeningSpeech, setIsListeningSpeech] = useState(false);
  const speechRecRef = useRef<any>(null);

  // --- 4. Phonics & Syllables State ---
  const [selectedWordIdx, setSelectedWordIdx] = useState(0);

  // --- 5. Fluency & Dictation State ---
  const [fluencyStartMs, setFluencyStartMs] = useState<number | null>(null);
  const [fluencyWpm, setFluencyWpm] = useState<number | null>(null);
  const [dictIdx, setDictIdx] = useState(0);
  const [dictInput, setDictInput] = useState('');
  const [dictResult, setDictResult] = useState<ReturnType<typeof compareDictation> | null>(null);

  // --- 6. Lesson Games State ---
  const [activeGameIdx, setActiveGameIdx] = useState<0 | 1 | 2>(0);
  const [puzzleIdx, setPuzzleIdx] = useState(0);
  const [pickedSyllables, setPickedSyllables] = useState<number[]>([]);
  const [puzzleSolved, setPuzzleSolved] = useState<boolean | null>(null);
  const [huntedWords, setHuntedWords] = useState<string[]>([]);
  const [huntChecked, setHuntChecked] = useState(false);
  const [vocabAnswers, setVocabAnswers] = useState<Record<string, number>>({});

  // --- 7. Diagnostic & Support Plan State ---
  const [diagAnswers, setDiagAnswers] = useState<Record<string, number>>({});
  const [diagSummary, setDiagSummary] = useState<{
    scorePercent: number;
    weakSkills: string[];
    difficultWords: string[];
    masteredWords: string[];
  } | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [lessonPlan, setLessonPlan] = useState<{
    summaryTitle?: string;
    encouragementMessage?: string;
    focusSkill?: string;
    dailySteps?: Array<{ day: string; goal: string; exerciseWords: string[]; minutes: number }>;
    error?: string;
  } | null>(null);

  // Sync initial tab when modal opens
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setLessonMap(loadLessonProgressMap());
    }
  }, [isOpen, initialTab]);

  // Reset ephemeral state cleanly on lesson change or modal close
  useEffect(() => {
    setShadowIdx(0);
    setShadowTranscript('');
    setShadowResult(null);
    setReadingTargetIdx(0);
    setReadingTranscript('');
    setReadingResult(null);
    setSelectedWordIdx(0);
    setFluencyStartMs(null);
    setFluencyWpm(null);
    setDictIdx(0);
    setDictInput('');
    setDictResult(null);
    setPuzzleIdx(0);
    setPickedSyllables([]);
    setPuzzleSolved(null);
    setHuntedWords([]);
    setHuntChecked(false);
    setVocabAnswers({});
    setDiagAnswers({});
    setDiagSummary(null);
    setTutorResponse(null);
    setLessonPlan(null);
  }, [lesson.id]);

  // Cleanup ephemeral recording blob URL + microphone stream strictly on unmount / close
  const revokeRecording = () => {
    if (recordedAudioUrl) {
      URL.revokeObjectURL(recordedAudioUrl);
      setRecordedAudioUrl(null);
    }
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    setRecordingSeconds(0);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      try {
        speechRecRef.current?.stop();
      } catch {}
      setIsListeningSpeech(false);
      if (isRecordingAudio) {
        try {
          mediaRecorderRef.current?.stop();
        } catch {}
        setIsRecordingAudio(false);
      }
      revokeRecording();
    }
    return () => {
      revokeRecording();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const persistStep = async (
    step: LessonSmartStepKey,
    activityType: Parameters<typeof recordLearningActivity>[0]['activityType'],
    titleAr: string,
    scorePercent: number,
    durationMinutes: number,
    masteredWords: string[],
    difficultWords: string[],
    weakSkills: string[],
    usedGeminiApi: boolean,
    localUpdates?: Parameters<typeof saveLessonStepCompletion>[2]
  ) => {
    const nextMap = saveLessonStepCompletion(lesson.id, step, localUpdates);
    setLessonMap(nextMap);
    onLessonProgressUpdated?.(nextMap);

    await recordLearningActivity({
      activityType,
      track: 'saudi',
      titleAr: `${lesson.title}: ${titleAr}`,
      scorePercent,
      durationMinutes,
      masteredWords,
      difficultWords,
      weakSkills,
      usedGeminiApi,
    });
  };

  // Web Speech API ar-SA Helper
  const startSpeechCapture = (onTranscript: (text: string) => void) => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      notify('المتصفح لا يدعم التعرف التلقائي على الكلام؛ يمكنك استخدام التسجيل الصوتي والكتابة للتقييم.');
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
        setIsListeningSpeech(false);
      };
      rec.onerror = () => setIsListeningSpeech(false);
      rec.onend = () => setIsListeningSpeech(false);
      speechRecRef.current = rec;
      setIsListeningSpeech(true);
      rec.start();
    } catch {
      setIsListeningSpeech(false);
    }
  };

  const stopSpeechCapture = () => {
    try {
      speechRecRef.current?.stop();
    } catch {}
    setIsListeningSpeech(false);
  };

  // Ephemeral MediaRecorder Audio Capture (stays in browser RAM only)
  const startAudioRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      notify('المتصفح لا يدعم تسجيل الميكروفون المباشر. استخدم زر النطق أو الكتابة للتقييم.');
      return;
    }
    revokeRecording();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      recordingChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordingChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        if (recordingChunksRef.current.length > 0) {
          const blob = new Blob(recordingChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          const url = URL.createObjectURL(blob);
          setRecordedAudioUrl(url);
        }
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        if (recordingTimerRef.current) {
          window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
      };

      recorder.start();
      setIsRecordingAudio(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);

      // Pair with Web Speech Recognition automatically if supported so transcript fills automatically
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        startSpeechCapture((txt) => {
          setReadingTranscript((prev) => (prev ? `${prev} ${txt}` : txt));
        });
      }
    } catch {
      notify('تعذر الوصول إلى الميكروفون. يرجى السماح بإذن الميكروفون أو كتابة النص المقروء.');
    }
  };

  const stopAudioRecording = () => {
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {}
    setIsRecordingAudio(false);
    stopSpeechCapture();
  };

  // --- Handlers ---
  const askLessonTutor = async (presetPrompt?: string, mode = 'explain') => {
    const promptToSend = (presetPrompt || tutorInput).trim();
    if (!promptToSend) return;
    setTutorLoading(true);
    setTutorResponse(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/tutor/lesson-assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          gradeId: curriculum.id,
          gradeName: curriculum.name,
          unitTitle: unit.title,
          lessonTitle: lesson.title,
          lessonText: lessonFullText,
          grammarFocus: lesson.grammarFocus || '',
          vocabulary: (lesson.vocabulary || []).map((v) => `${v.word}: ${v.meaning}`),
          phenomena: (unit.phenomena || []).map((p) => p.title),
          unmasteredSkills: autoReview.reviewSkills,
          difficultWords: autoReview.reviewWords,
          studentMessage: promptToSend,
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTutorResponse({ error: data.messageAr || 'تعذر الوصول إلى المعلم الذكي.' });
        return;
      }
      setTutorResponse(data);
      if (data.replyArabic) {
        audioManager.speakArabic(data.replyArabic, 0.9);
      }
      await persistStep('tutor', 'conversation', 'حوار معلمي الذكي', 95, 2, [], [], [], true);
    } catch {
      setTutorResponse({ error: 'تعذر الاتصال بالخادم حالياً. يمكنك استخدام التدريبات المحلية بالدرس.' });
    } finally {
      setTutorLoading(false);
    }
  };

  const evaluateShadowing = async () => {
    const target = sentences[shadowIdx] || lessonFullText;
    const result = compareReadingAloud(target, shadowTranscript);
    setShadowResult(result);
    await persistStep(
      'shadowing',
      'shadowing',
      'الاستماع والترديد',
      result.accuracyPercent,
      2,
      result.masteredWords,
      result.difficultWords,
      result.detectedDifficulties,
      false,
      {
        difficultWords: result.difficultWords,
        resolvedWords: result.masteredWords,
        weakSkills: result.accuracyPercent < 80 ? result.detectedDifficulties : [],
      }
    );
    notify(`تم حفظ نتيجة الترديد (${result.accuracyPercent}٪)`);
  };

  const evaluateReading = async () => {
    const target = sentences[readingTargetIdx] || lessonFullText;
    const result = compareReadingAloud(target, readingTranscript);
    setReadingResult(result);
    await persistStep(
      'recording',
      'reading_aloud',
      'تحليل القراءة الجهرية',
      result.accuracyPercent,
      3,
      result.masteredWords,
      result.difficultWords,
      result.detectedDifficulties,
      false,
      {
        difficultWords: result.difficultWords,
        resolvedWords: result.masteredWords,
        weakSkills: result.accuracyPercent < 80 ? result.detectedDifficulties : [],
      }
    );
    notify(`تم تحليل قراءتك بدقة ${result.accuracyPercent}٪ وحفظ التقدم!`);
  };

  const selectedPhonicsWord = targetWords[selectedWordIdx]?.word || targetWords[0]?.word || 'أُسْرَتِي';
  const phonicsBreakdown = segmentWordToLettersAndSyllables(selectedPhonicsWord);

  const finishFluencyDrill = async () => {
    if (!fluencyStartMs) return;
    const elapsedMin = Math.max(0.15, (Date.now() - fluencyStartMs) / 60000);
    const wordCount = lessonFullText.trim().split(/\s+/).filter(Boolean).length;
    const wpm = Math.round(wordCount / elapsedMin);
    setFluencyWpm(wpm);
    setFluencyStartMs(null);
    const targetWpm = curriculum.id === 'grade1' ? 30 : 50;
    const score = Math.min(100, Math.round((wpm / targetWpm) * 100));
    await persistStep(
      'fluency_dictation',
      'fluency',
      'تدريب الطلاقة القرائية',
      score,
      2,
      [],
      [],
      score < 80 ? ['الطلاقة القرائية وسرعة التهجئة'] : [],
      false,
      { fluencyWpm: wpm }
    );
    notify(`سرعة قراءتك للدرس: ${wpm} كلمة/دقيقة!`);
  };

  const dictTargets = useMemo(() => {
    const base = targetWords.slice(0, 6).map((w) => w.word);
    if (sentences[0] && sentences[0].split(/\s+/).length <= 6) {
      base.push(sentences[0]);
    }
    return base.length > 0 ? base : ['أُسْرَتِي', 'مَرْيَمُ'];
  }, [targetWords, sentences]);

  const checkLessonDictation = async () => {
    const target = dictTargets[dictIdx] || dictTargets[0];
    const res = compareDictation(target, dictInput);
    setDictResult(res);
    await persistStep(
      'fluency_dictation',
      'dictation',
      'الإملاء التفاعلي للدرس',
      res.accuracyPercent,
      2,
      res.isExact ? [target] : [],
      res.isExact ? [] : [target],
      res.errorCategories,
      false,
      {
        dictationScore: res.accuracyPercent,
        difficultWords: res.isExact ? [] : [target],
        resolvedWords: res.isExact ? [target] : [],
        weakSkills: res.isExact ? [] : res.errorCategories,
      }
    );
    notify(`تم حفظ نتيجة الإملاء (${res.accuracyPercent}٪)`);
  };

  // Game 1: Syllable puzzle handlers
  const activePuzzle = syllablePuzzles[puzzleIdx];
  const handlePickSyllable = (idx: number) => {
    if (!activePuzzle || pickedSyllables.includes(idx)) return;
    const next = [...pickedSyllables, idx];
    setPickedSyllables(next);
    audioManager.speakArabic(activePuzzle.shuffledSyllables[idx], 0.85);
    if (next.length === activePuzzle.syllables.length) {
      const assembled = next.map((i) => activePuzzle.shuffledSyllables[i]).join('');
      const correct = activePuzzle.syllables.join('');
      const isOk = assembled === correct;
      setPuzzleSolved(isOk);
      if (isOk) {
        audioManager.play('correct');
        audioManager.speakArabic(activePuzzle.targetWord, 0.9);
        persistStep('games', 'syllables', 'لعبة تركيب المقاطع', 100, 1, [activePuzzle.targetWord], [], [], false);
      } else {
        audioManager.play('wrong');
      }
    }
  };

  // Game 2: Phoneme hunter handlers
  const checkPhonemeHunt = async () => {
    setHuntChecked(true);
    const totalMatches = phonemeRound.cards.filter((c) => c.isMatch).length || 1;
    const correctSelected = phonemeRound.cards.filter((c) => c.isMatch && huntedWords.includes(c.word)).length;
    const wrongSelected = phonemeRound.cards.filter((c) => !c.isMatch && huntedWords.includes(c.word)).length;
    const score = Math.max(0, Math.round(((correctSelected - wrongSelected * 0.5) / totalMatches) * 100));
    await persistStep(
      'games',
      'minimal_pairs',
      phonemeRound.ruleLabel,
      score,
      2,
      phonemeRound.cards.filter((c) => c.isMatch && huntedWords.includes(c.word)).map((c) => c.word),
      phonemeRound.cards.filter((c) => c.isMatch && !huntedWords.includes(c.word)).map((c) => c.word),
      score < 80 ? [phonemeRound.ruleLabel] : [],
      false
    );
    notify(`أحرزت ${score}٪ في لعبة ${phonemeRound.ruleLabel}!`);
  };

  // Diagnostic handler
  const submitLessonDiagnostic = async () => {
    let correct = 0;
    const weakSkills: string[] = [];
    const difficultWords: string[] = [];
    const masteredWords: string[] = [];

    diagnosticQuestions.forEach((q) => {
      if (diagAnswers[q.id] === q.correctIndex) {
        correct++;
        masteredWords.push(q.targetWord);
      } else {
        weakSkills.push(q.skill);
        difficultWords.push(q.targetWord);
      }
    });

    const scorePercent =
      diagnosticQuestions.length > 0 ? Math.round((correct / diagnosticQuestions.length) * 100) : 100;

    setDiagSummary({
      scorePercent,
      weakSkills: Array.from(new Set(weakSkills)),
      difficultWords: Array.from(new Set(difficultWords)),
      masteredWords: Array.from(new Set(masteredWords)),
    });

    await persistStep(
      'diagnostic',
      'diagnostic',
      'التقويم التشخيصي للدرس',
      scorePercent,
      3,
      masteredWords,
      difficultWords,
      weakSkills,
      false,
      {
        diagnosticScore: scorePercent,
        difficultWords,
        resolvedWords: masteredWords,
        weakSkills,
      }
    );
    notify(`تم حفظ التقويم التشخيصي (${scorePercent}٪) وتحديث خطة المراجعة التلقائية.`);
  };

  const generateLessonSupportPlan = async () => {
    setPlanLoading(true);
    setLessonPlan(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/tutor/support-plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          learnerName: profile?.displayName || firebaseUser?.displayName || 'البطل',
          difficultWords:
            diagSummary?.difficultWords.length
              ? diagSummary.difficultWords
              : autoReview.reviewWords,
          weakSkills:
            diagSummary?.weakSkills.length
              ? diagSummary.weakSkills
              : autoReview.reviewSkills,
          dictationAverage: progress.dictationAverage || 0,
          track: 'saudi',
          lessonTitle: lesson.title,
          lessonFocus: lesson.grammarFocus || (targetLetter ? `حرف (${targetLetter})` : 'مهارات القراءة'),
          lessonVocabulary: targetWords.slice(0, 8).map((w) => w.word),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLessonPlan({ error: data.messageAr || 'تعذر إنشاء خطة الدعم.' });
        return;
      }
      setLessonPlan(data);
      await persistStep('diagnostic', 'support_plan', 'خطة الدعم الشخصية للدرس', 100, 2, [], [], [], true);
    } catch {
      setLessonPlan({ error: 'تعذر الاتصال بالخادم لتوليد الخطة.' });
    } finally {
      setPlanLoading(false);
    }
  };

  const currentLessonRecord = lessonMap[lesson.id];
  const completedCount = currentLessonRecord?.completedSteps.length || 0;
  const completionPct = Math.round((completedCount / PATHWAY_TABS.length) * 100);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      dir="rtl"
    >
      <div className="bg-slate-50 w-full max-w-5xl rounded-3xl shadow-2xl border border-emerald-200 overflow-hidden my-auto max-h-[94vh] flex flex-col">
        {/* Top Modal Header */}
        <div className="bg-gradient-to-l from-emerald-950 via-teal-900 to-slate-900 text-white p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 shadow-md">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950">
                  معلمي الذكي • التدرج السعودي
                </span>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/15 text-emerald-100">
                  {curriculum.name} — {unit.title}
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/30 text-white">
                  إنجاز الدرس: {completionPct}٪
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black font-alexandria mt-1">
                {lesson.title}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            <button
              type="button"
              onClick={openPricingModal}
              className="px-3 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-amber-200 text-[11px] font-black flex items-center gap-1 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>
                {entitlement.isPremiumActive ? 'مميز نشط' : `رصيد AI اليومي: ${entitlement.dailyAiRemaining}`}
              </span>
            </button>
            {!firebaseUser && (
              <button
                type="button"
                onClick={openAuthModal}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold cursor-pointer"
              >
                حفظ بالسحابة
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-white/15 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer transition-colors"
              aria-label="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Step Navigation Strip */}
        <div className="bg-white border-b border-slate-200 px-3 sm:px-5 py-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {PATHWAY_TABS.map((t) => {
            const isDone = currentLessonRecord?.completedSteps.includes(t.id);
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer border ${
                  active
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                    : isDone
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {isDone && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                <span>{t.shortLabel}</span>
                {t.isAi && (
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded-full font-black ${
                      active ? 'bg-amber-400 text-slate-950' : 'bg-indigo-100 text-indigo-800'
                    }`}
                  >
                    Gemini
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {toastMsg && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs font-black flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{toastMsg}</span>
            </div>
          )}

          {/* TAB 1: GEMINI FUSHA LESSON AI TUTOR */}
          {activeTab === 'tutor' && (
            <div className="space-y-4">
              <div className="bg-white rounded-3xl p-5 border border-emerald-200 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-black text-slate-900 text-base flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-amber-500" />
                      <span>معلمي الذكي — شرح وتفاعل صوتي من قلب الدرس</span>
                    </h4>
                    <p className="text-xs text-slate-600 mt-0.5">
                      مرتبط بنص الدرس الأصلي ومفرداته ومهارته ({lesson.grammarFocus || 'أساسيات القراءة والحروف'}) • رصيدك اليومي المتبقي:{' '}
                      <strong>{entitlement.dailyAiRemaining}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => audioManager.speakArabic(lessonFullText, 0.9)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>سماع نص الدرس الأصلي</span>
                  </button>
                </div>

                {/* Quick grounded prompts */}
                <div className="flex flex-wrap gap-2">
                  {[
                    'اشرح لي فكرة هذا الدرس بكلمات سهلة تناسب عمري.',
                    `ساعدني في نطق الكلمات المستهدفة في درس ${lesson.title}.`,
                    'أعطني جملة من الدرس لأرددها واختبر فهمي.',
                    'ما المهارة الأهم التي يجب أن أتقنها في هذا الدرس؟',
                  ].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        setTutorInput(q);
                        askLessonTutor(q, 'explain');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-emerald-50 hover:text-emerald-900 border border-slate-200 text-xs font-bold cursor-pointer transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={tutorInput}
                    onChange={(e) => setTutorInput(e.target.value)}
                    placeholder="اسأل معلمك الذكي أو تكلّم بالعربية الفصحى حول هذا الدرس..."
                    className="flex-1 rounded-2xl border border-slate-300 px-4 py-3 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      isListeningSpeech
                        ? stopSpeechCapture()
                        : startSpeechCapture((txt) => setTutorInput(txt))
                    }
                    className={`px-4 py-3 rounded-2xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                      isListeningSpeech
                        ? 'bg-rose-600 text-white animate-pulse'
                        : 'bg-slate-800 hover:bg-slate-900 text-white'
                    }`}
                  >
                    {isListeningSpeech ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    <span>{isListeningSpeech ? 'إيقاف' : 'تحدّث'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={tutorLoading}
                    onClick={() => askLessonTutor()}
                    className="px-5 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>{tutorLoading ? 'يفكر المعلم...' : 'إرسال للمعلم الذكي'}</span>
                  </button>
                </div>

                {tutorResponse?.error && (
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                    <span className="font-bold">{tutorResponse.error}</span>
                    <button
                      type="button"
                      onClick={openPricingModal}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-black text-xs cursor-pointer"
                    >
                      باقات الاشتراك (5 ر.س/شهر)
                    </button>
                  </div>
                )}

                {tutorResponse?.replyArabic && (
                  <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-base sm:text-lg font-amiri font-bold text-emerald-950 leading-loose">
                        {tutorResponse.replyArabic}
                      </p>
                      <button
                        type="button"
                        onClick={() => audioManager.speakArabic(tutorResponse.replyArabic || '', 0.9)}
                        className="p-2.5 rounded-xl bg-emerald-700 text-white shrink-0 cursor-pointer"
                        title="استماع للرد بصوت المعلم"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    {tutorResponse.shadowingSentence && (
                      <div className="p-3 rounded-xl bg-white border border-emerald-200 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold text-emerald-700 block">
                            جملة الترديد من الدرس:
                          </span>
                          <p className="text-base font-amiri font-bold text-slate-900">
                            {tutorResponse.shadowingSentence}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            audioManager.speakArabic(tutorResponse.shadowingSentence || '', 0.72)
                          }
                          className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-black cursor-pointer shrink-0"
                        >
                          ردّد معي
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {tutorResponse.phoneticFocusTip && (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950">
                          <strong>تنبيه صوتي/مهاري:</strong> {tutorResponse.phoneticFocusTip}
                        </div>
                      )}
                      {tutorResponse.practiceQuestion && (
                        <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-950">
                          <strong>سؤال تفاعلي لك:</strong> {tutorResponse.practiceQuestion}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between text-xs text-emerald-900 font-bold pt-1">
                      <span>{tutorResponse.encouragement}</span>
                      {tutorResponse.nextRecommendedStep && (
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200">
                          الخطوة التالية: {tutorResponse.nextRecommendedStep}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: LISTENING & SHADOWING */}
          {activeTab === 'shadowing' && (
            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-black text-slate-900 text-base flex items-center gap-2">
                    <Ear className="w-5 h-5 text-emerald-600" />
                    <span>الاستماع والترديد (Shadowing) على جمل الدرس</span>
                  </h4>
                  <p className="text-xs text-slate-500">
                    استمع للنموذج الصوتي الفصيح بالسرعة العادية أو البطيئة، ثم ردّد بصوتك.
                  </p>
                </div>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-900">
                  جملة {shadowIdx + 1} من {sentences.length}
                </span>
              </div>

              <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200 text-center space-y-4">
                <p className="text-xl sm:text-2xl font-amiri font-black text-slate-900 leading-loose">
                  {sentences[shadowIdx]}
                </p>

                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => audioManager.speakArabic(sentences[shadowIdx], 0.9)}
                    className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>استماع بالصوت التعليمي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => audioManager.speakArabic(sentences[shadowIdx], 0.65)}
                    className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    <span>نطق بطيء للمقاطع (0.65x)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShadowIdx((prev) => (prev + 1) % sentences.length);
                      setShadowTranscript('');
                      setShadowResult(null);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>الجملة التالية</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={shadowTranscript}
                    onChange={(e) => setShadowTranscript(e.target.value)}
                    placeholder="تحدّث بالميكروفون أو اكتب الجملة كما رددتها..."
                    className="flex-1 rounded-2xl border border-slate-300 px-4 py-3 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      isListeningSpeech
                        ? stopSpeechCapture()
                        : startSpeechCapture((txt) => setShadowTranscript(txt))
                    }
                    className={`px-4 py-3 rounded-2xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                      isListeningSpeech ? 'bg-rose-600 text-white' : 'bg-slate-800 text-white'
                    }`}
                  >
                    {isListeningSpeech ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    <span>{isListeningSpeech ? 'جارٍ الاستماع' : 'ردّد بالميكروفون'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={evaluateShadowing}
                    className="px-5 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black cursor-pointer"
                  >
                    تقييم الترديد
                  </button>
                </div>

                {shadowResult && (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <p className="text-sm font-black text-slate-900">
                      نسبة التطابق في الترديد: {shadowResult.accuracyPercent}٪
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {shadowResult.wordResults.map((w, i) => (
                        <span
                          key={i}
                          className={`px-2.5 py-1 rounded-lg text-sm font-amiri font-bold border ${
                            w.status === 'matched'
                              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                              : 'bg-rose-50 text-rose-900 border-rose-200'
                          }`}
                        >
                          {w.target}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: EPHEMERAL VOICE RECORDING & READING ANALYSIS */}
          {activeTab === 'recording' && (
            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-black text-slate-900 text-base flex items-center gap-2">
                    <Mic className="w-5 h-5 text-rose-600" />
                    <span>تسجيل صوت المتعلم وتحليل القراءة الجهرية</span>
                  </h4>
                  <p className="text-xs text-slate-500">
                    سجّل قراءتك للاستماع لنفسك ومقارنتها بالمعلم، مع تحليل فوري للكلمات المتقنة والصعبة.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>خصوصية تامة: يُحذف التسجيل تلقائياً عند الإغلاق</span>
                </span>
              </div>

              {/* Sentence selector inside lesson */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {sentences.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setReadingTargetIdx(idx);
                      setReadingResult(null);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border cursor-pointer ${
                      readingTargetIdx === idx
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    الفقرة {idx + 1}
                  </button>
                ))}
              </div>

              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-amber-900">النص المطلوب قراءته بصوت واضح:</span>
                  <button
                    type="button"
                    onClick={() => audioManager.speakArabic(sentences[readingTargetIdx], 0.85)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>نموذج المعلم</span>
                  </button>
                </div>
                <p className="text-xl font-amiri font-black text-slate-900 leading-loose">
                  {sentences[readingTargetIdx]}
                </p>
              </div>

              {/* Voice Recorder Controls */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {!isRecordingAudio ? (
                    <button
                      type="button"
                      onClick={startAudioRecording}
                      className="px-5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center gap-2 cursor-pointer shadow-sm"
                    >
                      <Mic className="w-4 h-4" />
                      <span>بدء تسجيل صوتي الآن</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopAudioRecording}
                      className="px-5 py-2.5 rounded-2xl bg-slate-900 text-white text-xs font-black flex items-center gap-2 cursor-pointer animate-pulse"
                    >
                      <Square className="w-4 h-4 fill-current text-rose-400" />
                      <span>إيقاف التسجيل ({recordingSeconds} ث)</span>
                    </button>
                  )}

                  {recordedAudioUrl && (
                    <button
                      type="button"
                      onClick={revokeRecording}
                      className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>مسح التسجيل</span>
                    </button>
                  )}
                </div>

                {recordedAudioUrl && (
                  <audio controls src={recordedAudioUrl} className="h-9 max-w-full sm:w-64" />
                )}
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  النص المُلتقط من قراءتك (أو اكتبه للتحليل الدقيق):
                </label>
                <textarea
                  rows={2}
                  value={readingTranscript}
                  onChange={(e) => setReadingTranscript(e.target.value)}
                  placeholder="سيُملأ تلقائياً أثناء التسجيل عند دعم المتصفح، أو يمكنك كتابة قراءتك للتحليل الفوري..."
                  className="w-full rounded-2xl border border-slate-300 p-3 text-sm"
                />
                <button
                  type="button"
                  onClick={evaluateReading}
                  className="px-5 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black cursor-pointer"
                >
                  تحليل دقة القراءة وحفظ النتيجة
                </button>
              </div>

              {readingResult && (
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-black text-slate-900">
                      نسبة إتقان القراءة: {readingResult.accuracyPercent}٪
                    </span>
                    {readingResult.detectedDifficulties.length > 0 && (
                      <span className="text-xs font-bold text-rose-700">
                        مهارات للدعم: {readingResult.detectedDifficulties.join(' • ')}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {readingResult.wordResults.map((w, i) => (
                      <span
                        key={i}
                        className={`px-3 py-1 rounded-xl text-base font-amiri font-bold border ${
                          w.status === 'matched'
                            ? 'bg-white text-emerald-800 border-emerald-300'
                            : 'bg-rose-50 text-rose-800 border-rose-300'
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

          {/* TAB 4: PHONEMIC AWARENESS & SYLLABLE SEGMENTATION */}
          {activeTab === 'phonics' && (
            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-black text-slate-900 text-base flex items-center gap-2">
                    <Layers className="w-5 h-5 text-indigo-600" />
                    <span>الوعي الصوتي وتحليل المقاطع لكلمات الدرس</span>
                  </h4>
                  <p className="text-xs text-slate-500">
                    اختر أي كلمة من كلمات هذا الدرس لتحليل حروفها وحركاتها ومقاطعها الصوتية وسماعها.
                  </p>
                </div>
                {targetLetter && (
                  <span className="px-3 py-1 rounded-full bg-indigo-100 text-indigo-950 text-xs font-black">
                    الحرف المستهدف: ({targetLetter})
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {targetWords.map((item, idx) => (
                  <button
                    key={item.word + idx}
                    type="button"
                    onClick={() => {
                      setSelectedWordIdx(idx);
                      audioManager.speakArabic(item.word, 0.85);
                    }}
                    className={`px-3.5 py-2 rounded-xl font-amiri text-base font-bold border cursor-pointer transition-all ${
                      selectedWordIdx === idx
                        ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs'
                        : 'bg-slate-50 hover:bg-indigo-50 text-slate-900 border-slate-200'
                    }`}
                  >
                    {item.word}
                  </button>
                ))}
              </div>

              <div className="p-5 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <p className="text-3xl font-amiri font-black text-indigo-950">
                      {phonicsBreakdown.word}
                    </p>
                    {targetWords[selectedWordIdx]?.meaning && (
                      <p className="text-xs font-bold text-slate-600 mt-1">
                        المعنى: {targetWords[selectedWordIdx].meaning}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => audioManager.speakArabic(phonicsBreakdown.word, 0.65)}
                      className="px-3.5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>نطق الكلمة ببطء</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await persistStep(
                          'phonics',
                          'syllables',
                          `تحليل كلمة ${phonicsBreakdown.word}`,
                          95,
                          1,
                          [phonicsBreakdown.word],
                          [],
                          [],
                          false,
                          { resolvedWords: [phonicsBreakdown.word] }
                        );
                        notify(`أحسنت! تم إتقان تحليل كلمة «${phonicsBreakdown.word}»`);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black cursor-pointer"
                    >
                      أتقنتُ تحليلها ✓
                    </button>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-black text-slate-700 mb-2">
                    المقاطع الصوتية ({phonicsBreakdown.syllables.length}):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {phonicsBreakdown.syllables.map((syl, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => audioManager.speakArabic(syl, 0.72)}
                        className="px-4 py-2 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-amiri text-2xl font-black border border-amber-300 cursor-pointer"
                      >
                        {syl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-black text-slate-700 mb-2">الحروف والحركات:</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                    {phonicsBreakdown.letters.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-white border border-indigo-200 text-center"
                      >
                        <p className="text-2xl font-amiri font-black text-indigo-950">
                          {item.combined}
                        </p>
                        <p className="text-[11px] font-bold text-slate-500 mt-0.5">{item.labelAr}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: FLUENCY & INTERACTIVE DICTATION */}
          {activeTab === 'fluency_dictation' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Reading Fluency Card */}
              <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-black text-slate-900 text-base flex items-center gap-2">
                    <Timer className="w-5 h-5 text-emerald-600" />
                    <span>تدريب الطلاقة القرائية للدرس</span>
                  </h4>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900">
                    {curriculum.id === 'grade1' ? 'الهدف: ٣٠+ كلمة/دقيقة' : 'الهدف: ٥٠+ كلمة/دقيقة'}
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 max-h-48 overflow-y-auto">
                  <p className="text-lg font-amiri font-bold text-slate-900 leading-loose">
                    {lessonFullText}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!fluencyStartMs ? (
                    <button
                      type="button"
                      onClick={() => {
                        setFluencyWpm(null);
                        setFluencyStartMs(Date.now());
                      }}
                      className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black cursor-pointer"
                    >
                      ابدأ قراءة النص مع المؤقت
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={finishFluencyDrill}
                      className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black animate-pulse cursor-pointer"
                    >
                      انتهيت من القراءة — احسب الطلاقة
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => audioManager.speakArabic(lessonFullText, 0.9)}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>قراءة نموذجية</span>
                  </button>
                </div>

                {fluencyWpm !== null && (
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-950">
                    سرعة قراءتك: <strong className="text-base">{fluencyWpm}</strong> كلمة في الدقيقة!
                  </div>
                )}
              </div>

              {/* Interactive Dictation Card */}
              <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-black text-slate-900 text-base flex items-center gap-2">
                    <PenLine className="w-5 h-5 text-amber-600" />
                    <span>الإملاء التفاعلي لكلمات الدرس</span>
                  </h4>
                  <span className="text-xs font-bold text-slate-500">
                    {dictIdx + 1} / {dictTargets.length}
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-amber-900">استمع ثم اكتب الكلمة غيباً:</p>
                    <p className="text-[11px] text-amber-800">
                      مأخوذة مباشرة من مفردات {lesson.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => audioManager.speakArabic(dictTargets[dictIdx], 0.72)}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>نطق الكلمة</span>
                  </button>
                </div>

                <input
                  type="text"
                  value={dictInput}
                  onChange={(e) => setDictInput(e.target.value)}
                  placeholder="اكتب الكلمة هنا..."
                  className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-lg font-amiri"
                />

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={checkLessonDictation}
                    className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black cursor-pointer"
                  >
                    تحقق من الإملاء
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDictIdx((p) => (p + 1) % dictTargets.length);
                      setDictInput('');
                      setDictResult(null);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    الكلمة التالية
                  </button>
                </div>

                {dictResult && (
                  <div
                    className={`p-3.5 rounded-2xl border text-xs font-bold ${
                      dictResult.isExact
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : 'bg-rose-50 border-rose-200 text-rose-950'
                    }`}
                  >
                    {dictResult.feedbackAr}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: LESSON-OBJECTIVE LINKED GAMES */}
          {activeTab === 'games' && (
            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-black text-slate-900 text-base flex items-center gap-2">
                    <Gamepad2 className="w-5 h-5 text-amber-500" />
                    <span>ألعاب ذكية مرتبطة بأهداف الدرس</span>
                  </h4>
                  <p className="text-xs text-slate-500">
                    تم توليدها تلقائياً من كلمات وحروف وظواهر «{lesson.title}».
                  </p>
                </div>
                <div className="flex gap-1.5">
                  {[
                    { idx: 0 as const, label: '١. تركيب المقاطع' },
                    { idx: 1 as const, label: '٢. صيد الحرف والمهارة' },
                    { idx: 2 as const, label: '٣. تحدي المفردات' },
                  ].map((g) => (
                    <button
                      key={g.idx}
                      type="button"
                      onClick={() => setActiveGameIdx(g.idx)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer border ${
                        activeGameIdx === g.idx
                          ? 'bg-amber-400 text-slate-950 border-amber-500'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Game 0: Syllable Builder */}
              {activeGameIdx === 0 && (
                <div className="p-5 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 space-y-4">
                  {activePuzzle ? (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-amber-900">
                          اضغط على المقاطع بالترتيب الصحيح لتكوين كلمة من الدرس ({puzzleIdx + 1}/
                          {syllablePuzzles.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => audioManager.speakArabic(activePuzzle.targetWord, 0.8)}
                          className="px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-amber-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>استمع للكلمة</span>
                        </button>
                      </div>

                      {activePuzzle.meaningHint && (
                        <p className="text-xs font-bold text-slate-700">
                          تلميح المعنى: {activePuzzle.meaningHint}
                        </p>
                      )}

                      <div className="min-h-14 p-3 rounded-2xl bg-white border-2 border-dashed border-amber-300 flex items-center justify-center gap-2">
                        {pickedSyllables.length === 0 ? (
                          <span className="text-xs text-slate-400">اضغط المقاطع في الأسفل...</span>
                        ) : (
                          pickedSyllables.map((i, k) => (
                            <span
                              key={k}
                              className="px-4 py-1.5 rounded-xl bg-emerald-100 text-emerald-950 font-amiri text-2xl font-black"
                            >
                              {activePuzzle.shuffledSyllables[i]}
                            </span>
                          ))
                        )}
                      </div>

                      <div className="flex flex-wrap justify-center gap-2.5">
                        {activePuzzle.shuffledSyllables.map((syl, i) => (
                          <button
                            key={i}
                            type="button"
                            disabled={pickedSyllables.includes(i)}
                            onClick={() => handlePickSyllable(i)}
                            className={`px-5 py-2.5 rounded-2xl font-amiri text-2xl font-black border cursor-pointer transition-all ${
                              pickedSyllables.includes(i)
                                ? 'bg-slate-100 text-slate-400 border-slate-200'
                                : 'bg-white hover:bg-amber-200 text-slate-900 border-amber-300 shadow-xs'
                            }`}
                          >
                            {syl}
                          </button>
                        ))}
                      </div>

                      {puzzleSolved !== null && (
                        <div
                          className={`p-3 rounded-xl text-xs font-black flex items-center justify-between ${
                            puzzleSolved
                              ? 'bg-emerald-100 text-emerald-950'
                              : 'bg-rose-100 text-rose-950'
                          }`}
                        >
                          <span>
                            {puzzleSolved
                              ? `أحسنت يا بطل! الكلمة هي: ${activePuzzle.targetWord}`
                              : `حاول مجدداً! الترتيب الصحيح: ${activePuzzle.syllables.join(' + ')}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setPickedSyllables([]);
                              setPuzzleSolved(null);
                              if (puzzleSolved) {
                                setPuzzleIdx((p) => (p + 1) % syllablePuzzles.length);
                              }
                            }}
                            className="px-3 py-1 rounded-lg bg-white text-slate-900 cursor-pointer"
                          >
                            {puzzleSolved ? 'الكلمة التالية' : 'إعادة المحاولة'}
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-slate-600">تتوفر مقاطع إضافية في بقية دروس الوحدة.</p>
                  )}
                </div>
              )}

              {/* Game 1: Phoneme & Rule Hunter */}
              {activeGameIdx === 1 && (
                <div className="p-5 rounded-2xl bg-sky-50 border border-sky-200 space-y-4">
                  <p className="text-sm font-black text-sky-950">{phonemeRound.promptAr}</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {phonemeRound.cards.map((c) => {
                      const picked = huntedWords.includes(c.word);
                      let style = 'bg-white border-sky-200 text-slate-900';
                      if (huntChecked) {
                        if (c.isMatch && picked) style = 'bg-emerald-100 border-emerald-500 text-emerald-950';
                        else if (c.isMatch && !picked) style = 'bg-amber-100 border-amber-500 text-amber-950';
                        else if (!c.isMatch && picked) style = 'bg-rose-100 border-rose-500 text-rose-950';
                      } else if (picked) {
                        style = 'bg-sky-600 border-sky-700 text-white';
                      }

                      return (
                        <button
                          key={c.word}
                          type="button"
                          onClick={() => {
                            audioManager.speakArabic(c.word, 0.85);
                            if (huntChecked) return;
                            setHuntedWords((prev) =>
                              prev.includes(c.word)
                                ? prev.filter((x) => x !== c.word)
                                : [...prev, c.word]
                            );
                          }}
                          className={`p-3.5 rounded-2xl border-2 font-amiri text-xl font-black cursor-pointer transition-all ${style}`}
                        >
                          {c.word}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={checkPhonemeHunt}
                      className="px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-black cursor-pointer"
                    >
                      تحقق من اختياراتي
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHuntedWords([]);
                        setHuntChecked(false);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      إعادة اللعب
                    </button>
                  </div>
                </div>
              )}

              {/* Game 2: Vocab & Missing Letter */}
              {activeGameIdx === 2 && (
                <div className="space-y-3">
                  {vocabChallenges.map((item) => (
                    <div key={item.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <p className="text-sm font-black text-slate-900">{item.question}</p>
                      <div className="flex flex-wrap gap-2">
                        {item.options.map((opt, idx) => {
                          const chosen = vocabAnswers[item.id];
                          const isSelected = chosen === idx;
                          const isCorrect = idx === item.correctIndex;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setVocabAnswers((prev) => ({ ...prev, [item.id]: idx }));
                                if (isCorrect) {
                                  audioManager.play('correct');
                                  persistStep('games', 'review_words', 'تحدي مفردات الدرس', 100, 1, [item.word], [], [], false);
                                } else {
                                  audioManager.play('wrong');
                                }
                              }}
                              className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                                isSelected
                                  ? isCorrect
                                    ? 'bg-emerald-600 text-white border-emerald-700'
                                    : 'bg-rose-600 text-white border-rose-700'
                                  : 'bg-white hover:bg-amber-50 text-slate-800 border-slate-300'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {vocabAnswers[item.id] !== undefined && (
                        <p className="text-xs font-bold text-emerald-800">{item.explanation}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 7: DIAGNOSTIC + AUTO-REVIEW + LESSON GEMINI SUPPORT PLAN */}
          {activeTab === 'diagnostic' && (
            <div className="space-y-5">
              {/* Automatic Review for Unmastered Skills & Words */}
              <div className="bg-amber-50/80 rounded-3xl p-5 border border-amber-300 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h4 className="font-black text-amber-950 text-sm flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 text-amber-700" />
                    <span>المراجعة التلقائية للمهارات والكلمات غير المتقنة</span>
                  </h4>
                  <span className="text-[11px] font-bold text-amber-800">
                    تتجدد تلقائياً بناءً على أخطائك في القراءة والإملاء والتقويم
                  </span>
                </div>

                {autoReview.reviewWords.length === 0 && autoReview.reviewSkills.length === 0 ? (
                  <p className="text-xs font-bold text-emerald-800">
                    ممتاز! لا توجد مهارات أو كلمات متعثرة حالياً. واصل التميز!
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {autoReview.reviewSkills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {autoReview.reviewSkills.map((sk) => (
                          <span
                            key={sk}
                            className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-950 text-xs font-bold"
                          >
                            مهارة تحتاج تعزيزاً: {sk}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {autoReview.reviewWords.map((word) => (
                        <div
                          key={word}
                          className="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-xl border border-amber-300"
                        >
                          <span className="font-amiri text-base font-black text-slate-900">{word}</span>
                          <button
                            type="button"
                            onClick={() => audioManager.speakArabic(word, 0.72)}
                            className="text-amber-700 hover:text-amber-900 cursor-pointer"
                            title="نطق"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await persistStep(
                                'diagnostic',
                                'review_words',
                                `إتقان كلمة ${word}`,
                                100,
                                1,
                                [word],
                                [],
                                [],
                                false,
                                { resolvedWords: [word] }
                              );
                              notify(`أحسنت! نُقلت «${word}» إلى قائمة الكلمات المتقنة.`);
                            }}
                            className="text-[10px] px-2 py-0.5 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                          >
                            أتقنتها ✓
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Diagnostic Assessment */}
              <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-4">
                <h4 className="font-black text-slate-900 text-base flex items-center gap-2">
                  <Stethoscope className="w-5 h-5 text-emerald-600" />
                  <span>التقويم التشخيصي السريع للدرس</span>
                </h4>

                <div className="space-y-3">
                  {diagnosticQuestions.map((q, qIdx) => (
                    <div key={q.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <p className="text-sm font-black text-slate-900">
                        {qIdx + 1}. {q.question}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, oIdx) => {
                          const selected = diagAnswers[q.id] === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => setDiagAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                              className={`text-right px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                                selected
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-white text-slate-800 border-slate-200 hover:bg-emerald-50'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={submitLessonDiagnostic}
                    className="px-5 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black cursor-pointer"
                  >
                    تصحيح التقويم التشخيصي وحفظ التقدم
                  </button>
                  <button
                    type="button"
                    disabled={planLoading}
                    onClick={generateLessonSupportPlan}
                    className="px-5 py-2.5 rounded-2xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>{planLoading ? 'جارٍ إعداد الخطة...' : 'توليد خطة دعم شخصية بالذكاء الاصطناعي'}</span>
                  </button>
                </div>

                {diagSummary && (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-950 flex flex-wrap items-center justify-between gap-2">
                    <span>نتيجتك في التقويم التشخيصي للدرس: {diagSummary.scorePercent}٪</span>
                    {diagSummary.weakSkills.length > 0 && (
                      <span className="text-rose-700">
                        تحتاج دعم في: {diagSummary.weakSkills.join(' • ')}
                      </span>
                    )}
                  </div>
                )}

                {lessonPlan?.error && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-bold">
                    {lessonPlan.error}
                  </div>
                )}

                {lessonPlan?.summaryTitle && (
                  <div className="p-5 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <h5 className="font-black text-indigo-950 text-sm flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-amber-500" />
                        <span>{lessonPlan.summaryTitle}</span>
                      </h5>
                      <span className="text-[11px] font-bold text-indigo-800">
                        التركيز: {lessonPlan.focusSkill}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-700">{lessonPlan.encouragementMessage}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {lessonPlan.dailySteps?.map((step, i) => (
                        <div key={i} className="p-3 rounded-xl bg-white border border-indigo-200 space-y-1">
                          <div className="flex justify-between text-xs font-black text-indigo-900">
                            <span>{step.day}</span>
                            <span>{step.minutes} د</span>
                          </div>
                          <p className="text-xs text-slate-700">{step.goal}</p>
                          <div className="flex flex-wrap gap-1 pt-1">
                            {step.exerciseWords.map((w) => (
                              <button
                                key={w}
                                type="button"
                                onClick={() => audioManager.speakArabic(w, 0.78)}
                                className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-900 text-xs font-amiri font-bold cursor-pointer"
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
