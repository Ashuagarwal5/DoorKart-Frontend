import { apiRequest } from '@/services/api/client';
import { UPLOAD_TIMEOUT_MS } from '@/services/api/config';

/**
 * One function per admin endpoint (/api/v1/admin/...), and nothing else. Business rules
 * live in the backend: these only send what the admin chose and return what the server says.
 */

// ---- Auth -----------------------------------------------------------------------------

export const login = (email, password) =>
  apiRequest('/auth/login', {
    method: 'POST',
    body: { email, password },
    isAuthCheck: true,
  });

export const logout = () =>
  apiRequest('/auth/logout', { method: 'POST', isAuthCheck: true });

export const fetchMe = (signal) =>
  apiRequest('/auth/me', { signal, isAuthCheck: true });

// ---- Dashboard ------------------------------------------------------------------------

export const fetchDashboard = (signal) =>
  apiRequest('/dashboard', { signal });

export const fetchInsights = (filters, signal) =>
  apiRequest('/insights', { query: { ...filters }, signal });

// ---- Orders ---------------------------------------------------------------------------

export const fetchOrders = (filters, signal) =>
  apiRequest('/orders', { query: { ...filters }, signal });

export const fetchOrderLocations = (signal) => apiRequest('/orders/locations', { signal });

export const fetchOrder = (id, signal) =>
  apiRequest(`/orders/${encodeURIComponent(id)}`, { signal });

/** `door`: what was found at the door with open-box items: { openBoxAccepted: true } or { openBoxReason }. */
export const changeOrderStatus = (id, status, note, door = {}) =>
  apiRequest(`/orders/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: { status, note: note || undefined, ...door },
  });

/** Sends the customer their delivery code, for an order without a rider. The answer never holds the code. */
export const sendOrderDeliveryCode = (id) =>
  apiRequest(`/orders/${encodeURIComponent(id)}/delivery-code`, { method: 'POST' });
/** Checks the code the customer read out, for an order without a rider. */
export const verifyOrderDeliveryCode = (id, code) =>
  apiRequest(`/orders/${encodeURIComponent(id)}/delivery-code/verify`, { method: 'POST', body: { code } });
/** Confirms the delivery with the customer by phone instead of the code: { spokeToCustomer, reason, note }. */
export const confirmDeliveryByPhone = (id, body) =>
  apiRequest(`/orders/${encodeURIComponent(id)}/delivery-assist`, { method: 'POST', body });
/** Whether every product of a category (and below it) is replaced when faulty: { categoryId, isReplaceable, replacementWindowDays }. */
export const setCategoryReplacement = (body) => apiRequest('/products/category-replacement', { method: 'POST', body });
/** Refused open-box goods, checked: { decision, items: [{ productId, backToStock, writeOff }], note }. */
export const recordGoodsCheck = (id, body) =>
  apiRequest(`/orders/${encodeURIComponent(id)}/goods-check`, { method: 'POST', body });

/**
 * Records the rest of the order's total as cash received. `collectedByRiderId`: the rider who took it at the
 * door, so it counts as cash they hold until handed over; left out when the shop took it.
 */
export const recordCashCollected = (id, note, collectedByRiderId) =>
  apiRequest(`/orders/${encodeURIComponent(id)}/payment`, {
    method: 'PATCH',
    body: { paymentStatus: 'COLLECTED', note: note || undefined, collectedByRiderId: collectedByRiderId || undefined },
  });

/** Money received for an order: an advance, part of it, or the rest. Safe to retry with the same requestId. */
export const receivePayment = (id, body) =>
  apiRequest(`/orders/${encodeURIComponent(id)}/payments`, { method: 'POST', body });

/** Gives money back before delivery (a reason is required). */
export const refundAdvance = (id, body) =>
  apiRequest(`/orders/${encodeURIComponent(id)}/payments/refund-advance`, { method: 'POST', body });

/** Cancels a payment recorded by mistake (super admins only; a reason is required). */
export const reversePayment = (id, paymentId, body) =>
  apiRequest(`/orders/${encodeURIComponent(id)}/payments/${encodeURIComponent(paymentId)}/reverse`, { method: 'POST', body });

// ---- Products and inventory -----------------------------------------------------------

export const fetchProducts = (filters, signal) =>
  apiRequest('/products', { query: { ...filters }, signal });

export const fetchProduct = (id, signal) =>
  apiRequest(`/products/${encodeURIComponent(id)}`, { signal });

/** Uploads one picture or video. The server checks the real file type and size. */
export const uploadMedia = (file, signal) => {
  const form = new FormData();
  form.append('file', file);
  return apiRequest('/uploads', { method: 'POST', body: form, signal, timeoutMs: UPLOAD_TIMEOUT_MS });
};

export const createProduct = (input) =>
  apiRequest('/products', { method: 'POST', body: input });

export const updateProduct = (id, input) =>
  apiRequest(`/products/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });

export const adjustInventory = (id, input) =>
  apiRequest(`/products/${encodeURIComponent(id)}/inventory-adjustment`, {
    method: 'POST',
    body: input,
  });

// ---- Coupons (changes: super admin only) ----------------------------------------------

export const fetchCoupons = (signal) => apiRequest('/coupons', { signal });

export const createCoupon = (input) => apiRequest('/coupons', { method: 'POST', body: input });

export const updateCoupon = (id, input) =>
  apiRequest(`/coupons/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });

/** Only a coupon no order has used. */
export const deleteCoupon = (id) => apiRequest(`/coupons/${encodeURIComponent(id)}`, { method: 'DELETE' });

// ---- Website home page ----------------------------------------------------------------

export const fetchHomePage = (signal) => apiRequest('/home-page', { signal });

/** `version` is the one the editor was opened with; `content: null` puts the website's standard page back. */
export const saveHomePage = (version, content) =>
  apiRequest('/home-page', { method: 'PUT', body: { version, content } });

// ---- Categories and delivery areas ----------------------------------------------------

export const fetchCategories = (signal) =>
  apiRequest('/categories', { signal });

export const createCategory = (input) =>
  apiRequest('/categories', { method: 'POST', body: input });

export const updateCategory = (id, input) =>
  apiRequest(`/categories/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });

export const fetchDeliveryAreas = (signal) =>
  apiRequest('/delivery-areas', { signal });

export const createDeliveryArea = (input) =>
  apiRequest('/delivery-areas', { method: 'POST', body: input });

export const updateDeliveryArea = (id, input) =>
  apiRequest(`/delivery-areas/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
  });

// ---- Customers ------------------------------------------------------------------------

export const fetchCustomers = (filters, signal) =>
  apiRequest('/customers', { query: { ...filters }, signal });

export const fetchCustomer = (id, signal) =>
  apiRequest(`/customers/${encodeURIComponent(id)}`, { signal });

// ---- Settings (super admin only) ------------------------------------------------------

export const fetchSettings = (signal) => apiRequest('/settings', { signal });

export const saveSettings = (changes) =>
  apiRequest('/settings', { method: 'PATCH', body: { changes } });

/** Sends a test email with the SAVED email settings. A failure carries a safe explanation. */
export const sendTestEmail = (to) =>
  apiRequest('/settings/email/test', { method: 'POST', body: to ? { to } : {}, timeoutMs: 30_000 });

export const createPack = (id, body) => apiRequest('/products/'+encodeURIComponent(id)+'/packs',{method:'POST',body});
export const updatePack = (id,packId,body) => apiRequest('/products/'+encodeURIComponent(id)+'/packs/'+encodeURIComponent(packId),{method:'PATCH',body});

// ---- Own password, staff accounts, order corrections -----------------------------------

export const changeOwnPassword = (currentPassword, newPassword) =>
  apiRequest('/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
  });

export const fetchStaff = (signal) =>
  apiRequest('/staff', { signal });

export const createStaff = (input) =>
  apiRequest('/staff', { method: 'POST', body: input });

export const updateStaff = (id, input) =>
  apiRequest(`/staff/${encodeURIComponent(id)}`, { method: 'PATCH', body: input });

/** `currentPassword` is the signed-in super admin's own password, confirming the change. */
export const resetStaffPassword = (id, newPassword, currentPassword) =>
  apiRequest(`/staff/${encodeURIComponent(id)}/reset-password`, {
    method: 'POST',
    body: { newPassword, currentPassword },
  });

/**
 * Ends a sign-in lockout early (super admins only, confirmed with their own password). Only the count kept
 * per email is cleared; limits counted per address stay, so whoever was guessing is still held back.
 */
export const unlockStaffSignIn = (id, currentPassword) =>
  apiRequest(`/staff/${encodeURIComponent(id)}/unlock-sign-in`, {
    method: 'POST',
    body: { currentPassword },
  });

/** The security audit log (super admins only): newest first, filtered by day, action and staff member. */
export const fetchSecurityEvents = (filters, signal) =>
  apiRequest('/security-events', { query: { ...filters }, signal });

/** Super admin only: puts a mistakenly delivered order (cash not collected) back out for delivery. */
export const undoCashCollection = (id, reason) =>
  apiRequest(`/orders/${encodeURIComponent(id)}/undo-collection`, {
    method: 'POST',
    body: { reason },
  });

/** Records that the order's address was confirmed by phone (orders waiting for an address check). */
export const recordLocationCheck = (id, note) =>
  apiRequest(`/orders/${encodeURIComponent(id)}/location-check`, { method: 'POST', body: { note } });

/** goodsReturned: did the goods come back to the shop? It decides whether return windows start again. */
export const reopenDelivery = (id, reason, goodsReturned) =>
  apiRequest(`/orders/${encodeURIComponent(id)}/reopen-delivery`, {
    method: 'POST',
    body: { reason, goodsReturned },
  });

export const fetchCustomersSummary = (signal) => apiRequest('/customers/summary', { signal });

export const fetchProductBrands = (signal) => apiRequest('/products/brands', { signal });

export const fetchCustomerOrders = (id, filters, signal) =>
  apiRequest(`/customers/${encodeURIComponent(id)}/orders`, { query: { ...filters }, signal });

export const updateCustomerFlag = (id, input) =>
  apiRequest(`/customers/${encodeURIComponent(id)}/flag`, { method: 'PATCH', body: input });
