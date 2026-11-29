import { useEffect, useState } from 'react';
import { useAuth } from '../context/useAuth';
import api from '../services/api';

const emptyProfile = {
  businessName: '',
  name: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  latitude: '',
  longitude: '',
  acceptedMaterials: [],
  operatingHours: '',
  processingCapacity: '',
};

const inputClass = 'mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-emerald-500';

const profileForm = (user, center) => ({
  businessName: center.businessName || '',
  name: user.name || '',
  email: user.email || '',
  phone: user.phone || '',
  address: center.address || '',
  city: center.city || '',
  state: center.state || '',
  latitude: center.location.latitude ?? '',
  longitude: center.location.longitude ?? '',
  acceptedMaterials: center.acceptedMaterials || [],
  operatingHours: center.operatingHours || '',
  processingCapacity: center.processingCapacity ?? '',
});

export default function RecyclingCenterProfilePage() {
  const { updateUser } = useAuth();
  const [form, setForm] = useState(emptyProfile);
  const [categories, setCategories] = useState([]);
  const [verificationStatus, setVerificationStatus] = useState(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/recycling-center/profile'),
      api.get('/recycling-center/categories'),
    ]).then(([profileResponse, categoriesResponse]) => {
      if (!active) return;
      const { user, center } = profileResponse.data.data;
      setForm(profileForm(user, center));
      setVerificationStatus(center.verificationStatus);
      setCategories(categoriesResponse.data.data.categories);
      setProfileLoaded(true);
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'Recycling center profile could not be loaded.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const toggleCategory = (categoryName) => {
    setForm((current) => ({
      ...current,
      acceptedMaterials: current.acceptedMaterials.includes(categoryName)
        ? current.acceptedMaterials.filter((name) => name !== categoryName)
        : [...current.acceptedMaterials, categoryName],
    }));
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { data } = await api.patch('/recycling-center/profile', {
        businessName: form.businessName,
        name: form.name,
        phone: form.phone,
        address: form.address,
        city: form.city,
        state: form.state,
        latitude: form.latitude === '' ? null : Number(form.latitude),
        longitude: form.longitude === '' ? null : Number(form.longitude),
        acceptedMaterials: form.acceptedMaterials,
        operatingHours: form.operatingHours,
        processingCapacity: Number(form.processingCapacity || 0),
      });
      const { user, center } = data.data;
      setForm(profileForm(user, center));
      setVerificationStatus(center.verificationStatus);
      updateUser(user);
      setNotice(`Center profile updated. Verification remains ${center.verificationStatus.toLowerCase()} until changed by an administrator.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Center profile could not be updated.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <main className="mx-auto max-w-5xl px-5 py-12 text-slate-300" role="status">Loading center profile...</main>;
  if (!profileLoaded) return <main className="mx-auto max-w-5xl px-5 py-12"><p className="text-rose-200" role="alert">{error || 'Recycling center profile is unavailable.'}</p></main>;

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Center settings</p>
          <h1 className="mt-2 text-3xl font-bold text-white">Recycling center profile</h1>
        </div>
        <span className={`rounded-full px-3 py-1.5 text-sm font-semibold ${verificationStatus === 'APPROVED' ? 'bg-emerald-400/10 text-emerald-300' : verificationStatus === 'REJECTED' ? 'bg-rose-400/10 text-rose-200' : 'bg-amber-400/10 text-amber-200'}`}>
          Verification: {verificationStatus}
        </span>
      </header>
      {error && <p className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-200" role="alert">{error}</p>}
      {notice && <p className="mt-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-200" role="status">{notice}</p>}

      <form onSubmit={saveProfile} className="mt-6 space-y-7">
        <section className="grid gap-5 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:grid-cols-2 sm:p-7">
          <h2 className="text-lg font-semibold text-white sm:col-span-2">Contact and location</h2>
          <label className="text-sm text-slate-300">Center name<input className={inputClass} name="businessName" value={form.businessName} onChange={updateField} maxLength={120} required /></label>
          <label className="text-sm text-slate-300">Owner / contact person<input className={inputClass} name="name" value={form.name} onChange={updateField} maxLength={100} required /></label>
          <label className="text-sm text-slate-300">Email<input className={`${inputClass} opacity-70`} value={form.email} disabled /></label>
          <label className="text-sm text-slate-300">Phone<input className={inputClass} name="phone" type="tel" value={form.phone} onChange={updateField} maxLength={30} /></label>
          <label className="text-sm text-slate-300 sm:col-span-2">Complete address<textarea className={inputClass} name="address" value={form.address} onChange={updateField} maxLength={300} rows={3} /></label>
          <label className="text-sm text-slate-300">City<input className={inputClass} name="city" value={form.city} onChange={updateField} maxLength={100} /></label>
          <label className="text-sm text-slate-300">State<input className={inputClass} name="state" value={form.state} onChange={updateField} maxLength={100} /></label>
          <label className="text-sm text-slate-300">Latitude (optional)<input className={inputClass} name="latitude" type="number" min="-90" max="90" step="any" value={form.latitude} onChange={updateField} /></label>
          <label className="text-sm text-slate-300">Longitude (optional)<input className={inputClass} name="longitude" type="number" min="-180" max="180" step="any" value={form.longitude} onChange={updateField} /></label>
        </section>

        <section className="grid gap-5 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:grid-cols-2 sm:p-7">
          <h2 className="text-lg font-semibold text-white sm:col-span-2">Operations</h2>
          <label className="text-sm text-slate-300">Operating hours<input className={inputClass} name="operatingHours" value={form.operatingHours} onChange={updateField} maxLength={200} placeholder="e.g. Mon–Sat, 9 AM–6 PM" /></label>
          <label className="text-sm text-slate-300">Processing capacity (kg)<input className={inputClass} name="processingCapacity" type="number" min="0" max="100000000" step="any" value={form.processingCapacity} onChange={updateField} /></label>
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-medium text-slate-300">Accepted waste categories</legend>
            <p className="mt-1 text-xs text-slate-500">If none are selected, the center accepts all active categories.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((category) => (
                <label key={category._id} className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-sm text-slate-200">
                  <input type="checkbox" checked={form.acceptedMaterials.includes(category.name)} onChange={() => toggleCategory(category.name)} className="accent-emerald-400" />
                  <span>{category.name} <span className="text-slate-500">({category.unit})</span></span>
                </label>
              ))}
              {!categories.length && <p className="text-sm text-slate-400">No active waste categories are configured.</p>}
            </div>
          </fieldset>
        </section>
        <button type="submit" disabled={saving} className="rounded-lg bg-emerald-400 px-5 py-3 font-semibold text-slate-950 hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60">
          {saving ? 'Saving profile...' : 'Save center profile'}
        </button>
      </form>
    </main>
  );
}
