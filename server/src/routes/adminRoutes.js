import express from 'express';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';
import {
  listCollectors,
  listOperationalPickups,
  getRecyclingCenterDetails,
  listRecyclingCenters,
  updateCollectorAccountStatus,
  updateCollectorVerification,
  updateRecyclingCenterAccountStatus,
  updateRecyclingCenterVerification,
} from '../controllers/adminController.js';

const router = express.Router();

router.use(protect, authorizeRoles('ADMIN'));
router.get('/collectors', listCollectors);
router.patch('/collectors/:collectorId/verification', updateCollectorVerification);
router.patch('/collectors/:collectorId/account-status', updateCollectorAccountStatus);
router.get('/pickups', listOperationalPickups);
router.get('/recycling-centers', listRecyclingCenters);
router.get('/recycling-centers/:centerId', getRecyclingCenterDetails);
router.patch('/recycling-centers/:centerId/verification', updateRecyclingCenterVerification);
router.patch('/recycling-centers/:centerId/account-status', updateRecyclingCenterAccountStatus);

export default router;
