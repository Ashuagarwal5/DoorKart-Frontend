import { apiRequest } from './client';

/** Riders (staff accounts with the Rider role) with their open deliveries and pickups. */
export const fetchRiders = (signal) => apiRequest('/riders', { signal });
/** A signed-in rider's own open deliveries and pickups. */
export const fetchRiderToday = (signal) => apiRequest('/rider/today', { signal });
/** Gives an order to a rider, moves it (reason required) or takes it back (riderId null). */
export const assignOrderRider = (orderId, body) => apiRequest(`/orders/${encodeURIComponent(orderId)}/rider`, { method: 'POST', body });
/** Several orders to one rider, all or nothing. */
export const assignOrdersRider = (body) => apiRequest('/orders/assign-rider', { method: 'POST', body });
/** Gives a pickup to a rider, moves it (reason required) or takes it back. */
export const assignPickupRider = (caseId, body) => apiRequest(`/returns/${encodeURIComponent(caseId)}/pickup-rider`, { method: 'POST', body });
