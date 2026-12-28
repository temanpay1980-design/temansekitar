import { useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Download,
  RotateCcw,
  Snowflake,
  Trash2,
} from 'lucide-react';
import type { StatusItem } from '../types/app';

interface ColdStorageViewProps {
  archivedReels: StatusItem[];
  isPremium: boolean;
  onReactivateReel: (reelId: string) => void;
  onDeleteReel: (reelId: string) => void;
  onRequirePremium: (reasonTitle: string) => void;
}

export function ColdStorageView({
  archivedReels,
  isPremium,
  onReactivateReel,
  onDeleteReel,
  onRequirePremium,
}: ColdStorageViewProps) {
  const [feedback, setFeedback] = useState('');

  const handleDownload = (item: StatusItem) => {
    if (item.mediaUrl) {
      const a = document.createElement('a');
      a.href = item.mediaUrl;
      a.download = `Reel-${item.id}.jpg`;
      a.click();
    }
    setFeedback(`Reel "${item.caption.slice(0, 28)}..." diunduh ke perangkat.`);
    window.setTimeout(() => setFeedback(''), 3000);
  };

  const handleReactivate = (item: StatusItem) => {
    if (!isPremium) {
      onRequirePremium('Fitur Premium - Upgrade 50rb/Tahun');
      return;
    }
    onReactivateReel(item.id);
    setFeedback('Reel diaktifkan kembali selama 30 hari di feed publik!');
    window.setTimeout(() => setFeedback(''), 3000);
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800 flex items-start gap-3">
        <div className="h-9 w-9 rounded-xl bg-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
          <Snowflake className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-bold text-sky-900 dark:text-sky-200">
            Arsip Otomatis 30 Hari
          </p>
          <p className="text-xs text-sky-800/90 dark:text-sky-300/90 leading-relaxed">
            Reel lebih dari 1 bulan disimpan aman di gudang dingin agar aplikasi tetap ringan dan cepat.
          </p>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs font-semibold text-teal-800 dark:text-teal-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {archivedReels.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 space-y-2">
          <Snowflake className="h-8 w-8 mx-auto text-sky-400" />
          <p className="text-sm font-semibold">Gudang Dingin Kosong</p>
          <p className="text-xs text-slate-500">
            Reel Anda yang berumur lebih dari 30 hari akan otomatis tersimpan di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {archivedReels.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
            >
              <div className="flex gap-3">
                <div className="h-24 w-16 rounded-xl overflow-hidden bg-slate-900 shrink-0 relative">
                  {item.kind === 'image' && item.mediaUrl ? (
                    <img
                      src={item.mediaUrl}
                      alt={item.caption}
                      className="w-full h-full object-cover"
                    />
                  ) : item.kind === 'video' && item.mediaUrl ? (
                    <video src={item.mediaUrl} className="w-full h-full object-cover" />
                  ) : (
                    <div
                      style={{ backgroundColor: item.bgColor || '#0D9488' }}
                      className="w-full h-full flex items-center justify-center p-1 text-[9px] text-white text-center font-semibold"
                    >
                      {item.caption.slice(0, 24)}
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                    <Snowflake className="h-3 w-3" />
                    {item.archivedLabel || 'Diarsipkan 2 bulan lalu - Gudang Dingin'}
                  </span>
                  <p className="text-sm font-semibold line-clamp-2">{item.caption}</p>
                  <p className="text-[11px] text-slate-500">
                    {item.likes} suka · {item.comments?.length || 0} komentar
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => handleDownload(item)}
                  className="h-9 rounded-lg border border-slate-300 dark:border-slate-600 text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => handleReactivate(item)}
                  className={`h-9 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                    isPremium
                      ? 'bg-teal-600 hover:bg-teal-700 text-white'
                      : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                  }`}
                >
                  {isPremium ? <RotateCcw className="h-3.5 w-3.5" /> : <Crown className="h-3.5 w-3.5" />}
                  Aktifkan Lagi
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteReel(item.id);
                    setFeedback('Reel dihapus permanen dari Gudang Dingin.');
                    window.setTimeout(() => setFeedback(''), 2500);
                  }}
                  className="h-9 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-rose-100 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Hapus
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
