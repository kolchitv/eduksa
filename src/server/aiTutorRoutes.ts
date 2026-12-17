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
متوسط الإملاء: ${dictationAvg}%
الكلمات الصعبة التي أخطأ فيها: ${difficultWords.length ? difficultWords.join("، ") : "لا توجد كلمات مسجلة بعد — خطة تعزيز عام"}
المهارات التي تحتاج دعماً: ${weakSkills.length ? weakSkills.join("، ") : "تعزيز القراءة والطلاقة"}

أنشئ خطة دعم فردية عملية لمدة 5 أيام مناسبة للأطفال بلهجة مشجعة.`;

      const interaction = await ai.interactions.create({
        model: ECONOMICAL_GEMINI_MODEL,
        input: prompt,
        system_instruction:
          "أنت خبير تشخيص وصعوبات تعلم اللغة العربية في منصة Arabicksa. صمم خطة دعم فردية مركزة وموجزة ومناسبة للأطفال دون محتوى خارجي.",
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

  return router;
}
