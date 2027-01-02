import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  FiX,
  FiTrendingUp,
  FiSliders,
  FiLayers,
  FiSave,
  FiPlus,
  FiTrash2,
  FiEye,
  FiMousePointer,
  FiPercent,
  FiExternalLink,
  FiUpload,
  FiShield,
  FiCheckCircle,
  FiXCircle,
  FiPauseCircle,
} from 'react-icons/fi';
import {
  fetchAdminAdsOverview,
  updateAdminAdConfig,
  createAdminSponsoredCampaign,
  updateAdminSponsoredCampaign,
  deleteAdminSponsoredCampaign,
  fetchAdminSelfServeOverview,
  moderateSelfServeCampaign,
  moderateAdvertiserKyc,
} from '../../services/ads.service';
import { uploadSingleImage } from '../../services/upload.service';

const OFFICIAL_GOOGLE_TEST_IDS = {
  admobAndroidAppId: 'ca-app-pub-3940256099942544~3347511713',
  admobAndroidFeedUnitId: 'ca-app-pub-3940256099942544/2247696110',
  admobAndroidStoryUnitId: 'ca-app-pub-3940256099942544/2247696110',
  admobAndroidInterstitialUnitId: 'ca-app-pub-3940256099942544/1033173712',
  admobIosAppId: 'ca-app-pub-3940256099942544~1458002511',
  admobIosFeedUnitId: 'ca-app-pub-3940256099942544/3986624511',
  admobIosStoryUnitId: 'ca-app-pub-3940256099942544/3986624511',
  admobIosInterstitialUnitId: 'ca-app-pub-3940256099942544/4411468910',
};

const EMPTY_CAMPAIGN_FORM = {
  title: '',
  headline: '',
  description: '',
  advertiserName: '',
  advertiserBadge: 'Sponsored',
  mediaUrl: '',
  ctaText: 'Learn More',
  targetUrl: '/promotions',
  placement: 'both',
  platform: 'all',
  priority: 15,
};

export default function AdminAdManagerModal({ isOpen, onClose }) {
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'google' | 'campaigns'
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [creatingCampaign, setCreatingCampaign] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  const [config, setConfig] = useState({
    adsEnabled: true,
    testMode: true,
    webAdsEnabled: true,
    mobileAdsEnabled: true,
    feedAdInterval: 6,
    storyAdInterval: 3,
    storyAdCooldownSec: 60,
    storyAdMode: 'hybrid',
    adsenseClientId: 'ca-pub-9796115667009347',
    adsenseFeedSlotId: '',
    adsenseFeedLayoutKey: '',
    adsenseSidebarSlotId: '',
    ...OFFICIAL_GOOGLE_TEST_IDS,
  });

  const [analytics, setAnalytics] = useState({
    totalImpressions: 0,
    totalClicks: 0,
    ctrPercent: 0,
    last7DaysImpressions: 0,
    byPlacement: [],
    bySource: [],
  });

  const [campaigns, setCampaigns] = useState([]);
  const [newCampaign, setNewCampaign] = useState(EMPTY_CAMPAIGN_FORM);
  const [selfServeCampaigns, setSelfServeCampaigns] = useState([]);
  const [advertiserProfiles, setAdvertiserProfiles] = useState([]);
  const [selfServeMetrics, setSelfServeMetrics] = useState({ gross_ad_revenue: 0, total_refunds: 0 });
  const [rejectDraft, setRejectDraft] = useState({ id: null, reason: '' });
  const [loadError, setLoadError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [data, ssData] = await Promise.all([
        fetchAdminAdsOverview(),
        fetchAdminSelfServeOverview().catch((e) => ({ success: false, message: e?.message || 'Auth error' })),
      ]);
      if (data.config) setConfig((prev) => ({ ...prev, ...data.config }));
      if (data.analytics) setAnalytics(data.analytics);
      setCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
      if (ssData?.success) {
        setSelfServeCampaigns(ssData.campaigns || []);
        setAdvertiserProfiles(ssData.advertiserProfiles || []);
        setSelfServeMetrics(ssData.metrics || { gross_ad_revenue: 0, total_refunds: 0 });
      } else if (ssData?.message) {
        setLoadError(ssData.message);
      }
    } catch (err) {
      const msg = err?.message || 'Failed to load Ad Monetization data';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    loadOverview();
  }, [isOpen, loadOverview]);

  if (!isOpen) return null;

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await updateAdminAdConfig(config);
      if (res.config) setConfig((prev) => ({ ...prev, ...res.config }));
      toast.success('AdMob & AdSense configuration saved!');
    } catch (err) {
      toast.error(err.message || 'Failed to save configuration');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleApplyTestIds = () => {
    setConfig((prev) => ({
      ...prev,
      testMode: true,
      ...OFFICIAL_GOOGLE_TEST_IDS,
    }));
    toast.success('Loaded official Google AdMob Test IDs! Remember to click Save.');
  };

  const handleUploadBannerImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingMedia(true);
    try {
      const url = await uploadSingleImage(file, 'ads');
      if (url) {
        setNewCampaign((prev) => ({ ...prev, mediaUrl: url }));
        toast.success('Ad creative uploaded!');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to upload image');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleCreateCampaign = async (e) => {
    e.preventDefault();
    if (!newCampaign.title.trim() || !newCampaign.advertiserName.trim()) {
      toast.error('Title and Advertiser Name are required');
      return;
    }
    setCreatingCampaign(true);
    try {
      await createAdminSponsoredCampaign(newCampaign);
      toast.success('Sponsored ad campaign created!');
      setNewCampaign(EMPTY_CAMPAIGN_FORM);
      await loadOverview();
    } catch (err) {
      toast.error(err.message || 'Failed to create campaign');
    } finally {
      setCreatingCampaign(false);
    }
  };

  const handleToggleCampaign = async (camp) => {
    try {
      await updateAdminSponsoredCampaign(camp.id, { isActive: !camp.is_active });
      toast.success(camp.is_active ? 'Campaign paused' : 'Campaign activated');
      await loadOverview();
    } catch (err) {
      toast.error(err.message || 'Failed to toggle campaign');
    }
  };

  const handleDeleteCampaign = async (id) => {
    try {
      await deleteAdminSponsoredCampaign(id);
      toast.success('Campaign deleted');
      await loadOverview();
    } catch (err) {
      toast.error(err.message || 'Failed to delete campaign');
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.62)',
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
          maxWidth: 960,
          maxHeight: '90vh',
          borderRadius: 20,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 24px 48px rgba(0,0,0,0.24)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 22px',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(135deg, #2D0B78, #5A2CE4)',
            color: '#FFFFFF',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                background: 'rgba(255,255,255,0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FiTrendingUp size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                Google Ads &amp; Monetization Control Center
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: 12, opacity: 0.85 }}>
                Manage Google AdMob (Mobile), AdSense (Web), Frequency &amp; Sponsored Stories/Feed
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: 999,
                background: !config.adsEnabled
                  ? 'rgba(239,68,68,0.25)'
                  : config.testMode
                  ? 'rgba(245,158,11,0.28)'
                  : 'rgba(16,185,129,0.28)',
                color: '#FFFFFF',
                border: '1px solid rgba(255,255,255,0.3)',
              }}
            >
              {!config.adsEnabled
                ? 'ADS OFF'
                : config.testMode
                ? 'TEST MODE (SAFE)'
                : 'PRODUCTION LIVE'}
            </span>
            <button
              type="button"
              onClick={onClose}
              style={{
                border: 'none',
                background: 'rgba(255,255,255,0.18)',
                color: '#FFFFFF',
                width: 34,
                height: 34,
                borderRadius: '50%',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FiX size={18} />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          style={{
            display: 'flex',
            gap: 8,
            padding: '10px 22px',
            background: '#F8FAFC',
            borderBottom: '1px solid #E2E8F0',
          }}
        >
          {[
            { id: 'overview', label: 'Analytics & Health', icon: <FiTrendingUp size={14} /> },
            { id: 'google', label: 'Google AdMob & AdSense', icon: <FiSliders size={14} /> },
            {
              id: 'campaigns',
              label: `Sponsored Feed & Story Ads (${campaigns.length})`,
              icon: <FiLayers size={14} />,
            },
            {
              id: 'moderation',
              label: `Ad Review Queue (${selfServeCampaigns.filter((c) => c.status === 'PENDING_REVIEW').length})`,
              icon: <FiShield size={14} />,
            },
            {
              id: 'kyc',
              label: `KYC Queue (${advertiserProfiles.filter((p) => p.kyc_status === 'pending').length})`,
              icon: <FiCheckCircle size={14} />,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '8px 14px',
                borderRadius: 10,
                border: activeTab === tab.id ? '1px solid #5A2CE4' : '1px solid transparent',
                background: activeTab === tab.id ? '#EFEAFF' : 'transparent',
                color: activeTab === tab.id ? '#4C1D95' : '#475569',
                fontWeight: 700,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div style={{ padding: 22, overflowY: 'auto', flex: 1 }}>
          {loadError && (
            <div
              style={{
                marginBottom: 14,
                padding: '10px 14px',
                borderRadius: 10,
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#B91C1C',
                fontSize: 13,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <span>
                {loadError} (Please re-login at Admin Login if your admin token expired or a user session is active in another tab.)
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={loadOverview}
                  style={{ padding: '5px 10px', borderRadius: 7, border: '1px solid #FCA5A5', background: '#FFFFFF', color: '#B91C1C', fontWeight: 700, cursor: 'pointer' }}
                >
                  Retry
                </button>
                <a
                  href="/admin/login"
                  onClick={() => {
                    localStorage.removeItem('fortaa_admin');
                    localStorage.removeItem('fortaa_admin_token');
                  }}
                  style={{ padding: '5px 10px', borderRadius: 7, background: '#DC2626', color: '#FFFFFF', fontWeight: 700, textDecoration: 'none' }}
                >
                  Re-Login Admin
                </a>
              </div>
            </div>
          )}
          {loading ? (
            <p style={{ textAlign: 'center', padding: 40, color: '#64748B' }}>
              Loading Monetization settings &amp; analytics...
            </p>
          ) : activeTab === 'overview' ? (
            <div>
              {/* KPI Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                  gap: 14,
                  marginBottom: 20,
                }}
              >
                <div style={cardStyle}>
                  <div style={kpiLabelStyle}>
                    <FiEye /> Total Ad Impressions
                  </div>
                  <div style={kpiValueStyle}>{analytics.totalImpressions || 0}</div>
                  <div style={kpiSubStyle}>Last 7 days: {analytics.last7DaysImpressions || 0}</div>
                </div>
                <div style={cardStyle}>
                  <div style={kpiLabelStyle}>
                    <FiMousePointer /> Total Ad Clicks
                  </div>
                  <div style={kpiValueStyle}>{analytics.totalClicks || 0}</div>
                  <div style={kpiSubStyle}>Across Feed, Stories &amp; Sidebar</div>
                </div>
                <div style={cardStyle}>
                  <div style={kpiLabelStyle}>
                    <FiPercent /> Average CTR
                  </div>
                  <div style={{ ...kpiValueStyle, color: '#059669' }}>
                    {analytics.ctrPercent || 0}%
                  </div>
                  <div style={kpiSubStyle}>Clicks / Impressions ratio</div>
                </div>
                <div style={cardStyle}>
                  <div style={kpiLabelStyle}>
                    <FiShield /> Policy &amp; Cooldown
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: '#1E293B', marginTop: 6 }}>
                    Feed: 1/{config.feedAdInterval} · Story: 1/{config.storyAdInterval}
                  </div>
                  <div style={kpiSubStyle}>
                    Story cooldown: {config.storyAdCooldownSec}s
                  </div>
                </div>
              </div>

              {/* Placement & Source Breakdown */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: 16,
                  marginBottom: 20,
                }}
              >
                <div style={sectionBoxStyle}>
                  <h4 style={sectionHeadingStyle}>Performance by Placement</h4>
                  {(analytics.byPlacement || []).length === 0 ? (
                    <p style={{ margin: 0, fontSize: 13, color: '#64748B' }}>
                      No tracked impressions yet. Browse the Feed or Stories to generate test events.
                    </p>
                  ) : (
                    analytics.byPlacement.map((row) => (
                      <div key={row.placement} style={rowStatStyle}>
                        <span style={{ textTransform: 'capitalize', fontWeight: 700 }}>
                          {row.placement}
                        </span>
                        <span style={{ fontSize: 13, color: '#475569' }}>
                          {row.impressions} views · {row.clicks} clicks
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div style={sectionBoxStyle}>
                  <h4 style={sectionHeadingStyle}>Verification Files (Google Crawlers)</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <a
                      href="/ads.txt"
                      target="_blank"
                      rel="noreferrer"
                      style={verificationLinkStyle}
                    >
                      <span>Open live /ads.txt (Google AdSense)</span>
                      <FiExternalLink size={14} />
                    </a>
                    <a
                      href="/app-ads.txt"
                      target="_blank"
                      rel="noreferrer"
                      style={verificationLinkStyle}
                    >
                      <span>Open live /app-ads.txt (Google AdMob)</span>
                      <FiExternalLink size={14} />
                    </a>
                  </div>
                  <p style={{ margin: '10px 0 0', fontSize: 12, color: '#64748B', lineHeight: 1.5 }}>
                    Save your production Publisher ID (`ca-pub-...`) in the Google AdMob &amp; AdSense
                    tab and these endpoints automatically serve your live verification records.
                  </p>
                </div>
              </div>
            </div>
          ) : activeTab === 'google' ? (
            <form onSubmit={handleSaveConfig}>
              {/* Master Controls */}
              <div style={{ ...sectionBoxStyle, marginBottom: 16 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 10,
                    marginBottom: 12,
                  }}
                >
                  <h4 style={{ ...sectionHeadingStyle, margin: 0 }}>
                    Global Kill-Switches &amp; Frequency Control
                  </h4>
                  <button
                    type="button"
                    onClick={handleApplyTestIds}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 8,
                      border: '1px solid #C4B5FD',
                      background: '#F5F3FF',
                      color: '#5B21B6',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Auto-Fill Official Google Test IDs
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                    gap: 12,
                    marginBottom: 16,
                  }}
                >
                  {[
                    { key: 'adsEnabled', label: 'Master Ads Enabled' },
                    { key: 'testMode', label: 'Test Mode (Safe Local Testing)' },
                    { key: 'webAdsEnabled', label: 'Web Feed & Sidebar Ads' },
                    { key: 'mobileAdsEnabled', label: 'Mobile App AdMob Ads' },
                  ].map((item) => (
                    <label
                      key={item.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '10px 12px',
                        borderRadius: 10,
                        border: '1px solid #E2E8F0',
                        background: config[item.key] ? '#F5F3FF' : '#F8FAFC',
                        cursor: 'pointer',
                        fontSize: 13,
                        fontWeight: 600,
                        color: '#1E293B',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(config[item.key])}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, [item.key]: e.target.checked }))
                        }
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                    gap: 12,
                  }}
                >
                  <div>
                    <label style={fieldLabelStyle}>Feed Ad Interval (every N posts)</label>
                    <input
                      type="number"
                      min={2}
                      max={30}
                      value={config.feedAdInterval}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, feedAdInterval: e.target.value }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>Story Ad Interval (every N users)</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={config.storyAdInterval}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, storyAdInterval: e.target.value }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>Story Ad Cooldown (seconds)</label>
                    <input
                      type="number"
                      min={10}
                      max={600}
                      value={config.storyAdCooldownSec}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, storyAdCooldownSec: e.target.value }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>Mobile Story Ad Strategy</label>
                    <select
                      value={config.storyAdMode}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, storyAdMode: e.target.value }))
                      }
                      style={inputStyle}
                    >
                      <option value="hybrid">Hybrid (Native Slide + Interstitial)</option>
                      <option value="native_slide">Insta-Style Native Story Slide Only</option>
                      <option value="interstitial">AdMob Interstitial Only</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Google AdSense (Web) */}
              <div style={{ ...sectionBoxStyle, marginBottom: 16 }}>
                <h4 style={sectionHeadingStyle}>Google AdSense (Website - fortaa.com)</h4>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: 12,
                  }}
                >
                  <div>
                    <label style={fieldLabelStyle}>AdSense Publisher ID (ca-pub-...)</label>
                    <input
                      type="text"
                      placeholder="ca-pub-xxxxxxxxxxxxxxxx"
                      value={config.adsenseClientId}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, adsenseClientId: e.target.value }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>In-Feed Ad Slot ID</label>
                    <input
                      type="text"
                      placeholder="1234567890"
                      value={config.adsenseFeedSlotId}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, adsenseFeedSlotId: e.target.value }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>In-Feed Layout Key (Optional)</label>
                    <input
                      type="text"
                      placeholder="-fb+5w+4e-db+86"
                      value={config.adsenseFeedLayoutKey}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, adsenseFeedLayoutKey: e.target.value }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>Right Sidebar Slot ID</label>
                    <input
                      type="text"
                      placeholder="0987654321"
                      value={config.adsenseSidebarSlotId}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, adsenseSidebarSlotId: e.target.value }))
                      }
                      style={inputStyle}
                    />
                  </div>
                </div>
              </div>

              {/* Google AdMob (Mobile App) */}
              <div style={{ ...sectionBoxStyle, marginBottom: 16 }}>
                <h4 style={sectionHeadingStyle}>Google AdMob (Android &amp; iOS App)</h4>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: 12,
                  }}
                >
                  <div>
                    <label style={fieldLabelStyle}>Android App ID</label>
                    <input
                      type="text"
                      value={config.admobAndroidAppId}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, admobAndroidAppId: e.target.value }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>Android Feed Native Unit ID</label>
                    <input
                      type="text"
                      placeholder="ca-app-pub-.../..."
                      value={config.admobAndroidFeedUnitId}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          admobAndroidFeedUnitId: e.target.value,
                        }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>Android Story Native Unit ID</label>
                    <input
                      type="text"
                      placeholder="ca-app-pub-.../..."
                      value={config.admobAndroidStoryUnitId}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          admobAndroidStoryUnitId: e.target.value,
                        }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>Android Story Interstitial Unit ID</label>
                    <input
                      type="text"
                      placeholder="ca-app-pub-.../..."
                      value={config.admobAndroidInterstitialUnitId}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          admobAndroidInterstitialUnitId: e.target.value,
                        }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>iOS App ID</label>
                    <input
                      type="text"
                      value={config.admobIosAppId}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, admobIosAppId: e.target.value }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>iOS Feed Native Unit ID</label>
                    <input
                      type="text"
                      placeholder="ca-app-pub-.../..."
                      value={config.admobIosFeedUnitId}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, admobIosFeedUnitId: e.target.value }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>iOS Story Native Unit ID</label>
                    <input
                      type="text"
                      placeholder="ca-app-pub-.../..."
                      value={config.admobIosStoryUnitId}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, admobIosStoryUnitId: e.target.value }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>iOS Story Interstitial Unit ID</label>
                    <input
                      type="text"
                      placeholder="ca-app-pub-.../..."
                      value={config.admobIosInterstitialUnitId}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          admobIosInterstitialUnitId: e.target.value,
                        }))
                      }
                      style={inputStyle}
                    />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="submit"
                  disabled={savingConfig}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '10px 20px',
                    borderRadius: 10,
                    border: 'none',
                    background: 'linear-gradient(135deg, #5A2CE4, #7C3AED)',
                    color: '#FFFFFF',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: savingConfig ? 'wait' : 'pointer',
                  }}
                >
                  <FiSave size={15} />
                  {savingConfig ? 'Saving Config...' : 'Save Ad Configuration'}
                </button>
              </div>
            </form>
          ) : activeTab === 'campaigns' ? (
            <div>
              {/* Create New Sponsored Campaign */}
              <form onSubmit={handleCreateCampaign} style={{ ...sectionBoxStyle, marginBottom: 18 }}>
                <h4 style={sectionHeadingStyle}>
                  Create Sponsored Feed / Story Ad Campaign (Direct or Test Preview)
                </h4>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                    gap: 12,
                  }}
                >
                  <div>
                    <label style={fieldLabelStyle}>Campaign Title *</label>
                    <input
                      type="text"
                      placeholder="e.g. Wellness Summit 2026"
                      value={newCampaign.title}
                      onChange={(e) =>
                        setNewCampaign((prev) => ({ ...prev, title: e.target.value }))
                      }
                      style={inputStyle}
                      required
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>Advertiser Name *</label>
                    <input
                      type="text"
                      placeholder="e.g. Fortaa Partner Brand"
                      value={newCampaign.advertiserName}
                      onChange={(e) =>
                        setNewCampaign((prev) => ({ ...prev, advertiserName: e.target.value }))
                      }
                      style={inputStyle}
                      required
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>Headline (Shown on Card/Story)</label>
                    <input
                      type="text"
                      placeholder="Short attention-grabbing headline"
                      value={newCampaign.headline}
                      onChange={(e) =>
                        setNewCampaign((prev) => ({ ...prev, headline: e.target.value }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>Target URL *</label>
                    <input
                      type="text"
                      placeholder="https://... or /promotions"
                      value={newCampaign.targetUrl}
                      onChange={(e) =>
                        setNewCampaign((prev) => ({ ...prev, targetUrl: e.target.value }))
                      }
                      style={inputStyle}
                      required
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>CTA Button Text</label>
                    <input
                      type="text"
                      placeholder="Learn More / Join Now"
                      value={newCampaign.ctaText}
                      onChange={(e) =>
                        setNewCampaign((prev) => ({ ...prev, ctaText: e.target.value }))
                      }
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>Placement</label>
                    <select
                      value={newCampaign.placement}
                      onChange={(e) =>
                        setNewCampaign((prev) => ({ ...prev, placement: e.target.value }))
                      }
                      style={inputStyle}
                    >
                      <option value="both">Feed + Stories (Both)</option>
                      <option value="feed">Feed Only</option>
                      <option value="story">Stories Only</option>
                    </select>
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>Platform</label>
                    <select
                      value={newCampaign.platform}
                      onChange={(e) =>
                        setNewCampaign((prev) => ({ ...prev, platform: e.target.value }))
                      }
                      style={inputStyle}
                    >
                      <option value="all">Web + Mobile App</option>
                      <option value="web">Web Only</option>
                      <option value="mobile">Mobile App Only</option>
                    </select>
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>Creative Image URL (or Upload)</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="text"
                        placeholder="https://..."
                        value={newCampaign.mediaUrl}
                        onChange={(e) =>
                          setNewCampaign((prev) => ({ ...prev, mediaUrl: e.target.value }))
                        }
                        style={inputStyle}
                      />
                      <label
                        style={{
                          padding: '8px 10px',
                          borderRadius: 8,
                          border: '1px solid #CBD5E1',
                          background: '#F1F5F9',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                        title="Upload image"
                      >
                        <FiUpload size={14} />
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={handleUploadBannerImage}
                          disabled={uploadingMedia}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: 10 }}>
                  <label style={fieldLabelStyle}>Description / Copy</label>
                  <textarea
                    rows={2}
                    placeholder="Short ad copy shown below the headline..."
                    value={newCampaign.description}
                    onChange={(e) =>
                      setNewCampaign((prev) => ({ ...prev, description: e.target.value }))
                    }
                    style={{ ...inputStyle, resize: 'vertical' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                  <button
                    type="submit"
                    disabled={creatingCampaign || uploadingMedia}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '9px 18px',
                      borderRadius: 10,
                      border: 'none',
                      background: '#059669',
                      color: '#FFFFFF',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <FiPlus size={15} />
                    {creatingCampaign ? 'Creating...' : 'Launch Sponsored Ad'}
                  </button>
                </div>
              </form>

              {/* Campaigns List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {campaigns.map((camp) => {
                  const ctr =
                    camp.impressions_count > 0
                      ? ((camp.clicks_count / camp.impressions_count) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <div
                      key={camp.id}
                      style={{
                        border: '1px solid #E2E8F0',
                        borderRadius: 12,
                        padding: 14,
                        background: camp.is_active ? '#FFFFFF' : '#F8FAFC',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 230 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 14, color: '#0F172A' }}>{camp.title}</strong>
                          <span style={badgeStyle(camp.is_active ? '#DCFCE7' : '#E2E8F0', camp.is_active ? '#166534' : '#475569')}>
                            {camp.is_active ? 'ACTIVE' : 'PAUSED'}
                          </span>
                          <span style={badgeStyle('#EDE9FE', '#5B21B6')}>
                            {camp.placement} · {camp.platform}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
                          Advertiser: <b>{camp.advertiser_name}</b> · CTA: <b>{camp.cta_text}</b> · Link:{' '}
                          <code>{camp.target_url}</code>
                        </div>
                        <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>
                          Views: <b>{camp.impressions_count || 0}</b> · Clicks:{' '}
                          <b>{camp.clicks_count || 0}</b> · CTR: <b>{ctr}%</b>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                          type="button"
                          onClick={() => handleToggleCampaign(camp)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 8,
                            border: '1px solid #CBD5E1',
                            background: '#FFFFFF',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                            color: '#1E293B',
                          }}
                        >
                          {camp.is_active ? 'Pause' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCampaign(camp.id)}
                          style={{
                            padding: '6px 10px',
                            borderRadius: 8,
                            border: '1px solid #FECACA',
                            background: '#FEF2F2',
                            color: '#DC2626',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                          }}
                          title="Delete campaign"
                        >
                          <FiTrash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : activeTab === 'moderation' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: 16, color: '#0F172A' }}>
                    Self-Serve Fortaa Ads Moderation Queue
                  </h4>
                  <span style={{ fontSize: 12.5, color: '#64748B' }}>
                    Gross Revenue: ₹{Number(selfServeMetrics.gross_ad_revenue || 0).toFixed(0)} · Auto-Refunds: ₹{Number(selfServeMetrics.total_refunds || 0).toFixed(0)}
                  </span>
                </div>
              </div>

              {selfServeCampaigns.length === 0 ? (
                <div style={cardStyle}>No self-serve advertiser campaigns submitted yet.</div>
              ) : (
                selfServeCampaigns.map((c) => (
                  <div key={c.id} style={cardStyle}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                      <div>
                        <strong style={{ fontSize: 15, color: '#111A45' }}>{c.headline}</strong>
                        <div style={{ fontSize: 12, color: '#64748B', marginTop: 3 }}>
                          By {c.business_name || c.owner_name} ({c.owner_email}) · {c.advertiser_category} · Format: {c.ad_format} · Budget: ₹{c.total_budget_inr}
                        </div>
                        {c.body_copy && (
                          <p style={{ margin: '6px 0 0', fontSize: 13, color: '#334155' }}>{c.body_copy}</p>
                        )}
                      </div>
                      <span style={badgeStyle(c.status === 'ACTIVE' ? '#DCFCE7' : c.status === 'REJECTED' ? '#FEE2E2' : '#FEF3C7', c.status === 'ACTIVE' ? '#15803D' : c.status === 'REJECTED' ? '#B91C1C' : '#B45309')}>
                        {c.status}
                      </span>
                    </div>

                    {rejectDraft.id === c.id && (
                      <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <input
                          type="text"
                          style={{ ...inputStyle, flex: 1, minWidth: 200 }}
                          placeholder="Mandatory rejection reason (e.g. misleading claim, low-res media)"
                          value={rejectDraft.reason}
                          onChange={(e) => setRejectDraft({ id: c.id, reason: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            if (!rejectDraft.reason.trim()) {
                              toast.error('Please enter rejection reason');
                              return;
                            }
                            const res = await moderateSelfServeCampaign(c.id, {
                              action: 'REJECTED',
                              reason: rejectDraft.reason,
                            });
                            if (res?.success) {
                              toast.success('Campaign rejected & refunded to Ad Wallet');
                              setRejectDraft({ id: null, reason: '' });
                              loadOverview();
                            } else {
                              toast.error(res?.message || 'Reject failed');
                            }
                          }}
                          style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#DC2626', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}
                        >
                          Confirm Reject
                        </button>
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                      {c.status !== 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await moderateSelfServeCampaign(c.id, { action: 'APPROVED' });
                            if (res?.success) {
                              toast.success('Campaign approved & live on Feeds!');
                              loadOverview();
                            } else {
                              toast.error(res?.message || 'Approve failed');
                            }
                          }}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 12px', borderRadius: 8, border: 'none', background: '#16A34A', color: '#FFF', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                        >
                          <FiCheckCircle size={13} /> Approve &amp; Go Live
                        </button>
                      )}
                      {c.status !== 'REJECTED' && (
                        <button
                          type="button"
                          onClick={() => setRejectDraft({ id: c.id, reason: '' })}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 12px', borderRadius: 8, border: '1px solid #FCA5A5', background: '#FEF2F2', color: '#B91C1C', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                        >
                          <FiXCircle size={13} /> Reject &amp; Refund
                        </button>
                      )}
                      {c.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await moderateSelfServeCampaign(c.id, {
                              action: 'PAUSED',
                              reason: 'Paused by Admin Compliance',
                            });
                            if (res?.success) {
                              toast.success('Campaign paused');
                              loadOverview();
                            }
                          }}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 12px', borderRadius: 8, border: '1px solid #CBD5E1', background: '#F8FAFC', color: '#334155', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                        >
                          <FiPauseCircle size={13} /> Pause
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h4 style={{ margin: 0, fontSize: 16, color: '#0F172A' }}>
                Advertiser KYC &amp; Compliance Profiles ({advertiserProfiles.length})
              </h4>
              {advertiserProfiles.length === 0 ? (
                <div style={cardStyle}>No advertiser KYC submissions yet.</div>
              ) : (
                advertiserProfiles.map((prof) => (
                  <div key={prof.id} style={cardStyle}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                      <div>
                        <strong style={{ fontSize: 14.5 }}>{prof.business_name}</strong>
                        <div style={{ fontSize: 12, color: '#64748B' }}>
                          {prof.owner_name} ({prof.owner_email}) · {prof.category} ({prof.verification_level})
                        </div>
                        <div style={{ fontSize: 12, color: '#475569', marginTop: 3 }}>
                          GST/Reg: <strong>{prof.gst_or_reg_number || 'N/A'}</strong> · Risk Disclosure:{' '}
                          <strong>{prof.risk_disclosure_accepted ? 'Accepted' : 'No'}</strong> · Wallet: ₹{prof.wallet_balance}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span style={badgeStyle(prof.kyc_status === 'approved' ? '#DCFCE7' : prof.kyc_status === 'rejected' ? '#FEE2E2' : '#FEF3C7', prof.kyc_status === 'approved' ? '#15803D' : prof.kyc_status === 'rejected' ? '#B91C1C' : '#B45309')}>
                          {prof.kyc_status}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await moderateAdvertiserKyc(prof.id, { kycStatus: 'approved' });
                            toast.success('KYC Approved');
                            loadOverview();
                          }}
                          style={{ padding: '6px 10px', borderRadius: 8, border: 'none', background: '#16A34A', color: '#FFF', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await moderateAdvertiserKyc(prof.id, { kycStatus: 'rejected', reviewNote: 'Invalid proof' });
                            toast.success('KYC Rejected');
                            loadOverview();
                          }}
                          style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #FCA5A5', background: '#FEF2F2', color: '#B91C1C', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const cardStyle = {
  background: '#FFFFFF',
  border: '1px solid #E2E8F0',
  borderRadius: 14,
  padding: 14,
};

const kpiLabelStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  fontSize: 12,
  fontWeight: 700,
  color: '#64748B',
};

const kpiValueStyle = {
  fontSize: 24,
  fontWeight: 800,
  color: '#1E293B',
  marginTop: 6,
};

const kpiSubStyle = {
  fontSize: 11,
  color: '#94A3B8',
  marginTop: 2,
};

const sectionBoxStyle = {
  background: '#FFFFFF',
  border: '1px solid #E2E8F0',
  borderRadius: 14,
  padding: 16,
};

const sectionHeadingStyle = {
  margin: '0 0 12px',
  fontSize: 14,
  fontWeight: 800,
  color: '#0F172A',
};

const fieldLabelStyle = {
  display: 'block',
  fontSize: 12,
  fontWeight: 700,
  color: '#475569',
  marginBottom: 4,
};

const inputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '8px 10px',
  borderRadius: 8,
  border: '1px solid #CBD5E1',
  fontSize: 13,
  color: '#0F172A',
  background: '#FFFFFF',
};

const rowStatStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '8px 0',
  borderBottom: '1px dashed #E2E8F0',
  fontSize: 13,
};

const verificationLinkStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '9px 12px',
  borderRadius: 8,
  border: '1px solid #E2E8F0',
  background: '#F8FAFC',
  color: '#4C1D95',
  fontSize: 12,
  fontWeight: 700,
  textDecoration: 'none',
};

function badgeStyle(bg, color) {
  return {
    fontSize: 10,
    fontWeight: 800,
    padding: '2px 8px',
    borderRadius: 999,
    background: bg,
    color,
    textTransform: 'uppercase',
  };
}
