import React from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Printer,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useAuthPlatform } from '../../context/AuthPlatformContext';
import { SaudiCurriculumLessonContext } from '../../utils/saudiCurriculumEngine';
import { TalaqahStudentState } from '../../utils/talaqahEngine';

interface TalaqahReportPanelProps {
  ctx: SaudiCurriculumLessonContext;
  state: TalaqahStudentState;
}

const ARABIC_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export const TalaqahReportPanel: React.FC<TalaqahReportPanelProps> = ({ ctx, state }) => {
  const { progress, profile } = useAuthPlatform();

  const attempts = state.attemptsHistory;
  const latestAccuracy =
    attempts.length > 0 ? attempts[0].accuracyPercent : null;
  const latestWcpm =
    attempts.length > 0 ? attempts[0].wcpm : null;

  const firstAttempt = attempts.length > 1 ? attempts[attempts.length - 1] : null;
  const accuracyDelta =
    firstAttempt && latestAccuracy !== null
      ? latestAccuracy - firstAttempt.accuracyPercent
      : null;

  const difficultWordsCombined = Array.from(
    new Set([
      ...state.spacedCards.map((c) => c.word),
      ...(progress.difficultWords || []),
    ])
  );

  const masteredSkillsCombined = Array.from(
    new Set([
      ...state.clinicMasteredSkills,
      ...(state.diagnosticResult?.axes.filter((a) => a.mastered).map((a) => a.titleAr) || []),
    ])
  );

  const supportSkillsCombined = Array.from(
    new Set([
      ...state.clinicSkillsNeedingSupport,
      ...(progress.skillsNeedingSupport || []),
    ])
  );

  const comprehensionAxis = state.diagnosticResult?.axes.find(
    (a) => a.axisId === 'comprehension'
  );
  const compAttempts = attempts.filter((a) => typeof a.comprehensionPercent === 'number');
  const comprehensionAvg =
    compAttempts.length > 0
      ? Math.round(
          compAttempts.reduce((acc, a) => acc + (a.comprehensionPercent || 0), 0) /
            compAttempts.length
        )
      : comprehensionAxis
      ? comprehensionAxis.scorePercent
      : null;

  const maxWeekly = Math.max(10, ...(progress.weeklyMinutes || [0]));
  const learnerName = profile?.displayName || state.studentName || 'بطل طلاقة';

  return (
    <div className="space-y-5" dir="rtl">
      {/* Report Top Bar with Printable Action */}
      <div className="bg-gradient-to-l from-slate-900 via-emerald-950 to-slate-900 text-white rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
        <div>
          <span className="text-[11px] font-black text-amber-300">
            تقرير ولي الأمر والمعلم • برنامج «طلاقة» — ArabiaEasy Prof SAID
          </span>
          <h3 className="text-xl sm:text-2xl font-black font-alexandria mt-1">
            التقرير التشخيصي والأدائي للمتعلم: {learnerName}
          </h3>
          <p className="text-xs text-emerald-100 mt-1">
            الصف الحالي: {ctx.gradeName} • الوحدة: {ctx.unitTitle} • الدرس: {ctx.lessonTitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="no-print px-5 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-2 cursor-pointer shrink-0 shadow-md"
        >
          <Printer className="w-4 h-4" />
          <span>طباعة التقرير (PDF / A4)</span>
        </button>
      </div>

      {/* 1. Level, 2. Accuracy Evolution, 3. WCPM, 7. Comprehension, 8. Duration */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500">١. المستوى الحالي</span>
          <p className="text-sm font-black text-emerald-900 mt-1.5 leading-snug">
            {state.diagnosticResult?.startingLevelTitleAr || 'بانتظار الاختبار التشخيصي'}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>٢. تطور دقة القراءة</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-1">
            {latestAccuracy !== null ? `${latestAccuracy}٪` : 'لا يوجد قياس بعد'}
          </p>
          {accuracyDelta !== null && (
            <span className="text-[10px] font-bold text-emerald-700">
              مقارنة بأول محاولة للطالب: {accuracyDelta >= 0 ? `+${accuracyDelta}` : accuracyDelta}٪
            </span>
          )}
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500">٣. الكلمات الصحيحة/دقيقة</span>
          <p className="text-2xl font-black text-slate-900 mt-1">
            {latestWcpm !== null ? `${latestWcpm} WCPM` : 'غير مقاس بعد'}
          </p>
          <span className="text-[10px] text-slate-500">قاعدة الدقة ≥ ٨٥٪ أولاً</span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>٧. الفهم القرائي</span>
            <BookOpen className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-2xl font-black text-sky-800 mt-1">
            {comprehensionAvg !== null ? `${comprehensionAvg}٪` : 'غير مقاس بعد'}
          </p>
          <span className="text-[10px] text-slate-500">من واقع الإجابات المسجلة</span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>٨. مدة التدريب</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-1">
            {progress.dailyStudyMinutes} دقيقة اليوم
          </p>
          <span className="text-[10px] text-slate-500">
            سلسلة: {state.streakDays} يوم • محاولات: {attempts.length}
          </span>
        </div>
      </div>

      {/* 4. Difficult Words, 5. Mastered Skills, 6. Skills Needing Support */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-3xl p-5 border border-rose-200 shadow-xs space-y-2.5">
          <h4 className="text-sm font-black text-rose-900 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-rose-600" />
            <span>٤. الكلمات الصعبة للمراجعة ({difficultWordsCombined.length})</span>
          </h4>
          {difficultWordsCombined.length === 0 ? (
            <p className="text-xs text-slate-500">لم تُسجل كلمات متعثرة حالياً.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {difficultWordsCombined.slice(0, 18).map((w) => (
                <span
                  key={w}
                  className="px-2.5 py-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 font-amiri text-base font-bold"
                >
                  {w}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-3xl p-5 border border-emerald-200 shadow-xs space-y-2.5">
          <h4 className="text-sm font-black text-emerald-900 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>٥. المهارات المتقنة ({masteredSkillsCombined.length})</span>
          </h4>
          {masteredSkillsCombined.length === 0 ? (
            <p className="text-xs text-slate-500">تُضاف تلقائياً مع إكمال التشخيص وعيادة القراءة.</p>
          ) : (
            <ul className="space-y-1 text-xs font-bold text-emerald-950">
              {masteredSkillsCombined.map((s) => (
                <li key={s}>• {s}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white rounded-3xl p-5 border border-amber-200 shadow-xs space-y-2.5">
          <h4 className="text-sm font-black text-amber-950 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-amber-600" />
            <span>٦. المهارات التي تحتاج لدعم ({supportSkillsCombined.length})</span>
          </h4>
          {supportSkillsCombined.length === 0 ? (
            <p className="text-xs text-slate-500">لا توجد تعثرات مسجلة تستدعي التدخل حالياً.</p>
          ) : (
            <ul className="space-y-1 text-xs font-bold text-amber-950">
              {supportSkillsCombined.map((s) => (
                <li key={s}>• {s}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* 9. Weekly Report & Comparable Self-Referenced Attempts Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3">
          <h4 className="text-sm font-black text-slate-900">٩. التقرير الأسبوعي (دقائق التدريب الحقيقية)</h4>
          <div className="grid grid-cols-7 gap-2 items-end h-36 pt-3">
            {ARABIC_DAYS.map((day, idx) => {
              const mins = progress.weeklyMinutes?.[idx] || 0;
              const pct = Math.round((mins / maxWeekly) * 100);
              return (
                <div key={day} className="flex flex-col items-center gap-1 h-full justify-end">
                  <span className="text-[10px] font-bold text-slate-600">{mins}د</span>
                  <div className="w-full bg-slate-100 rounded-t-xl h-20 flex items-end overflow-hidden">
                    <div
                      className="w-full bg-emerald-700 rounded-t-xl"
                      style={{ height: `${Math.max(5, pct)}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-bold text-slate-700">{day}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3">
          <h4 className="text-sm font-black text-slate-900">
            سجل محاولات الطالب القرائية (مقارنة ذاتية بمستواه السابق فقط)
          </h4>
          {attempts.length === 0 ? (
            <p className="text-xs text-slate-500">
              لم تُسجل محاولات قراءة صوتية بعد. شجّع الطفل على قراءة جملة واحدة في المعلم الصوتي.
            </p>
          ) : (
            <div className="space-y-2 max-h-44 overflow-y-auto">
              {attempts.slice(0, 8).map((att) => (
                <div
                  key={att.id}
                  className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-black text-slate-900">{att.lessonTitle}</p>
                    <p className="text-[10px] text-slate-500">
                      {new Date(att.dateIso).toLocaleDateString('ar-SA')} •{' '}
                      {att.verifiedBy === 'parent_teacher_manual' ? 'تحقق يدوي ✓' : 'تقدير آلي مبدئي'}
                    </p>
                  </div>
                  <div className="text-left font-black text-emerald-800">
                    <span>دقة {att.accuracyPercent}٪</span>
                    <span className="block text-[10px] text-slate-600">{att.wcpm} WCPM</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 10. Individualized Support Plan */}
      <div className="bg-gradient-to-l from-emerald-50 to-teal-50 rounded-3xl p-6 border border-emerald-200 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-emerald-700" />
          <h4 className="text-base font-black text-emerald-950">
            ١٠. خطة الدعم الفردية العملية (مبنية على بيانات المتعلم الحالية)
          </h4>
        </div>
        <ul className="space-y-2 text-xs sm:text-sm text-emerald-950 font-medium">
          <li className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>
              <strong>نقطة البداية:</strong>{' '}
              {state.diagnosticResult?.startingLevelTitleAr ||
                `تثبيت حروف الدرس المستهدفة (${ctx.targetLetters.join('، ') || 'حروف الوحدة'}) في شارع الأصوات.`}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>
              <strong>التركيز العلاجي اليومي (٣ دقائق):</strong>{' '}
              {supportSkillsCombined.length > 0
                ? `تكثيف تمارين عيادة القراءة لـ: ${supportSkillsCombined.slice(0, 3).join('، ')}.`
                : 'مراجعة قطار المقاطع وهرم القراءة التراكمي لدرس اليوم.'}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>
              <strong>مراجعة الكلمات المتباعدة:</strong>{' '}
              {difficultWordsCombined.length > 0
                ? `تكرار الكلمات التالية لمدة دقيقتين يومياً: ${difficultWordsCombined.slice(0, 6).join('، ')}.`
                : 'الانتقال للتخفيف التدريجي للتشكيل عند استقرار الدقة فوق ٨٥٪.'}
            </span>
          </li>
        </ul>
      </div>
    </div>
  );
};
