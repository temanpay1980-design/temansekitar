export type TabId = 'chat' | 'nearby' | 'wallet' | 'status' | 'profile';

export type Gender = 'Laki-laki' | 'Perempuan';

export type MessageKind = 'text' | 'voice' | 'image' | 'video' | 'document' | 'location' | 'contact' | 'receipt' | 'call';

export type DeliveryStatus = 'sent' | 'delivered' | 'read';

export interface LanguageOption {
  code: string;
  nameId: string;
  nativeName: string;
  country: string;
  bcp47: string;
}

export interface UserProfile {
  id: string;
  email: string;
  phone: string;
  name: string;
  avatarUrl: string;
  birthDate: string;
  gender: Gender;
  country: string;
  province: string;
  city: string;
  primaryLanguageCode: string;
  lat: number;
  lng: number;
  hideExactLocation: boolean;
  gpsGranted: boolean;
  pinHash: string;
  biometricEnabled: boolean;
  inviteCode: string;
  invitedByCode?: string;
  premiumUntil: string | null; // ISO string
  premiumSource?: string;
  moderationWarnings: number; // 0..3 -> 3 = blocked permanently
  isPermanentlyBanned: boolean;
  bio: string;
  createdAt: string;
}

export interface FriendContact {
  id: string;
  name: string;
  phone: string;
  avatarUrl: string;
  gender: Gender;
  age: number;
  country: string;
  province: string;
  city: string;
  primaryLanguageCode: string;
  primaryLanguageNameId: string;
  lat: number;
  lng: number;
  hideExactLocation: boolean;
  isOnline: boolean;
  lastSeenLabel: string;
  bio: string;
  isFriend: boolean;
  friendRequestSent?: boolean;
  isBlocked: boolean;
  isReported: boolean;
  isGroup?: boolean;
  memberCount?: number;
  memberNames?: string[];
  voicePreset?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
}

export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string; // 'me' or contact.id
  senderName: string;
  kind: MessageKind;
  originalText: string;
  originalLangCode: string;
  originalLangNameId: string;
  translatedText?: string;
  translatedLangCode?: string;
  translatedLangNameId?: string;
  isTranslated?: boolean;
  translationMs?: number;
  translationError?: string;
  mediaUrl?: string;
  mediaName?: string;
  mediaSize?: string;
  mediaBlurred?: boolean;
  voiceDurationSec?: number;
  voiceWaveform?: number[];
  voiceTranscriptMissing?: boolean;
  locationData?: { lat: number; lng: number; label: string };
  contactCard?: { name: string; phone: string; city: string };
  receiptId?: string;
  encryptedHash: string;
  status: DeliveryStatus;
  createdAt: string; // ISO
}

export interface ChatThread {
  id: string;
  contactId: string;
  autoTranslate: boolean;
  targetLangCode?: string;
  unreadCount: number;
  pinned?: boolean;
  lastActivityAt: string;
}

export interface ReelComment {
  id: string;
  userName: string;
  text: string;
  createdAt: string;
}

export interface StatusItem {
  id: string;
  userId: string; // 'me' or contact.id
  userName: string;
  userAvatar: string;
  country?: string;
  city?: string;
  distanceKm?: number;
  privacy?: 'public' | 'friends' | 'private';
  kind: 'image' | 'video' | 'text';
  mediaUrl?: string;
  caption: string;
  originalLangCode?: string;
  originalLangNameId?: string;
  translatedCaptionId?: string;
  bgColor?: string;
  videoDurationSec?: number;
  comments?: ReelComment[];
  likedByMe?: boolean;
  isArchived?: boolean;
  archivedLabel?: string;
  uploadStatus?: 'uploading' | 'queued' | 'done';
  uploadProgress?: number;
  compressedInfo?: string;
  createdAt: string;
  expiresAt: string;
  viewed: boolean;
  likes: number;
}

export type TransactionCategory =
  | 'Top Up'
  | 'Pulsa'
  | 'Paket Data'
  | 'Token PLN'
  | 'Tagihan Listrik'
  | 'PDAM'
  | 'BPJS'
  | 'Telkom'
  | 'IndiHome'
  | 'TV Kabel'
  | 'E-Money'
  | 'Voucher Game'
  | 'Tiket'
  | 'Transfer Bank'
  | 'Transfer Teman'
  | 'Transfer E-Wallet'
  | 'Tarik'
  | 'Langganan Premium'
  | 'Pasang Iklan';

export interface WalletTransaction {
  id: string;
  type: 'credit' | 'debit';
  category: TransactionCategory;
  providerName: string;
  senderName: string;
  recipientName: string;
  targetNumber: string;
  amount: number;
  adminFee: number;
  total: number;
  status: 'SUKSES';
  tokenCode?: string;
  note?: string;
  createdAt: string;
}

export interface InviteRecord {
  id: string;
  name: string;
  phoneMasked: string;
  status: 'menunggu_status' | 'aktif';
  joinedAt: string;
  rewardGranted?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}

export type AdCtaType = 'Chat Penjual' | 'Beli Sekarang' | 'Kunjungi Toko';
export type AdTargetScope = 'Sekitar Saya' | 'Satu Kota' | 'Seluruh Negara' | 'Seluruh Dunia';
export type AdTargetGender = 'Semua' | 'Laki-laki' | 'Perempuan';
export type AdPackageId = '1d' | '7d' | '30d';

export interface SponsoredAd {
  id: string;
  sellerId: string; // owner user id ('me' for user-created ads, or contact id for demo)
  storeName: string;
  storeLogoUrl: string;
  storeCategory: string;
  storeCity: string;
  title: string;
  caption: string;
  captionsByLang?: Record<string, string>;
  mediaUrl: string;
  mediaKind: 'image' | 'video';
  ctaLabel: AdCtaType;
  targetScope: AdTargetScope;
  targetAgeRange: string;
  targetGender: AdTargetGender;
  packageId: AdPackageId;
  packagePrice: number;
  estimatedReach: number;
  priceLabel?: string;
  promoDetail?: string;
  storeUrl?: string;
  views: number;
  clicks: number;
  chats: number;
  status: 'aktif' | 'ditolak';
  createdAt: string;
  expiresAt: string;
}

export interface AppPersistedState {
  profile: UserProfile | null;
  contacts: FriendContact[];
  threads: ChatThread[];
  messages: Record<string, ChatMessage[]>;
  statuses: StatusItem[];
  ads: SponsoredAd[];
  hiddenAdIds: string[];
  walletBalance: number;
  transactions: WalletTransaction[];
  invites: InviteRecord[];
  notifications: AppNotification[];
  autoTranslateGlobal: boolean;
  theme: 'light' | 'dark';
}
