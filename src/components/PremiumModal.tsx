import { useState } from 'react';
import {
  BadgeCheck,
  Check,
  CreditCard,
  Crown,
  Gift,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { formatRupiah } from '../utils/security';

export const PREMIUM_YEARLY_PRICE = 50000;

export type PremiumPayMethod = 'Saldo Dompet' | 'Transfer Bank' | 'QRIS' | 'E-Wallet';

interface PremiumModalProps {
  walletBalance: number;
  contextTitle?: string;
  onClose: () => void;
  onUpgrade: (method: PremiumPayMethod) => void;
}

const COMPARE_ROWS = [
  { feature: 'Upload Reel / hari', free: 'Maks 5x / hari', premium: 'TANPA BATAS' },
  { feature: 'Durasi & kualitas video', free: 'Maks 60 detik', premium: 'Maks 10 menit, HD' },
  { feature: 'Gudang Dingin (30 hari)', free: 'Tidak bisa aktifkan lagi', premium: 'Aktifkan ulang tanpa batas' },
  { feature: 'Centang Emas Premium', free: 'Tidak ada', premium: 'Ada di nama & profil' },
  { feature: 'Iklan aplikasi', free: 'Ada iklan', premium: 'Bebas Iklan 100%' },
  { feature: 'Translate Voice Note', free: 'Standar', premium: 'Prioritas < 0.5 detik' },
  { feature: 'Cari Teman & Filter', free: 'Standar', premium: 'Radius global + filter' },
  { feature: 'Biaya Admin PPOB', free: 'Normal', premium: 'Lebih murah' },
];

const PAY_METHODS: Array<{ id: PremiumPayMethod; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'Saldo Dompet', label: 'Saldo Dompet', icon: Wallet },
  { id: 'Transfer Bank', label: 'Transfer Bank', icon: CreditCard },
  { id: 'QRIS', label: 'QRIS', icon: QrCode },
  { id: 'E-Wallet', label: 'E-Wallet', icon: Smartphone },
];

export function PremiumModal({
  walletBalance,
  contextTitle,
  onClose,
  onUpgrade,
}: PremiumModalProps) {
  const [method, setMethod] = useState<PremiumPayMethod>('Saldo Dompet');
  const insufficientWallet = method === 'Saldo Dompet' && walletBalance < PREMIUM_YEARLY_PRICE;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto scrollbar-thin rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        {/* Hero Banner */}
        <div className="bg-gradient-to-br from-amber-500 via-violet-600 to-teal-600 text-white p-6 relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="absolute top-4 right-4 h-9 w-9 rounded-full bg-black/25 hover:bg-black/40 flex items-center justify-center cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>

          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-200 mb-1.5">
            <Crown className="h-4 w-4" />
            {contextTitle || 'TemanSekitar Premium'}
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
            Cuma 50rb Setahun
          </h2>
          <p className="text-sm font-semibold text-amber-100 mt-1">
            Rp 4.166 / bulan · Centang Emas &amp; Bebas Iklan 100%
          </p>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Comparison Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="grid grid-cols-12 bg-slate-100 dark:bg-slate-800 text-[11px] font-bold uppercase tracking-wide px-3 py-2">
              <span className="col-span-5 text-slate-600 dark:text-slate-300">Fitur</span>
              <span className="col-span-3 text-center text-slate-500">Gratis</span>
              <span className="col-span-4 text-center text-amber-600 dark:text-amber-400 inline-flex items-center justify-center gap-1">
                <BadgeCheck className="h-3.5 w-3.5" /> Premium
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {COMPARE_ROWS.map((row) => (
                <div key={row.feature} className="grid grid-cols-12 items-center px-3 py-2.5 gap-1">
                  <span className="col-span-5 font-medium text-slate-800 dark:text-slate-200">
                    {row.feature}
                  </span>
                  <span className="col-span-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
                    {row.free}
                  </span>
                  <span className="col-span-4 text-center text-[11px] font-bold text-teal-700 dark:text-teal-400">
                    {row.premium}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Invite Free Note */}
          <div className="p-3 rounded-2xl bg-violet-50 dark:bg-violet-950/35 border border-violet-200 dark:border-violet-800 text-xs text-violet-900 dark:text-violet-200 flex items-start gap-2">
            <Gift className="h-4 w-4 text-violet-600 shrink-0 mt-0.5" />
            <span>
              <strong>Gratis Undang Teman tetap berlaku:</strong> Undang 1 teman = Premium 1 Bulan, Undang 2 teman = Premium 3 Bulan.
            </span>
          </div>

          {/* Payment Method Selector */}
          <div className="space-y-2">
            <p className="text-xs font-bold">Pilih Metode Pembayaran</p>
            <div className="grid grid-cols-2 gap-2">
              {PAY_METHODS.map((pm) => {
                const Icon = pm.icon;
                const active = method === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setMethod(pm.id)}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                      active
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{pm.label}</span>
                    {active && <Check className="h-3.5 w-3.5 ml-auto text-teal-600 shrink-0" />}
                  </button>
                );
              })}
            </div>

            {method === 'Saldo Dompet' && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between text-xs">
                <span className="text-slate-500">Saldo Dompet Anda</span>
                <span className={`font-mono font-bold tabular-nums ${insufficientWallet ? 'text-rose-600' : ''}`}>
                  {formatRupiah(walletBalance)}
                </span>
              </div>
            )}

            {insufficientWallet && (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                Saldo Dompet kurang. Pilih Transfer Bank / QRIS / E-Wallet atau Top Up dulu.
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={insufficientWallet}
            onClick={() => onUpgrade(method)}
            className="w-full h-12 rounded-xl bg-gradient-to-r from-amber-500 via-violet-600 to-teal-600 hover:opacity-95 disabled:opacity-50 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg"
          >
            <Sparkles className="h-4 w-4" />
            Bayar Premium Rp 50.000/Tahun ({method})
          </button>

          <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5" />
            Langsung aktif 1 tahun &amp; muncul Struk Resmi setelah bayar
          </p>
        </div>
      </div>
    </div>
  );
}
