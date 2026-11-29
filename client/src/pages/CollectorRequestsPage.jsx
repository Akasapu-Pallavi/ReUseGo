import { useEffect, useState } from 'react';
import api from '../services/api';

const currency = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);
const timeLabel = (value) => value ? new Date(value).toLocaleDateString() : 'Date not set';

export default function CollectorRequestsPage() {
  const [pickups, setPickups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [acceptingId, setAcceptingId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadRequests = async () => {
    const { data } = await api.get('/collector/requests');
    setPickups(data.data.pickups);
  };

  useEffect(() => {
    let active = true;
    api.get('/collector/requests')
      .then(({ data }) => { if (active) setPickups(data.data.pickups); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Pickup requests could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const acceptPickup = async (pickup) => {
    if (!window.confirm(`Accept pickup ${pickup.displayId}?`)) return;
    setAcceptingId(pickup._id);
    setError('');
    setMessage('');
    try {
      await api.post(`/collector/pickups/${pickup._id}/accept`);
      setPickups((current) => current.filter((item) => item._id !== pickup._id));
      setMessage(`Pickup ${pickup.displayId} assigned to you.`);
      try {
        await loadRequests();
      } catch (refreshError) {
        setError(`Pickup accepted, but the request list could not be refreshed: ${refreshError.response?.data?.message || refreshError.message}`);
      }
    } catch (requestError) {
      let failureMessage = requestError.response?.data?.message || 'Pickup could not be accepted. It may have been claimed by another collector.';
      try {
        await loadRequests();
      } catch (refreshError) {
        failureMessage += ` The request list could not be refreshed: ${refreshError.response?.data?.message || refreshError.message}`;
      }
      setError(failureMessage);
    } finally {
      setAcceptingId('');
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="mb-7 border-b border-slate-800 pb-6"><p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Unassigned work</p><h1 className="mt-2 text-3xl font-bold text-white">Available pickup requests</h1><p className="mt-2 text-slate-400">Only approved, available collectors can view and accept requests.</p></header>
      {error && <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200" role="alert">{error}</p>}
      {message && <p className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200" role="status">{message}</p>}
      {loading ? <p className="py-8 text-slate-300" role="status">Loading available requests...</p> : pickups.length === 0 ? <p className="border border-dashed border-slate-700 p-7 text-slate-400">No eligible pickup requests right now.</p> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {pickups.map((pickup) => <article key={pickup._id} className="border border-slate-800 bg-slate-900/70 p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-mono text-xs text-slate-500">{pickup.displayId}</p><h2 className="mt-1 text-xl font-semibold text-white">{pickup.category?.name}</h2></div><p className="text-right text-lg font-bold text-emerald-300">{currency(pickup.estimatedValue)}<span className="block text-xs font-normal text-slate-500">estimated</span></p></div><dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-800 pt-4 text-sm"><div><dt className="text-xs uppercase text-slate-500">Estimated weight</dt><dd className="mt-1 text-slate-200">{pickup.estimatedWeight} {pickup.category?.unit}</dd></div><div><dt className="text-xs uppercase text-slate-500">Pickup date</dt><dd className="mt-1 text-slate-200">{timeLabel(pickup.preferredDateTime)} · {pickup.preferredTimeSlot?.toLowerCase()}</dd></div><div className="col-span-2"><dt className="text-xs uppercase text-slate-500">Pickup area</dt><dd className="mt-1 text-slate-200">{pickup.pickupArea.label} · {pickup.pickupArea.city}, {pickup.pickupArea.state}</dd></div></dl><p className="mt-4 text-xs text-slate-500">Customer contact and full address are shared only after assignment.</p><button className="mt-5 w-full rounded-lg bg-emerald-400 px-4 py-2.5 font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-60 sm:w-auto" disabled={acceptingId === pickup._id} onClick={() => acceptPickup(pickup)}>{acceptingId === pickup._id ? 'Accepting...' : 'Accept pickup'}</button></article>)}
        </div>
      )}
    </main>
  );
}
