import { useEffect, useState } from 'react';
import api from '../services/api';

const flow = { ACCEPTED: 'ON_THE_WAY', ON_THE_WAY: 'ARRIVED', ARRIVED: 'COLLECTING' };
const label = (status) => status.replaceAll('_', ' ');

export default function CollectorActivePickupPage() {
  const [pickups, setPickups] = useState([]);
  const [categories, setCategories] = useState([]);
  const [forms, setForms] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadActive = async () => {
    const { data } = await api.get('/collector/pickups/active');
    setPickups(data.data.pickups);
  };

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/collector/pickups/active'), api.get('/collector/categories')])
      .then(([pickupResponse, categoryResponse]) => {
        if (!active) return;
        setPickups(pickupResponse.data.data.pickups);
        setCategories(categoryResponse.data.data.categories);
      })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Active pickups could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const updatePickup = async (pickup, nextStatus) => {
    const completion = nextStatus === 'COMPLETED';
    const form = forms[pickup._id] || { actualWeight: '', categoryId: pickup.category?._id || '' };
    const actualWeight = Number(form.actualWeight);
    if (completion && (!Number.isFinite(actualWeight) || actualWeight <= 0)) {
      setError('Enter a valid actual collected weight before completing the pickup.');
      return;
    }
    setSavingId(pickup._id);
    setError('');
    setMessage('');
    try {
      const body = completion
        ? { status: nextStatus, actualWeight, ...(form.categoryId ? { categoryId: form.categoryId } : {}) }
        : { status: nextStatus };
      const { data } = await api.patch(`/collector/pickups/${pickup._id}/status`, body);
      const updatedPickup = data.data.pickup;
      setPickups((current) => completion
        ? current.filter((item) => item._id !== pickup._id)
        : current.map((item) => item._id === pickup._id ? { ...item, ...updatedPickup } : item));
      setMessage(completion ? `Pickup completed. Server-calculated final value: ${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(data.data.pickup.finalValue)}.` : `Pickup moved to ${label(nextStatus)}.`);
      try {
        await loadActive();
      } catch (refreshError) {
        setError(`Pickup status was updated, but active pickups could not be refreshed: ${refreshError.response?.data?.message || refreshError.message}`);
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Pickup status could not be updated.');
    } finally {
      setSavingId('');
    }
  };

  if (loading) return <main className="mx-auto max-w-6xl px-5 py-12 text-slate-300" role="status">Loading active pickups...</main>;

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="mb-7 border-b border-slate-800 pb-6"><p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Assigned work</p><h1 className="mt-2 text-3xl font-bold text-white">Active pickups</h1><p className="mt-2 text-slate-400">Advance each pickup through its assigned collection steps.</p></header>
      {error && <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200" role="alert">{error}</p>}
      {message && <p className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200" role="status">{message}</p>}
      {pickups.length === 0 ? <p className="border border-dashed border-slate-700 p-7 text-slate-400">No active pickups assigned. Accepted requests will appear here.</p> : (
        <div className="space-y-5">
          {pickups.map((pickup) => {
            const nextStatus = flow[pickup.status];
            const completion = pickup.status === 'COLLECTING';
            const form = forms[pickup._id] || { actualWeight: '', categoryId: pickup.category?._id || '' };
            const address = pickup.addressSnapshot;
            return <article key={pickup._id} className="border border-slate-800 bg-slate-900/70 p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-mono text-xs text-slate-500">{pickup._id.slice(-8).toUpperCase()}</p><h2 className="mt-1 text-xl font-semibold text-white">{pickup.category?.name}</h2><p className="mt-1 text-sm text-slate-400">{pickup.estimatedWeight} {pickup.category?.unit} estimated · {new Date(pickup.preferredDateTime).toLocaleDateString()} · {pickup.preferredTimeSlot?.toLowerCase()}</p></div><span className="rounded-full bg-amber-400/10 px-3 py-1.5 text-sm font-semibold text-amber-200">{label(pickup.status)}</span></div><div className="mt-5 grid gap-5 border-t border-slate-800 pt-4 md:grid-cols-2"><div><h3 className="text-sm font-semibold text-white">Collection address</h3>{address ? <p className="mt-2 text-sm leading-6 text-slate-300">{address.label} · {address.fullName}<br />{address.phone}<br />{address.addressLine}, {address.city}, {address.state} {address.postalCode}</p> : <p className="mt-2 text-sm text-slate-400">Address details unavailable.</p>}<h3 className="mt-4 text-sm font-semibold text-white">Customer contact</h3><p className="mt-1 text-sm text-slate-300">{pickup.customer?.name || 'Customer'}</p>{pickup.customer?.phone && <p className="text-sm text-slate-400">{pickup.customer.phone}</p>}</div><div>{completion ? <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); updatePickup(pickup, 'COMPLETED'); }}><h3 className="text-sm font-semibold text-white">Complete collection</h3><label className="block text-sm text-slate-300">Actual collected weight ({pickup.category?.unit || 'kg'})<input className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-emerald-400" type="number" min="0.01" step="0.01" required value={form.actualWeight} onChange={(event) => setForms((current) => ({ ...current, [pickup._id]: { ...form, actualWeight: event.target.value } }))} /></label><label className="block text-sm text-slate-300">Verified waste category<select className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-emerald-400" value={form.categoryId} onChange={(event) => setForms((current) => ({ ...current, [pickup._id]: { ...form, categoryId: event.target.value } }))}><option value="">Keep original: {pickup.category?.name}</option>{categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}</select></label><p className="text-xs text-slate-500">Final value is calculated using the server's current category price.</p><button className="rounded-lg bg-emerald-400 px-4 py-2.5 font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-60" disabled={savingId === pickup._id}>{savingId === pickup._id ? 'Completing...' : 'Complete pickup'}</button></form> : <div><h3 className="text-sm font-semibold text-white">Next step</h3><p className="mt-2 text-sm text-slate-400">{label(nextStatus)}</p><button className="mt-4 rounded-lg bg-emerald-400 px-4 py-2.5 font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-60" disabled={savingId === pickup._id} onClick={() => updatePickup(pickup, nextStatus)}>{savingId === pickup._id ? 'Updating...' : `Mark ${label(nextStatus).toLowerCase()}`}</button></div>}</div></div></article>;
          })}
        </div>
      )}
    </main>
  );
}
