import React, { useEffect, useState } from 'react';
import { Image, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api, getImageUrl } from '../services/api';

const cached = new Map<string, string>();
export default function VideoCover({ cover, video }: { cover?: string; video?: string }) {
  const [generated, setGenerated] = useState<{ video: string; url: string } | null>(null);
  const [failedCover, setFailedCover] = useState<string>();
  const manual = cover && failedCover !== cover ? getImageUrl(cover) : undefined;
  useEffect(() => {
    if (manual || !video) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    const load = async () => {
      try {
        const hit = cached.get(video);
        const result = hit ? { status: 'ready', url: hit } : await api.getVideoThumbnail(getImageUrl(video)!);
        if (cancelled) return;
        if (result.status === 'ready' && result.url) {
          if (cached.size > 200) cached.clear();
          cached.set(video, result.url); setGenerated({ video, url: result.url });
        } else if (result.status === 'pending' && ++attempts < 40) timer = setTimeout(load, 3000);
      } catch { /* Playback remains available when preview generation is unavailable. */ }
    };
    void load();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [manual, video]);
  const uri = manual || (generated?.video === video ? generated?.url : undefined);
  return uri ? <Image source={{ uri }} style={StyleSheet.absoluteFillObject} resizeMode="cover" onError={() => {
    if (manual) setFailedCover(cover); else { if (video) cached.delete(video); setGenerated(null); }
  }} /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#29241e' }}>
    <Ionicons name="videocam-outline" size={42} color="#c8921a" />
  </View>;
}
