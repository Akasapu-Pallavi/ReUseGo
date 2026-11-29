import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import api from '../services/api';
import EcoIcon from '../components/EcoIcon';
import DashboardEmptyState from '../components/DashboardEmptyState';

const activeStatuses = new Set(['ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'COLLECTING']);

export default function AdminDashboardPage() {
  const { user, logout } = useAuth();
  const [overview, setOverview] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [notificationError, setNotificationError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/admin/collectors'),
      api.get('/admin/pickups'),
      api.get('/admin/recycling-centers'),
    ])
      .then(([collectorResponse, pickupResponse, centerResponse]) => {
        if (!active) return;
        setOverview({
          collectors: collectorResponse.data.data.collectors,
          pickups: pickupResponse.data.data.pickups,
          centers: centerResponse.data.data.centers,
        });
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Admin overview could not be loaded.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    api.get('/notifications?unreadOnly=true')
      .then(({ data }) => { if (active) setNotifications(data.data.notifications); })
      .catch((requestError) => {
        if (active) setNotificationError(requestError.response?.data?.message || 'Notifications could not be loaded.');
      });
    return () => { active = false; };
  }, []);

  const metrics = useMemo(() => {
    if (!overview) return [];
    const activePickups = overview.pickups.filter((pickup) => activeStatuses.has(pickup.status)).length;
    const pendingVerifications = overview.collectors.filter((collector) => collector.verificationStatus === 'PENDING').length
      + overview.centers.filter((center) => center.verificationStatus === 'PENDING').length;
    const recycledWeight = overview.centers.reduce((total, center) => total + Number(center.activity?.recycledWeight || 0), 0);
    const representedCustomers = new Set(overview.pickups
      .map((pickup) => pickup.customer?._id || pickup.customer)
      .filter(Boolean)
      .map((customerId) => customerId.toString())).size;
    return [
      { label: 'Pickups monitored', value: overview.pickups.length, icon: 'box', color: '#16834a', tint: '#e8f4e7' },
      { label: 'Active pickups', value: activePickups, icon: 'truck', color: '#118c82', tint: '#e2f5f1' },
      { label: 'Pending verifications', value: pendingVerifications, icon: 'shield', color: '#9a7211', tint: '#fff3d4' },
      { label: 'Customers represented', value: representedCustomers, icon: 'users', color: '#168a80', tint: '#e2f5f1' },
      { label: 'Collectors listed', value: overview.collectors.length, icon: 'users', color: '#16834a', tint: '#e8f4e7' },
      { label: 'Centers listed', value: overview.centers.length, icon: 'leaf', color: '#5d8a34', tint: '#eff6df' },
      { label: 'Recycled weight', value: `${recycledWeight.toLocaleString(undefined, { maximumFractionDigits: 2 })} kg`, icon: 'recycle', color: '#168a80', tint: '#e2f5f1' },
    ];
  }, [overview]);

  const pickupFlow = useMemo(() => {
    if (!overview) return [];
    const groups = [
      { label: 'Waiting for a match', color: '#c38d20', statuses: ['PENDING', 'MATCHING'] },
      { label: 'In progress', color: '#168a80', statuses: [...activeStatuses] },
      { label: 'Completed', color: '#16834a', statuses: ['COMPLETED'] },
      { label: 'Cancelled', color: '#b84b4b', statuses: ['CANCELLED'] },
    ];
    const largestGroup = Math.max(1, ...groups.map((group) => overview.pickups.filter((pickup) => group.statuses.includes(pickup.status)).length));
    return groups.map((group) => ({
      ...group,
      count: overview.pickups.filter((pickup) => group.statuses.includes(pickup.status)).length,
      width: (overview.pickups.filter((pickup) => group.statuses.includes(pickup.status)).length / largestGroup) * 100,
    }));
  }, [overview]);

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="dashboard-welcome flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eco-kicker">Platform operations</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Administrator dashboard</h1>
          <p className="mt-2 text-slate-500">Welcome, {user?.name}. Monitor pickup activity and partner verification.</p>
        </div>
        <button type="button" onClick={logout} className="nav-button w-fit">Logout</button>
      </header>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-white px-4 py-3">
        <div>
          <p className="text-sm font-bold text-slate-800">{user?.email}</p>
          <p className="mt-1 text-xs text-slate-500">Overview numbers reflect the latest records returned by existing admin list APIs (up to 200 per list).</p>
        </div>
        <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-700">Live operational data</span>
      </div>

      {error && <p className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-200" role="alert">{error}</p>}
      {loading ? <p className="py-8 text-slate-500" role="status">Loading platform overview...</p> : null}
      {!loading && overview && (
        <>
          <section aria-label="Platform statistics" className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7">
            {metrics.map((metric) => (
              <article key={metric.label} className="dashboard-stat-card" style={{ '--stat-color': metric.color, '--stat-tint': metric.tint }}>
                <span className="dashboard-stat-icon"><EcoIcon name={metric.icon} className="h-5 w-5" /></span>
                <p className="dashboard-stat-label">{metric.label}</p>
                <p className="dashboard-stat-value">{metric.value}</p>
              </article>
            ))}
          </section>

          <section className="mt-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
            <div className="dashboard-panel">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eco-kicker">Pickup monitoring</p>
                  <h2 className="dashboard-panel-title mt-1">Request status overview</h2>
                </div>
              </div>
              <div className="mt-5 space-y-4">
                {pickupFlow.map((group) => (
                  <div key={group.label}>
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                      <span className="font-semibold text-slate-700">{group.label}</span>
                      <span className="font-bold text-slate-900">{group.count}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-700">
                      <div className="h-full rounded-full" style={{ width: `${group.width}%`, backgroundColor: group.color }} />
                    </div>
                  </div>
                ))}
                {!overview.pickups.length && (
                  <DashboardEmptyState
                    icon="truck"
                    title="No pickup requests yet"
                    message="Pickup status details will appear when customers submit requests."
                  />
                )}
              </div>
            </div>

            <div className="dashboard-panel">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eco-kicker">Partner operations</p>
                  <h2 className="dashboard-panel-title mt-1">Verification queue</h2>
                </div>
                <EcoIcon name="shield" className="h-5 w-5 text-emerald-500" />
              </div>
              <div className="mt-4 divide-y divide-slate-800">
                <div className="flex items-center justify-between gap-3 py-4">
                  <span><span className="block font-bold text-slate-900">Collector verification</span><span className="mt-1 block text-sm text-slate-500">Pending profiles in the latest collector records</span></span>
                  <span className="rounded-full bg-amber-400/10 px-3 py-1 text-sm font-bold text-amber-800">{overview.collectors.filter((collector) => collector.verificationStatus === 'PENDING').length} pending</span>
                </div>
                <div className="flex items-center justify-between gap-3 py-4">
                  <span><span className="block font-bold text-slate-900">Recycling centers</span><span className="mt-1 block text-sm text-slate-500">Verify partners and inspect activity</span></span>
                  <span className="rounded-full bg-amber-400/10 px-3 py-1 text-sm font-bold text-amber-800">{overview.centers.filter((center) => center.verificationStatus === 'PENDING').length} pending</span>
                </div>
              </div>
            </div>
          </section>

          <section className="dashboard-panel mt-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eco-kicker">Recycling activity</p>
                <h2 className="dashboard-panel-title mt-1">Recently registered centers</h2>
              </div>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-[620px]">
                <thead><tr><th>Center</th><th>Verification</th><th>Intake records</th><th>Received</th><th>Recycled</th></tr></thead>
                <tbody>
                  {overview.centers.slice(0, 5).map((center) => (
                    <tr key={center._id}>
                      <td><span className="font-bold text-slate-900">{center.businessName}</span><span className="mt-1 block text-xs text-slate-500">{[center.city, center.state].filter(Boolean).join(', ') || 'Location not set'}</span></td>
                      <td><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${center.verificationStatus === 'APPROVED' ? 'bg-emerald-500/10 text-emerald-700' : center.verificationStatus === 'REJECTED' ? 'bg-rose-500/10 text-rose-700' : 'bg-amber-400/20 text-amber-800'}`}>{center.verificationStatus}</span></td>
                      <td>{center.activity?.receivedRecords || 0}</td>
                      <td>{Number(center.activity?.receivedWeight || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} kg</td>
                      <td>{Number(center.activity?.recycledWeight || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} kg</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!overview.centers.length && (
                <div className="mt-4">
                  <DashboardEmptyState
                    icon="recycle"
                    title="No recycling centers registered yet"
                    message="New center profiles and their activity will appear here."
                  />
                </div>
              )}
            </div>
          </section>

          <section className="dashboard-panel mt-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="eco-kicker">Updates</p>
                <h2 className="dashboard-panel-title mt-1">Unread notifications</h2>
              </div>
              <Link to="/notifications" className="text-sm font-semibold text-emerald-500 hover:text-emerald-700">View all</Link>
            </div>
            {notificationError && <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200" role="alert">{notificationError}</p>}
            {!notificationError && notifications.length ? (
              <div className="mt-3 divide-y divide-slate-800">
                {notifications.slice(0, 4).map((notification) => (
                  <article key={notification._id} className="py-3">
                    <p className="text-sm font-bold text-slate-900">{notification.title}</p>
                    <p className="mt-1 text-sm text-slate-500">{notification.message}</p>
                  </article>
                ))}
              </div>
            ) : !notificationError ? (
              <div className="mt-4">
                <DashboardEmptyState
                  icon="bell"
                  title="No unread notifications"
                  message="Platform and verification updates will appear here."
                />
              </div>
            ) : null}
          </section>
        </>
      )}
    </main>
  );
}
