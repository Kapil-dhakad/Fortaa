import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  FiX,
  FiCopy,
  FiCheck,
  FiShare2,
  FiUsers,
  FiSend,
  FiMail,
  FiShield,
  FiAward,
  FiTrendingUp,
} from 'react-icons/fi';
import {
  FaWhatsapp,
  FaTelegramPlane,
  FaLinkedinIn,
  FaFacebookF,
} from 'react-icons/fa';
import { sendPlatformInvite } from '../../services/user.service';
import './InviteTeamModal.css';

async function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textArea = document.createElement('textarea');
  textArea.value = text;
  textArea.style.position = 'fixed';
  textArea.style.opacity = '0';
  document.body.appendChild(textArea);
  textArea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textArea);
  if (!ok) {
    throw new Error('Copy failed');
  }
}

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('fortaa_user') || '{}');
  } catch {
    return {};
  }
}

export default function InviteTeamModal({ isOpen, onClose, currentUser = {} }) {
  const [copied, setCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [sendingInvite, setSendingInvite] = useState(false);
  const [inviteStatus, setInviteStatus] = useState(null);

  const handleClose = React.useCallback(() => {
    setInviteStatus(null);
    onClose?.();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  const fallbackUser = readStoredUser();
  const effectiveUser =
    currentUser && (currentUser.memberId || currentUser.member_id || currentUser.id)
      ? { ...fallbackUser, ...currentUser }
      : fallbackUser;

  // Determine user numeric referral code and link
  const rawRefCode =
    effectiveUser.memberId ||
    effectiveUser.member_id ||
    effectiveUser.referral_code ||
    '';
  const cleanedNumeric = String(rawRefCode).replace(/^(NS|FT-)/i, '').trim();
  const referralCode =
    cleanedNumeric ||
    (effectiveUser.id ? String(100000 + Number(effectiveUser.id)) : '');

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://fortaa.com';
  const referralLink = referralCode
    ? `${origin}/signup?ref=${encodeURIComponent(referralCode)}`
    : `${origin}/signup`;

  const shareText = `🚀 Join my business team on Fortaa - India's Social & Direct Selling Platform! Connect with leaders, grow your network, and register here: ${referralLink}`;

  const handleCopyLink = async () => {
    try {
      await copyTextToClipboard(referralLink);
      setCopied(true);
      toast.success('Invite link copied to clipboard!');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error('Could not copy link');
    }
  };

  const handleCopyCode = async () => {
    if (!referralCode) return;
    try {
      await copyTextToClipboard(referralCode);
      setCodeCopied(true);
      toast.success('Referral code copied!');
      setTimeout(() => setCodeCopied(false), 2500);
    } catch {
      toast.error('Could not copy code');
    }
  };

  const handleSendEmailInvite = async (e) => {
    e.preventDefault();
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const msg = 'Please enter a valid email address.';
      setInviteStatus({ type: 'error', text: msg });
      toast.error(msg);
      return;
    }

    setSendingInvite(true);
    setInviteStatus(null);
    try {
      const result = await sendPlatformInvite({ email: cleanEmail });
      setInviteEmail('');
      setInviteStatus({ type: 'success', text: result.message });
      toast.success(result.message);
    } catch (err) {
      const msg = err.message || 'Could not send invitation.';
      setInviteStatus({ type: 'error', text: msg });
      toast.error(msg);
    } finally {
      setSendingInvite(false);
    }
  };

  const handleWhatsAppShare = () => {
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleTelegramShare = () => {
    const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent('Join my Fortaa team!')}`;
    window.open(tgUrl, '_blank', 'noopener,noreferrer');
  };

  const handleLinkedInShare = () => {
    const liUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(referralLink)}`;
    window.open(liUrl, '_blank', 'noopener,noreferrer');
  };

  const handleFacebookShare = () => {
    const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(referralLink)}`;
    window.open(fbUrl, '_blank', 'noopener,noreferrer');
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join Fortaa Team',
          text: shareText,
          url: referralLink,
        });
      } catch (err) {
        if (err.name !== 'AbortError') {
          handleCopyLink();
        }
      }
    } else {
      handleCopyLink();
    }
  };

  return (
    <div className="itm-overlay" onClick={handleClose}>
      <div className="itm-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="itm-header">
          <div className="itm-header-left">
            <div className="itm-icon-badge">
              <FiUsers />
            </div>
            <div>
              <h2 className="itm-title">Invite Your Team</h2>
              <p className="itm-subtitle">
                Expand your direct selling network & earn team override bonuses
              </p>
            </div>
          </div>
          <button type="button" className="itm-close-btn" onClick={handleClose} aria-label="Close">
            <FiX />
          </button>
        </div>

        {/* Content Body */}
        <div className="itm-body">
          {/* Invite Directly by Email */}
          <form className="itm-section" onSubmit={handleSendEmailInvite}>
            <label className="itm-label" htmlFor="itm-invite-email">INVITE DIRECTLY VIA EMAIL</label>
            <div className="itm-input-group">
              <FiMail className="itm-input-icon" />
              <input
                id="itm-invite-email"
                type="email"
                value={inviteEmail}
                onChange={(e) => {
                  setInviteEmail(e.target.value);
                  if (inviteStatus) setInviteStatus(null);
                }}
                placeholder="Enter colleague or friend's email..."
                className="itm-input itm-email-input"
                disabled={sendingInvite}
              />
              <button
                type="submit"
                className="itm-copy-btn itm-send-btn"
                disabled={sendingInvite || !inviteEmail.trim()}
              >
                <FiSend />
                {sendingInvite ? 'Sending...' : 'Send Invite'}
              </button>
            </div>
            {inviteStatus && (
              <div className={`itm-status-msg ${inviteStatus.type}`}>
                {inviteStatus.text}
              </div>
            )}
          </form>

          {/* Referral Link Box */}
          <div className="itm-section">
            <label className="itm-label">YOUR PERSONAL INVITATION LINK</label>
            <div className="itm-input-group">
              <input
                type="text"
                readOnly
                value={referralLink}
                className="itm-input"
                onClick={(e) => e.target.select()}
              />
              <button
                type="button"
                className={`itm-copy-btn ${copied ? 'copied' : ''}`}
                onClick={handleCopyLink}
              >
                {copied ? (
                  <>
                    <FiCheck /> Copied!
                  </>
                ) : (
                  <>
                    <FiCopy /> Copy Link
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Referral Code Badge */}
          {referralCode && (
            <div className="itm-code-card">
              <div className="itm-code-info">
                <span className="itm-code-label">Referral Code</span>
                <span className="itm-code-val">{referralCode}</span>
              </div>
              <button
                type="button"
                className="itm-code-copy-btn"
                onClick={handleCopyCode}
              >
                {codeCopied ? <FiCheck color="#10B981" /> : <FiCopy />}
                <span>{codeCopied ? 'Copied' : 'Copy Code'}</span>
              </button>
            </div>
          )}

          {/* Share Via Channels */}
          <div className="itm-section">
            <label className="itm-label">FAST SHARE TO CHANNELS</label>
            <div className="itm-share-grid">
              <button
                type="button"
                className="itm-share-card itm-whatsapp"
                onClick={handleWhatsAppShare}
              >
                <div className="itm-share-icon wa-icon">
                  <FaWhatsapp />
                </div>
                <div className="itm-share-text">
                  <span className="itm-share-name">WhatsApp</span>
                  <span className="itm-share-hint">Direct Message / Status</span>
                </div>
              </button>

              <button
                type="button"
                className="itm-share-card itm-telegram"
                onClick={handleTelegramShare}
              >
                <div className="itm-share-icon tg-icon">
                  <FaTelegramPlane />
                </div>
                <div className="itm-share-text">
                  <span className="itm-share-name">Telegram</span>
                  <span className="itm-share-hint">Broadcast & Groups</span>
                </div>
              </button>

              <button
                type="button"
                className="itm-share-card itm-linkedin"
                onClick={handleLinkedInShare}
              >
                <div className="itm-share-icon in-icon">
                  <FaLinkedinIn />
                </div>
                <div className="itm-share-text">
                  <span className="itm-share-name">LinkedIn</span>
                  <span className="itm-share-hint">Professional Feed</span>
                </div>
              </button>

              <button
                type="button"
                className="itm-share-card itm-facebook"
                onClick={handleFacebookShare}
              >
                <div className="itm-share-icon fb-icon">
                  <FaFacebookF />
                </div>
                <div className="itm-share-text">
                  <span className="itm-share-name">Facebook</span>
                  <span className="itm-share-hint">Post & Stories</span>
                </div>
              </button>
            </div>
          </div>

          {/* Highlights / Benefits */}
          <div className="itm-perks-row">
            <div className="itm-perk-item">
              <div className="itm-perk-icon"><FiTrendingUp /></div>
              <div>
                <strong>Instant Placement</strong>
                <span>Auto-linked to your sponsor downline</span>
              </div>
            </div>
            <div className="itm-perk-item">
              <div className="itm-perk-icon"><FiAward /></div>
              <div>
                <strong>Leader Rank Points</strong>
                <span>Earn team commission PV on registrations</span>
              </div>
            </div>
            <div className="itm-perk-item">
              <div className="itm-perk-icon"><FiShield /></div>
              <div>
                <strong>Verified Network</strong>
                <span>Direct 1-on-1 team chat and mentoring</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="itm-footer">
          <button type="button" className="itm-btn-secondary" onClick={handleClose}>
            Done
          </button>
          <button
            type="button"
            className="itm-btn-primary"
            onClick={handleNativeShare}
          >
            <FiShare2 /> Share with Device
          </button>
        </div>
      </div>
    </div>
  );
}
