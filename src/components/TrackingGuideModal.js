'use client';

import React from 'react';
import {
  X,
  MessageSquare,
  Mail,
  Receipt,
  Smartphone,
  Shield,
  CheckCircle2,
} from 'lucide-react';

export default function TrackingGuideModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  const trackingOptions = [
    {
      id: 'email-sync',
      title: '1. Automated Gmail Sync (Google Apps Script)',
      tag: 'Automated & On-Demand',
      tagColor: 'badge-sage',
      icon: Mail,
      summary:
        'Connect your Gmail using your personal Google Apps Script to automatically sync bank credit card debit alert emails without sharing your login password.',
      howItWorks: [
        'Generate a revocable Sync Token and copy your Webhook URL in Account Settings (and optionally save your deployed Apps Script Web App URL).',
        'Schedule the script in Google Apps Script to run daily between 8:00 PM – 9:00 PM, or click "Sync Emails" on the Dashboard anytime for an on-demand billing cycle sync.',
        'Bank debit emails are parsed for amount, merchant, card last-4, date, and category (OTPs, declined alerts, statements, and refunds are ignored) and deduplicated via the SwipeSense/Synced Gmail label and database ID.',
        'If newly synced transactions push your cycle spend past your alert threshold, the daily trigger sends you an email summary automatically.',
      ],
      pros: 'Hands-free daily background sync plus 1-click Dashboard refresh, with built-in duplicate protection.',
    },
    {
      id: 'sms-parser',
      title: '2. Bank SMS Parser (Built-in)',
      tag: 'Instant Paste & Extract',
      tagColor: 'badge-amber',
      icon: MessageSquare,
      summary:
        'Paste any bank credit card transaction SMS directly in SwipeSense to extract the amount, merchant, card last-4 digits, and category in milliseconds.',
      howItWorks: [
        'Click "Record Expense" on the Dashboard and switch to the "Parse Bank SMS" tab.',
        'Paste an incoming transaction SMS from your bank (or test with the built-in HDFC, ICICI, or Axis sample alerts) and click "Extract Transaction Data".',
        'Review the extracted amount, merchant, card ending, and auto-inferred category, then click "Confirm & Add to DB" to save it.',
      ],
      pros: 'Zero external setup required—works immediately with any bank SMS alert.',
    },
    {
      id: 'manual-entry',
      title: '3. Manual Expense Entry & Billing Cycle Tracking',
      tag: 'Full Control',
      tagColor: 'badge-slate',
      icon: Receipt,
      summary:
        'Log expenses manually and monitor real-time spending against both your Bank Credit Limit and Personal Spending Limit across your custom billing cycle.',
      howItWorks: [
        'Click "Record Expense" on the Dashboard and enter the amount, merchant, category (11 categories), date, and optional private description.',
        'Totals are calculated across your configured Billing Cycle Start Day (1–28 in Limit settings) and immediately evaluate WARNING and EXCEEDED threshold alerts.',
        'Filter transactions by merchant, category, source, or date, edit details, or delete entries anytime directly from the Dashboard table.',
      ],
      pros: 'Complete control over custom descriptions, categories, and instant budget feedback.',
    },
  ];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        style={{ maxWidth: '680px', padding: '1.75rem' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            marginBottom: '1.25rem',
            borderBottom: '1px solid var(--border-light)',
            paddingBottom: '1rem',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
              <Smartphone size={20} color="var(--sage-600)" />
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>
                How Credit Card Spending is Tracked
              </h2>
            </div>
            {/* <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)' }}>
              Production architectures to automatically feed credit card expenses into your MongoDB database.
            </p> */}
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '0.25rem',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Options List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {trackingOptions.map((opt) => {
            const Icon = opt.icon;
            return (
              <div
                key={opt.id}
                style={{
                  padding: '1.15rem',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--sage-50)',
                  border: '1px solid var(--sage-200)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '0.5rem',
                    flexWrap: 'wrap',
                    gap: '0.4rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '6px',
                        backgroundColor: 'var(--bg-card)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--sage-700)',
                      }}
                    >
                      <Icon size={16} />
                    </div>
                    <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>{opt.title}</span>
                  </div>
                  <span className={`badge ${opt.tagColor}`}>{opt.tag}</span>
                </div>

                <p style={{ fontSize: '0.835rem', color: 'var(--text-muted)', marginBottom: '0.65rem' }}>
                  {opt.summary}
                </p>

                <div
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    padding: '0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-light)',
                    marginBottom: '0.6rem',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: 'var(--text-main)',
                      marginBottom: '0.35rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.03em',
                    }}
                  >
                    Operational Flow:
                  </div>
                  <ul
                    style={{
                      paddingLeft: '1.2rem',
                      fontSize: '0.8rem',
                      color: 'var(--text-muted)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.25rem',
                    }}
                  >
                    {opt.howItWorks.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ul>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.775rem',
                    color: 'var(--sage-700)',
                    fontWeight: 600,
                  }}
                >
                  <CheckCircle2 size={14} />
                  <span>Advantage: {opt.pros}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Security Note */}
        <div
          style={{
            marginTop: '1.25rem',
            padding: '0.85rem 1rem',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'var(--slate-blue-50)',
            border: '1px solid var(--slate-blue-100)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
          }}
        >
          <Shield size={18} color="var(--slate-blue-500)" />
          <div style={{ fontSize: '0.775rem', color: 'var(--slate-blue-700)' }}>
            <strong>Data Protection:</strong> All private transaction notes and card identifiers are encrypted in the database using <strong>AES-256-GCM</strong> cryptography with unique initialization vectors.
          </div>
        </div>

        {/* Footer */}
        <div style={{ marginTop: '1.25rem', display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={onClose} className="btn btn-primary" style={{ padding: '0.5rem 1.25rem' }}>
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
