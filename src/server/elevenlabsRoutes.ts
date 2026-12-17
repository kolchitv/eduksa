import express, { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import {
  setAdminPreferredArabicVoice,
  clearAdminPreferredArabicVoice,
  resolveEducationalArabicVoice,
} from "./elevenlabsArabicTts";

const ELEVENLABS_API_BASE = "https://api.elevenlabs.io/v1";
const SESSION_COOKIE_NAME = "lughati_el_admin";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const ALLOWED_MODELS = new Set([
  "eleven_multilingual_v2",
  "eleven_v3",
  "eleven_flash_v2_5",
  "eleven_turbo_v2_5",
]);

const MODEL_CREDIT_MULTIPLIER: Record<string, number> = {
  eleven_multilingual_v2: 1,
  eleven_v3: 1,
  eleven_flash_v2_5: 0.5,
  eleven_turbo_v2_5: 0.5,
};

// Cryptographically strong per-process HMAC key for signing HttpOnly admin session cookies
// (No external ELEVENLABS_SESSION_SECRET environment variable is required)
const SESSION_SIGNING_KEY = crypto.randomBytes(32);

// Server-side in-memory cache for the fixed "Bonjour !" French audio test (prevents repeat credit use)
interface FixedAudioCacheEntry {
  buffer: Buffer;
  voiceName: string;
  modelId: string;
  createdAt: number;
}
let frenchBonjourCache: FixedAudioCacheEntry | null = null;
let frenchBonjourInFlight: Promise<FixedAudioCacheEntry> | null = null;

// First-run passcode hash when ELEVENLABS_ADMIN_PASSCODE env var is not configured
let runtimeClaimedPasscode: { salt: Buffer; hash: Buffer } | null = null;

// Simple sliding-window rate limiter for auth routes (max 10 attempts / 15 min per IP)
const authAttempts = new Map<string, number[]>();
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const MAX_AUTH_ATTEMPTS = 10;

// In-memory server-side MP3 cache to prevent accidental duplicate ElevenLabs billing
interface ServerCachedAudio {
  audioBase64: string;
  byteLength: number;
  charCount: number;
  estimatedCredits: number;
  mimeType: string;
  createdAt: number;
}
const serverAudioCache = new Map<string, ServerCachedAudio>();
const MAX_SERVER_CACHE_ITEMS = 150;

function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (authAttempts.get(ip) || []).filter((t) => now - t < AUTH_WINDOW_MS);
  if (timestamps.length >= MAX_AUTH_ATTEMPTS) {
    authAttempts.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  authAttempts.set(ip, timestamps);
  return false;
}

function hashPasscode(passcode: string, salt: Buffer): Buffer {
  return crypto.scryptSync(passcode, salt, 64);
}

function verifyPasscodeAgainstEnv(input: string, envPasscode: string): boolean {
  const salt = crypto.createHash("sha256").update("lughati-elevenlabs-env-salt").digest();
  const inputHash = hashPasscode(input, salt);
  const envHash = hashPasscode(envPasscode, salt);
  return crypto.timingSafeEqual(inputHash, envHash);
}

function verifyPasscodeAgainstClaimed(input: string): boolean {
  if (!runtimeClaimedPasscode) return false;
  const inputHash = hashPasscode(input, runtimeClaimedPasscode.salt);
  return crypto.timingSafeEqual(inputHash, runtimeClaimedPasscode.hash);
}

function getAuthMode(): "env" | "claim_required" | "claimed" {
  if (process.env.ELEVENLABS_ADMIN_PASSCODE && process.env.ELEVENLABS_ADMIN_PASSCODE.trim().length > 0) {
    return "env";
  }
  return runtimeClaimedPasscode ? "claimed" : "claim_required";
}

function signSessionToken(): string {
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({
      role: "admin",
      iat: now,
      exp: now + SESSION_TTL_MS,
      jti: crypto.randomBytes(8).toString("hex"),
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SIGNING_KEY)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string | null | undefined): boolean {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;
  try {
    const expectedSig = crypto
      .createHmac("sha256", SESSION_SIGNING_KEY)
      .update(payload)
      .digest("base64url");
    const sigBuf = Buffer.from(sig, "utf8");
    const expBuf = Buffer.from(expectedSig, "utf8");
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return false;
    }
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (decoded?.role !== "admin" || typeof decoded?.exp !== "number") return false;
    return decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function extractToken(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return null;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https";
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    `Max-Age=${maxAgeSec}`,
    "Path=/api/elevenlabs",
    "HttpOnly",
    isHttps ? "SameSite=None" : "SameSite=Lax",
  ];
  if (isHttps) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https";
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Max-Age=0",
    "Path=/api/elevenlabs",
    "HttpOnly",
    isHttps ? "SameSite=None" : "SameSite=Lax",
  ];
  if (isHttps) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

function requireElevenLabsAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!verifySessionToken(token)) {
    res.status(401).json({
      code: "UNAUTHORIZED",
      messageAr: "يلزم تسجيل الدخول برمز المشرف أولاً لحماية رصيد ElevenLabs.",
      messageEn: "Admin passcode authentication is required to access ElevenLabs endpoints.",
    });
    return;
  }
  next();
}

function getElevenLabsApiKey(): string | null {
  const raw = process.env.ELEVENLABS_API_KEY;
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

interface NormalizedElevenLabsError {
  httpStatus: number;
  code: string;
  messageAr: string;
  messageEn: string;
}

async function mapElevenLabsError(response: globalThis.Response): Promise<NormalizedElevenLabsError> {
  const status = response.status;
  let detailMessage = "";
  let detailStatus = "";
  try {
    const body = await response.json();
    if (typeof body?.detail === "string") {
      detailMessage = body.detail;
    } else if (body?.detail && typeof body.detail === "object") {
      detailMessage = String(body.detail.message || "");
      detailStatus = String(body.detail.status || "");
    }
  } catch {
    // Non-JSON upstream error body
  }

  const combined = `${detailStatus} ${detailMessage}`.toLowerCase();

  if (combined.includes("missing_permissions") || combined.includes("missing the permission")) {
    return {
      httpStatus: 403,
      code: "MISSING_PERMISSIONS",
      messageAr: `مفتاح ELEVENLABS_API_KEY يعمل ولكنه يفتقر إلى صلاحية معينة في لوحة ElevenLabs (${detailMessage || "راجع الصلاحيات"}).`,
      messageEn: detailMessage || "ELEVENLABS_API_KEY is missing a required permission.",
    };
  }

  if (status === 401 || combined.includes("invalid_api_key") || combined.includes("unauthorized")) {
    return {
      httpStatus: 401,
      code: "INVALID_API_KEY",
      messageAr: detailMessage
        ? `مفتاح ELEVENLABS_API_KEY غير صالح أو مرفوض من ElevenLabs: ${detailMessage}`
        : "مفتاح ELEVENLABS_API_KEY غير صالح أو يفتقر إلى الصلاحيات المطلوبة (Text to Speech / Voices Read / User Read).",
      messageEn:
        detailMessage ||
        "ELEVENLABS_API_KEY is invalid or missing required permissions (Text to Speech, Voices Read, User Read).",
    };
  }

  if (
    status === 402 ||
    combined.includes("quota_exceeded") ||
    combined.includes("insufficient") ||
    combined.includes("credit") ||
    combined.includes("character_limit")
  ) {
    return {
      httpStatus: 402,
      code: "INSUFFICIENT_CREDITS",
      messageAr: "رصيد الأحرف/النقاط في حساب ElevenLabs غير كافٍ لتوليد هذا النص. يرجى شحن الرصيد أو تقصير النص.",
      messageEn: "Insufficient ElevenLabs credits or monthly character quota exceeded.",
    };
  }

  if (status === 404 || combined.includes("voice_not_found") || combined.includes("voice_unavailable")) {
    return {
      httpStatus: 404,
      code: "VOICE_UNAVAILABLE",
      messageAr: "الصوت المختار غير متاح أو تم حذفه من حساب ElevenLabs الخاص بك. يرجى تحديث قائمة الأصوات واختيار صوت آخر.",
      messageEn: "The selected ElevenLabs voice is unavailable or no longer exists in your account.",
    };
  }

  if (status === 429 || combined.includes("too_many_requests") || combined.includes("rate_limit")) {
    return {
      httpStatus: 429,
      code: "RATE_LIMITED",
      messageAr: "تم تجاوز حد الطلبات المؤقت في ElevenLabs. يرجى الانتظار بضع ثوانٍ ثم المحاولة مجدداً.",
      messageEn: "ElevenLabs rate limit reached. Please wait a few seconds and try again.",
    };
  }

  return {
    httpStatus: status >= 400 && status < 600 ? status : 502,
    code: "UPSTREAM_ERROR",
    messageAr: detailMessage
      ? `تعذّر التواصل مع ElevenLabs: ${detailMessage}`
      : "حدث خطأ أثناء الاتصال بخدمة ElevenLabs. يرجى المحاولة مجدداً.",
    messageEn: detailMessage || "ElevenLabs API request failed. Please try again.",
  };
}

function computeServerClipHash(params: {
  text: string;
  voiceId: string;
  modelId: string;
  stability: number;
  similarityBoost: number;
  style: number;
  speed: number;
  useSpeakerBoost: boolean;
  mode: string;
}): string {
  const normalized = params.text.trim().replace(/\s+/g, " ");
  const canonical = JSON.stringify([
    normalized,
    params.voiceId,
    params.modelId,
    Number(params.stability.toFixed(2)),
    Number(params.similarityBoost.toFixed(2)),
    Number(params.style.toFixed(2)),
    Number(params.speed.toFixed(2)),
    Boolean(params.useSpeakerBoost),
    params.mode,
  ]);
  return crypto.createHash("sha256").update(canonical, "utf8").digest("hex");
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function createElevenLabsRouter(): express.Router {
  const router = express.Router();

  // 1. Public non-sensitive status check
  router.get("/status", (req: Request, res: Response) => {
    const token = extractToken(req);
    res.json({
      configured: Boolean(getElevenLabsApiKey()),
      authMode: getAuthMode(),
      isAuthenticated: verifySessionToken(token),
    });
  });

  // 2. First-run Admin Passcode Claim (only active if ELEVENLABS_ADMIN_PASSCODE is unset in env)
  router.post("/auth/claim", (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({
        code: "RATE_LIMITED",
        messageAr: "عدد محاولات تسجيل الدخول كبير جداً. يرجى الانتظار 15 دقيقة.",
        messageEn: "Too many authentication attempts. Please wait 15 minutes.",
      });
      return;
    }

    if (getAuthMode() !== "claim_required") {
      res.status(403).json({
        code: "CLAIM_DISABLED",
        messageAr: "رمز المشرف مُعدّ مسبقاً. يرجى تسجيل الدخول باستخدام الرمز.",
        messageEn: "Admin passcode is already configured. Please log in instead.",
      });
      return;
    }

    const passcode = typeof req.body?.passcode === "string" ? req.body.passcode.trim() : "";
    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({
        code: "WEAK_PASSCODE",
        messageAr: "يجب أن يتكون رمز المشرف من 8 أحرف على الأقل.",
        messageEn: "Admin passcode must be at least 8 characters long.",
      });
      return;
    }

    const salt = crypto.randomBytes(16);
    const hash = hashPasscode(passcode, salt);
    runtimeClaimedPasscode = { salt, hash };

    const token = signSessionToken();
    setSessionCookie(req, res, token);
    res.json({
      authenticated: true,
      sessionToken: token,
      authMode: "claimed",
    });
  });

  // 3. Admin Passcode Login
  router.post("/auth/login", (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({
        code: "RATE_LIMITED",
        messageAr: "عدد محاولات تسجيل الدخول كبير جداً. يرجى الانتظار 15 دقيقة.",
        messageEn: "Too many authentication attempts. Please wait 15 minutes.",
      });
      return;
    }

    const mode = getAuthMode();
    if (mode === "claim_required") {
      res.status(400).json({
        code: "CLAIM_REQUIRED",
        messageAr: "يرجى تعيين رمز مشرف جديد لأول مرة.",
        messageEn: "No admin passcode configured yet. Please create one first.",
      });
      return;
    }

    const passcode = typeof req.body?.passcode === "string" ? req.body.passcode.trim() : "";
    if (!passcode || passcode.length > 128) {
      res.status(400).json({
        code: "INVALID_PASSCODE",
        messageAr: "يرجى إدخال رمز المشرف.",
        messageEn: "Please enter the admin passcode.",
      });
      return;
    }

    const isValid =
      mode === "env"
        ? verifyPasscodeAgainstEnv(passcode, process.env.ELEVENLABS_ADMIN_PASSCODE!.trim())
        : verifyPasscodeAgainstClaimed(passcode);

    if (!isValid) {
      res.status(401).json({
        code: "WRONG_PASSCODE",
        messageAr: "رمز المشرف غير صحيح.",
        messageEn: "Incorrect admin passcode.",
      });
      return;
    }

    const token = signSessionToken();
    setSessionCookie(req, res, token);
    res.json({
      authenticated: true,
      sessionToken: token,
      authMode: mode,
    });
  });

  // 4. Admin Logout
  router.post("/auth/logout", (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ authenticated: false });
  });

  // 5. Fetch Available Voices in User's ElevenLabs Account (Authorized Only)
  router.get("/voices", requireElevenLabsAdmin, async (_req: Request, res: Response) => {
    const apiKey = getElevenLabsApiKey();
    if (!apiKey) {
      res.status(503).json({
        code: "MISSING_API_KEY",
        messageAr: "لم تتم إضافة مفتاح ELEVENLABS_API_KEY في متغيرات البيئة على الخادم بعد.",
        messageEn: "ELEVENLABS_API_KEY is not configured in server environment secrets yet.",
      });
      return;
    }

    try {
      const upstream = await fetch(`${ELEVENLABS_API_BASE}/voices`, {
        method: "GET",
        headers: {
          "xi-api-key": apiKey,
          Accept: "application/json",
        },
      });

      if (!upstream.ok) {
        const mapped = await mapElevenLabsError(upstream);
        res.status(mapped.httpStatus).json(mapped);
        return;
      }

      const data = await upstream.json();
      const rawVoices: any[] = Array.isArray(data?.voices) ? data.voices : [];

      const voices = rawVoices.map((v) => {
        const category = String(v?.category || "premade");
        const labels = v?.labels && typeof v.labels === "object" ? v.labels : {};
        const verifiedLangs: string[] = Array.isArray(v?.verified_languages)
          ? v.verified_languages.map((l: any) => String(l?.language || "").toLowerCase())
          : [];
        const searchable = `${v?.name || ""} ${v?.description || ""} ${JSON.stringify(labels)}`.toLowerCase();
        const isCustom = category !== "premade";
        const isArabicFriendly =
          verifiedLangs.some((l) => l.includes("ar") || l.includes("arabic")) ||
          searchable.includes("arabic") ||
          searchable.includes("saudi") ||
          searchable.includes("gulf") ||
          searchable.includes("egypt") ||
          searchable.includes("levant") ||
          searchable.includes("عرب");

        const isFrenchFriendly =
          verifiedLangs.some((l) => l === "fr" || l.includes("french") || l.includes("français")) ||
          searchable.includes("french") ||
          searchable.includes("français") ||
          searchable.includes("francais") ||
          searchable.includes("paris");

        return {
          voiceId: String(v?.voice_id || ""),
          name: String(v?.name || "Unnamed Voice"),
          category,
          isCustom,
          isArabicFriendly,
          isFrenchFriendly,
          description: typeof v?.description === "string" ? v.description : "",
          previewUrl: typeof v?.preview_url === "string" ? v.preview_url : "",
          labels: {
            accent: typeof labels?.accent === "string" ? labels.accent : undefined,
            gender: typeof labels?.gender === "string" ? labels.gender : undefined,
            age: typeof labels?.age === "string" ? labels.age : undefined,
            useCase: typeof labels?.use_case === "string" ? labels.use_case : undefined,
            language: typeof labels?.language === "string" ? labels.language : undefined,
          },
        };
      });

      // Sort: Custom/Cloned voices first, then Arabic-friendly voices, then alphabetical
      voices.sort((a, b) => {
        if (a.isCustom !== b.isCustom) return a.isCustom ? -1 : 1;
        if (a.isArabicFriendly !== b.isArabicFriendly) return a.isArabicFriendly ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

      res.json({ voices });
    } catch (err) {
      console.error("ElevenLabs /voices fetch failed:", err instanceof Error ? err.message : "unknown");
      res.status(502).json({
        code: "NETWORK_ERROR",
        messageAr: "تعذر الاتصال بخادم ElevenLabs لجلب الأصوات. تحقق من الاتصال ثم حاول مجدداً.",
        messageEn: "Could not reach ElevenLabs API to fetch voices.",
      });
    }
  });

  // 6. Fetch Account Subscription & Remaining Credit Balance (Authorized Only)
  router.get("/subscription", requireElevenLabsAdmin, async (_req: Request, res: Response) => {
    const apiKey = getElevenLabsApiKey();
    if (!apiKey) {
      res.status(503).json({
        code: "MISSING_API_KEY",
        messageAr: "لم تتم إضافة مفتاح ELEVENLABS_API_KEY في متغيرات البيئة على الخادم بعد.",
        messageEn: "ELEVENLABS_API_KEY is not configured in server environment secrets yet.",
      });
      return;
    }

    try {
      const upstream = await fetch(`${ELEVENLABS_API_BASE}/user/subscription`, {
        method: "GET",
        headers: {
          "xi-api-key": apiKey,
          Accept: "application/json",
        },
      });

      if (!upstream.ok) {
        const mapped = await mapElevenLabsError(upstream);
        res.status(mapped.httpStatus).json(mapped);
        return;
      }

      const sub = await upstream.json();
      const characterCount = Number(sub?.character_count ?? 0);
      const characterLimit = Number(sub?.character_limit ?? 0);
      const remainingCharacters = Math.max(0, characterLimit - characterCount);

      res.json({
        tier: String(sub?.tier || "unknown"),
        status: String(sub?.status || "active"),
        characterCount,
        characterLimit,
        remainingCharacters,
        nextResetUnix: typeof sub?.next_character_count_reset_unix === "number"
          ? sub.next_character_count_reset_unix
          : null,
      });
    } catch (err) {
      console.error("ElevenLabs /subscription fetch failed:", err instanceof Error ? err.message : "unknown");
      res.status(502).json({
        code: "NETWORK_ERROR",
        messageAr: "تعذر جلب رصيد حساب ElevenLabs حالياً.",
        messageEn: "Could not fetch ElevenLabs subscription credit balance.",
      });
    }
  });

  // 7. Generate Arabic Speech Audio (Authorized Only + Mandatory Paid Confirmation)
  router.post("/generate", requireElevenLabsAdmin, async (req: Request, res: Response) => {
    const apiKey = getElevenLabsApiKey();
    if (!apiKey) {
      res.status(503).json({
        code: "MISSING_API_KEY",
        messageAr: "لم تتم إضافة مفتاح ELEVENLABS_API_KEY في متغيرات البيئة على الخادم بعد.",
        messageEn: "ELEVENLABS_API_KEY is not configured in server environment secrets yet.",
      });
      return;
    }

    const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const voiceId = typeof req.body?.voiceId === "string" ? req.body.voiceId.trim() : "";
    const modelId = typeof req.body?.modelId === "string" ? req.body.modelId.trim() : "eleven_multilingual_v2";
    const mode = req.body?.mode === "phonics" ? "phonics" : "standard";
    const confirmedPaid = req.body?.confirmedPaid === true;

    if (!confirmedPaid) {
      res.status(400).json({
        code: "CONFIRMATION_REQUIRED",
        messageAr: "يلزم تأكيد استهلاك الرصيد صراحة قبل إرسال طلب التوليد إلى ElevenLabs.",
        messageEn: "Explicit paid credit confirmation is required before generating audio.",
      });
      return;
    }

    if (!rawText || rawText.length > 5000) {
      res.status(400).json({
        code: "INVALID_TEXT",
        messageAr: "يرجى إدخال نص عربي صالح (بين 1 و 5000 حرف).",
        messageEn: "Please provide valid text between 1 and 5000 characters.",
      });
      return;
    }

    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(voiceId)) {
      res.status(400).json({
        code: "INVALID_VOICE_ID",
        messageAr: "معرّف الصوت غير صالح. يرجى اختيار صوت من القائمة.",
        messageEn: "Invalid voiceId format.",
      });
      return;
    }

    if (!ALLOWED_MODELS.has(modelId)) {
      res.status(400).json({
        code: "INVALID_MODEL",
        messageAr: "النموذج الصوتي المختار غير مدعوم.",
        messageEn: "Unsupported ElevenLabs model selected.",
      });
      return;
    }

    const vs = req.body?.voiceSettings || {};
    const stability = clampNumber(vs.stability, 0, 1, 0.5);
    const similarityBoost = clampNumber(vs.similarityBoost, 0, 1, 0.78);
    const style = clampNumber(vs.style, 0, 1, 0.25);
    const speed = clampNumber(vs.speed, 0.7, 1.2, 0.95);
    const useSpeakerBoost = vs.useSpeakerBoost !== false;

    const clipHash = computeServerClipHash({
      text: rawText,
      voiceId,
      modelId,
      stability,
      similarityBoost,
      style,
      speed,
      useSpeakerBoost,
      mode,
    });

    // Server memory cache hit — return without spending ElevenLabs credits
    const cached = serverAudioCache.get(clipHash);
    if (cached) {
      res.json({
        clipHash,
        ...cached,
        fromServerCache: true,
      });
      return;
    }

    const charCount = rawText.length;
    const multiplier = MODEL_CREDIT_MULTIPLIER[modelId] ?? 1;
    const estimatedCredits = Math.ceil(charCount * multiplier);

    const languageCode =
      req.body?.languageCode === "fr" || req.body?.languageCode === "ar"
        ? req.body.languageCode
        : "auto";

    // Choose compact high-clarity MP3 format for longer paragraphs so cloud storage stays fast
    const outputFormat = charCount > 800 ? "mp3_44100_64" : "mp3_44100_128";

    try {
      const payload: Record<string, unknown> = {
        text: rawText,
        model_id: modelId,
        voice_settings: {
          stability,
          similarity_boost: similarityBoost,
          style,
          use_speaker_boost: useSpeakerBoost,
          speed,
        },
      };

      // Only attach language_code for models that explicitly accept it
      if (
        languageCode !== "auto" &&
        (modelId === "eleven_flash_v2_5" || modelId === "eleven_turbo_v2_5")
      ) {
        payload.language_code = languageCode;
      }

      const upstream = await fetch(
        `${ELEVENLABS_API_BASE}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=${outputFormat}`,
        {
          method: "POST",
          headers: {
            "xi-api-key": apiKey,
            "Content-Type": "application/json",
            Accept: "audio/mpeg",
          },
          body: JSON.stringify(payload),
        }
      );

      if (!upstream.ok) {
        const mapped = await mapElevenLabsError(upstream);
        res.status(mapped.httpStatus).json(mapped);
        return;
      }

      const arrayBuffer = await upstream.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      if (buffer.byteLength < 100) {
        res.status(502).json({
          code: "EMPTY_AUDIO",
          messageAr: "أعاد ElevenLabs ملفاً صوتياً فارغاً. يرجى مراجعة النص أو اختيار صوت آخر.",
          messageEn: "ElevenLabs returned an empty audio response.",
        });
        return;
      }

      const audioBase64 = buffer.toString("base64");
      const result: ServerCachedAudio = {
        audioBase64,
        byteLength: buffer.byteLength,
        charCount,
        estimatedCredits,
        mimeType: "audio/mpeg",
        createdAt: Date.now(),
      };

      if (serverAudioCache.size >= MAX_SERVER_CACHE_ITEMS) {
        const oldestKey = serverAudioCache.keys().next().value;
        if (oldestKey) serverAudioCache.delete(oldestKey);
      }
      serverAudioCache.set(clipHash, result);

      res.json({
        clipHash,
        ...result,
        fromServerCache: false,
      });
    } catch (err) {
      console.error("ElevenLabs TTS generation error:", err instanceof Error ? err.message : "unknown");
      res.status(502).json({
        code: "NETWORK_ERROR",
        messageAr: "تعذر الاتصال بخدمة ElevenLabs لتوليد الصوت. لم يتم استهلاك الرصيد على الأرجح — حاول مجدداً.",
        messageEn: "Network error while contacting ElevenLabs TTS endpoint.",
      });
    }
  });

  // 8. Fixed, Server-Cached French Speech Test ("Bonjour !")
  // Strictly hardcoded to the 9-character phrase "Bonjour !" and cached in memory after the first call,
  // so visitors can play it without ever triggering arbitrary paid TTS requests.
  router.get("/french-bonjour", async (_req: Request, res: Response) => {
    const apiKey = getElevenLabsApiKey();
    if (!apiKey) {
      res.status(503).json({
        code: "MISSING_API_KEY",
        messageAr: "لم تتم إضافة مفتاح ELEVENLABS_API_KEY في متغيرات البيئة على الخادم بعد.",
        messageEn: "ELEVENLABS_API_KEY is not configured in server environment secrets yet.",
      });
      return;
    }

    if (frenchBonjourCache) {
      res.setHeader("Content-Type", "audio/mpeg");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.setHeader("X-ElevenLabs-Cache", "HIT");
      res.setHeader("X-ElevenLabs-Model", frenchBonjourCache.modelId);
      res.setHeader("X-ElevenLabs-Voice-Name", encodeURIComponent(frenchBonjourCache.voiceName));
      res.send(frenchBonjourCache.buffer);
      return;
    }

    try {
      if (!frenchBonjourInFlight) {
        frenchBonjourInFlight = (async (): Promise<FixedAudioCacheEntry> => {
          // 1. Try to resolve a French/custom voice from the user's account;
          //    if the scoped key lacks voices_read permission, fall back to ElevenLabs built-in multilingual voice (Sarah).
          let chosenVoiceId = "EXAVITQu4vr4xnSDxMaL";
          let chosenVoiceName = "Sarah (Multilingual)";

          const voicesRes = await fetch(`${ELEVENLABS_API_BASE}/voices`, {
            method: "GET",
            headers: {
              "xi-api-key": apiKey,
              Accept: "application/json",
            },
          });

          if (voicesRes.ok) {
            const voicesJson = await voicesRes.json();
            const list: any[] = Array.isArray(voicesJson?.voices) ? voicesJson.voices : [];
            if (list.length > 0) {
              const scored = list.map((v) => {
                const searchable = `${v?.name || ""} ${v?.description || ""} ${JSON.stringify(v?.labels || {})}`.toLowerCase();
                const verifiedLangs: string[] = Array.isArray(v?.verified_languages)
                  ? v.verified_languages.map((l: any) => String(l?.language || "").toLowerCase())
                  : [];
                let score = 0;
                if (verifiedLangs.some((l) => l === "fr" || l.includes("french"))) score += 100;
                if (searchable.includes("french") || searchable.includes("français") || searchable.includes("francais")) score += 80;
                if (String(v?.category || "premade") !== "premade") score += 20;
                return { voice: v, score };
              });
              scored.sort((a, b) => b.score - a.score);
              const chosen = scored[0].voice;
              chosenVoiceId = String(chosen.voice_id);
              chosenVoiceName = String(chosen.name || "ElevenLabs Voice");
            }
          }

          const modelId = "eleven_multilingual_v2";

          // 2. Generate natural French audio for "Bonjour !" using ElevenLabs official TTS endpoint
          const ttsRes = await fetch(
            `${ELEVENLABS_API_BASE}/text-to-speech/${encodeURIComponent(chosenVoiceId)}?output_format=mp3_44100_128`,
            {
              method: "POST",
              headers: {
                "xi-api-key": apiKey,
                "Content-Type": "application/json",
                Accept: "audio/mpeg",
              },
              body: JSON.stringify({
                text: "Bonjour !",
                model_id: modelId,
                voice_settings: {
                  stability: 0.55,
                  similarity_boost: 0.78,
                  style: 0.25,
                  use_speaker_boost: true,
                },
              }),
            }
          );

          if (!ttsRes.ok) {
            const mapped = await mapElevenLabsError(ttsRes);
            throw mapped;
          }

          const arrBuf = await ttsRes.arrayBuffer();
          const buf = Buffer.from(arrBuf);
          if (buf.byteLength < 100) {
            throw {
              httpStatus: 502,
              code: "EMPTY_AUDIO",
              messageAr: "أعاد ElevenLabs ملفاً صوتياً فارغاً لكلمة Bonjour !.",
              messageEn: "ElevenLabs returned an empty audio buffer for Bonjour !.",
            };
          }

          return {
            buffer: buf,
            voiceName: chosenVoiceName,
            modelId,
            createdAt: Date.now(),
          };
        })();
      }

      const generated = await frenchBonjourInFlight;
      frenchBonjourCache = generated;

      res.setHeader("Content-Type", "audio/mpeg");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.setHeader("X-ElevenLabs-Cache", "MISS");
      res.setHeader("X-ElevenLabs-Model", generated.modelId);
      res.setHeader("X-ElevenLabs-Voice-Name", encodeURIComponent(generated.voiceName));
      res.send(generated.buffer);
    } catch (err: any) {
      if (err && typeof err.httpStatus === "number" && typeof err.code === "string") {
        res.status(err.httpStatus).json({
          code: err.code,
          messageAr: err.messageAr,
          messageEn: err.messageEn,
        });
        return;
      }
      console.error("ElevenLabs /french-bonjour error:", err instanceof Error ? err.message : "unknown");
      res.status(502).json({
        code: "NETWORK_ERROR",
        messageAr: "تعذر توليد الصوت الفرنسي لكلمة Bonjour ! عبر ElevenLabs.",
        messageEn: "Failed to generate French audio for Bonjour ! via ElevenLabs.",
      });
    } finally {
      frenchBonjourInFlight = null;
    }
  });

  // 9. Admin-only: Set or reset the default Arabic teaching voice for lesson reading
  router.post("/default-arabic-voice", requireElevenLabsAdmin, async (req: Request, res: Response) => {
    const voiceId = typeof req.body?.voiceId === "string" ? req.body.voiceId.trim() : "";
    const voiceName = typeof req.body?.voiceName === "string" ? req.body.voiceName.trim().slice(0, 120) : "";

    if (!voiceId) {
      clearAdminPreferredArabicVoice();
      const resolved = await resolveEducationalArabicVoice(true);
      res.json({ updated: true, voice: resolved });
      return;
    }

    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(voiceId)) {
      res.status(400).json({
        code: "INVALID_VOICE_ID",
        messageAr: "معرّف الصوت غير صالح.",
        messageEn: "Invalid voiceId format.",
      });
      return;
    }

    setAdminPreferredArabicVoice(voiceId, voiceName || "Arabic Teaching Voice");
    const resolved = await resolveEducationalArabicVoice();
    res.json({ updated: true, voice: resolved });
  });

  return router;
}
