import React from 'react';
import { AudioLines } from 'lucide-react';
import { useElevenLabs } from '../../context/ElevenLabsContext';

interface ElevenLabsTriggerButtonProps {
  text: string;
  title?: string;
  lessonTag?: string;
  autoPhonics?: boolean;
  compact?: boolean;
  className?: string;
}

export const ElevenLabsTriggerButton: React.FC<ElevenLabsTriggerButtonProps> = ({
  text,
  title,
  lessonTag = 'gemini-output',
  autoPhonics,
  compact = false,
  className = '',
}) => {
  const { openStudio } = useElevenLabs();
  const cleanText = text?.trim() || '';

  if (!cleanText) return null;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        openStudio({
          text: cleanText,
          title: title || cleanText.slice(0, 60),
          lessonTag,
          autoPhonics,
          initialTab: 'generate',
        });
      }}
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-emerald-700/20 bg-emerald-50 hover:bg-emerald-700 text-emerald-900 hover:text-white font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
        compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
      } ${className}`}
      title="مراجعة التشكيل وتوليد صوت عربي طبيعي عبر ElevenLabs"
    >
      <AudioLines className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      <span>{compact ? 'صوت ElevenLabs' : 'توليد صوت ElevenLabs'}</span>
    </button>
  );
};
