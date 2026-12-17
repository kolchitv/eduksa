import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Crown,
  Flame,
  FolderOpen,
  Gamepad2,
  Layers,
  Mic,
  PenTool,
  ShieldCheck,
  Sparkles,
  Star,
  Stethoscope,
  Volume2,
} from 'lucide-react';
import { GRADES_DATA } from '../../data/curriculumData';
import { GradeId } from '../../types/curriculum';
import { useAuthPlatform } from '../../context/AuthPlatformContext';
import { buildSaudiLessonContext } from '../../utils/saudiCurriculumEngine';
import {
  DetailedReadingAnalysis,
  getTodayKeyLocal,
  loadTalaqahState,
  saveTalaqahState,
  TalaqahAttemptRecord,
  TalaqahDiagnosticResult,
  TalaqahStudentState,
  TashkeelDisplayMode,
  updateSpacedCard,
} from '../../utils/talaqahEngine';
import { FluencyActivityId, TalaqahFluencyEngine } from './TalaqahFluencyEngine';
import { TalaqahDiagnosticView } from './TalaqahDiagnosticView';
import { TalaqahClinicView, TalaqahDailyJourney } from './TalaqahClinicAndDaily';
import { TalaqahReadingCoach } from './TalaqahReadingCoach';
import { TalaqahReportPanel } from './TalaqahReportPanel';
import { ReadingPathwayStudio } from '../readingPath/ReadingPathwayStudio';
import { FoundationStudio } from '../FoundationStudio';
import { FathAlRahmanStudio } from '../FathAlRahmanStudio';
import { VisualDictionary } from '../VisualDictionary';
import { LearningGamesHub } from '../games/LearningGamesHub';
import { Grade1SupportPlans } from '../Grade1SupportPlans';
import { SpellingChampionsStudio } from '../SpellingChampionsStudio';

export type TalaqahSubTab =
  | 'fluency'
  | 'coach'
  | 'diagnostic'
  | 'clinic'
  | 'daily'
  | 'report'
  | 'tools';

export type TalaqahIntegratedToolId =
  | 'reading_path'
  | 'foundation'
  | 'fath_alrahman'
  | 'dictionary'
  | 'learning_games'
  | 'support_plans'
  | 'spelling_champions';

interface TalaqahStudioProps {
  currentGrade: GradeId;
  initialUnitId?: string;
  initialLessonId?: string;
  initialSubTab?: TalaqahSubTab;
  onSubTabChange?: (tab: TalaqahSubTab) => void;
  studentName: string;
  onAddStars: (count: number) => void;
  onBackToUnits?: () => void;
  onOpenWorksheetTab?: () => void;
  onOpenWorkbookTab?: () => void;
  onOpenCertificate?: () => void;
}

function mapFluencyIdToFirestoreType(
  id: FluencyActivityId
):
  | 'shadowing'
  | 'reading_aloud'
  | 'syllables'
  | 'vowels_drills'
  | 'minimal_pairs'
  | 'fluency'
  | 'review_words' {
  switch (id) {
    case 'vowel_street':
      return 'vowels_drills';
    case 'syllable_train':
      return 'syllables';
    case 'flashcards':
    case 'word_grid':
      return 'review_words';
    case 'confusable_words':
      return 'minimal_pairs';
    case 'echo_reading':
    case 'synced_reading':
      return 'shadowing';
    case 'independent_reading':
    case 'expressive_reading':
      return 'reading_aloud';
    default:
      return 'fluency';
  }
}

export const TalaqahStudio: React.FC<TalaqahStudioProps> = ({
  currentGrade,
  initialUnitId,
  initialLessonId,
  initialSubTab = 'fluency',
  onSubTabChange,
  studentName,
  onAddStars,
  onBackToUnits,
  onOpenWorksheetTab,
  onOpenWorkbookTab,
  onOpenCertificate,
}) => {
  const {
    isAdmin,
    entitlement,
    openPricingModal,
    recordLearningActivity,
    profile,
  } = useAuthPlatform();

  const hasPremiumAccess = Boolean(
    isAdmin || entitlement.isPremiumActive || entitlement.isTrialActive
  );

  // Default to grade1 if user is on a grade without units or foundation/kg unless valid units exist
  const validGradeId: GradeId = useMemo(() => {
    if (GRADES_DATA[currentGrade]?.units?.length > 0) return currentGrade;
    return 'grade1';
  }, [currentGrade]);

  const [selectedGrade, setSelectedGrade] = useState<GradeId>(validGradeId);
  const [selectedUnitId, setSelectedUnitId] = useState<string>(initialUnitId || '');
  const [selectedLessonId, setSelectedLessonId] = useState<string>(initialLessonId || '');
  const [subTab, setSubTab] = useState<TalaqahSubTab>(initialSubTab);
  const [activeTool, setActiveTool] = useState<TalaqahIntegratedToolId>('reading_path');

  const selectSubTab = (tab: TalaqahSubTab) => {
    setSubTab(tab);
    onSubTabChange?.(tab);
  };

  useEffect(() => {
    setSelectedGrade(validGradeId);
  }, [validGradeId]);

  useEffect(() => {
    if (initialUnitId) setSelectedUnitId(initialUnitId);
    if (initialLessonId) setSelectedLessonId(initialLessonId);
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialUnitId, initialLessonId, initialSubTab]);

  const gradeObj = GRADES_DATA[selectedGrade] || GRADES_DATA.grade1;
  const activeUnit =
    gradeObj.units.find((u) => u.id === selectedUnitId) || gradeObj.units[0];
  const activeLesson =
    activeUnit?.lessons.find((l) => l.id === selectedLessonId) ||
    activeUnit?.lessons[0];

  const ctx = useMemo(
    () => buildSaudiLessonContext(selectedGrade, activeUnit?.id, activeLesson?.id),
    [selectedGrade, activeUnit?.id, activeLesson?.id]
  );

  const [state, setState] = useState<TalaqahStudentState>(() =>
    loadTalaqahState(profile?.displayName || studentName)
  );

  const updateState = (updater: (prev: TalaqahStudentState) => TalaqahStudentState) => {
    setState((prev) => {
      const next = updater(prev);
      saveTalaqahState(next);
      return next;
    });
  };

  const awardTalaqahStars = (count: number, accuracyForBadge?: number) => {
    onAddStars(count);
    const today = getTodayKeyLocal();
    updateState((prev) => {
      const isNewDay = prev.lastPracticeDateKey !== today;
      const nextStreak = isNewDay ? prev.streakDays + 1 : Math.max(1, prev.streakDays);
      const nextStars = prev.stars + count;
      const badges = new Set(prev.badges);
      if (nextStars >= 25) badges.add('شجيرة الكلمات 🌱');
      if (nextStreak >= 3) badges.add('مواظب ٣ أيام 🔥');
      if (typeof accuracyForBadge === 'number' && accuracyForBadge >= 85) {
        badges.add('بطل الدقة قبل السرعة 🎯');
      }
      if (nextStars >= 150) badges.add('نخلة الطلاقة المثمرة 🌴');
      return {
        ...prev,
        stars: nextStars,
        streakDays: nextStreak,
        lastPracticeDateKey: today,
        badges: Array.from(badges),
      };
    });
  };

  const handleFluencyActivityCompleted = async (params: {
    activityId: FluencyActivityId;
    titleAr: string;
    accuracyPercent: number;
    wcpm?: number;
    wordsPracticed: string[];
    difficultWords?: string[];
  }) => {
    awardTalaqahStars(3, params.accuracyPercent);
    updateState((prev) => {
      let cards = prev.spacedCards;
      for (const dw of params.difficultWords || []) {
        cards = updateSpacedCard(cards, dw, ctx.lessonId, params.titleAr, false);
      }
      return {
        ...prev,
        completedActivityIds: Array.from(
          new Set([...prev.completedActivityIds, params.activityId])
        ),
        spacedCards: cards,
      };
    });

    await recordLearningActivity({
      activityType: mapFluencyIdToFirestoreType(params.activityId),
      track: 'saudi',
      titleAr: `طلاقة: ${params.titleAr}`,
      scorePercent: params.accuracyPercent,
      durationMinutes: 3,
      difficultWords: params.difficultWords || [],
      masteredWords: params.wordsPracticed,
      weakSkills: params.accuracyPercent < 85 ? [params.titleAr] : [],
      usedGeminiApi: false,
    });
  };

  const handleDiagnosticCompleted = async (result: TalaqahDiagnosticResult) => {
    awardTalaqahStars(10, result.overallScore);
    updateState((prev) => ({
      ...prev,
      diagnosticResult: result,
      clinicSkillsNeedingSupport: Array.from(
        new Set([...prev.clinicSkillsNeedingSupport, ...result.recommendedClinicSkills])
      ),
    }));

    await recordLearningActivity({
      activityType: 'diagnostic',
      track: 'saudi',
      titleAr: `التشخيص الشامل لبرنامج طلاقة (${result.startingLevelTitleAr})`,
      scorePercent: result.overallScore,
      durationMinutes: 5,
      difficultWords: [],
      masteredWords: [],
      weakSkills: result.recommendedClinicSkills,
      usedGeminiApi: false,
    });
  };

  const handleSaveReadingAttempt = async (params: {
    attempt: TalaqahAttemptRecord;
    analysis: DetailedReadingAnalysis;
  }) => {
    const { attempt, analysis } = params;
    awardTalaqahStars(analysis.speedRewardUnlocked ? 8 : 4, analysis.accuracyPercent);

    updateState((prev) => {
      let cards = prev.spacedCards;
      for (const w of analysis.difficultWords) {
        cards = updateSpacedCard(
          cards,
          w,
          ctx.lessonId,
          analysis.detectedClinicSkills[0] || 'القراءة الجهرية',
          false
        );
      }
      for (const w of analysis.masteredWords) {
        const exists = cards.some((c) => c.word === w);
        if (exists) {
          cards = updateSpacedCard(cards, w, ctx.lessonId, 'مراجعة', true);
        }
      }
      return {
        ...prev,
        attemptsHistory: [attempt, ...prev.attemptsHistory].slice(0, 40),
        spacedCards: cards,
        clinicSkillsNeedingSupport: Array.from(
          new Set([...prev.clinicSkillsNeedingSupport, ...analysis.detectedClinicSkills])
        ),
      };
    });

    await recordLearningActivity({
      activityType: 'reading_aloud',
      track: 'saudi',
      titleAr: `قراءة طلاقة: ${ctx.lessonTitle} (${attempt.wcpm} WCPM)`,
      scorePercent: analysis.accuracyPercent,
      durationMinutes: 3,
      difficultWords: analysis.difficultWords,
      masteredWords: analysis.masteredWords,
      weakSkills: analysis.detectedClinicSkills,
      usedGeminiApi: false,
    });
  };

  const handleMasterClinicSkill = async (skillName: string) => {
    awardTalaqahStars(5, 95);
    updateState((prev) => ({
      ...prev,
      clinicMasteredSkills: Array.from(new Set([...prev.clinicMasteredSkills, skillName])),
      clinicSkillsNeedingSupport: prev.clinicSkillsNeedingSupport.filter((s) => s !== skillName),
    }));

    await recordLearningActivity({
      activityType: 'review_words',
      track: 'saudi',
      titleAr: `عيادة طلاقة: إتقان (${skillName})`,
      scorePercent: 100,
      durationMinutes: 3,
      difficultWords: [],
      masteredWords: [],
      weakSkills: [],
      usedGeminiApi: false,
    });
  };

  const handleReviewSpacedCard = (word: string, skillTag: string, masteredNow: boolean) => {
    if (masteredNow) awardTalaqahStars(2, 95);
    updateState((prev) => ({
      ...prev,
      spacedCards: updateSpacedCard(prev.spacedCards, word, ctx.lessonId, skillTag, masteredNow),
    }));
  };

  const handleCompleteDailyStep = (stepId: 'review' | 'clinic' | 'fluency' | 'comprehension') => {
    awardTalaqahStars(5);
    updateState((prev) => ({
      ...prev,
      dailyCompletedTasks: Array.from(new Set([...prev.dailyCompletedTasks, stepId])),
    }));
  };

  const gradeOptions = Object.values(GRADES_DATA).filter((g) => g.units.length > 0);

  const matchedReadingTrack: 'all' | 'struggling' | 'short_text' | 'advanced' = useMemo(() => {
    const lvl = state.diagnosticResult?.levelId;
    if (lvl === 'level_1_letters' || lvl === 'level_2_syllables') return 'struggling';
    if (lvl === 'level_3_words') return 'short_text';
    if (lvl === 'level_4_fluency') return 'advanced';
    return 'struggling';
  }, [state.diagnosticResult?.levelId]);

  const matchedFathGrade: 'all' | 'kg' | 'grade1' | 'grade2' | 'grade3' | 'upper_grades' =
    selectedGrade === 'grade1' || selectedGrade === 'grade2' || selectedGrade === 'grade3'
      ? selectedGrade
      : 'grade1';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6" dir="rtl">
      {/* Talaqah Hero Banner */}
      <div className="bg-gradient-to-l from-emerald-950 via-teal-900 to-slate-900 text-white rounded-3xl p-6 sm:p-7 shadow-xl border border-emerald-500/30 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black">
                برنامج «طلاقة» • ArabiaEasy Prof SAID
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-emerald-100 text-[11px] font-bold flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                <span>لا تُحفظ تسجيلات الصوت افتراضياً</span>
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black font-alexandria">
              طلاقة: من الحرف إلى الكلمة، ومن الكلمة إلى النص
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/90 max-w-3xl leading-relaxed">
              مسار تدريبي متخصص في تنمية الطلاقة القرائية مرتبط مباشرة بوحدات ودروس مقرر لغتي السعودي للصفوف الأولية (الأول، الثاني، الثالث الابتدائي) وما بعدها، يصنّف المتعلم حسب مهارته القرائية الفعلية وليس العمر أو الصف فقط.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="px-3.5 py-2 rounded-2xl bg-white/10 border border-white/15 flex items-center gap-2 text-xs font-black">
              <Star className="w-4 h-4 text-amber-300 fill-amber-300" />
              <span>{state.stars} نجمة طلاقة</span>
            </div>
            <button
              type="button"
              onClick={openPricingModal}
              className="px-4 py-2 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Crown className="w-4 h-4" />
              <span>{hasPremiumAccess ? 'وصول مميز نشط ✓' : 'مجاني / ترقية ٥ ر.س'}</span>
            </button>
            {onBackToUnits && (
              <button
                type="button"
                onClick={onBackToUnits}
                className="px-4 py-2 rounded-2xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
                <span>العودة للوحدة</span>
              </button>
            )}
          </div>
        </div>

        {/* Skill-Based Placement Strip (Not Age/Grade Alone) + Primary Grades 1-3 Quick Anchor */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-emerald-200">التصنيف المهاري الفعلي (وليس العمر أو الصف فقط):</span>
            {state.diagnosticResult ? (
              <span className="px-3 py-1 rounded-xl bg-amber-400 text-slate-950 font-black">
                {state.diagnosticResult.startingLevelTitleAr} ({state.diagnosticResult.overallScore}٪)
              </span>
            ) : (
              <button
                type="button"
                onClick={() => selectSubTab('diagnostic')}
                className="px-3 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black cursor-pointer"
              >
                ابدأ الاختبار التشخيصي لتحديد المستوى الفعلي للطفل ◀
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-emerald-200">صفوف التأسيس المستهدفة:</span>
            {(['grade1', 'grade2', 'grade3'] as GradeId[]).map((gId) => {
              const label = gId === 'grade1' ? 'أول ابتدائي' : gId === 'grade2' ? 'ثاني ابتدائي' : 'ثالث ابتدائي';
              return (
                <button
                  key={gId}
                  type="button"
                  onClick={() => {
                    setSelectedGrade(gId);
                    const firstU = GRADES_DATA[gId]?.units?.[0];
                    setSelectedUnitId(firstU?.id || '');
                    setSelectedLessonId(firstU?.lessons?.[0]?.id || '');
                  }}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-black cursor-pointer transition-all ${
                    selectedGrade === gId
                      ? 'bg-white text-emerald-950 shadow-xs'
                      : 'bg-white/10 text-emerald-100 hover:bg-white/20'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Grade / Unit / Lesson Anchoring Controls */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-white/10">
          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">الصف الدراسي</label>
            <select
              value={selectedGrade}
              onChange={(e) => {
                const g = e.target.value as GradeId;
                setSelectedGrade(g);
                const firstU = GRADES_DATA[g]?.units?.[0];
                setSelectedUnitId(firstU?.id || '');
                setSelectedLessonId(firstU?.lessons?.[0]?.id || '');
              }}
              className="w-full rounded-xl bg-white text-slate-900 px-3 py-2 text-xs font-black"
            >
              {gradeOptions.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">الوحدة الدراسية</label>
            <select
              value={activeUnit?.id || ''}
              onChange={(e) => {
                const uId = e.target.value;
                setSelectedUnitId(uId);
                const u = gradeObj.units.find((x) => x.id === uId);
                setSelectedLessonId(u?.lessons?.[0]?.id || '');
              }}
              className="w-full rounded-xl bg-white text-slate-900 px-3 py-2 text-xs font-black"
            >
              {gradeObj.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-emerald-200 mb-1">الدرس المستهدف</label>
            <select
              value={activeLesson?.id || ''}
              onChange={(e) => setSelectedLessonId(e.target.value)}
              className="w-full rounded-xl bg-white text-slate-900 px-3 py-2 text-xs font-black"
            >
              {(activeUnit?.lessons || []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {[
          { id: 'fluency' as TalaqahSubTab, title: 'محرك الطلاقة (١٦)', icon: BookOpen },
          { id: 'coach' as TalaqahSubTab, title: 'القراءة والتحليل الصوتي', icon: Mic },
          { id: 'diagnostic' as TalaqahSubTab, title: 'الاختبار التشخيصي (٩)', icon: ClipboardCheck },
          { id: 'clinic' as TalaqahSubTab, title: 'عيادة القراءة والمراجعة', icon: Stethoscope },
          { id: 'daily' as TalaqahSubTab, title: 'التدريب اليومي (١٠د)', icon: Flame },
          { id: 'tools' as TalaqahSubTab, title: 'أدوات المنصة المدمجة', icon: Layers },
          { id: 'report' as TalaqahSubTab, title: 'تقرير ولي الأمر/المعلم', icon: BarChart3 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectSubTab(tab.id)}
              className={`p-3 rounded-2xl border text-right font-black text-xs transition-all cursor-pointer flex items-center gap-2 ${
                active
                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-md'
                  : 'bg-white text-slate-800 border-slate-200 hover:bg-emerald-50'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-amber-300' : 'text-emerald-700'}`} />
              <span className="leading-snug">{tab.title}</span>
            </button>
          );
        })}
      </div>

      {/* Active Sub-View */}
      {subTab === 'fluency' && activeLesson && (
        <TalaqahFluencyEngine
          ctx={ctx}
          lesson={activeLesson}
          tashkeelLevel={state.tashkeelPreference}
          onChangeTashkeelLevel={(lvl: TashkeelDisplayMode) =>
            updateState((prev) => ({ ...prev, tashkeelPreference: lvl }))
          }
          hasPremiumAccess={hasPremiumAccess}
          onOpenPricing={openPricingModal}
          onActivityCompleted={handleFluencyActivityCompleted}
          completedActivityIds={state.completedActivityIds}
        />
      )}

      {subTab === 'coach' && activeLesson && (
        <TalaqahReadingCoach
          ctx={ctx}
          lesson={activeLesson}
          tashkeelLevel={state.tashkeelPreference}
          parentConsentApproved={state.parentConsentApproved}
          onApproveConsent={() =>
            updateState((prev) => ({ ...prev, parentConsentApproved: true }))
          }
          onSaveAttempt={handleSaveReadingAttempt}
        />
      )}

      {subTab === 'diagnostic' && (
        <TalaqahDiagnosticView
          existingResult={state.diagnosticResult}
          onCompleteDiagnostic={handleDiagnosticCompleted}
          onGoToClinic={() => selectSubTab('clinic')}
          onGoToFluency={() => selectSubTab('fluency')}
        />
      )}

      {subTab === 'clinic' && (
        <TalaqahClinicView
          flaggedSkills={state.clinicSkillsNeedingSupport}
          masteredSkills={state.clinicMasteredSkills}
          spacedCards={state.spacedCards}
          hasPremiumAccess={hasPremiumAccess}
          onOpenPricing={openPricingModal}
          onMasterClinicSkill={handleMasterClinicSkill}
          onReviewSpacedCard={handleReviewSpacedCard}
        />
      )}

      {subTab === 'daily' && (
        <TalaqahDailyJourney
          state={state}
          onCompleteDailyStep={handleCompleteDailyStep}
          onOpenTab={(t) => selectSubTab(t)}
        />
      )}

      {subTab === 'tools' && (
        <div className="space-y-5">
          <div className="bg-white rounded-3xl p-4 sm:p-5 border border-emerald-200 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  إعادة توظيف مختبرات المنصة داخل «طلاقة» (بدون تكرار أو تجزئة)
                </h3>
                <p className="text-xs text-slate-500">
                  يُفتح كل مكون هنا مضبوطاً تلقائياً على مستوى المهارة القرائية للطفل ({state.diagnosticResult?.startingLevelTitleAr || 'التأسيسي'}) وصفه الحالي ({ctx.gradeName}).
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {[
                { id: 'reading_path' as TalaqahIntegratedToolId, title: 'مسار الانطلاق', icon: BookOpen },
                { id: 'foundation' as TalaqahIntegratedToolId, title: 'معمل التأسيس', icon: Sparkles },
                { id: 'fath_alrahman' as TalaqahIntegratedToolId, title: 'فتح الرحمن', icon: Volume2 },
                { id: 'dictionary' as TalaqahIntegratedToolId, title: 'القاموس الصوتي', icon: Volume2 },
                { id: 'learning_games' as TalaqahIntegratedToolId, title: 'ألعاب التأسيس', icon: Gamepad2 },
                { id: 'support_plans' as TalaqahIntegratedToolId, title: 'خطط الدعم', icon: FolderOpen },
                { id: 'spelling_champions' as TalaqahIntegratedToolId, title: 'أبطال الإملاء', icon: PenTool },
              ].map((tool) => {
                const ToolIcon = tool.icon;
                const isSelected = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setActiveTool(tool.id)}
                    className={`p-2.5 rounded-2xl border text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-emerald-50'
                    }`}
                  >
                    <ToolIcon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-amber-300' : 'text-emerald-700'}`} />
                    <span>{tool.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white overflow-hidden">
            {activeTool === 'reading_path' && (
              <ReadingPathwayStudio
                studentName={profile?.displayName || studentName}
                onAddStars={awardTalaqahStars}
                onBackToHome={() => selectSubTab('fluency')}
                initialTrack={matchedReadingTrack}
              />
            )}
            {activeTool === 'foundation' && <FoundationStudio />}
            {activeTool === 'fath_alrahman' && (
              <FathAlRahmanStudio
                onAddStars={awardTalaqahStars}
                initialGrade={matchedFathGrade}
              />
            )}
            {activeTool === 'dictionary' && (
              <VisualDictionary
                currentGrade={selectedGrade}
                onAddStars={awardTalaqahStars}
                studentName={profile?.displayName || studentName}
              />
            )}
            {activeTool === 'learning_games' && (
              <LearningGamesHub
                studentName={profile?.displayName || studentName}
                onAddStars={awardTalaqahStars}
                onBackToMain={() => selectSubTab('fluency')}
              />
            )}
            {activeTool === 'support_plans' && (
              <Grade1SupportPlans
                onBackToUnits={() => selectSubTab('fluency')}
                onOpenWorksheet={onOpenWorksheetTab}
                onOpenGrade1Workbook={onOpenWorkbookTab}
              />
            )}
            {activeTool === 'spelling_champions' && (
              <SpellingChampionsStudio
                studentName={profile?.displayName || studentName}
                onAddStars={awardTalaqahStars}
                onOpenCertificate={onOpenCertificate}
                onBackToHome={() => selectSubTab('fluency')}
              />
            )}
          </div>
        </div>
      )}

      {subTab === 'report' && <TalaqahReportPanel ctx={ctx} state={state} />}

      {/* Helpful Free vs Premium Clarification Strip */}
      <div className="bg-slate-900 text-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            النسخة المجانية تشمل تصفح المناهج والاختبار التشخيصي الأولي وأول محطات طلاقة التأسيسية • الباقة المميزة (٥ ر.س شهرياً / ٤٩ ر.س سنوياً) تفتح الأنشطة الـ ١٦ والعيادة الكاملة والتقارير.
          </span>
        </div>
        <button
          type="button"
          onClick={openPricingModal}
          className="px-3.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-black shrink-0 cursor-pointer"
        >
          تفاصيل الخطط
        </button>
      </div>
    </div>
  );
};
