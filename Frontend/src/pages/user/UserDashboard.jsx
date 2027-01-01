import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaRegThumbsUp, FaThumbsUp, FaRegComment, FaVolumeMute, FaVolumeUp } from 'react-icons/fa';
import { RiShareForwardLine } from 'react-icons/ri';
import { FiImage, FiVideo, FiBarChart2, FiGift, FiSend, FiGlobe, FiEdit3, FiX, FiMaximize2 } from 'react-icons/fi';
import './UserDashboard.css';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import PostComments from '../../components/posts/PostComments';
import ShareModal from '../../components/posts/ShareModal';
import PostActionMenu from '../../components/posts/PostActionMenu';
import AboutAccountModal from '../../components/posts/AboutAccountModal';
import InstagramPostModal from '../../components/posts/InstagramPostModal';
import PostLikersModal from '../../components/posts/PostLikersModal';
import InviteTeamModal from '../../components/modals/InviteTeamModal';
import JoinGroupModal from '../../components/modals/JoinGroupModal';
import NotificationDropdown from '../../components/notifications/NotificationDropdown';
import AuthGateModal from '../../components/auth/AuthGateModal';
import StoriesBar from '../../components/stories/StoriesBar';
import WebAdSlotCard from '../../components/ads/WebAdSlotCard';
import { fetchPublicAdConfig } from '../../services/ads.service';

// Upload & Dashboard APIs
import { uploadSingleImage, uploadSingleVideo } from '../../services/upload.service';
import { parseHashtagList } from '../../utils/postTags';
import { performLogout } from '../../utils/auth';
import { fetchCurrentUser } from '../../services/user.service';
import {
  fetchDashboardOverview,
  fetchPosts,
  submitPost,
  likePostApi,
  votePollApi,
  deletePostApi,
  fetchTrainers,
  fetchLeaders,
  fetchServices,
  fetchEvents,
  fetchGroups,
  fetchOpportunities,
} from '../../services/dashboard.service';
import {
  toggleFollowUser,
  sendFollowRequest,
  cancelFollowRequest,
  unfollowUser,
  fetchFollowingIds,
} from '../../services/follow.service';
import { joinChat, subscribeToFollowEvents, subscribeToOnlineUsers, getSocket } from '../../services/socket.service';
import { fetchUnreadMessageCount } from '../../services/message.service';
import { fetchUnreadCount } from '../../services/notification.service';

// Brand & icons
import logoIconImg from '../../assets/figma/logo_icon_img.png';
import logoTextImg from '../../assets/figma/logo_text_img.png';

// Dashboard uploaded assets
import postMeshImg from '../../assets/dashboard/post_abstract_mesh.png';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import postTogetherDreams from '../../assets/dashboard/post_together_dreams.jpg';
import priyaSharmaImg from '../../assets/figma/priya_sharma.png';
import alexMorganImg from '../../assets/figma/alex_morgan.png';
import handshakeBusiness from '../../assets/figma/handshake_business.jpg';
import sidebarMegaphoneImg from '../../assets/dashboard/sidebar_megaphone_3d.png';
import oppDigitalImg from '../../assets/dashboard/opp_digital_marketing.png';
import bellIconImg from '../../assets/dashboard/bell-icon.png';
import messageIconImg from '../../assets/dashboard/message-icon.png';
import searchIconPurple from '../../assets/dashboard/search_icon_purple.png';
import unlockPotentialBg from '../../assets/dashboard/unlock_potential_bg.png';
import qaCreatePostImg from '../../assets/dashboard/quick_action_create_post.png';
import qaAddPhotoImg from '../../assets/dashboard/quick_action_add_photo.png';
import qaMarketplaceImg from '../../assets/dashboard/quick_action_marketplace.png';
import qaInviteTeamImg from '../../assets/dashboard/quick_action_invite_team.png';
import qaJoinGroupImg from '../../assets/dashboard/quick_action_join_group.svg';
import qaGoLiveImg from '../../assets/dashboard/quick_action_go_live.svg';

// Sidebar Navigation Icons (25x25)
import navHomeIcon from '../../assets/sidebar/nav_home.png';
import navProfileIcon from '../../assets/sidebar/nav_profile.png';
import navServicesIcon from '../../assets/sidebar/nav_services.png';
import navTeamIcon from '../../assets/sidebar/nav_team.png';
import navFollowingIcon from '../../assets/sidebar/nav_following.png';
import navMarketplaceIcon from '../../assets/sidebar/nav_marketplace.png';
import navCompaniesIcon from '../../assets/sidebar/nav_companies.png';
import navProductsIcon from '../../assets/sidebar/nav_products.png';
import navLeadersIcon from '../../assets/sidebar/nav_leaders.png';
import navPromotionsIcon from '../../assets/sidebar/nav_promotions.png';
import navEventsIcon from '../../assets/sidebar/nav_events.png';
import navNewsIcon from '../../assets/sidebar/nav_news.png';
import navMessagesIcon from '../../assets/sidebar/nav_messages.png';
import navGroupsIcon from '../../assets/sidebar/nav_groups.png';
import navResourcesIcon from '../../assets/sidebar/nav_resources.png';
import navSettingsIcon from '../../assets/sidebar/nav_settings.png';

const MOBILE_SIDEBAR_NAV_ITEMS = [
  { label: 'Home', icon: navHomeIcon, path: '/dashboard' },
  { label: 'My Profile', icon: navProfileIcon, path: '/profile' },
  // { label: 'Services', icon: navServicesIcon },
  // { label: 'Market Place', icon: navMarketplaceIcon },
  // { label: 'Companies', icon: navCompaniesIcon },
  // { label: 'Products', icon: navProductsIcon },
  { label: 'Leaders', icon: navLeadersIcon, path: '/leaders' },
  { label: 'Promotions', icon: navPromotionsIcon, path: '/promotions' },
  // { label: 'Events', icon: navEventsIcon },
  // { label: 'News & Updates', icon: navNewsIcon },
  { label: 'Messages', icon: navMessagesIcon, path: '/messages' },
  { label: 'Groups', icon: navGroupsIcon, path: '/groups' },
  // { label: 'Resources', icon: navResourcesIcon },
  { label: 'Settings', icon: navSettingsIcon, path: '/settings' },
];

// 1. Format Relative Time (LinkedIn style: Just now, 15m, 12h, 1 day, 4 days)
export function formatRelativeTime(dateString) {
  if (!dateString) return 'Just now';
  const postDate = new Date(dateString);
  if (isNaN(postDate.getTime())) return dateString;

  const now = new Date();
  const diffInMs = now.getTime() - postDate.getTime();
  if (diffInMs < 0) return 'Just now';

  const diffInMinutes = Math.floor(diffInMs / (1000 * 60));
  if (diffInMinutes < 1) return 'Just now';
  if (diffInMinutes < 60) return `${diffInMinutes}m`;

  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) return `${diffInHours}h`;

  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays === 1) return '1 day';
  if (diffInDays < 7) return `${diffInDays} days`;

  const diffInWeeks = Math.floor(diffInDays / 7);
  if (diffInWeeks === 1) return '1 week';
  if (diffInWeeks < 4) return `${diffInWeeks} weeks`;

  const diffInMonths = Math.floor(diffInDays / 30);
  if (diffInMonths === 1) return '1 month';
  if (diffInMonths < 12) return `${diffInMonths} months`;

  return `${Math.floor(diffInDays / 365)}y`;
}

// 2. Render Formatted Content (Clickable URLs & Phone numbers in vibrant blue)
export function renderFormattedContent(text) {
  if (!text) return null;

  // Matches URLs (http, https, www) or 10-digit Indian phone numbers (with optional +91 or 0 prefix)
  const pattern = /(https?:\/\/[^\s]+|www\.[^\s]+|(?:(?:\+91[-\s]?)|(?:\b0))?[6-9]\d{9}\b)/gi;

  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    const matchedText = match[0];
    const isUrl = /^https?:\/\/|^www\./i.test(matchedText);

    if (isUrl) {
      const href = matchedText.startsWith('http') ? matchedText : `https://${matchedText}`;
      parts.push(
        <a
          key={`url-${match.index}`}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="ud-post-inline-link"
          onClick={(e) => e.stopPropagation()}
        >
          {matchedText}
        </a>
      );
    } else {
      const cleanPhone = matchedText.replace(/[^\d+]/g, '');
      parts.push(
        <a
          key={`phone-${match.index}`}
          href={`tel:${cleanPhone}`}
          className="ud-post-inline-phone"
          onClick={(e) => e.stopPropagation()}
        >
          {matchedText}
        </a>
      );
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

// 3. Instagram-style Likes Row: "Liked by vishaldhakad_08 and others"
export function renderInstagramLikes(post, profile, onOpenLikes) {
  const likesCount = Number(post.likes_count) || 0;
  if (likesCount <= 0) return <div className="ud-insta-like-placeholder" />;

  const hasLiked = Boolean(post.has_liked);
  const myName = profile?.name || 'you';
  const otherName =
    post.latest_liker_name ||
    (hasLiked ? 'you' : post.author_name !== myName ? post.author_name : 'a leader');
  const avatar = post.latest_liker_avatar || userAvatarImg;

  let content = null;
  if (likesCount === 1) {
    if (hasLiked) {
      content = <>Liked by <strong>you</strong></>;
    } else {
      content = <>Liked by <strong>{otherName}</strong></>;
    }
  } else if (likesCount === 2) {
    if (hasLiked) {
      content = <>Liked by <strong>you</strong> and <strong>1 other</strong></>;
    } else {
      content = <>Liked by <strong>{otherName}</strong> and <strong>1 other</strong></>;
    }
  } else {
    const othersCount = likesCount - 1;
    if (hasLiked) {
      content = (
        <>
          Liked by <strong>{otherName || 'you'}</strong> and <strong>{othersCount} others</strong>
        </>
      );
    } else {
      content = (
        <>
          Liked by <strong>{otherName}</strong> and <strong>{othersCount} others</strong>
        </>
      );
    }
  }

  return (
    <div
      className="ud-insta-likes-bar"
      onClick={(e) => {
        e.stopPropagation();
        if (onOpenLikes) onOpenLikes(post.id);
      }}
      title="View who liked this post"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.stopPropagation();
          if (onOpenLikes) onOpenLikes(post.id);
        }
      }}
    >
      <div className="ud-insta-likes-left">
        <span className="ud-insta-likes-heart" title="Likes">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="#EF4444" style={{ display: 'block' }}>
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
          </svg>
        </span>
        {avatar && (
          <img
            src={avatar}
            alt=""
            className="ud-insta-liker-thumb"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        )}
        <span className="ud-insta-likes-label">{content}</span>
      </div>
    </div>
  );
}

function InFeedSuggestedPeople({
  type = 'trainers',
  trainers,
  leaders,
  followingIds,
  pendingIds,
  onToggleFollow,
  navigate,
  isMobile,
}) {
  const isTrainers = type === 'trainers';
  const title = isTrainers ? 'Trainers' : 'Leaders';
  const [dismissedKeys, setDismissedKeys] = useState([]);

  const items = React.useMemo(() => {
    if (isTrainers) {
      const tList = trainers || [];
      return tList.map((t, i) => ({
        key: `trainer-${t.id || i}`,
        id: t.id,
        name: t.name,
        role: t.role || 'Diamond Leader',
        stats: t.followers || t.network || '2K Followers',
        avatar: t.avatar_url || userAvatarImg,
        isTrainer: true,
      }));
    } else {
      const lList = leaders || [];
      return lList.map((l, i) => ({
        key: `leader-${l.id || i}`,
        id: l.id,
        name: l.name,
        role: l.role || 'Business Leader',
        stats: 'Direct Selling Leader',
        avatar: (l.avatar_url && !l.avatar_url.includes('user_avatar_rahul')) ? l.avatar_url : `https://ui-avatars.com/api/?name=${encodeURIComponent(l.name || 'User')}&background=6220FE&color=fff&size=150&bold=true`,
        isTrainer: false,
        company: l.company_brand || l.business_name || 'Fortaa',
        username: l.username,
        bio: l.bio,
        location: l.location,
      }));
    }
  }, [isTrainers, trainers, leaders]);

  const storedUser = React.useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('fortaa_user') || '{}');
    } catch {
      return {};
    }
  }, []);
  const myId = storedUser.id || storedUser._id;

  const visibleItems = items.filter((p) => {
    if (dismissedKeys.includes(p.key)) return false;
    if (myId && (String(p.id) === String(myId) || String(p._id) === String(myId))) return false;
    return true;
  });

  const handleOpenProfile = (person) => {
    if (!person) return;
    if (myId && (String(person.id) === String(myId) || String(person._id) === String(myId))) {
      if (navigate) navigate('/profile');
      return;
    }
    const targetId = person.id || (person.name ? person.name.toLowerCase().replace(/\s+/g, '') : 'default');
    if (navigate) {
      navigate(`/leader/${targetId}`, {
        state: {
          leader: {
            id: person.id,
            name: person.name,
            username: person.username || (person.name || '').toLowerCase().replace(/\s+/g, ''),
            avatar: person.avatar,
            levelTitle: person.role,
            role: person.role,
            followers: person.stats,
            isTrainer: person.isTrainer,
            company: person.company || 'Fortaa',
            location: person.location || 'India',
            bio: person.bio || '',
          },
        },
      });
    }
  };

  if (!visibleItems.length) return null;

  return (
    <div className={`ud-infeed-suggested ${isMobile ? 'ud-infeed-suggested-mob' : ''}`}>
      <div className="ud-infeed-suggested-header">
        <div className="ud-infeed-suggested-title-group">
          <img
            src={navServicesIcon}
            alt=""
            className="ud-infeed-header-icon"
          />
          <h3 className="ud-infeed-suggested-title">{title}</h3>
        </div>
        <button
          type="button"
          className="ud-infeed-see-all-btn"
          onClick={() => navigate(isTrainers ? '#trainers' : '/leaders')}
        >
          View All →
        </button>
      </div>

      <div className="ud-infeed-scroll-container">
        {visibleItems.map((person) => {
          const isFollowed = person.id ? followingIds.map(Number).includes(Number(person.id)) : false;
          const isPending = person.id ? pendingIds.map(Number).includes(Number(person.id)) : false;

          return (
            <div key={person.key} className="ud-infeed-person-card">
              {/* Dismiss X button */}
              <button
                type="button"
                className="ud-infeed-dismiss-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setDismissedKeys((prev) => [...prev, person.key]);
                }}
                title="Dismiss"
                aria-label="Dismiss"
              >
                ✕
              </button>
              <div
                className="ud-infeed-avatar-ring"
                onClick={() => handleOpenProfile(person)}
                title={`View ${person.name}'s profile`}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenProfile(person);
                  }
                }}
              >
                <img
                  src={person.avatar}
                  alt={person.name}
                  loading="lazy"
                  decoding="async"
                  className="ud-infeed-avatar-img"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = userAvatarImg;
                  }}
                />
                {person.isTrainer && <span className="ud-infeed-trainer-badge" title="Certified Trainer">⭐</span>}
              </div>

              <h4
                className="ud-infeed-person-name"
                onClick={() => handleOpenProfile(person)}
                title={`View ${person.name}'s profile`}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenProfile(person);
                  }
                }}
              >
                {person.name}
              </h4>
              <span
                className="ud-infeed-person-role"
                onClick={() => handleOpenProfile(person)}
                title={`View ${person.name}'s profile`}
              >
                {person.role}
              </span>
              <span className="ud-infeed-person-stats">{person.stats}</span>

              <button
                type="button"
                className={`ud-infeed-btn-follow ${isFollowed ? 'is-followed' : isPending ? 'is-pending' : ''}`}
                onClick={() => {
                  if (person.id) {
                    onToggleFollow(person.id, person.name);
                  } else {
                    // toast.success(`Followed ${person.name}!`);
                  }
                }}
              >
                {isFollowed ? 'Following ✓' : isPending ? 'Pending' : person.isTrainer ? 'Follow' : 'Connect'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Global Video Sound Manager ──
// Videos start unmuted by default; toggling mute syncs across all feed videos in the session.
let globalFeedAudioMuted = false;

const broadcastFeedAudioState = (muted) => {
  globalFeedAudioMuted = muted;
  window.dispatchEvent(new CustomEvent('fortaa:feed_video_mute_toggle', { detail: { muted } }));
};

let isModalMediaActive = false;

export const isPostVideo = (p) => {
  if (!p) return false;
  if (p.media_type === 'video' || p.video_url) return true;
  if (p.image_url && /\.(mp4|webm|mov|mkv|avi)(\?.*)?$/i.test(p.image_url)) return true;
  return false;
};

// ── Feed Video with Instagram-style Autoplay & Audio Toggle ──
export function FeedVideo({ src, onDoubleTap, onSingleTap, isHeartActive, isMobile = false }) {
  const videoRef = useRef(null);
  const [isMuted, setIsMuted] = useState(globalFeedAudioMuted);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);

  const handleVideoError = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const curTime = vid.currentTime || 0;
    setTimeout(() => {
      if (vid) {
        try {
          vid.load();
          vid.currentTime = curTime;
          if (isPlaying) vid.play().catch(() => {});
        } catch (_) {}
      }
    }, 600);
  };

  const isModalOpen = () => {
    if (isModalMediaActive) return true;
    if (typeof document !== 'undefined') {
      if (
        document.querySelector('.svm-backdrop') ||
        document.querySelector('.csm-backdrop') ||
        document.querySelector('.ipm-backdrop')
      ) {
        return true;
      }
    }
    return false;
  };

  // Sync modal active state (e.g., StoryViewerModal or PostModal open) to pause background playback
  useEffect(() => {
    const handleModalMedia = (e) => {
      const active = Boolean(e.detail?.active);
      isModalMediaActive = active;
      if (active) {
        if (videoRef.current && !videoRef.current.paused) {
          videoRef.current.pause();
          setIsPlaying(false);
        }
      }
    };

    window.addEventListener('fortaa:modal_video_active', handleModalMedia);
    return () => {
      window.removeEventListener('fortaa:modal_video_active', handleModalMedia);
    };
  }, []);

  // Sync sound state across all feed videos in real time
  useEffect(() => {
    const handleAudioToggle = (e) => {
      const nextMuted = e.detail?.muted;
      if (typeof nextMuted === 'boolean') {
        setIsMuted(nextMuted);
        if (videoRef.current) {
          videoRef.current.muted = nextMuted;
        }
      }
    };

    window.addEventListener('fortaa:feed_video_mute_toggle', handleAudioToggle);
    return () => {
      window.removeEventListener('fortaa:feed_video_mute_toggle', handleAudioToggle);
    };
  }, []);

  // Inherit global audio preference whenever src or component updates
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = globalFeedAudioMuted;
      setIsMuted(globalFeedAudioMuted);
    }
  }, [src]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    let unlockAudio = null;
    const detachUnlock = () => {
      if (unlockAudio) {
        window.removeEventListener('pointerdown', unlockAudio);
        window.removeEventListener('keydown', unlockAudio);
        unlockAudio = null;
      }
    };

    const playSafely = () => {
      if (isModalOpen()) {
        if (!el.paused) {
          el.pause();
          setIsPlaying(false);
        }
        return;
      }

      if (!el.paused) return;

      // Ensure only ONE feed video plays at any given time across the entire dashboard feed
      const allFeedVids = document.querySelectorAll('.ud-feed-video-el');
      allFeedVids.forEach((other) => {
        if (other !== el && !other.paused) {
          try { other.pause(); } catch (_) {}
        }
      });

      el.muted = globalFeedAudioMuted;
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          // If browser policy prevents unmuted autoplay before any user gesture on cold load,
          // temporarily mute so playback starts, and unmute on first page interaction
          if (!el.muted) {
            el.muted = true;
            setIsMuted(true);
            el.play().then(() => setIsPlaying(true)).catch(() => {});
            detachUnlock();
            unlockAudio = () => {
              if (!globalFeedAudioMuted && videoRef.current) {
                videoRef.current.muted = false;
                setIsMuted(false);
              }
              detachUnlock();
            };
            window.addEventListener('pointerdown', unlockAudio, { once: true });
            window.addEventListener('keydown', unlockAudio, { once: true });
          }
        });
    };

    const checkVisibility = () => {
      if (!el) return;
      if (isModalOpen()) {
        if (!el.paused) {
          el.pause();
          setIsPlaying(false);
        }
        return;
      }

      const rect = el.getBoundingClientRect();
      const windowHeight = window.innerHeight || document.documentElement.clientHeight;

      const visibleTop = Math.max(0, rect.top);
      const visibleBottom = Math.min(windowHeight, rect.bottom);
      const visibleHeight = Math.max(0, visibleBottom - visibleTop);
      const visibleRatio = rect.height > 0 ? visibleHeight / rect.height : 0;

      // When scrolled out of screen or less than 35% visible: immediately auto-pause (turn off)
      const isOffScreen = rect.bottom <= 40 || rect.top >= (windowHeight - 40) || visibleRatio < 0.35;

      if (isOffScreen) {
        if (!el.paused) {
          el.pause();
          setIsPlaying(false);
        }
      } else if (visibleRatio >= 0.5) {
        // Comfortably in screen: autoplay with global audio state
        playSafely();
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (isModalOpen()) {
            el.pause();
            setIsPlaying(false);
            return;
          }
          if (entry.isIntersecting && entry.intersectionRatio >= 0.45) {
            playSafely();
          } else {
            el.pause();
            setIsPlaying(false);
          }
        });
      },
      { threshold: [0, 0.25, 0.45, 0.75] }
    );

    observer.observe(el);

    // Capture all scrolling events across window and inner containers (.ud-content-scroll-container, mobile wrapper, document)
    window.addEventListener('scroll', checkVisibility, { passive: true, capture: true });
    window.addEventListener('resize', checkVisibility, { passive: true });

    // Initial check
    checkVisibility();

    return () => {
      detachUnlock();
      observer.disconnect();
      window.removeEventListener('scroll', checkVisibility, { capture: true });
      window.removeEventListener('resize', checkVisibility);
    };
  }, [src]);

  const toggleSound = (e) => {
    e.stopPropagation();
    if (!videoRef.current) return;
    const nextMuted = !isMuted;
    videoRef.current.muted = nextMuted;
    setIsMuted(nextMuted);
    // Broadcast globally to all other feed videos and persist
    broadcastFeedAudioState(nextMuted);
  };

  const togglePlay = (e) => {
    e.stopPropagation();
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      if (isModalOpen()) return;
      const allFeedVids = document.querySelectorAll('.ud-feed-video-el');
      allFeedVids.forEach((other) => {
        if (other !== videoRef.current && !other.paused) {
          try { other.pause(); } catch (_) {}
        }
      });
      videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  return (
    <div
      className={isMobile ? "ud-mob-post-banner-wrap ud-post-video-box" : "ud-post-image-box ud-post-video-box"}
      onClick={togglePlay}
      onDoubleClick={onDoubleTap}
      onTouchEnd={onSingleTap}
      style={{ position: 'relative', cursor: 'pointer', overflow: 'hidden', background: '#000' }}
    >
      <video
        ref={videoRef}
        src={src}
        playsInline
        loop
        muted={isMuted}
        preload="metadata"
        className={isMobile ? "ud-mob-post-banner-img ud-feed-video-el" : "ud-post-img ud-feed-video-el"}
        onPlay={() => { setIsPlaying(true); setIsBuffering(false); }}
        onPause={() => setIsPlaying(false)}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => setIsBuffering(false)}
        onCanPlay={() => setIsBuffering(false)}
        onError={handleVideoError}
      />

      {/* Buffering spinner when network is loading chunks */}
      {isBuffering && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '36px',
          height: '36px',
          border: '3px solid rgba(255, 255, 255, 0.35)',
          borderTopColor: '#FFFFFF',
          borderRadius: '50%',
          animation: 'feedVidSpin 0.75s linear infinite',
          pointerEvents: 'none',
          zIndex: 4,
        }} />
      )}

      {/* Floating Instagram-style sound toggle icon button (icon only) */}
      <button
        type="button"
        className="ud-video-sound-circle-btn"
        onClick={toggleSound}
        title={isMuted ? 'Unmute' : 'Mute'}
        aria-label={isMuted ? 'Unmute' : 'Mute'}
      >
        {isMuted ? <FaVolumeMute size={15} /> : <FaVolumeUp size={15} />}
      </button>

      {/* Pause indicator overlay */}
      {!isPlaying && (
        <div className="ud-video-play-center-btn" title="Click to play">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="#ffffff">
            <polygon points="5 3 19 12 5 21 5 3" />
          </svg>
        </div>
      )}

      {/* Double-tap heart animation */}
      {isHeartActive && (
        <div className="ud-insta-heart-overlay">
          <svg className="ud-insta-heart-icon" viewBox="0 0 24 24" fill="#FF2D55">
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
          </svg>
        </div>
      )}
    </div>
  );
}

// ── Interactive Poll Component for Feed Posts ──
export function PostPoll({ pollData, postId, onVote, currentUserId }) {
  let poll = null;
  try {
    poll = typeof pollData === 'string' ? JSON.parse(pollData) : pollData;
  } catch {
    poll = null;
  }

  if (!poll || !poll.options || !Array.isArray(poll.options)) return null;

  const voters = poll.voters || {};
  const userVote = voters[currentUserId] !== undefined ? voters[currentUserId] : null;
  const hasVoted = userVote !== null;
  const totalVotes = poll.totalVotes !== undefined
    ? Number(poll.totalVotes)
    : poll.options.reduce((sum, o) => sum + (Number(o.votes) || 0), 0);

  return (
    <div className="ud-poll-card" onClick={(e) => e.stopPropagation()}>
      <div className="ud-poll-question">
        <span className="ud-poll-icon">📊</span>
        <span>{poll.question}</span>
      </div>
      <div className="ud-poll-options">
        {poll.options.map((opt) => {
          const votes = Number(opt.votes) || 0;
          const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
          const isSelected = Number(userVote) === Number(opt.id);

          return (
            <button
              key={opt.id}
              type="button"
              className={`ud-poll-option-btn ${isSelected ? 'selected' : ''} ${hasVoted ? 'voted' : ''}`}
              onClick={() => onVote(opt.id)}
            >
              {hasVoted && (
                <div
                  className="ud-poll-option-fill"
                  style={{ width: `${pct}%` }}
                />
              )}
              <span className="ud-poll-option-text">
                <span className={`ud-poll-radio ${isSelected ? 'checked' : ''}`}></span>
                <span>{opt.text}</span>
              </span>
              {hasVoted && (
                <span className="ud-poll-option-pct">{pct}%</span>
              )}
            </button>
          );
        })}
      </div>
      <div className="ud-poll-footer">
        <span>{totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}</span>
        <span>•</span>
        <span>{hasVoted ? 'You have voted' : 'Tap an option to vote'}</span>
      </div>
    </div>
  );
}

function shouldRenderFeedAd(postIndex, totalCount, interval = 6) {
  const safeInterval = Math.max(2, Number(interval) || 6);
  if ((postIndex + 1) % safeInterval === 0) return true;
  if (totalCount >= 2 && totalCount < safeInterval && postIndex === totalCount - 1) return true;
  return false;
}

export default function UserDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('Home');
  const [postText, setPostText] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState([]);

  // Logged in user from localStorage
  const storedUser = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
  const isUserAuthenticated = Boolean(storedUser && (storedUser.id || storedUser.email));

  useEffect(() => {
    if (!isUserAuthenticated) {
      const params = new URLSearchParams(window.location.search);
      // If someone visited pure dashboard without a shared post parameter, redirect to login
      if (!params.get('post')) {
        navigate('/login', { replace: true });
      }
    }
  }, [isUserAuthenticated, navigate]);

  const [profile, setProfile] = useState({
    id: storedUser.id || null,
    name: storedUser.name || '',
    role: storedUser.designation || 'Leader',
    memberId: storedUser.memberId || storedUser.member_id || (storedUser.id ? String(100000 + Number(storedUser.id)) : ''),
    company: storedUser.companyBrand || storedUser.businessName || '',
    avatarUrl: storedUser.avatarUrl || null,
    location: storedUser.location || '',
    bio: storedUser.bio || '',
    skills: storedUser.skills || '',
  });

  const [stats, setStats] = useState({
    network: 0,
    followers: 0,
    following: 0,
    totalPosts: 0,
  });

  const feedCacheKey = storedUser?.id ? `fortaa_cached_feed_${storedUser.id}` : null;

  const [posts, setPosts] = useState(() => {
    if (!feedCacheKey) return [];
    try {
      const cached = sessionStorage.getItem(feedCacheKey);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [loadingPosts, setLoadingPosts] = useState(() => {
    if (!feedCacheKey) return true;
    try {
      return !sessionStorage.getItem(feedCacheKey);
    } catch {
      return true;
    }
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 768 : false
  );
  const [visiblePostCount, setVisiblePostCount] = useState(10);
  const loadMoreRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 768px)');
    const handleViewportChange = (e) => setIsMobileViewport(e.matches);
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', handleViewportChange);
    return () => mq.removeEventListener('change', handleViewportChange);
  }, []);

  const filteredPosts = React.useMemo(() => {
    if (!searchQuery?.trim()) return posts;
    const q = searchQuery.toLowerCase().trim();
    return posts.filter(
      (p) =>
        (p.author_name || '').toLowerCase().includes(q) ||
        (p.content || '').toLowerCase().includes(q) ||
        (p.author_role || '').toLowerCase().includes(q)
    );
  }, [posts, searchQuery]);

  const displayedPosts = React.useMemo(() => {
    if (searchQuery?.trim()) return filteredPosts;
    return filteredPosts.slice(0, visiblePostCount);
  }, [filteredPosts, visiblePostCount, searchQuery]);

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || visiblePostCount >= filteredPosts.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisiblePostCount((prev) => Math.min(prev + 10, filteredPosts.length));
        }
      },
      { rootMargin: '400px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visiblePostCount, filteredPosts.length, isMobileViewport]);

  const [openCommentsPostId, setOpenCommentsPostId] = useState(null);
  const [shareModalPost, setShareModalPost] = useState(null);
  const [activeMenuPost, setActiveMenuPost] = useState(null);
  const [aboutAccountPost, setAboutAccountPost] = useState(null);
  const [instagramModalPost, setInstagramModalPost] = useState(null);
  const [likesModalPostId, setLikesModalPostId] = useState(null);
  const [followingIds, setFollowingIds] = useState([]);
  const [pendingIds, setPendingIds] = useState([]);
  const [trainersList, setTrainersList] = useState([]);
  const [leadersList, setLeadersList] = useState([]);
  const [servicesList, setServicesList] = useState([]);
  const [eventsList, setEventsList] = useState([]);
  const [groupsList, setGroupsList] = useState([]);
  const [opportunitiesList, setOpportunitiesList] = useState([]);

  const [isCreatePostModalOpen, setIsCreatePostModalOpen] = useState(false);
  const [isPostPreviewModalOpen, setIsPostPreviewModalOpen] = useState(false);
  const [isInviteTeamModalOpen, setIsInviteTeamModalOpen] = useState(false);
  const [heartAnimPostIds, setHeartAnimPostIds] = useState({});
  const lastTapTimes = useRef({});
  const tapTimerRef = useRef({});

  const triggerDoubleTapLike = (postId) => {
    const post = posts.find((p) => p.id === postId);
    if (!post?.has_liked) {
      handleLike(postId);
    }
    setHeartAnimPostIds((prev) => ({ ...prev, [postId]: true }));
    setTimeout(() => {
      setHeartAnimPostIds((prev) => {
        const next = { ...prev };
        delete next[postId];
        return next;
      });
    }, 850);
  };

  const handlePostMediaTouch = (e, post) => {
    const now = Date.now();
    const lastTime = lastTapTimes.current[post.id] || 0;
    if (now - lastTime < 320) {
      // Double tap detected! Like the post (Instagram style)
      if (tapTimerRef.current[post.id]) {
        clearTimeout(tapTimerRef.current[post.id]);
        delete tapTimerRef.current[post.id];
      }
      triggerDoubleTapLike(post.id);
      lastTapTimes.current[post.id] = 0;
    } else {
      // First tap: record timestamp for double tap; DO NOT open modal on scroll/single tap
      lastTapTimes.current[post.id] = now;
      if (tapTimerRef.current[post.id]) {
        clearTimeout(tapTimerRef.current[post.id]);
        delete tapTimerRef.current[post.id];
      }
    }
  };
  const [isJoinGroupModalOpen, setIsJoinGroupModalOpen] = useState(false);
  const [submittingPost, setSubmittingPost] = useState(false);
  const [postUploadError, setPostUploadError] = useState('');
  const [postImageFile, setPostImageFile] = useState(null);
  const [postImagePreview, setPostImagePreview] = useState(null);
  const [postVideoFile, setPostVideoFile] = useState(null);
  const [postVideoPreview, setPostVideoPreview] = useState(null);
  const [showPollCreator, setShowPollCreator] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const photoInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const postInputRef = useRef(null);

  const [unreadMsgCount, setUnreadMsgCount] = useState(0);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMoreMenuOpen, setMobileMoreMenuOpen] = useState(false);
  const [adBundle, setAdBundle] = useState({ config: null, campaigns: [] });

  // Sync real-time message and notification counts for mobile header
  useEffect(() => {
    const myId = profile.id || storedUser.id;
    if (!myId) return;
    let isMounted = true;

    const refreshCounts = () => {
      fetchUnreadCount(myId)
        .then((cnt) => { if (isMounted) setUnreadNotifCount(cnt || 0); })
        .catch(() => {});
      fetchUnreadMessageCount(myId)
        .then((cnt) => { if (isMounted) setUnreadMsgCount(cnt || 0); })
        .catch(() => {});
    };

    refreshCounts();

    joinChat(myId);
    const s = getSocket();
    s.on('new_notification', refreshCounts);
    s.on('follow_request_received', refreshCounts);
    s.on('new_message', refreshCounts);
    s.on('messages_read', refreshCounts);
    s.on('messages_marked_read', refreshCounts);

    const handleWindowRefresh = () => refreshCounts();
    window.addEventListener('messages_count_refresh', handleWindowRefresh);

    // Passive fallback interval (socket handles instant real-time events)
    const interval = setInterval(refreshCounts, 25000);

    return () => {
      isMounted = false;
      s.off('new_notification', refreshCounts);
      s.off('follow_request_received', refreshCounts);
      s.off('new_message', refreshCounts);
      s.off('messages_read', refreshCounts);
      s.off('messages_marked_read', refreshCounts);
      window.removeEventListener('messages_count_refresh', handleWindowRefresh);
      clearInterval(interval);
    };
  }, [profile.id, storedUser.id]);

  // Load live data from Backend APIs on Mount
  useEffect(() => {
    let isMounted = true;
    const initialId = storedUser?.id || profile?.id || 0;

    // Fetch public ads in parallel (does not block posts)
    fetchPublicAdConfig('web').then((res) => {
      if (isMounted && res?.config) setAdBundle(res);
    });

    const syncPostsForUser = (uid) => {
      return fetchPosts(uid, '', uid)
        .then((livePosts) => {
          if (!isMounted) return;
          const validPosts = Array.isArray(livePosts) ? livePosts : [];
          setPosts(validPosts);
          setLoadingPosts(false);
          if (uid) {
            try {
              sessionStorage.setItem(`fortaa_cached_feed_${uid}`, JSON.stringify(validPosts));
            } catch {}
          }
        })
        .catch((err) => {
          console.warn('fetchPosts error:', err);
          if (isMounted) setLoadingPosts(false);
        });
    };

    syncPostsForUser(initialId);

    async function loadDashboardData() {
      // 0. Verify authenticated user identity only if a session exists
      let currentId = storedUser.id;
      const hasSession = Boolean(localStorage.getItem('fortaa_token') || storedUser.email);
      if (hasSession) {
        try {
          const me = await fetchCurrentUser();
          if (me && me.id) {
            currentId = me.id;
            const cur = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
            localStorage.setItem('fortaa_user', JSON.stringify({ ...cur, ...me, id: me.id }));
          }
        } catch (err) {
          console.warn('Verify current user error in dashboard:', err);
        }
      }
      if (!currentId) currentId = storedUser.id || 0;
      if (currentId && Number(currentId) !== Number(initialId)) {
        syncPostsForUser(currentId);
      }

      try {
        // Step 1: Immediate priority fetch for core profile & following states
        const [overview, fData] = await Promise.all([
          fetchDashboardOverview(storedUser.email || ''),
          fetchFollowingIds(currentId),
        ]);

        if (!isMounted) return;

        // 1. Overview & stats (instant UI render)
        if (overview?.success && overview.user) {
          if (!currentId || overview.user.id === currentId) {
            currentId = overview.user.id;
            const freshAvatar = overview.user.avatar_url || storedUser.avatarUrl || null;
            setProfile({
              id: currentId,
              name: overview.user.name || storedUser.name || 'User',
              role: overview.user.designation || 'Leader',
              memberId: overview.user.member_id || storedUser.memberId || storedUser.member_id || '',
              company: overview.user.company_brand || overview.user.business_name || '',
              avatarUrl: freshAvatar,
              location: overview.user.location || '',
              bio: overview.user.bio || '',
              skills: overview.user.skills || '',
            });

            try {
              const cur = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
              localStorage.setItem(
                'fortaa_user',
                JSON.stringify({ ...cur, id: currentId, ...overview.user })
              );
              window.dispatchEvent(new CustomEvent('fortaa_user_synced', { detail: overview.user }));
            } catch {}
          }
        }
        if (overview?.stats) {
          setStats(overview.stats);
        }

        // 2. Following & pending IDs
        setFollowingIds(fData?.followingIds || []);
        setPendingIds(fData?.pendingIds || []);

        // Step 2: Non-blocking background fetch for supporting widgets (prevents network bottleneck on mobile)
        Promise.all([
          fetchTrainers(),
          fetchLeaders(currentId),
          fetchServices(),
          fetchEvents(),
          fetchGroups(),
          fetchOpportunities(),
        ]).then(([tData, lData, sData, eData, gData, oData]) => {
          if (!isMounted) return;
          if (tData?.length) setTrainersList(tData);
          const rawLeaders = Array.isArray(lData) ? lData : [];
          const visibleLeaders = rawLeaders.filter(
            (lead) => Number(lead.id) !== Number(currentId)
          );
          setLeadersList(visibleLeaders);

          if (sData?.length) setServicesList(sData);
          if (eData?.length) setEventsList(eData);
          if (gData?.length) setGroupsList(gData);
          if (oData?.length) setOpportunitiesList(oData);
        }).catch((wErr) => console.warn('Side widgets fetch notice:', wErr));
      } catch (err) {
        console.warn('Dashboard priority load error:', err);
      }
    }

    loadDashboardData();

    // Join personal Socket room for real-time alerts
    const myId = storedUser.id || 0;
    if (myId) {
      joinChat(myId);
    }

    const refreshFeedAndStories = () => {
      const uid = JSON.parse(localStorage.getItem('fortaa_user') || '{}')?.id || myId || 0;
      syncPostsForUser(uid);
      window.dispatchEvent(new Event('fortaa_stories_refresh'));
    };

    const socket = getSocket();
    socket?.on('feed_privacy_updated', refreshFeedAndStories);
    const unsubOnline = subscribeToOnlineUsers((ids) => {
      setOnlineUserIds(Array.isArray(ids) ? ids.map(String) : []);
    });

    // Subscribe to live follow events (when another user accepts your follow request)
    const unsubFollow = myId
      ? subscribeToFollowEvents({
          onFollowAccepted: ({ targetUserId }) => {
            const numId = Number(targetUserId);
            setPendingIds((prev) => prev.filter((id) => Number(id) !== numId));
            setFollowingIds((prev) => [...new Set([...prev, numId])]);
            setStats((prev) => ({ ...prev, following: (Number(prev.following) || 0) + 1 }));
            refreshFeedAndStories();
          },
          onFollowUpdated: () => {
            fetchFollowingIds(myId).then((fData) => {
              setFollowingIds((prev) => {
                const demoIds = prev.filter((id) => Number(id) >= 100);
                return [...new Set([...(fData?.followingIds || []), ...demoIds])];
              });
              setPendingIds((prev) => {
                const demoIds = prev.filter((id) => Number(id) >= 100);
                return [...new Set([...(fData?.pendingIds || []), ...demoIds])];
              });
            });
            refreshFeedAndStories();
          },
        })
      : null;

    // 4-second background sync fallback to guarantee real-time state without page reload
    const pollInterval = myId
      ? setInterval(() => {
          fetchFollowingIds(myId).then((fData) => {
            if (fData?.followingIds) {
              setFollowingIds((prev) => {
                const demoIds = prev.filter((id) => Number(id) >= 100);
                return [...new Set([...(fData.followingIds || []), ...demoIds])];
              });
            }
            if (fData?.pendingIds) {
              setPendingIds((prev) => {
                const demoIds = prev.filter((id) => Number(id) >= 100);
                return [...new Set([...(fData.pendingIds || []), ...demoIds])];
              });
            }
          });
        }, 4000)
      : null;

    return () => {
      isMounted = false;
      socket?.off('feed_privacy_updated', refreshFeedAndStories);
      unsubOnline?.();
      unsubFollow?.();
      if (pollInterval) clearInterval(pollInterval);
    };
  }, []);

  // Handle Photo File Pick
  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPostUploadError('');
    setPostImageFile(file);
    setPostImagePreview(URL.createObjectURL(file));
    setPostVideoFile(null);
    setPostVideoPreview(null);
    e.target.value = '';
  };

  // Handle Video File Pick (Max 100MB)
  const handleVideoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPostUploadError('');
    if (file.size > 100 * 1024 * 1024) {
      const msg = 'Video size should not exceed 100MB';
      setPostUploadError(msg);
      toast.error(msg);
      e.target.value = '';
      return;
    }
    setPostVideoFile(file);
    setPostVideoPreview(URL.createObjectURL(file));
    setPostImageFile(null);
    setPostImagePreview(null);
    e.target.value = '';
  };

  const isPostVideo = (p) => {
    if (!p) return false;
    if (p.media_type === 'video' || p.video_url) return true;
    if (p.image_url && /\.(mp4|m4v|webm|mov|mkv|avi|3gp)(\?.*)?$/i.test(p.image_url)) return true;
    return false;
  };

  // Submit Post to Backend (supports description only, photo/video only, or interactive poll)
  const handleCreatePost = async () => {
    setPostUploadError('');
    if (!postText.trim() && !postImageFile && !postVideoFile && !showPollCreator) {
      const msg = 'Please add text, a photo, a video, or a poll for your post';
      setPostUploadError(msg);
      toast.error(msg);
      return;
    }

    let pollPayload = null;
    if (showPollCreator) {
      const q = (pollQuestion || postText).trim();
      const validOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
      if (!q) {
        const msg = 'Please enter a question for your poll';
        setPostUploadError(msg);
        toast.error(msg);
        return;
      }
      if (validOptions.length < 2) {
        const msg = 'Please provide at least 2 options for your poll';
        setPostUploadError(msg);
        toast.error(msg);
        return;
      }
      pollPayload = {
        question: q,
        options: validOptions.map((optText, idx) => ({ id: idx + 1, text: optText, votes: 0 })),
        voters: {},
        totalVotes: 0,
      };
    }

    setSubmittingPost(true);
    try {
      let uploadedImageUrl = null;
      let uploadedVideoUrl = null;

      if (postImageFile) {
        uploadedImageUrl = await uploadSingleImage(postImageFile, 'posts', { throwOnError: true });
        if (!uploadedImageUrl) {
          throw new Error('Image upload failed. Please try again.');
        }
      } else if (postVideoFile) {
        uploadedVideoUrl = await uploadSingleVideo(postVideoFile, 'posts', { throwOnError: true });
        if (!uploadedVideoUrl) {
          throw new Error('Video upload failed. Please try again.');
        }
      }

      const createdPost = await submitPost({
        content: postText.trim() || (pollPayload ? pollPayload.question : ''),
        tags: null,
        imageUrl: uploadedImageUrl,
        videoUrl: uploadedVideoUrl,
        mediaType: uploadedVideoUrl ? 'video' : 'image',
        pollData: pollPayload,
        authorName: profile.name,
        authorRole: profile.role,
        authorAvatar: profile.avatarUrl || null,
        userId: profile.id,
      });

      setPosts((prev) => [createdPost, ...prev]);
      setPostText('');
      setPostImageFile(null);
      setPostImagePreview(null);
      setPostVideoFile(null);
      setPostVideoPreview(null);
      setPostUploadError('');
      setShowPollCreator(false);
      setPollQuestion('');
      setPollOptions(['', '']);
      setIsCreatePostModalOpen(false);
      setIsPostPreviewModalOpen(false);
      setStats((prev) => ({
        ...prev,
        totalPosts: (Number(prev.totalPosts) || 0) + 1,
      }));
      toast.success(
        pollPayload
          ? 'Poll published successfully!'
          : uploadedVideoUrl
          ? 'Video post published successfully!'
          : 'Post published successfully!'
      );
    } catch (err) {
      const msg = err.message || 'Failed to publish post';
      setPostUploadError(msg);
      toast.error(msg);
    } finally {
      setSubmittingPost(false);
    }
  };

  const firstName = (profile?.name || '').trim().split(/\s+/)[0] || '';
  const hasComposerContent = Boolean(postText.trim() || postImageFile || postVideoFile || showPollCreator);

  const renderComposerAttachments = (variant = 'desktop') => {
    const isMobile = variant === 'mobile';
    return (
      <>
        {showPollCreator && (
          <div className={`ud-cp-poll-box ${isMobile ? 'is-mobile' : ''}`}>
            <div className="ud-cp-poll-head">
              <span className="ud-cp-poll-badge">
                <FiBarChart2 size={14} /> Create a Poll
              </span>
              <button
                type="button"
                className="ud-cp-poll-close"
                onClick={() => {
                  setShowPollCreator(false);
                  setPollQuestion('');
                  setPollOptions(['', '']);
                }}
                title="Cancel poll"
              >
                <FiX size={13} />
              </button>
            </div>
            <input
              type="text"
              className="ud-cp-poll-q-input"
              placeholder="Ask a question..."
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
            />
            <div className="ud-cp-poll-opts">
              {pollOptions.map((opt, oIdx) => (
                <div key={oIdx} className="ud-cp-poll-opt-row">
                  <span className="ud-cp-poll-opt-num">{oIdx + 1}.</span>
                  <input
                    type="text"
                    className="ud-cp-poll-opt-input"
                    placeholder={`Option ${oIdx + 1}`}
                    value={opt}
                    onChange={(e) => {
                      const newOpts = [...pollOptions];
                      newOpts[oIdx] = e.target.value;
                      setPollOptions(newOpts);
                    }}
                  />
                  {pollOptions.length > 2 && (
                    <button
                      type="button"
                      className="ud-cp-poll-del-opt"
                      onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== oIdx))}
                      title="Remove option"
                    >
                      <FiX size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {pollOptions.length < 4 && (
              <button
                type="button"
                className="ud-cp-poll-add-btn"
                onClick={() => setPollOptions([...pollOptions, ''])}
              >
                + Add Option
              </button>
            )}
          </div>
        )}

        {postImagePreview && (
          <div className={`ud-cp-media-preview ${isMobile ? 'is-mobile' : 'is-desktop'}`}>
            <div className="ud-cp-media-toolbar">
              <span className="ud-cp-media-status">
                <FiImage size={13} /> Photo ready
              </span>
              <div className="ud-cp-media-toolbar-actions">
                <button
                  type="button"
                  className="ud-cp-media-expand-btn"
                  onClick={() => setIsPostPreviewModalOpen(true)}
                >
                  <FiMaximize2 size={11} /> Full Preview
                </button>
                <button
                  type="button"
                  className="ud-cp-media-remove"
                  aria-label="Remove photo"
                  onClick={() => {
                    setPostImageFile(null);
                    setPostImagePreview(null);
                  }}
                >
                  <FiX size={14} />
                </button>
              </div>
            </div>
            <img
              src={postImagePreview}
              alt="Selected upload preview"
              className="ud-cp-media-img"
              onClick={() => setIsPostPreviewModalOpen(true)}
            />
          </div>
        )}

        {postVideoPreview && (
          <div className={`ud-cp-media-preview is-video ${isMobile ? 'is-mobile' : 'is-desktop'}`}>
            <div className="ud-cp-media-toolbar">
              <span className="ud-cp-media-status">
                <FiVideo size={13} /> Video ready
              </span>
              <div className="ud-cp-media-toolbar-actions">
                <button
                  type="button"
                  className="ud-cp-media-expand-btn"
                  onClick={() => setIsPostPreviewModalOpen(true)}
                >
                  <FiMaximize2 size={11} /> Full Preview
                </button>
                <button
                  type="button"
                  className="ud-cp-media-remove"
                  aria-label="Remove video"
                  onClick={() => {
                    setPostVideoFile(null);
                    setPostVideoPreview(null);
                  }}
                >
                  <FiX size={14} />
                </button>
              </div>
            </div>
            <video src={postVideoPreview} controls playsInline className="ud-cp-media-video" />
          </div>
        )}

        {postUploadError && (
          <div role="alert" className={`ud-cp-error-alert ${isMobile ? 'is-mobile' : ''}`}>
            {postUploadError}
          </div>
        )}
      </>
    );
  };

  // Vote on an Interactive Poll in Feed
  const handleVotePoll = async (postId, optionId) => {
    const voterId = profile.id;
    // Optimistic UI update
    setPosts((prevPosts) =>
      prevPosts.map((p) => {
        if (p.id !== postId) return p;
        let poll = null;
        try {
          poll = typeof p.poll_data === 'string' ? JSON.parse(p.poll_data) : p.poll_data;
        } catch {
          poll = null;
        }
        if (!poll || !poll.options) return p;

        poll = { ...poll, voters: { ...(poll.voters || {}) } };
        const prevOptionId = poll.voters[voterId];
        if (prevOptionId === optionId) return p; // already selected

        poll.options = (poll.options || []).map((opt) => {
          let votes = Number(opt.votes) || 0;
          if (opt.id === prevOptionId) votes = Math.max(0, votes - 1);
          if (opt.id === optionId) votes += 1;
          return { ...opt, votes };
        });
        poll.voters[voterId] = optionId;
        poll.totalVotes = poll.options.reduce((sum, o) => sum + (Number(o.votes) || 0), 0);
        return { ...p, poll_data: poll };
      })
    );

    try {
      const res = await votePollApi(postId, optionId, voterId);
      if (res?.success && res.pollData) {
        setPosts((prevPosts) =>
          prevPosts.map((p) => (p.id === postId ? { ...p, poll_data: res.pollData } : p))
        );
      }
    } catch (err) {
      console.warn('Vote poll error:', err);
    }
  };

  // Handle Follow / Request / Unfollow
  const handleToggleFollow = async (targetUserId, targetName) => {
    if (!targetUserId) {
      // toast('Followed demo leader!');
      return;
    }
    const numId = Number(targetUserId);
    if (numId === Number(profile.id)) {
      // toast.error('You cannot follow yourself');
      return;
    }

    const isPending = pendingIds.map(Number).includes(numId);
    const isFollowed = followingIds.map(Number).includes(numId);

    if (isPending) {
      // Cancel request
      setPendingIds((prev) => prev.filter((id) => Number(id) !== numId));
      // toast('Follow request cancelled', { icon: 'ℹ️' });
      try {
        await cancelFollowRequest(numId, profile.id);
      } catch (err) {
        console.warn('Cancel follow note:', err?.message || err);
      }
    } else if (isFollowed) {
      // Unfollow
      setFollowingIds((prev) => prev.filter((id) => Number(id) !== numId));
      setStats((prev) => ({ ...prev, following: Math.max(0, (Number(prev.following) || 0) - 1) }));
      // toast(`Unfollowed ${targetName}`);
      try {
        await unfollowUser(numId, profile.id);
      } catch (err) {
        console.warn('Unfollow note:', err?.message || err);
      }
    } else {
      // Send Follow Request or Direct Follow
      setPendingIds((prev) => [...prev, numId]);
      try {
        const res = await sendFollowRequest(numId, profile.id);
        if (res && res.status === 'accepted') {
          setPendingIds((prev) => prev.filter((id) => Number(id) !== numId));
          setFollowingIds((prev) => [...prev, numId]);
          setStats((prev) => ({ ...prev, following: (Number(prev.following) || 0) + 1 }));
          // toast.success(`You are now following ${targetName}!`);
        } else {
          // toast.success(`Follow request sent to ${targetName}!`);
        }
      } catch (err) {
        console.warn('Send follow request note:', err?.message || err);
      }
    }
  };

  // Handle Like (1 like per user toggle)
  const handleLike = async (postId) => {
    const currentPost = posts.find((p) => p.id === postId);
    if (!currentPost) return;

    const isAlreadyLiked = Boolean(currentPost.has_liked);
    const nextLiked = !isAlreadyLiked;
    const nextCount = Math.max(0, (Number(currentPost.likes_count) || 0) + (nextLiked ? 1 : -1));

    // Optimistic UI update
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              likes_count: nextCount,
              has_liked: nextLiked,
              latest_liker_name: nextLiked ? (profile.name || 'you') : p.latest_liker_name,
            }
          : p
      )
    );

    // Persist to backend with userId
    const res = await likePostApi(postId, profile.id);
    if (res?.post) {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                likes_count: res.post.likes_count,
                has_liked: res.liked,
                latest_liker_name: res.post.latest_liker_name || p.latest_liker_name,
                latest_liker_avatar: res.post.latest_liker_avatar || p.latest_liker_avatar,
              }
            : p
        )
      );
    }
  };

  // Handle Author profile click navigation
  const handleAuthorClick = (post) => {
    if (!post) return;
    let targetId = post.user_id || post.author_id || post.userId;
    if (!targetId && post.author_name) {
      const match = leadersList.find(
        (l) => l.name && l.name.toLowerCase().trim() === post.author_name.toLowerCase().trim()
      );
      if (match?.id) targetId = match.id;
    }

    if (targetId) {
      navigate(`/leader/${targetId}`, {
        state: {
          leader: {
            id: targetId,
            name: post.author_name,
            avatar: post.author_avatar,
            levelTitle: post.author_role,
          },
        },
      });
    } else {
      navigate('/leaders');
    }
  };

  const handleLogout = async () => {
    await performLogout();
    toast.success('Logged out successfully');
    navigate('/login');
  };

  // Quick Action Buttons
  const quickActions = [
    { label: 'Create Post', icon: qaCreatePostImg, bgColor: '#F6CEFF' },
    { label: 'Add Photo', icon: qaAddPhotoImg, bgColor: '#F6CEFF' },
    { label: 'Share Market Place', icon: qaMarketplaceImg, bgColor: '#E3FFF5' },
    { label: 'Invite Team', icon: qaInviteTeamImg, bgColor: '#DFD4FF' },
    { label: 'Join Group', icon: qaJoinGroupImg, bgColor: '#F6CEFF' },
    { label: 'Go Live', icon: qaGoLiveImg, bgColor: '#FFE3E3' },
  ];

  return (
    <>
      {!isUserAuthenticated && (
        <AuthGateModal type="post" />
      )}
      <div className={`ud-page ${!isUserAuthenticated ? 'auth-gated-blur' : ''}`}>
      {/* ───────────────── SHARED REUSABLE TOPBAR (Handles Desktop & Mobile Viewports) ───────────────── */}
      <UserHeader
        user={profile}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onProfileClick={() => navigate('/profile')}
        onMessagesClick={() => navigate('/messages')}
      />

      {/* ───────────────── DESKTOP VIEW (> 768px) ───────────────── */}
      {!isMobileViewport && (
      <div className="ud-desktop-only">
        {/* ───────────────── MAIN WRAPPER: PINNED SIDEBAR + SCROLLABLE RIGHT CONTENT ───────────────── */}
        <div className="ud-main-wrapper">
          {/* ── PANEL 1: LEFT SIDEBAR NAVIGATION (PINNED) ── */}
          <UserSidebar
            activeTab={activeTab}
            onTabChange={(tab) => {
              setActiveTab(tab);
              if (tab === 'My Profile') navigate('/profile');
              if (tab === 'Opportunities') navigate('/opportunities');
              if (tab === 'Services') navigate('/services');
              if (tab === 'Messages') navigate('/messages');
              if (tab === 'Leaders') navigate('/leaders');
              if (tab === 'Following') navigate('/following');
            }}
            mobileMenuOpen={mobileMenuOpen}
            setMobileMenuOpen={setMobileMenuOpen}
            currentUser={profile}
          />


        {/* ── SCROLLABLE RIGHT CONTAINER ── */}
        <div className="ud-content-scroll-container" id="ud-content-scroll-container">
          <div className="ud-content-columns">
            {/* ── PANEL 2: MAIN FEED & DISCOVERY ── */}
            <main className="ud-feed-main">
              {/* Wide Feed Column */}
          <div className="ud-center-split-grid">
            {/* Feed Column (Left) */}
            <div className="ud-feed-column">
              {/* Stories / Highlights Row (Desktop Instagram-Style Stories) */}
              <StoriesBar currentUser={profile} variant="desktop" />

              {/* Create a Post Box */}
              <div className="ud-create-post-card">
                <div className="ud-cp-header">
                  <div className="ud-cp-title-wrap">
                    <span className="ud-cp-title-badge">
                      <FiEdit3 size={14} />
                    </span>
                    <span className="ud-cp-title">Create a Post</span>
                  </div>
                  <span className="ud-cp-audience-pill">
                    <FiGlobe size={12} />
                    <span>Anyone</span>
                  </span>
                </div>
                <div className="ud-cp-input-row">
                  <img src={profile.avatarUrl || userAvatarImg} alt="" className="ud-cp-avatar" />
                  <textarea
                    ref={postInputRef}
                    className="ud-cp-textarea"
                    rows={2}
                    placeholder={
                      showPollCreator
                        ? 'Add context or a note with your poll...'
                        : `What's on your mind${firstName ? `, ${firstName}` : ''}? Share updates, wins or opportunities...`
                    }
                    value={postText}
                    onChange={(e) => setPostText(e.target.value)}
                  />
                </div>

                {renderComposerAttachments('desktop')}

                <div className="ud-cp-actions-row">
                  <div className="ud-cp-tags">
                    <button
                      type="button"
                      className={`ud-cp-tag ud-cp-tag-photo ${postImagePreview ? 'active' : ''}`}
                      onClick={() => photoInputRef.current?.click()}
                    >
                      <span className="ud-cp-tag-icon">
                        <FiImage size={13} />
                      </span>
                      <span>Photo</span>
                    </button>
                    <button
                      type="button"
                      className={`ud-cp-tag ud-cp-tag-video ${postVideoPreview ? 'active' : ''}`}
                      onClick={() => videoInputRef.current?.click()}
                    >
                      <span className="ud-cp-tag-icon">
                        <FiVideo size={13} />
                      </span>
                      <span>Video</span>
                    </button>
                    <button
                      type="button"
                      className={`ud-cp-tag ud-cp-tag-poll ${showPollCreator ? 'active' : ''}`}
                      onClick={() => setShowPollCreator(!showPollCreator)}
                    >
                      <span className="ud-cp-tag-icon">
                        <FiBarChart2 size={13} />
                      </span>
                      <span>Poll</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    className="ud-cp-btn-post"
                    onClick={handleCreatePost}
                    disabled={submittingPost || !hasComposerContent}
                  >
                    <FiSend size={13} />
                    <span>{submittingPost ? 'Posting...' : 'Post'}</span>
                  </button>
                </div>
              </div>

              {/* ── POST SECTION (Real User Feed) ── */}
              <div className="ud-post-section">
                {searchQuery.trim() && (
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 16px',
                    background: '#F3EEFE',
                    borderRadius: '10px',
                    marginBottom: '14px',
                    fontSize: '13px',
                    color: '#5A2CE4',
                    fontWeight: '600'
                  }}>
                    <span>Showing posts matching "{searchQuery}" ({filteredPosts.length})</span>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#5A2CE4',
                        cursor: 'pointer',
                        fontWeight: '700'
                      }}
                    >
                      Clear ✕
                    </button>
                  </div>
                )}
                {displayedPosts.length > 0 ? (
                  <>
                  {displayedPosts.map((post, pIdx) => (
                    <React.Fragment key={post.id || pIdx}>
                      {(() => {
                        const resolvedPostAvatar =
                          post.author_avatar ||
                          leadersList.find(
                            (l) =>
                              (post.user_id && Number(l.id) === Number(post.user_id)) ||
                              (post.author_name && l.name && l.name.toLowerCase().trim() === post.author_name.toLowerCase().trim())
                          )?.avatar_url ||
                          userAvatarImg;
                        return (
                      <div className={`ud-post-item ${pIdx === 0 ? 'ud-post-item-first' : 'ud-post-item-second'}`}>
                      <div className="ud-post-header">
                        <div
                          className="ud-post-avatar-wrap"
                          style={{ cursor: 'pointer' }}
                          onClick={() => handleAuthorClick(post)}
                          title="View Profile"
                        >
                          <img
                            src={resolvedPostAvatar}
                            alt=""
                            loading={pIdx > 2 ? 'lazy' : 'eager'}
                            decoding="async"
                            className="ud-post-avatar"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = userAvatarImg;
                            }}
                          />
                          {onlineUserIds.includes(String(post.user_id)) && (
                            <span className="ud-post-online-dot" title="Online"></span>
                          )}
                        </div>
                        <div className="ud-post-author-meta">
                          <div className="ud-post-author-name-row">
                            <span
                              className="ud-post-author-name"
                              style={{ cursor: 'pointer' }}
                              onClick={() => handleAuthorClick(post)}
                              title="View Profile"
                            >
                              {post.author_name}
                            </span>
                          </div>
                          <div className="ud-post-author-headline">
                            {post.author_role || 'Senior Leader • Fortaa'}
                          </div>
                          <div className="ud-post-time-row">
                            <span className="ud-post-time">
                              {formatRelativeTime(post.created_at)}
                            </span>
                          </div>
                        </div>
                        {(() => {
                          const myId = Number(profile.id || storedUser.id || 13);
                          const isSelf =
                            (post.user_id && Number(post.user_id) === myId) ||
                            (post.author_name && profile.name && post.author_name.toLowerCase().trim() === profile.name.toLowerCase().trim());
                          if (isSelf) return null;
                          const targetId = post.user_id ? Number(post.user_id) : null;
                          if (!targetId) return null;
                          const isFollowed = followingIds.map(Number).includes(targetId);
                          const isPending = pendingIds.map(Number).includes(targetId);

                          // Once follow request is sent (pending) or already followed, hide follow button completely from dashboard
                          if (isFollowed || isPending) return null;

                          return (
                            <button
                              type="button"
                              className="ud-btn-follow-post"
                              onClick={() => handleToggleFollow(targetId, post.author_name || 'Leader')}
                            >
                              Follow
                            </button>
                          );
                        })()}
                        <button
                          className="ud-btn-post-menu"
                          type="button"
                          onClick={() => setActiveMenuPost(post)}
                          title="More options"
                        >
                          ⋮
                        </button>
                      </div>

                      <div className="ud-post-body">
                        {post.content && <p className="ud-post-text">{renderFormattedContent(post.content)}</p>}
                        {parseHashtagList(post.tags).length > 0 && (
                          <div className="ud-post-tags">
                            {parseHashtagList(post.tags).map((tg, i) => (
                              <span key={i} className="ud-post-tag-pill">
                                {tg}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Interactive Poll if attached */}
                        {post.poll_data && (
                          <PostPoll
                            pollData={post.poll_data}
                            postId={post.id}
                            onVote={(optionId) => handleVotePoll(post.id, optionId)}
                            currentUserId={profile.id}
                          />
                        )}

                        {/* Post Media (Video with Instagram Autoplay or Image) */}
                        {isPostVideo(post) ? (
                          <FeedVideo
                            src={post.video_url || post.image_url}
                            onDoubleTap={(e) => {
                              e.stopPropagation();
                              triggerDoubleTapLike(post.id);
                            }}
                            onSingleTap={(e) => handlePostMediaTouch(e, post)}
                            isHeartActive={Boolean(heartAnimPostIds[post.id])}
                            isMobile={false}
                          />
                        ) : post.image_url ? (
                          <div
                            className="ud-post-image-box"
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              triggerDoubleTapLike(post.id);
                            }}
                            onTouchEnd={(e) => handlePostMediaTouch(e, post)}
                          >
                            <img
                              src={post.image_url}
                              alt="Post Media"
                              loading={pIdx > 1 ? 'lazy' : 'eager'}
                              decoding="async"
                              fetchPriority={pIdx === 0 ? 'high' : 'auto'}
                              onLoad={(e) => e.currentTarget.parentElement?.classList.add('has-loaded')}
                              className="ud-post-img"
                            />
                            {heartAnimPostIds[post.id] && (
                              <div className="ud-insta-heart-overlay">
                                <svg className="ud-insta-heart-icon" viewBox="0 0 24 24" fill="#FF2D55">
                                  <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                                </svg>
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>

                      {/* Post Reactions & Instagram-style Likes Row */}
                      <div className="ud-post-reactions-row">
                        {renderInstagramLikes(post, profile, (pid) => setLikesModalPostId(pid))}
                        <div
                          className="ud-post-comment-counts"
                          style={{ cursor: 'pointer' }}
                          onClick={() => setOpenCommentsPostId(openCommentsPostId === post.id ? null : post.id)}
                          title="View comments"
                        >
                          <span className="ud-metric-pill" title={`${post.comments_count || 0} comments`}>
                            <FaRegComment size={14} className="ud-metric-icon" />
                            <span>{post.comments_count || 0}</span>
                          </span>
                          <span className="ud-metric-dot">•</span>
                          <span className="ud-metric-pill" title={`${post.shares_count || 0} shares`}>
                            <RiShareForwardLine size={15} className="ud-metric-icon" />
                            <span>{post.shares_count || 0}</span>
                          </span>
                        </div>
                      </div>

                      <div className="ud-post-interact-bar">
                        <button
                          type="button"
                          className={`ud-interact-btn ud-btn-like ${post.has_liked ? 'liked-active' : ''}`}
                          onClick={() => handleLike(post.id)}
                        >
                          <span className="ud-interact-icon-wrap">
                            {post.has_liked ? (
                              <FaThumbsUp size={16} className="ud-like-icon" />
                            ) : (
                              <FaRegThumbsUp size={16} className="ud-like-icon" />
                            )}
                          </span>
                          <span>{post.has_liked ? 'Liked' : 'Like'}</span>
                        </button>
                        <button
                          type="button"
                          className={`ud-interact-btn ud-btn-comment ${openCommentsPostId === post.id ? 'active' : ''}`}
                          onClick={() => setOpenCommentsPostId(openCommentsPostId === post.id ? null : post.id)}
                        >
                          <span className="ud-interact-icon-wrap">
                            <FaRegComment size={16} className="ud-comment-icon" />
                          </span>
                          <span>Comment</span>
                        </button>
                        <button
                          type="button"
                          className="ud-interact-btn ud-btn-share"
                          onClick={() => setShareModalPost(post)}
                        >
                          <span className="ud-interact-icon-wrap">
                            <RiShareForwardLine size={18} className="ud-share-icon" />
                          </span>
                          <span>Share</span>
                        </button>
                        {Number(post.user_id || post.author_id) === Number(profile?.id || storedUser?.id) && (
                          <button
                            type="button"
                            className="ud-interact-btn"
                            style={{ color: '#7135EE', fontWeight: 700 }}
                            onClick={() => {
                              const params = new URLSearchParams({
                                boostPostId: String(post.id),
                                boostText: String(post.content || '').slice(0, 300),
                                boostMedia: String(post.media_url || post.image_url || ''),
                              });
                              navigate(`/promotions?${params.toString()}`);
                            }}
                            title="Promote this post via Fortaa Ads"
                          >
                            <span>🚀 Boost Post</span>
                          </button>
                        )}
                      </div>

                      {/* Expandable Comments Drawer */}
                      {openCommentsPostId === post.id && (
                        <PostComments
                          postId={post.id}
                          currentUser={profile}
                          initialCount={post.comments_count || 0}
                          onCommentAdded={(newCount) => {
                            setPosts((prev) =>
                              prev.map((p) => (p.id === post.id ? { ...p, comments_count: newCount } : p))
                            );
                          }}
                        />
                      )}
                      </div>
                      );
                      })()}
                      {/* 1st Slot: Trainers (after 5 posts, or every 10 posts starting at 5) */}
                      {trainersList.length > 0 && ((pIdx + 1) % 10 === 5 || (posts.length <= 5 && pIdx === posts.length - 1)) && (
                        <InFeedSuggestedPeople
                          type="trainers"
                          trainers={trainersList}
                          leaders={leadersList}
                          followingIds={followingIds}
                          pendingIds={pendingIds}
                          onToggleFollow={handleToggleFollow}
                          navigate={navigate}
                        />
                      )}
                      {/* 2nd Slot: Leaders (after 10 posts, or at the end if between 6 and 9 posts) */}
                      {leadersList.length > 0 && ((pIdx + 1) % 10 === 0 || (posts.length > 5 && posts.length < 10 && pIdx === posts.length - 1) || (posts.length <= 5 && pIdx === posts.length - 1)) && (
                        <InFeedSuggestedPeople
                          type="leaders"
                          trainers={trainersList}
                          leaders={leadersList}
                          followingIds={followingIds}
                          pendingIds={pendingIds}
                          onToggleFollow={handleToggleFollow}
                          navigate={navigate}
                        />
                      )}
                      {/* Google AdSense / Sponsored Native Feed Slot */}
                      {shouldRenderFeedAd(pIdx, displayedPosts.length, adBundle.config?.feedAdInterval) && (
                        <WebAdSlotCard
                          config={adBundle.config}
                          campaigns={adBundle.campaigns}
                          placement="feed"
                          slotIndex={Math.floor((pIdx + 1) / Math.max(2, Number(adBundle.config?.feedAdInterval) || 6))}
                          currentUserId={profile.id}
                        />
                      )}
                    </React.Fragment>
                  ))}
                  {!searchQuery?.trim() && visiblePostCount < filteredPosts.length && (
                    <div ref={loadMoreRef} style={{ textAlign: 'center', padding: '14px 0' }}>
                      <button
                        type="button"
                        onClick={() => setVisiblePostCount((prev) => prev + 10)}
                        style={{
                          padding: '8px 20px',
                          borderRadius: '20px',
                          border: '1px solid #E2D8FA',
                          background: '#F7F4FC',
                          color: '#5A2CE4',
                          fontWeight: 600,
                          fontSize: '13px',
                          cursor: 'pointer',
                        }}
                      >
                        Load More Posts
                      </button>
                    </div>
                  )}
                  </>
                ) : searchQuery.trim() ? (
                  <div
                    style={{
                      padding: '40px 24px',
                      textAlign: 'center',
                      background: '#FFFFFF',
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
                      margin: '16px 0',
                    }}
                  >
                    <div style={{ fontSize: '36px', marginBottom: '8px' }}>🔍</div>
                    <h4 style={{ margin: '0 0 6px 0', color: '#1E1B4B', fontWeight: 700 }}>
                      No posts found for "{searchQuery}"
                    </h4>
                    <p style={{ margin: '0 0 16px 0', color: '#64748B', fontSize: '13px' }}>
                      Try searching another name or browse the directory.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      style={{
                        padding: '8px 18px',
                        background: '#5A2CE4',
                        color: '#FFFFFF',
                        border: 'none',
                        borderRadius: '8px',
                        fontSize: '13px',
                        fontWeight: '600',
                        cursor: 'pointer',
                      }}
                    >
                      Clear Search
                    </button>
                  </div>
                ) : loadingPosts && posts.length === 0 ? (
                  <div
                    style={{
                      padding: '40px 24px',
                      textAlign: 'center',
                      background: '#FFFFFF',
                      borderRadius: '12px',
                      margin: '16px 0',
                    }}
                  >
                    <div className="np-spinner" style={{ margin: '0 auto 12px' }} />
                    <p style={{ margin: 0, color: '#6B7280', fontSize: '13px' }}>Loading posts...</p>
                  </div>
                ) : (
                  <div
                    style={{
                      padding: '40px 24px',
                      textAlign: 'center',
                      background: '#F9FAFB',
                      borderRadius: '10px',
                      border: '1px dashed #D1D5DB',
                      margin: '16px 0',
                    }}
                  >
                    <div style={{ fontSize: '36px', marginBottom: '8px' }}>📝</div>
                    <h4 style={{ margin: '0 0 6px 0', color: '#1F2937', fontWeight: 600 }}>No posts yet</h4>
                    <p style={{ margin: 0, color: '#6B7280', fontSize: '13px' }}>
                      Be the first to share an update, opportunity or photo with your network!
                    </p>
                  </div>
                )}

                
              </div>
            </div>


            
          </div>
        </main>

        {/* ── PANEL 3: RIGHT PANEL (SERVICES, EVENTS & GROUPS) ── */}
        <aside className="ud-sidebar-right">
          {/* Services & Market place (Figma Frame 138: 403x605px) */}
          <div className="ud-right-box ud-services-box">
            <div className="ud-side-card-header">
              <h3 className="ud-side-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <img src={navServicesIcon} alt="" style={{ width: 22, height: 22, objectFit: 'contain' }} />
                <span>Services &amp; Market place</span>
              </h3>
              <a href="/services" className="ud-side-card-view-all" onClick={(e) => { e.preventDefault(); navigate('/services'); }}>View All →</a>
            </div>
            <div className="ud-services-list">
              {servicesList.length === 0 ? (
                <div className="ud-services-empty">
                  <p>No services listed yet. Explore or offer your business services on Fortaa.</p>
                </div>
              ) : (
                servicesList.slice(0, 5).map((srv, idx) => {
                  const targetUrl =
                    srv.targetRoute ||
                    (srv.provider_id && srv.offering_id
                      ? `/services/offering/${srv.provider_id}/${srv.offering_id}`
                      : srv.provider_id
                      ? `/services/provider/${srv.provider_id}`
                      : '/services');
                  const fallbackThumb = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                    srv.provider_name || srv.title || 'S'
                  )}&background=6D28D9&color=fff&size=120`;
                  return (
                    <div
                      key={srv.id || idx}
                      className="ud-service-item"
                      onClick={() => navigate(targetUrl)}
                      style={{ cursor: 'pointer' }}
                    >
                      <img
                        src={srv.thumb || srv.thumb_url || fallbackThumb}
                        alt={srv.title}
                        className="ud-service-thumb"
                        onError={(e) => {
                          e.currentTarget.src = fallbackThumb;
                        }}
                      />
                      <div className="ud-service-content">
                        <h4 className="ud-service-name" title={srv.title}>
                          {srv.title}
                        </h4>
                        <p className="ud-service-desc" title={srv.desc || srv.description}>
                          {srv.provider_name ? `${srv.provider_name} · ` : ''}
                          {srv.desc || srv.description || srv.category || 'Business Service'}
                        </p>
                        <div className="ud-service-meta-row">
                          {!!srv.location && <span className="ud-service-loc">📍 {srv.location}</span>}
                          {!!srv.price && <span className="ud-service-price-chip">{srv.price}</span>}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="ud-btn-view-details"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(targetUrl);
                        }}
                      >
                        View →
                      </button>
                    </div>
                  );
                })
              )}
            </div>
            <button className="ud-btn-view-all-wide" onClick={() => navigate('/services')}>
              View All Services →
            </button>
          </div>

          {/* Google AdSense / Sponsored Sidebar Card */}
          <WebAdSlotCard
            config={adBundle.config}
            campaigns={adBundle.campaigns}
            placement="sidebar"
            slotIndex={0}
            currentUserId={profile.id}
          />

          {/* Upcoming Events (Figma Frame 44) */}
          <div className="ud-right-box ud-events-box">
            <div className="ud-side-card-header">
              <h3 className="ud-side-card-title">Upcoming Events</h3>
              <a href="/events" className="ud-side-card-view-all" onClick={(e) => { e.preventDefault(); navigate('/events'); }}>View All →</a>
            </div>
            <div className="ud-events-mini-list">
              {eventsList.length === 0 ? (
                <div style={{ padding: '14px 8px', fontSize: 13, color: '#6B7280', textAlign: 'center' }}>
                  No upcoming events.
                </div>
              ) : eventsList.map((ev, idx) => (
                <div key={ev.id || idx} className="ud-event-mini-item">
                  <div className="ud-event-mini-date">
                    <span className="ev-date-num">{ev.date}</span>
                    <span className="ev-date-mo">{ev.month}</span>
                  </div>
                  <div className="ud-event-mini-info">
                    <h5 className="ev-mini-name">{ev.title}</h5>
                    <span className="ev-mini-meta">📍 {ev.type} • Join Now →</span>
                  </div>
                  <button className="ud-btn-view-all-pill" onClick={() => navigate('/events')}>
                    View All →
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Popular Groups (Figma Frame 136: 403x227px) */}
          <div className="ud-right-box ud-groups-box">
            <div className="ud-side-card-header">
              <h3 className="ud-side-card-title">👥 Popular Groups</h3>
              <button
                type="button"
                className="ud-side-card-view-all"
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                onClick={() => setIsJoinGroupModalOpen(true)}
              >
                View All →
              </button>
            </div>
            <div className="ud-groups-list">
              {groupsList.length === 0 ? (
                <div style={{ padding: '14px 8px', fontSize: 13, color: '#6B7280', textAlign: 'center' }}>
                  No groups found.
                </div>
              ) : groupsList.map((grp, idx) => (
                <div key={grp.id || idx} className="ud-group-item">
                  <div className="ud-group-avatar">👥</div>
                  <div className="ud-group-info">
                    <h5 className="ud-group-name">{grp.name}</h5>
                    <span className="ud-group-stats">{grp.members}</span>
                  </div>
                  <button
                    className="ud-btn-join-group"
                    onClick={() => setIsJoinGroupModalOpen(true)}
                  >
                    Join
                  </button>
                </div>
              ))}
            </div>
          </div>
        </aside>
          </div>

          

          {/* ───────────────── FOOTER ───────────────── */}
          <footer className="ud-footer">
            <div className="ud-footer-inner">
              <div className="ud-footer-links">
                <a href="/about" onClick={(e) => { e.preventDefault(); navigate('/about'); }}>About Us</a>
                <span>|</span>
                <a href="/about#contact" onClick={(e) => { e.preventDefault(); navigate('/about'); }}>Contact Us</a>
                <span>|</span>
                <a href="/privacy-policy" onClick={(e) => { e.preventDefault(); navigate('/privacy-policy'); }}>Privacy Policy</a>
                <span>|</span>
                <a href="/terms" onClick={(e) => { e.preventDefault(); navigate('/terms'); }}>Terms &amp; Conditions</a>
                <span>|</span>
                <a href="/refund-policy" onClick={(e) => { e.preventDefault(); navigate('/refund-policy'); }}>Refund Policy</a>
                <span>|</span>
                <a href="/disclaimer" onClick={(e) => { e.preventDefault(); navigate('/disclaimer'); }}>Disclaimer</a>
                <span>|</span>
                <a href="/support" onClick={(e) => { e.preventDefault(); navigate('/support'); }}>Help Center</a>
              </div>
              <div className="ud-footer-copy">
                © 2026 Fortaa. All rights reserved.
              </div>
              <button
                className="ud-btn-scroll-top"
                onClick={() => {
                  const el = document.getElementById('ud-content-scroll-container');
                  if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
                  else window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                Scroll to Up ↑
              </button>
            </div>
          </footer>
        </div>
      </div>
      </div>
      )}

      {/* ───────────────── FIGMA MOBILE DASHBOARD (<= 768px) ───────────────── */}
      {isMobileViewport && (
      <div className="ud-mobile-only">
        {/* Main Content Card: Frame 109 (White container with soft glow) */}
        <div className="ud-mob-frame109">
          {/* Stories / Highlights Row (Instagram Style 24h Stories: Photo, Video, Text, Poll) */}
          <StoriesBar currentUser={profile} variant="mobile" />

          {/* Create Post Strip - Positioned Below Stories */}
          <div className="ud-mob-create-post-strip">
            <div className="ud-mob-cp-head">
              <div className="ud-mob-cp-head-left">
                <span className="ud-mob-cp-head-badge">
                  <FiEdit3 size={12} />
                </span>
                <span className="ud-mob-cp-head-title">Create Post</span>
              </div>
              <span className="ud-mob-cp-audience">
                <FiGlobe size={11} />
                <span>Anyone</span>
              </span>
            </div>

            <div className="ud-mob-cp-top">
              <img src={profile.avatarUrl || userAvatarImg} alt="" className="ud-mob-cp-avatar" />
              <textarea
                rows={2}
                className="ud-mob-cp-input"
                placeholder={
                  showPollCreator
                    ? 'Add a note for your poll...'
                    : 'Share updates, ideas or opportunities...'
                }
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
              />
            </div>

            {renderComposerAttachments('mobile')}

            <div className="ud-mob-cp-pills">
              <div className="ud-mob-cp-media-group">
                <button
                  type="button"
                  className={`ud-mob-cp-pill ud-mob-cp-pill-photo ${postImagePreview ? 'active' : ''}`}
                  onClick={() => photoInputRef.current?.click()}
                >
                  <span className="ud-mob-cp-pill-icon">
                    <FiImage size={12} />
                  </span>
                  <span>Photo</span>
                </button>

                <button
                  type="button"
                  className={`ud-mob-cp-pill ud-mob-cp-pill-video ${postVideoPreview ? 'active' : ''}`}
                  onClick={() => videoInputRef.current?.click()}
                >
                  <span className="ud-mob-cp-pill-icon">
                    <FiVideo size={12} />
                  </span>
                  <span>Video</span>
                </button>

                <button
                  type="button"
                  className={`ud-mob-cp-pill ud-mob-cp-pill-poll ${showPollCreator ? 'active' : ''}`}
                  onClick={() => setShowPollCreator(!showPollCreator)}
                >
                  <span className="ud-mob-cp-pill-icon">
                    <FiBarChart2 size={12} />
                  </span>
                  <span>Poll</span>
                </button>
              </div>

              <button
                type="button"
                className="ud-mob-cp-post-btn"
                onClick={handleCreatePost}
                disabled={submittingPost || !hasComposerContent}
              >
                <FiSend size={12} />
                <span>{submittingPost ? '...' : 'Post'}</span>
              </button>
            </div>
          </div>

          {/* Mobile Refer & Earn Banner */}
          <button
            type="button"
            onClick={() => navigate('/refer-and-earn')}
            style={{
              width: 'calc(100% - 24px)',
              margin: '10px 12px 2px',
              padding: '11px 14px',
              borderRadius: '14px',
              border: 'none',
              background: 'linear-gradient(90deg, #420191 0%, #5A2CE4 58%, #9E04C3 100%)',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              cursor: 'pointer',
              boxSizing: 'border-box',
              textAlign: 'left',
              boxShadow: '0 6px 16px rgba(66, 1, 145, 0.18)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: 'rgba(255, 255, 255, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <FiGift size={18} color="#FFFFFF" />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '13.5px', fontWeight: 800, lineHeight: 1.2 }}>Refer &amp; Earn</div>
                <div style={{ fontSize: '11.5px', color: 'rgba(255,255,255,0.88)', marginTop: '2px' }}>
                  Invite friends · ₹10 + 5-level bonus
                </div>
              </div>
            </div>
            <span
              style={{
                background: '#FFFFFF',
                color: '#420191',
                padding: '6px 12px',
                borderRadius: '9px',
                fontSize: '12.5px',
                fontWeight: 800,
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              Invite ›
            </span>
          </button>

          {/* All Posts Feed */}
          <div className="ud-mob-posts-feed">
            {searchQuery?.trim() && (
              <div
                className="ud-mob-search-banner"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '9px 14px',
                  background: '#F3EEFE',
                  borderRadius: '10px',
                  margin: '8px 12px 14px',
                  fontSize: '12px',
                  color: '#5A2CE4',
                  fontWeight: 600,
                  border: '1px solid #E9D5FF',
                }}
              >
                <span>Showing posts matching "{searchQuery}" ({filteredPosts.length})</span>
                <button
                  type="button"
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #C084FC',
                    borderRadius: '6px',
                    padding: '3px 10px',
                    color: '#5A2CE4',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '11px',
                  }}
                  onClick={() => setSearchQuery('')}
                >
                  Clear
                </button>
              </div>
            )}
            {displayedPosts && displayedPosts.length > 0 ? (
              <>
              {displayedPosts.map((post, pIdx) => (
                <React.Fragment key={post.id || pIdx}>
                  {(() => {
                    const resolvedPostAvatar =
                      post.author_avatar ||
                      leadersList.find(
                        (l) =>
                          (post.user_id && Number(l.id) === Number(post.user_id)) ||
                          (post.author_name && l.name && l.name.toLowerCase().trim() === post.author_name.toLowerCase().trim())
                      )?.avatar_url ||
                      userAvatarImg;
                    return (
                  <article className="ud-mob-post-card">
                  <div className="ud-mob-post-header">
                    <div className="ud-mob-post-author">
                      <div
                        className="ud-mob-author-avatar-wrap"
                        style={{ cursor: 'pointer' }}
                        onClick={() => handleAuthorClick(post)}
                        title="View Profile"
                      >
                        <img
                          src={resolvedPostAvatar}
                          alt={post.author_name}
                          loading={pIdx > 2 ? 'lazy' : 'eager'}
                          decoding="async"
                          className="ud-mob-author-avatar"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = userAvatarImg;
                          }}
                        />
                        {onlineUserIds.includes(String(post.user_id)) && (
                          <span className="ud-mob-online-dot" title="Online" />
                        )}
                      </div>
                      <div className="ud-mob-author-meta">
                        <div className="ud-mob-author-name-row">
                          <h4
                            className="ud-mob-author-name"
                            style={{ cursor: 'pointer' }}
                            onClick={() => handleAuthorClick(post)}
                            title="View Profile"
                          >
                            {post.author_name || 'Fortaa Member'}
                          </h4>
                        </div>
                        <div className="ud-mob-author-headline">
                          {post.author_role || 'Senior Leader • Fortaa'}
                        </div>
                        <div className="ud-mob-author-time-row">
                          <span>{formatRelativeTime(post.created_at)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="ud-mob-post-header-right">
                      {(() => {
                        const myId = Number(profile.id || storedUser.id || 13);
                        const isSelf =
                          (post.user_id && Number(post.user_id) === myId) ||
                          (post.author_name && profile.name && post.author_name.toLowerCase().trim() === profile.name.toLowerCase().trim());
                        if (isSelf) return null;
                        const targetId = post.user_id ? Number(post.user_id) : null;
                        if (!targetId) return null;
                        const isFollowed = followingIds.map(Number).includes(targetId);
                        const isPending = pendingIds.map(Number).includes(targetId);

                        // Once follow request is sent (pending) or already followed, hide follow button completely from dashboard
                        if (isFollowed || isPending) return null;

                        return (
                          <button
                            type="button"
                            className="ud-mob-btn-follow"
                            onClick={() => handleToggleFollow(targetId, post.author_name || 'Leader')}
                          >
                            Follow
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        className="ud-mob-btn-menu"
                        aria-label="More options"
                        onClick={() => setActiveMenuPost(post)}
                        title="More options"
                      >
                        ⋮
                      </button>
                    </div>
                  </div>

                  <div className="ud-mob-post-body">
                    {post.content && <p className="ud-mob-post-text">{renderFormattedContent(post.content)}</p>}

                    {parseHashtagList(post.tags).length > 0 && (
                      <div className="ud-mob-post-tags">
                        {parseHashtagList(post.tags).map((tg, i) => (
                          <span key={i} className="ud-post-tag-pill">
                            {tg}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Interactive Poll if attached */}
                    {post.poll_data && (
                      <div style={{ margin: '8px 12px' }}>
                        <PostPoll
                          pollData={post.poll_data}
                          postId={post.id}
                          onVote={(optionId) => handleVotePoll(post.id, optionId)}
                          currentUserId={profile.id}
                        />
                      </div>
                    )}

                    {/* Post Media (Video with Instagram Autoplay or Image) */}
                    {isPostVideo(post) ? (
                      <FeedVideo
                        src={post.video_url || post.image_url}
                        onDoubleTap={(e) => {
                          e.stopPropagation();
                          triggerDoubleTapLike(post.id);
                        }}
                        onSingleTap={(e) => handlePostMediaTouch(e, post)}
                        isHeartActive={Boolean(heartAnimPostIds[post.id])}
                        isMobile={true}
                      />
                    ) : post.image_url ? (
                      <div
                        className="ud-mob-post-banner-wrap"
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          triggerDoubleTapLike(post.id);
                        }}
                        onTouchEnd={(e) => handlePostMediaTouch(e, post)}
                      >
                        <img
                          src={post.image_url}
                          alt="Post content"
                          loading={pIdx > 1 ? 'lazy' : 'eager'}
                          decoding="async"
                          fetchPriority={pIdx === 0 ? 'high' : 'auto'}
                          onLoad={(e) => e.currentTarget.parentElement?.classList.add('has-loaded')}
                          className="ud-mob-post-banner-img"
                        />
                        {heartAnimPostIds[post.id] && (
                          <div className="ud-insta-heart-overlay">
                            <svg className="ud-insta-heart-icon" viewBox="0 0 24 24" fill="#FF2D55">
                              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                            </svg>
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>

                  {/* Reactions Bar with Instagram-style Likes */}
                  <div className="ud-mob-post-engagement">
                    {renderInstagramLikes(post, profile, (pid) => setLikesModalPostId(pid))}
                    <div
                      className="ud-mob-engagement-stats"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setOpenCommentsPostId(openCommentsPostId === post.id ? null : post.id)}
                      title="View comments"
                    >
                      <span className="ud-metric-pill" title={`${post.comments_count || 0} comments`}>
                        <FaRegComment size={13} className="ud-metric-icon" />
                        <span>{post.comments_count || 0}</span>
                      </span>
                      <span className="ud-metric-dot">•</span>
                      <span className="ud-metric-pill" title={`${post.shares_count || 0} shares`}>
                        <RiShareForwardLine size={14} className="ud-metric-icon" />
                        <span>{post.shares_count || 0}</span>
                      </span>
                    </div>
                  </div>

                  {/* Action Buttons: Like, Comment, Share */}
                  <div className="ud-mob-post-actions-row">
                    <button
                      type="button"
                      className={`ud-mob-post-action-btn ud-btn-like ${post.has_liked ? 'liked-active' : ''}`}
                      onClick={() => handleLike(post.id)}
                    >
                      <span className="ud-interact-icon-wrap">
                        {post.has_liked ? (
                          <FaThumbsUp size={15} className="ud-like-icon" />
                        ) : (
                          <FaRegThumbsUp size={15} className="ud-like-icon" />
                        )}
                      </span>
                      <span>{post.has_liked ? 'Liked' : 'Like'}</span>
                    </button>
                    <button
                      type="button"
                      className={`ud-mob-post-action-btn ud-btn-comment ${openCommentsPostId === post.id ? 'active' : ''}`}
                      onClick={() => setOpenCommentsPostId(openCommentsPostId === post.id ? null : post.id)}
                    >
                      <span className="ud-interact-icon-wrap">
                        <FaRegComment size={15} className="ud-comment-icon" />
                      </span>
                      <span>Comment</span>
                    </button>
                    <button
                      type="button"
                      className="ud-mob-post-action-btn ud-btn-share"
                      onClick={() => setShareModalPost(post)}
                    >
                      <span className="ud-interact-icon-wrap">
                        <RiShareForwardLine size={16} className="ud-share-icon" />
                      </span>
                      <span>Share</span>
                    </button>
                  </div>

                  {/* Mobile Expandable Comments Drawer */}
                  {openCommentsPostId === post.id && (
                    <PostComments
                      postId={post.id}
                      currentUser={profile}
                      initialCount={post.comments_count || 0}
                      onCommentAdded={(newCount) => {
                        setPosts((prev) =>
                          prev.map((p) => (p.id === post.id ? { ...p, comments_count: newCount } : p))
                        );
                      }}
                    />
                  )}
                  </article>
                  );
                  })()}
                  {/* 1st Slot: Trainers (after 5 posts) */}
                  {trainersList.length > 0 && ((pIdx + 1) % 10 === 5 || (posts.length <= 5 && pIdx === posts.length - 1)) && (
                    <InFeedSuggestedPeople
                      type="trainers"
                      isMobile={true}
                      trainers={trainersList}
                      leaders={leadersList}
                      followingIds={followingIds}
                      pendingIds={pendingIds}
                      onToggleFollow={handleToggleFollow}
                      navigate={navigate}
                    />
                  )}
                  {/* 2nd Slot: Leaders (after 10 posts, or at the end if between 6 and 9 posts) */}
                  {leadersList.length > 0 && ((pIdx + 1) % 10 === 0 || (filteredPosts.length > 5 && filteredPosts.length < 10 && pIdx === filteredPosts.length - 1) || (filteredPosts.length <= 5 && pIdx === filteredPosts.length - 1)) && (
                    <InFeedSuggestedPeople
                      type="leaders"
                      isMobile={true}
                      trainers={trainersList}
                      leaders={leadersList}
                      followingIds={followingIds}
                      pendingIds={pendingIds}
                      onToggleFollow={handleToggleFollow}
                      navigate={navigate}
                    />
                  )}
                  {/* Google AdSense / Sponsored Mobile Web Feed Slot */}
                  {shouldRenderFeedAd(pIdx, displayedPosts.length, adBundle.config?.feedAdInterval) && (
                    <WebAdSlotCard
                      config={adBundle.config}
                      campaigns={adBundle.campaigns}
                      placement="feed"
                      slotIndex={Math.floor((pIdx + 1) / Math.max(2, Number(adBundle.config?.feedAdInterval) || 6))}
                      currentUserId={profile.id}
                    />
                  )}
                </React.Fragment>
              ))}
              {!searchQuery?.trim() && visiblePostCount < filteredPosts.length && (
                <div ref={loadMoreRef} style={{ textAlign: 'center', padding: '12px 0 20px' }}>
                  <button
                    type="button"
                    onClick={() => setVisiblePostCount((prev) => prev + 10)}
                    style={{
                      padding: '8px 18px',
                      borderRadius: '20px',
                      border: '1px solid #E2D8FA',
                      background: '#F7F4FC',
                      color: '#5A2CE4',
                      fontWeight: 600,
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    Load More Posts
                  </button>
                </div>
              )}
              </>
            ) : searchQuery.trim() ? (
              <div
                className="ud-mob-no-posts-card"
                style={{
                  padding: '36px 16px',
                  textAlign: 'center',
                  background: '#FFFFFF',
                  borderRadius: '12px',
                  border: '1px dashed #D1D5DB',
                  margin: '12px 16px',
                }}
              >
                <div style={{ fontSize: '32px', marginBottom: '8px' }}>🔍</div>
                <h4 style={{ margin: '0 0 6px 0', color: '#1F2937', fontSize: '15px', fontWeight: 600 }}>
                  No posts found matching &ldquo;{searchQuery}&rdquo;
                </h4>
                <p style={{ margin: '0 0 12px 0', color: '#6B7280', fontSize: '12px' }}>
                  Try searching for another user name or keyword.
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{
                    padding: '6px 14px',
                    fontSize: '12px',
                    fontWeight: 600,
                    borderRadius: '8px',
                    border: '1px solid #D1D5DB',
                    background: '#F3F4F6',
                    color: '#374151',
                    cursor: 'pointer',
                  }}
                >
                  Clear Search
                </button>
              </div>
            ) : loadingPosts && posts.length === 0 ? (
              <div
                style={{
                  padding: '40px 16px',
                  textAlign: 'center',
                  background: '#FFFFFF',
                  borderRadius: '12px',
                  margin: '12px 16px',
                }}
              >
                <div className="np-spinner" style={{ margin: '0 auto 12px' }} />
                <p style={{ margin: 0, color: '#6B7280', fontSize: '13px' }}>Loading posts...</p>
              </div>
            ) : (
              <div
                className="ud-mob-no-posts-card"
                style={{
                  padding: '36px 16px',
                  textAlign: 'center',
                  background: '#FFFFFF',
                  borderRadius: '12px',
                  border: '1px dashed #D1D5DB',
                  margin: '12px 16px',
                }}
              >
                <div style={{ fontSize: '36px', marginBottom: '8px' }}>📝</div>
                <h4 style={{ margin: '0 0 6px 0', color: '#1F2937', fontSize: '15px', fontWeight: 600 }}>
                  No posts yet
                </h4>
                <p style={{ margin: 0, color: '#6B7280', fontSize: '12px' }}>
                  Share your first thought, photo or update above!
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Fixed Mobile Bottom Navigation Bar & Slide-up Menu Drawer */}
        <UserMobileBottomNav
          active="Home"
          onPlusClick={() => setIsCreatePostModalOpen(true)}
        />
      </div>
      )}

      {/* Shared Hidden File Inputs for Image & Video (Works on Both Desktop & Mobile) */}
      <input
        type="file"
        ref={photoInputRef}
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handlePhotoSelect}
      />
      <input
        type="file"
        ref={videoInputRef}
        accept="video/mp4,video/webm,video/quicktime,video/x-msvideo,video/x-matroska,video/3gpp,.mp4,.m4v,.mov,.webm,.mkv,.avi,.3gp,video/*"
        style={{ display: 'none' }}
        onChange={handleVideoSelect}
      />

      {/* ───────────────── CREATE POST POPUP MODAL ───────────────── */}
      {isCreatePostModalOpen && (
        <div
          className="ud-modal-backdrop"
          onClick={() => {
            setIsCreatePostModalOpen(false);
          }}
        >
          <div className="ud-create-post-modal" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="ud-cpm-header">
              <h3 className="ud-cpm-title">Create a Post</h3>
              <button
                type="button"
                className="ud-cpm-close-btn"
                onClick={() => setIsCreatePostModalOpen(false)}
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {/* Author Meta Row */}
            <div className="ud-cpm-author-row">
              <img src={profile.avatarUrl || userAvatarImg} alt={profile.name} className="ud-cpm-avatar" />
              <div className="ud-cpm-author-info">
                <span className="ud-cpm-author-name">{profile.name}</span>
                <div className="ud-cpm-badge-row">
                  <span className="ud-cpm-role-pill">{profile.role}</span>
                  <span className="ud-cpm-public-pill">🌐 Anyone</span>
                </div>
              </div>
            </div>

            {/* Input Body */}
            <div className="ud-cpm-body">
              <textarea
                className="ud-cpm-textarea"
                placeholder="What do you want to talk about? Share an update, business opportunity or insight..."
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
                autoFocus
              />

              {/* Photo Preview if attached */}
              {postImagePreview && (
                <div className="ud-cpm-preview-box">
                  <img src={postImagePreview} alt="Preview" className="ud-cpm-preview-img" />
                  <button
                    type="button"
                    className="ud-cpm-remove-preview"
                    onClick={() => {
                      setPostImageFile(null);
                      setPostImagePreview(null);
                    }}
                    title="Remove photo"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Video Preview if attached */}
              {postVideoPreview && (
                <div className="ud-cpm-preview-box" style={{ background: '#000' }}>
                  <video
                    src={postVideoPreview}
                    controls
                    playsInline
                    style={{ width: '100%', maxHeight: '200px', display: 'block', borderRadius: '8px' }}
                  />
                  <button
                    type="button"
                    className="ud-cpm-remove-preview"
                    onClick={() => {
                      setPostVideoFile(null);
                      setPostVideoPreview(null);
                    }}
                    title="Remove video"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Poll Creator Box in Modal */}
              {showPollCreator && (
                <div className="ud-cp-poll-box" style={{ marginTop: 10 }}>
                  <div className="ud-cp-poll-head">
                    <span className="ud-cp-poll-badge">📊 Create a Poll</span>
                    <button
                      type="button"
                      className="ud-cp-poll-close"
                      onClick={() => {
                        setShowPollCreator(false);
                        setPollQuestion('');
                        setPollOptions(['', '']);
                      }}
                      title="Cancel poll"
                    >
                      ✕
                    </button>
                  </div>
                  <input
                    type="text"
                    className="ud-cp-poll-q-input"
                    placeholder="Ask a question..."
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                  />
                  <div className="ud-cp-poll-opts">
                    {pollOptions.map((opt, oIdx) => (
                      <div key={oIdx} className="ud-cp-poll-opt-row">
                        <span className="ud-cp-poll-opt-num">{oIdx + 1}.</span>
                        <input
                          type="text"
                          className="ud-cp-poll-opt-input"
                          placeholder={`Option ${oIdx + 1}`}
                          value={opt}
                          onChange={(e) => {
                            const newOpts = [...pollOptions];
                            newOpts[oIdx] = e.target.value;
                            setPollOptions(newOpts);
                          }}
                        />
                        {pollOptions.length > 2 && (
                          <button
                            type="button"
                            className="ud-cp-poll-del-opt"
                            onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== oIdx))}
                            title="Remove option"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {pollOptions.length < 4 && (
                    <button
                      type="button"
                      className="ud-cp-poll-add-btn"
                      onClick={() => setPollOptions([...pollOptions, ''])}
                    >
                      + Add Option
                    </button>
                  )}
                </div>
              )}

              {/* Toolbar */}
              <div className="ud-cpm-tools-row">
                <span className="ud-cpm-tools-label">Add to your post:</span>
                <div className="ud-cpm-tools-btns">
                  <button
                    type="button"
                    className="ud-cpm-tool-btn"
                    onClick={() => photoInputRef.current?.click()}
                  >
                    <FiImage size={15} /> Photo
                  </button>
                  <button
                    type="button"
                    className="ud-cpm-tool-btn"
                    onClick={() => videoInputRef.current?.click()}
                  >
                    <FiVideo size={15} /> Video
                  </button>
                  <button
                    type="button"
                    className="ud-cpm-tool-btn"
                    onClick={() => setShowPollCreator(!showPollCreator)}
                  >
                    <FiBarChart2 size={15} /> Poll
                  </button>
                </div>
              </div>
            </div>

            {postUploadError && (
              <div
                role="alert"
                style={{
                  margin: '0 20px 10px',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#B91C1C',
                  fontSize: '12.5px',
                  fontWeight: 600,
                }}
              >
                {postUploadError}
              </div>
            )}

            {/* Footer Actions */}
            <div className="ud-cpm-footer">
              <button
                type="button"
                className="ud-cpm-cancel-btn"
                onClick={() => setIsCreatePostModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ud-cpm-submit-btn"
                onClick={handleCreatePost}
                disabled={submittingPost || (!postText.trim() && !postImageFile && !postVideoFile && !showPollCreator)}
              >
                {submittingPost ? 'Publishing...' : 'Post'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────── FULL POST PREVIEW LIGHTBOX MODAL ───────────────── */}
      {isPostPreviewModalOpen && (
        <div className="ud-modal-backdrop" onClick={() => setIsPostPreviewModalOpen(false)}>
          <div className="ud-post-preview-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ud-cpm-header">
              <h3 className="ud-cpm-title">Post Preview</h3>
              <button
                type="button"
                className="ud-cpm-close-btn"
                onClick={() => setIsPostPreviewModalOpen(false)}
                aria-label="Close preview"
              >
                <FiX size={16} />
              </button>
            </div>

            <div className="ud-pp-body">
              <div className="ud-pp-author">
                <img src={profile.avatarUrl || userAvatarImg} alt={profile.name} className="ud-pp-avatar" />
                <div>
                  <div className="ud-pp-name">{profile.name || 'Fortaa Member'}</div>
                  <div className="ud-pp-meta">{profile.role || 'Leader'} · Preview before posting</div>
                </div>
              </div>

              {postText.trim() && <p className="ud-pp-caption">{postText}</p>}

              {postImagePreview && (
                <div className="ud-pp-media-wrap">
                  <img src={postImagePreview} alt="Full post preview" className="ud-pp-img" />
                </div>
              )}

              {postVideoPreview && (
                <div className="ud-pp-media-wrap">
                  <video src={postVideoPreview} controls playsInline className="ud-pp-video" />
                </div>
              )}
            </div>

            <div className="ud-cpm-footer">
              <button
                type="button"
                className="ud-cpm-cancel-btn"
                onClick={() => setIsPostPreviewModalOpen(false)}
              >
                Back to Edit
              </button>
              <button
                type="button"
                className="ud-cpm-submit-btn"
                onClick={handleCreatePost}
                disabled={submittingPost || !hasComposerContent}
              >
                {submittingPost ? 'Publishing...' : 'Publish Post'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Post Modal */}
      <ShareModal
        isOpen={Boolean(shareModalPost)}
        post={shareModalPost}
        currentUser={profile}
        onClose={() => setShareModalPost(null)}
        onShareSuccess={(newSharesCount) => {
          if (shareModalPost) {
            setPosts((prev) =>
              prev.map((p) =>
                p.id === shareModalPost.id ? { ...p, shares_count: newSharesCount } : p
              )
            );
          }
        }}
      />

      {/* ── Post Action Menu (Three dots options: Report, Follow/Unfollow, Copy link, Share, etc.) ── */}
      <PostActionMenu
        isOpen={Boolean(activeMenuPost)}
        onClose={() => setActiveMenuPost(null)}
        post={activeMenuPost}
        currentUserId={profile.id}
        isFollowed={
          activeMenuPost?.user_id
            ? followingIds.map(Number).includes(Number(activeMenuPost.user_id))
            : false
        }
        isPending={
          activeMenuPost?.user_id
            ? pendingIds.map(Number).includes(Number(activeMenuPost.user_id))
            : false
        }
        onToggleFollow={(targetId, authorName) => handleToggleFollow(targetId, authorName)}
        onAboutAccount={(p) => setAboutAccountPost(p)}
        onGoToPost={(p) => setInstagramModalPost(p)}
        onShare={(p) => setShareModalPost(p)}
        onDeletePost={async (postId) => {
          setPosts((prev) => prev.filter((p) => p.id !== postId));
          toast.success('Post deleted successfully');
          try {
            await deletePostApi(postId, profile.id);
          } catch (e) {
            console.error('Delete post error:', e);
          }
        }}
      />

      {/* ── About This Account Modal ── */}
      <AboutAccountModal
        isOpen={Boolean(aboutAccountPost)}
        onClose={() => setAboutAccountPost(null)}
        post={aboutAccountPost}
        isOnline={Boolean(aboutAccountPost && onlineUserIds.includes(String(aboutAccountPost.user_id)))}
        onViewProfile={handleAuthorClick}
      />

      {/* ── Instagram-Style Post Detail Modal ── */}
      <InstagramPostModal
        isOpen={Boolean(instagramModalPost)}
        onClose={() => setInstagramModalPost(null)}
        post={instagramModalPost}
        currentUser={profile}
        onLike={handleLike}
        onShare={(p) => setShareModalPost(p)}
        onAuthorClick={handleAuthorClick}
        onMenuClick={(p) => setActiveMenuPost(p)}
        followingIds={followingIds}
        onToggleFollow={handleToggleFollow}
      />

      {/* ── Instagram-Style Post Likers Modal ── */}
      <PostLikersModal
        isOpen={Boolean(likesModalPostId)}
        onClose={() => setLikesModalPostId(null)}
        postId={likesModalPostId}
        currentUserId={profile.id}
        followingIds={followingIds}
        onToggleFollow={handleToggleFollow}
        onUserClick={(userId) => navigate(`/leader/${userId}`)}
      />

      {/* ── Invite Team Modal ── */}
      <InviteTeamModal
        isOpen={isInviteTeamModalOpen}
        onClose={() => setIsInviteTeamModalOpen(false)}
        currentUser={profile}
      />

      {/* ── Join Group Modal ── */}
      <JoinGroupModal
        isOpen={isJoinGroupModalOpen}
        onClose={() => setIsJoinGroupModalOpen(false)}
        currentUser={profile}
        onGroupJoined={() => {
          // Refresh groups list in background
          fetchGroups().then((data) => {
            if (data?.length) setGroupsList(data);
          });
        }}
      />
    </div>
    </>
  );
}
