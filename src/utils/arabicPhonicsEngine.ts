export interface PhoneticLetterItem {
  letter: string;
  diacritics: string;
  labelAr: string;
  combined: string;
}

export interface WordBreakdownResult {
  word: string;
  letters: PhoneticLetterItem[];
  syllables: string[];
}

export interface ReadingComparisonResult {
  accuracyPercent: number;
  wordResults: Array<{
    target: string;
    status: 'matched' | 'missed' | 'substituted';
    spoken?: string;
  }>;
  difficultWords: string[];
  masteredWords: string[];
  detectedDifficulties: string[];
}

export interface DictationComparisonResult {
  accuracyPercent: number;
  isExact: boolean;
  errorCategories: string[];
  feedbackAr: string;
}

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670]/;
const SUKOON = '\u0652';
const SHADDA = '\u0651';
const FATHA = '\u064E';
const DAMMA = '\u064F';
const KASRA = '\u0650';
const TANWEEN_FATH = '\u064B';
const TANWEEN_DAMM = '\u064C';
const TANWEEN_KASR = '\u064D';

const DIACRITIC_LABELS: Record<string, string> = {
  [FATHA]: 'فتحة',
  [DAMMA]: 'ضمة',
  [KASRA]: 'كسرة',
  [SUKOON]: 'سكون',
  [SHADDA]: 'شدة',
  [TANWEEN_FATH]: 'تنوين فتح',
  [TANWEEN_DAMM]: 'تنوين ضم',
  [TANWEEN_KASR]: 'تنوين كسر',
};

export function stripTashkeel(text: string): string {
  return text.replace(/[\u064B-\u065F\u0670\u0640]/g, '').trim();
}

export function normalizeArabicForMatch(text: string): string {
  return stripTashkeel(text)
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0621-\u064A0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Local zero-cost Arabic letter & syllable segmentation (تحليل الكلمة إلى حروف ومقاطع صوتية)
 */
export function segmentWordToLettersAndSyllables(rawWord: string): WordBreakdownResult {
  const word = rawWord.trim();
  const letters: PhoneticLetterItem[] = [];

  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    if (ARABIC_DIACRITICS_REGEX.test(ch) || ch === '\u0640') {
      continue;
    }
    let diacritics = '';
    while (i + 1 < word.length && ARABIC_DIACRITICS_REGEX.test(word[i + 1])) {
      diacritics += word[i + 1];
      i++;
    }
    const labels: string[] = [];
    for (const d of diacritics) {
      if (DIACRITIC_LABELS[d]) labels.push(DIACRITIC_LABELS[d]);
    }
    letters.push({
      letter: ch,
      diacritics,
      labelAr: labels.length > 0 ? labels.join(' + ') : 'حرف ساكن / مد',
      combined: ch + diacritics,
    });
  }

  // Build phonetic syllables locally
  const syllables: string[] = [];
  for (let i = 0; i < letters.length; i++) {
    const cur = letters[i];
    const next = letters[i + 1];

    // Shadda splits logically: keep visual chunk readable by pairing with previous or next madd/sukoon
    if (next && next.diacritics.includes(SUKOON)) {
      syllables.push(cur.combined + next.combined);
      i++;
      continue;
    }

    // Long vowels (مد بالألف / الواو / الياء) without diacritic on the madd letter
    const isNextMadd =
      next &&
      !next.diacritics &&
      ((next.letter === 'ا' && !cur.diacritics.includes(KASRA) && !cur.diacritics.includes(DAMMA)) ||
        (next.letter === 'و' && (cur.diacritics.includes(DAMMA) || !cur.diacritics)) ||
        (next.letter === 'ي' && (cur.diacritics.includes(KASRA) || !cur.diacritics)) ||
        next.letter === 'ى');

    if (isNextMadd) {
      syllables.push(cur.combined + next.combined);
      i++;
      continue;
    }

    syllables.push(cur.combined);
  }

  return {
    word,
    letters,
    syllables,
  };
}

/**
 * Local zero-cost Reading Aloud Comparison (تقييم القراءة الجهرية واكتشاف الصعوبات محلياً)
 */
export function compareReadingAloud(
  targetText: string,
  spokenTranscript: string
): ReadingComparisonResult {
  const targetTokens = targetText.trim().split(/\s+/).filter(Boolean);
  const spokenNormalized = normalizeArabicForMatch(spokenTranscript).split(/\s+/).filter(Boolean);

  if (targetTokens.length === 0) {
    return {
      accuracyPercent: 0,
      wordResults: [],
      difficultWords: [],
      masteredWords: [],
      detectedDifficulties: [],
    };
  }

  let matchedCount = 0;
  const wordResults: ReadingComparisonResult['wordResults'] = [];
  const difficultWords: string[] = [];
  const masteredWords: string[] = [];
  const difficultyFlags = new Set<string>();

  targetTokens.forEach((targetWord, idx) => {
    const cleanTarget = normalizeArabicForMatch(targetWord);
    const spokenWord = spokenNormalized[idx];
    const foundAnywhere = spokenNormalized.includes(cleanTarget);

    if (spokenWord === cleanTarget || foundAnywhere) {
      matchedCount++;
      wordResults.push({ target: targetWord, status: 'matched', spoken: spokenWord || cleanTarget });
      masteredWords.push(targetWord);
    } else {
      wordResults.push({
        target: targetWord,
        status: spokenWord ? 'substituted' : 'missed',
        spoken: spokenWord,
      });
      difficultWords.push(targetWord);

      const stripped = stripTashkeel(targetWord);
      if (/[اوي]/.test(stripped)) difficultyFlags.add('حروف المد والمقاطع الطويلة');
      if (stripped.startsWith('ال')) difficultyFlags.add('اللام الشمسية والقمرية');
      if (stripped.includes('ة')) difficultyFlags.add('التاء المربوطة');
      if (/[أإآءئؤ]/.test(stripped)) difficultyFlags.add('قراءة الهمزات');
      if (targetWord.includes(SHADDA)) difficultyFlags.add('الحرف المشدد');
    }
  });

  const accuracyPercent = Math.round((matchedCount / targetTokens.length) * 100);
  return {
    accuracyPercent,
    wordResults,
    difficultWords,
    masteredWords,
    detectedDifficulties: Array.from(difficultyFlags),
  };
}

/**
 * Local zero-cost Dictation Grader (تصحيح الإملاء التفاعلي محلياً)
 */
export function compareDictation(targetText: string, userInput: string): DictationComparisonResult {
  const cleanTarget = stripTashkeel(targetText).replace(/\s+/g, ' ').trim();
  const cleanUser = stripTashkeel(userInput).replace(/\s+/g, ' ').trim();

  if (!cleanUser) {
    return {
      accuracyPercent: 0,
      isExact: false,
      errorCategories: ['لم يتم إدخال نص الإملاء'],
      feedbackAr: 'اكتب الكلمة أو الجملة المسموعة في الصندوق ثم اضغط تحقق.',
    };
  }

  if (cleanTarget === cleanUser) {
    return {
      accuracyPercent: 100,
      isExact: true,
      errorCategories: [],
      feedbackAr: 'ممتاز يا بطل! إملاء سليم ١٠٠٪ بدون أخطاء.',
    };
  }

  const targetWords = cleanTarget.split(' ');
  const userWords = cleanUser.split(' ');
  let matches = 0;
  const errorCategories = new Set<string>();

  targetWords.forEach((tw, idx) => {
    const uw = userWords[idx] || '';
    if (tw === uw) {
      matches++;
    } else {
      if ((tw.includes('ة') && uw.includes('ه')) || (tw.includes('ت') && uw.includes('ة'))) {
        errorCategories.add('التاء المربوطة والمفتوحة والهاء');
      }
      if (/[أإآءئؤ]/.test(tw) && !/[أإآءئؤ]/.test(uw)) {
        errorCategories.add('كتابة الهمزة');
      }
      if (/[اوي]/.test(tw) && uw.length < tw.length) {
        errorCategories.add('حروف المد');
      }
      if (
        (tw.includes('ص') && uw.includes('س')) ||
        (tw.includes('ض') && uw.includes('د')) ||
        (tw.includes('ط') && uw.includes('ت')) ||
        (tw.includes('ظ') && (uw.includes('ذ') || uw.includes('ز')))
      ) {
        errorCategories.add('التمييز بين الأحرف المفخمة والمرققة');
      }
    }
  });

  if (errorCategories.size === 0) {
    errorCategories.add('مراجعة رسم الحروف وترتيبها');
  }

  const accuracyPercent = Math.max(
    10,
    Math.round((matches / Math.max(1, targetWords.length)) * 100)
  );

  return {
    accuracyPercent,
    isExact: false,
    errorCategories: Array.from(errorCategories),
    feedbackAr: `دقة الإملاء ${accuracyPercent}٪ — الصحيح: «${targetText}». ركّز على: ${Array.from(
      errorCategories
    ).join('، ')}.`,
  };
}

export const MINIMAL_PAIRS_BANK = [
  {
    id: 'mp-s-sad',
    pairTitle: 'س / ص',
    wordA: 'سَارَ',
    meaningA: 'مَشَى',
    wordB: 'صَارَ',
    meaningB: 'تَحَوَّلَ / أَصْبَحَ',
    skillName: 'التمييز بين السين والصاد',
  },
  {
    id: 'mp-t-ta',
    pairTitle: 'ت / ط',
    wordA: 'تِينَ',
    meaningA: 'فاكهة التين',
    wordB: 'طِينَ',
    meaningB: 'التراب المبلل بالماء',
    skillName: 'التمييز بين التاء والطاء',
  },
  {
    id: 'mp-d-dad',
    pairTitle: 'د / ض',
    wordA: 'دَرَبَ',
    meaningA: 'مَمَرّ وطريق',
    wordB: 'ضَرَبَ',
    meaningB: 'أوقع ضرباً أو مثالاً',
    skillName: 'التمييز بين الدال والضاد',
  },
  {
    id: 'mp-k-qaf',
    pairTitle: 'ك / ق',
    wordA: 'كَلْبٌ',
    meaningA: 'حيوان أليف',
    wordB: 'قَلْبٌ',
    meaningB: 'القلب النابض',
    skillName: 'التمييز بين الكاف والقاف',
  },
  {
    id: 'mp-th-za',
    pairTitle: 'ذ / ز / ظ',
    wordA: 'ذَرَّ',
    meaningA: 'نَثَرَ برفق',
    wordB: 'زَرَّ',
    meaningB: 'أغلق الزر',
    skillName: 'التمييز بين الذال والزاي',
  },
  {
    id: 'mp-h-haa',
    pairTitle: 'ح / هـ',
    wordA: 'حَرَمٌ',
    meaningA: 'مكان مقدس',
    wordB: 'هَرَمٌ',
    meaningB: 'بناء أو كبر السن',
    skillName: 'التمييز بين الحاء والهاء',
  },
];

export const VOWELS_DRILLS_BANK = [
  {
    id: 'short-vowels',
    title: 'الحركات القصيرة (فتحة، ضمة، كسرة)',
    examples: ['كَتَبَ', 'قُرِئَ', 'سَمِعَ', 'فَهِمَ', 'جُلِسَ'],
    ruleTip: 'الحركة القصيرة تُنطق بزمن قصير يساوي حركة واحدة دون إطالة.',
  },
  {
    id: 'long-vowels',
    title: 'المدود الطويلة (مد الألف، الواو، الياء)',
    examples: ['كِتَابٌ', 'عُصْفُورٌ', 'حَدِيقَةٌ', 'مَدْرَسَةُ نُورٍ', 'سَعِيدٌ'],
    ruleTip: 'المد يطيل صوت الحركة: الفتحة مع الألف، الضمة مع الواو، الكسرة مع الياء.',
  },
  {
    id: 'tanween',
    title: 'التنوين (تنوين الفتح والضم والكسر)',
    examples: ['قَلَماً', 'قَلَمٌ', 'قَلَمٍ', 'شَمْساً', 'بَيْتٌ'],
    ruleTip: 'التنوين نونٌ ساكنة تُنطق في آخر الاسم ولا تُكتب، وتأتي مع الفتح أو الضم أو الكسر.',
  },
  {
    id: 'sukoon',
    title: 'المقطع الساكن (السكون)',
    examples: ['مَدْـرَسَةٌ', 'يَكْـتُبُ', 'أَسْـدٌ', 'بَحْـرٌ', 'شَمْـسٌ'],
    ruleTip: 'الحرف الساكن لا يُنطق وحده، بل يُنطق متصلاً بالحرف المتحرك الذي قبله.',
  },
  {
    id: 'shadda',
    title: 'الشدة (الحرف المضعف)',
    examples: ['مُعَلِّمٌ', 'الشَّمْسُ', 'تُفَّاحٌ', 'رَتَّبَ', 'قِصَّةٌ'],
    ruleTip: 'الحرف المشدد يتكون من حرفين: الأول ساكن والثاني متحرك فيُدمجان معاً.',
  },
];

export const FLUENCY_PASSAGES_BANK = [
  {
    id: 'fl-1',
    level: 'مبتدئ',
    title: 'فِي حَدِيقَةِ الْمَدْرَسَةِ',
    text: 'ذَهَبَ فَوَّازٌ مَعَ صَدِيقِهِ إِلَى حَدِيقَةِ الْمَدْرَسَةِ، وَقَرَأَ قِصَّةً جَمِيلَةً تَحْتَ ظِلِّ الشَّجَرَةِ.',
    targetWpm: 35,
  },
  {
    id: 'fl-2',
    level: 'متوسط',
    title: 'حُبُّ الْقِرَاءَةِ وَالْعِلْمِ',
    text: 'الْقِرَاءَةُ مِفْتَاحُ الْمَعْرِفَةِ وَطَرِيقُ التَّفَوُّقِ، فَكُلَّمَا قَرَأَ الطَّالِبُ نَصّاً بِتَأَنٍّ وَتَشْكِيلٍ صَحِيحٍ ازْدَادَتْ طَلَاقَتُهُ وَفَهْمُهُ.',
    targetWpm: 55,
  },
  {
    id: 'fl-3',
    level: 'متقدم',
    title: 'الْمَمْلَكَةُ وَرُؤْيَةُ الْمُسْتَقْبَلِ',
    text: 'تَسْعَى الْمَمْلَكَةُ الْعَرَبِيَّةُ السُّعُودِيَّةُ إِلَى تَعْزِيزِ التَّعْلِيمِ الرَّقْمِيِّ وَتَنْمِيَةِ مَهَارَاتِ اللُّغَةِ الْعَرَبِيَّةِ لِدَى الْأَجْيَالِ الصَّاعِدَةِ بِأَسَالِيبَ مُبْتَكَرَةٍ.',
    targetWpm: 75,
  },
];

export const DIAGNOSTIC_QUESTIONS_BANK = [
  {
    id: 'diag-1',
    skill: 'الحركات والمدود',
    question: 'أيُّ كَلِمَةٍ تَحْتَوِي عَلَى مَدٍّ بِالْوَاوِ؟',
    options: ['عُصْفُورٌ', 'وَلَدٌ', 'بَيْتٌ', 'قَلَمٌ'],
    correctIndex: 0,
    targetWord: 'عُصْفُورٌ',
  },
  {
    id: 'diag-2',
    skill: 'اللام الشمسية والقمرية',
    question: 'مَا نَوْعُ اللَّامِ فِي كَلِمَةِ (الشَّمْسُ)؟',
    options: ['لام شمسية (تُكتب ولا تُنطق)', 'لام قمرية (تُكتب وتُنطق)', 'لام أصلية', 'تنوين'],
    correctIndex: 0,
    targetWord: 'الشَّمْسُ',
  },
  {
    id: 'diag-3',
    skill: 'المقطع الساكن',
    question: 'أَيْنَ الْمَقْطَعُ السَّاكِنُ فِي كَلِمَةِ (مَدْرَسَة)؟',
    options: ['مَدْ', 'رَ', 'سَ', 'ة'],
    correctIndex: 0,
    targetWord: 'مَدْرَسَة',
  },
  {
    id: 'diag-4',
    skill: 'التاء المربوطة والمفتوحة',
    question: 'اخْتَرِ الْكَلِمَةَ الْمَكْتُوبَةَ بِتَاءٍ مَرْبُوطَةٍ صَحِيحَةٍ:',
    options: ['حَدِيقَةٌ', 'حَدِيقَتٌ', 'حَدِيقَهٌ', 'حَدِيقْ'],
    correctIndex: 0,
    targetWord: 'حَدِيقَةٌ',
  },
  {
    id: 'diag-5',
    skill: 'التمييز بين الأصوات المتقاربة',
    question: 'أَيُّ كَلِمَةٍ تَبْدَأُ بِحَرْفٍ مُفَخَّمٍ؟',
    options: ['صَبَاحٌ', 'سَمَكَةٌ', 'تُفَّاحٌ', 'دَرْسٌ'],
    correctIndex: 0,
    targetWord: 'صَبَاحٌ',
  },
];
