import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  RotateCcw,
  Sparkles,
  Stethoscope,
  Volume2,
} from 'lucide-react';
import { audioManager } from '../../utils/audio';
import {
  DiagnosticAxisScore,
  TALAQAH_DIAGNOSTIC_9_AXES,
  TalaqahDiagnosticResult,
} from '../../utils/talaqahEngine';

interface TalaqahDiagnosticViewProps {
  existingResult: TalaqahDiagnosticResult | null;
  onCompleteDiagnostic: (result: TalaqahDiagnosticResult) => void;
  onGoToClinic: () => void;
  onGoToFluency: () => void;
}

function mapAxisToClinicSkill(axisId: DiagnosticAxisScore['axisId']): string {
  switch (axisId) {
    case 'letter_sounds':
      return 'الخلط بين الحروف المتشابهة';
    case 'short_long_vowels':
      return 'الخلط بين الحركات والمدود';
    case 'tanween_sukoon_shadda':
      return 'صعوبة الشدة والتنوين';
    case 'blending_analysis':
      return 'صعوبة الدمج الصوتي';
    case 'syllable_reading':
      return 'صعوبة قراءة الحرف الساكن';
    case 'word_reading':
      return 'التهجئة البطيئة';
    case 'sentence_reading':
      return 'التوقف المتكرر';
    case 'passage_reading':
      return 'ضعف التعرف التلقائي على الكلمات';
    case 'comprehension':
    default:
      return 'ضعف فهم المقروء';
  }
}

export const TalaqahDiagnosticView: React.FC<TalaqahDiagnosticViewProps> = ({
  existingResult,
  onCompleteDiagnostic,
  onGoToClinic,
  onGoToFluency,
}) => {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submittedResult, setSubmittedResult] = useState<TalaqahDiagnosticResult | null>(
    existingResult
  );

  const answeredCount = Object.keys(answers).length;
  const totalCount = TALAQAH_DIAGNOSTIC_9_AXES.length;

  const handleFinish = () => {
    const axes: DiagnosticAxisScore[] = TALAQAH_DIAGNOSTIC_9_AXES.map((q) => {
      const ok = answers[q.id] === q.correctIndex;
      return {
        axisId: q.axisId,
        titleAr: q.axisTitle,
        scorePercent: ok ? 100 : 0,
        mastered: ok,
      };
    });

    const correctCount = axes.filter((a) => a.mastered).length;
    const overallScore = Math.round((correctCount / totalCount) * 100);
    const recommendedClinicSkills = axes
      .filter((a) => !a.mastered)
      .map((a) => mapAxisToClinicSkill(a.axisId));

    const earlyAxesOk = axes.slice(0, 3).filter((a) => a.mastered).length;
    const midAxesOk = axes.slice(3, 6).filter((a) => a.mastered).length;

    let startingLevelCode: TalaqahDiagnosticResult['startingLevelCode'] = 'level_4_fluency';
    let startingLevelTitleAr = 'المستوى ٤: الانطلاق القرائي والنصوص التعبيرية';
    let startingLevelDescAr =
      'الأساس الصوتي متقن! نوصي بالتركيز على القراءة المتكررة، تحدي الدقيقة (بدقة ≥ ٨٥٪)، وفهم المقروء.';

    if (earlyAxesOk < 2) {
      startingLevelCode = 'level_1_letters';
      startingLevelTitleAr = 'المستوى ١: تثبيت أصوات الحروف والحركات والمدود';
      startingLevelDescAr =
        'نقطة البداية الأنسب الآن هي شارع الأصوات القصيرة والطويلة وتمييز الحروف المتشابهة قبل الانتقال للنصوص.';
    } else if (midAxesOk < 2) {
      startingLevelCode = 'level_2_syllables';
      startingLevelTitleAr = 'المستوى ٢: قطار المقاطع والدمج الصوتي والساكن';
      startingLevelDescAr =
        'الطالب يميّز الحروف جيداً، ويحتاج لتكثيف تدريب دمج المقاطع والمقطع الساكن لبناء سرعة الالتقاط.';
    } else if (overallScore < 80) {
      startingLevelCode = 'level_3_words';
      startingLevelTitleAr = 'المستوى ٣: قراءة الكلمات السريعة والهرم التراكمي';
      startingLevelDescAr =
        'يمتلك أساساً جيداً، ويحتاج إلى بطاقات الكلمات الخاطفة وهرم القراءة لرفع الطلاقة المتصلة.';
    }

    const res: TalaqahDiagnosticResult = {
      takenAt: new Date().toISOString(),
      overallScore,
      startingLevelCode,
      startingLevelTitleAr,
      startingLevelDescAr,
      axes,
      recommendedClinicSkills,
    };

    setSubmittedResult(res);
    onCompleteDiagnostic(res);
    audioManager.play('celebration');
  };

  const handleRetake = () => {
    setAnswers({});
    setSubmittedResult(null);
  };

  return (
    <div className="space-y-5" dir="rtl">
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-emerald-200 shadow-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900">
                مجاني بالكامل • تشخيص ٩ محاور
              </span>
              <h3 className="text-lg font-black text-slate-900 font-alexandria mt-0.5">
                الاختبار التشخيصي لبرنامج «طلاقة» (تحديد نقطة البداية الحقيقية)
              </h3>
            </div>
          </div>

          {submittedResult && (
            <button
              type="button"
              onClick={handleRetake}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة التشخيص</span>
            </button>
          )}
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          لا يفترض هذا الاختبار مستوى جاهزاً حسب العمر أو الصف فقط؛ بل يقيس بدقة ٩ مهارات متسلسلة من صوت الحرف حتى الفهم القرائي لتوجيه الطفل مباشرة إلى نقطة البداية المناسبة له.
        </p>
      </div>

      {submittedResult ? (
        <div className="space-y-5">
          {/* Summary Banner */}
          <div className="bg-gradient-to-l from-emerald-900 via-teal-800 to-slate-900 text-white rounded-3xl p-6 shadow-lg space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold text-amber-300">
                  نتيجة التشخيص ({new Date(submittedResult.takenAt).toLocaleDateString('ar-SA')})
                </span>
                <h4 className="text-xl font-black font-alexandria mt-1">
                  {submittedResult.startingLevelTitleAr}
                </h4>
              </div>
              <div className="px-4 py-2 rounded-2xl bg-amber-400 text-slate-950 font-black text-lg">
                {submittedResult.overallScore}٪
              </div>
            </div>
            <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed">
              {submittedResult.startingLevelDescAr}
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={onGoToFluency}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer"
              >
                ابدأ محرك الطلاقة الآن 🚀
              </button>
              {submittedResult.recommendedClinicSkills.length > 0 && (
                <button
                  type="button"
                  onClick={onGoToClinic}
                  className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Stethoscope className="w-4 h-4" />
                  <span>
                    فتح عيادة القراءة ({submittedResult.recommendedClinicSkills.length} مهارات مقترحة)
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* 9 Axes Breakdown */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-3">
            <h4 className="text-sm font-black text-slate-900">تفصيل المحاور التسعة:</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {submittedResult.axes.map((ax) => (
                <div
                  key={ax.axisId}
                  className={`p-3.5 rounded-2xl border flex items-center justify-between gap-2 ${
                    ax.mastered
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : 'bg-rose-50 border-rose-200 text-rose-950'
                  }`}
                >
                  <div>
                    <p className="text-xs font-black">{ax.titleAr}</p>
                    <p className="text-[11px] mt-0.5 font-bold">
                      {ax.mastered ? 'متقن ✓' : `يحتاج دعم: ${mapAxisToClinicSkill(ax.axisId)}`}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-1 rounded-xl text-xs font-black ${
                      ax.mastered ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                    }`}
                  >
                    {ax.mastered ? '١٠٠٪' : '٠٪'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {TALAQAH_DIAGNOSTIC_9_AXES.map((q) => {
            const selected = answers[q.id];
            return (
              <div
                key={q.id}
                className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                    {q.axisTitle}
                  </span>
                  {q.spokenAudio && (
                    <button
                      type="button"
                      onClick={() => audioManager.speakArabic(q.spokenAudio!, 0.8)}
                      className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>استمع للنطق النموذجي</span>
                    </button>
                  )}
                </div>

                <p className="text-sm sm:text-base font-black text-slate-900">{q.promptAr}</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt, idx) => {
                    const isPicked = selected === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          audioManager.play('click');
                          setAnswers((prev) => ({ ...prev, [q.id]: idx }));
                        }}
                        className={`text-right px-4 py-3 rounded-2xl border-2 text-sm font-bold transition-all cursor-pointer flex items-center justify-between ${
                          isPicked
                            ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                            : 'bg-slate-50 hover:bg-emerald-50 text-slate-800 border-slate-200'
                        }`}
                      >
                        <span className="font-amiri text-lg">{opt}</span>
                        {isPicked && <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="bg-slate-900 text-white rounded-3xl p-5 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs font-bold text-slate-200">
              تمت الإجابة على <strong>{answeredCount}</strong> من أصل <strong>{totalCount}</strong> محاور
            </div>
            <button
              type="button"
              disabled={answeredCount < totalCount}
              onClick={handleFinish}
              className="px-6 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-black text-sm flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>اعتماد النتيجة وتحديد خطة البداية</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
