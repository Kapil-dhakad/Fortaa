import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FiPlus,
  FiShield,
  FiTrendingUp,
  FiEye,
  FiMousePointer,
  FiCheck,
  FiUpload,
  FiArrowRight,
  FiArrowLeft,
  FiAlertTriangle,
  FiCreditCard,
  FiPause,
  FiPlay,
  FiCopy,
  FiRefreshCw,
  FiImage,
  FiLayers,
  FiMonitor,
} from 'react-icons/fi';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import WebAdSlotCard from '../../components/ads/WebAdSlotCard';
import {
  fetchPublicAdConfig,
  fetchAdPackagesMeta,
  fetchMyAdvertiserOverview,
  submitAdvertiserKyc,
  saveAdCampaignDraft,
  checkoutAdCampaign,
  controlAdCampaign,
  topUpAdWallet,
} from '../../services/ads.service';
import { uploadSingleImage, uploadSingleVideo } from '../../services/upload.service';
import './PromotionsPage.css';

const OBJECTIVES = [
  { id: 'brand_awareness', title: 'Brand Awareness', desc: 'Maximize reach across Fortaa leaders & feeds' },
  { id: 'website_visits', title: 'Website Visits', desc: 'Drive traffic to your website or landing page' },
  { id: 'whatsapp_leads', title: 'WhatsApp Leads', desc: 'Get direct WhatsApp inquiries from prospects' },
  { id: 'app_installs', title: 'App Installs', desc: 'Promote your Android/iOS mobile app' },
];

const CTA_OPTIONS = ['Learn More', 'WhatsApp Now', 'Join Webinar', 'Shop Now', 'Register Now', 'Install App'];

const PLACEMENT_OPTIONS = [
  { id: 'home_feed', label: 'Home Feed' },
  { id: 'promotions_feed', label: 'Promotions Feed' },
  { id: 'reels', label: 'Reels Vertical Feed' },
  { id: 'services', label: 'Services & Marketplace' },
];

const BANNED_CLAIM_REGEX =
  /(guaranteed\s+income|100%\s*guaranteed\s*(profit|return|earning)|double\s+your\s+money|risk[\s-]*free\s+returns?|get\s+rich\s+quick)/i;

export default function PromotionsPage() {
  const [searchParams] = useSearchParams();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [activeSection, setActiveSection] = useState('overview'); // overview | create | kyc | wallet
  const [loading, setLoading] = useState(true);

  // Backend Data
  const [meta, setMeta] = useState({ categories: [], packages: [], formats: [], rates: { cpmInr: 60, cpcInr: 4 } });
  const [overview, setOverview] = useState({
    advertiserProfile: null,
    walletBalance: 0,
    transactions: [],
    campaigns: [],
    summary: { platformReachUsers: 2500, totalImpressions: 0, totalClicks: 0, avgCtr: 0, totalSpendInr: 0 },
  });
  const [adBundle, setAdBundle] = useState({ config: null, campaigns: [] });

  // Wallet top-up state
  const [topUpAmount, setTopUpAmount] = useState(1000);
  const [toppingUp, setToppingUp] = useState(false);

  // KYC form state
  const [kycForm, setKycForm] = useState({
    businessName: '',
    category: 'Product Brands',
    gstOrRegNumber: '',
    websiteUrl: '',
    docProofUrl: '',
    riskDisclosureAccepted: false,
  });
  const [savingKyc, setSavingKyc] = useState(false);

  // 5-Step Campaign Wizard State
  const [wizardStep, setWizardStep] = useState(1);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [savingCampaign, setSavingCampaign] = useState(false);
  const [wizard, setWizard] = useState({
    id: null,
    boostedPostId: null,
    objective: 'brand_awareness',
    advertiserCategory: 'Product Brands',
    adFormat: 'native_feed',
    headline: '',
    bodyCopy: '',
    ctaLabel: 'Learn More',
    destinationUrl: '',
    whatsappNumber: '',
    mediaUrls: [],
    targetingLocation: 'Pan-India',
    targetingRoles: ['Team Leaders', 'Entrepreneurs'],
    placements: ['home_feed', 'promotions_feed'],
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    runContinuous: false,
    budgetType: 'fixed_package',
    pricingModel: 'fixed',
    packageId: 'starter_boost',
    dailyBudgetInr: 500,
    totalBudgetInr: 499,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [metaRes, ovRes, pubAds] = await Promise.all([
      fetchAdPackagesMeta(),
      fetchMyAdvertiserOverview(),
      fetchPublicAdConfig('web'),
    ]);
    if (metaRes?.success) setMeta(metaRes);
    if (ovRes?.success) {
      setOverview(ovRes);
      if (ovRes.advertiserProfile) {
        setKycForm((prev) => ({
          ...prev,
          businessName: ovRes.advertiserProfile.business_name || prev.businessName,
          category: ovRes.advertiserProfile.category || prev.category,
          gstOrRegNumber: ovRes.advertiserProfile.gst_or_reg_number || '',
          websiteUrl: ovRes.advertiserProfile.website_url || '',
          docProofUrl: ovRes.advertiserProfile.doc_proof_url || '',
          riskDisclosureAccepted: Boolean(ovRes.advertiserProfile.risk_disclosure_accepted),
        }));
      }
    }
    if (pubAds?.config) setAdBundle(pubAds);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Handle "Boost Post" deep link (?boostPostId=...&boostText=...&boostMedia=...)
  useEffect(() => {
    const boostPostId = searchParams.get('boostPostId');
    if (boostPostId) {
      const boostText = searchParams.get('boostText') || '';
      const boostMedia = searchParams.get('boostMedia') || '';
      setWizard((w) => ({
        ...w,
        boostedPostId: Number(boostPostId) || null,
        headline: boostText.slice(0, 80) || 'Boosted Fortaa Post',
        bodyCopy: boostText,
        mediaUrls: boostMedia ? [boostMedia] : w.mediaUrls,
      }));
      setActiveSection('create');
      setWizardStep(1);
    }
  }, [searchParams]);

  const isStrictCategory = ['MLM Companies', 'Crypto & Trading'].includes(wizard.advertiserCategory);
  const kycStrictNeeded = ['MLM Companies', 'Crypto & Trading'].includes(kycForm.category);

  const selectedPkg = useMemo(
    () => (meta.packages || []).find((p) => p.id === wizard.packageId),
    [meta.packages, wizard.packageId]
  );

  const effectiveTotalBudget = useMemo(() => {
    if (wizard.pricingModel === 'fixed' && selectedPkg) return selectedPkg.priceInr;
    return Math.max(100, Number(wizard.totalBudgetInr) || Number(wizard.dailyBudgetInr) || 499);
  }, [wizard.pricingModel, selectedPkg, wizard.totalBudgetInr, wizard.dailyBudgetInr]);

  const liveEstimates = useMemo(() => {
    if (wizard.pricingModel === 'fixed' && selectedPkg) {
      return { reach: selectedPkg.estimatedReach, clicks: selectedPkg.estimatedClicks };
    }
    if (wizard.pricingModel === 'cpc') {
      const clicks = Math.round(effectiveTotalBudget / (meta.rates?.cpcInr || 4));
      return { reach: clicks * 28, clicks };
    }
    const reach = Math.round((effectiveTotalBudget / (meta.rates?.cpmInr || 60)) * 1000);
    return { reach, clicks: Math.round(reach * 0.032) };
  }, [wizard.pricingModel, selectedPkg, effectiveTotalBudget, meta.rates]);

  const bannedMatch = `${wizard.headline} ${wizard.bodyCopy}`.match(BANNED_CLAIM_REGEX);

  const handleCreativeUpload = async (files) => {
    if (!files || files.length === 0) return;
    setUploadingMedia(true);
    try {
      const uploadedList = [];
      for (const file of Array.from(files).slice(0, wizard.adFormat === 'carousel' ? 5 : 1)) {
        const isVid = file.type?.startsWith('video/');
        const res = isVid
          ? await uploadSingleVideo(file, 'posts')
          : await uploadSingleImage(file, 'posts');
        const url = res?.url || res?.imageUrl || res?.videoUrl || res;
        if (typeof url === 'string' && url) uploadedList.push(url);
      }
      if (uploadedList.length > 0) {
        setWizard((w) => ({
          ...w,
          mediaUrls: w.adFormat === 'carousel' ? [...w.mediaUrls, ...uploadedList].slice(0, 5) : [uploadedList[0]],
        }));
        toast.success('Creative uploaded!');
      }
    } catch {
      toast.error('Upload failed');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleSaveKyc = async (e) => {
    e.preventDefault();
    setSavingKyc(true);
    const res = await submitAdvertiserKyc(kycForm);
    setSavingKyc(false);
    if (!res?.success) {
      toast.error(res?.message || 'Failed to submit KYC');
      return;
    }
    toast.success(res.message || 'Verification saved!');
    await loadAll();
    setActiveSection('overview');
  };

  const handleTopUp = async (mode = 'sandbox') => {
    setToppingUp(true);
    const res = await topUpAdWallet({ amountInr: topUpAmount, mode, returnUrl: window.location.href });
    setToppingUp(false);
    if (!res?.success) {
      toast.error(res?.message || 'Top-up failed');
      return;
    }
    if (res.checkoutUrl && !res.credited) {
      window.location.href = res.checkoutUrl;
      return;
    }
    toast.success(res.message || 'Wallet credited!');
    loadAll();
  };

  const handleWizardNext = async () => {
    if (wizardStep === 3) {
      if (!wizard.headline.trim()) {
        toast.error('Please enter an Ad Headline.');
        return;
      }
      if (bannedMatch) {
        toast.error(`Please remove prohibited claim: "${bannedMatch[0]}"`);
        return;
      }
    }
    if (wizardStep < 5) {
      setWizardStep((s) => s + 1);
      return;
    }
  };

  const handleSaveAndCheckout = async (paymentMethod) => {
    if (bannedMatch) {
      toast.error(`Prohibited claim: "${bannedMatch[0]}"`);
      return;
    }
    setSavingCampaign(true);
    const draftRes = await saveAdCampaignDraft({
      ...wizard,
      totalBudgetInr: effectiveTotalBudget,
    });
    if (!draftRes?.success) {
      setSavingCampaign(false);
      toast.error(draftRes?.message || 'Could not save campaign draft.');
      return;
    }
    const campId = draftRes.campaign.id;

    if (paymentMethod === 'draft') {
      setSavingCampaign(false);
      toast.success('Campaign saved as Draft!');
      setActiveSection('overview');
      loadAll();
      return;
    }

    const payRes = await checkoutAdCampaign(campId, {
      paymentMethod,
      returnUrl: window.location.href,
    });
    setSavingCampaign(false);
    if (!payRes?.success) {
      toast.error(payRes?.message || 'Checkout failed.');
      return;
    }
    if (payRes.paidVia === 'razorpay_order' && payRes.checkoutUrl) {
      window.location.href = payRes.checkoutUrl;
      return;
    }
    toast.success(payRes.message || 'Submitted for Admin Review!');
    setActiveSection('overview');
    setWizardStep(1);
    loadAll();
  };

  const handleCampaignControl = async (camp, action) => {
    const res = await controlAdCampaign(camp.id, { action });
    if (!res?.success) {
      toast.error(res?.message || 'Action failed');
      return;
    }
    toast.success(`Campaign ${action} successful`);
    loadAll();
  };

  const primaryPreviewMedia = wizard.mediaUrls?.[0] || '';

  return (
    <div className="promo-page-root">
      <UserHeader onMenuToggle={() => setMobileMenuOpen((v) => !v)} />

      <div className="promo-main-layout">
        <UserSidebar
          activeTab="Promotions"
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
        />

        <main className="promo-content-container">
          <div className="fa-ads-shell">
            {/* Hero Banner */}
            <section className="fa-hero-banner">
              <div>
                <span className="fa-hero-kicker">
                  <FiTrendingUp size={13} />
                  <span>Fortaa Ads – Promote Your Brand</span>
                </span>
                <h1 className="fa-hero-title">Reach More Leaders. Generate More Leads.</h1>
                <p className="fa-hero-sub">
                  Self-service Native Feed, Sponsored Reel, Carousel &amp; Banner campaigns across Fortaa Web &amp; Mobile.
                </p>
              </div>
              <div className="fa-hero-cta-group">
                <button
                  type="button"
                  className="fa-btn-glass"
                  onClick={() => setActiveSection('kyc')}
                >
                  <FiShield size={15} />
                  <span>
                    {overview.advertiserProfile?.kyc_status === 'approved'
                      ? 'KYC Verified'
                      : overview.advertiserProfile?.kyc_status === 'pending'
                      ? 'KYC Pending'
                      : 'Verify Advertiser'}
                  </span>
                </button>
                <button
                  type="button"
                  className="fa-btn-primary"
                  onClick={() => {
                    setWizard((w) => ({ ...w, id: null }));
                    setWizardStep(1);
                    setActiveSection('create');
                  }}
                >
                  <FiPlus size={16} />
                  <span>Create New Ad</span>
                </button>
              </div>
            </section>

            {/* KPI Metrics + Wallet */}
            <div className="fa-metrics-grid">
              <div className="fa-stat-card">
                <span className="fa-stat-label">
                  <span>Fortaa Ad Wallet</span>
                  <button
                    type="button"
                    className="fa-sm-btn solid"
                    style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                    onClick={() => setActiveSection('wallet')}
                  >
                    + Add Money
                  </button>
                </span>
                <strong className="fa-stat-value">
                  ₹{Number(overview.walletBalance || 0).toLocaleString('en-IN')}
                </strong>
                <span className="fa-stat-sub">Auto-refunds on rejection</span>
              </div>

              <div className="fa-stat-card">
                <span className="fa-stat-label">
                  <span>Total Impressions</span>
                  <FiEye size={15} color="#7135EE" />
                </span>
                <strong className="fa-stat-value">
                  {Number(overview.summary?.totalImpressions || 0).toLocaleString('en-IN')}
                </strong>
                <span className="fa-stat-sub">
                  Platform Reach: {Number(overview.summary?.platformReachUsers || 2500).toLocaleString('en-IN')}+
                </span>
              </div>

              <div className="fa-stat-card">
                <span className="fa-stat-label">
                  <span>Total Clicks</span>
                  <FiMousePointer size={15} color="#7135EE" />
                </span>
                <strong className="fa-stat-value">
                  {Number(overview.summary?.totalClicks || 0).toLocaleString('en-IN')}
                </strong>
                <span className="fa-stat-sub">Avg CTR: {overview.summary?.avgCtr || 0}%</span>
              </div>

              <div className="fa-stat-card">
                <span className="fa-stat-label">
                  <span>Active Campaigns</span>
                  <FiTrendingUp size={15} color="#229578" />
                </span>
                <strong className="fa-stat-value">
                  {overview.summary?.activeCampaigns || 0} / {overview.summary?.totalCampaigns || 0}
                </strong>
                <span className="fa-stat-sub">
                  Spent: ₹{Number(overview.summary?.totalSpendInr || 0).toFixed(0)}
                </span>
              </div>
            </div>

            {/* Section Tabs */}
            <div className="fa-tabs-bar">
              {[
                { key: 'overview', label: `My Campaigns (${overview.campaigns?.length || 0})` },
                { key: 'create', label: '+ 5-Step Ad Wizard' },
                { key: 'kyc', label: 'KYC & Compliance' },
                { key: 'wallet', label: 'Ad Wallet & Invoices' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className={`fa-tab-btn ${activeSection === t.key ? 'active' : ''}`}
                  onClick={() => setActiveSection(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* ── TAB 1: MY CAMPAIGNS + PROMOTIONS SHOWCASE ── */}
            {activeSection === 'overview' && (
              <>
                <WebAdSlotCard
                  config={adBundle.config}
                  campaigns={adBundle.campaigns}
                  placement="banner"
                  slotIndex={0}
                />

                <section className="fa-panel-card">
                  <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>Your Ad Campaigns &amp; Analytics</h2>
                  {loading ? (
                    <p>Loading campaigns...</p>
                  ) : (overview.campaigns || []).length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '32px 16px', color: '#64748B' }}>
                      <p style={{ marginBottom: 12 }}>
                        No campaigns created yet. Launch your first Native Feed, Reel, Carousel, or Banner Ad!
                      </p>
                      <button
                        type="button"
                        className="fa-btn-primary"
                        onClick={() => {
                          setWizardStep(1);
                          setActiveSection('create');
                        }}
                      >
                        <FiPlus size={16} /> Create First Ad Campaign
                      </button>
                    </div>
                  ) : (
                    <div className="fa-campaigns-list">
                      {overview.campaigns.map((camp) => {
                        const ctr =
                          camp.impressions_count > 0
                            ? ((camp.clicks_count / camp.impressions_count) * 100).toFixed(2)
                            : '0.00';
                        return (
                          <article key={camp.id} className="fa-campaign-row">
                            <div className="fa-campaign-top">
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                  <strong style={{ fontSize: 16, color: '#111A45' }}>{camp.headline}</strong>
                                  <span className={`fa-status-badge fa-status-${camp.status}`}>
                                    {camp.status?.replace('_', ' ')}
                                  </span>
                                </div>
                                <div style={{ fontSize: 12.5, color: '#64748B', marginTop: 4 }}>
                                  {camp.advertiser_category} · {camp.ad_format?.replace('_', ' ')} ·{' '}
                                  {camp.pricing_model?.toUpperCase()} · {camp.targeting_location}
                                  {camp.invoice_number ? ` · ${camp.invoice_number}` : ''}
                                </div>
                              </div>
                            </div>

                            {camp.status === 'REJECTED' && camp.rejection_reason && (
                              <div className="fa-compliance-alert" style={{ background: '#FEF2F2', borderColor: '#FCA5A5', color: '#991B1B' }}>
                                <strong>Rejected Reason:</strong> {camp.rejection_reason}
                              </div>
                            )}

                            <div className="fa-campaign-metrics">
                              <div>
                                <div style={{ fontSize: 11.5, color: '#64748B' }}>Impressions</div>
                                <strong>{Number(camp.impressions_count || 0).toLocaleString('en-IN')}</strong>
                              </div>
                              <div>
                                <div style={{ fontSize: 11.5, color: '#64748B' }}>Clicks</div>
                                <strong>{Number(camp.clicks_count || 0).toLocaleString('en-IN')}</strong>
                              </div>
                              <div>
                                <div style={{ fontSize: 11.5, color: '#64748B' }}>CTR</div>
                                <strong>{ctr}%</strong>
                              </div>
                              <div>
                                <div style={{ fontSize: 11.5, color: '#64748B' }}>Spent / Budget</div>
                                <strong>
                                  ₹{Number(camp.spent_amount_inr || 0).toFixed(0)} / ₹
                                  {Number(camp.total_budget_inr || 0).toFixed(0)}
                                </strong>
                              </div>
                            </div>

                            <div className="fa-campaign-actions">
                              {camp.status === 'ACTIVE' && (
                                <button
                                  type="button"
                                  className="fa-sm-btn"
                                  onClick={() => handleCampaignControl(camp, 'pause')}
                                >
                                  <FiPause size={12} /> Pause
                                </button>
                              )}
                              {camp.status === 'PAUSED' && (
                                <button
                                  type="button"
                                  className="fa-sm-btn solid"
                                  onClick={() => handleCampaignControl(camp, 'resume')}
                                >
                                  <FiPlay size={12} /> Resume
                                </button>
                              )}
                              {camp.status === 'DRAFT' && (
                                <button
                                  type="button"
                                  className="fa-sm-btn solid"
                                  onClick={() => {
                                    setWizard({
                                      ...wizard,
                                      id: camp.id,
                                      objective: camp.objective,
                                      advertiserCategory: camp.advertiser_category,
                                      adFormat: camp.ad_format,
                                      headline: camp.headline,
                                      bodyCopy: camp.body_copy || '',
                                      ctaLabel: camp.cta_label || 'Learn More',
                                      destinationUrl: camp.destination_url || '',
                                      mediaUrls: Array.isArray(camp.media_urls) ? camp.media_urls : [],
                                      pricingModel: camp.pricing_model || 'fixed',
                                      packageId: camp.package_id || 'starter_boost',
                                      totalBudgetInr: Number(camp.total_budget_inr || 499),
                                    });
                                    setWizardStep(5);
                                    setActiveSection('create');
                                  }}
                                >
                                  Complete Checkout
                                </button>
                              )}
                              {camp.status === 'REJECTED' && (
                                <button
                                  type="button"
                                  className="fa-sm-btn solid"
                                  onClick={() => handleCampaignControl(camp, 'resubmit')}
                                >
                                  <FiRefreshCw size={12} /> Resubmit for Review
                                </button>
                              )}
                              <button
                                type="button"
                                className="fa-sm-btn"
                                onClick={() => handleCampaignControl(camp, 'duplicate')}
                              >
                                <FiCopy size={12} /> Duplicate
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            )}

            {/* ── TAB 2: 5-STEP CAMPAIGN WIZARD ── */}
            {activeSection === 'create' && (
              <section className="fa-panel-card">
                <div className="fa-stepper">
                  {[
                    { num: 1, lbl: 'Objective & KYC' },
                    { num: 2, lbl: 'Ad Format' },
                    { num: 3, lbl: 'Creative & Preview' },
                    { num: 4, lbl: 'Targeting' },
                    { num: 5, lbl: 'Budget & Pay' },
                  ].map((s) => (
                    <div
                      key={s.num}
                      className={`fa-step-item ${
                        wizardStep === s.num ? 'active' : wizardStep > s.num ? 'done' : ''
                      }`}
                      onClick={() => {
                        if (s.num < wizardStep) setWizardStep(s.num);
                      }}
                    >
                      <div className="fa-step-circle">
                        {wizardStep > s.num ? <FiCheck size={15} /> : s.num}
                      </div>
                      <span className="fa-step-lbl">{s.lbl}</span>
                    </div>
                  ))}
                </div>

                <div className="fa-wizard-split">
                  <div>
                    {/* Step 1: Objective & Category */}
                    {wizardStep === 1 && (
                      <>
                        <h3 style={{ marginTop: 0 }}>1. Select Campaign Objective &amp; Category</h3>
                        <div className="fa-choice-grid">
                          {OBJECTIVES.map((obj) => (
                            <button
                              key={obj.id}
                              type="button"
                              className={`fa-choice-card ${wizard.objective === obj.id ? 'active' : ''}`}
                              onClick={() => setWizard((w) => ({ ...w, objective: obj.id }))}
                            >
                              <strong>{obj.title}</strong>
                              <span>{obj.desc}</span>
                            </button>
                          ))}
                        </div>

                        <div className="fa-field">
                          <label>Advertiser Category</label>
                          <select
                            className="fa-select"
                            value={wizard.advertiserCategory}
                            onChange={(e) =>
                              setWizard((w) => ({ ...w, advertiserCategory: e.target.value }))
                            }
                          >
                            {(meta.categories || []).map((cat) => (
                              <option key={cat.key} value={cat.key}>
                                {cat.label} (
                                {cat.verificationLevel === 'strict_kyc'
                                  ? 'Strict KYC + Compliance'
                                  : 'Standard Verification'}
                                )
                              </option>
                            ))}
                          </select>
                        </div>

                        {isStrictCategory && (
                          <div className="fa-compliance-alert">
                            <strong>Mandatory Compliance Rule:</strong> Financial, crypto, and MLM ads require separate GST/Registration proof, explicit risk disclosures, and strict compliance approval. Guaranteed-income claims are automatically blocked.
                          </div>
                        )}
                      </>
                    )}

                    {/* Step 2: Format */}
                    {wizardStep === 2 && (
                      <>
                        <h3 style={{ marginTop: 0 }}>2. Select Ad Format</h3>
                        <div className="fa-choice-grid">
                          {(meta.formats || []).map((fmt) => (
                            <button
                              key={fmt.id}
                              type="button"
                              className={`fa-choice-card ${wizard.adFormat === fmt.id ? 'active' : ''}`}
                              onClick={() => setWizard((w) => ({ ...w, adFormat: fmt.id }))}
                            >
                              <strong>{fmt.label}</strong>
                              <span>
                                {fmt.aspect} · {fmt.maxSize}
                              </span>
                              <span style={{ marginTop: 4 }}>{fmt.description}</span>
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    {/* Step 3: Creative & Copy */}
                    {wizardStep === 3 && (
                      <>
                        <h3 style={{ marginTop: 0 }}>3. Creative Upload &amp; Copy</h3>
                        <div className="fa-field">
                          <label>Ad Headline *</label>
                          <input
                            type="text"
                            className="fa-input"
                            placeholder="e.g. Scale Your Direct Selling Business with Fortaa"
                            value={wizard.headline}
                            onChange={(e) => setWizard((w) => ({ ...w, headline: e.target.value }))}
                          />
                        </div>

                        <div className="fa-field">
                          <label>Body Description</label>
                          <textarea
                            className="fa-textarea"
                            placeholder="Describe your product, offer, or event..."
                            value={wizard.bodyCopy}
                            onChange={(e) => setWizard((w) => ({ ...w, bodyCopy: e.target.value }))}
                          />
                        </div>

                        {bannedMatch && (
                          <div className="fa-compliance-alert" style={{ background: '#FEF2F2', borderColor: '#FCA5A5', color: '#991B1B', marginBottom: 12 }}>
                            <FiAlertTriangle style={{ marginRight: 6 }} />
                            Prohibited claim detected (&quot;{bannedMatch[0]}&quot;). Please remove guaranteed-income wording.
                          </div>
                        )}

                        <div className="fa-choice-grid">
                          <div className="fa-field">
                            <label>CTA Button Label</label>
                            <select
                              className="fa-select"
                              value={wizard.ctaLabel}
                              onChange={(e) => setWizard((w) => ({ ...w, ctaLabel: e.target.value }))}
                            >
                              {CTA_OPTIONS.map((cta) => (
                                <option key={cta} value={cta}>
                                  {cta}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="fa-field">
                            <label>
                              {wizard.objective === 'whatsapp_leads' ? 'WhatsApp Number' : 'Destination URL'}
                            </label>
                            {wizard.objective === 'whatsapp_leads' ? (
                              <input
                                type="tel"
                                className="fa-input"
                                placeholder="+91 98XXXXXXXX"
                                value={wizard.whatsappNumber}
                                onChange={(e) =>
                                  setWizard((w) => ({ ...w, whatsappNumber: e.target.value }))
                                }
                              />
                            ) : (
                              <input
                                type="text"
                                className="fa-input"
                                placeholder="https://yourwebsite.com or /services"
                                value={wizard.destinationUrl}
                                onChange={(e) =>
                                  setWizard((w) => ({ ...w, destinationUrl: e.target.value }))
                                }
                              />
                            )}
                          </div>
                        </div>

                        <div className="fa-field">
                          <label>
                            Upload Media (
                            {wizard.adFormat === 'carousel'
                              ? 'Up to 5 images'
                              : wizard.adFormat === 'reel_video'
                              ? '15–60s Vertical Video'
                              : 'Image / Video'}
                            )
                          </label>
                          <label
                            style={{
                              border: '1.5px dashed #C4B5FD',
                              borderRadius: 12,
                              padding: 18,
                              textAlign: 'center',
                              cursor: 'pointer',
                              background: '#FAF9FF',
                            }}
                          >
                            <FiUpload size={20} color="#7135EE" />
                            <div style={{ fontSize: 13, color: '#475569', marginTop: 4 }}>
                              {uploadingMedia
                                ? 'Uploading media...'
                                : 'Click to upload image or video creative'}
                            </div>
                            <input
                              type="file"
                              multiple={wizard.adFormat === 'carousel'}
                              accept={wizard.adFormat === 'reel_video' ? 'video/*' : 'image/*,video/*'}
                              hidden
                              onChange={(e) => handleCreativeUpload(e.target.files)}
                            />
                          </label>
                        </div>
                      </>
                    )}

                    {/* Step 4: Targeting, Placement & Schedule */}
                    {wizardStep === 4 && (
                      <>
                        <h3 style={{ marginTop: 0 }}>4. Audience Targeting, Placement &amp; Schedule</h3>
                        <div className="fa-field">
                          <label>Target Location (City / State / Country)</label>
                          <input
                            type="text"
                            className="fa-input"
                            placeholder="e.g. Indore, Madhya Pradesh or Pan-India"
                            value={wizard.targetingLocation}
                            onChange={(e) =>
                              setWizard((w) => ({ ...w, targetingLocation: e.target.value }))
                            }
                          />
                        </div>

                        <div className="fa-field">
                          <label>Placements</label>
                          <div className="fa-choice-grid">
                            {PLACEMENT_OPTIONS.map((pl) => {
                              const checked = wizard.placements.includes(pl.id);
                              return (
                                <button
                                  key={pl.id}
                                  type="button"
                                  className={`fa-choice-card ${checked ? 'active' : ''}`}
                                  onClick={() =>
                                    setWizard((w) => ({
                                      ...w,
                                      placements: checked
                                        ? w.placements.filter((x) => x !== pl.id)
                                        : [...w.placements, pl.id],
                                    }))
                                  }
                                >
                                  <strong>{pl.label}</strong>
                                  <span>{checked ? 'Selected' : 'Click to enable'}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="fa-choice-grid">
                          <div className="fa-field">
                            <label>Start Date</label>
                            <input
                              type="date"
                              className="fa-input"
                              value={wizard.startDate}
                              onChange={(e) =>
                                setWizard((w) => ({ ...w, startDate: e.target.value }))
                              }
                            />
                          </div>
                          <div className="fa-field">
                            <label>End Date (Optional)</label>
                            <input
                              type="date"
                              className="fa-input"
                              value={wizard.endDate}
                              onChange={(e) =>
                                setWizard((w) => ({ ...w, endDate: e.target.value }))
                              }
                            />
                          </div>
                        </div>
                      </>
                    )}

                    {/* Step 5: Budget, Pricing Models & Checkout */}
                    {wizardStep === 5 && (
                      <>
                        <h3 style={{ marginTop: 0 }}>5. Budget, Pricing Model &amp; Checkout</h3>
                        <div className="fa-tabs-bar" style={{ marginBottom: 14 }}>
                          {[
                            { id: 'fixed', lbl: 'Fixed Package (Recommended)' },
                            { id: 'cpm', lbl: 'CPM (₹60 / 1K Views)' },
                            { id: 'cpc', lbl: 'CPC (₹4 / Click)' },
                          ].map((pm) => (
                            <button
                              key={pm.id}
                              type="button"
                              className={`fa-tab-btn ${wizard.pricingModel === pm.id ? 'active' : ''}`}
                              onClick={() => setWizard((w) => ({ ...w, pricingModel: pm.id }))}
                            >
                              {pm.lbl}
                            </button>
                          ))}
                        </div>

                        {wizard.pricingModel === 'fixed' ? (
                          <div className="fa-choice-grid">
                            {(meta.packages || []).map((pkg) => (
                              <button
                                key={pkg.id}
                                type="button"
                                className={`fa-choice-card ${wizard.packageId === pkg.id ? 'active' : ''}`}
                                onClick={() =>
                                  setWizard((w) => ({
                                    ...w,
                                    packageId: pkg.id,
                                    totalBudgetInr: pkg.priceInr,
                                  }))
                                }
                              >
                                <strong>
                                  {pkg.name} — ₹{pkg.priceInr}
                                </strong>
                                <span>
                                  {pkg.durationDays} Days · ~{pkg.estimatedReach.toLocaleString('en-IN')} Reach
                                </span>
                                <span style={{ marginTop: 4 }}>{pkg.description}</span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="fa-field">
                            <label>Total Campaign Budget (INR ₹)</label>
                            <input
                              type="number"
                              min={100}
                              className="fa-input"
                              value={wizard.totalBudgetInr}
                              onChange={(e) =>
                                setWizard((w) => ({ ...w, totalBudgetInr: Number(e.target.value) }))
                              }
                            />
                          </div>
                        )}

                        <div className="fa-compliance-alert" style={{ marginBottom: 14 }}>
                          <strong>Live Reach Estimate:</strong> ~{liveEstimates.reach.toLocaleString('en-IN')} Impressions · ~{liveEstimates.clicks.toLocaleString('en-IN')} Projected Clicks · <strong>Total Payable: ₹{effectiveTotalBudget}</strong>
                        </div>

                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="fa-btn-primary"
                            disabled={savingCampaign}
                            onClick={() => handleSaveAndCheckout('wallet')}
                          >
                            <FiCreditCard size={15} />
                            <span>Pay from Ad Wallet (₹{Number(overview.walletBalance || 0).toFixed(0)})</span>
                          </button>

                          <button
                            type="button"
                            className="fa-btn-outline"
                            disabled={savingCampaign}
                            onClick={() => handleSaveAndCheckout('gateway')}
                          >
                            <span>Direct Checkout (Razorpay / UPI)</span>
                          </button>

                          <button
                            type="button"
                            className="fa-btn-outline"
                            disabled={savingCampaign}
                            onClick={() => handleSaveAndCheckout('draft')}
                          >
                            <span>Save as Draft</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Live Real-Time Preview Sidebar */}
                  <aside className="fa-preview-sticky">
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#5B21B6', marginBottom: 10 }}>
                      LIVE MOBILE &amp; FEED PREVIEW ({wizard.adFormat.replace('_', ' ').toUpperCase()})
                    </div>

                        {wizard.adFormat === 'reel_video' ? (
                      <div className="fa-preview-reel-box">
                        {primaryPreviewMedia ? (
                          <video src={primaryPreviewMedia} className="fa-preview-media" style={{ height: '100%' }} muted autoPlay loop />
                        ) : (
                          <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, color: '#E2E8F0', fontSize: 13 }}>
                            <FiPlay size={26} color="#C4B5FD" />
                            <strong>9:16 Reel Video Preview</strong>
                            <span style={{ fontSize: 11, color: '#94A3B8' }}>Full-screen vertical video slot</span>
                          </div>
                        )}
                        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 14, background: 'linear-gradient(transparent, rgba(0,0,0,0.8))', color: '#FFFFFF' }}>
                          <span style={{ fontSize: 10, background: 'rgba(255,255,255,0.2)', padding: '2px 7px', borderRadius: 99 }}>Sponsored</span>
                          <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>
                            {wizard.headline || 'Your Reel Ad Headline'}
                          </div>
                          <button type="button" className="fa-preview-cta-btn" style={{ marginTop: 8, width: '100%' }}>
                            {wizard.ctaLabel}
                          </button>
                        </div>
                      </div>
                    ) : wizard.adFormat === 'banner' ? (
                      <div className="fa-preview-card" style={{ borderColor: '#DDD6FE' }}>
                        {primaryPreviewMedia ? (
                          <img src={primaryPreviewMedia} alt="Banner Preview" className="fa-preview-media" style={{ height: 118, objectFit: 'cover' }} />
                        ) : (
                          <div
                            style={{
                              minHeight: 118,
                              padding: 16,
                              background: 'linear-gradient(135deg, #2E0362 0%, #5A2CE4 55%, #9F21FE 100%)',
                              color: '#FFFFFF',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                              gap: 10,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: 10, fontWeight: 700, background: 'rgba(255,255,255,0.18)', padding: '3px 8px', borderRadius: 99 }}>
                                SPONSORED BANNER · 16:5 WIDE
                              </span>
                              <FiMonitor size={15} color="#E9D5FF" />
                            </div>
                            <div>
                              <strong style={{ display: 'block', fontSize: 14.5 }}>
                                {wizard.headline || '16:5 Wide Display Banner Preview'}
                              </strong>
                              <span style={{ fontSize: 11.5, color: '#EDE9FE' }}>
                                {wizard.bodyCopy || 'Shown cleanly across Dashboard, Feed breaks & Promotions headers'}
                              </span>
                            </div>
                          </div>
                        )}
                        <div className="fa-preview-cta-bar">
                          <span style={{ fontSize: 11.5, color: '#64748B' }}>
                            {overview.advertiserProfile?.business_name || 'Your Brand'} · fortaa.com
                          </span>
                          <button type="button" className="fa-preview-cta-btn">
                            {wizard.ctaLabel}
                          </button>
                        </div>
                      </div>
                    ) : wizard.adFormat === 'carousel' ? (
                      <div className="fa-preview-card">
                        <div className="fa-preview-head">
                          <div className="fa-preview-avatar">AD</div>
                          <div>
                            <strong style={{ display: 'block', fontSize: 13.5 }}>
                              {overview.advertiserProfile?.business_name || 'Your Brand Name'}
                            </strong>
                            <span style={{ fontSize: 11.5, color: '#7135EE', fontWeight: 600 }}>
                              Sponsored Carousel · {wizard.advertiserCategory}
                            </span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 10, overflowX: 'auto', padding: '0 14px 12px' }}>
                          {(wizard.mediaUrls.length > 0 ? wizard.mediaUrls : [null, null, null]).map((slide, sIdx) => {
                            const slideUrl = typeof slide === 'string' ? slide : slide?.url || '';
                            return (
                              <div
                                key={sIdx}
                                style={{
                                  minWidth: 138,
                                  borderRadius: 10,
                                  border: '1px solid #E2E8F0',
                                  overflow: 'hidden',
                                  background: '#F8FAFC',
                                  flexShrink: 0,
                                }}
                              >
                                {slideUrl ? (
                                  <img src={slideUrl} alt={`Slide ${sIdx + 1}`} style={{ width: '100%', height: 108, objectFit: 'cover', display: 'block' }} />
                                ) : (
                                  <div
                                    style={{
                                      height: 108,
                                      background: 'linear-gradient(135deg, #1E0B4B 0%, #5B21B6 100%)',
                                      color: '#EDE9FE',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      gap: 4,
                                      fontSize: 11.5,
                                    }}
                                  >
                                    <FiLayers size={18} color="#C4B5FD" />
                                    <strong>Slide {sIdx + 1} (1:1)</strong>
                                  </div>
                                )}
                                <div style={{ padding: '7px 9px', fontSize: 11, fontWeight: 700, color: '#1E293B' }}>
                                  {(typeof slide === 'object' && slide?.title) || `Card ${sIdx + 1} Offer →`}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="fa-preview-body" style={{ paddingTop: 0 }}>
                          <strong style={{ display: 'block', fontSize: 14.5, marginBottom: 4 }}>
                            {wizard.headline || 'Swipeable Carousel Ad Preview'}
                          </strong>
                          <p style={{ margin: 0, fontSize: 12.5, color: '#475569', lineHeight: 1.4 }}>
                            {wizard.bodyCopy || 'Showcase 2–5 products or services with horizontal swipe cards.'}
                          </p>
                        </div>

                        <div className="fa-preview-cta-bar">
                          <span style={{ fontSize: 11.5, color: '#64748B' }}>fortaa.com</span>
                          <button type="button" className="fa-preview-cta-btn">
                            {wizard.ctaLabel}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="fa-preview-card">
                        <div className="fa-preview-head">
                          <div className="fa-preview-avatar">AD</div>
                          <div>
                            <strong style={{ display: 'block', fontSize: 13.5 }}>
                              {overview.advertiserProfile?.business_name || 'Your Brand Name'}
                            </strong>
                            <span style={{ fontSize: 11.5, color: '#7135EE', fontWeight: 600 }}>
                              Sponsored · {wizard.advertiserCategory}
                            </span>
                          </div>
                        </div>

                        {primaryPreviewMedia ? (
                          /\.(mp4|mov|webm)$/i.test(primaryPreviewMedia) ? (
                            <video src={primaryPreviewMedia} className="fa-preview-media" muted autoPlay loop />
                          ) : (
                            <img src={primaryPreviewMedia} alt="Ad Preview" className="fa-preview-media" />
                          )
                        ) : (
                          <div
                            style={{
                              height: 158,
                              background: 'linear-gradient(135deg, #12093A 0%, #31107B 55%, #5B21B6 100%)',
                              color: '#F5F3FF',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 6,
                              padding: 16,
                              textAlign: 'center',
                            }}
                          >
                            <FiImage size={26} color="#C4B5FD" />
                            <strong style={{ fontSize: 13 }}>1:1 / 16:9 Native Feed Media Preview</strong>
                            <span style={{ fontSize: 11, color: '#DDD6FE' }}>
                              Your uploaded photo or video will appear right here inside the feed
                            </span>
                          </div>
                        )}

                        <div className="fa-preview-body">
                          <strong style={{ display: 'block', fontSize: 15, marginBottom: 4 }}>
                            {wizard.headline || 'Your Ad Headline Appears Here'}
                          </strong>
                          <p style={{ margin: 0, fontSize: 13, color: '#475569', lineHeight: 1.45 }}>
                            {wizard.bodyCopy || 'Your promotional description and offer details will appear cleanly in the feed.'}
                          </p>
                        </div>

                        <div className="fa-preview-cta-bar">
                          <span style={{ fontSize: 11.5, color: '#64748B' }}>fortaa.com</span>
                          <button type="button" className="fa-preview-cta-btn">
                            {wizard.ctaLabel}
                          </button>
                        </div>
                      </div>
                    )}
                  </aside>
                </div>

                <div className="fa-wizard-footer">
                  <button
                    type="button"
                    className="fa-btn-outline"
                    onClick={() => (wizardStep === 1 ? setActiveSection('overview') : setWizardStep((s) => s - 1))}
                  >
                    <FiArrowLeft style={{ marginRight: 6 }} />
                    {wizardStep === 1 ? 'Back to Campaigns' : 'Previous'}
                  </button>

                  {wizardStep < 5 && (
                    <button type="button" className="fa-btn-primary" onClick={handleWizardNext}>
                      <span>Continue</span>
                      <FiArrowRight size={15} />
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* ── TAB 3: KYC & COMPLIANCE ── */}
            {activeSection === 'kyc' && (
              <section className="fa-panel-card">
                <h2 style={{ margin: '0 0 8px' }}>Advertiser Verification &amp; Compliance Policy</h2>
                <p style={{ margin: '0 0 18px', fontSize: 14, color: '#475569' }}>
                  Financial, crypto, MLM, and investment ads require GST/Registration proof and risk disclosures before approval.
                </p>

                <form onSubmit={handleSaveKyc} style={{ maxWidth: 680 }}>
                  <div className="fa-field">
                    <label>Business / Brand Name *</label>
                    <input
                      type="text"
                      className="fa-input"
                      required
                      value={kycForm.businessName}
                      onChange={(e) => setKycForm((f) => ({ ...f, businessName: e.target.value }))}
                    />
                  </div>

                  <div className="fa-field">
                    <label>Primary Advertiser Category *</label>
                    <select
                      className="fa-select"
                      value={kycForm.category}
                      onChange={(e) => setKycForm((f) => ({ ...f, category: e.target.value }))}
                    >
                      {(meta.categories || []).map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label} ({c.verificationLevel === 'strict_kyc' ? 'Strict KYC' : 'Standard'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="fa-choice-grid">
                    <div className="fa-field">
                      <label>GST / Company Reg Number {kycStrictNeeded ? '*' : '(Optional)'}</label>
                      <input
                        type="text"
                        className="fa-input"
                        placeholder="e.g. 23AABCU9603R1ZM"
                        value={kycForm.gstOrRegNumber}
                        onChange={(e) =>
                          setKycForm((f) => ({ ...f, gstOrRegNumber: e.target.value }))
                        }
                      />
                    </div>
                    <div className="fa-field">
                      <label>Website URL</label>
                      <input
                        type="url"
                        className="fa-input"
                        placeholder="https://yourcompany.com"
                        value={kycForm.websiteUrl}
                        onChange={(e) => setKycForm((f) => ({ ...f, websiteUrl: e.target.value }))}
                      />
                    </div>
                  </div>

                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 16, fontSize: 13.5 }}>
                    <input
                      type="checkbox"
                      checked={kycForm.riskDisclosureAccepted}
                      onChange={(e) =>
                        setKycForm((f) => ({ ...f, riskDisclosureAccepted: e.target.checked }))
                      }
                    />
                    <span>
                      I confirm our advertisements contain no misleading income guarantees and include applicable risk disclosures.
                    </span>
                  </label>

                  <button type="submit" className="fa-btn-primary" disabled={savingKyc}>
                    <FiShield size={15} />
                    <span>{savingKyc ? 'Submitting...' : 'Save & Verify Advertiser Profile'}</span>
                  </button>
                </form>
              </section>
            )}

            {/* ── TAB 4: FORTAA AD WALLET & INVOICES ── */}
            {activeSection === 'wallet' && (
              <section className="fa-panel-card">
                <h2 style={{ margin: '0 0 8px' }}>Fortaa Ad Wallet &amp; Transaction Ledger</h2>
                <p style={{ margin: '0 0 18px', fontSize: 14, color: '#475569' }}>
                  Pre-load balance for instant campaign checkout, renewals, and automatic refunds on rejected ads.
                </p>

                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 20 }}>
                  {[500, 1000, 2500, 5000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      className={`fa-tab-btn ${topUpAmount === amt ? 'active' : ''}`}
                      onClick={() => setTopUpAmount(amt)}
                    >
                      ₹{amt}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="fa-btn-primary"
                    disabled={toppingUp}
                    onClick={() => handleTopUp('razorpay')}
                  >
                    {toppingUp ? 'Processing...' : `Add ₹${topUpAmount} to Wallet`}
                  </button>
                </div>

                <h3 style={{ fontSize: 16, marginBottom: 10 }}>Recent Invoices &amp; Wallet Activity</h3>
                {(overview.transactions || []).length === 0 ? (
                  <p style={{ color: '#64748B', fontSize: 13.5 }}>No wallet transactions yet.</p>
                ) : (
                  <div className="fa-campaigns-list">
                    {overview.transactions.map((tx) => (
                      <div
                        key={tx.id}
                        style={{
                          border: '1px solid #E9EDF5',
                          borderRadius: 10,
                          padding: '12px 14px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 10,
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: 14 }}>{tx.note || tx.tx_type}</strong>
                          <div style={{ fontSize: 12, color: '#64748B' }}>
                            {tx.invoice_number ? `${tx.invoice_number} · ` : ''}
                            {new Date(tx.created_at).toLocaleString('en-IN')}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <strong
                            style={{
                              color: tx.tx_type === 'campaign_debit' ? '#DC2626' : '#16A34A',
                              fontSize: 15,
                            }}
                          >
                            {tx.tx_type === 'campaign_debit' ? '-' : '+'}₹{Number(tx.amount_inr).toFixed(2)}
                          </strong>
                          <div style={{ fontSize: 11.5, color: '#64748B' }}>
                            Bal: ₹{Number(tx.balance_after || 0).toFixed(2)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        </main>
      </div>

      <UserMobileBottomNav active="Menu" />
    </div>
  );
}
