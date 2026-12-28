import { lookupOfflineTranslation } from '../data/offlineTranslateCache';

export interface TargetLangOption {
  code: string;
  shortCode: string;
  nameId: string;
  flag: string;
  myMemoryCode: string;
  bcp47: string;
}

export const TARGET_LANG_OPTIONS: TargetLangOption[] = [
  { code: 'id', shortCode: 'ID', nameId: 'Indonesia', flag: '🇮🇩', myMemoryCode: 'id', bcp47: 'id-ID' },
  { code: 'en', shortCode: 'EN', nameId: 'Inggris', flag: '🇬🇧', myMemoryCode: 'en', bcp47: 'en-US' },
  { code: 'ar', shortCode: 'AR', nameId: 'Arab', flag: '🇸🇦', myMemoryCode: 'ar', bcp47: 'ar-SA' },
  { code: 'zh', shortCode: 'ZH', nameId: 'Mandarin', flag: '🇨🇳', myMemoryCode: 'zh-CN', bcp47: 'zh-CN' },
  { code: 'ja', shortCode: 'JA', nameId: 'Jepang', flag: '🇯🇵', myMemoryCode: 'ja', bcp47: 'ja-JP' },
  { code: 'ko', shortCode: 'KO', nameId: 'Korea', flag: '🇰🇷', myMemoryCode: 'ko', bcp47: 'ko-KR' },
  { code: 'es', shortCode: 'ES', nameId: 'Spanyol', flag: '🇪🇸', myMemoryCode: 'es', bcp47: 'es-ES' },
  { code: 'fr', shortCode: 'FR', nameId: 'Perancis', flag: '🇫🇷', myMemoryCode: 'fr', bcp47: 'fr-FR' },
  { code: 'de', shortCode: 'DE', nameId: 'Jerman', flag: '🇩🇪', myMemoryCode: 'de', bcp47: 'de-DE' },
  { code: 'ru', shortCode: 'RU', nameId: 'Rusia', flag: '🇷🇺', myMemoryCode: 'ru', bcp47: 'ru-RU' },
  { code: 'hi', shortCode: 'HI', nameId: 'Hindi', flag: '🇮🇳', myMemoryCode: 'hi', bcp47: 'hi-IN' },
  { code: 'ms', shortCode: 'MS', nameId: 'Melayu', flag: '🇲🇾', myMemoryCode: 'ms', bcp47: 'ms-MY' },
];

export function getTargetLangOption(code?: string): TargetLangOption {
  const norm = (code || 'en').toLowerCase();
  if (norm === 'zh-cn') return TARGET_LANG_OPTIONS.find((l) => l.code === 'zh')!;
  return TARGET_LANG_OPTIONS.find((l) => l.code === norm) || TARGET_LANG_OPTIONS[1];
}

// Persistent + In-memory cache to protect MyMemory free quota (10,000 words/day)
const MM_CACHE_KEY = 'temansekitar_mm_cache_v1';
const memoryCache = new Map<string, string>();
let cacheHydrated = false;

function hydrateCache() {
  if (cacheHydrated || typeof window === 'undefined') return;
  cacheHydrated = true;
  try {
    const raw = localStorage.getItem(MM_CACHE_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw) as Record<string, string>;
    Object.entries(obj).forEach(([k, v]) => {
      if (typeof v === 'string' && v.trim()) memoryCache.set(k, v);
    });
  } catch {
    // ignore storage errors
  }
}

function saveCacheEntry(key: string, value: string) {
  memoryCache.set(key, value);
  try {
    const entries = Array.from(memoryCache.entries()).slice(-300);
    localStorage.setItem(MM_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage quota errors
  }
}

function normalizePhrase(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

// Extra offline fallback dictionary for common chat phrases across requested languages
const QUICK_OFFLINE_ID_EN: Record<string, string> = {
  'halo': 'Hello',
  'hai': 'Hi',
  'halo apa kabar': 'Hello how are you',
  'apa kabar': 'How are you',
  'selamat pagi': 'Good morning',
  'selamat siang': 'Good afternoon',
  'selamat sore': 'Good evening',
  'selamat malam': 'Good night',
  'terima kasih': 'Thank you',
  'terima kasih banyak': 'Thank you very much',
  'sama sama': 'You are welcome',
  'sampai jumpa': 'See you',
  'sampai jumpa lagi': 'See you again',
  'maaf': 'Sorry',
  'permisi': 'Excuse me',
  'tolong': 'Please help',
  'saya baik': 'I am good',
  'baik baik saja': 'Doing well',
  'kamu di mana': 'Where are you',
  'lagi apa': 'What are you doing',
  'senang bertemu denganmu': 'Nice to meet you',
  'selamat pagi bagaimana harimu di amerika': 'Good morning, how is your day in America?',
  'halo sarah apa kabar': 'Hello Sarah, how are you?',
  'saya suka': 'I like it',
  'bagus sekali': 'Very good',
  'keren banget': 'So cool',
  'ya': 'Yes',
  'tidak': 'No',
  'besok': 'Tomorrow',
  'hari ini': 'Today',
  'sekarang': 'Now',
  'nanti': 'Later',
  'hati hati': 'Take care',
  'semangat': 'Keep going',
  'tunggu sebentar': 'Wait a moment',
};

export interface FreeTranslateResult {
  translatedText: string;
  source: 'cache' | 'mymemory' | 'offline' | 'same';
  elapsedSec: number;
}

function lookupExtraOffline(text: string, fromCode: string, toCode: string): string | null {
  const clean = normalizePhrase(text).replace(/[?.!,;:]+$/g, '');
  if (fromCode === 'id' && toCode === 'en') {
    if (QUICK_OFFLINE_ID_EN[clean]) return QUICK_OFFLINE_ID_EN[clean];
  }
  if (fromCode === 'en' && toCode === 'id') {
    const rev = Object.entries(QUICK_OFFLINE_ID_EN).find(
      ([, v]) => normalizePhrase(v).replace(/[?.!,;:]+$/g, '') === clean
    );
    if (rev) return rev[0].charAt(0).toUpperCase() + rev[0].slice(1);
  }
  const hit = lookupOfflineTranslation(text, toCode, fromCode);
  return hit?.translatedText || null;
}

/**
 * 100% Free Translation via MyMemory API (no API key required) with persistent cache
 * and instant offline dictionary fallback.
 */
export async function translateFreeMyMemory(
  text: string,
  fromCode: string,
  toCode: string,
  timeoutMs = 2400
): Promise<FreeTranslateResult> {
  const t0 = performance.now();
  const trimmed = text.trim();
  const from = getTargetLangOption(fromCode);
  const to = getTargetLangOption(toCode);

  if (!trimmed) {
    return { translatedText: '', source: 'same', elapsedSec: 0 };
  }
  if (from.code === to.code) {
    return { translatedText: trimmed, source: 'same', elapsedSec: 0.01 };
  }

  hydrateCache();
  const cacheKey = `${from.myMemoryCode}|${to.myMemoryCode}::${normalizePhrase(trimmed)}`;
  const cached = memoryCache.get(cacheKey);
  if (cached) {
    return {
      translatedText: cached,
      source: 'cache',
      elapsedSec: Math.max(0.05, Number(((performance.now() - t0) / 1000).toFixed(2))),
    };
  }

  // Try real free MyMemory API
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed)}&langpair=${encodeURIComponent(`${from.myMemoryCode}|${to.myMemoryCode}`)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (res.ok) {
      const data = (await res.json()) as {
        responseStatus?: number;
        responseData?: { translatedText?: string };
      };
      const raw = data?.responseData?.translatedText?.trim() || '';
      const isQuotaMsg =
        /MYMEMORY WARNING|QUERY LENGTH LIMIT|PLEASE SELECT TWO DISTINCT/i.test(raw);
      if (raw && !isQuotaMsg && data.responseStatus !== 429) {
        // Decode any simple HTML entities returned by MyMemory
        const decoded = raw
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>');
        saveCacheEntry(cacheKey, decoded);
        return {
          translatedText: decoded,
          source: 'mymemory',
          elapsedSec: Math.max(0.1, Number(((performance.now() - t0) / 1000).toFixed(2))),
        };
      }
    }
  } catch {
    // network offline or timeout -> fall through to offline cache dictionary
  } finally {
    window.clearTimeout(timer);
  }

  // Fallback to offline dictionary so chat never shows blank error
  const offline = lookupExtraOffline(trimmed, from.code, to.code);
  if (offline) {
    saveCacheEntry(cacheKey, offline);
    return {
      translatedText: offline,
      source: 'offline',
      elapsedSec: 0.1,
    };
  }

  return {
    translatedText: trimmed,
    source: 'offline',
    elapsedSec: 0.1,
  };
}

/**
 * Free Text-to-Speech via native browser SpeechSynthesis (Rp 0, no API key).
 */
export function speakFreeText(
  text: string,
  langCode: string,
  opts?: { rate?: number; onEnd?: () => void }
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const langObj = getTargetLangOption(langCode);
    const utter = new SpeechSynthesisUtterance(text.trim());
    utter.lang = langObj.bcp47;
    utter.rate = opts?.rate ?? 1.0;
    utter.onend = () => opts?.onEnd?.();
    utter.onerror = () => opts?.onEnd?.();
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    opts?.onEnd?.();
    return false;
  }
}

export function stopSpeaking() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

export interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export function createSpeechRecognition(langBcp47 = 'id-ID'): BrowserSpeechRecognition | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) return null;
  const recognition = new Ctor();
  recognition.lang = langBcp47;
  return recognition;
}
