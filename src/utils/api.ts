export interface TranslateResult {
  translatedText: string;
  detectedLanguageCode: string;
  detectedLanguageNameId: string;
}

export interface ModerationTextResult {
  allowed: boolean;
  category: string;
  reason: string;
  flaggedTerms: string[];
}

export interface ModerationMediaResult {
  allowed: boolean;
  shouldBlur: boolean;
  category: string;
  reason: string;
}

export async function translateText(
  text: string,
  targetLangCode: string,
  targetLangName: string
): Promise<TranslateResult> {
  const res = await fetch('/api/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, targetLangCode, targetLangName }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal menerjemahkan pesan.');
  return data as TranslateResult;
}

export async function transcribeAndTranslateAudio(
  audioBase64: string,
  mimeType: string,
  targetLangCode: string,
  targetLangName: string
): Promise<{ transcript: string } & TranslateResult> {
  const res = await fetch('/api/transcribe-translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audioBase64, mimeType, targetLangCode, targetLangName }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal memproses pesan suara.');
  return data as { transcript: string } & TranslateResult;
}

export async function synthesizeSpeech(
  text: string,
  languageCode: string,
  voice = 'Kore'
): Promise<{ audioBase64: string; mimeType: string }> {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, languageCode, voice }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal membuat suara terjemahan.');
  return data as { audioBase64: string; mimeType: string };
}

export async function moderateText(text: string): Promise<ModerationTextResult> {
  const res = await fetch('/api/moderate-text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal memeriksa keamanan teks.');
  return data as ModerationTextResult;
}

export async function moderateMedia(imageBase64: string, mimeType: string): Promise<ModerationMediaResult> {
  const res = await fetch('/api/moderate-media', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64, mimeType }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal memindai keamanan gambar.');
  return data as ModerationMediaResult;
}

export async function fetchContactReply(payload: {
  contactName: string;
  contactLangName: string;
  contactLangCode: string;
  contactCity: string;
  userMessage: string;
  history: Array<{ fromMe: boolean; text: string }>;
}): Promise<string> {
  const res = await fetch('/api/chat-reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Kontak tidak dapat membalas.');
  return data.reply as string;
}
