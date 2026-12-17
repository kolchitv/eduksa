import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      dir="rtl"
      className="no-print bg-amber-500 text-slate-950 px-4 py-2 text-xs font-black flex items-center justify-center gap-2 shadow-sm"
      role="status"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>
        أنت تعمل الآن دون اتصال بالإنترنت — الدروس الأساسية، تحليل الكلمات، الإملاء، والاختبارات المحلية تعمل بشكل طبيعي.
      </span>
    </div>
  );
};
