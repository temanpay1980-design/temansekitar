import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Droplets,
  Eye,
  EyeOff,
  Gamepad2,
  HeartPulse,
  Plus,
  ReceiptText,
  Send,
  Smartphone,
  Wallet,
  Wifi,
  Zap,
} from 'lucide-react';
import {
  INDONESIAN_BANKS,
  PPOB_CATEGORIES,
  TOPUP_CHANNELS,
  type PPOBCategoryMeta,
} from '../data/catalog';
import type {
  FriendContact,
  UserProfile,
  WalletTransaction,
} from '../types/app';
import {
  formatDateTimeId,
  formatRupiah,
  generatePlnToken,
  generateTxId,
} from '../utils/security';

interface WalletViewProps {
  profile: UserProfile;
  contacts: FriendContact[];
  balance: number;
  transactions: WalletTransaction[];
  onRequestPin: (title: string, subtitle: string, action: () => void) => void;
  onExecuteTransaction: (tx: WalletTransaction) => void;
  onOpenReceipt: (txId: string) => void;
}

type WalletMode = 'home' | 'topup' | 'ppob' | 'transfer_bank' | 'tarik';

export function WalletView({
  profile,
  balance,
  transactions,
  onRequestPin,
  onExecuteTransaction,
  onOpenReceipt,
}: WalletViewProps) {
  const [hideBalance, setHideBalance] = useState(false);
  const [mode, setMode] = useState<WalletMode>('home');
  const [selectedPpob, setSelectedPpob] = useState<PPOBCategoryMeta>(PPOB_CATEGORIES[0]);
  const [error, setError] = useState('');

  // Form states
  const [topupChannel, setTopupChannel] = useState(TOPUP_CHANNELS[1].id);
  const [topupAmount, setTopupAmount] = useState(100000);

  const [ppobProvider, setPpobProvider] = useState(PPOB_CATEGORIES[0].providers[0]);
  const [ppobTarget, setPpobTarget] = useState('');
  const [ppobNominalIdx, setPpobNominalIdx] = useState(0);

  const [bankCode, setBankCode] = useState(INDONESIAN_BANKS[0].code);
  const [bankAccount, setBankAccount] = useState('');
  const [bankRecipient, setBankRecipient] = useState('');
  const [bankAmount, setBankAmount] = useState(50000);

  const [tarikMethod, setTarikMethod] = useState('Alfamart');
  const [tarikAmount, setTarikAmount] = useState(50000);

  const openPpob = (cat: PPOBCategoryMeta) => {
    setSelectedPpob(cat);
    setPpobProvider(cat.providers[0]);
    setPpobNominalIdx(0);
    setPpobTarget('');
    setError('');
    setMode('ppob');
  };

  const handleTopupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const channel = TOPUP_CHANNELS.find((c) => c.id === topupChannel) || TOPUP_CHANNELS[0];
    if (topupAmount < 10000) {
      setError('Minimal top up Rp 10.000.');
      return;
    }
    setError('');
    const tx: WalletTransaction = {
      id: generateTxId(),
      type: 'credit',
      category: 'Top Up',
      providerName: channel.label,
      senderName: channel.label,
      recipientName: profile.name,
      targetNumber: profile.phone || profile.email,
      amount: topupAmount,
      adminFee: channel.fee,
      total: topupAmount,
      status: 'SUKSES',
      note: 'Top up saldo TemanSekitar',
      createdAt: new Date().toISOString(),
    };
    onExecuteTransaction(tx);
    setMode('home');
    onOpenReceipt(tx.id);
  };

  const handlePpobSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (ppobTarget.trim().length < 5) {
      setError(`Masukkan ${selectedPpob.targetLabel} yang valid.`);
      return;
    }
    const nominal = selectedPpob.nominals[ppobNominalIdx] || selectedPpob.nominals[0];
    const total = nominal.amount + selectedPpob.adminFee;
    if (total > balance) {
      setError(`Saldo tidak mencukupi. Dibutuhkan ${formatRupiah(total)}.`);
      return;
    }
    setError('');
    onRequestPin(
      `Bayar ${selectedPpob.label}`,
      `Total ${formatRupiah(total)} ke ${ppobTarget.trim()}`,
      () => {
        const tx: WalletTransaction = {
          id: generateTxId(),
          type: 'debit',
          category: selectedPpob.id,
          providerName: ppobProvider,
          senderName: profile.name,
          recipientName: `${ppobProvider} (${nominal.label})`,
          targetNumber: ppobTarget.trim(),
          amount: nominal.amount,
          adminFee: selectedPpob.adminFee,
          total,
          status: 'SUKSES',
          tokenCode: selectedPpob.generatesToken ? generatePlnToken() : undefined,
          createdAt: new Date().toISOString(),
        };
        onExecuteTransaction(tx);
        setMode('home');
        onOpenReceipt(tx.id);
      }
    );
  };

  const handleBankTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const bank = INDONESIAN_BANKS.find((b) => b.code === bankCode) || INDONESIAN_BANKS[0];
    if (bankAccount.trim().length < 6) {
      setError('Nomor rekening minimal 6 digit.');
      return;
    }
    if (bankAmount < 10000) {
      setError('Minimal transfer Rp 10.000.');
      return;
    }
    const total = bankAmount + bank.adminFee;
    if (total > balance) {
      setError(`Saldo tidak mencukupi. Dibutuhkan ${formatRupiah(total)}.`);
      return;
    }
    setError('');
    onRequestPin(
      `Transfer ${bank.code}`,
      `${formatRupiah(total)} ke ${bankRecipient.trim() || 'Penerima'} (${bankAccount.trim()})`,
      () => {
        const tx: WalletTransaction = {
          id: generateTxId(),
          type: 'debit',
          category: 'Transfer Bank',
          providerName: bank.name,
          senderName: profile.name,
          recipientName: bankRecipient.trim() || `Rekening ${bank.code}`,
          targetNumber: `${bank.code} · ${bankAccount.trim()}`,
          amount: bankAmount,
          adminFee: bank.adminFee,
          total,
          status: 'SUKSES',
          createdAt: new Date().toISOString(),
        };
        onExecuteTransaction(tx);
        setMode('home');
        onOpenReceipt(tx.id);
      }
    );
  };

  const handleTarikSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fee = 2500;
    const total = tarikAmount + fee;
    if (tarikAmount < 20000) {
      setError('Minimal tarik tunai Rp 20.000.');
      return;
    }
    if (total > balance) {
      setError(`Saldo tidak mencukupi. Dibutuhkan ${formatRupiah(total)}.`);
      return;
    }
    setError('');
    onRequestPin(
      `Tarik Tunai ${tarikMethod}`,
      `Total ${formatRupiah(total)} (termasuk admin Rp 2.500)`,
      () => {
        const tx: WalletTransaction = {
          id: generateTxId(),
          type: 'debit',
          category: 'Tarik',
          providerName: `Tarik Tunai ${tarikMethod}`,
          senderName: profile.name,
          recipientName: `Kode Tarik ${tarikMethod}`,
          targetNumber: String(Math.floor(10000000 + Math.random() * 89999999)),
          amount: tarikAmount,
          adminFee: fee,
          total,
          status: 'SUKSES',
          createdAt: new Date().toISOString(),
        };
        onExecuteTransaction(tx);
        setMode('home');
        onOpenReceipt(tx.id);
      }
    );
  };

  const ppobQuickGrid = [
    { label: 'Pulsa', icon: Smartphone, onClick: () => openPpob(PPOB_CATEGORIES.find((c) => c.id === 'Pulsa')!) },
    { label: 'Data', icon: Wifi, onClick: () => openPpob(PPOB_CATEGORIES.find((c) => c.id === 'Paket Data')!) },
    { label: 'PLN', icon: Zap, onClick: () => openPpob(PPOB_CATEGORIES.find((c) => c.id === 'Token PLN')!) },
    { label: 'PDAM', icon: Droplets, onClick: () => openPpob(PPOB_CATEGORIES.find((c) => c.id === 'PDAM')!) },
    { label: 'BPJS', icon: HeartPulse, onClick: () => openPpob(PPOB_CATEGORIES.find((c) => c.id === 'BPJS')!) },
    { label: 'E-Wallet', icon: Wallet, onClick: () => openPpob(PPOB_CATEGORIES.find((c) => c.id === 'E-Money')!) },
    { label: 'Game', icon: Gamepad2, onClick: () => openPpob(PPOB_CATEGORIES.find((c) => c.id === 'Voucher Game')!) },
    { label: 'Transfer Bank', icon: Building2, onClick: () => { setError(''); setMode('transfer_bank'); } },
  ];

  return (
    <div className="h-full overflow-y-auto scrollbar-thin bg-slate-50 dark:bg-[#0B1120] p-4 sm:p-6">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 xl:col-span-8 space-y-6">
          {/* Balance Card */}
          <section className="rounded-3xl bg-gradient-to-br from-teal-700 via-teal-600 to-violet-700 text-white p-6 sm:p-7 shadow-md">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-teal-100 font-medium">Saldo TemanSekitar</p>
                <div className="flex items-center gap-3 mt-1">
                  <h1 className="text-3xl sm:text-4xl font-bold font-mono tabular-nums tracking-tight">
                    {hideBalance ? 'Rp •••••••' : formatRupiah(balance)}
                  </h1>
                  <button
                    type="button"
                    onClick={() => setHideBalance((v) => !v)}
                    aria-label="Sembunyikan saldo"
                    className="min-h-[36px] min-w-[36px] rounded-full bg-white/15 hover:bg-white/25 inline-flex items-center justify-center cursor-pointer"
                  >
                    {hideBalance ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <Wallet className="h-8 w-8 text-white/80 shrink-0" />
            </div>

            {/* 3 Primary Buttons: Top Up, Transfer, Tarik */}
            <div className="grid grid-cols-3 gap-2.5 mt-6">
              <button
                type="button"
                onClick={() => { setError(''); setMode('topup'); }}
                className="min-h-[48px] px-3 rounded-2xl bg-white text-teal-800 font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-teal-50 transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" /> Top Up
              </button>
              <button
                type="button"
                onClick={() => { setError(''); setMode('transfer_bank'); }}
                className="min-h-[48px] px-3 rounded-2xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Send className="h-4 w-4" /> Transfer
              </button>
              <button
                type="button"
                onClick={() => { setError(''); setMode('tarik'); }}
                className="min-h-[48px] px-3 rounded-2xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowDownLeft className="h-4 w-4" /> Tarik
              </button>
            </div>
          </section>

          {mode !== 'home' && (
            <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">
                  {mode === 'topup' && 'Top Up Saldo'}
                  {mode === 'ppob' && `Bayar / Beli ${selectedPpob.label}`}
                  {mode === 'transfer_bank' && 'Transfer Bank'}
                  {mode === 'tarik' && 'Tarik Tunai Saldo'}
                </h2>
                <button
                  type="button"
                  onClick={() => { setMode('home'); setError(''); }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Kembali
                </button>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              {mode === 'topup' && (
                <form onSubmit={handleTopupSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {TOPUP_CHANNELS.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setTopupChannel(ch.id)}
                        className={`p-3.5 rounded-2xl border text-left cursor-pointer ${
                          topupChannel === ch.id
                            ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <p className="text-sm font-semibold">{ch.label}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{ch.desc}</p>
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[50000, 100000, 250000, 500000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setTopupAmount(amt)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-mono font-semibold cursor-pointer ${
                          topupAmount === amt ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                        }`}
                      >
                        {formatRupiah(amt)}
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="w-full h-12 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm cursor-pointer"
                  >
                    Konfirmasi Top Up {formatRupiah(topupAmount)}
                  </button>
                </form>
              )}

              {mode === 'ppob' && (
                <form onSubmit={handlePpobSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold block mb-1">Provider</label>
                      <select
                        value={ppobProvider}
                        onChange={(e) => setPpobProvider(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                      >
                        {selectedPpob.providers.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold block mb-1">{selectedPpob.targetLabel}</label>
                      <input
                        type="text"
                        value={ppobTarget}
                        onChange={(e) => setPpobTarget(e.target.value)}
                        placeholder={selectedPpob.targetPlaceholder}
                        required
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {selectedPpob.nominals.map((nom, idx) => (
                      <button
                        key={nom.label}
                        type="button"
                        onClick={() => setPpobNominalIdx(idx)}
                        className={`p-3 rounded-xl border text-left cursor-pointer ${
                          ppobNominalIdx === idx
                            ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <p className="text-xs font-semibold">{nom.label}</p>
                        <p className="text-sm font-mono font-bold text-teal-700 dark:text-teal-400 tabular-nums mt-0.5">
                          {formatRupiah(nom.amount)}
                        </p>
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="w-full h-12 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm cursor-pointer"
                  >
                    Bayar {formatRupiah((selectedPpob.nominals[ppobNominalIdx]?.amount || 0) + selectedPpob.adminFee)}
                  </button>
                </form>
              )}

              {mode === 'transfer_bank' && (
                <form onSubmit={handleBankTransfer} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold block mb-1">Pilih Bank</label>
                      <select
                        value={bankCode}
                        onChange={(e) => setBankCode(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                      >
                        {INDONESIAN_BANKS.map((b) => (
                          <option key={b.code} value={b.code}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold block mb-1">Nomor Rekening</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={bankAccount}
                        onChange={(e) => setBankAccount(e.target.value.replace(/\D/g, ''))}
                        placeholder="1234567890"
                        required
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold block mb-1">Nama Penerima (opsional)</label>
                      <input
                        type="text"
                        value={bankRecipient}
                        onChange={(e) => setBankRecipient(e.target.value)}
                        placeholder="Nama pemilik rekening"
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold block mb-1">Nominal</label>
                      <input
                        type="number"
                        min={10000}
                        value={bankAmount}
                        onChange={(e) => setBankAmount(Number(e.target.value))}
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full h-12 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm cursor-pointer"
                  >
                    Bayar Transfer Bank
                  </button>
                </form>
              )}

              {mode === 'tarik' && (
                <form onSubmit={handleTarikSubmit} className="space-y-4">
                  <div className="grid grid-cols-3 gap-2">
                    {['Alfamart', 'Indomaret', 'ATM BCA'].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setTarikMethod(m)}
                        className={`min-h-[42px] rounded-xl text-xs font-semibold cursor-pointer ${
                          tarikMethod === m ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[50000, 100000, 200000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setTarikAmount(amt)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-mono font-semibold cursor-pointer ${
                          tarikAmount === amt ? 'bg-violet-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                        }`}
                      >
                        {formatRupiah(amt)}
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="w-full h-12 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm cursor-pointer"
                  >
                    Tarik Tunai {formatRupiah(tarikAmount)}
                  </button>
                </form>
              )}
            </section>
          )}

          {/* 8-Icon PPOB Grid */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
            <h2 className="text-base font-bold mb-4">Layanan PPOB &amp; Transfer</h2>
            <div className="grid grid-cols-4 gap-3">
              {ppobQuickGrid.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className="min-h-[82px] p-2.5 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-teal-500/60 hover:bg-teal-50/60 dark:hover:bg-teal-950/30 flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Icon className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                    <span className="text-[11px] font-semibold text-center leading-tight">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Transaction History */}
        <aside className="lg:col-span-5 xl:col-span-4">
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold">Riwayat Transaksi</h2>
              <span className="text-xs text-slate-500 font-mono tabular-nums">{transactions.length} struk</span>
            </div>
            <div className="space-y-2 divide-y divide-slate-100 dark:divide-slate-800">
              {transactions.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => onOpenReceipt(tx.id)}
                  className="w-full pt-3 pb-2 flex items-start justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl px-2 -mx-2 cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                        tx.type === 'credit'
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {tx.type === 'credit' ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{tx.category} · {tx.providerName}</p>
                      <p className="text-[11px] text-slate-400 font-mono mt-0.5 tabular-nums">
                        {formatDateTimeId(tx.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-mono font-bold tabular-nums ${
                        tx.type === 'credit' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {tx.type === 'credit' ? '+' : '-'}{formatRupiah(tx.total)}
                    </p>
                    <span className="inline-flex items-center gap-1 text-[10px] text-teal-700 dark:text-teal-400 font-medium mt-0.5">
                      <ReceiptText className="h-3 w-3" /> Struk
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
