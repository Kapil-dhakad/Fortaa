import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { sharePostApi, fetchLeaders } from '../../services/dashboard.service';
import { fetchConversations, sendChatMessageHttp } from '../../services/message.service';
import {
  FaWhatsapp,
  FaFacebookF,
  FaTwitter,
  FaLinkedinIn,
  FaLink,
  FaCheck,
  FaTimes,
  FaRetweet,
  FaSearch,
  FaDownload,
  FaShareAlt,
} from 'react-icons/fa';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import './ShareModal.css';

export default function ShareModal({
  isOpen,
  onClose,
  post,
  shareEntity = null,
  currentUser,
  onShareSuccess,
  onDownloadReel,
}) {
  if (!isOpen || (!post && !shareEntity)) return null;
  const resetKey = post?.id
    ? `post_${post.id}`
    : `${shareEntity?.kind || 'entity'}_${shareEntity?.entityId || ''}`;
  return (
    <ShareModalBody
      key={resetKey}
      onClose={onClose}
      post={post}
      shareEntity={shareEntity}
      currentUser={currentUser}
      onShareSuccess={onShareSuccess}
      onDownloadReel={onDownloadReel}
    />
  );
}

function ShareModalBody({
  onClose,
  post,
  shareEntity,
  currentUser,
  onShareSuccess,
  onDownloadReel,
}) {
  const [copied, setCopied] = useState(false);
  const [quote, setQuote] = useState('');
  const [sharing, setSharing] = useState(false);

  // Send to Fortaa Users state
  const [usersList, setUsersList] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sendNote, setSendNote] = useState('');
  const [sentMap, setSentMap] = useState({});
  const [sendingUserId, setSendingUserId] = useState(null);

  const currentUserId = currentUser?.id || currentUser?._id || 0;

  useEffect(() => {
    let active = true;

    Promise.all([
      currentUserId ? fetchConversations(currentUserId).catch(() => []) : Promise.resolve([]),
      fetchLeaders(currentUserId || undefined).catch(() => []),
    ])
      .then(([convs, leaders]) => {
        if (!active) return;
        const seen = new Set();
        const merged = [];
        const selfId = Number(currentUserId || 0);
        const addCandidate = (u) => {
          const uid = Number(u?.user_id || u?.id || 0);
          if (!uid || uid === selfId || seen.has(uid)) return;
          seen.add(uid);
          merged.push({
            id: uid,
            name: u.name || 'Fortaa Leader',
            designation: u.designation || u.company_brand || u.role || 'Leader',
            avatar_url: u.avatar_url || null,
          });
        };
        (Array.isArray(convs) ? convs : []).forEach(addCandidate);
        (Array.isArray(convs?.suggestions) ? convs.suggestions : []).forEach(addCandidate);
        (Array.isArray(leaders) ? leaders : []).forEach(addCandidate);
        setUsersList(merged);
      })
      .finally(() => {
        if (active) setUsersLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentUserId]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return usersList;
    return usersList.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(q) ||
        (u.designation || '').toLowerCase().includes(q)
    );
  }, [usersList, searchQuery]);

  const isEntityShare = Boolean(shareEntity && !post);
  const isVideoReel = Boolean(post?.video_url);
  const postPath = isEntityShare
    ? shareEntity.path || '/'
    : isVideoReel
    ? `/reels?post=${post.id}`
    : `/all-posts?post=${post.id}`;
  const postUrl = isEntityShare
    ? shareEntity.url || `${window.location.origin}${postPath}`
    : `${window.location.origin}${postPath}`;
  const shareText = isEntityShare
    ? shareEntity.shareText || shareEntity.title || 'Check this out on FORTAA!'
    : `Check out this ${isVideoReel ? 'reel' : 'post'} by ${post.author_name || 'Fortaa Leader'} on FORTAA${post.content ? `: "${post.content.substring(0, 100)}"` : ''}`;
  const sheetTitle = isEntityShare
    ? shareEntity.sheetTitle || 'Share'
    : isVideoReel
    ? 'Share Reel'
    : 'Share Post';

  // 1. Track & invoke API (posts/reels only)
  const handleTrackShare = async (target, repostToFeed = false) => {
    if (!post?.id) return;
    try {
      const res = await sharePostApi(post.id, {
        userId: currentUserId || undefined,
        quote: quote.trim(),
        repostToFeed,
      });
      if (res && res.success && onShareSuccess) {
        onShareSuccess(res.shares_count || (Number(post.shares_count) || 0) + 1);
      }
    } catch (err) {
      console.error('Error tracking share:', err);
    }
  };

  // 2. Send directly to a Fortaa user via Chat
  const handleSendToUser = async (targetUser) => {
    if (!currentUserId) {
      toast.error('Please log in to share with Fortaa users');
      return;
    }
    const targetId = Number(targetUser?.id || 0);
    if (!targetId || sentMap[targetId] || sendingUserId === targetId) return;
    setSendingUserId(targetId);
    try {
      const authorName = isEntityShare
        ? shareEntity.authorName || shareEntity.title || 'Fortaa Leader'
        : post.author_name || 'Fortaa Leader';
      const msgText = sendNote.trim();
      const attachment = isEntityShare
        ? {
            type: 'post_share',
            shareKind: shareEntity.kind || 'profile',
            name: shareEntity.badgeName || 'Shared Item',
            postId: shareEntity.entityId || null,
            entityId: shareEntity.entityId || null,
            mediaUrl: shareEntity.mediaUrl || null,
            mediaType: shareEntity.mediaType || 'image',
            authorName,
            authorAvatar: shareEntity.authorAvatar || null,
            caption: shareEntity.caption || '',
            url: postPath,
          }
        : {
            type: 'post_share',
            shareKind: isVideoReel ? 'reel' : 'post',
            name: isVideoReel ? 'Shared Reel' : 'Shared Post',
            postId: post.id,
            mediaUrl: post.video_url || post.image_url || null,
            mediaType: isVideoReel ? 'video' : post.image_url ? 'image' : 'text',
            authorName,
            authorAvatar: post.author_avatar || null,
            caption: post.content || '',
            url: postPath,
          };
      const sent = await sendChatMessageHttp({
        senderId: currentUserId,
        receiverId: targetId,
        text: msgText,
        attachment,
      });
      if (!sent) throw new Error('Send failed');
      setSentMap((prev) => ({ ...prev, [targetId]: true }));
      toast.success(`Sent to ${targetUser.name}!`);
      handleTrackShare('fortaa_user');
    } catch {
      toast.error('Failed to send to user');
    } finally {
      setSendingUserId(null);
    }
  };

  // 3. Copy Link
  const handleCopyLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(postUrl);
      setCopied(true);
      toast.success('Link copied to clipboard!');
      setTimeout(() => setCopied(false), 2500);
      handleTrackShare('copy_link');
    } else {
      toast.success('Link copied!');
    }
  };

  // 4. External Social Shares
  const handleSocialShare = (platform) => {
    let url = '';
    if (platform === 'whatsapp') {
      url = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText + '\n' + postUrl)}`;
    } else if (platform === 'facebook') {
      url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(postUrl)}`;
    } else if (platform === 'twitter') {
      url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(postUrl)}`;
    } else if (platform === 'linkedin') {
      url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(postUrl)}`;
    }

    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer,width=600,height=500');
      handleTrackShare(platform);
      toast.success(`Sharing to ${platform.charAt(0).toUpperCase() + platform.slice(1)}`);
      onClose();
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: isEntityShare
            ? shareEntity.title || 'Share on Fortaa'
            : `${post.author_name || 'Fortaa Leader'} ${isVideoReel ? 'Reel' : 'Post'}`,
          text: shareText,
          url: postUrl,
        });
        handleTrackShare('native_share');
        onClose();
      } catch {}
    } else {
      handleCopyLink();
    }
  };

  // 5. Repost to feed
  const handleRepostToFeed = async () => {
    setSharing(true);
    try {
      await handleTrackShare('feed', true);
      toast.success('Shared to your network feed!');
      onClose();
    } catch (err) {
      console.error('Repost error:', err);
      toast.error('Failed to repost');
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="sm-overlay" onClick={onClose}>
      <div className="sm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="sm-sheet-handle" />

        {/* Header */}
        <div className="sm-header">
          <h3 className="sm-title">{sheetTitle}</h3>
          <button type="button" className="sm-close-btn" onClick={onClose} title="Close">
            <FaTimes size={15} />
          </button>
        </div>

        {/* Top: Search Fortaa Users */}
        <div className="sm-search-wrap">
          <FaSearch size={13} color="#94A3B8" />
          <input
            type="text"
            className="sm-search-input"
            placeholder="Search Fortaa users..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <input
          type="text"
          className="sm-note-input"
          placeholder="Write a message (optional)..."
          value={sendNote}
          onChange={(e) => setSendNote(e.target.value)}
        />

        {/* Fortaa Users List */}
        <div className="sm-users-list">
          {usersLoading ? (
            <div className="sm-users-empty">Loading Fortaa users...</div>
          ) : filteredUsers.length === 0 ? (
            <div className="sm-users-empty">No matching Fortaa users found</div>
          ) : (
            filteredUsers.map((u) => {
              const isSent = Boolean(sentMap[u.id]);
              const isSending = sendingUserId === u.id;
              return (
                <div key={u.id} className="sm-user-row">
                  <img
                    src={u.avatar_url || userAvatarImg}
                    alt={u.name}
                    className="sm-user-avatar"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = userAvatarImg;
                    }}
                  />
                  <div className="sm-user-meta">
                    <span className="sm-user-name">{u.name}</span>
                    <span className="sm-user-role">{u.designation}</span>
                  </div>
                  <button
                    type="button"
                    className={`sm-send-btn ${isSent ? 'sent' : ''}`}
                    disabled={isSent || isSending}
                    onClick={() => handleSendToUser(u)}
                  >
                    {isSending ? 'Sending...' : isSent ? 'Sent ✓' : 'Send'}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Instagram-style External Share Strip */}
        <div className="sm-section-label">Share via</div>
        <div className="sm-social-strip">
          <button
            type="button"
            className="sm-social-btn whatsapp"
            onClick={() => handleSocialShare('whatsapp')}
            title="Share on WhatsApp"
          >
            <div className="sm-social-icon-box">
              <FaWhatsapp size={19} />
            </div>
            <span>WhatsApp</span>
          </button>

          <button
            type="button"
            className={`sm-social-btn copylink ${copied ? 'copied' : ''}`}
            onClick={handleCopyLink}
            title="Copy Link"
          >
            <div className="sm-social-icon-box">
              {copied ? <FaCheck size={15} /> : <FaLink size={16} />}
            </div>
            <span>{copied ? 'Copied' : 'Copy link'}</span>
          </button>

          {isVideoReel && onDownloadReel && (
            <button
              type="button"
              className="sm-social-btn download"
              onClick={() => {
                onClose();
                onDownloadReel(post);
              }}
              title="Download Reel"
            >
              <div className="sm-social-icon-box">
                <FaDownload size={15} />
              </div>
              <span>Download</span>
            </button>
          )}

          <button
            type="button"
            className="sm-social-btn facebook"
            onClick={() => handleSocialShare('facebook')}
            title="Share on Facebook"
          >
            <div className="sm-social-icon-box">
              <FaFacebookF size={16} />
            </div>
            <span>Facebook</span>
          </button>

          <button
            type="button"
            className="sm-social-btn twitter"
            onClick={() => handleSocialShare('twitter')}
            title="Share on X (Twitter)"
          >
            <div className="sm-social-icon-box">
              <FaTwitter size={16} />
            </div>
            <span>X</span>
          </button>

          <button
            type="button"
            className="sm-social-btn linkedin"
            onClick={() => handleSocialShare('linkedin')}
            title="Share on LinkedIn"
          >
            <div className="sm-social-icon-box">
              <FaLinkedinIn size={16} />
            </div>
            <span>LinkedIn</span>
          </button>

          {typeof navigator !== 'undefined' && navigator.share && (
            <button
              type="button"
              className="sm-social-btn more"
              onClick={handleNativeShare}
              title="More Apps"
            >
              <div className="sm-social-icon-box">
                <FaShareAlt size={15} />
              </div>
              <span>More</span>
            </button>
          )}
        </div>

        {/* Repost to Feed section */}
        {!isVideoReel && !isEntityShare && (
          <div className="sm-repost-box">
            <div className="sm-repost-title-row">
              <FaRetweet size={14} color="#6B11D7" />
              <span className="sm-repost-title">Repost with your thoughts</span>
            </div>
            <input
              type="text"
              className="sm-repost-input"
              placeholder="Add your thoughts or quote (optional)..."
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
            />
            <button
              type="button"
              className="sm-repost-btn"
              onClick={handleRepostToFeed}
              disabled={sharing}
            >
              {sharing ? 'Sharing...' : 'Repost to My Network'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
