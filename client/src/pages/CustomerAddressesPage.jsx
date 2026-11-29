import { useEffect, useState } from 'react';
import api from '../services/api';

const emptyAddress = { fullName: '', phone: '', label: 'Home', addressLine: '', city: '', state: '', postalCode: '', latitude: '', longitude: '' };
const fieldClass = 'mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-emerald-400';

export default function CustomerAddressesPage() {
  const [addresses, setAddresses] = useState([]);
  const [form, setForm] = useState(emptyAddress);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [locationMessage, setLocationMessage] = useState('');

  const loadAddresses = async () => {
    const { data } = await api.get('/customer/addresses');
    setAddresses(data.data.addresses);
  };

  useEffect(() => {
    let active = true;
    api.get('/customer/addresses')
      .then(({ data }) => { if (active) setAddresses(data.data.addresses); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Saved addresses could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const resetForm = () => { setForm(emptyAddress); setEditingId(null); };

  const submitAddress = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const response = editingId
        ? await api.patch(`/customer/addresses/${editingId}`, form)
        : await api.post('/customer/addresses', form);
      await loadAddresses();
      setMessage(`${editingId ? 'Address updated.' : 'Address added.'} ${response.data.data.address.locationStatus}.`);
      resetForm();
      setLocationMessage('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Address could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const useDeviceLocation = () => {
    setLocationMessage('');
    if (!navigator.geolocation) {
      setLocationMessage('Device location is not supported here. You can enter coordinates manually.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        if (coords.latitude === 0 && coords.longitude === 0) {
          setForm((current) => ({ ...current, latitude: '', longitude: '' }));
          setLocationMessage('The device returned 0,0, which is treated as unavailable.');
          return;
        }
        setForm((current) => ({ ...current, latitude: String(coords.latitude), longitude: String(coords.longitude) }));
        setLocationMessage('Device location added. Save the address to keep it.');
      },
      () => {
        setLocating(false);
        setLocationMessage('Location permission was denied or unavailable. You can continue without it.');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  const editAddress = (address) => {
    setEditingId(address._id);
    setForm({
      fullName: address.fullName || '', phone: address.phone || '', label: address.label || '',
      addressLine: address.addressLine || '', city: address.city || '', state: address.state || '',
      postalCode: address.postalCode || '',
      latitude: address.locationAvailable ? String(address.latitude) : '',
      longitude: address.locationAvailable ? String(address.longitude) : '',
    });
    setMessage('');
    setError('');
    setLocationMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deleteAddress = async (address) => {
    if (!window.confirm(`Delete the ${address.label} address?`)) return;
    setError('');
    setMessage('');
    try {
      await api.delete(`/customer/addresses/${address._id}`);
      await loadAddresses();
      setMessage('Address deleted.');
      if (editingId === address._id) resetForm();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Address could not be deleted.');
    }
  };

  const setDefault = async (address) => {
    setError('');
    setMessage('');
    try {
      await api.patch(`/customer/addresses/${address._id}/default`);
      await loadAddresses();
      setMessage(`${address.label} is now your default address.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Default address could not be changed.');
    }
  };

  if (loading) return <main className="mx-auto max-w-6xl px-5 py-12 text-slate-300" role="status">Loading saved addresses...</main>;

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="mb-8 border-b border-slate-800 pb-6">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Pickup locations</p>
        <h1 className="mt-2 text-3xl font-bold text-white">Saved addresses</h1>
      </header>
      {error && <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200" role="alert">{error}</p>}
      {message && <p className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200" role="status">{message}</p>}

      <div className="grid gap-7 lg:grid-cols-[0.9fr_1.1fr]">
        <section className="h-fit border border-slate-800 bg-slate-900/70 p-5 sm:p-6">
          <h2 className="text-xl font-semibold text-white">{editingId ? 'Edit address' : 'Add an address'}</h2>
          <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={submitAddress}>
            <label className="text-sm text-slate-300">Contact name<input className={fieldClass} autoComplete="name" required maxLength="100" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} /></label>
            <label className="text-sm text-slate-300">Phone<input className={fieldClass} autoComplete="tel" required maxLength="30" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
            <label className="text-sm text-slate-300">Label<input className={fieldClass} required maxLength="40" placeholder="Home, work..." value={form.label} onChange={(event) => setForm({ ...form, label: event.target.value })} /></label>
            <label className="text-sm text-slate-300 sm:col-span-2">Address line<input className={fieldClass} autoComplete="street-address" required maxLength="250" value={form.addressLine} onChange={(event) => setForm({ ...form, addressLine: event.target.value })} /></label>
            <label className="text-sm text-slate-300">City<input className={fieldClass} autoComplete="address-level2" required value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} /></label>
            <label className="text-sm text-slate-300">State<input className={fieldClass} autoComplete="address-level1" required value={form.state} onChange={(event) => setForm({ ...form, state: event.target.value })} /></label>
            <label className="text-sm text-slate-300">Postal code<input className={fieldClass} autoComplete="postal-code" required maxLength="20" value={form.postalCode} onChange={(event) => setForm({ ...form, postalCode: event.target.value })} /></label>
            <div className="grid grid-cols-2 gap-3 sm:col-span-2">
              <label className="text-sm text-slate-300">Latitude<input className={fieldClass} type="number" min="-90" max="90" step="any" value={form.latitude} onChange={(event) => setForm({ ...form, latitude: event.target.value })} /></label>
              <label className="text-sm text-slate-300">Longitude<input className={fieldClass} type="number" min="-180" max="180" step="any" value={form.longitude} onChange={(event) => setForm({ ...form, longitude: event.target.value })} /></label>
              <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                {typeof navigator !== 'undefined' && navigator.geolocation && <button type="button" className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-medium text-white hover:border-emerald-400 disabled:opacity-60" disabled={locating} onClick={useDeviceLocation}>{locating ? 'Locating...' : 'Use my location'}</button>}
                <span className="text-xs text-slate-500">Optional. Leave both blank to save without location.</span>
              </div>
              {locationMessage && <p className="text-sm text-slate-300 sm:col-span-2" role="status">{locationMessage}</p>}
            </div>
            <div className="flex gap-3 pt-2 sm:col-span-2">
              <button className="rounded-lg bg-emerald-400 px-4 py-2.5 font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-60" disabled={saving}>{saving ? 'Saving...' : editingId ? 'Save changes' : 'Add address'}</button>
              {editingId && <button type="button" className="rounded-lg border border-slate-600 px-4 py-2.5 text-white hover:border-slate-400" onClick={resetForm}>Cancel edit</button>}
            </div>
          </form>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-white">Your locations <span className="text-sm font-normal text-slate-400">({addresses.length})</span></h2>
          {addresses.length === 0 ? (
            <div className="mt-4 border border-dashed border-slate-700 p-7 text-slate-400">No saved addresses yet. Add one to request a pickup.</div>
          ) : (
            <div className="mt-4 space-y-3">
              {addresses.map((address) => (
                <article key={address._id} className="border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-white">{address.label}</h3>{address.isDefault && <span className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">Default</span>}</div><p className="mt-2 text-sm text-slate-300">{address.fullName} · {address.phone}</p><p className="mt-1 text-sm text-slate-400">{address.addressLine}, {address.city}, {address.state} {address.postalCode}</p><p className={`mt-2 text-xs ${address.locationAvailable ? 'text-emerald-300' : 'text-slate-500'}`}>{address.locationStatus}</p></div>
                    <div className="flex flex-wrap gap-2">
                      {!address.isDefault && <button className="text-sm text-emerald-300 hover:text-emerald-200" onClick={() => setDefault(address)}>Set default</button>}
                      <button className="text-sm text-slate-200 hover:text-white" onClick={() => editAddress(address)}>Edit</button>
                      <button className="text-sm text-rose-300 hover:text-rose-200" onClick={() => deleteAddress(address)}>Delete</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
