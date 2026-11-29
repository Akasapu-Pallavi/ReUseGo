import express from 'express';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import {
  getRecyclingCenterDashboard,
  getRecyclingCenterProfile,
  listRecyclingCenterCategories,
  listAvailableRecyclingPickups,
  listRecyclingCenterInventory,
  processRecyclingInventory,
  receiveRecyclingPickup,
  updateRecyclingCenterProfile,
} from '../controllers/recyclingCenterController.js';

const router = express.Router();

router.use(protect, authorizeRoles('RECYCLING_CENTER'));
router.get('/dashboard', getRecyclingCenterDashboard);
router.get('/profile', getRecyclingCenterProfile);
router.patch('/profile', updateRecyclingCenterProfile);
router.get('/categories', listRecyclingCenterCategories);
router.get('/pickups/available', listAvailableRecyclingPickups);
router.post('/pickups/:pickupId/receive', receiveRecyclingPickup);
router.get('/inventory', listRecyclingCenterInventory);
router.patch('/inventory/:inventoryId/process', processRecyclingInventory);

export default router;
