import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Lock,
  RefreshCw,
  Sparkles,
  Star,
  Stethoscope,
  Volume2,
} from 'lucide-react';
import { audioManager } from '../../utils/audio';
import {
  getTreeStageForStars,
  SMART_READING_CLINIC_BANK,
  SpacedRepetitionCard,
  TalaqahStudentState,
} from '../../utils/talaqahEngine';

interface TalaqahClinicViewProps {
  flaggedSkills: string[];
  masteredSkills: string[];
  spacedCards: SpacedRepetitionCard[];
  hasPremiumAccess: boolean;
  onOpenPricing: () => void;
  onMasterClinicSkill: (skillName: string) => void;
  onReviewSpacedCard: (word: string, skillTag: string, masteredNow: boolean) => void;
}

export const TalaqahClinicView: React.FC<TalaqahClinicViewProps> = ({
  flaggedSkills,
  masteredSkills,
  spacedCards,
  hasPremiumAccess,
  onOpenPricing,
  onMasterClinicSkill,
  onReviewSpacedCard,
}) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [drillAnswers, setDrillAnswers] = useState<Record<string, number>>({});

  const activeModule = SMART_READING_CLINIC_BANK[selectedIdx] || SMART_READING_CLINIC_BANK[0];
  const isModuleLocked = !hasPremiumAccess && selectedIdx >= 2;
  const dueCards = spacedCards.filter((c) => new Date(c.nextReviewAt).getTime() <= Date.now());
  const reviewList = dueCards.length > 0 ? dueCards : spacedCards;

  return (
    <div className="space-y-5" dir="rtl">
      {/* Header */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-rose-200 shadow-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-900 font-alexandria">
                عيادة القراءة الذكية (علاج الصعوبات الـ ٩ + المراجعة المتباعدة)
              </h3>
              <p className="text-xs text-slate-500">
                تعالج الأخطاء المرصودة في الاختبار التشخيصي والقراءة الصوتية بتدريبات مخصصة متدرجة.
              </p>
            </div>
          </div>

          {flaggedSkills.length > 0 && (
            <span className="px-3 py-1 rounded-full bg-rose-100 text-rose-900 text-xs font-black">
              مرصود للدعم: {flaggedSkills.length} مهارة
            </span>
          )}
        </div>
      </div>

      {/* Spaced Repetition Queue */}
      <div className="bg-gradient-to-l from-amber-50 to-orange-50 rounded-3xl p-5 border border-amber-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-amber-700" />
            <h4 className="text-sm font-black text-amber-950">
              بطاقات المراجعة المتباعدة للكلمات غير المتقنة ({reviewList.length})
            </h4>
          </div>
          <span className="text-[11px] font-bold text-amber-800">
            تُجدول تلقائياً (يوم ← يومان ← ٤ أيام) حتى إتقانها ٣ مرات متتالية
          </span>
        </div>

        {reviewList.length === 0 ? (
          <p className="text-xs text-amber-900 font-medium">
            لا توجد كلمات متعثرة معلقة الآن! أي كلمة تتعثر فيها أثناء القراءة أو الفلاش كارد تضاف هنا تلقائياً.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {reviewList.slice(0, 6).map((card) => (
              <div
                key={card.word}
                className="bg-white rounded-2xl p-3.5 border border-amber-200 shadow-2xs flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => audioManager.speakArabic(card.word, 0.78)}
                    className="flex items-center gap-2 text-2xl font-amiri font-black text-slate-900 cursor-pointer hover:text-emerald-700"
                  >
                    <span>{card.word}</span>
                    <Volume2 className="w-4 h-4 text-emerald-600" />
                  </button>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                    إتقان {card.streak}/٣
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 font-bold">المهارة: {card.skillTag}</p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => onReviewSpacedCard(card.word, card.skillTag, true)}
                    className="flex-1 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black cursor-pointer"
                  >
                    قرأها بطلاقة ✓
                  </button>
                  <button
                    type="button"
                    onClick={() => onReviewSpacedCard(card.word, card.skillTag, false)}
                    className="px-2.5 py-1.5 rounded-xl bg-rose-100 text-rose-800 text-[11px] font-bold cursor-pointer"
                  >
                    تحتاج تكراراً
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 9 Clinical Modules Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-2">
          {SMART_READING_CLINIC_BANK.map((item, idx) => {
            const isFlagged = flaggedSkills.includes(item.skillName);
            const isDone = masteredSkills.includes(item.skillName);
            const locked = !hasPremiumAccess && idx >= 2;
            const active = selectedIdx === idx;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={`w-full text-right p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : isFlagged
                    ? 'bg-rose-50 text-rose-950 border-rose-300 hover:bg-rose-100'
                    : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="text-[10px] font-black opacity-75">عيادة {idx + 1}</span>
                    {isFlagged && (
                      <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-rose-600 text-white font-black">
                        موصى به لك
                      </span>
                    )}
                    {isDone && (
                      <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-emerald-500 text-white font-black">
                        متقن
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-black truncate">{item.skillName}</p>
                </div>
                {locked ? (
                  <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                ) : isDone ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8">
          {isModuleLocked ? (
            <div className="bg-gradient-to-br from-slate-900 to-rose-950 text-white rounded-3xl p-8 text-center border border-amber-400/40 space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-400 text-slate-950 mx-auto flex items-center justify-center">
                <Crown className="w-7 h-7" />
              </div>
              <h4 className="text-xl font-black font-alexandria">{activeModule.skillName}</h4>
              <p className="text-xs sm:text-sm text-rose-100 max-w-md mx-auto leading-relaxed">
                العيادات العلاجية الـ ٩ الكاملة مشمولة في الباقة المميزة (٥ ر.س شهرياً أو ٤٩ ر.س سنوياً) مع تجربة مجانية ٧ أيام.
              </p>
              <button
                type="button"
                onClick={onOpenPricing}
                className="px-6 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer"
              >
                ترقية أو تفعيل التجربة المجانية ٧ أيام
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
              <div>
                <h4 className="text-base font-black text-slate-900">{activeModule.skillName}</h4>
                <p className="text-xs text-slate-600 mt-1">{activeModule.descriptionAr}</p>
              </div>

              <div className="space-y-4">
                {activeModule.drills.map((drill, dIdx) => {
                  const key = `${activeModule.id}_${dIdx}`;
                  const chosen = drillAnswers[key];
                  return (
                    <div
                      key={key}
                      className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-black text-slate-900">{drill.prompt}</p>
                        {drill.audioWord && (
                          <button
                            type="button"
                            onClick={() => audioManager.speakArabic(drill.audioWord!, 0.78)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>اسمع الكلمة</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {drill.options.map((opt, oIdx) => {
                          const isPicked = chosen === oIdx;
                          const isOk = oIdx === drill.correctIndex;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => {
                                setDrillAnswers((prev) => ({ ...prev, [key]: oIdx }));
                                if (isOk) audioManager.play('correct');
                                else audioManager.play('wrong');
                              }}
                              className={`p-3 rounded-xl border-2 text-base font-amiri font-black cursor-pointer ${
                                isPicked
                                  ? isOk
                                    ? 'bg-emerald-600 text-white border-emerald-700'
                                    : 'bg-rose-600 text-white border-rose-700'
                                  : 'bg-white text-slate-900 border-slate-200 hover:bg-emerald-50'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>

                      {chosen !== undefined && (
                        <p className="text-xs font-bold text-emerald-900 bg-emerald-50 p-2.5 rounded-xl border border-emerald-200">
                          القاعدة التربوية: {drill.tip}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => onMasterClinicSkill(activeModule.skillName)}
                className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black cursor-pointer"
              >
                تثبيت إتقان هذه المهارة العلاجية ✓
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface TalaqahDailyJourneyProps {
  state: TalaqahStudentState;
  onCompleteDailyStep: (stepId: 'review' | 'clinic' | 'fluency' | 'comprehension') => void;
  onOpenTab: (tab: 'fluency' | 'coach' | 'diagnostic' | 'clinic') => void;
}

const DAILY_STEPS: Array<{
  id: 'review' | 'clinic' | 'fluency' | 'comprehension';
  minutes: number;
  title: string;
  desc: string;
  targetTab: 'clinic' | 'fluency' | 'coach';
}> = [
  {
    id: 'review',
    minutes: 2,
    title: '١. مراجعة المكتسبات والكلمات السابقة',
    desc: 'راجع ٣ كلمات متعثرة من بطاقات المراجعة المتباعدة أو بطاقات الفلاش.',
    targetTab: 'clinic',
  },
  {
    id: 'clinic',
    minutes: 3,
    title: '٢. مهارة اليوم في العيادة أو الصوتيات',
    desc: 'طبّق تمريناً واحداً في العيادة الذكية أو شارع الأصوات للحرف الحالي.',
    targetTab: 'clinic',
  },
  {
    id: 'fluency',
    minutes: 3,
    title: '٣. نشاط طلاقة وقراءة مسموعة',
    desc: 'اقرأ جمل الدرس عبر الهرم التراكمي أو معلم القراءة الصوتي مع مراعاة الدقة قبل السرعة.',
    targetTab: 'coach',
  },
  {
    id: 'comprehension',
    minutes: 2,
    title: '٤. فهم المقروء السريع',
    desc: 'أجب عن أسئلة الفهم القرائي للدرس لربط القراءة بالمعنى.',
    targetTab: 'fluency',
  },
];

export const TalaqahDailyJourney: React.FC<TalaqahDailyJourneyProps> = ({
  state,
  onCompleteDailyStep,
  onOpenTab,
}) => {
  const tree = getTreeStageForStars(state.stars);
  const completedCount = state.dailyCompletedTasks.length;
  const pct = Math.round((completedCount / DAILY_STEPS.length) * 100);

  return (
    <div className="space-y-5" dir="rtl">
      {/* Progress Tree & Self-Referenced Comparison Banner */}
      <div className="bg-gradient-to-l from-emerald-900 via-teal-800 to-emerald-950 text-white rounded-3xl p-6 shadow-xl grid grid-cols-1 md:grid-cols-3 gap-5 items-center">
        <div className="md:col-span-2 space-y-2">
          <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950">
            رحلة التدريب اليومي • ١٠ دقائق يومياً
          </span>
          <h3 className="text-xl sm:text-2xl font-black font-alexandria">
            {tree.emoji} {tree.title}
          </h3>
          <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed">
            {tree.description} (يُقاس تقدم الطفل مقارنةً بمحاولاته السابقة فقط دون مقارنة بالآخرين).
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-black">
            <span className="px-3 py-1 rounded-xl bg-white/15 flex items-center gap-1.5">
              <Star className="w-4 h-4 text-amber-300 fill-amber-300" />
              <span>{state.stars} نجمة طلاقة</span>
            </span>
            <span className="px-3 py-1 rounded-xl bg-white/15 flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-orange-300" />
              <span>سلسلة الالتزام: {state.streakDays} يوم</span>
            </span>
            <span className="px-3 py-1 rounded-xl bg-white/15 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-emerald-300" />
              <span>إنجاز اليوم: {pct}٪</span>
            </span>
          </div>
        </div>

        <div className="bg-white/10 rounded-2xl p-4 border border-white/15 text-center space-y-2">
          <div className="text-5xl">{tree.emoji}</div>
          <p className="text-xs font-bold text-amber-200">
            المحطة القادمة للشجرة: {tree.nextMilestone} نجمة
          </p>
          <div className="h-2.5 bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-400 rounded-full transition-all"
              style={{
                width: `${Math.min(100, Math.round((state.stars / Math.max(1, tree.nextMilestone)) * 100))}%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* 4 Daily Steps */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {DAILY_STEPS.map((st) => {
          const done = state.dailyCompletedTasks.includes(st.id);
          return (
            <div
              key={st.id}
              className={`rounded-3xl p-5 border transition-all flex flex-col justify-between gap-3 ${
                done
                  ? 'bg-emerald-50 border-emerald-300'
                  : 'bg-white border-slate-200 shadow-xs'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-amber-300 text-[10px] font-black">
                    {st.minutes} دقائق
                  </span>
                  {done && <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
                </div>
                <h4 className="text-sm font-black text-slate-900">{st.title}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">{st.desc}</p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenTab(st.targetTab)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  فتح التدريب
                </button>
                {!done && (
                  <button
                    type="button"
                    onClick={() => onCompleteDailyStep(st.id)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black cursor-pointer"
                  >
                    تسجيل الإنجاز (+٥ نجوم) ✓
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Earned Badges */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3">
        <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
          <Award className="w-4 h-4 text-amber-500" />
          <span>أوسمة التقدم الذاتي ({state.badges.length})</span>
        </h4>
        {state.badges.length === 0 ? (
          <p className="text-xs text-slate-500">
            أكمل أول مهمة يومية أو حقق دقة ٨٥٪ في القراءة لحصد أول وسام!
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {state.badges.map((b) => (
              <span
                key={b}
                className="px-3 py-1.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs font-black flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>{b}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
