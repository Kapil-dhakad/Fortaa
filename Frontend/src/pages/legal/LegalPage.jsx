import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import { COMPANY_INFO, LEGAL_DOCUMENTS, LEGAL_TABS } from '../../data/legalPolicies';
import './LegalPage.css';

export default function LegalPage({ docKey = 'privacy' }) {
  const doc = LEGAL_DOCUMENTS[docKey] || LEGAL_DOCUMENTS.privacy;

  useEffect(() => {
    document.title = `${doc.shortTitle || doc.title} | FORTAA`;
  }, [doc.shortTitle, doc.title]);

  return (
    <div className="legal-page-root">
      <Navbar />

      <section className="legal-hero">
        <div className="legal-hero-inner">
          <span className="legal-company-pill">{COMPANY_INFO.companyName} · Official Policy</span>
          <h1 className="legal-hero-title">{doc.title}</h1>
          <p className="legal-hero-sub">{doc.subtitle}</p>
          <div className="legal-hero-meta">Last Updated: {doc.lastUpdated}</div>
        </div>
      </section>

      <div className="legal-tabs-bar-wrap">
        <nav className="legal-tabs-bar" aria-label="Legal Documents">
          {LEGAL_TABS.map((tab) => (
            <Link
              key={tab.key}
              to={tab.path}
              className={`legal-tab-link ${tab.key === doc.key ? 'active' : ''} ${
                tab.key === 'delete' ? 'danger-tab' : ''
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      </div>

      <main className="legal-main">
        <article className="legal-card">
          {doc.intro && doc.intro.length > 0 && (
            <div className="legal-intro-block">
              {doc.intro.map((text, idx) => (
                <p key={idx}>{text}</p>
              ))}
            </div>
          )}

          {doc.sections.map((section, sIdx) => (
            <section key={sIdx} className="legal-section">
              <h2 className="legal-section-heading">{section.heading}</h2>

              {section.paragraphs?.map((p, pIdx) => (
                <p key={pIdx} className="legal-paragraph">
                  {p}
                </p>
              ))}

              {section.bullets && (
                <ul className="legal-bullets">
                  {section.bullets.map((b, bIdx) => (
                    <li key={bIdx}>{b}</li>
                  ))}
                </ul>
              )}

              {section.subSections?.map((sub, subIdx) => (
                <div key={subIdx} className="legal-sub-block">
                  <h3 className="legal-sub-heading">{sub.title}</h3>
                  {sub.paragraphs?.map((sp, spIdx) => (
                    <p key={spIdx} className="legal-paragraph">
                      {sp}
                    </p>
                  ))}
                  {sub.bullets && (
                    <ul className="legal-bullets">
                      {sub.bullets.map((sb, sbIdx) => (
                        <li key={sbIdx}>{sb}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}

              {section.footerParagraphs?.map((fp, fpIdx) => (
                <p key={fpIdx} className="legal-paragraph">
                  {fp}
                </p>
              ))}
            </section>
          ))}

          {doc.closingNote && <div className="legal-closing-banner">{doc.closingNote}</div>}

          <div className="legal-company-footer-box" id="contact">
            <div>
              <strong>{COMPANY_INFO.companyName}</strong>
              <div>{COMPANY_INFO.address}</div>
            </div>
            <div>
              <div>
                Official Support:{' '}
                <a href={`mailto:${COMPANY_INFO.email}`}>{COMPANY_INFO.email}</a>
              </div>
              <div>
                Website: <a href={COMPANY_INFO.website}>{COMPANY_INFO.website}</a>
              </div>
            </div>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
