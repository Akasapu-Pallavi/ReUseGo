import { inspectCoordinatePair } from '../utils/locationValidation.js';

const earthRadiusKm = 6371.0088;
const radians = (degrees) => (degrees * Math.PI) / 180;

export const calculateDistanceKm = (pickupLatitude, pickupLongitude, collectorLatitude, collectorLongitude) => {
  const pickup = inspectCoordinatePair(pickupLatitude, pickupLongitude);
  const collector = inspectCoordinatePair(collectorLatitude, collectorLongitude);
  if (!pickup.valid || !pickup.available) {
    throw new RangeError(pickup.message || 'Pickup coordinates are unavailable');
  }
  if (!collector.valid || !collector.available) {
    throw new RangeError(collector.message || 'Collector coordinates are unavailable');
  }

  const latitudeDelta = radians(collector.coordinates.latitude - pickup.coordinates.latitude);
  const longitudeDelta = radians(collector.coordinates.longitude - pickup.coordinates.longitude);
  const pickupLatitudeRadians = radians(pickup.coordinates.latitude);
  const collectorLatitudeRadians = radians(collector.coordinates.latitude);
  const haversine = Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(pickupLatitudeRadians) * Math.cos(collectorLatitudeRadians) *
    Math.sin(longitudeDelta / 2) ** 2;
  const centralAngle = 2 * Math.atan2(Math.sqrt(Math.min(1, haversine)), Math.sqrt(Math.max(0, 1 - haversine)));
  return Math.round(earthRadiusKm * centralAngle * 1000) / 1000;
};
