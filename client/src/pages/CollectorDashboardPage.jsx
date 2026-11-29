import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import EcoIcon from '../components/EcoIcon';
import DashboardEmptyState from '../components/DashboardEmptyState';

const currency = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);
const statusLabel = (status) => status.replaceAll('_', ' ');
const statIcons = ['box', 'clock', 'check', 'leaf', 'wallet'];

export default function CollectorDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/collector/dashboard')
      .then(({ data }) => { if (active) setDashboard(data.data); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Collector dashboard could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <main className="mx-auto max-w-7xl px-5 py-12 text-slate-300" role="status">Loading collector dashboard...</main>;
  if (error) return <main className="mx-auto max-w-7xl px-5 py-12"><p className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-red-200" role="alert">{error}</p></main>;

  const { summary } = dashboard;
  const stats = [
    { label: 'Available requests', value: summary.availablePickups, color: '#16834a', tint: '#e8f4e7' },
    { label: 'Active pickups', value: summary.activePickups, color: '#168a80', tint: '#e2f5f1' },
    { label: 'Completed pickups', value: summary.completedPickups, color: '#16834a', tint: '#e8f4e7' },
    { label: 'Collected weight', value: `${summary.totalCollectedWeight} kg`, color: '#5d8a34', tint: '#eff6df' },
    { label: 'Recorded earnings', value: currency(summary.totalEarnings), color: '#9a7211', tint: '#fff3d4' },
  ];
  const recentStatusCounts = dashboard.recentPickups.reduce((counts, pickup) => {
    const label = statusLabel(pickup.status);
    counts[label] = (counts[label] || 0) + 1;
    return counts;
  }, {});
  const maxRecentStatusCount = Math.max(0, ...Object.values(recentStatusCounts));
  const activePickupEmptyTitle = dashboard.verificationStatus !== 'APPROVED'
    ? 'Verification required'
    : summary.availablePickups > 0
      ? 'Ready for your next pickup?'
      : 'No deliveries available yet';
  const activePickupEmptyMessage = dashboard.verificationStatus !== 'APPROVED'
    ? 'Eligible delivery requests will appear after your collector profile is approved.'
    : summary.availablePickups > 0
      ? `${summary.availablePickups} request${summary.availablePickups === 1 ? '' : 's'} available. Open Requests in the navigation to review them.`
      : 'There are no open requests for your profile right now. Check Requests again later.';

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="dashboard-welcome flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eco-kicker">Collector workspace</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Welcome back, {dashboard.collectorName}</h1>
          <p className="mt-2 text-slate-500">Your assigned work and collection record.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className={`rounded-full px-3 py-1.5 text-sm font-bold ${dashboard.verificationStatus === 'APPROVED' ? 'bg-emerald-400/10 text-emerald-300' : dashboard.verificationStatus === 'REJECTED' ? 'bg-rose-400/10 text-rose-200' : 'bg-amber-400/10 text-amber-200'}`}>{dashboard.verificationStatus}</span>
          <span className="rounded-full bg-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-700">{dashboard.availability}</span>
        </div>
      </header>

      {dashboard.verificationStatus !== 'APPROVED' && <p className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">Pickup requests and assignment are available after an administrator approves your collector profile.</p>}

      <section aria-label="Collector activity" className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {stats.map((stat, index) => (
          <article key={stat.label} className="dashboard-stat-card" style={{ '--stat-color': stat.color, '--stat-tint': stat.tint }}>
            <span className="dashboard-stat-icon"><EcoIcon name={statIcons[index]} className="h-5 w-5" /></span>
            <p className="dashboard-stat-label">{stat.label}</p>
            <p className="dashboard-stat-value">{stat.value}</p>
          </article>
        ))}
      </section>

      <section className="dashboard-panel mt-5" aria-label="Recent pickup status chart">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eco-kicker">Recent work</p>
            <h2 className="dashboard-panel-title mt-1">Latest pickup status mix</h2>
          </div>
          <p className="text-xs text-slate-500">Counts from the latest {dashboard.recentPickups.length} pickup records (up to 5)</p>
        </div>
        {dashboard.recentPickups.length > 1 ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(recentStatusCounts).map(([label, count]) => (
              <div key={label} className="rounded-xl bg-slate-950/40 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold capitalize text-slate-700">{label.toLowerCase()}</span>
                  <span className="text-sm font-extrabold text-slate-900">{count}</span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-700" role="progressbar" aria-label={`${label} among recent pickups`} aria-valuenow={count} aria-valuemin={0} aria-valuemax={maxRecentStatusCount}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${(count / maxRecentStatusCount) * 100}%`,
                      backgroundColor: label === 'COMPLETED' ? '#16834a' : label === 'CANCELLED' ? '#8a9a8f' : '#16b8a6',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4">
            <DashboardEmptyState
              icon="chart"
              title={dashboard.recentPickups.length ? 'More activity needed for a chart' : 'No pickup activity yet'}
              message={dashboard.recentPickups.length
                ? 'Your latest pickup is listed below. Status patterns will appear after more requests.'
                : 'Once you accept or complete a pickup, its status will be reflected here.'}
            />
          </div>
        )}
      </section>

      <section className="mt-6 grid gap-5 lg:grid-cols-2">
        <div className="dashboard-panel min-w-0">
          <div className="flex items-center justify-between gap-3">
            <h2 className="dashboard-panel-title">Active pickup</h2>
          </div>
          {dashboard.activePickup ? (
            <Link to="/collector/active-pickup" className="mt-4 block rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 hover:border-emerald-500/40">
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <p className="text-sm text-slate-500">{dashboard.activePickup.category?.name}</p>
                  <p className="mt-1 font-bold text-slate-900">{dashboard.activePickup.estimatedWeight} {dashboard.activePickup.category?.unit} estimated</p>
                </div>
                <span className="rounded-full bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-200">{statusLabel(dashboard.activePickup.status)}</span>
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-sm text-slate-500"><EcoIcon name="pin" className="h-4 w-4" />{dashboard.activePickup.addressSnapshot?.city}, {dashboard.activePickup.addressSnapshot?.state}</p>
            </Link>
          ) : (
            <div className="mt-4">
              <DashboardEmptyState
                icon="truck"
                title={activePickupEmptyTitle}
                message={activePickupEmptyMessage}
              />
            </div>
          )}
        </div>

        <div className="dashboard-panel min-w-0">
          <div className="flex items-center justify-between gap-3">
            <h2 className="dashboard-panel-title">Recent pickup history</h2>
          </div>
          <div className="mt-3 divide-y divide-slate-800">
            {dashboard.recentPickups.length ? dashboard.recentPickups.map((pickup) => (
              <div key={pickup._id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p className="font-semibold text-slate-900">{pickup.category?.name || 'Waste collection'}</p>
                  <p className="mt-1 text-sm text-slate-500">{new Date(pickup.completedAt || pickup.updatedAt).toLocaleDateString()}</p>
                </div>
                <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-bold text-slate-700">{statusLabel(pickup.status)}</span>
              </div>
            )) : (
              <div className="py-4">
                <DashboardEmptyState
                  icon="box"
                  title="No pickup history yet"
                  message="Accepted and completed requests will appear here as you work."
                />
              </div>
            )}
          </div>
          <div className="mt-4 flex items-center gap-4 rounded-xl bg-slate-950/40 p-4">
            <span className="dashboard-stat-icon mb-0"><EcoIcon name="sparkle" className="h-5 w-5" /></span>
            <div>
              <p className="text-sm font-bold text-slate-800">Collector rating</p>
              <p className="mt-1 text-sm text-slate-500">{summary.averageRating === null ? 'No customer ratings yet' : `${summary.averageRating.toFixed(1)} / 5 from ${summary.ratingCount} rating${summary.ratingCount === 1 ? '' : 's'}`}</p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
