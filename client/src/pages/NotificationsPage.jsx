import { useEffect, useState } from 'react';
import api from '../services/api';

const refreshEvent = 'reusego:notifications-updated';

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadNotifications = async () => {
    const { data } = await api.get('/notifications');
    setNotifications(data.data.notifications);
  };

  useEffect(() => {
    let active = true;
    api.get('/notifications')
      .then(({ data }) => { if (active) setNotifications(data.data.notifications); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Notifications could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const markRead = async (notification) => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api.patch(`/notifications/${notification._id}/read`);
      await loadNotifications();
      window.dispatchEvent(new Event(refreshEvent));
      setMessage('Notification marked as read.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Notification could not be updated.');
    } finally {
      setSaving(false);
    }
  };

  const markAllRead = async () => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api.patch('/notifications/read-all');
      await loadNotifications();
      window.dispatchEvent(new Event(refreshEvent));
      setMessage('All notifications marked as read.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Notifications could not be updated.');
    } finally {
      setSaving(false);
    }
  };

  const unreadCount = notifications.filter((notification) => !notification.isRead).length;
  return (
    <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-6">
        <div><p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Account updates</p><h1 className="mt-2 text-3xl font-bold text-white">Notifications</h1><p className="mt-2 text-sm text-slate-400">{unreadCount} unread</p></div>
        {unreadCount > 0 && <button type="button" disabled={saving} onClick={markAllRead} className="rounded-lg border border-slate-600 px-4 py-2.5 text-sm font-semibold text-white hover:border-emerald-400 disabled:opacity-50">Mark all as read</button>}
      </header>
      {error && <p className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200" role="alert">{error}</p>}
      {message && <p className="mt-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200" role="status">{message}</p>}
      {loading ? <p className="py-8 text-slate-300" role="status">Loading notifications...</p> : notifications.length === 0 ? <p className="mt-6 border border-dashed border-slate-700 p-7 text-slate-400">No notifications yet.</p> : <ol className="mt-5 divide-y divide-slate-800 border-y border-slate-800">{notifications.map((notification) => <li key={notification._id} className={`flex flex-wrap items-start justify-between gap-4 py-5 ${notification.isRead ? 'opacity-70' : ''}`}><div className="flex min-w-0 gap-3"><span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${notification.isRead ? 'bg-slate-700' : 'bg-emerald-400'}`} aria-label={notification.isRead ? 'Read' : 'Unread'} /><div className="min-w-0"><p className="font-semibold text-white">{notification.title}</p><p className="mt-1 text-sm leading-6 text-slate-300">{notification.message}</p><time className="mt-2 block text-xs text-slate-500">{new Date(notification.createdAt).toLocaleString()}</time></div></div>{!notification.isRead && <button type="button" disabled={saving} onClick={() => markRead(notification)} className="shrink-0 text-sm font-medium text-emerald-300 hover:text-emerald-200 disabled:opacity-50">Mark read</button>}</li>)}</ol>}
    </main>
  );
}
