export type PlatformRole = 'learner' | 'parent' | 'teacher' | 'admin';
export type SubscriptionPlan = 'free' | 'premium_monthly' | 'premium_yearly';
export type SubscriptionStatus = 'free' | 'trialing' | 'active' | 'expired';
export type EducationalTrack = 'saudi' | 'non_native' | 'teacher';
export type CefrLevel = 'A0' | 'A1' | 'A2';
export type AgeGroup = 'kg' | 'early' | 'upper' | 'intermediate' | 'adult';

export interface UserProfileDoc {
  uid: string;
  email: string;
  displayName: string;
  role: PlatformRole;
  preferredTrack: EducationalTrack;
  cefrLevel: CefrLevel;
  ageGroup: AgeGroup;
  parentUid: string;
  parentalConsentGranted: boolean;
  retainAudioRecordings: boolean;
  subscriptionPlan: SubscriptionPlan;
  subscriptionStatus: SubscriptionStatus;
  trialEndsAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActivityLogDoc {
  id?: string;
  uid: string;
  activityType:
    | 'shadowing'
    | 'conversation'
    | 'reading_aloud'
    | 'syllables'
    | 'vowels_drills'
    | 'minimal_pairs'
    | 'fluency'
    | 'dictation'
    | 'diagnostic'
    | 'support_plan'
    | 'non_native'
    | 'review_words';
  track: EducationalTrack;
  titleAr: string;
  scorePercent: number;
  durationMinutes: number;
  difficultWords: string[];
  masteredWords: string[];
  weakSkills: string[];
  usedGeminiApi: boolean;
  createdAt?: unknown;
}

export interface LearnerProgressDoc {
  uid: string;
  dailyStudyMinutes: number;
  weeklyMinutes: number[]; // 7 days [Sun..Sat or recent 7]
  totalSessions: number;
  masteredLetters: string[];
  masteredWords: string[];
  difficultWords: string[];
  readingDifficulties: string[];
  dictationScores: number[];
  dictationAverage: number;
  skillsNeedingSupport: string[];
  recommendedActivities: string[];
  acquiredSkills?: string[];
  lastActivityAt?: unknown;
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

export interface PlatformSettings {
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
  paymentGatewayMode: 'sandbox_pending_merchant';
  merchantVerified: boolean;
  updatedAt: string;
}

export interface PlatformPlanInfo {
  id: SubscriptionPlan;
  nameAr: string;
  priceSar: number;
  billingCycle: 'forever' | 'monthly' | 'yearly';
  trialDays?: number;
  dailyAiLimit: number;
}
