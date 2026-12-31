import { apiDownload, apiRequest } from './client';

const at = (id) => encodeURIComponent(id);

// ---- For the shop ----------------------------------------------------------------------

/** Riders (staff accounts with the Rider role) with their open deliveries, pickups and cash in hand. */
export const fetchRiders = (signal) => apiRequest('/riders', { signal });
/** One rider: profile, cash in hand, open work and their last handover. */
export const fetchRider = (id, signal) => apiRequest(`/riders/${at(id)}`, { signal });
/** A rider's cash entries, newest first, a page at a time. */
export const fetchRiderLedger = (id, query, signal) => apiRequest(`/riders/${at(id)}/ledger`, { query, signal });
/** What a rider did in a period ({ from, to } as YYYY-MM-DD): deliveries, pickups, moves and cash. */
export const fetchRiderHistory = (id, query, signal) => apiRequest(`/riders/${at(id)}/history`, { query, signal });
export const downloadRiderHistory = (id, query) => apiDownload(`/riders/${at(id)}/history/export`, { query });
/** Cash the rider hands to the shop: never more than they hold. Safe to retry with the same requestId. */
export const recordHandover = (id, body) => apiRequest(`/riders/${at(id)}/handovers`, { method: 'POST', body });
/** A signed correction of a rider's cash, with a reason. Super admins only. */
export const recordCorrection = (id, body) => apiRequest(`/riders/${at(id)}/corrections`, { method: 'POST', body });
/** Money updates from the rider's phone that the server refused: { open, settled }. */
export const fetchSettlements = (id, query, signal) => apiRequest(`/riders/${at(id)}/settlements`, { query, signal });
/** The records that could close one of them. */
export const fetchSettlementMatches = (id, reportId, signal) => apiRequest(`/riders/${at(id)}/settlements/${at(reportId)}`, { signal });
/** Closes one. Never changes money; "no money moved" needs a super admin's `currentPassword`. Safe to retry. */
export const settlePhoneUpdate = (id, body) => apiRequest(`/riders/${at(id)}/settlements`, { method: 'POST', body });
/** One shop day of money in and out, with every rider's balance. */
export const fetchDailyCash = (date, signal) => apiRequest('/cash/daily', { query: { date }, signal });
export const downloadDailyCash = (date) => apiDownload('/cash/daily/export', { query: { date } });

/** Gives an order to a rider, moves it (reason required) or takes it back (riderId null). */
export const assignOrderRider = (orderId, body) => apiRequest(`/orders/${at(orderId)}/rider`, { method: 'POST', body });
/** Several orders to one rider, all or nothing. */
export const assignOrdersRider = (body) => apiRequest('/orders/assign-rider', { method: 'POST', body });
/** Gives a pickup to a rider, moves it (reason required) or takes it back. */
export const assignPickupRider = (caseId, body) => apiRequest(`/returns/${at(caseId)}/pickup-rider`, { method: 'POST', body });

// ---- For a signed-in rider, about their own work only -----------------------------------

/** The rider's open deliveries and pickups, and the cash they hold. */
export const fetchRiderToday = (signal) => apiRequest('/rider/today', { signal });
/** The rider's own cash entries. */
export const fetchMyLedger = (query, signal) => apiRequest('/rider/ledger', { query, signal });
/**
 * A packed order leaves with the rider. Every rider action sends `requestId` (a retry key: the same key again
 * returns the first result) and `attemptKey` (as /rider/today gave it: refused with TASK_CHANGED when the task
 * changed since the page loaded).
 */
export const startDelivery = (orderId, body) => apiRequest(`/rider/orders/${at(orderId)}/start`, { method: 'POST', body });
/** Delivered, with the cash taken at the door (0 when none). Safe to retry with the same requestId. */
export const markDelivered = (orderId, body) => apiRequest(`/rider/orders/${at(orderId)}/delivered`, { method: 'POST', body });
/** Where the customer's delivery code stands ({ verification }), for example after the shop helped. Never the code. */
export const fetchDeliveryCode = (orderId) => apiRequest(`/rider/orders/${at(orderId)}/code`);
/** Sends the customer their code, or the same one again: `body` is { attemptKey }. */
export const sendDeliveryCode = (orderId, body) => apiRequest(`/rider/orders/${at(orderId)}/code`, { method: 'POST', body });
/** Checks the code the customer read out: `body` is { code, attemptKey }. */
export const verifyDeliveryCode = (orderId, body) => apiRequest(`/rider/orders/${at(orderId)}/verify`, { method: 'POST', body });
/** The delivery did not happen: `body` is { reason, requestId, attemptKey, openBoxReason? }. */
export const markDeliveryFailed = (orderId, body) => apiRequest(`/rider/orders/${at(orderId)}/failed`, { method: 'POST', body });
/** A swap: the faulty item was collected and the new one handed over. No cash is part of it. */
export const markSwapped = (orderId, body) => apiRequest(`/rider/orders/${at(orderId)}/swapped`, { method: 'POST', body });
/** Only the faulty item of a swap was collected, with the reason. The order goes out again later. */
export const markCollected = (orderId, body) => apiRequest(`/rider/orders/${at(orderId)}/collected`, { method: 'POST', body });
/** Goods collected; the receipt number is needed when a refund is handed back at the door. */
export const markPickedUp = (caseId, body) => apiRequest(`/rider/pickups/${at(caseId)}/picked-up`, { method: 'POST', body });
/** The pickup did not happen, with the reason. */
export const markPickupMissed = (caseId, body) => apiRequest(`/rider/pickups/${at(caseId)}/missed`, { method: 'POST', body });
