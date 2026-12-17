import {
  ElevenLabsModelId,
  ElevenLabsVoiceSettings,
  GenerationMode,
  NarrationPresetId,
} from '../types/elevenlabs';

export interface ArabicModelOption {
  id: ElevenLabsModelId;
  nameAr: string;
  nameEn: string;
  creditMultiplier: number;
  descriptionAr: string;
  recommended?: boolean;
}

export const ARABIC_ELEVENLABS_MODELS: ArabicModelOption[] = [
  {
    id: 'eleven_multilingual_v2',
    nameAr: 'متعدد اللغات v2 (الأفضل للعربية والتشكيل)',
    nameEn: 'Eleven Multilingual v2',
    creditMultiplier: 1,
    descriptionAr: 'نطق عربي طبيعي ودافئ ومستقر للقصص والدروس مع احترام التشكيل.',
    recommended: true,
  },
  {
    id: 'eleven_v3',
    nameAr: 'Eleven v3 (تعبيري متقدم للقصص)',
    nameEn: 'Eleven v3',
    creditMultiplier: 1,
    descriptionAr: 'نبرة غنية بالتعبير الدرامي مناسبة لحكايات الأطفال والحوارات.',
  },
  {
    id: 'eleven_flash_v2_5',
    nameAr: 'Flash v2.5 (سريع ونصف التكلفة)',
    nameEn: 'Eleven Flash v2.5',
    creditMultiplier: 0.5,
    descriptionAr: 'استجابة فائقة السرعة بتكلفة 0.5 نقطة لكل حرف للتدريبات السريعة.',
  },
];

export interface NarrationPreset {
  id: NarrationPresetId;
  nameAr: string;
  descriptionAr: string;
  settings: ElevenLabsVoiceSettings;
}

export const CHILD_NARRATION_PRESETS: NarrationPreset[] = [
  {
    id: 'child_storyteller',
    nameAr: 'حكواتي دافئ للأطفال',
    descriptionAr: 'صوت معبّر ودافئ ومحبب لقصص الصفوف الأولية وشرح الدروس.',
    settings: {
      stability: 0.45,
      similarityBoost: 0.78,
      style: 0.35,
      speed: 0.94,
      useSpeakerBoost: true,
    },
  },
  {
    id: 'phonics_teacher',
    nameAr: 'معلم مخارج الحروف والحركات',
    descriptionAr: 'ثبات عالٍ وسرعة متأنية لإبراز الفتحة والضمة والكسرة والشدة بدقة.',
    settings: {
      stability: 0.78,
      similarityBoost: 0.85,
      style: 0.08,
      speed: 0.84,
      useSpeakerBoost: true,
    },
  },
  {
    id: 'calm_reader',
    nameAr: 'قراءة هادئة متأنية',
    descriptionAr: 'إيقاع واضح ومعتدل مثالي لتدريبات الطلاقة القرائية والإملاء.',
    settings: {
      stability: 0.62,
      similarityBoost: 0.8,
      style: 0.18,
      speed: 0.9,
      useSpeakerBoost: true,
    },
  },
];

export interface DiacriticShortcut {
  char: string;
  label: string;
  example: string;
}

export const ARABIC_DIACRITIC_SHORTCUTS: DiacriticShortcut[] = [
  { char: '\u064E', label: 'فتحة', example: 'بَ' },
  { char: '\u064F', label: 'ضمة', example: 'بُ' },
  { char: '\u0650', label: 'كسرة', example: 'بِ' },
  { char: '\u0652', label: 'سكون', example: 'بْ' },
  { char: '\u0651', label: 'شدة', example: 'بّ' },
  { char: '\u064B', label: 'تنوين فتح', example: 'باً' },
  { char: '\u064C', label: 'تنوين ضم', example: 'بٌ' },
  { char: '\u064D', label: 'تنوين كسر', example: 'بٍ' },
  { char: '، ', label: 'فاصلة', example: '،' },
];

export interface PronunciationTestSample {
  id: string;
  category: string;
  title: string;
  text: string;
  recommendedMode: GenerationMode;
  recommendedPreset: NarrationPresetId;
  noteAr: string;
}

export const ARABIC_PRONUNCIATION_SAMPLES: PronunciationTestSample[] = [
  {
    id: 'short_vowels_ba',
    category: 'الأصوات القصيرة',
    title: 'حرف الباء بالحركات القصيرة',
    text: 'بَ، بِ، بُ',
    recommendedMode: 'phonics',
    recommendedPreset: 'phonics_teacher',
    noteAr: 'يتم تقسيمها إلى 3 مقاطع مستقلة لوضوح الفتحة والكسرة والضمة.',
  },
  {
    id: 'short_vowels_meem',
    category: 'الأصوات القصيرة',
    title: 'حرف الميم بالحركات القصيرة',
    text: 'مَ، مِ، مُ',
    recommendedMode: 'phonics',
    recommendedPreset: 'phonics_teacher',
    noteAr: 'مناسب لاختبار مخارج حرف الميم لطلاب الصف الأول الابتدائي.',
  },
  {
    id: 'long_vowels_ba',
    category: 'المدود الطويلة',
    title: 'الأصوات الطويلة لحرف الباء',
    text: 'بَا، بُو، بِي',
    recommendedMode: 'phonics',
    recommendedPreset: 'phonics_teacher',
    noteAr: 'يقارن طول المد بالألف والواو والياء في مقاطع منفصلة.',
  },
  {
    id: 'shadda_practice',
    category: 'الشدة والتضعيف',
    title: 'كلمات تحتوي على الحرف المشدد',
    text: 'أُمِّي، مُعَلِّمِي، الصَّدِيقَانِ، السَّيَّارَةُ',
    recommendedMode: 'phonics',
    recommendedPreset: 'phonics_teacher',
    noteAr: 'يختبر التشديد واللام الشمسية في كلمات منهج لغتي.',
  },
  {
    id: 'tanween_practice',
    category: 'التنوين',
    title: 'أنواع التنوين الثلاثة',
    text: 'كِتَابٌ، كِتَابًا، كِتَابٍ',
    recommendedMode: 'phonics',
    recommendedPreset: 'phonics_teacher',
    noteAr: 'يختبر نطق تنوين الضم والفتح والكسر بدقة.',
  },
  {
    id: 'child_story_sample',
    category: 'سرد قصصي للأطفال',
    title: 'فقرة دافئة من درس الصديقان',
    text: 'دَعَا عَمَّارٌ صَدِيقَهُ خَالِدًا لِيَلْعَبَ مَعَهُ بِقِطَارِهِ الْجَدِيدِ، وَطَلَبَ مِنْهُ أَنْ يُمْسِكَهُ حَتَّى يَنْتَهِيَ مِنْ تَرْكِيبِ الْقُضْبَانِ.',
    recommendedMode: 'standard',
    recommendedPreset: 'child_storyteller',
    noteAr: 'يختبر الدفء والتعبير القصصي والالتزام بالحركات في جملة طويلة.',
  },
  {
    id: 'french_bonjour',
    category: 'اللغة الفرنسية (Français)',
    title: 'اختبار النطق الفرنسي — Bonjour !',
    text: 'Bonjour !',
    recommendedMode: 'standard',
    recommendedPreset: 'child_storyteller',
    noteAr: 'اختبار مباشر وسريع للنطق الفرنسي عبر نموذج Eleven Multilingual v2.',
  },
  {
    id: 'french_greeting_sentence',
    category: 'اللغة الفرنسية (Français)',
    title: 'جملة ترحيب فرنسية كاملة',
    text: 'Bonjour ! Bienvenue sur notre plateforme éducative interactive.',
    recommendedMode: 'standard',
    recommendedPreset: 'calm_reader',
    noteAr: 'يختبر سلاسة النطق الفرنسي ووضوح المخارج في جملة تعليمية.',
  },
];

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

export function normalizeArabicPreservingDiacritics(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

export function stripArabicDiacritics(text: string): string {
  return text
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[.,،؛:!؟?\-–—•·()[\]"'«»]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeNormalizedTextKey(text: string): Promise<string> {
  return sha256Hex(normalizeArabicPreservingDiacritics(text));
}

export async function computePlainTextKey(text: string): Promise<string> {
  const stripped = stripArabicDiacritics(text);
  return sha256Hex(stripped || normalizeArabicPreservingDiacritics(text));
}

export async function computeClipHash(params: {
  text: string;
  voiceId: string;
  modelId: string;
  settings: ElevenLabsVoiceSettings;
  mode: GenerationMode;
}): Promise<string> {
  const normalized = normalizeArabicPreservingDiacritics(params.text);
  const canonical = JSON.stringify([
    normalized,
    params.voiceId,
    params.modelId,
    Number(params.settings.stability.toFixed(2)),
    Number(params.settings.similarityBoost.toFixed(2)),
    Number(params.settings.style.toFixed(2)),
    Number(params.settings.speed.toFixed(2)),
    Boolean(params.settings.useSpeakerBoost),
    params.mode,
  ]);
  return sha256Hex(canonical);
}

/**
 * Splits Arabic phonics strings (e.g., "بَ، بِ، بُ" or "مَ • مُ • مِ" or "بَا - بُو - بِي")
 * into clean, separate short segments for accurate ElevenLabs pronunciation.
 */
export function splitIntoPhonicsSegments(text: string): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];

  // Prefer explicit delimiters first (Arabic comma, English comma, bullet, dash, slash, newline)
  const hasExplicitSeparators = /[،,•·|/\\\-\n؛;]/.test(cleaned);
  const rawParts = hasExplicitSeparators
    ? cleaned.split(/[،,•·|/\\\-\n؛;]+/)
    : cleaned.split(/\s+/);

  return rawParts
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .slice(0, 24);
}

/**
 * Detects whether a given Arabic string looks like a phonics drill (e.g. "بَ، بِ، بُ")
 * where splitting into short separate segments improves pronunciation.
 */
export function detectPhonicsCandidates(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 140) return false;
  const segments = splitIntoPhonicsSegments(trimmed);
  if (segments.length < 2 || segments.length > 12) return false;

  const shortTokenCount = segments.filter((seg) => {
    const baseLetters = seg.replace(ARABIC_DIACRITICS_REGEX, '').replace(/\s+/g, '');
    return baseLetters.length >= 1 && baseLetters.length <= 4;
  }).length;

  return shortTokenCount >= Math.ceil(segments.length * 0.75);
}

export function estimateElevenLabsCredits(
  text: string,
  modelId: ElevenLabsModelId,
  mode: GenerationMode
): {
  segments: string[];
  totalChars: number;
  estimatedCredits: number;
  multiplier: number;
} {
  const model = ARABIC_ELEVENLABS_MODELS.find((m) => m.id === modelId);
  const multiplier = model?.creditMultiplier ?? 1;

  const segments =
    mode === 'phonics'
      ? splitIntoPhonicsSegments(text)
      : text.trim()
        ? [normalizeArabicPreservingDiacritics(text)]
        : [];

  const totalChars = segments.reduce((sum, seg) => sum + seg.length, 0);
  const estimatedCredits = segments.reduce(
    (sum, seg) => sum + Math.ceil(seg.length * multiplier),
    0
  );

  return {
    segments,
    totalChars,
    estimatedCredits,
    multiplier,
  };
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function base64ToMp3BlobUrl(base64: string, mimeType = 'audio/mpeg'): string {
  const bytes = base64ToUint8Array(base64);
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

export function downloadMp3FromBase64(base64: string, titleOrText: string): void {
  const bytes = base64ToUint8Array(base64);
  const blob = new Blob([bytes], { type: 'audio/mpeg' });
  const url = URL.createObjectURL(blob);

  const safeSlug =
    titleOrText
      .trim()
      .replace(/[^\u0600-\u06FFa-zA-Z0-9\s_-]/g, '')
      .replace(/\s+/g, '_')
      .slice(0, 48) || 'lughati_arabic_audio';

  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeSlug}.mp3`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 5000);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
