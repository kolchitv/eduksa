import { Lesson, Unit } from '../types/curriculum';
import {
  segmentWordToLettersAndSyllables,
  stripTashkeel,
} from './arabicPhonicsEngine';

export type LessonSmartStepKey =
  | 'tutor'
  | 'shadowing'
  | 'recording'
  | 'phonics'
  | 'fluency_dictation'
  | 'games'
  | 'diagnostic';

export interface LessonProgressRecord {
  lessonId: string;
  completedSteps: LessonSmartStepKey[];
  bestDiagnosticScore: number;
  bestFluencyWpm: number;
  lastDictationScore: number;
  weakSkills: string[];
  difficultWords: string[];
  updatedAt: string;
}

export interface SyllablePuzzleItem {
  id: string;
  targetWord: string;
  syllables: string[];
  shuffledSyllables: string[];
  meaningHint?: string;
}

export interface PhonemeHunterRound {
  id: string;
  promptAr: string;
  ruleLabel: string;
  cards: Array<{
    word: string;
    isMatch: boolean;
  }>;
}

export interface VocabChallengeItem {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  word: string;
  explanation: string;
}

export interface LessonDiagnosticQuestion {
  id: string;
  skill: string;
  question: string;
  options: string[];
  correctIndex: number;
  targetWord: string;
  explanation: string;
}

const STORAGE_KEY = 'arabicksa_lesson_smart_v1';

export function extractLessonFullText(lesson: Lesson): string {
  if (lesson.verses && lesson.verses.length > 0) {
    return lesson.verses.map((v) => `${v.first} — ${v.second}`).join('، ');
  }
  return lesson.text || lesson.audioText || lesson.title;
}

export function extractLessonSentences(lesson: Lesson): string[] {
  if (lesson.verses && lesson.verses.length > 0) {
    return lesson.verses
      .map((v) => `${v.first} ${v.second}`.trim())
      .filter((s) => s.length >= 4);
  }
  const raw = (lesson.text || lesson.audioText || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[•]/g, '،');

  const chunks = raw
    .split(/[.!؟،؛:\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 2 && s.length >= 6);

  if (chunks.length > 0) {
    return chunks.slice(0, 8);
  }
  return [lesson.title];
}

export function detectLessonTargetLetter(lesson: Lesson): string | null {
  const titleClean = stripTashkeel(lesson.title);
  const parenMatch = titleClean.match(/\(([\u0621-\u064A])\)/);
  if (parenMatch) return parenMatch[1];

  const letterWordMap: Array<[RegExp, string]> = [
    [/الميم/, 'م'],
    [/الباء/, 'ب'],
    [/اللام/, 'ل'],
    [/الدال/, 'د'],
    [/النون/, 'ن'],
    [/الراء/, 'ر'],
    [/الصاد/, 'ص'],
    [/الفاء/, 'ف'],
    [/السين/, 'س'],
    [/القاف/, 'ق'],
    [/التاء/, 'ت'],
    [/الحاء/, 'ح'],
    [/الألف|الهمزة/, 'أ'],
    [/الطاء/, 'ط'],
    [/الزاي/, 'ز'],
    [/الواو/, 'و'],
    [/الجيم/, 'ج'],
    [/الشين/, 'ش'],
    [/الضاد/, 'ض'],
    [/العين/, 'ع'],
    [/الكاف/, 'ك'],
    [/الخاء/, 'خ'],
    [/الياء/, 'ي'],
    [/الذال/, 'ذ'],
    [/الهاء/, 'ه'],
    [/الثاء/, 'ث'],
    [/الغين/, 'غ'],
    [/الظاء/, 'ظ'],
  ];

  for (const [regex, char] of letterWordMap) {
    if (regex.test(titleClean)) return char;
  }
  return null;
}

export function extractLessonTargetWords(lesson: Lesson): Array<{ word: string; meaning?: string }> {
  const map = new Map<string, string | undefined>();

  if (lesson.vocabulary) {
    for (const v of lesson.vocabulary) {
      const firstToken = v.word.trim().split(/\s+/)[0];
      if (firstToken && stripTashkeel(firstToken).length >= 2) {
        map.set(firstToken, v.meaning);
      }
    }
  }

  const fullText = extractLessonFullText(lesson);
  const tokens = fullText
    .replace(/[()«».,:!؟؛•—]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => {
      const clean = stripTashkeel(w);
      return clean.length >= 2 && clean.length <= 10 && /^[\u0621-\u064A\u064B-\u065F\u0670]+$/.test(w);
    });

  for (const token of tokens) {
    const clean = stripTashkeel(token);
    const existingClean = Array.from(map.keys()).some((k) => stripTashkeel(k) === clean);
    if (!existingClean) {
      map.set(token, undefined);
    }
    if (map.size >= 14) break;
  }

  return Array.from(map.entries()).map(([word, meaning]) => ({ word, meaning }));
}

function deterministicRotate<T>(arr: T[]): T[] {
  if (arr.length <= 1) return [...arr];
  if (arr.length === 2) return [arr[1], arr[0]];
  const copy = [...arr];
  const last = copy.pop()!;
  copy.unshift(last);
  if (copy.every((v, idx) => v === arr[idx])) {
    return [...arr].reverse();
  }
  return copy;
}

export function generateSyllablePuzzles(lesson: Lesson): SyllablePuzzleItem[] {
  const words = extractLessonTargetWords(lesson);
  const puzzles: SyllablePuzzleItem[] = [];

  for (let i = 0; i < words.length; i++) {
    const { word, meaning } = words[i];
    const parsed = segmentWordToLettersAndSyllables(word);
    if (parsed.syllables.length >= 2 && parsed.syllables.length <= 5) {
      puzzles.push({
        id: `syl_${lesson.id}_${i}`,
        targetWord: word,
        syllables: parsed.syllables,
        shuffledSyllables: deterministicRotate(parsed.syllables),
        meaningHint: meaning,
      });
    }
    if (puzzles.length >= 5) break;
  }

  return puzzles;
}

export function generatePhonemeHunterRound(lesson: Lesson): PhonemeHunterRound {
  const targetLetter = detectLessonTargetLetter(lesson);
  const lessonWords = extractLessonTargetWords(lesson).map((w) => w.word);
  const distractors = [
    'شَمْسٌ',
    'تُفَّاحٌ',
    'غَزَالٌ',
    'ظَرْفٌ',
    'ثَعْلَبٌ',
    'طَائِرٌ',
    'زَهْرَةٌ',
    'جَمَلٌ',
  ];

  if (targetLetter) {
    const matches = lessonWords.filter((w) => stripTashkeel(w).includes(targetLetter)).slice(0, 4);
    const nonMatches = [
      ...lessonWords.filter((w) => !stripTashkeel(w).includes(targetLetter)),
      ...distractors.filter((w) => !stripTashkeel(w).includes(targetLetter)),
    ].slice(0, 4);

    const cards = [...matches.map((w) => ({ word: w, isMatch: true })), ...nonMatches.map((w) => ({ word: w, isMatch: false }))]
      .sort((a, b) => stripTashkeel(a.word).localeCompare(stripTashkeel(b.word), 'ar'));

    return {
      id: `hunt_${lesson.id}`,
      promptAr: `اختر جميع الكلمات التي تحوي حرف (${targetLetter}) من درس «${lesson.title}»:`,
      ruleLabel: `تمييز حرف (${targetLetter})`,
      cards,
    };
  }

  // Fallback for general reading/poem lessons: Hunt words containing long vowels (مد بالألف/الواو/الياء)
  const matches = lessonWords
    .filter((w) => /[اوي]/.test(stripTashkeel(w).slice(1)))
    .slice(0, 4);
  const nonMatches = [
    ...lessonWords.filter((w) => !/[اوي]/.test(stripTashkeel(w).slice(1))),
    'قَلَمٌ',
    'وَلَدٌ',
    'جَمَلٌ',
    'مَطَرٌ',
  ].slice(0, 4);

  const cards = [...matches.map((w) => ({ word: w, isMatch: true })), ...nonMatches.map((w) => ({ word: w, isMatch: false }))]
    .sort((a, b) => stripTashkeel(a.word).localeCompare(stripTashkeel(b.word), 'ar'));

  return {
    id: `hunt_${lesson.id}`,
    promptAr: 'اختر الكلمات التي تحتوي على حرف مدّ طويل (ا / و / ي) من كلمات الدرس:',
    ruleLabel: 'المدود الطويلة في الدرس',
    cards,
  };
}

export function generateVocabMissingLetterChallenges(lesson: Lesson): VocabChallengeItem[] {
  const challenges: VocabChallengeItem[] = [];
  const targetLetter = detectLessonTargetLetter(lesson);

  if (lesson.vocabulary && lesson.vocabulary.length >= 2) {
    lesson.vocabulary.slice(0, 3).forEach((vocab, idx) => {
      const otherMeanings = (lesson.vocabulary || [])
        .filter((v) => v.word !== vocab.word)
        .map((v) => v.meaning);
      const fallbackMeanings = [
        'شيء نستخدمه في اللعب فقط',
        'كلمة تدل على السفر البعيد',
        'اسم حيوان يعيش في الصحراء',
      ];
      const distractors = [...otherMeanings, ...fallbackMeanings].slice(0, 2);
      const options = [vocab.meaning, ...distractors];
      // Deterministic placement so correctIndex varies neatly
      const shift = idx % options.length;
      const rotated = [...options.slice(shift), ...options.slice(0, shift)];
      const correctIndex = rotated.indexOf(vocab.meaning);

      challenges.push({
        id: `voc_${lesson.id}_${idx}`,
        question: `ما معنى كلمة «${vocab.word}» الواردة في الدرس؟`,
        options: rotated,
        correctIndex,
        word: vocab.word,
        explanation: `كلمة «${vocab.word}» تعني: ${vocab.meaning}.`,
      });
    });
  }

  // Also add missing letter challenge from target words
  const words = extractLessonTargetWords(lesson);
  if (words.length > 0 && targetLetter) {
    const sample = words.find((w) => stripTashkeel(w.word).includes(targetLetter))?.word || words[0].word;
    const clean = stripTashkeel(sample);
    const letterPos = clean.indexOf(targetLetter);
    if (letterPos !== -1) {
      const masked = clean.slice(0, letterPos) + ' ( ... ) ' + clean.slice(letterPos + 1);
      const distractorPool = ['س', 'ك', 'ف', 'ق'].filter((c) => c !== targetLetter);
      const options = [targetLetter, distractorPool[0], distractorPool[1]];
      challenges.push({
        id: `miss_${lesson.id}`,
        question: `أكمل الحرف الناقص في كلمة الدرس: ${masked}`,
        options,
        correctIndex: 0,
        word: sample,
        explanation: `الكلمة الكاملة هي «${sample}» والحرف الناقص هو (${targetLetter}).`,
      });
    }
  }

  return challenges;
}

export function buildLessonDiagnostic(lesson: Lesson, unit?: Unit): LessonDiagnosticQuestion[] {
  const questions: LessonDiagnosticQuestion[] = [];

  if (lesson.comprehensionQuestions) {
    for (const q of lesson.comprehensionQuestions) {
      questions.push({
        id: q.id,
        skill: 'فهم المقروء بالدرس',
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        targetWord: lesson.vocabulary?.[0]?.word || lesson.title,
        explanation: q.explanation,
      });
    }
  }

  const words = extractLessonTargetWords(lesson);
  const targetLetter = detectLessonTargetLetter(lesson);

  if (words.length > 0) {
    const sampleWord = words[0].word;
    const parsed = segmentWordToLettersAndSyllables(sampleWord);
    const correctCount = `${parsed.syllables.length} مقاطع (${parsed.syllables.join(' - ')})`;
    const wrong1 = `${Math.max(1, parsed.syllables.length + 1)} مقاطع`;
    const wrong2 = `${Math.max(1, parsed.syllables.length + 2)} مقاطع`;
    questions.push({
      id: `diag_syl_${lesson.id}`,
      skill: 'الوعي الصوتي وتحليل المقاطع',
      question: `كم عدد المقاطع الصوتية في كلمة «${sampleWord}»؟`,
      options: [correctCount, wrong1, wrong2],
      correctIndex: 0,
      targetWord: sampleWord,
      explanation: `تحليل «${sampleWord}» الصوتي هو: ${parsed.syllables.join(' + ')}.`,
    });
  }

  if (targetLetter) {
    const matchingWord =
      words.find((w) => stripTashkeel(w.word).includes(targetLetter))?.word || `حَرْفُ ${targetLetter}`;
    questions.push({
      id: `diag_letter_${lesson.id}`,
      skill: `تمييز حرف (${targetLetter})`,
      question: `أي كلمة من الدرس تحتوي على الحرف المستهدف (${targetLetter})؟`,
      options: [matchingWord, 'زُهْرَةٌ', 'طَاوِلَةٌ'].filter((v, i, a) => a.indexOf(v) === i),
      correctIndex: 0,
      targetWord: matchingWord,
      explanation: `كلمة «${matchingWord}» تحتوي على الحرف المستهدف (${targetLetter}).`,
    });
  } else if (unit?.phenomena && unit.phenomena.length > 0) {
    const ph = unit.phenomena[0];
    if (ph.examples && ph.examples.length > 0) {
      questions.push({
        id: `diag_ph_${lesson.id}`,
        skill: ph.title,
        question: `في ضوء ظاهرة «${ph.title}»، أي مثال يوافق القاعدة الصحيحة؟`,
        options: [ph.examples[0].text, 'مِثَالٌ غَيْرُ مُطَابِقٍ', 'كَلِمَةٌ عَشْوَائِيَّةٌ'],
        correctIndex: 0,
        targetWord: ph.examples[0].text,
        explanation: ph.examples[0].explanation || ph.rule,
      });
    }
  }

  return questions.slice(0, 5);
}

export function loadLessonProgressMap(): Record<string, LessonProgressRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLessonStepCompletion(
  lessonId: string,
  step: LessonSmartStepKey,
  updates?: {
    diagnosticScore?: number;
    fluencyWpm?: number;
    dictationScore?: number;
    weakSkills?: string[];
    difficultWords?: string[];
    resolvedWords?: string[];
  }
): Record<string, LessonProgressRecord> {
  const map = loadLessonProgressMap();
  const prev: LessonProgressRecord = map[lessonId] || {
    lessonId,
    completedSteps: [],
    bestDiagnosticScore: 0,
    bestFluencyWpm: 0,
    lastDictationScore: 0,
    weakSkills: [],
    difficultWords: [],
    updatedAt: new Date().toISOString(),
  };

  const completedSteps = Array.from(new Set([...prev.completedSteps, step]));
  const resolvedSet = new Set(updates?.resolvedWords || []);
  const nextDifficult = Array.from(
    new Set([
      ...prev.difficultWords.filter((w) => !resolvedSet.has(w)),
      ...(updates?.difficultWords || []),
    ])
  ).slice(0, 20);

  const nextWeakSkills = Array.from(
    new Set([...prev.weakSkills, ...(updates?.weakSkills || [])])
  ).slice(0, 12);

  const nextRecord: LessonProgressRecord = {
    ...prev,
    completedSteps,
    bestDiagnosticScore:
      typeof updates?.diagnosticScore === 'number'
        ? Math.max(prev.bestDiagnosticScore, updates.diagnosticScore)
        : prev.bestDiagnosticScore,
    bestFluencyWpm:
      typeof updates?.fluencyWpm === 'number'
        ? Math.max(prev.bestFluencyWpm, updates.fluencyWpm)
        : prev.bestFluencyWpm,
    lastDictationScore:
      typeof updates?.dictationScore === 'number'
        ? updates.dictationScore
        : prev.lastDictationScore,
    weakSkills: nextWeakSkills,
    difficultWords: nextDifficult,
    updatedAt: new Date().toISOString(),
  };

  const nextMap = { ...map, [lessonId]: nextRecord };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextMap));
  } catch {
    // ignore storage quota
  }
  return nextMap;
}

export function getAutoReviewItems(
  lesson: Lesson,
  globalDifficultWords: string[],
  globalWeakSkills: string[],
  lessonProgressMap: Record<string, LessonProgressRecord>
): {
  reviewWords: string[];
  reviewSkills: string[];
} {
  const localDiff = Object.values(lessonProgressMap).flatMap((r) => r.difficultWords || []);
  const localSkills = Object.values(lessonProgressMap).flatMap((r) => r.weakSkills || []);
  const targetLetter = detectLessonTargetLetter(lesson);

  const combinedWords = Array.from(new Set([...globalDifficultWords, ...localDiff])).filter(Boolean);
  // Prioritize words matching this lesson's letter or belonging to this lesson first
  const prioritizedWords = combinedWords.sort((a, b) => {
    const aMatch = targetLetter && stripTashkeel(a).includes(targetLetter) ? -1 : 0;
    const bMatch = targetLetter && stripTashkeel(b).includes(targetLetter) ? -1 : 0;
    return aMatch - bMatch;
  });

  const combinedSkills = Array.from(new Set([...globalWeakSkills, ...localSkills])).filter(Boolean);

  return {
    reviewWords: prioritizedWords.slice(0, 8),
    reviewSkills: combinedSkills.slice(0, 6),
  };
}
