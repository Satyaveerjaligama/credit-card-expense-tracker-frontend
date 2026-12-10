'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import NextLink from 'next/link';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { getBillingCycleFilterOptions, getMonthFilterOptions } from '../lib/billingCycles';
import AddTransactionModal from '../components/AddTransactionModal';
import EditTransactionModal from '../components/EditTransactionModal';
import TrackingGuideModal from '../components/TrackingGuideModal';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal';
import TransactionFilters from '../components/TransactionFilters';
import { formatIndianNumber } from '../lib/formatters';
import {
  CreditCard,
  Target,
  TrendingDown,
  AlertTriangle,
  AlertCircle,
  Plus,
  MessageSquare,
  Mail,
  HelpCircle,
  Trash2,
  Pencil,
  Lock,
  ArrowRight,
  RefreshCw,
  Utensils,
  ShoppingBag,
  ShoppingCart,
  Zap,
  Plane,
  Film,
  HeartPulse,
  GraduationCap,
  Tv,
  Fuel,
  MoreHorizontal,
  Eye,
  EyeOff,
  CheckCircle2,
  X,
  Loader2,
  SlidersHorizontal,
  ChevronDown,
} from 'lucide-react';

const CATEGORY_ICONS = {
  Dining: Utensils,
  Shopping: ShoppingBag,
  Groceries: ShoppingCart,
  Utilities: Zap,
  Travel: Plane,
  Entertainment: Film,
  Healthcare: HeartPulse,
  Education: GraduationCap,
  Subscriptions: Tv,
  Fuel: Fuel,
  Other: MoreHorizontal,
};

const INITIAL_FILTERS = {
  merchant: '',
  category: 'All',
  source: 'All',
  cycle: 'All',
  month: 'All',
  dateMode: 'single',
  date: '',
  startDate: '',
  endDate: '',
};

export default function DashboardPage() {
  const { user, isAuthenticated, loading: authLoading } = useAuth();

  const [overview, setOverview] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCardLimit, setShowCardLimit] = useState(false);

  // Filters
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [debouncedMerchant, setDebouncedMerchant] = useState('');
  const [filteredTotalAmount, setFilteredTotalAmount] = useState(0);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalCount: 0 });
  const [paginationAction, setPaginationAction] = useState(null); // 'prev' | 'next' | null

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [transactionToEdit, setTransactionToEdit] = useState(null);
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);
  const [bannerAlert, setBannerAlert] = useState(null);
  const [transactionToDelete, setTransactionToDelete] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [selectedTransactions, setSelectedTransactions] = useState({});
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [bulkDeleteNotice, setBulkDeleteNotice] = useState(null);
  const [emailSyncing, setEmailSyncing] = useState(false);
  const [emailSyncNotice, setEmailSyncNotice] = useState(null);
  const selectAllCheckboxRef = useRef(null);

  useEffect(() => {
    const trimmed = filters.merchant.trim();
    const timer = setTimeout(() => {
      setDebouncedMerchant(trimmed);
    }, trimmed ? 900 : 0);
    return () => clearTimeout(timer);
  }, [filters.merchant]);

  const handleFilterChange = (nextFilters) => {
    setFilters(nextFilters);
    setSelectedTransactions({});
    setPage(1);
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setDebouncedMerchant('');
    setSelectedTransactions({});
    setPage(1);
  };

  const hasInvalidDateRange =
    filters.dateMode === 'range' &&
    Boolean(filters.startDate && filters.endDate && filters.startDate > filters.endDate);

  const hasActiveFilters = Boolean(
    filters.merchant.trim() ||
      filters.category !== 'All' ||
      filters.source !== 'All' ||
      (filters.cycle && filters.cycle !== 'All') ||
      (filters.month && filters.month !== 'All') ||
      filters.date ||
      filters.startDate ||
      filters.endDate
  );

  const activeFilterCount =
    (filters.merchant.trim() ? 1 : 0) +
    (filters.category !== 'All' ? 1 : 0) +
    (filters.source !== 'All' ? 1 : 0) +
    (filters.cycle && filters.cycle !== 'All' ? 1 : 0) +
    (filters.month && filters.month !== 'All' ? 1 : 0) +
    (filters.date || filters.startDate || filters.endDate ? 1 : 0);

  const billingCycleDay = overview?.billingCycleDay || user?.billingCycleDay || 1;
  const cycleOptions = useMemo(
    () => getBillingCycleFilterOptions(billingCycleDay, overview?.earliestTransactionDate || null),
    [billingCycleDay, overview?.earliestTransactionDate]
  );
  const monthOptions = useMemo(
    () => getMonthFilterOptions(overview?.earliestTransactionDate || null),
    [overview?.earliestTransactionDate]
  );

  const fetchDashboardData = useCallback(async () => {
    try {
      setRefreshing(true);

      const overviewPromise = api.getLimitsOverview();
      const txnsPromise = hasInvalidDateRange
        ? Promise.resolve(null)
        : api.getTransactions({
            category: filters.category,
            source: filters.source,
            merchant: debouncedMerchant,
            cycle: filters.cycle,
            month: filters.month,
            date: filters.dateMode === 'single' ? filters.date : '',
            startDate: filters.dateMode === 'range' ? filters.startDate : '',
            endDate: filters.dateMode === 'range' ? filters.endDate : '',
            page,
            limit: 15,
          });

      const [overviewRes, txnsRes] = await Promise.all([overviewPromise, txnsPromise]);

      if (overviewRes.success) {
        setOverview(overviewRes.data);
      }

      if (txnsRes?.success) {
        setTransactions(txnsRes.data);
        setPagination(txnsRes.pagination);
        setFilteredTotalAmount(txnsRes.filteredTotalAmount || 0);
        setSelectedTransactions((prev) => {
          if (Object.keys(prev).length === 0) return prev;
          let changed = false;
          const next = { ...prev };
          for (const txn of txnsRes.data) {
            if (next[txn._id]) {
              next[txn._id] = txn;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setPaginationAction(null);
    }
  }, [
    filters.category,
    filters.source,
    filters.cycle,
    filters.month,
    filters.dateMode,
    filters.date,
    filters.startDate,
    filters.endDate,
    debouncedMerchant,
    hasInvalidDateRange,
    page,
  ]);

  const handlePageChange = (nextPage, direction) => {
    if (refreshing || nextPage < 1 || nextPage > pagination.totalPages) return;
    setPaginationAction(direction);
    setPage(nextPage);
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchDashboardData();
    }
  }, [isAuthenticated, fetchDashboardData]);

  const selectedList = useMemo(
    () => Object.values(selectedTransactions),
    [selectedTransactions]
  );
  const selectedCount = selectedList.length;
  const selectedTotalAmount = useMemo(
    () => selectedList.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [selectedList]
  );
  const selectedOnPageCount = useMemo(
    () => transactions.filter((txn) => Boolean(selectedTransactions[txn._id])).length,
    [transactions, selectedTransactions]
  );
  const allOnPageSelected =
    transactions.length > 0 && selectedOnPageCount === transactions.length;
  const someOnPageSelected = selectedOnPageCount > 0 && !allOnPageSelected;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = someOnPageSelected;
    }
  }, [someOnPageSelected]);

  const handleToggleSelectRow = (txn) => {
    setBulkDeleteNotice(null);
    setSelectedTransactions((prev) => {
      const next = { ...prev };
      if (next[txn._id]) {
        delete next[txn._id];
      } else {
        next[txn._id] = txn;
      }
      return next;
    });
  };

  const handleToggleSelectAllOnPage = () => {
    setBulkDeleteNotice(null);
    setSelectedTransactions((prev) => {
      const next = { ...prev };
      if (allOnPageSelected) {
        transactions.forEach((txn) => {
          delete next[txn._id];
        });
      } else {
        transactions.forEach((txn) => {
          next[txn._id] = txn;
        });
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedTransactions({});
  };

  const handleConfirmDelete = async () => {
    if (!transactionToDelete) return;
    try {
      setDeleteLoading(true);
      const deletedId = transactionToDelete._id;
      await api.deleteTransaction(deletedId);
      setTransactionToDelete(null);
      setSelectedTransactions((prev) => {
        if (!prev[deletedId]) return prev;
        const next = { ...prev };
        delete next[deletedId];
        return next;
      });
      if (transactions.length === 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      } else {
        fetchDashboardData();
      }
    } catch (err) {
      alert(err.message || 'Failed to delete transaction');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleConfirmBulkDelete = async () => {
    const ids = selectedList.map((txn) => txn._id);
    if (ids.length === 0) return;

    try {
      setDeleteLoading(true);
      setBulkDeleteNotice(null);
      const res = await api.bulkDeleteTransactions(ids);
      setIsBulkDeleteModalOpen(false);
      setSelectedTransactions({});

      const remainingOnPage = transactions.filter((txn) => !ids.includes(txn._id)).length;
      if (remainingOnPage === 0 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      } else {
        await fetchDashboardData();
      }

      setBulkDeleteNotice({
        type: 'success',
        message: res.message || `Deleted ${ids.length} transactions.`,
      });
    } catch (err) {
      setIsBulkDeleteModalOpen(false);
      setBulkDeleteNotice({
        type: 'error',
        message: err.message || 'Failed to delete selected transactions.',
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleTransactionAdded = (warningAlert) => {
    fetchDashboardData();
    if (warningAlert) {
      setBannerAlert(warningAlert);
    }
  };

  const handleTransactionUpdated = () => {
    fetchDashboardData();
  };

  const handleSyncEmailsNow = async () => {
    try {
      setEmailSyncing(true);
      setEmailSyncNotice(null);
      const res = await api.triggerEmailSync();
      if (res.success) {
        await fetchDashboardData();
        setEmailSyncNotice({
          type: 'success',
          message: res.message,
        });
      }
    } catch (err) {
      setEmailSyncNotice({
        type: 'error',
        message: err.message || 'Failed to sync emails.',
        needsSetup:
          err?.data?.code === 'SYNC_TOKEN_MISSING' ||
          err?.data?.code === 'APPS_SCRIPT_URL_MISSING',
      });
    } finally {
      setEmailSyncing(false);
    }
  };

  if (authLoading) {
    return (
      <div className="container" style={{ paddingTop: '5rem', textAlign: 'center' }}>
        <p style={{ color: 'var(--text-muted)' }}>Loading your dashboard...</p>
      </div>
    );
  }

  const currency = overview?.currencySymbol || user?.currencySymbol || '₹';
  const cardLimit = overview?.cardLimit || 100000;
  const personalLimit = overview?.personalLimit || 10000;
  const totalSpent = overview?.totalSpent || 0;
  const remainingPersonal = overview?.remainingPersonal !== undefined ? overview.remainingPersonal : personalLimit - totalSpent;
  const remainingCard = overview?.remainingCard !== undefined ? overview.remainingCard : cardLimit - totalSpent;
  const personalPercent = overview?.personalPercent || (personalLimit > 0 ? (totalSpent / personalLimit) * 100 : 0);
  const alertStatus = overview?.status || 'SAFE'; // SAFE, WARNING, EXCEEDED

  // Active warning banner (either from overview calculation or newly triggered)
  const showWarningBanner = alertStatus !== 'SAFE' || bannerAlert;

  return (
    <div className="container" style={{ paddingTop: '2rem' }}>
      {/* Top Welcome & Actions Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          marginBottom: '1.75rem',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.25rem' }}>
            Expense Overview
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Welcome back, <strong style={{ color: 'var(--text-main)' }}>{user?.name || 'User'}</strong>
            </span>
            <span style={{ color: 'var(--border-strong)' }}>•</span>
            <span className="badge badge-sage">
              Active Cycle: Day {overview?.billingCycleDay || 1} resets monthly
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button
            onClick={() => setIsGuideModalOpen(true)}
            id="btn-how-it-works"
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <HelpCircle size={15} color="var(--sage-600)" />
            <span>Tracking Options</span>
          </button>

          <button
            onClick={handleSyncEmailsNow}
            disabled={emailSyncing}
            id="btn-sync-emails-now"
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
            title="Sync unsynced card alert emails from Gmail for the current billing cycle"
          >
            <Mail size={15} color="var(--sage-600)" className={emailSyncing ? 'pulse-warning' : ''} />
            <span>{emailSyncing ? 'Syncing...' : 'Sync Emails'}</span>
          </button>

          <button
            onClick={() => setIsAddModalOpen(true)}
            id="btn-add-expense-primary"
            className="btn btn-primary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <Plus size={16} />
            <span>Record Expense</span>
          </button>

          <button
            onClick={fetchDashboardData}
            id="btn-refresh-dashboard"
            className="btn btn-secondary btn-sm"
            style={{ padding: '0.5rem', color: 'var(--text-muted)' }}
            title="Refresh Data"
          >
            <RefreshCw size={15} className={refreshing ? 'pulse-warning' : ''} />
          </button>
        </div>
      </div>

      {/* Email Sync Feedback Banner */}
      {emailSyncNotice && (
        <div
          id="email-sync-notice"
          style={{
            marginBottom: '1.25rem',
            padding: '0.85rem 1.15rem',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: emailSyncNotice.type === 'error' ? 'var(--rose-50)' : 'var(--sage-50)',
            border: `1px solid ${emailSyncNotice.type === 'error' ? 'var(--rose-200)' : 'var(--sage-200)'}`,
            color: emailSyncNotice.type === 'error' ? 'var(--rose-600)' : 'var(--sage-700)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            fontSize: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {emailSyncNotice.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
            <span>{emailSyncNotice.message}</span>
            {emailSyncNotice.needsSetup && (
              <NextLink
                href="/account"
                prefetch={false}
                style={{ fontWeight: 700, color: 'var(--rose-700)', textDecoration: 'underline' }}
              >
                Configure in Account Settings →
              </NextLink>
            )}
          </div>
          <button
            type="button"
            onClick={() => setEmailSyncNotice(null)}
            aria-label="Dismiss email sync notice"
            style={{
              background: 'none',
              border: 'none',
              color: 'inherit',
              cursor: 'pointer',
              padding: '0.2rem',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Critical Budget Warning Alert Banner */}
      {showWarningBanner && (
        <div
          id="budget-warning-banner"
          className="pulse-warning"
          style={{
            marginBottom: '1.75rem',
            padding: '1.15rem 1.35rem',
            borderRadius: 'var(--radius-md)',
            backgroundColor: alertStatus === 'EXCEEDED' ? 'var(--rose-50)' : 'var(--amber-50)',
            border: `1.5px solid ${alertStatus === 'EXCEEDED' ? 'var(--rose-200)' : 'var(--amber-200)'}`,
            boxShadow: 'var(--shadow-md)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                backgroundColor: alertStatus === 'EXCEEDED' ? 'var(--rose-100)' : 'var(--amber-100)',
                color: alertStatus === 'EXCEEDED' ? 'var(--rose-600)' : 'var(--amber-600)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {alertStatus === 'EXCEEDED' ? <AlertCircle size={20} /> : <AlertTriangle size={20} />}
            </div>
            <div>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: '0.975rem',
                  color: alertStatus === 'EXCEEDED' ? 'var(--rose-700)' : 'var(--amber-700)',
                  marginBottom: '0.2rem',
                }}
              >
                {alertStatus === 'EXCEEDED'
                  ? '🚨 Alert: Personal Spending Limit Exceeded!'
                  : '⚠️ Warning: Approaching Your Personal Spending Limit!'}
              </div>
              <p
                style={{
                  fontSize: '0.875rem',
                  color: alertStatus === 'EXCEEDED' ? 'var(--rose-600)' : 'var(--amber-700)',
                  lineHeight: 1.45,
                }}
              >
                {overview?.warningMessage ||
                  bannerAlert?.message ||
                  `You have utilized ${personalPercent.toFixed(1)}% of your monthly budget. Spent ${currency}${formatIndianNumber(totalSpent)} of ${currency}${formatIndianNumber(personalLimit)}. Only ${currency}${formatIndianNumber(remainingPersonal)} remaining!`}
              </p>
            </div>
          </div>

          <NextLink
            href="/limits"
            prefetch={false}
            id="link-adjust-limits"
            className="btn btn-secondary btn-sm"
            style={{
              flexShrink: 0,
              borderColor: alertStatus === 'EXCEEDED' ? 'var(--rose-300)' : 'var(--amber-300)',
              color: alertStatus === 'EXCEEDED' ? 'var(--rose-700)' : 'var(--amber-700)',
              backgroundColor: 'var(--bg-control)',
            }}
          >
            <span>Adjust Limit</span>
            <ArrowRight size={14} />
          </NextLink>
        </div>
      )}

      {/* 3 Main Overview Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '1.25rem',
          marginBottom: '2rem',
        }}
      >
        {/* Card 1: Credit Card Total Limit */}
        <div className="card" style={{ padding: '1.5rem', backgroundColor: 'var(--surface-card-slate)', borderColor: 'var(--border-card-slate)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--bg-icon-box)',
                  border: '1px solid var(--border-card-slate)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--slate-blue-500)',
                }}
              >
                <CreditCard size={18} />
              </div>
              <span style={{ fontSize: '0.825rem', fontWeight: 600, color: 'var(--slate-blue-700)' }}>
                Bank Credit Limit
              </span>
            </div>
            <span className="badge badge-slate">{user?.cardName || 'Primary Card'}</span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '0.35rem',
            }}
          >
            <div
              style={{
                fontSize: '1.75rem',
                fontWeight: 800,
                color: 'var(--text-main)',
                letterSpacing: showCardLimit ? 'normal' : '2px',
                fontFamily: showCardLimit ? 'inherit' : 'var(--font-mono)',
              }}
            >
              {showCardLimit ? `${currency}${formatIndianNumber(cardLimit)}` : '••••••••'}
            </div>
            <button
              type="button"
              id="btn-toggle-card-limit"
              className="btn-icon-surface"
              onClick={() => setShowCardLimit((prev) => !prev)}
              aria-label={showCardLimit ? 'Hide credit limit' : 'Show credit limit'}
              title={showCardLimit ? 'Hide credit limit' : 'Show credit limit'}
              style={{
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '32px',
                height: '32px',
                borderRadius: '8px',
              }}
            >
              {showCardLimit ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          <div style={{ fontSize: '0.825rem', color: 'var(--slate-blue-700)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Available Bank Credit:</span>
            <strong style={{ color: 'var(--text-main)', letterSpacing: showCardLimit ? 'normal' : '1px' }}>
              {showCardLimit ? `${currency}${formatIndianNumber(remainingCard)}` : '••••••••'}
            </strong>
          </div>

          <div style={{ marginTop: '0.85rem' }}>
            <div className="progress-container" style={{ backgroundColor: 'var(--progress-track-slate)', height: '6px' }}>
              <div
                className="progress-bar-fill"
                style={{
                  width: `${Math.min(100, (totalSpent / cardLimit) * 100)}%`,
                  backgroundColor: 'var(--slate-blue-500)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Card 2: Personal Spending Limit */}
        <div className="card" style={{ padding: '1.5rem', backgroundColor: 'var(--surface-card-sage)', borderColor: 'var(--border-card-sage)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--bg-icon-box)',
                  border: '1px solid var(--border-card-sage)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--sage-600)',
                }}
              >
                <Target size={18} />
              </div>
              <span style={{ fontSize: '0.825rem', fontWeight: 600, color: 'var(--sage-700)' }}>
                Personal Spending Limit
              </span>
            </div>
            <NextLink href="/limits" prefetch={false} style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--sage-700)', textDecoration: 'none' }}>
              Edit Limit →
            </NextLink>
          </div>

          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.35rem' }}>
            {currency}
            {formatIndianNumber(personalLimit)}
          </div>

          <div style={{ fontSize: '0.825rem', color: 'var(--sage-700)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Remaining Before Limit:</span>
            <strong
              style={{
                color: remainingPersonal <= 0 ? 'var(--rose-600)' : 'var(--sage-700)',
                fontSize: '0.925rem',
              }}
            >
              {currency}
              {formatIndianNumber(remainingPersonal)}
            </strong>
          </div>

          <div style={{ marginTop: '0.85rem' }}>
            <div className="progress-container" style={{ backgroundColor: 'var(--sage-200)', height: '6px' }}>
              <div
                className="progress-bar-fill"
                style={{
                  width: `${Math.min(100, personalPercent)}%`,
                  backgroundColor:
                    alertStatus === 'EXCEEDED'
                      ? 'var(--rose-500)'
                      : alertStatus === 'WARNING'
                      ? 'var(--amber-500)'
                      : 'var(--sage-500)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Card 3: Total Amount Spent */}
        <div className="card" style={{ padding: '1.5rem', backgroundColor: 'var(--bg-card)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--sage-100)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--sage-600)',
                }}
              >
                <TrendingDown size={18} />
              </div>
              <span style={{ fontSize: '0.825rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                Total Spent This Cycle
              </span>
            </div>

            <span
              className={`badge ${
                alertStatus === 'EXCEEDED'
                  ? 'badge-rose'
                  : alertStatus === 'WARNING'
                  ? 'badge-amber'
                  : 'badge-sage'
              }`}
            >
              {personalPercent.toFixed(0)}% of Personal Limit
            </span>
          </div>

          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '0.35rem' }}>
            {currency}
            {formatIndianNumber(totalSpent)}
          </div>

          <div style={{ fontSize: '0.825rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
            <span>Warning threshold:</span>
            <span>
              {overview?.alertThreshold || 80}% ({currency}
              {formatIndianNumber(((personalLimit * (overview?.alertThreshold || 80)) / 100))})
            </span>
          </div>

          <div style={{ marginTop: '0.85rem' }}>
            <div className="progress-container" style={{ height: '6px' }}>
              <div
                className={`progress-bar-fill ${
                  alertStatus === 'EXCEEDED'
                    ? 'fill-exceeded'
                    : alertStatus === 'WARNING'
                    ? 'fill-warning'
                    : 'fill-safe'
                }`}
                style={{ width: `${Math.min(100, personalPercent)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Transactions Section */}
      <div className="card" style={{ padding: '1.5rem', marginBottom: '2rem' }}>
        {/* Section Header */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            marginBottom: isFiltersOpen || hasActiveFilters ? '1rem' : '1.25rem',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-main)' }}>
              Recent Transactions
            </h2>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              All credit card debits tracked in your billing period
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {hasActiveFilters && !isFiltersOpen && (
              <button
                type="button"
                id="btn-clear-filters-collapsed"
                onClick={handleResetFilters}
                className="btn btn-secondary btn-sm"
                style={{ gap: '0.3rem', color: 'var(--text-muted)' }}
              >
                <X size={13} />
                <span>Clear</span>
              </button>
            )}
            <button
              type="button"
              id="btn-toggle-filters"
              onClick={() => setIsFiltersOpen((prev) => !prev)}
              aria-expanded={isFiltersOpen}
              aria-controls="transaction-filters-panel"
              className="btn btn-secondary btn-sm"
              style={{
                gap: '0.45rem',
                backgroundColor: isFiltersOpen || hasActiveFilters ? 'var(--sage-50)' : undefined,
                borderColor: isFiltersOpen || hasActiveFilters ? 'var(--sage-300)' : undefined,
                color: isFiltersOpen || hasActiveFilters ? 'var(--sage-700)' : undefined,
              }}
            >
              <SlidersHorizontal size={14} />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span
                  className="badge badge-sage"
                  style={{
                    fontSize: '0.7rem',
                    padding: '0.12rem 0.45rem',
                    minWidth: '18px',
                    justifyContent: 'center',
                  }}
                >
                  {activeFilterCount}
                </span>
              )}
              <ChevronDown
                size={14}
                style={{
                  transform: isFiltersOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              />
            </button>
          </div>
        </div>

        {/* Transaction Filters */}
        <TransactionFilters
          filters={filters}
          onFilterChange={handleFilterChange}
          onReset={handleResetFilters}
          isOpen={isFiltersOpen}
          totalCount={pagination.totalCount}
          filteredTotalAmount={filteredTotalAmount}
          currencySymbol={currency}
          cycleOptions={cycleOptions}
          monthOptions={monthOptions}
          billingCycleDay={billingCycleDay}
        />

        {/* Bulk Delete Feedback Notice */}
        {bulkDeleteNotice && (
          <div
            id="bulk-delete-notice"
            role="status"
            style={{
              marginBottom: '1rem',
              padding: '0.75rem 1rem',
              borderRadius: 'var(--radius-sm)',
              backgroundColor:
                bulkDeleteNotice.type === 'error' ? 'var(--rose-50)' : 'var(--sage-50)',
              border: `1px solid ${
                bulkDeleteNotice.type === 'error' ? 'var(--rose-200)' : 'var(--sage-200)'
              }`,
              color: bulkDeleteNotice.type === 'error' ? 'var(--rose-600)' : 'var(--sage-700)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              fontSize: '0.84rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {bulkDeleteNotice.type === 'error' ? (
                <AlertTriangle size={16} />
              ) : (
                <CheckCircle2 size={16} />
              )}
              <span>{bulkDeleteNotice.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setBulkDeleteNotice(null)}
              aria-label="Dismiss notice"
              style={{
                background: 'none',
                border: 'none',
                color: 'inherit',
                cursor: 'pointer',
                padding: '0.2rem',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Bulk Selection Action Bar */}
        {selectedCount > 0 && (
          <div className="bulk-selection-bar" id="bulk-selection-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <span className="badge badge-sage" style={{ fontSize: '0.78rem' }}>
                {selectedCount} selected
              </span>
              <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Total:{' '}
                <strong style={{ color: 'var(--text-main)' }}>
                  {currency}
                  {formatIndianNumber(selectedTotalAmount)}
                </strong>
              </span>
              {selectedCount > 100 && (
                <span style={{ fontSize: '0.78rem', color: 'var(--rose-600)', fontWeight: 600 }}>
                  Max 100 transactions can be deleted at once
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                id="btn-clear-selection"
                onClick={handleClearSelection}
                disabled={deleteLoading}
                className="btn btn-secondary btn-sm"
              >
                <X size={13} />
                <span>Clear Selection</span>
              </button>
              <button
                type="button"
                id="btn-bulk-delete-selected"
                onClick={() => {
                  setTransactionToDelete(null);
                  setIsBulkDeleteModalOpen(true);
                }}
                disabled={deleteLoading || selectedCount > 100}
                className="btn btn-danger btn-sm"
              >
                <Trash2 size={14} />
                <span>Delete Selected ({selectedCount})</span>
              </button>
            </div>
          </div>
        )}

        {/* Transactions Table */}
        <div style={{ position: 'relative' }}>
          {refreshing && !loading && (
            <div
              className="table-loading-overlay"
              id="transactions-table-loader"
              role="status"
              aria-live="polite"
              aria-label={paginationAction ? `Loading page ${page}` : 'Loading transactions'}
            >
              <div className="table-loading-pill">
                <Loader2 size={16} className="spin-loader" color="var(--sage-600)" />
                <span>{paginationAction ? `Loading page ${page}...` : 'Loading transactions...'}</span>
              </div>
            </div>
          )}
          <div className="table-wrapper" aria-busy={loading || refreshing}>
            <table className="custom-table" id="transactions-table">
              <thead>
                <tr>
                  <th className="table-checkbox-col">
                    <input
                      ref={selectAllCheckboxRef}
                      type="checkbox"
                      id="checkbox-select-all-txns"
                      className="table-checkbox"
                      checked={allOnPageSelected}
                      disabled={loading || transactions.length === 0}
                      onChange={handleToggleSelectAllOnPage}
                      aria-label="Select all transactions on this page"
                      title="Select all on this page"
                    />
                  </th>
                  <th>Date</th>
                  <th>Merchant</th>
                  <th>Category</th>
                  <th>Source</th>
                  <th>Notes</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                        <Loader2 size={16} className="spin-loader" color="var(--sage-600)" />
                        <span>Loading transactions...</span>
                      </div>
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-muted)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                      <CreditCard size={32} color="var(--sage-300)" />
                      <p style={{ fontWeight: 600 }}>
                        {hasActiveFilters ? 'No matching transactions' : 'No transactions found'}
                      </p>
                      <p style={{ fontSize: '0.8rem' }}>
                        {hasActiveFilters
                          ? 'Try adjusting or clearing your active filters.'
                          : 'Add your first credit card expense to start tracking!'}
                      </p>
                      {hasActiveFilters ? (
                        <button
                          type="button"
                          onClick={handleResetFilters}
                          className="btn btn-secondary btn-sm"
                          style={{ marginTop: '0.5rem' }}
                        >
                          Clear Filters
                        </button>
                      ) : (
                        <button
                          onClick={() => setIsAddModalOpen(true)}
                          className="btn btn-primary btn-sm"
                          style={{ marginTop: '0.5rem' }}
                        >
                          + Add Expense
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                transactions.map((txn) => {
                  const CategoryIcon = CATEGORY_ICONS[txn.category] || MoreHorizontal;
                  const dateStr = new Date(txn.date).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  });

                  const isSelected = Boolean(selectedTransactions[txn._id]);

                  return (
                    <tr
                      key={txn._id}
                      id={`txn-row-${txn._id}`}
                      className={isSelected ? 'table-row-selected' : undefined}
                    >
                      <td className="table-checkbox-col">
                        <input
                          type="checkbox"
                          id={`checkbox-select-txn-${txn._id}`}
                          className="table-checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectRow(txn)}
                          aria-label={`Select expense from ${txn.merchant}`}
                        />
                      </td>
                      <td style={{ color: 'var(--text-muted)', fontSize: '0.825rem' }}>{dateStr}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                          <div
                            style={{
                              width: '28px',
                              height: '28px',
                              borderRadius: '6px',
                              backgroundColor: 'var(--sage-100)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: 'var(--sage-600)',
                            }}
                          >
                            <CategoryIcon size={14} />
                          </div>
                          <span style={{ fontWeight: 600 }}>{txn.merchant}</span>
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-lavender">{txn.category}</span>
                      </td>
                      <td>
                        {txn.source === 'sms_sync' ? (
                          <span className="badge badge-amber" style={{ fontSize: '0.7rem' }}>
                            <MessageSquare size={10} /> Bank SMS
                          </span>
                        ) : txn.source === 'email_sync' ? (
                          <span className="badge badge-slate" style={{ fontSize: '0.7rem' }}>
                            <Mail size={10} /> Email Sync
                          </span>
                        ) : (
                          <span className="badge badge-sage" style={{ fontSize: '0.7rem' }}>
                            Manual
                          </span>
                        )}
                      </td>
                      <td style={{ maxWidth: '240px' }}>
                        {txn.notes ? (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              fontSize: '0.8rem',
                              color: 'var(--text-muted)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={txn.notes}
                          >
                            <Lock size={12} color="var(--sage-500)" />
                            <span>{txn.notes}</span>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-faint)', fontSize: '0.75rem' }}>—</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700, fontSize: '0.95rem' }}>
                        {currency}
                        {formatIndianNumber(txn.amount)}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.35rem',
                          }}
                        >
                          <button
                            onClick={() => setTransactionToEdit(txn)}
                            className="btn-table-edit"
                            title="Edit expense"
                            aria-label={`Edit expense from ${txn.merchant}`}
                            id={`btn-edit-txn-${txn._id}`}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            onClick={() => {
                              setIsBulkDeleteModalOpen(false);
                              setTransactionToDelete(txn);
                            }}
                            className="btn-table-delete"
                            title="Delete expense"
                            aria-label={`Delete expense from ${txn.merchant}`}
                            id={`btn-delete-txn-${txn._id}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: '1.25rem',
              fontSize: '0.825rem',
              color: 'var(--text-muted)',
            }}
          >
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.totalCount} expenses)
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                id="btn-pagination-prev"
                disabled={page <= 1 || refreshing}
                onClick={() => handlePageChange(page - 1, 'prev')}
                className="btn btn-secondary btn-sm"
              >
                {refreshing && paginationAction === 'prev' && (
                  <Loader2 size={14} className="spin-loader" />
                )}
                <span>Previous</span>
              </button>
              <button
                type="button"
                id="btn-pagination-next"
                disabled={page >= pagination.totalPages || refreshing}
                onClick={() => handlePageChange(page + 1, 'next')}
                className="btn btn-secondary btn-sm"
              >
                <span>Next</span>
                {refreshing && paginationAction === 'next' && (
                  <Loader2 size={14} className="spin-loader" />
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Transaction Modal */}
      <AddTransactionModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={handleTransactionAdded}
        currencySymbol={currency}
      />

      {/* Edit Transaction Modal */}
      <EditTransactionModal
        isOpen={Boolean(transactionToEdit)}
        onClose={() => setTransactionToEdit(null)}
        onSuccess={handleTransactionUpdated}
        transaction={transactionToEdit}
        currencySymbol={currency}
      />

      {/* Tracking Options Guide Modal */}
      <TrackingGuideModal isOpen={isGuideModalOpen} onClose={() => setIsGuideModalOpen(false)} />

      {/* Delete Confirmation Modal */}
      <DeleteConfirmationModal
        isOpen={Boolean(transactionToDelete) || isBulkDeleteModalOpen}
        onClose={() => {
          if (!deleteLoading) {
            setTransactionToDelete(null);
            setIsBulkDeleteModalOpen(false);
          }
        }}
        onConfirm={isBulkDeleteModalOpen ? handleConfirmBulkDelete : handleConfirmDelete}
        transaction={isBulkDeleteModalOpen ? null : transactionToDelete}
        transactions={isBulkDeleteModalOpen ? selectedList : []}
        loading={deleteLoading}
        currencySymbol={currency}
      />
    </div>
  );
}
