import { apiRequest } from './client';
export const fetchReturns = (query) => apiRequest('/returns', { query });
export const fetchOrderReturns = (id) => apiRequest(`/returns/order/${encodeURIComponent(id)}`);
export const createReturn = (body) => apiRequest('/returns', { method: 'POST', body });
export const returnAction = (id, body) => apiRequest(`/returns/${encodeURIComponent(id)}/actions`, { method: 'POST', body });
/** What the customer would get back instead of this replacement: { refundPaise, deliveryPaise, ... }. */
export const fetchRefundQuote = (id) => apiRequest(`/returns/${encodeURIComponent(id)}/refund-quote`);
export const fetchReplacementReport = (from, to) => apiRequest('/returns/replacements-report', { query: { from, to } });
export const fetchReconciliation = (from, to) => apiRequest('/returns/reconciliation', { query: { from, to } });
export const fetchReturnsSummary = (signal) => apiRequest('/returns/summary', { signal });
/** Pickups planned for one shop day (YYYY-MM-DD, today when left out), with how many are overdue or unplanned. */
export const fetchReturnPickups = (date, signal) => apiRequest('/returns/pickups', { query: { date }, signal });
