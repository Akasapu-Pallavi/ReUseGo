import { useEffect, useState } from 'react';
import api from '../services/api';

const verificationStates = ['PENDING', 'APPROVED', 'REJECTED'];

export default function AdminCollectorsPage() {
  const [status, setStatus] = useState('PENDING');
  const [collectors, setCollectors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    const params = status ? { verificationStatus: status } : {};
    api.get('/admin/collectors', { params })
      .then(({ data }) => { if (active) setCollectors(data.data.collectors); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Collector records could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status]);

  const updateCollector = async (collector, verificationStatus) => {
    setSavingId(collector.collectorId);
    setError('');
    setMessage('');
    try {
      await api.patch(`/admin/collectors/${collector.collectorId}/verification`, { verificationStatus });
      setCollectors((current) => current
        .map((item) => item.collectorId === collector.collectorId
          ? { ...item, verificationStatus, availability: 'UNAVAILABLE' }
          : item)
        .filter((item) => !status || item.verificationStatus === status));
      setMessage(`${collector.user.name} marked ${verificationStatus.toLowerCase()}. Availability remains off until the collector enables it.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Collector status could not be changed.');
    } finally {
      setSavingId('');
    }
  };

  const toggleAccount = async (collector) => {
    const status = collector.user.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    setSavingId(collector.collectorId);
    setError('');
    setMessage('');
    try {
      const { data } = await api.patch(`/admin/collectors/${collector.collectorId}/account-status`, { status });
      setCollectors((current) => current.map((item) => item.collectorId === collector.collectorId
        ? { ...item, user: data.data.user, availability: data.data.availability }
        : item));
      setMessage(`${data.data.user.name} account ${status.toLowerCase()}.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Collector account status could not be changed.');
    } finally {
      setSavingId('');
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-6"><div><p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Admin operations</p><h1 className="mt-2 text-3xl font-bold text-white">Collector verification</h1><p className="mt-2 text-slate-400">Approval does not automatically make a collector available.</p></div><label className="text-sm text-slate-300">Verification<select className="mt-1 block rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white" value={status} onChange={(event) => { setLoading(true); setStatus(event.target.value); }}><option value="">All statuses</option>{verificationStates.map((item) => <option key={item} value={item}>{item}</option>)}</select></label></header>
      {error && <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200" role="alert">{error}</p>}
      {message && <p className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200" role="status">{message}</p>}
      {loading ? <p className="py-8 text-slate-300" role="status">Loading collectors...</p> : collectors.length === 0 ? <p className="border border-dashed border-slate-700 p-7 text-slate-400">No collectors match this verification filter.</p> : <div className="space-y-3">{collectors.map((collector) => <article key={collector.collectorId} className="border border-slate-800 bg-slate-900/70 p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-lg font-semibold text-white">{collector.user.name}</h2><p className="mt-1 text-sm text-slate-400">{collector.user.email}{collector.user.phone ? ` · ${collector.user.phone}` : ''}</p><p className="mt-2 text-sm text-slate-300">{collector.serviceArea || 'No service area'} · {collector.serviceRadiusKm} km radius · {collector.locationAvailable ? `Location available (${collector.location.city}, ${collector.location.state})` : 'Location unavailable'}</p><p className="mt-1 text-xs text-slate-400">{collector.availability} · {collector.activeWorkload} active · {collector.averageRating === null ? 'Unrated' : `${collector.averageRating.toFixed(1)} / 5 (${collector.ratingCount})`}</p><p className="mt-1 text-xs text-slate-500">Accepted: {collector.acceptedMaterials.length ? collector.acceptedMaterials.join(', ') : 'All active categories'}</p></div><div className="flex flex-wrap gap-2">{collector.verificationStatus !== 'APPROVED' && <button disabled={savingId === collector.collectorId} onClick={() => updateCollector(collector, 'APPROVED')} className="rounded-lg bg-emerald-400 px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">Approve</button>}{collector.verificationStatus !== 'REJECTED' && <button disabled={savingId === collector.collectorId} onClick={() => updateCollector(collector, 'REJECTED')} className="rounded-lg border border-rose-500/40 px-3 py-2 text-sm font-medium text-rose-200 hover:bg-rose-500/10 disabled:opacity-50">Reject</button>}<button disabled={savingId === collector.collectorId} onClick={() => toggleAccount(collector)} className="rounded-lg border border-slate-600 px-3 py-2 text-sm text-white hover:border-slate-400 disabled:opacity-50">{collector.user.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}</button></div></div></article>)}</div>}
    </main>
  );
}
