const isMissingCoordinate = (value) => value === undefined || value === null || (typeof value === 'string' && value.trim() === '');

const toCoordinateNumber = (value) => {
  if (typeof value !== 'number' && typeof value !== 'string') return Number.NaN;
  return Number(value);
};

export const inspectCoordinatePair = (latitude, longitude) => {
  const latitudeMissing = isMissingCoordinate(latitude);
  const longitudeMissing = isMissingCoordinate(longitude);
  if (latitudeMissing && longitudeMissing) {
    return { valid: true, available: false, coordinates: null, reason: 'missing' };
  }
  if (latitudeMissing !== longitudeMissing) {
    return { valid: false, available: false, coordinates: null, message: 'Latitude and longitude must be provided together' };
  }

  const numericLatitude = toCoordinateNumber(latitude);
  const numericLongitude = toCoordinateNumber(longitude);
  if (!Number.isFinite(numericLatitude) || numericLatitude < -90 || numericLatitude > 90) {
    return { valid: false, available: false, coordinates: null, message: 'Latitude must be a number between -90 and 90' };
  }
  if (!Number.isFinite(numericLongitude) || numericLongitude < -180 || numericLongitude > 180) {
    return { valid: false, available: false, coordinates: null, message: 'Longitude must be a number between -180 and 180' };
  }
  if (numericLatitude === 0 && numericLongitude === 0) {
    return { valid: true, available: false, coordinates: null, reason: 'zero-origin' };
  }

  return {
    valid: true,
    available: true,
    coordinates: { latitude: numericLatitude, longitude: numericLongitude },
  };
};

export const validateServiceRadiusKm = (value) => {
  const radius = toCoordinateNumber(value);
  if (!Number.isFinite(radius) || radius <= 0 || radius > 250) {
    return { valid: false, message: 'Service radius must be greater than 0 and no more than 250 km' };
  }
  return { valid: true, value: radius };
};
