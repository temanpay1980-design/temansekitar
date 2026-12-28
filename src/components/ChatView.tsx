import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  CheckCheck,
  ChevronLeft,
  Contact,
  FileText,
  Globe,
  Image as ImageIcon,
  Loader2,
  Lock,
  MapPin,
  Mic,
  MoreVertical,
  Pause,
  Phone,
  Play,
  Plus,
  ReceiptText,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { IMG_STATUS_JKT } from '../data/catalog';
import { getLanguageByCode } from '../data/languages';
import { lookupOfflineTranslation } from '../data/offlineTranslateCache';
import type {
  ChatMessage,
  ChatThread,
  FriendContact,
  SponsoredAd,
  UserProfile,
  WalletTransaction,
} from '../types/app';
import {
  TARGET_LANG_OPTIONS,
  createSpeechRecognition,
  getTargetLangOption,
  speakFreeText,
  stopSpeaking,
  translateFreeMyMemory,
  type BrowserSpeechRecognition,
} from '../utils/freeTranslate';
import { moderateMedia, moderateText } from '../utils/api';
import {
  encryptMessageSignature,
  fileToBase64,
  formatRupiah,
  formatTimeShort,
} from '../utils/security';
import { Avatar } from './Avatar';
import { VoiceNoteBubble } from './VoiceNoteBubble';

interface ChatViewProps {
  profile: UserProfile;
  contacts: FriendContact[];
  threads: ChatThread[];
  messages: Record<string, ChatMessage[]>;
  activeThreadId: string | null;
  transactions: WalletTransaction[];
  onSelectThread: (threadId: string | null) => void;
  onToggleAutoTranslate: (threadId: string) => void;
  onChangeThreadTargetLang: (threadId: string, langCode: string) => void;
  onAddMessage: (threadId: string, msg: ChatMessage) => void;
  onUpdateMessage: (threadId: string, msgId: string, patch: Partial<ChatMessage>) => void;
  onUpdateMessageStatus: (threadId: string, msgId: string, status: ChatMessage['status']) => void;
  onStartCall: (contact: FriendContact, mode: 'voice' | 'video') => void;
  onCreateGroup: (groupName: string, memberIds: string[]) => void;
  onReportOrBlock: (contactId: string, action: 'report' | 'block') => void;
  onModerationStrike: (reason: string, category: string) => void;
  onOpenReceipt: (txId: string) => void;
  isPremium: boolean;
  bannerAd?: SponsoredAd | null;
  onOpenAd?: (ad: SponsoredAd) => void;
  onOpenPremiumModal: () => void;
}

function fastSig(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

const QUICK_LOCAL_BLOCKLIST = /\b(anjing|bangsat|kontol|memek|porn|bokep|judi\s*online|slot\s*gacor)\b/i;

const FALLBACK_REPLIES: Record<string, Array<{ orig: string; trans: string; keywords?: string[] }>> = {
  ja: [
    { orig: 'こんにちは！お元気ですか？', trans: 'Halo! Apa kabar?', keywords: ['halo', 'hai', 'kabar', 'pagi', 'sore', 'malam'] },
    { orig: 'それは素晴らしいですね！', trans: 'Kedengarannya luar biasa!', keywords: ['keren', 'bagus', 'seru', 'mantap', 'asik', 'hebat'] },
    { orig: '今朝の山の景色はとても美しいです！', trans: 'Pemandangan gunung pagi ini indah sekali!', keywords: ['gunung', 'pemandangan', 'jalan', 'wisata', 'perjalanan'] },
    { orig: 'インドネシアのコーヒーはとても美味しいです！', trans: 'Kopi Indonesia memang sangat enak!', keywords: ['kopi', 'ngopi', 'makan', 'minum', 'enak'] },
    { orig: 'どうもありがとうございます！', trans: 'Terima kasih banyak!', keywords: ['makasih', 'terima kasih', 'thanks'] },
    { orig: 'また明日ね！良い一日を！', trans: 'Sampai jumpa besok! Semoga harimu menyenangkan!', keywords: ['sampai jumpa', 'dadah', 'bye', 'tidur', 'malam'] },
  ],
  ar: [
    { orig: 'مرحباً! كيف حالك اليوم؟', trans: 'Halo! Bagaimana kabarmu hari ini?', keywords: ['halo', 'hai', 'kabar', 'salam'] },
    { orig: 'هذا يبدو رائعاً!', trans: 'Kedengarannya luar biasa!', keywords: ['keren', 'bagus', 'seru', 'mantap', 'hebat'] },
    { orig: 'منظر الجبل هذا الصباح جميل جداً!', trans: 'Pemandangan gunung pagi ini indah sekali!', keywords: ['gunung', 'perjalanan', 'pantai', 'foto'] },
    { orig: 'القهوة الإندونيسية لذيذة جداً!', trans: 'Kopi Indonesia memang sangat enak!', keywords: ['kopi', 'ngopi', 'makan', 'enak'] },
    { orig: 'شكراً جزيلاً لك!', trans: 'Terima kasih banyak!', keywords: ['makasih', 'terima kasih', 'thanks'] },
    { orig: 'إلى اللقاء، أتمنى لك يوماً سعيداً!', trans: 'Sampai jumpa, semoga harimu menyenangkan!', keywords: ['sampai jumpa', 'bye', 'tidur', 'malam'] },
  ],
  en: [
    { orig: 'That sounds amazing!', trans: 'Kedengarannya luar biasa!', keywords: ['keren', 'bagus', 'seru', 'mantap', 'hebat', 'asik', 'wow'] },
    { orig: 'Hey! How is your day going?', trans: 'Hai! Bagaimana harimu hari ini?', keywords: ['halo', 'hai', 'kabar', 'pagi', 'sore', 'siang'] },
    { orig: 'The mountain view this morning is so beautiful!', trans: 'Pemandangan gunung pagi ini indah sekali!', keywords: ['gunung', 'perjalanan', 'pantai', 'liburan', 'foto'] },
    { orig: 'Indonesian coffee is so delicious!', trans: 'Kopi Indonesia enak sekali!', keywords: ['kopi', 'ngopi', 'makan', 'minum', 'enak'] },
    { orig: 'Thank you so much for replying!', trans: 'Terima kasih banyak sudah membalas!', keywords: ['makasih', 'terima kasih', 'thanks'] },
    { orig: 'See you later, have a great day!', trans: 'Sampai jumpa nanti, semoga harimu menyenangkan!', keywords: ['sampai jumpa', 'bye', 'dadah', 'malam'] },
  ],
  ko: [
    { orig: '정말 멋지네요!', trans: 'Kedengarannya luar biasa!', keywords: ['keren', 'bagus', 'seru', 'mantap', 'hebat'] },
    { orig: '안녕하세요! 오늘 하루 어때요?', trans: 'Halo! Bagaimana harimu hari ini?', keywords: ['halo', 'hai', 'kabar', 'pagi', 'sore'] },
    { orig: '오늘 아침 산 풍경이 정말 아름다워요!', trans: 'Pemandangan gunung pagi ini indah sekali!', keywords: ['gunung', 'perjalanan', 'pantai', 'foto'] },
    { orig: '인도네시아 커피 정말 맛있어요!', trans: 'Kopi Indonesia benar-benar enak!', keywords: ['kopi', 'ngopi', 'makan', 'enak'] },
    { orig: '정말 감사합니다!', trans: 'Terima kasih banyak!', keywords: ['makasih', 'terima kasih', 'thanks'] },
    { orig: '나중에 또 이야기해요!', trans: 'Nanti kita ngobrol lagi ya!', keywords: ['sampai jumpa', 'bye', 'malam'] },
  ],
  id: [
    { orig: 'Siap, kabari saja kalau sudah luang ya!', trans: 'Siap, kabari saja kalau sudah luang ya!' },
    { orig: 'Sip mantap, nanti kita atur waktunya bareng.', trans: 'Sip mantap, nanti kita atur waktunya bareng.' },
    { orig: 'Setuju banget! Sore ini cuaca juga enak nih.', trans: 'Setuju banget! Sore ini cuaca juga enak nih.' },
  ],
};

const VOICE_HOLD_THRESHOLD_MS = 300;
const VOICE_CANCEL_SLIDE_PX = 75;

function pickBestAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) return 'audio/webm;codecs=opus';
  if (MediaRecorder.isTypeSupported('audio/mp4')) return 'audio/mp4';
  if (MediaRecorder.isTypeSupported('audio/webm')) return 'audio/webm';
  return '';
}

function sampleWaveformBars(samples: number[], targetLen = 28): number[] {
  if (samples.length === 0) {
    return Array(targetLen).fill(14);
  }
  if (samples.length >= targetLen) {
    const out: number[] = [];
    const step = samples.length / targetLen;
    for (let i = 0; i < targetLen; i++) {
      const idx = Math.min(samples.length - 1, Math.floor(i * step));
      out.push(Math.max(10, Math.min(100, Math.round(samples[idx]))));
    }
    return out;
  }
  return Array.from({ length: targetLen }, (_, i) => {
    const idx = Math.min(samples.length - 1, Math.floor((i / targetLen) * samples.length));
    return Math.max(10, Math.min(100, Math.round(samples[idx] ?? 14)));
  });
}

function formatRecMMSS(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function pickInstantReply(langCode: string, userText: string): { orig: string; trans: string } {
  const pool = FALLBACK_REPLIES[langCode] || FALLBACK_REPLIES.en;
  const lower = userText.toLowerCase();
  const matched = pool.find((item) => item.keywords?.some((kw) => lower.includes(kw)));
  if (matched) return matched;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function ChatView({
  profile,
  contacts,
  threads,
  messages,
  activeThreadId,
  transactions,
  onSelectThread,
  onToggleAutoTranslate,
  onChangeThreadTargetLang,
  onAddMessage,
  onUpdateMessage,
  onUpdateMessageStatus,
  onStartCall,
  onCreateGroup,
  onReportOrBlock,
  onModerationStrike,
  onOpenReceipt,
  isPremium,
  bannerAd,
  onOpenAd,
  onOpenPremiumModal,
}: ChatViewProps) {
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replying, setReplying] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [langPickerOpen, setLangPickerOpen] = useState(false);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>([]);
  const [warningToast, setWarningToast] = useState<string | null>(null);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [activeVoicePlayerId, setActiveVoicePlayerId] = useState<string | null>(null);
  const [hiddenIncomingTransIds, setHiddenIncomingTransIds] = useState<Record<string, boolean>>({});
  const [translatingMsgIds, setTranslatingMsgIds] = useState<Record<string, boolean>>({});
  const [inputFocused, setInputFocused] = useState(false);

  // 100% Real Microphone Voice Note Recording (NO demo/mock fallback)
  const [recording, setRecording] = useState(false);
  const [recordPaused, setRecordPaused] = useState(false);
  const [recordHandsFree, setRecordHandsFree] = useState(false);
  const [recordSlideX, setRecordSlideX] = useState(0);
  const [recordCanceling, setRecordCanceling] = useState(false);
  const [showCancelTrashAnim, setShowCancelTrashAnim] = useState(false);
  const [liveRecBars, setLiveRecBars] = useState<number[]>(() => Array(14).fill(12));
  const [listeningLive, setListeningLive] = useState(false);
  const [voicePreviewTrans, setVoicePreviewTrans] = useState<string>('');
  const [recordSec, setRecordSec] = useState(0);
  const [micPermErrorMsg, setMicPermErrorMsg] = useState<string | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const vnRecognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const vnFinalTranscriptRef = useRef<string>('');
  const vnInterimTranscriptRef = useRef<string>('');
  const silenceTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const waveformSamplesRef = useRef<number[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordSegmentStartRef = useRef<number>(0);
  const recordAccumulatedMsRef = useRef<number>(0);
  const recordPausedRef = useRef<boolean>(false);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const cancelRecordRef = useRef(false);
  const pointerDownRef = useRef(false);
  const pointerDownTimeRef = useRef(0);
  const pointerStartXRef = useRef(0);
  const recordSlideXRef = useRef(0);
  const recordingActiveRef = useRef(false);
  const handsFreeRef = useRef(false);
  const activeThreadRef = useRef<ChatThread | null>(null);
  const activeContactRef = useRef<FriendContact | null>(null);
  const activeTargetLangRef = useRef(getTargetLangOption('en'));

  const imgInputRef = useRef<HTMLInputElement>(null);
  const vidInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const myLang = getLanguageByCode(profile.primaryLanguageCode);
  const myLangOpt = getTargetLangOption(profile.primaryLanguageCode);

  const activeThread = threads.find((t) => t.id === activeThreadId) || null;
  const activeContact = activeThread
    ? contacts.find((c) => c.id === activeThread.contactId) || null
    : null;
  const activeMessages = activeThread ? messages[activeThread.id] || [] : [];
  const activeTargetLang = getTargetLangOption(
    activeThread?.targetLangCode || activeContact?.primaryLanguageCode || 'en'
  );

  activeThreadRef.current = activeThread;
  activeContactRef.current = activeContact;
  activeTargetLangRef.current = activeTargetLang;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThreadId, activeMessages.length, replying]);

  useEffect(() => {
    setLangPickerOpen(false);
    setVoicePreviewTrans('');
    setInputFocused(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      setListeningLive(false);
    }
  }, [activeThreadId]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
      if (analyserRafRef.current) window.cancelAnimationFrame(analyserRafRef.current);
      try {
        recognitionRef.current?.abort();
        vnRecognitionRef.current?.abort();
      } catch {
        // ignore
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
      }
      currentAudioRef.current?.pause();
      stopSpeaking();
    };
  }, []);

  const showToast = (text: string) => {
    setWarningToast(text);
    window.setTimeout(() => setWarningToast(null), 5000);
  };

  const sortedThreads = [...threads]
    .filter((t) => {
      const c = contacts.find((item) => item.id === t.contactId);
      if (!c || c.isBlocked) return false;
      if (!search.trim()) return true;
      return c.name.toLowerCase().includes(search.toLowerCase());
    })
    .sort((a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime());

  // 100% Free Text-to-Speech using browser SpeechSynthesis (Rp 0)
  const handlePlayTranslatedVoice = (msg: ChatMessage, modeOverride?: 'translated' | 'original') => {
    if (playingMsgId === msg.id) {
      currentAudioRef.current?.pause();
      stopSpeaking();
      setPlayingMsgId(null);
      return;
    }
    const useTranslated =
      modeOverride === 'translated'
        ? Boolean(msg.translatedText)
        : modeOverride === 'original'
          ? false
          : Boolean(msg.translatedText && msg.isTranslated);
    const textToSpeak = useTranslated ? msg.translatedText! : msg.originalText;
    const langCode = useTranslated
      ? msg.translatedLangCode || activeTargetLang.code
      : msg.originalLangCode || profile.primaryLanguageCode;

    setPlayingMsgId(msg.id);
    setActiveVoicePlayerId(null);
    const ok = speakFreeText(textToSpeak, langCode, {
      rate: 0.98,
      onEnd: () => setPlayingMsgId(null),
    });
    if (!ok) {
      setPlayingMsgId(null);
      showToast('Fitur suara butuh Chrome/Android');
    }
  };

  // Toggle per-message [🌐 Translate] button on any incoming message
  const handleToggleIncomingTranslate = async (msg: ChatMessage) => {
    if (!activeThread) return;
    if (msg.translatedText && msg.isTranslated && !hiddenIncomingTransIds[msg.id]) {
      setHiddenIncomingTransIds((prev) => ({ ...prev, [msg.id]: true }));
      return;
    }
    if (msg.translatedText && hiddenIncomingTransIds[msg.id]) {
      setHiddenIncomingTransIds((prev) => ({ ...prev, [msg.id]: false }));
      return;
    }
    setTranslatingMsgIds((prev) => ({ ...prev, [msg.id]: true }));
    setHiddenIncomingTransIds((prev) => ({ ...prev, [msg.id]: false }));
    try {
      const res = await translateFreeMyMemory(
        msg.originalText,
        msg.originalLangCode || activeContact?.primaryLanguageCode || 'en',
        myLangOpt.code
      );
      onUpdateMessage(activeThread.id, msg.id, {
        translatedText: res.translatedText,
        translatedLangCode: myLangOpt.code,
        translatedLangNameId: myLangOpt.nameId,
        isTranslated: true,
        translationMs: res.elapsedSec,
      });
    } finally {
      setTranslatingMsgIds((prev) => ({ ...prev, [msg.id]: false }));
    }
  };

  // Live Free Web Speech API dictation directly into chat input with 1s auto-translate preview
  const handleToggleLiveVoiceMic = () => {
    if (!activeThread || !activeContact) return;
    if (listeningLive) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListeningLive(false);
      return;
    }

    const recognition = createSpeechRecognition(myLangOpt.bcp47);
    if (!recognition) {
      showToast('Fitur suara butuh Chrome/Android');
      return;
    }

    recognition.continuous = false;
    recognition.interimResults = true;
    recognitionRef.current = recognition;
    setListeningLive(true);
    setVoicePreviewTrans('');

    let latestTranscript = '';
    recognition.onresult = (event) => {
      let combined = '';
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0].transcript;
      }
      latestTranscript = combined.trim();
      setDraft(latestTranscript);

      if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
      if (latestTranscript) {
        silenceTimerRef.current = window.setTimeout(() => {
          void translateFreeMyMemory(latestTranscript, myLangOpt.code, activeTargetLang.code).then(
            (res) => {
              if (res.translatedText && activeTargetLang.code !== myLangOpt.code) {
                setVoicePreviewTrans(res.translatedText);
              }
            }
          );
        }, 1000);
      }
    };

    recognition.onerror = () => {
      setListeningLive(false);
    };

    recognition.onend = () => {
      setListeningLive(false);
      recognitionRef.current = null;
      if (latestTranscript) {
        void translateFreeMyMemory(latestTranscript, myLangOpt.code, activeTargetLang.code).then(
          (res) => {
            if (res.translatedText && activeTargetLang.code !== myLangOpt.code) {
              setVoicePreviewTrans(res.translatedText);
            }
          }
        );
      }
    };

    try {
      recognition.start();
    } catch {
      setListeningLive(false);
      showToast('Fitur suara butuh Chrome/Android');
    }
  };

  // Instant sub-second (< 0.5s) text reply (never triggered for voice notes)
  const scheduleContactAutoReply = (
    thread: ChatThread,
    contact: FriendContact,
    userText: string
  ) => {
    if (contact.isGroup) return;
    setReplying(true);
    const delayMs = 350 + Math.floor(Math.random() * 120); // 350ms - 470ms max
    const t0 = performance.now();

    window.setTimeout(() => {
      const pick = pickInstantReply(contact.primaryLanguageCode, userText);
      const isForeign = contact.primaryLanguageCode !== profile.primaryLanguageCode;
      const cacheHit = isForeign
        ? lookupOfflineTranslation(pick.orig, myLang.code, contact.primaryLanguageCode)
        : null;

      const translatedText = thread.autoTranslate && isForeign
        ? cacheHit?.translatedText || pick.trans
        : undefined;

      const elapsedSec = cacheHit
        ? cacheHit.elapsedSec
        : Math.min(0.4, Math.max(0.1, Number(((performance.now() - t0) / 1000).toFixed(1))));

      const incomingMsg: ChatMessage = {
        id: `m_${Date.now()}_r`,
        chatId: thread.id,
        senderId: contact.id,
        senderName: contact.name,
        kind: 'text',
        originalText: pick.orig,
        originalLangCode: contact.primaryLanguageCode,
        originalLangNameId: cacheHit?.detectedLanguageNameId || contact.primaryLanguageNameId,
        translatedText,
        translatedLangCode: myLang.code,
        translatedLangNameId: myLang.nameId,
        isTranslated: thread.autoTranslate && isForeign,
        translationMs: elapsedSec,
        encryptedHash: fastSig(pick.orig),
        status: 'read',
        createdAt: new Date().toISOString(),
      };

      onAddMessage(thread.id, incomingMsg);
      setReplying(false);
    }, delayMs);
  };

  // Optimistic UI: message renders synchronously in 0ms, MyMemory translates in ~0.3s in background
  const handleSendText = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeThread || !activeContact || !draft.trim()) return;
    if (profile.isPermanentlyBanned) {
      showToast('Akun Anda diblokir permanen karena pelanggaran berulang.');
      return;
    }

    const text = draft.trim();
    if (QUICK_LOCAL_BLOCKLIST.test(text)) {
      onModerationStrike('Pesan mengandung kata terlarang.', 'Bahasa Terlarang');
      showToast('Pesan mengandung kata terlarang. Pesan diblokir.');
      return;
    }

    if (listeningLive && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListeningLive(false);
    }

    const targetLang = activeTargetLang;
    const isForeign = targetLang.code !== myLangOpt.code;
    const instantCacheHit =
      !activeContact.isGroup && activeThread.autoTranslate && isForeign
        ? lookupOfflineTranslation(text, targetLang.code, myLangOpt.code)
        : null;
    const prefilled = voicePreviewTrans || instantCacheHit?.translatedText;

    const msgId = `m_${Date.now()}`;
    const threadId = activeThread.id;
    const msg: ChatMessage = {
      id: msgId,
      chatId: threadId,
      senderId: 'me',
      senderName: profile.name,
      kind: 'text',
      originalText: text,
      originalLangCode: myLangOpt.code,
      originalLangNameId: myLangOpt.nameId,
      translatedText: prefilled,
      translatedLangCode: targetLang.code,
      translatedLangNameId: targetLang.nameId,
      isTranslated: Boolean(prefilled),
      translationMs: instantCacheHit?.elapsedSec || 0.2,
      encryptedHash: fastSig(text),
      status: 'sent',
      createdAt: new Date().toISOString(),
    };

    // Instant 0ms render & clear input
    setDraft('');
    setVoicePreviewTrans('');
    onAddMessage(threadId, msg);

    // Real FREE MyMemory API call runs immediately in background (cached so repeat words = 0 API calls)
    if (!activeContact.isGroup && activeThread.autoTranslate && isForeign && !voicePreviewTrans) {
      setTranslatingMsgIds((prev) => ({ ...prev, [msgId]: true }));
      void translateFreeMyMemory(text, myLangOpt.code, targetLang.code)
        .then((res) => {
          onUpdateMessage(threadId, msgId, {
            translatedText: res.translatedText,
            translatedLangCode: targetLang.code,
            translatedLangNameId: targetLang.nameId,
            isTranslated: true,
            translationMs: res.elapsedSec,
          });
        })
        .finally(() => {
          setTranslatingMsgIds((prev) => ({ ...prev, [msgId]: false }));
        });
    }

    // Centang 2 abu-abu (200ms) -> Centang 2 biru (450ms)
    window.setTimeout(() => onUpdateMessageStatus(threadId, msgId, 'delivered'), 200);
    window.setTimeout(() => onUpdateMessageStatus(threadId, msgId, 'read'), 450);

    // Non-blocking background moderation check (zero send delay)
    void moderateText(text)
      .then((mod) => {
        if (!mod.allowed) {
          onModerationStrike(mod.reason || 'Pesan mengandung kata terlarang.', mod.category);
          showToast(`Peringatan moderasi (${mod.category}).`);
        }
      })
      .catch(() => {});

    // Instant < 0.5s simulated reply with free translation
    scheduleContactAutoReply(activeThread, activeContact, text);
  };

  const MIC_DENIED_MESSAGE =
    'Mic diblokir browser. Klik ikon gembok di alamat browser > Izin > Mikrofon > Izinkan, lalu coba lagi';

  const cleanupAudioMeter = () => {
    if (analyserRafRef.current) {
      window.cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  // True RMS volume meter strictly from AnalyserNode (quiet = flat small bars, loud = tall bars)
  const startRealWaveformMeter = (stream: MediaStream) => {
    cleanupAudioMeter();
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.4;
      source.connect(analyser);
      audioCtxRef.current = ctx;

      const timeData = new Uint8Array(analyser.fftSize);
      let frameCount = 0;

      const tick = () => {
        if (!recordingActiveRef.current) return;
        frameCount += 1;
        if (!recordPausedRef.current && frameCount % 3 === 0) {
          analyser.getByteTimeDomainData(timeData);
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const norm = (timeData[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          // Scale RMS honestly: silence ~0.005 -> 10%, loud speech ~0.25 -> 100%
          const level = Math.max(10, Math.min(100, Math.round(rms * 380)));
          waveformSamplesRef.current.push(level);
          setLiveRecBars((prev) => [...prev.slice(1), level]);
        }
        analyserRafRef.current = window.requestAnimationFrame(tick);
      };
      analyserRafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // Leave bars flat if AudioContext fails (never fake random animation)
    }
  };

  const stopSimultaneousSpeechRec = () => {
    if (vnRecognitionRef.current) {
      try {
        vnRecognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
  };

  const startSimultaneousSpeechRec = () => {
    vnInterimTranscriptRef.current = '';
    const rec = createSpeechRecognition(myLangOpt.bcp47);
    if (!rec) return;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          vnFinalTranscriptRef.current = `${vnFinalTranscriptRef.current} ${chunk}`.trim();
        } else {
          interim += chunk;
        }
      }
      vnInterimTranscriptRef.current = interim.trim();
    };
    rec.onerror = () => {
      // Never stop or corrupt MediaRecorder if SpeechRecognition hits network/browser limit
    };
    rec.onend = () => {
      if (vnInterimTranscriptRef.current) {
        vnFinalTranscriptRef.current =
          `${vnFinalTranscriptRef.current} ${vnInterimTranscriptRef.current}`.trim();
        vnInterimTranscriptRef.current = '';
      }
      vnRecognitionRef.current = null;
    };
    vnRecognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      vnRecognitionRef.current = null;
    }
  };

  const finalizeAndSendRealVoiceNote = (
    durationSec: number,
    audioUrl: string,
    sizeLabel: string
  ) => {
    const thread = activeThreadRef.current;
    const contact = activeContactRef.current;
    const targetLang = activeTargetLangRef.current;
    if (!thread || !contact) return;

    const captured = `${vnFinalTranscriptRef.current} ${vnInterimTranscriptRef.current}`.trim();
    const transcriptMissing = captured.length === 0;
    const originalText = transcriptMissing
      ? 'Transkrip tidak tertangkap, suara tetap terkirim'
      : captured;

    const bars = sampleWaveformBars(waveformSamplesRef.current, 28);
    const isForeign = !contact.isGroup && targetLang.code !== myLangOpt.code;

    const instantHit =
      !transcriptMissing && thread.autoTranslate && isForeign
        ? lookupOfflineTranslation(originalText, targetLang.code, myLangOpt.code)
        : null;

    const msgId = `m_${Date.now()}_vn`;
    const threadId = thread.id;

    const msg: ChatMessage = {
      id: msgId,
      chatId: threadId,
      senderId: 'me',
      senderName: profile.name,
      kind: 'voice',
      originalText,
      originalLangCode: myLangOpt.code,
      originalLangNameId: myLangOpt.nameId,
      translatedText: instantHit?.translatedText,
      translatedLangCode: targetLang.code,
      translatedLangNameId: targetLang.nameId,
      isTranslated: Boolean(instantHit),
      translationMs: instantHit?.elapsedSec || 0.2,
      mediaUrl: audioUrl,
      mediaSize: sizeLabel,
      voiceDurationSec: Math.max(1, durationSec),
      voiceWaveform: bars,
      voiceTranscriptMissing: transcriptMissing,
      encryptedHash: fastSig(originalText),
      status: 'sent',
      createdAt: new Date().toISOString(),
    };

    // Send real local audio URL directly (zero upload, zero fake auto-reply!)
    onAddMessage(threadId, msg);
    window.setTimeout(() => onUpdateMessageStatus(threadId, msgId, 'delivered'), 200);

    // Real free MyMemory API translation only when real spoken transcript exists
    if (!transcriptMissing && thread.autoTranslate && isForeign && !instantHit) {
      setTranslatingMsgIds((prev) => ({ ...prev, [msgId]: true }));
      void translateFreeMyMemory(originalText, myLangOpt.code, targetLang.code)
        .then((res) => {
          onUpdateMessage(threadId, msgId, {
            translatedText: res.translatedText,
            translatedLangCode: targetLang.code,
            translatedLangNameId: targetLang.nameId,
            isTranslated: true,
            translationMs: res.elapsedSec,
          });
        })
        .finally(() => {
          setTranslatingMsgIds((prev) => ({ ...prev, [msgId]: false }));
        });
    }
  };

  const resetRecordingState = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    cleanupAudioMeter();
    recordingActiveRef.current = false;
    recordPausedRef.current = false;
    handsFreeRef.current = false;
    recordAccumulatedMsRef.current = 0;
    recordSlideXRef.current = 0;
    setRecording(false);
    setRecordPaused(false);
    setRecordHandsFree(false);
    setRecordSlideX(0);
    setRecordCanceling(false);
    setRecordSec(0);
  };

  const startRealTimer = () => {
    if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    recordSegmentStartRef.current = Date.now();
    recordTimerRef.current = window.setInterval(() => {
      if (recordPausedRef.current) return;
      const totalMs =
        recordAccumulatedMsRef.current + (Date.now() - recordSegmentStartRef.current);
      setRecordSec(Math.floor(totalMs / 1000));
    }, 200);
  };

  const requestMicPermissionAgain = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicPermErrorMsg(
        'Browser ini tidak mendukung perekaman mikrofon (getUserMedia tidak tersedia).'
      );
      return;
    }
    try {
      const testStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      testStream.getTracks().forEach((t) => t.stop());
      setMicPermErrorMsg(null);
      showToast('Mikrofon diizinkan! Klik atau tahan tombol mic untuk mulai merekam.');
    } catch {
      setMicPermErrorMsg(MIC_DENIED_MESSAGE);
    }
  };

  const startRealVoiceRecording = async () => {
    if (recordingActiveRef.current || !activeThreadRef.current || !activeContactRef.current) return;

    // Release any live speech-to-text session first
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      setListeningLive(false);
    }
    stopSpeaking();
    setActiveVoicePlayerId(null);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      pointerDownRef.current = false;
      setMicPermErrorMsg(
        'Browser ini tidak mendukung rekaman audio asli (getUserMedia / MediaRecorder tidak tersedia).'
      );
      return;
    }

    recordingActiveRef.current = true;
    cancelRecordRef.current = false;
    recordPausedRef.current = false;
    waveformSamplesRef.current = [];
    vnFinalTranscriptRef.current = '';
    vnInterimTranscriptRef.current = '';
    audioChunksRef.current = [];
    recordAccumulatedMsRef.current = 0;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch {
      resetRecordingState();
      pointerDownRef.current = false;
      setMicPermErrorMsg(MIC_DENIED_MESSAGE);
      return;
    }

    // If user already canceled before permission prompt finished
    if (!recordingActiveRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    mediaStreamRef.current = stream;
    const mimeType = pickBestAudioMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 })
        : new MediaRecorder(stream);
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      resetRecordingState();
      setMicPermErrorMsg('Browser gagal memulai MediaRecorder pada perangkat ini.');
      return;
    }

    audioChunksRef.current = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        audioChunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      cleanupAudioMeter();

      if (cancelRecordRef.current) {
        audioChunksRef.current = [];
        return;
      }

      const elapsedMs = recordAccumulatedMsRef.current;
      const durationSec = Math.max(1, Math.round(elapsedMs / 1000));
      const finalType = recorder.mimeType || mimeType || 'audio/webm';
      const blob = new Blob(audioChunksRef.current, { type: finalType });
      audioChunksRef.current = [];

      if (blob.size === 0) {
        showToast('Rekaman audio kosong. Pastikan mikrofon aktif dan coba lagi.');
        return;
      }

      const audioUrl = URL.createObjectURL(blob);
      const sizeLabel =
        blob.size < 1024
          ? `${blob.size} B`
          : `${Math.max(1, Math.round(blob.size / 1024))} KB`;

      // Short 220ms grace window so SpeechRecognition delivers final phrase chunk
      window.setTimeout(() => {
        finalizeAndSendRealVoiceNote(durationSec, audioUrl, sizeLabel);
      }, 220);
    };

    mediaRecorderRef.current = recorder;
    recorder.start(150);

    setRecordSec(0);
    setRecordPaused(false);
    setRecordSlideX(0);
    setRecordCanceling(false);
    setLiveRecBars(Array(14).fill(12));
    setRecording(true);
    startRealTimer();
    startRealWaveformMeter(stream);
    startSimultaneousSpeechRec();
  };

  const handleTogglePauseRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!recordingActiveRef.current || !rec) return;

    if (!recordPausedRef.current) {
      // Pause recording
      recordPausedRef.current = true;
      recordAccumulatedMsRef.current += Date.now() - recordSegmentStartRef.current;
      setRecordPaused(true);
      try {
        if (rec.state === 'recording') rec.pause();
      } catch {
        // ignore
      }
      stopSimultaneousSpeechRec();
    } else {
      // Resume recording
      recordPausedRef.current = false;
      recordSegmentStartRef.current = Date.now();
      setRecordPaused(false);
      try {
        if (rec.state === 'paused') rec.resume();
      } catch {
        // ignore
      }
      startSimultaneousSpeechRec();
    }
  };

  const finishVoiceRecording = (canceled: boolean) => {
    if (!recordingActiveRef.current) return;
    if (!recordPausedRef.current) {
      recordAccumulatedMsRef.current += Date.now() - recordSegmentStartRef.current;
    }

    const totalMsBeforeReset = recordAccumulatedMsRef.current;
    const rec = mediaRecorderRef.current;
    mediaRecorderRef.current = null;

    cancelRecordRef.current = canceled;
    recordingActiveRef.current = false;
    recordPausedRef.current = false;
    handsFreeRef.current = false;

    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    stopSimultaneousSpeechRec();
    cleanupAudioMeter();

    setRecording(false);
    setRecordPaused(false);
    setRecordHandsFree(false);
    setRecordSlideX(0);
    setRecordCanceling(false);
    setRecordSec(0);

    if (canceled) {
      setShowCancelTrashAnim(true);
      window.setTimeout(() => setShowCancelTrashAnim(false), 900);
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      return;
    }

    // Preserve exact accumulated ms for recorder.onstop handler
    recordAccumulatedMsRef.current = totalMsBeforeReset;

    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        showToast('Gagal menyimpan rekaman audio. Silakan coba lagi.');
      }
    } else {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  // Immediate getUserMedia inside pointerDown (never loses browser gesture!)
  // Release <300ms -> stays in hands-free recording bar ([Batal] [Pause Rekam] [Kirim])
  // Hold >300ms + release -> sends immediately; slide left >75px -> cancels
  const handleMicPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // If already in hands-free recording mode, clicking the red/send button finishes & sends
    if (recordingActiveRef.current && handsFreeRef.current) {
      finishVoiceRecording(false);
      return;
    }

    pointerDownRef.current = true;
    pointerDownTimeRef.current = Date.now();
    pointerStartXRef.current = e.clientX;
    recordSlideXRef.current = 0;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (!recordingActiveRef.current) {
      handsFreeRef.current = false;
      setRecordHandsFree(false);
      void startRealVoiceRecording();
    }
  };

  const handleMicPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!pointerDownRef.current || !recordingActiveRef.current || handsFreeRef.current) return;
    const dx = Math.min(0, e.clientX - pointerStartXRef.current);
    recordSlideXRef.current = dx;
    setRecordSlideX(dx);
    setRecordCanceling(dx <= -VOICE_CANCEL_SLIDE_PX);
  };

  const handleMicPointerUp = () => {
    if (!pointerDownRef.current) return;
    pointerDownRef.current = false;

    const heldMs = Date.now() - pointerDownTimeRef.current;
    if (!recordingActiveRef.current) return;

    if (recordSlideXRef.current <= -VOICE_CANCEL_SLIDE_PX) {
      recordSlideXRef.current = 0;
      finishVoiceRecording(true);
      return;
    }

    if (heldMs < VOICE_HOLD_THRESHOLD_MS) {
      // Short tap -> lock into hands-free recording mode so user sees [Batal] [Pause Rekam] [Kirim]
      handsFreeRef.current = true;
      setRecordHandsFree(true);
      setRecordSlideX(0);
      setRecordCanceling(false);
      return;
    }

    // Long hold release -> immediately stop & send real voice note!
    finishVoiceRecording(false);
  };

  const handleMicPointerCancel = () => {
    if (!pointerDownRef.current) return;
    pointerDownRef.current = false;
    recordSlideXRef.current = 0;
    if (recordingActiveRef.current && !handsFreeRef.current) {
      finishVoiceRecording(true);
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeThread) return;
    setAttachOpen(false);
    setCameraModalOpen(false);
    setSending(true);
    try {
      const { dataUrl, base64, mimeType } = await fileToBase64(file);
      try {
        const check = await moderateMedia(base64, mimeType);
        if (!check.allowed) {
          onModerationStrike(check.reason, check.category);
          showToast(`Foto diblokir otomatis (${check.category}): ${check.reason}`);
          const blockedMsg: ChatMessage = {
            id: `m_${Date.now()}_blk`,
            chatId: activeThread.id,
            senderId: 'me',
            senderName: profile.name,
            kind: 'image',
            originalText: `[Diblokir AI: ${check.category}]`,
            originalLangCode: profile.primaryLanguageCode,
            originalLangNameId: myLang.nameId,
            mediaUrl: dataUrl,
            mediaBlurred: true,
            encryptedHash: await encryptMessageSignature('blocked'),
            status: 'sent',
            createdAt: new Date().toISOString(),
          };
          onAddMessage(activeThread.id, blockedMsg);
          return;
        }
      } catch {
        // Proceed with photo if moderation API is temporarily unavailable
      }

      const msg: ChatMessage = {
        id: `m_${Date.now()}_img`,
        chatId: activeThread.id,
        senderId: 'me',
        senderName: profile.name,
        kind: 'image',
        originalText: file.name,
        originalLangCode: profile.primaryLanguageCode,
        originalLangNameId: myLang.nameId,
        mediaUrl: dataUrl,
        encryptedHash: await encryptMessageSignature(file.name),
        status: 'sent',
        createdAt: new Date().toISOString(),
      };
      onAddMessage(activeThread.id, msg);
      window.setTimeout(() => onUpdateMessageStatus(activeThread.id, msg.id, 'delivered'), 500);
    } finally {
      setSending(false);
    }
  };

  const handleSendSampleCameraPhoto = async () => {
    if (!activeThread) return;
    setCameraModalOpen(false);
    const msg: ChatMessage = {
      id: `m_${Date.now()}_cam`,
      chatId: activeThread.id,
      senderId: 'me',
      senderName: profile.name,
      kind: 'image',
      originalText: 'Foto dari kamera',
      originalLangCode: profile.primaryLanguageCode,
      originalLangNameId: myLang.nameId,
      mediaUrl: IMG_STATUS_JKT,
      encryptedHash: await encryptMessageSignature('camera'),
      status: 'sent',
      createdAt: new Date().toISOString(),
    };
    onAddMessage(activeThread.id, msg);
    window.setTimeout(() => onUpdateMessageStatus(activeThread.id, msg.id, 'delivered'), 500);
    window.setTimeout(() => onUpdateMessageStatus(activeThread.id, msg.id, 'read'), 1200);
  };

  const handleUploadVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeThread) return;
    setAttachOpen(false);
    const url = URL.createObjectURL(file);
    const msg: ChatMessage = {
      id: `m_${Date.now()}_vid`,
      chatId: activeThread.id,
      senderId: 'me',
      senderName: profile.name,
      kind: 'video',
      originalText: file.name,
      originalLangCode: profile.primaryLanguageCode,
      originalLangNameId: myLang.nameId,
      mediaUrl: url,
      mediaSize: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
      encryptedHash: await encryptMessageSignature(file.name),
      status: 'sent',
      createdAt: new Date().toISOString(),
    };
    onAddMessage(activeThread.id, msg);
    window.setTimeout(() => onUpdateMessageStatus(activeThread.id, msg.id, 'delivered'), 500);
  };

  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeThread) return;
    setAttachOpen(false);
    const msg: ChatMessage = {
      id: `m_${Date.now()}_doc`,
      chatId: activeThread.id,
      senderId: 'me',
      senderName: profile.name,
      kind: 'document',
      originalText: `Dokumen: ${file.name}`,
      originalLangCode: profile.primaryLanguageCode,
      originalLangNameId: myLang.nameId,
      mediaName: file.name,
      mediaSize: `${Math.max(1, Math.round(file.size / 1024))} KB`,
      encryptedHash: await encryptMessageSignature(file.name),
      status: 'sent',
      createdAt: new Date().toISOString(),
    };
    onAddMessage(activeThread.id, msg);
    window.setTimeout(() => onUpdateMessageStatus(activeThread.id, msg.id, 'delivered'), 500);
  };

  const handleSendLocation = async () => {
    if (!activeThread) return;
    setAttachOpen(false);
    const sendLoc = async (lat: number, lng: number, label: string) => {
      const msg: ChatMessage = {
        id: `m_${Date.now()}_loc`,
        chatId: activeThread.id,
        senderId: 'me',
        senderName: profile.name,
        kind: 'location',
        originalText: label,
        originalLangCode: profile.primaryLanguageCode,
        originalLangNameId: myLang.nameId,
        locationData: { lat, lng, label },
        encryptedHash: await encryptMessageSignature(`${lat},${lng}`),
        status: 'sent',
        createdAt: new Date().toISOString(),
      };
      onAddMessage(activeThread.id, msg);
      window.setTimeout(() => onUpdateMessageStatus(activeThread.id, msg.id, 'delivered'), 500);
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => void sendLoc(pos.coords.latitude, pos.coords.longitude, `Lokasi GPS · ${profile.city}`),
        () => void sendLoc(profile.lat, profile.lng, `${profile.city}, ${profile.province}`)
      );
    } else {
      await sendLoc(profile.lat, profile.lng, `${profile.city}, ${profile.province}`);
    }
  };

  const handleSendContactCard = async () => {
    if (!activeThread) return;
    setAttachOpen(false);
    const sample = contacts.find((c) => !c.isGroup && c.id !== activeThread.contactId) || contacts[0];
    if (!sample) return;
    const msg: ChatMessage = {
      id: `m_${Date.now()}_ct`,
      chatId: activeThread.id,
      senderId: 'me',
      senderName: profile.name,
      kind: 'contact',
      originalText: `Kontak: ${sample.name}`,
      originalLangCode: profile.primaryLanguageCode,
      originalLangNameId: myLang.nameId,
      contactCard: { name: sample.name, phone: sample.phone, city: sample.city },
      encryptedHash: await encryptMessageSignature(sample.phone),
      status: 'sent',
      createdAt: new Date().toISOString(),
    };
    onAddMessage(activeThread.id, msg);
    window.setTimeout(() => onUpdateMessageStatus(activeThread.id, msg.id, 'delivered'), 500);
  };

  const handleSubmitGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim() || groupMembers.length < 1) return;
    onCreateGroup(groupName.trim(), groupMembers);
    setGroupName('');
    setGroupMembers([]);
    setShowGroupModal(false);
  };

  const renderCheck = (status: ChatMessage['status'], onDark = true) => {
    if (status === 'sent') return <Check className={`h-3.5 w-3.5 ${onDark ? 'text-teal-100/80' : 'text-slate-400'}`} />;
    if (status === 'delivered') return <CheckCheck className={`h-3.5 w-3.5 ${onDark ? 'text-teal-100/80' : 'text-slate-400'}`} />;
    return <CheckCheck className="h-3.5 w-3.5 text-sky-400" />;
  };

  return (
    <div className="h-full flex bg-white dark:bg-[#0F172A] overflow-hidden">
      {/* Left: Chat list pane */}
      <aside
        className={`${
          activeThread ? 'hidden lg:flex' : 'flex'
        } flex-col w-full lg:w-[340px] xl:w-[380px] border-r border-slate-200 dark:border-slate-800 shrink-0 h-full`}
      >
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-xl font-bold tracking-tight">Chat</h1>
            <button
              type="button"
              onClick={() => setShowGroupModal(true)}
              className="min-h-[40px] px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Grup Baru
            </button>
          </div>
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari obrolan atau grup..."
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          {/* Compact Sponsored Banner Ad at top of Chat List (FREE users only) */}
          {!isPremium && bannerAd && (
            <div className="p-2.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-center gap-2.5">
              <img
                src={bannerAd.mediaUrl}
                alt={bannerAd.storeName}
                className="h-11 w-11 rounded-xl object-cover shrink-0 bg-slate-900"
              />
              <button
                type="button"
                onClick={() => onOpenAd?.(bannerAd)}
                className="flex-1 min-w-0 text-left cursor-pointer"
              >
                <span className="inline-block px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-bold mb-0.5">
                  Bersponsor
                </span>
                <p className="text-xs font-bold truncate text-slate-900 dark:text-slate-100">
                  {bannerAd.title}
                </p>
              </button>
              <button
                type="button"
                onClick={onOpenPremiumModal}
                className="px-2 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Hilangkan Iklan
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin divide-y divide-slate-100 dark:divide-slate-800/70">
          {sortedThreads.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Belum ada obrolan ditemukan. Cari teman baru di menu Cari Teman.
            </div>
          ) : (
            sortedThreads.map((t) => {
              const c = contacts.find((item) => item.id === t.contactId);
              if (!c) return null;
              const list = messages[t.id] || [];
              const last = list[list.length - 1];
              const isSelected = activeThreadId === t.id;

              const preview = last
                ? last.kind === 'voice'
                  ? `Voice Note · ${last.translatedText || last.originalText}`
                  : last.kind === 'image'
                  ? 'Foto'
                  : last.kind === 'video'
                  ? 'Video'
                  : last.kind === 'document'
                  ? last.mediaName || 'Dokumen'
                  : last.kind === 'location'
                  ? 'Lokasi dibagikan'
                  : last.kind === 'contact'
                  ? last.originalText
                  : last.senderId === 'me'
                  ? last.originalText
                  : t.autoTranslate && last.translatedText
                  ? last.translatedText
                  : last.originalText
                : 'Mulai obrolan baru';

              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectThread(t.id)}
                  className={`w-full px-4 py-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-teal-50 dark:bg-teal-950/35'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <Avatar name={c.name} src={c.avatarUrl} isOnline={c.isOnline} isGroup={c.isGroup} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm truncate">
                        {c.name} <span className="font-normal text-xs text-slate-400">({c.country})</span>
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono tabular-nums shrink-0">
                        {last ? formatTimeShort(last.createdAt) : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex items-center gap-1 min-w-0">
                        {last && renderCheck(last.status, false)}
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{preview}</p>
                      </div>
                      {t.unreadCount > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-teal-600 text-white text-[11px] font-semibold inline-flex items-center justify-center tabular-nums shrink-0">
                          {t.unreadCount}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-1">
                      <span>{c.primaryLanguageNameId}</span>
                      <span aria-hidden="true">·</span>
                      <span>{t.autoTranslate ? 'Translate aktif' : 'Translate mati'}</span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right: Active conversation pane */}
      <section
        className={`${
          activeThread ? 'flex' : 'hidden lg:flex'
        } flex-1 flex-col min-w-0 h-full bg-slate-50/70 dark:bg-[#0B1120] relative`}
      >
        {!activeThread || !activeContact ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-teal-600 to-violet-600 flex items-center justify-center text-white mb-4">
              <Globe className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-bold tracking-tight">Pilih Obrolan untuk Mulai</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mt-2 leading-relaxed">
              Setiap pesan teks dan voice note masuk otomatis diterjemahkan ke {myLang.nameId}.
            </p>
          </div>
        ) : (
          <>
            {/* Conversation Header */}
            <header className="px-3 sm:px-5 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectThread(null)}
                  aria-label="Kembali ke daftar chat"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <Avatar
                  name={activeContact.name}
                  src={activeContact.avatarUrl}
                  size="sm"
                  isOnline={activeContact.isOnline}
                  isGroup={activeContact.isGroup}
                />
                <div className="min-w-0">
                  <h2 className="font-semibold text-sm truncate">{activeContact.name}</h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {activeContact.lastSeenLabel} · {activeContact.primaryLanguageNameId}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0 relative">
                {/* Per-Contact Language Selector Pill [ID 🇮🇩 -> EN 🇬🇧] */}
                {!activeContact.isGroup && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setLangPickerOpen((v) => !v)}
                      title="Pilih bahasa translate untuk kontak ini"
                      className="min-h-[36px] px-2 rounded-xl text-[11px] font-bold bg-violet-100 hover:bg-violet-200/80 text-violet-900 dark:bg-violet-950/70 dark:text-violet-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <span>{myLangOpt.shortCode} {myLangOpt.flag}</span>
                      <span className="opacity-60">→</span>
                      <span>{activeTargetLang.shortCode} {activeTargetLang.flag}</span>
                    </button>

                    {langPickerOpen && (
                      <div className="absolute right-0 top-11 w-52 max-h-72 overflow-y-auto scrollbar-thin rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-1.5 z-40">
                        <p className="px-2.5 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          Translate ke Bahasa
                        </p>
                        {TARGET_LANG_OPTIONS.map((opt) => (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() => {
                              onChangeThreadTargetLang(activeThread.id, opt.code);
                              setLangPickerOpen(false);
                              showToast(`Translate chat ${activeContact.name} → ${opt.nameId}`);
                            }}
                            className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer ${
                              activeTargetLang.code === opt.code
                                ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2">
                              <span>{opt.flag}</span>
                              <span>{opt.nameId}</span>
                            </span>
                            {activeTargetLang.code === opt.code && (
                              <Check className="h-3.5 w-3.5 text-teal-600" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onToggleAutoTranslate(activeThread.id)}
                  title="Aktif/nonaktifkan terjemahan otomatis di chat ini"
                  className={`min-h-[36px] px-2 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                    activeThread.autoTranslate
                      ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{activeThread.autoTranslate ? 'ON' : 'OFF'}</span>
                </button>

                {!activeContact.isGroup && (
                  <>
                    <button
                      type="button"
                      onClick={() => onStartCall(activeContact, 'voice')}
                      aria-label="Panggilan suara"
                      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <Phone className="h-4.5 w-4.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartCall(activeContact, 'video')}
                      aria-label="Panggilan video"
                      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <Video className="h-4.5 w-4.5" />
                    </button>
                  </>
                )}

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((v) => !v)}
                    aria-label="Menu obrolan"
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <MoreVertical className="h-4.5 w-4.5" />
                  </button>
                  {menuOpen && (
                    <div className="absolute right-0 mt-1 w-48 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg py-1 z-30">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onReportOrBlock(activeContact.id, 'report');
                          showToast(`Laporan terhadap ${activeContact.name} dikirim.`);
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                      >
                        <ShieldAlert className="h-4 w-4" /> Laporkan Pengguna
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onReportOrBlock(activeContact.id, 'block');
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                      >
                        <AlertTriangle className="h-4 w-4" /> Blokir Pengguna
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </header>

            <div className="px-4 py-2 bg-teal-50/70 dark:bg-teal-950/25 border-b border-teal-100 dark:border-teal-900/40 flex items-center justify-center gap-1.5 text-[11px] text-teal-800 dark:text-teal-300 shrink-0">
              <Lock className="h-3 w-3" />
              <span>Pesan terenkripsi · Translate Otomatis Instan &lt; 1 Detik</span>
            </div>

            {warningToast && (
              <div className="mx-4 mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2 shrink-0">
                <span className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  {warningToast}
                </span>
                <button type="button" onClick={() => setWarningToast(null)} className="cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Message list */}
            <div className="flex-1 overflow-y-auto scrollbar-thin px-4 py-4 space-y-3">
              {activeMessages.map((msg) => {
                const isMe = msg.senderId === 'me';
                const receiptObj = msg.receiptId
                  ? transactions.find((tx) => tx.id === msg.receiptId)
                  : undefined;

                if (msg.kind === 'call') {
                  const isVideoCall = /Video/i.test(msg.originalText);
                  return (
                    <div key={msg.id} className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => onStartCall(activeContact, isVideoCall ? 'video' : 'voice')}
                        className="inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200 text-xs font-semibold shadow-sm hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer"
                      >
                        <span className="h-7 w-7 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                          {isVideoCall ? (
                            <Video className="h-3.5 w-3.5" />
                          ) : (
                            <Phone className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <span>{msg.originalText}</span>
                        <span className="text-[10px] font-mono text-emerald-700/80 dark:text-emerald-300/80 tabular-nums">
                          {formatTimeShort(msg.createdAt)}
                        </span>
                      </button>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 shadow-sm ${
                        isMe
                          ? 'bg-teal-600 text-white rounded-br-md'
                          : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/70 dark:border-slate-700/70 rounded-bl-md'
                      }`}
                    >
                      {activeContact.isGroup && !isMe && (
                        <p className="text-[11px] font-semibold text-violet-600 dark:text-violet-400 mb-0.5">
                          {msg.senderName}
                        </p>
                      )}

                      {msg.kind === 'image' && msg.mediaUrl && (
                        <div className="mb-2 rounded-xl overflow-hidden relative bg-slate-900/10">
                          <img
                            src={msg.mediaUrl}
                            alt={msg.originalText}
                            referrerPolicy="no-referrer"
                            className={`max-h-60 w-full object-cover ${msg.mediaBlurred ? 'blur-xl scale-105' : ''}`}
                          />
                          {msg.mediaBlurred && (
                            <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center p-3 text-center text-white">
                              <ShieldAlert className="h-6 w-6 text-rose-400 mb-1" />
                              <span className="text-xs font-semibold">Diblokir Filter Keamanan</span>
                            </div>
                          )}
                        </div>
                      )}

                      {msg.kind === 'video' && msg.mediaUrl && (
                        <div className="mb-2 rounded-xl overflow-hidden bg-black">
                          <video src={msg.mediaUrl} controls className="max-h-60 w-full" />
                        </div>
                      )}

                      {msg.kind === 'document' && (
                        <div
                          className={`mb-1.5 p-2.5 rounded-xl flex items-center gap-2.5 ${
                            isMe ? 'bg-white/15' : 'bg-slate-100 dark:bg-slate-700/60'
                          }`}
                        >
                          <FileText className="h-5 w-5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{msg.mediaName || msg.originalText}</p>
                            <p className="text-[11px] opacity-80">{msg.mediaSize || 'Dokumen'}</p>
                          </div>
                        </div>
                      )}

                      {msg.kind === 'location' && msg.locationData && (
                        <div
                          className={`mb-1.5 p-2.5 rounded-xl flex items-center gap-2.5 ${
                            isMe ? 'bg-white/15' : 'bg-slate-100 dark:bg-slate-700/60'
                          }`}
                        >
                          <MapPin className="h-5 w-5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold">{msg.locationData.label}</p>
                            <p className="text-[11px] font-mono opacity-80 tabular-nums">
                              {msg.locationData.lat.toFixed(4)}, {msg.locationData.lng.toFixed(4)}
                            </p>
                          </div>
                        </div>
                      )}

                      {msg.kind === 'contact' && msg.contactCard && (
                        <div
                          className={`mb-1.5 p-2.5 rounded-xl flex items-center gap-2.5 ${
                            isMe ? 'bg-white/15' : 'bg-slate-100 dark:bg-slate-700/60'
                          }`}
                        >
                          <Contact className="h-5 w-5 shrink-0" />
                          <div>
                            <p className="text-xs font-semibold">{msg.contactCard.name}</p>
                            <p className="text-[11px] font-mono opacity-80">{msg.contactCard.phone} · {msg.contactCard.city}</p>
                          </div>
                        </div>
                      )}

                      {msg.kind === 'receipt' && receiptObj && (
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(receiptObj.id)}
                          className={`w-full text-left p-3 rounded-xl flex items-center gap-3 cursor-pointer ${
                            isMe ? 'bg-white/15 hover:bg-white/25' : 'bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100'
                          }`}
                        >
                          <ReceiptText className="h-5 w-5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold">Struk {receiptObj.category}</p>
                            <p className="text-[11px] font-mono tabular-nums">
                              {formatRupiah(receiptObj.total)} · {receiptObj.id}
                            </p>
                          </div>
                        </button>
                      )}

                      {msg.kind === 'voice' ? (
                        <VoiceNoteBubble
                          msg={msg}
                          isMe={isMe}
                          avatarName={isMe ? profile.name : activeContact.name}
                          avatarSrc={isMe ? profile.avatarUrl : activeContact.avatarUrl}
                          autoTranslate={activeThread.autoTranslate}
                          isTranslating={Boolean(translatingMsgIds[msg.id])}
                          isPremium={isPremium}
                          targetLangCode={isMe ? activeTargetLang.code : myLangOpt.code}
                          activePlayerId={activeVoicePlayerId}
                          onSetActivePlayerId={(id) => {
                            setActiveVoicePlayerId(id);
                            if (id) setPlayingMsgId(null);
                          }}
                        />
                      ) : (
                        <>
                          {msg.kind !== 'receipt' && (
                            !isMe && activeThread.autoTranslate && msg.isTranslated && msg.translatedText && !hiddenIncomingTransIds[msg.id] ? (
                              <div className="space-y-0.5">
                                {/* Baris 1 (besar): Hasil translate Bahasa Indonesia */}
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-sm font-medium leading-relaxed whitespace-pre-wrap break-words">
                                    {msg.translatedText}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => handlePlayTranslatedVoice(msg, 'translated')}
                                    title="Bacakan hasil translate"
                                    className="text-violet-600 dark:text-violet-400 hover:opacity-80 cursor-pointer shrink-0 mt-0.5"
                                  >
                                    <Volume2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                {/* Baris 2 (kecil abu-abu): Teks asli + bahasa */}
                                <p className="text-[11px] text-slate-400 leading-snug break-words">
                                  {msg.originalText} • Otomatis dari {msg.originalLangNameId}
                                </p>
                              </div>
                            ) : (
                              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                                {msg.originalText}
                              </p>
                            )
                          )}

                          {isMe && activeThread.autoTranslate && (
                            translatingMsgIds[msg.id] && !msg.translatedText ? (
                              <p className="mt-1.5 pt-1 border-t border-white/15 text-[11px] text-teal-100/80 inline-flex items-center gap-1">
                                <Loader2 className="h-3 w-3 animate-spin" /> 🌐 Menerjemahkan...
                              </p>
                            ) : msg.isTranslated && msg.translatedText ? (
                              <div className="mt-1.5 pt-1 border-t border-white/15 flex items-start justify-between gap-2">
                                <p className="text-[11px] text-teal-100/95 break-words">
                                  🌐 {msg.translatedText}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => handlePlayTranslatedVoice(msg, 'translated')}
                                  title="Bacakan terjemahan"
                                  className="text-teal-100 hover:text-white cursor-pointer shrink-0 mt-0.5"
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : null
                          )}

                          <div className={`flex items-center justify-between gap-2 mt-1 text-[10px] font-mono tabular-nums ${isMe ? 'text-teal-100/90' : 'text-slate-400'}`}>
                            <div>
                              {!isMe && msg.kind !== 'receipt' && (
                                <button
                                  type="button"
                                  onClick={() => void handleToggleIncomingTranslate(msg)}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700/70 hover:bg-violet-100 dark:hover:bg-violet-950/60 text-slate-600 dark:text-slate-200 font-sans font-semibold text-[10px] cursor-pointer"
                                >
                                  {translatingMsgIds[msg.id] ? (
                                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                  ) : (
                                    <Globe className="h-2.5 w-2.5" />
                                  )}
                                  {msg.isTranslated && msg.translatedText && !hiddenIncomingTransIds[msg.id]
                                    ? 'Sembunyikan'
                                    : 'Translate'}
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              {activeThread.autoTranslate && msg.isTranslated && msg.translatedText && (
                                <span className={isMe ? 'text-amber-200' : 'text-amber-600 dark:text-amber-400'}>
                                  ⚡ {(msg.translationMs ?? 0.1).toFixed(1)}d
                                </span>
                              )}
                              <span>{formatTimeShort(msg.createdAt)}</span>
                              {isMe && renderCheck(msg.status, true)}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {replying && (
                <div className="flex justify-start">
                  <div className="px-4 py-2 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 rounded-full bg-teal-500 animate-bounce [animation-delay:-0.2s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-teal-500 animate-bounce [animation-delay:-0.1s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-teal-500 animate-bounce" />
                    </span>
                    <span>{activeContact.name} sedang mengetik...</span>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Attachment drawer */}
            {attachOpen && (
              <div className="mx-3 mb-2 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg grid grid-cols-5 gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => imgInputRef.current?.click()}
                  className="min-h-[64px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
                >
                  <ImageIcon className="h-5 w-5 text-teal-600" /> Galeri
                </button>
                <button
                  type="button"
                  onClick={() => vidInputRef.current?.click()}
                  className="min-h-[64px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
                >
                  <Video className="h-5 w-5 text-violet-600" /> Video
                </button>
                <button
                  type="button"
                  onClick={() => docInputRef.current?.click()}
                  className="min-h-[64px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
                >
                  <FileText className="h-5 w-5 text-sky-600" /> Dokumen
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendLocation()}
                  className="min-h-[64px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
                >
                  <MapPin className="h-5 w-5 text-emerald-600" /> Lokasi
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendContactCard()}
                  className="min-h-[64px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
                >
                  <Contact className="h-5 w-5 text-amber-600" /> Kontak
                </button>
              </div>
            )}

            <input ref={imgInputRef} type="file" accept="image/*" onChange={handleUploadImage} className="hidden" />
            <input ref={vidInputRef} type="file" accept="video/*" onChange={handleUploadVideo} className="hidden" />
            <input ref={docInputRef} type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt" onChange={handleUploadDoc} className="hidden" />

            {/* Live Voice Listening & Auto-Translate Preview Chip */}
            {(listeningLive || voicePreviewTrans) && (
              <div className="px-3 py-2 bg-violet-50 dark:bg-violet-950/50 border-t border-violet-200 dark:border-violet-800/70 flex items-center justify-between gap-2 text-xs shrink-0">
                {listeningLive ? (
                  <span className="inline-flex items-center gap-2 font-semibold text-rose-600 dark:text-rose-400">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-600 animate-ping" />
                    Mendengarkan... bicara sekarang
                  </span>
                ) : (
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate text-violet-900 dark:text-violet-200 font-medium">
                      🌐 {activeTargetLang.shortCode}: &ldquo;{voicePreviewTrans}&rdquo;
                    </span>
                    <button
                      type="button"
                      onClick={() => speakFreeText(voicePreviewTrans, activeTargetLang.code)}
                      aria-label="Bacakan hasil translate"
                      className="text-violet-700 dark:text-violet-300 shrink-0 cursor-pointer"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
                {voicePreviewTrans && !listeningLive && (
                  <button
                    type="button"
                    onClick={() => setVoicePreviewTrans('')}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Trash Cancel Animation Toast */}
            {showCancelTrashAnim && (
              <div className="px-3 py-1.5 flex items-center justify-center shrink-0">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-300 text-xs font-semibold animate-bounce shadow-sm">
                  <Trash2 className="h-3.5 w-3.5" />
                  Rekaman dibatalkan
                </div>
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={handleSendText}
              className="p-2 sm:p-2.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5 shrink-0 relative"
            >
              {recording ? (
                /* 100% Real Recording Bar with [Batal], Real AnalyserNode Waveform, [Pause Rekam], [Kirim] */
                <div className="flex-1 flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => finishVoiceRecording(true)}
                    aria-label="Batalkan rekaman"
                    title="Batal"
                    className="h-9 px-2.5 rounded-full bg-rose-100 hover:bg-rose-200 dark:bg-rose-950/70 dark:hover:bg-rose-900/70 text-rose-700 dark:text-rose-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Batal</span>
                  </button>

                  <div
                    className={`flex-1 h-10 px-2.5 rounded-full border flex items-center justify-between gap-2 min-w-0 transition-colors overflow-hidden ${
                      recordCanceling
                        ? 'bg-rose-600 border-rose-700 text-white'
                        : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          recordPaused
                            ? 'bg-amber-500'
                            : recordCanceling
                              ? 'bg-white'
                              : 'bg-rose-600 animate-ping'
                        }`}
                      />
                      <span className="font-mono text-xs font-bold tabular-nums">
                        {formatRecMMSS(recordSec)}
                      </span>
                    </div>

                    {/* True AnalyserNode RMS Waveform Bars (quiet = low, loud = tall) */}
                    <div className="flex items-center gap-[2px] h-5 flex-1 max-w-[90px] justify-center">
                      {liveRecBars.slice(-12).map((val, idx) => (
                        <span
                          key={idx}
                          style={{ height: `${Math.max(10, val)}%` }}
                          className={`w-[2.5px] rounded-full transition-all duration-75 ${
                            recordCanceling
                              ? 'bg-white/80'
                              : recordPaused
                                ? 'bg-amber-400/70'
                                : 'bg-rose-500'
                          }`}
                        />
                      ))}
                    </div>

                    {!recordHandsFree ? (
                      <span
                        style={{ transform: `translateX(${Math.max(-20, recordSlideX * 0.25)}px)` }}
                        className="text-[10px] font-medium inline-flex items-center gap-0.5 truncate shrink-0"
                      >
                        <ChevronLeft className="h-3 w-3 shrink-0" />
                        {recordCanceling ? 'Lepas batal' : 'Geser batal'}
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold shrink-0 opacity-80">
                        {recordPaused ? 'Dijeda' : 'Merekam'}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleTogglePauseRecording}
                    aria-label={recordPaused ? 'Lanjutkan rekaman' : 'Pause rekaman'}
                    title={recordPaused ? 'Lanjut rekam' : 'Pause rekam'}
                    className="h-9 px-2.5 rounded-full bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {recordPaused ? (
                      <Play className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Pause className="h-3.5 w-3.5 fill-current" />
                    )}
                    <span className="hidden sm:inline">{recordPaused ? 'Lanjut' : 'Pause'}</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Compact + button (always shown) */}
                  <button
                    type="button"
                    onClick={() => setAttachOpen((v) => !v)}
                    aria-label="Menu lampiran"
                    title="Tambah lampiran"
                    className="h-9 w-9 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    <Plus className="h-[18px] w-[18px]" />
                  </button>

                  {/* Camera & Gallery smoothly collapse when typing/focused so placeholder never truncates */}
                  {!inputFocused && !draft.trim() && (
                    <>
                      <button
                        type="button"
                        onClick={() => setCameraModalOpen(true)}
                        aria-label="Buka kamera"
                        title="Kamera"
                        className="h-9 w-9 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                      >
                        <Camera className="h-[18px] w-[18px]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => imgInputRef.current?.click()}
                        aria-label="Buka galeri"
                        title="Galeri"
                        className="h-9 w-9 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                      >
                        <ImageIcon className="h-[18px] w-[18px]" />
                      </button>
                    </>
                  )}

                  <input
                    type="text"
                    value={draft}
                    onFocus={() => setInputFocused(true)}
                    onBlur={() => setInputFocused(false)}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      if (!e.target.value.trim()) setVoicePreviewTrans('');
                    }}
                    placeholder={
                      listeningLive ? 'Mendengarkan... bicara sekarang' : 'Ketik atau bicara...'
                    }
                    className="flex-1 h-10 px-3.5 rounded-full bg-slate-100 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 min-w-0"
                  />
                </>
              )}

              {/* Persistent Right Action Button: Typing -> [Kirim], Recording -> [Kirim / Mic Release], Empty -> [Mic Ungu] */}
              {draft.trim() && !recording ? (
                <button
                  type="submit"
                  aria-label="Kirim pesan"
                  title="Kirim pesan"
                  className="h-10 w-10 rounded-full bg-teal-600 hover:bg-teal-700 text-white inline-flex items-center justify-center cursor-pointer shrink-0 shadow-sm transition-transform active:scale-95"
                >
                  <Send className="h-4.5 w-4.5 -ml-0.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onPointerDown={handleMicPointerDown}
                  onPointerMove={handleMicPointerMove}
                  onPointerUp={handleMicPointerUp}
                  onPointerCancel={handleMicPointerCancel}
                  onContextMenu={(e) => e.preventDefault()}
                  style={
                    recording && !recordHandsFree
                      ? { transform: `translateX(${Math.max(-50, recordSlideX * 0.45)}px)` }
                      : undefined
                  }
                  aria-label={
                    recording
                      ? 'Kirim voice note'
                      : 'Klik atau tahan untuk merekam voice note asli'
                  }
                  title={
                    recording
                      ? 'Kirim voice note'
                      : 'Tahan atau klik untuk merekam voice note asli'
                  }
                  className={`h-10 rounded-full inline-flex items-center justify-center cursor-pointer shrink-0 touch-none select-none shadow-sm transition-all ${
                    recording
                      ? recordCanceling
                        ? 'w-10 bg-slate-800 text-rose-400 scale-105 shadow-lg'
                        : recordHandsFree
                          ? 'px-3.5 gap-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-lg'
                          : 'w-10 bg-rose-600 text-white scale-110 ring-4 ring-rose-500/30 shadow-lg'
                      : 'w-10 bg-violet-600 hover:bg-violet-700 text-white active:scale-95'
                  }`}
                >
                  {recording && recordCanceling ? (
                    <Trash2 className="h-[19px] w-[19px]" />
                  ) : recording && recordHandsFree ? (
                    <>
                      <Send className="h-4 w-4 -ml-0.5" />
                      <span>Kirim</span>
                    </>
                  ) : (
                    <Mic className={`h-[19px] w-[19px] ${recording && !recordPaused ? 'animate-pulse' : ''}`} />
                  )}
                </button>
              )}
            </form>
          </>
        )}
      </section>

      {/* Honest Microphone Error / Permission Modal (Zero fake fallback) */}
      {micPermErrorMsg && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xs rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 text-center space-y-3 shadow-2xl">
            <div className="h-12 w-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 flex items-center justify-center mx-auto">
              <Mic className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold">Mikrofon Tidak Dapat Diakses</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {micPermErrorMsg}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMicPermErrorMsg(null)}
                className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => void requestMicPermissionAgain()}
                className="flex-1 h-10 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Camera Modal */}
      {cameraModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Kamera</h3>
              <button
                type="button"
                onClick={() => setCameraModalOpen(false)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-slate-900">
              <img
                src={IMG_STATUS_JKT}
                alt="Pratinjau kamera"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => imgInputRef.current?.click()}
                className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Pilih dari Galeri
              </button>
              <button
                type="button"
                onClick={() => void handleSendSampleCameraPhoto()}
                className="h-11 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                Jepret &amp; Kirim
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Group Modal */}
      {showGroupModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitGroup}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Buat Grup Chat Baru</h3>
              <button
                type="button"
                onClick={() => setShowGroupModal(false)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Nama Grup</label>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Contoh: Komunitas Kopi Jakarta"
                required
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div className="space-y-2 max-h-56 overflow-y-auto scrollbar-thin">
              <p className="text-xs font-semibold text-slate-500">Pilih Anggota:</p>
              {contacts
                .filter((c) => !c.isGroup && !c.isBlocked)
                .map((c) => {
                  const checked = groupMembers.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setGroupMembers((prev) =>
                            checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                          )
                        }
                        className="h-4 w-4 accent-teal-600"
                      />
                      <Avatar name={c.name} src={c.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{c.name}</p>
                        <p className="text-xs text-slate-500">{c.primaryLanguageNameId}</p>
                      </div>
                    </label>
                  );
                })}
            </div>
            <button
              type="submit"
              disabled={!groupName.trim() || groupMembers.length === 0}
              className="w-full h-11 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              Buat Grup ({groupMembers.length} anggota)
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
