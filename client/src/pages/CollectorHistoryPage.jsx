import { useEffect, useState } from 'react';
import api from '../services/api';

const currency = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);

export default function CollectorHistoryPage() {
  const [pickups, setPickups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/collector/pickups/history')
      .then(({ data }) => { if (active) setPickups(data.data.pickups); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Collector history could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="mb-7 border-b border-slate-800 pb-6"><p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Completed work</p><h1 className="mt-2 text-3xl font-bold text-white">Pickup history</h1><p className="mt-2 text-slate-400">Only pickups assigned to your collector account are shown.</p></header>
      {error && <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-200" role="alert">{error}</p>}
      {loading ? <p className="py-8 text-slate-300" role="status">Loading collector history...</p> : pickups.length === 0 ? <p className="border border-dashed border-slate-700 p-7 text-slate-400">No completed or cancelled pickups yet.</p> : <div className="overflow-x-auto border border-slate-800"><table className="w-full min-w-[700px] border-collapse text-left text-sm"><thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3">Pickup ID</th><th className="px-4 py-3">Waste type</th><th className="px-4 py-3">Actual weight</th><th className="px-4 py-3">Final value</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-800">{pickups.map((pickup) => <tr key={pickup._id} className="text-slate-200"><td className="px-4 py-3 font-mono text-xs">{pickup.displayId}</td><td className="px-4 py-3">{pickup.category?.name || 'Category unavailable'}</td><td className="px-4 py-3">{pickup.actualWeight === null ? '—' : `${pickup.actualWeight} ${pickup.category?.unit || 'kg'}`}</td><td className="px-4 py-3">{pickup.status === 'COMPLETED' ? currency(pickup.finalValue) : '—'}</td><td className="px-4 py-3">{new Date(pickup.completedAt || pickup.updatedAt).toLocaleDateString()}</td><td className="px-4 py-3"><span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs">{pickup.status.replaceAll('_', ' ')}</span></td></tr>)}</tbody></table></div>}
    </main>
  );
}
