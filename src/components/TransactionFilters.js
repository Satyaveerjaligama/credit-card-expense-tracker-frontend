'use client';

import React from 'react';
import {
  Search,
  Tag,
  Layers,
  Calendar,
  CalendarDays,
  CalendarRange,
  X,
  RotateCcw,
  AlertTriangle,
  SlidersHorizontal,
} from 'lucide-react';
import CustomDropdown from './CustomDropdown';
import DatePickerInput from './DatePickerInput';
import { CATEGORIES } from './CategorySelect';
import { formatIndianNumber } from '../lib/formatters';
import { formatCycleKeyLabel, formatMonthKeyLabel } from '../lib/billingCycles';

export const SOURCE_OPTIONS = [
  { value: 'All', label: 'All Sources' },
  { value: 'manual', label: 'Manual' },
  { value: 'sms_sync', label: 'Bank SMS' },
  { value: 'email_sync', label: 'Email Sync' },
];

const SOURCE_LABELS = {
  manual: 'Manual',
  sms_sync: 'Bank SMS',
  email_sync: 'Email Sync',
};

const CATEGORY_OPTIONS = [
  { value: 'All', label: 'All Categories' },
  ...CATEGORIES.map((cat) => ({ value: cat, label: cat })),
];

function formatShortChipDate(isoDate) {
  if (!isoDate) return '';
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts.map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (!y || !m || !d || !months[m - 1]) return isoDate;
  return `${String(d).padStart(2, '0')} ${months[m - 1]} ${y}`;
}

export default function TransactionFilters({
  filters,
  onFilterChange,
  onReset,
  isOpen = true,
  totalCount = 0,
  filteredTotalAmount = 0,
  currencySymbol = '₹',
  cycleOptions = [{ value: 'All', label: 'All Cycles' }],
  monthOptions = [{ value: 'All', label: 'All Months' }],
  billingCycleDay = 1,
}) {
  const {
    merchant = '',
    category = 'All',
    source = 'All',
    cycle = 'All',
    month = 'All',
    dateMode = 'single',
    date = '',
    startDate = '',
    endDate = '',
  } = filters;

  const isInvalidDateRange =
    dateMode === 'range' && Boolean(startDate && endDate && startDate > endDate);

  const hasActiveFilters = Boolean(
    merchant.trim() ||
      (category && category !== 'All') ||
      (source && source !== 'All') ||
      (cycle && cycle !== 'All') ||
      (month && month !== 'All') ||
      date ||
      startDate ||
      endDate
  );

  if (!isOpen && !hasActiveFilters) {
    return null;
  }

  const selectedCycleLabel =
    cycle && cycle !== 'All'
      ? cycleOptions.find((opt) => opt.value === cycle)?.label ||
        formatCycleKeyLabel(cycle, billingCycleDay)
      : '';

  const selectedMonthLabel =
    month && month !== 'All'
      ? monthOptions.find((opt) => opt.value === month)?.label || formatMonthKeyLabel(month)
      : '';

  const updateField = (patch) => {
    onFilterChange({
      ...filters,
      ...patch,
    });
  };

  const handleCycleChange = (nextCycle) => {
    if (nextCycle && nextCycle !== 'All') {
      updateField({
        cycle: nextCycle,
        month: 'All',
        date: '',
        startDate: '',
        endDate: '',
      });
    } else {
      updateField({ cycle: 'All' });
    }
  };

  const handleMonthChange = (nextMonth) => {
    if (nextMonth && nextMonth !== 'All') {
      updateField({
        month: nextMonth,
        cycle: 'All',
        date: '',
        startDate: '',
        endDate: '',
      });
    } else {
      updateField({ month: 'All' });
    }
  };

  const handleDateModeChange = (nextMode) => {
    if (nextMode === dateMode) return;
    if (nextMode === 'single') {
      updateField({
        dateMode: 'single',
        startDate: '',
        endDate: '',
      });
    } else {
      updateField({
        dateMode: 'range',
        date: '',
      });
    }
  };

  const fieldLabelStyle = {
    display: 'block',
    fontSize: '0.725rem',
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    color: 'var(--text-muted)',
    marginBottom: '0.35rem',
  };

  return (
    <div className="transactions-filter-panel" id="transaction-filters-panel">
      {isOpen && (
        <>
          {/* Top Row: Merchant, Category, Source */}
          <div className="transactions-filter-grid">
        {/* Merchant Filter */}
        <div className="transactions-filter-merchant">
          <label htmlFor="filter-merchant" style={fieldLabelStyle}>
            Merchant
          </label>
          <div style={{ position: 'relative' }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: '11px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: merchant ? 'var(--sage-600)' : 'var(--text-faint)',
                pointerEvents: 'none',
              }}
            />
            <input
              type="text"
              id="filter-merchant"
              placeholder="Search merchant..."
              value={merchant}
              onChange={(e) => updateField({ merchant: e.target.value })}
              className="form-input"
              style={{
                paddingLeft: '34px',
                paddingRight: merchant ? '32px' : '12px',
                fontSize: '0.85rem',
                paddingTop: '0.6rem',
                paddingBottom: '0.6rem',
              }}
            />
            {merchant && (
              <button
                type="button"
                id="filter-merchant-clear"
                aria-label="Clear merchant filter"
                onClick={() => updateField({ merchant: '' })}
                style={{
                  position: 'absolute',
                  right: '8px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: '22px',
                  height: '22px',
                  borderRadius: '6px',
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Category Filter */}
        <div>
          <span style={fieldLabelStyle}>Category</span>
          <CustomDropdown
            id="filter-category"
            icon={Tag}
            value={category}
            onChange={(val) => updateField({ category: val })}
            options={CATEGORY_OPTIONS}
            width="100%"
            align="left"
          />
        </div>

        {/* Source Filter */}
        <div>
          <span style={fieldLabelStyle}>Source</span>
          <CustomDropdown
            id="filter-source"
            icon={Layers}
            value={source}
            onChange={(val) => updateField({ source: val })}
            options={SOURCE_OPTIONS}
            width="100%"
            align="right"
          />
        </div>
      </div>

      {/* Second Row: Billing Cycle & Month Filters */}
      <div className="transactions-period-grid">
        <div>
          <span style={fieldLabelStyle}>Billing Cycle</span>
          <CustomDropdown
            id="filter-cycle"
            icon={CalendarDays}
            value={cycle}
            onChange={handleCycleChange}
            options={cycleOptions}
            width="100%"
            align="left"
          />
        </div>

        <div>
          <span style={fieldLabelStyle}>Month</span>
          <CustomDropdown
            id="filter-month"
            icon={Calendar}
            value={month}
            onChange={handleMonthChange}
            options={monthOptions}
            width="100%"
            align="right"
          />
        </div>
      </div>

      {/* Second Row: Single Date vs Date Range */}
      <div className="transactions-date-row">
        <div>
          <span style={fieldLabelStyle}>Date Filter</span>
          <div
            role="group"
            aria-label="Date filter mode"
            style={{
              display: 'inline-flex',
              backgroundColor: 'var(--bg-card)',
              padding: '3px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-medium)',
              gap: '2px',
            }}
          >
            <button
              type="button"
              id="btn-date-mode-single"
              onClick={() => handleDateModeChange('single')}
              aria-pressed={dateMode === 'single'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.45rem 0.75rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                fontFamily: 'inherit',
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                backgroundColor: dateMode === 'single' ? 'var(--sage-100)' : 'transparent',
                color: dateMode === 'single' ? 'var(--sage-700)' : 'var(--text-muted)',
                transition: 'all var(--transition-fast)',
              }}
            >
              <Calendar size={14} />
              <span>Single Date</span>
            </button>
            <button
              type="button"
              id="btn-date-mode-range"
              onClick={() => handleDateModeChange('range')}
              aria-pressed={dateMode === 'range'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.45rem 0.75rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                fontFamily: 'inherit',
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                backgroundColor: dateMode === 'range' ? 'var(--sage-100)' : 'transparent',
                color: dateMode === 'range' ? 'var(--sage-700)' : 'var(--text-muted)',
                transition: 'all var(--transition-fast)',
              }}
            >
              <CalendarRange size={14} />
              <span>Date Range</span>
            </button>
          </div>
        </div>

        {/* Date Picker(s) */}
        <div>
          {dateMode === 'single' ? (
            <div className="transactions-date-single-wrap">
              <span style={fieldLabelStyle}>Select Date</span>
              <DatePickerInput
                id="filter-single-date"
                label="Single Date"
                value={date}
                onChange={(val) =>
                  updateField({ date: val, ...(val ? { cycle: 'All', month: 'All' } : {}) })
                }
                compact
                clearable
                placeholder="Any date"
                align="left"
              />
            </div>
          ) : (
            <div>
              <span style={fieldLabelStyle}>Select Range</span>
              <div className="transactions-date-range-inputs">
                <DatePickerInput
                  id="filter-start-date"
                  label="Start Date"
                  value={startDate}
                  onChange={(val) =>
                    updateField({
                      startDate: val,
                      ...(val ? { cycle: 'All', month: 'All' } : {}),
                    })
                  }
                  compact
                  clearable
                  placeholder="From date"
                  error={isInvalidDateRange ? 'invalid' : ''}
                  align="left"
                />
                <span
                  className="transactions-date-range-sep"
                  style={{
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    color: 'var(--text-faint)',
                    padding: '0 0.15rem',
                  }}
                >
                  to
                </span>
                <DatePickerInput
                  id="filter-end-date"
                  label="End Date"
                  value={endDate}
                  onChange={(val) =>
                    updateField({
                      endDate: val,
                      ...(val ? { cycle: 'All', month: 'All' } : {}),
                    })
                  }
                  compact
                  clearable
                  placeholder="To date"
                  error={isInvalidDateRange ? 'invalid' : ''}
                  align="right"
                />
              </div>
              {isInvalidDateRange && (
                <div className="form-error-msg" role="alert" id="filter-date-range-error">
                  <AlertTriangle size={13} />
                  <span>Start date cannot be after end date.</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
        </>
      )}

      {/* Active Filter Chips & Summary */}
      {hasActiveFilters && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.65rem',
            ...(isOpen
              ? { paddingTop: '0.75rem', borderTop: '1px solid var(--border-light)' }
              : {}),
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                fontSize: '0.75rem',
                fontWeight: 600,
                color: 'var(--text-muted)',
                marginRight: '0.2rem',
              }}
            >
              <SlidersHorizontal size={13} />
              Active:
            </span>

            {merchant.trim() && (
              <span className="badge badge-sage" style={{ gap: '0.35rem' }}>
                Merchant: &ldquo;{merchant.trim()}&rdquo;
                <button
                  type="button"
                  onClick={() => updateField({ merchant: '' })}
                  aria-label="Remove merchant filter"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'inherit',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    padding: 0,
                  }}
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {category && category !== 'All' && (
              <span className="badge badge-lavender" style={{ gap: '0.35rem' }}>
                Category: {category}
                <button
                  type="button"
                  onClick={() => updateField({ category: 'All' })}
                  aria-label="Remove category filter"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'inherit',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    padding: 0,
                  }}
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {source && source !== 'All' && (
              <span className="badge badge-slate" style={{ gap: '0.35rem' }}>
                Source: {SOURCE_LABELS[source] || source}
                <button
                  type="button"
                  onClick={() => updateField({ source: 'All' })}
                  aria-label="Remove source filter"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'inherit',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    padding: 0,
                  }}
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {cycle && cycle !== 'All' && (
              <span className="badge badge-amber" style={{ gap: '0.35rem' }}>
                Cycle: {selectedCycleLabel}
                <button
                  type="button"
                  onClick={() => updateField({ cycle: 'All' })}
                  aria-label="Remove billing cycle filter"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'inherit',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    padding: 0,
                  }}
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {month && month !== 'All' && (
              <span className="badge badge-amber" style={{ gap: '0.35rem' }}>
                Month: {selectedMonthLabel}
                <button
                  type="button"
                  onClick={() => updateField({ month: 'All' })}
                  aria-label="Remove month filter"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'inherit',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    padding: 0,
                  }}
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {dateMode === 'single' && date && (
              <span className="badge badge-amber" style={{ gap: '0.35rem' }}>
                Date: {formatShortChipDate(date)}
                <button
                  type="button"
                  onClick={() => updateField({ date: '' })}
                  aria-label="Remove single date filter"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'inherit',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    padding: 0,
                  }}
                >
                  <X size={12} />
                </button>
              </span>
            )}

            {dateMode === 'range' && (startDate || endDate) && (
              <span className="badge badge-amber" style={{ gap: '0.35rem' }}>
                {startDate && endDate
                  ? `Range: ${formatShortChipDate(startDate)} – ${formatShortChipDate(endDate)}`
                  : startDate
                  ? `From: ${formatShortChipDate(startDate)}`
                  : `Until: ${formatShortChipDate(endDate)}`}
                <button
                  type="button"
                  onClick={() => updateField({ startDate: '', endDate: '' })}
                  aria-label="Remove date range filter"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'inherit',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    padding: 0,
                  }}
                >
                  <X size={12} />
                </button>
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {!isInvalidDateRange && (
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                <strong style={{ color: 'var(--text-main)' }}>{totalCount}</strong>{' '}
                {totalCount === 1 ? 'match' : 'matches'} • Total:{' '}
                <strong style={{ color: 'var(--text-main)' }}>
                  {currencySymbol}
                  {formatIndianNumber(filteredTotalAmount)}
                </strong>
              </span>
            )}
            <button
              type="button"
              id="btn-clear-filters"
              onClick={onReset}
              className="btn btn-secondary btn-sm"
              style={{ gap: '0.35rem' }}
            >
              <RotateCcw size={13} />
              <span>Clear Filters</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
