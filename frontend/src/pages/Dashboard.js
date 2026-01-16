import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { subscriptionsAPI, paymentsAPI } from '../utils/api';
import { useNavigate } from 'react-router-dom';
import './Dashboard.css';

const Dashboard = () => {
    const { user } = useAuth();
    const [subscriptions, setSubscriptions] = useState([]);
    const [invoices, setInvoices] = useState([]);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            const [subsResponse, invoicesResponse] = await Promise.all([
                subscriptionsAPI.getAll(),
                paymentsAPI.getInvoices(5)
            ]);
            setSubscriptions(subsResponse.data);
            setInvoices(invoicesResponse.data);
        } catch (error) {
            console.error('Error fetching dashboard data:', error);
        } finally {
            setLoading(false);
        }
    };

    const activeSubscription = subscriptions.find(
        sub => sub.status === 'ACTIVE' || sub.status === 'TRIALING'
    );

    const getStatusBadge = (status) => {
        const statusMap = {
            ACTIVE: 'badge-success',
            TRIALING: 'badge-info',
            PAST_DUE: 'badge-warning',
            CANCELED: 'badge-error',
            UNPAID: 'badge-error'
        };
        return statusMap[status] || 'badge-info';
    };

    if (loading) {
        return (
            <div className="dashboard-container">
                <div className="spinner"></div>
            </div>
        );
    }

    return (
        <div className="dashboard-container">
            <div className="container">
                <div className="dashboard-header">
                    <h1>Welcome back, {user?.name}!</h1>
                    <p className="text-secondary">Manage your subscriptions and billing</p>
                </div>

                {activeSubscription ? (
                    <div className="subscription-card card">
                        <div className="subscription-header">
                            <div>
                                <h2>{activeSubscription.plan.name}</h2>
                                <span className={`badge ${getStatusBadge(activeSubscription.status)}`}>
                                    {activeSubscription.status}
                                </span>
                            </div>
                            <div className="subscription-price">
                                ${(activeSubscription.plan.amount / 100).toFixed(2)}/
                                {activeSubscription.plan.interval.toLowerCase()}
                            </div>
                        </div>

                        <div className="subscription-info">
                            <div className="info-item">
                                <span className="info-label">Next billing date</span>
                                <span className="info-value">
                                    {new Date(activeSubscription.currentPeriodEnd).toLocaleDateString()}
                                </span>
                            </div>
                            {activeSubscription.trialEnd && new Date(activeSubscription.trialEnd) > new Date() && (
                                <div className="info-item">
                                    <span className="info-label">Trial ends</span>
                                    <span className="info-value">
                                        {new Date(activeSubscription.trialEnd).toLocaleDateString()}
                                    </span>
                                </div>
                            )}
                        </div>

                        <div className="subscription-actions">
                            <button
                                className="btn btn-primary"
                                onClick={() => navigate('/subscription')}
                            >
                                Manage Subscription
                            </button>
                            <button
                                className="btn btn-secondary"
                                onClick={() => navigate('/billing')}
                            >
                                Billing Settings
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="no-subscription card text-center">
                        <h2>No Active Subscription</h2>
                        <p className="text-secondary mb-3">
                            Get started by choosing a plan that works for you
                        </p>
                        <button
                            className="btn btn-primary"
                            onClick={() => navigate('/plans')}
                        >
                            View Plans
                        </button>
                    </div>
                )}

                <div className="recent-invoices">
                    <h2>Recent Invoices</h2>
                    {invoices.length > 0 ? (
                        <div className="invoices-list">
                            {invoices.map((invoice) => (
                                <div key={invoice.id} className="invoice-item card">
                                    <div className="invoice-info">
                                        <div>
                                            <div className="invoice-number">{invoice.number}</div>
                                            <div className="invoice-date">
                                                {new Date(invoice.createdAt).toLocaleDateString()}
                                            </div>
                                        </div>
                                        <div className="invoice-right">
                                            <div className="invoice-amount">
                                                ${(invoice.total / 100).toFixed(2)}
                                            </div>
                                            <span className={`badge ${getStatusBadge(invoice.status)}`}>
                                                {invoice.status}
                                            </span>
                                        </div>
                                    </div>
                                    {invoice.invoiceUrl && (
                                        <a
                                            href={invoice.invoiceUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="btn btn-secondary btn-sm"
                                        >
                                            View Invoice
                                        </a>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-secondary">No invoices yet</p>
                    )}
                    <button
                        className="btn btn-outline mt-3"
                        onClick={() => navigate('/billing')}
                    >
                        View All Invoices
                    </button>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
