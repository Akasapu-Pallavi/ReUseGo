// Existing Phase 5 weights total 100 and keep their original scores when location
// is unavailable. A 20-point distance weight is added only for valid coordinate
// pairs; applied weights are normalized to a 0-100 score. Distance score declines
// linearly from 100 at zero km to 0 at the collector's service-radius boundary.
// City/state service-area scores, workload, neutral unrated score, 30-day fairness,
// and deterministic workload/last-assignment/ID tie-breaks remain unchanged.
export const MATCHING_CONFIG = Object.freeze({
  weights: Object.freeze({
    distance: 20,
    serviceArea: 25,
    availability: 10,
    acceptedMaterial: 10,
    activeWorkload: 25,
    rating: 15,
    fairness: 15,
  }),
  maxActivePickups: 3,
  fairnessWindowDays: 30,
  unratedCollectorScore: 50,
});
