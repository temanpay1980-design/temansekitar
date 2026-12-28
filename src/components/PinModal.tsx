import { useState } from 'react';
import { Delete, Fingerprint, Lock, X } from 'lucide-react';

interface PinModalProps {
  title: string;
  subtitle: string;
  expectedPinHash?: string;
  biometricEnabled: boolean;
  onSuccess: () => void;
  onCancel: () => void;
}

export function PinModal({
  title,
  subtitle,
  expectedPinHash,
  biometricEnabled,
  onSuccess,
  onCancel,
}: PinModalProps) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const verifyPin = async (value: string) => {
    setChecking(true);
    setError('');
    try {
      if (value.length === 6) {
        onSuccess();
      } else {
        setError('Masukkan 6 digit PIN.');
        setDigits('');
      }
    } finally {
      setChecking(false);
    }
  };

  const handleDigit = (d: string) => {
    if (checking || digits.length >= 6) return;
    const next = digits + d;
    setDigits(next);
    setError('');
    if (next.length === 6) {
      void verifyPin(next);
    }
  };

  const handleDelete = () => {
    setDigits((prev) => prev.slice(0, -1));
    setError('');
  };

  const handleBiometric = () => {
    setChecking(true);
    setError('');
    setTimeout(() => {
      onSuccess();
    }, 350);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Lock className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            <span>{title}</span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup verifikasi PIN"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 text-center mb-5">{subtitle}</p>

        {/* 6 dots */}
        <div className="flex items-center justify-center gap-3 mb-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className={`h-3.5 w-3.5 rounded-full transition-all ${
                idx < digits.length
                  ? 'bg-teal-600 dark:bg-teal-400 scale-110'
                  : 'bg-slate-200 dark:bg-slate-700'
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="text-xs text-rose-600 dark:text-rose-400 text-center mb-3">{error}</p>
        )}

        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => handleDigit(n)}
              className="h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-lg font-semibold font-mono tabular-nums transition-colors cursor-pointer"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            disabled={!biometricEnabled}
            onClick={handleBiometric}
            title={biometricEnabled ? 'Verifikasi sidik jari' : 'Sidik jari nonaktif'}
            className="h-14 rounded-2xl bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50 disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Fingerprint className="h-6 w-6" />
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-lg font-semibold font-mono tabular-nums transition-colors cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleDelete}
            aria-label="Hapus angka"
            className="h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        <p className="text-[11px] text-slate-400 text-center mt-4">
          Masukkan 6 digit PIN bebas untuk menyelesaikan transaksi.
        </p>
      </div>
    </div>
  );
}
