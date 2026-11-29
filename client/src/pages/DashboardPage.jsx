import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import EcoIcon from '../components/EcoIcon';
import DashboardEmptyState from '../components/DashboardEmptyState';

const currency = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);
const dateLabel = (value) => value ? new Date(value).toLocaleDateString() : 'Date pending';
const statusClass = (status) => status === 'COMPLETED'
  ? 'bg-emerald-400/10 text-emerald-300'
  : status === 'CANCELLED'
    ? 'bg-slate-700 text-slate-300'
    : 'bg-amber-400/10 text-amber-200';

const statsIcons = ['box', 'check', 'leaf', 'wallet'];

export default function DashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/customer/dashboard')
      .then(({ data }) => { if (active) setDashboard(data.data); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Dashboard could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <main className="mx-auto max-w-7xl px-5 py-12 text-slate-300" role="status">Loading your dashboard...</main>;
  if (error) return <main className="mx-auto max-w-7xl px-5 py-12"><p className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-red-200" role="alert">{error}</p></main>;

  const { summary, activePickup, recentPickups } = dashboard;
  const metrics = [
    { label: 'All pickups', value: summary.totalPickups, color: '#16834a', tint: '#e8f4e7' },
    { label: 'Completed', value: summary.completedPickups, color: '#16834a', tint: '#e8f4e7' },
    { label: 'Recyclables collected', value: `${summary.totalRecyclableWeight} kg`, color: '#118c82', tint: '#e2f5f1' },
    { label: 'Credits earned', value: currency(summary.totalCredits), color: '#9a7211', tint: '#fff3d4' },
  ];
  const completionRate = summary.totalPickups
    ? Math.min(100, (summary.completedPickups / summary.totalPickups) * 100)
    : 0;

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="dashboard-welcome flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eco-kicker">Customer dashboard</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Welcome back{dashboard.customerName ? `, ${dashboard.customerName}` : ''}
          </h1>
          <p className="mt-2 text-slate-500">Your recycling activity, all in one place.</p>
        </div>
        <Link to="/pickups/new" className="nav-button nav-button-primary w-fit">
          Request a pickup <EcoIcon name="arrowRight" className="h-4 w-4" />
        </Link>
      </header>

      <section aria-label="Pickup summary" className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map((metric, index) => (
          <article key={metric.label} className="dashboard-stat-card" style={{ '--stat-color': metric.color, '--stat-tint': metric.tint }}>
            <span className="dashboard-stat-icon"><EcoIcon name={statsIcons[index]} className="h-5 w-5" /></span>
            <p className="dashboard-stat-label">{metric.label}</p>
            <p className="dashboard-stat-value">{metric.value}</p>
          </article>
        ))}
      </section>

      <section className="mt-6 grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="dashboard-panel min-w-0">
          <div className="flex items-center justify-between gap-3">
            <h2 className="dashboard-panel-title">Current pickup</h2>
          </div>
          {activePickup ? (
            <Link to={`/pickups/${activePickup._id}`} className="mt-4 block rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 transition hover:border-emerald-500/40">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-500">{activePickup.category?.name || 'Waste pickup'}</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">{activePickup.estimatedWeight} {activePickup.category?.unit || 'kg'} estimated</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${statusClass(activePickup.status)}`}>{activePickup.status.replaceAll('_', ' ')}</span>
              </div>
              <p className="mt-4 text-sm text-slate-500">{dateLabel(activePickup.preferredDateTime)} · {activePickup.preferredTimeSlot?.toLowerCase()}</p>
            </Link>
          ) : (
            <div className="mt-4">
              <DashboardEmptyState
                icon="truck"
                title="No active pickup"
                message="Request a pickup when you have recyclable materials ready. Your request status will appear here."
              />
            </div>
          )}

          <div className="mt-7 flex items-center justify-between gap-3">
            <h2 className="dashboard-panel-title">Recent activity</h2>
          </div>
          <div className="mt-3 divide-y divide-slate-800 border-y border-slate-800">
            {recentPickups.length ? recentPickups.map((pickup) => (
              <Link key={pickup._id} to={`/pickups/${pickup._id}`} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p className="font-semibold text-slate-900">{pickup.category?.name || 'Waste pickup'} · {pickup.estimatedWeight} {pickup.category?.unit || 'kg'}</p>
                  <p className="mt-1 text-sm text-slate-500">Requested {dateLabel(pickup.createdAt)}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${statusClass(pickup.status)}`}>{pickup.status.replaceAll('_', ' ')}</span>
              </Link>
            )) : (
              <div className="py-4">
                <DashboardEmptyState
                  icon="box"
                  title="No pickup history yet"
                  message="Your completed and active requests will appear here."
                />
              </div>
            )}
          </div>
        </div>

        <aside className="dashboard-panel">
          <p className="eco-kicker">Your impact</p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">Small loops, meaningful change.</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">Environmental totals use completed pickups only. Weight is actual when recorded, otherwise the original estimate; diversion is an estimate, not a verified emissions calculation.</p>
          <div className="mt-6 rounded-xl bg-slate-950/40 p-4">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="font-semibold text-slate-700">Pickup completion</span>
              <span className="font-bold text-emerald-600">{Math.round(completionRate)}%</span>
            </div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-700" role="progressbar" aria-label="Completed pickups" aria-valuenow={Math.round(completionRate)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${completionRate}%` }} />
            </div>
            <p className="mt-2 text-xs text-slate-500">{summary.completedPickups} of {summary.totalPickups} pickups completed</p>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-950/40 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Completed pickups</p>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">{summary.completedPickups}</p>
            </div>
            <div className="rounded-xl bg-slate-950/40 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Estimated diversion</p>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">{summary.estimatedDiversionWeight} kg</p>
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}
