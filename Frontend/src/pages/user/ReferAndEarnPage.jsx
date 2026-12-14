import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FiGift,
  FiCopy,
  FiCheck,
  FiShare2,
  FiSend,
  FiMail,
  FiUsers,
  FiArrowUpRight,
  FiClock,
  FiCheckCircle,
  FiX,
} from 'react-icons/fi';
import {
  FaWhatsapp,
  FaTelegramPlane,
  FaLinkedinIn,
  FaFacebookF,
} from 'react-icons/fa';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import {
  fetchReferralOverview,
  fetchReferralTree,
  fetchReferralTransactions,
  submitWithdrawalRequest,
} from '../../services/referral.service';
import { sendPlatformInvite } from '../../services/user.service';
import './ReferAndEarnPage.css';

const LEVEL_STYLES = {
  1: { bg: '#F59E0B', border: '#FEF3C7', text: '#1E1B4B', sub: 'Direct invite' },
  2: { bg: '#F43F5E', border: '#FFE4E6', text: '#FFFFFF', sub: "Friend's invite" },
  3: { bg: '#38BDF8', border: '#E0F2FE', text: '#0F172A', sub: '3rd level network' },
  4: { bg: '#10B981', border: '#D1FAE5', text: '#FFFFFF', sub: '4th level network' },
  5: { bg: '#A855F7', border: '#F3E8FF', text: '#FFFFFF', sub: '5th level network' },
};

function toNumericCode(rawVal, fallbackId = 0) {
  const clean = String(rawVal || '').trim().replace(/^(NS|FT-)/i, '');
  if (/^\d{4,12}$/.test(clean)) return clean;
  const uid = parseInt(fallbackId, 10);
  return uid > 0 ? String(100000 + uid) : '';
}

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('fortaa_user') || '{}');
  } catch {
    return {};
  }
}

async function copyText(value) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const el = document.createElement('textarea');
  el.value = value;
  el.style.position = 'fixed';
  el.style.opacity = '0';
  document.body.appendChild(el);
  el.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(el);
  if (!ok) throw new Error('Copy failed');
}

function formatDate(value) {
  if (!value) return 'Recently';
  try {
    return new Date(value).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export default function ReferAndEarnPage() {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [storedUser] = useState(readStoredUser);

  const [loading, setLoading] = useState(true);
  const [activeTopTab, setActiveTopTab] = useState('rules'); // 'rules' | 'rewards' | 'referrals'
  const [rewardsSubTab, setRewardsSubTab] = useState('wallet'); // 'wallet' | 'payouts'
  const [referralScope, setReferralScope] = useState('my'); // 'my' (L1) | 'friends' (L2-L5)
  const [friendsLevelFilter, setFriendsLevelFilter] = useState('all'); // 'all' | '2'..'5'
  const [referralPage, setReferralPage] = useState(1);
  const [selectedMember, setSelectedMember] = useState(null);

  const [overview, setOverview] = useState({
    referralCode: toNumericCode(storedUser.memberId || storedUser.member_id, storedUser.id),
    referralLink: '',
    walletBalance: 0,
    totalEarned: 0,
    totalWithdrawn: 0,
    pendingWithdrawal: 0,
    minWithdrawal: 200,
    withdrawalMultiple: 200,
    processingFeePercent: 5,
    totalNetworkCount: 0,
    invitedBy: null,
    levels: [
      { level: 1, label: 'Direct Invite (Level 1)', reward: 10, membersCount: 0, earnedAmount: 0 },
      { level: 2, label: '2nd Level Network', reward: 5, membersCount: 0, earnedAmount: 0 },
      { level: 3, label: '3rd Level Network', reward: 3, membersCount: 0, earnedAmount: 0 },
      { level: 4, label: '4th Level Network', reward: 1, membersCount: 0, earnedAmount: 0 },
      { level: 5, label: '5th Level Network', reward: 1, membersCount: 0, earnedAmount: 0 },
    ],
  });

  const [members, setMembers] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [payouts, setPayouts] = useState([]);

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Direct Email Invite state
  const [inviteEmail, setInviteEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState(null);

  // Withdraw Modal state
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawMethod, setWithdrawMethod] = useState('upi');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [upiId, setUpiId] = useState('');
  const [accountHolder, setAccountHolder] = useState(storedUser.name || '');
  const [bankAccount, setBankAccount] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);
  const [withdrawError, setWithdrawError] = useState('');

  const uid = storedUser?.id || storedUser?._id || null;

  const refreshReferralData = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, tree, txData] = await Promise.all([
        fetchReferralOverview(uid),
        fetchReferralTree(uid, 'all'),
        fetchReferralTransactions(uid),
      ]);
      setOverview(ov);
      setMembers(tree);
      setTransactions(txData.transactions);
      setPayouts(txData.payouts);
    } catch (err) {
      toast.error(err.message || 'Unable to load Refer & Earn data');
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchReferralOverview(uid),
      fetchReferralTree(uid, 'all'),
      fetchReferralTransactions(uid),
    ])
      .then(([ov, tree, txData]) => {
        if (cancelled) return;
        setOverview(ov);
        setMembers(tree);
        setTransactions(txData.transactions);
        setPayouts(txData.payouts);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(err.message || 'Unable to load Refer & Earn data');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [uid]);

  const linkOrigin = (() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    const originMatch = String(overview.referralLink || '').match(/^(https?:\/\/[^/?#]+)/i);
    return originMatch ? originMatch[1] : 'https://fortaa.com';
  })();
  const referralCode =
    toNumericCode(overview.referralCode, uid) ||
    toNumericCode(storedUser.memberId || storedUser.member_id, uid);
  const referralLink = referralCode
    ? `${linkOrigin}/signup?ref=${encodeURIComponent(referralCode)}`
    : `${linkOrigin}/signup`;

  const minWithdrawAmt = Math.max(200, Number(overview.minWithdrawal || 200));
  const withdrawStep = Number(overview.withdrawalMultiple || 200);
  const feePercent = Number(overview.processingFeePercent ?? 5);

  const progressPct =
    minWithdrawAmt > 0
      ? Math.min(100, Math.round((Number(overview.walletBalance || 0) / minWithdrawAmt) * 100))
      : 100;

  const shareMessage = `Join my team on Fortaa! Register with my invite link and start growing together: ${referralLink}`;

  const handleCopyLink = async () => {
    try {
      await copyText(referralLink);
      setCopiedLink(true);
      toast.success('Invite link copied!');
      setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      toast.error('Failed to copy link');
    }
  };

  const handleCopyCode = async () => {
    if (!referralCode) return;
    try {
      await copyText(referralCode);
      setCopiedCode(true);
      toast.success('Referral code copied!');
      setTimeout(() => setCopiedCode(false), 2400);
    } catch {
      toast.error('Failed to copy code');
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join Fortaa — Refer & Earn',
          text: shareMessage,
          url: referralLink,
        });
      } catch (err) {
        if (err.name !== 'AbortError') handleCopyLink();
      }
    } else {
      handleCopyLink();
    }
  };

  const handleSendEmailInvite = async (e) => {
    e.preventDefault();
    const clean = inviteEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      const msg = 'Please enter a valid email address.';
      setEmailFeedback({ type: 'error', text: msg });
      toast.error(msg);
      return;
    }

    setSendingEmail(true);
    setEmailFeedback(null);
    try {
      const res = await sendPlatformInvite({ email: clean });
      setInviteEmail('');
      setEmailFeedback({ type: 'success', text: res.message });
      toast.success(res.message);
    } catch (err) {
      const msg = err.message || 'Could not send invite email.';
      setEmailFeedback({ type: 'error', text: msg });
      toast.error(msg);
    } finally {
      setSendingEmail(false);
    }
  };

  const handleOpenWithdrawModal = () => {
    setWithdrawError('');
    const bal = Number(overview.walletBalance || 0);
    const maxMultiple = Math.floor(bal / withdrawStep) * withdrawStep;
    setWithdrawAmount(maxMultiple >= minWithdrawAmt ? String(maxMultiple) : String(minWithdrawAmt));
    setWithdrawModalOpen(true);
  };

  const handleWithdrawSubmit = async (e) => {
    e.preventDefault();
    setWithdrawError('');

    const amt = Number(withdrawAmount || 0);
    if (!amt || isNaN(amt) || amt <= 0) {
      setWithdrawError('Please enter a valid amount.');
      return;
    }
    if (amt < minWithdrawAmt) {
      setWithdrawError(`Minimum withdrawal is ₹${minWithdrawAmt} (in multiples of ₹${withdrawStep}).`);
      return;
    }
    if (Math.round(amt * 100) % (withdrawStep * 100) !== 0) {
      setWithdrawError(
        `Withdrawal amount must be a multiple of ₹${withdrawStep} (e.g. ₹200, ₹400, ₹600).`
      );
      return;
    }
    if (amt > Number(overview.walletBalance)) {
      setWithdrawError(`Available balance is only ₹${Number(overview.walletBalance).toFixed(2)}.`);
      return;
    }

    setSubmittingWithdraw(true);
    try {
      const res = await submitWithdrawalRequest({
        userId: uid,
        amount: amt,
        method: withdrawMethod,
        upiId,
        accountHolder,
        bankAccount,
        ifscCode,
      });
      toast.success(res.message);
      setWithdrawModalOpen(false);
      setActiveTopTab('rewards');
      setRewardsSubTab('payouts');
      await refreshReferralData();
    } catch (err) {
      setWithdrawError(err.message || 'Withdrawal request failed.');
    } finally {
      setSubmittingWithdraw(false);
    }
  };

  // My Referrals (L1) vs Friends Referrals (L2-L5)
  const [todayKey] = useState(() => new Date().toDateString());
  const myReferralsList = members.filter((m) => Number(m.level) === 1);
  const friendsReferralsList = members.filter((m) => Number(m.level) >= 2);
  const baseScopedList = referralScope === 'my' ? myReferralsList : friendsReferralsList;
  const scopedReferrals =
    referralScope === 'friends' && friendsLevelFilter !== 'all'
      ? baseScopedList.filter((m) => Number(m.level) === Number(friendsLevelFilter))
      : baseScopedList;

  const todayReferralsCount = baseScopedList.filter((m) => {
    if (!m.joinedAt) return false;
    try {
      return new Date(m.joinedAt).toDateString() === todayKey;
    } catch {
      return false;
    }
  }).length;

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(scopedReferrals.length / pageSize));
  const safePage = Math.min(referralPage, totalPages);
  const pagedReferrals = scopedReferrals.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="ref-page-root">
      <UserHeader
        user={storedUser}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
      />

      <div className="ref-main-layout">
        <UserSidebar
          activeTab="Refer & Earn"
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
        />

        <main className="ref-content-scroll">
          <div className="ref-container">
            {/* ── Top Header + 3 Curved Segmented Tabs (REFER RULES | MY REWARDS | MY REFERRALS) ── */}
            <div className="ref-top-strip">
              <div className="ref-title-group">
                <span className="ref-title-icon"><FiGift size={20} /></span>
                <div>
                  <h1 className="ref-page-heading">Refer &amp; Earn</h1>
                  <p className="ref-page-sub">5-Level Referral Network &amp; Wallet</p>
                </div>
              </div>

              <button
                type="button"
                className="ref-wallet-header-pill"
                onClick={() => setActiveTopTab('rewards')}
              >
                <span>Wallet Balance:</span>
                <strong>₹{Number(overview.walletBalance || 0).toFixed(0)}</strong>
              </button>
            </div>

            <div className="ref-segment-tabs">
              {[
                { key: 'rules', label: 'REFER RULES' },
                { key: 'rewards', label: 'MY REWARDS' },
                { key: 'referrals', label: 'MY REFERRALS' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className={`ref-seg-btn ${activeTopTab === t.key ? 'active' : ''}`}
                  onClick={() => setActiveTopTab(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* ════════════ TAB 1: REFER RULES (Single Unified You -> L1..L5 Flowchart + Bonus Ticker) ════════════ */}
            {activeTopTab === 'rules' && (
              <div className="ref-rules-layout">
                {/* Single Unified 5-Level Chain Chart */}
                <div className="ref-tree-card">
                  <div className="ref-tree-caption">HOW 5-LEVEL REFERRAL WORKS</div>

                  <div className="ref-you-ring">
                    <div className="ref-you-circle">You</div>
                  </div>
                  <div className="ref-you-subcaption">Instant wallet bonus up to 5 levels</div>

                  {overview.invitedBy && (
                    <div className="ref-sponsor-pill">
                      <FiCheckCircle size={13} />
                      <span>
                        Invited by <strong>{overview.invitedBy.name}</strong> (
                        {toNumericCode(overview.invitedBy.memberId, overview.invitedBy.id)})
                      </span>
                    </div>
                  )}

                  <div className="ref-chain-stem-top" />

                  <div className="ref-single-chain-list">
                    {overview.levels.map((lvl, idx) => {
                      const st = LEVEL_STYLES[lvl.level] || LEVEL_STYLES[1];
                      const isLast = idx === overview.levels.length - 1;
                      return (
                        <div key={lvl.level} className="ref-chain-step-wrap">
                          <button
                            type="button"
                            className="ref-chain-step-card"
                            onClick={() => {
                              if (Number(lvl.level) === 1) {
                                setReferralScope('my');
                              } else {
                                setReferralScope('friends');
                                setFriendsLevelFilter(String(lvl.level));
                              }
                              setReferralPage(1);
                              setActiveTopTab('referrals');
                            }}
                          >
                            <span
                              className="ref-flow-lvl"
                              style={{ background: st.bg, borderColor: st.border, color: st.text }}
                            >
                              L{lvl.level}
                            </span>
                            <div className="ref-chain-step-info">
                              <div className="ref-chain-step-title">
                                Level {lvl.level} · {st.sub}
                              </div>
                              <div className="ref-flow-bullet sub">
                                <span>
                                  {lvl.membersCount} joined · Earned{' '}
                                  <strong className="ref-green">
                                    ₹{Number(lvl.earnedAmount || 0).toFixed(0)}
                                  </strong>
                                </span>
                              </div>
                            </div>
                            <div className="ref-chain-reward-pill">
                              <span className="ref-chain-reward-amt">+₹{lvl.reward}</span>
                              <span className="ref-chain-reward-sub">per signup</span>
                            </div>
                          </button>

                          {!isLast && <div className="ref-chain-stem-between" />}
                        </div>
                      );
                    })}
                  </div>

                  <div className="ref-chain-cutoff-note">
                    Commission credits strictly from Level 1 to Level 5 (Level 6+ = ₹0)
                  </div>
                </div>
              </div>
            )}

            {/* ════════════ TAB 2: MY REWARDS (Wallet + Withdraw + Ledger) ════════════ */}
            {activeTopTab === 'rewards' && (
              <div className="ref-rewards-stack">
                <div className="ref-wallet-hero">
                  <div className="ref-wallet-top">
                    <span className="ref-wallet-label">AVAILABLE WALLET BALANCE</span>
                    <span className="ref-wallet-pending">
                      Pending: ₹{Number(overview.pendingWithdrawal || 0).toFixed(0)}
                    </span>
                  </div>
                  <div className="ref-wallet-balance">₹{Number(overview.walletBalance || 0).toFixed(2)}</div>

                  <div className="ref-progress-wrap">
                    <div className="ref-progress-meta">
                      <span>
                        Min Payout: ₹{minWithdrawAmt} (₹{withdrawStep} multiples) · {feePercent}% Fee
                      </span>
                      <span>Total Earned: ₹{Number(overview.totalEarned || 0).toFixed(0)}</span>
                    </div>
                    <div className="ref-progress-track">
                      <div className="ref-progress-fill" style={{ width: `${progressPct}%` }} />
                    </div>
                  </div>

                  <button type="button" className="ref-withdraw-btn" onClick={handleOpenWithdrawModal}>
                    <FiArrowUpRight size={17} />
                    <span>Withdraw Money (UPI / Bank)</span>
                  </button>
                </div>

                <div className="ref-dark-panel">
                  <div className="ref-subtabs-row">
                    <button
                      type="button"
                      className={`ref-subtab-btn ${rewardsSubTab === 'wallet' ? 'active' : ''}`}
                      onClick={() => setRewardsSubTab('wallet')}
                    >
                      <FiClock size={14} /> Wallet Ledger ({transactions.length})
                    </button>
                    <button
                      type="button"
                      className={`ref-subtab-btn ${rewardsSubTab === 'payouts' ? 'active' : ''}`}
                      onClick={() => setRewardsSubTab('payouts')}
                    >
                      <FiArrowUpRight size={14} /> Withdrawals ({payouts.length})
                    </button>
                  </div>

                  {loading ? (
                    <div className="ref-empty-dark">Loading rewards...</div>
                  ) : rewardsSubTab === 'wallet' ? (
                    transactions.length > 0 ? (
                      <div className="ref-ledger-list">
                        {transactions.map((tx) => {
                          const isDebit = tx.type === 'withdrawal';
                          return (
                            <div key={tx.id} className="ref-ledger-row">
                              <div className="ref-ledger-info">
                                <strong>{tx.description || 'Wallet update'}</strong>
                                <span>{formatDate(tx.created_at)} · Balance: ₹{Number(tx.balance_after).toFixed(2)}</span>
                              </div>
                              <div className={`ref-ledger-amt ${isDebit ? 'debit' : 'credit'}`}>
                                {isDebit ? `-₹${Number(tx.amount).toFixed(2)}` : `+₹${Number(tx.amount).toFixed(2)}`}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="ref-empty-dark">No wallet transactions yet. Start sharing your invite link below!</div>
                    )
                  ) : payouts.length > 0 ? (
                    <div className="ref-ledger-list">
                      {payouts.map((p) => {
                        const pFee = Number(p.processing_fee || 0);
                        const pNet = Number(p.net_amount ?? p.amount ?? 0);
                        return (
                          <div key={p.id} className="ref-ledger-row">
                            <div className="ref-ledger-info">
                              <strong>
                                {p.method === 'upi'
                                  ? `UPI: ${p.upi_id}`
                                  : `Bank: ${p.account_holder} (••••${String(p.bank_account || '').slice(-4)})`}
                              </strong>
                              <span>
                                Requested {formatDate(p.created_at)}
                                {pFee > 0 ? ` · Fee (${p.fee_percent || 5}%): ₹${pFee.toFixed(2)} · Net: ₹${pNet.toFixed(2)}` : ''}
                                {p.utr_number ? ` · UTR: ${p.utr_number}` : ''}
                                {p.gateway_provider ? ` · Via ${p.gateway_provider.toUpperCase()}` : ''}
                                {p.admin_note ? ` · Note: ${p.admin_note}` : ''}
                              </span>
                            </div>
                            <div className="ref-payout-right">
                              <span className={`ref-status-pill ${p.status}`}>{p.status}</span>
                              <strong style={{ color: '#FDE047' }}>₹{Number(p.amount).toFixed(2)}</strong>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="ref-empty-dark">No withdrawal requests yet.</div>
                  )}
                </div>
              </div>
            )}

            {/* ════════════ TAB 3: MY REFERRALS (My Referrals / Friends Referrals + Gold Cards + Table) ════════════ */}
            {activeTopTab === 'referrals' && (
              <div className="ref-referrals-wrap">
                <div className="ref-scope-switch">
                  <button
                    type="button"
                    className={`ref-scope-btn ${referralScope === 'my' ? 'active' : ''}`}
                    onClick={() => {
                      setReferralScope('my');
                      setReferralPage(1);
                    }}
                  >
                    My Referrals
                  </button>
                  <button
                    type="button"
                    className={`ref-scope-btn ${referralScope === 'friends' ? 'active' : ''}`}
                    onClick={() => {
                      setReferralScope('friends');
                      setFriendsLevelFilter('all');
                      setReferralPage(1);
                    }}
                  >
                    Friends Referrals
                  </button>
                </div>

                {/* 2 Gold-Framed Summary Counter Cards */}
                <div className="ref-gold-counters">
                  <div className="ref-gold-card">
                    <span>Total Referrals</span>
                    <strong>{baseScopedList.length}</strong>
                  </div>
                  <div className="ref-gold-card">
                    <span>Today Referrals</span>
                    <strong>{todayReferralsCount}</strong>
                  </div>
                </div>

                {referralScope === 'friends' && (
                  <div className="ref-level-pills">
                    {['all', '2', '3', '4', '5'].map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        className={`ref-pill-filter ${friendsLevelFilter === lvl ? 'active' : ''}`}
                        onClick={() => {
                          setFriendsLevelFilter(lvl);
                          setReferralPage(1);
                        }}
                      >
                        {lvl === 'all' ? 'All (L2–L5)' : `Level ${lvl}`}
                      </button>
                    ))}
                  </div>
                )}

                {/* Table */}
                <div className="ref-table-card">
                  <div className="ref-table-head">
                    <span>UID</span>
                    <span>Refer Date</span>
                    <span className="right">Total Cash</span>
                    <span className="right">Details</span>
                  </div>

                  <div className="ref-table-body">
                    {loading ? (
                      <div className="ref-empty-dark">Loading referrals...</div>
                    ) : pagedReferrals.length > 0 ? (
                      pagedReferrals.map((m) => (
                        <div key={`${m.id}-${m.level}`} className="ref-table-row">
                          <span className="ref-td-uid">{toNumericCode(m.memberId, m.id)}</span>
                          <span className="ref-td-date">{formatDate(m.joinedAt)}</span>
                          <span className="ref-td-cash">₹{Number(m.commissionEarned || 0).toFixed(0)}</span>
                          <div className="ref-td-details">
                            <button
                              type="button"
                              className="ref-detail-btn"
                              onClick={() => setSelectedMember(m)}
                            >
                              L{m.level} ›
                            </button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="ref-empty-dark">
                        <FiUsers size={28} style={{ color: '#8B5CF6', marginBottom: 8 }} />
                        <div>
                          {referralScope === 'my'
                            ? 'No direct referrals yet. Share your link below to earn ₹10 per signup!'
                            : 'No friends referrals (Level 2–5) yet.'}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="ref-pagination-bar">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setReferralPage((p) => Math.max(1, p - 1))}
                    >
                      «
                    </button>
                    <span>
                      {safePage}/{totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setReferralPage((p) => Math.min(totalPages, p + 1))}
                    >
                      »
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ════════════ SHARE & INVITE HUB (Fortaa Purple Dock) ════════════ */}
            <section className="ref-share-dock">
              <div className="ref-share-dock-top">
                <div>
                  <h2>Share your referral link &amp; start earning</h2>
                  <p>Anyone signing up with your link or code joins your 5-level network automatically.</p>
                </div>
                {referralCode && (
                  <button type="button" className="ref-code-pill-btn" onClick={handleCopyCode}>
                    <span className="ref-code-tag">CODE</span>
                    <strong>{referralCode}</strong>
                    {copiedCode ? <FiCheck color="#4ADE80" /> : <FiCopy />}
                  </button>
                )}
              </div>

              <div className="ref-share-inputs-grid">
                <div className="ref-input-group">
                  <input
                    type="text"
                    readOnly
                    value={referralLink}
                    className="ref-input"
                    onClick={(e) => e.target.select()}
                  />
                  <button
                    type="button"
                    className={`ref-action-btn ${copiedLink ? 'success' : ''}`}
                    onClick={handleCopyLink}
                  >
                    {copiedLink ? <FiCheck /> : <FiCopy />}
                    <span>{copiedLink ? 'Copied!' : 'Copy'}</span>
                  </button>
                </div>

                <form className="ref-input-group" onSubmit={handleSendEmailInvite}>
                  <FiMail className="ref-input-icon" />
                  <input
                    type="email"
                    placeholder="Invite directly by email..."
                    value={inviteEmail}
                    onChange={(e) => {
                      setInviteEmail(e.target.value);
                      if (emailFeedback) setEmailFeedback(null);
                    }}
                    className="ref-input"
                    disabled={sendingEmail}
                  />
                  <button
                    type="submit"
                    className="ref-action-btn"
                    disabled={sendingEmail || !inviteEmail.trim()}
                  >
                    <FiSend />
                    <span>{sendingEmail ? '...' : 'Invite'}</span>
                  </button>
                </form>
              </div>
              {emailFeedback && (
                <p className={`ref-inline-feedback ${emailFeedback.type}`}>{emailFeedback.text}</p>
              )}

              <div className="ref-social-share-row">
                <button
                  type="button"
                  className="ref-social-sq wa"
                  title="Share on WhatsApp"
                  onClick={() =>
                    window.open(
                      `https://api.whatsapp.com/send?text=${encodeURIComponent(shareMessage)}`,
                      '_blank',
                      'noopener,noreferrer'
                    )
                  }
                >
                  <FaWhatsapp size={20} />
                  <span>WhatsApp</span>
                </button>
                <button
                  type="button"
                  className="ref-social-sq tg"
                  title="Share on Telegram"
                  onClick={() =>
                    window.open(
                      `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent('Join my team on Fortaa!')}`,
                      '_blank',
                      'noopener,noreferrer'
                    )
                  }
                >
                  <FaTelegramPlane size={19} />
                  <span>Telegram</span>
                </button>
                <button
                  type="button"
                  className="ref-social-sq fb"
                  title="Share on Facebook"
                  onClick={() =>
                    window.open(
                      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(referralLink)}`,
                      '_blank',
                      'noopener,noreferrer'
                    )
                  }
                >
                  <FaFacebookF size={18} />
                  <span>Facebook</span>
                </button>
                <button
                  type="button"
                  className="ref-social-sq li"
                  title="Share on LinkedIn"
                  onClick={() =>
                    window.open(
                      `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(referralLink)}`,
                      '_blank',
                      'noopener,noreferrer'
                    )
                  }
                >
                  <FaLinkedinIn size={18} />
                  <span>LinkedIn</span>
                </button>
                <button type="button" className="ref-social-sq native" onClick={handleNativeShare}>
                  <FiShare2 size={18} />
                  <span>Share</span>
                </button>
              </div>
            </section>
          </div>
        </main>
      </div>

      <UserMobileBottomNav active="More" />

      {/* ── Withdraw Modal ── */}
      {withdrawModalOpen && (
        <div className="ref-modal-overlay" onClick={() => setWithdrawModalOpen(false)}>
          <div className="ref-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ref-modal-header">
              <div>
                <h3>Withdraw Wallet Balance</h3>
                <p>
                  Available: ₹{Number(overview.walletBalance || 0).toFixed(2)} · Min: ₹{minWithdrawAmt} (₹{withdrawStep} multiples)
                </p>
              </div>
              <button
                type="button"
                className="ref-modal-close"
                onClick={() => setWithdrawModalOpen(false)}
                aria-label="Close"
              >
                <FiX />
              </button>
            </div>

            <form className="ref-modal-form" onSubmit={handleWithdrawSubmit}>
              <div className="ref-method-toggle">
                <button
                  type="button"
                  className={withdrawMethod === 'upi' ? 'active' : ''}
                  onClick={() => setWithdrawMethod('upi')}
                >
                  UPI Transfer
                </button>
                <button
                  type="button"
                  className={withdrawMethod === 'bank' ? 'active' : ''}
                  onClick={() => setWithdrawMethod('bank')}
                >
                  Bank Account
                </button>
              </div>

              <div className="ref-modal-field">
                <label>Amount (Multiples of ₹{withdrawStep})</label>
                <input
                  type="number"
                  min={minWithdrawAmt}
                  step={withdrawStep}
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder={`e.g. ${withdrawStep}, ${withdrawStep * 2}, ${withdrawStep * 3}`}
                  required
                />
                <div className="ref-quick-amts">
                  {[200, 400, 600, 1000].map((preset) => (
                    <button key={preset} type="button" onClick={() => setWithdrawAmount(String(preset))}>
                      ₹{preset}
                    </button>
                  ))}
                  {Math.floor(Number(overview.walletBalance || 0) / withdrawStep) * withdrawStep >= minWithdrawAmt && (
                    <button
                      type="button"
                      onClick={() =>
                        setWithdrawAmount(
                          String(Math.floor(Number(overview.walletBalance || 0) / withdrawStep) * withdrawStep)
                        )
                      }
                    >
                      Max
                    </button>
                  )}
                </div>
                {(() => {
                  const previewAmt = Number(withdrawAmount || 0);
                  if (!previewAmt || isNaN(previewAmt) || previewAmt <= 0) return null;
                  const isValidMultiple =
                    previewAmt >= minWithdrawAmt &&
                    Math.round(previewAmt * 100) % (withdrawStep * 100) === 0;
                  const fee = Math.round(previewAmt * (feePercent / 100) * 100) / 100;
                  const net = Math.round((previewAmt - fee) * 100) / 100;
                  return (
                    <div className="ref-fee-breakdown-box">
                      {!isValidMultiple && (
                        <div className="ref-fee-warning">
                          Only multiples of ₹{withdrawStep} allowed (₹200, ₹400, ₹600...)
                        </div>
                      )}
                      <div className="ref-fee-row">
                        <span>Withdrawal Amount</span>
                        <strong>₹{previewAmt.toFixed(2)}</strong>
                      </div>
                      <div className="ref-fee-row fee">
                        <span>Processing Fee ({feePercent}%)</span>
                        <strong>-₹{fee.toFixed(2)}</strong>
                      </div>
                      <div className="ref-fee-row net">
                        <span>Net Payout You Receive</span>
                        <strong>₹{net.toFixed(2)}</strong>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {withdrawMethod === 'upi' ? (
                <div className="ref-modal-field">
                  <label>UPI ID</label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="yourname@okaxis / @ybl / @paytm"
                    required
                  />
                </div>
              ) : (
                <>
                  <div className="ref-modal-field">
                    <label>Account Holder Name</label>
                    <input
                      type="text"
                      value={accountHolder}
                      onChange={(e) => setAccountHolder(e.target.value)}
                      placeholder="Name on bank account"
                      required
                    />
                  </div>
                  <div className="ref-modal-field">
                    <label>Bank Account Number</label>
                    <input
                      type="text"
                      value={bankAccount}
                      onChange={(e) => setBankAccount(e.target.value)}
                      placeholder="Enter account number"
                      required
                    />
                  </div>
                  <div className="ref-modal-field">
                    <label>IFSC Code</label>
                    <input
                      type="text"
                      value={ifscCode}
                      onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                      placeholder="e.g. SBIN0001234"
                      required
                    />
                  </div>
                </>
              )}

              {withdrawError && <div className="ref-modal-error">{withdrawError}</div>}

              <div className="ref-modal-actions">
                <button type="button" className="ref-modal-cancel" onClick={() => setWithdrawModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="ref-modal-submit" disabled={submittingWithdraw}>
                  {submittingWithdraw ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Referral Member Details Modal ── */}
      {selectedMember && (
        <div className="ref-modal-overlay" onClick={() => setSelectedMember(null)}>
          <div className="ref-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ref-modal-header">
              <div>
                <h3>{selectedMember.name}</h3>
                <p>UID: {toNumericCode(selectedMember.memberId, selectedMember.id)}</p>
              </div>
              <button
                type="button"
                className="ref-modal-close"
                onClick={() => setSelectedMember(null)}
                aria-label="Close"
              >
                <FiX />
              </button>
            </div>
            <div className="ref-modal-form">
              <div style={{ fontSize: 13.5, color: '#334155' }}>
                <strong>Level:</strong> Level {selectedMember.level} ({selectedMember.designation})
              </div>
              <div style={{ fontSize: 13.5, color: '#334155' }}>
                <strong>Joined Date:</strong> {formatDate(selectedMember.joinedAt)}
              </div>
              <div style={{ fontSize: 14.5, fontWeight: 800, color: '#059669' }}>
                Commission Earned: +₹{Number(selectedMember.commissionEarned || 0).toFixed(2)}
              </div>
              <div className="ref-modal-actions">
                <button
                  type="button"
                  className="ref-modal-cancel"
                  onClick={() => setSelectedMember(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="ref-modal-submit"
                  onClick={() => {
                    const id = selectedMember.id;
                    setSelectedMember(null);
                    navigate(`/leader/${id}`);
                  }}
                >
                  View Profile
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
