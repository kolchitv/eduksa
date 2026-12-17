import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  CheckCircle2,
  Share,
  Send,
  ExternalLink,
  Monitor,
  Smartphone,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface AppInstallAndTelegramModalProps {
  isOpen?: boolean;
  onClose?: () => void;
  telegramChannelUrl?: string;
  telegramChannelHandle?: string;
  autoOpenDelayMs?: number;
}

export const AppInstallAndTelegramModal: React.FC<AppInstallAndTelegramModalProps> = ({
  isOpen: externalIsOpen,
  onClose: externalOnClose,
  telegramChannelUrl = 'https://t.me/arabiaeasy',
  telegramChannelHandle = '@arabiaeasy',
  autoOpenDelayMs = 2500,
}) => {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const [installSuccess, setInstallSuccess] = useState(false);
  const [showManualGuide, setShowManualGuide] = useState(false);
  const { canPrompt, isInstalled, platform, promptInstall } = usePWAInstall();

  useEffect(() => {
    if (externalIsOpen !== undefined) return;
    try {
      const alreadyDismissed = sessionStorage.getItem('lughati_install_popup_dismissed');
      if (!alreadyDismissed) {
        const timer = setTimeout(() => {
          setInternalIsOpen(true);
        }, autoOpenDelayMs);
        return () => clearTimeout(timer);
      }
    } catch {
      // ignore storage errors
    }
  }, [externalIsOpen, autoOpenDelayMs]);

  const isOpen = externalIsOpen !== undefined ? externalIsOpen : internalIsOpen;

  const handleClose = () => {
    if (externalOnClose) {
      externalOnClose();
    } else {
      setInternalIsOpen(false);
    }
    try {
      sessionStorage.setItem('lughati_install_popup_dismissed', 'true');
    } catch {
      // ignore
    }
  };

  const handleInstallClick = async () => {
    if (canPrompt) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        setInstallSuccess(true);
        setTimeout(() => {
          handleClose();
        }, 1600);
        return;
      }
    }
    setShowManualGuide(true);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={handleClose}
      role="presentation"
    >
      <div
        className="relative w-full max-w-sm sm:max-w-md bg-white rounded-3xl shadow-2xl border-2 border-emerald-500/30 overflow-hidden animate-in zoom-in-95 duration-200 text-right p-5 sm:p-7 max-h-[92vh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-emerald-600 via-teal-500 to-sky-500"></div>

        <button
          id="close-install-modal-btn"
          onClick={handleClose}
          className="absolute top-4 left-4 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer z-10 shadow-xs"
          title="إغلاق النافذة"
          aria-label="إغلاق"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3.5 mb-4">
          <img
            src="/pwa-192x192.png"
            alt="شعار Arabicksa"
            className="w-13 h-13 rounded-2xl shadow-md shrink-0"
          />
          <div>
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                تطبيق الويب PWA
              </span>
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                يعمل بدون إنترنت
              </span>
            </div>
            <h3 className="text-lg font-extrabold text-slate-900 font-alexandria">
              تثبيت تطبيق Arabicksa
            </h3>
          </div>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed mb-4">
          ثبّت منصة <strong>Arabicksa (ArabiaEasy Prof SAID)</strong> كتطبيق مستقل على Android وiPhone وWindows وMac لتشغيل الدروس والأنشطة الأساسية حتى بدون اتصال بالإنترنت.
        </p>

        <div className="grid grid-cols-2 gap-2 mb-4 p-3 bg-slate-50 rounded-2xl border border-slate-100 text-[11px] font-bold text-slate-700">
          <div className="flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
            <span>Android و iPhone</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Monitor className="w-3.5 h-3.5 text-emerald-600" />
            <span>Windows و Mac</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-emerald-600">📶</span>
            <span>أنشطة أساسية أوفلاين</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-emerald-600">🔒</span>
            <span>تحديث تلقائي آمن</span>
          </div>
        </div>

        {isInstalled || installSuccess ? (
          <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200 text-emerald-900 flex items-center gap-2.5 text-xs font-bold mb-4">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>التطبيق مثبّت وجاهز على جهازك!</span>
          </div>
        ) : platform === 'ios' ? (
          <div className="p-3.5 bg-amber-50/80 rounded-2xl border border-amber-200 text-amber-950 text-xs font-medium space-y-1.5 mb-4">
            <p className="font-bold flex items-center gap-1.5 text-amber-900">
              <Share className="w-4 h-4 text-amber-700" />
              <span>طريقة التثبيت على iPhone / iPad (Safari):</span>
            </p>
            <p className="text-[11px] text-amber-900 leading-relaxed">
              ١. اضغط على أيقونة المشاركة <span className="font-bold bg-amber-200 px-1 rounded">⎋</span> في شريط Safari.<br />
              ٢. اختر <span className="font-bold bg-amber-200 px-1 rounded">«إضافة إلى الشاشة الرئيسية ➕»</span> ثم «إضافة».
            </p>
          </div>
        ) : (
          <div className="space-y-2 mb-4">
            <button
              id="modal-direct-install-btn"
              onClick={handleInstallClick}
              className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-600 active:scale-98 text-white font-extrabold text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{canPrompt ? 'تثبيت التطبيق الآن بضغطة واحدة 📥' : 'عرض خطوات التثبيت لجهازك 📥'}</span>
            </button>

            {showManualGuide && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 space-y-1 leading-relaxed">
                <p className="font-black text-slate-900">خطوات التثبيت المباشر:</p>
                <p>• <strong>Android (Chrome):</strong> القائمة (⋮) ← «تثبيت التطبيق».</p>
                <p>• <strong>Windows / Mac (Chrome أو Edge):</strong> أيقونة التثبيت في شريط العنوان أو القائمة ← «تثبيت Arabicksa».</p>
                <p>• <strong>Mac (Safari):</strong> ملف (File) ← «إضافة إلى Dock».</p>
              </div>
            )}
          </div>
        )}

        <div className="p-4 bg-gradient-to-r from-sky-50 via-blue-50 to-sky-50 rounded-2xl border-2 border-sky-200 mb-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-500 text-white flex items-center justify-center shadow-xs shrink-0">
                <Send className="w-4 h-4 -rotate-45" />
              </div>
              <div>
                <p className="text-xs font-black text-sky-950">قناة التلغرام الرسمية للمنهاج</p>
                <p className="text-[10px] text-sky-700 font-bold font-mono">{telegramChannelHandle}</p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-sky-200 text-sky-900 text-[10px] font-bold">
              تحديثات يومية
            </span>
          </div>

          <a
            id="modal-join-telegram-btn"
            href={telegramChannelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-black text-xs transition-all flex items-center justify-center gap-2 shadow-xs group"
          >
            <Send className="w-3.5 h-3.5 -rotate-45 group-hover:scale-110 transition-transform" />
            <span>الانضمام لقناة التلغرام الآن ✈️</span>
            <ExternalLink className="w-3 h-3 opacity-80" />
          </a>
        </div>

        <button
          id="modal-dismiss-btn"
          onClick={handleClose}
          className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-98 text-slate-700 font-bold text-xs transition-colors flex items-center justify-center cursor-pointer"
        >
          <span>إغلاق / لاحقاً</span>
        </button>
      </div>
    </div>
  );
};
