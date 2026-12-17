import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ActivityLogDoc,
  LearnerProgressDoc,
  UserProfileDoc,
} from '../types/platform';

export const EMPTY_LEARNER_PROGRESS = (uid: string): LearnerProgressDoc => ({
  uid,
  dailyStudyMinutes: 0,
  weeklyMinutes: [0, 0, 0, 0, 0, 0, 0],
  totalSessions: 0,
  masteredLetters: [],
  masteredWords: [],
  difficultWords: [],
  readingDifficulties: [],
  dictationScores: [],
  dictationAverage: 0,
  skillsNeedingSupport: [],
  recommendedActivities: [
    'ابدأ بالاختبار التشخيصي السريع لتحديد مستواك الدقيق.',
    'جرّب نشاط تحليل الكلمات إلى مقاطع صوتية (بدون استهلاك رصيد الذكاء الاصطناعي).',
  ],
  acquiredSkills: [],
});

// Map UI activityType values cleanly into the strict Firestore rules enum
type RulesActivityType =
  | 'shadowing'
  | 'conversation'
  | 'reading_aloud'
  | 'phonics'
  | 'fluency'
  | 'dictation'
  | 'diagnostic'
  | 'quiz'
  | 'curriculum';

function mapToRulesActivityType(activityType: ActivityLogDoc['activityType']): RulesActivityType {
  switch (activityType) {
    case 'shadowing':
      return 'shadowing';
    case 'conversation':
      return 'conversation';
    case 'reading_aloud':
      return 'reading_aloud';
    case 'syllables':
    case 'vowels_drills':
    case 'minimal_pairs':
      return 'phonics';
    case 'fluency':
      return 'fluency';
    case 'dictation':
      return 'dictation';
    case 'diagnostic':
    case 'support_plan':
      return 'diagnostic';
    case 'review_words':
      return 'quiz';
    case 'non_native':
    default:
      return 'curriculum';
  }
}

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function fetchUserProfileDoc(uid: string): Promise<UserProfileDoc | null> {
  const path = `user_profiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'user_profiles', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfileDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertUserProfileDoc(
  uid: string,
  data: Omit<UserProfileDoc, 'uid' | 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const path = `user_profiles/${uid}`;
  try {
    // Write ONLY fields permitted by firestore.rules isValidUserProfile
    const payload: Record<string, unknown> = {
      uid,
      displayName: (data.displayName || 'متعلم Arabicksa').slice(0, 120),
      email: (data.email || '').slice(0, 180),
      role: data.role || 'learner',
      preferredTrack: data.preferredTrack || 'saudi',
      cefrLevel: data.cefrLevel || 'A0',
      ageGroup: data.ageGroup || 'early',
      parentUid: data.parentUid || '',
      parentalConsentGranted: Boolean(data.parentalConsentGranted),
      retainAudioRecordings: false,
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      payload.createdAt = serverTimestamp();
    }
    await setDoc(doc(db, 'user_profiles', uid), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchLearnerProgressDoc(uid: string): Promise<LearnerProgressDoc> {
  const path = `learner_progress/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'learner_progress', uid));
    if (!snap.exists()) {
      return EMPTY_LEARNER_PROGRESS(uid);
    }
    const raw = snap.data() as Record<string, unknown>;
    const weekly =
      Array.isArray(raw.weeklyMinutes) && raw.weeklyMinutes.length === 7
        ? (raw.weeklyMinutes as number[])
        : [0, 0, 0, 0, 0, 0, 0];
    const todayKey = getTodayDateKey();
    const dailyMinutes =
      raw.dailyDateKey === todayKey && typeof raw.dailyMinutesToday === 'number'
        ? raw.dailyMinutesToday
        : typeof raw.dailyStudyMinutes === 'number'
        ? raw.dailyStudyMinutes
        : 0;
    const dictationCount =
      typeof raw.dictationCount === 'number' ? raw.dictationCount : 0;
    const dictationAverage =
      typeof raw.dictationAverage === 'number' ? raw.dictationAverage : 0;

    return {
      ...EMPTY_LEARNER_PROGRESS(uid),
      uid,
      dailyStudyMinutes: dailyMinutes,
      weeklyMinutes: weekly,
      totalSessions: typeof raw.totalSessions === 'number' ? raw.totalSessions : 0,
      masteredLetters: Array.isArray(raw.masteredLetters) ? (raw.masteredLetters as string[]) : [],
      masteredWords: Array.isArray(raw.masteredWords) ? (raw.masteredWords as string[]) : [],
      difficultWords: Array.isArray(raw.difficultWords) ? (raw.difficultWords as string[]) : [],
      readingDifficulties: Array.isArray(raw.readingDifficulties) ? (raw.readingDifficulties as string[]) : [],
      dictationScores: Array.isArray(raw.dictationScores)
        ? (raw.dictationScores as number[])
        : dictationCount > 0
        ? [dictationAverage]
        : [],
      dictationAverage,
      skillsNeedingSupport: Array.isArray(raw.skillsNeedingSupport) ? (raw.skillsNeedingSupport as string[]) : [],
      recommendedActivities: Array.isArray(raw.recommendedActivities)
        ? (raw.recommendedActivities as string[])
        : EMPTY_LEARNER_PROGRESS(uid).recommendedActivities,
      acquiredSkills: Array.isArray(raw.acquiredSkills) ? (raw.acquiredSkills as string[]) : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchRecentActivityLogs(uid: string, maxItems = 25): Promise<ActivityLogDoc[]> {
  const path = 'activity_logs';
  try {
    const q = query(
      collection(db, 'activity_logs'),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        uid: String(raw.uid || uid),
        activityType: (raw.activityType as ActivityLogDoc['activityType']) || 'shadowing',
        track: (raw.track as ActivityLogDoc['track']) || 'saudi',
        titleAr: String(raw.title || raw.titleAr || 'نشاط تعليمي'),
        scorePercent: Number(raw.score ?? raw.scorePercent ?? 0),
        durationMinutes: Number(raw.durationMinutes ?? 1),
        difficultWords: Array.isArray(raw.errorsDetected)
          ? (raw.errorsDetected as string[])
          : Array.isArray(raw.difficultWords)
          ? (raw.difficultWords as string[])
          : [],
        masteredWords: Array.isArray(raw.wordsPracticed)
          ? (raw.wordsPracticed as string[])
          : Array.isArray(raw.masteredWords)
          ? (raw.masteredWords as string[])
          : [],
        weakSkills: Array.isArray(raw.weakSkills) ? (raw.weakSkills as string[]) : [],
        usedGeminiApi: Boolean(raw.usedGeminiApi),
        createdAt: raw.createdAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function uniqueMerge(existing: string[], additions: string[], removals: string[] = [], maxLen = 80): string[] {
  const removeSet = new Set(removals.map((w) => w.trim()).filter(Boolean));
  const merged = [...existing, ...additions]
    .map((w) => w.trim())
    .filter((w) => Boolean(w) && !removeSet.has(w));
  return Array.from(new Set(merged)).slice(0, maxLen);
}

export async function recordActivityAndProgress(
  uid: string,
  entry: Omit<ActivityLogDoc, 'id' | 'uid' | 'createdAt'>,
  currentProgress: LearnerProgressDoc,
  meta?: {
    parentUid?: string;
    learnerName?: string;
    cefrLevel?: 'A0' | 'A1' | 'A2';
    acquiredSkillTags?: string[];
  }
): Promise<LearnerProgressDoc> {
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const logPath = `activity_logs/${logId}`;
  const progressPath = `learner_progress/${uid}`;

  const safeScore = Math.max(0, Math.min(100, Math.round(entry.scorePercent || 0)));
  const safeDuration = Math.max(1, Math.min(600, Math.round(entry.durationMinutes || 1)));
  const safeErrors = (entry.difficultWords || []).map((s) => s.trim()).filter(Boolean).slice(0, 30);
  const safeWords = (entry.masteredWords || []).map((s) => s.trim()).filter(Boolean).slice(0, 50);

  // Strict schema write matching firestore.rules isValidActivityLog
  try {
    await setDoc(doc(db, 'activity_logs', logId), {
      logId,
      uid,
      parentUid: meta?.parentUid || '',
      activityType: mapToRulesActivityType(entry.activityType),
      track: entry.track || 'saudi',
      title: (entry.titleAr || 'نشاط تعليمي').slice(0, 180),
      score: safeScore,
      durationMinutes: safeDuration,
      errorsDetected: safeErrors,
      wordsPracticed: safeWords,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, logPath);
  }

  const dayIndex = new Date().getDay(); // 0 (Sun) - 6 (Sat)
  const nextWeekly = [...(currentProgress.weeklyMinutes || [0, 0, 0, 0, 0, 0, 0])];
  while (nextWeekly.length < 7) nextWeekly.push(0);
  nextWeekly[dayIndex] = (nextWeekly[dayIndex] || 0) + safeDuration;

  const nextMasteredWords = uniqueMerge(
    currentProgress.masteredWords,
    safeWords,
    safeErrors,
    180
  );
  const nextDifficultWords = uniqueMerge(
    currentProgress.difficultWords,
    safeErrors,
    safeWords,
    180
  );

  // Extract mastered single Arabic letters from mastered words if score >= 80
  const extractedLetters: string[] = [];
  if (safeScore >= 80) {
    for (const w of safeWords) {
      for (const ch of w.replace(/[\u064B-\u065F\u0670\s]/g, '')) {
        if (/[\u0621-\u064A]/.test(ch)) extractedLetters.push(ch);
      }
    }
  }
  const nextMasteredLetters = uniqueMerge(currentProgress.masteredLetters, extractedLetters, [], 45);

  const nextDictationScores =
    entry.activityType === 'dictation'
      ? [...currentProgress.dictationScores, safeScore].slice(-20)
      : currentProgress.dictationScores;

  const dictationAverage =
    nextDictationScores.length > 0
      ? Math.round(
          nextDictationScores.reduce((acc, s) => acc + s, 0) / nextDictationScores.length
        )
      : currentProgress.dictationAverage;

  const nextReadingDifficulties =
    entry.activityType === 'reading_aloud' && safeScore < 80
      ? uniqueMerge(currentProgress.readingDifficulties, entry.weakSkills, [], 45)
      : currentProgress.readingDifficulties;

  const nextSkillsNeedingSupport = uniqueMerge(
    currentProgress.skillsNeedingSupport,
    safeScore < 80 ? entry.weakSkills : [],
    safeScore >= 90 ? entry.weakSkills : [],
    45
  );

  const nextAcquiredSkills = uniqueMerge(
    currentProgress.acquiredSkills || [],
    [
      ...(safeScore >= 80 ? entry.masteredWords.slice(0, 3) : []),
      ...(meta?.acquiredSkillTags || []),
    ],
    [],
    95
  );

  const recommended: string[] = [];
  if (nextDifficultWords.length > 0) {
    recommended.push(`مراجعة ${nextDifficultWords.length} كلمة تحتاج تثبيتاً في بطاقة المراجعة.`);
  }
  if (nextSkillsNeedingSupport.length > 0) {
    recommended.push(`التركيز على مهارة: ${nextSkillsNeedingSupport[0]}.`);
  }
  if (dictationAverage > 0 && dictationAverage < 80) {
    recommended.push('تدريب إملاء تفاعلي قصير لمدة 5 دقائق يومياً.');
  }
  if (recommended.length === 0) {
    recommended.push('أداء رائع! انتقل إلى تحدي الطلاقة القرائية أو محادثة الفصحى.');
  }

  const nextDailyMinutes = (currentProgress.dailyStudyMinutes || 0) + safeDuration;
  const nextTotalSessions = (currentProgress.totalSessions || 0) + 1;

  const nextProgress: LearnerProgressDoc = {
    uid,
    dailyStudyMinutes: nextDailyMinutes,
    weeklyMinutes: nextWeekly,
    totalSessions: nextTotalSessions,
    masteredLetters: nextMasteredLetters,
    masteredWords: nextMasteredWords,
    difficultWords: nextDifficultWords,
    readingDifficulties: nextReadingDifficulties,
    dictationScores: nextDictationScores,
    dictationAverage,
    skillsNeedingSupport: nextSkillsNeedingSupport,
    recommendedActivities: recommended,
    acquiredSkills: nextAcquiredSkills,
  };

  // Strict schema write matching firestore.rules isValidLearnerProgress
  try {
    await setDoc(doc(db, 'learner_progress', uid), {
      uid,
      parentUid: meta?.parentUid || '',
      learnerName: (meta?.learnerName || 'متعلم Arabicksa').slice(0, 120),
      dailyMinutesToday: Math.min(1440, nextDailyMinutes),
      dailyDateKey: getTodayDateKey(),
      totalMinutes: Math.min(1000000, nextWeekly.reduce((a, b) => a + b, 0)),
      totalSessions: nextTotalSessions,
      stars: Math.min(1000000, nextMasteredWords.length * 5 + nextTotalSessions * 3),
      cefrLevel: meta?.cefrLevel || 'A1',
      masteredLetters: nextMasteredLetters,
      masteredWords: nextMasteredWords,
      difficultWords: nextDifficultWords,
      readingDifficulties: nextReadingDifficulties,
      skillsNeedingSupport: nextSkillsNeedingSupport,
      acquiredSkills: nextAcquiredSkills,
      dictationAverage,
      dictationCount: nextDictationScores.length,
      weeklyMinutes: nextWeekly.slice(0, 7),
      recommendedActivities: recommended.slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, progressPath);
  }

  return nextProgress;
}

export async function deleteAllChildLearningData(uid: string): Promise<void> {
  const progressPath = `learner_progress/${uid}`;
  try {
    await deleteDoc(doc(db, 'learner_progress', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, progressPath);
  }

  const logsPath = 'activity_logs';
  try {
    const q = query(collection(db, 'activity_logs'), where('uid', '==', uid), limit(200));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, logsPath);
  }
}
