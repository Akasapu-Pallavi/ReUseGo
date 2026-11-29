import { useEffect, useState } from 'react';
import { useAuth } from '../context/useAuth';
import api from '../services/api';

const fieldClass = 'mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-emerald-400';

export default function CollectorProfilePage() {
  const { updateUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({ name: '', phone: '', serviceArea: '', acceptedMaterials: [] });
  const [locationForm, setLocationForm] = useState({ latitude: '', longitude: '', city: '', state: '', serviceRadiusKm: '10' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/collector/profile'), api.get('/collector/categories')])
      .then(([profileResponse, categoryResponse]) => {
        if (!active) return;
        const { user, collector } = profileResponse.data.data;
        setProfile({ user, collector });
        setCategories(categoryResponse.data.data.categories);
        setForm({ name: user.name || '', phone: user.phone || '', serviceArea: collector.serviceArea || '', acceptedMaterials: collector.acceptedMaterials || [] });
        setLocationForm({
          latitude: collector.location.available ? String(collector.location.latitude) : '',
          longitude: collector.location.available ? String(collector.location.longitude) : '',
          city: collector.location.city || '',
          state: collector.location.state || '',
          serviceRadiusKm: String(collector.serviceRadiusKm || 10),
        });
      })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Collector profile could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { data } = await api.patch('/collector/profile', form);
      setProfile((current) => ({
        user: { ...current.user, ...data.data.user },
        collector: { ...current.collector, ...data.data.collector },
      }));
      updateUser(data.data.user);
      setMessage('Collector profile updated. Verification status is managed separately.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Profile could not be updated.');
    } finally {
      setSaving(false);
    }
  };

  const changeAvailability = async () => {
    const next = profile.collector.availability === 'AVAILABLE' ? 'UNAVAILABLE' : 'AVAILABLE';
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { data } = await api.patch('/collector/availability', { availability: next });
      setProfile((current) => ({ ...current, collector: { ...current.collector, availability: data.data.availability } }));
      setMessage(`Availability set to ${data.data.availability.toLowerCase()}.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Availability could not be changed.');
    } finally {
      setSaving(false);
    }
  };

  const updateLocation = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { data } = await api.patch('/collector/location', {
        latitude: locationForm.latitude.trim() === '' ? null : Number(locationForm.latitude),
        longitude: locationForm.longitude.trim() === '' ? null : Number(locationForm.longitude),
        city: locationForm.city,
        state: locationForm.state,
        serviceRadiusKm: Number(locationForm.serviceRadiusKm),
      });
      setProfile((current) => ({
        ...current,
        collector: {
          ...current.collector,
          location: data.data.location,
          serviceRadiusKm: data.data.serviceRadiusKm,
        },
      }));
      setMessage(`${data.data.location.status}. Service radius saved.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Operational location could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const useDeviceLocation = () => {
    if (!navigator.geolocation) {
      setMessage('Device location is not supported here. Enter coordinates manually if known.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        if (coords.latitude === 0 && coords.longitude === 0) {
          setLocationForm((current) => ({ ...current, latitude: '', longitude: '' }));
          setMessage('The device returned 0,0, which is treated as unavailable.');
          return;
        }
        setLocationForm((current) => ({ ...current, latitude: String(coords.latitude), longitude: String(coords.longitude) }));
        setMessage('Device location added. Save to update your operational location.');
      },
      () => {
        setLocating(false);
        setMessage('Location permission was denied or unavailable. You can continue without it.');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  const toggleCategory = (name) => setForm((current) => ({
    ...current,
    acceptedMaterials: current.acceptedMaterials.includes(name)
      ? current.acceptedMaterials.filter((item) => item !== name)
      : [...current.acceptedMaterials, name],
  }));

  if (loading) return <main className="mx-auto max-w-4xl px-5 py-12 text-slate-300" role="status">Loading collector profile...</main>;
  if (!profile) return <main className="mx-auto max-w-4xl px-5 py-12"><p className="text-rose-200" role="alert">{error || 'Collector profile is unavailable.'}</p></main>;

  const approved = profile.collector.verificationStatus === 'APPROVED';
  return (
    <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-6"><div><p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Collector account</p><h1 className="mt-2 text-3xl font-bold text-white">Profile and service area</h1></div><span className={`rounded-full px-3 py-1.5 text-sm font-semibold ${approved ? 'bg-emerald-400/10 text-emerald-300' : 'bg-amber-400/10 text-amber-200'}`}>Verification: {profile.collector.verificationStatus}</span></header>
      {error && <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200" role="alert">{error}</p>}
      {message && <p className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200" role="status">{message}</p>}
      {!approved && <p className="mb-5 border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">Your account remains unavailable for pickup acceptance until it is approved through the administrator process.</p>}

      <section className="border border-slate-800 bg-slate-900/70 p-5 sm:p-7">
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={saveProfile}>
          <label className="text-sm text-slate-300">Full name<input className={fieldClass} autoComplete="name" maxLength="100" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <label className="text-sm text-slate-300">Phone<input className={fieldClass} autoComplete="tel" maxLength="30" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
          <label className="text-sm text-slate-300 sm:col-span-2">Email<input className={`${fieldClass} text-slate-400`} value={profile.user.email} readOnly /></label>
          <label className="text-sm text-slate-300 sm:col-span-2">Service area<input className={fieldClass} maxLength="150" placeholder="e.g. Central Pune" value={form.serviceArea} onChange={(event) => setForm({ ...form, serviceArea: event.target.value })} /></label>
          <fieldset className="sm:col-span-2"><legend className="text-sm font-medium text-slate-300">Accepted waste categories</legend><div className="mt-3 grid gap-2 sm:grid-cols-2">{categories.map((category) => <label key={category._id} className="flex items-center gap-3 border border-slate-800 bg-slate-950 px-3 py-3 text-sm text-slate-200"><input type="checkbox" checked={form.acceptedMaterials.includes(category.name)} onChange={() => toggleCategory(category.name)} className="h-4 w-4 accent-emerald-400" />{category.name} <span className="text-slate-500">({category.unit})</span></label>)}</div><p className="mt-2 text-xs text-slate-500">Leaving all categories unchecked makes all active categories eligible.</p></fieldset>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button className="rounded-lg bg-emerald-400 px-5 py-2.5 font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-60" disabled={saving}>{saving ? 'Saving...' : 'Save profile'}</button><button type="button" className="rounded-lg border border-slate-600 px-4 py-2.5 font-semibold text-white hover:border-slate-400 disabled:opacity-50" disabled={saving || (!approved && profile.collector.availability !== 'AVAILABLE')} onClick={changeAvailability}>{profile.collector.availability === 'AVAILABLE' ? 'Set unavailable' : 'Set available'}</button><span className="text-sm text-slate-400">Current availability: {profile.collector.availability}</span></div>
        </form>
      </section>

      <section className="mt-6 border border-slate-800 bg-slate-900/70 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-xl font-semibold text-white">Operational location</h2><p className="mt-1 text-sm text-slate-400">Used for radius-based request matching. Location is never inferred from your city.</p></div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${profile.collector.location.available ? 'bg-emerald-400/10 text-emerald-300' : 'bg-slate-800 text-slate-300'}`}>{profile.collector.location.status}</span>
        </div>
        <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={updateLocation}>
          <label className="text-sm text-slate-300">Latitude<input className={fieldClass} type="number" min="-90" max="90" step="any" value={locationForm.latitude} onChange={(event) => setLocationForm({ ...locationForm, latitude: event.target.value })} /></label>
          <label className="text-sm text-slate-300">Longitude<input className={fieldClass} type="number" min="-180" max="180" step="any" value={locationForm.longitude} onChange={(event) => setLocationForm({ ...locationForm, longitude: event.target.value })} /></label>
          <label className="text-sm text-slate-300">Location city<input className={fieldClass} maxLength="100" value={locationForm.city} onChange={(event) => setLocationForm({ ...locationForm, city: event.target.value })} /></label>
          <label className="text-sm text-slate-300">Location state<input className={fieldClass} maxLength="100" value={locationForm.state} onChange={(event) => setLocationForm({ ...locationForm, state: event.target.value })} /></label>
          <label className="text-sm text-slate-300">Service radius (km)<input className={fieldClass} type="number" min="0.1" max="250" step="0.1" required value={locationForm.serviceRadiusKm} onChange={(event) => setLocationForm({ ...locationForm, serviceRadiusKm: event.target.value })} /></label>
          <p className="self-end text-xs text-slate-500">Leave both coordinates blank to use service-area matching.</p>
          <div className="flex flex-wrap gap-3 sm:col-span-2">
            {typeof navigator !== 'undefined' && navigator.geolocation && <button type="button" className="rounded-lg border border-slate-600 px-4 py-2.5 text-sm font-medium text-white hover:border-emerald-400 disabled:opacity-60" disabled={locating} onClick={useDeviceLocation}>{locating ? 'Locating...' : 'Use my location'}</button>}
            <button className="rounded-lg bg-emerald-400 px-5 py-2.5 font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-50" disabled={saving || !approved}>{saving ? 'Saving...' : 'Save operational location'}</button>
          </div>
        </form>
      </section>
    </main>
  );
}
