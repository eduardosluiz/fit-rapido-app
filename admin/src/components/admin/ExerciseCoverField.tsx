'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { uploadImagem } from '@/lib/upload';
import { FileUpload } from './FileUpload';
import { ImageCropper } from './ImageCropper';

interface Props {
  videoUrl?: string;
  value?: string;
  onChange: (url: string) => void;
}

export function ExerciseCoverField(props: Props) {
  return <CoverEditor key={props.videoUrl || 'no-video'} {...props} />;
}

function CoverEditor({ videoUrl, value, onChange }: Props) {
  const [automaticCover, setAutomaticCover] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [crop, setCrop] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  useEffect(() => {
    if (!videoUrl) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let polls = 0;
    setBusy(true);
    const poll = async (prepare = false) => {
      try {
        const result = prepare ? await api.prepareVideoThumbnail(videoUrl) : await api.getVideoThumbnail(videoUrl);
        if (cancelled) return;
        if (result.status === 'ready' && result.url) {
          setAutomaticCover(result.url);
          setBusy(false);
          setMessage('');
          if (attempt > 0) setCrop(result.url);
        } else if (result.status === 'pending' && ++polls < 100) {
          setMessage('Preparando capa…');
          timer = setTimeout(() => void poll(), 3000);
        } else {
          setBusy(false);
          setMessage(attempt > 0 ? 'Não foi possível obter a capa. Tente novamente.' : '');
        }
      } catch {
        if (!cancelled) { setBusy(false); setMessage('Não foi possível consultar a capa. Tente novamente.'); }
      }
    };
    void poll(attempt > 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [videoUrl, attempt]);

  const saveCrop = async (blob: Blob) => {
    setCrop(undefined);
    setBusy(true);
    setMessage('Salvando capa…');
    try {
      const result = await uploadImagem(new File([blob], 'capa-exercicio.jpg', { type: 'image/jpeg' }));
      if (!mounted.current) return;
      onChange(result.url);
      setMessage('Capa aplicada. Publique as edições para atualizar o aplicativo.');
    } catch {
      if (mounted.current) setMessage('Não foi possível salvar a capa. Tente novamente.');
    } finally { if (mounted.current) setBusy(false); }
  };

  return <div data-testid="exercise-cover-field" className="space-y-2">
    <div className="modality-cover-field exercise-cover-preview flex min-h-[120px] items-center justify-center overflow-hidden">
      <FileUpload type="imagem" value={value || automaticCover} onChange={onChange} hideUrlInput />
    </div>
    {crop && <ImageCropper image={crop} aspect={4 / 3} onCropComplete={saveCrop} onCancel={() => setCrop(undefined)} />}
    {message && <p role="status" className="text-center text-xs text-gray-500">{message}</p>}
    {videoUrl && <button type="button" disabled={busy} className="rounded border border-[#c8921a] px-3 py-2 text-xs text-[#c8921a] disabled:opacity-50"
      onClick={() => { setMessage(''); if (automaticCover) setCrop(automaticCover); else setAttempt(n => n + 1); }}>
      {busy ? 'Preparando capa…' : value || automaticCover ? 'Usar imagem do vídeo' : 'Gerar capa do vídeo'}
    </button>}
  </div>;
}
