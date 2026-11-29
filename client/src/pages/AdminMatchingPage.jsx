import { useEffect, useState } from 'react';
import { Circle, CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import api from '../services/api';
import 'leaflet/dist/leaflet.css';

function TileErrorListener({ onTileError }) {
  useMapEvents({ tileerror: onTileError });
  return null;
}

function FitMapToLocations({ positionsKey }) {
  const map = useMap();
  useEffect(() => {
    const positions = positionsKey.split(';').map((position) => position.split(',').map(Number));
    if (positions.length > 1) map.fitBounds(positions, { padding: [32, 32], maxZoom: 13 });
  }, [map, positionsKey]);
  return null;
}

export default function AdminMatchingPage() {
  const [pickupId, setPickupId] = useState('');
  const [matching, setMatching] = useState(null);
  const [recommendation, setRecommendation] = useState(null);
  const [selectedCollectorId, setSelectedCollectorId] = useState('');
  const [loading, setLoading] = useState(false);
  const [tileError, setTileError] = useState(false);
  const [error, setError] = useState('');

  const loadMatching = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    setMatching(null);
    setRecommendation(null);
    setTileError(false);
    try {
      const [candidateResponse, recommendationResponse] = await Promise.all([
        api.get(`/matching/pickups/${encodeURIComponent(pickupId.trim())}/candidates`),
        api.get(`/matching/pickups/${encodeURIComponent(pickupId.trim())}/recommendation`),
      ]);
      const ranked = candidateResponse.data.data;
      setMatching(ranked);
      setRecommendation(recommendationResponse.data.data.recommendation);
      setSelectedCollectorId(recommendationResponse.data.data.recommendation?.collectorId || ranked.candidates[0]?.collectorId || '');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Matching candidates could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  const selectedCandidate = matching?.candidates.find((candidate) => candidate.collectorId === selectedCollectorId);
  const pickupPoint = matching?.pickup?.pickupLocation;
  const mappableCandidates = matching?.candidates.filter((candidate) => candidate.locationAvailable && candidate.collectorLocation) || [];
  const canShowMap = pickupPoint?.available && mappableCandidates.length > 0;
  const mapPositionsKey = canShowMap
    ? [[pickupPoint.latitude, pickupPoint.longitude], ...mappableCandidates.map((candidate) => [candidate.collectorLocation.latitude, candidate.collectorLocation.longitude])].map((position) => position.join(',')).join(';')
    : '';

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="mb-7 border-b border-slate-800 pb-6"><p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-400">Dispatch tools</p><h1 className="mt-2 text-3xl font-bold text-white">Geographic pickup matching</h1><p className="mt-2 text-slate-400">View ranked candidates and straight-line distances. Matching does not assign a collector.</p></header>
      <form className="flex flex-col gap-3 sm:flex-row" onSubmit={loadMatching}>
        <label className="flex-1 text-sm text-slate-300">Pickup request ID<input className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono text-sm text-white outline-none focus:border-emerald-400" required value={pickupId} onChange={(event) => setPickupId(event.target.value)} placeholder="Paste pickup ID" /></label>
        <button className="self-end rounded-lg bg-emerald-400 px-5 py-2.5 font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-60" disabled={loading}>{loading ? 'Matching...' : 'Find candidates'}</button>
      </form>
      {error && <p className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200" role="alert">{error}</p>}

      {matching && <>
        <section className="mt-7 flex flex-wrap items-center justify-between gap-4 border-y border-slate-800 py-4">
          <div><p className="text-xs uppercase tracking-wide text-slate-500">Pickup {matching.pickup?.displayId}</p><h2 className="mt-1 text-lg font-semibold text-white">{matching.pickup?.category?.name} · {matching.pickup?.pickupArea?.city}, {matching.pickup?.pickupArea?.state}</h2></div>
          <p className="text-sm text-slate-400">{matching.pickup?.pickupLocation?.available ? 'Pickup coordinates available' : 'Pickup coordinates unavailable'}</p>
        </section>

        {recommendation && <div className="mt-5 border border-emerald-500/30 bg-emerald-950/20 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-emerald-300">Recommended candidate</p><p className="mt-1 font-semibold text-white">{recommendation.collectorName} · score {recommendation.score}</p><p className="mt-1 text-sm text-slate-300">{recommendation.reasons.join(' · ')}</p></div>}
        {!recommendation && <p className="mt-5 border border-dashed border-slate-700 p-5 text-slate-400">{matching.message || 'No eligible collector was found.'}</p>}

        <div className="mt-7 grid items-start gap-7 xl:grid-cols-[1.05fr_0.95fr]">
          <section className="min-w-0">
            <h2 className="text-xl font-semibold text-white">Ranked candidates <span className="text-sm font-normal text-slate-400">({matching.candidates.length})</span></h2>
            {matching.candidates.length === 0 ? <p className="mt-4 text-sm text-slate-400">No candidates to display.</p> : <div className="mt-4 space-y-3">{matching.candidates.map((candidate, index) => <article key={candidate.collectorId} className={`border p-4 sm:p-5 ${candidate.collectorId === selectedCollectorId ? 'border-emerald-400/70 bg-emerald-950/20' : 'border-slate-800 bg-slate-900/60'}`}><button type="button" className="w-full text-left" onClick={() => setSelectedCollectorId(candidate.collectorId)}><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs uppercase tracking-wide text-slate-500">Rank {index + 1} · {candidate.collectorId.slice(-8).toUpperCase()}</p><h3 className="mt-1 text-lg font-semibold text-white">{candidate.collectorName}</h3></div><div className="text-right"><p className="text-2xl font-bold text-emerald-300">{candidate.score}</p><p className="text-xs text-slate-500">/ 100</p></div></div></button><div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-300"><span>{candidate.locationAvailable ? `${candidate.distanceKm} km · radius ${candidate.serviceRadiusKm} km` : 'Location unavailable — service-area matching used'}</span><span>{candidate.activeWorkload} active</span><span>{candidate.averageRating === null ? 'Unrated' : `${candidate.averageRating}/5 (${candidate.ratingCount})`}</span></div><ul className="mt-3 flex flex-wrap gap-2">{candidate.reasons.map((reason) => <li key={reason} className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">{reason}</li>)}</ul><details className="mt-3"><summary className="cursor-pointer text-xs font-medium text-emerald-300">Score breakdown</summary><dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">{Object.entries(candidate.scoreBreakdown).map(([name, component]) => <div key={name} className="flex justify-between gap-2 text-slate-400"><dt className="capitalize">{name}</dt><dd>{component.applied ? `${component.points} pts` : 'fallback'}</dd></div>)}</dl></details></article>)}</div>}
          </section>

          <section className="min-w-0">
            <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold text-white">Location view</h2><p className="mt-1 text-sm text-slate-400">Straight-line distance, not a road route or ETA.</p></div>{selectedCandidate?.distanceKm !== null && selectedCandidate?.distanceKm !== undefined && <p className="text-sm font-semibold text-emerald-300">{selectedCandidate.distanceKm} km</p>}</div>
            {canShowMap ? <div className="relative mt-4 overflow-hidden border border-slate-800"><MapContainer key={matching.pickup?._id} center={[pickupPoint.latitude, pickupPoint.longitude]} zoom={11} scrollWheelZoom={false} style={{ height: '390px', width: '100%' }}><FitMapToLocations positionsKey={mapPositionsKey} /><TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" eventHandlers={{ tileerror: () => setTileError(true) }} /><TileErrorListener onTileError={() => setTileError(true)} /><CircleMarker center={[pickupPoint.latitude, pickupPoint.longitude]} radius={9} pathOptions={{ color: '#38bdf8', fillColor: '#38bdf8', fillOpacity: 0.95 }}><Popup>Pickup location</Popup></CircleMarker>{mappableCandidates.map((candidate) => <CircleMarker key={candidate.collectorId} center={[candidate.collectorLocation.latitude, candidate.collectorLocation.longitude]} radius={candidate.collectorId === selectedCollectorId ? 9 : 6} pathOptions={{ color: candidate.collectorId === recommendation?.collectorId ? '#34d399' : '#fbbf24', fillOpacity: 0.9 }} eventHandlers={{ click: () => setSelectedCollectorId(candidate.collectorId) }}><Popup>{candidate.collectorName} · {candidate.distanceKm} km</Popup></CircleMarker>)}{selectedCandidate?.locationAvailable && <><Polyline positions={[[pickupPoint.latitude, pickupPoint.longitude], [selectedCandidate.collectorLocation.latitude, selectedCandidate.collectorLocation.longitude]]} pathOptions={{ color: '#34d399', dashArray: '6 8' }} /><Circle center={[selectedCandidate.collectorLocation.latitude, selectedCandidate.collectorLocation.longitude]} radius={selectedCandidate.serviceRadiusKm * 1000} pathOptions={{ color: '#34d399', fillOpacity: 0.04, weight: 1 }} /></>}</MapContainer>{tileError && <p className="absolute bottom-0 left-0 right-0 bg-slate-950/90 p-2 text-xs text-amber-100">Map tiles are unavailable. Candidate list and computed distances remain available.</p>}<div className="flex flex-wrap gap-4 border-t border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-300"><span><i className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-sky-400" />Pickup</span><span><i className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />Recommended</span><span><i className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-amber-300" />Other candidate</span></div></div> : <div className="mt-4 flex min-h-56 items-center justify-center border border-dashed border-slate-700 p-6 text-center"><div><p className="font-medium text-slate-200">Map coordinates unavailable</p><p className="mt-2 max-w-sm text-sm text-slate-400">This pickup or its matching candidates use Phase 5 service-area fallback. No position or distance is inferred.</p></div></div>}
            <p className="mt-3 text-xs leading-5 text-slate-500">{matching.matchingBasis} OpenStreetMap tiles are loaded from the public tile service; the matching workflow remains usable without tiles.</p>
          </section>
        </div>
        <section className="mt-8 border-t border-slate-800 pt-5"><h2 className="text-sm font-semibold text-white">Scoring weights</h2><p className="mt-1 text-xs leading-5 text-slate-400">{Object.entries(matching.scoringWeights).map(([name, weight]) => `${name}: ${weight}`).join(' · ')}. Distance is omitted from normalization when either coordinate pair is unavailable, preserving Phase 5 service-area scores.</p></section>
      </>}
    </main>
  );
}
