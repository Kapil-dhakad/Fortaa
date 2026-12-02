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
  FiArrowRight,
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
  fetchRecentReferralBonuses,
  submitWithdrawalRequest,
} from '../../services/referral.service';
import { sendPlatformInvite } from '../../services/user.service';
import './ReferAndEarnPage.css';

const LEVEL_STYLES = {
  1: { bg: '#F59E0B', border: '#FEF3C7', text: '#1E1B4B' },
  2: { bg: '#F43F5E', border: '#FFE4E6', text: '#FFFFFF' },
  3: { bg: '#38BDF8', border: '#E0F2FE', text: '#0F172A' },
  4: { bg: '#10B981', border: '#D1FAE5', text: '#FFFFFF' },
  5: { bg: '#A855F7', border: '#F3E8FF', text: '#FFFFFF' },
};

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

function maskName(name) {
  const clean = String(name || 'Leader').trim();
  if (clean.length <= 3) return clean;
  return `${clean.slice(0, 3)}***${clean.slice(-2)}`;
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
    referralCode: storedUser.memberId || storedUser.member_id || '',
    referralLink: '',
    walletBalance: 0,
    totalEarned: 0,
    totalWithdrawn: 0,
    pendingWithdrawal: 0,
    minWithdrawal: 100,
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
  const [recentBonuses, setRecentBonuses] = useState([]);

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
      const [ov, tree, txData, bonuses] = await Promise.all([
        fetchReferralOverview(uid),
        fetchReferralTree(uid, 'all'),
        fetchReferralTransactions(uid),
        fetchRecentReferralBonuses(),
      ]);
      setOverview(ov);
      setMembers(tree);
      setTransactions(txData.transactions);
      setPayouts(txData.payouts);
      setRecentBonuses(bonuses);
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
      fetchRecentReferralBonuses(),
    ])
      .then(([ov, tree, txData, bonuses]) => {
        if (cancelled) return;
        setOverview(ov);
        setMembers(tree);
        setTransactions(txData.transactions);
        setPayouts(txData.payouts);
        setRecentBonuses(bonuses);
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

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://fortaa.com';
  const referralCode = overview.referralCode || storedUser.memberId || storedUser.member_id || '';
  const referralLink =
    overview.referralLink ||
    (referralCode ? `${origin}/signup?ref=${encodeURIComponent(referralCode)}` : `${origin}/signup`);

  const progressPct =
    overview.minWithdrawal > 0
      ? Math.min(100, Math.round((Number(overview.walletBalance || 0) / Number(overview.minWithdrawal)) * 100))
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
    setWithdrawAmount(
      Number(overview.walletBalance) >= Number(overview.minWithdrawal)
        ? String(Math.floor(Number(overview.walletBalance)))
        : String(overview.minWithdrawal)
    );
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
    if (amt < Number(overview.minWithdrawal)) {
      setWithdrawError(`Minimum withdrawal is ₹${overview.minWithdrawal}.`);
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

            {/* ════════════ TAB 1: REFER RULES (Pyramid Tree + L1..L5 -> You Cards + Bonus Ticker) ════════════ */}
            {activeTopTab === 'rules' && (
              <div className="ref-rules-layout">
                {/* Visual Pyramid Hierarchy Tree */}
                <div className="ref-tree-card">
                  <div className="ref-tree-caption">HOW 5-LEVEL REFERRAL WORKS</div>

                  <div className="ref-you-ring">
                    <div className="ref-you-circle">You</div>
                  </div>
                  <div className="ref-stem-v" />
                  <div className="ref-branch-bar ref-branch-top" />

                  <div className="ref-tree-row">
                    {['A1', 'A2'].map((node) => (
                      <div key={node} className="ref-branch-col">
                        <div className="ref-stem-short" />
                        <div className="ref-node ref-node-a">{node}</div>
                        <div className="ref-stem-short" />
                        <div className="ref-branch-bar ref-branch-mid" />
                      </div>
                    ))}
                  </div>

                  <div className="ref-tree-row">
                    {['B1', 'B2', 'B3', 'B4'].map((node) => (
                      <div key={node} className="ref-branch-col">
                        <div className="ref-stem-short" />
                        <div className="ref-node ref-node-b">{node}</div>
                        <div className="ref-stem-short" />
                        <div className="ref-branch-bar ref-branch-sm" />
                      </div>
                    ))}
                  </div>

                  <div className="ref-tree-row ref-tree-row-tight">
                    {['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8'].map((node) => (
                      <div key={node} className="ref-node ref-node-c">{node}</div>
                    ))}
                  </div>

                  <div className="ref-deep-strip">
                    <span className="ref-deep-pill">
                      <i style={{ background: '#10B981' }} />
                      Level 4: ₹{overview.levels[3]?.reward ?? 1} / user
                    </span>
                    <span className="ref-deep-pill">
                      <i style={{ background: '#C084FC' }} />
                      Level 5: ₹{overview.levels[4]?.reward ?? 1} / user
                    </span>
                  </div>

                  {overview.invitedBy && (
                    <div className="ref-sponsor-pill">
                      <FiCheckCircle size={13} />
                      <span>
                        Invited by <strong>{overview.invitedBy.name}</strong> ({overview.invitedBy.memberId})
                      </span>
                    </div>
                  )}
                </div>

                {/* 5 Arrow-Flow Commission Cards */}
                <div className="ref-rule-cards-col">
                  {overview.levels.map((lvl) => {
                    const st = LEVEL_STYLES[lvl.level] || LEVEL_STYLES[1];
                    return (
                      <button
                        key={lvl.level}
                        type="button"
                        className="ref-rule-flow-card"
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
                        <div className="ref-flow-left">
                          <span
                            className="ref-flow-lvl"
                            style={{ background: st.bg, borderColor: st.border, color: st.text }}
                          >
                            L{lvl.level}
                          </span>
                          <FiArrowRight className="ref-flow-arrow" size={16} />
                          <span className="ref-flow-you">You</span>
                        </div>
                        <div className="ref-flow-right">
                          <div className="ref-flow-bullet">
                            <span className="ref-dot" />
                            <span>
                              <strong className="ref-gold">₹{lvl.reward}</strong> instant wallet bonus per Level {lvl.level} signup
                            </span>
                          </div>
                          <div className="ref-flow-bullet sub">
                            <span className="ref-dot" />
                            <span>
                              {lvl.membersCount} joined · Earned{' '}
                              <strong className="ref-green">₹{Number(lvl.earnedAmount || 0).toFixed(0)}</strong>
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}

                  {/* All Refer & Earn Bonus Ribbon Card */}
                  <div className="ref-bonus-ticker-card">
                    <div className="ref-bonus-ribbon">All Refer &amp; Earn Bonus</div>
                    {recentBonuses.length > 0 ? (
                      <div className="ref-ticker-list">
                        {recentBonuses.slice(0, 4).map((b) => (
                          <div key={b.id} className="ref-ticker-row">
                            {b.beneficiaryAvatar ? (
                              <img src={b.beneficiaryAvatar} alt="" className="ref-ticker-avatar" />
                            ) : (
                              <span className="ref-ticker-avatar-fallback">
                                {(b.beneficiaryName || 'F').charAt(0).toUpperCase()}
                              </span>
                            )}
                            <span>
                              <strong>{maskName(b.beneficiaryName)}</strong> received{' '}
                              <strong className="ref-gold">₹{b.amount}</strong> Level {b.level} bonus from{' '}
                              {maskName(b.sourceName)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="ref-ticker-row">
                        <span className="ref-ticker-avatar-fallback"><FiGift size={14} /></span>
                        <span>
                          Share your Fortaa link below to earn <strong className="ref-gold">₹10</strong> on every direct signup + 5-level bonuses!
                        </span>
                      </div>
                    )}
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
                      <span>Minimum Payout Threshold: ₹{overview.minWithdrawal}</span>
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
                      {payouts.map((p) => (
                        <div key={p.id} className="ref-ledger-row">
                          <div className="ref-ledger-info">
                            <strong>
                              {p.method === 'upi'
                                ? `UPI: ${p.upi_id}`
                                : `Bank: ${p.account_holder} (••••${String(p.bank_account || '').slice(-4)})`}
                            </strong>
                            <span>
                              Requested {formatDate(p.created_at)}
                              {p.admin_note ? ` · Note: ${p.admin_note}` : ''}
                            </span>
                          </div>
                          <div className="ref-payout-right">
                            <span className={`ref-status-pill ${p.status}`}>{p.status}</span>
                            <strong style={{ color: '#FDE047' }}>₹{Number(p.amount).toFixed(2)}</strong>
                          </div>
                        </div>
                      ))}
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
                          <span className="ref-td-uid">{m.memberId || `FT-${m.id}`}</span>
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
                <p>Available: ₹{Number(overview.walletBalance || 0).toFixed(2)} · Min: ₹{overview.minWithdrawal}</p>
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
                <label>Amount (₹)</label>
                <input
                  type="number"
                  min={overview.minWithdrawal}
                  step="1"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder={`Min ₹${overview.minWithdrawal}`}
                  required
                />
                <div className="ref-quick-amts">
                  {[100, 250, 500].map((preset) => (
                    <button key={preset} type="button" onClick={() => setWithdrawAmount(String(preset))}>
                      ₹{preset}
                    </button>
                  ))}
                  {Number(overview.walletBalance) > 0 && (
                    <button
                      type="button"
                      onClick={() => setWithdrawAmount(String(Math.floor(Number(overview.walletBalance))))}
                    >
                      Max
                    </button>
                  )}
                </div>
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
                <p>UID: {selectedMember.memberId || `FT-${selectedMember.id}`}</p>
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
