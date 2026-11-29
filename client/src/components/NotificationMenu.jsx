import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import api from '../services/api';
import EcoIcon from './EcoIcon';

const refreshEvent = 'reusego:notifications-updated';

export default function NotificationMenu() {
  const { isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let active = true;
    const refresh = () => {
      api.get('/notifications?unreadOnly=true')
        .then(({ data }) => { if (active) { setNotifications(data.data.notifications); setError(''); } })
        .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Notifications are unavailable.'); });
    };
    refresh();
    window.addEventListener(refreshEvent, refresh);
    return () => {
      active = false;
      window.removeEventListener(refreshEvent, refresh);
    };
  }, [isAuthenticated]);

  const markRead = async (notificationId) => {
    try {
      await api.patch(`/notifications/${notificationId}/read`);
      window.dispatchEvent(new Event(refreshEvent));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Notification could not be updated.');
    }
  };

  const countLabel = notifications.length >= 100 ? '99+' : notifications.length;
  return (
    <div className="relative">
      <button
        type="button"
        aria-label={notifications.length ? `Notifications, ${notifications.length} unread` : 'Notifications'}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="notification-trigger relative inline-flex min-w-10 items-center justify-center gap-2 px-3 text-sm font-medium"
      >
        <EcoIcon name="bell" className="h-5 w-5" />
        {notifications.length > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{countLabel}</span>}
      </button>
      {open && <section className="eco-card absolute right-0 top-12 z-[70] w-[min(22rem,calc(100vw-2rem))] p-4" aria-label="Unread notifications">
        <div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-white">Notifications</h2><Link to="/notifications" onClick={() => setOpen(false)} className="text-xs font-medium text-emerald-300 hover:text-emerald-200">View all</Link></div>
        {error && <p className="mt-3 text-sm text-rose-200" role="alert">{error}</p>}
        {!error && notifications.length === 0 && <p className="mt-4 text-sm text-slate-400">You’re all caught up.</p>}
        {!error && notifications.length > 0 && <div className="mt-3 max-h-80 divide-y divide-slate-800 overflow-y-auto">{notifications.slice(0, 6).map((notification) => <article key={notification._id} className="py-3"><p className="text-sm font-medium text-white">{notification.title}</p><p className="mt-1 text-xs leading-5 text-slate-400">{notification.message}</p><div className="mt-2 flex items-center justify-between gap-3"><time className="text-[11px] text-slate-500">{new Date(notification.createdAt).toLocaleString()}</time><button type="button" className="text-xs text-emerald-300 hover:text-emerald-200" onClick={() => markRead(notification._id)}>Mark read</button></div></article>)}</div>}
      </section>}
    </div>
  );
}
