import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Globe,
  Loader2,
  Mic,
  Pause,
  Play,
  Volume2,
} from 'lucide-react';
import type { ChatMessage } from '../types/app';
import { speakFreeText, stopSpeaking } from '../utils/freeTranslate';
import { formatTimeShort } from '../utils/security';
import { Avatar } from './Avatar';

const FLAT_WAVEFORM = Array(28).fill(22);

function formatDurationMMSS(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

const SPEED_OPTIONS = [1, 1.5, 2] as const;

interface VoiceNoteBubbleProps {
  msg: ChatMessage;
  isMe: boolean;
  avatarName: string;
  avatarSrc: string;
  autoTranslate: boolean;
  isTranslating: boolean;
  isPremium: boolean;
  targetLangCode: string;
  activePlayerId: string | null;
  onSetActivePlayerId: (id: string | null) => void;
}

export function VoiceNoteBubble({
  msg,
  isMe,
  avatarName,
  avatarSrc,
  autoTranslate,
  isTranslating,
  isPremium,
  targetLangCode,
  activePlayerId,
  onSetActivePlayerId,
}: VoiceNoteBubbleProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(0);
  const [progress, setProgress] = useState(0); // 0..1
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [audioDurationSec, setAudioDurationSec] = useState<number>(
    Math.max(0, msg.voiceDurationSec || 0)
  );
  const [audioError, setAudioError] = useState<string | null>(null);
  const [isSpeakingTrans, setIsSpeakingTrans] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const waveRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const speed = SPEED_OPTIONS[speedIdx];
  const bars =
    msg.voiceWaveform && msg.voiceWaveform.length >= 12
      ? msg.voiceWaveform.slice(0, 28)
      : FLAT_WAVEFORM;

  const hasRealAudio = Boolean(msg.mediaUrl);

  const stopRaf = () => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  // Smooth real-time progress sync strictly from actual audio.currentTime / audio.duration
  const startRafSync = () => {
    stopRaf();
    const tick = () => {
      const audio = audioRef.current;
      if (!audio || audio.paused || audio.ended) {
        stopRaf();
        return;
      }
      const dur =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : audioDurationSec;
      if (dur > 0) {
        setAudioDurationSec(dur);
        setCurrentTimeSec(audio.currentTime);
        setProgress(Math.min(1, audio.currentTime / dur));
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  };

  const ensureAudioInstance = (): HTMLAudioElement | null => {
    if (!msg.mediaUrl) return null;
    if (audioRef.current && audioRef.current.src === msg.mediaUrl) {
      return audioRef.current;
    }
    const audio = new Audio(msg.mediaUrl);
    audio.preload = 'metadata';
    audio.playbackRate = speed;

    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setAudioDurationSec(audio.duration);
      }
    };
    audio.ontimeupdate = () => {
      const dur =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : audioDurationSec;
      if (dur > 0) {
        setCurrentTimeSec(audio.currentTime);
        setProgress(Math.min(1, audio.currentTime / dur));
      }
    };
    audio.onpause = () => {
      stopRaf();
      if (!audio.ended) {
        setIsPlaying(false);
      }
    };
    audio.onended = () => {
      stopRaf();
      setIsPlaying(false);
      setProgress(0);
      setCurrentTimeSec(0);
      onSetActivePlayerId(null);
    };
    audio.onerror = () => {
      stopRaf();
      setIsPlaying(false);
      setAudioError('Audio lokal tidak tersedia.');
      onSetActivePlayerId(null);
    };

    audioRef.current = audio;
    return audio;
  };

  // Enforce single active voice note globally: pause this one when another starts
  useEffect(() => {
    if (activePlayerId !== msg.id && isPlaying) {
      stopRaf();
      audioRef.current?.pause();
      setIsPlaying(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlayerId]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    return () => {
      stopRaf();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleTogglePlay = () => {
    if (!hasRealAudio) {
      setAudioError('File audio tidak ditemukan di sesi ini.');
      return;
    }
    setAudioError(null);

    const audio = ensureAudioInstance();
    if (!audio) {
      setAudioError('Audio tidak dapat dimuat.');
      return;
    }

    if (isPlaying && !audio.paused) {
      audio.pause(); // Keeps exact audio.currentTime for resume!
      stopRaf();
      setIsPlaying(false);
      onSetActivePlayerId(null);
      return;
    }

    stopSpeaking();
    setIsSpeakingTrans(false);
    onSetActivePlayerId(msg.id);

    audio.playbackRate = speed;
    // Resume from paused position; only reset if finished
    if (audio.ended || progress >= 0.999) {
      audio.currentTime = 0;
      setCurrentTimeSec(0);
      setProgress(0);
    }

    void audio
      .play()
      .then(() => {
        setIsPlaying(true);
        startRafSync();
      })
      .catch(() => {
        setIsPlaying(false);
        setAudioError('Browser gagal memutar file audio.');
        onSetActivePlayerId(null);
      });
  };

  const handleCycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % SPEED_OPTIONS.length;
    setSpeedIdx(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEED_OPTIONS[nextIdx];
    }
  };

  const seekToClientX = (clientX: number) => {
    if (!waveRef.current || !hasRealAudio) return;
    const audio = ensureAudioInstance();
    const total =
      audio && Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : audioDurationSec;
    if (!total || total <= 0) return;

    const rect = waveRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const nextTime = ratio * total;
    setProgress(ratio);
    setCurrentTimeSec(nextTime);
    if (audio) {
      try {
        audio.currentTime = nextTime;
      } catch {
        // ignore seek before metadata load
      }
    }
  };

  const handleWavePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!hasRealAudio) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekToClientX(e.clientX);
  };

  const handleWavePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    seekToClientX(e.clientX);
  };

  const handleWavePointerUp = () => {
    draggingRef.current = false;
  };

  const handleSpeakTranslation = () => {
    if (!msg.translatedText) return;
    if (isSpeakingTrans) {
      stopSpeaking();
      setIsSpeakingTrans(false);
      return;
    }
    audioRef.current?.pause();
    stopRaf();
    setIsPlaying(false);
    setIsSpeakingTrans(true);
    const ok = speakFreeText(
      msg.translatedText,
      msg.translatedLangCode || targetLangCode,
      {
        rate: 0.98,
        onEnd: () => setIsSpeakingTrans(false),
      }
    );
    if (!ok) setIsSpeakingTrans(false);
  };

  const renderStatusCheck = () => {
    if (!isMe) return null;
    if (msg.status === 'sent') {
      return <Check className="h-3.5 w-3.5 text-teal-100/80" />;
    }
    if (msg.status === 'delivered') {
      return <CheckCheck className="h-3.5 w-3.5 text-teal-100/80" />;
    }
    return <CheckCheck className="h-3.5 w-3.5 text-sky-300" />;
  };

  // Timer counts down remaining audio duration while playing
  const remainingSec = Math.max(0, audioDurationSec - currentTimeSec);
  const displayTime =
    isPlaying || currentTimeSec > 0.05
      ? formatDurationMMSS(Math.ceil(remainingSec))
      : formatDurationMMSS(audioDurationSec);

  const transcriptMissing =
    msg.voiceTranscriptMissing ||
    !msg.originalText?.trim() ||
    msg.originalText === 'Transkrip tidak tertangkap, suara tetap terkirim';

  return (
    <div className="min-w-[235px] sm:min-w-[270px] max-w-full space-y-2">
      {/* Real Audio Voice Note Player Row */}
      <div className="flex items-center gap-2.5">
        {/* Profile Avatar with Mic Badge */}
        <div className="relative shrink-0">
          <Avatar name={avatarName} src={avatarSrc} size="sm" />
          <span
            className={`absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full flex items-center justify-center ring-2 ${
              isMe
                ? 'bg-emerald-300 text-teal-950 ring-teal-600'
                : 'bg-teal-600 text-white ring-white dark:ring-slate-800'
            }`}
          >
            <Mic className="h-2.5 w-2.5" />
          </span>
        </div>

        {/* Big Play / Pause Button (real new Audio(audioUrl) ONLY) */}
        <button
          type="button"
          onClick={handleTogglePlay}
          disabled={!hasRealAudio}
          aria-label={isPlaying ? 'Jeda voice note' : 'Putar voice note'}
          className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 ${
            !hasRealAudio
              ? 'opacity-45 cursor-not-allowed bg-white/15 text-white'
              : isMe
                ? 'cursor-pointer bg-white/25 hover:bg-white/35 text-white'
                : 'cursor-pointer bg-teal-600 hover:bg-teal-700 text-white shadow-sm'
          }`}
        >
          {isPlaying ? (
            <Pause className="h-4.5 w-4.5 fill-current" />
          ) : (
            <Play className="h-4.5 w-4.5 fill-current ml-0.5" />
          )}
        </button>

        {/* Scrubbable Real-Time Waveform + Countdown Meta */}
        <div className="flex-1 min-w-[110px]">
          <div
            ref={waveRef}
            onPointerDown={handleWavePointerDown}
            onPointerMove={handleWavePointerMove}
            onPointerUp={handleWavePointerUp}
            onPointerCancel={handleWavePointerUp}
            role="slider"
            aria-label="Geser posisi suara"
            aria-valuemin={0}
            aria-valuemax={Math.max(1, Math.round(audioDurationSec))}
            aria-valuenow={Math.round(currentTimeSec)}
            tabIndex={0}
            className="h-7 flex items-center gap-[2px] cursor-pointer touch-none select-none relative"
          >
            {bars.map((h, i) => {
              const barRatio = (i + 1) / bars.length;
              const filled = barRatio <= progress + 0.005;
              return (
                <span
                  key={i}
                  style={{ height: `${Math.max(14, Math.min(100, h))}%` }}
                  className={`flex-1 max-w-[4px] min-w-[2px] rounded-full transition-colors duration-75 ${
                    filled
                      ? isMe
                        ? 'bg-white'
                        : 'bg-teal-600 dark:bg-teal-400'
                      : isMe
                        ? 'bg-white/35'
                        : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                />
              );
            })}
            <span
              style={{ left: `${Math.min(98, Math.max(0, progress * 100))}%` }}
              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3 w-3 rounded-full shadow ${
                isMe ? 'bg-amber-200' : 'bg-sky-500'
              }`}
            />
          </div>

          <div
            className={`flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums mt-0.5 ${
              isMe ? 'text-teal-100/90' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <span>
              {displayTime}
              {msg.mediaSize ? ` · ${msg.mediaSize}` : ''}
              {!isPremium && hasRealAudio ? ' · 30hr' : ''}
            </span>
            <span className="inline-flex items-center gap-1">
              <span>{formatTimeShort(msg.createdAt)}</span>
              {renderStatusCheck()}
            </span>
          </div>
        </div>

        {/* Speed Button [1x / 1.5x / 2x] tied directly to audio.playbackRate */}
        <button
          type="button"
          onClick={handleCycleSpeed}
          title="Ubah kecepatan putar"
          className={`min-w-[34px] h-6 px-1.5 rounded-full text-[10px] font-bold font-mono tabular-nums cursor-pointer shrink-0 transition-colors ${
            speed > 1
              ? isMe
                ? 'bg-amber-300 text-slate-950'
                : 'bg-teal-600 text-white'
              : isMe
                ? 'bg-white/20 hover:bg-white/30 text-white'
                : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          {speed}x
        </button>
      </div>

      {audioError && (
        <p className={`text-[11px] font-medium ${isMe ? 'text-amber-200' : 'text-rose-500'}`}>
          {audioError}
        </p>
      )}

      {/* Real Transcript + Auto Translate below Waveform */}
      <div
        className={`pt-1.5 border-t space-y-1 ${
          isMe
            ? 'border-white/15'
            : 'border-slate-200/80 dark:border-slate-700/80'
        }`}
      >
        <p
          className={`text-xs leading-snug ${
            transcriptMissing
              ? isMe
                ? 'italic text-teal-100/80'
                : 'italic text-slate-400'
              : isMe
                ? 'text-white font-medium'
                : 'text-slate-800 dark:text-slate-100 font-medium'
          }`}
        >
          {transcriptMissing
            ? 'Transkrip tidak tertangkap, suara tetap terkirim'
            : msg.originalText}
        </p>

        {!transcriptMissing &&
          autoTranslate &&
          (isTranslating && !msg.translatedText ? (
            <p
              className={`text-[11px] inline-flex items-center gap-1 ${
                isMe ? 'text-teal-100/80' : 'text-slate-400'
              }`}
            >
              <Loader2 className="h-3 w-3 animate-spin" />
              Menerjemahkan...
            </p>
          ) : msg.translatedText ? (
            <div className="flex items-start justify-between gap-2">
              <p
                className={`text-[11px] leading-snug flex items-start gap-1 ${
                  isMe
                    ? 'text-teal-100'
                    : 'text-violet-700 dark:text-violet-300 font-medium'
                }`}
              >
                <Globe className="h-3 w-3 shrink-0 mt-0.5 opacity-85" />
                <span>{msg.translatedText}</span>
              </p>
              <button
                type="button"
                onClick={handleSpeakTranslation}
                title="Bacakan hasil translate"
                aria-label="Bacakan hasil translate"
                className={`p-1 rounded-full shrink-0 cursor-pointer transition-colors ${
                  isSpeakingTrans
                    ? 'bg-amber-300 text-slate-950'
                    : isMe
                      ? 'text-teal-100 hover:bg-white/15'
                      : 'text-violet-600 dark:text-violet-400 hover:bg-violet-100 dark:hover:bg-violet-950/60'
                }`}
              >
                <Volume2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null)}
      </div>
    </div>
  );
}
