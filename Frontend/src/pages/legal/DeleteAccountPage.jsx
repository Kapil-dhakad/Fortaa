import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import { COMPANY_INFO, LEGAL_TABS } from '../../data/legalPolicies';
import './LegalPage.css';

export default function DeleteAccountPage() {
  const navigate = useNavigate();

  let loggedInUser = null;
  try {
    const raw = JSON.parse(localStorage.getItem('fortaa_user') || 'null');
    if (raw && (raw.id || raw._id)) loggedInUser = raw;
  } catch {
    loggedInUser = null;
  }

  const [email, setEmail] = useState(loggedInUser?.email || '');
  const [mobileNumber, setMobileNumber] = useState(loggedInUser?.mobileNumber || loggedInUser?.mobile_number || '');
  const [password, setPassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', text: string }

  const handleLoggedInDelete = async (e) => {
    e.preventDefault();
    if (confirmText.trim().toUpperCase() !== 'DELETE') {
      setFeedback({ type: 'error', text: 'Please type DELETE to confirm permanent account removal.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const token = localStorage.getItem('fortaa_token');
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/users/delete-account', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          userId: loggedInUser.id || loggedInUser._id,
          email: loggedInUser.email,
          password: password || undefined,
          reason: reason.trim() || 'Self-service web deletion',
          source: 'web_logged_in',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Unable to delete account.');
      }

      localStorage.removeItem('fortaa_user');
      localStorage.removeItem('fortaa_token');
      localStorage.removeItem('fortaa_user_settings');

      setFeedback({
        type: 'success',
        text: data.message || 'Your Fortaa account has been permanently deleted.',
      });
      setTimeout(() => navigate('/login'), 2200);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to delete account.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublicRequest = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setFeedback({ type: 'error', text: 'Please enter your registered email address.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/users/delete-account-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          mobileNumber: mobileNumber.trim(),
          reason: reason.trim() || 'User requested account deletion from web portal',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Could not submit deletion request.');
      }
      setFeedback({ type: 'success', text: data.message });
      setReason('');
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to submit deletion request.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="legal-page-root">
      <Navbar />

      <section className="legal-hero">
        <div className="legal-hero-inner">
          <span className="legal-company-pill">{COMPANY_INFO.companyName} · Account & Data Deletion</span>
          <h1 className="legal-hero-title">Account &amp; Data Deletion</h1>
          <p className="legal-hero-sub">
            Request permanent deletion of your Fortaa account and associated personal data
          </p>
          <div className="legal-hero-meta">Privacy Policy Section 7 · {COMPANY_INFO.email}</div>
        </div>
      </section>

      <div className="legal-tabs-bar-wrap">
        <nav className="legal-tabs-bar" aria-label="Legal Documents">
          {LEGAL_TABS.map((tab) => (
            <Link
              key={tab.key}
              to={tab.path}
              className={`legal-tab-link ${tab.key === 'delete' ? 'active danger-tab' : ''}`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      </div>

      <main className="legal-main">
        <div className="legal-card">
          <div className="delete-warning-box">
            <h3>What Happens When You Delete Your Fortaa Account</h3>
            <p>
              Deleting your account is permanent and cannot be undone. In accordance with our Privacy Policy:
            </p>
            <ul>
              <li>Your profile, login credentials, personal details, stories, posts, comments, follows, and chats are permanently deleted or purged.</li>
              <li>Limited audit logs may be retained only where legally required or for fraud/safety compliance.</li>
              <li>You can also initiate deletion anytime inside the app via <strong>Settings &gt; Account &gt; Delete Account</strong>.</li>
            </ul>
          </div>

          {feedback && (
            <div className={`delete-status-banner ${feedback.type}`}>{feedback.text}</div>
          )}

          {loggedInUser ? (
            <form className="delete-form" onSubmit={handleLoggedInDelete}>
              <h2 className="legal-section-heading">
                Delete Logged-In Account ({loggedInUser.email})
              </h2>
              <div className="delete-field">
                <label htmlFor="del-password">Current Password (if registered with password)</label>
                <input
                  id="del-password"
                  type="password"
                  placeholder="Enter password (leave blank if signed in with Google)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="delete-field">
                <label htmlFor="del-reason">Reason for leaving (optional)</label>
                <textarea
                  id="del-reason"
                  rows={3}
                  placeholder="Share optional feedback..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <div className="delete-field">
                <label htmlFor="del-confirm">Type DELETE to confirm permanent deletion</label>
                <input
                  id="del-confirm"
                  type="text"
                  placeholder="Type DELETE"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="delete-btn-danger" disabled={submitting}>
                {submitting ? 'Deleting Account...' : 'Permanently Delete My Account'}
              </button>
            </form>
          ) : (
            <form className="delete-form" onSubmit={handlePublicRequest}>
              <h2 className="legal-section-heading">Submit Account Deletion Request</h2>
              <p className="legal-paragraph">
                If you are unable to log in or have already uninstalled the Fortaa mobile app, submit your registered email below and our privacy team will verify your identity and delete your account.
              </p>
              <div className="delete-field">
                <label htmlFor="req-email">Registered Email Address *</label>
                <input
                  id="req-email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="delete-field">
                <label htmlFor="req-mobile">Registered Mobile Number (optional)</label>
                <input
                  id="req-mobile"
                  type="tel"
                  placeholder="+91 ..."
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                />
              </div>
              <div className="delete-field">
                <label htmlFor="req-reason">Reason / Additional Verification Notes (optional)</label>
                <textarea
                  id="req-reason"
                  rows={3}
                  placeholder="Optional details to help us locate your account..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <button type="submit" className="delete-btn-danger" disabled={submitting}>
                {submitting ? 'Submitting Request...' : 'Request Account & Data Deletion'}
              </button>
            </form>
          )}

          <div className="legal-company-footer-box">
            <div>
              <strong>{COMPANY_INFO.companyName}</strong>
              <div>{COMPANY_INFO.address}</div>
            </div>
            <div>
              <div>
                Privacy Contact:{' '}
                <a href={`mailto:${COMPANY_INFO.email}`}>{COMPANY_INFO.email}</a>
              </div>
              <div>
                Policy Reference: <Link to="/privacy-policy">Privacy Policy</Link>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
