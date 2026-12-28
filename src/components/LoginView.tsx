import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Globe,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Moon,
  ShieldCheck,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { INDONESIA_REGIONS, IMG_KENJI, IMG_RINA, IMG_TARIQ } from '../data/catalog';
import { NATIONAL_LANGUAGES } from '../data/languages';
import type { Gender, UserProfile } from '../types/app';
import { moderateMedia } from '../utils/api';
import { fileToBase64, generateInviteCode, sha256Hex } from '../utils/security';

interface LoginViewProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  invitedByCode?: string;
  onComplete: (profile: UserProfile) => void;
  findExistingProfile?: (email: string) => UserProfile | null;
  onQuickEnter?: (tab: 'chat' | 'nearby') => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function LoginView({
  theme,
  onToggleTheme,
  invitedByCode,
  onComplete,
  findExistingProfile,
  onQuickEnter,
}: LoginViewProps) {
  const [step, setStep] = useState<'email' | 'otp' | 'profile'>('email');
  const [email, setEmail] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendTimer, setResendTimer] = useState(0);
  const [otpToast, setOtpToast] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Profile fields
  const [name, setName] = useState('');
  const [optionalPhone, setOptionalPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarStatus, setAvatarStatus] = useState('');
  const [birthDate, setBirthDate] = useState('1998-05-14');
  const [gender, setGender] = useState<Gender>('Laki-laki');
  const [country, setCountry] = useState('Indonesia');
  const [province, setProvince] = useState('DKI Jakarta');
  const [city, setCity] = useState('Jakarta Selatan');
  const [primaryLanguageCode, setPrimaryLanguageCode] = useState('id');
  const [pin, setPin] = useState('123456');
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'granted' | 'denied'>('idle');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({ lat: -6.2297, lng: 106.8295 });

  const fileRef = useRef<HTMLInputElement>(null);
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const toastTimerRef = useRef<number | null>(null);

  const provinceList = Object.keys(INDONESIA_REGIONS);
  const cityList = INDONESIA_REGIONS[province] || ['Jakarta Selatan'];

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = window.setInterval(() => {
      setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [resendTimer]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const issueDemoOtp = () => {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setGeneratedOtp(code);
    setOtpDigits(['', '', '', '', '', '']);
    setResendTimer(60);
    setOtpToast(`Kode OTP Demo: ${code}`);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setOtpToast(null);
    }, 15000);
    window.setTimeout(() => {
      otpInputRefs.current[0]?.focus();
    }, 50);
  };

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('Alamat email tidak valid. Contoh yang benar: nama@gmail.com');
      return;
    }
    setEmail(cleanEmail);
    setError('');
    issueDemoOtp();
    setStep('otp');
  };

  const handleResendOtp = () => {
    if (resendTimer > 0) return;
    setError('');
    issueDemoOtp();
  };

  const handleOtpBoxChange = (idx: number, raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '');
    if (!digitsOnly) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[idx] = '';
        return next;
      });
      return;
    }

    // Handle paste of multiple digits
    if (digitsOnly.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < digitsOnly.length && idx + i < 6; i++) {
        next[idx + i] = digitsOnly[i];
      }
      setOtpDigits(next);
      setError('');
      const focusIdx = Math.min(5, idx + digitsOnly.length);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }

    setOtpDigits((prev) => {
      const next = [...prev];
      next[idx] = digitsOnly;
      return next;
    });
    setError('');
    if (idx < 5) {
      otpInputRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      otpInputRefs.current[idx - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    setError('');
    otpInputRefs.current[Math.min(5, pasted.length - 1)]?.focus();
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const entered = otpDigits.join('');
    if (entered.length !== 6 || entered !== generatedOtp) {
      setError('Kode OTP salah, coba lagi');
      return;
    }
    setError('');
    setOtpToast(null);

    // If this email already completed profile previously, go directly to Beranda Chat
    const existing = findExistingProfile?.(email);
    if (existing) {
      onComplete({ ...existing, email });
      return;
    }
    setStep('profile');
  };

  const handlePickAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError('');
    setAvatarStatus('Memindai keamanan foto...');
    try {
      const { dataUrl, base64, mimeType } = await fileToBase64(file);
      const check = await moderateMedia(base64, mimeType);
      if (!check.allowed) {
        setAvatarStatus('');
        setError(`Foto profil ditolak: ${check.reason} (${check.category})`);
        return;
      }
      setAvatarUrl(dataUrl);
      setAvatarStatus('Foto aman & terverifikasi.');
    } catch {
      setAvatarStatus('');
      setError('Gagal memindai foto profil. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('denied');
      return;
    }
    setGpsStatus('loading');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsStatus('granted');
      },
      () => {
        setGpsStatus('denied');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleFinishProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      setError('PIN transaksi wajib terdiri dari 6 angka.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const pinHash = await sha256Hex(pin);
      const newProfile: UserProfile = {
        id: 'me',
        email,
        phone: optionalPhone.trim(),
        name: name.trim(),
        avatarUrl,
        birthDate,
        gender,
        country,
        province: country === 'Indonesia' ? province : 'Pusat',
        city: city.trim() || 'Jakarta Selatan',
        primaryLanguageCode,
        lat: coords.lat,
        lng: coords.lng,
        hideExactLocation: false,
        gpsGranted: gpsStatus === 'granted',
        pinHash,
        biometricEnabled: true,
        inviteCode: generateInviteCode(name),
        invitedByCode,
        premiumUntil: invitedByCode
          ? new Date(Date.now() + 30 * 86400_000).toISOString()
          : null,
        premiumSource: invitedByCode ? 'Bonus Kode Undangan' : undefined,
        moderationWarnings: 0,
        isPermanentlyBanned: false,
        bio: 'Hai! Saya menggunakan TemanSekitar.',
        createdAt: new Date().toISOString(),
      };
      onComplete(newProfile);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Demo OTP Toast Pop-up at the top */}
      {otpToast && (
        <div
          role="alert"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-3 shadow-xl flex items-center justify-between gap-3 border border-teal-500/40"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Mail className="h-4 w-4 text-teal-400 dark:text-teal-600 shrink-0" />
            <span className="text-sm font-semibold font-mono tabular-nums truncate">
              {otpToast}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOtpToast(null)}
            aria-label="Tutup notifikasi OTP"
            className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <header className="w-full max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
        <span className="text-xl font-bold tracking-tight text-teal-700 dark:text-teal-400 whitespace-nowrap">
          TemanSekitar
        </span>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Ganti tema tampilan"
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-6 lg:py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left brand & value column */}
        <section className="lg:col-span-6 space-y-6">
          <div className="space-y-4">
            <p className="text-sm font-medium text-violet-700 dark:text-violet-400">
              Terhubung lintas bahasa · Terjamin keamanannya
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.15] [text-wrap:balance]">
              Ngobrol ke seluruh dunia, cari teman sekitar, dan bayar tagihan dari satu aplikasi.
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
              Pesan teks dan voice note otomatis diterjemahkan ke 100+ bahasa nasional penerima. Lengkap dengan dompet PPOB, transfer semua bank Indonesia, struk digital, dan moderasi konten otomatis.
            </p>
            {onQuickEnter && (
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onQuickEnter('chat')}
                  className="min-h-[44px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Mulai Chat Sekarang
                </button>
                <button
                  type="button"
                  onClick={() => onQuickEnter('nearby')}
                  className="min-h-[44px] px-5 rounded-xl border border-teal-600/40 dark:border-teal-400/40 bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-sm font-semibold transition-colors cursor-pointer"
                >
                  Coba Cari Teman
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3">
              <Globe className="h-5 w-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold">Translate 100+ Bahasa</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Teks &amp; suara diterjemahkan otomatis ke bahasa utama Anda.
                </p>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3">
              <Wallet className="h-5 w-5 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold">PPOB &amp; Transfer Bank</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Struk digital resmi siap dibagikan, disimpan, dan dicetak thermal.
                </p>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3">
              <MessageSquare className="h-5 w-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold">Chat &amp; Status 24 Jam</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Pesan pribadi, grup, panggilan suara/video, dan enkripsi.
                </p>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold">Filter Konten Otomatis</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Blokir kata kasar, pornografi, kekerasan, penipuan, dan SARA.
                </p>
              </div>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-4 pt-2">
            <div className="flex -space-x-2.5">
              {[IMG_RINA, IMG_KENJI, IMG_TARIQ].map((img, i) => (
                <img
                  key={i}
                  src={img}
                  alt="Pengguna TemanSekitar"
                  referrerPolicy="no-referrer"
                  className="h-10 w-10 rounded-full object-cover ring-2 ring-slate-50 dark:ring-[#0B1120]"
                />
              ))}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Jakarta · Tokyo · Riyadh · Seoul — satu percakapan tanpa batas bahasa
            </p>
          </div>
        </section>

        {/* Right authentication card */}
        <section className="lg:col-span-6 w-full max-w-md lg:max-w-lg mx-auto">
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
            {invitedByCode && (
              <div className="mb-5 p-3 rounded-xl bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 text-xs text-violet-800 dark:text-violet-200">
                Anda diundang dengan kode <span className="font-mono font-semibold">{invitedByCode}</span>. Selesaikan pendaftaran untuk mengaktifkan bonus Premium.
              </div>
            )}

            {/* Step indicator */}
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-6">
              <span className={step === 'email' ? 'text-teal-700 dark:text-teal-400 font-semibold' : ''}>
                1. Email
              </span>
              <span aria-hidden="true">·</span>
              <span className={step === 'otp' ? 'text-teal-700 dark:text-teal-400 font-semibold' : ''}>
                2. Verifikasi OTP
              </span>
              <span aria-hidden="true">·</span>
              <span className={step === 'profile' ? 'text-teal-700 dark:text-teal-400 font-semibold' : ''}>
                3. Lengkapi Profil
              </span>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            {step === 'email' && (
              <form onSubmit={handleSendOtp} noValidate className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold tracking-tight">Masuk atau Daftar</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Masukkan email aktif Anda untuk menerima kode OTP 6 digit.
                  </p>
                </div>

                <div className="space-y-2">
                  <label htmlFor="login-email" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Alamat Email
                  </label>
                  <div className="relative">
                    <Mail className="h-4.5 w-4.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="contoh: nama@gmail.com"
                      className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full h-12 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  Kirim Kode OTP ke Email
                </button>

                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Dengan melanjutkan, Anda menyetujui kebijakan keamanan anti-pornografi, anti-penipuan, dan moderasi konten otomatis TemanSekitar.
                </p>
              </form>
            )}

            {step === 'otp' && (
              <form onSubmit={handleVerifyOtp} className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold tracking-tight">Cek Email Kamu</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Kode 6 digit sudah dikirim ke{' '}
                    <span className="font-medium text-slate-900 dark:text-slate-100 break-all">
                      {email}
                    </span>
                    . Cek Inbox / Spam.
                  </p>
                </div>

                {/* 6 individual OTP boxes */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    Masukkan 6 Digit Kode OTP
                  </label>
                  <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpInputRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        aria-label={`Digit OTP ke-${idx + 1}`}
                        value={digit}
                        onChange={(e) => handleOtpBoxChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        onPaste={handleOtpPaste}
                        className="h-12 sm:h-14 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center text-lg sm:text-xl font-mono font-bold tabular-nums focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('email');
                      setError('');
                    }}
                    className="text-slate-600 dark:text-slate-400 hover:underline font-medium cursor-pointer"
                  >
                    Ubah Email
                  </button>

                  <button
                    type="button"
                    disabled={resendTimer > 0}
                    onClick={handleResendOtp}
                    className={`font-semibold ${
                      resendTimer > 0
                        ? 'text-slate-400 cursor-not-allowed'
                        : 'text-teal-700 dark:text-teal-400 hover:underline cursor-pointer'
                    }`}
                  >
                    {resendTimer > 0
                      ? `Kirim Ulang Kode (${resendTimer} dtk)`
                      : 'Kirim Ulang Kode'}
                  </button>
                </div>

                <button
                  type="submit"
                  className="w-full h-12 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  Verifikasi &amp; Masuk
                </button>
              </form>
            )}

            {step === 'profile' && (
              <form onSubmit={handleFinishProfile} className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold tracking-tight">Lengkapi Profil</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Email terverifikasi: <span className="font-medium text-teal-700 dark:text-teal-400">{email}</span>
                  </p>
                </div>

                {/* Avatar upload with AI moderation */}
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="h-16 w-16 rounded-full bg-slate-100 dark:bg-slate-800 border border-dashed border-slate-300 dark:border-slate-600 flex items-center justify-center overflow-hidden hover:border-teal-500 transition-colors cursor-pointer shrink-0"
                    title="Unggah foto profil"
                  >
                    {avatarUrl ? (
                      <img src={avatarUrl} alt="Foto profil" className="h-full w-full object-cover" />
                    ) : (
                      <Camera className="h-6 w-6 text-slate-400" />
                    )}
                  </button>
                  <input ref={fileRef} type="file" accept="image/*" onChange={handlePickAvatar} className="hidden" />
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="text-sm font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      Unggah Foto Profil
                    </button>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {avatarStatus || 'Difilter otomatis dari konten terlarang.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Nama Lengkap</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Contoh: Budi Santoso"
                      required
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:ring-2 focus:ring-teal-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Nomor HP <span className="font-normal text-slate-400">(opsional)</span>
                    </label>
                    <input
                      type="tel"
                      value={optionalPhone}
                      onChange={(e) => setOptionalPhone(e.target.value)}
                      placeholder="Contoh: +6281234567890"
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono tabular-nums focus:ring-2 focus:ring-teal-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Tanggal Lahir</label>
                    <input
                      type="date"
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Jenis Kelamin</label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as Gender)}
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    >
                      <option value="Laki-laki">Laki-laki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Negara</label>
                    <input
                      type="text"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Provinsi</label>
                    <select
                      value={province}
                      onChange={(e) => {
                        const nextProv = e.target.value;
                        setProvince(nextProv);
                        setCity(INDONESIA_REGIONS[nextProv]?.[0] || '');
                      }}
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    >
                      {provinceList.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Kota</label>
                    {country === 'Indonesia' ? (
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                      >
                        {cityList.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                      />
                    )}
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Bahasa Utama (106 Bahasa)</label>
                    <select
                      value={primaryLanguageCode}
                      onChange={(e) => setPrimaryLanguageCode(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                    >
                      {NATIONAL_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.nameId} ({l.nativeName})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-1">
                      <Lock className="h-3.5 w-3.5" /> PIN Transaksi Dompet (6 Digit)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      required
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono tracking-widest tabular-nums"
                    />
                  </div>
                </div>

                {/* GPS permission button */}
                <button
                  type="button"
                  onClick={handleRequestGps}
                  className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between text-xs font-medium hover:border-teal-500 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                    {gpsStatus === 'granted'
                      ? 'Lokasi GPS Aktif'
                      : gpsStatus === 'loading'
                      ? 'Meminta izin lokasi GPS...'
                      : gpsStatus === 'denied'
                      ? 'GPS tidak aktif (pakai lokasi kota)'
                      : 'Aktifkan Izin Lokasi GPS Otomatis'}
                  </span>
                  {gpsStatus === 'granted' && <Check className="h-4 w-4 text-emerald-600" />}
                </button>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Masuk ke TemanSekitar
                </button>
              </form>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
