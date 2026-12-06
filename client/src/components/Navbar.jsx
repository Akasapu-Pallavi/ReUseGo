import { useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { getRoleNavigationItems, publicNavigationItems } from '../utils/roleNavigation';
import EcoIcon from './EcoIcon';
import NotificationMenu from './NotificationMenu';

const getNavClass = ({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`;

export default function Navbar() {
  const { user, logout, isAuthenticated } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const navItems = isAuthenticated ? getRoleNavigationItems(user?.role) : publicNavigationItems;

  return (
    <header
      className="site-header"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && menuOpen) {
          setMenuOpen(false);
          menuButtonRef.current?.focus();
        }
      }}
    >
      <div className="site-nav-shell">
        <Link to="/" className="brand-link" onClick={() => setMenuOpen(false)}>
          <span className="brand-mark">
            <EcoIcon name="recycle" className="h-6 w-6" />
          </span>
          <span>
            <span className="brand-name">ReUseGo</span>
            <span className="brand-tagline">Recycle smarter</span>
          </span>
        </Link>

        <nav
          id="primary-navigation"
          aria-label="Primary navigation"
          className={`primary-nav${menuOpen ? ' is-open' : ''}`}
        >
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} className={getNavClass} onClick={() => setMenuOpen(false)}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="nav-actions">
          {isAuthenticated ? (
            <>
              <NotificationMenu />
              <button type="button" onClick={logout} className="nav-button">Log out</button>
            </>
          ) : (
            <>
              <Link to="/login" className="nav-link">Login</Link>
              <Link to="/register" className="nav-button nav-button-primary">Join ReUseGo</Link>
            </>
          )}
          <button
            ref={menuButtonRef}
            type="button"
            className="mobile-menu-toggle"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="primary-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <EcoIcon name={menuOpen ? 'close' : 'menu'} className="h-5 w-5" />
            <span>{menuOpen ? 'Close' : 'Menu'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
