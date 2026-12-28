import { useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  BarChart3,
  Bell,
  Camera,
  Check,
  ChevronRight,
  Copy,
  Crown,
  Fingerprint,
  Gift,
  Globe,
  HelpCircle,
  Languages,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  Moon,
  Share2,
  ShieldCheck,
  Snowflake,
  Sun,
  UserCheck,
  UserCog,
} from 'lucide-react';
import { NATIONAL_LANGUAGES, getLanguageByCode } from '../data/languages';
import type {
  AppNotification,
  FriendContact,
  InviteRecord,
  SponsoredAd,
  StatusItem,
  UserProfile,
} from '../types/app';
import { moderateMedia } from '../utils/api';
import { fileToBase64, formatDateTimeId, sha256Hex } from '../utils/security';
import { AdsManagerView, OwnerDashboardPanel } from './AdsManagerView';
import { Avatar } from './Avatar';
import { ColdStorageView } from './ColdStorageView';

type ProfilePanel =
  | 'none'
  | 'edit'
  | 'language'
  | 'pin'
  | 'help'
  | 'notifications'
  | 'ads'
  | 'owner'
  | 'coldstorage';

interface ProfileViewProps {
  profile: UserProfile;
  contacts: FriendContact[];
  invites: InviteRecord[];
  notifications: AppNotification[];
  theme: 'light' | 'dark';
  autoTranslateGlobal: boolean;
  walletBalance: number;
  ads: SponsoredAd[];
  extraAdRevenue: number;
  extraPremiumRevenue: number;
  extraPpobFees: number;
  extraPremiumUserCount: number;
  statuses: StatusItem[];
  onReactivateReel: (reelId: string) => void;
  onDeleteReel: (reelId: string) => void;
  onPublishAd: (ad: SponsoredAd) => void;
  onOpenPremiumModal: (reasonTitle?: string) => void;
  onToggleTheme: () => void;
  onToggleAutoTranslateGlobal: () => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onUnblockContact: (contactId: string) => void;
  onSimulateActiveInvite: () => void;
  onMarkNotificationsRead: () => void;
  onLogout: () => void;
}

const HELP_ITEMS = [
  {
    q: 'Bagaimana cara kerja Translate Otomatis?',
    a: 'Setiap pesan teks dan Voice Note yang masuk otomatis diterjemahkan ke Bahasa Utama Anda. Anda dapat menyalakan atau mematikan fitur ini kapan saja di menu Saya atau di bagian atas setiap ruang chat.',
  },
  {
    q: 'Apakah transaksi Pulsa, PPOB, dan Transfer Bank aman?',
    a: 'Setiap pembayaran dan transfer wajib konfirmasi PIN 6 digit. Setelah berhasil, saldo otomatis berkurang dan struk digital resmi langsung tersedia untuk dibagikan, disimpan, atau dicetak.',
  },
  {
    q: 'Bagaimana cara menjaga privasi lokasi di Cari Teman?',
    a: 'Aktifkan opsi Sembunyikan Lokasi Persis di tab Cari Teman agar pengguna lain hanya melihat kota tempat Anda berada.',
  },
  {
    q: 'Bagaimana cara mendapat Premium gratis?',
    a: 'Bagikan link undangan Anda lewat tombol Undang Teman. Undang 1 teman aktif mendapat 1 bulan gratis dan 2 teman aktif mendapat 3 bulan gratis otomatis.',
  },
];

export function ProfileView({
  profile,
  contacts,
  invites,
  notifications,
  theme,
  autoTranslateGlobal,
  walletBalance,
  ads,
  extraAdRevenue,
  extraPremiumRevenue,
  extraPpobFees,
  extraPremiumUserCount,
  statuses,
  onReactivateReel,
  onDeleteReel,
  onPublishAd,
  onOpenPremiumModal,
  onToggleTheme,
  onToggleAutoTranslateGlobal,
  onUpdateProfile,
  onUnblockContact,
  onSimulateActiveInvite,
  onMarkNotificationsRead,
  onLogout,
}: ProfileViewProps) {
  const [activePanel, setActivePanel] = useState<ProfilePanel>('none');
  const [name, setName] = useState(profile.name);
  const [bio, setBio] = useState(profile.bio);
  const [phone, setPhone] = useState(profile.phone);
  const [langCode, setLangCode] = useState(profile.primaryLanguageCode);
  const [newPin, setNewPin] = useState('');
  const [feedback, setFeedback] = useState('');
  const [loadingAvatar, setLoadingAvatar] = useState(false);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const isPremium = Boolean(profile.premiumUntil && new Date(profile.premiumUntil).getTime() > Date.now());
  const archivedReels = statuses.filter((s) => s.isArchived && s.userId === 'me');
  const activeInvites = invites.filter((i) => i.status === 'aktif').length;
  const blockedContacts = contacts.filter((c) => c.isBlocked);
  const inviteLink = `https://temansekitar.app/invite/${profile.inviteCode}`;
  const currentLang = getLanguageByCode(profile.primaryLanguageCode);
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  const copyTextSafe = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fallback below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLoadingAvatar(true);
    setFeedback('');
    try {
      const { dataUrl, base64, mimeType } = await fileToBase64(file);
      const mod = await moderateMedia(base64, mimeType);
      if (!mod.allowed) {
        setFeedback(`Foto profil ditolak filter otomatis (${mod.category}): ${mod.reason}`);
        return;
      }
      onUpdateProfile({ avatarUrl: dataUrl });
      setFeedback('Foto profil diperbarui dan lolos pemeriksaan keamanan.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal memperbarui foto.');
    } finally {
      setLoadingAvatar(false);
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      name: name.trim() || profile.name,
      bio: bio.trim(),
      phone: phone.trim(),
    });
    setFeedback('Profil berhasil diperbarui.');
    setActivePanel('none');
  };

  const handleSaveLanguage = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({ primaryLanguageCode: langCode });
    setFeedback(`Bahasa utama diubah ke ${getLanguageByCode(langCode).nameId}.`);
    setActivePanel('none');
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(newPin)) {
      setFeedback('PIN baru wajib 6 angka.');
      return;
    }
    const pinHash = await sha256Hex(newPin);
    onUpdateProfile({ pinHash });
    setNewPin('');
    setFeedback('PIN transaksi 6 digit berhasil diperbarui.');
  };

  const handleCopyInvite = async () => {
    await copyTextSafe(inviteLink);
    setCopied(true);
    setFeedback('Link tersalin');
    window.setTimeout(() => setCopied(false), 2500);
  };

  const handleShareInvite = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Gabung ke TemanSekitar',
          text: `Ayo gabung di TemanSekitar! Chat 100+ bahasa otomatis & PPOB lengkap. Pakai kode undangan ${profile.inviteCode}:`,
          url: inviteLink,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopyInvite();
  };

  const openPanel = (panel: ProfilePanel) => {
    setFeedback('');
    if (panel === 'edit') {
      setName(profile.name);
      setBio(profile.bio);
      setPhone(profile.phone);
    }
    if (panel === 'language') {
      setLangCode(profile.primaryLanguageCode);
    }
    if (panel === 'notifications') {
      onMarkNotificationsRead();
    }
    setActivePanel(panel);
  };

  return (
    <div className="h-full overflow-y-auto scrollbar-thin bg-slate-50 dark:bg-[#0B1120] p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-5 pb-6">
        {/* Profile Header */}
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative shrink-0">
              <Avatar name={profile.name} src={profile.avatarUrl} size="xl" ring={isPremium} />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Ganti foto profil"
                className="absolute -bottom-1 -right-1 h-8 w-8 rounded-full bg-teal-600 text-white flex items-center justify-center ring-2 ring-white dark:ring-slate-900 cursor-pointer"
              >
                {loadingAvatar ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              </button>
              <input ref={fileRef} type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-bold truncate flex items-center gap-1.5">
                <span className="truncate">{profile.name}</span>
                {isPremium && <BadgeCheck className="h-5 w-5 text-amber-500 shrink-0" aria-label="Centang Emas Premium" />}
              </h1>
              {profile.email && (
                <p className="text-xs text-teal-700 dark:text-teal-400 font-semibold mt-0.5 break-all">
                  {profile.email}
                </p>
              )}
              {profile.phone && (
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">{profile.phone}</p>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {profile.city}, {profile.province} · {profile.country}
              </p>
              {isPremium ? (
                <p className="text-xs font-semibold text-violet-700 dark:text-violet-400 mt-1 inline-flex items-center gap-1">
                  <Crown className="h-3.5 w-3.5" />
                  Premium Aktif hingga {formatDateTimeId(profile.premiumUntil!)}
                </p>
              ) : (
                <p className="text-xs text-slate-500 mt-1">
                  Kode Undangan: <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{profile.inviteCode}</span>
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
          </button>
        </section>

        {feedback && (
          <div
            role="status"
            className="p-3.5 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs font-semibold text-teal-800 dark:text-teal-200 flex items-center gap-2"
          >
            <Check className="h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Active Sub-Panel View */}
        {activePanel !== 'none' ? (
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                aria-label="Kembali ke menu profil"
              >
                <ArrowLeft className="h-4.5 w-4.5" />
              </button>
              <h2 className="text-base font-bold">
                {activePanel === 'edit' && 'Edit Profil'}
                {activePanel === 'language' && 'Bahasa Utama Saya'}
                {activePanel === 'pin' && 'Keamanan PIN'}
                {activePanel === 'help' && 'Bantuan'}
                {activePanel === 'notifications' && 'Notifikasi'}
                {activePanel === 'ads' && 'Pasang Iklan & Promosi Toko Saya'}
                {activePanel === 'owner' && 'Dashboard Pemilik (Demo)'}
                {activePanel === 'coldstorage' && 'Gudang Dingin Saya'}
              </h2>
            </div>

            {activePanel === 'coldstorage' && (
              <ColdStorageView
                archivedReels={archivedReels}
                isPremium={isPremium}
                onReactivateReel={onReactivateReel}
                onDeleteReel={onDeleteReel}
                onRequirePremium={(reasonTitle) => onOpenPremiumModal(reasonTitle)}
              />
            )}

            {activePanel === 'ads' && (
              <AdsManagerView
                profile={profile}
                walletBalance={walletBalance}
                ads={ads}
                onPublishAd={onPublishAd}
              />
            )}

            {activePanel === 'owner' && (
              <OwnerDashboardPanel
                extraAdRevenue={extraAdRevenue}
                extraPremiumRevenue={extraPremiumRevenue}
                extraPpobFees={extraPpobFees}
                extraPremiumUserCount={extraPremiumUserCount}
              />
            )}

            {activePanel === 'edit' && (
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold block mb-1">Email Akun</label>
                  <input
                    type="email"
                    value={profile.email}
                    disabled
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 text-sm text-slate-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Nama Tampilan</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Nomor HP (Opsional)</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+6281234567890"
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Bio Singkat</label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm resize-none"
                  />
                </div>
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActivePanel('none')}
                    className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="flex-1 h-11 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    Simpan Profil
                  </button>
                </div>
              </form>
            )}

            {activePanel === 'language' && (
              <form onSubmit={handleSaveLanguage} className="space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Semua pesan teks dan Voice Note yang masuk dari teman di berbagai negara akan diterjemahkan otomatis ke bahasa pilihan Anda.
                </p>
                <div>
                  <label className="text-xs font-semibold block mb-1.5">Pilih Bahasa Utama (106 Bahasa Nasional)</label>
                  <select
                    value={langCode}
                    onChange={(e) => setLangCode(e.target.value)}
                    className="w-full h-12 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  >
                    {NATIONAL_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.nameId} ({l.nativeName}) — {l.country}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full h-11 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Simpan Bahasa Utama
                </button>
              </form>
            )}

            {activePanel === 'pin' && (
              <div className="space-y-4">
                <form onSubmit={handleChangePin} className="space-y-3">
                  <label className="text-xs font-semibold block">Ubah PIN Transaksi (6 Digit Angka)</label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={newPin}
                        onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="Masukkan 6 angka baru"
                        className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <button
                      type="submit"
                      className="h-11 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Simpan PIN
                    </button>
                  </div>
                </form>

                <div className="flex items-center justify-between gap-3 py-3 border-y border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2.5 text-sm">
                    <Fingerprint className="h-4.5 w-4.5 text-violet-600" />
                    <span>Verifikasi Sidik Jari Transaksi</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateProfile({ biometricEnabled: !profile.biometricEnabled })}
                    className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      profile.biometricEnabled
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {profile.biometricEnabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 space-y-1">
                  <div className="flex items-center justify-between text-sm font-medium">
                    <span>Peringatan Moderasi Akun</span>
                    <span className="font-mono tabular-nums">{profile.moderationWarnings} / 3</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {profile.isPermanentlyBanned
                      ? 'Akun diblokir permanen karena mencapai 3 pelanggaran.'
                      : 'Pengiriman kata terlarang atau konten dewasa otomatis diberi peringatan 1, 2, 3 lalu diblokir permanen.'}
                  </p>
                </div>

                {blockedContacts.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <p className="text-xs font-semibold text-slate-500">Pengguna Diblokir:</p>
                    {blockedContacts.map((c) => (
                      <div key={c.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                        <span className="font-medium">{c.name}</span>
                        <button
                          type="button"
                          onClick={() => onUnblockContact(c.id)}
                          className="text-teal-700 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                        >
                          Buka Blokir
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activePanel === 'help' && (
              <div className="space-y-3">
                {HELP_ITEMS.map((item) => (
                  <div
                    key={item.q}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-1.5"
                  >
                    <p className="text-sm font-semibold">{item.q}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{item.a}</p>
                  </div>
                ))}
                <div className="p-4 rounded-2xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-xs text-teal-800 dark:text-teal-200">
                  Butuh bantuan langsung? Hubungi email layanan <span className="font-mono font-semibold">bantuan@temansekitar.app</span>
                </div>
              </div>
            )}

            {activePanel === 'notifications' && (
              <div className="space-y-2.5 max-h-80 overflow-y-auto scrollbar-thin">
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-500">Belum ada notifikasi.</p>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                    >
                      <p className="text-xs font-semibold">{n.title}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{n.body}</p>
                      <p className="text-[10px] text-slate-400 font-mono mt-1">{formatDateTimeId(n.createdAt)}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Clickable Settings Menu List */}
            <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              <button
                type="button"
                onClick={() => openPanel('edit')}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-9 w-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <UserCog className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Edit Profil</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Nama, bio, nomor HP &amp; foto</p>
                  </div>
                </div>
                <ChevronRight className="h-4.5 w-4.5 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openPanel('language')}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-9 w-9 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-400 flex items-center justify-center shrink-0">
                    <Globe className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Bahasa Utama Saya</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {currentLang.nameId} ({currentLang.nativeName})
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4.5 w-4.5 text-slate-400 shrink-0" />
              </button>

              {/* Translate Otomatis ON/OFF Toggle */}
              <div className="w-full px-5 py-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="h-9 w-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <Languages className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Translate Otomatis</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {autoTranslateGlobal ? 'ON · Semua chat otomatis diterjemahkan' : 'OFF · Tampilkan pesan asli'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoTranslateGlobal}
                  aria-label="Toggle Translate Otomatis"
                  onClick={() => {
                    onToggleAutoTranslateGlobal();
                    setFeedback(
                      autoTranslateGlobal
                        ? 'Translate Otomatis dimatikan (OFF).'
                        : 'Translate Otomatis diaktifkan (ON).'
                    );
                  }}
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                    autoTranslateGlobal ? 'bg-teal-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      autoTranslateGlobal ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <button
                type="button"
                onClick={() => openPanel('pin')}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
                    <ShieldCheck className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Keamanan PIN</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">PIN transaksi, sidik jari &amp; moderasi</p>
                  </div>
                </div>
                <ChevronRight className="h-4.5 w-4.5 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openPanel('notifications')}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-9 w-9 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-400 flex items-center justify-center shrink-0">
                    <Bell className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Notifikasi</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {unreadNotifs > 0 ? `${unreadNotifs} pesan belum dibaca` : 'Semua sudah dibaca'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {unreadNotifs > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-violet-600 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                      {unreadNotifs}
                    </span>
                  )}
                  <ChevronRight className="h-4.5 w-4.5 text-slate-400" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => openPanel('coldstorage')}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-sky-50/70 dark:hover:bg-sky-950/20 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-9 w-9 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <Snowflake className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Gudang Dingin Saya</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Arsip Reel &gt; 1 bulan ({archivedReels.length} reel tersimpan)
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {archivedReels.length > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-sky-600 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                      {archivedReels.length}
                    </span>
                  )}
                  <ChevronRight className="h-4.5 w-4.5 text-slate-400" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => openPanel('ads')}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-amber-50/60 dark:hover:bg-amber-950/20 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-9 w-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Megaphone className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Pasang Iklan &amp; Promosi Toko Saya</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Jangkau 1.000 – 50.000 penonton Reel · Mulai Rp 10.000
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4.5 w-4.5 text-slate-400 shrink-0" />
              </button>

              {!isPremium && (
                <button
                  type="button"
                  onClick={() => onOpenPremiumModal()}
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-violet-50/70 dark:hover:bg-violet-950/20 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-600 to-teal-500 text-white flex items-center justify-center shrink-0">
                      <Crown className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">Upgrade Premium</p>
                      <p className="text-xs text-violet-700 dark:text-violet-400 font-medium">
                        Cuma Rp 50.000/Tahun · Bebas iklan &amp; Centang Emas
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4.5 w-4.5 text-violet-500 shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={() => openPanel('help')}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-9 w-9 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <HelpCircle className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Bantuan</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Panduan &amp; FAQ TemanSekitar</p>
                  </div>
                </div>
                <ChevronRight className="h-4.5 w-4.5 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openPanel('owner')}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-9 w-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shrink-0">
                    <BarChart3 className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Dashboard Pemilik</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Pendapatan iklan, Premium &amp; PPOB (demo)</p>
                  </div>
                </div>
                <ChevronRight className="h-4.5 w-4.5 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer text-left text-rose-600 dark:text-rose-400"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-9 w-9 rounded-xl bg-rose-50 dark:bg-rose-950/50 flex items-center justify-center shrink-0">
                    <LogOut className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Keluar</p>
                    <p className="text-xs opacity-80">Kembali ke halaman Login Email OTP</p>
                  </div>
                </div>
                <ChevronRight className="h-4.5 w-4.5 shrink-0" />
              </button>
            </section>

            {/* Invite Friends & Auto-Premium Card */}
            <section className="rounded-3xl bg-gradient-to-br from-violet-600 to-teal-600 text-white p-6 space-y-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-violet-100 font-medium inline-flex items-center gap-1">
                      <Gift className="h-3.5 w-3.5" /> Undang Teman Otomatis
                    </p>
                    <h2 className="text-xl font-bold mt-1">Gratis Premium Tanpa Klaim</h2>
                  </div>
                  <Crown className="h-7 w-7 text-amber-300 shrink-0" />
                </div>

                <div className="text-xs space-y-1 text-white/90">
                  <p>· Undang 1 teman aktif = Premium 1 Bulan GRATIS</p>
                  <p>· Undang 2 teman aktif = Premium 3 Bulan GRATIS</p>
                </div>

                <div className="p-3 rounded-2xl bg-black/25 flex items-center justify-between gap-2">
                  <span className="font-mono text-xs truncate">{inviteLink}</span>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="min-h-[34px] px-3 rounded-lg bg-white text-slate-900 text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-teal-700" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Link tersalin' : 'Salin'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="w-full min-h-[44px] rounded-xl bg-white text-teal-800 hover:bg-teal-50 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {copied ? <Check className="h-4.5 w-4.5" /> : <Copy className="h-4.5 w-4.5" />}
                  {copied ? 'Link tersalin' : 'Undang Teman'}
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleShareInvite}
                    className="min-h-[40px] rounded-xl bg-white/20 hover:bg-white/30 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="h-4 w-4" /> Bagikan
                  </button>
                  <button
                    type="button"
                    onClick={onSimulateActiveInvite}
                    className="min-h-[40px] rounded-xl bg-white/20 hover:bg-white/30 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <UserCheck className="h-4 w-4" /> Tambah Aktif
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-white/20 space-y-1.5">
                <p className="text-xs font-semibold">Teman aktif Anda: {activeInvites}</p>
                {invites.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between text-xs text-white/85">
                    <span>{inv.name} ({inv.phoneMasked})</span>
                    <span className="font-medium">{inv.rewardGranted || 'Aktif'}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
