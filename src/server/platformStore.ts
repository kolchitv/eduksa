import fs from "fs";
import path from "path";

export type PlatformRole = "learner" | "parent" | "teacher" | "admin";
export type SubscriptionPlan = "free" | "premium_monthly" | "premium_yearly";
export type SubscriptionStatus = "free" | "trialing" | "active" | "expired";

export interface PlatformSettingsRecord {
  monthlyPriceSar: number;
  yearlyPriceSar: number;
  trialDays: number;
  freeDailyAiLimit: number;
  premiumDailyAiLimit: number;
  monthlyBudgetCapSar: number;
  aiTutorEnabled: boolean;
  nonNativeTrackEnabled: boolean;
  teacherSpaceEnabled: boolean;
  subscriptionsEnabled: boolean;
  elevenLabsEnabled: boolean;
  paymentGatewayMode: "sandbox_pending_merchant";
  merchantVerified: boolean;
  updatedAt: string;
}

export interface ServerUserRecord {
  uid: string;
  email: string;
  displayName: string;
  role: PlatformRole;
  preferredTrack: "saudi" | "non_native" | "teacher";
  cefrLevel: "A0" | "A1" | "A2";
  ageGroup: "kg" | "early" | "upper" | "intermediate" | "adult";
  parentUid: string;
  parentalConsentGranted: boolean;
  retainAudioRecordings: boolean;
  subscription: {
    plan: SubscriptionPlan;
    status: SubscriptionStatus;
    trialStartedAt: string | null;
    trialEndsAt: string | null;
    hasUsedTrial: boolean;
    autoRenew: false;
    provider: "none" | "trial" | "moyasar_sar_scaffold";
    lastVerifiedAt: string;
  };
  aiUsage: {
    dailyDateKey: string;
    dailyRequests: number;
    monthlyMonthKey: string;
    monthlyRequests: number;
    totalRequests: number;
    totalTokensEstimated: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PaymentLedgerEntry {
  id: string;
  uid: string;
  plan: SubscriptionPlan;
  amountSar: number;
  status: "sandbox_intent" | "verified";
  createdAt: string;
}

export interface PlatformStoreState {
  settings: PlatformSettingsRecord;
  users: Record<string, ServerUserRecord>;
  aiMetrics: {
    todayDateKey: string;
    todayRequests: number;
    monthKey: string;
    monthRequests: number;
    totalRequests: number;
    totalTokensEstimated: number;
    estimatedCostSar: number;
    localZeroCostCalls: number;
  };
  paymentsLedger: PaymentLedgerEntry[];
}

export const BOOTSTRAP_ADMIN_EMAIL = "saidkolchi@gmail.com";

const DATA_DIR = path.join(process.cwd(), ".data");
const STORE_PATH = path.join(DATA_DIR, "arabicksa-platform.json");

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

function createDefaultState(): PlatformStoreState {
  return {
    settings: {
      monthlyPriceSar: 5,
      yearlyPriceSar: 49,
      trialDays: 7,
      freeDailyAiLimit: 12,
      premiumDailyAiLimit: 120,
      monthlyBudgetCapSar: 50,
      aiTutorEnabled: true,
      nonNativeTrackEnabled: true,
      teacherSpaceEnabled: true,
      subscriptionsEnabled: true,
      elevenLabsEnabled: true,
      paymentGatewayMode: "sandbox_pending_merchant",
      merchantVerified: false,
      updatedAt: new Date().toISOString(),
    },
    users: {},
    aiMetrics: {
      todayDateKey: getTodayKey(),
      todayRequests: 0,
      monthKey: getMonthKey(),
      monthRequests: 0,
      totalRequests: 0,
      totalTokensEstimated: 0,
      estimatedCostSar: 0,
      localZeroCostCalls: 0,
    },
    paymentsLedger: [],
  };
}

let cachedState: PlatformStoreState | null = null;

export function loadPlatformStore(): PlatformStoreState {
  if (cachedState) return cachedState;

  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      const parsed = JSON.parse(raw) as Partial<PlatformStoreState>;
      const base = createDefaultState();
      cachedState = {
        settings: { ...base.settings, ...(parsed.settings || {}), paymentGatewayMode: "sandbox_pending_merchant" },
        users: parsed.users && typeof parsed.users === "object" ? parsed.users : {},
        aiMetrics: { ...base.aiMetrics, ...(parsed.aiMetrics || {}) },
        paymentsLedger: Array.isArray(parsed.paymentsLedger) ? parsed.paymentsLedger : [],
      };
      return cachedState;
    }
  } catch {
    // Fallback cleanly to default state
  }

  cachedState = createDefaultState();
  return cachedState;
}

export function savePlatformStore(state: PlatformStoreState): void {
  cachedState = state;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), "utf8");
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error("Platform store write error:", err instanceof Error ? err.message : "unknown");
  }
}

export function getOrCreateServerUser(params: {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
}): ServerUserRecord {
  const store = loadPlatformStore();
  const today = getTodayKey();
  const month = getMonthKey();
  const nowIso = new Date().toISOString();
  const isBootstrapAdmin =
    params.emailVerified && params.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;

  let user = store.users[params.uid];
  if (!user) {
    user = {
      uid: params.uid,
      email: params.email,
      displayName: params.displayName || "متعلم لُغَتِي",
      role: isBootstrapAdmin ? "admin" : "learner",
      preferredTrack: "saudi",
      cefrLevel: "A0",
      ageGroup: "early",
      parentUid: "",
      parentalConsentGranted: false,
      retainAudioRecordings: false,
      subscription: {
        plan: "free",
        status: "free",
        trialStartedAt: null,
        trialEndsAt: null,
        hasUsedTrial: false,
        autoRenew: false,
        provider: "none",
        lastVerifiedAt: nowIso,
      },
      aiUsage: {
        dailyDateKey: today,
        dailyRequests: 0,
        monthlyMonthKey: month,
        monthlyRequests: 0,
        totalRequests: 0,
        totalTokensEstimated: 0,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.users[params.uid] = user;
    savePlatformStore(store);
  } else {
    let changed = false;
    if (isBootstrapAdmin && user.role !== "admin") {
      user.role = "admin";
      changed = true;
    }
    if (user.aiUsage.dailyDateKey !== today) {
      user.aiUsage.dailyDateKey = today;
      user.aiUsage.dailyRequests = 0;
      changed = true;
    }
    if (user.aiUsage.monthlyMonthKey !== month) {
      user.aiUsage.monthlyMonthKey = month;
      user.aiUsage.monthlyRequests = 0;
      changed = true;
    }
    if (changed) {
      user.updatedAt = nowIso;
      savePlatformStore(store);
    }
  }

  return user;
}

export interface VerifiedEntitlement {
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  isPremiumActive: boolean;
  isTrialActive: boolean;
  trialDaysRemaining: number;
  hasUsedTrial: boolean;
  autoRenew: false;
  dailyAiLimit: number;
  dailyAiUsed: number;
  dailyAiRemaining: number;
  verifiedAt: string;
}

/**
 * Authoritative server-side subscription verification.
 * Evaluates 7-day trial expiration strictly against server clock with zero automatic billing.
 */
export function verifyUserEntitlement(uid: string): VerifiedEntitlement {
  const store = loadPlatformStore();
  const user = store.users[uid];
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  if (!user) {
    return {
      plan: "free",
      status: "free",
      isPremiumActive: false,
      isTrialActive: false,
      trialDaysRemaining: 0,
      hasUsedTrial: false,
      autoRenew: false,
      dailyAiLimit: store.settings.freeDailyAiLimit,
      dailyAiUsed: 0,
      dailyAiRemaining: store.settings.freeDailyAiLimit,
      verifiedAt: nowIso,
    };
  }

  const today = getTodayKey();
  if (user.aiUsage.dailyDateKey !== today) {
    user.aiUsage.dailyDateKey = today;
    user.aiUsage.dailyRequests = 0;
  }

  let status = user.subscription.status;
  let isTrialActive = false;
  let trialDaysRemaining = 0;

  if (status === "trialing" && user.subscription.trialEndsAt) {
    const endMs = Date.parse(user.subscription.trialEndsAt);
    if (Number.isFinite(endMs) && endMs > now) {
      isTrialActive = true;
      trialDaysRemaining = Math.max(1, Math.ceil((endMs - now) / (24 * 60 * 60 * 1000)));
    } else {
      // Trial expired without auto-charging
      status = "expired";
      user.subscription.status = "expired";
      user.subscription.plan = "free";
    }
  }

  const isPaidActive =
    status === "active" &&
    (user.subscription.plan === "premium_monthly" || user.subscription.plan === "premium_yearly");

  const isAdminUser = user.role === "admin";
  const isPremiumActive = isPaidActive || isTrialActive || isAdminUser;

  const dailyAiLimit = isPremiumActive
    ? store.settings.premiumDailyAiLimit
    : store.settings.freeDailyAiLimit;

  const dailyAiUsed = user.aiUsage.dailyRequests;
  const dailyAiRemaining = Math.max(0, dailyAiLimit - dailyAiUsed);

  user.subscription.lastVerifiedAt = nowIso;
  savePlatformStore(store);

  return {
    plan: isPaidActive ? user.subscription.plan : "free",
    status,
    isPremiumActive,
    isTrialActive,
    trialDaysRemaining,
    hasUsedTrial: user.subscription.hasUsedTrial,
    autoRenew: false,
    dailyAiLimit,
    dailyAiUsed,
    dailyAiRemaining,
    verifiedAt: nowIso,
  };
}

export function checkAndConsumeAiQuota(params: {
  uid?: string | null;
  estimatedTokens?: number;
}): { allowed: boolean; reasonAr?: string; remainingDaily?: number } {
  const store = loadPlatformStore();
  const today = getTodayKey();
  const month = getMonthKey();

  if (store.aiMetrics.todayDateKey !== today) {
    store.aiMetrics.todayDateKey = today;
    store.aiMetrics.todayRequests = 0;
  }
  if (store.aiMetrics.monthKey !== month) {
    store.aiMetrics.monthKey = month;
    store.aiMetrics.monthRequests = 0;
    store.aiMetrics.estimatedCostSar = 0;
  }

  if (!store.settings.aiTutorEnabled) {
    return {
      allowed: false,
      reasonAr: "ميزة المعلم الذكي متوقفة مؤقتاً من لوحة إدارة المنصة.",
    };
  }

  if (store.aiMetrics.estimatedCostSar >= store.settings.monthlyBudgetCapSar) {
    return {
      allowed: false,
      reasonAr: "تم الوصول إلى سقف الميزانية الشهرية المحدد للذكاء الاصطناعي لحماية التكاليف.",
    };
  }

  let remainingDaily = store.settings.freeDailyAiLimit;
  if (params.uid) {
    const ent = verifyUserEntitlement(params.uid);
    if (ent.dailyAiRemaining <= 0) {
      return {
        allowed: false,
        reasonAr: ent.isPremiumActive
          ? "وصلت إلى الحد اليومي العالي لاستخدام المعلم الذكي لهذا اليوم. جرّب الأنشطة المحلية المتوفرة بدون حدود!"
          : "انتهت حصتك اليومية في الخطة المجانية. يمكنك تفعيل التجربة المجانية 7 أيام أو استخدام التدريبات المحلية.",
        remainingDaily: 0,
      };
    }
    const u = store.users[params.uid];
    if (u) {
      u.aiUsage.dailyRequests += 1;
      u.aiUsage.monthlyRequests += 1;
      u.aiUsage.totalRequests += 1;
      u.aiUsage.totalTokensEstimated += params.estimatedTokens ?? 450;
      u.updatedAt = new Date().toISOString();
      remainingDaily = Math.max(0, ent.dailyAiLimit - u.aiUsage.dailyRequests);
    }
  } else {
    // Guest strict global throttle: reuse free cap across anonymous bursts
    if (store.aiMetrics.todayRequests >= 250) {
      return {
        allowed: false,
        reasonAr: "يرجى تسجيل الدخول بحسابك للمتابعة مع المعلم الذكي.",
        remainingDaily: 0,
      };
    }
  }

  const tokens = params.estimatedTokens ?? 450;
  // Economical Gemini 4 Hydrogen estimate (~0.0015 SAR per 1k tokens blended)
  const addedCostSar = Number(((tokens / 1000) * 0.0015).toFixed(6));

  store.aiMetrics.todayRequests += 1;
  store.aiMetrics.monthRequests += 1;
  store.aiMetrics.totalRequests += 1;
  store.aiMetrics.totalTokensEstimated += tokens;
  store.aiMetrics.estimatedCostSar = Number(
    (store.aiMetrics.estimatedCostSar + addedCostSar).toFixed(4)
  );

  savePlatformStore(store);
  return { allowed: true, remainingDaily };
}

export function recordLocalZeroCostActivity(): void {
  const store = loadPlatformStore();
  store.aiMetrics.localZeroCostCalls += 1;
  savePlatformStore(store);
}
