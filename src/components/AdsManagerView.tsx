import { useRef, useState } from 'react';
import {
  BarChart3,
  Camera,
  CheckCircle2,
  Crown,
  Eye,
  Image as ImageIcon,
  Megaphone,
  MessageSquare,
  MousePointerClick,
  ShieldAlert,
  Users,
  Wallet,
} from 'lucide-react';
import { AD_PACKAGES, IMG_AD_KOPI, IMG_STATUS_JKT } from '../data/catalog';
import type {
  AdCtaType,
  AdPackageId,
  AdTargetGender,
  AdTargetScope,
  SponsoredAd,
  UserProfile,
} from '../types/app';
import { fileToBase64, formatDateTimeId, formatRupiah } from '../utils/security';

// Strict automatic ad moderation filter: gambling, pornography, illegal loans, religious/national hate speech
const AD_FORBIDDEN_REGEX =
  /\b(judi|slot\s*gacor|togel|kasino|casino|taruhan|sbobet|maxwin|zeus\s*slot|pornografi|porno|bokep|dewasa\s*18|vcs|open\s*bo|escort|pinjol\s*ilegal|pinjaman\s*ilegal|tanpa\s*ktp|bunga\s*0\s*ilegal|narkoba|sabu|ganja|teroris|radikal|penistaan|hina\s*agama|bunuh|makar|kafir\s*bunuh|scam|money\s*game|ponzi)\b/i;

export function isAdContentViolating(text: string): boolean {
  return AD_FORBIDDEN_REGEX.test(text);
}

interface AdsManagerViewProps {
  profile: UserProfile;
  walletBalance: number;
  ads: SponsoredAd[];
  onPublishAd: (ad: SponsoredAd) => void;
}

export function AdsManagerView({
  profile,
  walletBalance,
  ads,
  onPublishAd,
}: AdsManagerViewProps) {
  const [subTab, setSubTab] = useState<'create' | 'mine'>('create');
  const [storeName, setStoreName] = useState(`${profile.name} Store`);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [priceLabel, setPriceLabel] = useState('');
  const [ctaLabel, setCtaLabel] = useState<AdCtaType>('Chat Penjual');
  const [targetScope, setTargetScope] = useState<AdTargetScope>('Sekitar Saya');
  const [targetAgeRange, setTargetAgeRange] = useState('18-45');
  const [targetGender, setTargetGender] = useState<AdTargetGender>('Semua');
  const [packageId, setPackageId] = useState<AdPackageId>('7d');
  const [mediaUrl, setMediaUrl] = useState(IMG_AD_KOPI);
  const [mediaKind, setMediaKind] = useState<'image' | 'video'>('image');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const selectedPkg = AD_PACKAGES.find((p) => p.id === packageId) || AD_PACKAGES[1];
  const myAds = ads.filter((a) => a.sellerId === 'me');

  const handleUploadMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type.startsWith('video/')) {
      setMediaUrl(URL.createObjectURL(file));
      setMediaKind('video');
      return;
    }
    const { dataUrl } = await fileToBase64(file);
    setMediaUrl(dataUrl);
    setMediaKind('image');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!storeName.trim() || !title.trim() || !caption.trim()) {
      setError('Mohon lengkapi nama toko, judul iklan, dan caption.');
      return;
    }

    // Strict automatic moderation filter
    const combined = `${storeName} ${title} ${caption} ${priceLabel}`;
    if (isAdContentViolating(combined)) {
      setError('Iklan ditolak karena melanggar aturan');
      return;
    }

    if (walletBalance < selectedPkg.price) {
      setError(`Saldo Dompet tidak cukup (${formatRupiah(walletBalance)}). Dibutuhkan ${formatRupiah(selectedPkg.price)}.`);
      return;
    }

    const now = Date.now();
    const newAd: SponsoredAd = {
      id: `ad_usr_${now}`,
      sellerId: 'me',
      storeName: storeName.trim(),
      storeLogoUrl: profile.avatarUrl || mediaUrl,
      storeCategory: 'Toko Mitra TemanSekitar',
      storeCity: profile.city,
      title: title.trim(),
      caption: caption.trim(),
      mediaUrl,
      mediaKind,
      ctaLabel,
      targetScope,
      targetAgeRange,
      targetGender,
      packageId: selectedPkg.id,
      packagePrice: selectedPkg.price,
      estimatedReach: selectedPkg.reach,
      priceLabel: priceLabel.trim() || undefined,
      promoDetail: `Target: ${targetScope} · Usia ${targetAgeRange} · ${targetGender}`,
      views: 1,
      clicks: 0,
      chats: 0,
      status: 'aktif',
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + selectedPkg.days * 86400_000).toISOString(),
    };

    onPublishAd(newAd);
    setTitle('');
    setCaption('');
    setPriceLabel('');
    setSuccess('Iklan berhasil dibayar & langsung tayang di Reel pengguna gratis!');
    setSubTab('mine');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-teal-50 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-teal-800 dark:text-teal-200">
          <Wallet className="h-4 w-4" /> Saldo Dompet
        </span>
        <span className="font-mono font-bold text-teal-900 dark:text-teal-100 tabular-nums">
          {formatRupiah(walletBalance)}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => { setSubTab('create'); setError(''); }}
          className={`h-10 rounded-xl text-xs font-semibold cursor-pointer ${
            subTab === 'create'
              ? 'bg-teal-600 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          Buat Iklan Baru
        </button>
        <button
          type="button"
          onClick={() => setSubTab('mine')}
          className={`h-10 rounded-xl text-xs font-semibold cursor-pointer ${
            subTab === 'mine'
              ? 'bg-teal-600 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          Iklan Saya ({myAds.length})
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center gap-2"
        >
          <ShieldAlert className="h-4.5 w-4.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3.5 rounded-2xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-xs font-semibold text-teal-800 dark:text-teal-200 flex items-center gap-2">
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {subTab === 'create' ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Media preview & upload */}
          <div className="space-y-2">
            <label className="text-xs font-semibold block">Foto / Video Reel Iklan</label>
            <div className="flex gap-3 items-center">
              <div className="h-24 w-16 rounded-xl overflow-hidden bg-slate-900 shrink-0 border border-slate-200 dark:border-slate-700">
                {mediaKind === 'video' ? (
                  <video src={mediaUrl} className="w-full h-full object-cover" />
                ) : (
                  <img src={mediaUrl} alt="Pratinjau iklan" className="w-full h-full object-cover" />
                )}
              </div>
              <div className="flex-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="h-9 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ImageIcon className="h-3.5 w-3.5" /> Upload Foto/Video
                </button>
                <button
                  type="button"
                  onClick={() => { setMediaUrl(IMG_STATUS_JKT); setMediaKind('image'); }}
                  className="h-9 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" /> Contoh Foto
                </button>
              </div>
              <input ref={fileRef} type="file" accept="image/*,video/*" onChange={handleUploadMedia} className="hidden" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold block mb-1">Nama Toko</label>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                required
                placeholder="Contoh: Kopi Nusantara"
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Harga / Promo (Opsional)</label>
              <input
                type="text"
                value={priceLabel}
                onChange={(e) => setPriceLabel(e.target.value)}
                placeholder="Contoh: Promo Rp 10.000"
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold block mb-1">Judul Iklan</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="Contoh: Diskon 50% Menu Spesial Hari Ini"
              className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold block mb-1">Caption Iklan</label>
            <textarea
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              required
              placeholder="Ceritakan keunggulan produk atau jasa Anda..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm resize-none"
            />
            <p className="text-[10px] text-slate-400 mt-1">
              Otomatis ditolak bila mengandung judi, pornografi, pinjaman ilegal, atau SARA.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold block mb-1">Tombol Tujuan</label>
              <select
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value as AdCtaType)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="Chat Penjual">Chat Saya (Chat Penjual)</option>
                <option value="Kunjungi Toko">Link Toko (Kunjungi Toko)</option>
                <option value="Beli Sekarang">Beli Sekarang</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Target Penonton</label>
              <select
                value={targetScope}
                onChange={(e) => setTargetScope(e.target.value as AdTargetScope)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="Sekitar Saya">Sekitar Saya</option>
                <option value="Satu Kota">Satu Kota</option>
                <option value="Seluruh Negara">Seluruh Negara</option>
                <option value="Seluruh Dunia">Seluruh Dunia</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold block mb-1">Target Umur</label>
              <select
                value={targetAgeRange}
                onChange={(e) => setTargetAgeRange(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="18-25">18 – 25 tahun</option>
                <option value="18-45">18 – 45 tahun</option>
                <option value="25-55">25 – 55 tahun</option>
                <option value="Semua Usia">Semua Usia</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Jenis Kelamin</label>
              <select
                value={targetGender}
                onChange={(e) => setTargetGender(e.target.value as AdTargetGender)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="Semua">Semua</option>
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>
          </div>

          {/* Pricing Packages */}
          <div className="space-y-2">
            <label className="text-xs font-semibold block">Pilih Paket Tayang Iklan</label>
            <div className="space-y-2">
              {AD_PACKAGES.map((pkg) => {
                const active = pkg.id === packageId;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setPackageId(pkg.id)}
                    className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">{pkg.name}</span>
                        {pkg.badge && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-bold">
                            {pkg.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Tampil ke {pkg.reach.toLocaleString('id-ID')} orang
                      </p>
                    </div>
                    <span className="font-mono font-bold text-sm text-teal-700 dark:text-teal-400 tabular-nums shrink-0">
                      {formatRupiah(pkg.price)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-gradient-to-r from-teal-600 to-violet-600 hover:opacity-95 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Megaphone className="h-4.5 w-4.5" />
            Bayar &amp; Tayangkan ({formatRupiah(selectedPkg.price)})
          </button>
        </form>
      ) : (
        <div className="space-y-3">
          {myAds.length === 0 ? (
            <div className="p-6 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 space-y-2">
              <Megaphone className="h-7 w-7 mx-auto text-slate-400" />
              <p className="text-sm font-semibold">Belum ada iklan Anda</p>
              <p className="text-xs text-slate-500">
                Pasang iklan pertama Anda untuk menjangkau ribuan pengguna TemanSekitar.
              </p>
            </div>
          ) : (
            myAds.map((ad) => (
              <div
                key={ad.id}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <img
                    src={ad.mediaUrl}
                    alt={ad.title}
                    className="h-16 w-12 rounded-lg object-cover shrink-0 bg-slate-900"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">{ad.title}</span>
                      <span className="px-2 py-0.5 rounded-md bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 text-[10px] font-bold shrink-0">
                        Aktif
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {ad.storeName} · {ad.targetScope}
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                      Tayang s/d {formatDateTimeId(ad.expiresAt)}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700">
                  <div className="text-center">
                    <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                      <Eye className="h-3 w-3" /> Dilihat
                    </p>
                    <p className="font-mono font-bold text-sm tabular-nums">{ad.views.toLocaleString('id-ID')}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                      <MousePointerClick className="h-3 w-3" /> Diklik
                    </p>
                    <p className="font-mono font-bold text-sm tabular-nums">{ad.clicks.toLocaleString('id-ID')}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                      <MessageSquare className="h-3 w-3" /> Chat
                    </p>
                    <p className="font-mono font-bold text-sm tabular-nums">{ad.chats.toLocaleString('id-ID')}</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

interface OwnerDashboardPanelProps {
  extraAdRevenue: number;
  extraPremiumRevenue: number;
  extraPpobFees: number;
  extraPremiumUserCount: number;
}

export function OwnerDashboardPanel({
  extraAdRevenue,
  extraPremiumRevenue,
  extraPpobFees,
  extraPremiumUserCount,
}: OwnerDashboardPanelProps) {
  const adRevenueToday = 1850000 + extraAdRevenue;
  const premiumRevenue = 4250000 + extraPremiumRevenue;
  const ppobRevenue = 3120000 + extraPpobFees;
  const totalRevenue = adRevenueToday + premiumRevenue + ppobRevenue;

  const freeUsers = 12480 - extraPremiumUserCount;
  const premiumUsers = 850 + extraPremiumUserCount;
  const totalUsers = freeUsers + premiumUsers;
  const premiumPct = Math.round((premiumUsers / totalUsers) * 100);

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Ringkasan pendapatan aplikasi TemanSekitar (data contoh demo + transaksi baru Anda hari ini).
      </p>

      <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-teal-900 text-white space-y-1">
        <p className="text-xs text-teal-200 inline-flex items-center gap-1.5">
          <BarChart3 className="h-3.5 w-3.5" /> Total Pendapatan Gabungan
        </p>
        <p className="text-2xl font-mono font-bold tabular-nums">{formatRupiah(totalRevenue)}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 space-y-1">
          <p className="text-xs font-medium text-amber-800 dark:text-amber-300 inline-flex items-center gap-1">
            <Megaphone className="h-3.5 w-3.5" /> Iklan Hari Ini
          </p>
          <p className="font-mono font-bold text-base text-slate-900 dark:text-white tabular-nums">
            {formatRupiah(adRevenueToday)}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-violet-50 dark:bg-violet-950/30 border border-violet-200/80 dark:border-violet-800/50 space-y-1">
          <p className="text-xs font-medium text-violet-800 dark:text-violet-300 inline-flex items-center gap-1">
            <Crown className="h-3.5 w-3.5" /> Premium
          </p>
          <p className="font-mono font-bold text-base text-slate-900 dark:text-white tabular-nums">
            {formatRupiah(premiumRevenue)}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/50 space-y-1">
          <p className="text-xs font-medium text-teal-800 dark:text-teal-300 inline-flex items-center gap-1">
            <Wallet className="h-3.5 w-3.5" /> PPOB
          </p>
          <p className="font-mono font-bold text-base text-slate-900 dark:text-white tabular-nums">
            {formatRupiah(ppobRevenue)}
          </p>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
        <div className="flex items-center justify-between text-sm font-semibold">
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-4 w-4 text-teal-600" /> User Gratis vs Premium
          </span>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {totalUsers.toLocaleString('id-ID')} user
          </span>
        </div>

        <div className="h-3 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden flex">
          <div className="bg-slate-400 dark:bg-slate-500" style={{ width: `${100 - premiumPct}%` }} />
          <div className="bg-gradient-to-r from-violet-600 to-teal-500" style={{ width: `${premiumPct}%` }} />
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <p className="text-slate-500">User Gratis (lihat iklan)</p>
            <p className="font-mono font-bold text-base tabular-nums">{freeUsers.toLocaleString('id-ID')}</p>
          </div>
          <div className="text-right">
            <p className="text-violet-700 dark:text-violet-400">User Premium (bebas iklan)</p>
            <p className="font-mono font-bold text-base text-violet-700 dark:text-violet-400 tabular-nums">
              {premiumUsers.toLocaleString('id-ID')} ({premiumPct}%)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
