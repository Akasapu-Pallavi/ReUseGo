import { useEffect, useState } from 'react';
import api from '../services/api';

const currency = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);

export default function CollectorEarningsPage() {
  const [earnings, setEarnings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/collector/earnings')
      .then(({ data }) => { if (active) setEarnings(data.data); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Earnings could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="mb-7 border-b border-slate-800 pb-6"><p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Completed collections</p><h1 className="mt-2 text-3xl font-bold text-white">Earnings record</h1></header>
      {error && <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-200" role="alert">{error}</p>}
      {loading ? <p className="py-8 text-slate-300" role="status">Loading completed pickup values...</p> : <><section className="grid gap-4 sm:grid-cols-2"><div className="border-l-2 border-emerald-400 bg-slate-900/70 p-5"><p className="text-xs uppercase tracking-wide text-slate-400">Completed pickup value</p><p className="mt-2 text-3xl font-bold text-white">{currency(earnings.totalEarnings)}</p></div><div className="border-l-2 border-slate-500 bg-slate-900/70 p-5"><p className="text-xs uppercase tracking-wide text-slate-400">Completed pickups</p><p className="mt-2 text-3xl font-bold text-white">{earnings.completedPickupCount}</p></div></section><p className="mt-4 border border-amber-500/20 bg-amber-500/5 p-4 text-sm leading-6 text-amber-100">{earnings.settlementNote}</p>{earnings.pickups.length === 0 ? <p className="mt-6 border border-dashed border-slate-700 p-7 text-slate-400">Completed pickup values will appear here.</p> : <div className="mt-6 overflow-x-auto border border-slate-800"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3">Completed</th><th className="px-4 py-3">Waste category</th><th className="px-4 py-3">Actual weight</th><th className="px-4 py-3">Recorded value</th></tr></thead><tbody className="divide-y divide-slate-800">{earnings.pickups.map((pickup) => <tr key={pickup._id} className="text-slate-200"><td className="px-4 py-3">{pickup.completedAt ? new Date(pickup.completedAt).toLocaleDateString() : 'Date unavailable'}</td><td className="px-4 py-3">{pickup.category?.name || 'Category unavailable'}</td><td className="px-4 py-3">{pickup.actualWeight} {pickup.category?.unit || 'kg'}</td><td className="px-4 py-3 font-medium text-emerald-300">{currency(pickup.finalValue)}</td></tr>)}</tbody></table></div>}</>}
    </main>
  );
}
