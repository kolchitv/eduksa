import React, { useState } from 'react';
import { BookOpen, Globe, RefreshCw, Sparkles, Volume2 } from 'lucide-react';
import { audioManager } from '../../utils/audio';
import { useAuthPlatform } from '../../context/AuthPlatformContext';
import { CefrLevel } from '../../types/platform';

interface LessonPhrase {
  ar: string;
  translit: string;
  fr: string;
}

const CEFR_TRACKS: Record<
  CefrLevel,
  {
    badge: string;
    titleAr: string;
    titleFr: string;
    descriptionAr: string;
    phrases: LessonPhrase[];
  }
> = {
  A0: {
    badge: 'A0 • تمهيدي',
    titleAr: 'الخطوات الأولى: التحيات والحروف والأرقام',
    titleFr: 'Premiers pas : Salutations et bases',
    descriptionAr: 'تعرّف على الأصوات العربية الأساسية والتحيات اليومية القصيرة مع النطق الفصيح والدعم الفرنسي.',
    phrases: [
      { ar: 'السَّلَامُ عَلَيْكُمْ', translit: 'As-salāmu ʿalaykum', fr: 'Bonjour / Paix sur vous' },
      { ar: 'صَبَاحُ الْخَيْرِ', translit: 'Ṣabāḥu al-khayr', fr: 'Bonjour (le matin)' },
      { ar: 'مَا اسْمُكَ؟ اِسْمِي سَعِيدٌ', translit: 'Mā ismuka? Ismī Saʿīd', fr: 'Comment t’appelles-tu ? Je m’appelle Saïd' },
      { ar: 'شُكْراً جَزِيلاً', translit: 'Shukran jazīlan', fr: 'Merci beaucoup' },
      { ar: 'مَعَ السَّلَامَةِ', translit: 'Maʿa as-salāmah', fr: 'Au revoir' },
    ],
  },
  A1: {
    badge: 'A1 • مبتدئ',
    titleAr: 'الحياة اليومية: الأسرة، المدرسة، والزمن',
    titleFr: 'Vie quotidienne : Famille et école',
    descriptionAr: 'جمل بسيطة للحوار داخل الصف والمنزل مع تصريف الأفعال الأساسية.',
    phrases: [
      { ar: 'أَنَا أَتَعَلَّمُ اللُّغَةَ الْعَرَبِيَّةَ', translit: 'Anā ataʿallamu al-lughah al-ʿarabiyyah', fr: 'J’apprends la langue arabe' },
      { ar: 'هَذَا كِتَابِي وَهَذَا قَلَمِي', translit: 'Hādhā kitābī wa hādhā qalamī', fr: 'Voici mon livre et voici mon stylo' },
      { ar: 'أَسْكُنُ مَعَ أُسْرَتِي السَّعِيدَةِ', translit: 'Askunu maʿa usratī as-saʿīdah', fr: 'J’habite avec ma famille heureuse' },
      { ar: 'كَمِ السَّاعَةُ الْآنَ؟', translit: 'Kami as-sāʿatu al-ān?', fr: 'Quelle heure est-il maintenant ?' },
    ],
  },
  A2: {
    badge: 'A2 • ما قبل المتوسط',
    titleAr: 'التواصل المستقل: السفر، التسوق، وسرد القصص',
    titleFr: 'Communication : Voyages et récits',
    descriptionAr: 'نصوص وحوارات مترابطة لبناء الطلاقة القرائية والتعبير عن الرأي بالفصحى.',
    phrases: [
      { ar: 'أُرِيدُ أَنْ أَقْرَأَ قِصَّةً عَنِ السَّفَرِ', translit: 'Urīdu an aqraʾa qiṣṣatan ʿani as-safar', fr: 'Je veux lire une histoire sur le voyage' },
      { ar: 'بِكَمْ هَذَا الدَّفْتَرُ مِنْ فَضْلِكَ؟', translit: 'Bikam hādhā ad-daftaru min faḍlik?', fr: 'Combien coûte ce cahier s’il vous plaît ?' },
      { ar: 'نَزُورُ الْمَكْتَبَةَ كُلَّ أُسْبُوعٍ لِلْقِرَاءَةِ', translit: 'Nazūru al-maktabata kulla usbūʿin lil-qirāʾah', fr: 'Nous visitons la bibliothèque chaque semaine pour lire' },
    ],
  },
};

export const NonNativeArabicTrack: React.FC<{ onOpenSmartTutor: () => void }> = ({
  onOpenSmartTutor,
}) => {
  const { getIdToken, recordLearningActivity } = useAuthPlatform();
  const [level, setLevel] = useState<CefrLevel>('A0');
  const [showFrench, setShowFrench] = useState(true);
  const [topic, setTopic] = useState('التعارف في المدرسة');
  const [loadingCoach, setLoadingCoach] = useState(false);
  const [aiDialogue, setAiDialogue] = useState<{
    titleAr?: string;
    titleFr?: string;
    dialogue?: Array<{ speaker: string; arabic: string; transliteration: string; french: string }>;
    practiceTipAr?: string;
    error?: string;
  } | null>(null);

  const activeData = CEFR_TRACKS[level];

  const handleGenerateDialogue = async () => {
    setLoadingCoach(true);
    setAiDialogue(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/tutor/non-native-coach', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          level,
          topic,
          frenchSupport: showFrench,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiDialogue({ error: data.messageAr || 'تعذر توليد الحوار.' });
        return;
      }
      setAiDialogue(data);
      await recordLearningActivity({
        activityType: 'non_native',
        track: 'non_native',
        titleAr: `درس ${level}: ${topic}`,
        scorePercent: 100,
        durationMinutes: 3,
        difficultWords: [],
        masteredWords: [],
        weakSkills: [],
        usedGeminiApi: true,
      });
    } catch {
      setAiDialogue({ error: 'تعذر الاتصال بخدمة الحوار حالياً.' });
    } finally {
      setLoadingCoach(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 text-right" dir="rtl">
      <div className="bg-gradient-to-r from-sky-900 via-teal-800 to-emerald-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black mb-2">
            <Globe className="w-3.5 h-3.5" />
            <span>المسار الثاني • العربية للناطقين بغيرها (A0 - A1 - A2)</span>
          </span>
          <h2 className="text-2xl sm:text-3xl font-black font-alexandria">
            تعلّم العربية الفصحى للناطقين بغيرها مع الدعم الفرنسي
          </h2>
          <p className="text-xs sm:text-sm text-sky-100/90 mt-1">
            منهج متدرج وفق الإطار الأوروبي CEFR، مع نطق ElevenLabs التعليمي الواضح وإمكانية إظهار الترجمة الفرنسية.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/15 text-white text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={showFrench}
              onChange={(e) => setShowFrench(e.target.checked)}
              className="accent-amber-400"
            />
            <span>إظهار الفرنسية (Français)</span>
          </label>
          <button
            type="button"
            onClick={onOpenSmartTutor}
            className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer"
          >
            المحادثة مع المعلم الذكي
          </button>
        </div>
      </div>

      {/* Level Switcher */}
      <div className="grid grid-cols-3 gap-3">
        {(['A0', 'A1', 'A2'] as CefrLevel[]).map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => setLevel(lvl)}
            className={`p-4 rounded-2xl border-2 text-center transition-all cursor-pointer ${
              level === lvl
                ? 'bg-emerald-700 text-white border-emerald-800 shadow-lg'
                : 'bg-white text-slate-800 border-slate-200 hover:bg-emerald-50'
            }`}
          >
            <div className="text-lg font-black">{CEFR_TRACKS[lvl].badge}</div>
            <div className={`text-[11px] mt-1 ${level === lvl ? 'text-emerald-100' : 'text-slate-500'}`}>
              {CEFR_TRACKS[lvl].titleFr}
            </div>
          </button>
        ))}
      </div>

      {/* Curated Phrases */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="font-black text-slate-900 text-lg flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-emerald-600" />
              <span>{activeData.titleAr}</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{activeData.descriptionAr}</p>
          </div>
          {showFrench && (
            <span className="text-xs font-bold text-sky-800 bg-sky-50 px-3 py-1 rounded-xl border border-sky-200" dir="ltr">
              {activeData.titleFr}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {activeData.phrases.map((p, idx) => (
            <div
              key={idx}
              className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <p className="text-xl font-amiri font-bold text-emerald-950">{p.ar}</p>
                <p className="text-[11px] text-slate-500 font-mono" dir="ltr">
                  {p.translit}
                </p>
                {showFrench && (
                  <p className="text-xs font-bold text-sky-800" dir="ltr">
                    🇫🇷 {p.fr}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => audioManager.speakArabic(p.ar, 0.85)}
                  className="p-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
                  title="استماع بالعربية"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => audioManager.speakArabic(p.ar, 0.6)}
                  className="px-2 py-1 rounded-lg bg-white border border-slate-300 text-[10px] font-bold cursor-pointer"
                  title="استماع بطيء"
                >
                  0.6x
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Gemini A0-A2 Interactive Dialogue Coach */}
      <div className="bg-white rounded-3xl p-6 border border-emerald-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-black text-slate-900 text-base flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <span>مولد الحوار التفاعلي لمستوى {level}</span>
            </h3>
            <p className="text-xs text-slate-500">اختر موضوعاً ليصمم المعلم الذكي حواراً مضبوطاً بالشكل مع النطق والفرنسية.</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="موضوع الحوار (مثال: في المطعم، في المطار، التعارف)..."
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
          <button
            type="button"
            disabled={loadingCoach}
            onClick={handleGenerateDialogue}
            className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loadingCoach ? 'animate-spin' : ''}`} />
            <span>{loadingCoach ? 'جارٍ التحضير...' : `توليد حوار ${level}`}</span>
          </button>
        </div>

        {aiDialogue?.error && (
          <p className="text-xs font-bold text-rose-700">{aiDialogue.error}</p>
        )}

        {aiDialogue && !aiDialogue.error && (
          <div className="p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-black text-emerald-950 text-base">{aiDialogue.titleAr}</h4>
              {showFrench && aiDialogue.titleFr && (
                <span className="text-xs font-bold text-sky-900" dir="ltr">
                  {aiDialogue.titleFr}
                </span>
              )}
            </div>
            <div className="space-y-2.5">
              {aiDialogue.dialogue?.map((line, i) => (
                <div
                  key={i}
                  className="p-3.5 rounded-xl bg-white border border-emerald-200 flex items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <span className="text-[11px] font-black text-emerald-700">{line.speaker}:</span>
                    <p className="text-lg font-amiri font-bold text-slate-900">{line.arabic}</p>
                    <p className="text-[11px] text-slate-500 font-mono" dir="ltr">
                      {line.transliteration}
                    </p>
                    {showFrench && (
                      <p className="text-xs font-bold text-sky-800" dir="ltr">
                        {line.french}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => audioManager.speakArabic(line.arabic, 0.85)}
                    className="p-2.5 rounded-xl bg-emerald-700 text-white shrink-0 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            {aiDialogue.practiceTipAr && (
              <p className="text-xs font-bold text-emerald-900">💡 نصيحة التدريب: {aiDialogue.practiceTipAr}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
