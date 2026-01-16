import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const api = axios.create({
    baseURL: API_URL,
    headers: {
        'Content-Type': 'application/json'
    }
});

// Add token to requests
api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// Auth API
export const authAPI = {
    register: (data) => api.post('/auth/register', data),
    login: (data) => api.post('/auth/login', data),
    getProfile: () => api.get('/auth/me')
};

// Plans API
export const plansAPI = {
    getAll: () => api.get('/plans'),
    getById: (id) => api.get(`/plans/${id}`)
};

// Subscriptions API
export const subscriptionsAPI = {
    create: (data) => api.post('/subscriptions', data),
    getAll: () => api.get('/subscriptions'),
    getById: (id) => api.get(`/subscriptions/${id}`),
    upgrade: (id, newPlanId) => api.put(`/subscriptions/${id}/upgrade`, { newPlanId }),
    downgrade: (id, newPlanId) => api.put(`/subscriptions/${id}/downgrade`, { newPlanId }),
    cancel: (id, immediate = false) => api.delete(`/subscriptions/${id}?immediate=${immediate}`),
    reactivate: (id) => api.post(`/subscriptions/${id}/reactivate`)
};

// Payments API
export const paymentsAPI = {
    createIntent: (data) => api.post('/payments/intent', data),
    savePaymentMethod: (data) => api.post('/payments/methods', data),
    getPaymentMethods: () => api.get('/payments/methods'),
    deletePaymentMethod: (id) => api.delete(`/payments/methods/${id}`),
    setDefaultPaymentMethod: (id) => api.put(`/payments/methods/${id}/default`),
    getHistory: (limit = 20) => api.get(`/payments/history?limit=${limit}`),
    getInvoices: (limit = 20) => api.get(`/payments/invoices?limit=${limit}`),
    getInvoice: (id) => api.get(`/payments/invoices/${id}`)
};

export default api;
