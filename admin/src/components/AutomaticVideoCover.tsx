'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { uploadImagem } from '@/lib/upload';
import { ImageCropper } from './admin/ImageCropper';

export function AutomaticVideoCover({ videoUrl, onCoverChange, aspect = 4 / 3, controlsOnly = false, coverValue }: { videoUrl?: string; onCoverChange?: (url: string) => void; aspect?: number; controlsOnly?: boolean; coverValue?: string }) {
  const [cropImage, setCropImage] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string>();
  const saveCrop = async (blob: Blob) => {
    setCropImage(undefined);
    setSaving(true);
    setMessage(undefined);
    try {
      const uploaded = await uploadImagem(new File([blob], 'capa-exercicio.jpg', { type: 'image/jpeg' }));
      onCoverChange?.(uploaded.url);
      setMessage('Recorte aplicado ao formulário. Publique as edições para atualizar o aplicativo.');
    } catch { setMessage('Não foi possível salvar o recorte. Tente novamente.'); }
    finally { setSaving(false); }
  };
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
        if (data.status === 'ready' && data.url && generate?.video === videoUrl && onCoverChange) setCropImage(data.url);
        if (data.status === 'pending') {
          if (++attempts < 100) timer = setTimeout(() => void poll(), 3000);
          else { setResult({ video: videoUrl, status: 'unavailable' }); setMessage('A geração está demorando mais que o esperado. Tente consultar novamente em instantes.'); }
        }
      } catch { if (!cancelled) { setResult({ video: videoUrl, status: 'unavailable' }); setMessage('Não foi possível consultar a geração. Verifique a conexão e tente novamente.'); } }
    };
    void poll(generate?.video === videoUrl);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [videoUrl, generate]);
  if (!videoUrl) return null;
  const current = result?.video === videoUrl ? result : undefined;
  const busy = !current || ['loading', 'pending'].includes(current.status);
  const generateCover = () => {
    setMessage(undefined);
    if (current?.url) setCropImage(current.url);
    else setGenerate(previous => ({ video: videoUrl, attempt: (previous?.attempt || 0) + 1 }));
  };
  if (controlsOnly) return <div className="mt-2 text-center text-xs text-gray-500" aria-busy={busy || saving}>
    {cropImage && <ImageCropper image={cropImage} aspect={aspect} onCropComplete={saveCrop} onCancel={() => setCropImage(undefined)} />}
    {message && <p role="status" className="mb-2">{message}</p>}
    <button type="button" disabled={busy || saving} className="rounded border border-[#c8921a] px-3 py-2 text-[#c8921a] disabled:opacity-50" onClick={generateCover}>
      {saving ? 'Salvando capa…' : busy ? (current?.status === 'pending' ? 'Gerando capa…' : 'Consultando capa…') : coverValue ? 'Gerar nova capa do vídeo' : 'Gerar capa do vídeo'}
    </button>
  </div>;
  return <div className="mt-2 text-center text-xs text-gray-500" aria-busy={busy || saving}>
    {cropImage && <ImageCropper image={cropImage} aspect={aspect} onCropComplete={saveCrop} onCancel={() => setCropImage(undefined)} />}
    {message && <p role="status" className="mb-2">{message}</p>}
    {current?.url ? <><img src={current.url} alt="Capa automática do vídeo" className="mx-auto w-32 rounded object-cover" onError={() => setResult({ video: videoUrl, status: 'unavailable' })} /><p>Capa automática pronta. Uma capa enviada manualmente tem prioridade.</p>
      {onCoverChange && <button type="button" disabled={saving} className="mt-2 rounded border border-[#c8921a] px-3 py-2 text-[#c8921a] disabled:opacity-50" onClick={() => setCropImage(current.url)}>{saving ? 'Salvando recorte…' : 'Ajustar capa'}</button>}
    </> : <>
      <p role="status">{busy ? (current?.status === 'pending' || generate?.video === videoUrl ? 'Gerando capa no servidor… Vídeos maiores podem levar alguns minutos.' : 'Consultando se já existe uma capa…') : 'Capa automática ainda não disponível. Gere a imagem antes de liberar o vídeo aos usuários.'}</p>
      <button type="button" disabled={busy} className="mt-2 rounded border px-3 py-2 disabled:opacity-50" onClick={event => { event.stopPropagation(); setMessage(undefined); setGenerate(previous => ({ video: videoUrl, attempt: (previous?.attempt || 0) + 1 })); }}>{busy ? <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />{current?.status === 'pending' || generate?.video === videoUrl ? 'Gerando…' : 'Consultando…'}</span> : 'Gerar capa'}</button>
    </>}
  </div>;
}
