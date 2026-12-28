import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  Download,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
  Subtitles,
  Trash2,
  User,
  UserPlus,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { FriendContact } from '../types/app';
import {
  createSpeechRecognition,
  getTargetLangOption,
  speakFreeText,
  stopSpeaking,
  translateFreeMyMemory,
  type BrowserSpeechRecognition,
} from '../utils/freeTranslate';
import { formatBytes } from '../utils/mediaCompress';
import { Avatar } from './Avatar';

export interface CallEndPayload {
  contact: FriendContact;
  mode: 'voice' | 'video';
  durationSec: number;
  connected: boolean;
}

interface CallModalProps {
  contact: FriendContact;
  mode: 'voice' | 'video';
  contacts: FriendContact[];
  myName: string;
  myAvatarUrl?: string;
  myLangCode?: string;
  targetLangCode?: string;
  isPremium: boolean;
  minimized: boolean;
  onMinimizeChange: (minimized: boolean) => void;
  onOpenChat: (contactId: string) => void;
  onSendRecordedVideo: (contact: FriendContact, videoUrl: string, durationSec: number, sizeLabel: string) => void;
  onOpenPremiumModal: (reasonTitle?: string) => void;
  onEndCall: (payload: CallEndPayload) => void;
}

type CameraStatus = 'idle' | 'loading' | 'active' | 'denied' | 'iframe_blocked' | 'unavailable';

interface SubtitleLine {
  original: string;
  translated: string;
}

interface RecordedResult {
  url: string;
  blob: Blob;
  durationSec: number;
  sizeLabel: string;
  ext: 'webm' | 'mp4';
}

const FREE_MAX_REC_SECONDS = 180; // 3 minutes for Free users

const CALL_SUBTITLES_BY_LANG: Record<string, SubtitleLine[]> = {
  en: [
    { original: 'Hello, nice to see you!', translated: 'Halo, senang melihatmu!' },
    { original: 'How is your day going in Indonesia?', translated: 'Bagaimana harimu di Indonesia?' },
    { original: 'The video quality is super clear!', translated: 'Kualitas videonya sangat jernih!' },
    { original: 'Let us plan a trip together soon.', translated: 'Ayo kita rencanakan jalan-jalan bersama nanti.' },
    { original: 'Thank you for calling me today.', translated: 'Terima kasih sudah meneleponku hari ini.' },
  ],
  ja: [
    { original: 'こんにちは！会えて嬉しいです。', translated: 'Halo! Senang bisa bertemu denganmu.' },
    { original: '東京は今とてもいい天気です。', translated: 'Cuaca di Tokyo sekarang sangat cerah.' },
    { original: '声がよく聞こえますよ！', translated: 'Suaramu terdengar sangat jelas!' },
    { original: '今度一緒にラーメンを食べましょう。', translated: 'Lain kali ayo makan ramen bersama.' },
  ],
  ar: [
    { original: 'مرحباً! سعيد برؤيتك اليوم.', translated: 'Halo! Senang melihatmu hari ini.' },
    { original: 'كيف حالك وأحوال عائلتك؟', translated: 'Apa kabar kamu dan keluargamu?' },
    { original: 'الصوت واضح جداً وممتاز.', translated: 'Suaranya sangat jelas dan bagus.' },
    { original: 'أراك قريباً إن شاء الله!', translated: 'Sampai jumpa lagi segera!' },
  ],
  ko: [
    { original: '안녕하세요! 만나서 반가워요.', translated: 'Halo! Senang bertemu denganmu.' },
    { original: '오늘 기분은 어때요?', translated: 'Bagaimana perasaanmu hari ini?' },
    { original: '화질이 정말 깨끗하네요!', translated: 'Kualitas gambarnya benar-benar jernih!' },
    { original: '다음에 서울에서 꼭 봐요!', translated: 'Lain kali wajib ketemu di Seoul ya!' },
  ],
  zh: [
    { original: '你好！很高兴见到你！', translated: 'Halo! Senang sekali bertemu denganmu!' },
    { original: '今天过得怎么样？', translated: 'Bagaimana kabarmu hari ini?' },
    { original: '声音和画面都非常清楚。', translated: 'Suara dan gambarnya sangat jernih.' },
  ],
  id: [
    { original: 'Halo! Apa kabar hari ini?', translated: 'Halo! Apa kabar hari ini?' },
    { original: 'Suara dan videonya jelas banget di sini.', translated: 'Suara dan videonya jelas banget di sini.' },
    { original: 'Kapan kita ketemu bareng lagi?', translated: 'Kapan kita ketemu bareng lagi?' },
  ],
};

function formatDuration(totalSec: number): string {
  const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function isInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function CallModal({
  contact,
  mode,
  contacts,
  myName,
  myAvatarUrl,
  myLangCode = 'id',
  targetLangCode,
  isPremium,
  minimized,
  onMinimizeChange,
  onOpenChat,
  onSendRecordedVideo,
  onOpenPremiumModal,
  onEndCall,
}: CallModalProps) {
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [videoOn, setVideoOn] = useState(mode === 'video');
  const [speaker, setSpeaker] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [connected, setConnected] = useState(false);
  const [ending, setEnding] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>(
    mode === 'video' ? 'loading' : 'idle'
  );
  const [cameraBadge, setCameraBadge] = useState('');
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [speakSubtitles, setSpeakSubtitles] = useState(false);
  const [liveOriginal, setLiveOriginal] = useState('');
  const [liveTranslated, setLiveTranslated] = useState('');
  const [subtitleIdx, setSubtitleIdx] = useState(0);
  const [pipSwapped, setPipSwapped] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [groupParticipants, setGroupParticipants] = useState<FriendContact[]>([]);
  const [callNotice, setCallNotice] = useState('');

  // Call Recording (Canvas + MediaRecorder)
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [recordedResult, setRecordedResult] = useState<RecordedResult | null>(null);
  const [pendingEndAfterPreview, setPendingEndAfterPreview] = useState<CallEndPayload | null>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);

  // Draggable PiP offset relative to default bottom-right anchor
  const [pipOffset, setPipOffset] = useState({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const localVideoElRef = useRef<HTMLVideoElement | null>(null);
  const remoteImgRef = useRef<HTMLImageElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const subtitleRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recRafRef = useRef<number | null>(null);
  const recCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recAudioCtxRef = useRef<AudioContext | null>(null);
  const recStartRef = useRef<number>(0);
  const recCancelledRef = useRef(false);
  const lastSpokenRef = useRef('');
  const mountedRef = useRef(true);
  const endingRef = useRef(false);

  // Latest live refs so the 30fps canvas recorder always reads fresh text/state without re-binding
  const latestCallStateRef = useRef({
    seconds: 0,
    recSeconds: 0,
    connected: false,
    showSubtitles: true,
    originalSub: '',
    translatedSub: '',
    videoOn: mode === 'video',
    facingMode: 'user' as 'user' | 'environment',
    pipSwapped: false,
    cameraStatus: (mode === 'video' ? 'loading' : 'idle') as CameraStatus,
    isPremium,
  });

  const myLangOpt = getTargetLangOption(myLangCode);
  const targetLangOpt = getTargetLangOption(targetLangCode || contact.primaryLanguageCode || 'en');

  const subtitleLines = useMemo(() => {
    const code = contact.primaryLanguageCode || 'en';
    return CALL_SUBTITLES_BY_LANG[code] || CALL_SUBTITLES_BY_LANG.en;
  }, [contact.primaryLanguageCode]);

  const activeSubtitle = subtitleLines[subtitleIdx % subtitleLines.length];
  const isForeignLang = contact.primaryLanguageCode !== 'id';

  useEffect(() => {
    latestCallStateRef.current = {
      seconds,
      recSeconds,
      connected,
      showSubtitles,
      originalSub: liveOriginal || (isForeignLang ? activeSubtitle.original : ''),
      translatedSub: liveTranslated || activeSubtitle.translated,
      videoOn,
      facingMode,
      pipSwapped,
      cameraStatus,
      isPremium,
    };
  }, [
    seconds,
    recSeconds,
    connected,
    showSubtitles,
    liveOriginal,
    liveTranslated,
    isForeignLang,
    activeSubtitle,
    videoOn,
    facingMode,
    pipSwapped,
    cameraStatus,
    isPremium,
  ]);

  // Preload remote image into an offscreen img safe for canvas drawing
  useEffect(() => {
    if (!contact.avatarUrl) {
      remoteImgRef.current = null;
      return;
    }
    const img = new Image();
    if (/^https?:\/\//i.test(contact.avatarUrl)) {
      img.crossOrigin = 'anonymous';
    }
    img.src = contact.avatarUrl;
    img.onload = () => {
      remoteImgRef.current = img;
    };
  }, [contact.avatarUrl]);

  const showNotice = useCallback((text: string, durationMs = 2800) => {
    setCallNotice(text);
    window.setTimeout(() => {
      setCallNotice((prev) => (prev === text ? '' : prev));
    }, durationMs);
  }, []);

  const attachStreamToVideoEl = useCallback((el: HTMLVideoElement | null) => {
    localVideoElRef.current = el;
    if (!el) return;
    if (videoStreamRef.current) {
      if (el.srcObject !== videoStreamRef.current) {
        el.srcObject = videoStreamRef.current;
      }
      el.muted = true;
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, []);

  const stopVideoTracks = useCallback(() => {
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((tr) => tr.stop());
      videoStreamRef.current = null;
    }
    if (localVideoElRef.current) {
      localVideoElRef.current.srcObject = null;
    }
  }, []);

  const stopAudioTracks = useCallback(() => {
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((tr) => tr.stop());
      audioStreamRef.current = null;
    }
  }, []);

  const stopAllMedia = useCallback(() => {
    if (recRafRef.current) {
      cancelAnimationFrame(recRafRef.current);
      recRafRef.current = null;
    }
    try {
      recAudioCtxRef.current?.close();
    } catch {
      // ignore
    }
    recAudioCtxRef.current = null;
    stopVideoTracks();
    stopAudioTracks();
  }, [stopVideoTracks, stopAudioTracks]);

  const classifyCameraError = (err: unknown): CameraStatus => {
    const name = err instanceof Error ? err.name : '';
    const inFrame = isInIframe();
    if (inFrame && (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError')) {
      return 'iframe_blocked';
    }
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'denied';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'unavailable';
    }
    return inFrame ? 'iframe_blocked' : 'unavailable';
  };

  /**
   * Starts real device camera independently so SpeechRecognition NEVER kills or overrides it.
   */
  const startCamera = useCallback(
    async (targetFacing: 'user' | 'environment', requestAudioToo: boolean) => {
      if (endingRef.current) return;
      stopVideoTracks();

      if (!navigator.mediaDevices?.getUserMedia) {
        if (!mountedRef.current) return;
        setCameraStatus(isInIframe() ? 'iframe_blocked' : 'unavailable');
        return;
      }

      setCameraStatus('loading');

      let obtained: MediaStream | null = null;
      try {
        obtained = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: targetFacing },
          audio: requestAudioToo && !audioStreamRef.current,
        });
      } catch (primaryErr) {
        // Fallback: ALWAYS retry video-only so camera turns ON even if mic is busy with SpeechRecognition
        try {
          obtained = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: targetFacing },
            audio: false,
          });
        } catch {
          if (!mountedRef.current || endingRef.current) return;
          setCameraStatus(classifyCameraError(primaryErr));
          return;
        }
      }

      if (!mountedRef.current || endingRef.current) {
        obtained.getTracks().forEach((tr) => tr.stop());
        return;
      }

      const vTracks = obtained.getVideoTracks();
      const aTracks = obtained.getAudioTracks();

      if (aTracks.length > 0 && !audioStreamRef.current) {
        aTracks.forEach((tr) => {
          tr.enabled = !muted;
        });
        audioStreamRef.current = new MediaStream(aTracks);
      }

      if (vTracks.length > 0) {
        const vStream = new MediaStream(vTracks);
        videoStreamRef.current = vStream;
        setCameraStatus('active');
        if (localVideoElRef.current) {
          localVideoElRef.current.srcObject = vStream;
          localVideoElRef.current.muted = true;
          void localVideoElRef.current.play().catch(() => {});
        }
      } else {
        setCameraStatus('unavailable');
      }
    },
    [muted, stopVideoTracks]
  );

  const startAudioOnly = useCallback(async () => {
    if (audioStreamRef.current || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
      if (!mountedRef.current || endingRef.current) {
        s.getTracks().forEach((tr) => tr.stop());
        return;
      }
      s.getAudioTracks().forEach((tr) => {
        tr.enabled = !muted;
      });
      audioStreamRef.current = s;
    } catch {
      // ignore
    }
  }, [muted]);

  // 1. Start camera FIRST on call mount — completely isolated from SpeechRecognition
  useEffect(() => {
    mountedRef.current = true;
    endingRef.current = false;

    if (mode === 'video') {
      void startCamera('user', true);
    } else {
      void startAudioOnly();
    }

    return () => {
      mountedRef.current = false;
      try {
        subtitleRecRef.current?.abort();
      } catch {
        // ignore
      }
      subtitleRecRef.current = null;
      stopSpeaking();
      stopAllMedia();
    };
    // Run strictly once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-attach live video element whenever PiP swaps, expands, or camera becomes active
  useEffect(() => {
    if (cameraStatus === 'active' && videoOn && localVideoElRef.current && videoStreamRef.current) {
      if (localVideoElRef.current.srcObject !== videoStreamRef.current) {
        localVideoElRef.current.srcObject = videoStreamRef.current;
      }
      localVideoElRef.current.muted = true;
      void localVideoElRef.current.play().catch(() => {});
    }
  }, [cameraStatus, videoOn, pipSwapped, minimized]);

  // 2. Call connected transition & timer
  useEffect(() => {
    const t = window.setTimeout(() => setConnected(true), 1000);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!connected || ending) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [connected, ending]);

  // Fallback subtitle cycle when user hasn't spoken yet
  useEffect(() => {
    if (!connected || ending) return;
    const t = window.setInterval(() => {
      setSubtitleIdx((i) => (i + 1) % subtitleLines.length);
    }, 3400);
    return () => window.clearInterval(t);
  }, [connected, ending, subtitleLines.length]);

  // 3. Delayed non-blocking SpeechRecognition for live subtitles (starts AFTER camera has locked in!)
  useEffect(() => {
    if (!connected || !showSubtitles || ending || isRecording) {
      if (subtitleRecRef.current && (!showSubtitles || ending)) {
        try {
          subtitleRecRef.current.abort();
        } catch {
          // ignore
        }
        subtitleRecRef.current = null;
      }
      return;
    }

    let stoppedByEffect = false;
    let translateTimer: number | null = null;
    // Wait 1.4s after connected so getUserMedia camera/mic hardware acquires cleanly without conflict
    const bootTimer = window.setTimeout(() => {
      if (stoppedByEffect || endingRef.current || !mountedRef.current) return;
      const rec = createSpeechRecognition(myLangOpt.bcp47);
      if (!rec) return;

      rec.continuous = true;
      rec.interimResults = true;
      subtitleRecRef.current = rec;

      rec.onresult = (event) => {
        let current = '';
        let isFinalChunk = false;
        for (let i = event.resultIndex; i < event.results.length; i++) {
          current += event.results[i][0].transcript;
          if (event.results[i].isFinal) isFinalChunk = true;
        }
        const clean = current.trim();
        if (!clean) return;
        setLiveOriginal(clean);

        if (translateTimer) window.clearTimeout(translateTimer);
        translateTimer = window.setTimeout(() => {
          void translateFreeMyMemory(clean, myLangOpt.code, targetLangOpt.code, 1800).then((res) => {
            if (!mountedRef.current || endingRef.current) return;
            setLiveTranslated(res.translatedText);
            if (
              isFinalChunk &&
              speakSubtitles &&
              res.translatedText &&
              res.translatedText !== lastSpokenRef.current
            ) {
              lastSpokenRef.current = res.translatedText;
              speakFreeText(res.translatedText, targetLangOpt.code, { rate: 0.95 });
            }
          });
        }, isFinalChunk ? 50 : 280);
      };

      rec.onerror = () => {
        // NEVER touch camera stream on speech recognition errors
      };

      rec.onend = () => {
        if (!stoppedByEffect && mountedRef.current && !endingRef.current && showSubtitles) {
          try {
            rec.start();
          } catch {
            // ignore
          }
        }
      };

      try {
        rec.start();
      } catch {
        // ignore if mic locked by preview iframe
      }
    }, 1400);

    return () => {
      stoppedByEffect = true;
      window.clearTimeout(bootTimer);
      if (translateTimer) window.clearTimeout(translateTimer);
      try {
        subtitleRecRef.current?.abort();
      } catch {
        // ignore
      }
      subtitleRecRef.current = null;
    };
  }, [connected, showSubtitles, ending, isRecording, myLangOpt.bcp47, myLangOpt.code, targetLangOpt.code, speakSubtitles]);

  // Sync mute state to real hardware audio track
  useEffect(() => {
    audioStreamRef.current?.getAudioTracks().forEach((tr) => {
      tr.enabled = !muted;
    });
  }, [muted]);

  // Recording timer + Free 3-minute limit enforcement (call stays alive!)
  useEffect(() => {
    if (!isRecording) return;
    const t = window.setInterval(() => {
      setRecSeconds((prev) => {
        const next = prev + 1;
        if (!isPremium && next >= FREE_MAX_REC_SECONDS) {
          window.setTimeout(() => {
            stopCallRecording(false);
            onOpenPremiumModal('Rekam Unlimited tanpa Watermark - Upgrade 50rb/Tahun');
          }, 0);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRecording, isPremium]);

  const drawCompositeFrame = useCallback(() => {
    const canvas = recCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const snap = latestCallStateRef.current;

    // 1. Background (Remote Sarah with subtle zoom-pan OR gradient)
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, W, H);

    const img = remoteImgRef.current;
    const elapsed = (performance.now() - recStartRef.current) / 1000;
    const zoom = 1.03 + Math.sin(elapsed * 0.55) * 0.025;
    const panX = Math.sin(elapsed * 0.35) * 10;

    if (img && img.complete && img.naturalWidth > 0) {
      const imgAspect = img.naturalWidth / img.naturalHeight;
      const canvasAspect = W / H;
      let drawW = W * zoom;
      let drawH = H * zoom;
      if (imgAspect > canvasAspect) {
        drawW = H * imgAspect * zoom;
      } else {
        drawH = (W / imgAspect) * zoom;
      }
      ctx.drawImage(img, (W - drawW) / 2 + panX, (H - drawH) * 0.2, drawW, drawH);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#134e4a');
      grad.addColorStop(1, '#020617');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 52px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(contact.name, W / 2, H / 2);
    }

    // Top & Bottom readability scrims
    const topGrad = ctx.createLinearGradient(0, 0, 0, 220);
    topGrad.addColorStop(0, 'rgba(0,0,0,0.78)');
    topGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, 220);

    const botGrad = ctx.createLinearGradient(0, H - 300, 0, H);
    botGrad.addColorStop(0, 'rgba(0,0,0,0)');
    botGrad.addColorStop(1, 'rgba(0,0,0,0.88)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, H - 300, W, 300);

    // 2. Top Header: Name + Timer + Red REC Dot
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(contact.name, W / 2, 74);

    ctx.fillStyle = '#99f6e4';
    ctx.font = '600 22px monospace';
    ctx.fillText(`Terhubung • ${formatDuration(snap.seconds)}`, W / 2, 110);

    // Red REC pill top-left
    ctx.fillStyle = 'rgba(225,29,72,0.92)';
    drawRoundedRect(ctx, 28, 36, 178, 44, 22);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(54, 58, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 21px monospace';
    ctx.fillText(`REC ${formatDuration(snap.recSeconds)}`, 72, 65);

    // 3. Corner PiP Box ("Saya") with live mirrored camera video or avatar
    const pipW = 190;
    const pipH = 252;
    const pipX = W - pipW - 28;
    const pipY = H - pipH - 220;

    ctx.save();
    drawRoundedRect(ctx, pipX, pipY, pipW, pipH, 22);
    ctx.clip();

    const localVid = localVideoElRef.current;
    if (snap.videoOn && snap.cameraStatus === 'active' && localVid && localVid.readyState >= 2) {
      if (snap.facingMode === 'user') {
        ctx.translate(pipX + pipW, pipY);
        ctx.scale(-1, 1);
        ctx.drawImage(localVid, 0, 0, pipW, pipH);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      } else {
        ctx.drawImage(localVid, pipX, pipY, pipW, pipH);
      }
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(pipX, pipY, pipW, pipH);
      ctx.beginPath();
      ctx.arc(pipX + pipW / 2, pipY + pipH / 2 - 12, 42, 0, Math.PI * 2);
      ctx.fillStyle = '#0d9488';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 28px sans-serif';
      const initials = myName
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
      ctx.fillText(initials || 'SY', pipX + pipW / 2, pipY + pipH / 2 - 2);
    }

    // "Saya" label inside PiP
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.fillRect(pipX, pipY + pipH - 36, pipW, 36);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Saya', pipX + pipW / 2, pipY + pipH - 12);
    ctx.restore();

    // Green border around PiP
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, pipX, pipY, pipW, pipH, 22);
    ctx.stroke();

    // 4. Bottom 2-line Translated Subtitle Box
    if (snap.showSubtitles && (snap.originalSub || snap.translatedSub)) {
      const boxX = 36;
      const boxW = W - 72;
      const boxY = H - 180;
      const boxH = 112;
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 20);
      ctx.fill();

      ctx.textAlign = 'center';
      if (snap.originalSub) {
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '500 20px sans-serif';
        ctx.fillText(snap.originalSub.slice(0, 48), W / 2, boxY + 42);
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText((snap.translatedSub || '').slice(0, 42), W / 2, boxY + 84);
    }

    // 5. Free User Watermark (Premium = NO watermark!)
    if (!snap.isPremium) {
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('TemanSekitar', W - 30, 66);
    }
  }, [contact.name, myName]);

  const stopCallRecording = useCallback((cancelOnly: boolean) => {
    recCancelledRef.current = cancelOnly;
    if (recRafRef.current) {
      cancelAnimationFrame(recRafRef.current);
      recRafRef.current = null;
    }
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    setIsRecording(false);
  }, []);

  const handleStartRecording = () => {
    if (isRecording) {
      stopCallRecording(false);
      return;
    }
    if (!window.MediaRecorder) {
      showNotice('Browser ini belum mendukung rekaman video.');
      return;
    }

    const canvas = document.createElement('canvas');
    // 720p vertical for Free, HD for Premium
    canvas.width = isPremium ? 1080 : 720;
    canvas.height = isPremium ? 1920 : 1280;
    recCanvasRef.current = canvas;
    recStartRef.current = performance.now();
    recChunksRef.current = [];
    recCancelledRef.current = false;

    const loop = () => {
      drawCompositeFrame();
      recRafRef.current = requestAnimationFrame(loop);
    };
    drawCompositeFrame();
    recRafRef.current = requestAnimationFrame(loop);

    const canvasStream = canvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Mix live mic audio if available
    if (audioStreamRef.current) {
      audioStreamRef.current.getAudioTracks().forEach((tr) => {
        if (tr.readyState === 'live') {
          try {
            tracks.push(tr.clone());
          } catch {
            tracks.push(tr);
          }
        }
      });
    }

    const mixedStream = new MediaStream(tracks);
    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4',
    ];
    const pickedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';

    try {
      const recorder = pickedMime
        ? new MediaRecorder(mixedStream, { mimeType: pickedMime })
        : new MediaRecorder(mixedStream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (recRafRef.current) {
          cancelAnimationFrame(recRafRef.current);
          recRafRef.current = null;
        }
        tracks.forEach((tr) => {
          try {
            tr.stop();
          } catch {
            // ignore
          }
        });
        if (recCancelledRef.current || recChunksRef.current.length === 0) {
          recChunksRef.current = [];
          return;
        }
        const finalMime = pickedMime || 'video/webm';
        const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(recChunksRef.current, { type: finalMime });
        const url = URL.createObjectURL(blob);
        const dur = Math.max(1, Math.round((performance.now() - recStartRef.current) / 1000));
        setRecordedResult({
          url,
          blob,
          durationSec: dur,
          sizeLabel: formatBytes(blob.size),
          ext,
        });
      };

      recorder.start(250);
      setRecSeconds(0);
      setIsRecording(true);
      showNotice(`Panggilan ini sedang direkam (diketahui oleh ${contact.name})`, 4000);
    } catch {
      if (recRafRef.current) cancelAnimationFrame(recRafRef.current);
      showNotice('Gagal memulai rekaman pada perangkat ini.');
    }
  };

  const handleToggleVideo = () => {
    if (videoOn) {
      stopVideoTracks();
      setVideoOn(false);
      setCameraStatus('idle');
    } else {
      setVideoOn(true);
      void startCamera(facingMode, false);
    }
  };

  const handleFlipCamera = () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    setCameraBadge(nextFacing === 'user' ? 'Kamera Depan' : 'Kamera Belakang');
    window.setTimeout(() => setCameraBadge(''), 1500);
    if (videoOn) {
      void startCamera(nextFacing, false);
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (!audioStreamRef.current && !next) {
      void startAudioOnly();
    } else {
      audioStreamRef.current?.getAudioTracks().forEach((tr) => {
        tr.enabled = !next;
      });
    }
  };

  const handleRetryCamera = () => {
    setVideoOn(true);
    void startCamera(facingMode, !audioStreamRef.current);
  };

  const handleHangUp = () => {
    if (endingRef.current) return;
    endingRef.current = true;
    setEnding(true);
    const payload: CallEndPayload = {
      contact,
      mode,
      durationSec: connected ? seconds : 0,
      connected,
    };

    if (isRecording && recorderRef.current && recorderRef.current.state !== 'inactive') {
      // Stop recording cleanly and keep preview modal visible before returning to chat
      setPendingEndAfterPreview(payload);
      stopCallRecording(false);
      stopAllMedia();
      return;
    }

    stopAllMedia();
    window.setTimeout(() => {
      setSeconds(0);
      onEndCall(payload);
    }, 280);
  };

  const finishRecordingPreview = () => {
    setRecordedResult(null);
    setIsPlayingPreview(false);
    if (pendingEndAfterPreview) {
      const endPayload = pendingEndAfterPreview;
      setPendingEndAfterPreview(null);
      onEndCall(endPayload);
    }
  };

  const handleDownloadRecorded = () => {
    if (!recordedResult) return;
    const a = document.createElement('a');
    a.href = recordedResult.url;
    a.download = `Rekaman-Call-${contact.name.replace(/\s+/g, '-')}.${recordedResult.ext}`;
    a.click();
    showNotice('Video rekaman berhasil disimpan ke perangkat.');
  };

  const handleSendRecordedToChat = () => {
    if (!recordedResult) return;
    onSendRecordedVideo(contact, recordedResult.url, recordedResult.durationSec, recordedResult.sizeLabel);
    setRecordedResult(null);
    setIsPlayingPreview(false);
    if (pendingEndAfterPreview) {
      const endPayload = pendingEndAfterPreview;
      setPendingEndAfterPreview(null);
      onEndCall(endPayload);
    }
  };

  const handlePipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: pipOffset.x,
      origY: pipOffset.y,
    };
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      st.moved = true;
    }
    const maxUp = -Math.max(180, window.innerHeight - 360);
    const maxLeft = -Math.max(140, window.innerWidth - 150);
    setPipOffset({
      x: Math.max(maxLeft, Math.min(8, st.origX + dx)),
      y: Math.max(maxUp, Math.min(16, st.origY + dy)),
    });
  };

  const handlePipPointerUp = () => {
    const st = dragStateRef.current;
    dragStateRef.current.active = false;
    if (!st.moved) {
      setPipSwapped((prev) => !prev);
    }
  };

  const availableToAdd = contacts.filter(
    (c) =>
      !c.isGroup &&
      !c.isBlocked &&
      c.id !== contact.id &&
      !groupParticipants.some((p) => p.id === c.id)
  );

  // Reusable self-view renderer: live mirrored camera face first, avatar fallback ONLY when denied/off
  const renderSelfView = (compact: boolean) => {
    if (!videoOn) {
      return (
        <div className="w-full h-full bg-slate-950 flex flex-col items-center justify-center gap-1.5 text-slate-300 p-2 text-center">
          <div
            className={`${
              compact ? 'h-10 w-10' : 'h-20 w-20'
            } rounded-full bg-slate-800 flex items-center justify-center`}
          >
            <User className={compact ? 'h-5 w-5 text-slate-400' : 'h-10 w-10 text-slate-400'} />
          </div>
          <span className={compact ? 'text-[10px] font-semibold' : 'text-sm font-semibold'}>
            Kamera mati
          </span>
        </div>
      );
    }

    if (cameraStatus === 'active') {
      return (
        <video
          ref={attachStreamToVideoEl}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover bg-black pointer-events-none ${
            facingMode === 'user' ? 'scale-x-[-1]' : ''
          }`}
        />
      );
    }

    return (
      <div className="w-full h-full bg-gradient-to-br from-teal-900 via-slate-900 to-emerald-950 flex flex-col items-center justify-center relative overflow-hidden">
        {myAvatarUrl ? (
          <img
            src={myAvatarUrl}
            alt={myName}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-85"
          />
        ) : (
          <div className="relative flex items-center justify-center">
            <Avatar name={myName} size={compact ? 'md' : 'xl'} ring />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25 pointer-events-none" />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleRetryCamera();
          }}
          title="Aktifkan kamera"
          aria-label="Aktifkan kamera saya"
          className={`relative z-10 ${
            compact ? 'h-7 w-7 mb-4' : 'h-12 w-12'
          } rounded-full bg-black/65 hover:bg-emerald-600/90 border border-white/30 text-white flex items-center justify-center shadow-lg cursor-pointer transition-colors`}
        >
          <Camera className={compact ? 'h-3.5 w-3.5' : 'h-5.5 w-5.5'} />
        </button>
      </div>
    );
  };

  // Minimized floating call bar
  if (minimized && !recordedResult) {
    return (
      <div className="fixed top-3 right-3 z-[9999] w-60 rounded-2xl bg-slate-900/95 backdrop-blur-md text-white border border-teal-500/50 shadow-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => onMinimizeChange(false)}
          className="w-full p-3 flex items-center gap-2.5 text-left hover:bg-white/5 cursor-pointer"
        >
          <div className="relative shrink-0">
            <Avatar name={contact.name} src={contact.avatarUrl} size="sm" ring={connected} />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-900 absolute -bottom-0.5 -right-0.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold truncate">{contact.name}</p>
            <p className="text-[11px] text-teal-300 font-mono tabular-nums">
              {connected ? `Terhubung · ${formatDuration(seconds)}` : 'Memanggil...'}
            </p>
          </div>
          <Maximize2 className="h-4 w-4 text-slate-300 shrink-0" />
        </button>
        <div className="px-3 pb-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleToggleMute}
            className={`flex-1 h-9 rounded-xl flex items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
              muted ? 'bg-white text-rose-600' : 'bg-white/15 hover:bg-white/25'
            }`}
          >
            {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            {muted ? 'Bisukan' : 'Mic'}
          </button>
          <button
            type="button"
            onClick={handleHangUp}
            className="flex-1 h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center gap-1 text-[11px] font-bold cursor-pointer"
          >
            <PhoneOff className="h-4 w-4" />
            Tutup
          </button>
        </div>
      </div>
    );
  }

  const isVideoStage = mode === 'video';
  const statusLabel = ending
    ? 'Mengakhiri panggilan...'
    : connected
      ? `Terhubung • ${formatDuration(seconds)}`
      : `Memanggil ${contact.name}...`;

  return (
    <div className="fixed inset-0 z-[9999] h-[100dvh] w-screen bg-slate-950 text-white overflow-hidden select-none flex flex-col">
      {/* Full-Screen Stage Layer — Caller (Sarah) fills 100% */}
      {isVideoStage ? (
        <div className="absolute inset-0 bg-slate-900 overflow-hidden">
          {!pipSwapped ? (
            contact.avatarUrl ? (
              <img
                src={contact.avatarUrl}
                alt={contact.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top animate-call-alive"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-teal-900 via-slate-800 to-slate-950">
                <div className="animate-call-alive">
                  <Avatar name={contact.name} size="xl" ring />
                </div>
              </div>
            )
          ) : (
            renderSelfView(false)
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-transparent to-black/85 pointer-events-none" />
        </div>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-b from-teal-950 via-slate-950 to-slate-950 flex flex-col items-center justify-center pb-28">
          <div className="relative">
            {!connected && (
              <span className="absolute -inset-4 rounded-full border-2 border-teal-400/50 animate-ping" />
            )}
            <Avatar name={contact.name} src={contact.avatarUrl} size="xl" ring />
          </div>
          <h2 className="text-2xl font-bold mt-5 drop-shadow">{contact.name}</h2>
          <p className="text-sm text-teal-300 font-medium mt-1 font-mono tabular-nums drop-shadow">
            {statusLabel}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {contact.primaryLanguageNameId} · {contact.city}
          </p>
        </div>
      )}

      {/* Top Overlay Header Bar */}
      <header className="relative z-20 px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
        <div className="flex flex-col items-start gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onMinimizeChange(true)}
            aria-label="Kecilkan layar panggilan"
            className="h-11 w-11 rounded-full bg-black/45 backdrop-blur-md hover:bg-black/65 border border-white/15 flex items-center justify-center cursor-pointer"
          >
            <ChevronDown className="h-5.5 w-5.5 text-white" />
          </button>

          {/* [● REC] Button directly below Minimize button */}
          <button
            type="button"
            onClick={handleStartRecording}
            aria-label={isRecording ? 'Berhenti merekam panggilan' : 'Rekam video panggilan'}
            className={`min-h-[34px] px-3 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 shadow-lg cursor-pointer transition-all ${
              isRecording
                ? 'bg-rose-600 text-white animate-pulse ring-2 ring-rose-300/70'
                : 'bg-white text-slate-900 hover:bg-slate-100'
            }`}
          >
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                isRecording ? 'bg-white' : 'bg-rose-600'
              }`}
            />
            {isRecording ? `REC ${formatDuration(recSeconds)}` : 'REC'}
          </button>
        </div>

        <div className="flex-1 min-w-0 text-center pt-0.5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
          <p className="text-[11px] font-semibold text-teal-200 inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5" />
            {mode === 'video' ? 'Panggilan Video' : 'Panggilan Suara'} Terenkripsi
          </p>
          <h2 className="text-xl sm:text-2xl font-bold truncate leading-tight text-white">
            {contact.name}
            {groupParticipants.length > 0 ? ` +${groupParticipants.length}` : ''}
          </h2>
          <p className="text-xs sm:text-sm font-semibold text-white/95 font-mono tabular-nums mt-0.5">
            {statusLabel}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAddMember(true)}
            aria-label="Tambah orang ke panggilan grup"
            className="h-11 w-11 rounded-full bg-black/45 backdrop-blur-md hover:bg-black/65 border border-white/15 flex items-center justify-center cursor-pointer"
          >
            <UserPlus className="h-5 w-5 text-white" />
          </button>
          <button
            type="button"
            onClick={() => {
              onMinimizeChange(true);
              onOpenChat(contact.id);
            }}
            aria-label="Kirim pesan tanpa menutup panggilan"
            className="h-11 w-11 rounded-full bg-black/45 backdrop-blur-md hover:bg-black/65 border border-white/15 flex items-center justify-center cursor-pointer"
          >
            <MessageSquare className="h-5 w-5 text-white" />
          </button>
        </div>
      </header>

      {/* Recording Privacy Notice + Simulate Decline + Status Pills */}
      <div className="relative z-20 flex flex-col items-center gap-1.5 px-4 shrink-0">
        {isRecording && (
          <div className="px-3 py-1.5 rounded-xl bg-rose-600/90 backdrop-blur text-[11px] font-bold text-white flex items-center gap-2 shadow-lg">
            <span>Merekam panggilan · {contact.name} diberitahu</span>
            <button
              type="button"
              onClick={() => {
                stopCallRecording(true);
                showNotice(`${contact.name} menolak rekaman. Rekaman dibatalkan.`);
              }}
              className="px-2 py-0.5 rounded-md bg-black/35 hover:bg-black/50 text-[10px] font-semibold cursor-pointer"
            >
              Simulasi Tolak
            </button>
          </div>
        )}
        {callNotice && (
          <span className="px-3 py-1 rounded-full bg-black/75 backdrop-blur text-[11px] font-semibold text-amber-200 inline-flex items-center gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5" /> {callNotice}
          </span>
        )}
        {cameraBadge && (
          <span className="px-3 py-1 rounded-full bg-black/65 backdrop-blur text-[11px] font-semibold text-white">
            {cameraBadge}
          </span>
        )}
        {muted && (
          <span className="px-3 py-1 rounded-full bg-rose-600/90 text-[11px] font-bold text-white inline-flex items-center gap-1">
            <MicOff className="h-3 w-3" /> Mikrofon dibisukan
          </span>
        )}
      </div>

      {/* Draggable & Swappable Self-View PiP Thumbnail (labeled "Saya", green border) */}
      {isVideoStage && (
        <div
          role="button"
          tabIndex={0}
          onPointerDown={handlePipPointerDown}
          onPointerMove={handlePipPointerMove}
          onPointerUp={handlePipPointerUp}
          onPointerCancel={handlePipPointerUp}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') setPipSwapped((prev) => !prev);
          }}
          style={{
            transform: `translate3d(${pipOffset.x}px, ${pipOffset.y}px, 0)`,
            touchAction: 'none',
          }}
          aria-label="Geser atau ketuk untuk menukar layar video"
          className="fixed right-3 sm:right-5 bottom-[214px] sm:bottom-[202px] z-30 w-[28vw] min-w-[96px] max-w-[128px] aspect-[3/4] rounded-2xl overflow-hidden bg-slate-900 border-2 border-emerald-400 shadow-2xl cursor-grab active:cursor-grabbing"
        >
          {!pipSwapped ? (
            renderSelfView(true)
          ) : contact.avatarUrl ? (
            <img
              src={contact.avatarUrl}
              alt={contact.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top pointer-events-none"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-slate-800">
              <Avatar name={contact.name} size="md" />
            </div>
          )}
          <span className="absolute bottom-1 left-1 right-1 text-[10px] font-bold text-center text-white bg-black/65 rounded px-1 py-0.5 truncate pointer-events-none">
            {pipSwapped ? contact.name : 'Saya'}
          </span>
        </div>
      )}

      <div className="flex-1 min-h-0" />

      {/* Live Auto-Translate Subtitle Box + CC ON/OFF + Suara Translate Toggle */}
      <div className="relative z-20 px-4 pb-3 flex flex-col items-center gap-2 shrink-0">
        {connected && showSubtitles && (
          <div className="w-full max-w-md rounded-2xl bg-black/70 backdrop-blur-md border border-white/15 px-4 py-2.5 text-center shadow-lg">
            {liveOriginal ? (
              <>
                <p className="text-[11px] text-slate-300 leading-snug line-clamp-1">
                  {liveOriginal}
                </p>
                <p className="text-sm sm:text-base font-bold text-white leading-snug mt-0.5 line-clamp-1">
                  {liveTranslated || '...'}
                </p>
              </>
            ) : (
              <>
                {isForeignLang && (
                  <p className="text-[11px] text-slate-300 leading-snug line-clamp-1">
                    {activeSubtitle.original}
                  </p>
                )}
                <p className="text-sm sm:text-base font-bold text-white leading-snug mt-0.5 line-clamp-1">
                  {activeSubtitle.translated}
                </p>
              </>
            )}
          </div>
        )}

        <div className="flex items-center gap-2 flex-wrap justify-center">
          <button
            type="button"
            onClick={() => setShowSubtitles((v) => !v)}
            className={`min-h-[30px] px-3 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
              showSubtitles
                ? 'bg-teal-500/90 border-teal-300 text-slate-950'
                : 'bg-black/55 border-white/25 text-white/85'
            }`}
          >
            <Subtitles className="h-3.5 w-3.5" />
            CC {showSubtitles ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !speakSubtitles;
              setSpeakSubtitles(next);
              if (!next) stopSpeaking();
            }}
            className={`min-h-[30px] px-3 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
              speakSubtitles
                ? 'bg-violet-500/90 border-violet-300 text-white'
                : 'bg-black/55 border-white/25 text-white/85'
            }`}
          >
            {speakSubtitles ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            Suara Translate {speakSubtitles ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Floating Bottom Control Bar with 5 Big Round Buttons */}
      <div className="relative z-30 px-3 sm:px-6 pb-5 pt-2 pb-safe shrink-0">
        <div className="max-w-md mx-auto rounded-3xl bg-slate-900/90 backdrop-blur-lg border border-white/15 px-3 py-3 shadow-2xl flex items-center justify-around gap-1.5">
          <button
            type="button"
            onClick={() => setSpeaker((s) => !s)}
            className="flex flex-col items-center gap-1 cursor-pointer"
          >
            <span
              className={`h-12 w-12 sm:h-13 sm:w-13 rounded-full flex items-center justify-center transition-colors ${
                speaker ? 'bg-teal-500 text-slate-950' : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {speaker ? <Volume2 className="h-5.5 w-5.5" /> : <VolumeX className="h-5.5 w-5.5" />}
            </span>
            <span className="text-[10px] font-semibold text-white/85">Speaker</span>
          </button>

          <button
            type="button"
            onClick={handleToggleVideo}
            className="flex flex-col items-center gap-1 cursor-pointer"
          >
            <span
              className={`h-12 w-12 sm:h-13 sm:w-13 rounded-full flex items-center justify-center transition-colors ${
                !videoOn ? 'bg-white text-rose-600' : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {videoOn ? <Video className="h-5.5 w-5.5" /> : <VideoOff className="h-5.5 w-5.5" />}
            </span>
            <span className="text-[10px] font-semibold text-white/85">Video</span>
          </button>

          <button
            type="button"
            onClick={handleHangUp}
            aria-label="Tutup panggilan"
            className="flex flex-col items-center gap-1 cursor-pointer -mt-2"
          >
            <span className="h-[66px] w-[66px] sm:h-[70px] sm:w-[70px] rounded-full bg-rose-600 hover:bg-rose-500 active:scale-95 text-white flex items-center justify-center shadow-xl shadow-rose-900/60 ring-4 ring-rose-500/30 transition-all">
              <PhoneOff className="h-8 w-8" />
            </span>
            <span className="text-[11px] font-bold text-rose-300">
              {connected ? 'Tutup' : 'Batalkan'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            className="flex flex-col items-center gap-1 cursor-pointer"
          >
            <span
              className={`h-12 w-12 sm:h-13 sm:w-13 rounded-full flex items-center justify-center transition-colors ${
                muted ? 'bg-white text-rose-600' : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {muted ? <MicOff className="h-5.5 w-5.5" /> : <Mic className="h-5.5 w-5.5" />}
            </span>
            <span className="text-[10px] font-semibold text-white/85">Mute</span>
          </button>

          <button
            type="button"
            onClick={handleFlipCamera}
            className="flex flex-col items-center gap-1 cursor-pointer"
          >
            <span className="h-12 w-12 sm:h-13 sm:w-13 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors">
              <RefreshCw className="h-5.5 w-5.5" />
            </span>
            <span className="text-[10px] font-semibold text-white/85">Balik</span>
          </button>
        </div>
      </div>

      {/* Add Participant Sheet for Group Call */}
      {showAddMember && (
        <div className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl bg-slate-900 text-white border border-white/15 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Tambah ke Panggilan Grup</h3>
              <button
                type="button"
                onClick={() => setShowAddMember(false)}
                className="h-8 w-8 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto scrollbar-thin">
              {availableToAdd.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">
                  Semua teman sudah bergabung di panggilan ini.
                </p>
              ) : (
                availableToAdd.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setGroupParticipants((prev) => [...prev, c]);
                      setShowAddMember(false);
                    }}
                    className="w-full p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={c.name} src={c.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{c.name}</p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {c.city} · {c.primaryLanguageNameId}
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-teal-500 text-slate-950 text-[11px] font-bold shrink-0">
                      Undang
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Recorded Call Preview & Local Save Modal */}
      {recordedResult && (
        <div className="fixed inset-0 z-[10001] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-slate-900 border border-white/15 text-white p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Hasil Rekaman Panggilan</h3>
                <p className="text-[11px] text-slate-400">
                  Durasi {formatDuration(recordedResult.durationSec)} · {recordedResult.sizeLabel} · Disimpan lokal
                  {!isPremium && ' · Watermark TemanSekitar'}
                </p>
              </div>
              <button
                type="button"
                onClick={finishRecordingPreview}
                className="h-8 w-8 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="rounded-2xl overflow-hidden bg-black aspect-[9/14] max-h-72 mx-auto border border-white/10">
              <video
                ref={previewVideoRef}
                src={recordedResult.url}
                controls
                playsInline
                onPlay={() => setIsPlayingPreview(true)}
                onPause={() => setIsPlayingPreview(false)}
                onEnded={() => setIsPlayingPreview(false)}
                className="w-full h-full object-contain"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const v = previewVideoRef.current;
                  if (!v) return;
                  if (v.paused) {
                    void v.play();
                  } else {
                    v.pause();
                  }
                }}
                className="h-10 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isPlayingPreview ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" /> Jeda
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" /> Putar
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadRecorded}
                className="h-10 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Simpan ke HP
              </button>

              <button
                type="button"
                onClick={handleSendRecordedToChat}
                className="h-10 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" /> Kirim ke Chat
              </button>

              <button
                type="button"
                onClick={finishRecordingPreview}
                className="h-10 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 text-rose-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
