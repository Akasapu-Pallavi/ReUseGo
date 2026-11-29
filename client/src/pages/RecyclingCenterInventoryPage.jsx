import { useEffect, useState } from 'react';
import api from '../services/api';

const weight = (value) => `${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} kg`;

export default function RecyclingCenterInventoryPage() {
  const [inventory, setInventory] = useState([]);
  const [recycledWeights, setRecycledWeights] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/recycling-center/inventory')
      .then(({ data }) => { if (active) setInventory(data.data.inventory); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Inventory could not be loaded.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const processRecord = async (record) => {
    const recycledWeight = Number(recycledWeights[record._id]);
    setError('');
    setNotice('');
    setSavingId(record._id);
    try {
      const { data } = await api.patch(`/recycling-center/inventory/${record._id}/process`, { recycledWeight });
      setInventory((current) => current.map((item) => item._id === record._id ? { ...item, ...data.data.inventory } : item));
      setNotice('Recycling record processed.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Recycling record could not be processed.');
    } finally {
      setSavingId('');
    }
  };

  if (loading) return <main className="mx-auto max-w-7xl px-5 py-12 text-slate-300" role="status">Loading inventory...</main>;

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="border-b border-slate-800 pb-6">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Intake ledger</p>
        <h1 className="mt-2 text-3xl font-bold text-white">Inventory and recycling records</h1>
        <p className="mt-2 text-slate-400">Each completed collector delivery is recorded once. Finalize processing with the quantity recycled; remaining stock is calculated by the server.</p>
      </header>
      {error && <p className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-200" role="alert">{error}</p>}
      {notice && <p className="mt-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-200" role="status">{notice}</p>}

      <div className="mt-6 overflow-x-auto border border-slate-800">
        <table className="w-full min-w-[850px] text-left text-sm">
          <thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-400">
            <tr><th className="px-4 py-3">Category / delivery</th><th className="px-4 py-3">Received</th><th className="px-4 py-3">Recycled</th><th className="px-4 py-3">Remaining</th><th className="px-4 py-3">Date / status</th><th className="px-4 py-3">Processing</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {inventory.map((record) => (
              <tr key={record._id} className="bg-slate-950/40 align-top">
                <td className="px-4 py-4"><p className="font-medium text-white">{record.category?.name || 'Waste'}</p><p className="mt-1 text-xs text-slate-400">Delivery {record.pickup?._id?.slice(-8).toUpperCase() || '—'}</p></td>
                <td className="px-4 py-4 text-slate-200">{weight(record.receivedWeight)}</td>
                <td className="px-4 py-4 text-slate-200">{weight(record.recycledWeight)}</td>
                <td className="px-4 py-4 text-slate-200">{weight(record.currentStock)}</td>
                <td className="px-4 py-4"><p className="text-slate-200">{new Date(record.transactionDate).toLocaleDateString()}</p><span className="mt-1 inline-block rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">{record.processingStatus.replaceAll('_', ' ')}</span></td>
                <td className="px-4 py-4">
                  {record.processingStatus === 'PROCESSED' ? <span className="text-emerald-300">Processed {record.processedAt ? new Date(record.processedAt).toLocaleDateString() : ''}</span> : (
                    <div className="flex items-center gap-2">
                      <label className="sr-only" htmlFor={`recycled-${record._id}`}>Recycled quantity for {record.category?.name}</label>
                      <input id={`recycled-${record._id}`} type="number" min="0.01" max={record.receivedWeight} step="0.01" value={recycledWeights[record._id] || ''} onChange={(event) => setRecycledWeights((current) => ({ ...current, [record._id]: event.target.value }))} className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white" placeholder="kg" />
                      <button type="button" disabled={savingId === record._id} onClick={() => processRecord(record)} className="rounded-lg bg-emerald-400 px-3 py-2 font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-60">{savingId === record._id ? 'Saving' : 'Process'}</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!inventory.length && <div className="mt-6 border border-dashed border-slate-700 p-8 text-center text-slate-400">Inventory is empty. Receive an eligible delivery to start a record.</div>}
    </main>
  );
}
