import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('bookstore_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      const requestUrl = error.config?.url || '';
      if (!requestUrl.includes('/auth/login') && !requestUrl.includes('/auth/demo-login')) {
        localStorage.removeItem('bookstore_token');
        window.dispatchEvent(new Event('bookstore:unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  login: (data) => api.post('/auth/login', data),
  demoStatus: () => api.get('/auth/demo-status'),
  demoLogin: (role) => api.post('/auth/demo-login', { role }),
  register: (data) => api.post('/auth/register', data),
  me: () => api.get('/auth/me'),
};

export const categoryAPI = {
  list: (params) => api.get('/categories', { params }),
  create: (data) => api.post('/categories', data),
  update: (id, data) => api.put(`/categories/${id}`, data),
  remove: (id) => api.delete(`/categories/${id}`),
};

export const bookAPI = {
  list: (params) => api.get('/books', { params }),
  getById: (id) => api.get(`/books/${id}`),
  create: (data) => api.post('/books', data),
  update: (id, data) => api.put(`/books/${id}`, data),
  remove: (id) => api.delete(`/books/${id}`),
};

export const inventoryAPI = {
  transactions: (params) => api.get('/inventory/transactions', { params }),
  lowStock: () => api.get('/inventory/low-stock'),
  adjust: (data) => api.post('/inventory/adjust', data),
};

export const customerAPI = {
  list: (params) => api.get('/customers', { params }),
  getById: (id) => api.get(`/customers/${id}`),
  createOrReuseWalkIn: (data) => api.post('/customers/walk-in', data),
  update: (id, data) => api.patch(`/customers/${id}`, data),
};

export const orderAPI = {
  config: () => api.get('/orders/config'),
  staffSummary: () => api.get('/orders/staff-summary'),
  placeOnline: (data) => api.post('/orders/online', data),
  placePOS: (data) => api.post('/orders/pos', data),
  myOrders: () => api.get('/orders/my'),
  listAll: (params) => api.get('/orders', { params }),
  getById: (id) => api.get(`/orders/${id}`),
  verifyPayment: (id, data) => api.post(`/orders/${id}/verify-payment`, data),
  updateStatus: (id, data) => api.patch(`/orders/${id}/status`, data),
  cancel: (id, data) => api.post(`/orders/${id}/cancel`, data),
  requestReturn: (id, data) => api.post(`/orders/${id}/returns`, data),
  processReturn: (id, returnId, data) =>
    api.patch(`/orders/${id}/returns/${returnId}`, data),
};

export const userAPI = {
  list: (params) => api.get('/users', { params }),
  createStaffOrAdmin: (data) => api.post('/users', data),
  update: (id, data) => api.patch(`/users/${id}`, data),
};

export const reportAPI = {
  summary: (params) => api.get('/reports/summary', { params }),
  revenue: (params) => api.get('/reports/revenue', { params }),
  bestSellers: (params) => api.get('/reports/best-sellers', { params }),
  lowStock: () => api.get('/reports/low-stock'),
};

export const auditAPI = {
  list: (params) => api.get('/audit-logs', { params }),
};

export default api;

