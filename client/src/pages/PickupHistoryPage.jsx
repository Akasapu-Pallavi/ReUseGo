import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';

const currency = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);
const statusOptions = ['PENDING', 'MATCHING', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'COLLECTING', 'COMPLETED', 'CANCELLED'];

export default function PickupHistoryPage() {
  const [pickups, setPickups] = useState([]);
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const params = {};
    if (status) params.status = status;
    if (from) params.from = from;
    if (to) params.to = `${to}T23:59:59.999`;
    api.get('/customer/pickups/my', { params })
      .then(({ data }) => { if (active) setPickups(data.data.pickups); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Pickup history could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, from, to]);

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="mb-7 border-b border-slate-800 pb-6"><p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Your activity</p><h1 className="mt-2 text-3xl font-bold text-white">Pickup history</h1><p className="mt-2 text-slate-400">Review request details, progress, and final values.</p></header>
      <section aria-label="Pickup filters" className="grid gap-3 border-b border-slate-800 pb-5 sm:grid-cols-3">
        <label className="text-sm text-slate-300">Status<select className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>{statusOptions.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}</select></label>
        <label className="text-sm text-slate-300">Requested from<input className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label className="text-sm text-slate-300">Requested through<input className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      </section>
      {error && <p className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-200" role="alert">{error}</p>}
      {loading ? <p className="py-8 text-slate-300" role="status">Loading pickup history...</p> : pickups.length === 0 ? <p className="mt-6 border border-dashed border-slate-700 p-7 text-slate-400">No pickup requests match these filters.</p> : (
        <div className="mt-5 overflow-x-auto border border-slate-800">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3">Pickup ID</th><th className="px-4 py-3">Waste type</th><th className="px-4 py-3">Est. weight</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Requested</th><th className="px-4 py-3">Est. value</th><th className="px-4 py-3">Final value</th><th className="px-4 py-3" /></tr></thead>
            <tbody className="divide-y divide-slate-800">
              {pickups.map((pickup) => <tr key={pickup._id} className="text-slate-200"><td className="px-4 py-3 font-mono text-xs">{pickup._id.slice(-8).toUpperCase()}</td><td className="px-4 py-3">{pickup.category?.name || 'Category unavailable'}</td><td className="px-4 py-3">{pickup.estimatedWeight} {pickup.category?.unit || 'kg'}</td><td className="px-4 py-3"><span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs">{pickup.status.replaceAll('_', ' ')}</span></td><td className="px-4 py-3">{new Date(pickup.createdAt).toLocaleDateString()}</td><td className="px-4 py-3">{currency(pickup.estimatedValue)}</td><td className="px-4 py-3">{pickup.status === 'COMPLETED' ? currency(pickup.finalValue) : '—'}</td><td className="px-4 py-3"><Link className="font-medium text-emerald-300 hover:text-emerald-200" to={`/pickups/${pickup._id}`}>Details</Link></td></tr>)}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
