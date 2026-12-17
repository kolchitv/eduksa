import crypto from "crypto";

const ELEVENLABS_API_BASE = "https://api.elevenlabs.io/v1";
const ARABIC_TEACHING_MODEL = "eleven_multilingual_v2";

// ElevenLabs built-in "Clear, Engaging Educator" multilingual voice (fallback if no Arabic-specific voice is found)
const FALLBACK_EDUCATOR_VOICE_ID = "Xb7hH8MSUJpSbSDYk0k2"; // Alice - Clear, Engaging Educator
const FALLBACK_EDUCATOR_VOICE_NAME = "Alice (Educational Multilingual)";

export interface ResolvedArabicVoice {
  voiceId: string;
  voiceName: string;
  source: "admin_override" | "env_override" | "account_arabic" | "account_educator" | "builtin_educator";
  modelId: string;
}

export interface ArabicTtsResult {
  buffer: Buffer;
  provider: "elevenlabs" | "google-fallback";
  voiceId: string;
  voiceName: string;
  modelId: string;
  cacheStatus: "HIT" | "MISS";
  appliedServerSpeed: number;
}

interface CachedTtsEntry {
  buffer: Buffer;
  provider: "elevenlabs" | "google-fallback";
  voiceId: string;
  voiceName: string;
  modelId: string;
  appliedServerSpeed: number;
  createdAt: number;
}

// Admin-configurable runtime override for the default Arabic teaching voice
let adminPreferredVoice: { voiceId: string; voiceName: string } | null = null;

// Cached auto-resolved voice from ElevenLabs account (refreshed every 15 minutes)
let cachedResolvedVoice: { voice: ResolvedArabicVoice; fetchedAt: number } | null = null;
const VOICE_CACHE_TTL_MS = 15 * 60 * 1000;

// Server-side MP3 cache (prevents duplicate ElevenLabs credit usage across repeats & students)
const arabicTtsCache = new Map<string, CachedTtsEntry>();
const MAX_ARABIC_TTS_CACHE = 1000;

// In-flight request deduplication (prevents double-billing on rapid clicks)
const inFlightRequests = new Map<string, Promise<CachedTtsEntry>>();

// Sliding-window rate limit for uncached TTS generations per IP (40 new clips / 60s)
const ipGenerationTimestamps = new Map<string, number[]>();
const RATE_WINDOW_MS = 60 * 1000;
const MAX_NEW_CLIPS_PER_WINDOW = 40;

function getElevenLabsApiKey(): string | null {
  const raw = process.env.ELEVENLABS_API_KEY;
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function setAdminPreferredArabicVoice(voiceId: string, voiceName: string): void {
  adminPreferredVoice = { voiceId, voiceName };
  cachedResolvedVoice = null;
}

export function clearAdminPreferredArabicVoice(): void {
  adminPreferredVoice = null;
  cachedResolvedVoice = null;
}

export function isTtsRateLimited(ip: string): boolean {
  const now = Date.now();
  const list = (ipGenerationTimestamps.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (list.length >= MAX_NEW_CLIPS_PER_WINDOW) {
    ipGenerationTimestamps.set(ip, list);
    return true;
  }
  list.push(now);
  ipGenerationTimestamps.set(ip, list);
  return false;
}

/**
 * Resolves the best available Arabic educational/teaching voice from the user's ElevenLabs account.
 * Prioritizes:
 * 1. Explicit admin selection or ELEVENLABS_ARABIC_VOICE_ID env var
 * 2. Account voices verified/tagged for Arabic (especially educational/narration/teacher voices)
 * 3. Account voices tagged as educational/narrator (excluding French-only / non-Arabic-only voices)
 * 4. Built-in ElevenLabs multilingual educator voice (Alice)
 */
export async function resolveEducationalArabicVoice(forceRefresh = false): Promise<ResolvedArabicVoice> {
  if (adminPreferredVoice) {
    return {
      voiceId: adminPreferredVoice.voiceId,
      voiceName: adminPreferredVoice.voiceName,
      source: "admin_override",
      modelId: ARABIC_TEACHING_MODEL,
    };
  }

  const envVoiceId = process.env.ELEVENLABS_ARABIC_VOICE_ID?.trim();
  if (envVoiceId && /^[a-zA-Z0-9_-]{1,128}$/.test(envVoiceId)) {
    return {
      voiceId: envVoiceId,
      voiceName: process.env.ELEVENLABS_ARABIC_VOICE_NAME?.trim() || "Arabic Teaching Voice",
      source: "env_override",
      modelId: ARABIC_TEACHING_MODEL,
    };
  }

  if (!forceRefresh && cachedResolvedVoice && Date.now() - cachedResolvedVoice.fetchedAt < VOICE_CACHE_TTL_MS) {
    return cachedResolvedVoice.voice;
  }

  const apiKey = getElevenLabsApiKey();
  if (!apiKey) {
    return {
      voiceId: FALLBACK_EDUCATOR_VOICE_ID,
      voiceName: FALLBACK_EDUCATOR_VOICE_NAME,
      source: "builtin_educator",
      modelId: ARABIC_TEACHING_MODEL,
    };
  }

  try {
    const res = await fetch(`${ELEVENLABS_API_BASE}/voices`, {
      method: "GET",
      headers: {
        "xi-api-key": apiKey,
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      const fallback: ResolvedArabicVoice = {
        voiceId: FALLBACK_EDUCATOR_VOICE_ID,
        voiceName: FALLBACK_EDUCATOR_VOICE_NAME,
        source: "builtin_educator",
        modelId: ARABIC_TEACHING_MODEL,
      };
      cachedResolvedVoice = { voice: fallback, fetchedAt: Date.now() };
      return fallback;
    }

    const json = await res.json();
    const list: any[] = Array.isArray(json?.voices) ? json.voices : [];

    if (list.length === 0) {
      const fallback: ResolvedArabicVoice = {
        voiceId: FALLBACK_EDUCATOR_VOICE_ID,
        voiceName: FALLBACK_EDUCATOR_VOICE_NAME,
        source: "builtin_educator",
        modelId: ARABIC_TEACHING_MODEL,
      };
      cachedResolvedVoice = { voice: fallback, fetchedAt: Date.now() };
      return fallback;
    }

    const scored = list.map((v) => {
      const name = String(v?.name || "");
      const desc = String(v?.description || "");
      const labels = v?.labels && typeof v.labels === "object" ? v.labels : {};
      const category = String(v?.category || "premade");
      const verifiedLangs: string[] = Array.isArray(v?.verified_languages)
        ? v.verified_languages.map((l: any) => String(l?.language || "").toLowerCase())
        : [];
      const searchable = `${name} ${desc} ${JSON.stringify(labels)}`.toLowerCase();

      const hasVerifiedArabic = verifiedLangs.some((l) => l === "ar" || l.startsWith("ar-") || l.includes("arabic"));
      const hasArabicKeywords =
        searchable.includes("arabic") ||
        searchable.includes("saudi") ||
        searchable.includes("gulf") ||
        searchable.includes("khaleeji") ||
        searchable.includes("fusha") ||
        searchable.includes("msa") ||
        searchable.includes("egypt") ||
        searchable.includes("levant") ||
        searchable.includes("عرب") ||
        searchable.includes("فصحى") ||
        searchable.includes("سعودي") ||
        searchable.includes("معلم") ||
        searchable.includes("أستاذ");

      const isExplicitlyFrenchOnly =
        !hasVerifiedArabic &&
        !hasArabicKeywords &&
        (verifiedLangs.some((l) => l === "fr" || l.includes("french")) ||
          searchable.includes("french") ||
          searchable.includes("français") ||
          searchable.includes("francais") ||
          searchable.includes("voix "));

      const isExplicitlyTeaching =
        searchable.includes("educat") ||
        searchable.includes("teacher") ||
        searchable.includes("tutor") ||
        searchable.includes("teaching") ||
        searchable.includes("classroom") ||
        searchable.includes("school") ||
        searchable.includes("children") ||
        searchable.includes("kids") ||
        searchable.includes("تعليم") ||
        searchable.includes("تدريس") ||
        searchable.includes("معلم") ||
        searchable.includes("أستاذ") ||
        searchable.includes("أطفال");

      const isWarmClearNarrator =
        searchable.includes("clear") ||
        searchable.includes("warm") ||
        searchable.includes("friendly") ||
        searchable.includes("gentle") ||
        searchable.includes("calm") ||
        searchable.includes("soft") ||
        searchable.includes("natural") ||
        searchable.includes("conversational") ||
        searchable.includes("narration") ||
        searchable.includes("narrative") ||
        searchable.includes("informative") ||
        searchable.includes("audiobook") ||
        searchable.includes("story") ||
        searchable.includes("fusha") ||
        searchable.includes("modern standard") ||
        searchable.includes("واضح");

      const isSaudiOrFusha =
        searchable.includes("saudi") ||
        searchable.includes("gulf") ||
        searchable.includes("khaleeji") ||
        searchable.includes("fusha") ||
        searchable.includes("msa") ||
        searchable.includes("modern standard") ||
        searchable.includes("سعودي") ||
        searchable.includes("فصحى");

      const isUnsuitableToneForTeaching =
        searchable.includes("dramatic") ||
        searchable.includes("bass") ||
        searchable.includes("trailer") ||
        searchable.includes("epic") ||
        searchable.includes("cinematic") ||
        searchable.includes("dark") ||
        searchable.includes("intense") ||
        searchable.includes("gravelly") ||
        searchable.includes("gruff") ||
        searchable.includes("scream") ||
        searchable.includes("villain") ||
        searchable.includes("raspy") ||
        searchable.includes("whisper") ||
        searchable.includes("horror") ||
        searchable.includes("angry");

      let score = 0;
      if (hasVerifiedArabic) score += 160;
      if (hasArabicKeywords) score += 120;
      if (isExplicitlyTeaching) score += 85;
      if (isWarmClearNarrator) score += 55;
      if (isSaudiOrFusha) score += 30;
      if (category !== "premade" && (hasVerifiedArabic || hasArabicKeywords)) score += 25;
      if (String(v?.voice_id) === FALLBACK_EDUCATOR_VOICE_ID) score += 30;
      if (isExplicitlyFrenchOnly) score -= 220;
      if (isUnsuitableToneForTeaching) score -= 95;

      return {
        voice: v,
        score,
        isArabic: hasVerifiedArabic || hasArabicKeywords,
      };
    });

    scored.sort((a, b) => b.score - a.score);
    const best = scored[0];

    let resolved: ResolvedArabicVoice;
    if (best && best.score > 0 && best.voice?.voice_id) {
      resolved = {
        voiceId: String(best.voice.voice_id),
        voiceName: String(best.voice.name || "Arabic Educator Voice"),
        source: best.isArabic ? "account_arabic" : "account_educator",
        modelId: ARABIC_TEACHING_MODEL,
      };
    } else {
      resolved = {
        voiceId: FALLBACK_EDUCATOR_VOICE_ID,
        voiceName: FALLBACK_EDUCATOR_VOICE_NAME,
        source: "builtin_educator",
        modelId: ARABIC_TEACHING_MODEL,
      };
    }

    cachedResolvedVoice = { voice: resolved, fetchedAt: Date.now() };
    return resolved;
  } catch {
    return {
      voiceId: FALLBACK_EDUCATOR_VOICE_ID,
      voiceName: FALLBACK_EDUCATOR_VOICE_NAME,
      source: "builtin_educator",
      modelId: ARABIC_TEACHING_MODEL,
    };
  }
}

/**
 * Buckets playback speed so nearly identical rates share the same cached MP3 clip.
 * ElevenLabs supports speed in [0.7, 1.2]. For Arabic teaching we default to 0.90 (clear & articulate).
 */
function bucketElevenLabsSpeed(requestedRate: number): number {
  if (!Number.isFinite(requestedRate)) return 0.9;
  const clamped = Math.max(0.7, Math.min(1.15, requestedRate));
  // Round to nearest 0.1 so 0.82 / 0.85 share cache cleanly
  return Number((Math.round(clamped * 10) / 10).toFixed(1));
}

function buildCacheKey(text: string, voiceId: string, speed: number): string {
  const normalized = text.trim().replace(/\s+/g, " ");
  return crypto
    .createHash("sha256")
    .update(`${normalized}|${voiceId}|${ARABIC_TEACHING_MODEL}|${speed.toFixed(1)}`, "utf8")
    .digest("hex");
}

async function fetchGoogleFallbackAudio(cleanText: string): Promise<Buffer> {
  const snippet = cleanText.slice(0, 350);
  const googleTtsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=ar&client=tw-ob&q=${encodeURIComponent(snippet)}`;
  const response = await fetch(googleTtsUrl, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      Referer: "https://translate.google.com/",
      Accept: "audio/mpeg,audio/*;q=0.9,*/*;q=0.8",
    },
  });

  if (!response.ok) {
    throw new Error(`Fallback TTS provider unavailable (${response.status})`);
  }

  const arrBuf = await response.arrayBuffer();
  const buf = Buffer.from(arrBuf);
  if (buf.length === 0) {
    throw new Error("Fallback TTS returned empty audio buffer");
  }
  return buf;
}

/**
 * Generates (or retrieves from server cache) natural Arabic educational speech via ElevenLabs.
 * Automatically falls back to Google Translate TTS if ElevenLabs is unconfigured, out of credits, or temporarily unavailable.
 */
export async function synthesizeArabicTeachingSpeech(options: {
  text: string;
  rate?: number;
  clientIp: string;
}): Promise<ArabicTtsResult> {
  const cleanText = options.text.trim().replace(/\s+/g, " ").slice(0, 1500);
  const speed = bucketElevenLabsSpeed(options.rate ?? 0.9);
  const apiKey = getElevenLabsApiKey();

  const resolvedVoice = await resolveEducationalArabicVoice();
  const cacheKey = buildCacheKey(cleanText, resolvedVoice.voiceId, speed);

  // 1. Instant server cache hit (0 credits, 0 rate limit impact)
  const cached = arabicTtsCache.get(cacheKey);
  if (cached) {
    return {
      ...cached,
      cacheStatus: "HIT",
    };
  }

  // 2. Deduplicate simultaneous requests for the exact same word/text
  const existingFlight = inFlightRequests.get(cacheKey);
  if (existingFlight) {
    const entry = await existingFlight;
    return {
      ...entry,
      cacheStatus: "HIT",
    };
  }

  // 3. Rate limit check only for new uncached generations
  if (apiKey && isTtsRateLimited(options.clientIp)) {
    const fallbackBuf = await fetchGoogleFallbackAudio(cleanText);
    return {
      buffer: fallbackBuf,
      provider: "google-fallback",
      voiceId: "google-ar",
      voiceName: "Google Arabic (Rate Limit Fallback)",
      modelId: "google-tts",
      cacheStatus: "MISS",
      appliedServerSpeed: 1,
    };
  }

  const work = (async (): Promise<CachedTtsEntry> => {
    if (apiKey) {
      try {
        const outputFormat = cleanText.length > 600 ? "mp3_44100_64" : "mp3_44100_128";
        const isShortPhonics = cleanText.length <= 16;

        const ttsRes = await fetch(
          `${ELEVENLABS_API_BASE}/text-to-speech/${encodeURIComponent(resolvedVoice.voiceId)}?output_format=${outputFormat}`,
          {
            method: "POST",
            headers: {
              "xi-api-key": apiKey,
              "Content-Type": "application/json",
              Accept: "audio/mpeg",
            },
            body: JSON.stringify({
              text: cleanText,
              model_id: ARABIC_TEACHING_MODEL,
              voice_settings: {
                // Slightly steadier stability for clear classroom articulation & diacritics
                stability: isShortPhonics ? 0.68 : 0.6,
                similarity_boost: 0.78,
                style: isShortPhonics ? 0.12 : 0.2,
                use_speaker_boost: true,
                speed,
              },
            }),
          }
        );

        if (ttsRes.ok) {
          const arrBuf = await ttsRes.arrayBuffer();
          const buf = Buffer.from(arrBuf);
          if (buf.byteLength >= 100) {
            const entry: CachedTtsEntry = {
              buffer: buf,
              provider: "elevenlabs",
              voiceId: resolvedVoice.voiceId,
              voiceName: resolvedVoice.voiceName,
              modelId: ARABIC_TEACHING_MODEL,
              appliedServerSpeed: speed,
              createdAt: Date.now(),
            };

            if (arabicTtsCache.size >= MAX_ARABIC_TTS_CACHE) {
              const oldestKey = arabicTtsCache.keys().next().value;
              if (oldestKey) arabicTtsCache.delete(oldestKey);
            }
            arabicTtsCache.set(cacheKey, entry);
            return entry;
          }
        } else {
          console.warn(`ElevenLabs Arabic TTS returned HTTP ${ttsRes.status}; falling back gracefully.`);
        }
      } catch (err) {
        console.warn("ElevenLabs Arabic TTS request failed; falling back gracefully:", err instanceof Error ? err.message : "unknown");
      }
    }

    // Graceful fallback if ElevenLabs is unavailable or unconfigured
    const fallbackBuf = await fetchGoogleFallbackAudio(cleanText);
    return {
      buffer: fallbackBuf,
      provider: "google-fallback",
      voiceId: "google-ar",
      voiceName: "Google Arabic (Fallback)",
      modelId: "google-tts",
      appliedServerSpeed: 1,
      createdAt: Date.now(),
    };
  })();

  inFlightRequests.set(cacheKey, work);
  try {
    const entry = await work;
    return {
      ...entry,
      cacheStatus: "MISS",
    };
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}
