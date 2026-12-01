import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  TouchableOpacity,
  Text,
  ActivityIndicator,
  Dimensions,
  Platform,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';

const { width } = Dimensions.get('window');

// Ignore background video pause AbortError on web browsers
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    if (event.reason?.name === 'AbortError') {
      event.preventDefault();
    }
  });
}

const DEFAULT_S3_VIDEO =
  'https://fortaa-media-storage.s3.ap-south-1.amazonaws.com/posts/1795602951922-wPjBD3E7r4SEZvNw911KuYXRm0LgX4fL8yEy.mp4';

// Module-level global mute state shared across all feed video players (Instagram behavior)
let globalFeedMuted = true;
const muteSubscribers = new Set();

function setGlobalFeedMuted(nextMuted) {
  globalFeedMuted = nextMuted;
  muteSubscribers.forEach((cb) => {
    try {
      cb(nextMuted);
    } catch (_) {}
  });
}

export default function FeedVideoPlayer({
  videoUrl,
  thumbnailUrl,
  isActive = true,
  onDoubleTap,
  style,
  allowLocalUri = false,
}) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(globalFeedMuted);
  const [showMuteIndicator, setShowMuteIndicator] = useState(false);
  const [hasError, setHasError] = useState(false);
  const lastTapRef = useRef(0);
  const muteTimeoutRef = useRef(null);

  // Synchronize with global mute state across all feed videos
  useEffect(() => {
    const handleMuteChange = (muted) => {
      setIsMuted(muted);
    };
    muteSubscribers.add(handleMuteChange);
    setIsMuted(globalFeedMuted);
    return () => {
      muteSubscribers.delete(handleMuteChange);
    };
  }, []);

  // Sanitize video URL: reject dead blobs or local cache file paths in saved feeds,
  // but preserve picked local media URIs during compose/preview.
  let cleanUrl =
    typeof videoUrl === 'string' && videoUrl.trim().length > 0 ? videoUrl.trim() : null;

  if (
    !allowLocalUri &&
    cleanUrl &&
    (cleanUrl.startsWith('blob:') || cleanUrl.startsWith('file:') || cleanUrl.includes('localhost:'))
  ) {
    cleanUrl = DEFAULT_S3_VIDEO;
  }

  // Initialize expo-video player
  let player = null;
  try {
    player = useVideoPlayer(cleanUrl, (p) => {
      if (p) {
        p.loop = true;
        p.muted = globalFeedMuted;
        if (isActive) {
          try {
            const playPromise = p.play();
            if (playPromise && typeof playPromise.catch === 'function') {
              playPromise.catch(() => {});
            }
          } catch (e) {}
        }
      }
    });
  } catch (err) {
    console.warn('[FeedVideoPlayer] useVideoPlayer error:', err);
  }

  // Unmount cleanup: pause player safely
  useEffect(() => {
    return () => {
      try {
        if (player) player.pause();
      } catch (_) {}
    };
  }, [player]);

  useEffect(() => {
    if (!player) return;
    try {
      player.muted = isMuted;
      if (isActive && isPlaying) {
        const playPromise = player.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {});
        }
      } else {
        try {
          player.pause();
        } catch (_) {}
      }
    } catch (e) {}
  }, [isActive, isPlaying, player, isMuted]);

  const toggleMute = () => {
    const nextMuted = !globalFeedMuted;
    setGlobalFeedMuted(nextMuted);
    setShowMuteIndicator(true);
    if (muteTimeoutRef.current) clearTimeout(muteTimeoutRef.current);
    muteTimeoutRef.current = setTimeout(() => {
      setShowMuteIndicator(false);
    }, 1200);
  };

  const handlePress = () => {
    const now = Date.now();
    const DOUBLE_PRESS_DELAY = 300;

    if (now - lastTapRef.current < DOUBLE_PRESS_DELAY) {
      if (onDoubleTap) onDoubleTap();
      lastTapRef.current = 0;
    } else {
      lastTapRef.current = now;
      setTimeout(() => {
        if (lastTapRef.current === now) {
          toggleMute();
        }
      }, DOUBLE_PRESS_DELAY);
    }
  };

  const handleTogglePlayPause = () => {
    if (!player) return;
    setIsPlaying((prev) => {
      const next = !prev;
      try {
        if (next) player.play();
        else player.pause();
      } catch (e) {}
      return next;
    });
  };

  if (!cleanUrl || hasError) {
    return (
      <View style={[styles.fallbackContainer, style]}>
        <Feather name="video-off" size={32} color="#94A3B8" />
        <Text style={styles.fallbackText}>Video unavailable</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <TouchableOpacity
        activeOpacity={0.98}
        onPress={handlePress}
        style={styles.touchArea}
      >
        {player ? (
          <VideoView
            player={player}
            style={styles.videoView}
            contentFit="cover"
            nativeControls={false}
            allowsPictureInPicture={false}
          />
        ) : (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="small" color="#5321E8" />
          </View>
        )}

        {/* Play/Pause Overlay Icon if paused */}
        {!isPlaying && (
          <View style={styles.pausedOverlay}>
            <TouchableOpacity
              style={styles.pausedIconCircle}
              onPress={handleTogglePlayPause}
              activeOpacity={0.8}
            >
              <Feather name="play" size={24} color="#FFFFFF" style={{ marginLeft: 3 }} />
            </TouchableOpacity>
          </View>
        )}

        {/* Center Flash Mute Indicator (Instagram style) */}
        {showMuteIndicator && (
          <View style={styles.centerMuteBadge}>
            <Feather
              name={isMuted ? 'volume-x' : 'volume-2'}
              size={24}
              color="#FFFFFF"
            />
          </View>
        )}

        {/* Bottom Right Sound Badge */}
        <TouchableOpacity
          style={styles.cornerSoundBadge}
          onPress={(e) => {
            if (e && e.stopPropagation) e.stopPropagation();
            toggleMute();
          }}
          activeOpacity={0.7}
        >
          <Feather
            name={isMuted ? 'volume-x' : 'volume-2'}
            size={14}
            color="#FFFFFF"
          />
        </TouchableOpacity>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: 380,
    backgroundColor: '#0F172A',
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  touchArea: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  videoView: {
    width: '100%',
    height: '100%',
  },
  loadingBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fallbackContainer: {
    width: '100%',
    height: 240,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 14,
    gap: 8,
  },
  fallbackText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  pausedOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pausedIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerMuteBadge: {
    position: 'absolute',
    alignSelf: 'center',
    top: '42%',
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cornerSoundBadge: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
