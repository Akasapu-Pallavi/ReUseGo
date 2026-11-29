const steps = [
  'Create your account and choose your role.',
  'Upload waste details or request a pickup from your location.',
  'Nearby verified collectors are matched and scheduled.',
  'Track status in real time until the pickup is completed.',
  'Receive credits, receipts, and environmental impact updates.',
];

export default function HowItWorksPage() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-20">
      <div className="mb-12 text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.25em] text-emerald-400">How it works</p>
        <h1 className="mt-4 text-4xl font-black text-white">A cleaner recycling flow, end to end</h1>
      </div>

      <div className="grid gap-6 md:grid-cols-5">
        {steps.map((step, index) => (
          <div key={step} className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-left">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-lg font-bold text-emerald-300">
              {index + 1}
            </div>
            <p className="text-slate-200">{step}</p>
          </div>
        ))}
      </div>
    </main>
  );
}
