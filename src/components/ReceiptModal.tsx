import { useState } from 'react';
import { CheckCircle2, Copy, Download, Printer, Share2, X } from 'lucide-react';
import type { FriendContact, SponsoredAd, WalletTransaction } from '../types/app';
import {
  buildReceiptShareText,
  downloadReceiptAsJpg,
  formatDateTimeId,
  formatRupiah,
  printThermalReceipt,
} from '../utils/security';

interface ReceiptModalProps {
  tx: WalletTransaction;
  contacts: FriendContact[];
  isPremium?: boolean;
  ad?: SponsoredAd | null;
  onClose: () => void;
  onShareToChat: (contactId: string, tx: WalletTransaction) => void;
  onOpenAd?: (ad: SponsoredAd) => void;
  onOpenPremiumModal?: () => void;
}

export function ReceiptModal({
  tx,
  contacts,
  isPremium = false,
  ad,
  onClose,
  onShareToChat,
  onOpenAd,
  onOpenPremiumModal,
}: ReceiptModalProps) {
  const [feedback, setFeedback] = useState('');
  const [showSharePicker, setShowSharePicker] = useState(false);

  const shareText = buildReceiptShareText(tx);

  const handleShareExternal = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Struk TemanSekitar ${tx.id}`,
          text: shareText,
        });
        setFeedback('Struk berhasil dibagikan.');
        return;
      } catch {
        // User dismissed share sheet — fall through to chat picker
      }
    }
    setShowSharePicker((v) => !v);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setFeedback('Rincian struk disalin ke papan klip.');
    } catch {
      setFeedback('Gagal menyalin struk.');
    }
  };

  const handleSave = () => {
    downloadReceiptAsJpg(tx);
    setFeedback('Struk tersimpan ke galeri');
  };

  const handlePrint = async () => {
    setFeedback('Mencetak struk...');
    await printThermalReceipt(tx);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto scrollbar-thin rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Bukti Transaksi Resmi
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup struk"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Printable thermal receipt area */}
        <div id="thermal-receipt-print" className="mx-5 my-2 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
          <div className="bg-gradient-to-r from-teal-600 to-violet-600 text-white px-5 py-5 text-center">
            <p className="text-lg font-bold tracking-tight">TemanSekitar</p>
            <p className="text-xs opacity-90 mt-0.5">Struk Digital Resmi</p>
            <div className="inline-flex items-center gap-1.5 mt-3 text-sm font-semibold">
              <CheckCircle2 className="h-4 w-4" />
              <span>{tx.status}</span>
            </div>
          </div>

          <div className="p-5 space-y-3 text-sm">
            <Row label="Tanggal & Jam" value={formatDateTimeId(tx.createdAt)} mono />
            <Row label="ID Transaksi" value={tx.id} mono />
            <Row label="Layanan" value={`${tx.category} · ${tx.providerName}`} />

            <div className="border-t border-dashed border-slate-200 dark:border-slate-800 my-2" />

            <Row label="Pengirim" value={tx.senderName} />
            <Row label="Penerima" value={tx.recipientName} />
            <Row label="Nomor Tujuan" value={tx.targetNumber} mono />

            {tx.tokenCode && (
              <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-center">
                <p className="text-xs font-medium text-teal-800 dark:text-teal-300">Kode Token PLN</p>
                <p className="font-mono text-base font-bold tracking-wider text-slate-900 dark:text-white mt-1 tabular-nums">
                  {tx.tokenCode}
                </p>
              </div>
            )}

            <div className="border-t border-dashed border-slate-200 dark:border-slate-800 my-2" />

            <Row label="Nominal" value={formatRupiah(tx.amount)} mono />
            <Row
              label="Biaya Admin"
              value={tx.adminFee === 0 ? 'GRATIS' : formatRupiah(tx.adminFee)}
              mono
            />

            <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
              <span className="font-bold text-base">Total</span>
              <span className="font-mono font-bold text-lg text-teal-700 dark:text-teal-400 tabular-nums">
                {formatRupiah(tx.total)}
              </span>
            </div>
          </div>
        </div>

        {feedback && (
          <p className="mx-5 mt-2 text-xs text-center text-teal-700 dark:text-teal-400 font-medium">
            {feedback}
          </p>
        )}

        {/* 3 required actions: BAGIKAN, SIMPAN, PRINT */}
        <div className="p-5 space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleShareExternal}
              className="min-h-[48px] px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
            >
              <Share2 className="h-4 w-4" />
              <span>BAGIKAN</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[48px] px-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>SIMPAN</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[48px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>PRINT</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => setShowSharePicker((v) => !v)}
              className="text-teal-700 dark:text-teal-400 font-medium hover:underline cursor-pointer"
            >
              Kirim ke Chat TemanSekitar
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              Salin teks
            </button>
          </div>

          {showSharePicker && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Pilih chat tujuan:</p>
              <div className="flex flex-wrap gap-2">
                {contacts
                  .filter((c) => !c.isBlocked)
                  .slice(0, 5)
                  .map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onShareToChat(c.id, tx);
                        setFeedback(`Struk dikirim ke ${c.name}.`);
                        setShowSharePicker(false);
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-100 dark:hover:bg-teal-900/40 text-xs font-medium cursor-pointer"
                    >
                      {c.name}
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* Sponsored Ad below PPOB receipt (FREE users only, never on Premium purchase receipt) */}
          {!isPremium && ad && tx.category !== 'Langganan Premium' && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="p-3 rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-center gap-3">
                <img
                  src={ad.mediaUrl}
                  alt={ad.storeName}
                  className="h-12 w-12 rounded-xl object-cover shrink-0 bg-slate-900"
                />
                <button
                  type="button"
                  onClick={() => onOpenAd?.(ad)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <span className="inline-block px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-bold mb-0.5">
                    Bersponsor
                  </span>
                  <p className="text-xs font-bold truncate">{ad.title}</p>
                  <p className="text-[10px] text-teal-700 dark:text-teal-400 font-semibold mt-0.5">
                    {ad.ctaLabel} →
                  </p>
                </button>
                {onOpenPremiumModal && (
                  <button
                    type="button"
                    onClick={onOpenPremiumModal}
                    className="px-2 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Hilangkan Iklan
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
      <span className={`text-right font-medium text-slate-900 dark:text-slate-100 break-all ${mono ? 'font-mono tabular-nums text-[13px]' : ''}`}>
        {value}
      </span>
    </div>
  );
}
