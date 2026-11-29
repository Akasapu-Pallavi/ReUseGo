import { useEffect, useState } from 'react';
import api from '../services/api';

const weight = (value) => `${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} kg`;

export default function AdminRecyclingCentersPage() {
  const [centers, setCenters] = useState([]);
  const [filter, setFilter] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/admin/recycling-centers', { params: filter ? { verificationStatus: filter } : {} })
      .then(({ data }) => { if (active) setCenters(data.data.centers); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Recycling centers could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filter, reloadKey]);

  const updateCenter = async (center, endpoint, body) => {
    setWorkingId(center._id);
    setError('');
    try {
      await api.patch(`/admin/recycling-centers/${center._id}/${endpoint}`, body);
      setLoading(true);
      setReloadKey((key) => key + 1);
      if (details?.center?._id === center._id) setDetails(null);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'The recycling center could not be updated.');
    } finally {
      setWorkingId('');
    }
  };

  const showDetails = async (center) => {
    setError('');
    try {
      const { data } = await api.get(`/admin/recycling-centers/${center._id}`);
      setDetails(data.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Center activity could not be loaded.');
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Administration</p>
          <h1 className="mt-2 text-3xl font-bold text-white">Recycling centers</h1>
          <p className="mt-2 text-slate-400">Review registrations, manage account access, and monitor recorded recycling activity.</p>
        </div>
        <label className="text-sm text-slate-300">Verification status
          <select value={filter} onChange={(event) => { setError(''); setLoading(true); setFilter(event.target.value); }} className="ml-3 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white">
            <option value="">All centers</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option>
          </select>
        </label>
      </header>

      {error && <p className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-200" role="alert">{error}</p>}
      {loading ? <p className="py-10 text-slate-300" role="status">Loading recycling centers...</p> : (
        <div className="mt-6 overflow-x-auto border border-slate-800">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-400">
              <tr><th className="px-4 py-3">Center / contact</th><th className="px-4 py-3">Verification / account</th><th className="px-4 py-3">Activity</th><th className="px-4 py-3">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {centers.map((center) => (
                <tr key={center._id} className="bg-slate-950/40 align-top">
                  <td className="px-4 py-4">
                    <p className="font-semibold text-white">{center.businessName}</p>
                    <p className="mt-1 text-slate-300">{center.user?.name} · {center.user?.email}</p>
                    <p className="mt-1 text-xs text-slate-500">{[center.city, center.state].filter(Boolean).join(', ') || center.address || 'Location not set'}</p>
                  </td>
                  <td className="px-4 py-4">
                    <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-200">{center.verificationStatus}</span>
                    <p className={`mt-2 text-xs ${center.user?.status === 'ACTIVE' ? 'text-emerald-300' : 'text-rose-300'}`}>{center.user?.status || 'Account unavailable'}</p>
                  </td>
                  <td className="px-4 py-4 text-slate-300">
                    <p>{center.activity.receivedRecords} intake records · {center.activity.processedRecords} processed</p>
                    <p className="mt-1 text-xs text-slate-400">Received {weight(center.activity.receivedWeight)} · Recycled {weight(center.activity.recycledWeight)}</p>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => showDetails(center)} className="rounded border border-slate-600 px-3 py-1.5 text-xs font-medium text-white hover:border-slate-400">Details</button>
                      {center.verificationStatus !== 'APPROVED' && <button type="button" disabled={workingId === center._id} onClick={() => updateCenter(center, 'verification', { verificationStatus: 'APPROVED' })} className="rounded bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-slate-950 disabled:opacity-50">Verify</button>}
                      {center.verificationStatus !== 'REJECTED' && <button type="button" disabled={workingId === center._id} onClick={() => updateCenter(center, 'verification', { verificationStatus: 'REJECTED' })} className="rounded bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 disabled:opacity-50">Reject</button>}
                      {center.user?.status === 'ACTIVE'
                        ? <button type="button" disabled={workingId === center._id} onClick={() => updateCenter(center, 'account-status', { status: 'SUSPENDED' })} className="rounded border border-amber-500/40 px-3 py-1.5 text-xs font-medium text-amber-200 disabled:opacity-50">Suspend</button>
                        : <button type="button" disabled={workingId === center._id} onClick={() => updateCenter(center, 'account-status', { status: 'ACTIVE' })} className="rounded border border-emerald-500/40 px-3 py-1.5 text-xs font-medium text-emerald-200 disabled:opacity-50">Reactivate</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!centers.length && <p className="p-8 text-center text-slate-400">No recycling centers match this filter.</p>}
        </div>
      )}

      {details && (
        <section className="mt-8 border border-slate-700 bg-slate-900/70 p-5 sm:p-7" aria-label="Center activity details">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-xs uppercase tracking-wide text-emerald-300">Center activity</p><h2 className="mt-1 text-xl font-bold text-white">{details.center.businessName}</h2><p className="mt-1 text-sm text-slate-400">{details.center.user?.name} · {details.center.user?.phone}</p></div>
            <button type="button" onClick={() => setDetails(null)} className="rounded border border-slate-600 px-3 py-1.5 text-sm text-white">Close</button>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-4">
            <p className="bg-slate-950 p-3 text-sm text-slate-300">Intake records <strong className="block text-lg text-white">{details.activity.receivedRecords}</strong></p>
            <p className="bg-slate-950 p-3 text-sm text-slate-300">Processed records <strong className="block text-lg text-white">{details.activity.processedRecords}</strong></p>
            <p className="bg-slate-950 p-3 text-sm text-slate-300">Received weight <strong className="block text-lg text-white">{weight(details.activity.receivedWeight)}</strong></p>
            <p className="bg-slate-950 p-3 text-sm text-slate-300">Recycled weight <strong className="block text-lg text-white">{weight(details.activity.recycledWeight)}</strong></p>
          </div>
          <h3 className="mt-6 font-semibold text-white">Recent inventory records</h3>
          <div className="mt-2 divide-y divide-slate-800">
            {details.inventory.map((record) => <p key={record._id} className="flex flex-wrap justify-between gap-2 py-3 text-sm text-slate-300"><span>{record.category?.name || 'Waste'} · {record.processingStatus.replaceAll('_', ' ')}</span><span>Received {weight(record.receivedWeight)} · Recycled {weight(record.recycledWeight)}</span></p>)}
            {!details.inventory.length && <p className="py-3 text-sm text-slate-400">No intake records.</p>}
          </div>
        </section>
      )}
    </main>
  );
}
