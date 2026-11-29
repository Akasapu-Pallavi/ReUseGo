import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import api from '../services/api';

const currency = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);
const statusText = (value) => value.replaceAll('_', ' ');

export default function PickupDetailsPage() {
  const { id } = useParams();
  const location = useLocation();
  const [pickup, setPickup] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(location.state?.created ? 'Pickup request submitted successfully.' : '');
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    let active = true;
    api.get(`/customer/pickups/${id}`)
      .then(({ data }) => { if (active) setPickup(data.data.pickup); })
      .catch((requestError) => { if (active) setError(requestError.response?.status === 404 ? 'Pickup not found.' : requestError.response?.data?.message || 'Pickup details could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  const cancelPickup = async () => {
    if (!window.confirm('Cancel this pickup request? This cannot be undone.')) return;
    setCancelling(true);
    setError('');
    setMessage('');
    try {
      const { data } = await api.patch(`/customer/pickups/${id}/cancel`);
      setPickup(data.data.pickup);
      setMessage('Pickup cancelled.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Pickup could not be cancelled.');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) return <main className="mx-auto max-w-5xl px-5 py-12 text-slate-300" role="status">Loading pickup details...</main>;
  if (error && !pickup) return <main className="mx-auto max-w-5xl px-5 py-12"><p className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-200" role="alert">{error}</p><Link className="mt-5 inline-block text-emerald-300" to="/pickups">Back to pickup history</Link></main>;

  const address = pickup.addressSnapshot?.addressLine ? pickup.addressSnapshot : pickup.address;
  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4"><div><Link to="/pickups" className="text-sm text-emerald-300 hover:text-emerald-200">← Pickup history</Link><p className="mt-4 text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Request {pickup._id.slice(-8).toUpperCase()}</p><h1 className="mt-2 text-3xl font-bold text-white">Pickup details</h1></div><span className="rounded-full bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-100">{statusText(pickup.status)}</span></div>
      {message && <p className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200" role="status">{message}</p>}
      {error && <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200" role="alert">{error}</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_0.85fr]">
        <div className="space-y-6">
          <section className="border border-slate-800 bg-slate-900/70 p-5 sm:p-6"><h2 className="text-lg font-semibold text-white">Request information</h2><dl className="mt-4 grid gap-4 sm:grid-cols-2"><div><dt className="text-xs uppercase tracking-wide text-slate-400">Material</dt><dd className="mt-1 text-white">{pickup.category?.name || 'Unavailable'}</dd></div><div><dt className="text-xs uppercase tracking-wide text-slate-400">Estimated weight</dt><dd className="mt-1 text-white">{pickup.estimatedWeight} {pickup.category?.unit || 'kg'}</dd></div><div><dt className="text-xs uppercase tracking-wide text-slate-400">Preferred collection</dt><dd className="mt-1 text-white">{pickup.preferredDateTime ? new Date(pickup.preferredDateTime).toLocaleDateString() : 'Not set'} · {pickup.preferredTimeSlot?.toLowerCase()}</dd></div><div><dt className="text-xs uppercase tracking-wide text-slate-400">Submitted</dt><dd className="mt-1 text-white">{new Date(pickup.createdAt).toLocaleString()}</dd></div><div><dt className="text-xs uppercase tracking-wide text-slate-400">Estimated value</dt><dd className="mt-1 font-semibold text-emerald-300">{currency(pickup.estimatedValue)}</dd></div>{pickup.status === 'COMPLETED' && <div><dt className="text-xs uppercase tracking-wide text-slate-400">Final value</dt><dd className="mt-1 font-semibold text-emerald-300">{currency(pickup.finalValue)}</dd></div>}</dl>{pickup.notes && <div className="mt-5 border-t border-slate-800 pt-4"><h3 className="text-xs uppercase tracking-wide text-slate-400">Notes</h3><p className="mt-1 whitespace-pre-wrap text-sm text-slate-200">{pickup.notes}</p></div>}</section>
          <section className="border border-slate-800 bg-slate-900/70 p-5 sm:p-6"><h2 className="text-lg font-semibold text-white">Pickup address</h2>{address ? <div className="mt-3 text-sm leading-6 text-slate-300"><p className="font-medium text-white">{address.label} · {address.fullName}</p><p>{address.phone}</p><p>{address.addressLine || address.street}, {address.city}, {address.state} {address.postalCode || address.pincode}</p></div> : <p className="mt-3 text-sm text-slate-400">Address details are unavailable.</p>}</section>
          {pickup.collector && <section className="border border-slate-800 bg-slate-900/70 p-5 sm:p-6"><h2 className="text-lg font-semibold text-white">Assigned collector</h2><p className="mt-3 text-slate-200">{pickup.collector.name}</p>{pickup.collector.phone && <p className="mt-1 text-sm text-slate-400">{pickup.collector.phone}</p>}</section>}
        </div>

        <aside className="h-fit border border-slate-800 bg-slate-900/70 p-5 sm:p-6"><h2 className="text-lg font-semibold text-white">Status history</h2>{pickup.statusHistory?.length ? <ol className="mt-5 space-y-5 border-l border-slate-700 pl-5">{pickup.statusHistory.map((entry, index) => <li key={`${entry.status}-${entry.changedAt}-${index}`} className="relative"><span className="absolute -left-[1.55rem] top-1.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-4 ring-slate-900" /><p className="font-medium text-white">{statusText(entry.status)}</p><p className="mt-1 text-xs text-slate-400">{new Date(entry.changedAt).toLocaleString()}</p>{entry.note && <p className="mt-1 text-sm text-slate-300">{entry.note}</p>}</li>)}</ol> : <p className="mt-4 text-sm text-slate-400">No status updates yet.</p>}{pickup.status === 'PENDING' && <button className="mt-7 w-full rounded-lg border border-rose-500/50 px-4 py-2.5 font-semibold text-rose-200 hover:bg-rose-500/10 disabled:opacity-50" disabled={cancelling} onClick={cancelPickup}>{cancelling ? 'Cancelling...' : 'Cancel pickup request'}</button>}</aside>
      </div>
    </main>
  );
}
