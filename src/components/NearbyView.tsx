import { useMemo, useState } from 'react';
import {
  Ban,
  Eye,
  EyeOff,
  Flag,
  LayoutGrid,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  Search,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { FriendContact, UserProfile } from '../types/app';
import { calculateDistanceKm, formatDistanceLabel } from '../utils/security';
import { Avatar } from './Avatar';

interface NearbyViewProps {
  profile: UserProfile;
  contacts: FriendContact[];
  onToggleHideLocation: () => void;
  onAddFriend: (contactId: string) => void;
  onOpenChat: (contactId: string) => void;
  onReportOrBlock: (contactId: string, action: 'report' | 'block') => void;
}

type MainScope = 'nearby' | 'city' | 'country' | 'world';
type DistanceKm = 1 | 5 | 10 | 50;

export function NearbyView({
  profile,
  contacts,
  onToggleHideLocation,
  onAddFriend,
  onOpenChat,
  onReportOrBlock,
}: NearbyViewProps) {
  const [scope, setScope] = useState<MainScope>('world');
  const [radiusKm, setRadiusKm] = useState<DistanceKm>(50);
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'map'>('cards');
  const [selectedProfile, setSelectedProfile] = useState<FriendContact | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts
      .filter((c) => !c.isGroup && !c.isBlocked)
      .map((c) => ({
        ...c,
        distanceKm: calculateDistanceKm(profile.lat, profile.lng, c.lat, c.lng),
      }))
      .filter((c) => {
        if (q) {
          const hit =
            c.name.toLowerCase().includes(q) ||
            c.city.toLowerCase().includes(q) ||
            c.country.toLowerCase().includes(q) ||
            c.primaryLanguageNameId.toLowerCase().includes(q);
          if (!hit) return false;
        }
        switch (scope) {
          case 'nearby':
            return c.distanceKm <= radiusKm;
          case 'city':
            return c.city.toLowerCase() === profile.city.toLowerCase();
          case 'country':
            return c.country.toLowerCase() === profile.country.toLowerCase();
          case 'world':
          default:
            return true;
        }
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [contacts, profile, scope, radiusKm, query]);

  const projectPoint = (lat: number, lng: number) => {
    const x = ((lng + 180) / 360) * 100;
    const y = ((90 - lat) / 180) * 100;
    return { x: Math.min(94, Math.max(6, x)), y: Math.min(88, Math.max(12, y)) };
  };

  return (
    <div className="h-full overflow-y-auto scrollbar-thin bg-slate-50 dark:bg-[#0B1120] p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Cari Teman</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {filtered.length} orang ditemukan
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onToggleHideLocation}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium inline-flex items-center gap-1.5 hover:border-teal-500 transition-colors cursor-pointer"
            >
              {profile.hideExactLocation ? (
                <>
                  <EyeOff className="h-4 w-4 text-violet-600" /> Hanya Kota
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4 text-teal-600" /> Jarak Presisi
                </>
              )}
            </button>
            <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Kartu
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'map'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" /> Peta
              </button>
            </div>
          </div>
        </header>

        {/* Search & Filter buttons */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3.5">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama, kota, negara, atau bahasa..."
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'nearby', label: 'Sekitar Saya' },
                { id: 'city', label: 'Satu Kota' },
                { id: 'country', label: 'Seluruh Negara' },
                { id: 'world', label: 'Seluruh Dunia' },
              ] as Array<{ id: MainScope; label: string }>
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setScope(btn.id)}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                  scope === btn.id
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {/* Distance filter buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-slate-500 font-medium">Jarak:</span>
            {([1, 5, 10, 50] as DistanceKm[]).map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => {
                  setScope('nearby');
                  setRadiusKm(km);
                }}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold font-mono cursor-pointer transition-colors ${
                  scope === 'nearby' && radiusKm === km
                    ? 'bg-violet-600 text-white'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-teal-500'
                }`}
              >
                {km} km
              </button>
            ))}
          </div>
        </section>

        {viewMode === 'map' ? (
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 overflow-hidden">
            <div className="relative h-[400px] rounded-2xl bg-gradient-to-br from-teal-950 via-slate-900 to-violet-950 overflow-hidden">
              <div
                style={{
                  left: `${projectPoint(profile.lat, profile.lng).x}%`,
                  top: `${projectPoint(profile.lat, profile.lng).y}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center"
              >
                <span className="h-4 w-4 rounded-full bg-teal-400 ring-4 ring-teal-400/30" />
                <span className="mt-1 px-2 py-0.5 rounded bg-black/70 text-[10px] font-semibold text-white whitespace-nowrap">
                  Kamu ({profile.city})
                </span>
              </div>

              {filtered.map((c) => {
                const pt = projectPoint(c.lat, c.lng);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedProfile(c)}
                    style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-10 cursor-pointer flex flex-col items-center"
                  >
                    <div className="ring-2 ring-white rounded-full shadow-lg">
                      <Avatar name={c.name} src={c.avatarUrl} size="sm" isOnline={c.isOnline} />
                    </div>
                    <span className="mt-1 px-2 py-0.5 rounded bg-black/75 text-[10px] font-medium text-white whitespace-nowrap">
                      {c.name}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-500 mt-3 flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-teal-600" />
              Ketuk avatar di peta untuk melihat profil atau mulai chat.
            </p>
          </section>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center">
            <p className="text-sm font-medium">Belum ada teman dalam jarak {radiusKm} km.</p>
            <button
              type="button"
              onClick={() => setScope('world')}
              className="mt-3 min-h-[40px] px-4 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
            >
              Tampilkan Seluruh Dunia
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((c) => (
              <article
                key={c.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setSelectedProfile(c)}
                    className="flex items-start gap-3.5 text-left w-full cursor-pointer"
                  >
                    <Avatar name={c.name} src={c.avatarUrl} size="lg" isOnline={c.isOnline} />
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold text-base truncate">{c.name}</h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {c.age} thn · {c.city}, {c.country}
                      </p>
                      <div className="flex items-center gap-2 mt-1 text-xs">
                        <span className="text-teal-700 dark:text-teal-400 font-medium">
                          {formatDistanceLabel(c.distanceKm, c.hideExactLocation, c.city)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-medium ${c.isOnline ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                          {c.isOnline ? 'Online' : 'Offline'}
                        </span>
                      </div>
                    </div>
                  </button>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {c.primaryLanguageNameId}
                  </p>
                </div>

                {/* 2 Active Buttons: Chat & Tambah Teman */}
                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onOpenChat(c.id)}
                    className="min-h-[42px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="h-3.5 w-3.5" /> Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddFriend(c.id)}
                    className={`min-h-[42px] px-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      c.friendRequestSent || c.isFriend
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {c.friendRequestSent ? (
                      <>
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Permintaan Terkirim</span>
                      </>
                    ) : c.isFriend ? (
                      <>
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>Berteman</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3.5 w-3.5 shrink-0" />
                        <span>Tambah Teman</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {selectedProfile && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <Avatar name={selectedProfile.name} src={selectedProfile.avatarUrl} size="lg" isOnline={selectedProfile.isOnline} />
                <div>
                  <h3 className="font-bold text-lg">{selectedProfile.name}</h3>
                  <p className="text-xs text-slate-500">{selectedProfile.city}, {selectedProfile.country}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">{selectedProfile.bio}</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const id = selectedProfile.id;
                  setSelectedProfile(null);
                  onOpenChat(id);
                }}
                className="h-11 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                Mulai Chat
              </button>
              <button
                type="button"
                onClick={() => {
                  onAddFriend(selectedProfile.id);
                  setSelectedProfile(null);
                }}
                className="h-11 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold cursor-pointer"
              >
                {selectedProfile.friendRequestSent ? 'Permintaan Terkirim' : 'Tambah Teman'}
              </button>
            </div>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  onReportOrBlock(selectedProfile.id, 'report');
                  setSelectedProfile(null);
                }}
                className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-medium cursor-pointer"
              >
                <Flag className="h-3.5 w-3.5" /> Laporkan
              </button>
              <button
                type="button"
                onClick={() => {
                  onReportOrBlock(selectedProfile.id, 'block');
                  setSelectedProfile(null);
                }}
                className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-medium cursor-pointer"
              >
                <Ban className="h-3.5 w-3.5" /> Blokir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
