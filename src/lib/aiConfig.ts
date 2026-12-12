export type GeminiModelId =
  | 'gemini-3-flash-preview'
  | 'gemini-3-pro-preview'
  | 'gemini-2.5-flash';

export type FallbackModelId =
  | GeminiModelId
  | 'gemini-3.5-flash-lite'
  | 'gemini-3.1-flash-lite';

const EXTRA_SAFETY_FALLBACK_MODELS: FallbackModelId[] = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];

export interface AiModelOption {
  id: GeminiModelId;
  name: string;
  badge: string;
  isDefault?: boolean;
  description: string;
  highlight: string;
}

export const AI_MODELS: AiModelOption[] = [
  {
    id: 'gemini-3-flash-preview',
    name: 'Gemini 3 Flash Preview',
    badge: 'Default',
    isDefault: true,
    description: 'Tốc độ phản hồi nhanh, tiết kiệm hạn mức miễn phí, phù hợp gợi ý ý tưởng và nhận xét bài vẽ.',
    highlight: 'Khuyên dùng · Nhanh & Ổn định',
  },
  {
    id: 'gemini-3-pro-preview',
    name: 'Gemini 3 Pro Preview',
    badge: 'Chuyên sâu',
    description: 'Phân tích tranh và đưa ra góp ý sư phạm chi tiết hơn cho các bài vẽ phức tạp.',
    highlight: 'Phân tích sâu · Chi tiết cao',
  },
  {
    id: 'gemini-2.5-flash',
    name: 'Gemini 2.5 Flash',
    badge: 'Dự phòng',
    description: 'Model ổn định, tự động dự phòng khi các model preview gặp quá tải hoặc hết quota.',
    highlight: 'Ổn định · Dự phòng linh hoạt',
  },
];

export const DEFAULT_AI_MODEL: GeminiModelId = 'gemini-3-flash-preview';

export const GEMINI_API_KEY_URL = 'https://aistudio.google.com/api-keys';

const STORAGE_KEY_API_KEY = 'lkl_gemini_api_key';
const STORAGE_KEY_MODEL = 'lkl_gemini_model';

export function isValidModelId(value: string | null | undefined): value is GeminiModelId {
  return AI_MODELS.some((m) => m.id === value);
}

export function getEnvFallbackApiKey(): string {
  try {
    return (import.meta.env?.VITE_GEMINI_API_KEY || '').trim();
  } catch {
    return '';
  }
}

export function getLocalOnlyApiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(STORAGE_KEY_API_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function getStoredApiKey(): string {
  const localKey = getLocalOnlyApiKey();
  if (localKey) return localKey;
  return getEnvFallbackApiKey();
}

export function saveStoredApiKey(apiKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    const cleaned = apiKey.trim();
    if (cleaned) {
      window.localStorage.setItem(STORAGE_KEY_API_KEY, cleaned);
    } else {
      window.localStorage.removeItem(STORAGE_KEY_API_KEY);
    }
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function clearStoredApiKey(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY_API_KEY);
  } catch {
    // Ignore
  }
}

export function getStoredModel(): GeminiModelId {
  if (typeof window === 'undefined') return DEFAULT_AI_MODEL;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY_MODEL);
    if (isValidModelId(saved)) return saved;
  } catch {
    // Ignore
  }
  return DEFAULT_AI_MODEL;
}

export function saveStoredModel(model: GeminiModelId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY_MODEL, model);
  } catch {
    // Ignore
  }
}

/**
 * Returns the ordered fallback chain starting with the user's selected model,
 * followed immediately by the remaining models in the configured fallback order,
 * plus extra safety fallback models for newer API keys.
 */
export function getFallbackModelOrder(preferredModel?: GeminiModelId): FallbackModelId[] {
  const first: GeminiModelId = isValidModelId(preferredModel)
    ? preferredModel
    : getStoredModel();
  const rest = AI_MODELS.map((m) => m.id).filter((id) => id !== first);
  return [first, ...rest, ...EXTRA_SAFETY_FALLBACK_MODELS];
}
