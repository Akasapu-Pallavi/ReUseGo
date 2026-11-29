import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';

const currency = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);

export default function WasteCategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/customer/categories')
      .then(({ data }) => { if (active) setCategories(data.data.categories); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Waste categories could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="flex flex-col gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">What we collect</p><h1 className="mt-2 text-3xl font-bold text-white">Waste categories</h1><p className="mt-2 text-slate-400">Rates and guidance shown here are managed by ReUseGo.</p></div>
        <Link to="/pickups/new" className="w-fit rounded-lg bg-emerald-400 px-5 py-3 font-semibold text-slate-950 hover:bg-emerald-300">Request a pickup</Link>
      </header>
      {loading && <p className="py-10 text-slate-300" role="status">Loading current categories...</p>}
      {error && <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-200" role="alert">{error}</p>}
      {!loading && !error && categories.length === 0 && <p className="mt-8 border border-dashed border-slate-700 p-6 text-slate-400">No collection categories are currently available.</p>}
      {!loading && !error && categories.length > 0 && (
        <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map((category) => (
            <article key={category._id} className="flex min-w-0 flex-col border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex items-start justify-between gap-3"><h2 className="text-xl font-semibold text-white">{category.name}</h2><p className="shrink-0 text-right text-emerald-300"><span className="block text-lg font-bold">{currency(category.basePrice)}</span><span className="text-xs text-slate-400">per {category.unit}</span></p></div>
              <p className="mt-3 text-sm leading-6 text-slate-300">{category.description || 'Accepted recyclable material.'}</p>
              <p className="mt-4 border-t border-slate-800 pt-3 text-sm text-slate-400">Accepted weight: {category.minQuantity}–{category.maxQuantity} {category.unit}</p>
              {category.recyclingInstructions && <div className="mt-3"><h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Preparation</h3><p className="mt-1 text-sm leading-6 text-slate-300">{category.recyclingInstructions}</p></div>}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
