import React, { useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Crown,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuthPlatform } from '../../context/AuthPlatformContext';

interface SubscriptionPlansModalProps {
  isOpen: boolean;
  onClose: () => void;
  inlinePage?: boolean;
}

export const SubscriptionPlansModal: React.FC<SubscriptionPlansModalProps> = ({
  isOpen,
  onClose,
  inlinePage = false,
}) => {
  const {
    firebaseUser,
    entitlement,
    platformSettings,
    openAuthModal,
    startFreeTrial,
    verifySubscription,
    requestCheckoutIntent,
  } = useAuthPlatform();

  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [gatewayInfo, setGatewayInfo] = useState<{
    intentId?: string;
    supportedGateways?: string[];
    messageAr: string;
  } | null>(null);

  if (!isOpen) return null;

  const handleStartTrial = async () => {
    if (!firebaseUser) {
      onClose();
      openAuthModal();
      return;
    }
    setBusy(true);
    setStatusMessage('');
    try {
      const res = await startFreeTrial();
      setStatusMessage(res.messageAr);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyServer = async () => {
    if (!firebaseUser) {
      onClose();
      openAuthModal();
      return;
    }
    setBusy(true);
    try {
      const ent = await verifySubscription();
      setStatusMessage(
        `تم التحقق على الخادم (${new Date(ent.verifiedAt).toLocaleTimeString('ar-SA')}): الحالة = ${
          ent.isTrialActive
            ? `تجربة مجانية (${ent.trialDaysRemaining} أيام متبقية)`
            : ent.isPremiumActive
            ? 'اشتراك مميز نشط'
            : 'الخطة المجانية'
        }`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCheckout = async (plan: 'premium_monthly' | 'premium_yearly') => {
    if (!firebaseUser) {
      onClose();
      openAuthModal();
      return;
    }
    setBusy(true);
    setGatewayInfo(null);
    try {
      const res = await requestCheckoutIntent(plan);
      setGatewayInfo(res);
    } finally {
      setBusy(false);
    }
  };

  const cardContent = (
    <div
      className={
        inlinePage
          ? 'max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6'
          : 'relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-emerald-200 overflow-hidden max-h-[92vh] overflow-y-auto'
      }
      onClick={(e) => {
        if (!inlinePage) e.stopPropagation();
      }}
      dir="rtl"
    >
      <div
        className={
          inlinePage
            ? 'bg-white rounded-3xl shadow-xl border border-emerald-200 overflow-hidden'
            : ''
        }
      >
        <div className="bg-gradient-to-r from-emerald-900 via-teal-800 to-slate-900 p-6 text-white flex items-center justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black mb-1.5">
              <Crown className="w-3.5 h-3.5" />
              <span>خطط Arabicksa • ArabiaEasy Prof SAID</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-black font-alexandria">
              خطط الاشتراك بالريال السعودي (تجربة مجانية {platformSettings.trialDays} أيام)
            </h3>
            <p className="text-xs text-emerald-100/85 mt-1">
              يتم التحقق من الاشتراك على الخادم بالكامل دون خصم تلقائي غير مصرح به.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            title={inlinePage ? 'العودة للوحدات' : 'إغلاق'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-right">
          {/* Trial + Server Verify Strip */}
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs sm:text-sm font-black text-emerald-950 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>
                  تجربة مجانية لمدة {platformSettings.trialDays} أيام — بدون بطاقة وبدون تجديد تلقائي
                </span>
              </p>
              <p className="text-[11px] text-emerald-800">
                الرصيد اليومي للمعلم الذكي:{' '}
                <strong>
                  {entitlement.dailyAiRemaining} / {entitlement.dailyAiLimit}
                </strong>{' '}
                (الأنشطة المحلية متاحة بلا حدود)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!entitlement.hasUsedTrial && !entitlement.isTrialActive && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStartTrial}
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black cursor-pointer"
                >
                  تفعيل التجربة المجانية ٧ أيام
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleVerifyServer}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>تحقق من الحالة على الخادم</span>
              </button>
            </div>
          </div>

          {statusMessage && (
            <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-bold">
              {statusMessage}
            </div>
          )}

          {/* 3 Plans Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Free Plan */}
            <div className="p-5 rounded-2xl border-2 border-slate-200 bg-slate-50/70 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-black text-slate-900 text-base">Free — المجانية</h4>
                  <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 text-[10px] font-black">
                    دائمة
                  </span>
                </div>
                <div className="text-3xl font-black text-slate-900">
                  0 <span className="text-sm font-bold text-slate-500">ر.س</span>
                </div>
                <ul className="space-y-2 text-xs text-slate-700">
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>تصفح جميع المناهج السعودية والأنشطة الأساسية</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>الاختبار التشخيصي الأولي (٩ محاور) وأول ٤ محطات في برنامج «طلاقة»</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{platformSettings.freeDailyAiLimit} جلسة يومية للمعلم الذكي Gemini</span>
                  </li>
                </ul>
              </div>
              <div className="py-2 text-center rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-600">
                {entitlement.plan === 'free' && !entitlement.isTrialActive ? 'خطتك الحالية' : 'مشمولة للجميع'}
              </div>
            </div>

            {/* Premium Monthly */}
            <div className="p-5 rounded-2xl border-2 border-emerald-500 bg-white shadow-md flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-black text-emerald-950 text-base">Premium Monthly</h4>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-black">
                    شهري
                  </span>
                </div>
                <div className="text-3xl font-black text-emerald-700">
                  {platformSettings.monthlyPriceSar}{' '}
                  <span className="text-sm font-bold text-slate-600">ر.س / شهرياً</span>
                </div>
                <ul className="space-y-2 text-xs text-slate-700">
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>مسار «طلاقة» الشخصي بجميع تدريباته الـ ١٥ وعيادة القراءة الذكية</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{platformSettings.premiumDailyAiLimit} جلسة يومية للتحليل الصوتي والمعلم الذكي</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>تقارير المتابعة القابلة للطباعة وتجربة مجانية {platformSettings.trialDays} أيام</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleCheckout('premium_monthly')}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>طلب الاشتراك الشهري ({platformSettings.monthlyPriceSar} ر.س)</span>
              </button>
            </div>

            {/* Premium Yearly */}
            <div className="p-5 rounded-2xl border-2 border-amber-400 bg-gradient-to-b from-amber-50/60 to-white shadow-lg flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-black text-slate-900 text-base">Premium Yearly</h4>
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                    توفير أكبر ⭐
                  </span>
                </div>
                <div className="text-3xl font-black text-slate-900">
                  {platformSettings.yearlyPriceSar}{' '}
                  <span className="text-sm font-bold text-slate-600">ر.س / سنوياً</span>
                </div>
                <ul className="space-y-2 text-xs text-slate-700">
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>كامل برنامج «طلاقة» (١٥ نشاطاً + العيادة + التقارير) لمدة ١٢ شهراً</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>مسار الناطقين بغيرها A0–A2 مع الدعم الفرنسي والمعلم الذكي</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>تجربة مجانية {platformSettings.trialDays} أيام قبل أي التزام</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleCheckout('premium_yearly')}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>طلب الاشتراك السنوي ({platformSettings.yearlyPriceSar} ر.س)</span>
              </button>
            </div>
          </div>

          {/* Sandbox Payment Gateway Scaffold Notice */}
          {gatewayInfo && (
            <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-2 border border-amber-400/40">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-black">
                <Lock className="w-4 h-4" />
                <span>بنية بوابة الدفع المتكرر (SAR) — الوضع التجريبي الآمن</span>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">{gatewayInfo.messageAr}</p>
              {gatewayInfo.supportedGateways && (
                <p className="text-[11px] text-emerald-300">
                  البوابات المدعومة معمارياً: {gatewayInfo.supportedGateways.join(' • ')} (معرف الطلب:{' '}
                  <span className="font-mono">{gatewayInfo.intentId}</span>)
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (inlinePage) {
    return cardContent;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
      onClick={onClose}
      dir="rtl"
    >
      {cardContent}
    </div>
  );
};
