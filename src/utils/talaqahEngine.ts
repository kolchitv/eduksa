import {
  normalizeArabicForMatch,
  segmentWordToLettersAndSyllables,
  stripTashkeel,
} from './arabicPhonicsEngine';
import { SaudiCurriculumLessonContext } from './saudiCurriculumEngine';

export type TashkeelDisplayMode = 'full' | 'partial' | 'none';

export type ReadingTokenStatus =
  | 'matched'
  | 'omitted'
  | 'substituted'
  | 'inserted'
  | 'hesitation';

export interface DetailedReadingWordResult {
  index: number;
  target: string;
  spoken?: string;
  status: ReadingTokenStatus;
}

export interface DetailedReadingAnalysis {
  accuracyPercent: number;
  wcpm: number;
  durationSeconds: number;
  totalTargetWords: number;
  correctWordsCount: number;
  omittedCount: number;
  substitutedCount: number;
  insertedCount: number;
  hesitationCount: number;
  speedRewardUnlocked: boolean; // Accuracy >= 85% required before rewarding WCPM speed
  confidenceScore: number | null;
  confidenceReliable: boolean;
  confidenceWarningAr: string;
  wordResults: DetailedReadingWordResult[];
  difficultWords: string[];
  masteredWords: string[];
  detectedClinicSkills: string[];
}

export interface SpacedRepetitionCard {
  word: string;
  lessonId: string;
  skillTag: string;
  intervalDays: number;
  streak: number;
  nextReviewAt: string; // ISO date
  lastPracticedAt: string;
}

export interface DiagnosticAxisScore {
  axisId:
    | 'letter_sounds'
    | 'short_long_vowels'
    | 'tanween_sukoon_shadda'
    | 'blending_analysis'
    | 'syllable_reading'
    | 'word_reading'
    | 'sentence_reading'
    | 'passage_reading'
    | 'comprehension';
  titleAr: string;
  scorePercent: number;
  mastered: boolean;
}

export interface TalaqahDiagnosticResult {
  takenAt: string;
  overallScore: number;
  startingLevelCode: 'level_1_letters' | 'level_2_syllables' | 'level_3_words' | 'level_4_fluency';
  startingLevelTitleAr: string;
  startingLevelDescAr: string;
  axes: DiagnosticAxisScore[];
  recommendedClinicSkills: string[];
}

export interface TalaqahAttemptRecord {
  id: string;
  dateIso: string;
  lessonId: string;
  lessonTitle: string;
  difficultyBand: 'decoding' | 'short_sentence' | 'passage';
  accuracyPercent: number;
  wcpm: number;
  comprehensionPercent?: number;
  verifiedBy: 'speech_auto' | 'parent_teacher_manual';
}

export interface TalaqahStudentState {
  studentName: string;
  tashkeelPreference: TashkeelDisplayMode;
  stars: number;
  streakDays: number;
  lastPracticeDateKey: string;
  dailyMissionDateKey: string;
  dailyCompletedTasks: string[]; // ['review', 'clinic', 'fluency', 'comprehension']
  badges: string[];
  completedActivityIds: string[];
  diagnosticResult: TalaqahDiagnosticResult | null;
  spacedCards: SpacedRepetitionCard[];
  clinicMasteredSkills: string[];
  clinicSkillsNeedingSupport: string[];
  attemptsHistory: TalaqahAttemptRecord[];
  parentConsentApproved: boolean;
}

const TALAQAH_STORAGE_KEY = 'arabicksa_talaqah_v1';

export function getTodayKeyLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function createInitialTalaqahState(studentName = 'بطل طلاقة'): TalaqahStudentState {
  return {
    studentName,
    tashkeelPreference: 'full',
    stars: 0,
    streakDays: 0,
    lastPracticeDateKey: '',
    dailyMissionDateKey: getTodayKeyLocal(),
    dailyCompletedTasks: [],
    badges: [],
    completedActivityIds: [],
    diagnosticResult: null,
    spacedCards: [],
    clinicMasteredSkills: [],
    clinicSkillsNeedingSupport: [],
    attemptsHistory: [],
    parentConsentApproved: false,
  };
}

export function loadTalaqahState(studentName?: string): TalaqahStudentState {
  if (typeof window === 'undefined') return createInitialTalaqahState(studentName);
  try {
    const raw = localStorage.getItem(TALAQAH_STORAGE_KEY);
    if (!raw) return createInitialTalaqahState(studentName);
    const parsed = JSON.parse(raw) as Partial<TalaqahStudentState>;
    const base = createInitialTalaqahState(studentName || parsed.studentName);
    const today = getTodayKeyLocal();
    const isSameDay = parsed.dailyMissionDateKey === today;
    return {
      ...base,
      ...parsed,
      dailyMissionDateKey: today,
      dailyCompletedTasks: isSameDay && Array.isArray(parsed.dailyCompletedTasks)
        ? parsed.dailyCompletedTasks
        : [],
      spacedCards: Array.isArray(parsed.spacedCards) ? parsed.spacedCards : [],
      attemptsHistory: Array.isArray(parsed.attemptsHistory) ? parsed.attemptsHistory : [],
      badges: Array.isArray(parsed.badges) ? parsed.badges : [],
      completedActivityIds: Array.isArray(parsed.completedActivityIds)
        ? parsed.completedActivityIds
        : [],
      clinicMasteredSkills: Array.isArray(parsed.clinicMasteredSkills)
        ? parsed.clinicMasteredSkills
        : [],
      clinicSkillsNeedingSupport: Array.isArray(parsed.clinicSkillsNeedingSupport)
        ? parsed.clinicSkillsNeedingSupport
        : [],
    };
  } catch {
    return createInitialTalaqahState(studentName);
  }
}

export function saveTalaqahState(state: TalaqahStudentState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TALAQAH_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota error
  }
}

/**
 * Progressive Tashkeel Removal (إزالة التشكيل تدريجياً عندما يسمح مستوى الطفل):
 * - 'full': full Arabic diacritics
 * - 'partial': keeps Shadda (\u0651), Sukun (\u0652), and Tanween (\u064B-\u064D), removes Fatha/Damma/Kasra
 * - 'none': clean unvocalized script for fluent readers
 */
export function formatTextByTashkeelLevel(
  text: string,
  level: TashkeelDisplayMode
): string {
  if (level === 'full') return text;
  if (level === 'partial') {
    return text.replace(/[\u064E\u064F\u0650\u0670]/g, '');
  }
  return stripTashkeel(text);
}

/**
 * Honest reading analysis:
 * Detects omissions, substitutions, insertions, and repeated-word hesitations,
 * calculates WCPM, enforces Accuracy-Before-Speed (>=85%), and explicitly flags
 * when automated speech recognition cannot reliably verify diacritics/children's articulation.
 */
export function analyzeReadingPerformance(params: {
  targetText: string;
  spokenTranscript: string;
  durationSeconds: number;
  speechConfidence?: number | null;
  manualOverrides?: Record<number, ReadingTokenStatus>;
}): DetailedReadingAnalysis {
  const targetTokens = params.targetText.trim().split(/\s+/).filter(Boolean);
  const spokenRawTokens = params.spokenTranscript
    .trim()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const spokenNormTokens = spokenRawTokens.map((t) => normalizeArabicForMatch(t)).filter(Boolean);

  if (targetTokens.length === 0) {
    return {
      accuracyPercent: 0,
      wcpm: 0,
      durationSeconds: Math.max(1, params.durationSeconds),
      totalTargetWords: 0,
      correctWordsCount: 0,
      omittedCount: 0,
      substitutedCount: 0,
      insertedCount: 0,
      hesitationCount: 0,
      speedRewardUnlocked: false,
      confidenceScore: params.speechConfidence ?? null,
      confidenceReliable: false,
      confidenceWarningAr: 'لا يوجد نص مستهدف للتحليل.',
      wordResults: [],
      difficultWords: [],
      masteredWords: [],
      detectedClinicSkills: [],
    };
  }

  // Detect consecutive repeated spoken words as hesitations (تردد / تكرار)
  let hesitationDetectedFromSpeech = 0;
  for (let i = 1; i < spokenNormTokens.length; i++) {
    if (spokenNormTokens[i] && spokenNormTokens[i] === spokenNormTokens[i - 1]) {
      hesitationDetectedFromSpeech++;
    }
  }

  const uniqueSpoken = Array.from(new Set(spokenNormTokens));
  const usedSpokenIndices = new Set<number>();
  const wordResults: DetailedReadingWordResult[] = [];
  const clinicFlags = new Set<string>();

  targetTokens.forEach((targetWord, idx) => {
    const manualStatus = params.manualOverrides?.[idx];
    if (manualStatus) {
      wordResults.push({ index: idx, target: targetWord, status: manualStatus });
      return;
    }

    const cleanTarget = normalizeArabicForMatch(targetWord);
    // Look around expected window [idx - 1 .. idx + 2] first, then anywhere
    let matchedSpokenIdx = -1;
    for (
      let sIdx = Math.max(0, idx - 1);
      sIdx < Math.min(spokenNormTokens.length, idx + 3);
      sIdx++
    ) {
      if (!usedSpokenIndices.has(sIdx) && spokenNormTokens[sIdx] === cleanTarget) {
        matchedSpokenIdx = sIdx;
        break;
      }
    }
    if (matchedSpokenIdx === -1) {
      matchedSpokenIdx = spokenNormTokens.findIndex(
        (tok, sIdx) => !usedSpokenIndices.has(sIdx) && tok === cleanTarget
      );
    }

    if (matchedSpokenIdx !== -1) {
      usedSpokenIndices.add(matchedSpokenIdx);
      const prevWasSame =
        matchedSpokenIdx > 0 && spokenNormTokens[matchedSpokenIdx - 1] === cleanTarget;
      if (prevWasSame) {
        wordResults.push({
          index: idx,
          target: targetWord,
          spoken: spokenRawTokens[matchedSpokenIdx],
          status: 'hesitation',
        });
        clinicFlags.add('التوقف المتكرر');
      } else {
        wordResults.push({
          index: idx,
          target: targetWord,
          spoken: spokenRawTokens[matchedSpokenIdx],
          status: 'matched',
        });
      }
    } else if (spokenNormTokens[idx] && spokenNormTokens[idx] !== cleanTarget) {
      usedSpokenIndices.add(idx);
      wordResults.push({
        index: idx,
        target: targetWord,
        spoken: spokenRawTokens[idx],
        status: 'substituted',
      });
    } else {
      wordResults.push({
        index: idx,
        target: targetWord,
        status: 'omitted',
      });
    }

    // Clinic tag inspection if not clean match
    const finalStatus = wordResults[wordResults.length - 1].status;
    if (finalStatus !== 'matched') {
      const stripped = stripTashkeel(targetWord);
      if (targetWord.includes('\u0652')) clinicFlags.add('صعوبة قراءة الحرف الساكن');
      if (targetWord.includes('\u0651') || /[\u064B-\u064D]/.test(targetWord)) {
        clinicFlags.add('صعوبة الشدة والتنوين');
      }
      if (/[اوي]/.test(stripped.slice(1))) clinicFlags.add('الخلط بين الحركات والمدود');
      if (/[ذدضصطتظزقك]/.test(stripped)) clinicFlags.add('الخلط بين الحروف المتشابهة');
    }
  });

  const extraSpokenCount = Math.max(0, uniqueSpoken.length - usedSpokenIndices.size);
  const insertedCount = Math.max(
    extraSpokenCount,
    Math.max(0, spokenNormTokens.length - targetTokens.length - hesitationDetectedFromSpeech)
  );

  const correctWordsCount = wordResults.filter((r) => r.status === 'matched').length;
  const omittedCount = wordResults.filter((r) => r.status === 'omitted').length;
  const substitutedCount = wordResults.filter((r) => r.status === 'substituted').length;
  const hesitationCount =
    wordResults.filter((r) => r.status === 'hesitation').length + hesitationDetectedFromSpeech;

  const accuracyPercent = Math.round((correctWordsCount / targetTokens.length) * 100);
  const safeDuration = Math.max(3, Math.round(params.durationSeconds || 10));
  const wcpm = Math.round((correctWordsCount / safeDuration) * 60);
  const speedRewardUnlocked = accuracyPercent >= 85;

  const difficultWords = wordResults
    .filter((r) => r.status !== 'matched')
    .map((r) => r.target);
  const masteredWords = wordResults
    .filter((r) => r.status === 'matched')
    .map((r) => r.target);

  if (hesitationCount > 0) clinicFlags.add('التوقف المتكرر');
  if (wcpm > 0 && wcpm < 20 && accuracyPercent < 85) clinicFlags.add('التهجئة البطيئة');

  // Strict honesty about automated Arabic child voice recognition limitations
  const hasManual = params.manualOverrides && Object.keys(params.manualOverrides).length > 0;
  const conf = params.speechConfidence ?? null;
  const confidenceReliable = Boolean(
    hasManual || (conf !== null && conf >= 0.72 && spokenNormTokens.length >= 2)
  );

  let confidenceWarningAr = '';
  if (hasManual) {
    confidenceWarningAr =
      'تم التحقق يدويًا من ولي الأمر/المعلم — النتيجة معتمدة بدقة عالية.';
  } else if (conf === null) {
    confidenceWarningAr =
      'ملاحظة تربوية مهمة: المطابقة النصية لا تكشف أخطاء الحركات والتشكيل أو مخارج أصوات الأطفال؛ يُرجى المراجعة بالاستماع للتسجيل أو التقييم اليدوي من المعلم/ولي الأمر.';
  } else if (conf < 0.72) {
    confidenceWarningAr = `ثقة التعرف الصوتي الآلي منخفضة (${Math.round(
      conf * 100
    )}٪) مع صوت الطفل أو الفصحى؛ أعد القراءة بوضوح أو اعتمد تقييم المعلم/ولي الأمر اليدوي.`;
  } else {
    confidenceWarningAr =
      'ثقة النص الملتقط مقبولة، لكن التقنية الآلية لا تقيس التشكيل الداخلي بدقة تامة؛ تحقّق بالاستماع لتسجيل الطفل عند الشك.';
  }

  return {
    accuracyPercent,
    wcpm,
    durationSeconds: safeDuration,
    totalTargetWords: targetTokens.length,
    correctWordsCount,
    omittedCount,
    substitutedCount,
    insertedCount,
    hesitationCount,
    speedRewardUnlocked,
    confidenceScore: conf,
    confidenceReliable,
    confidenceWarningAr,
    wordResults,
    difficultWords,
    masteredWords,
    detectedClinicSkills: Array.from(clinicFlags),
  };
}

/**
 * Generates a Cumulative Reading Pyramid (هرم القراءة التراكمي) directly from a lesson sentence
 */
export function buildCumulativeReadingPyramid(sentence: string): string[] {
  const words = sentence.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const rows: string[] = [];
  for (let i = 1; i <= Math.min(words.length, 7); i++) {
    rows.push(words.slice(0, i).join(' '));
  }
  if (words.length > 7) {
    rows.push(words.join(' '));
  }
  return rows;
}

/**
 * Builds Word Families (عائلات الكلمات) anchored to the active lesson's learned letters & words
 */
export function buildWordFamiliesForContext(
  ctx: SaudiCurriculumLessonContext
): Array<{ title: string; rule: string; words: string[] }> {
  const targetChar = ctx.targetLetters[0] || 'م';
  const words = ctx.targetWords.map((w) => w.word);
  const matchingLessonWords = words.filter((w) => stripTashkeel(w).includes(targetChar));

  const curatedByLetter: Record<string, { title: string; rule: string; words: string[] }> = {
    م: {
      title: 'عائلة حرف الميم (مَـ / مَا / ـم)',
      rule: 'مراقبة شكل الميم ومواضعه وأصواته مع الحركات والمدود',
      words: ['مَرْيَمُ', 'مِشْعَلٌ', 'مَطْعَمٌ', 'قَلَمٌ', 'أُمِّي'],
    },
    ب: {
      title: 'عائلة حرف الباء (بَـ / بِـ / بُو)',
      rule: 'تركيب كلمات الأسرة والبيت المكونة من الحروف المدروسة',
      words: ['بَيْتٌ', 'بَابٌ', 'كُتُبٌ', 'بِلَادِي', 'حَاسُوبٌ'],
    },
    ل: {
      title: 'عائلة حرف اللام والمقطع (بَلْ / بَلَدُ)',
      rule: 'التمييز بين اللام المتحركة واللام الساكنة في القراءة السريعة',
      words: ['بَلَدُ', 'بَدَلُ', 'دَبَلَ', 'لِمَاذَا', 'جَلَسَتْ'],
    },
    د: {
      title: 'عائلة حرف الدال والكلمات التراكمية (م، ب، ل، د)',
      rule: 'دمج حروف الوحدة الأولى الستة لتكوين كلمات مقروءة بطلاقة',
      words: ['دَامَ', 'دِيمُ', 'دُودُ', 'بَلَدُ', 'دَلْوُ', 'بِلَادِي'],
    },
  };

  const families: Array<{ title: string; rule: string; words: string[] }> = [];
  if (curatedByLetter[targetChar]) {
    families.push(curatedByLetter[targetChar]);
  } else if (matchingLessonWords.length > 0) {
    families.push({
      title: `عائلة كلمات حرف (${targetChar}) بالدرس`,
      rule: `كلمات مختارة من نص «${ctx.lessonTitle}» تشترك في حرف (${targetChar})`,
      words: matchingLessonWords.slice(0, 6),
    });
  }

  // Long vowel pattern family from the lesson
  const maddWords = words.filter((w) => /[اوي]/.test(stripTashkeel(w).slice(1))).slice(0, 5);
  if (maddWords.length >= 2) {
    families.push({
      title: 'عائلة الكلمات ذات المقطع الطويل (المد)',
      rule: 'التركيز على إطالة صوت حرف المد مقدار حركتين أثناء القراءة',
      words: maddWords,
    });
  }

  // Syllable pattern inspection
  const twoSyllableWords = words
    .filter((w) => segmentWordToLettersAndSyllables(w).syllables.length === 2)
    .slice(0, 5);
  if (twoSyllableWords.length >= 2) {
    families.push({
      title: 'عائلة الكلمات ثنائية المقاطع (تدريب الانطلاق السريع)',
      rule: 'قراءة المقطعين دفعة واحدة دون تقطيع بطيء',
      words: twoSyllableWords,
    });
  }

  return families.length > 0
    ? families
    : [
        {
          title: 'كلمات الدرس الأساسية',
          rule: 'قراءة مترابطة للكلمات الأكثر وروداً في الدرس',
          words: words.slice(0, 6),
        },
      ];
}

export const CONFUSABLE_PAIRS_BANK = [
  { a: 'دَرَسَ', b: 'ذَهَبَ', pair: 'د / ذ', note: 'الذال يخرج فيه طرف اللسان، والدال لا يخرج' },
  { a: 'صَالِحٌ', b: 'سَمَكَةٌ', pair: 'ص / س', note: 'الصاد حرف مفخم، والسين حرف مرقق' },
  { a: 'ضِرْسٌ', b: 'دَرْسٌ', pair: 'ض / د', note: 'الضاد مفخمة ومستطيلة، والدال مرققة' },
  { a: 'طَارِقٌ', b: 'تِينٌ', pair: 'ط / ت', note: 'الطاء مفخمة، والتاء مرققة' },
  { a: 'قَلَمٌ', b: 'كَلْبٌ', pair: 'ق / ك', note: 'القاف من أقصى اللسان مفخمة، والكاف مرققة' },
  { a: 'عَلَمٌ', b: 'غَزَالٌ', pair: 'ع / غ', note: 'الغين فوقها نقطة وتخرج من أدنى الحلق' },
  { a: 'جَمَلٌ', b: 'حَمَلٌ', pair: 'ج / ح / خ', note: 'موقع النقطة يغير الحرف والصوت والمعنى' },
  { a: 'سَاحَةٌ', b: 'شَاطِئٌ', pair: 'س / ش', note: 'الشين لها ٣ نقاط وصوتها متفشٍ' },
];

export interface TalaqahDiagnosticQuestion {
  id: string;
  axisId: DiagnosticAxisScore['axisId'];
  axisTitle: string;
  promptAr: string;
  spokenAudio?: string;
  options: string[];
  correctIndex: number;
}

export const TALAQAH_DIAGNOSTIC_9_AXES: TalaqahDiagnosticQuestion[] = [
  {
    id: 'td-1',
    axisId: 'letter_sounds',
    axisTitle: '١. معرفة أصوات الحروف',
    promptAr: 'أي كلمة تبدأ بصوت حرف الذال (ذ) بإخراج طرف اللسان؟',
    spokenAudio: 'ذَهَبَ',
    options: ['ذَهَبَ', 'دَرَسَ', 'زَارَ', 'رَسَمَ'],
    correctIndex: 0,
  },
  {
    id: 'td-2',
    axisId: 'short_long_vowels',
    axisTitle: '٢. الحركات القصيرة والطويلة',
    promptAr: 'اختر الكلمة التي تحوي صوتاً طويلاً ممدوداً بالواو (دُو / بُو):',
    spokenAudio: 'دُودُ',
    options: ['دُودُ', 'بَلَدُ', 'وَلَدُ', 'قَلَمُ'],
    correctIndex: 0,
  },
  {
    id: 'td-3',
    axisId: 'tanween_sukoon_shadda',
    axisTitle: '٣. التنوين والسكون والشدة',
    promptAr: 'أي كلمة تحتوي على مقطع ساكن (حرف متحرك مع حرف ساكن)؟',
    spokenAudio: 'مَدْرَسَةٌ',
    options: ['مَدْرَسَةٌ', 'كَتَبَ', 'قَرَأَ', 'دَارُ'],
    correctIndex: 0,
  },
  {
    id: 'td-4',
    axisId: 'blending_analysis',
    axisTitle: '٤. الدمج والتحليل الصوتي',
    promptAr: 'ما الكلمة الناتجة عن دمج المقاطع: [بِـ] + [لَا] + [دِي]؟',
    spokenAudio: 'بِلَادِي',
    options: ['بِلَادِي', 'بَلَدِي', 'بُيُوتِي', 'دَرَّاجَتِي'],
    correctIndex: 0,
  },
  {
    id: 'td-5',
    axisId: 'syllable_reading',
    axisTitle: '٥. قراءة المقاطع',
    promptAr: 'ما المقطع الطويل المناسب لكلمة (حَـ ... قَـة) لتصبح حَدِيقَة؟',
    spokenAudio: 'حَدِيقَة',
    options: ['دِي', 'دَ', 'دُو', 'دْ'],
    correctIndex: 0,
  },
  {
    id: 'td-6',
    axisId: 'word_reading',
    axisTitle: '٦. قراءة الكلمات',
    promptAr: 'اختر القراءة الصحيحة للكلمة التي سمعتها (مُتَرَابِطَةٌ):',
    spokenAudio: 'مُتَرَابِطَةٌ',
    options: ['مُتَرَابِطَةٌ', 'مُتَفَرِّقَةٌ', 'مُتَعَاوِنٌ', 'مُرَتَّبَةٌ'],
    correctIndex: 0,
  },
  {
    id: 'td-7',
    axisId: 'sentence_reading',
    axisTitle: '٧. قراءة الجمل',
    promptAr: 'رتّب الكلمات لتقرأ جملة صحيحة المعنى: (أُسْرَتِي - أَنَا - أُحِبُّ)',
    spokenAudio: 'أَنَا أُحِبُّ أُسْرَتِي',
    options: ['أَنَا أُحِبُّ أُسْرَتِي', 'أُسْرَتِي أَنَا أُحِبُّ', 'أُحِبُّ أَنَا أُسْرَتِي'],
    correctIndex: 0,
  },
  {
    id: 'td-8',
    axisId: 'passage_reading',
    axisTitle: '٨. قراءة النصوص',
    promptAr: 'اقرأ: «أُمِّي تَسْقِي وَرْدَ الْحَدِيقَةِ، وَأَبِي يَقْرَأُ الْجَرِيدَةَ». ماذا يفعل الأب؟',
    spokenAudio: 'أمي تسقي ورد الحديقة، وأبي يقرأ الجريدة.',
    options: ['يَقْرَأُ الْجَرِيدَةَ', 'يَسْقِي الْوَرْدَ', 'يَرْكَبُ الدَّرَّاجَةَ', 'يَلْعَبُ بِالْكُرَةِ'],
    correctIndex: 0,
  },
  {
    id: 'td-9',
    axisId: 'comprehension',
    axisTitle: '٩. الفهم القرائي',
    promptAr: 'لماذا أمر الطبيب فوازاً بعدم الإكثار من الحلوى؟',
    options: [
      'لأَنَّ الإِكْثَارَ مِنَ الْحَلْوَى يَضُرُّ الأَسْنَانَ',
      'لأَنَّ لَوْنَهَا غَيْرُ جَمِيلٍ',
      'لأَنَّهَا بَارِدَةٌ جِدًّا',
      'لِكَيْ يَنَامَ مُبَكِّرًا',
    ],
    correctIndex: 0,
  },
];

export interface ClinicDifficultyBankItem {
  id: string;
  skillName: string;
  descriptionAr: string;
  drills: Array<{
    prompt: string;
    audioWord?: string;
    options: string[];
    correctIndex: number;
    tip: string;
  }>;
}

export const SMART_READING_CLINIC_BANK: ClinicDifficultyBankItem[] = [
  {
    id: 'confusable-letters',
    skillName: 'الخلط بين الحروف المتشابهة',
    descriptionAr: 'تمارين تمييز بصري وسمعي بين الحروف المتقاربة في المخرج أو الشكل (د/ذ، ص/ض، س/ش، ت/ط).',
    drills: [
      {
        prompt: 'استمع وحدد الكلمة التي تبدأ بحرف الضاد (ض) المفخم:',
        audioWord: 'ضِرْسِي',
        options: ['ضِرْسِي', 'دَرْسِي', 'صَدِيقِي'],
        correctIndex: 0,
        tip: 'الضاد مفخمة ولها نقطة، بينما الدال مرققة والصاد بلا نقطة.',
      },
      {
        prompt: 'اختر الكلمة التي تبدأ بالذال (ذ):',
        audioWord: 'ذَهَبَ',
        options: ['ذَهَبَ', 'دَرَسَ', 'زَرَعَ'],
        correctIndex: 0,
        tip: 'أخرج طرف لسانك بلطف عند نطق حرف الذال.',
      },
    ],
  },
  {
    id: 'vowels-madd',
    skillName: 'الخلط بين الحركات والمدود',
    descriptionAr: 'التفريق بين زمن الحركة القصيرة (حركة واحدة) وزمن المد الطويل (حركتان).',
    drills: [
      {
        prompt: 'أي كلمة تحوي مداً بالألف (صوت طويل مَا / دَا)؟',
        audioWord: 'دَامَ',
        options: ['دَامَ', 'دَمَ', 'دَرَسَ'],
        correctIndex: 0,
        tip: 'أطل صوت الفتحة مع الألف في (دَا - مَ).',
      },
      {
        prompt: 'اختر الكلمة التي بها مدّ بالياء:',
        audioWord: 'دِيمُ',
        options: ['دِيمُ', 'دَمُ', 'دُودُ'],
        correctIndex: 0,
        tip: 'الكسرة مع الياء الساكنة تصنع مداً بالياء (دِيـ).',
      },
    ],
  },
  {
    id: 'phonemic-blending',
    skillName: 'صعوبة الدمج الصوتي',
    descriptionAr: 'تدريب متدرج على وصل المقاطع المتجاورة لتكوين كلمة واحدة بسلاسة.',
    drills: [
      {
        prompt: 'ادمج المقاطع التالية في كلمة واحدة: [بَـ] + [لَـ] + [دُ]',
        audioWord: 'بَلَدُ',
        options: ['بَلَدُ', 'بَدَلُ', 'دَبَلَ'],
        correctIndex: 0,
        tip: 'اقرأ المقطعين الأولين بسرعة (بَلَـ) ثم أضف الأخير (دُ).',
      },
      {
        prompt: 'ادمج: [نَـ] + [جَـ] + [حَ]',
        audioWord: 'نَجَحَ',
        options: ['نَجَحَ', 'حَجَنَ', 'جَنَحَ'],
        correctIndex: 0,
        tip: 'اربط كل حرف بالذي يليه دون توقف طويل.',
      },
    ],
  },
  {
    id: 'sukoon-reading',
    skillName: 'صعوبة قراءة الحرف الساكن',
    descriptionAr: 'الحرف الساكن لا يُنطق منفرداً؛ يُقرأ دفعة واحدة مع الحرف المتحرك قبله.',
    drills: [
      {
        prompt: 'أين المقطع الساكن في كلمة (دَلْوُ)؟',
        audioWord: 'دَلْوُ',
        options: ['دَلْـ', 'لْوُ', 'وُ'],
        correctIndex: 0,
        tip: 'قف قليلاً على اللام مع الدال: (دَلْـ) ثم انطق (وُ).',
      },
      {
        prompt: 'اختر النطق المقطعي الصحيح لكلمة (بَيْتُ):',
        audioWord: 'بَيْتُ',
        options: ['[بَيْـ] + [تُ]', '[بَـ] + [يْتُ]', '[بَيْتُ] دون مقطع ساكن'],
        correctIndex: 0,
        tip: 'الباء المفتوحة تمسك بالياء الساكنة: (بَيْـ).',
      },
    ],
  },
  {
    id: 'shadda-tanween',
    skillName: 'صعوبة الشدة والتنوين',
    descriptionAr: 'فكّ الحرف المشدد إلى ساكن + متحرك، وتمييز نون التنوين المنطوقة غير المكتوبة.',
    drills: [
      {
        prompt: 'الكلمة المنونة بتنوين الضم (يُنطق نوناً ولا يُكتب نوناً):',
        audioWord: 'قَلَمٌ',
        options: ['قَلَمٌ', 'قَلَمُنْ', 'قَلَمْ'],
        correctIndex: 0,
        tip: 'التنوين يُلفظ نوناً في آخر الاسم ولكن نكتب ضمتين (ـٌ).',
      },
      {
        prompt: 'أين الحرف المشدد (المضعف) في كلمة (أُمِّي)؟',
        audioWord: 'أُمِّي',
        options: ['الميم (مّ)', 'الألف (أُ)', 'الياء'],
        correctIndex: 0,
        tip: 'الميم المشددة عبارة عن ميم ساكنة + ميم مكسورة (أُمْ + مِي).',
      },
    ],
  },
  {
    id: 'slow-decoding',
    skillName: 'التهجئة البطيئة',
    descriptionAr: 'الانتقال من تهجئة حرف-بحرف إلى التقاط المقاطع الصوتية كاملة.',
    drills: [
      {
        prompt: 'اقرأ المقطعين معاً في نفسٍ واحد: [بَـا] + [بُ]',
        audioWord: 'بَابُ',
        options: ['بَابُ', 'دَارُ', 'جَارُ'],
        correctIndex: 0,
        tip: 'التقط المقطع الطويل بَا بلمحة عين ثم ألحق به بُ.',
      },
    ],
  },
  {
    id: 'frequent-pauses',
    skillName: 'التوقف المتكرر',
    descriptionAr: 'التدرب على ربط عبارات من كلمتين إلى ثلاث كلمات دون تقطع.',
    drills: [
      {
        prompt: 'أي عبارة تُقرأ متصلة دون وقف وسطها؟',
        audioWord: 'أَنَا أُحِبُّ أُسْرَتِي',
        options: ['أَنَا أُحِبُّ أُسْرَتِي', 'أَنَا ... أُحِبُّ ...', 'أُسْرَتِي فَقَطْ'],
        correctIndex: 0,
        tip: 'تدرّب على وصل (أَنَا أُحِبُّ) في نَفَسٍ واحد.',
      },
    ],
  },
  {
    id: 'sight-recognition',
    skillName: 'ضعف التعرف التلقائي على الكلمات',
    descriptionAr: 'تثبيت الكلمات البصرية عالية التكرار بالنظرة السريعة دون بطء التهجئة.',
    drills: [
      {
        prompt: 'التقط الكلمة البصرية الصحيحة سريعاً: (هَذِهِ)',
        audioWord: 'هَذِهِ',
        options: ['هَذِهِ', 'هَذَا', 'ذَلِكَ'],
        correctIndex: 0,
        tip: 'كلمة «هَذِهِ» بها ألف تُنطق ولا تُكتب — احفظ شكلها بصرياً.',
      },
    ],
  },
  {
    id: 'comprehension-weakness',
    skillName: 'ضعف فهم المقروء',
    descriptionAr: 'ربط القراءة بالمعنى المباشر واستخراج المعلومة من الجملة.',
    drills: [
      {
        prompt: 'اقرأ: «نَحْنُ نُسَاعِدُ أُمِّي فِي نَظَافَةِ الْمَنْزِلِ». ما الخُلُق المذكور؟',
        audioWord: 'نحن نساعد أمي في نظافة المنزل',
        options: ['التَّعَاوُنُ وَالنَّظَافَةُ', 'السَّفَرُ', 'النَّوْمُ'],
        correctIndex: 0,
        tip: 'بعد قراءة كل جملة اسأل نفسك: من؟ وماذا فعل؟',
      },
    ],
  },
];

export function updateSpacedCard(
  cards: SpacedRepetitionCard[],
  word: string,
  lessonId: string,
  skillTag: string,
  masteredNow: boolean
): SpacedRepetitionCard[] {
  const now = new Date();
  const idx = cards.findIndex((c) => stripTashkeel(c.word) === stripTashkeel(word));
  if (idx === -1) {
    if (masteredNow) return cards;
    const nextDate = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000);
    return [
      {
        word,
        lessonId,
        skillTag,
        intervalDays: 1,
        streak: 0,
        nextReviewAt: nextDate.toISOString(),
        lastPracticedAt: now.toISOString(),
      },
      ...cards,
    ].slice(0, 40);
  }

  const prev = cards[idx];
  const nextStreak = masteredNow ? prev.streak + 1 : 0;
  const nextInterval = masteredNow ? Math.min(7, Math.max(1, prev.intervalDays * 2)) : 1;
  const nextDate = new Date(now.getTime() + nextInterval * 24 * 60 * 60 * 1000);

  const updated = [...cards];
  if (nextStreak >= 3) {
    // Mastered after 3 successful spaced reviews!
    updated.splice(idx, 1);
    return updated;
  }
  updated[idx] = {
    ...prev,
    streak: nextStreak,
    intervalDays: nextInterval,
    nextReviewAt: nextDate.toISOString(),
    lastPracticedAt: now.toISOString(),
  };
  return updated;
}

export function getTreeStageForStars(stars: number): {
  title: string;
  emoji: string;
  nextMilestone: number;
  description: string;
} {
  if (stars < 25) {
    return {
      title: 'بذرة القراءة الواعدة',
      emoji: '🌱',
      nextMilestone: 25,
      description: 'كل تدريب يومي يروي بذرتك لتنمو وتكبر!',
    };
  }
  if (stars < 70) {
    return {
      title: 'شتلة الحروف والكلمات',
      emoji: '🌿',
      nextMilestone: 70,
      description: 'أوراق الطلاقة بدأت تنمو مع إتقانك للكلمات.',
    };
  }
  if (stars < 150) {
    return {
      title: 'شجرة القراءة المتألقة',
      emoji: '🌳',
      nextMilestone: 150,
      description: 'جذورك ثابتة في المقاطع والحركات وقراءة الجمل.',
    };
  }
  return {
    title: 'نخلة الطلاقة المثمرة',
    emoji: '🌴',
    nextMilestone: stars + 50,
    description: 'أحسنت يا بطل! تقرأ بطلاقة وفهم وثقة.',
  };
}
