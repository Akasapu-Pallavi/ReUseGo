import { useEffect, useState } from 'react';
import api from '../services/api';

const weight = (value) => `${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} kg`;

export default function RecyclingCenterPickupsPage() {
  const [pickups, setPickups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [receivingId, setReceivingId] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/recycling-center/pickups/available')
      .then(({ data }) => { if (active) setPickups(data.data.pickups); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Available deliveries could not be loaded.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const receivePickup = async (pickupId) => {
    setReceivingId(pickupId);
    setError('');
    setNotice('');
    try {
      await api.post(`/recycling-center/pickups/${pickupId}/receive`);
      setPickups((current) => current.filter((pickup) => pickup._id !== pickupId));
      setNotice('Delivery received and added to your inventory.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'This delivery could not be received.');
    } finally {
      setReceivingId('');
    }
  };

  if (loading) return <main className="mx-auto max-w-7xl px-5 py-12 text-slate-300" role="status">Loading available deliveries...</main>;

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="border-b border-slate-800 pb-6">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Collector handoff</p>
        <h1 className="mt-2 text-3xl font-bold text-white">Available completed deliveries</h1>
        <p className="mt-2 max-w-3xl text-slate-400">Only completed collector pickups are listed. Customer names, contact details, and exact pickup addresses are not shared with the center.</p>
      </header>

      {error && <p className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-200" role="alert">{error}</p>}
      {notice && <p className="mt-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-200" role="status">{notice}</p>}
      <section className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {pickups.map((pickup) => (
          <article key={pickup._id} className="border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-400">Delivery {pickup.displayId}</p>
                <h2 className="mt-1 text-lg font-semibold text-white">{pickup.category?.name || 'Recyclable waste'}</h2>
              </div>
              <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-200">{weight(pickup.actualWeight)}</span>
            </div>
            <dl className="mt-4 space-y-2 text-sm text-slate-300">
              <div className="flex justify-between gap-3"><dt>Estimated amount</dt><dd>{weight(pickup.estimatedWeight)}</dd></div>
              <div className="flex justify-between gap-3"><dt>Pickup area</dt><dd>{[pickup.pickupArea.city, pickup.pickupArea.state].filter(Boolean).join(', ') || 'Not provided'}</dd></div>
              <div className="flex justify-between gap-3"><dt>Collected</dt><dd>{pickup.completedAt ? new Date(pickup.completedAt).toLocaleDateString() : '—'}</dd></div>
            </dl>
            <button type="button" disabled={receivingId === pickup._id} onClick={() => receivePickup(pickup._id)} className="mt-5 w-full rounded-lg bg-emerald-400 px-4 py-2.5 font-semibold text-slate-950 hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60">
              {receivingId === pickup._id ? 'Recording intake...' : 'Receive delivery'}
            </button>
          </article>
        ))}
      </section>
      {!pickups.length && !error && <div className="mt-6 border border-dashed border-slate-700 p-8 text-center text-slate-400">No eligible completed deliveries are available right now.</div>}
    </main>
  );
}
