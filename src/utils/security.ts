import type { WalletTransaction } from '../types/app';

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTimeId(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function generateInviteCode(name: string): string {
  const clean = (name || 'TS').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'TMN';
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${clean}${rand}`;
}

export function generateTxId(): string {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const seq = String(Math.floor(100000 + Math.random() * 899999));
  return `TS-${ymd}-${seq}`;
}

export function generatePlnToken(): string {
  const groups: string[] = [];
  for (let i = 0; i < 5; i++) {
    groups.push(String(Math.floor(1000 + Math.random() * 8999)));
  }
  return groups.join('-');
}

export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistanceLabel(km: number, hideExact: boolean, city: string): string {
  if (hideExact) return city;
  if (km < 1) return `${Math.max(100, Math.round(km * 1000))} m dari kamu`;
  if (km < 100) return `${km.toFixed(1)} km dari kamu`;
  return `${Math.round(km).toLocaleString('id-ID')} km dari kamu`;
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export function calculateAge(birthDateIso: string): number {
  if (!birthDateIso) return 24;
  const b = new Date(birthDateIso);
  if (Number.isNaN(b.getTime())) return 24;
  const diff = Date.now() - b.getTime();
  return Math.max(13, Math.floor(diff / (365.25 * 24 * 3600_000)));
}

export async function sha256Hex(text: string): Promise<string> {
  try {
    const encoded = new TextEncoder().encode(`temansekitar:${text}`);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    let h = 0;
    for (let i = 0; i < text.length; i++) {
      h = (h * 31 + text.charCodeAt(i)) >>> 0;
    }
    return h.toString(16);
  }
}

export async function encryptMessageSignature(text: string): Promise<string> {
  const full = await sha256Hex(`${text}:${Date.now()}`);
  return full.slice(0, 12);
}

// Downloadable high-res JPG Digital Receipt rendered on Canvas (no external library)
export function downloadReceiptAsJpg(tx: WalletTransaction): void {
  const w = 720;
  const h = tx.tokenCode ? 1040 : 940;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  // Header band (Teal -> Purple subtle brand header)
  const grad = ctx.createLinearGradient(0, 0, w, 170);
  grad.addColorStop(0, '#0D9488');
  grad.addColorStop(1, '#7C3AED');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, 170);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TemanSekitar', w / 2, 72);

  ctx.font = '500 18px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('STRUK DIGITAL RESMI', w / 2, 108);

  ctx.font = 'bold 16px sans-serif';
  ctx.fillStyle = '#CCFBF1';
  ctx.fillText('STATUS: SUKSES', w / 2, 142);

  const drawRow = (label: string, value: string, y: number, bold = false) => {
    ctx.textAlign = 'left';
    ctx.font = bold ? 'bold 20px sans-serif' : '400 18px sans-serif';
    ctx.fillStyle = bold ? '#0F172A' : '#64748B';
    ctx.fillText(label, 52, y);
    ctx.textAlign = 'right';
    ctx.font = bold ? 'bold 20px monospace' : '600 18px monospace';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(value, w - 52, y);
  };

  let y = 230;
  drawRow('Tanggal & Jam', formatDateTimeId(tx.createdAt), y);
  y += 48;
  drawRow('ID Transaksi', tx.id, y);
  y += 48;
  drawRow('Layanan', `${tx.category} - ${tx.providerName}`, y);

  y += 38;
  ctx.strokeStyle = '#E2E8F0';
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(52, y);
  ctx.lineTo(w - 52, y);
  ctx.stroke();
  ctx.setLineDash([]);

  y += 52;
  drawRow('Pengirim', tx.senderName, y);
  y += 48;
  drawRow('Penerima', tx.recipientName, y);
  y += 48;
  drawRow('Nomor Tujuan', tx.targetNumber, y);

  if (tx.tokenCode) {
    y += 44;
    ctx.fillStyle = '#F0FDFA';
    ctx.fillRect(52, y, w - 104, 92);
    ctx.strokeStyle = '#99F6E4';
    ctx.lineWidth = 2;
    ctx.strokeRect(52, y, w - 104, 92);
    ctx.textAlign = 'center';
    ctx.font = '600 15px sans-serif';
    ctx.fillStyle = '#0F766E';
    ctx.fillText('KODE TOKEN PLN', w / 2, y + 32);
    ctx.font = 'bold 24px monospace';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(tx.tokenCode, w / 2, y + 68);
    y += 120;
  }

  y += 38;
  ctx.strokeStyle = '#E2E8F0';
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(52, y);
  ctx.lineTo(w - 52, y);
  ctx.stroke();
  ctx.setLineDash([]);

  y += 52;
  drawRow('Nominal', formatRupiah(tx.amount), y);
  y += 48;
  drawRow('Biaya Admin', tx.adminFee === 0 ? 'GRATIS' : formatRupiah(tx.adminFee), y);
  y += 60;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(42, y - 34, w - 84, 58);
  drawRow('TOTAL', formatRupiah(tx.total), y, true);

  y += 78;
  ctx.textAlign = 'center';
  ctx.font = '400 15px sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('Simpan struk ini sebagai bukti transaksi yang sah.', w / 2, y);
  ctx.fillText('Terima kasih telah menggunakan TemanSekitar.', w / 2, y + 28);

  const link = document.createElement('a');
  link.download = `Struk-${tx.id}.jpg`;
  link.href = canvas.toDataURL('image/jpeg', 0.94);
  link.click();
}

export function buildReceiptShareText(tx: WalletTransaction): string {
  const lines = [
    '*STRUK DIGITAL TEMANSEKITAR*',
    '----------------------------',
    `Status       : ${tx.status}`,
    `Tanggal/Jam  : ${formatDateTimeId(tx.createdAt)}`,
    `ID Transaksi : ${tx.id}`,
    `Layanan      : ${tx.category} (${tx.providerName})`,
    `Pengirim     : ${tx.senderName}`,
    `Penerima     : ${tx.recipientName}`,
    `No. Tujuan   : ${tx.targetNumber}`,
  ];
  if (tx.tokenCode) {
    lines.push(`Kode Token   : ${tx.tokenCode}`);
  }
  lines.push(
    `Nominal      : ${formatRupiah(tx.amount)}`,
    `Biaya Admin  : ${tx.adminFee === 0 ? 'GRATIS' : formatRupiah(tx.adminFee)}`,
    `Total        : ${formatRupiah(tx.total)}`,
    '----------------------------',
    'Terima kasih telah bertransaksi di TemanSekitar.'
  );
  return lines.join('\n');
}

// Attempt real Web Bluetooth ESC/POS thermal printer write, fallback gracefully to browser print dialog
export async function printThermalReceipt(tx: WalletTransaction): Promise<'bluetooth' | 'browser'> {
  const nav = navigator as Navigator & {
    bluetooth?: {
      requestDevice: (opts: unknown) => Promise<{
        gatt?: {
          connect: () => Promise<{
            getPrimaryServices: () => Promise<
              Array<{
                getCharacteristics: () => Promise<
                  Array<{
                    properties: { write?: boolean; writeWithoutResponse?: boolean };
                    writeValue: (data: BufferSource) => Promise<void>;
                  }>
                >;
              }>
            >;
          }>;
        };
      }>;
    };
  };

  if (nav.bluetooth) {
    try {
      const device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb'],
      });
      const server = await device.gatt?.connect();
      const services = await server?.getPrimaryServices();
      if (services && services.length > 0) {
        const chars = await services[0].getCharacteristics();
        const writable = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
        if (writable) {
          const text = buildReceiptShareText(tx) + '\n\n\n';
          const bytes = new TextEncoder().encode(text);
          await writable.writeValue(bytes);
          return 'bluetooth';
        }
      }
    } catch {
      // User cancelled or Bluetooth unavailable — fall back to print dialog
    }
  }
  window.print();
  return 'browser';
}

export function fileToBase64(file: File): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
      resolve({ dataUrl, base64, mimeType: file.type || 'application/octet-stream' });
    };
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}
