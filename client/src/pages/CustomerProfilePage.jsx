import { useEffect, useState } from 'react';
import { useAuth } from '../context/useAuth';
import api from '../services/api';

const inputClass = 'mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-emerald-400';

export default function CustomerProfilePage() {
  const { updateUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '' });
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/customer/profile')
      .then(({ data }) => {
        if (!active) return;
        setProfile(data.data.user);
        setForm({ name: data.data.user.name || '', phone: data.data.user.phone || '' });
      })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Profile could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (!loading && !profile) {
    return <main className="mx-auto max-w-4xl px-5 py-12"><p className="text-rose-200" role="alert">{error || 'Profile is unavailable.'}</p></main>;
  }

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { data } = await api.patch('/customer/profile', form);
      setProfile(data.data.user);
      updateUser(data.data.user);
      setMessage('Profile updated.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Profile could not be updated.');
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { data } = await api.patch('/customer/profile/password', passwordForm);
      setPasswordForm({ currentPassword: '', newPassword: '' });
      setMessage(data.message || 'Password updated.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Password could not be updated.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <main className="mx-auto max-w-4xl px-5 py-12 text-slate-300" role="status">Loading profile...</main>;

  return (
    <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="mb-8 border-b border-slate-800 pb-6">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Account</p>
        <h1 className="mt-2 text-3xl font-bold text-white">Your profile</h1>
        <p className="mt-2 text-slate-400">Manage your contact details and sign-in password.</p>
      </header>
      {error && <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200" role="alert">{error}</p>}
      {message && <p className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200" role="status">{message}</p>}

      <section className="border border-slate-800 bg-slate-900/70 p-5 sm:p-7">
        <h2 className="text-xl font-semibold text-white">Personal details</h2>
        <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={saveProfile}>
          <label className="text-sm text-slate-300">Full name<input className={inputClass} autoComplete="name" maxLength="100" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <label className="text-sm text-slate-300">Phone<input className={inputClass} autoComplete="tel" maxLength="30" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
          <label className="text-sm text-slate-300 sm:col-span-2">Email address<input className={`${inputClass} cursor-not-allowed text-slate-400`} value={profile?.email || ''} readOnly /></label>
          <div className="text-sm text-slate-400 sm:col-span-2">
            <p>Account status: {profile?.status?.toLowerCase() || 'unavailable'}</p>
            <p className="mt-1">Customer accounts do not require partner verification.</p>
            <p className="mt-1">Account created {profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString() : 'date unavailable'}</p>
          </div>
          <div className="sm:col-span-2"><button className="rounded-lg bg-emerald-400 px-5 py-2.5 font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-60" disabled={saving}>Save details</button></div>
        </form>
      </section>

      <section className="mt-6 border border-slate-800 bg-slate-900/70 p-5 sm:p-7">
        <h2 className="text-xl font-semibold text-white">Change password</h2>
        <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={changePassword}>
          <label className="text-sm text-slate-300">Current password<input className={inputClass} type="password" autoComplete="current-password" required value={passwordForm.currentPassword} onChange={(event) => setPasswordForm({ ...passwordForm, currentPassword: event.target.value })} /></label>
          <label className="text-sm text-slate-300">New password<input className={inputClass} type="password" autoComplete="new-password" minLength="8" maxLength="128" required value={passwordForm.newPassword} onChange={(event) => setPasswordForm({ ...passwordForm, newPassword: event.target.value })} /></label>
          <div className="text-xs text-slate-400 sm:col-span-2">Use at least 8 characters.</div>
          <div className="sm:col-span-2"><button className="rounded-lg border border-slate-600 px-5 py-2.5 font-semibold text-white hover:border-emerald-400 disabled:opacity-60" disabled={saving}>Update password</button></div>
        </form>
      </section>
    </main>
  );
}
