import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { getRoleNavigationItems, publicNavigationItems } from '../utils/roleNavigation';
import EcoIcon from './EcoIcon';
import NotificationMenu from './NotificationMenu';

const getNavClass = ({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`;

export default function Navbar() {
  const { user, logout, isAuthenticated } = useAuth();
  const navItems = isAuthenticated ? getRoleNavigationItems(user?.role) : publicNavigationItems;

  return (
    <header className="site-header">
      <div className="site-nav-shell">
        <Link to="/" className="brand-link">
          <span className="brand-mark">
            <EcoIcon name="recycle" className="h-6 w-6" />
          </span>
          <span>
            <span className="brand-name">ReUseGo</span>
            <span className="brand-tagline">Recycle smarter</span>
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="primary-nav">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} className={getNavClass}>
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
        </div>
      </div>
    </header>
  );
}
