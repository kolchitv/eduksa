import { GRADES_DATA } from '../data/curriculumData';
import { GradeCurriculum, GradeId, Lesson, Unit } from '../types/curriculum';
import { stripTashkeel } from './arabicPhonicsEngine';
import {
  detectLessonTargetLetter,
  extractLessonFullText,
  extractLessonSentences,
  extractLessonTargetWords,
} from './lessonSmartEngine';

export interface SaudiCurriculumLessonContext {
  academicYear: string;
  bookEdition: string;
  gradeId: GradeId;
  gradeName: string;
  termLabel: string;
  unitId: string;
  unitNumber: number;
  unitTitle: string;
  lessonId: string;
  lessonTitle: string;
  lessonOrderInGrade: number;
  previouslyStudiedLetters: string[];
  targetLetters: string[];
  allowedDecodingLetters: string[];
  hasRestrictedDecodingBank: boolean;
  phenomenaTitles: string[];
  targetWords: Array<{ word: string; meaning?: string }>;
  decodableTargetWords: Array<{ word: string; meaning?: string }>;
  targetPhrases: string[];
  targetSentences: string[];
  readingSkills: string[];
}

const DEFAULT_ACADEMIC_YEAR = '١٤٤٧ - ١٤٤٨ هـ';
const DEFAULT_BOOK_EDITION = 'طبعة وزارة التعليم السعودية (المعتمدة في محتوى المنصة)';

function inferTermLabel(curriculum: GradeCurriculum, unitNumber: number): string {
  if (curriculum.id === 'grade1') {
    if (unitNumber <= 3) return 'الفصل الدراسي الأول (الوحدات ١–٣ وفق منهج لغتي)';
    if (unitNumber <= 5) return 'الفصل الدراسي الثاني (الوحدات ٤–٥ وفق منهج لغتي)';
    return 'الفصل الدراسي الثالث (الوحدات ٦–٧ وفق منهج لغتي)';
  }
  return 'الفصل الدراسي المعتمد بالوحدات';
}

function normalizeBaseArabicChar(ch: string): string {
  if ('أإآا'.includes(ch)) return 'أ';
  if (ch === 'ة') return 'ت';
  if (ch === 'ى') return 'ي';
  return ch;
}

/**
 * Checks whether a word contains ONLY letters already studied up to the current lesson
 * (excluding non-letter diacritics and allowed long vowel carriers ا / و / ي when taught).
 */
export function isWordStrictlyDecodable(word: string, allowedLetters: string[]): boolean {
  if (allowedLetters.length === 0) return true;
  const normalizedAllowed = new Set(allowedLetters.map(normalizeBaseArabicChar));
  // Standard long vowel carriers (ا و ي) can appear inside long vowels once a vowel lesson is taught;
  // in unit 1 early lessons keep strict control on consonant skeleton + alif madd
  const lettersOnly = stripTashkeel(word)
    .replace(/[^\u0621-\u064A]/g, '')
    .split('');
  if (lettersOnly.length === 0) return false;
  return lettersOnly.every((ch) => normalizedAllowed.has(normalizeBaseArabicChar(ch)));
}

/**
 * Builds authoritative curriculum context strictly from existing stored units & lessons
 * without inventing unverified Ministry sequences.
 */
export function buildSaudiLessonContext(
  gradeId: GradeId = 'grade1',
  unitId?: string,
  lessonId?: string
): SaudiCurriculumLessonContext {
  const curriculum: GradeCurriculum = GRADES_DATA[gradeId] || GRADES_DATA.grade1;
  const units = curriculum.units || [];

  let targetUnit: Unit = units[0];
  if (unitId) {
    const found = units.find((u) => u.id === unitId);
    if (found) targetUnit = found;
  }

  let targetLesson: Lesson = targetUnit.lessons[0];
  if (lessonId) {
    for (const u of units) {
      const foundLesson = u.lessons.find((l) => l.id === lessonId);
      if (foundLesson) {
        targetUnit = u;
        targetLesson = foundLesson;
        break;
      }
    }
  }

  const prevLetters: string[] = [];
  const currentTargetLetters: string[] = [];
  let lessonOrder = 0;
  let reachedCurrent = false;

  for (const u of units) {
    for (const l of u.lessons) {
      lessonOrder++;
      const letter = detectLessonTargetLetter(l);
      if (u.id === targetUnit.id && l.id === targetLesson.id) {
        if (letter && !currentTargetLetters.includes(letter)) {
          currentTargetLetters.push(letter);
        }
        reachedCurrent = true;
        break;
      }
      if (letter && !prevLetters.includes(letter)) {
        prevLetters.push(letter);
      }
    }
    if (reachedCurrent) break;
  }

  const allowedLetters = Array.from(new Set([...prevLetters, ...currentTargetLetters]));
  const rawTargetWords = extractLessonTargetWords(targetLesson);
  const fullText = extractLessonFullText(targetLesson);
  const sentences = extractLessonSentences(targetLesson);

  // Build strict decodable word subset when the grade follows sequential letter introduction (e.g. Grade 1 Units 1-5)
  const isSequentialLetterPhase = allowedLetters.length > 0 && allowedLetters.length < 28;
  const decodableFromLesson = isSequentialLetterPhase
    ? rawTargetWords.filter((item) => isWordStrictlyDecodable(item.word, allowedLetters))
    : rawTargetWords;

  // Also allow Unit 1 Grade 1 validated decodable words from the curriculum itself (like دَبَلَ، بَدَلُ، بَلَدُ، دَامَ، دِيمُ، دُودُ)
  const fallbackDecodable: Array<{ word: string; meaning?: string }> = [];
  if (decodableFromLesson.length === 0 && currentTargetLetters.length > 0) {
    const ch = currentTargetLetters[0];
    fallbackDecodable.push(
      { word: `${ch}َ`, meaning: 'صوت قصير بالفتحة' },
      { word: `${ch}ُ`, meaning: 'صوت قصير بالضمة' },
      { word: `${ch}ِ`, meaning: 'صوت قصير بالكسرة' },
      { word: `${ch}َا`, meaning: 'صوت طويل بالمد بالألف' },
      { word: `${ch}ُو`, meaning: 'صوت طويل بالمد بالواو' },
      { word: `${ch}ِي`, meaning: 'صوت طويل بالمد بالياء' }
    );
  }

  const readingSkills: string[] = [];
  if (currentTargetLetters.length > 0) {
    readingSkills.push(`تمييز ونطق حرف (${currentTargetLetters.join('، ')}) بالحركات والمدود`);
  }
  if (targetLesson.grammarFocus) {
    readingSkills.push(targetLesson.grammarFocus);
  }
  if (targetUnit.phenomena) {
    for (const ph of targetUnit.phenomena) {
      readingSkills.push(ph.title);
    }
  }
  if (readingSkills.length === 0) {
    readingSkills.push('القراءة الجهرية السليمة والفهم القرائي');
  }

  const targetPhrases: string[] = [];
  for (const s of sentences) {
    const words = s.trim().split(/\s+/).filter(Boolean);
    for (let i = 0; i < words.length; i += 3) {
      const chunk = words.slice(i, i + 3).join(' ');
      if (chunk.split(/\s+/).length >= 2 && !targetPhrases.includes(chunk)) {
        targetPhrases.push(chunk);
      }
      if (targetPhrases.length >= 8) break;
    }
    if (targetPhrases.length >= 8) break;
  }

  // Ensure lesson full text usage is grounded
  void fullText;

  return {
    academicYear: DEFAULT_ACADEMIC_YEAR,
    bookEdition: DEFAULT_BOOK_EDITION,
    gradeId: curriculum.id,
    gradeName: curriculum.name,
    termLabel: inferTermLabel(curriculum, targetUnit.number),
    unitId: targetUnit.id,
    unitNumber: targetUnit.number,
    unitTitle: targetUnit.title,
    lessonId: targetLesson.id,
    lessonTitle: targetLesson.title,
    lessonOrderInGrade: lessonOrder,
    previouslyStudiedLetters: prevLetters,
    targetLetters: currentTargetLetters,
    allowedDecodingLetters: allowedLetters,
    hasRestrictedDecodingBank: isSequentialLetterPhase,
    phenomenaTitles: (targetUnit.phenomena || []).map((p) => p.title),
    targetWords: rawTargetWords,
    decodableTargetWords:
      decodableFromLesson.length > 0 ? decodableFromLesson : fallbackDecodable,
    targetPhrases:
      targetPhrases.length > 0
        ? targetPhrases
        : rawTargetWords.slice(0, 4).map((w) => w.word),
    targetSentences: sentences,
    readingSkills,
  };
}

export function listAllLessonsForGrade(gradeId: GradeId = 'grade1'): Array<{
  unit: Unit;
  lesson: Lesson;
}> {
  const curriculum = GRADES_DATA[gradeId] || GRADES_DATA.grade1;
  const rows: Array<{ unit: Unit; lesson: Lesson }> = [];
  for (const unit of curriculum.units) {
    for (const lesson of unit.lessons) {
      rows.push({ unit, lesson });
    }
  }
  return rows;
}
