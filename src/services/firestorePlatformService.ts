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
});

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
    const payload: Record<string, unknown> = {
      ...data,
      uid,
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
    const data = snap.data() as Partial<LearnerProgressDoc>;
    const weekly =
      Array.isArray(data.weeklyMinutes) && data.weeklyMinutes.length === 7
        ? data.weeklyMinutes
        : [0, 0, 0, 0, 0, 0, 0];
    return {
      ...EMPTY_LEARNER_PROGRESS(uid),
      ...data,
      uid,
      weeklyMinutes: weekly,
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
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ActivityLogDoc, 'id'>),
    }));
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
  currentProgress: LearnerProgressDoc
): Promise<LearnerProgressDoc> {
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const logPath = `activity_logs/${logId}`;
  const progressPath = `learner_progress/${uid}`;

  try {
    await setDoc(doc(db, 'activity_logs', logId), {
      ...entry,
      uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, logPath);
  }

  const dayIndex = new Date().getDay(); // 0 (Sun) - 6 (Sat)
  const nextWeekly = [...(currentProgress.weeklyMinutes || [0, 0, 0, 0, 0, 0, 0])];
  while (nextWeekly.length < 7) nextWeekly.push(0);
  nextWeekly[dayIndex] = (nextWeekly[dayIndex] || 0) + Math.max(1, Math.round(entry.durationMinutes));

  const nextMasteredWords = uniqueMerge(
    currentProgress.masteredWords,
    entry.masteredWords,
    entry.difficultWords,
    120
  );
  const nextDifficultWords = uniqueMerge(
    currentProgress.difficultWords,
    entry.difficultWords,
    entry.masteredWords,
    60
  );

  // Extract mastered single Arabic letters from mastered words if score >= 80
  const extractedLetters: string[] = [];
  if (entry.scorePercent >= 80) {
    for (const w of entry.masteredWords) {
      for (const ch of w.replace(/[\u064B-\u065F\u0670\s]/g, '')) {
        if (/[\u0621-\u064A]/.test(ch)) extractedLetters.push(ch);
      }
    }
  }
  const nextMasteredLetters = uniqueMerge(currentProgress.masteredLetters, extractedLetters, [], 36);

  const nextDictationScores =
    entry.activityType === 'dictation'
      ? [...currentProgress.dictationScores, entry.scorePercent].slice(-20)
      : currentProgress.dictationScores;

  const dictationAverage =
    nextDictationScores.length > 0
      ? Math.round(
          nextDictationScores.reduce((acc, s) => acc + s, 0) / nextDictationScores.length
        )
      : currentProgress.dictationAverage;

  const nextReadingDifficulties =
    entry.activityType === 'reading_aloud' && entry.scorePercent < 80
      ? uniqueMerge(currentProgress.readingDifficulties, entry.weakSkills, [], 25)
      : currentProgress.readingDifficulties;

  const nextSkillsNeedingSupport = uniqueMerge(
    currentProgress.skillsNeedingSupport,
    entry.scorePercent < 80 ? entry.weakSkills : [],
    entry.scorePercent >= 90 ? entry.weakSkills : [],
    20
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

  const nextProgress: LearnerProgressDoc = {
    uid,
    dailyStudyMinutes:
      (currentProgress.dailyStudyMinutes || 0) + Math.max(1, Math.round(entry.durationMinutes)),
    weeklyMinutes: nextWeekly,
    totalSessions: (currentProgress.totalSessions || 0) + 1,
    masteredLetters: nextMasteredLetters,
    masteredWords: nextMasteredWords,
    difficultWords: nextDifficultWords,
    readingDifficulties: nextReadingDifficulties,
    dictationScores: nextDictationScores,
    dictationAverage,
    skillsNeedingSupport: nextSkillsNeedingSupport,
    recommendedActivities: recommended,
  };

  try {
    await setDoc(
      doc(db, 'learner_progress', uid),
      {
        ...nextProgress,
        lastActivityAt: serverTimestamp(),
      },
      { merge: true }
    );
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
