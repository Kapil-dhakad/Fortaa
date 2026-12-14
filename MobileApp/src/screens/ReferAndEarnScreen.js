import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Share,
  Modal,
  Platform,
  ActivityIndicator,
  RefreshControl,
  Linking,
} from 'react-native';
import { Feather, FontAwesome } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import UserHeader from '../components/UserHeader';
import {
  BASE_URL,
  getReferralOverviewApi,
  getReferralTreeApi,
  getReferralTransactionsApi,
  requestWithdrawalApi,
  sendPlatformInviteApi,
} from '../services/api';
import { getAuthToken } from '../services/authStorage';

const LEVEL_STYLES = {
  1: { short: 'L1', bg: '#F59E0B', border: '#FDE68A', text: '#1E1B4B', sub: 'Direct invite' },
  2: { short: 'L2', bg: '#F43F5E', border: '#FECDD3', text: '#FFFFFF', sub: "Friend's invite" },
  3: { short: 'L3', bg: '#38BDF8', border: '#BAE6FD', text: '#0F172A', sub: '3rd level network' },
  4: { short: 'L4', bg: '#10B981', border: '#A7F3D0', text: '#FFFFFF', sub: '4th level network' },
  5: { short: 'L5', bg: '#A855F7', border: '#E9D5FF', text: '#FFFFFF', sub: '5th level network' },
};

function toNumericCode(rawVal, fallbackId = 0) {
  const clean = String(rawVal || '').trim().replace(/^(NS|FT-)/i, '');
  if (/^\d{4,12}$/.test(clean)) return clean;
  const uid = parseInt(fallbackId, 10);
  return uid > 0 ? String(100000 + uid) : '';
}

function buildNumericReferralLink(rawLink, referralCode) {
  let linkOrigin = BASE_URL;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    linkOrigin = window.location.origin;
  } else {
    const originMatch = String(rawLink || '').match(/^(https?:\/\/[^/?#]+)/i);
    if (originMatch) {
      linkOrigin = originMatch[1];
    }
  }
  return referralCode
    ? `${linkOrigin}/signup?ref=${encodeURIComponent(referralCode)}`
    : `${linkOrigin}/signup`;
}

function notifyUser(title, message) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.alert) {
    window.alert(`${title}\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

async function copyString(text) {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  return false;
}

function formatDate(dateStr) {
  if (!dateStr) return 'Recently';
  try {
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

async function openExternalUrl(url, fallbackText) {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    const supported = await Linking.canOpenURL(url);
    if (supported) {
      await Linking.openURL(url);
      return;
    }
  } catch {
    // Fallback to native Share sheet
  }
  try {
    await Share.share({ message: fallbackText });
  } catch {
    // Ignore cancel
  }
}

export default function ReferAndEarnScreen({
  user,
  onNavigateToMessages,
  onNavigateToNotifications,
  onNavigateToProfile,
  onNavigateToSettings,
  onNavigateToSupport,
  onLogout,
  onBack,
}) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // 3 top tabs: 'rules' | 'rewards' | 'referrals'
  const [activeTopTab, setActiveTopTab] = useState('rules');
  const [rewardsSubTab, setRewardsSubTab] = useState('wallet'); // 'wallet' | 'payouts'
  const [referralScope, setReferralScope] = useState('my'); // 'my' (L1) | 'friends' (L2-L5)
  const [friendsLevelFilter, setFriendsLevelFilter] = useState('all'); // 'all' | '2'..'5'
  const [referralPage, setReferralPage] = useState(1);
  const [selectedMember, setSelectedMember] = useState(null);

  const [overview, setOverview] = useState({
    referralCode: toNumericCode(user?.memberId || user?.member_id, user?.id),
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

  // Email Invite Modal state
  const [emailModalVisible, setEmailModalVisible] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  // Withdraw Modal state
  const [withdrawModalVisible, setWithdrawModalVisible] = useState(false);
  const [withdrawMethod, setWithdrawMethod] = useState('upi');
  const [withdrawAmount, setWithdrawAmount] = useState('200');
  const [upiId, setUpiId] = useState('');
  const [accountHolder, setAccountHolder] = useState(user?.name || '');
  const [bankAccount, setBankAccount] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);

  const userId = user?.id || user?._id;

  const loadData = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    try {
      const token = await getAuthToken();
      const [ov, tree, txData] = await Promise.all([
        getReferralOverviewApi(userId, token),
        getReferralTreeApi(userId, 'all', token),
        getReferralTransactionsApi(userId, token),
      ]);
      setOverview(ov);
      setMembers(tree);
      setTransactions(txData.transactions);
      setPayouts(txData.payouts);
    } catch (err) {
      console.warn('ReferAndEarnScreen load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const referralCode =
    toNumericCode(overview.referralCode, userId) ||
    toNumericCode(user?.memberId || user?.member_id, userId);
  const referralLink = buildNumericReferralLink(overview.referralLink, referralCode);
  const shareMessage = `Join my team on Fortaa! Use my Referral Code ${referralCode} or register here: ${referralLink}`;

  const handleShareNative = async () => {
    try {
      await Share.share({
        title: 'Join Fortaa — Refer & Earn',
        message: shareMessage,
        url: referralLink,
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        notifyUser('Invite Link', referralLink);
      }
    }
  };

  const handleCopyLink = async () => {
    const copied = await copyString(referralLink);
    if (copied) {
      notifyUser('Copied', 'Referral link copied to clipboard!');
    } else {
      handleShareNative();
    }
  };

  const handleCopyCode = async () => {
    const copied = await copyString(referralCode);
    if (copied) {
      notifyUser('Copied', `Referral code ${referralCode} copied!`);
    } else {
      handleShareNative();
    }
  };

  const handleSendEmailInvite = async () => {
    const clean = inviteEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      notifyUser('Invalid Email', 'Please enter a valid email address.');
      return;
    }
    setSendingEmail(true);
    try {
      const token = await getAuthToken();
      const res = await sendPlatformInviteApi({ email: clean, token });
      setInviteEmail('');
      setEmailModalVisible(false);
      notifyUser('Invite Sent', res.message || `Invitation sent to ${clean}!`);
    } catch (err) {
      notifyUser('Notice', err.message || 'Could not send invite email.');
    } finally {
      setSendingEmail(false);
    }
  };

  const minAmt = Math.max(200, Number(overview.minWithdrawal || 200));
  const withdrawStep = Number(overview.withdrawalMultiple || 200);
  const feePercent = Number(overview.processingFeePercent ?? 5);

  const handleOpenWithdraw = () => {
    const bal = Number(overview.walletBalance || 0);
    const maxMultiple = Math.floor(bal / withdrawStep) * withdrawStep;
    setWithdrawAmount(maxMultiple >= minAmt ? String(maxMultiple) : String(minAmt));
    setWithdrawModalVisible(true);
  };

  const handleSubmitWithdraw = async () => {
    const amt = Number(withdrawAmount || 0);
    if (!amt || isNaN(amt) || amt <= 0) {
      notifyUser('Invalid Amount', 'Please enter a valid withdrawal amount.');
      return;
    }
    if (amt < minAmt) {
      notifyUser('Minimum Limit', `Minimum withdrawal amount is ₹${minAmt} (in multiples of ₹${withdrawStep}).`);
      return;
    }
    if (Math.round(amt * 100) % (withdrawStep * 100) !== 0) {
      notifyUser(
        'Invalid Multiple',
        `Withdrawal amount must be in multiples of ₹${withdrawStep} (e.g. ₹200, ₹400, ₹600).`
      );
      return;
    }
    if (amt > Number(overview.walletBalance)) {
      notifyUser('Insufficient Balance', `Available balance is ₹${Number(overview.walletBalance).toFixed(2)}.`);
      return;
    }

    setSubmittingWithdraw(true);
    try {
      const token = await getAuthToken();
      const res = await requestWithdrawalApi(
        {
          userId,
          amount: amt,
          method: withdrawMethod,
          upiId: upiId.trim(),
          accountHolder: accountHolder.trim(),
          bankAccount: bankAccount.trim(),
          ifscCode: ifscCode.trim().toUpperCase(),
        },
        token
      );
      setWithdrawModalVisible(false);
      setActiveTopTab('rewards');
      setRewardsSubTab('payouts');
      notifyUser('Success', res.message);
      await loadData();
    } catch (err) {
      notifyUser('Withdrawal Failed', err.message || 'Unable to process request.');
    } finally {
      setSubmittingWithdraw(false);
    }
  };

  const myReferralsList = members.filter((m) => Number(m.level) === 1);
  const friendsReferralsList = members.filter((m) => Number(m.level) >= 2);
  const baseScopedList = referralScope === 'my' ? myReferralsList : friendsReferralsList;
  const scopedReferrals =
    referralScope === 'friends' && friendsLevelFilter !== 'all'
      ? baseScopedList.filter((m) => Number(m.level) === Number(friendsLevelFilter))
      : baseScopedList;

  const todayKey = new Date().toDateString();
  const todayReferralsCount = baseScopedList.filter((m) => {
    if (!m.joinedAt) return false;
    try {
      return new Date(m.joinedAt).toDateString() === todayKey;
    } catch {
      return false;
    }
  }).length;

  const pageSize = 6;
  const totalPages = Math.max(1, Math.ceil(scopedReferrals.length / pageSize));
  const safePage = Math.min(referralPage, totalPages);
  const pagedReferrals = scopedReferrals.slice((safePage - 1) * pageSize, safePage * pageSize);

  const progressPct = minAmt > 0 ? Math.min(100, Math.round((Number(overview.walletBalance || 0) / minAmt) * 100)) : 100;

  return (
    <View style={styles.container}>
      <UserHeader
        user={user}
        onNavigateToMessages={onNavigateToMessages}
        onNavigateToNotifications={onNavigateToNotifications}
        onNavigateToProfile={onNavigateToProfile}
        onNavigateToSettings={onNavigateToSettings}
        onLogout={onLogout}
      />

      {/* Top Back Row + Quick Wallet Pill */}
      <View style={styles.topHeaderStrip}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.75}>
          <Feather name="arrow-left" size={17} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.screenTitle}>Refer &amp; Earn</Text>
        <TouchableOpacity
          style={styles.walletHeaderPill}
          onPress={() => setActiveTopTab('rewards')}
          activeOpacity={0.85}
        >
          <Feather name="award" size={13} color="#FDE047" />
          <Text style={styles.walletHeaderText}>₹{Number(overview.walletBalance || 0).toFixed(0)}</Text>
        </TouchableOpacity>
      </View>

      {/* Curved Top Segment Tabs (REFER RULES | MY REWARDS | MY REFERRALS) */}
      <View style={styles.topTabsBar}>
        {[
          { key: 'rules', label: 'REFER RULES' },
          { key: 'rewards', label: 'MY REWARDS' },
          { key: 'referrals', label: 'MY REFERRALS' },
        ].map((tab) => {
          const isActive = activeTopTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.topTabBtn, isActive && styles.topTabBtnActive]}
              onPress={() => setActiveTopTab(tab.key)}
              activeOpacity={0.85}
            >
              <Text style={[styles.topTabText, isActive && styles.topTabTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            tintColor="#E9D5FF"
          />
        }
      >
        {/* ════════════ TAB 1: REFER RULES (Single Unified You -> L1..L5 Flowchart + Bonus Ticker) ════════════ */}
        {activeTopTab === 'rules' && (
          <>
            <LinearGradient
              colors={['#250859', '#3D0E8B', '#230656']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={styles.treeCard}
            >
              <Text style={styles.treeHeading}>HOW 5-LEVEL REFERRAL WORKS</Text>

              {/* Top Root: You */}
              <View style={styles.youNodeOuter}>
                <LinearGradient colors={['#9E04C3', '#5A2CE4']} style={styles.youNodeCircle}>
                  <Text style={styles.youNodeText}>You</Text>
                </LinearGradient>
              </View>
              <Text style={styles.youSubCaption}>Instant wallet bonus up to 5 levels</Text>

              {!!overview.invitedBy && (
                <View style={styles.invitedByPill}>
                  <Feather name="check-circle" size={12} color="#4ADE80" />
                  <Text style={styles.invitedByText}>
                    Invited by {overview.invitedBy.name} ({toNumericCode(overview.invitedBy.memberId, overview.invitedBy.id)})
                  </Text>
                </View>
              )}

              {/* Connector Stem down to Level 1..5 unified flow */}
              <View style={styles.chainStemTop} />

              <View style={styles.singleChainList}>
                {overview.levels.map((lvl, idx) => {
                  const st = LEVEL_STYLES[lvl.level] || LEVEL_STYLES[1];
                  const isLast = idx === overview.levels.length - 1;
                  return (
                    <View key={lvl.level} style={styles.chainStepWrap}>
                      <TouchableOpacity
                        style={styles.chainStepCard}
                        onPress={() => {
                          if (Number(lvl.level) === 1) {
                            setReferralScope('my');
                          } else {
                            setReferralScope('friends');
                            setFriendsLevelFilter(String(lvl.level));
                          }
                          setReferralPage(1);
                          setActiveTopTab('referrals');
                        }}
                        activeOpacity={0.85}
                      >
                        <View style={[styles.ruleLevelCircle, { backgroundColor: st.bg, borderColor: st.border }]}>
                          <Text style={[styles.ruleLevelLetter, { color: st.text }]}>L{lvl.level}</Text>
                        </View>

                        <View style={styles.chainStepInfo}>
                          <Text style={styles.chainStepTitle}>
                            Level {lvl.level} · {st.sub}
                          </Text>
                          <Text style={styles.ruleBulletSub}>
                            {lvl.membersCount} joined · Earned{' '}
                            <Text style={styles.greenHighlight}>₹{Number(lvl.earnedAmount || 0).toFixed(0)}</Text>
                          </Text>
                        </View>

                        <View style={styles.chainRewardPill}>
                          <Text style={styles.chainRewardText}>+₹{lvl.reward}</Text>
                          <Text style={styles.chainRewardSub}>per signup</Text>
                        </View>
                      </TouchableOpacity>

                      {!isLast && (
                        <View style={styles.chainConnectorBetween}>
                          <View style={styles.chainStemLine} />
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>

              <View style={styles.chainCutoffNote}>
                <Feather name="shield" size={12} color="#FDE047" />
                <Text style={styles.chainCutoffText}>
                  Commission credits strictly from Level 1 to Level 5 (Level 6+ = ₹0)
                </Text>
              </View>
            </LinearGradient>
          </>
        )}

        {/* ════════════ TAB 2: MY REWARDS (Wallet, Withdraw & Ledger) ════════════ */}
        {activeTopTab === 'rewards' && (
          <View style={styles.tabBodyStack}>
            <LinearGradient colors={['#420191', '#5A2CE4', '#9E04C3']} style={styles.walletCard}>
              <View style={styles.walletTopRow}>
                <Text style={styles.walletSmallLbl}>AVAILABLE WALLET BALANCE</Text>
                <View style={styles.pendingPill}>
                  <Text style={styles.pendingPillText}>
                    Pending: ₹{Number(overview.pendingWithdrawal || 0).toFixed(0)}
                  </Text>
                </View>
              </View>
              <Text style={styles.walletBigBalance}>₹{Number(overview.walletBalance || 0).toFixed(2)}</Text>
              <View style={styles.walletProgressTrack}>
                <View style={[styles.walletProgressFill, { width: `${progressPct}%` }]} />
              </View>
              <Text style={styles.walletHint}>
                Min: ₹{minAmt} (₹{withdrawStep} multiples) · {feePercent}% Fee · Earned: ₹{Number(overview.totalEarned || 0).toFixed(0)} · Paid: ₹{Number(overview.totalWithdrawn || 0).toFixed(0)}
              </Text>
              <TouchableOpacity style={styles.withdrawBtn} onPress={handleOpenWithdraw} activeOpacity={0.85}>
                <Feather name="arrow-up-right" size={16} color="#420191" />
                <Text style={styles.withdrawBtnText}>Withdraw Money (UPI / Bank)</Text>
              </TouchableOpacity>
            </LinearGradient>

            <View style={styles.darkCard}>
              <View style={styles.subTabsRow}>
                <TouchableOpacity
                  style={[styles.subTabBtn, rewardsSubTab === 'wallet' && styles.subTabBtnActive]}
                  onPress={() => setRewardsSubTab('wallet')}
                >
                  <Text style={[styles.subTabText, rewardsSubTab === 'wallet' && styles.subTabTextActive]}>
                    Wallet Ledger ({transactions.length})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.subTabBtn, rewardsSubTab === 'payouts' && styles.subTabBtnActive]}
                  onPress={() => setRewardsSubTab('payouts')}
                >
                  <Text style={[styles.subTabText, rewardsSubTab === 'payouts' && styles.subTabTextActive]}>
                    Withdrawals ({payouts.length})
                  </Text>
                </TouchableOpacity>
              </View>

              {loading ? (
                <ActivityIndicator size="small" color="#E9D5FF" style={{ marginVertical: 20 }} />
              ) : rewardsSubTab === 'wallet' ? (
                transactions.length > 0 ? (
                  transactions.map((tx) => {
                    const isDebit = tx.type === 'withdrawal';
                    return (
                      <View key={tx.id} style={styles.darkListRow}>
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text style={styles.darkRowTitle}>{tx.description || 'Wallet entry'}</Text>
                          <Text style={styles.darkRowSub}>
                            {formatDate(tx.created_at)} · Bal: ₹{Number(tx.balance_after).toFixed(2)}
                          </Text>
                        </View>
                        <Text style={[styles.darkAmt, { color: isDebit ? '#FDA4AF' : '#4ADE80' }]}>
                          {isDebit ? `-₹${Number(tx.amount).toFixed(0)}` : `+₹${Number(tx.amount).toFixed(0)}`}
                        </Text>
                      </View>
                    );
                  })
                ) : (
                  <Text style={styles.darkEmpty}>No wallet entries yet. Start inviting friends below!</Text>
                )
              ) : payouts.length > 0 ? (
                payouts.map((p) => {
                  const pFee = Number(p.processing_fee || 0);
                  const pNet = Number(p.net_amount ?? p.amount ?? 0);
                  return (
                    <View key={p.id} style={styles.darkListRow}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={styles.darkRowTitle}>
                          {p.method === 'upi' ? `UPI: ${p.upi_id}` : `Bank ••••${String(p.bank_account || '').slice(-4)}`}
                        </Text>
                        <Text style={styles.darkRowSub}>
                          {String(p.status).toUpperCase()} · {formatDate(p.created_at)}
                          {pFee > 0 ? ` · Fee (${p.fee_percent || 5}%): ₹${pFee.toFixed(0)} · Net: ₹${pNet.toFixed(0)}` : ''}
                          {p.utr_number ? ` · UTR: ${p.utr_number}` : ''}
                          {p.admin_note ? ` · ${p.admin_note}` : ''}
                        </Text>
                      </View>
                      <Text style={[styles.darkAmt, { color: '#FDE047' }]}>₹{Number(p.amount).toFixed(0)}</Text>
                    </View>
                  );
                })
              ) : (
                <Text style={styles.darkEmpty}>No withdrawal requests yet.</Text>
              )}
            </View>
          </View>
        )}

        {/* ════════════ TAB 3: MY REFERRALS (My Referrals / Friends Referrals + Gold Summary Cards + Table) ════════════ */}
        {activeTopTab === 'referrals' && (
          <View style={styles.referralsTabWrap}>
            {/* Sub-toggle Switch: My Referrals | Friends Referrals */}
            <View style={styles.scopeSwitchBar}>
              <TouchableOpacity
                style={[styles.scopeSwitchBtn, referralScope === 'my' && styles.scopeSwitchBtnActive]}
                onPress={() => {
                  setReferralScope('my');
                  setReferralPage(1);
                }}
                activeOpacity={0.85}
              >
                <Text style={[styles.scopeSwitchText, referralScope === 'my' && styles.scopeSwitchTextActive]}>
                  My Referrals
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.scopeSwitchBtn, referralScope === 'friends' && styles.scopeSwitchBtnActive]}
                onPress={() => {
                  setReferralScope('friends');
                  setFriendsLevelFilter('all');
                  setReferralPage(1);
                }}
                activeOpacity={0.85}
              >
                <Text style={[styles.scopeSwitchText, referralScope === 'friends' && styles.scopeSwitchTextActive]}>
                  Friends Referrals
                </Text>
              </TouchableOpacity>
            </View>

            {/* 2 Gold-Framed Summary Counter Cards */}
            <View style={styles.goldCountersRow}>
              <LinearGradient colors={['#2A0866', '#1A0443']} style={styles.goldCounterCard}>
                <Text style={styles.goldCounterLabel}>Total Referrals</Text>
                <Text style={styles.goldCounterValue}>{baseScopedList.length}</Text>
              </LinearGradient>
              <LinearGradient colors={['#2A0866', '#1A0443']} style={styles.goldCounterCard}>
                <Text style={styles.goldCounterLabel}>Today Referrals</Text>
                <Text style={styles.goldCounterValue}>{todayReferralsCount}</Text>
              </LinearGradient>
            </View>

            {/* Level Filter Chips when viewing Friends Referrals (Levels 2-5) */}
            {referralScope === 'friends' && (
              <View style={styles.filterRow}>
                {['all', '2', '3', '4', '5'].map((lvl) => (
                  <TouchableOpacity
                    key={lvl}
                    style={[styles.filterChip, friendsLevelFilter === lvl && styles.filterChipActive]}
                    onPress={() => {
                      setFriendsLevelFilter(lvl);
                      setReferralPage(1);
                    }}
                  >
                    <Text style={[styles.filterChipText, friendsLevelFilter === lvl && styles.filterChipTextActive]}>
                      {lvl === 'all' ? 'All (L2–L5)' : `Level ${lvl}`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Structured Table Card */}
            <View style={styles.refTableBox}>
              <LinearGradient
                colors={['#420191', '#5A2CE4']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.refTableHeader}
              >
                <Text style={[styles.refTh, { flex: 1.1 }]}>UID</Text>
                <Text style={[styles.refTh, { flex: 1.05 }]}>Refer Date</Text>
                <Text style={[styles.refTh, { flex: 0.9, textAlign: 'right' }]}>Total Cash</Text>
                <Text style={[styles.refTh, { flex: 0.85, textAlign: 'right' }]}>Details</Text>
              </LinearGradient>

              <View style={styles.refTableBody}>
                {loading ? (
                  <ActivityIndicator size="small" color="#E9D5FF" style={{ marginVertical: 30 }} />
                ) : pagedReferrals.length > 0 ? (
                  pagedReferrals.map((m) => (
                    <View key={`${m.id}-${m.level}`} style={styles.refTableRow}>
                      <Text style={[styles.refTd, { flex: 1.1, fontWeight: '700', color: '#FFFFFF' }]} numberOfLines={1}>
                        {toNumericCode(m.memberId, m.id)}
                      </Text>
                      <Text style={[styles.refTd, { flex: 1.05, color: '#DDD6FE' }]} numberOfLines={1}>
                        {formatDate(m.joinedAt)}
                      </Text>
                      <Text style={[styles.refTd, { flex: 0.9, textAlign: 'right', fontWeight: '800', color: '#4ADE80' }]}>
                        ₹{Number(m.commissionEarned || 0).toFixed(0)}
                      </Text>
                      <View style={{ flex: 0.85, alignItems: 'flex-end' }}>
                        <TouchableOpacity
                          style={styles.detailViewBtn}
                          onPress={() => setSelectedMember(m)}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.detailViewBtnText}>L{m.level} ›</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                ) : (
                  <View style={styles.refTableEmptyWrap}>
                    <Feather name="users" size={28} color="#8B5CF6" />
                    <Text style={styles.darkEmpty}>
                      {referralScope === 'my'
                        ? 'No direct referrals yet. Share your link below to earn ₹10 per signup!'
                        : 'No friends referrals (Level 2–5) yet.'}
                    </Text>
                  </View>
                )}
              </View>

              {/* Pagination Footer << 1/1 >> */}
              <View style={styles.paginationBar}>
                <TouchableOpacity
                  onPress={() => setReferralPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  style={[styles.pageArrowBtn, safePage <= 1 && { opacity: 0.4 }]}
                >
                  <Text style={styles.pageArrowText}>«</Text>
                </TouchableOpacity>
                <Text style={styles.pageIndicatorText}>
                  {safePage}/{totalPages}
                </Text>
                <TouchableOpacity
                  onPress={() => setReferralPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  style={[styles.pageArrowBtn, safePage >= totalPages && { opacity: 0.4 }]}
                >
                  <Text style={styles.pageArrowText}>»</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      {/* ════════════ STICKY BOTTOM SHARE DOCK (Matching Reference Bottom Bar in Fortaa Purple) ════════════ */}
      <LinearGradient
        colors={['#3A0C82', '#26065A']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.shareDock}
      >
        <View style={styles.shareDockHeader}>
          <Text style={styles.shareDockTitle}>Share your referral link &amp; start earning</Text>
          <TouchableOpacity onPress={handleCopyCode} activeOpacity={0.8} style={styles.codeBadgeBtn}>
            <Text style={styles.codeBadgeText}>{referralCode}</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.linkPillBox} onPress={handleCopyLink} activeOpacity={0.85}>
          <Text style={styles.linkPillText} numberOfLines={1}>
            {referralLink}
          </Text>
          <Feather name="copy" size={16} color="#E9D5FF" />
        </TouchableOpacity>

        {/* 4 Branded Icon Share Buttons */}
        <View style={styles.socialIconsRow}>
          <TouchableOpacity
            style={[styles.socialSqBtn, { backgroundColor: '#25D366' }]}
            onPress={() =>
              openExternalUrl(
                `https://api.whatsapp.com/send?text=${encodeURIComponent(shareMessage)}`,
                shareMessage
              )
            }
            activeOpacity={0.85}
          >
            <FontAwesome name="whatsapp" size={23} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.socialSqBtn, { backgroundColor: '#229ED9' }]}
            onPress={() =>
              openExternalUrl(
                `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent('Join my team on Fortaa!')}`,
                shareMessage
              )
            }
            activeOpacity={0.85}
          >
            <FontAwesome name="telegram" size={22} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.socialSqBtn, { backgroundColor: '#1877F2' }]}
            onPress={() =>
              openExternalUrl(
                `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(referralLink)}`,
                shareMessage
              )
            }
            activeOpacity={0.85}
          >
            <FontAwesome name="facebook" size={22} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.socialSqBtn, { backgroundColor: '#F59E0B' }]}
            onPress={handleShareNative}
            activeOpacity={0.85}
          >
            <Feather name="share" size={21} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <View style={styles.dockHelpRow}>
          <TouchableOpacity onPress={() => setEmailModalVisible(true)} activeOpacity={0.8}>
            <Text style={styles.dockHelpLink}>Invite via Email</Text>
          </TouchableOpacity>
          <Text style={styles.dockHelpDivider}>·</Text>
          <TouchableOpacity
            onPress={() => (onNavigateToSupport ? onNavigateToSupport() : handleShareNative())}
            activeOpacity={0.8}
          >
            <Text style={styles.dockHelpLink}>Need Help?</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {/* Email Invite Modal */}
      <Modal
        visible={emailModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEmailModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Send Email Invitation</Text>
              <TouchableOpacity onPress={() => setEmailModalVisible(false)}>
                <Feather name="x" size={20} color="#475569" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>
              We will email your Fortaa signup link ({referralCode}) directly to your friend.
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Enter friend's email address..."
              keyboardType="email-address"
              autoCapitalize="none"
              value={inviteEmail}
              onChangeText={setInviteEmail}
            />
            <TouchableOpacity
              style={[styles.modalSubmitBtn, sendingEmail && { opacity: 0.6 }]}
              onPress={handleSendEmailInvite}
              disabled={sendingEmail}
            >
              <Text style={styles.modalSubmitText}>
                {sendingEmail ? 'Sending...' : 'Send Invite Email'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Withdraw Modal */}
      <Modal
        visible={withdrawModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setWithdrawModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Withdraw Money</Text>
              <TouchableOpacity onPress={() => setWithdrawModalVisible(false)}>
                <Feather name="x" size={20} color="#475569" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>
              Available: ₹{Number(overview.walletBalance || 0).toFixed(2)} · Min: ₹{minAmt} (₹{withdrawStep} multiples)
            </Text>

            <View style={styles.methodRow}>
              <TouchableOpacity
                style={[styles.methodBtn, withdrawMethod === 'upi' && styles.methodBtnActive]}
                onPress={() => setWithdrawMethod('upi')}
              >
                <Text style={[styles.methodBtnText, withdrawMethod === 'upi' && styles.methodBtnTextActive]}>
                  UPI Transfer
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.methodBtn, withdrawMethod === 'bank' && styles.methodBtnActive]}
                onPress={() => setWithdrawMethod('bank')}
              >
                <Text style={[styles.methodBtnText, withdrawMethod === 'bank' && styles.methodBtnTextActive]}>
                  Bank Account
                </Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.modalInput}
              placeholder={`Amount (multiples of ₹${withdrawStep}, e.g. 200, 400)`}
              keyboardType="numeric"
              value={withdrawAmount}
              onChangeText={setWithdrawAmount}
            />

            <View style={styles.quickAmtsRow}>
              {[200, 400, 600, 1000].map((preset) => (
                <TouchableOpacity
                  key={preset}
                  style={styles.quickAmtChip}
                  onPress={() => setWithdrawAmount(String(preset))}
                >
                  <Text style={styles.quickAmtText}>₹{preset}</Text>
                </TouchableOpacity>
              ))}
              {Math.floor(Number(overview.walletBalance || 0) / withdrawStep) * withdrawStep >= minAmt && (
                <TouchableOpacity
                  style={styles.quickAmtChip}
                  onPress={() =>
                    setWithdrawAmount(
                      String(Math.floor(Number(overview.walletBalance || 0) / withdrawStep) * withdrawStep)
                    )
                  }
                >
                  <Text style={styles.quickAmtText}>Max</Text>
                </TouchableOpacity>
              )}
            </View>

            {(() => {
              const previewAmt = Number(withdrawAmount || 0);
              if (!previewAmt || isNaN(previewAmt) || previewAmt <= 0) return null;
              const isValidMultiple =
                previewAmt >= minAmt &&
                Math.round(previewAmt * 100) % (withdrawStep * 100) === 0;
              const fee = Math.round(previewAmt * (feePercent / 100) * 100) / 100;
              const net = Math.round((previewAmt - fee) * 100) / 100;
              return (
                <View style={styles.feeBreakdownBox}>
                  {!isValidMultiple && (
                    <Text style={styles.feeWarningText}>
                      Only multiples of ₹{withdrawStep} allowed (₹200, ₹400, ₹600...)
                    </Text>
                  )}
                  <View style={styles.feeBreakdownRow}>
                    <Text style={styles.feeRowLabel}>Withdrawal Amount</Text>
                    <Text style={styles.feeRowVal}>₹{previewAmt.toFixed(2)}</Text>
                  </View>
                  <View style={styles.feeBreakdownRow}>
                    <Text style={styles.feeRowLabel}>Processing Fee ({feePercent}%)</Text>
                    <Text style={styles.feeRowDeduct}>-₹{fee.toFixed(2)}</Text>
                  </View>
                  <View style={[styles.feeBreakdownRow, styles.feeBreakdownNetRow]}>
                    <Text style={styles.feeNetLabel}>Net Payout You Receive</Text>
                    <Text style={styles.feeNetVal}>₹{net.toFixed(2)}</Text>
                  </View>
                </View>
              );
            })()}

            {withdrawMethod === 'upi' ? (
              <TextInput
                style={styles.modalInput}
                placeholder="Enter UPI ID (e.g. name@okaxis)"
                autoCapitalize="none"
                value={upiId}
                onChangeText={setUpiId}
              />
            ) : (
              <>
                <TextInput
                  style={styles.modalInput}
                  placeholder="Account Holder Name"
                  value={accountHolder}
                  onChangeText={setAccountHolder}
                />
                <TextInput
                  style={styles.modalInput}
                  placeholder="Bank Account Number"
                  keyboardType="numeric"
                  value={bankAccount}
                  onChangeText={setBankAccount}
                />
                <TextInput
                  style={styles.modalInput}
                  placeholder="IFSC Code"
                  autoCapitalize="characters"
                  value={ifscCode}
                  onChangeText={(t) => setIfscCode(t.toUpperCase())}
                />
              </>
            )}

            <TouchableOpacity
              style={[styles.modalSubmitBtn, submittingWithdraw && { opacity: 0.6 }]}
              onPress={handleSubmitWithdraw}
              disabled={submittingWithdraw}
            >
              <Text style={styles.modalSubmitText}>
                {submittingWithdraw ? 'Submitting...' : 'Submit Withdrawal Request'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Referral Member Details Modal */}
      <Modal
        visible={Boolean(selectedMember)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedMember(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Referral Details</Text>
              <TouchableOpacity onPress={() => setSelectedMember(null)}>
                <Feather name="x" size={20} color="#475569" />
              </TouchableOpacity>
            </View>
            {selectedMember && (
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 16, fontWeight: '800', color: '#1E1B4B' }}>
                  {selectedMember.name}
                </Text>
                <Text style={{ fontSize: 13, color: '#475569' }}>
                  UID / Referral Code: <Text style={{ fontWeight: '700', color: '#5321E8' }}>{toNumericCode(selectedMember.memberId, selectedMember.id)}</Text>
                </Text>
                <Text style={{ fontSize: 13, color: '#475569' }}>
                  Level: <Text style={{ fontWeight: '700' }}>Level {selectedMember.level}</Text> · Role: {selectedMember.designation}
                </Text>
                <Text style={{ fontSize: 13, color: '#475569' }}>
                  Joined Date: {formatDate(selectedMember.joinedAt)}
                </Text>
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#059669' }}>
                  Commission Earned: +₹{Number(selectedMember.commissionEarned || 0).toFixed(2)}
                </Text>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#160438' },
  topHeaderStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#25075A',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(167, 139, 250, 0.25)',
  },
  backBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  screenTitle: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  walletHeaderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#420191',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  walletHeaderText: { fontSize: 12.5, fontWeight: '800', color: '#FDE047' },
  topTabsBar: {
    flexDirection: 'row',
    backgroundColor: '#2D096B',
    marginHorizontal: 12,
    marginTop: 10,
    borderRadius: 16,
    padding: 4,
    borderWidth: 1,
    borderColor: '#6D28D9',
  },
  topTabBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTabBtnActive: {
    backgroundColor: '#7C3AED',
    borderWidth: 1,
    borderColor: '#C4B5FD',
  },
  topTabText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#C4B5FD',
    textAlign: 'center',
    lineHeight: 13,
  },
  topTabTextActive: { color: '#FFFFFF', fontWeight: '800' },
  scrollView: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 16,
    gap: 10,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
  },

  /* Pyramid Tree Card */
  treeCard: {
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderWidth: 1.5,
    borderColor: '#7C3AED',
    alignItems: 'center',
  },
  treeHeading: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.9,
    color: '#FDE047',
    marginBottom: 10,
  },
  youNodeOuter: {
    padding: 2,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  youNodeCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  youNodeText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  youSubCaption: {
    fontSize: 11.5,
    color: '#DDD6FE',
    fontWeight: '600',
    marginTop: 6,
  },
  invitedByPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.35)',
  },
  invitedByText: { fontSize: 11, color: '#E9D5FF', fontWeight: '600' },
  chainStemTop: { width: 2, height: 12, backgroundColor: '#F59E0B', marginTop: 8 },
  singleChainList: { width: '100%' },
  chainStepWrap: { width: '100%', alignItems: 'center' },
  chainStepCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#220654',
    borderWidth: 1.5,
    borderColor: '#D97706',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 11,
    gap: 10,
  },
  chainStepInfo: { flex: 1, minWidth: 0 },
  chainStepTitle: { fontSize: 13, fontWeight: '800', color: '#FFFFFF', marginBottom: 2 },
  chainRewardPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.5)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    minWidth: 68,
  },
  chainRewardText: { fontSize: 14.5, fontWeight: '900', color: '#FDE047' },
  chainRewardSub: { fontSize: 9.5, fontWeight: '700', color: '#DDD6FE' },
  chainConnectorBetween: { alignItems: 'center', justifyContent: 'center', height: 12 },
  chainStemLine: { width: 2, height: '100%', backgroundColor: '#F59E0B' },
  chainCutoffNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
    borderWidth: 1,
    borderColor: 'rgba(216, 180, 254, 0.32)',
  },
  chainCutoffText: { fontSize: 11, fontWeight: '700', color: '#E9D5FF', flexShrink: 1 },
  ruleLevelCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleLevelLetter: { fontSize: 12, fontWeight: '800' },
  ruleYouCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleYouText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  ruleRightBullets: { flex: 1, gap: 4 },
  bulletRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F59E0B',
  },
  ruleBulletText: { fontSize: 11.5, color: '#FFFFFF', fontWeight: '600', flex: 1 },
  ruleBulletSub: { fontSize: 11, color: '#DDD6FE', flex: 1 },
  goldHighlight: { color: '#FDE047', fontWeight: '800' },
  greenHighlight: { color: '#4ADE80', fontWeight: '800' },

  /* Ribbon Ticker Card */
  bonusTickerCard: {
    backgroundColor: '#220652',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingBottom: 12,
    paddingTop: 18,
    marginTop: 8,
    gap: 8,
  },
  ribbonWrap: {
    position: 'absolute',
    top: -12,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  ribbonPill: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  ribbonText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
  tickerRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  tickerAvatar: { width: 28, height: 28, borderRadius: 14 },
  tickerAvatarFallback: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#5A2CE4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickerAvatarText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
  tickerText: { flex: 1, fontSize: 11.5, color: '#EDE9FE', lineHeight: 16 },
  tickerUser: { fontWeight: '700', color: '#FFFFFF' },

  /* Rewards / Referrals / Leaderboard Cards */
  tabBodyStack: { gap: 10 },
  walletCard: { borderRadius: 16, padding: 16, gap: 9, borderWidth: 1, borderColor: '#8B5CF6' },
  walletTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  walletSmallLbl: { fontSize: 10.5, fontWeight: '700', color: '#E9D5FF', letterSpacing: 0.6 },
  pendingPill: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pendingPillText: { fontSize: 10.5, fontWeight: '700', color: '#FFFFFF' },
  walletBigBalance: { fontSize: 30, fontWeight: '800', color: '#FFFFFF' },
  walletProgressTrack: { height: 7, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden' },
  walletProgressFill: { height: '100%', backgroundColor: '#FDE047', borderRadius: 999 },
  walletHint: { fontSize: 11.5, color: '#EDE9FE' },
  withdrawBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 11,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 2,
  },
  withdrawBtnText: { fontSize: 13.5, fontWeight: '800', color: '#420191' },

  darkCard: {
    backgroundColor: '#240758',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#6D28D9',
    gap: 10,
  },
  darkCardTitle: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  darkCardSub: { fontSize: 12, color: '#C4B5FD', marginTop: -6 },
  teamHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  subTabsRow: { flexDirection: 'row', gap: 8 },
  subTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
  },
  subTabBtnActive: { backgroundColor: '#7C3AED' },
  subTabText: { fontSize: 12, fontWeight: '700', color: '#C4B5FD' },
  subTabTextActive: { color: '#FFFFFF' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(196,181,253,0.3)',
  },
  filterChipActive: { backgroundColor: '#7C3AED', borderColor: '#FFFFFF' },
  filterChipText: { fontSize: 11.5, fontWeight: '700', color: '#DDD6FE' },
  filterChipTextActive: { color: '#FFFFFF' },
  darkListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: 'rgba(196, 181, 253, 0.16)',
  },
  darkRowTitle: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },
  darkRowSub: { fontSize: 11, color: '#C4B5FD', marginTop: 1 },
  darkAmt: { fontSize: 14, fontWeight: '800' },
  darkEmpty: { fontSize: 12.5, color: '#DDD6FE', textAlign: 'center', paddingVertical: 18 },
  memberLeft: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1 },
  memberAvatar: { width: 34, height: 34, borderRadius: 17 },
  memberAvatarFallback: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },

  /* My Referrals Tab (Gold Summary Cards + Table + Pagination) */
  referralsTabWrap: { gap: 10 },
  scopeSwitchBar: {
    flexDirection: 'row',
    backgroundColor: '#1E0548',
    borderRadius: 999,
    padding: 3,
    borderWidth: 1,
    borderColor: '#6D28D9',
  },
  scopeSwitchBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 999,
    alignItems: 'center',
  },
  scopeSwitchBtnActive: {
    backgroundColor: '#7C3AED',
  },
  scopeSwitchText: { fontSize: 12.5, fontWeight: '700', color: '#C4B5FD' },
  scopeSwitchTextActive: { color: '#FFFFFF', fontWeight: '800' },
  goldCountersRow: { flexDirection: 'row', gap: 10 },
  goldCounterCard: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#F59E0B',
    gap: 4,
  },
  goldCounterLabel: { fontSize: 12, fontWeight: '800', color: '#FDE047' },
  goldCounterValue: { fontSize: 22, fontWeight: '900', color: '#FFFFFF' },
  refTableBox: {
    backgroundColor: '#210650',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#7C3AED',
    overflow: 'hidden',
  },
  refTableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  refTh: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
  refTableBody: { minHeight: 160, paddingHorizontal: 12, paddingVertical: 4 },
  refTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(196, 181, 253, 0.14)',
  },
  refTd: { fontSize: 12 },
  detailViewBtn: {
    backgroundColor: 'rgba(124, 58, 237, 0.35)',
    borderWidth: 1,
    borderColor: '#A78BFA',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  detailViewBtnText: { fontSize: 11, fontWeight: '800', color: '#FDE047' },
  refTableEmptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 34,
    gap: 8,
  },
  paginationBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(196, 181, 253, 0.16)',
  },
  pageArrowBtn: { paddingHorizontal: 10, paddingVertical: 2 },
  pageArrowText: { fontSize: 16, fontWeight: '900', color: '#4ADE80' },
  pageIndicatorText: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },

  /* Bottom Sticky Share Dock */
  shareDock: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 14,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1.5,
    borderTopColor: '#8B5CF6',
    gap: 8,
  },
  shareDockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  shareDockTitle: { fontSize: 13, fontWeight: '700', color: '#FFFFFF', flex: 1 },
  codeBadgeBtn: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: '#C4B5FD',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  codeBadgeText: { fontSize: 11, fontWeight: '800', color: '#FDE047', letterSpacing: 0.6 },
  linkPillBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(10, 3, 28, 0.55)',
    borderWidth: 1,
    borderColor: '#7C3AED',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    gap: 8,
  },
  linkPillText: { flex: 1, fontSize: 12, color: '#EDE9FE' },
  socialIconsRow: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
    marginTop: 2,
  },
  socialSqBtn: {
    width: 44,
    height: 44,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockHelpRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  dockHelpLink: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FDE047',
    textDecorationLine: 'underline',
  },
  dockHelpDivider: { color: '#C4B5FD', fontSize: 12 },

  /* Modals */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 18, gap: 12 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#1E1B4B' },
  modalSub: { fontSize: 12.5, color: '#64748B' },
  methodRow: { flexDirection: 'row', gap: 8 },
  methodBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  methodBtnActive: { backgroundColor: '#EDE9FE', borderWidth: 1, borderColor: '#5A2CE4' },
  methodBtnText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  methodBtnTextActive: { color: '#4C1D95', fontWeight: '700' },
  modalInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    color: '#1E293B',
  },
  quickAmtsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  quickAmtChip: {
    borderWidth: 1,
    borderColor: '#DDD6FE',
    backgroundColor: '#F5F3FF',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  quickAmtText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#5A2CE4',
  },
  feeBreakdownBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
    gap: 5,
  },
  feeWarningText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#B45309',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  feeBreakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  feeRowLabel: { fontSize: 12.5, color: '#475569' },
  feeRowVal: { fontSize: 12.5, fontWeight: '700', color: '#1E293B' },
  feeRowDeduct: { fontSize: 12.5, fontWeight: '700', color: '#B91C1C' },
  feeBreakdownNetRow: {
    borderTopWidth: 1,
    borderTopColor: '#CBD5E1',
    paddingTop: 5,
    marginTop: 2,
  },
  feeNetLabel: { fontSize: 13, fontWeight: '800', color: '#1E1B4B' },
  feeNetVal: { fontSize: 14.5, fontWeight: '800', color: '#059669' },
  modalSubmitBtn: {
    backgroundColor: '#5321E8',
    borderRadius: 11,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  modalSubmitText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '700' },
});
