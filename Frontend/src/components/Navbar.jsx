import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FiSearch, FiChevronDown, FiArrowRight, FiX, FiMenu } from 'react-icons/fi';
import { navigateProtected } from '../utils/auth';
import logoIconImg from '../assets/figma/logo_icon_img.png';
import logoTextImg from '../assets/figma/logo_text_img.png';
import './Navbar.css';

const navLinks = [
  { label: 'Home', href: '/', targetId: 'home', hasChevron: false },
  { label: 'Companies', href: '/#companies', targetId: 'companies', route: '/services', hasChevron: true },
  { label: 'Opportunities', href: '/#opportunities', targetId: 'opportunities', route: '/opportunities', hasChevron: true },
  { label: 'Leaders', href: '/#leaders', targetId: 'leaders', route: '/leaders', hasChevron: true },
  { label: 'Services', href: '/services', targetId: 'services', route: '/services', hasChevron: true },
  { label: 'Promotions', href: '/#promotions', targetId: 'promotions', route: '/promotions', hasChevron: true },
  { label: 'Events', href: '/#events', targetId: 'events', route: '/events', hasChevron: true },
];

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  const handleNavClick = (e, link) => {
    setMenuOpen(false);
    if (link.label === 'Services' && location.pathname !== '/') {
      return;
    }
    if (location.pathname === '/') {
      e.preventDefault();
      if (link.targetId === 'home') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        window.history.pushState(null, '', '/');
        return;
      }
      const el = document.getElementById(link.targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        window.history.pushState(null, '', `/#${link.targetId}`);
        return;
      }
      if (link.route) {
        if (link.route === '/events') navigate(link.route);
        else navigateProtected(navigate, link.route);
      }
    } else if (link.route) {
      e.preventDefault();
      if (link.route === '/events') navigate(link.route);
      else navigateProtected(navigate, link.route);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    navigateProtected(navigate, q ? `/services?search=${encodeURIComponent(q)}` : '/services');
  };

  return (
    <header className="fl-navbar">
      <div className="fl-navbar-inner">
        <Link to="/" className="fl-logo" onClick={() => setMenuOpen(false)}>
          <img src={logoIconImg} alt="Fortaa" className="fl-logo-icon" />
          <div className="fl-logo-text-wrap">
            <img src={logoTextImg} alt="FORTAA" className="fl-logo-word" />
            <span className="fl-logo-tagline">Connect &bull; Grow &bull; Succeed</span>
          </div>
        </Link>

        <nav className={`fl-nav-links ${menuOpen ? 'open' : ''}`} aria-label="Main navigation">
          {navLinks.map((link, idx) => {
            const isActive =
              (idx === 0 && location.pathname === '/' && !location.hash) ||
              (link.href === location.pathname && idx !== 0);
            return (
              <a
                key={link.label}
                href={link.href}
                className={`fl-nav-item ${isActive ? 'active' : ''}`}
                onClick={(e) => handleNavClick(e, link)}
              >
                <span>{link.label}</span>
                {link.hasChevron && <FiChevronDown size={13} className="fl-nav-chevron" />}
              </a>
            );
          })}

          <div className="fl-mobile-drawer-actions">
            <Link to="/login" className="fl-btn-login fl-mobile-btn" onClick={() => setMenuOpen(false)}>
              Login
            </Link>
            <Link to="/signup" className="fl-btn-register fl-mobile-btn" onClick={() => setMenuOpen(false)}>
              <span>Register Free</span>
              <FiArrowRight size={14} />
            </Link>
          </div>
        </nav>

        <div className="fl-nav-actions">
          <button
            type="button"
            className={`fl-search-btn ${searchOpen ? 'is-open' : ''}`}
            onClick={() => setSearchOpen((prev) => !prev)}
            aria-label="Toggle search"
          >
            {searchOpen ? <FiX size={16} /> : <FiSearch size={16} />}
          </button>

          <Link to="/login" className="fl-btn-login">
            Login
          </Link>

          <Link to="/signup" className="fl-btn-register">
            <span>Register Free</span>
            <FiArrowRight size={14} />
          </Link>

          <button
            type="button"
            className="fl-hamburger"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Toggle menu"
          >
            {menuOpen ? <FiX size={20} /> : <FiMenu size={20} />}
          </button>
        </div>
      </div>

      {searchOpen && (
        <form className="fl-nav-search-dropdown" onSubmit={handleSearchSubmit}>
          <div className="fl-nav-search-inner">
            <FiSearch size={16} color="#6D28D9" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search companies, opportunities, leaders or services..."
              autoFocus
            />
            <button type="submit" className="fl-nav-search-go">
              Search
            </button>
          </div>
        </form>
      )}
    </header>
  );
}
