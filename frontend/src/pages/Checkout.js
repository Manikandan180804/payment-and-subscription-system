import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CardElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { subscriptionsAPI, paymentsAPI } from '../utils/api';
import './Checkout.css';

const Checkout = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const stripe = useStripe();
    const elements = useElements();

    const { plan } = location.state || {};
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState(null);

    if (!plan) {
        navigate('/plans');
        return null;
    }

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!stripe || !elements) {
            return;
        }

        setProcessing(true);
        setError(null);

        try {
            // Create payment method
            const { error: methodError, paymentMethod } = await stripe.createPaymentMethod({
                type: 'card',
                card: elements.getElement(CardElement)
            });

            if (methodError) {
                throw new Error(methodError.message);
            }

            // Create subscription
            const response = await subscriptionsAPI.create({
                planId: plan.id,
                paymentMethodId: paymentMethod.id,
                trialDays: plan.trialDays
            });

            // Handle successful subscription
            navigate('/dashboard', {
                state: { message: 'Subscription created successfully!' }
            });
        } catch (err) {
            setError(err.response?.data?.error || err.message || 'Payment failed');
        } finally {
            setProcessing(false);
        }
    };

    return (
        <div className="checkout-container">
            <div className="container">
                <div className="checkout-grid">
                    {/* Order Summary */}
                    <div className="order-summary card">
                        <h2>Order Summary</h2>
                        <div className="summary-item">
                            <span className="summary-label">Plan</span>
                            <span className="summary-value">{plan.name}</span>
                        </div>
                        <div className="summary-item">
                            <span className="summary-label">Billing</span>
                            <span className="summary-value">
                                ${(plan.amount / 100).toFixed(2)}/{plan.interval.toLowerCase()}
                            </span>
                        </div>
                        {plan.trialDays > 0 && (
                            <div className="trial-info">
                                <svg className="info-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                <span>
                                    {plan.trialDays} day free trial. You won't be charged until {new Date(Date.now() + plan.trialDays * 24 * 60 * 60 * 1000).toLocaleDateString()}
                                </span>
                            </div>
                        )}
                        <div className="summary-divider"></div>
                        <div className="summary-total">
                            <span>Total due {plan.trialDays > 0 ? 'after trial' : 'today'}</span>
                            <span className="total-amount">${(plan.amount / 100).toFixed(2)}</span>
                        </div>
                    </div>

                    {/* Payment Form */}
                    <div className="payment-form card">
                        <h2>Payment Information</h2>
                        <form onSubmit={handleSubmit}>
                            <div className="form-group">
                                <label className="label">Card Details</label>
                                <div className="card-element-wrapper">
                                    <CardElement
                                        options={{
                                            style: {
                                                base: {
                                                    fontSize: '16px',
                                                    color: '#f1f5f9',
                                                    '::placeholder': {
                                                        color: '#64748b',
                                                    },
                                                },
                                                invalid: {
                                                    color: '#ef4444',
                                                },
                                            },
                                        }}
                                    />
                                </div>
                            </div>

                            {error && (
                                <div className="error-message">
                                    <svg className="error-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                    {error}
                                </div>
                            )}

                            <button
                                type="submit"
                                className="btn btn-primary btn-large"
                                disabled={processing || !stripe}
                            >
                                {processing ? (
                                    <>
                                        <div className="spinner-small"></div>
                                        Processing...
                                    </>
                                ) : (
                                    `Subscribe to ${plan.name}`
                                )}
                            </button>

                            <p className="secure-notice">
                                <svg className="lock-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                </svg>
                                Your payment information is encrypted and secure
                            </p>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Checkout;
