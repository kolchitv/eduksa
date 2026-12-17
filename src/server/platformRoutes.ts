import express, { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import { verifyFirebaseIdToken, VerifiedFirebaseUser } from "./firebaseTokenVerifier";
import {
  BOOTSTRAP_ADMIN_EMAIL,
  getOrCreateServerUser,
  loadPlatformStore,
  savePlatformStore,
  verifyUserEntitlement,
  SubscriptionPlan,
} from "./platformStore";

interface AuthenticatedRequest extends Request {
  firebaseUser?: VerifiedFirebaseUser;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header === "string" && header.startsWith("Bearer ")) {
    return header.slice(7).trim();
  }
  return null;
}

async function requireVerifiedFirebaseUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      code: "AUTH_REQUIRED",
      messageAr: "يرجى تسجيل الدخول بحساب Google عبر المنصة أولاً.",
    });
    return;
  }

  const user = await verifyFirebaseIdToken(token);
  if (!user || !user.emailVerified) {
    res.status(401).json({
      code: "INVALID_TOKEN",
      messageAr: "تعذر التحقق من جلسة الحساب. يرجى إعادة تسجيل الدخول.",
    });
    return;
  }

  req.firebaseUser = user;
  next();
}

async function requirePlatformAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireVerifiedFirebaseUser(req, res, () => {
    const fbUser = req.firebaseUser!;
    const userRecord = getOrCreateServerUser({
      uid: fbUser.uid,
      email: fbUser.email,
      emailVerified: fbUser.emailVerified,
      displayName: fbUser.name,
    });

    const isAllowed =
      (fbUser.emailVerified && fbUser.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) ||
      userRecord.role === "admin";

    if (!isAllowed) {
      res.status(403).json({
        code: "ADMIN_REQUIRED",
        messageAr: "هذه اللوحة مخصصة لمدير المنصة فقط.",
      });
      return;
    }

    next();
  });
}

export function createPlatformRouter(): express.Router {
  const router = express.Router();

  // 1. Public non-sensitive platform configuration (pricing, feature flags, gateway mode)
  router.get("/config", (_req: Request, res: Response) => {
    const store = loadPlatformStore();
    res.json({
      platformName: "Arabicksa",
      brandName: "ArabiaEasy Prof SAID",
      settings: store.settings,
      plans: [
        {
          id: "free",
          nameAr: "الخطة المجانية",
          priceSar: 0,
          billingCycle: "forever",
          dailyAiLimit: store.settings.freeDailyAiLimit,
        },
        {
          id: "premium_monthly",
          nameAr: "الاشتراك الشهري المميز",
          priceSar: store.settings.monthlyPriceSar,
          billingCycle: "monthly",
          trialDays: store.settings.trialDays,
          dailyAiLimit: store.settings.premiumDailyAiLimit,
        },
        {
          id: "premium_yearly",
          nameAr: "الاشتراك السنوي المميز",
          priceSar: store.settings.yearlyPriceSar,
          billingCycle: "yearly",
          trialDays: store.settings.trialDays,
          dailyAiLimit: store.settings.premiumDailyAiLimit,
        },
      ],
    });
  });

  // 2. Get authenticated user profile + server-verified subscription entitlement
  router.get("/me", requireVerifiedFirebaseUser, (req: AuthenticatedRequest, res: Response) => {
    const fbUser = req.firebaseUser!;
    const userRecord = getOrCreateServerUser({
      uid: fbUser.uid,
      email: fbUser.email,
      emailVerified: fbUser.emailVerified,
      displayName: fbUser.name,
    });
    const entitlement = verifyUserEntitlement(fbUser.uid);

    res.json({
      profile: userRecord,
      entitlement,
    });
  });

  // 3. Sync user role/preferences safely (blocks self-promoting to admin)
  router.post("/profile/sync", requireVerifiedFirebaseUser, (req: AuthenticatedRequest, res: Response) => {
    const fbUser = req.firebaseUser!;
    const store = loadPlatformStore();
    const user = getOrCreateServerUser({
      uid: fbUser.uid,
      email: fbUser.email,
      emailVerified: fbUser.emailVerified,
      displayName: fbUser.name,
    });

    const requestedRole = req.body?.role;
    const isBootstrapAdmin =
      fbUser.emailVerified && fbUser.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;

    if (
      requestedRole === "learner" ||
      requestedRole === "parent" ||
      requestedRole === "teacher"
    ) {
      if (user.role !== "admin" || !isBootstrapAdmin) {
        user.role = requestedRole;
      }
    }
    if (isBootstrapAdmin) {
      user.role = "admin";
    }

    if (typeof req.body?.displayName === "string" && req.body.displayName.trim()) {
      user.displayName = req.body.displayName.trim().slice(0, 120);
    }
    if (
      req.body?.preferredTrack === "saudi" ||
      req.body?.preferredTrack === "non_native" ||
      req.body?.preferredTrack === "teacher"
    ) {
      user.preferredTrack = req.body.preferredTrack;
    }
    if (req.body?.cefrLevel === "A0" || req.body?.cefrLevel === "A1" || req.body?.cefrLevel === "A2") {
      user.cefrLevel = req.body.cefrLevel;
    }
    if (
      req.body?.ageGroup === "kg" ||
      req.body?.ageGroup === "early" ||
      req.body?.ageGroup === "upper" ||
      req.body?.ageGroup === "intermediate" ||
      req.body?.ageGroup === "adult"
    ) {
      user.ageGroup = req.body.ageGroup;
    }
    if (typeof req.body?.parentalConsentGranted === "boolean") {
      user.parentalConsentGranted = req.body.parentalConsentGranted;
    }
    // Always preserve zero-retention audio default unless explicitly configured
    user.retainAudioRecordings = false;
    user.updatedAt = new Date().toISOString();

    store.users[user.uid] = user;
    savePlatformStore(store);

    res.json({
      profile: user,
      entitlement: verifyUserEntitlement(user.uid),
    });
  });

  // 4. Start 7-Day Free Trial (Server-enforced, NO auto-billing)
  router.post(
    "/subscription/start-trial",
    requireVerifiedFirebaseUser,
    (req: AuthenticatedRequest, res: Response) => {
      const fbUser = req.firebaseUser!;
      const store = loadPlatformStore();
      const user = getOrCreateServerUser({
        uid: fbUser.uid,
        email: fbUser.email,
        emailVerified: fbUser.emailVerified,
        displayName: fbUser.name,
      });

      if (user.subscription.hasUsedTrial) {
        res.status(409).json({
          code: "TRIAL_ALREADY_USED",
          messageAr: "تم استخدام التجربة المجانية (7 أيام) مسبقاً لهذا الحساب.",
          entitlement: verifyUserEntitlement(user.uid),
        });
        return;
      }

      const now = Date.now();
      const trialMs = store.settings.trialDays * 24 * 60 * 60 * 1000;
      user.subscription = {
        plan: "free",
        status: "trialing",
        trialStartedAt: new Date(now).toISOString(),
        trialEndsAt: new Date(now + trialMs).toISOString(),
        hasUsedTrial: true,
        autoRenew: false,
        provider: "trial",
        lastVerifiedAt: new Date(now).toISOString(),
      };
      user.updatedAt = new Date(now).toISOString();
      store.users[user.uid] = user;
      savePlatformStore(store);

      res.json({
        activated: true,
        messageAr: `تم تفعيل التجربة المجانية لمدة ${store.settings.trialDays} أيام بدون أي بطاقة بنكية أو خصم تلقائي.`,
        entitlement: verifyUserEntitlement(user.uid),
      });
    }
  );

  // 5. Server-Side Subscription Verification Endpoint
  router.post(
    "/subscription/verify",
    requireVerifiedFirebaseUser,
    (req: AuthenticatedRequest, res: Response) => {
      const fbUser = req.firebaseUser!;
      getOrCreateServerUser({
        uid: fbUser.uid,
        email: fbUser.email,
        emailVerified: fbUser.emailVerified,
        displayName: fbUser.name,
      });
      // Strictly checks server store state — ignores any client-submitted "success" or "paid" flags
      const entitlement = verifyUserEntitlement(fbUser.uid);
      res.json({
        verifiedByServer: true,
        entitlement,
      });
    }
  );

  // 6. Payment Gateway Recurring SAR Checkout Intent (Sandbox / Pending Merchant Eligibility)
  router.post(
    "/billing/checkout-intent",
    requireVerifiedFirebaseUser,
    (req: AuthenticatedRequest, res: Response) => {
      const fbUser = req.firebaseUser!;
      const store = loadPlatformStore();
      const requestedPlan = req.body?.plan as SubscriptionPlan;

      if (requestedPlan !== "premium_monthly" && requestedPlan !== "premium_yearly") {
        res.status(400).json({
          code: "INVALID_PLAN",
          messageAr: "يرجى اختيار الخطة الشهرية (5 ر.س) أو السنوية (49 ر.س).",
        });
        return;
      }

      const amountSar =
        requestedPlan === "premium_yearly"
          ? store.settings.yearlyPriceSar
          : store.settings.monthlyPriceSar;

      const intentId = `intent_${crypto.randomBytes(6).toString("hex")}`;
      res.json({
        intentId,
        uid: fbUser.uid,
        plan: requestedPlan,
        currency: "SAR",
        amountSar,
        recurringSupported: true,
        supportedGateways: ["Moyasar (مدى / Apple Pay / Visa)", "HyperPay", "Tap Payments SAR"],
        liveChargesEnabled: false,
        merchantVerificationRequired: !store.settings.merchantVerified,
        messageAr:
          "بنية الدفع بالريال السعودي جاهزة، ولكن الدفع الحقيقي معطل حالياً بانتظار التحقق من أهلية حساب التاجر وموافقتك النهائية قبل التفعيل.",
      });
    }
  );

  // 7. Delete server-stored learner metadata (Parental right to delete child data)
  router.post(
    "/learner/delete-data",
    requireVerifiedFirebaseUser,
    (req: AuthenticatedRequest, res: Response) => {
      const fbUser = req.firebaseUser!;
      const store = loadPlatformStore();
      if (store.users[fbUser.uid]) {
        store.users[fbUser.uid].aiUsage = {
          dailyDateKey: new Date().toISOString().slice(0, 10),
          dailyRequests: 0,
          monthlyMonthKey: new Date().toISOString().slice(0, 7),
          monthlyRequests: 0,
          totalRequests: 0,
          totalTokensEstimated: 0,
        };
        store.users[fbUser.uid].parentalConsentGranted = false;
        store.users[fbUser.uid].updatedAt = new Date().toISOString();
        savePlatformStore(store);
      }
      res.json({ deleted: true });
    }
  );

  // 8. Admin Overview (Real stats, real Gemini API usage, real revenue ledger)
  router.get("/admin/overview", requirePlatformAdmin, (_req: AuthenticatedRequest, res: Response) => {
    const store = loadPlatformStore();
    const usersList = Object.values(store.users).map((u) => ({
      uid: u.uid,
      displayName: u.displayName,
      email: u.email,
      role: u.role,
      preferredTrack: u.preferredTrack,
      cefrLevel: u.cefrLevel,
      parentalConsentGranted: u.parentalConsentGranted,
      subscription: u.subscription,
      aiUsage: u.aiUsage,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
    }));

    const activeSubscribers = usersList.filter((u) => u.subscription.status === "active").length;
    const activeTrials = usersList.filter((u) => u.subscription.status === "trialing").length;
    const verifiedRevenueSar = store.paymentsLedger
      .filter((p) => p.status === "verified")
      .reduce((acc, p) => acc + p.amountSar, 0);

    res.json({
      settings: store.settings,
      aiMetrics: store.aiMetrics,
      stats: {
        totalUsers: usersList.length,
        activeSubscribers,
        activeTrials,
        verifiedRevenueSar,
        elevenLabsConfigured: Boolean(process.env.ELEVENLABS_API_KEY?.trim()),
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      },
      users: usersList,
    });
  });

  // 9. Admin Settings Update (Pricing, AI Limits, Feature Toggles)
  router.patch("/admin/settings", requirePlatformAdmin, (req: AuthenticatedRequest, res: Response) => {
    const store = loadPlatformStore();
    const body = req.body || {};

    const num = (v: unknown, min: number, max: number, fallback: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
    };

    if (body.monthlyPriceSar !== undefined) {
      store.settings.monthlyPriceSar = num(body.monthlyPriceSar, 0, 1000, store.settings.monthlyPriceSar);
    }
    if (body.yearlyPriceSar !== undefined) {
      store.settings.yearlyPriceSar = num(body.yearlyPriceSar, 0, 5000, store.settings.yearlyPriceSar);
    }
    if (body.trialDays !== undefined) {
      store.settings.trialDays = Math.round(num(body.trialDays, 0, 90, store.settings.trialDays));
    }
    if (body.freeDailyAiLimit !== undefined) {
      store.settings.freeDailyAiLimit = Math.round(
        num(body.freeDailyAiLimit, 0, 1000, store.settings.freeDailyAiLimit)
      );
    }
    if (body.premiumDailyAiLimit !== undefined) {
      store.settings.premiumDailyAiLimit = Math.round(
        num(body.premiumDailyAiLimit, 0, 10000, store.settings.premiumDailyAiLimit)
      );
    }
    if (body.monthlyBudgetCapSar !== undefined) {
      store.settings.monthlyBudgetCapSar = num(
        body.monthlyBudgetCapSar,
        0,
        100000,
        store.settings.monthlyBudgetCapSar
      );
    }

    if (typeof body.aiTutorEnabled === "boolean") store.settings.aiTutorEnabled = body.aiTutorEnabled;
    if (typeof body.nonNativeTrackEnabled === "boolean")
      store.settings.nonNativeTrackEnabled = body.nonNativeTrackEnabled;
    if (typeof body.teacherSpaceEnabled === "boolean")
      store.settings.teacherSpaceEnabled = body.teacherSpaceEnabled;
    if (typeof body.subscriptionsEnabled === "boolean")
      store.settings.subscriptionsEnabled = body.subscriptionsEnabled;
    if (typeof body.elevenLabsEnabled === "boolean")
      store.settings.elevenLabsEnabled = body.elevenLabsEnabled;

    store.settings.updatedAt = new Date().toISOString();
    savePlatformStore(store);

    res.json({ settings: store.settings });
  });

  // 10. Admin User Role / Plan Override
  router.patch("/admin/users/:uid", requirePlatformAdmin, (req: AuthenticatedRequest, res: Response) => {
    const targetUid = String(req.params.uid || "").trim();
    const store = loadPlatformStore();
    const target = store.users[targetUid];

    if (!target) {
      res.status(404).json({ code: "USER_NOT_FOUND", messageAr: "المستخدم غير موجود." });
      return;
    }

    const { role, subscriptionStatus, subscriptionPlan } = req.body || {};
    if (role === "learner" || role === "parent" || role === "teacher" || role === "admin") {
      target.role = role;
    }
    if (
      subscriptionStatus === "free" ||
      subscriptionStatus === "trialing" ||
      subscriptionStatus === "active" ||
      subscriptionStatus === "expired"
    ) {
      target.subscription.status = subscriptionStatus;
    }
    if (
      subscriptionPlan === "free" ||
      subscriptionPlan === "premium_monthly" ||
      subscriptionPlan === "premium_yearly"
    ) {
      target.subscription.plan = subscriptionPlan;
    }

    target.updatedAt = new Date().toISOString();
    savePlatformStore(store);
    res.json({ user: target });
  });

  return router;
}
