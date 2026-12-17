import React, { useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookCheck,
  Clock,
  LogIn,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuthPlatform } from '../../context/AuthPlatformContext';
import { TabType } from '../Header';

interface ParentDashboardProps {
  onNavigateTab: (tab: TabType) => void;
}

const ARABIC_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export const ParentDashboard: React.FC<ParentDashboardProps> = ({ onNavigateTab }) => {
  const {
    firebaseUser,
    profile,
    progress,
    activityLogs,
    entitlement,
    openAuthModal,
    openPricingModal,
    updateRoleAndProfile,
    deleteChildData,
  } = useAuthPlatform();

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState('');

  if (!firebaseUser) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-right" dir="rtl">
        <div className="bg-white rounded-3xl p-8 border border-emerald-200 shadow-lg text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
            <BarChart3 className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-black text-slate-900 font-alexandria">لوحة تحكم ولي الأمر</h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            تعرّف على مدة التعلم اليومية، الحروف والكلمات المتقنة، صعوبات القراءة، نتائج الإملاء، والتطور الأسبوعي الحقيقي لطفلك. سجّل الدخول لعرض البيانات المحفوظة بأمان.
          </p>
          <button
            type="button"
            onClick={openAuthModal}
            className="px-6 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>تسجيل الدخول بحساب Google</span>
          </button>
        </div>
      </div>
    );
  }

  const maxWeekly = Math.max(10, ...(progress.weeklyMinutes || [0]));

  const handleToggleConsent = async () => {
    if (!profile) return;
    await updateRoleAndProfile({
      parentalConsentGranted: !profile.parentalConsentGranted,
    });
    setNotice(
      !profile.parentalConsentGranted
        ? 'تم تفعيل موافقة ولي الأمر لحفظ نتائج المتعلم.'
        : 'تم سحب الموافقة وإيقاف الاحتفاظ الإضافي بالنتائج.'
    );
  };

  const handleDeleteAll = async () => {
    setDeleting(true);
    try {
      await deleteChildData();
      setConfirmDelete(false);
      setNotice('تم حذف جميع بيانات وسجلات تقدم الطفل نهائياً.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 text-right" dir="rtl">
      {/* Header */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-800 to-slate-900 rounded-3xl p-6 text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
        <div>
          <span className="text-xs font-bold text-amber-300">متابعة ولي الأمر • بيانات حقيقية مسجلة</span>
          <h2 className="text-2xl font-black font-alexandria mt-1">
            تقرير المتعلم: {profile?.displayName || firebaseUser.displayName || 'المتعلم'}
          </h2>
          <p className="text-xs text-emerald-100/80 mt-1">
            الخصوصية مفعّلة: لا يتم حفظ تسجيلات صوت الأطفال افتراضياً • الاشتراك:{' '}
            {entitlement.isTrialActive
              ? `تجربة مجانية (${entitlement.trialDaysRemaining} أيام)`
              : entitlement.isPremiumActive
              ? 'مميز نشط'
              : 'مجاني'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('talaqah')}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer"
          >
            فتح برنامج «طلاقة» وتقريره القابل للطباعة
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('ai')}
            className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer"
          >
            فتح المعلم الذكي
          </button>
          <button
            type="button"
            onClick={openPricingModal}
            className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs cursor-pointer"
          >
            إدارة الاشتراك
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {notice}
        </div>
      )}

      {/* Top Real Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>مدة التعلم اليومية</span>
            <Clock className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">{progress.dailyStudyMinutes} دقيقة</p>
          <p className="text-[11px] text-slate-500 mt-1">إجمالي الجلسات: {progress.totalSessions}</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>الحروف والكلمات المتقنة</span>
            <BookCheck className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">
            {progress.masteredLetters.length} حرف • {progress.masteredWords.length} كلمة
          </p>
          <p className="text-[11px] text-slate-500 mt-1">من واقع التدريبات المكتملة</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>نتائج الإملاء التفاعلي</span>
            <Award className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">
            {progress.dictationScores.length > 0 ? `${progress.dictationAverage}%` : 'لا توجد بعد'}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            عدد اختبارات الإملاء: {progress.dictationScores.length}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>كلمات تحتاج مراجعة</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-black text-rose-700 mt-2">{progress.difficultWords.length}</p>
          <p className="text-[11px] text-slate-500 mt-1">مرتبطة ببطاقة المراجعة الذكية</p>
        </div>
      </div>

      {/* Weekly Progress + Difficulties */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
          <h3 className="font-black text-slate-900 text-base">التطور الأسبوعي (دقائق التعلم)</h3>
          <div className="grid grid-cols-7 gap-2 items-end h-40 pt-4">
            {ARABIC_DAYS.map((day, idx) => {
              const mins = progress.weeklyMinutes?.[idx] || 0;
              const heightPct = Math.round((mins / maxWeekly) * 100);
              return (
                <div key={day} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[10px] font-bold text-slate-600">{mins}د</span>
                  <div className="w-full bg-slate-100 rounded-t-xl h-24 flex items-end overflow-hidden">
                    <div
                      className="w-full bg-gradient-to-t from-emerald-700 to-teal-500 rounded-t-xl transition-all"
                      style={{ height: `${Math.max(4, heightPct)}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-bold text-slate-700">{day}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
          <h3 className="font-black text-slate-900 text-base">صعوبات القراءة والمهارات التي تحتاج دعماً</h3>

          <div>
            <p className="text-xs font-bold text-slate-500 mb-1.5">صعوبات القراءة المرصودة:</p>
            {progress.readingDifficulties.length === 0 ? (
              <p className="text-xs text-slate-400">لم تُرصد صعوبات قرائية حتى الآن. شجّع الطفل على تجربة القراءة الجهرية.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {progress.readingDifficulties.map((d) => (
                  <span key={d} className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs font-bold">
                    {d}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="text-xs font-bold text-slate-500 mb-1.5">المهارات التي تحتاج إلى دعم:</p>
            {progress.skillsNeedingSupport.length === 0 ? (
              <p className="text-xs text-slate-400">ستظهر هنا المهارات التي تقل دقتها عن ٨٠٪ تلقائياً.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {progress.skillsNeedingSupport.map((s) => (
                  <span key={s} className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-xs font-bold">
                    {s}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="text-xs font-bold text-slate-500 mb-1.5">الأنشطة الموصى بها:</p>
            <ul className="space-y-1.5">
              {progress.recommendedActivities.map((act, i) => (
                <li key={i} className="text-xs text-slate-700 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{act}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Difficult & Mastered Words + Recent Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-3">
          <h3 className="font-black text-slate-900 text-base">الحروف والكلمات المتقنة مقابل الكلمات الصعبة</h3>
          <div>
            <p className="text-xs font-bold text-emerald-700 mb-1">الكلمات المتقنة ({progress.masteredWords.length}):</p>
            <div className="flex flex-wrap gap-1.5">
              {progress.masteredWords.slice(0, 20).map((w) => (
                <span key={w} className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 text-sm font-amiri font-bold">
                  {w}
                </span>
              ))}
              {progress.masteredWords.length === 0 && (
                <span className="text-xs text-slate-400">تُضاف تلقائياً عند إتمام التدريبات بدقة عالية.</span>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <p className="text-xs font-bold text-rose-700 mb-1">كلمات للمراجعة ({progress.difficultWords.length}):</p>
            <div className="flex flex-wrap gap-1.5">
              {progress.difficultWords.slice(0, 20).map((w) => (
                <span key={w} className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-900 border border-rose-200 text-sm font-amiri font-bold">
                  {w}
                </span>
              ))}
              {progress.difficultWords.length === 0 && (
                <span className="text-xs text-slate-400">لا توجد كلمات متعثرة حالياً.</span>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-3">
          <h3 className="font-black text-slate-900 text-base">أحدث الجلسات المسجلة ({activityLogs.length})</h3>
          {activityLogs.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">لم يتم تسجيل أنشطة بعد لهذا الحساب.</p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {activityLogs.slice(0, 10).map((log) => (
                <div
                  key={log.id}
                  className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">{log.titleAr}</p>
                    <p className="text-[10px] text-slate-500">
                      المدة: {log.durationMinutes} د • {log.usedGeminiApi ? 'معلم ذكي Gemini' : 'تدريب محلي بدون تكلفة'}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-black">
                    {log.scorePercent}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Parental Consent & Data Deletion */}
      <div className="bg-white rounded-3xl p-6 border border-rose-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="font-black text-slate-900 text-sm flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-rose-600" />
            <span>موافقة ولي الأمر والتحكم الكامل في بيانات الطفل</span>
          </h3>
          <p className="text-xs text-slate-600">
            حالة الموافقة الحالية:{' '}
            <strong>{profile?.parentalConsentGranted ? 'مفعّلة' : 'غير مفعّلة بعد'}</strong> • يمكنك تفعيلها/سحبها أو حذف كامل بيانات التعلم بضغطة واحدة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleConsent}
            className="px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold cursor-pointer"
          >
            {profile?.parentalConsentGranted ? 'سحب الموافقة' : 'تأكيد موافقة ولي الأمر'}
          </button>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>حذف بيانات الطفل</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteAll}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
              >
                {deleting ? 'جارٍ الحذف...' : 'تأكيد الحذف النهائي'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
