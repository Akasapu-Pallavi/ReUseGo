import { useEffect, useState } from 'react';
import api from '../services/api';
import EcoIcon from '../components/EcoIcon';
import DashboardEmptyState from '../components/DashboardEmptyState';

const weight = (value) => `${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} kg`;
const date = (value) => value ? new Date(value).toLocaleDateString() : '—';
const statIcons = ['box', 'clock', 'truck', 'check', 'leaf'];

export default function RecyclingCenterDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/recycling-center/dashboard')
      .then(({ data }) => { if (active) setDashboard(data.data); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Recycling center dashboard could not be loaded.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <main className="mx-auto max-w-7xl px-5 py-12 text-slate-300" role="status">Loading recycling center dashboard...</main>;
  if (error) return <main className="mx-auto max-w-7xl px-5 py-12"><p className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-red-200" role="alert">{error}</p></main>;

  const { summary, center } = dashboard;
  const cards = [
    { label: 'Incoming recyclable waste', value: weight(summary.totalIncomingWeight), color: '#16834a', tint: '#e8f4e7' },
    { label: 'Pending deliveries', value: summary.pendingPickupRequests, color: '#9a7211', tint: '#fff3d4' },
    { label: 'Accepted deliveries', value: summary.acceptedPickupRequests, color: '#118c82', tint: '#e2f5f1' },
    { label: 'Completed records', value: summary.completedRecyclingRecords, color: '#16834a', tint: '#e8f4e7' },
    { label: 'Total recycled weight', value: weight(summary.totalRecycledWeight), color: '#5d8a34', tint: '#eff6df' },
  ];

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="dashboard-welcome flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="eco-kicker">Recycling partner workspace</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">{center.businessName}</h1>
          <p className="mt-2 text-slate-500">Collector deliveries, intake, and recycling activity.</p>
        </div>
        <span className={`w-fit rounded-full px-3 py-1.5 text-sm font-bold ${center.verificationStatus === 'APPROVED' ? 'bg-emerald-400/10 text-emerald-300' : center.verificationStatus === 'REJECTED' ? 'bg-rose-400/10 text-rose-200' : 'bg-amber-400/10 text-amber-200'}`}>
          {center.verificationStatus}
        </span>
      </header>

      {center.verificationStatus !== 'APPROVED' && (
        <p className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
          Your profile is awaiting administrator verification. You can complete your center profile, but intake is available after approval.
        </p>
      )}

      <section aria-label="Recycling center activity" className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {cards.map((card, index) => (
          <article key={card.label} className="dashboard-stat-card" style={{ '--stat-color': card.color, '--stat-tint': card.tint }}>
            <span className="dashboard-stat-icon"><EcoIcon name={statIcons[index]} className="h-5 w-5" /></span>
            <p className="dashboard-stat-label">{card.label}</p>
            <p className="dashboard-stat-value">{card.value}</p>
          </article>
        ))}
      </section>

      <section className="mt-6 grid gap-5 xl:grid-cols-[1.05fr_0.95fr]">
        <div className="dashboard-panel min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eco-kicker">Materials on site</p>
              <h2 className="dashboard-panel-title mt-1">Waste category breakdown</h2>
            </div>
            <p className="text-xs text-slate-500">Recycled share of received weight</p>
          </div>
          <div className="mt-4 divide-y divide-slate-800">
            {dashboard.categoryBreakdown.length ? dashboard.categoryBreakdown.map((item) => {
              const recycleRate = item.receivedWeight
                ? Math.min(100, (item.recycledWeight / item.receivedWeight) * 100)
                : 0;
              return (
                <div key={item.category} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{item.category}</span>
                    <span className="text-sm text-slate-500">Received {weight(item.receivedWeight)} · Recycled {weight(item.recycledWeight)}</span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-700" role="progressbar" aria-label={`${item.category} recycled share`} aria-valuenow={Math.round(recycleRate)} aria-valuemin={0} aria-valuemax={100}>
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${recycleRate}%` }} />
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Remaining {weight(item.remainingWeight)} · {Math.round(recycleRate)}% of received quantity recycled</p>
                </div>
              );
            }) : (
              <div className="py-4">
                <DashboardEmptyState
                  icon="recycle"
                  title="No deliveries received yet"
                  message={center.verificationStatus === 'APPROVED'
                    ? 'When a collector delivery is received, its category and weight will appear here.'
                    : 'Complete your center profile and wait for verification before receiving deliveries.'}
                />
              </div>
            )}
          </div>
        </div>

        <div className="dashboard-panel min-w-0">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="eco-kicker">Activity feed</p>
              <h2 className="dashboard-panel-title mt-1">Recent transactions</h2>
            </div>
            <span className="dashboard-stat-icon mb-0"><EcoIcon name="recycle" className="h-5 w-5" /></span>
          </div>
          <div className="mt-3 divide-y divide-slate-800">
            {dashboard.recentTransactions.length ? dashboard.recentTransactions.map((transaction) => (
              <div key={transaction._id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p className="font-bold text-slate-900">{transaction.category?.name || 'Waste intake'}</p>
                  <p className="mt-1 text-sm text-slate-500">{date(transaction.transactionDate)} · Received {weight(transaction.receivedWeight)}</p>
                </div>
                <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-bold text-slate-700">{transaction.processingStatus.replaceAll('_', ' ')}</span>
              </div>
            )) : (
              <div className="py-4">
                <DashboardEmptyState
                  icon="box"
                  title="No recycling records yet"
                  message="Transactions will show here after a collector delivery is received."
                />
              </div>
            )}
          </div>
          <div className="mt-4 border-t border-slate-800 pt-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-700">Notifications</h3>
              <EcoIcon name="sparkle" className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-2">
              {dashboard.notifications.length ? dashboard.notifications.map((notification) => (
                <div key={notification._id} className="border-b border-slate-800 py-3 last:border-0">
                  <p className="text-sm font-bold text-slate-900">{notification.title}</p>
                  <p className="mt-1 text-sm text-slate-500">{notification.message}</p>
                </div>
              )) : (
                <div className="py-2">
                  <DashboardEmptyState
                    icon="bell"
                      title="No notifications yet"
                    message="Center updates and delivery notifications will appear here."
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
