const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '/swipesense';
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || `${BASE_PATH}/api`;

/**
 * Universal fetch wrapper that handles JSON formatting, JWT token injection, and errors
 */
async function request(endpoint, options = {}) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('cc_token') : null;

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const config = {
    ...options,
    headers,
  };

  try {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, config);

    let data;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        data = await res.json();
      } catch {
        data = { message: 'Invalid JSON response from server' };
      }
    } else {
      const text = await res.text();
      data = { message: text || `Server returned HTTP ${res.status}` };
    }

    if (!res.ok) {
      const errorMsg =
        data?.message ||
        (data?.errors && data.errors[0]?.msg) ||
        `API Request failed with status ${res.status}`;
      const error = new Error(errorMsg);
      error.status = res.status;
      error.data = data;
      throw error;
    }

    return data;
  } catch (error) {
    throw error;
  }
}

export const api = {
  // Auth
  login: (credentials) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),

  register: (userData) =>
    request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(userData),
    }),

  getMe: () => request('/auth/me'),

  updatePassword: (passwordData) =>
    request('/auth/update-password', {
      method: 'PUT',
      body: JSON.stringify(passwordData),
    }),

  updateProfile: (profileData) =>
    request('/auth/update-profile', {
      method: 'PUT',
      body: JSON.stringify(profileData),
    }),

  updateTheme: (theme) =>
    request('/auth/theme', {
      method: 'PUT',
      body: JSON.stringify({ theme }),
    }),

  generateSyncToken: () =>
    request('/auth/sync-token', {
      method: 'POST',
    }),

  saveAppsScriptUrl: (appsScriptUrl) =>
    request('/auth/sync-token', {
      method: 'PUT',
      body: JSON.stringify({ appsScriptUrl }),
    }),

  revokeSyncToken: () =>
    request('/auth/sync-token', {
      method: 'DELETE',
    }),

  // Limits
  getLimitsOverview: () => request('/limits/overview'),

  updateLimits: (limitsData) =>
    request('/limits', {
      method: 'PUT',
      body: JSON.stringify(limitsData),
    }),

  // Transactions
  getTransactions: (params = {}) => {
    const query = new URLSearchParams();
    if (params.category && params.category !== 'All') query.append('category', params.category);
    if (params.source && params.source !== 'All') query.append('source', params.source);
    if (params.merchant && params.merchant.trim()) query.append('merchant', params.merchant.trim());
    if (params.cycle && params.cycle !== 'All') {
      query.append('cycle', params.cycle);
    } else if (params.month && params.month !== 'All') {
      query.append('month', params.month);
    } else if (params.date) {
      query.append('date', params.date);
    } else {
      if (params.startDate) query.append('startDate', params.startDate);
      if (params.endDate) query.append('endDate', params.endDate);
    }
    if (
      ((params.cycle && params.cycle !== 'All') ||
        (params.month && params.month !== 'All') ||
        params.date ||
        params.startDate ||
        params.endDate) &&
      typeof window !== 'undefined'
    ) {
      query.append('tzOffset', String(Math.round(new Date().getTimezoneOffset())));
    }
    if (params.page) query.append('page', params.page);
    if (params.limit) query.append('limit', params.limit);
    const qs = query.toString();
    return request(`/transactions${qs ? `?${qs}` : ''}`);
  },

  addTransaction: (transactionData) =>
    request('/transactions', {
      method: 'POST',
      body: JSON.stringify(transactionData),
    }),

  updateTransaction: (id, transactionData) =>
    request(`/transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(transactionData),
    }),

  deleteTransaction: (id) =>
    request(`/transactions/${id}`, {
      method: 'DELETE',
    }),

  bulkDeleteTransactions: (ids) =>
    request('/transactions/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),

  parseSMS: (smsData) =>
    request('/transactions/parse-sms', {
      method: 'POST',
      body: JSON.stringify(smsData),
    }),

  bulkImport: (items) =>
    request('/transactions/bulk-import', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),

  triggerEmailSync: () =>
    request('/transactions/trigger-email-sync', {
      method: 'POST',
    }),

  // Analytics
  getMonthlyHistory: (months = 6) => request(`/analytics/monthly-history?months=${months}`),

  getCategoryBreakdown: (params = {}) => {
    if (typeof params === 'string') {
      return request(`/analytics/categories${params ? `?month=${encodeURIComponent(params)}` : ''}`);
    }
    const query = new URLSearchParams();
    if (params.months) query.append('months', params.months);
    if (params.startDate) query.append('startDate', params.startDate);
    if (params.endDate) query.append('endDate', params.endDate);
    if (params.month) query.append('month', params.month);
    const qs = query.toString();
    return request(`/analytics/categories${qs ? `?${qs}` : ''}`);
  },
};
