import React, { useState, useEffect } from 'react';
import { plansAPI } from '../utils/api';
import { useNavigate } from 'react-router-dom';
import './Plans.css';

const Plans = () => {
    const [plans, setPlans] = useState([]);
    const [loading, setLoading] = useState(true);
    const [billingPeriod, setBillingPeriod] = useState('MONTH');
    const navigate = useNavigate();

    useEffect(() => {
        fetchPlans();
    }, []);

    const fetchPlans = async () => {
        try {
            const response = await plansAPI.getAll();
            setPlans(response.data);
        } catch (error) {
            console.error('Error fetching plans:', error);
        } finally {
            setLoading(false);
        }
    };

    const filteredPlans = plans.filter(plan => plan.interval === billingPeriod);

    const handleSelectPlan = (plan) => {
        navigate('/checkout', { state: { plan } });
    };

    if (loading) {
        return (
            <div className="plans-container">
                <div className="spinner"></div>
            </div>
        );
    }

    return (
        <div className="plans-container">
            <div className="container">
                <div className="plans-header">
                    <h1 className="plans-title">Choose Your Plan</h1>
                    <p className="plans-subtitle">
                        Select the perfect plan for your needs. Upgrade or downgrade anytime.
                    </p>

                    <div className="billing-toggle">
                        <button
                            className={`toggle-btn ${billingPeriod === 'MONTH' ? 'active' : ''}`}
                            onClick={() => setBillingPeriod('MONTH')}
                        >
                            Monthly
                        </button>
                        <button
                            className={`toggle-btn ${billingPeriod === 'YEAR' ? 'active' : ''}`}
                            onClick={() => setBillingPeriod('YEAR')}
                        >
                            Annual
                            <span className="badge-success" style={{ marginLeft: '8px' }}>Save 20%</span>
                        </button>
                    </div>
                </div>

                <div className="plans-grid">
                    {filteredPlans.map((plan) => (
                        <div key={plan.id} className="plan-card">
                            <div className="plan-header">
                                <h3 className="plan-name">{plan.name}</h3>
                                <div className="plan-price">
                                    <span className="price-amount">${(plan.amount / 100).toFixed(0)}</span>
                                    <span className="price-period">/{plan.interval.toLowerCase()}</span>
                                </div>
                                {plan.description && (
                                    <p className="plan-description">{plan.description}</p>
                                )}
                            </div>

                            <div className="plan-features">
                                {Array.isArray(plan.features) && plan.features.map((feature, index) => (
                                    <div key={index} className="feature-item">
                                        <svg className="feature-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                        </svg>
                                        <span>{feature}</span>
                                    </div>
                                ))}
                            </div>

                            <button
                                className="btn btn-primary plan-cta"
                                onClick={() => handleSelectPlan(plan)}
                            >
                                Get Started
                            </button>

                            {plan.trialDays > 0 && (
                                <p className="trial-notice">
                                    {plan.trialDays} day free trial included
                                </p>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default Plans;
