import React, { useState, useEffect, useCallback, useRef } from 'react';
import { FiChevronLeft, FiChevronRight, FiPlus } from 'react-icons/fi';
import { fetchStories } from '../../services/story.service';
import { getSocket } from '../../services/socket.service';
import CreateStoryModal from './CreateStoryModal';
import StoryViewerModal from './StoryViewerModal';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import './StoriesBar.css';

export default function StoriesBar({
  currentUser = {},
  variant = 'mobile', // 'mobile' | 'desktop'
}) {
  const currentUserId = Number(currentUser?.id || 0);

  const [storyGroups, setStoryGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [activeGroupIndex, setActiveGroupIndex] = useState(0);

  const scrollerRef = useRef(null);

  const updateScrollArrows = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  // Load active stories from backend
  const loadActiveStories = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const groups = await fetchStories(currentUserId);
      setStoryGroups(Array.isArray(groups) ? groups : []);
    } catch (err) {
      console.error('Failed to load stories:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    let active = true;
    fetchStories(currentUserId)
      .then((groups) => {
        if (active) setStoryGroups(Array.isArray(groups) ? groups : []);
      })
      .catch((err) => {
        console.error('Failed to load stories:', err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    // Listen for real-time story, follow, and privacy updates via socket & window event
    const s = getSocket();
    const handleStoriesRefresh = () => {
      loadActiveStories(true);
    };

    if (s) {
      s.on('new_story', handleStoriesRefresh);
      s.on('follow_accepted', handleStoriesRefresh);
      s.on('follow_updated', handleStoriesRefresh);
      s.on('feed_privacy_updated', handleStoriesRefresh);
    }
    window.addEventListener('fortaa_stories_refresh', handleStoriesRefresh);

    return () => {
      active = false;
      if (s) {
        s.off('new_story', handleStoriesRefresh);
        s.off('follow_accepted', handleStoriesRefresh);
        s.off('follow_updated', handleStoriesRefresh);
        s.off('feed_privacy_updated', handleStoriesRefresh);
      }
      window.removeEventListener('fortaa_stories_refresh', handleStoriesRefresh);
    };
  }, [currentUserId, loadActiveStories]);

  useEffect(() => {
    const raf = requestAnimationFrame(updateScrollArrows);
    window.addEventListener('resize', updateScrollArrows);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateScrollArrows);
    };
  }, [storyGroups, loading, updateScrollArrows]);

  const scrollTrayBy = (direction) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(220, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  // Check if current user has active stories
  const myGroupIndex = storyGroups.findIndex((g) => Number(g.userId) === Number(currentUserId));
  const myStoryGroup = myGroupIndex !== -1 ? storyGroups[myGroupIndex] : null;
  const myStories = myStoryGroup?.stories || [];
  const myHasUnviewed = myStories.some((s) => !s.is_viewed);

  // When a story is created
  const handleStoryCreated = () => {
    loadActiveStories(true);
  };

  // When a story is deleted
  const handleStoryDeleted = (storyId, authorId) => {
    setStoryGroups((prev) =>
      prev
        .map((g) => {
          if (Number(g.userId) === Number(authorId)) {
            const remaining = g.stories.filter((s) => s.id !== storyId);
            return remaining.length > 0 ? { ...g, stories: remaining } : null;
          }
          return g;
        })
        .filter(Boolean)
    );
  };

  // Open viewer at specific user group
  const handleOpenGroup = (index) => {
    setActiveGroupIndex(index);
    setViewerOpen(true);
  };

  // Optimistically mark story as viewed in place (no re-sort while viewer is open)
  const handleStoryViewed = useCallback((storyId) => {
    if (!storyId) return;
    setStoryGroups((prev) =>
      prev.map((g) => {
        if (!g.stories?.some((s) => Number(s.id) === Number(storyId))) return g;
        const updatedStories = g.stories.map((s) =>
          Number(s.id) === Number(storyId) ? { ...s, is_viewed: true } : s
        );
        const unviewedCount = updatedStories.filter((s) => !s.is_viewed).length;
        return {
          ...g,
          stories: updatedStories,
          hasUnviewed: unviewedCount > 0,
          unviewedCount,
        };
      })
    );
  }, []);

  const handleCloseViewer = useCallback(() => {
    setViewerOpen(false);
    // Re-sort so unviewed groups stay ahead of fully viewed groups
    setStoryGroups((prev) => {
      const next = [...prev];
      next.sort((a, b) => {
        if (Number(a.userId) === Number(currentUserId)) return -1;
        if (Number(b.userId) === Number(currentUserId)) return 1;
        if (a.hasUnviewed && !b.hasUnviewed) return -1;
        if (!a.hasUnviewed && b.hasUnviewed) return 1;
        return new Date(b.latestCreatedAt) - new Date(a.latestCreatedAt);
      });
      return next;
    });
  }, [currentUserId]);

  // Update poll state in local groups when voted
  const handlePollVoted = (storyId, newPollData, votedOptionId) => {
    setStoryGroups((prev) =>
      prev.map((g) => ({
        ...g,
        stories: g.stories.map((s) =>
          s.id === storyId
            ? { ...s, poll_data: newPollData, user_poll_vote: votedOptionId }
            : s
        ),
      }))
    );
  };

  return (
    <>
      <div className={`sb-shell sb-shell-${variant}`}>
        {variant === 'desktop' && canScrollLeft && (
          <button
            type="button"
            className="sb-nav-arrow sb-nav-arrow-left"
            onClick={() => scrollTrayBy(-1)}
            aria-label="Scroll stories left"
          >
            <FiChevronLeft size={16} />
          </button>
        )}

        <div
          ref={scrollerRef}
          className={`sb-container sb-${variant}`}
          onScroll={updateScrollArrows}
        >
          {/* Circle 1: Your Story / Add Story */}
          <div
            className={`sb-item sb-item-my ${myStories.length > 0 ? 'has-active' : ''}`}
            onClick={() => {
              if (myStories.length > 0) {
                handleOpenGroup(myGroupIndex);
              } else {
                setIsCreateOpen(true);
              }
            }}
            title={myStories.length > 0 ? 'View your story or click + to add' : 'Add your story'}
          >
            <div className="sb-avatar-wrap">
              <div
                className={`sb-ring-wrap ${
                  myStories.length > 0
                    ? myHasUnviewed
                      ? 'ring-rainbow'
                      : 'ring-viewed'
                    : 'ring-empty'
                }`}
              >
                <div className="sb-avatar-inner">
                  <img
                    src={currentUser?.avatarUrl || userAvatarImg}
                    alt="Your story"
                    decoding="async"
                    className="sb-avatar-img"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = userAvatarImg;
                    }}
                  />
                </div>
              </div>
              <button
                type="button"
                className="sb-add-badge"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsCreateOpen(true);
                }}
                aria-label="Add to story"
                title="Add to story"
              >
                <FiPlus size={12} strokeWidth={3} />
              </button>
            </div>
            <span className="sb-item-name">Your story</span>
          </div>

          {/* Loading placeholders before initial fetch settles */}
          {loading && storyGroups.length === 0 && (
            <>
              {[1, 2, 3, 4].map((n) => (
                <div key={`skel-${n}`} className="sb-item sb-item-skeleton" aria-hidden="true">
                  <div className="sb-skel-circle" />
                  <div className="sb-skel-label" />
                </div>
              ))}
            </>
          )}

          {/* Other Leaders / Connections Stories */}
          {storyGroups.map((group, gIdx) => {
            if (Number(group.userId) === Number(currentUserId)) return null;

            const unviewedCount = (group.stories || []).filter((s) => !s.is_viewed).length;
            const isUnviewed = unviewedCount > 0;
            const displayName = group.userUsername || group.userName || 'Leader';

            return (
              <div
                key={group.userId || gIdx}
                className={`sb-item ${isUnviewed ? 'is-unviewed' : 'is-viewed'}`}
                onClick={() => handleOpenGroup(gIdx)}
                title={`View ${group.userName}'s story`}
              >
                <div className="sb-avatar-wrap">
                  <div className={`sb-ring-wrap ${isUnviewed ? 'ring-rainbow' : 'ring-viewed'}`}>
                    <div className="sb-avatar-inner">
                      <img
                        src={group.userAvatar || userAvatarImg}
                        alt={group.userName}
                        loading={gIdx > 5 ? 'lazy' : 'eager'}
                        decoding="async"
                        className="sb-avatar-img"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = userAvatarImg;
                        }}
                      />
                    </div>
                  </div>
                </div>
                <span className="sb-item-name">{displayName}</span>
              </div>
            );
          })}
        </div>

        {variant === 'desktop' && canScrollRight && (
          <button
            type="button"
            className="sb-nav-arrow sb-nav-arrow-right"
            onClick={() => scrollTrayBy(1)}
            aria-label="Scroll stories right"
          >
            <FiChevronRight size={16} />
          </button>
        )}
      </div>

      {/* Story Creator Modal */}
      <CreateStoryModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        currentUser={currentUser}
        onStoryCreated={handleStoryCreated}
      />

      {/* Story Viewer Modal */}
      <StoryViewerModal
        isOpen={viewerOpen}
        onClose={handleCloseViewer}
        storyGroups={storyGroups}
        initialGroupIndex={activeGroupIndex}
        currentUserId={currentUserId}
        onStoryViewed={handleStoryViewed}
        onStoryDeleted={handleStoryDeleted}
        onPollVoted={handlePollVoted}
      />
    </>
  );
}
