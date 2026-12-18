import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ResourcesLayout from './ResourcesLayout';
import { FAQ_CATEGORIES } from '../../data/resourcesData';
import { COMPANY_INFO } from '../../data/legalPolicies';

/** Public Frequently Asked Questions and Help Center page for Fortaa. */
export default function FaqHelpPage() {
  const [openKey, setOpenKey] = useState('0-0');

  useEffect(() => {
    document.title = 'FAQs & Help Center | Fortaa';
  }, []);

  return (
    <ResourcesLayout
      activeTab="faq"
      pillText="Fortaa Help Center"
      title="Frequently Asked Questions & Platform Guide"
      subtitle="Clear answers about Fortaa profiles, direct selling transparency, service listings, privacy, and reaching support."
    >
      {FAQ_CATEGORIES.map((group, gIdx) => (
        <section key={group.category} className="res-faq-group">
          <h2>{group.category}</h2>
          {group.items.map((item, iIdx) => {
            const key = `${gIdx}-${iIdx}`;
            const isOpen = openKey === key;
            return (
              <div key={key} className="res-faq-item">
                <button
                  type="button"
                  className="res-faq-q"
                  aria-expanded={isOpen}
                  onClick={() => setOpenKey(isOpen ? '' : key)}
                >
                  <span>{item.q}</span>
                  <span style={{ color: '#6d28d9', fontSize: 18 }}>{isOpen ? '−' : '+'}</span>
                </button>
                {isOpen && <p className="res-faq-a">{item.a}</p>}
              </div>
            );
          })}
        </section>
      ))}

      <section className="res-support-banner" id="contact">
        <div>
          <strong style={{ fontSize: 17 }}>Still need help or want to report an issue?</strong>
          <div style={{ fontSize: 14, color: '#4f4766', marginTop: 6, lineHeight: 1.6 }}>
            <div>
              <strong>{COMPANY_INFO.companyName}</strong>
            </div>
            <div>{COMPANY_INFO.address}</div>
            <div>
              Email:{' '}
              <a href={`mailto:${COMPANY_INFO.email}`} style={{ color: '#5321e8', fontWeight: 600 }}>
                {COMPANY_INFO.email}
              </a>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/privacy-policy" className="res-tab-link">
            Privacy Policy
          </Link>
          <Link to="/terms" className="res-tab-link">
            Terms &amp; Conditions
          </Link>
          <Link to="/articles" className="res-support-btn">
            Browse Guides
          </Link>
        </div>
      </section>
    </ResourcesLayout>
  );
}
