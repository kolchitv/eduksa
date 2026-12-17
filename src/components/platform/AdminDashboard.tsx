import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CreditCard,
  RefreshCw,
  Save,
  Shield,
  Sliders,
  Users,
  Volume2,
} from 'lucide-react';
import { useAuthPlatform } from '../../context/AuthPlatformContext';
import { useElevenLabs } from '../../context/ElevenLabsContext';
import { PlatformRole, PlatformSettings, SubscriptionPlan, SubscriptionStatus } from '../../types/platform';

interface AdminUserRow {
  uid: string;
  displayName: string;
  email: string;
  role: PlatformRole;
  preferredTrack: string;
  cefrLevel: string;
  parentalConsentGranted: boolean;
  subscription: {
    plan: SubscriptionPlan;
    status: SubscriptionStatus;
  };
  aiUsage: {
    dailyRequests: number;
    monthlyRequests: number;
    totalRequests: number;
  };
}

interface AdminOverviewData {
  settings: PlatformSettings;
  aiMetrics: {
    todayRequests: number;
    monthRequests: number;
    totalRequests: number;
    totalTokensEstimated: number;
    estimatedCostSar: number;
    localZeroCostCalls: number;
  };
  stats: {
    totalUsers: number;
    activeSubscribers: number;
    activeTrials: number;
    verifiedRevenueSar: number;
    elevenLabsConfigured: boolean;
    geminiConfigured: boolean;
  };
  users: AdminUserRow[];
}

export const AdminDashboard: React.FC = () => {
  const { isAdmin, getIdToken, refreshPlatformConfig, openAuthModal, firebaseUser } = useAuthPlatform();
  const { openStudio } = useElevenLabs();

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [draftSettings, setDraftSettings] = useState<PlatformSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const token = await getIdToken();
      if (!token) return;
      const res = await fetch('/api/platform/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.messageAr || 'تعذر تحميل لوحة الإدارة.');
        return;
      }
      setOverview(data);
      setDraftSettings(data.settings);
    } catch {
      setError('تعذر الاتصال بالخادم لتحميل بيانات الإدارة.');
    } finally {
      setLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    if (isAdmin) {
      fetchOverview();
    }
  }, [isAdmin, fetchOverview]);

  if (!firebaseUser || !isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center" dir="rtl">
        <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-lg space-y-4">
          <Shield className="w-12 h-12 text-rose-600 mx-auto" />
          <h2 className="text-xl font-black text-slate-900">لوحة إدارة المنصة</h2>
          <p className="text-xs text-slate-600">
            هذه اللوحة محمية ولا تفتح إلا لحساب مدير المنصة المعتمد.
          </p>
          {!firebaseUser && (
            <button
              type="button"
              onClick={openAuthModal}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white font-black text-xs cursor-pointer"
            >
              تسجيل الدخول بحساب المدير
            </button>
          )}
        </div>
      </div>
    );
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftSettings) return;
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const token = await getIdToken();
      const res = await fetch('/api/platform/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(draftSettings),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.messageAr || 'فشل حفظ الإعدادات.');
      } else {
        setDraftSettings(data.settings);
        setMessage('تم حفظ الأسعار، حدود الذكاء الاصطناعي، ومفاتيح تفعيل الميزات على الخادم.');
        await refreshPlatformConfig();
        await fetchOverview();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateUserRole = async (uid: string, role: PlatformRole) => {
    const token = await getIdToken();
    if (!token) return;
    await fetch(`/api/platform/admin/users/${encodeURIComponent(uid)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ role }),
    });
    await fetchOverview();
  };

  const handleUpdateUserPlan = async (
    uid: string,
    subscriptionStatus: SubscriptionStatus,
    subscriptionPlan: SubscriptionPlan
  ) => {
    const token = await getIdToken();
    if (!token) return;
    await fetch(`/api/platform/admin/users/${encodeURIComponent(uid)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ subscriptionStatus, subscriptionPlan }),
    });
    await fetchOverview();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 text-right" dir="rtl">
      <div className="bg-slate-900 text-white rounded-3xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-amber-400/30 shadow-xl">
        <div>
          <span className="text-xs font-bold text-amber-300">لوحة مدير منصة Arabicksa</span>
          <h2 className="text-2xl font-black font-alexandria mt-1">
            الإدارة المركزية، الاشتراكات، ومراقبة استهلاك Gemini AI
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            كافة الإحصائيات والإيرادات واستهلاك الـ API المعروضة هنا حقيقية من الخادم بدون أي بيانات وهمية.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              openStudio({
                text: 'أَهْلاً بِكُمْ فِي مَنَصَّةِ لُغَتِي',
                title: 'إدارة الصوت العربي ElevenLabs',
                lessonTag: 'admin-studio',
                initialTab: 'generate',
              })
            }
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>استوديو ElevenLabs</span>
          </button>
          <button
            type="button"
            onClick={fetchOverview}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {message}
        </div>
      )}

      {overview && (
        <>
          {/* Real KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>المستخدمون المسجلون</span>
                <Users className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-black text-slate-900 mt-2">{overview.stats.totalUsers}</p>
              <p className="text-[11px] text-slate-500 mt-1">
                تجربة نشطة: {overview.stats.activeTrials} • مشترك: {overview.stats.activeSubscribers}
              </p>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>الإيرادات المؤكدة</span>
                <CreditCard className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-2xl font-black text-slate-900 mt-2">
                {overview.stats.verifiedRevenueSar} ر.س
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                الدفع الحي معطل (بانتظار التحقق من التاجر)
              </p>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>استهلاك Gemini API</span>
                <Bot className="w-4 h-4 text-sky-600" />
              </div>
              <p className="text-2xl font-black text-slate-900 mt-2">
                {overview.aiMetrics.todayRequests} طلب اليوم
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                التكلفة التقديرية للشهر: {overview.aiMetrics.estimatedCostSar} ر.س
              </p>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>الأنشطة المحلية الموفّرة للتكلفة</span>
                <Activity className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="text-2xl font-black text-emerald-700 mt-2">
                {overview.aiMetrics.localZeroCostCalls}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">نُفذت محلياً بتكلفة 0 ر.س</p>
            </div>
          </div>

          {/* Pricing, AI Cost Controls & Feature Toggles */}
          {draftSettings && (
            <form
              onSubmit={handleSaveSettings}
              className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-black text-slate-900 text-base flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-emerald-700" />
                  <span>الأسعار، حصص Gemini AI، والمحتويات والميزات</span>
                </h3>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'جارٍ الحفظ...' : 'حفظ التغييرات'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">السعر الشهري (ر.س)</label>
                  <input
                    type="number"
                    min={0}
                    value={draftSettings.monthlyPriceSar}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, monthlyPriceSar: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">السعر السنوي (ر.س)</label>
                  <input
                    type="number"
                    min={0}
                    value={draftSettings.yearlyPriceSar}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, yearlyPriceSar: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">أيام التجربة المجانية</label>
                  <input
                    type="number"
                    min={0}
                    value={draftSettings.trialDays}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, trialDays: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">حصة المجاني يومياً</label>
                  <input
                    type="number"
                    min={0}
                    value={draftSettings.freeDailyAiLimit}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, freeDailyAiLimit: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">حصة المميز يومياً</label>
                  <input
                    type="number"
                    min={0}
                    value={draftSettings.premiumDailyAiLimit}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, premiumDailyAiLimit: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">سقف الميزانية الشهرية (ر.س)</label>
                  <input
                    type="number"
                    min={0}
                    value={draftSettings.monthlyBudgetCapSar}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, monthlyBudgetCapSar: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2">
                {[
                  { key: 'aiTutorEnabled' as const, label: 'تفعيل المعلم الذكي AI' },
                  { key: 'nonNativeTrackEnabled' as const, label: 'مسار الناطقين بغيرها' },
                  { key: 'teacherSpaceEnabled' as const, label: 'فضاء المعلم' },
                  { key: 'subscriptionsEnabled' as const, label: 'عرض الاشتراكات' },
                  { key: 'elevenLabsEnabled' as const, label: 'صوت ElevenLabs' },
                ].map((toggle) => (
                  <label
                    key={toggle.key}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold cursor-pointer"
                  >
                    <span>{toggle.label}</span>
                    <input
                      type="checkbox"
                      checked={draftSettings[toggle.key]}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, [toggle.key]: e.target.checked })
                      }
                      className="accent-emerald-700 w-4 h-4"
                    />
                  </label>
                ))}
              </div>
            </form>
          )}

          {/* Users & Subscriptions Management Table */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
            <h3 className="font-black text-slate-900 text-base">
              إدارة المستخدمين والأدوار والاشتراكات ({overview.users.length})
            </h3>
            {overview.users.length === 0 ? (
              <p className="text-xs text-slate-400">لا يوجد مستخدمون مسجلون على الخادم بعد.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                      <th className="p-3">المستخدم</th>
                      <th className="p-3">الدور</th>
                      <th className="p-3">المسار / المستوى</th>
                      <th className="p-3">الاشتراك</th>
                      <th className="p-3">استهلاك AI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview.users.map((u) => (
                      <tr key={u.uid} className="hover:bg-slate-50">
                        <td className="p-3">
                          <p className="font-bold text-slate-900">{u.displayName}</p>
                          <p className="text-[11px] text-slate-500 font-mono">{u.email}</p>
                        </td>
                        <td className="p-3">
                          <select
                            value={u.role}
                            onChange={(e) => handleUpdateUserRole(u.uid, e.target.value as PlatformRole)}
                            className="px-2 py-1 rounded-lg border border-slate-300 text-xs font-bold bg-white"
                          >
                            <option value="learner">متعلم</option>
                            <option value="parent">ولي أمر</option>
                            <option value="teacher">معلم</option>
                            <option value="admin">مدير</option>
                          </select>
                        </td>
                        <td className="p-3 font-bold text-slate-700">
                          {u.preferredTrack} • {u.cefrLevel}
                        </td>
                        <td className="p-3">
                          <select
                            value={`${u.subscription.status}:${u.subscription.plan}`}
                            onChange={(e) => {
                              const [st, pl] = e.target.value.split(':') as [
                                SubscriptionStatus,
                                SubscriptionPlan
                              ];
                              handleUpdateUserPlan(u.uid, st, pl);
                            }}
                            className="px-2 py-1 rounded-lg border border-slate-300 text-xs font-bold bg-white"
                          >
                            <option value="free:free">مجاني</option>
                            <option value="trialing:free">تجربة مجانية</option>
                            <option value="active:premium_monthly">شهري نشط</option>
                            <option value="active:premium_yearly">سنوي نشط</option>
                            <option value="expired:free">منتهي</option>
                          </select>
                        </td>
                        <td className="p-3 font-bold text-slate-700">
                          اليوم: {u.aiUsage.dailyRequests} • الإجمالي: {u.aiUsage.totalRequests}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
