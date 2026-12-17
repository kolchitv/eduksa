import React from 'react';
import {
  Bot,
  CheckCircle2,
  ClipboardList,
  FileText,
  FolderOpen,
  PenTool,
  Volume2,
} from 'lucide-react';
import { TabType } from '../Header';
import { useElevenLabs } from '../../context/ElevenLabsContext';

interface TeacherSpaceHubProps {
  onNavigateTab: (tab: TabType) => void;
}

export const TeacherSpaceHub: React.FC<TeacherSpaceHubProps> = ({ onNavigateTab }) => {
  const { openStudio } = useElevenLabs();

  const tools: Array<{
    title: string;
    desc: string;
    badge: string;
    icon: React.FC<{ className?: string }>;
    action: () => void;
  }> = [
    {
      title: 'مولد أوراق العمل والخط',
      desc: 'إصدار أوراق عمل جاهزة للطباعة A4 تشمل تحسين الخط، الحركات، والإملاء لجميع الصفوف.',
      badge: 'أوراق العمل',
      icon: FileText,
      action: () => onNavigateTab('worksheets'),
    },
    {
      title: 'الاختبارات وبنك التقويم',
      desc: 'إدارة اختبارات الوحدات التفاعلية وتوليد أسئلة ذكية مع مفتاح الإجابة والشرح.',
      badge: 'التقويم والاختبارات',
      icon: CheckCircle2,
      action: () => onNavigateTab('quiz'),
    },
    {
      title: 'خطط الدعم وعلاج الفاقد',
      desc: 'مذكرات علاجية شاملة للصف الأول والصفوف الأولية مع ربط مجلد Google Drive الرسمي.',
      badge: 'خطط الدعم',
      icon: FolderOpen,
      action: () => onNavigateTab('support_plans'),
    },
    {
      title: 'المعلم الذكي وخطط الدعم الفردية',
      desc: 'تشخيص أخطاء القراءة والإملاء وتوليد خطة علاجية فردية لمدة ٥ أيام عبر Gemini AI.',
      badge: 'تشخيص ذكي',
      icon: Bot,
      action: () => onNavigateTab('ai'),
    },
    {
      title: 'السبورة التفاعلية للمعلمين',
      desc: 'كتابة الحروف والكلمات على السطر بخط النسخ والرقعة أثناء الشرح الصفي أو البث المباشر.',
      badge: 'الشرح الصفي',
      icon: PenTool,
      action: () => onNavigateTab('whiteboard'),
    },
    {
      title: 'استوديو الصوت التعليمي (ElevenLabs)',
      desc: 'توليد وحفظ ومراجعة ملفات النطق العربي الفصيح المناسبة للدروس والاختبارات.',
      badge: 'الصوتيات',
      icon: Volume2,
      action: () =>
        openStudio({
          text: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ، أَهْلاً بِكُمْ يَا أَبْطَالَ لُغَتِي',
          title: 'استوديو المعلم للصوت العربي',
          lessonTag: 'teacher-space',
          initialTab: 'generate',
        }),
    },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 text-right" dir="rtl">
      <div className="bg-gradient-to-r from-slate-900 via-emerald-900 to-teal-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black mb-2">
          <ClipboardList className="w-3.5 h-3.5" />
          <span>المسار الثالث • فضاء المعلم (ArabiaEasy Prof SAID)</span>
        </span>
        <h2 className="text-2xl sm:text-3xl font-black font-alexandria">
          حقيبة المعلم المتكاملة: أوراق العمل، الاختبارات، التقويم، وخطط الدعم
        </h2>
        <p className="text-xs sm:text-sm text-emerald-100/85 mt-1 max-w-2xl">
          وصول مباشر وسريع لجميع أدوات التدريس، التقويم التشخيصي، والخطط العلاجية دون مغادرة هوية Arabicksa.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {tools.map((tool) => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.title}
              type="button"
              onClick={tool.action}
              className="p-6 rounded-3xl bg-white hover:bg-emerald-50/70 border border-slate-200 hover:border-emerald-400 shadow-xs hover:shadow-md transition-all text-right flex flex-col justify-between gap-4 cursor-pointer group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center group-hover:bg-emerald-700 group-hover:text-white transition-colors">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-black">
                    {tool.badge}
                  </span>
                </div>
                <h3 className="font-black text-slate-900 text-base">{tool.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{tool.desc}</p>
              </div>
              <span className="text-xs font-black text-emerald-700 group-hover:translate-x-[-4px] transition-transform">
                فتح الأداة ←
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
