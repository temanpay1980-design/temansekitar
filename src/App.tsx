import { useEffect, useState } from 'react';
import {
  CircleDashed,
  Compass,
  MessageSquare,
  Moon,
  Sun,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { Avatar } from './components/Avatar';
import { CallModal, type CallEndPayload } from './components/CallModal';
import { ChatView } from './components/ChatView';
import { LoginView } from './components/LoginView';
import { NearbyView } from './components/NearbyView';
import { PinModal } from './components/PinModal';
import { PREMIUM_YEARLY_PRICE, PremiumModal, type PremiumPayMethod } from './components/PremiumModal';
import { ProfileView } from './components/ProfileView';
import { ReceiptModal } from './components/ReceiptModal';
import { StatusView } from './components/StatusView';
import { StoreModal } from './components/StoreModal';
import { WalletView } from './components/WalletView';
import {
  INITIAL_ADS,
  INITIAL_CONTACTS,
  INITIAL_INVITES,
  INITIAL_MESSAGES,
  INITIAL_STATUSES,
  INITIAL_THREADS,
  INITIAL_TRANSACTIONS,
} from './data/catalog';
import { getLanguageByCode } from './data/languages';
import { lookupOfflineTranslation } from './data/offlineTranslateCache';
import type {
  AppPersistedState,
  ChatMessage,
  FriendContact,
  InviteRecord,
  SponsoredAd,
  StatusItem,
  TabId,
  UserProfile,
  WalletTransaction,
} from './types/app';
import {
  encryptMessageSignature,
  formatRupiah,
  generateInviteCode,
  generateTxId,
  sha256Hex,
} from './utils/security';

const STORAGE_KEY = 'temansekitar_state_v4';
const ACCOUNTS_KEY = 'temansekitar_accounts_v1';

function getSavedAccount(email: string): UserProfile | null {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, UserProfile>;
    return map[email.trim().toLowerCase()] || null;
  } catch {
    return null;
  }
}

function saveAccountByEmail(profile: UserProfile) {
  if (!profile.email) return;
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, UserProfile>) : {};
    map[profile.email.trim().toLowerCase()] = profile;
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function loadInitialState(): AppPersistedState {
  const savedTheme =
    (typeof window !== 'undefined' && localStorage.getItem('temansekitar_theme')) === 'dark'
      ? 'dark'
      : 'light';

  const defaults: AppPersistedState = {
    profile: null,
    contacts: INITIAL_CONTACTS,
    threads: INITIAL_THREADS,
    messages: INITIAL_MESSAGES,
    statuses: INITIAL_STATUSES,
    ads: INITIAL_ADS,
    hiddenAdIds: [],
    walletBalance: 250000,
    transactions: INITIAL_TRANSACTIONS,
    invites: INITIAL_INVITES,
    notifications: [
      {
        id: 'n_welcome',
        title: 'Selamat datang di TemanSekitar',
        body: 'Undang 1 teman aktif untuk mendapat Premium 1 bulan gratis otomatis.',
        createdAt: new Date().toISOString(),
        read: false,
      },
    ],
    autoTranslateGlobal: true,
    theme: savedTheme,
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AppPersistedState>;
    return {
      ...defaults,
      ...parsed,
      theme: parsed.theme || savedTheme,
    };
  } catch {
    return defaults;
  }
}

export default function App() {
  const [state, setState] = useState<AppPersistedState>(loadInitialState);
  const [activeTab, setActiveTab] = useState<TabId>('chat');
  const [activeThreadId, setActiveThreadId] = useState<string | null>(
    INITIAL_THREADS[0]?.id || null
  );
  const [activeReceiptId, setActiveReceiptId] = useState<string | null>(null);
  const [callState, setCallState] = useState<{ contact: FriendContact; mode: 'voice' | 'video' } | null>(null);
  const [callMinimized, setCallMinimized] = useState(false);
  const [pinRequest, setPinRequest] = useState<{
    title: string;
    subtitle: string;
    action: () => void;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [premiumContextTitle, setPremiumContextTitle] = useState<string | undefined>(undefined);
  const [openedStoreAd, setOpenedStoreAd] = useState<SponsoredAd | null>(null);

  const openPremiumModal = (reasonTitle?: string) => {
    setPremiumContextTitle(reasonTitle);
    setShowPremiumModal(true);
  };

  // Detect invite code from URL like /invite/KODE
  const invitedByCode = (() => {
    const match = window.location.pathname.match(/\/invite\/([a-zA-Z0-9_-]+)/);
    return match ? match[1].toUpperCase() : undefined;
  })();

  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('temansekitar_theme', state.theme);
    } catch {
      // ignore storage quota errors
    }
  }, [state.theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors (e.g. large base64 status image)
    }
  }, [state]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4500);
  };

  const handleToggleTheme = () => {
    setState((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  };

  const handleCompleteLogin = (profile: UserProfile) => {
    saveAccountByEmail(profile);
    setState((prev) => ({
      ...prev,
      profile,
      notifications: [
        {
          id: `n_${Date.now()}`,
          title: 'Profil aktif & terlindungi',
          body: `Login dengan ${profile.email}. Terjemahan otomatis aktif ke ${getLanguageByCode(profile.primaryLanguageCode).nameId}.`,
          createdAt: new Date().toISOString(),
          read: false,
        },
        ...prev.notifications,
      ],
    }));
    setActiveTab('chat');
    showToast(`Selamat datang, ${profile.name}!`);
  };

  const handleSelectThread = (threadId: string | null) => {
    setActiveThreadId(threadId);
    if (!threadId) return;
    setState((prev) => ({
      ...prev,
      threads: prev.threads.map((t) =>
        t.id === threadId ? { ...t, unreadCount: 0 } : t
      ),
    }));
  };

  const handleToggleAutoTranslate = (threadId: string) => {
    setState((prev) => ({
      ...prev,
      threads: prev.threads.map((t) =>
        t.id === threadId ? { ...t, autoTranslate: !t.autoTranslate } : t
      ),
    }));
  };

  const handleChangeThreadTargetLang = (threadId: string, langCode: string) => {
    setState((prev) => ({
      ...prev,
      threads: prev.threads.map((t) =>
        t.id === threadId ? { ...t, targetLangCode: langCode, autoTranslate: true } : t
      ),
    }));
  };

  const handleToggleAutoTranslateGlobal = () => {
    setState((prev) => {
      const next = !prev.autoTranslateGlobal;
      return {
        ...prev,
        autoTranslateGlobal: next,
        threads: prev.threads.map((t) => ({ ...t, autoTranslate: next })),
      };
    });
  };

  const handleQuickEnter = async (targetTab: 'chat' | 'nearby') => {
    const existing = getSavedAccount('pengguna@temansekitar.app');
    const profile: UserProfile =
      existing ||
      ({
        id: `u_${Date.now()}`,
        email: 'pengguna@temansekitar.app',
        phone: '+6281234567890',
        name: 'Pengguna TemanSekitar',
        avatarUrl: '',
        birthDate: '1998-05-14',
        gender: 'Laki-laki',
        country: 'Indonesia',
        province: 'DKI Jakarta',
        city: 'Jakarta Selatan',
        primaryLanguageCode: 'id',
        lat: -6.2615,
        lng: 106.8106,
        hideExactLocation: false,
        gpsGranted: true,
        pinHash: await sha256Hex('123456'),
        biometricEnabled: true,
        inviteCode: generateInviteCode('Pengguna TemanSekitar'),
        invitedByCode,
        premiumUntil: null,
        moderationWarnings: 0,
        isPermanentlyBanned: false,
        bio: 'Suka berkenalan lintas negara & bahasa!',
        createdAt: new Date().toISOString(),
      } satisfies UserProfile);

    saveAccountByEmail(profile);
    setState((prev) => ({ ...prev, profile }));
    setActiveTab(targetTab);
    showToast(
      targetTab === 'nearby'
        ? 'Membuka Cari Teman Sekitar'
        : `Selamat datang, ${profile.name}!`
    );
  };

  const handleAddMessage = (threadId: string, msg: ChatMessage) => {
    setState((prev) => ({
      ...prev,
      messages: {
        ...prev.messages,
        [threadId]: [...(prev.messages[threadId] || []), msg],
      },
      threads: prev.threads.map((t) =>
        t.id === threadId
          ? {
              ...t,
              lastActivityAt: msg.createdAt,
              unreadCount: msg.senderId !== 'me' && activeThreadId !== threadId ? t.unreadCount + 1 : 0,
            }
          : t
      ),
    }));
  };

  const handleUpdateMessageStatus = (
    threadId: string,
    msgId: string,
    status: ChatMessage['status']
  ) => {
    setState((prev) => ({
      ...prev,
      messages: {
        ...prev.messages,
        [threadId]: (prev.messages[threadId] || []).map((m) =>
          m.id === msgId ? { ...m, status } : m
        ),
      },
    }));
  };

  const handleUpdateMessagePatch = (
    threadId: string,
    msgId: string,
    patch: Partial<ChatMessage>
  ) => {
    setState((prev) => ({
      ...prev,
      messages: {
        ...prev.messages,
        [threadId]: (prev.messages[threadId] || []).map((m) =>
          m.id === msgId ? { ...m, ...patch } : m
        ),
      },
    }));
  };

  const handleOpenChatWithContact = (contactId: string) => {
    setState((prev) => {
      const existing = prev.threads.find((t) => t.contactId === contactId);
      if (existing) {
        setActiveThreadId(existing.id);
        return prev;
      }
      const newThreadId = `t_${Date.now()}`;
      setActiveThreadId(newThreadId);
      return {
        ...prev,
        threads: [
          {
            id: newThreadId,
            contactId,
            autoTranslate: true,
            unreadCount: 0,
            lastActivityAt: new Date().toISOString(),
          },
          ...prev.threads,
        ],
        messages: {
          ...prev.messages,
          [newThreadId]: [],
        },
      };
    });
    setActiveTab('chat');
  };

  const handleEndCall = ({ contact, mode, durationSec, connected }: CallEndPayload) => {
    setCallState(null);
    setCallMinimized(false);

    const mins = String(Math.floor(durationSec / 60)).padStart(2, '0');
    const secs = String(durationSec % 60).padStart(2, '0');
    const labelType = mode === 'video' ? 'Panggilan Video' : 'Panggilan Suara';
    const labelText = connected
      ? `${labelType} • ${mins}:${secs} • Selesai`
      : `${labelType} • Dibatalkan`;

    const existing = state.threads.find((t) => t.contactId === contact.id);
    const targetThreadId = existing?.id || `t_${Date.now()}`;
    const nowIso = new Date().toISOString();
    const callMsg: ChatMessage = {
      id: `m_${Date.now()}_call`,
      chatId: targetThreadId,
      senderId: 'me',
      senderName: state.profile?.name || 'Kamu',
      kind: 'call',
      originalText: labelText,
      originalLangCode: 'id',
      originalLangNameId: 'Bahasa Indonesia',
      encryptedHash: 'call',
      status: 'read',
      createdAt: nowIso,
    };

    setState((prev) => {
      const hasThread = prev.threads.some((t) => t.id === targetThreadId);
      if (hasThread) {
        return {
          ...prev,
          messages: {
            ...prev.messages,
            [targetThreadId]: [...(prev.messages[targetThreadId] || []), callMsg],
          },
          threads: prev.threads.map((t) =>
            t.id === targetThreadId ? { ...t, lastActivityAt: nowIso, unreadCount: 0 } : t
          ),
        };
      }
      return {
        ...prev,
        threads: [
          {
            id: targetThreadId,
            contactId: contact.id,
            autoTranslate: prev.autoTranslateGlobal,
            unreadCount: 0,
            lastActivityAt: nowIso,
          },
          ...prev.threads,
        ],
        messages: {
          ...prev.messages,
          [targetThreadId]: [callMsg],
        },
      };
    });

    setActiveThreadId(targetThreadId);
    setActiveTab('chat');
    showToast(labelText);
  };

  const handleSendRecordedVideo = (
    contact: FriendContact,
    videoUrl: string,
    durationSec: number,
    sizeLabel: string
  ) => {
    const mins = String(Math.floor(durationSec / 60)).padStart(2, '0');
    const secs = String(durationSec % 60).padStart(2, '0');
    const existing = state.threads.find((t) => t.contactId === contact.id);
    const targetThreadId = existing?.id || `t_${Date.now()}`;
    const nowIso = new Date().toISOString();
    const vidMsg: ChatMessage = {
      id: `m_${Date.now()}_rec`,
      chatId: targetThreadId,
      senderId: 'me',
      senderName: state.profile?.name || 'Kamu',
      kind: 'video',
      originalText: `Rekaman Video Call (${mins}:${secs} · ${sizeLabel})`,
      originalLangCode: 'id',
      originalLangNameId: 'Bahasa Indonesia',
      mediaUrl: videoUrl,
      mediaName: `Rekaman-Call-${contact.name}.webm`,
      mediaSize: sizeLabel,
      encryptedHash: 'localrec',
      status: 'read',
      createdAt: nowIso,
    };

    setState((prev) => {
      const hasThread = prev.threads.some((t) => t.id === targetThreadId);
      if (hasThread) {
        return {
          ...prev,
          messages: {
            ...prev.messages,
            [targetThreadId]: [...(prev.messages[targetThreadId] || []), vidMsg],
          },
          threads: prev.threads.map((t) =>
            t.id === targetThreadId ? { ...t, lastActivityAt: nowIso, unreadCount: 0 } : t
          ),
        };
      }
      return {
        ...prev,
        threads: [
          {
            id: targetThreadId,
            contactId: contact.id,
            autoTranslate: prev.autoTranslateGlobal,
            unreadCount: 0,
            lastActivityAt: nowIso,
          },
          ...prev.threads,
        ],
        messages: {
          ...prev.messages,
          [targetThreadId]: [vidMsg],
        },
      };
    });
    setActiveThreadId(targetThreadId);
    setActiveTab('chat');
    showToast(`Rekaman video dikirim ke chat ${contact.name}.`);
  };

  const handleCreateGroup = (groupName: string, memberIds: string[]) => {
    const groupId = `c_grp_${Date.now()}`;
    const threadId = `t_grp_${Date.now()}`;
    const memberNames = memberIds
      .map((id) => state.contacts.find((c) => c.id === id)?.name)
      .filter(Boolean) as string[];

    const newGroup: FriendContact = {
      id: groupId,
      name: groupName,
      phone: `Grup · ${memberNames.length + 1} anggota`,
      avatarUrl: '',
      gender: 'Laki-laki',
      age: 0,
      country: 'Indonesia',
      province: state.profile?.province || 'DKI Jakarta',
      city: 'Multi-Bahasa',
      primaryLanguageCode: state.profile?.primaryLanguageCode || 'id',
      primaryLanguageNameId: 'Multi-Bahasa',
      lat: 0,
      lng: 0,
      hideExactLocation: true,
      isOnline: true,
      lastSeenLabel: `${memberNames.length + 1} anggota`,
      bio: 'Grup obrolan lintas bahasa TemanSekitar.',
      isFriend: true,
      isBlocked: false,
      isReported: false,
      isGroup: true,
      memberCount: memberNames.length + 1,
      memberNames: [state.profile?.name || 'Kamu', ...memberNames],
    };

    setState((prev) => ({
      ...prev,
      contacts: [newGroup, ...prev.contacts],
      threads: [
        {
          id: threadId,
          contactId: groupId,
          autoTranslate: true,
          unreadCount: 0,
          lastActivityAt: new Date().toISOString(),
        },
        ...prev.threads,
      ],
      messages: {
        ...prev.messages,
        [threadId]: [],
      },
    }));
    setActiveThreadId(threadId);
    showToast(`Grup "${groupName}" berhasil dibuat.`);
  };

  const handleAddFriend = (contactId: string) => {
    const c = state.contacts.find((item) => item.id === contactId);
    const nextSent = !c?.friendRequestSent;
    setState((prev) => ({
      ...prev,
      contacts: prev.contacts.map((item) =>
        item.id === contactId ? { ...item, friendRequestSent: !item.friendRequestSent } : item
      ),
    }));
    if (c) {
      showToast(
        nextSent ? `Permintaan teman terkirim ke ${c.name}` : `Permintaan ke ${c.name} dibatalkan.`
      );
    }
  };

  const handleReportOrBlock = (contactId: string, action: 'report' | 'block') => {
    const contact = state.contacts.find((c) => c.id === contactId);
    setState((prev) => ({
      ...prev,
      contacts: prev.contacts.map((c) =>
        c.id === contactId
          ? {
              ...c,
              isReported: action === 'report' ? true : c.isReported,
              isBlocked: action === 'block' ? true : c.isBlocked,
            }
          : c
      ),
      notifications: [
        {
          id: `n_${Date.now()}`,
          title: action === 'block' ? 'Pengguna diblokir' : 'Laporan diterima',
          body:
            action === 'block'
              ? `${contact?.name || 'Pengguna'} telah diblokir dan tidak dapat mengirim pesan.`
              : `Laporan terhadap ${contact?.name || 'pengguna'} akan segera ditinjau tim moderasi.`,
          createdAt: new Date().toISOString(),
          read: false,
        },
        ...prev.notifications,
      ],
    }));
    if (action === 'block') {
      const blockedThread = state.threads.find((t) => t.contactId === contactId);
      if (blockedThread && activeThreadId === blockedThread.id) {
        setActiveThreadId(null);
      }
      showToast(`${contact?.name || 'Pengguna'} telah diblokir.`);
    } else {
      showToast(`Laporan terhadap ${contact?.name || 'pengguna'} berhasil dikirim.`);
    }
  };

  const handleModerationStrike = (reason: string, category: string) => {
    setState((prev) => {
      if (!prev.profile) return prev;
      const warnings = Math.min(3, prev.profile.moderationWarnings + 1);
      const banned = warnings >= 3;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          moderationWarnings: warnings,
          isPermanentlyBanned: banned,
        },
        notifications: [
          {
            id: `n_${Date.now()}`,
            title: banned ? 'Akun Diblokir Permanen (3/3)' : `Peringatan Moderasi ${warnings}/3`,
            body: `${category}: ${reason}`,
            createdAt: new Date().toISOString(),
            read: false,
          },
          ...prev.notifications,
        ],
      };
    });
  };

  const handleExecuteTransaction = (tx: WalletTransaction) => {
    setState((prev) => {
      const nextBalance =
        tx.type === 'credit'
          ? prev.walletBalance + tx.amount
          : Math.max(0, prev.walletBalance - tx.total);
      return {
        ...prev,
        walletBalance: nextBalance,
        transactions: [tx, ...prev.transactions],
        notifications: [
          {
            id: `n_${Date.now()}`,
            title: `Transaksi ${tx.status} · ${tx.category}`,
            body: `${tx.providerName} (${formatRupiah(tx.total)}) — ID ${tx.id}`,
            createdAt: new Date().toISOString(),
            read: false,
          },
          ...prev.notifications,
        ],
      };
    });
  };

  const handleShareReceiptToChat = async (contactId: string, tx: WalletTransaction) => {
    let threadId = state.threads.find((t) => t.contactId === contactId)?.id;
    const hash = await encryptMessageSignature(tx.id);
    const receiptMsg: ChatMessage = {
      id: `m_${Date.now()}_rc`,
      chatId: threadId || `t_${Date.now()}`,
      senderId: 'me',
      senderName: state.profile?.name || 'Kamu',
      kind: 'receipt',
      originalText: `Struk ${tx.category} ${formatRupiah(tx.total)} (${tx.id})`,
      originalLangCode: state.profile?.primaryLanguageCode || 'id',
      originalLangNameId: getLanguageByCode(state.profile?.primaryLanguageCode || 'id').nameId,
      receiptId: tx.id,
      encryptedHash: hash,
      status: 'delivered',
      createdAt: new Date().toISOString(),
    };

    setState((prev) => {
      if (!threadId) {
        threadId = receiptMsg.chatId;
        return {
          ...prev,
          threads: [
            {
              id: threadId,
              contactId,
              autoTranslate: true,
              unreadCount: 0,
              lastActivityAt: receiptMsg.createdAt,
            },
            ...prev.threads,
          ],
          messages: {
            ...prev.messages,
            [threadId]: [receiptMsg],
          },
        };
      }
      return {
        ...prev,
        messages: {
          ...prev.messages,
          [threadId]: [...(prev.messages[threadId] || []), receiptMsg],
        },
        threads: prev.threads.map((t) =>
          t.id === threadId ? { ...t, lastActivityAt: receiptMsg.createdAt } : t
        ),
      };
    });
    showToast('Struk digital dikirim ke obrolan.');
  };

  const handleAddStatus = (item: StatusItem) => {
    setState((prev) => ({
      ...prev,
      statuses: [item, ...prev.statuses],
      notifications: [
        {
          id: `n_${Date.now()}`,
          title: 'Reel Publik aktif 30 hari',
          body: 'Reel Anda berhasil ditayangkan untuk semua pengguna dan aktif selama 30 hari.',
          createdAt: new Date().toISOString(),
          read: false,
        },
        ...prev.notifications,
      ],
    }));
  };

  const handleUpdateStatus = (statusId: string, patch: Partial<StatusItem>) => {
    setState((prev) => ({
      ...prev,
      statuses: prev.statuses.map((s) => (s.id === statusId ? { ...s, ...patch } : s)),
    }));
  };

  const handleRemoveStatus = (statusId: string) => {
    setState((prev) => ({
      ...prev,
      statuses: prev.statuses.filter((s) => s.id !== statusId),
    }));
  };

  const handleAddComment = (statusId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      statuses: prev.statuses.map((s) =>
        s.id === statusId
          ? {
              ...s,
              comments: [
                ...(s.comments || []),
                {
                  id: `cm_${Date.now()}`,
                  userName: prev.profile?.name || 'Kamu',
                  text: trimmed,
                  createdAt: new Date().toISOString(),
                },
              ],
            }
          : s
      ),
    }));
  };

  const handleReactivateReel = (reelId: string) => {
    setState((prev) => ({
      ...prev,
      statuses: prev.statuses.map((s) =>
        s.id === reelId
          ? {
              ...s,
              isArchived: false,
              archivedLabel: undefined,
              expiresAt: new Date(Date.now() + 30 * 86400_000).toISOString(),
            }
          : s
      ),
      notifications: [
        {
          id: `n_${Date.now()}`,
          title: 'Reel diaktifkan kembali',
          body: 'Reel dari Gudang Dingin kembali tayang di feed publik selama 30 hari.',
          createdAt: new Date().toISOString(),
          read: false,
        },
        ...prev.notifications,
      ],
    }));
    showToast('Reel diaktifkan lagi selama 30 hari!');
  };

  const handleDeleteReel = (reelId: string) => {
    setState((prev) => ({
      ...prev,
      statuses: prev.statuses.filter((s) => s.id !== reelId),
    }));
    showToast('Reel dihapus permanen dari Gudang Dingin.');
  };

  const handleReplyToStatus = async (userId: string, replyText: string) => {
    const trimmed = replyText.trim();
    if (!trimmed) return;
    const existing = state.threads.find((t) => t.contactId === userId);
    const targetThreadId = existing?.id || `t_${Date.now()}`;
    const hash = await encryptMessageSignature(trimmed);
    const msg: ChatMessage = {
      id: `m_${Date.now()}_sr`,
      chatId: targetThreadId,
      senderId: 'me',
      senderName: state.profile?.name || 'Kamu',
      kind: 'text',
      originalText: trimmed,
      originalLangCode: state.profile?.primaryLanguageCode || 'id',
      originalLangNameId: getLanguageByCode(state.profile?.primaryLanguageCode || 'id').nameId,
      encryptedHash: hash,
      status: 'delivered',
      createdAt: new Date().toISOString(),
    };

    setState((prev) => {
      if (existing) {
        return {
          ...prev,
          messages: {
            ...prev.messages,
            [targetThreadId]: [...(prev.messages[targetThreadId] || []), msg],
          },
          threads: prev.threads.map((t) =>
            t.id === targetThreadId ? { ...t, lastActivityAt: msg.createdAt, unreadCount: 0 } : t
          ),
        };
      }
      return {
        ...prev,
        threads: [
          {
            id: targetThreadId,
            contactId: userId,
            autoTranslate: prev.autoTranslateGlobal,
            unreadCount: 0,
            lastActivityAt: msg.createdAt,
          },
          ...prev.threads,
        ],
        messages: {
          ...prev.messages,
          [targetThreadId]: [msg],
        },
      };
    });
    setActiveThreadId(targetThreadId);
    setActiveTab('chat');
    showToast('Balasan status terkirim ke chat.');
  };

  const handleSimulateActiveInvite = () => {
    const names = ['Bima Nugroho', 'Dewi Lestari', 'Reza Mahendra', 'Putri Amelia', 'Fajar Hidayat'];
    setState((prev) => {
      if (!prev.profile) return prev;
      const newCount = prev.invites.filter((i) => i.status === 'aktif').length + 1;
      const randomName = names[newCount % names.length];
      const rewardMonths = newCount >= 2 ? 3 : 1;
      const rewardLabel = newCount >= 2 ? 'Premium 3 Bulan GRATIS' : 'Premium 1 Bulan GRATIS';
      const newInvite: InviteRecord = {
        id: `inv_${Date.now()}`,
        name: randomName,
        phoneMasked: `+6281${Math.floor(10 + Math.random() * 89)}****${Math.floor(100 + Math.random() * 899)}`,
        status: 'aktif',
        joinedAt: new Date().toISOString(),
        rewardGranted: rewardLabel,
      };
      const baseTime =
        prev.profile.premiumUntil && new Date(prev.profile.premiumUntil).getTime() > Date.now()
          ? new Date(prev.profile.premiumUntil).getTime()
          : Date.now();
      const nextUntil = new Date(
        Math.max(baseTime, Date.now() + rewardMonths * 30 * 86400_000)
      ).toISOString();

      return {
        ...prev,
        invites: [newInvite, ...prev.invites],
        profile: {
          ...prev.profile,
          premiumUntil: nextUntil,
          premiumSource: `Undang ${newCount} teman aktif`,
        },
        notifications: [
          {
            id: `n_${Date.now()}`,
            title: `${rewardLabel} Aktif Otomatis!`,
            body: `${randomName} telah daftar & upload status pertama. Fitur Premium aktif tanpa klaim.`,
            createdAt: new Date().toISOString(),
            read: false,
          },
          ...prev.notifications,
        ],
      };
    });
    showToast('Teman aktif terverifikasi! Bonus Premium aktif otomatis.');
  };

  const handleHideAd = (adId: string) => {
    setState((prev) => ({
      ...prev,
      hiddenAdIds: prev.hiddenAdIds.includes(adId)
        ? prev.hiddenAdIds
        : [...prev.hiddenAdIds, adId],
    }));
  };

  const handleTrackAdView = (adId: string) => {
    setState((prev) => ({
      ...prev,
      ads: prev.ads.map((a) => (a.id === adId ? { ...a, views: a.views + 1 } : a)),
    }));
  };

  const handleTrackAdClick = (adId: string) => {
    setState((prev) => ({
      ...prev,
      ads: prev.ads.map((a) => (a.id === adId ? { ...a, clicks: a.clicks + 1 } : a)),
    }));
  };

  const handleChatSeller = (ad: SponsoredAd) => {
    // Increment chat conversion count
    setState((prev) => ({
      ...prev,
      ads: prev.ads.map((a) => (a.id === ad.id ? { ...a, chats: a.chats + 1 } : a)),
    }));

    const sellerContactId =
      ad.sellerId !== 'me' && state.contacts.some((c) => c.id === ad.sellerId)
        ? ad.sellerId
        : state.contacts.find((c) => !c.isGroup)?.id || 'c_budi';

    const existing = state.threads.find((t) => t.contactId === sellerContactId);
    const targetThreadId = existing?.id || `t_${Date.now()}`;
    const text = `Halo ${ad.storeName}, saya tertarik dengan "${ad.title}". Apakah masih tersedia?`;

    const msg: ChatMessage = {
      id: `m_${Date.now()}_ad`,
      chatId: targetThreadId,
      senderId: 'me',
      senderName: state.profile?.name || 'Kamu',
      kind: 'text',
      originalText: text,
      originalLangCode: state.profile?.primaryLanguageCode || 'id',
      originalLangNameId: getLanguageByCode(state.profile?.primaryLanguageCode || 'id').nameId,
      encryptedHash: ad.id.slice(0, 8),
      status: 'delivered',
      createdAt: new Date().toISOString(),
    };

    setState((prev) => {
      if (existing) {
        return {
          ...prev,
          messages: {
            ...prev.messages,
            [targetThreadId]: [...(prev.messages[targetThreadId] || []), msg],
          },
          threads: prev.threads.map((t) =>
            t.id === targetThreadId ? { ...t, lastActivityAt: msg.createdAt, unreadCount: 0 } : t
          ),
        };
      }
      return {
        ...prev,
        threads: [
          {
            id: targetThreadId,
            contactId: sellerContactId,
            autoTranslate: prev.autoTranslateGlobal,
            unreadCount: 0,
            lastActivityAt: msg.createdAt,
          },
          ...prev.threads,
        ],
        messages: {
          ...prev.messages,
          [targetThreadId]: [msg],
        },
      };
    });

    setActiveThreadId(targetThreadId);
    setActiveTab('chat');
    showToast(`Membuka chat penjual ${ad.storeName}.`);
  };

  const handlePublishAd = (ad: SponsoredAd) => {
    const txId = generateTxId();
    const tx: WalletTransaction = {
      id: txId,
      type: 'debit',
      category: 'Pasang Iklan',
      providerName: `Iklan Reel (${ad.packageId === '1d' ? '1 Hari' : ad.packageId === '7d' ? '7 Hari' : '30 Hari'})`,
      senderName: state.profile?.name || 'Pengguna',
      recipientName: 'TemanSekitar Ads',
      targetNumber: ad.storeName,
      amount: ad.packagePrice,
      adminFee: 0,
      total: ad.packagePrice,
      status: 'SUKSES',
      note: ad.title,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      walletBalance: Math.max(0, prev.walletBalance - ad.packagePrice),
      transactions: [tx, ...prev.transactions],
      ads: [ad, ...prev.ads],
      notifications: [
        {
          id: `n_${Date.now()}`,
          title: 'Iklan Aktif di Reel!',
          body: `"${ad.title}" (${formatRupiah(ad.packagePrice)}) mulai tayang ke ${ad.estimatedReach.toLocaleString('id-ID')} penonton.`,
          createdAt: new Date().toISOString(),
          read: false,
        },
        ...prev.notifications,
      ],
    }));
    setActiveReceiptId(txId);
    showToast('Pembayaran iklan sukses! Iklan langsung tayang di Reel.');
  };

  const handleUpgradePremium = (method: PremiumPayMethod) => {
    if (!state.profile) return;
    if (method === 'Saldo Dompet' && state.walletBalance < PREMIUM_YEARLY_PRICE) {
      showToast('Saldo dompet tidak cukup. Pilih metode pembayaran lain.');
      return;
    }
    const txId = generateTxId();
    const nextUntil = new Date(Date.now() + 365 * 86400_000).toISOString();
    const tx: WalletTransaction = {
      id: txId,
      type: 'debit',
      category: 'Langganan Premium',
      providerName: `TemanSekitar Premium 1 Tahun (${method})`,
      senderName: state.profile.name,
      recipientName: 'TemanSekitar Official',
      targetNumber: state.profile.email || state.profile.phone,
      amount: PREMIUM_YEARLY_PRICE,
      adminFee: 0,
      total: PREMIUM_YEARLY_PRICE,
      status: 'SUKSES',
      note: 'Bebas Iklan 100%, Centang Emas & Tanpa Batas Upload Reel (1 tahun)',
      createdAt: new Date().toISOString(),
    };

    setState((prev) => {
      if (!prev.profile) return prev;
      const updatedProfile: UserProfile = {
        ...prev.profile,
        premiumUntil: nextUntil,
        premiumSource: `Berbayar Rp 50.000/Tahun (${method})`,
      };
      saveAccountByEmail(updatedProfile);
      return {
        ...prev,
        profile: updatedProfile,
        walletBalance:
          method === 'Saldo Dompet'
            ? Math.max(0, prev.walletBalance - PREMIUM_YEARLY_PRICE)
            : prev.walletBalance,
        transactions: [tx, ...prev.transactions],
        notifications: [
          {
            id: `n_${Date.now()}`,
            title: 'Premium Aktif · Centang Emas & Bebas Iklan!',
            body: `Pembayaran via ${method} berhasil. Semua iklan hilang & fitur Premium aktif 1 tahun.`,
            createdAt: new Date().toISOString(),
            read: false,
          },
          ...prev.notifications,
        ],
      };
    });

    setShowPremiumModal(false);
    setPremiumContextTitle(undefined);
    setActiveReceiptId(txId);
    showToast('Selamat! Akun Anda sekarang Premium dengan Centang Emas.');
  };

  if (!state.profile) {
    return (
      <LoginView
        theme={state.theme}
        onToggleTheme={handleToggleTheme}
        invitedByCode={invitedByCode}
        onComplete={handleCompleteLogin}
        findExistingProfile={getSavedAccount}
        onQuickEnter={handleQuickEnter}
      />
    );
  }

  const isPremium = Boolean(
    state.profile.premiumUntil && new Date(state.profile.premiumUntil).getTime() > Date.now()
  );
  const activeAds = state.ads.filter(
    (a) =>
      a.status === 'aktif' &&
      !state.hiddenAdIds.includes(a.id) &&
      new Date(a.expiresAt).getTime() > Date.now()
  );
  const primaryBannerAd = activeAds[0] || null;
  const receiptAd = activeAds[1] || activeAds[0] || null;

  const extraAdRevenue = state.transactions
    .filter((t) => t.category === 'Pasang Iklan')
    .reduce((sum, t) => sum + t.amount, 0);
  const extraPremiumRevenue = state.transactions
    .filter((t) => t.category === 'Langganan Premium')
    .reduce((sum, t) => sum + t.amount, 0);
  const extraPpobFees = state.transactions
    .filter((t) => t.category !== 'Pasang Iklan' && t.category !== 'Langganan Premium')
    .reduce((sum, t) => sum + t.adminFee, 0);

  const totalUnread = state.threads.reduce((sum, t) => sum + t.unreadCount, 0);
  const unreadNotifs = state.notifications.filter((n) => !n.read).length;
  const activeReceipt = activeReceiptId
    ? state.transactions.find((t) => t.id === activeReceiptId) || null
    : null;

  const navItems: Array<{
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'chat', label: 'Chat', icon: MessageSquare, badge: totalUnread },
    { id: 'nearby', label: 'Cari Teman', icon: Compass },
    { id: 'wallet', label: 'Dompet', icon: Wallet },
    { id: 'status', label: 'Status', icon: CircleDashed },
    { id: 'profile', label: 'Saya', icon: User, badge: unreadNotifs },
  ];

  return (
    <div className="h-[100dvh] w-full flex flex-col lg:flex-row bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex flex-col w-[84px] xl:w-[220px] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-3 justify-between shrink-0">
        <div className="space-y-6">
          <div className="px-2 pt-2">
            <span className="hidden xl:block text-lg font-bold tracking-tight text-teal-700 dark:text-teal-400">
              TemanSekitar
            </span>
            <span className="xl:hidden block text-center text-base font-bold text-teal-700 dark:text-teal-400">
              TS
            </span>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[46px] px-3 rounded-xl flex items-center justify-center xl:justify-start gap-3 text-sm font-semibold transition-colors relative cursor-pointer ${
                    active
                      ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span className="hidden xl:inline whitespace-nowrap">{item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="xl:ml-auto absolute xl:static top-1.5 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-violet-600 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
          <button
            type="button"
            onClick={handleToggleTheme}
            className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-center xl:justify-start gap-3 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {state.theme === 'dark' ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
            <span className="hidden xl:inline">
              {state.theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="w-full p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center xl:justify-start gap-2.5 cursor-pointer"
          >
            <Avatar name={state.profile.name} src={state.profile.avatarUrl} size="sm" />
            <div className="hidden xl:block text-left min-w-0">
              <p className="text-xs font-semibold truncate">{state.profile.name}</p>
              <p className="text-[10px] text-slate-500 truncate">{state.profile.city}</p>
            </div>
          </button>
        </div>
      </aside>

      {/* Mobile Compact Header (hidden when inside an active mobile chat conversation) */}
      {!(activeTab === 'chat' && activeThreadId) && (
        <header className="lg:hidden h-[52px] px-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <span className="text-base font-bold tracking-tight text-teal-700 dark:text-teal-400">
            TemanSekitar
          </span>
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label="Ganti mode tampilan"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {state.theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </header>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 overflow-hidden relative">
        {activeTab === 'chat' && (
          <ChatView
            profile={state.profile}
            contacts={state.contacts}
            threads={state.threads}
            messages={state.messages}
            activeThreadId={activeThreadId}
            transactions={state.transactions}
            onSelectThread={handleSelectThread}
            onToggleAutoTranslate={handleToggleAutoTranslate}
            onChangeThreadTargetLang={handleChangeThreadTargetLang}
            onAddMessage={handleAddMessage}
            onUpdateMessage={handleUpdateMessagePatch}
            onUpdateMessageStatus={handleUpdateMessageStatus}
            onStartCall={(contact, mode) => {
              setCallMinimized(false);
              setCallState({ contact, mode });
            }}
            onCreateGroup={handleCreateGroup}
            onReportOrBlock={handleReportOrBlock}
            onModerationStrike={handleModerationStrike}
            onOpenReceipt={(txId) => setActiveReceiptId(txId)}
            isPremium={isPremium}
            bannerAd={primaryBannerAd}
            onOpenAd={(ad) => {
              handleTrackAdClick(ad.id);
              setOpenedStoreAd(ad);
            }}
            onOpenPremiumModal={() => openPremiumModal('Bebas Iklan cuma 50rb/Tahun')}
          />
        )}

        {activeTab === 'nearby' && (
          <NearbyView
            profile={state.profile}
            contacts={state.contacts}
            onToggleHideLocation={() =>
              setState((prev) =>
                prev.profile
                  ? {
                      ...prev,
                      profile: {
                        ...prev.profile,
                        hideExactLocation: !prev.profile.hideExactLocation,
                      },
                    }
                  : prev
              )
            }
            onAddFriend={handleAddFriend}
            onOpenChat={handleOpenChatWithContact}
            onReportOrBlock={handleReportOrBlock}
          />
        )}

        {activeTab === 'wallet' && (
          <WalletView
            profile={state.profile}
            contacts={state.contacts}
            balance={state.walletBalance}
            transactions={state.transactions}
            onRequestPin={(title, subtitle, action) =>
              setPinRequest({ title, subtitle, action })
            }
            onExecuteTransaction={handleExecuteTransaction}
            onOpenReceipt={(txId) => setActiveReceiptId(txId)}
          />
        )}

        {activeTab === 'status' && (
          <StatusView
            profile={state.profile}
            statuses={state.statuses}
            ads={state.ads}
            hiddenAdIds={state.hiddenAdIds}
            isPremium={isPremium}
            onAddStatus={handleAddStatus}
            onUpdateStatus={handleUpdateStatus}
            onRemoveStatus={handleRemoveStatus}
            onMarkViewed={(statusId) =>
              setState((prev) => ({
                ...prev,
                statuses: prev.statuses.map((s) =>
                  s.id === statusId ? { ...s, viewed: true } : s
                ),
              }))
            }
            onLikeStatus={(statusId) =>
              setState((prev) => ({
                ...prev,
                statuses: prev.statuses.map((s) =>
                  s.id === statusId
                    ? {
                        ...s,
                        likedByMe: !s.likedByMe,
                        likes: s.likedByMe ? Math.max(0, s.likes - 1) : s.likes + 1,
                      }
                    : s
                ),
              }))
            }
            onAddComment={handleAddComment}
            onReplyToStatus={handleReplyToStatus}
            onHideAd={handleHideAd}
            onTrackAdView={handleTrackAdView}
            onTrackAdClick={handleTrackAdClick}
            onChatSeller={handleChatSeller}
            onOpenPremiumModal={openPremiumModal}
            onModerationStrike={handleModerationStrike}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            profile={state.profile}
            contacts={state.contacts}
            invites={state.invites}
            notifications={state.notifications}
            theme={state.theme}
            autoTranslateGlobal={state.autoTranslateGlobal}
            walletBalance={state.walletBalance}
            ads={state.ads}
            extraAdRevenue={extraAdRevenue}
            extraPremiumRevenue={extraPremiumRevenue}
            extraPpobFees={extraPpobFees}
            extraPremiumUserCount={isPremium ? 1 : 0}
            statuses={state.statuses}
            onReactivateReel={handleReactivateReel}
            onDeleteReel={handleDeleteReel}
            onPublishAd={handlePublishAd}
            onOpenPremiumModal={openPremiumModal}
            onToggleTheme={handleToggleTheme}
            onToggleAutoTranslateGlobal={handleToggleAutoTranslateGlobal}
            onUpdateProfile={(patch) =>
              setState((prev) => {
                if (!prev.profile) return prev;
                const updated = { ...prev.profile, ...patch };
                saveAccountByEmail(updated);
                return { ...prev, profile: updated };
              })
            }
            onUnblockContact={(contactId) =>
              setState((prev) => ({
                ...prev,
                contacts: prev.contacts.map((c) =>
                  c.id === contactId ? { ...c, isBlocked: false } : c
                ),
              }))
            }
            onSimulateActiveInvite={handleSimulateActiveInvite}
            onMarkNotificationsRead={() =>
              setState((prev) => ({
                ...prev,
                notifications: prev.notifications.map((n) => ({ ...n, read: true })),
              }))
            }
            onLogout={() => {
              setState((prev) => ({ ...prev, profile: null }));
            }}
          />
        )}

        {toast && (
          <div className="fixed top-4 right-4 z-50 max-w-sm p-3.5 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium shadow-xl flex items-center gap-3">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </main>

      {/* Mobile 5-Tab Bottom Navigation Bar (hidden during full-screen call) */}
      {!(callState && !callMinimized) && (
        <nav className="lg:hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 h-16 pb-safe shrink-0 z-30">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'text-teal-700 dark:text-teal-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-full px-1">{item.label}</span>
                {item.badge && item.badge > 0 ? (
                  <span className="absolute top-1.5 right-[22%] min-w-[16px] h-4 px-1 rounded-full bg-violet-600 text-white text-[9px] font-bold inline-flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      )}

      {/* Modals */}
      {pinRequest && (
        <PinModal
          title={pinRequest.title}
          subtitle={pinRequest.subtitle}
          expectedPinHash={state.profile.pinHash}
          biometricEnabled={state.profile.biometricEnabled}
          onSuccess={() => {
            const run = pinRequest.action;
            setPinRequest(null);
            run();
          }}
          onCancel={() => setPinRequest(null)}
        />
      )}

      {activeReceipt && (
        <ReceiptModal
          tx={activeReceipt}
          contacts={state.contacts}
          isPremium={isPremium}
          ad={receiptAd}
          onClose={() => setActiveReceiptId(null)}
          onShareToChat={handleShareReceiptToChat}
          onOpenAd={(ad) => {
            handleTrackAdClick(ad.id);
            setActiveReceiptId(null);
            setOpenedStoreAd(ad);
          }}
          onOpenPremiumModal={() => {
            setActiveReceiptId(null);
            openPremiumModal('Bebas Iklan cuma 50rb/Tahun');
          }}
        />
      )}

      {showPremiumModal && (
        <PremiumModal
          walletBalance={state.walletBalance}
          contextTitle={premiumContextTitle}
          onClose={() => {
            setShowPremiumModal(false);
            setPremiumContextTitle(undefined);
          }}
          onUpgrade={handleUpgradePremium}
        />
      )}

      {openedStoreAd && (
        <StoreModal
          ad={openedStoreAd}
          translatedCaption={
            openedStoreAd.captionsByLang?.[state.profile.primaryLanguageCode] ||
            lookupOfflineTranslation(openedStoreAd.caption, state.profile.primaryLanguageCode, 'id')?.translatedText ||
            openedStoreAd.caption
          }
          onClose={() => setOpenedStoreAd(null)}
          onChatSeller={(ad) => {
            setOpenedStoreAd(null);
            handleChatSeller(ad);
          }}
        />
      )}

      {callState && (
        <CallModal
          contact={callState.contact}
          mode={callState.mode}
          contacts={state.contacts}
          myName={state.profile.name}
          myAvatarUrl={state.profile.avatarUrl}
          myLangCode={state.profile.primaryLanguageCode}
          targetLangCode={
            state.threads.find((t) => t.contactId === callState.contact.id)?.targetLangCode ||
            callState.contact.primaryLanguageCode
          }
          isPremium={isPremium}
          minimized={callMinimized}
          onMinimizeChange={setCallMinimized}
          onOpenChat={handleOpenChatWithContact}
          onSendRecordedVideo={handleSendRecordedVideo}
          onOpenPremiumModal={openPremiumModal}
          onEndCall={handleEndCall}
        />
      )}
    </div>
  );
}
