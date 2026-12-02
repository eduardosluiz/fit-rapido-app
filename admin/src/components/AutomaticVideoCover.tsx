'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export function AutomaticVideoCover({ videoUrl }: { videoUrl?: string }) {
  const [result, setResult] = useState<{ video: string; url?: string; status: string }>();
  const [generate, setGenerate] = useState<{ video: string; attempt: number }>();
  useEffect(() => {
    if (!videoUrl) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    setResult({ video: videoUrl, status: 'loading' });
    const poll = async (prepare = false) => {
      try {
        const data = prepare ? await api.prepareVideoThumbnail(videoUrl) : await api.getVideoThumbnail(videoUrl);
        if (cancelled) return;
        setResult({ video: videoUrl, ...data });
        if (data.status === 'pending') {
          if (++attempts < 100) timer = setTimeout(() => void poll(), 3000);
          else setResult({ video: videoUrl, status: 'unavailable' });
        }
      } catch { if (!cancelled) setResult({ video: videoUrl, status: 'unavailable' }); }
    };
    void poll(generate?.video === videoUrl);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [videoUrl, generate]);
  if (!videoUrl) return null;
  const current = result?.video === videoUrl ? result : undefined;
  const busy = !current || ['loading', 'pending'].includes(current.status);
  return <div className="mt-2 text-center text-xs text-gray-500">
    {current?.url ? <><img src={current.url} alt="Capa automática do vídeo" className="mx-auto w-32 rounded object-cover" onError={() => setResult({ video: videoUrl, status: 'unavailable' })} /><p>Capa automática pronta. Uma capa enviada manualmente tem prioridade.</p></> : <>
      <p>{busy ? 'Verificando ou preparando a capa…' : 'Capa automática ainda não disponível. Gere a imagem antes de liberar o vídeo aos usuários.'}</p>
      <button type="button" disabled={busy} className="mt-2 rounded border px-3 py-2 disabled:opacity-50" onClick={event => { event.stopPropagation(); setGenerate(previous => ({ video: videoUrl, attempt: (previous?.attempt || 0) + 1 })); }}>Gerar capa</button>
    </>}
  </div>;
}
