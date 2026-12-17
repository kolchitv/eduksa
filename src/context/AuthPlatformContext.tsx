import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  ADMIN_EMAIL,
  auth,
  isVerifiedAdminUser,
  signInAdminWithGoogle,
  signOutFirebase,
} from '../firebase';
import {
  deleteAllChildLearningData,
  EMPTY_LEARNER_PROGRESS,
  fetchLearnerProgressDoc,
  fetchRecentActivityLogs,
  fetchUserProfileDoc,
  recordActivityAndProgress,
  upsertUserProfileDoc,
} from '../services/firestorePlatformService';
import {
  ActivityLogDoc,
  AgeGroup,
  CefrLevel,
  EducationalTrack,
  LearnerProgressDoc,
  PlatformPlanInfo,
  PlatformRole,
  PlatformSettings,
  UserProfileDoc,
  VerifiedEntitlement,
} from '../types/platform';

const DEFAULT_SETTINGS: PlatformSettings = {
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
  paymentGatewayMode: 'sandbox_pending_merchant',
  merchantVerified: false,
  updatedAt: '',
};

const DEFAULT_ENTITLEMENT: VerifiedEntitlement = {
  plan: 'free',
  status: 'free',
  isPremiumActive: false,
  isTrialActive: false,
  trialDaysRemaining: 0,
  hasUsedTrial: false,
  autoRenew: false,
  dailyAiLimit: 12,
  dailyAiUsed: 0,
  dailyAiRemaining: 12,
  verifiedAt: '',
};

interface AuthPlatformContextValue {
  isAuthReady: boolean;
  firebaseUser: User | null;
  isAdmin: boolean;
  profile: UserProfileDoc | null;
  progress: LearnerProgressDoc;
  activityLogs: ActivityLogDoc[];
  entitlement: VerifiedEntitlement;
  platformSettings: PlatformSettings;
  plans: PlatformPlanInfo[];
  loadingProfile: boolean;
  authError: string | null;
  isAuthModalOpen: boolean;
  isPricingModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  openPricingModal: () => void;
  closePricingModal: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  refreshPlatformConfig: () => Promise<void>;
  refreshUserState: () => Promise<void>;
  updateRoleAndProfile: (updates: {
    displayName?: string;
    role?: Exclude<PlatformRole, 'admin'>;
    preferredTrack?: EducationalTrack;
    cefrLevel?: CefrLevel;
    ageGroup?: AgeGroup;
    parentalConsentGranted?: boolean;
  }) => Promise<void>;
  recordLearningActivity: (
    entry: Omit<ActivityLogDoc, 'id' | 'uid' | 'createdAt'>
  ) => Promise<void>;
  deleteChildData: () => Promise<void>;
  startFreeTrial: () => Promise<{ activated: boolean; messageAr: string }>;
  verifySubscription: () => Promise<VerifiedEntitlement>;
  requestCheckoutIntent: (plan: 'premium_monthly' | 'premium_yearly') => Promise<{
    intentId?: string;
    amountSar?: number;
    currency?: string;
    liveChargesEnabled?: boolean;
    merchantVerificationRequired?: boolean;
    supportedGateways?: string[];
    messageAr: string;
  }>;
}

const AuthPlatformContext = createContext<AuthPlatformContextValue | null>(null);

export const AuthPlatformProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [progress, setProgress] = useState<LearnerProgressDoc>(() => EMPTY_LEARNER_PROGRESS('guest'));
  const [activityLogs, setActivityLogs] = useState<ActivityLogDoc[]>([]);
  const [entitlement, setEntitlement] = useState<VerifiedEntitlement>(DEFAULT_ENTITLEMENT);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS);
  const [plans, setPlans] = useState<PlatformPlanInfo[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isPricingModalOpen, setIsPricingModalOpen] = useState(false);

  const isAdmin = isVerifiedAdminUser(firebaseUser) || profile?.role === 'admin';

  const refreshPlatformConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/platform/config');
      if (res.ok) {
        const data = await res.json();
        if (data.settings) setPlatformSettings(data.settings);
        if (Array.isArray(data.plans)) setPlans(data.plans);
      }
    } catch {
      // Offline / network fallback keeps default non-PII settings
    }
  }, []);

  const syncSignedInUser = useCallback(async (user: User) => {
    setLoadingProfile(true);
    setAuthError(null);
    try {
      const token = await user.getIdToken();
      let serverProfile: any = null;
      let serverEntitlement: VerifiedEntitlement | null = null;

      try {
        const res = await fetch('/api/platform/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          serverProfile = data.profile;
          serverEntitlement = data.entitlement;
        }
      } catch {
        // Server unavailable fallback
      }

      if (serverEntitlement) {
        setEntitlement(serverEntitlement);
      }

      let fsProfile = await fetchUserProfileDoc(user.uid);
      const isBootstrapAdmin =
        Boolean(user.emailVerified) && user.email?.toLowerCase() === ADMIN_EMAIL;

      if (!fsProfile) {
        const initialProfile: Omit<UserProfileDoc, 'uid' | 'createdAt' | 'updatedAt'> = {
          email: user.email || '',
          displayName: user.displayName || serverProfile?.displayName || 'متعلم Arabicksa',
          role: isBootstrapAdmin ? 'admin' : (serverProfile?.role || 'learner'),
          preferredTrack: serverProfile?.preferredTrack || 'saudi',
          cefrLevel: serverProfile?.cefrLevel || 'A0',
          ageGroup: serverProfile?.ageGroup || 'early',
          parentUid: '',
          parentalConsentGranted: false,
          retainAudioRecordings: false,
          subscriptionPlan: serverEntitlement?.plan || 'free',
          subscriptionStatus: serverEntitlement?.status || 'free',
          trialEndsAt: '',
        };
        await upsertUserProfileDoc(user.uid, initialProfile, true);
        fsProfile = { ...initialProfile, uid: user.uid };
      }

      setProfile(fsProfile);

      const [fsProgress, fsLogs] = await Promise.all([
        fetchLearnerProgressDoc(user.uid),
        fetchRecentActivityLogs(user.uid, 25),
      ]);
      setProgress(fsProgress);
      setActivityLogs(fsLogs);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذر تحميل بيانات الحساب';
      setAuthError(msg);
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    refreshPlatformConfig();
  }, [refreshPlatformConfig]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setIsAuthReady(true);
      if (user) {
        await syncSignedInUser(user);
      } else {
        setProfile(null);
        setProgress(EMPTY_LEARNER_PROGRESS('guest'));
        setActivityLogs([]);
        setEntitlement(DEFAULT_ENTITLEMENT);
      }
    });
    return () => unsub();
  }, [syncSignedInUser]);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInAdminWithGoogle();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذر تسجيل الدخول عبر Google.';
      setAuthError(msg);
      throw err;
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOutFirebase();
    setProfile(null);
    setProgress(EMPTY_LEARNER_PROGRESS('guest'));
    setActivityLogs([]);
    setEntitlement(DEFAULT_ENTITLEMENT);
  }, []);

  const refreshUserState = useCallback(async () => {
    if (auth.currentUser) {
      await syncSignedInUser(auth.currentUser);
    }
  }, [syncSignedInUser]);

  const updateRoleAndProfile = useCallback(
    async (updates: {
      displayName?: string;
      role?: Exclude<PlatformRole, 'admin'>;
      preferredTrack?: EducationalTrack;
      cefrLevel?: CefrLevel;
      ageGroup?: AgeGroup;
      parentalConsentGranted?: boolean;
    }) => {
      if (!auth.currentUser) throw new Error('يجب تسجيل الدخول أولاً.');
      const token = await auth.currentUser.getIdToken();

      const res = await fetch('/api/platform/profile/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(updates),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.messageAr || 'تعذر حفظ بيانات الحساب.');
      }

      const isBootstrapAdmin =
        Boolean(auth.currentUser.emailVerified) &&
        auth.currentUser.email?.toLowerCase() === ADMIN_EMAIL;

      const mergedRole: PlatformRole = isBootstrapAdmin
        ? 'admin'
        : updates.role || profile?.role || 'learner';

      const nextProfile: Omit<UserProfileDoc, 'uid' | 'createdAt' | 'updatedAt'> = {
        email: auth.currentUser.email || profile?.email || '',
        displayName:
          updates.displayName ?? profile?.displayName ?? auth.currentUser.displayName ?? 'متعلم Arabicksa',
        role: mergedRole,
        preferredTrack: updates.preferredTrack ?? profile?.preferredTrack ?? 'saudi',
        cefrLevel: updates.cefrLevel ?? profile?.cefrLevel ?? 'A0',
        ageGroup: updates.ageGroup ?? profile?.ageGroup ?? 'early',
        parentUid: profile?.parentUid ?? '',
        parentalConsentGranted:
          updates.parentalConsentGranted ?? profile?.parentalConsentGranted ?? false,
        retainAudioRecordings: false,
        subscriptionPlan: data.entitlement?.plan || entitlement.plan,
        subscriptionStatus: data.entitlement?.status || entitlement.status,
        trialEndsAt: data.profile?.subscription?.trialEndsAt || '',
      };

      await upsertUserProfileDoc(auth.currentUser.uid, nextProfile, !profile);
      setProfile({ ...nextProfile, uid: auth.currentUser.uid });
      if (data.entitlement) setEntitlement(data.entitlement);
    },
    [entitlement.plan, entitlement.status, profile]
  );

  const recordLearningActivity = useCallback(
    async (entry: Omit<ActivityLogDoc, 'id' | 'uid' | 'createdAt'>) => {
      if (!entry.usedGeminiApi) {
        fetch('/api/tutor/local-activity', { method: 'POST' }).catch(() => {});
      }

      if (!auth.currentUser) {
        // Anonymous browser session: do not claim fake persisted DB progress
        return;
      }

      const nextProgress = await recordActivityAndProgress(
        auth.currentUser.uid,
        entry,
        progress,
        {
          parentUid: profile?.parentUid || '',
          learnerName: profile?.displayName || auth.currentUser.displayName || 'متعلم Arabicksa',
          cefrLevel: profile?.cefrLevel || 'A1',
        }
      );
      setProgress(nextProgress);
      const updatedLogs = await fetchRecentActivityLogs(auth.currentUser.uid, 25);
      setActivityLogs(updatedLogs);
    },
    [progress]
  );

  const deleteChildData = useCallback(async () => {
    if (!auth.currentUser) return;
    const token = await auth.currentUser.getIdToken();
    await deleteAllChildLearningData(auth.currentUser.uid);
    await fetch('/api/platform/learner/delete-data', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    setProgress(EMPTY_LEARNER_PROGRESS(auth.currentUser.uid));
    setActivityLogs([]);
    if (profile) {
      await upsertUserProfileDoc(
        auth.currentUser.uid,
        {
          ...profile,
          parentalConsentGranted: false,
          retainAudioRecordings: false,
        },
        false
      );
      setProfile({ ...profile, parentalConsentGranted: false });
    }
  }, [profile]);

  const startFreeTrial = useCallback(async () => {
    if (!auth.currentUser) {
      return { activated: false, messageAr: 'يرجى تسجيل الدخول أولاً لتفعيل التجربة المجانية.' };
    }
    const token = await auth.currentUser.getIdToken();
    const res = await fetch('/api/platform/subscription/start-trial', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (data.entitlement) {
      setEntitlement(data.entitlement);
    }
    return {
      activated: Boolean(data.activated),
      messageAr: data.messageAr || (res.ok ? 'تم تفعيل التجربة.' : 'تعذر تفعيل التجربة.'),
    };
  }, []);

  const verifySubscription = useCallback(async (): Promise<VerifiedEntitlement> => {
    if (!auth.currentUser) return DEFAULT_ENTITLEMENT;
    const token = await auth.currentUser.getIdToken();
    const res = await fetch('/api/platform/subscription/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (data.entitlement) {
      setEntitlement(data.entitlement);
      return data.entitlement;
    }
    return entitlement;
  }, [entitlement]);

  const requestCheckoutIntent = useCallback(
    async (plan: 'premium_monthly' | 'premium_yearly') => {
      if (!auth.currentUser) {
        return { messageAr: 'يرجى تسجيل الدخول بحسابك أولاً قبل طلب الاشتراك.' };
      }
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/platform/billing/checkout-intent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ plan }),
      });
      return res.json();
    },
    []
  );

  return (
    <AuthPlatformContext.Provider
      value={{
        isAuthReady,
        firebaseUser,
        isAdmin,
        profile,
        progress,
        activityLogs,
        entitlement,
        platformSettings,
        plans,
        loadingProfile,
        authError,
        isAuthModalOpen,
        isPricingModalOpen,
        openAuthModal: () => setIsAuthModalOpen(true),
        closeAuthModal: () => setIsAuthModalOpen(false),
        openPricingModal: () => setIsPricingModalOpen(true),
        closePricingModal: () => setIsPricingModalOpen(false),
        signInWithGoogle,
        signOutUser,
        getIdToken,
        refreshPlatformConfig,
        refreshUserState,
        updateRoleAndProfile,
        recordLearningActivity,
        deleteChildData,
        startFreeTrial,
        verifySubscription,
        requestCheckoutIntent,
      }}
    >
      {children}
    </AuthPlatformContext.Provider>
  );
};

export function useAuthPlatform(): AuthPlatformContextValue {
  const ctx = useContext(AuthPlatformContext);
  if (!ctx) {
    throw new Error('useAuthPlatform must be used within AuthPlatformProvider');
  }
  return ctx;
}
