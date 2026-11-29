import express from 'express';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import {
  acceptPickup,
  getCollectorDashboard,
  getCollectorEarnings,
  getCollectorProfile,
  listActivePickups,
  listAvailablePickups,
  listCollectorCategories,
  listCollectorHistory,
  setAvailability,
  updateCollectorProfile,
  updateCollectorLocation,
  updatePickupStatus,
} from '../controllers/collectorController.js';

const router = express.Router();

router.use(protect, authorizeRoles('COLLECTOR'));

router.get('/dashboard', getCollectorDashboard);
router.get('/profile', getCollectorProfile);
router.patch('/profile', updateCollectorProfile);
router.patch('/location', updateCollectorLocation);
router.get('/categories', listCollectorCategories);
router.patch('/availability', setAvailability);
router.get('/requests', listAvailablePickups);
router.post('/pickups/:id/accept', acceptPickup);
router.get('/pickups/active', listActivePickups);
router.patch('/pickups/:id/status', updatePickupStatus);
router.get('/pickups/history', listCollectorHistory);
router.get('/earnings', getCollectorEarnings);

export default router;
