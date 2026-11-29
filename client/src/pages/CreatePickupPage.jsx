import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';

const fieldClass = 'mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-emerald-400';
const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};
const currency = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);

export default function CreatePickupPage() {
  const navigate = useNavigate();
  const [addresses, setAddresses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({ addressId: '', categoryId: '', estimatedWeight: '', pickupDate: '', timeSlot: 'MORNING', notes: '' });
  const [review, setReview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/customer/addresses'), api.get('/customer/categories')])
      .then(([addressResponse, categoryResponse]) => {
        if (!active) return;
        const savedAddresses = addressResponse.data.data.addresses;
        setAddresses(savedAddresses);
        setCategories(categoryResponse.data.data.categories);
        setForm((previous) => ({ ...previous, addressId: savedAddresses.find((item) => item.isDefault)?._id || savedAddresses[0]?._id || '', categoryId: categoryResponse.data.data.categories[0]?._id || '' }));
      })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Pickup options could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const selectedAddress = addresses.find((address) => address._id === form.addressId);
  const selectedCategory = categories.find((category) => category._id === form.categoryId);
  const estimate = selectedCategory && Number(form.estimatedWeight) > 0
    ? Math.round(Number(form.estimatedWeight) * selectedCategory.basePrice * 100) / 100
    : 0;

  const updateField = (event) => setForm((previous) => ({ ...previous, [event.target.name]: event.target.value }));

  const continueToReview = (event) => {
    event.preventDefault();
    setError('');
    if (!selectedAddress || !selectedCategory || !form.pickupDate || !form.timeSlot || Number(form.estimatedWeight) <= 0) {
      setError('Complete each required field before reviewing your request.');
      return;
    }
    if (Number(form.estimatedWeight) < selectedCategory.minQuantity || Number(form.estimatedWeight) > selectedCategory.maxQuantity) {
      setError(`Weight must be between ${selectedCategory.minQuantity} and ${selectedCategory.maxQuantity} ${selectedCategory.unit}.`);
      return;
    }
    setReview(true);
  };

  const submitPickup = async () => {
    setSubmitting(true);
    setError('');
    try {
      const { data } = await api.post('/customer/pickups', form);
      navigate(`/pickups/${data.data.pickup._id}`, { replace: true, state: { created: true } });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Pickup request could not be submitted.');
      setReview(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <main className="mx-auto max-w-4xl px-5 py-12 text-slate-300" role="status">Loading pickup options...</main>;

  return (
    <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="mb-7 border-b border-slate-800 pb-6"><p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Collection request</p><h1 className="mt-2 text-3xl font-bold text-white">Schedule a pickup</h1><p className="mt-2 text-slate-400">Choose your materials, location, and preferred collection time.</p></header>
      {error && <p className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200" role="alert">{error}</p>}
      {!addresses.length ? (
        <div className="border border-slate-800 bg-slate-900 p-6"><h2 className="text-lg font-semibold text-white">Add a pickup address first</h2><p className="mt-2 text-sm text-slate-400">A saved address is required to create a collection request.</p><Link to="/addresses" className="mt-4 inline-block rounded-lg bg-emerald-400 px-4 py-2.5 font-semibold text-slate-950">Manage addresses</Link></div>
      ) : !categories.length ? (
        <p className="border border-slate-800 bg-slate-900 p-6 text-slate-300">No waste categories are currently available.</p>
      ) : (
        <section className="border border-slate-800 bg-slate-900/70 p-5 sm:p-7">
          {!review ? (
            <form className="grid gap-5 sm:grid-cols-2" onSubmit={continueToReview}>
              <label className="text-sm text-slate-300 sm:col-span-2">Pickup address<select className={fieldClass} name="addressId" required value={form.addressId} onChange={updateField}>{addresses.map((address) => <option key={address._id} value={address._id}>{address.label} · {address.addressLine}, {address.city}</option>)}</select></label>
              <label className="text-sm text-slate-300 sm:col-span-2">Waste category<select className={fieldClass} name="categoryId" required value={form.categoryId} onChange={updateField}>{categories.map((category) => <option key={category._id} value={category._id}>{category.name} · {currency(category.basePrice)}/{category.unit}</option>)}</select></label>
              <label className="text-sm text-slate-300">Estimated weight ({selectedCategory?.unit || 'kg'})<input className={fieldClass} name="estimatedWeight" type="number" min={selectedCategory?.minQuantity || 0.01} max={selectedCategory?.maxQuantity || 100} step="0.1" required value={form.estimatedWeight} onChange={updateField} /><span className="mt-1 block text-xs text-slate-500">Allowed: {selectedCategory?.minQuantity}–{selectedCategory?.maxQuantity} {selectedCategory?.unit}</span></label>
              <label className="text-sm text-slate-300">Pickup date<input className={fieldClass} name="pickupDate" type="date" min={today()} required value={form.pickupDate} onChange={updateField} /></label>
              <label className="text-sm text-slate-300">Preferred time slot<select className={fieldClass} name="timeSlot" required value={form.timeSlot} onChange={updateField}><option value="MORNING">Morning</option><option value="AFTERNOON">Afternoon</option><option value="EVENING">Evening</option></select></label>
              <label className="text-sm text-slate-300">Estimated value<span className="mt-1 block rounded-lg border border-slate-800 bg-slate-950 px-3 py-2.5 font-semibold text-emerald-300">{currency(estimate)}</span><span className="mt-1 block text-xs text-slate-500">Final amount is confirmed after weighing.</span></label>
              <label className="text-sm text-slate-300 sm:col-span-2">Notes (optional)<textarea className={fieldClass} name="notes" rows="3" maxLength="1000" value={form.notes} onChange={updateField} placeholder="Collection instructions or access details" /></label>
              <div className="flex flex-wrap gap-3 sm:col-span-2"><button className="rounded-lg bg-emerald-400 px-5 py-2.5 font-semibold text-slate-950 hover:bg-emerald-300">Review request</button><Link to="/categories" className="rounded-lg border border-slate-600 px-5 py-2.5 font-medium text-white hover:border-slate-400">View categories</Link></div>
            </form>
          ) : (
            <div>
              <h2 className="text-xl font-semibold text-white">Review your request</h2>
              <dl className="mt-5 divide-y divide-slate-800 border-y border-slate-800">
                <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]"><dt className="text-sm text-slate-400">Address</dt><dd className="text-sm text-white">{selectedAddress?.label}: {selectedAddress?.addressLine}, {selectedAddress?.city}, {selectedAddress?.state} {selectedAddress?.postalCode}</dd></div>
                <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]"><dt className="text-sm text-slate-400">Material</dt><dd className="text-sm text-white">{selectedCategory?.name} · {form.estimatedWeight} {selectedCategory?.unit}</dd></div>
                <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]"><dt className="text-sm text-slate-400">Preferred collection</dt><dd className="text-sm text-white">{new Date(`${form.pickupDate}T12:00:00`).toLocaleDateString()} · {form.timeSlot.toLowerCase()}</dd></div>
                <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]"><dt className="text-sm text-slate-400">Estimated value</dt><dd className="text-sm font-semibold text-emerald-300">{currency(estimate)} <span className="font-normal text-slate-400">(subject to final weighing)</span></dd></div>
                {form.notes && <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]"><dt className="text-sm text-slate-400">Notes</dt><dd className="whitespace-pre-wrap text-sm text-white">{form.notes}</dd></div>}
              </dl>
              <div className="mt-5 flex flex-wrap gap-3"><button className="rounded-lg bg-emerald-400 px-5 py-2.5 font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-60" disabled={submitting} onClick={submitPickup}>{submitting ? 'Submitting...' : 'Submit pickup request'}</button><button className="rounded-lg border border-slate-600 px-5 py-2.5 text-white hover:border-slate-400" disabled={submitting} onClick={() => setReview(false)}>Edit request</button></div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
