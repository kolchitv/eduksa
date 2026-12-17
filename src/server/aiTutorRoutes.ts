import express, { Request, Response } from "express";
import { GoogleGenAI } from "@google/genai";
import { verifyFirebaseIdToken } from "./firebaseTokenVerifier";
import {
  checkAndConsumeAiQuota,
  loadPlatformStore,
  recordLocalZeroCostActivity,
} from "./platformStore";

// Economical text model per Gemini API guidance
const ECONOMICAL_GEMINI_MODEL = "gemini-4-hydrogen";

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function resolveOptionalUserUid(req: Request): Promise<string | null> {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    const verified = await verifyFirebaseIdToken(token);
    if (verified?.emailVerified) return verified.uid;
  }
  return null;
}

export function createAiTutorRouter(): express.Router {
  const router = express.Router();

  // 1. Track local zero-cost interactive drills without spending Gemini API quota
  router.post("/local-activity", (_req: Request, res: Response) => {
    recordLocalZeroCostActivity();
    res.json({ recorded: true });
  });

  // 2. Interactive Fusha Conversation & Shadowing Coach (Perfect Talk Inspired)
  router.post("/conversation", async (req: Request, res: Response) => {
    try {
      const store = loadPlatformStore();
      if (!store.settings.aiTutorEnabled) {
        return res.status(403).json({
          code: "FEATURE_DISABLED",
          messageAr: "تم تعطيل المعلم الذكي مؤقتاً من لوحة الإدارة.",
        });
      }

      const userUid = await resolveOptionalUserUid(req);
      const quota = checkAndConsumeAiQuota({ uid: userUid, estimatedTokens: 480 });
      if (!quota.allowed) {
        return res.status(429).json({
          code: "QUOTA_EXCEEDED",
          messageAr: quota.reasonAr || "تم الوصول إلى الحد الأقصى للاستخدام اليومي.",
        });
      }

      const message = typeof req.body?.message === "string" ? req.body.message.trim().slice(0, 800) : "";
      const ageGroup = typeof req.body?.ageGroup === "string" ? req.body.ageGroup : "early";
      const track = req.body?.track === "non_native" ? "non_native" : "saudi";
      const cefrLevel =
        req.body?.cefrLevel === "A0" || req.body?.cefrLevel === "A1" || req.body?.cefrLevel === "A2"
          ? req.body.cefrLevel
          : "A1";
      const frenchSupport = Boolean(req.body?.frenchSupport);
      const scenario = typeof req.body?.scenario === "string" ? req.body.scenario.slice(0, 120) : "محادثة تعليمية";

      if (!message) {
        return res.status(400).json({ messageAr: "يرجى كتابة أو نطق جملة للمحادثة." });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          code: "GEMINI_UNCONFIGURED",
          messageAr: "خدمة Gemini AI غير مهيأة على الخادم حالياً.",
        });
      }

      const systemInstruction = `أنت "معلم Arabicksa الذكي" (ArabiaEasy Prof SAID) — مدرس لغة عربية متخصص ومشجع للأطفال والمتعلمين.
المتعلّم: الفئة العمرية (${ageGroup})، المسار (${track === "non_native" ? `الناطقون بغيرها مستوى ${cefrLevel}` : "المنهاج السعودي"})، الموضوع: ${scenario}.
قواعد صارمة:
1. التزم حصراً بتعليم اللغة العربية الفصحى والمهارات التربوية. إذا طلب المتعلم أي موضوع خارج التعليم واللغة العربية، اعتذر بلطف وأعده لدرس اللغة العربية.
2. قدّم تعليمات قصيرة ومشجعة (2 إلى 4 جمل مضبوطة بالتشكيل الواضح).
3. صحح أي خطأ لغوي بلطف واذكر الجملة الصحيحة مضبوطة بالشكل.
4. اقترح جملة ترديد (Shadowing) قصيرة ليكررها المتعلم.
${frenchSupport ? "5. أضف ترجمة فرنسية موجزة وواضحة (frenchHint) تناسب متعلمي اللغة الفرنسية." : "5. اجعل frenchHint نصاً فارغاً."}`;

      const interaction = await ai.interactions.create({
        model: ECONOMICAL_GEMINI_MODEL,
        input: message,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              replyArabic: { type: "string", description: "الرد التعليمي المشجع باللغة العربية الفصحى مع التشكيل التام." },
              shadowingSentence: { type: "string", description: "جملة قصيرة مضبوطة بالشكل ليرددها الطالب بصوته." },
              correctionNote: { type: "string", description: "ملاحظة تصحيحية لطيفة أو تشجيع." },
              frenchHint: { type: "string", description: "ترجمة فرنسية تعليمية موجزة عند تفعيل الدعم الفرنسي، أو فارغة." },
              recommendedDrill: { type: "string", description: "اسم تدريب تالي مقترح (مثل: الحركات، التمييز الصوتي، الطلاقة)." }
            },
            required: ["replyArabic", "shadowingSentence", "correctionNote", "frenchHint", "recommendedDrill"]
          }
        }
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
      res.json({
        ...parsed,
        remainingDailyQuota: quota.remainingDaily,
      });
    } catch (err: any) {
      console.error("AI Tutor Conversation Error:", err?.message || err);
      res.status(502).json({
        code: "GEMINI_ERROR",
        messageAr: "تعذر الاتصال بالمعلم الذكي حالياً. يرجى المحاولة بعد قليل.",
      });
    }
  });

  // 3. Individualized Remediation Plan Generator based on real learner errors
  router.post("/support-plan", async (req: Request, res: Response) => {
    try {
      const store = loadPlatformStore();
      if (!store.settings.aiTutorEnabled) {
        return res.status(403).json({ messageAr: "ميزة المعلم الذكي معطلة من الإدارة." });
      }

      const userUid = await resolveOptionalUserUid(req);
      const quota = checkAndConsumeAiQuota({ uid: userUid, estimatedTokens: 650 });
      if (!quota.allowed) {
        return res.status(429).json({
          code: "QUOTA_EXCEEDED",
          messageAr: quota.reasonAr,
        });
      }

      const learnerName = typeof req.body?.learnerName === "string" ? req.body.learnerName.slice(0, 80) : "البطل";
      const difficultWords = Array.isArray(req.body?.difficultWords) ? req.body.difficultWords.slice(0, 20) : [];
      const weakSkills = Array.isArray(req.body?.weakSkills) ? req.body.weakSkills.slice(0, 10) : [];
      const dictationAvg = Number(req.body?.dictationAverage ?? 0);
      const track = req.body?.track === "non_native" ? "non_native" : "saudi";
      const lessonTitle = typeof req.body?.lessonTitle === "string" ? req.body.lessonTitle.slice(0, 140) : "";
      const lessonFocus = typeof req.body?.lessonFocus === "string" ? req.body.lessonFocus.slice(0, 240) : "";
      const lessonVocabulary = Array.isArray(req.body?.lessonVocabulary)
        ? req.body.lessonVocabulary.slice(0, 12)
        : [];

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          code: "GEMINI_UNCONFIGURED",
          messageAr: "خدمة Gemini AI غير مهيأة على الخادم حالياً.",
        });
      }

      const prompt = `بيانات المتعلم الحقيقية:
الاسم: ${learnerName}
المسار: ${track === "non_native" ? "العربية للناطقين بغيرها" : "المنهاج السعودي"}
${lessonTitle ? `الدرس الحالي: ${lessonTitle}` : ""}
${lessonFocus ? `المهارة المستهدفة بالدرس: ${lessonFocus}` : ""}
${lessonVocabulary.length ? `مفردات الدرس الأصلية: ${lessonVocabulary.join("، ")}` : ""}
متوسط الإملاء: ${dictationAvg}%
الكلمات الصعبة التي أخطأ فيها: ${difficultWords.length ? difficultWords.join("، ") : "لا توجد كلمات مسجلة بعد — خطة تعزيز عام"}
المهارات التي تحتاج دعماً: ${weakSkills.length ? weakSkills.join("، ") : "تعزيز القراءة والطلاقة"}

أنشئ خطة دعم فردية عملية لمدة 5 أيام مناسبة لعمر الطالب وبلهجة مشجعة${lessonTitle ? " ومرتبطة بكلمات الدرس الحالي والتدرج السعودي" : ""}.`;

      const interaction = await ai.interactions.create({
        model: ECONOMICAL_GEMINI_MODEL,
        input: prompt,
        system_instruction:
          "أنت خبير تشخيص وصعوبات تعلم اللغة العربية في منصة Arabicksa. صمم خطة دعم فردية مركزة وموجزة ومناسبة للأطفال دون محتوى خارجي، مع احترام التدرج البيداغوجي للمنهاج السعودي.",
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              summaryTitle: { type: "string" },
              encouragementMessage: { type: "string" },
              focusSkill: { type: "string" },
              dailySteps: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    day: { type: "string" },
                    goal: { type: "string" },
                    exerciseWords: { type: "array", items: { type: "string" } },
                    minutes: { type: "integer" }
                  },
                  required: ["day", "goal", "exerciseWords", "minutes"]
                }
              }
            },
            required: ["summaryTitle", "encouragementMessage", "focusSkill", "dailySteps"]
          }
        }
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
      res.json({
        ...parsed,
        remainingDailyQuota: quota.remainingDaily,
      });
    } catch (err: any) {
      console.error("AI Support Plan Error:", err?.message || err);
      res.status(502).json({
        code: "GEMINI_ERROR",
        messageAr: "تعذر توليد خطة الدعم الفردية حالياً.",
      });
    }
  });

  // 3b. Lesson-Grounded Smart Tutor inside every unit lesson (Respects Saudi Pedagogical Sequence)
  router.post("/lesson-assistant", async (req: Request, res: Response) => {
    try {
      const store = loadPlatformStore();
      if (!store.settings.aiTutorEnabled) {
        return res.status(403).json({
          code: "FEATURE_DISABLED",
          messageAr: "تم تعطيل المعلم الذكي مؤقتاً من لوحة الإدارة.",
        });
      }

      const userUid = await resolveOptionalUserUid(req);
      const quota = checkAndConsumeAiQuota({ uid: userUid, estimatedTokens: 520 });
      if (!quota.allowed) {
        return res.status(429).json({
          code: "QUOTA_EXCEEDED",
          messageAr: quota.reasonAr || "تم الوصول إلى الحد الأقصى للاستخدام اليومي.",
        });
      }

      const gradeId = typeof req.body?.gradeId === "string" ? req.body.gradeId.slice(0, 40) : "grade1";
      const gradeName = typeof req.body?.gradeName === "string" ? req.body.gradeName.slice(0, 80) : "الصف الأول الابتدائي";
      const unitTitle = typeof req.body?.unitTitle === "string" ? req.body.unitTitle.slice(0, 140) : "الوحدة الدراسية";
      const lessonTitle = typeof req.body?.lessonTitle === "string" ? req.body.lessonTitle.slice(0, 160) : "الدرس";
      const lessonText = typeof req.body?.lessonText === "string" ? req.body.lessonText.slice(0, 1600) : "";
      const grammarFocus = typeof req.body?.grammarFocus === "string" ? req.body.grammarFocus.slice(0, 260) : "";
      const vocabulary = Array.isArray(req.body?.vocabulary) ? req.body.vocabulary.slice(0, 12) : [];
      const phenomena = Array.isArray(req.body?.phenomena) ? req.body.phenomena.slice(0, 8) : [];
      const unmasteredSkills = Array.isArray(req.body?.unmasteredSkills) ? req.body.unmasteredSkills.slice(0, 8) : [];
      const difficultWords = Array.isArray(req.body?.difficultWords) ? req.body.difficultWords.slice(0, 10) : [];
      const studentMessage = typeof req.body?.studentMessage === "string" ? req.body.studentMessage.trim().slice(0, 600) : "";
      const mode = typeof req.body?.mode === "string" ? req.body.mode.slice(0, 40) : "explain";

      if (!studentMessage) {
        return res.status(400).json({ messageAr: "يرجى كتابة سؤالك أو قراءتك ليرد عليك المعلم الذكي." });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          code: "GEMINI_UNCONFIGURED",
          messageAr: "خدمة Gemini AI غير مهيأة على الخادم حالياً.",
        });
      }

      const isEarlyPrimary = gradeId === "grade1" || gradeId === "grade2" || gradeId === "foundation";

      const systemInstruction = `أنت "معلمي الذكي" في منصة Arabicksa — معلم لغة عربية متخصص في المنهاج السعودي.
الصف: ${gradeName} (${gradeId})
الوحدة: ${unitTitle}
الدرس الحالي: ${lessonTitle}
هدف الدرس والمهارة المركزة: ${grammarFocus || "القراءة السليمة والوعي الصوتي"}
مفردات الدرس الأصلية: ${vocabulary.length ? vocabulary.join("، ") : "مفردات النص"}
الظواهر اللغوية في الوحدة: ${phenomena.length ? phenomena.join(" | ") : "الأصوات والحركات"}
مهارات وكلمات تحتاج مراجعة للمتعلم: ${
        [...unmasteredSkills, ...difficultWords].length
          ? [...unmasteredSkills, ...difficultWords].join("، ")
          : "لا توجد تعثرات مسجلة"
      }

النص الأصلي للدرس:
"""
${lessonText}
"""

القواعد البيداغوجية الإلزامية:
1. اعتمد حصراً على النص الأصلي ومفردات هذا الدرس ولا تخترع نصوصاً أو قواعد خارج مستوى الصف (${gradeName}).
2. احترم التدرج البيداغوجي السعودي: ${
        isEarlyPrimary
          ? "استخدم جملاً قصيرة جداً، مشكولة بالكامل، واضحة للأطفال بعمر 6–7 سنوات، وركز على الحرف المستهدف والصوت القصير والطويل والمقطع الساكن."
          : "قدّم شرحاً مبسطاً ومنظماً يناسب عمر الطالب مع الشواهد من نص الدرس."
      }
3. قدّم الرد باللغة العربية الفصحى المشجعة (2 إلى 4 جمل قصيرة مضبوطة بالتشكيل).
4. إذا خرج سؤال الطالب عن اللغة العربية أو عن هذا الدرس، اعتذر بلطف وأعده لمحتوى الدرس.
5. اقترح جملة قصيرة من نص الدرس نفسه للترديد الصوتي (shadowingSentence) وسؤالاً تدريبياً قصيراً (practiceQuestion).`;

      const interaction = await ai.interactions.create({
        model: ECONOMICAL_GEMINI_MODEL,
        input: `[وضع التفاعل: ${mode}]\nرسالة المتعلم: ${studentMessage}`,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              replyArabic: { type: "string", description: "شرح أو رد المعلم الذكي بالفصحى المشكولة والمستند للنص الأصلي." },
              shadowingSentence: { type: "string", description: "جملة قصيرة مأخوذة مباشرة من الدرس لترديدها بصوت عالٍ." },
              phoneticFocusTip: { type: "string", description: "تنبيه صوتي أو إملائي موجز مرتبط بهدف الدرس." },
              nextRecommendedStep: { type: "string", description: "الخطوة التدريبية المقترحة التالية (مثل: تحليل المقاطع، الإملاء، أو لعبة الحرف)." },
              encouragement: { type: "string", description: "عبارة تشجيعية لطيفة للطالب." },
              practiceQuestion: { type: "string", description: "سؤال تفاعلي قصير من محتوى الدرس ليتفاعل معه الطالب." }
            },
            required: [
              "replyArabic",
              "shadowingSentence",
              "phoneticFocusTip",
              "nextRecommendedStep",
              "encouragement",
              "practiceQuestion"
            ]
          }
        }
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
      res.json({
        ...parsed,
        remainingDailyQuota: quota.remainingDaily,
      });
    } catch (err: any) {
      console.error("AI Lesson Assistant Error:", err?.message || err);
      res.status(502).json({
        code: "GEMINI_ERROR",
        messageAr: "تعذر اتصال «معلمي الذكي» حالياً. يمكنك متابعة التدريبات المحلية بالدرس.",
      });
    }
  });

  // 4. Non-Native A0/A1/A2 Interactive Lesson Coach (with French support)
  router.post("/non-native-coach", async (req: Request, res: Response) => {
    try {
      const store = loadPlatformStore();
      if (!store.settings.nonNativeTrackEnabled || !store.settings.aiTutorEnabled) {
        return res.status(403).json({ messageAr: "هذه الميزة معطلة حالياً من الإدارة." });
      }

      const userUid = await resolveOptionalUserUid(req);
      const quota = checkAndConsumeAiQuota({ uid: userUid, estimatedTokens: 450 });
      if (!quota.allowed) {
        return res.status(429).json({ code: "QUOTA_EXCEEDED", messageAr: quota.reasonAr });
      }

      const level = req.body?.level === "A1" || req.body?.level === "A2" ? req.body.level : "A0";
      const topic = typeof req.body?.topic === "string" ? req.body.topic.slice(0, 120) : "التعارف والتحية";
      const frenchSupport = req.body?.frenchSupport !== false;

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          code: "GEMINI_UNCONFIGURED",
          messageAr: "خدمة Gemini AI غير مهيأة على الخادم حالياً.",
        });
      }

      const interaction = await ai.interactions.create({
        model: ECONOMICAL_GEMINI_MODEL,
        input: `أعدّ حواراً تعليمياً قصيراً من 4 جمل لمستوى ${level} حول "${topic}".`,
        system_instruction: `أنت أستاذ تعليم العربية للناطقين بغيرها (CEFR ${level}). اجعل الجمل العربية مضبوطة بالشكل التام ومناسبة للمستوى، مع ترجمة فرنسية دقيقة عند تفعيلها.`,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              titleAr: { type: "string" },
              titleFr: { type: "string" },
              dialogue: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    speaker: { type: "string" },
                    arabic: { type: "string" },
                    transliteration: { type: "string" },
                    french: { type: "string" }
                  },
                  required: ["speaker", "arabic", "transliteration", "french"]
                }
              },
              practiceTipAr: { type: "string" }
            },
            required: ["titleAr", "titleFr", "dialogue", "practiceTipAr"]
          }
        }
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
      res.json({
        ...parsed,
        frenchSupport,
        remainingDailyQuota: quota.remainingDaily,
      });
    } catch (err: any) {
      console.error("AI Non-Native Coach Error:", err?.message || err);
      res.status(502).json({ code: "GEMINI_ERROR", messageAr: "تعذر توليد درس الناطقين بغيرها." });
    }
  });

  // 5. Talaqah Program AI Reading Coach Feedback (Honest, Grounded, Quota-Guarded)
  router.post("/talaqah-reading-feedback", async (req: Request, res: Response) => {
    try {
      const store = loadPlatformStore();
      if (!store.settings.aiTutorEnabled) {
        return res.status(403).json({
          code: "FEATURE_DISABLED",
          messageAr: "تم تعطيل المعلم الذكي مؤقتاً من لوحة الإدارة.",
        });
      }

      const userUid = await resolveOptionalUserUid(req);
      const quota = checkAndConsumeAiQuota({ uid: userUid, estimatedTokens: 480 });
      if (!quota.allowed) {
        return res.status(429).json({
          code: "QUOTA_EXCEEDED",
          messageAr: quota.reasonAr || "تم الوصول إلى الحد الأقصى للاستخدام اليومي.",
        });
      }

      const gradeName = typeof req.body?.gradeName === "string" ? req.body.gradeName.slice(0, 80) : "الصف الأول الابتدائي";
      const unitTitle = typeof req.body?.unitTitle === "string" ? req.body.unitTitle.slice(0, 120) : "الوحدة";
      const lessonTitle = typeof req.body?.lessonTitle === "string" ? req.body.lessonTitle.slice(0, 120) : "الدرس";
      const targetText = typeof req.body?.targetText === "string" ? req.body.targetText.slice(0, 900) : "";
      const accuracyPercent = Math.min(100, Math.max(0, Number(req.body?.accuracyPercent ?? 0)));
      const wcpm = Math.max(0, Number(req.body?.wcpm ?? 0));
      const omittedCount = Math.max(0, Number(req.body?.omittedCount ?? 0));
      const substitutedCount = Math.max(0, Number(req.body?.substitutedCount ?? 0));
      const insertedCount = Math.max(0, Number(req.body?.insertedCount ?? 0));
      const hesitationCount = Math.max(0, Number(req.body?.hesitationCount ?? 0));
      const difficultWords = Array.isArray(req.body?.difficultWords) ? req.body.difficultWords.slice(0, 12) : [];
      const detectedClinicSkills = Array.isArray(req.body?.detectedClinicSkills) ? req.body.detectedClinicSkills.slice(0, 6) : [];
      const confidenceReliable = Boolean(req.body?.confidenceReliable);

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          code: "GEMINI_UNCONFIGURED",
          messageAr: "خدمة Gemini AI غير مهيأة على الخادم حالياً.",
        });
      }

      const systemInstruction = `أنت مستشار برنامج "طلاقة" (ArabiaEasy Prof SAID) المتخصص في تعليم القراءة للأطفال بالمنهاج السعودي.
قواعد تربوية وعلمية صارمة:
1. التزم بقاعدة "الدقة قبل السرعة": لا تشجّع السرعة إذا كانت الدقة أقل من ٨٥٪.
2. لا تدّعِ أبداً أنك سمعت الحركات القصيرة أو مخارج الحروف بدقة إذا لم يكن التحليل مؤكداً من ولي الأمر/المعلم (confidenceReliable=${confidenceReliable ? "نعم" : "لا - ناتج عن مطابقة نصية آلية فقط"}). عند عدم الموثوقية، نبّه بلطف على أهمية استماع ولي الأمر أو المعلم للتسجيل الصوتي.
3. قدّم تغذية راجعة قصيرة ومشجعة للطفل وولي الأمر مبنية حصراً على الأرقام والكلمات المرصودة.
4. التزم بمحتوى الدرس المحدد فقط ولا تخرج عن السياق التعليمي.`;

      const prompt = `الصف: ${gradeName} | الوحدة: ${unitTitle} | الدرس: ${lessonTitle}
النص المستهدف: "${targetText}"
النتيجة المرصودة: الدقة ${accuracyPercent}% | السرعة ${wcpm} كلمة/دقيقة
الأخطاء: حذف=${omittedCount}، استبدال=${substitutedCount}، إضافة=${insertedCount}، تردد=${hesitationCount}
الكلمات التي تحتاج تثبيتاً: ${difficultWords.length ? difficultWords.join("، ") : "لا يوجد"}
مهارات العيادة المقترحة: ${detectedClinicSkills.length ? detectedClinicSkills.join("، ") : "تعزيز الطلاقة"}
هل النتيجة موثقة يدوياً أو بثقة عالية؟ ${confidenceReliable ? "نعم" : "لا (تقدير آلي مبدئي فقط)"}`;

      const interaction = await ai.interactions.create({
        model: ECONOMICAL_GEMINI_MODEL,
        input: prompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              praiseMessageAr: { type: "string", description: "رسالة تشجيعية دافئة للطفل تراعي الدقة أولاً." },
              parentGuidanceAr: { type: "string", description: "توجيه عملي موجز لولي الأمر/المعلم بناءً على الأخطاء المرصودة وموثوقية القياس." },
              focusWordDrillAr: { type: "string", description: "كلمة أو مقطع محدد من الدرس للتدرب عليه الآن." },
              recommendedClinicId: { type: "string", description: "أهم مهارة من عيادة القراءة للتركيز عليها." }
            },
            required: ["praiseMessageAr", "parentGuidanceAr", "focusWordDrillAr", "recommendedClinicId"]
          }
        }
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
      res.json({
        ...parsed,
        remainingDailyQuota: quota.remainingDaily,
      });
    } catch (err: any) {
      console.error("Talaqah AI Feedback Error:", err?.message || err);
      res.status(502).json({
        code: "GEMINI_ERROR",
        messageAr: "تعذر توليد ملاحظة المعلم الذكي حالياً؛ تم حفظ التحليل المحلي.",
      });
    }
  });

  return router;
}
