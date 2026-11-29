import express from 'express';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import { getPickupCandidates, getPickupRecommendation } from '../controllers/matchingController.js';

const router = express.Router();

router.use(protect, authorizeRoles('ADMIN'));
router.get('/pickups/:pickupId/candidates', getPickupCandidates);
router.get('/pickups/:pickupId/recommendation', getPickupRecommendation);

export default router;
