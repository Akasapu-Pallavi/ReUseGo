import { rankCollectorsForPickup } from '../services/matchingService.js';

const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

export const getPickupCandidates = asyncHandler(async (req, res) => {
  const ranked = await rankCollectorsForPickup(req.params.pickupId);
  if (ranked.error) {
    return res.status(ranked.error.status).json({ success: false, message: ranked.error.message });
  }
  res.json({ success: true, data: ranked.result });
});

export const getPickupRecommendation = asyncHandler(async (req, res) => {
  const ranked = await rankCollectorsForPickup(req.params.pickupId);
  if (ranked.error) {
    return res.status(ranked.error.status).json({ success: false, message: ranked.error.message });
  }
  const { candidates, ...matchingDetails } = ranked.result;
  res.json({
    success: true,
    data: {
      ...matchingDetails,
      recommendation: candidates[0] || null,
      message: candidates.length ? undefined : ranked.result.message,
    },
  });
});
