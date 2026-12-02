import React, { useEffect, useState } from 'react';
import { Image, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { api, getImageUrl } from '../services/api';

const cached = new Map<string, string>();
export default function VideoCover({ cover, video }: { cover?: string; video?: string }) {
  const [generated, setGenerated] = useState<{ video: string; url: string } | null>(null);
  const [failedCover, setFailedCover] = useState<string>();
  const [state, setState] = useState<'loading' | 'unavailable' | 'ready'>('loading');
  const [retry, setRetry] = useState(0);
  const manual = cover && failedCover !== cover ? getImageUrl(cover) : undefined;
  useEffect(() => {
    if (manual || !video) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    setState('loading');
    const load = async () => {
      try {
        const result = cached.has(video) ? { status: 'ready', url: cached.get(video) } : await api.getVideoThumbnail(getImageUrl(video)!);
        if (cancelled) return;
        if (result.status === 'ready' && result.url) {
          if (cached.size >= 200) cached.clear();
          cached.set(video, result.url);
          setGenerated({ video, url: result.url }); setState('ready');
          void AsyncStorage.setItem('@video-cover:' + video, JSON.stringify({ url: result.url, expires: Date.now() + 7 * 86400_000 })).catch(() => {});
        } else if (result.status === 'pending' && ++attempts < 10) timer = setTimeout(load, 3000);
        else setState('unavailable');
      } catch {
        if (cancelled) return;
        if (++attempts < 3) timer = setTimeout(load, 2000);
        else setState('unavailable');
      }
    };
    void (async () => {
      try {
        const stored = JSON.parse(await AsyncStorage.getItem('@video-cover:' + video) || 'null');
        if (stored?.expires > Date.now() && typeof stored.url === 'string') cached.set(video, stored.url);
      } catch { /* Cache failures must not block the preview. */ }
      if (!cancelled) void load();
    })();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [manual, video, retry]);
  const uri = manual || (generated?.video === video ? generated?.url : undefined);
  return uri ? <Image source={{ uri }} style={StyleSheet.absoluteFillObject} resizeMode="cover" onError={() => {
    if (manual) setFailedCover(cover);
    else {
      if (video) { cached.delete(video); void AsyncStorage.removeItem('@video-cover:' + video).catch(() => {}); }
      setGenerated(null); setState('unavailable');
    }
  }} /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', padding: 12, backgroundColor: '#29241e' }}>
    <Ionicons name="videocam-outline" size={26} color="#c8921a" />
    <Text style={{ color: '#ddd', fontSize: 12 }}>{state === 'loading' ? 'Carregando imagem…' : 'Prévia indisponível. O vídeo pode ser assistido.'}</Text>
    {state === 'unavailable' && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Tentar carregar imagem novamente" onPress={event => { event.stopPropagation(); setRetry(value => value + 1); }}>
      <Text style={{ color: '#FFD26F', padding: 8 }}>Tentar imagem novamente</Text>
    </TouchableOpacity>}
  </View>;
}
