import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  GraduationCap,
  LogIn,
  LogOut,
  Shield,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuthPlatform } from '../../context/AuthPlatformContext';
import { AgeGroup, CefrLevel, EducationalTrack, PlatformRole } from '../../types/platform';

interface AccountRoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenParentDashboard: () => void;
  onOpenAdminDashboard: () => void;
  onOpenPricing: () => void;
}

export const AccountRoleModal: React.FC<AccountRoleModalProps> = ({
  isOpen,
  onClose,
  onOpenParentDashboard,
  onOpenAdminDashboard,
  onOpenPricing,
}) => {
  const {
    firebaseUser,
    isAdmin,
    profile,
    entitlement,
    authError,
    signInWithGoogle,
    signOutUser,
    updateRoleAndProfile,
  } = useAuthPlatform();

  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<Exclude<PlatformRole, 'admin'>>('learner');
  const [preferredTrack, setPreferredTrack] = useState<EducationalTrack>('saudi');
  const [cefrLevel, setCefrLevel] = useState<CefrLevel>('A0');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('early');
  const [parentalConsentGranted, setParentalConsentGranted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || firebaseUser?.displayName || '');
      if (profile.role !== 'admin') setRole(profile.role);
      setPreferredTrack(profile.preferredTrack);
      setCefrLevel(profile.cefrLevel);
      setAgeGroup(profile.ageGroup);
      setParentalConsentGranted(profile.parentalConsentGranted);
    } else if (firebaseUser) {
      setDisplayName(firebaseUser.displayName || '');
    }
  }, [profile, firebaseUser]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice('');
    try {
      await updateRoleAndProfile({
        displayName,
        role,
        preferredTrack,
        cefrLevel,
        ageGroup,
        parentalConsentGranted,
      });
      setSavedNotice('تم حفظ إعدادات الحساب والمسار في السحابة بنجاح.');
    } catch {
      // handled in context
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      onClick={onClose}
      dir="rtl"
    >
      <div
        className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-emerald-200 overflow-hidden max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-emerald-800 via-teal-700 to-slate-900 p-5 text-white flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-amber-300">Arabicksa • ArabiaEasy Prof SAID</span>
            <h3 className="text-xl font-black font-alexandria">حساب المتعلم وولي الأمر والمعلم</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-right">
          {authError && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
              {authError}
            </div>
          )}

          {!firebaseUser ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                <h4 className="font-black text-emerald-950 text-sm flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>حفظ آمن لتقدم الطفل ونتائج الإملاء والمهارات</span>
                </h4>
                <p className="text-xs text-emerald-900/80 leading-relaxed">
                  سجّل الدخول بحساب Google لتفعيل لوحة تحكم ولي الأمر، حفظ الكلمات الصعبة والمتقنة عبر أجهزتك، والحصول على تجربة مجانية لمدة ٧ أيام بدون أي بطاقة بنكية.
                </p>
              </div>

              <button
                id="account-google-signin-btn"
                type="button"
                onClick={() => signInWithGoogle()}
                className="w-full py-3.5 px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-sm shadow-lg flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <LogIn className="w-5 h-5" />
                <span>تسجيل الدخول باستخدام Google</span>
              </button>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>خصوصية الأطفال: لا يتم الاحتفاظ بتسجيلات الصوت الميكروفونية للأطفال افتراضياً نهائياً.</span>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              {/* Signed-in header */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-slate-900 text-sm">{firebaseUser.email}</span>
                    {isAdmin && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                        مدير المنصة
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    الخطة الحالية:{' '}
                    <strong className="text-emerald-700">
                      {entitlement.isTrialActive
                        ? `تجربة مجانية (${entitlement.trialDaysRemaining} أيام متبقية)`
                        : entitlement.plan === 'premium_yearly'
                        ? 'السنوية المميزة'
                        : entitlement.plan === 'premium_monthly'
                        ? 'الشهرية المميزة'
                        : 'المجانية'}
                    </strong>{' '}
                    • رصيد الذكاء الاصطناعي اليوم: {entitlement.dailyAiRemaining} / {entitlement.dailyAiLimit}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => signOutUser()}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>خروج</span>
                </button>
              </div>

              {/* Display Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم المتعلم أو الحساب</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900"
                  required
                />
              </div>

              {/* Role Selector */}
              {!isAdmin && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">الدور في المنصة</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'learner' as const, label: 'المتعلم', icon: GraduationCap },
                      { id: 'parent' as const, label: 'ولي الأمر', icon: Users },
                      { id: 'teacher' as const, label: 'المعلم', icon: UserCheck },
                    ].map((r) => {
                      const Icon = r.icon;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setRole(r.id)}
                          className={`p-2.5 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                            role === r.id
                              ? 'bg-emerald-700 text-white border-emerald-800'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span>{r.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Track & Level */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المسار التعليمي</label>
                  <select
                    value={preferredTrack}
                    onChange={(e) => setPreferredTrack(e.target.value as EducationalTrack)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                  >
                    <option value="saudi">المناهج السعودية</option>
                    <option value="non_native">الناطقون بغيرها (A0-A2)</option>
                    <option value="teacher">فضاء المعلم</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المستوى (CEFR)</label>
                  <select
                    value={cefrLevel}
                    onChange={(e) => setCefrLevel(e.target.value as CefrLevel)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                  >
                    <option value="A0">A0 - تمهيدي</option>
                    <option value="A1">A1 - مبتدئ</option>
                    <option value="A2">A2 - ما قبل المتوسط</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الفئة العمرية</label>
                  <select
                    value={ageGroup}
                    onChange={(e) => setAgeGroup(e.target.value as AgeGroup)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                  >
                    <option value="kg">الروضة (٤-٦ سنوات)</option>
                    <option value="early">الصفوف الأولية (٦-٩)</option>
                    <option value="upper">الصفوف العليا (٩-١٢)</option>
                    <option value="intermediate">المتوسط (١٢-١٥)</option>
                    <option value="adult">كبار / ناطقون بغيرها</option>
                  </select>
                </div>
              </div>

              {/* Parental Consent */}
              <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-50 border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={parentalConsentGranted}
                  onChange={(e) => setParentalConsentGranted(e.target.checked)}
                  className="mt-0.5 rounded accent-emerald-700"
                />
                <span className="text-xs text-amber-950 leading-relaxed">
                  <strong>موافقة ولي الأمر وحماية الطفل:</strong> أوافق على حفظ نتائج القراءة والإملاء والكلمات الصعبة لتطوير تعلم الطفل (مع عدم الاحتفاظ بأي تسجيلات صوتية للميكروفون افتراضياً، وبإمكاني حذف كافة البيانات في أي وقت).
                </span>
              </label>

              {savedNotice && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>{savedNotice}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs cursor-pointer"
                >
                  {saving ? 'جارٍ الحفظ...' : 'حفظ إعدادات الحساب'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenParentDashboard();
                  }}
                  className="py-2.5 px-3.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 font-bold text-xs cursor-pointer"
                >
                  لوحة ولي الأمر
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPricing();
                  }}
                  className="py-2.5 px-3.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>الاشتراكات</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdminDashboard();
                    }}
                    className="py-2.5 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 font-black text-xs cursor-pointer"
                  >
                    لوحة الإدارة
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
