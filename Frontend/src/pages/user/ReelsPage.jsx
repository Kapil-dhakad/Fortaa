import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FiPlus,
  FiCheck,
  FiMoreVertical,
  FiHeart,
  FiMessageCircle,
  FiSend,
  FiDownload,
  FiMusic,
  FiVolume2,
  FiVolumeX,
  FiChevronUp,
  FiChevronDown,
  FiFilm,
  FiPlusCircle,
  FiX,
  FiPlay,
} from 'react-icons/fi';
import { FaHeart } from 'react-icons/fa';
import {
  fetchPosts,
  likePostApi,
  deletePostApi,
  submitPost,
} from '../../services/dashboard.service';
import {
  sendFollowRequest,
  cancelFollowRequest,
  unfollowUser,
  fetchFollowingIds,
} from '../../services/follow.service';
import { uploadSingleVideo } from '../../services/upload.service';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import PostComments from '../../components/posts/PostComments';
import ShareModal from '../../components/posts/ShareModal';
import PostLikersModal from '../../components/posts/PostLikersModal';
import PostActionMenu from '../../components/posts/PostActionMenu';
import AboutAccountModal from '../../components/posts/AboutAccountModal';
import AuthGateModal from '../../components/auth/AuthGateModal';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import './ReelsPage.css';

const REEL_MODES = [
  { key: 'for_you', label: 'For you' },
  { key: 'trending', label: 'Trending' },
  { key: 'leaders', label: 'Leaders' },
];

function formatCompactCount(val) {
  const n = Number(val) || 0;
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

function extractHashtags(post) {
  const collected = [];
  const pushTag = (raw) => {
    const clean = String(raw || '').trim();
    if (!clean) return;
    const normalized = clean.startsWith('#') ? clean : `#${clean}`;
    if (!collected.some((t) => t.toLowerCase() === normalized.toLowerCase())) {
      collected.push(normalized);
    }
  };
  if (post?.tags) {
    String(post.tags)
      .split(/[\s,]+/)
      .forEach(pushTag);
  }
  const contentMatches = String(post?.content || '').match(/#[a-zA-Z0-9_]+/g);
  if (contentMatches) contentMatches.forEach(pushTag);
  if (collected.length === 0) collected.push('#Fortaa', '#Reels');
  return collected.slice(0, 4);
}

function WebReelVideo({
  src,
  isActive,
  isMuted,
  onAutoplayMuted,
  onDoubleTap,
  onProgress,
  suppressTapUntilRef,
}) {
  const videoRef = useRef(null);
  const [userPaused, setUserPaused] = useState(false);
  const [heartBurst, setHeartBurst] = useState(false);
  const [isPortrait, setIsPortrait] = useState(true);
  const lastTapRef = useRef(0);
  const singleTimerRef = useRef(null);
  const effectivePaused = isActive ? userPaused : false;

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = isMuted;
    if (isActive && !effectivePaused) {
      el.play().catch((err) => {
        if (err?.name === 'NotAllowedError' && !el.muted) {
          el.muted = true;
          el.play().catch(() => {});
          onAutoplayMuted?.();
        }
      });
    } else {
      el.pause();
    }
  }, [isActive, isMuted, effectivePaused, onAutoplayMuted]);

  useEffect(() => {
    return () => {
      if (singleTimerRef.current) clearTimeout(singleTimerRef.current);
    };
  }, []);

  const handleTap = () => {
    if (suppressTapUntilRef?.current && Date.now() < suppressTapUntilRef.current) {
      return;
    }
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      lastTapRef.current = 0;
      if (singleTimerRef.current) {
        clearTimeout(singleTimerRef.current);
        singleTimerRef.current = null;
      }
      setHeartBurst(true);
      setTimeout(() => setHeartBurst(false), 650);
      onDoubleTap?.();
    } else {
      lastTapRef.current = now;
      singleTimerRef.current = setTimeout(() => {
        setUserPaused((p) => !p);
        singleTimerRef.current = null;
      }, 260);
    }
  };

  return (
    <div className="reels-video-stage" onClick={handleTap}>
      <video
        ref={videoRef}
        src={src}
        className={`reels-video-el ${isPortrait ? 'portrait' : 'centered'}`}
        loop
        playsInline
        muted={isMuted}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (v.videoWidth > 0 && v.videoHeight > 0) {
            setIsPortrait(v.videoHeight > v.videoWidth * 1.05);
          }
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (v.duration > 0) {
            onProgress?.(Math.max(0, Math.min(1, v.currentTime / v.duration)));
          }
        }}
      />
      {effectivePaused && isActive && (
        <div className="reels-center-indicator">
          <div className="reels-pause-badge">
            <FiPlay size={30} color="#FFFFFF" style={{ marginLeft: 3 }} />
          </div>
        </div>
      )}
      {heartBurst && (
        <div className="reels-center-indicator">
          <FaHeart size={82} color="#EF4444" className="reels-heart-pop" />
        </div>
      )}
    </div>
  );
}

export default function ReelsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const targetPostId = searchParams.get('post');

  const storedUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('fortaa_user') || '{}');
    } catch {
      return {};
    }
  }, []);
  const currentUserId = storedUser?.id || storedUser?._id || 0;
  const isUserAuthenticated = Boolean(storedUser && (storedUser.id || storedUser.email));

  const [activeTab, setActiveTab] = useState('for_you');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [reelsMenuOpen, setReelsMenuOpen] = useState(false);
  const [reels, setReels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const userMutedRef = useRef(false);

  useEffect(() => {
    if (!autoplayBlocked || typeof window === 'undefined') return;
    const unlock = () => {
      setAutoplayBlocked(false);
      if (!userMutedRef.current) setIsMuted(false);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [autoplayBlocked]);
  const [downloadingReelId, setDownloadingReelId] = useState(null);
  const [progress, setProgress] = useState(0);
  const [expandedMap, setExpandedMap] = useState({});
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const wheelGestureRef = useRef({
    lastEventAt: 0,
    accumDelta: 0,
    triggered: false,
    prevAbsDelta: 0,
    lockedUntil: 0,
  });
  const suppressTapUntilRef = useRef(0);
  const pointerDragRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    axis: null,
    dy: 0,
  });

  // Follow maps
  const [followingIds, setFollowingIds] = useState([]);
  const [pendingIds, setPendingIds] = useState([]);

  // Action Modals
  const [commentsPostId, setCommentsPostId] = useState(null);
  const [sharePost, setSharePost] = useState(null);
  const [likersPostId, setLikersPostId] = useState(null);
  const [actionMenuPost, setActionMenuPost] = useState(null);
  const [aboutPost, setAboutPost] = useState(null);

  // Create Video Reel Modal (+)
  const [createOpen, setCreateOpen] = useState(false);
  const [reelFile, setReelFile] = useState(null);
  const [reelPreviewUrl, setReelPreviewUrl] = useState('');
  const [reelCaption, setReelCaption] = useState('');
  const [reelTags, setReelTags] = useState('#Fortaa #Reels');
  const [uploadingReel, setUploadingReel] = useState(false);
  const videoInputRef = useRef(null);

  const scrollerRef = useRef(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchPosts(currentUserId || null, 'reels', currentUserId || null, { tab: activeTab }),
      currentUserId
        ? fetchFollowingIds(currentUserId).catch(() => ({ followingIds: [], pendingIds: [] }))
        : Promise.resolve({ followingIds: [], pendingIds: [] }),
    ])
      .then(([reelsList, followRes]) => {
        if (!active) return;
        const list = Array.isArray(reelsList) ? [...reelsList] : [];
        if (targetPostId) {
          const idx = list.findIndex((p) => String(p.id) === String(targetPostId));
          if (idx > 0) {
            const [picked] = list.splice(idx, 1);
            list.unshift(picked);
          }
        }
        setReels(list);
        setActiveIndex(0);
        setFollowingIds((followRes?.followingIds || []).map(Number));
        setPendingIds((followRes?.pendingIds || []).map(Number));
        if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
      })
      .catch((err) => {
        console.error('loadReels error:', err);
        if (active) setReels([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentUserId, activeTab, targetPostId]);

  const displayedReels = reels;

  const getFollowState = (authorId) => {
    const numId = Number(authorId || 0);
    if (!numId) return 'none';
    if (followingIds.includes(numId)) return 'accepted';
    if (pendingIds.includes(numId)) return 'pending';
    return 'none';
  };

  const handleToggleFollow = async (authorId) => {
    const numId = Number(authorId || 0);
    if (!numId || !currentUserId || numId === Number(currentUserId)) return;
    const st = getFollowState(numId);
    if (st === 'accepted') {
      setFollowingIds((prev) => prev.filter((x) => x !== numId));
      await unfollowUser(numId, currentUserId).catch(() => {});
    } else if (st === 'pending') {
      setPendingIds((prev) => prev.filter((x) => x !== numId));
      await cancelFollowRequest(numId, currentUserId).catch(() => {});
    } else {
      setPendingIds((prev) => [...prev, numId]);
      const res = await sendFollowRequest(numId, currentUserId).catch(() => null);
      if (res?.status === 'accepted') {
        setPendingIds((prev) => prev.filter((x) => x !== numId));
        setFollowingIds((prev) => [...prev, numId]);
      }
    }
  };

  const handleToggleLike = async (reel, forceLikeOnly = false) => {
    if (!reel) return;
    const wasLiked = Boolean(reel.has_liked);
    if (forceLikeOnly && wasLiked) return;
    const nextLiked = !wasLiked;
    const nextCount = Math.max(0, (Number(reel.likes_count) || 0) + (nextLiked ? 1 : -1));
    setReels((prev) =>
      prev.map((r) => (r.id === reel.id ? { ...r, has_liked: nextLiked, likes_count: nextCount } : r))
    );
    const res = await likePostApi(reel.id, currentUserId);
    if (res?.post) {
      setReels((prev) =>
        prev.map((r) =>
          r.id === reel.id ? { ...r, likes_count: res.post.likes_count, has_liked: res.liked } : r
        )
      );
    }
  };

  const handleDeleteReel = async (postId) => {
    setReels((prev) => prev.filter((r) => String(r.id) !== String(postId)));
    try {
      await deletePostApi(postId, currentUserId);
      toast.success('Reel deleted');
    } catch {}
  };

  const handleDownloadReel = async (reel) => {
    const videoUrl = reel?.video_url;
    if (!videoUrl || downloadingReelId) return;
    setDownloadingReelId(reel.id);
    try {
      const resp = await fetch(videoUrl);
      if (!resp.ok) throw new Error('Fetch failed');
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `fortaa-reel-${reel.id || Date.now()}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
      toast.success('Reel saved to downloads!');
    } catch {
      window.open(videoUrl, '_blank', 'noopener,noreferrer');
      toast.success('Opened video for download');
    } finally {
      setDownloadingReelId(null);
    }
  };

  const handlePickReelVideo = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 100 * 1024 * 1024) {
      toast.error('Video must be under 100MB');
      return;
    }
    setReelFile(file);
    setReelPreviewUrl(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handlePublishReel = async (e) => {
    e.preventDefault();
    if (!reelFile) {
      toast.error('Please select a video file first');
      return;
    }
    setUploadingReel(true);
    try {
      const videoUrl = await uploadSingleVideo(reelFile, 'posts', { throwOnError: true });
      const created = await submitPost({
        userId: currentUserId || undefined,
        authorName: storedUser?.name || 'Fortaa Leader',
        authorRole: storedUser?.designation || 'Leader',
        authorAvatar: storedUser?.avatarUrl || null,
        content: reelCaption.trim() || 'Shared a new Fortaa Reel!',
        tags: reelTags.trim() || '#Fortaa #Reels',
        videoUrl,
        mediaType: 'video',
      });
      if (created) {
        setReels((prev) => [created, ...prev]);
        setActiveIndex(0);
        if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
      }
      setCreateOpen(false);
      setReelFile(null);
      setReelPreviewUrl('');
      setReelCaption('');
      toast.success('Reel published!');
    } catch (err) {
      toast.error(err?.message || 'Failed to publish reel');
    } finally {
      setUploadingReel(false);
    }
  };

  const jumpSlide = (delta) => {
    if (displayedReels.length <= 1) return;
    const nextIdx = Math.max(0, Math.min(displayedReels.length - 1, activeIndex + delta));
    if (nextIdx !== activeIndex) {
      setActiveIndex(nextIdx);
      setProgress(0);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (commentsPostId || sharePost || createOpen || actionMenuPost || aboutPost || likersPostId) {
        return;
      }
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => {
          const next = Math.min(Math.max(0, displayedReels.length - 1), prev + 1);
          if (next !== prev) setProgress(0);
          return next;
        });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => {
          const next = Math.max(0, prev - 1);
          if (next !== prev) setProgress(0);
          return next;
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [displayedReels.length, commentsPostId, sharePost, createOpen, actionMenuPost, aboutPost, likersPostId]);

  const finishPointerDrag = (el) => {
    const st = pointerDragRef.current;
    if (!st.active) return;
    if (st.pointerId !== null) {
      try {
        el?.releasePointerCapture?.(st.pointerId);
      } catch {}
    }
    const elapsed = Math.max(16, Date.now() - st.startTime);
    const vy = st.dy / elapsed;
    const wasVertical = st.axis === 'y';
    const dy = st.dy;
    pointerDragRef.current = {
      active: false,
      pointerId: null,
      startX: 0,
      startY: 0,
      startTime: 0,
      axis: null,
      dy: 0,
    };
    setDragY(0);
    setIsDragging(false);

    if (!wasVertical) return;
    suppressTapUntilRef.current = Date.now() + 200;
    const h = el?.clientHeight || 700;
    const distThreshold = Math.max(60, Math.round(h * 0.12));
    if (dy <= -distThreshold || vy <= -0.3) {
      jumpSlide(1);
    } else if (dy >= distThreshold || vy >= 0.3) {
      jumpSlide(-1);
    }
  };

  const friendAvatars = useMemo(() => {
    const out = [];
    const seen = new Set();
    for (const r of reels) {
      const aid = r.author_id || r.user_id || r.author_name;
      if (r.author_avatar && aid && !seen.has(aid)) {
        seen.add(aid);
        out.push({ key: String(aid), src: r.author_avatar, name: r.author_name || 'Friend' });
        if (out.length >= 3) break;
      }
    }
    return out;
  }, [reels]);

  const activeReel = displayedReels[activeIndex] || null;

  const renderActionRail = (reel, variantClass) => {
    if (!reel) return null;
    return (
      <div className={`reels-right-rail ${variantClass}`}>
        <div className="reels-rail-item">
          <button
            type="button"
            className="reels-rail-btn"
            onClick={() => handleToggleLike(reel)}
            aria-label="Like reel"
          >
            {reel.has_liked ? (
              <FaHeart size={28} color="#EF4444" />
            ) : (
              <FiHeart size={28} color="#FFFFFF" />
            )}
          </button>
          <button
            type="button"
            className="reels-rail-count"
            onClick={() => setLikersPostId(reel.id)}
          >
            {formatCompactCount(reel.likes_count)}
          </button>
        </div>

        <div className="reels-rail-item">
          <button
            type="button"
            className="reels-rail-btn"
            onClick={() => setCommentsPostId(reel.id)}
            aria-label="Comments"
          >
            <FiMessageCircle size={28} color="#FFFFFF" />
          </button>
          <span className="reels-rail-count">
            {formatCompactCount(reel.comments_count)}
          </span>
        </div>

        <div className="reels-rail-item">
          <button
            type="button"
            className="reels-rail-btn"
            onClick={() => setSharePost(reel)}
            aria-label="Share reel"
          >
            <FiSend size={25} color="#FFFFFF" />
          </button>
          <span className="reels-rail-count">
            {Number(reel.shares_count) > 0
              ? formatCompactCount(reel.shares_count)
              : 'Share'}
          </span>
        </div>

        <div className="reels-rail-item">
          <button
            type="button"
            className="reels-rail-btn"
            onClick={() => handleDownloadReel(reel)}
            disabled={downloadingReelId === reel.id}
            aria-label="Download reel"
          >
            <FiDownload size={25} color="#FFFFFF" />
          </button>
          <span className="reels-rail-count">
            {downloadingReelId === reel.id ? 'Saving' : 'Download'}
          </span>
        </div>

        <button
          type="button"
          className="reels-music-disc"
          onClick={() =>
            setIsMuted((m) => {
              const next = !m;
              userMutedRef.current = next;
              if (next) setAutoplayBlocked(false);
              return next;
            })
          }
          aria-label={isMuted ? 'Unmute video' : 'Mute video'}
        >
          {isMuted ? <FiVolumeX size={18} /> : <FiVolume2 size={18} />}
        </button>

        <button
          type="button"
          className="reels-rail-more-btn"
          onClick={() => setActionMenuPost(reel)}
          aria-label="More options"
        >
          <FiMoreVertical size={19} color="#FFFFFF" />
        </button>
      </div>
    );
  };

  return (
    <>
      {!isUserAuthenticated && <AuthGateModal type="post" />}
      <div className={`reels-page-shell ${!isUserAuthenticated ? 'auth-gated-blur' : ''}`}>
        <div className="reels-desktop-nav-top">
          <UserHeader
            user={storedUser}
            mobileMenuOpen={mobileMenuOpen}
            setMobileMenuOpen={setMobileMenuOpen}
          />
        </div>

        <div className="reels-desktop-body">
          <div className="reels-desktop-sidebar-wrap">
            <UserSidebar
              activeTab="Reels"
              mobileMenuOpen={mobileMenuOpen}
              setMobileMenuOpen={setMobileMenuOpen}
            />
          </div>

          <main className="reels-page-root">
            {/* Desktop Up/Down Stepper */}
            {displayedReels.length > 1 && (
              <div className="reels-desktop-stepper">
                <button
                  type="button"
                  className="reels-step-btn"
                  disabled={activeIndex <= 0}
                  onClick={() => jumpSlide(-1)}
                  aria-label="Previous reel"
                >
                  <FiChevronUp size={20} />
                </button>
                <button
                  type="button"
                  className="reels-step-btn"
                  disabled={activeIndex >= displayedReels.length - 1}
                  onClick={() => jumpSlide(1)}
                  aria-label="Next reel"
                >
                  <FiChevronDown size={20} />
                </button>
              </div>
            )}

            <div className="reels-stage-row">
              <div className="reels-stage-card">
          {/* ── Floating Instagram Top Bar (+ left | Reels v | Friends [avatars]) ── */}
          <header className="reels-top-overlay">
            <div className="reels-insta-topbar">
              <button
                type="button"
                className="reels-top-plus-btn"
                onClick={() => setCreateOpen(true)}
                aria-label="Create Reel"
              >
                <FiPlus size={24} />
              </button>

              <div className="reels-insta-center">
                <button
                  type="button"
                  className={`reels-mode-btn ${activeTab !== 'following' ? 'active' : ''}`}
                  onClick={() => {
                    if (activeTab === 'following') {
                      setLoading(true);
                      setActiveTab('for_you');
                      setReelsMenuOpen(false);
                    } else {
                      setReelsMenuOpen((prev) => !prev);
                    }
                  }}
                >
                  <span>Reels</span>
                  {reelsMenuOpen ? <FiChevronUp size={17} /> : <FiChevronDown size={17} />}
                </button>

                <button
                  type="button"
                  className={`reels-friends-btn ${activeTab === 'following' ? 'active' : ''}`}
                  onClick={() => {
                    setReelsMenuOpen(false);
                    if (activeTab !== 'following') {
                      setLoading(true);
                      setActiveTab('following');
                    }
                  }}
                >
                  <span>Friends</span>
                  {friendAvatars.length > 0 && (
                    <span className="reels-friends-stack">
                      {friendAvatars.map((fa) => (
                        <img
                          key={fa.key}
                          src={fa.src}
                          alt={fa.name}
                          className="reels-friend-mini-av"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = userAvatarImg;
                          }}
                        />
                      ))}
                    </span>
                  )}
                </button>
              </div>

              <span style={{ width: 32 }} />
            </div>

            {reelsMenuOpen && (
              <div className="reels-mode-dropdown">
                {REEL_MODES.map((m) => {
                  const selected = activeTab === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      className={`reels-mode-option ${selected ? 'selected' : ''}`}
                      onClick={() => {
                        setReelsMenuOpen(false);
                        if (activeTab !== m.key) {
                          setLoading(true);
                          setActiveTab(m.key);
                        }
                      }}
                    >
                      <span>{m.label}</span>
                      {selected && <FiCheck size={14} color="#C4B5FD" />}
                    </button>
                  );
                })}
              </div>
            )}
          </header>

          {/* ── Vertical Quick-Snap Reels Pager ── */}
          <div
            className="reels-snap-scroller"
            ref={scrollerRef}
            onPointerDown={(e) => {
              if (loading || displayedReels.length <= 1) return;
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              if (reelsMenuOpen) return;
              pointerDragRef.current = {
                active: true,
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                startTime: Date.now(),
                axis: null,
                dy: 0,
              };
            }}
            onPointerMove={(e) => {
              const st = pointerDragRef.current;
              if (!st.active || st.pointerId !== e.pointerId) return;
              const dx = e.clientX - st.startX;
              const dy = e.clientY - st.startY;
              if (!st.axis) {
                if (Math.abs(dy) > 7 && Math.abs(dy) > Math.abs(dx) * 1.1) {
                  st.axis = 'y';
                  setIsDragging(true);
                  suppressTapUntilRef.current = Date.now() + 200;
                  try {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                  } catch {}
                } else if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
                  st.axis = 'x';
                  return;
                } else {
                  return;
                }
              }
              if (st.axis !== 'y') return;
              st.dy = dy;
              let clamped = dy;
              if ((activeIndex === 0 && dy > 0) || (activeIndex === displayedReels.length - 1 && dy < 0)) {
                clamped = dy * 0.28;
              }
              setDragY(clamped);
            }}
            onPointerUp={(e) => finishPointerDrag(e.currentTarget)}
            onPointerCancel={(e) => finishPointerDrag(e.currentTarget)}
            onClickCapture={(e) => {
              if (Date.now() < suppressTapUntilRef.current) {
                e.stopPropagation();
                e.preventDefault();
              }
            }}
            onWheel={(e) => {
              if (
                displayedReels.length <= 1 ||
                commentsPostId ||
                sharePost ||
                createOpen ||
                actionMenuPost ||
                aboutPost ||
                likersPostId
              ) {
                return;
              }
              const unitScale = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1;
              const rawDy = e.deltaY * unitScale;
              const rawDx = e.deltaX * unitScale;
              if (Math.abs(rawDx) > Math.abs(rawDy)) return;

              const absDy = Math.abs(rawDy);
              const now = Date.now();
              const st = wheelGestureRef.current;

              // Reset gesture state after >140ms pause between physical scroll strokes
              if (now - st.lastEventAt > 140) {
                st.accumDelta = 0;
                st.triggered = false;
                st.prevAbsDelta = 0;
              }

              if (st.triggered) {
                // Only allow another reel jump during continuous inertia if a sharp new spike happens after lock
                const isSharpNewFlick =
                  now >= st.lockedUntil && absDy >= 45 && absDy > st.prevAbsDelta * 2.2;
                if (!isSharpNewFlick) {
                  st.lastEventAt = now;
                  st.prevAbsDelta = absDy;
                  return;
                }
                st.accumDelta = 0;
                st.triggered = false;
              }

              st.lastEventAt = now;
              st.prevAbsDelta = absDy;
              st.accumDelta += rawDy;

              if (Math.abs(st.accumDelta) >= 32) {
                const dir = st.accumDelta > 0 ? 1 : -1;
                st.triggered = true;
                st.accumDelta = 0;
                st.lockedUntil = now + 480;
                jumpSlide(dir);
              }
            }}
          >
            {loading ? (
              <div className="reels-empty-state">
                <p>Loading Fortaa Reels...</p>
              </div>
            ) : displayedReels.length === 0 ? (
              <div className="reels-empty-state">
                <div className="reels-empty-circle">
                  <FiFilm size={36} color="#C4B5FD" />
                </div>
                <h3>
                  {activeTab === 'following' ? 'No Friends Reels Yet' : 'No Reels Published Yet'}
                </h3>
                <p>Tap the + icon at top-left to upload a video reel and see it here.</p>
                <button
                  type="button"
                  className="reels-create-cta"
                  onClick={() => setCreateOpen(true)}
                >
                  <FiPlusCircle size={16} />
                  <span>Create Reel</span>
                </button>
              </div>
            ) : (
              <div
                className={`reels-track ${isDragging ? 'dragging' : ''}`}
                style={{
                  transform: `translate3d(0, calc(${-activeIndex * 100}% + ${dragY}px), 0)`,
                }}
              >
                {displayedReels.map((reel, idx) => {
                  if (Math.abs(idx - activeIndex) > 1) return null;
                  const isActive = idx === activeIndex && !commentsPostId && !sharePost && !createOpen;
                  const isExpanded = Boolean(expandedMap[reel.id]);
                  const reelAuthorId = Number(reel.author_id || reel.user_id || 0);
                  const isOwnReel = Boolean(currentUserId && reelAuthorId && Number(currentUserId) === reelAuthorId);
                  const reelFollowState = getFollowState(reelAuthorId);

                  return (
                    <article
                      key={reel.id}
                      data-reel-index={idx}
                      className="reels-slide"
                      style={{ top: `${idx * 100}%` }}
                    >
                      <WebReelVideo
                        src={reel.video_url}
                        isActive={isActive}
                        isMuted={isMuted}
                        onAutoplayMuted={() => {
                          setIsMuted(true);
                          if (!userMutedRef.current) setAutoplayBlocked(true);
                        }}
                        suppressTapUntilRef={suppressTapUntilRef}
                        onDoubleTap={() => handleToggleLike(reel, true)}
                        onProgress={(ratio) => {
                          if (idx === activeIndex) setProgress(ratio);
                        }}
                      />

                    <div className="reels-top-vignette" />
                    <div className="reels-bottom-vignette" />

                    {/* Mobile In-Card Right Action Rail */}
                    {renderActionRail(reel, 'reels-right-rail--mobile')}

                    {/* Bottom Left Creator Profile + Follow + Description */}
                    <div className="reels-bottom-info">
                      <div className="reels-bottom-author-row">
                        <div
                          className="reels-bottom-author-left"
                          onClick={() =>
                            isOwnReel
                              ? navigate('/profile')
                              : navigate(`/leader/${reelAuthorId}`, { state: { leader: reel } })
                          }
                        >
                          <img
                            src={reel.author_avatar || userAvatarImg}
                            alt={reel.author_name}
                            className="reels-bottom-author-avatar"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = userAvatarImg;
                            }}
                          />
                          <span className="reels-bottom-author-name">
                            {reel.author_username || reel.author_name || 'Fortaa Leader'}
                          </span>
                        </div>

                        {!isOwnReel && reelAuthorId > 0 && reelFollowState !== 'accepted' && (
                          <button
                            type="button"
                            className={`reels-follow-btn ${reelFollowState !== 'none' ? 'active' : ''}`}
                            onClick={() => handleToggleFollow(reelAuthorId)}
                          >
                            {reelFollowState === 'pending' ? 'Requested' : 'Follow'}
                          </button>
                        )}
                      </div>

                      {reel.content && (
                        <p
                          className={`reels-caption ${isExpanded ? 'expanded' : ''}`}
                          onClick={() =>
                            setExpandedMap((prev) => ({ ...prev, [reel.id]: !prev[reel.id] }))
                          }
                        >
                          {reel.content}
                        </p>
                      )}

                      <div className="reels-tags-row">
                        {extractHashtags(reel).map((tag) => (
                          <span key={tag} className="reels-tag-chip">
                            {tag}
                          </span>
                        ))}
                      </div>

                      <div className="reels-audio-row">
                        <div className="reels-audio-left">
                          <span className="reels-audio-icon">
                            <FiMusic size={13} />
                          </span>
                          <span className="reels-audio-pill">
                            Original Audio - {reel.author_name || 'Fortaa'}
                          </span>
                        </div>
                      </div>

                      <div className="reels-progress-track">
                        <div
                          className="reels-progress-fill"
                          style={{
                            width: `${Math.round((idx === activeIndex ? progress : 0) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  </article>
                  );
                })}
              </div>
            )}
              </div>
              </div>

              {/* Desktop Outside-Right Instagram Action Rail */}
              {!loading && activeReel && renderActionRail(activeReel, 'reels-right-rail--desktop')}
            </div>

            {/* Mobile Bottom Nav */}
            <UserMobileBottomNav active="Reels" onPlusClick={() => setCreateOpen(true)} />
          </main>
        </div>

        {/* ── Comments Bottom Sheet ── */}
        {commentsPostId && (
          <div className="reels-sheet-backdrop" onClick={() => setCommentsPostId(null)}>
            <div className="reels-sheet-card" onClick={(e) => e.stopPropagation()}>
              <div className="reels-sheet-head">
                <h4>Comments</h4>
                <button type="button" onClick={() => setCommentsPostId(null)}>
                  <FiX size={18} />
                </button>
              </div>
              <div className="reels-sheet-body">
                <PostComments
                  postId={commentsPostId}
                  currentUser={storedUser}
                  onCommentAdded={() => {
                    setReels((prev) =>
                      prev.map((r) =>
                        r.id === commentsPostId
                          ? { ...r, comments_count: (Number(r.comments_count) || 0) + 1 }
                          : r
                      )
                    );
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* ── Create Reel Video Modal (Triggered by + Button) ── */}
        {createOpen && (
          <div className="reels-sheet-backdrop" onClick={() => setCreateOpen(false)}>
            <form
              className="reels-create-modal"
              onClick={(e) => e.stopPropagation()}
              onSubmit={handlePublishReel}
            >
              <div className="reels-sheet-head">
                <h4>Upload Fortaa Reel</h4>
                <button type="button" onClick={() => setCreateOpen(false)}>
                  <FiX size={18} />
                </button>
              </div>
              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                hidden
                onChange={handlePickReelVideo}
              />
              {reelPreviewUrl ? (
                <div className="reels-upload-preview">
                  <video src={reelPreviewUrl} controls playsInline className="reels-upload-video" />
                  <button
                    type="button"
                    className="reels-reselect-btn"
                    onClick={() => videoInputRef.current?.click()}
                  >
                    Change Video
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="reels-pick-box"
                  onClick={() => videoInputRef.current?.click()}
                >
                  <FiFilm size={28} color="#6220FE" />
                  <span>Select Video for Reel (MP4 / MOV)</span>
                </button>
              )}
              <textarea
                rows={3}
                className="reels-create-textarea"
                placeholder="Write a catchy caption for your reel..."
                value={reelCaption}
                onChange={(e) => setReelCaption(e.target.value)}
              />
              <input
                type="text"
                className="reels-create-tags"
                placeholder="#Fortaa #NetworkMarketing #Success"
                value={reelTags}
                onChange={(e) => setReelTags(e.target.value)}
              />
              <button
                type="submit"
                className="reels-publish-btn"
                disabled={uploadingReel || !reelFile}
              >
                {uploadingReel ? 'Uploading Reel...' : 'Publish Reel'}
              </button>
            </form>
          </div>
        )}

        <ShareModal
          isOpen={Boolean(sharePost)}
          onClose={() => setSharePost(null)}
          post={sharePost}
          currentUser={storedUser}
          onDownloadReel={handleDownloadReel}
          onShareSuccess={(newSharesCount) => {
            const targetId = sharePost?.id;
            if (!targetId) return;
            setReels((prev) =>
              prev.map((r) =>
                r.id === targetId
                  ? { ...r, shares_count: Number(newSharesCount) || (Number(r.shares_count) || 0) + 1 }
                  : r
              )
            );
          }}
        />

        <PostLikersModal
          isOpen={Boolean(likersPostId)}
          onClose={() => setLikersPostId(null)}
          postId={likersPostId}
          currentUserId={currentUserId}
          followingIds={followingIds}
          onToggleFollow={handleToggleFollow}
          onUserClick={(u) => {
            setLikersPostId(null);
            if (u?.id) navigate(`/leader/${u.id}`);
          }}
        />

        <PostActionMenu
          isOpen={Boolean(actionMenuPost)}
          onClose={() => setActionMenuPost(null)}
          post={actionMenuPost}
          currentUserId={currentUserId}
          isFollowed={actionMenuPost ? getFollowState(actionMenuPost.author_id || actionMenuPost.user_id) === 'accepted' : false}
          isPending={actionMenuPost ? getFollowState(actionMenuPost.author_id || actionMenuPost.user_id) === 'pending' : false}
          onToggleFollow={(uid) => handleToggleFollow(uid)}
          onAboutAccount={(p) => {
            setActionMenuPost(null);
            setAboutPost(p);
          }}
          onGoToPost={(p) => {
            setActionMenuPost(null);
            navigate(`/all-posts?post=${p.id}`);
          }}
          onShare={(p) => {
            setActionMenuPost(null);
            setSharePost(p);
          }}
          onDeletePost={(pid) => {
            setActionMenuPost(null);
            handleDeleteReel(pid);
          }}
        />

        <AboutAccountModal
          isOpen={Boolean(aboutPost)}
          onClose={() => setAboutPost(null)}
          post={aboutPost}
        />
      </div>
    </>
  );
}
