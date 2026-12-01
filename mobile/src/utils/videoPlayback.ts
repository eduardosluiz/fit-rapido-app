export function normalizeVideoUrl(value: string, apiUrl: string): string | null {
  const text = value?.trim();
  if (!text) return null;
  try {
    const url = new URL(text, apiUrl);
    if (!['https:', 'http:'].includes(url.protocol)) return null;
    return url.href;
  } catch { return null; }
}

// Keep raw native errors (which may contain signed URLs) out of the UI.
export function videoFailure(reason: string) {
  reason = reason.replace(/https?:\/\/\S+/gi, '[url]');
  if (/timeout|timed out/i.test(reason)) return { code: 'VIDEO_TIMEOUT', message: 'O vídeo demorou demais para responder. Tente novamente.' };
  if (/404|410|not found/i.test(reason)) return { code: 'VIDEO_NOT_FOUND', message: 'Este vídeo não está disponível no servidor.' };
  if (/401|403|forbidden|unauthorized/i.test(reason)) return { code: 'VIDEO_ACCESS', message: 'O servidor não permitiu acessar este vídeo.' };
  if (/decoder|codec|format|parsing|extractor|unsupported|malformed/i.test(reason)) return { code: 'VIDEO_FORMAT', message: 'Não foi possível reproduzir o formato deste vídeo neste aparelho.' };
  if (/network|connect|host|ssl|certificate|http|ioexception/i.test(reason)) return { code: 'VIDEO_NETWORK', message: 'Não foi possível acessar o servidor do vídeo. Tente novamente ou teste outra rede.' };
  return { code: 'VIDEO_PLAYBACK', message: 'Não foi possível reproduzir este vídeo. Tente novamente.' };
}
