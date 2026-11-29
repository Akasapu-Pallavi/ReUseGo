import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <main className="flex min-h-[60vh] items-center justify-center px-6 py-16">
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.25em] text-emerald-400">404</p>
        <h1 className="mt-4 text-4xl font-black text-white">Page not found</h1>
        <p className="mt-4 text-slate-300">The page you requested does not exist.</p>
        <Link
          to="/"
          className="mt-6 inline-block rounded-full bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950"
        >
          Back to home
        </Link>
      </div>
    </main>
  );
}
