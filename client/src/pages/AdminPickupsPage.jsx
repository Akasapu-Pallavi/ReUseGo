import { useEffect, useState } from 'react';
import api from '../services/api';

const statuses = ['PENDING', 'MATCHING', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'COLLECTING', 'COMPLETED', 'CANCELLED'];
const currency = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);

export default function AdminPickupsPage() {
  const [status, setStatus] = useState('');
  const [pickups, setPickups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/admin/pickups', { params: status ? { status } : {} })
      .then(({ data }) => { if (active) setPickups(data.data.pickups); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Pickup operations could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status]);

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-6"><div><p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Admin operations</p><h1 className="mt-2 text-3xl font-bold text-white">Pickup operations</h1><p className="mt-2 text-slate-400">Inspect pickup states without bypassing customer or collector transitions.</p></div><label className="text-sm text-slate-300">Pickup status<select className="mt-1 block rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white" value={status} onChange={(event) => { setLoading(true); setStatus(event.target.value); }}><option value="">All states</option>{statuses.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}</select></label></header>
      {error && <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200" role="alert">{error}</p>}
      {loading ? <p className="py-8 text-slate-300" role="status">Loading pickups...</p> : pickups.length === 0 ? <p className="border border-dashed border-slate-700 p-7 text-slate-400">No pickups match this filter.</p> : <div className="overflow-x-auto border border-slate-800"><table className="w-full min-w-[920px] text-left text-sm"><thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3">Pickup</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Collector</th><th className="px-4 py-3">Material</th><th className="px-4 py-3">Area</th><th className="px-4 py-3">Weight</th><th className="px-4 py-3">Value</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Updated</th></tr></thead><tbody className="divide-y divide-slate-800">{pickups.map((pickup) => <tr key={pickup._id} className="text-slate-200"><td className="px-4 py-3 font-mono text-xs">{pickup._id.toString().slice(-8).toUpperCase()}</td><td className="px-4 py-3">{pickup.customer?.name || 'Customer'}<span className="block text-xs text-slate-500">{pickup.customer?.email}</span></td><td className="px-4 py-3">{pickup.collector?.name || 'Unassigned'}</td><td className="px-4 py-3">{pickup.category?.name || 'Unavailable'}</td><td className="px-4 py-3">{pickup.addressSnapshot?.city || 'Unknown'}, {pickup.addressSnapshot?.state || ''}</td><td className="px-4 py-3">{pickup.actualWeight ?? pickup.estimatedWeight} {pickup.category?.unit || 'kg'}</td><td className="px-4 py-3">{pickup.status === 'COMPLETED' ? currency(pickup.finalValue) : currency(pickup.estimatedValue)}</td><td className="px-4 py-3">{pickup.status.replaceAll('_', ' ')}</td><td className="px-4 py-3">{new Date(pickup.updatedAt).toLocaleString()}</td></tr>)}</tbody></table></div>}
    </main>
  );
}
