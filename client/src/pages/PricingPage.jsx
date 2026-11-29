const pricing = [
  { type: 'Paper', price: '₹20/kg', note: 'High demand, easy collection.' },
  { type: 'Plastic', price: '₹18/kg', note: 'Sorted and cleaned material gets priority.' },
  { type: 'Metal', price: '₹24/kg', note: 'Best value for scrap and mixed metal.' },
  { type: 'Glass', price: '₹15/kg', note: 'Collection and handling vary by condition.' },
  { type: 'E-waste', price: '₹30/kg', note: 'Requires verified handling and safety checks.' },
];

export default function PricingPage() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-20">
      <div className="mb-12 text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.25em] text-emerald-400">Pricing</p>
        <h1 className="mt-4 text-4xl font-black text-white">Current material pricing</h1>
      </div>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-5">
        {pricing.map((item) => (
          <div key={item.type} className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
            <p className="text-sm uppercase tracking-[0.25em] text-slate-400">Category</p>
            <h2 className="mt-4 text-2xl font-bold text-white">{item.type}</h2>
            <p className="mt-2 text-3xl font-black text-emerald-400">{item.price}</p>
            <p className="mt-4 text-sm text-slate-300">{item.note}</p>
          </div>
        ))}
      </div>
    </main>
  );
}
