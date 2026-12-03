'use client';

import { useState, useRef, useEffect, useId } from 'react';
import { AutomaticVideoCover } from '@/components/AutomaticVideoCover';
import { uploadImagem, uploadVideo } from '@/lib/upload';
import { getMediaUrl } from '@/lib/media';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { ImageCropper } from './ImageCropper';
import { VideoUploadProgress } from '../VideoUploadProgress';

interface FileUploadProps {
  type: 'imagem' | 'video';
  value?: string;
  onChange: (url: string) => void;
  label?: string;
  accept?: string;
  error?: string;
  hideUrlInput?: boolean; 
  compact?: boolean; 
  aspect?: number;
  showAutomaticCover?: boolean;
  onCoverChange?: (url: string) => void;
}

export function FileUpload({ type, value, onChange, label, accept, error, hideUrlInput = false, compact = false, aspect = 4 / 3, onCoverChange, showAutomaticCover = true }: FileUploadProps) {
  const reactId = useId();
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(value || null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPreview(value || null);
  }, [value]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (type === 'video') {
      const maxSize = 2 * 1024 * 1024 * 1024; // 2GB
      if (file.size > maxSize) {
        const msg = `O vídeo selecionado (${(file.size / (1024 * 1024)).toFixed(1)}MB) excede o limite de 2GB (2000MB). Comprima o vídeo antes de enviar.`;
        setUploadError(msg);
        alert(msg);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
    }

    if (type === 'imagem') {
      setOriginalFile(file);
      const reader = new FileReader();
      reader.onload = () => {
        setSelectedImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    } else {
      setUploadError(null);
      setUploading(true);
      setProgress(0);
      try {
        const uploadResponse = await uploadVideo(file, setProgress);
        setPreview(uploadResponse.url);
        onChange(uploadResponse.url);
      } catch (err: any) {
        const msg = err.message || 'Erro ao fazer upload';
        setUploadError(msg);
        if (compact) {
          alert(`Falha no upload: ${msg}`);
        }
      } finally {
        setUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    }
  };

  const onCropComplete = async (croppedBlob: Blob) => {
    setSelectedImage(null);
    setUploadError(null);
    setUploading(true);

    try {
      const croppedFile = new File([croppedBlob], originalFile?.name || 'image.jpg', { type: 'image/jpeg' });
      const uploadResponse = await uploadImagem(croppedFile);
      setPreview(uploadResponse.url);
      onChange(uploadResponse.url);
    } catch (err: any) {
      setUploadError(err.message || 'Erro ao fazer upload');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemove = () => {
    setPreview(null);
    onChange('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const defaultAccept = type === 'imagem' 
    ? 'image/jpeg,image/png,image/jpg,image/webp,image/gif' 
    : 'video/mp4,video/webm,video/quicktime';

  const displayError = error || uploadError;
  const fileInputId = `file-upload-${type}-${reactId}`;

  const cancelCrop = () => {
    setSelectedImage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };
  const cropDialog = selectedImage ? <ImageCropper image={selectedImage}
    onCropComplete={onCropComplete} onCancel={cancelCrop} aspect={aspect} /> : null;
  const adjustCover = type === 'imagem' && preview ? <button type="button" disabled={uploading}
    className="mt-2 block rounded border border-[#c8921a] px-3 py-2 text-xs text-[#c8921a] disabled:opacity-50"
    onClick={() => { setOriginalFile(null); setSelectedImage(getMediaUrl(preview)); }}>Ajustar capa</button> : null;

  // Modo compacto: apenas botão pequeno
  if (compact) {
    return (
      <div className="relative">
        {cropDialog}
        <input
          ref={fileInputRef}
          type="file"
          accept={accept || defaultAccept}
          onChange={handleFileChange}
          disabled={uploading}
          className="hidden"
          id={fileInputId}
        />
        {preview ? (
          <div className="relative">
            {type === 'imagem' ? (
              <img
                src={getMediaUrl(preview)}
                alt="Preview"
                className="w-12 h-12 rounded border-2 border-border object-cover"
              />
            ) : (
              <video
                src={`${getMediaUrl(preview)}#t=0.5`}
                className="h-10 w-14 rounded-md border border-gray-200 bg-black object-cover"
                muted
                playsInline
                preload="metadata"
              />
            )}
            <button
              type="button"
              onClick={handleRemove}
              className="media-remove-button absolute -right-1.5 -top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-red-100 bg-white text-red-500 shadow-sm transition-all hover:bg-red-50"
              title="Remover mídia"
            >
              <i className="bx bx-trash text-[11px]"></i>
            </button>
          </div>
        ) : (
          <Label
            htmlFor={fileInputId}
            className={cn(
              "inline-flex items-center justify-center w-12 h-12 rounded border-2 border-dashed cursor-pointer",
              "transition-all duration-200",
              uploading
                ? 'bg-muted border-muted-foreground/30 opacity-50 cursor-not-allowed'
                : 'bg-background border-border hover:border-[#c8921a] hover:bg-accent'
            )}
            title={type === 'imagem' ? 'Adicionar Imagem' : 'Adicionar Vídeo/GIF'}
          >
            {uploading ? (
              <div className="w-4 h-4 border-2 border-[#c8921a] border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <i className={cn(
                "text-[#c8921a] text-lg",
                type === 'imagem' ? 'bx bx-image' : 'bx bx-video'
              )}></i>
            )}
          </Label>
        )}
        {adjustCover}
        {type === 'video' && showAutomaticCover && preview && <details className="relative mt-1">
          <summary className="cursor-pointer text-xs text-[#c8921a]">Capa</summary>
          <div className="absolute right-0 z-50 w-64 max-w-[80vw] rounded-lg border bg-white p-3 shadow-lg dark:bg-[#171717]">
            <AutomaticVideoCover videoUrl={preview} onCoverChange={onCoverChange} aspect={aspect} />
          </div>
        </details>}
        {uploading && type === 'video' && <VideoUploadProgress percent={progress} />}
        {displayError && <p className="text-xs text-destructive" role="alert">{displayError}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {cropDialog}
      {adjustCover}
      {type === 'video' && showAutomaticCover && preview && <AutomaticVideoCover videoUrl={preview} onCoverChange={onCoverChange} aspect={aspect} />}
      {label && (
        <Label className="text-sm font-normal text-foreground">
          {label}
        </Label>
      )}
      
      {/* Preview */}
      {preview && (
        <div className="relative inline-block" style={{ maxWidth: '280px', width: '100%' }}>
          {type === 'imagem' ? (
            <>
              <img
                src={getMediaUrl(preview)}
                alt="Preview"
                className={cn(
                  "rounded-lg border-2 border-border",
                  "w-full max-w-[280px] h-[120px] object-cover"
                )}
              />
              <button
                type="button"
                onClick={handleRemove}
                className="media-remove-button absolute right-2 top-2 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-red-100 bg-white text-red-500 shadow-sm transition-all hover:bg-red-50"
                title="Remover imagem"
              >
                <i className="bx bx-trash text-xs"></i>
              </button>
            </>
          ) : (
            <>
              <video
                src={getMediaUrl(preview)}
                controls
                className={cn(
                  "rounded-lg border-2 border-border",
                  "w-full max-w-[280px] h-[120px] object-cover"
                )}
              />
              <button
                type="button"
                onClick={handleRemove}
                className="media-remove-button absolute right-2 top-2 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-red-100 bg-white text-red-500 shadow-sm transition-all hover:bg-red-50"
                title="Remover vídeo"
              >
                <i className="bx bx-trash text-xs"></i>
              </button>
            </>
          )}
        </div>
      )}

      {/* Upload Button */}
      {!preview && (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept={accept || defaultAccept}
            onChange={handleFileChange}
            disabled={uploading}
            className="hidden"
            id={fileInputId}
          />
          <Label
            htmlFor={fileInputId}
            className={cn(
              "inline-flex items-center gap-2 px-4 py-2 rounded-md border-2 border-dashed cursor-pointer",
              "transition-all duration-200",
              uploading
                ? 'bg-muted border-muted-foreground/30 opacity-50 cursor-not-allowed'
                : 'bg-background border-border hover:border-[#c8921a] hover:bg-accent'
            )}
          >
            {uploading ? (
              <>
                <div className="w-4 h-4 border-2 border-[#c8921a] border-t-transparent rounded-full animate-spin"></div>
                <span className="text-sm text-muted-foreground">Enviando...</span>
              </>
            ) : (
              <>
                <i className="bx bx-cloud-upload text-[#c8921a] text-lg"></i>
                <span className="text-sm font-normal text-foreground">
                  {type === 'imagem' ? 'Enviar Imagem' : 'Enviar Vídeo'}
                </span>
              </>
            )}
          </Label>
        </div>
      )}

      {/* Manual URL Input - Oculto quando hideUrlInput é true */}
      {uploading && type === 'video' && <VideoUploadProgress percent={progress} />}
      {!hideUrlInput && (
        <div>
          <Input
            type="url"
            value={preview || ''}
            onChange={(e) => {
              setPreview(e.target.value);
              onChange(e.target.value);
            }}
            placeholder={`URL da ${type === 'imagem' ? 'imagem' : 'vídeo'}`}
            className={cn(
              displayError && "border-destructive focus-visible:ring-destructive"
            )}
          />
          <p className="text-xs text-muted-foreground mt-1">
            Ou informe a URL diretamente
          </p>
        </div>
      )}

      {/* Error Message */}
      {displayError && (
        <p className="text-xs text-destructive flex items-center gap-1">
          <i className="bx bx-error-circle"></i>
          {displayError}
        </p>
      )}
    </div>
  );
}
