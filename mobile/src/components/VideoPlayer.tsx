import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, StatusBar, Platform } from 'react-native';
import { Video, ResizeMode, AVPlaybackStatus } from 'expo-av';
import { SafeAreaView, SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '../services/api';
import { normalizeVideoUrl, videoFailure } from '../utils/videoPlayback';

interface VideoPlayerProps {
  videoUrl: string;
  title?: string;
  onClose?: () => void;
}

export default function VideoPlayer(props: VideoPlayerProps) {
  // A new URL gets a fresh player, including loading/error and compatibility state.
  return <SafeAreaProvider initialMetrics={initialWindowMetrics} style={styles.container}>
    <VideoSession key={props.videoUrl} {...props} />
  </SafeAreaProvider>;
}

function VideoSession(props: VideoPlayerProps) {
  const [attempt, setAttempt] = useState(0);
  const [compatible, setCompatible] = useState(false);
  return <PlaybackAttempt key={String(attempt) + ':' + compatible} {...props}
    compatible={compatible}
    retry={() => setAttempt(value => value + 1)}
    tryCompatible={() => setCompatible(true)} />;
}

function PlaybackAttempt({ videoUrl, title, onClose, compatible, retry, tryCompatible }: VideoPlayerProps & {
  compatible: boolean; retry: () => void; tryCompatible: () => void;
}) {
  const videoRef = useRef<Video>(null);
  const alive = useRef(true);
  const failed = useRef(false);
  const [isLoading, setIsLoading] = useState(true);
  const [waitingForWebPlay, setWaitingForWebPlay] = useState(false);
  const [showWebPlay, setShowWebPlay] = useState(false);
  const [error, setError] = useState<ReturnType<typeof videoFailure> | null>(null);
  const uri = normalizeVideoUrl(videoUrl, API_URL);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
    // expo-av unloads the native player on unmount, including retries.
  }, []);

  const fail = (reason: string) => {
    if (!alive.current || failed.current) return;
    failed.current = true;
    setIsLoading(false);
    setError(videoFailure(reason));
  };

  useEffect(() => {
    if (!uri) { fail('Invalid video format'); return; }
    if (!isLoading) return;
    const timer = setTimeout(() => fail('timeout'), 30000);
    return () => clearTimeout(timer);
  }, [uri, isLoading]);

  useEffect(() => {
    if (!waitingForWebPlay) {
      setShowWebPlay(false);
      return;
    }
    const timer = setTimeout(() => setShowWebPlay(true), 1000);
    return () => clearTimeout(timer);
  }, [waitingForWebPlay]);

  const handleStatus = (status: AVPlaybackStatus) => {
    if (!alive.current || failed.current) return;
    if (!status.isLoaded) {
      if (status.error) fail(status.error);
      return;
    }
    if (Platform.OS === 'web') {
      const hasMetadata = (status.durationMillis ?? 0) > 0;
      setWaitingForWebPlay(hasMetadata && !status.isPlaying && status.positionMillis === 0);
      setIsLoading(!hasMetadata || status.isBuffering);
    } else {
      setIsLoading(status.isBuffering);
    }
    // The parent modal is already full-screen; keep one native player.

  };

  if (error) return (
    <SafeAreaView style={styles.errorContainer}>
      <Text style={styles.errorIcon}>⚠️</Text>
      <Text style={styles.errorText}>{error.message}</Text>
      <Text style={styles.errorSubtext}>Código para suporte: {error.code}{compatible ? ' · Compatível' : ''}</Text>
      <TouchableOpacity style={styles.closeButton} onPress={retry}>
        <Text style={styles.closeButtonText}>Tentar novamente</Text>
      </TouchableOpacity>
      {Platform.OS === 'android' && !compatible && <TouchableOpacity style={styles.closeButton} onPress={tryCompatible}>
        <Text style={styles.closeButtonText}>Tentar modo compatível</Text>
      </TouchableOpacity>}
      {onClose && <TouchableOpacity style={styles.closeButton} onPress={onClose}>
        <Text style={styles.closeButtonText}>Fechar</Text>
      </TouchableOpacity>}
    </SafeAreaView>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar barStyle="light-content" backgroundColor="#000" />
      <View style={styles.header}>
        <View style={{ width: 44 }} />
        {title && <Text style={styles.title} numberOfLines={1}>{title}</Text>}
        <TouchableOpacity onPress={onClose} style={styles.closeButtonHeader} hitSlop={8} accessibilityRole="button" accessibilityLabel="Fechar vídeo">
          <Ionicons name="close" size={28} color="#ffffff" />
        </TouchableOpacity>
      </View>
      <View style={styles.videoContainer}>
        <View style={styles.videoWrapper}>
          {uri && <Video ref={videoRef} style={styles.video}
            videoStyle={Platform.OS === 'web' ? styles.webVideoElement : undefined}
            source={{ uri }} resizeMode={ResizeMode.CONTAIN}
            status={Platform.OS === 'android' ? { androidImplementation: compatible ? 'MediaPlayer' : 'ExoPlayer' } : undefined}
            isLooping={false} shouldPlay useNativeControls
            onPlaybackStatusUpdate={handleStatus} onError={fail} />}
        </View>
        {showWebPlay && waitingForWebPlay && <View style={styles.loadingOverlay} pointerEvents="box-none">
          <TouchableOpacity style={styles.closeButton} accessibilityRole="button" onPress={async () => {
            try {
              const status = await videoRef.current?.playAsync();
              if (status) handleStatus(status);
            } catch (reason) {
              fail(reason instanceof Error ? reason.message : String(reason));
            }
          }}>
            <Text style={styles.closeButtonText}>Reproduzir vídeo</Text>
          </TouchableOpacity>
        </View>}
        {isLoading && <View style={styles.loadingOverlay} pointerEvents="none">
          <View style={styles.loadingBadge}>
            <ActivityIndicator size="large" color="#c8921a" />
            <Text style={styles.loadingText}>Carregando vídeo...</Text>
          </View>
        </View>}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    height: 60,
    backgroundColor: '#000000',
    zIndex: 100,
  },
  title: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    opacity: 0.9,
  },
  closeButtonHeader: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoContainer: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  videoWrapper: {
    width: '100%',
    height: '100%',
    maxWidth: '100%',
    maxHeight: '100%',
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  video: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000000',
  },
  webVideoElement: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000000',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20,
  },
  loadingBadge: { backgroundColor: 'rgba(0,0,0,0.7)', padding: 20, borderRadius: 16, alignItems: 'center' },
  loadingText: {
    color: '#ffffff',
    marginTop: 16,
    fontSize: 16,
    fontWeight: '500',
  },
  tapOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 5,
  },
  centralPlayButton: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 15,
  },
  centralPlayButtonInner: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(200, 146, 26, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 8,
  },
  bottomControls: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    paddingTop: 15,
    paddingBottom: Platform.OS === 'ios' ? 40 : 15,
    paddingHorizontal: 16,
    maxWidth: 450, // Sincroniza com a largura do vídeo vertical
    alignSelf: 'center',
    width: '100%',
    zIndex: 25,
  },
  progressContainer: {
    marginBottom: 16,
  },
  progressBar: {
    height: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 3,
    marginBottom: 12,
    position: 'relative',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#c8921a',
    borderRadius: 3,
    position: 'absolute',
    top: 0,
    left: 0,
  },
  progressThumb: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#c8921a',
    position: 'absolute',
    top: -4,
    marginLeft: -7,
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  timeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '500',
  },
  timeSeparator: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 13,
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: 8,
  },
  controlButton: {
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    minWidth: 50,
  },
  controlButtonPrimary: {
    backgroundColor: 'rgba(200, 146, 26, 0.2)',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  controlButtonIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  controlLabel: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '500',
    textAlign: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    backgroundColor: '#000',
  },
  errorIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  errorText: {
    color: '#ff4444',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  errorSubtext: {
    color: '#999',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
  },
  closeButton: {
    marginTop: 12,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#c8921a',
  },
  closeButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
