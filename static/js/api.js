/**
 * REST API Client for Vuihoccungcon v7 backend.
 */

async function request(url, options = {}) {
  const { headers: extraHeaders, ...restOptions } = options;
  const opts = {
    credentials: 'same-origin',
    ...restOptions,
    headers: { 'Content-Type': 'application/json', ...(extraHeaders || {}) },
  };
  if (opts.body && typeof opts.body !== 'string' && !(opts.body instanceof Blob)) {
    opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(url, opts);
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (!res.ok) {
    const err = new Error(data.error || `Lỗi máy chủ (${res.status})`);
    err.status = res.status;
    err.code = data.code || '';
    err.data = data;
    throw err;
  }
  return data;
}

async function uploadBinary(url, blob) {
  const res = await fetch(url, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': blob.type || 'image/jpeg' },
    body: blob,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Lỗi tải ảnh (${res.status})`);
    err.status = res.status;
    err.code = data.code || '';
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  // Public Site Config (Live Pricing, Perks, Promo, Display, Safety — always fresh no-store)
  getSiteConfig: () => request('/api/site-config', { method: 'GET', cache: 'no-store' }),

  // Auth
  me: () => request('/api/auth/me', { method: 'GET' }),
  login: (email, password) => request('/api/auth/login', { method: 'POST', body: { email, password } }),
  register: (payload) => request('/api/auth/register', { method: 'POST', body: payload }),
  logout: () => request('/api/auth/logout', { method: 'POST', body: {} }),

  // Children, Sessions, Points & Certificates
  listChildren: () => request('/api/children', { method: 'GET' }),
  createChild: (payload) => request('/api/children', { method: 'POST', body: payload }),
  updateChild: (childId, payload) => request(`/api/children/${childId}`, { method: 'PUT', body: payload }),
  deleteChild: (childId) => request(`/api/children/${childId}`, { method: 'DELETE' }),

  getChildDashboard: (childId) => request(`/api/children/${childId}/dashboard`, { method: 'GET' }),
  getChildPoints: (childId) => request(`/api/children/${childId}/points`, { method: 'GET' }),
  dailyCheckin: (childId) => request(`/api/children/${childId}/checkin`, { method: 'POST', body: {} }),
  recordSession: (childId, payload) =>
    request(`/api/children/${childId}/sessions`, { method: 'POST', body: payload }),
  createCertificate: (childId, payload) =>
    request(`/api/children/${childId}/certificates`, { method: 'POST', body: payload }),
  updateCertificate: (certId, payload) =>
    request(`/api/certificates/${certId}`, { method: 'PUT', body: payload }),

  // Events & Parent Notifications
  listEvents: () => request('/api/events', { method: 'GET' }),
  markEventRead: (eventId) => request(`/api/events/${eventId}/read`, { method: 'POST', body: {} }),
  markAllEventsRead: () => request('/api/events/read-all', { method: 'POST', body: {} }),
  setEventRsvp: (eventId, status) =>
    request(`/api/events/${eventId}/rsvp`, { method: 'POST', body: { status } }),

  // v11.3: Versioned App Releases & 1-Click Update
  getAppReleases: () => request('/api/app/releases', { method: 'GET', cache: 'no-store' }),
  markReleaseRead: (version = '') =>
    request('/api/app/releases/read', { method: 'POST', body: { version: version || undefined } }),
  adminNextRelease: () => request('/api/admin/releases/next', { method: 'GET', cache: 'no-store' }),
  adminPublishRelease: (payload) => request('/api/admin/releases', { method: 'POST', body: payload }),

  // v11.3: Smart Evening Study Reminders (19h, 20h, 21h)
  getReminders: ({ date = '', tzOffset = -420, childId = null, startUtc = '', endUtc = '' } = {}) => {
    const q = new URLSearchParams();
    if (date) q.set('date', date);
    q.set('tz_offset', String(tzOffset));
    if (childId) q.set('child_id', String(childId));
    if (startUtc) q.set('start_utc', startUtc);
    if (endUtc) q.set('end_utc', endUtc);
    return request(`/api/reminders?${q.toString()}`, { method: 'GET', cache: 'no-store' });
  },
  saveReminders: (prefs) => request('/api/reminders', { method: 'PUT', body: prefs }),

  // Payments (VietQR BIDV + Zalo + SePay/Casso Webhook)
  getPaymentConfig: () => request('/api/payments/config', { method: 'GET' }),
  createPaymentOrder: (plan, checkoutToken = '', promoCode = '') =>
    request('/api/payments/orders', {
      method: 'POST',
      headers: checkoutToken ? { 'X-Checkout-Token': checkoutToken } : {},
      body: { plan, checkout_token: checkoutToken || undefined, promo_code: promoCode || undefined },
    }),

  // Customer messages -> Admin inbox
  sendMessage: (payload) => request('/api/messages', { method: 'POST', body: payload }),
  myMessages: () => request('/api/messages/mine', { method: 'GET' }),

  // Promo / voucher codes
  validatePromo: (code, checkoutToken = '') =>
    request('/api/promos/validate', {
      method: 'POST',
      headers: checkoutToken ? { 'X-Checkout-Token': checkoutToken } : {},
      body: { code, checkout_token: checkoutToken || undefined },
    }),
  redeemPromo: (code, checkoutToken = '') =>
    request('/api/promos/redeem', {
      method: 'POST',
      headers: checkoutToken ? { 'X-Checkout-Token': checkoutToken } : {},
      body: { code, checkout_token: checkoutToken || undefined },
    }),
  reportPaymentOrder: (code, note = '', checkoutToken = '') =>
    request(`/api/payments/orders/${encodeURIComponent(code)}/report`, {
      method: 'POST',
      headers: checkoutToken ? { 'X-Checkout-Token': checkoutToken } : {},
      body: { note, checkout_token: checkoutToken || undefined },
    }),

  // Parent Scoped Media (Own Account Background & Own/Child Photo Avatars)
  uploadMyMedia: (slot, blob) => uploadBinary(`/api/me/media/${encodeURIComponent(slot)}`, blob),
  deleteMyMedia: (slot) => request(`/api/me/media/${encodeURIComponent(slot)}`, { method: 'DELETE' }),

  // Admin: Users, Pro CRM, Password Reset, Trial, Points, Payments, Site Config, Events & Full Media CMS
  adminListUsers: () => request('/api/admin/users', { method: 'GET' }),
  adminCreateUser: (payload) => request('/api/admin/users', { method: 'POST', body: payload }),
  adminGetUserDetail: (userId) => request(`/api/admin/users/${userId}`, { method: 'GET' }),
  adminUpdateUserProfile: (userId, payload) =>
    request(`/api/admin/users/${userId}`, { method: 'PATCH', body: payload }),
  adminResetUserPassword: (userId, password = '') =>
    request(`/api/admin/users/${userId}/reset-password`, { method: 'POST', body: { password } }),
  adminCreateChildForUser: (userId, payload) =>
    request(`/api/admin/users/${userId}/children`, { method: 'POST', body: payload }),
  adminUpdateChildForUser: (userId, childId, payload) =>
    request(`/api/admin/users/${userId}/children/${childId}`, { method: 'PATCH', body: payload }),
  adminDeleteChildForUser: (userId, childId) =>
    request(`/api/admin/users/${userId}/children/${childId}`, { method: 'DELETE' }),
  adminUpdateAccess: (userId, payload) =>
    request(`/api/admin/users/${userId}/access`, { method: 'POST', body: payload }),
  adminDeleteUser: (userId) => request(`/api/admin/users/${userId}`, { method: 'DELETE' }),
  adminAdjustPoints: (childId, delta, reason) =>
    request(`/api/admin/children/${childId}/points`, { method: 'POST', body: { delta, reason } }),

  adminListPayments: () => request('/api/admin/payments', { method: 'GET' }),
  adminResolvePayment: (orderId, payload) =>
    request(`/api/admin/payments/${orderId}/resolve`, { method: 'POST', body: payload }),
  adminUpdateSettings: (payload) =>
    request('/api/admin/settings', { method: 'POST', body: payload }),

  adminGetSiteConfig: () => request('/api/admin/site-config', { method: 'GET', cache: 'no-store' }),
  adminSaveSiteConfig: (patch) => request('/api/admin/site-config', { method: 'PUT', body: patch }),
  adminExportSiteConfig: () => request('/api/admin/site-config/export', { method: 'GET', cache: 'no-store' }),
  adminImportSiteConfig: (payload) => request('/api/admin/site-config/import', { method: 'POST', body: payload }),
  adminRollbackSiteConfig: () => request('/api/admin/site-config/rollback', { method: 'POST', body: {} }),
  adminResetSiteConfigSection: (section) =>
    request('/api/admin/site-config/reset', { method: 'POST', body: { section } }),

  adminListEvents: () => request('/api/admin/events', { method: 'GET' }),
  adminCreateEvent: (payload) => request('/api/admin/events', { method: 'POST', body: payload }),
  adminUpdateEvent: (eventId, payload) => request(`/api/admin/events/${eventId}`, { method: 'PUT', body: payload }),
  adminDeleteEvent: (eventId) => request(`/api/admin/events/${eventId}`, { method: 'DELETE' }),

  adminListMessages: () => request('/api/admin/messages', { method: 'GET' }),
  adminInboxCount: () => request('/api/admin/inbox-count', { method: 'GET' }),
  adminUpdateMessage: (id, action, reply = '') =>
    request(`/api/admin/messages/${id}`, { method: 'POST', body: { action, reply } }),
  adminDeleteMessage: (id) => request(`/api/admin/messages/${id}`, { method: 'DELETE' }),
  adminListPromos: () => request('/api/admin/promos', { method: 'GET' }),
  adminCreatePromo: (payload) => request('/api/admin/promos', { method: 'POST', body: payload }),
  adminTogglePromo: (id, active) => request(`/api/admin/promos/${id}/toggle`, { method: 'POST', body: { active } }),
  adminDeletePromo: (id) => request(`/api/admin/promos/${id}`, { method: 'DELETE' }),

  getSiteMedia: () => request('/api/site-media', { method: 'GET' }),
  adminUploadMedia: (slot, blob) => uploadBinary(`/api/admin/media/${encodeURIComponent(slot)}`, blob),
  adminDeleteMedia: (slot) => request(`/api/admin/media/${encodeURIComponent(slot)}`, { method: 'DELETE' }),

  // v13.0 Online Classroom & Scoped Teacher RBAC
  getMyClassrooms: () => request('/api/classroom/mine', { method: 'GET' }),
  joinClassroom: (classId) => request(`/api/classroom/${classId}/join`, { method: 'GET' }),

  teacherListClasses: () => request('/api/teacher/classes', { method: 'GET' }),
  teacherGetClass: (classId) => request(`/api/teacher/classes/${classId}`, { method: 'GET' }),
  teacherSetLive: (classId, action) =>
    request(`/api/teacher/classes/${classId}/live`, { method: 'POST', body: { action } }),
  teacherHeartbeat: (classId) =>
    request(`/api/teacher/classes/${classId}/heartbeat`, { method: 'POST', body: {} }),
  teacherUpdateRoom: (classId, payload) =>
    request(`/api/teacher/classes/${classId}/room`, { method: 'PUT', body: payload }),
  setStudentSchedule: (classId, userId, payload) =>
    request(`/api/teacher/classes/${classId}/students/${userId}/slots`, { method: 'PUT', body: payload }),
  teacherMarkAttendance: (classId, payload) =>
    request(`/api/teacher/classes/${classId}/attendance`, { method: 'POST', body: payload }),
  teacherAddNote: (classId, payload) =>
    request(`/api/teacher/classes/${classId}/notes`, { method: 'POST', body: payload }),

  adminListTeachers: () => request('/api/admin/teachers', { method: 'GET' }),
  adminCreateTeacher: (payload) => request('/api/admin/teachers', { method: 'POST', body: payload }),
  adminUpdateTeacher: (teacherId, payload) =>
    request(`/api/admin/teachers/${teacherId}`, { method: 'PUT', body: payload }),
  adminListClasses: () => request('/api/admin/classes', { method: 'GET' }),
  adminCreateClass: (payload) => request('/api/admin/classes', { method: 'POST', body: payload }),
  adminUpdateClass: (classId, payload) =>
    request(`/api/admin/classes/${classId}`, { method: 'PUT', body: payload }),
  adminArchiveClass: (classId) => request(`/api/admin/classes/${classId}`, { method: 'DELETE' }),
  adminEnrollStudent: (classId, payload) =>
    request(`/api/admin/classes/${classId}/students`, { method: 'POST', body: payload }),
  adminRemoveStudent: (classId, userId) =>
    request(`/api/admin/classes/${classId}/students/${userId}`, { method: 'DELETE' }),
};
