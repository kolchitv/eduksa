export type ElevenLabsModelId =
  | 'eleven_multilingual_v2'
  | 'eleven_v3'
  | 'eleven_flash_v2_5';

export type NarrationPresetId =
  | 'child_storyteller'
  | 'phonics_teacher'
  | 'calm_reader'
  | 'custom';

export type GenerationMode = 'standard' | 'phonics';

export type SpeechLanguageCode = 'auto' | 'ar' | 'fr';

export interface ElevenLabsVoiceSettings {
  stability: number;
  similarityBoost: number;
  style: number;
  speed: number;
  useSpeakerBoost: boolean;
}

export interface ElevenLabsVoice {
  voiceId: string;
  name: string;
  category: string;
  isCustom: boolean;
  isArabicFriendly: boolean;
  isFrenchFriendly?: boolean;
  description: string;
  previewUrl: string;
  labels: {
    accent?: string;
    gender?: string;
    age?: string;
    useCase?: string;
    language?: string;
  };
}

export interface ElevenLabsSubscription {
  tier: string;
  status: string;
  characterCount: number;
  characterLimit: number;
  remainingCharacters: number;
  nextResetUnix: number | null;
}

export interface ElevenLabsStatus {
  configured: boolean;
  authMode: 'env' | 'claim_required' | 'claimed';
  isAuthenticated: boolean;
}

export interface ElevenLabsApiError {
  code: string;
  messageAr: string;
  messageEn: string;
}

export interface ElevenLabsSavedClip {
  clipHash: string;
  normalizedTextKey: string;
  plainTextKey: string;
  text: string;
  title: string;
  voiceId: string;
  voiceName: string;
  modelId: string;
  presetId: string;
  mode: GenerationMode;
  stability: number;
  similarityBoost: number;
  style: number;
  speed: number;
  useSpeakerBoost: boolean;
  charCount: number;
  estimatedCredits: number;
  chunkCount: number;
  byteLength: number;
  mimeType: string;
  lessonTag: string;
  isLessonActive: boolean;
  segmentIndex: number;
  parentGroupId: string;
  createdByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface GeneratedAudioSegment {
  index: number;
  text: string;
  clipHash: string;
  audioBase64: string;
  blobUrl: string;
  byteLength: number;
  charCount: number;
  estimatedCredits: number;
  reusedFromCache: boolean;
  savedToCloud: boolean;
}

export interface ElevenLabsStudioRequest {
  text: string;
  title?: string;
  lessonTag?: string;
  autoPhonics?: boolean;
  initialTab?: 'generate' | 'phonics_lab' | 'library';
}
