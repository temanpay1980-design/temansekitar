import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  ExternalLink,
  EyeOff,
  Globe,
  Heart,
  Image as ImageIcon,
  Lock,
  MessageCircle,
  MessageSquare,
  Plus,
  Send,
  Share2,
  ShieldAlert,
  ShoppingBag,
  Type,
  Upload,
  Users,
  Video,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { IMG_STATUS_JKT } from '../data/catalog';
import { lookupOfflineTranslation } from '../data/offlineTranslateCache';
import type { SponsoredAd, StatusItem, UserProfile } from '../types/app';
import { moderateMedia, moderateText } from '../utils/api';
import { buildVideoCompressLabel, compressImageTo1080 } from '../utils/mediaCompress';
import { formatTimeShort } from '../utils/security';
import { Avatar } from './Avatar';
import { StoreModal } from './StoreModal';

type ReelTab = 'foryou' | 'nearby' | 'world';

interface StatusViewProps {
  profile: UserProfile;
  statuses: StatusItem[];
  ads: SponsoredAd[];
  hiddenAdIds: string[];
  isPremium: boolean;
  onAddStatus: (item: StatusItem) => void;
  onUpdateStatus: (statusId: string, patch: Partial<StatusItem>) => void;
  onRemoveStatus: (statusId: string) => void;
  onMarkViewed: (statusId: string) => void;
  onLikeStatus: (statusId: string) => void;
  onAddComment: (statusId: string, text: string) => void;
  onReplyToStatus: (userId: string, replyText: string) => void;
  onHideAd: (adId: string) => void;
  onTrackAdView: (adId: string) => void;
  onTrackAdClick: (adId: string) => void;
  onChatSeller: (ad: SponsoredAd) => void;
  onOpenPremiumModal: (reasonTitle?: string) => void;
  onModerationStrike: (reason: string, category: string) => void;
}

type FeedEntry =
  | { type: 'status'; item: StatusItem; position: number }
  | { type: 'ad'; ad: SponsoredAd; position: number };

const BG_OPTIONS = ['#0D9488', '#7C3AED', '#0F172A', '#BE123C', '#1D4ED8'];
const REEL_FORBIDDEN_REGEX =
  /\b(pornografi|porno|bokep|dewasa\s*18|judi|slot\s*gacor|togel|kekerasan|bunuh|teroris|radikal|penistaan|hina\s*agama|makar|narkoba)\b/i;

function getRemainingDays(expiresAt: string): number {
  const diff = new Date(expiresAt).getTime() - Date.now();
  return Math.max(1, Math.ceil(diff / 86400_000));
}

function formatUploadLabel(iso: string): string {
  const diffMin = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay} hari lalu`;
}

export function StatusView({
  profile,
  statuses,
  ads,
  hiddenAdIds,
  isPremium,
  onAddStatus,
  onUpdateStatus,
  onRemoveStatus,
  onLikeStatus,
  onAddComment,
  onReplyToStatus,
  onHideAd,
  onTrackAdView,
  onTrackAdClick,
  onChatSeller,
  onOpenPremiumModal,
  onModerationStrike,
}: StatusViewProps) {
  const [reelTab, setReelTab] = useState<ReelTab>('foryou');
  const [activeReelIdx, setActiveReelIdx] = useState(0);
  const [selectedStoreAd, setSelectedStoreAd] = useState<SponsoredAd | null>(null);
  const [commentDrawerReelId, setCommentDrawerReelId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [toast, setToast] = useState<{ text: string; tone: 'neutral' | 'success' | 'error' } | null>(null);

  // Upload Reel Composer Modal (Zero-wait optimistic flow)
  const [composerOpen, setComposerOpen] = useState(false);
  const [kind, setKind] = useState<'image' | 'video' | 'text'>('image');
  const [privacy, setPrivacy] = useState<'public' | 'friends' | 'private'>('public');
  const [caption, setCaption] = useState('');
  const [bgColor, setBgColor] = useState(BG_OPTIONS[0]);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaBase64, setMediaBase64] = useState<{ base64: string; mimeType: string } | null>(null);
  const [compressLabel, setCompressLabel] = useState('');
  const [videoDurationSec, setVideoDurationSec] = useState(30);
  const [error, setError] = useState('');
  const imgInputRef = useRef<HTMLInputElement>(null);
  const vidInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const pendingUploadIdsRef = useRef<Set<string>>(new Set());
  const activePreviewUrlRef = useRef<string | null>(null);

  const feedContainerRef = useRef<HTMLDivElement>(null);
  const viewedAdsRef = useRef<Set<string>>(new Set());

  // Only active (non-archived, < 30 days) reels
  const activeReels = useMemo(
    () =>
      statuses.filter(
        (s) => !s.isArchived && new Date(s.expiresAt).getTime() > Date.now()
      ),
    [statuses]
  );

  // Filter by 3 top tabs: Untuk Kamu | Sekitar Saya | Seluruh Dunia
  const filteredReels = useMemo(() => {
    if (reelTab === 'nearby') {
      return activeReels.filter(
        (s) =>
          s.country === 'Indonesia' ||
          (s.distanceKm !== undefined && s.distanceKm <= 200) ||
          s.userId === 'me'
      );
    }
    if (reelTab === 'world') {
      return activeReels.filter((s) => s.country && s.country !== 'Indonesia');
    }
    return activeReels;
  }, [activeReels, reelTab]);

  const visibleAds = useMemo(
    () =>
      ads.filter(
        (a) =>
          a.status === 'aktif' &&
          !hiddenAdIds.includes(a.id) &&
          new Date(a.expiresAt).getTime() > Date.now()
      ),
    [ads, hiddenAdIds]
  );

  // Inject 1 Sponsored Ad after every 4 public Reels (FREE users only)
  const reelFeed: FeedEntry[] = useMemo(() => {
    const entries: FeedEntry[] = [];
    let adIdx = 0;
    let pos = 1;
    filteredReels.forEach((st, idx) => {
      entries.push({ type: 'status', item: st, position: pos++ });
      if (!isPremium && visibleAds.length > 0 && (idx + 1) % 4 === 0) {
        entries.push({
          type: 'ad',
          ad: visibleAds[adIdx % visibleAds.length],
          position: pos++,
        });
        adIdx++;
      }
    });
    return entries;
  }, [filteredReels, visibleAds, isPremium]);

  const myTodayUploadCount = useMemo(() => {
    const startOfDay = new Date().setHours(0, 0, 0, 0);
    return statuses.filter(
      (s) => s.userId === 'me' && new Date(s.createdAt).getTime() >= startOfDay
    ).length;
  }, [statuses]);

  const commentReel = commentDrawerReelId
    ? activeReels.find((r) => r.id === commentDrawerReelId) || null
    : null;

  useEffect(() => {
    setActiveReelIdx(0);
    if (feedContainerRef.current) feedContainerRef.current.scrollTop = 0;
  }, [reelTab]);

  useEffect(() => {
    const entry = reelFeed[activeReelIdx];
    if (!entry || entry.type !== 'ad') return;
    if (!viewedAdsRef.current.has(entry.ad.id)) {
      viewedAdsRef.current.add(entry.ad.id);
      onTrackAdView(entry.ad.id);
    }
  }, [activeReelIdx, reelFeed, onTrackAdView]);

  const showToast = (text: string, tone: 'neutral' | 'success' | 'error' = 'neutral', durationMs = 2000) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ text, tone });
    toastTimerRef.current = window.setTimeout(() => setToast(null), durationMs);
  };

  // Auto-resume queued offline Reel uploads when internet connection returns
  useEffect(() => {
    const resumeQueued = () => {
      statuses
        .filter((s) => s.uploadStatus === 'queued')
        .forEach((s) => {
          onUpdateStatus(s.id, { uploadStatus: 'uploading', uploadProgress: 80 });
          window.setTimeout(() => {
            onUpdateStatus(s.id, { uploadStatus: 'done', uploadProgress: 100 });
          }, 300);
        });
    };
    window.addEventListener('online', resumeQueued);
    return () => window.removeEventListener('online', resumeQueued);
  }, [statuses, onUpdateStatus]);

  const getTranslatedReelCaption = (st: StatusItem): { main: string; orig?: string; langLabel?: string } => {
    const viewerLang = profile.primaryLanguageCode || 'id';
    if (viewerLang === 'id' && st.translatedCaptionId && st.originalLangCode !== 'id') {
      return {
        main: st.translatedCaptionId,
        orig: st.caption,
        langLabel: st.originalLangNameId || 'Bahasa Asing',
      };
    }
    if (st.originalLangCode && st.originalLangCode !== viewerLang) {
      const hit = lookupOfflineTranslation(st.caption, viewerLang, st.originalLangCode);
      if (hit) {
        return {
          main: hit.translatedText,
          orig: st.caption,
          langLabel: hit.detectedLanguageNameId,
        };
      }
    }
    return { main: st.caption };
  };

  const getTranslatedAdCaption = (ad: SponsoredAd): { text: string; isTranslated: boolean } => {
    const viewerLang = profile.primaryLanguageCode || 'id';
    if (ad.captionsByLang?.[viewerLang]) {
      return {
        text: ad.captionsByLang[viewerLang],
        isTranslated: viewerLang !== 'id',
      };
    }
    if (viewerLang !== 'id') {
      const hit = lookupOfflineTranslation(ad.caption, viewerLang, 'id');
      if (hit) return { text: hit.translatedText, isTranslated: true };
    }
    return { text: ad.caption, isTranslated: false };
  };

  const scrollToReel = (index: number) => {
    const clamped = Math.max(0, Math.min(reelFeed.length - 1, index));
    setActiveReelIdx(clamped);
    const el = feedContainerRef.current?.children[clamped] as HTMLElement | undefined;
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleFeedScroll = () => {
    const container = feedContainerRef.current;
    if (!container || container.clientHeight === 0) return;
    const nextIdx = Math.round(container.scrollTop / container.clientHeight);
    if (nextIdx !== activeReelIdx && nextIdx >= 0 && nextIdx < reelFeed.length) {
      setActiveReelIdx(nextIdx);
    }
  };

  const handleOpenComposer = () => {
    if (!isPremium && myTodayUploadCount >= 5) {
      onOpenPremiumModal('Fitur Premium - Upgrade 50rb/Tahun');
      return;
    }
    setError('');
    setComposerOpen(true);
  };

  const handleSelectImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setKind('image');

    // Instant preview using object URL (zero wait) while compression runs in <200ms
    const fastPreview = URL.createObjectURL(file);
    activePreviewUrlRef.current = fastPreview;
    setMediaUrl(fastPreview);
    setMediaBase64(null);
    setCompressLabel('Mengompres otomatis ke maks 1080px...');

    void compressImageTo1080(file, 1080, 0.8)
      .then((res) => {
        if (activePreviewUrlRef.current === fastPreview) {
          setMediaUrl(res.dataUrl);
          setMediaBase64({ base64: res.base64, mimeType: res.mimeType });
          setCompressLabel(res.label);
          URL.revokeObjectURL(fastPreview);
          activePreviewUrlRef.current = null;
        }
      })
      .catch(() => {
        setCompressLabel('Foto siap tayang • Upload super cepat');
      });
  };

  const handleSelectVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setKind('video');
    setMediaBase64(null);

    const url = URL.createObjectURL(file);
    setMediaUrl(url);
    setCompressLabel(buildVideoCompressLabel(file.size, isPremium));

    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = url;
    probe.onloadedmetadata = () => {
      const sec = Math.max(1, Math.round(probe.duration || 30));
      setVideoDurationSec(sec);
      if (!isPremium && sec > 60) {
        setComposerOpen(false);
        onOpenPremiumModal('Fitur Premium - Upgrade 50rb/Tahun');
        return;
      }
      if (isPremium && sec > 600) {
        setError('Durasi video maksimal 10 menit.');
        setMediaUrl('');
        setCompressLabel('');
      }
    };
    probe.onerror = () => {
      setVideoDurationSec(30);
    };
  };

  const runBackgroundModeration = (
    reelId: string,
    textToCheck: string,
    mediaPayload: { base64: string; mimeType: string } | null
  ) => {
    // 1. Instant local check for severe forbidden keywords (runs async right after optimistic render)
    if (textToCheck && REEL_FORBIDDEN_REGEX.test(textToCheck)) {
      window.setTimeout(() => {
        onRemoveStatus(reelId);
        onModerationStrike('Reel mengandung konten terlarang.', 'Moderasi Reel');
        showToast('Reel dihapus otomatis: terdeteksi konten terlarang.', 'error', 3500);
      }, 250);
      return;
    }

    // 2. Non-blocking server moderation in parallel with background upload
    if (textToCheck) {
      void moderateText(textToCheck)
        .then((mod) => {
          if (!mod.allowed) {
            onRemoveStatus(reelId);
            onModerationStrike(mod.reason || 'Konten dilarang.', mod.category);
            showToast(`Reel dihapus otomatis (${mod.category}).`, 'error', 3500);
          }
        })
        .catch(() => {
          // keep reel live if moderation service is unavailable
        });
    }

    if (mediaPayload) {
      void moderateMedia(mediaPayload.base64, mediaPayload.mimeType)
        .then((mod) => {
          if (!mod.allowed) {
            onRemoveStatus(reelId);
            onModerationStrike(mod.reason, mod.category);
            showToast(`Reel dihapus otomatis (${mod.category}).`, 'error', 3500);
          }
        })
        .catch(() => {
          // keep reel live if moderation service is unavailable
        });
    }
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isPremium && kind === 'video' && videoDurationSec > 60) {
      setComposerOpen(false);
      onOpenPremiumModal('Fitur Premium - Upgrade 50rb/Tahun');
      return;
    }
    if (kind === 'image' && !mediaUrl) {
      setError('Pilih foto terlebih dahulu.');
      return;
    }
    if (kind === 'text' && !caption.trim()) {
      setError('Tulis teks Reel Anda.');
      return;
    }

    const now = Date.now();
    const reelId = `st_${now}`;
    const trimmedCaption = caption.trim();
    const capturedMediaPayload = mediaBase64;
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

    const item: StatusItem = {
      id: reelId,
      userId: 'me',
      userName: profile.name,
      userAvatar: profile.avatarUrl,
      country: profile.country,
      city: profile.city,
      distanceKm: 0.1,
      privacy,
      kind,
      mediaUrl: kind === 'text' ? undefined : mediaUrl,
      caption: trimmedCaption || 'Reel baru hari ini!',
      originalLangCode: profile.primaryLanguageCode,
      originalLangNameId: 'Bahasa Indonesia',
      bgColor: kind === 'text' ? bgColor : undefined,
      videoDurationSec: kind === 'video' ? videoDurationSec : undefined,
      compressedInfo: compressLabel || undefined,
      comments: [],
      uploadStatus: isOnline ? 'uploading' : 'queued',
      uploadProgress: isOnline ? 80 : 35,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 30 * 86400_000).toISOString(),
      viewed: true,
      likes: 0,
    };

    // Optimistic Publish: IMMEDIATELY insert at top, close modal, jump to top, show 2s green toast
    activePreviewUrlRef.current = null;
    onAddStatus(item);
    setCaption('');
    setMediaUrl('');
    setMediaBase64(null);
    setCompressLabel('');
    setComposerOpen(false);
    setReelTab('foryou');
    setActiveReelIdx(0);
    window.requestAnimationFrame(() => {
      if (feedContainerRef.current) feedContainerRef.current.scrollTop = 0;
    });
    showToast(
      isOnline
        ? 'Reel berhasil ditayangkan untuk semua pengguna'
        : 'Offline — Reel siap tayang & otomatis lanjut saat online',
      'success',
      2000
    );

    // Background upload progress (<= 1s) + parallel background moderation
    if (isOnline) {
      pendingUploadIdsRef.current.add(reelId);
      window.setTimeout(() => {
        onUpdateStatus(reelId, { uploadStatus: 'uploading', uploadProgress: 96 });
      }, 280);
      window.setTimeout(() => {
        pendingUploadIdsRef.current.delete(reelId);
        onUpdateStatus(reelId, { uploadStatus: 'done', uploadProgress: 100 });
      }, 900);
    }

    runBackgroundModeration(reelId, trimmedCaption, capturedMediaPayload);
  };

  const handleShareReel = async (st: StatusItem) => {
    const shareText = `${st.userName} (${st.country || 'Global'}) di TemanSekitar: "${st.caption}"`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Reel ${st.userName}`, text: shareText });
        return;
      } catch {
        // fallback below
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
    } catch {
      // ignore
    }
    showToast('Link Reel disalin!');
  };

  const handlePostComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentReel || !commentDraft.trim()) return;
    onAddComment(commentReel.id, commentDraft.trim());
    setCommentDraft('');
  };

  return (
    <div className="h-full flex flex-col bg-black text-white relative overflow-hidden">
      {/* Top 3-Tab Reel Navigation Overlay */}
      <header className="px-3 sm:px-4 py-2.5 bg-slate-950/90 backdrop-blur border-b border-white/10 flex items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-thin">
          {(
            [
              { id: 'foryou', label: 'Untuk Kamu' },
              { id: 'nearby', label: 'Sekitar Saya' },
              { id: 'world', label: 'Seluruh Dunia' },
            ] as Array<{ id: ReelTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setReelTab(t.id)}
              className={`min-h-[34px] px-3 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                reelTab === t.id
                  ? 'bg-teal-500 text-slate-950'
                  : 'text-white/75 hover:bg-white/10'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenPremiumModal()}
            title={isPremium ? 'Akun Premium Aktif' : 'Upgrade Premium Rp 50.000/Tahun'}
            className="min-h-[34px] px-2.5 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Crown className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{isPremium ? 'Premium' : 'Upgrade'}</span>
          </button>
          <button
            type="button"
            onClick={handleOpenComposer}
            className="min-h-[34px] px-3 rounded-full bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Buat Reel</span>
          </button>
        </div>
      </header>

      {toast && (
        <div
          role="status"
          className={`absolute top-14 left-1/2 -translate-x-1/2 z-40 max-w-[92%] px-4 py-2 rounded-full text-xs font-bold shadow-lg inline-flex items-center gap-1.5 whitespace-nowrap ${
            toast.tone === 'success'
              ? 'bg-emerald-600 text-white'
              : toast.tone === 'error'
                ? 'bg-rose-600 text-white'
                : 'bg-white text-slate-900'
          }`}
        >
          {toast.tone === 'success' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
          {toast.tone === 'error' && <ShieldAlert className="h-3.5 w-3.5 shrink-0" />}
          <span className="truncate">{toast.text}</span>
        </div>
      )}

      {/* Fullscreen Vertical Snap Feed */}
      <div className="flex-1 min-h-0 relative flex items-center justify-center bg-black">
        <div
          ref={feedContainerRef}
          onScroll={handleFeedScroll}
          className="h-full w-full max-w-[460px] mx-auto overflow-y-scroll snap-y snap-mandatory scrollbar-thin"
        >
          {reelFeed.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center text-white/75 space-y-3">
              <Globe className="h-10 w-10 text-teal-400" />
              <p className="text-sm font-semibold">Belum ada Reel di kategori ini.</p>
              <button
                type="button"
                onClick={handleOpenComposer}
                className="px-4 py-2.5 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer"
              >
                + Buat Reel Pertama
              </button>
            </div>
          ) : (
            reelFeed.map((entry, idx) => {
              if (entry.type === 'ad') {
                const { ad } = entry;
                const adCap = getTranslatedAdCaption(ad);
                return (
                  <article
                    key={`ad_${ad.id}_${idx}`}
                    className="h-full w-full snap-start relative bg-slate-900 overflow-hidden flex flex-col justify-between"
                  >
                    {ad.mediaKind === 'video' ? (
                      <video
                        src={ad.mediaUrl}
                        autoPlay
                        muted
                        loop
                        playsInline
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={ad.mediaUrl}
                        alt={ad.title}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/90 pointer-events-none" />

                    {/* Top Sponsored Controls */}
                    <div className="relative z-10 p-4 flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-md bg-amber-400 text-slate-950 text-[11px] font-bold shadow">
                          Bersponsor
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenPremiumModal('Bebas Iklan cuma 50rb/Tahun')}
                          className="px-2.5 py-1 rounded-md bg-black/55 hover:bg-black/75 border border-white/25 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Crown className="h-3 w-3 text-amber-300" />
                          Hilangkan Iklan
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onHideAd(ad.id);
                            showToast('Iklan disembunyikan.');
                          }}
                          className="px-2.5 py-1 rounded-md bg-black/55 hover:bg-black/75 text-white/90 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <EyeOff className="h-3 w-3" />
                          Sembunyikan Iklan Ini
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onHideAd(ad.id);
                            showToast('Iklan disembunyikan.');
                          }}
                          aria-label="Tutup iklan"
                          className="h-7 w-7 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Bottom Ad Details */}
                    <div className="relative z-10 p-5 pb-16 sm:pb-8 space-y-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={ad.storeName} src={ad.storeLogoUrl} size="md" ring />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">{ad.storeName}</p>
                          <p className="text-[11px] text-amber-300 font-medium truncate">
                            {ad.storeCity} · {ad.targetScope}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <h2 className="text-lg font-bold leading-snug text-white">{ad.title}</h2>
                        <p className="text-sm text-white/90 leading-relaxed">{adCap.text}</p>
                        {adCap.isTranslated && (
                          <p className="text-[11px] text-white/60">
                            Diterjemahkan otomatis dari Bahasa Indonesia
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onTrackAdClick(ad.id);
                          if (ad.ctaLabel === 'Chat Penjual') {
                            onChatSeller(ad);
                          } else {
                            setSelectedStoreAd(ad);
                          }
                        }}
                        className="w-full min-h-[48px] rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                      >
                        {ad.ctaLabel === 'Chat Penjual' && <MessageSquare className="h-4.5 w-4.5" />}
                        {ad.ctaLabel === 'Beli Sekarang' && <ShoppingBag className="h-4.5 w-4.5" />}
                        {ad.ctaLabel === 'Kunjungi Toko' && <ExternalLink className="h-4.5 w-4.5" />}
                        {ad.ctaLabel}
                      </button>
                    </div>
                  </article>
                );
              }

              const st = entry.item;
              const isMine = st.userId === 'me';
              const capInfo = getTranslatedReelCaption(st);
              const daysLeft = getRemainingDays(st.expiresAt);
              const commentCount = st.comments?.length || 0;

              return (
                <article
                  key={`st_${st.id}`}
                  className="h-full w-full snap-start relative bg-slate-900 overflow-hidden flex flex-col justify-between"
                >
                  {st.kind === 'image' && st.mediaUrl ? (
                    <img
                      src={st.mediaUrl}
                      alt={st.caption}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : st.kind === 'video' && st.mediaUrl ? (
                    <video
                      src={st.mediaUrl}
                      autoPlay
                      muted
                      loop
                      playsInline
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      style={{ backgroundColor: st.bgColor || '#0D9488' }}
                      className="absolute inset-0 flex items-center justify-center px-10 pr-16 text-center"
                    >
                      <div className="space-y-2">
                        <p className="text-2xl font-bold leading-snug text-white">{capInfo.main}</p>
                        {capInfo.orig && (
                          <p className="text-xs text-white/75 leading-relaxed">
                            {capInfo.orig} • Otomatis dari {capInfo.langLabel}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/85 pointer-events-none" />

                  {/* Top Metadata Badge */}
                  <div className="relative z-10 p-4 flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-md bg-black/45 backdrop-blur text-[11px] font-semibold inline-flex items-center gap-1.5">
                      <Globe className="h-3 w-3 text-teal-400" />
                      {st.country || 'Indonesia'} · Reel #{entry.position}
                    </span>

                    {isMine && (
                      st.uploadStatus === 'uploading' ? (
                        <span className="px-2.5 py-1 rounded-md bg-black/70 backdrop-blur border border-emerald-400/50 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1.5">
                          <Zap className="h-3 w-3 animate-pulse" />
                          Mengunggah... {st.uploadProgress || 80}%
                        </span>
                      ) : st.uploadStatus === 'queued' ? (
                        <span className="px-2.5 py-1 rounded-md bg-amber-500/90 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1">
                          <WifiOff className="h-3 w-3" />
                          Menunggu koneksi...
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-md bg-teal-600/90 text-white text-[11px] font-bold inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Aktif {daysLeft} hari lagi
                        </span>
                      )
                    )}
                  </div>

                  {/* Right Vertical Action Rail (Suka, Komentar, Bagikan, Chat) */}
                  <div className="absolute right-3 bottom-24 z-20 flex flex-col items-center gap-4">
                    <button
                      type="button"
                      onClick={() => onLikeStatus(st.id)}
                      className="flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="h-11 w-11 rounded-full bg-black/45 backdrop-blur hover:bg-black/65 flex items-center justify-center">
                        <Heart
                          className={`h-5.5 w-5.5 transition-colors ${
                            st.likedByMe ? 'text-rose-500 fill-rose-500' : 'text-white'
                          }`}
                        />
                      </span>
                      <span className="text-[11px] font-bold font-mono">{st.likes}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCommentDrawerReelId(st.id)}
                      className="flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="h-11 w-11 rounded-full bg-black/45 backdrop-blur hover:bg-black/65 flex items-center justify-center">
                        <MessageCircle className="h-5.5 w-5.5 text-white" />
                      </span>
                      <span className="text-[11px] font-bold font-mono">{commentCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleShareReel(st)}
                      className="flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <span className="h-11 w-11 rounded-full bg-black/45 backdrop-blur hover:bg-black/65 flex items-center justify-center">
                        <Share2 className="h-5 w-5 text-white" />
                      </span>
                      <span className="text-[11px] font-bold">Bagikan</span>
                    </button>

                    {!isMine && (
                      <button
                        type="button"
                        onClick={() => onReplyToStatus(st.userId, `Halo ${st.userName}, keren banget Reel-nya!`)}
                        className="flex flex-col items-center gap-1 cursor-pointer"
                      >
                        <span className="h-11 w-11 rounded-full bg-teal-600 hover:bg-teal-500 flex items-center justify-center shadow-lg">
                          <MessageSquare className="h-5 w-5 text-white" />
                        </span>
                        <span className="text-[11px] font-bold">Chat</span>
                      </button>
                    )}
                  </div>

                  {/* Bottom Creator Info + Auto-translated Caption */}
                  <div className="relative z-10 p-4 pr-16 pb-16 sm:pb-6 space-y-2">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={st.userName} src={st.userAvatar} size="sm" ring />
                      <div className="min-w-0">
                        <p className="text-sm font-bold inline-flex items-center gap-1 truncate">
                          <span>{st.userName}</span>
                          {((isMine && isPremium) || st.userId === 'c_yuki') && (
                            <BadgeCheck className="h-4 w-4 text-amber-400 shrink-0" />
                          )}
                        </p>
                        <p className="text-[11px] text-white/75">
                          {st.country || 'Indonesia'} · {formatUploadLabel(st.createdAt)}
                        </p>
                      </div>
                    </div>

                    {st.kind !== 'text' && (
                      <div className="space-y-0.5">
                        <p className="text-sm text-white font-medium leading-relaxed">
                          {capInfo.main}
                        </p>
                        {capInfo.orig && (
                          <p className="text-[11px] text-white/70">
                            {capInfo.orig} • Otomatis dari {capInfo.langLabel}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Big Floating Center + Button to Create Reel */}
        <button
          type="button"
          onClick={handleOpenComposer}
          aria-label="Buat Reel Baru"
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 h-12 px-5 rounded-full bg-gradient-to-r from-teal-500 to-violet-600 hover:opacity-95 text-white font-bold text-sm inline-flex items-center gap-1.5 shadow-xl ring-2 ring-white/30 cursor-pointer"
        >
          <Plus className="h-5 w-5" /> Buat Reel
        </button>

        {/* Desktop Up/Down Controls */}
        <div className="hidden sm:flex flex-col gap-2 absolute right-5 top-1/2 -translate-y-1/2 z-20">
          <button
            type="button"
            disabled={activeReelIdx === 0}
            onClick={() => scrollToReel(activeReelIdx - 1)}
            aria-label="Reel sebelumnya"
            className="h-11 w-11 rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-30 flex items-center justify-center cursor-pointer"
          >
            <ChevronUp className="h-5 w-5" />
          </button>
          <button
            type="button"
            disabled={activeReelIdx >= reelFeed.length - 1}
            onClick={() => scrollToReel(activeReelIdx + 1)}
            aria-label="Reel berikutnya"
            className="h-11 w-11 rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-30 flex items-center justify-center cursor-pointer"
          >
            <ChevronDown className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Comment Drawer Modal */}
      {commentReel && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md max-h-[75vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Komentar ({commentReel.comments?.length || 0})
              </h3>
              <button
                type="button"
                onClick={() => setCommentDrawerReelId(null)}
                className="h-8 w-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto scrollbar-thin p-4 space-y-3">
              {(commentReel.comments || []).length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Belum ada komentar. Jadilah yang pertama!
                </p>
              ) : (
                (commentReel.comments || []).map((cm) => (
                  <div key={cm.id} className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold">{cm.userName}</span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {formatTimeShort(cm.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-200">{cm.text}</p>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={handlePostComment}
              className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Tulis komentar..."
                className="flex-1 h-10 px-3.5 rounded-full bg-slate-100 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-full bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" /> Kirim
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Upload Reel Composer Modal */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 text-slate-900 dark:text-slate-100">
          <form
            onSubmit={handlePublish}
            className="w-full max-w-md max-h-[92vh] overflow-y-auto scrollbar-thin rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold">Buat Reel Publik</h3>
                <p className="text-[11px] text-slate-500">
                  {isPremium
                    ? 'Premium: Tanpa batas · Video maks 10 menit HD'
                    : `Gratis: ${myTodayUploadCount}/5 hari ini · Video maks 60 detik`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setKind('video');
                  setError('');
                  setMediaBase64(null);
                  setCompressLabel(isPremium ? 'Otomatis kompres ke 1080p HD' : 'Otomatis kompres ke 720p');
                }}
                className={`min-h-[42px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  kind === 'video' ? 'bg-violet-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                <Video className="h-4 w-4" /> Video
              </button>
              <button
                type="button"
                onClick={() => {
                  setKind('image');
                  setError('');
                }}
                className={`min-h-[42px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  kind === 'image' ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                <ImageIcon className="h-4 w-4" /> Foto
              </button>
              <button
                type="button"
                onClick={() => {
                  setKind('text');
                  setMediaUrl('');
                  setMediaBase64(null);
                  setCompressLabel('');
                  setError('');
                }}
                className={`min-h-[42px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  kind === 'text' ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                <Type className="h-4 w-4" /> Teks
              </button>
            </div>

            <input ref={imgInputRef} type="file" accept="image/*" onChange={handleSelectImage} className="hidden" />
            <input ref={vidInputRef} type="file" accept="video/*" onChange={handleSelectVideo} className="hidden" />

            {/* Instant Foto Picker + One-Click Sample */}
            {kind === 'image' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => imgInputRef.current?.click()}
                  className="py-2.5 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs font-semibold text-teal-800 dark:text-teal-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" /> {mediaUrl ? 'Ganti Foto' : 'Pilih Foto'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMediaUrl(IMG_STATUS_JKT);
                    setMediaBase64(null);
                    setCompressLabel('Siap tayang instan • 1080px hemat kuota');
                    setError('');
                  }}
                  className="py-2.5 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-teal-700 dark:text-teal-400 cursor-pointer"
                >
                  Gunakan Contoh Foto Jakarta
                </button>
              </div>
            )}

            {kind === 'video' && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => vidInputRef.current?.click()}
                  className="w-full py-2.5 px-3 rounded-xl bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 text-xs font-semibold text-violet-800 dark:text-violet-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" /> {mediaUrl ? 'Ganti Video' : `Pilih Video (Kompres ${isPremium ? '1080p HD' : '720p'})`}
                </button>
                <p className="text-[11px] font-semibold text-slate-500">Durasi Video</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: '45 detik', sec: 45 },
                    { label: '90 detik', sec: 90 },
                    { label: '3 menit HD', sec: 180 },
                  ].map((d) => (
                    <button
                      key={d.sec}
                      type="button"
                      onClick={() => {
                        if (!isPremium && d.sec > 60) {
                          setComposerOpen(false);
                          onOpenPremiumModal('Fitur Premium - Upgrade 50rb/Tahun');
                          return;
                        }
                        setVideoDurationSec(d.sec);
                      }}
                      className={`h-9 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        videoDurationSec === d.sec
                          ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {d.label} {!isPremium && d.sec > 60 ? '👑' : ''}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {compressLabel && (
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/70 rounded-xl px-3 py-2 flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 shrink-0" />
                <span>{compressLabel}</span>
              </p>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {kind === 'image' && mediaUrl && (
              <img src={mediaUrl} alt="Pratinjau" className="w-full max-h-48 object-cover rounded-2xl" />
            )}

            {kind === 'video' && mediaUrl && (
              <video src={mediaUrl} controls className="w-full max-h-48 rounded-2xl bg-black" />
            )}

            {kind === 'text' && (
              <div className="flex items-center gap-2">
                {BG_OPTIONS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setBgColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`h-8 w-8 rounded-full cursor-pointer ${
                      bgColor === hex ? 'ring-2 ring-offset-2 ring-teal-500' : ''
                    }`}
                  />
                ))}
              </div>
            )}

            {/* Privacy Selector (Default: Publik) */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold block">Privasi Reel</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'public', label: 'Publik', icon: Globe },
                    { id: 'friends', label: 'Hanya Teman', icon: Users },
                    { id: 'private', label: 'Hanya Saya', icon: Lock },
                  ] as const
                ).map((p) => {
                  const Icon = p.icon;
                  const active = privacy === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPrivacy(p.id)}
                      className={`h-10 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                        active
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" /> {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Tulis caption (otomatis ter-translate ke bahasa penonton)..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm resize-none"
            />

            <button
              type="submit"
              className="w-full h-12 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Zap className="h-4 w-4" />
              Tayangkan Reel (Aktif 30 Hari)
            </button>
          </form>
        </div>
      )}

      {/* Storefront Modal */}
      {selectedStoreAd && (
        <StoreModal
          ad={selectedStoreAd}
          translatedCaption={getTranslatedAdCaption(selectedStoreAd).text}
          onClose={() => setSelectedStoreAd(null)}
          onChatSeller={(ad) => {
            setSelectedStoreAd(null);
            onChatSeller(ad);
          }}
        />
      )}
    </div>
  );
}
