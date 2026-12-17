import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  auth,
  isVerifiedAdminUser,
  signInAdminWithGoogle,
  signOutFirebase,
} from '../firebase';
import {
  ElevenLabsApiError,
  ElevenLabsStatus,
  ElevenLabsStudioRequest,
  ElevenLabsSubscription,
  ElevenLabsVoice,
} from '../types/elevenlabs';

interface ElevenLabsContextValue {
  isOpen: boolean;
  request: ElevenLabsStudioRequest | null;
  openStudio: (req: ElevenLabsStudioRequest) => void;
  closeStudio: () => void;

  // Server-side admin passcode auth & API status
  status: ElevenLabsStatus;
  statusLoading: boolean;
  refreshStatus: () => Promise<void>;
  claimAdminPasscode: (passcode: string) => Promise<{ ok: boolean; error?: ElevenLabsApiError }>;
  loginWithPasscode: (passcode: string) => Promise<{ ok: boolean; error?: ElevenLabsApiError }>;
  logoutAdmin: () => Promise<void>;

  // ElevenLabs account voices & live credits
  voices: ElevenLabsVoice[];
  voicesLoading: boolean;
  voicesError: ElevenLabsApiError | null;
  loadVoices: (force?: boolean) => Promise<void>;

  subscription: ElevenLabsSubscription | null;
  subscriptionLoading: boolean;
  subscriptionError: ElevenLabsApiError | null;
  loadSubscription: () => Promise<void>;

  // Authorized fetch helper (passes Bearer session token + HttpOnly cookie)
  authorizedFetch: (url: string, init?: RequestInit) => Promise<Response>;

  // Firebase Admin Auth (for cloud writes to Firestore)
  firebaseUser: User | null;
  isFirebaseAdmin: boolean;
  firebaseAuthLoading: boolean;
  signInFirebaseAdmin: () => Promise<void>;
  signOutFirebaseAdmin: () => Promise<void>;
}

const ElevenLabsContext = createContext<ElevenLabsContextValue | null>(null);

export const ElevenLabsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [request, setRequest] = useState<ElevenLabsStudioRequest | null>(null);

  const [status, setStatus] = useState<ElevenLabsStatus>({
    configured: false,
    authMode: 'claim_required',
    isAuthenticated: false,
  });
  const [statusLoading, setStatusLoading] = useState(false);

  // In-memory session token fallback (never written to localStorage) for cross-site iframe cookie compatibility
  const sessionTokenRef = useRef<string | null>(null);

  const [voices, setVoices] = useState<ElevenLabsVoice[]>([]);
  const [voicesLoading, setVoicesLoading] = useState(false);
  const [voicesError, setVoicesError] = useState<ElevenLabsApiError | null>(null);

  const [subscription, setSubscription] = useState<ElevenLabsSubscription | null>(null);
  const [subscriptionLoading, setSubscriptionLoading] = useState(false);
  const [subscriptionError, setSubscriptionError] = useState<ElevenLabsApiError | null>(null);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseAuthLoading, setFirebaseAuthLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setFirebaseAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const authorizedFetch = useCallback(async (url: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers || {});
    if (sessionTokenRef.current) {
      headers.set('Authorization', `Bearer ${sessionTokenRef.current}`);
    }
    return fetch(url, {
      ...init,
      credentials: 'include',
      headers,
    });
  }, []);

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await authorizedFetch('/api/elevenlabs/status');
      if (res.ok) {
        const data = await res.json();
        setStatus({
          configured: Boolean(data.configured),
          authMode: data.authMode || 'claim_required',
          isAuthenticated: Boolean(data.isAuthenticated),
        });
      }
    } catch {
      // Keep previous status if server is momentarily unavailable
    } finally {
      setStatusLoading(false);
    }
  }, [authorizedFetch]);

  const loadVoices = useCallback(
    async (force = false) => {
      if (!force && voices.length > 0) return;
      setVoicesLoading(true);
      setVoicesError(null);
      try {
        const res = await authorizedFetch('/api/elevenlabs/voices');
        const data = await res.json();
        if (!res.ok) {
          setVoicesError({
            code: data.code || 'VOICES_ERROR',
            messageAr: data.messageAr || 'تعذر جلب قائمة أصوات ElevenLabs.',
            messageEn: data.messageEn || 'Failed to load ElevenLabs voices.',
          });
          if (res.status === 401 && data.code === 'UNAUTHORIZED') {
            setStatus((prev) => ({ ...prev, isAuthenticated: false }));
          }
          return;
        }
        setVoices(Array.isArray(data.voices) ? data.voices : []);
      } catch {
        setVoicesError({
          code: 'NETWORK_ERROR',
          messageAr: 'تعذر الاتصال بالخادم لجلب أصوات ElevenLabs.',
          messageEn: 'Network error while fetching voices.',
        });
      } finally {
        setVoicesLoading(false);
      }
    },
    [authorizedFetch, voices.length]
  );

  const loadSubscription = useCallback(async () => {
    setSubscriptionLoading(true);
    setSubscriptionError(null);
    try {
      const res = await authorizedFetch('/api/elevenlabs/subscription');
      const data = await res.json();
      if (!res.ok) {
        setSubscriptionError({
          code: data.code || 'SUBSCRIPTION_ERROR',
          messageAr: data.messageAr || 'تعذر جلب رصيد حساب ElevenLabs.',
          messageEn: data.messageEn || 'Failed to fetch credit balance.',
        });
        return;
      }
      setSubscription(data);
    } catch {
      setSubscriptionError({
        code: 'NETWORK_ERROR',
        messageAr: 'تعذر الاتصال بالخادم لفحص رصيد ElevenLabs.',
        messageEn: 'Network error while checking subscription credits.',
      });
    } finally {
      setSubscriptionLoading(false);
    }
  }, [authorizedFetch]);

  const claimAdminPasscode = useCallback(
    async (passcode: string) => {
      try {
        const res = await fetch('/api/elevenlabs/auth/claim', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode }),
        });
        const data = await res.json();
        if (!res.ok) {
          return {
            ok: false,
            error: {
              code: data.code || 'CLAIM_FAILED',
              messageAr: data.messageAr || 'تعذر تعيين رمز المشرف.',
              messageEn: data.messageEn || 'Failed to set admin passcode.',
            },
          };
        }
        if (typeof data.sessionToken === 'string') {
          sessionTokenRef.current = data.sessionToken;
        }
        setStatus((prev) => ({
          ...prev,
          authMode: data.authMode || 'claimed',
          isAuthenticated: true,
        }));
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: {
            code: 'NETWORK_ERROR',
            messageAr: 'تعذر الاتصال بالخادم.',
            messageEn: 'Network error.',
          },
        };
      }
    },
    []
  );

  const loginWithPasscode = useCallback(
    async (passcode: string) => {
      try {
        const res = await fetch('/api/elevenlabs/auth/login', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode }),
        });
        const data = await res.json();
        if (!res.ok) {
          return {
            ok: false,
            error: {
              code: data.code || 'LOGIN_FAILED',
              messageAr: data.messageAr || 'رمز المشرف غير صحيح.',
              messageEn: data.messageEn || 'Invalid admin passcode.',
            },
          };
        }
        if (typeof data.sessionToken === 'string') {
          sessionTokenRef.current = data.sessionToken;
        }
        setStatus((prev) => ({
          ...prev,
          authMode: data.authMode || prev.authMode,
          isAuthenticated: true,
        }));
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: {
            code: 'NETWORK_ERROR',
            messageAr: 'تعذر الاتصال بالخادم لتسجيل الدخول.',
            messageEn: 'Network error while logging in.',
          },
        };
      }
    },
    []
  );

  const logoutAdmin = useCallback(async () => {
    try {
      await authorizedFetch('/api/elevenlabs/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    } finally {
      sessionTokenRef.current = null;
      setVoices([]);
      setSubscription(null);
      setVoicesError(null);
      setSubscriptionError(null);
      setStatus((prev) => ({ ...prev, isAuthenticated: false }));
    }
  }, [authorizedFetch]);

  const signInFirebaseAdmin = useCallback(async () => {
    await signInAdminWithGoogle();
  }, []);

  const signOutFirebaseAdmin = useCallback(async () => {
    await signOutFirebase();
  }, []);

  const openStudio = useCallback(
    (req: ElevenLabsStudioRequest) => {
      setRequest(req);
      setIsOpen(true);
      refreshStatus();
    },
    [refreshStatus]
  );

  const closeStudio = useCallback(() => {
    setIsOpen(false);
  }, []);

  // Automatically load voices and live credits once authenticated and API key is configured
  useEffect(() => {
    if (isOpen && status.isAuthenticated && status.configured) {
      loadVoices(false);
      loadSubscription();
    }
  }, [isOpen, status.isAuthenticated, status.configured, loadVoices, loadSubscription]);

  const isFirebaseAdmin = isVerifiedAdminUser(firebaseUser);

  return (
    <ElevenLabsContext.Provider
      value={{
        isOpen,
        request,
        openStudio,
        closeStudio,
        status,
        statusLoading,
        refreshStatus,
        claimAdminPasscode,
        loginWithPasscode,
        logoutAdmin,
        voices,
        voicesLoading,
        voicesError,
        loadVoices,
        subscription,
        subscriptionLoading,
        subscriptionError,
        loadSubscription,
        authorizedFetch,
        firebaseUser,
        isFirebaseAdmin,
        firebaseAuthLoading,
        signInFirebaseAdmin,
        signOutFirebaseAdmin,
      }}
    >
      {children}
    </ElevenLabsContext.Provider>
  );
};

export function useElevenLabs(): ElevenLabsContextValue {
  const ctx = useContext(ElevenLabsContext);
  if (!ctx) {
    throw new Error('useElevenLabs must be used within an ElevenLabsProvider');
  }
  return ctx;
}
