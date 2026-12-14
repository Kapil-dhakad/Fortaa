import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { FiX, FiGift, FiCheck, FiCheckCircle, FiXCircle, FiSave, FiRefreshCw } from 'react-icons/fi';
import {
  fetchAdminReferralSummary,
  updateAdminPayoutStatus,
  syncAdminPayoutStatus,
  updateAdminReferralConfig,
} from '../../services/referral.service';

export default function AdminReferralPayoutsModal({ isOpen, onClose }) {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({
    totalCommissionsPaid: 0,
    totalUsersWithSponsor: 0,
    pendingPayoutCount: 0,
    pendingPayoutAmount: 0,
    minWithdrawal: 200,
    withdrawalMultiple: 200,
    processingFeePercent: 5,
    autoPayoutEnabled: false,
    razorpayXConfigured: false,
    gatewayMode: 'unconfigured',
  });
  const [levels, setLevels] = useState([]);
  const [minWithdrawal, setMinWithdrawal] = useState('200');
  const [autoPayoutEnabled, setAutoPayoutEnabled] = useState(false);
  const [payouts, setPayouts] = useState([]);
  const [savingConfig, setSavingConfig] = useState(false);
  const [busyPayoutId, setBusyPayoutId] = useState(null);

  const refreshSummary = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminReferralSummary();
      setSummary(data.summary || {});
      setLevels(data.levels || []);
      setMinWithdrawal(String(data.summary?.minWithdrawal || data.levels?.[0]?.min_withdrawal || 200));
      setAutoPayoutEnabled(Boolean(data.summary?.autoPayoutEnabled));
      setPayouts(data.payouts || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load referral summary');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetchAdminReferralSummary()
      .then((data) => {
        if (cancelled) return;
        setSummary(data.summary || {});
        setLevels(data.levels || []);
        setMinWithdrawal(String(data.summary?.minWithdrawal || data.levels?.[0]?.min_withdrawal || 200));
        setAutoPayoutEnabled(Boolean(data.summary?.autoPayoutEnabled));
        setPayouts(data.payouts || []);
      })
      .catch((err) => {
        if (!cancelled) toast.error(err.message || 'Failed to load referral summary');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    const minVal = Number(minWithdrawal || 200);
    if (isNaN(minVal) || minVal < 200 || minVal % 200 !== 0) {
      toast.error('Minimum withdrawal must be a multiple of ₹200 (min ₹200).');
      return;
    }
    setSavingConfig(true);
    try {
      await updateAdminReferralConfig(levels, minVal, autoPayoutEnabled);
      toast.success('5-Level commission settings saved!');
      await refreshSummary();
    } catch (err) {
      toast.error(err.message || 'Failed to save configuration');
    } finally {
      setSavingConfig(false);
    }
  };

  const handlePayoutAction = async (payoutId, status) => {
    setBusyPayoutId(payoutId);
    try {
      const res = await updateAdminPayoutStatus(payoutId, status);
      toast.success(res.message);
      await refreshSummary();
    } catch (err) {
      toast.error(err.message || 'Action failed');
    } finally {
      setBusyPayoutId(null);
    }
  };

  const handleSyncPayout = async (payoutId) => {
    setBusyPayoutId(payoutId);
    try {
      const res = await syncAdminPayoutStatus(payoutId);
      toast.success(res.message);
      await refreshSummary();
    } catch (err) {
      toast.error(err.message || 'Sync failed');
    } finally {
      setBusyPayoutId(null);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.6)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 10000,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: '#FFFFFF',
          width: '100%',
          maxWidth: 860,
          maxHeight: '88vh',
          borderRadius: 18,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 24px 48px rgba(0,0,0,0.22)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: '18px 22px',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: '#EDE9FE',
                color: '#5A2CE4',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FiGift size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#1E1B4B' }}>
                Refer &amp; Earn Commission &amp; Payouts
              </h3>
              <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>
                Manage 5-level commission amounts and user withdrawal requests
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              border: 'none',
              background: '#F1F5F9',
              width: 34,
              height: 34,
              borderRadius: 8,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <FiX size={18} />
          </button>
        </div>

        <div style={{ padding: 22, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Summary Stats */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
            <div style={{ background: '#F5F3FF', padding: 14, borderRadius: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#6D28D9' }}>COMMISSIONS CREDITED</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#1E1B4B' }}>
                ₹{Number(summary.totalCommissionsPaid || 0).toFixed(0)}
              </div>
            </div>
            <div style={{ background: '#ECFDF5', padding: 14, borderRadius: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#047857' }}>REFERRED USERS</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#065F46' }}>
                {summary.totalUsersWithSponsor || 0}
              </div>
            </div>
            <div style={{ background: '#FEF3C7', padding: 14, borderRadius: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#92400E' }}>PENDING PAYOUTS</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#78350F' }}>
                {summary.pendingPayoutCount || 0} (₹{Number(summary.pendingPayoutAmount || 0).toFixed(0)})
              </div>
            </div>
          </div>

          {/* 5-Level Config Editor */}
          <form
            onSubmit={handleSaveConfig}
            style={{
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: 14,
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <strong style={{ fontSize: 14, color: '#1E1B4B' }}>5-Level Commission Amounts (₹)</strong>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <label style={{ fontSize: 12.5, color: '#475569', fontWeight: 600 }}>
                  Min Withdraw (₹200 multiples · 5% fee):
                </label>
                <input
                  type="number"
                  min="200"
                  step="200"
                  value={minWithdrawal}
                  onChange={(e) => setMinWithdrawal(e.target.value)}
                  style={{ width: 88, padding: '5px 8px', borderRadius: 8, border: '1px solid #CBD5E1' }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
              {levels.map((lvl) => (
                <div key={lvl.level} style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: 10 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#5A2CE4', marginBottom: 4 }}>
                    Level {lvl.level}
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={lvl.amount}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLevels((prev) =>
                        prev.map((item) => (item.level === lvl.level ? { ...item, amount: val } : item))
                      );
                    }}
                    style={{ width: '100%', padding: '6px 8px', borderRadius: 8, border: '1px solid #CBD5E1', boxSizing: 'border-box' }}
                  />
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={autoPayoutEnabled}
                  onChange={(e) => setAutoPayoutEnabled(e.target.checked)}
                />
                <span>
                  Instant Auto-Payout via RazorpayX{' '}
                  <span style={{ color: summary.razorpayXConfigured ? '#059669' : '#B45309', fontWeight: 700 }}>
                    ({summary.razorpayXConfigured ? `RazorpayX ${String(summary.gatewayMode || 'test').toUpperCase()} Active` : 'Manual Mode — set RAZORPAYX_ACCOUNT_NUMBER to enable'})
                  </span>
                </span>
              </label>
              <button
                type="submit"
                disabled={savingConfig}
                style={{
                  border: 'none',
                  background: '#5A2CE4',
                  color: '#FFFFFF',
                  padding: '8px 16px',
                  borderRadius: 9,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <FiSave size={14} />
                <span>{savingConfig ? 'Saving...' : 'Save Commission Rates'}</span>
              </button>
            </div>
          </form>

          {/* Payout Requests Table */}
          <div>
            <h4 style={{ margin: '0 0 10px', fontSize: 15, color: '#1E1B4B' }}>
              User Withdrawal Requests ({payouts.length})
            </h4>
            {loading ? (
              <div style={{ padding: 20, color: '#64748B' }}>Loading...</div>
            ) : payouts.length === 0 ? (
              <div style={{ padding: 20, background: '#F8FAFC', borderRadius: 12, color: '#64748B', textAlign: 'center' }}>
                No withdrawal requests yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {payouts.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      border: '1px solid #E2E8F0',
                      borderRadius: 12,
                      padding: 14,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#1E1B4B' }}>
                        {p.user_name} ({p.user_member_id || 'Fortaa'}) — Requested ₹{Number(p.amount).toFixed(2)}
                        {Number(p.processing_fee || 0) > 0 && (
                          <span style={{ color: '#059669', marginLeft: 8 }}>
                            · Net Pay: ₹{Number(p.net_amount ?? p.amount).toFixed(2)}
                          </span>
                        )}
                      </div>
                      {Number(p.processing_fee || 0) > 0 && (
                        <div style={{ fontSize: 12, color: '#B45309', fontWeight: 600, marginTop: 2 }}>
                          Processing Fee ({p.fee_percent || 5}%): -₹{Number(p.processing_fee).toFixed(2)}
                        </div>
                      )}
                      <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                        {p.method === 'upi'
                          ? `UPI: ${p.upi_id}`
                          : `Bank: ${p.account_holder} | A/C: ${p.bank_account} | IFSC: ${p.ifsc_code}`}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }}>
                        Status: <strong style={{ textTransform: 'uppercase' }}>{p.status}</strong>
                        {p.gateway_provider ? ` · Via ${p.gateway_provider.toUpperCase()}` : ''}
                        {p.utr_number ? ` · UTR: ${p.utr_number}` : ''} · {p.user_email}
                      </div>
                      {p.admin_note && (
                        <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>Note: {p.admin_note}</div>
                      )}
                    </div>

                    {p.status === 'processing' && p.gateway_payout_id && (
                      <button
                        type="button"
                        disabled={busyPayoutId === p.id}
                        onClick={() => handleSyncPayout(p.id)}
                        style={{
                          border: '1px solid #C4B5FD',
                          background: '#F5F3FF',
                          color: '#5A2CE4',
                          padding: '6px 11px',
                          borderRadius: 8,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        <FiRefreshCw size={13} /> Sync Status
                      </button>
                    )}

                    {(p.status === 'pending' || p.status === 'approved') && (
                      <div style={{ display: 'flex', gap: 8 }}>
                        {p.status === 'pending' && (
                          <button
                            type="button"
                            disabled={busyPayoutId === p.id}
                            onClick={() => handlePayoutAction(p.id, 'approved')}
                            style={{
                              border: '1px solid #93C5FD',
                              background: '#EFF6FF',
                              color: '#1D4ED8',
                              padding: '6px 10px',
                              borderRadius: 8,
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <FiCheck size={13} /> Approve
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyPayoutId === p.id}
                          onClick={() => handlePayoutAction(p.id, 'paid')}
                          style={{
                            border: 'none',
                            background: '#059669',
                            color: '#FFFFFF',
                            padding: '6px 11px',
                            borderRadius: 8,
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <FiCheckCircle size={13} /> Mark Paid
                        </button>
                        <button
                          type="button"
                          disabled={busyPayoutId === p.id}
                          onClick={() => handlePayoutAction(p.id, 'rejected')}
                          style={{
                            border: '1px solid #FECACA',
                            background: '#FEF2F2',
                            color: '#B91C1C',
                            padding: '6px 10px',
                            borderRadius: 8,
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <FiXCircle size={13} /> Reject &amp; Refund
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
