import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Palette,
  RefreshCw,
  Shield,
  Smartphone,
  Star,
  Tag,
} from 'lucide-react';
import {
  availabilityApi,
  brandsApi,
  caseTypesApi,
  designsApi,
  modelsApi,
  selectionsApi,
} from '../../api/adminApi.js';
import { formatMoney, getErrorMessage } from '../../utils/format.js';
import { useToast } from '../../context/ToastContext.jsx';

export default function AdminDashboardPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({
    brands: 0,
    models: 0,
    caseTypes: 0,
    designs: 0,
    lowStockCount: 0,
    activeQueueCount: 0,
    todayOrderCount: 0,
    todayRevenue: 0,
  });

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const [brandsRes, modelsRes, casesRes, designsRes, lowStockRes, statsRes] =
        await Promise.all([
          brandsApi.list({ all: true }),
          modelsApi.list({ all: true }),
          caseTypesApi.list({ all: true }),
          designsApi.list({ all: true }),
          availabilityApi.lowStock(),
          selectionsApi.stats(),
        ]);

      setSummary({
        brands: brandsRes.data?.length || 0,
        models: modelsRes.data?.length || 0,
        caseTypes: casesRes.data?.length || 0,
        designs: designsRes.data?.length || 0,
        lowStockCount: lowStockRes.data?.length || 0,
        activeQueueCount: statsRes.data?.activeQueueCount || 0,
        todayOrderCount: statsRes.data?.todayOrderCount || 0,
        todayRevenue: statsRes.data?.todayRevenue || 0,
      });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load dashboard overview'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const cards = [
    {
      label: 'Active Brands',
      value: summary.brands,
      to: '/admin/brands',
      icon: Tag,
      color: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Phone Models',
      value: summary.models,
      to: '/admin/models',
      icon: Smartphone,
      color: 'bg-sky-50 text-sky-600',
    },
    {
      label: 'Case Types',
      value: summary.caseTypes,
      to: '/admin/case-types',
      icon: Shield,
      color: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Catalog Designs',
      value: summary.designs,
      to: '/admin/designs',
      icon: Palette,
      color: 'bg-purple-50 text-purple-600',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Shop Counter Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage phone catalog, blank stock availability, designs, and Samsung Tab kiosk display.
          </p>
        </div>
        <button
          type="button"
          onClick={loadSummary}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Today & Stock Alert Banner */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Active Print Queue
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {summary.activeQueueCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.todayOrderCount} orders submitted today
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Today&apos;s Revenue
          </p>
          <p className="mt-2 text-3xl font-bold text-emerald-600">
            {formatMoney(summary.todayRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Excludes draft and cancelled selections
          </p>
        </div>

        <Link
          to="/admin/availability"
          className={`flex items-center justify-between rounded-2xl border p-5 shadow-sm transition-colors ${
            summary.lowStockCount > 0
              ? 'border-amber-200 bg-amber-50/70 hover:bg-amber-50'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
              Low Stock Alerts
            </p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {summary.lowStockCount}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Blank case SKUs at or below threshold
            </p>
          </div>
          <AlertTriangle className="h-8 w-8 text-amber-500" />
        </Link>
      </div>

      {/* Quick Catalog Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.to}
              to={card.to}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:border-brand-300 hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.color}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600" />
              </div>
              <p className="mt-4 text-2xl font-bold text-slate-900">
                {card.value}
              </p>
              <p className="text-sm font-medium text-slate-600">{card.label}</p>
            </Link>
          );
        })}
      </div>

      {/* Quick Links */}
      <div className="grid gap-4 md:grid-cols-2">
        <Link
          to="/admin/availability"
          className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-brand-300"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Boxes className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Manage Blank Case Availability
              </h2>
              <p className="text-sm text-slate-500">
                Adjust blank quantities, price overrides, and stock status live
              </p>
            </div>
          </div>
          <ArrowRight className="h-5 w-5 text-slate-400" />
        </Link>

        <Link
          to="/admin/featured"
          className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-brand-300"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Star className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Curate Featured &amp; Kiosk Order
              </h2>
              <p className="text-sm text-slate-500">
                Pin featured designs, popular phones, and Samsung Tab ordering
              </p>
            </div>
          </div>
          <ArrowRight className="h-5 w-5 text-slate-400" />
        </Link>
      </div>
    </div>
  );
}
