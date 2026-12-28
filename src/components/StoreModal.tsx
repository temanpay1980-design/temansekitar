import { useState } from 'react';
import {
  CheckCircle2,
  MapPin,
  MessageSquare,
  ShoppingBag,
  Store,
  X,
} from 'lucide-react';
import type { SponsoredAd } from '../types/app';
import { Avatar } from './Avatar';

interface StoreModalProps {
  ad: SponsoredAd;
  translatedCaption: string;
  onClose: () => void;
  onChatSeller: (ad: SponsoredAd) => void;
}

export function StoreModal({
  ad,
  translatedCaption,
  onClose,
  onChatSeller,
}: StoreModalProps) {
  const [ordered, setOrdered] = useState(false);

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto scrollbar-thin rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="relative h-56 bg-slate-900">
          {ad.mediaKind === 'video' ? (
            <video src={ad.mediaUrl} controls className="w-full h-full object-cover" />
          ) : (
            <img
              src={ad.mediaUrl}
              alt={ad.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-amber-400 text-slate-950 text-[11px] font-bold">
            Bersponsor
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup toko"
            className="absolute top-3 right-3 h-9 w-9 rounded-full bg-black/55 text-white hover:bg-black/75 flex items-center justify-center cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <Avatar name={ad.storeName} src={ad.storeLogoUrl} size="md" ring />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Store className="h-4 w-4 text-teal-600 shrink-0" />
                <h2 className="text-base font-bold truncate">{ad.storeName}</h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                <MapPin className="h-3.5 w-3.5" />
                {ad.storeCity} · {ad.storeCategory}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-lg font-bold leading-snug">{ad.title}</h3>
            {ad.priceLabel && (
              <p className="text-base font-mono font-bold text-teal-700 dark:text-teal-400">
                {ad.priceLabel}
              </p>
            )}
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {translatedCaption}
            </p>
            {ad.promoDetail && (
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                {ad.promoDetail}
              </p>
            )}
          </div>

          {ordered ? (
            <div className="p-4 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 space-y-2 text-center">
              <CheckCircle2 className="h-7 w-7 mx-auto text-teal-600" />
              <p className="text-sm font-bold">Minat Pembelian Terkirim!</p>
              <p className="text-xs">
                Lanjutkan konfirmasi pesanan dan alamat melalui Chat Penjual.
              </p>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onChatSeller(ad)}
              className="h-12 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="h-4 w-4" />
              Chat Penjual
            </button>
            <button
              type="button"
              onClick={() => setOrdered(true)}
              className="h-12 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" />
              {ordered ? 'Dipesan' : 'Beli Sekarang'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
