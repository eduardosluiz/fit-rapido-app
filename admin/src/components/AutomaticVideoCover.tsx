'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export function AutomaticVideoCover({ videoUrl }: { videoUrl?: string }) {
  const [result, setResult] = useState<{ video: string; url?: string; status: string }>();
  useEffect(() => {
    if (!videoUrl) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    const poll = async () => {
      try {
        const data = await api.getVideoThumbnail(videoUrl);
        if (cancelled) return;
        setResult({ video: videoUrl, ...data });
        if (data.status === 'pending' && ++attempts < 40) timer = setTimeout(poll, 3000);
      } catch { if (!cancelled) setResult({ video: videoUrl, status: 'unavailable' }); }
    };
    void poll();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [videoUrl]);
  if (!videoUrl) return null;
  const current = result?.video === videoUrl ? result : undefined;
  return <div className="mt-2 text-center text-xs text-gray-500">
    {current?.url ? <><img src={current.url} alt="Capa automática do vídeo" className="mx-auto w-32 rounded object-cover" /><p>Capa automática. Envie uma imagem acima para substituí-la.</p></> :
      <p>{current?.status === 'unavailable' ? 'Não foi possível gerar a capa. Você pode enviar uma imagem; o vídeo continua disponível.' : 'Preparando capa automática do vídeo…'}</p>}
  </div>;
}
