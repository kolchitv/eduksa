import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  updateDoc,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import {
  db,
  auth,
  OperationType,
  handleFirestoreError,
  isVerifiedAdminUser,
} from '../firebase';
import { ElevenLabsSavedClip, ElevenLabsVoiceSettings, GenerationMode } from '../types/elevenlabs';
import {
  base64ToMp3BlobUrl,
  computeNormalizedTextKey,
  computePlainTextKey,
} from './elevenlabsHelpers';

const CLIPS_COLLECTION = 'elevenlabs_clips';
const CHUNK_CHAR_LIMIT = 180_000; // ~135KB binary per Firestore doc (safely below 1MB limit)

// Fast in-memory caches so interactive lessons & repeated lookups never re-read Firestore
const clipBlobUrlCache = new Map<string, string>();
const clipBase64Cache = new Map<string, string>();
const lessonTextLookupCache = new Map<string, string | null>(); // textKey -> clipHash or null (miss)

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

function mapDocToClip(data: Record<string, any>): ElevenLabsSavedClip {
  return {
    clipHash: String(data.clipHash || ''),
    normalizedTextKey: String(data.normalizedTextKey || ''),
    plainTextKey: String(data.plainTextKey || ''),
    text: String(data.text || ''),
    title: String(data.title || ''),
    voiceId: String(data.voiceId || ''),
    voiceName: String(data.voiceName || ''),
    modelId: String(data.modelId || ''),
    presetId: String(data.presetId || 'custom'),
    mode: data.mode === 'phonics' ? 'phonics' : 'standard',
    stability: Number(data.stability ?? 0.5),
    similarityBoost: Number(data.similarityBoost ?? 0.78),
    style: Number(data.style ?? 0.25),
    speed: Number(data.speed ?? 0.95),
    useSpeakerBoost: Boolean(data.useSpeakerBoost),
    charCount: Number(data.charCount ?? 0),
    estimatedCredits: Number(data.estimatedCredits ?? 0),
    chunkCount: Number(data.chunkCount ?? 1),
    byteLength: Number(data.byteLength ?? 0),
    mimeType: String(data.mimeType || 'audio/mpeg'),
    lessonTag: String(data.lessonTag || ''),
    isLessonActive: Boolean(data.isLessonActive),
    segmentIndex: Number(data.segmentIndex ?? -1),
    parentGroupId: String(data.parentGroupId || ''),
    createdByUid: String(data.createdByUid || ''),
    createdAtMs: timestampToMs(data.createdAt),
    updatedAtMs: timestampToMs(data.updatedAt),
  };
}

export function clearLessonLookupCache(): void {
  lessonTextLookupCache.clear();
}

export async function findSavedClipByHash(
  clipHash: string
): Promise<ElevenLabsSavedClip | null> {
  const path = `${CLIPS_COLLECTION}/${clipHash}`;
  try {
    const snap = await getDoc(doc(db, CLIPS_COLLECTION, clipHash));
    if (!snap.exists()) return null;
    return mapDocToClip(snap.data());
  } catch (error) {
    // Graceful miss if offline, structured error on permission issue
    if (error instanceof Error && error.message.includes('permission')) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    return null;
  }
}

export async function loadClipAudioBase64(clipHash: string): Promise<string | null> {
  const cached = clipBase64Cache.get(clipHash);
  if (cached) return cached;

  const chunksPath = `${CLIPS_COLLECTION}/${clipHash}/chunks`;
  try {
    const q = query(
      collection(db, CLIPS_COLLECTION, clipHash, 'chunks'),
      where('clipId', '==', clipHash),
      orderBy('index', 'asc')
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;

    const pieces: Array<{ index: number; data: string }> = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      pieces.push({
        index: Number(d.index ?? 0),
        data: String(d.data || ''),
      });
    });

    pieces.sort((a, b) => a.index - b.index);
    const fullBase64 = pieces.map((p) => p.data).join('');
    if (!fullBase64) return null;

    clipBase64Cache.set(clipHash, fullBase64);
    return fullBase64;
  } catch (error) {
    // Fallback query without orderBy in case composite index isn't built yet
    try {
      const simpleQ = query(
        collection(db, CLIPS_COLLECTION, clipHash, 'chunks'),
        where('clipId', '==', clipHash)
      );
      const snap = await getDocs(simpleQ);
      if (snap.empty) return null;

      const pieces: Array<{ index: number; data: string }> = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        pieces.push({
          index: Number(d.index ?? 0),
          data: String(d.data || ''),
        });
      });
      pieces.sort((a, b) => a.index - b.index);
      const fullBase64 = pieces.map((p) => p.data).join('');
      if (!fullBase64) return null;

      clipBase64Cache.set(clipHash, fullBase64);
      return fullBase64;
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, chunksPath);
    }
  }
}

export async function loadClipBlobUrl(clipHash: string): Promise<{
  blobUrl: string;
  audioBase64: string;
} | null> {
  const existingBlob = clipBlobUrlCache.get(clipHash);
  const existingBase64 = clipBase64Cache.get(clipHash);
  if (existingBlob && existingBase64) {
    return { blobUrl: existingBlob, audioBase64: existingBase64 };
  }

  const audioBase64 = await loadClipAudioBase64(clipHash);
  if (!audioBase64) return null;

  const blobUrl = base64ToMp3BlobUrl(audioBase64, 'audio/mpeg');
  clipBlobUrlCache.set(clipHash, blobUrl);
  return { blobUrl, audioBase64 };
}

export interface SaveClipInput {
  clipHash: string;
  text: string;
  title: string;
  voiceId: string;
  voiceName: string;
  modelId: string;
  presetId: string;
  mode: GenerationMode;
  settings: ElevenLabsVoiceSettings;
  charCount: number;
  estimatedCredits: number;
  byteLength: number;
  mimeType?: string;
  lessonTag?: string;
  isLessonActive?: boolean;
  segmentIndex?: number;
  parentGroupId?: string;
  audioBase64: string;
}

export async function saveClipToCloud(input: SaveClipInput): Promise<ElevenLabsSavedClip> {
  const user = auth.currentUser;
  if (!isVerifiedAdminUser(user) || !user) {
    throw new Error('ADMIN_FIREBASE_AUTH_REQUIRED');
  }

  const trimmedText = input.text.trim().slice(0, 5000);
  const normalizedTextKey = await computeNormalizedTextKey(trimmedText);
  const plainTextKey = await computePlainTextKey(trimmedText);

  // Split Base64 payload into Firestore-safe chunks
  const chunks: string[] = [];
  for (let i = 0; i < input.audioBase64.length; i += CHUNK_CHAR_LIMIT) {
    chunks.push(input.audioBase64.slice(i, i + CHUNK_CHAR_LIMIT));
  }

  if (chunks.length === 0 || chunks.length > 40) {
    throw new Error('AUDIO_TOO_LARGE_FOR_CLOUD_CHUNKS');
  }

  const safeTitle = (input.title || trimmedText).trim().slice(0, 200) || 'مقطع صوتي عربي';
  const safeVoiceName = (input.voiceName || 'ElevenLabs Voice').trim().slice(0, 160);
  const safeLessonTag = (input.lessonTag || 'general').trim().slice(0, 120);
  const safePresetId = (input.presetId || 'custom').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60) || 'custom';
  const safeParentGroupId =
    input.parentGroupId && /^[a-f0-9]{16,64}$/.test(input.parentGroupId)
      ? input.parentGroupId
      : '';

  const clipPath = `${CLIPS_COLLECTION}/${input.clipHash}`;

  try {
    const batch = writeBatch(db);
    const clipRef = doc(db, CLIPS_COLLECTION, input.clipHash);

    batch.set(clipRef, {
      clipHash: input.clipHash,
      normalizedTextKey,
      plainTextKey,
      text: trimmedText,
      title: safeTitle,
      voiceId: input.voiceId,
      voiceName: safeVoiceName,
      modelId: input.modelId,
      presetId: safePresetId,
      mode: input.mode,
      stability: Number(input.settings.stability.toFixed(2)),
      similarityBoost: Number(input.settings.similarityBoost.toFixed(2)),
      style: Number(input.settings.style.toFixed(2)),
      speed: Number(input.settings.speed.toFixed(2)),
      useSpeakerBoost: Boolean(input.settings.useSpeakerBoost),
      charCount: Math.max(1, Math.min(5000, Math.round(input.charCount))),
      estimatedCredits: Math.max(0, Math.min(50000, Math.round(input.estimatedCredits))),
      chunkCount: chunks.length,
      byteLength: Math.max(1, Math.min(7_000_000, Math.round(input.byteLength))),
      mimeType: 'audio/mpeg',
      lessonTag: safeLessonTag,
      isLessonActive: input.isLessonActive !== false,
      segmentIndex: typeof input.segmentIndex === 'number' ? input.segmentIndex : -1,
      parentGroupId: safeParentGroupId,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    chunks.forEach((chunkData, idx) => {
      const chunkRef = doc(db, CLIPS_COLLECTION, input.clipHash, 'chunks', `chunk_${idx}`);
      batch.set(chunkRef, {
        clipId: input.clipHash,
        index: idx,
        data: chunkData,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
      });
    });

    await batch.commit();

    // Prime local caches immediately
    clipBase64Cache.set(input.clipHash, input.audioBase64);
    const blobUrl = base64ToMp3BlobUrl(input.audioBase64, 'audio/mpeg');
    clipBlobUrlCache.set(input.clipHash, blobUrl);

    if (input.isLessonActive !== false) {
      lessonTextLookupCache.set(`norm:${normalizedTextKey}`, input.clipHash);
      lessonTextLookupCache.set(`plain:${plainTextKey}`, input.clipHash);
    }

    const now = Date.now();
    return {
      clipHash: input.clipHash,
      normalizedTextKey,
      plainTextKey,
      text: trimmedText,
      title: safeTitle,
      voiceId: input.voiceId,
      voiceName: safeVoiceName,
      modelId: input.modelId,
      presetId: safePresetId,
      mode: input.mode,
      stability: Number(input.settings.stability.toFixed(2)),
      similarityBoost: Number(input.settings.similarityBoost.toFixed(2)),
      style: Number(input.settings.style.toFixed(2)),
      speed: Number(input.settings.speed.toFixed(2)),
      useSpeakerBoost: Boolean(input.settings.useSpeakerBoost),
      charCount: input.charCount,
      estimatedCredits: input.estimatedCredits,
      chunkCount: chunks.length,
      byteLength: input.byteLength,
      mimeType: 'audio/mpeg',
      lessonTag: safeLessonTag,
      isLessonActive: input.isLessonActive !== false,
      segmentIndex: typeof input.segmentIndex === 'number' ? input.segmentIndex : -1,
      parentGroupId: safeParentGroupId,
      createdByUid: user.uid,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, clipPath);
  }
}

export async function listSavedClips(includeInactiveAdmin: boolean): Promise<ElevenLabsSavedClip[]> {
  try {
    const q = includeInactiveAdmin
      ? query(collection(db, CLIPS_COLLECTION), limit(120))
      : query(
          collection(db, CLIPS_COLLECTION),
          where('isLessonActive', '==', true),
          limit(120)
        );
    const snap = await getDocs(q);
    const clips: ElevenLabsSavedClip[] = [];
    snap.forEach((docSnap) => {
      clips.push(mapDocToClip(docSnap.data()));
    });
    clips.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return clips;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, CLIPS_COLLECTION);
  }
}

export async function updateClipMetadata(
  clipHash: string,
  updates: { title?: string; lessonTag?: string; isLessonActive?: boolean }
): Promise<void> {
  const clipPath = `${CLIPS_COLLECTION}/${clipHash}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.title === 'string' && updates.title.trim().length > 0) {
      payload.title = updates.title.trim().slice(0, 200);
    }
    if (typeof updates.lessonTag === 'string') {
      payload.lessonTag = updates.lessonTag.trim().slice(0, 120);
    }
    if (typeof updates.isLessonActive === 'boolean') {
      payload.isLessonActive = updates.isLessonActive;
    }

    await updateDoc(doc(db, CLIPS_COLLECTION, clipHash), payload);
    clearLessonLookupCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, clipPath);
  }
}

export async function deleteClipFromCloud(clipHash: string): Promise<void> {
  const clipPath = `${CLIPS_COLLECTION}/${clipHash}`;
  try {
    const chunksQuery = query(
      collection(db, CLIPS_COLLECTION, clipHash, 'chunks'),
      where('clipId', '==', clipHash)
    );
    const chunkSnaps = await getDocs(chunksQuery);
    const batch = writeBatch(db);
    chunkSnaps.forEach((chunkDoc) => {
      batch.delete(chunkDoc.ref);
    });
    batch.delete(doc(db, CLIPS_COLLECTION, clipHash));
    await batch.commit();

    const existingUrl = clipBlobUrlCache.get(clipHash);
    if (existingUrl) {
      URL.revokeObjectURL(existingUrl);
    }
    clipBlobUrlCache.delete(clipHash);
    clipBase64Cache.delete(clipHash);
    clearLessonLookupCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, clipPath);
  }
}

/**
 * Fast lookup used automatically by interactive lessons (audioManager.speakArabic)
 * to play saved ElevenLabs Arabic studio narration with ZERO ElevenLabs credit cost.
 * Returns a playable MP3 Blob URL if found, or null to fall back cleanly to free TTS.
 */
export async function findActiveLessonAudioUrlByText(text: string): Promise<string | null> {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 5000) return null;

  try {
    const normKey = await computeNormalizedTextKey(trimmed);
    const normCacheKey = `norm:${normKey}`;

    if (lessonTextLookupCache.has(normCacheKey)) {
      const cachedHash = lessonTextLookupCache.get(normCacheKey);
      if (cachedHash) {
        const loaded = await loadClipBlobUrl(cachedHash);
        if (loaded) return loaded.blobUrl;
      }
      // If norm lookup was an explicit miss, check plain cache too
    } else {
      const normQ = query(
        collection(db, CLIPS_COLLECTION),
        where('isLessonActive', '==', true),
        where('normalizedTextKey', '==', normKey),
        limit(1)
      );
      const normSnap = await getDocs(normQ);
      if (!normSnap.empty) {
        const clipHash = normSnap.docs[0].id;
        lessonTextLookupCache.set(normCacheKey, clipHash);
        const loaded = await loadClipBlobUrl(clipHash);
        if (loaded) return loaded.blobUrl;
      } else {
        lessonTextLookupCache.set(normCacheKey, null);
      }
    }

    // Secondary lookup ignoring diacritics (for lessons that trigger unvowelled words)
    const plainKey = await computePlainTextKey(trimmed);
    const plainCacheKey = `plain:${plainKey}`;

    if (lessonTextLookupCache.has(plainCacheKey)) {
      const cachedHash = lessonTextLookupCache.get(plainCacheKey);
      if (!cachedHash) return null;
      const loaded = await loadClipBlobUrl(cachedHash);
      return loaded ? loaded.blobUrl : null;
    }

    const plainQ = query(
      collection(db, CLIPS_COLLECTION),
      where('isLessonActive', '==', true),
      where('plainTextKey', '==', plainKey),
      limit(1)
    );
    const plainSnap = await getDocs(plainQ);
    if (!plainSnap.empty) {
      const clipHash = plainSnap.docs[0].id;
      lessonTextLookupCache.set(plainCacheKey, clipHash);
      const loaded = await loadClipBlobUrl(clipHash);
      return loaded ? loaded.blobUrl : null;
    }

    lessonTextLookupCache.set(plainCacheKey, null);
    return null;
  } catch {
    // Never break student lesson playback if Firestore is temporarily unreachable
    return null;
  }
}
