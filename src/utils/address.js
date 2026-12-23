/** Landmarks that already say where they are: "Near City Hospital", "Opposite the post office". */
const PLACED_LANDMARK = /^(near|opp|opposite|behind|beside|besides|next to|in front of|close to|above|below)\b/i;

/**
 * The landmark in words, or null when there is none. "Near" is added only to a bare name: customers often type it
 * themselves, and the app saves a shop tapped on the map as "Near <shop>".
 */
export function landmarkText(landmark) {
  const text = (landmark ?? '').trim();
  if (text === '') return null;
  return PLACED_LANDMARK.test(text) ? text : `Near ${text}`;
}

/**
 * The Google Maps link for a delivery or pickup: directions to the customer's map pin when they placed one,
 * otherwise a search for the typed address. The pin is customer-given, so the address is always shown beside it.
 */
export function mapsLink(place) {
  if (typeof place.latitude === 'number' && typeof place.longitude === 'number') {
    return { label: 'Navigate to pin', href: `https://www.google.com/maps/dir/?api=1&destination=${place.latitude},${place.longitude}` };
  }
  const query = encodeURIComponent(`${place.addressLine1}, ${place.area}, ${place.city} ${place.pincode}`);
  return { label: 'Open in Maps', href: `https://www.google.com/maps/search/?api=1&query=${query}` };
}
