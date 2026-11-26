import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Edit2,
  Minus,
  PackagePlus,
  Plus,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import {
  availabilityApi,
  brandsApi,
  caseTypesApi,
  modelsApi,
} from '../../api/adminApi.js';
import DataTable from '../../components/admin/DataTable.jsx';
import FormModal from '../../components/admin/FormModal.jsx';
import ToggleSwitch from '../../components/admin/ToggleSwitch.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatMoney, getErrorMessage } from '../../utils/format.js';

const INITIAL_FORM = {
  phoneModelId: '',
  caseTypeId: '',
  blankColor: 'Black',
  sku: '',
  stockQty: 20,
  lowStockAlert: 5,
  priceOverride: '',
  isAvailable: true,
};

export default function AvailabilityManagePage() {
  const toast = useToast();

  const [stocks, setStocks] = useState([]);
  const [brands, setBrands] = useState([]);
  const [models, setModels] = useState([]);
  const [caseTypes, setCaseTypes] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [modelFilter, setModelFilter] = useState('');
  const [caseTypeFilter, setCaseTypeFilter] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkDelta, setBulkDelta] = useState(15);
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [bulkError, setBulkError] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [availRes, brandsRes, modelsRes, casesRes] = await Promise.all([
        availabilityApi.list({ includeInactive: true, all: true }),
        brandsApi.list({ includeInactive: true, all: true }),
        modelsApi.list({ includeInactive: true, all: true }),
        caseTypesApi.list({ includeInactive: true, all: true }),
      ]);

      setStocks(availRes.data || []);
      setBrands(brandsRes.data || []);
      setModels(modelsRes.data || []);
      setCaseTypes(casesRes.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load stock availability'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    const handleLiveStock = () => {
      fetchAll();
    };
    window.addEventListener('shop:stock_updated', handleLiveStock);
    return () => window.removeEventListener('shop:stock_updated', handleLiveStock);
  }, [fetchAll]);

  const stats = useMemo(() => {
    let inStock = 0;
    let lowStock = 0;
    let outOfStock = 0;

    for (const row of stocks) {
      if (row.stockQty <= 0) outOfStock += 1;
      else inStock += 1;
      if (row.isLowStock) lowStock += 1;
    }

    return {
      total: stocks.length,
      inStock,
      lowStock,
      outOfStock,
    };
  }, [stocks]);

  const filteredModelsForSelect = useMemo(() => {
    if (!brandFilter) return models;
    return models.filter((m) => String(m.brandId) === brandFilter);
  }, [models, brandFilter]);

  const filteredStocks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stocks.filter((row) => {
      if (brandFilter && String(row.phoneModel?.brand?.id) !== brandFilter) {
        return false;
      }
      if (modelFilter && String(row.phoneModelId) !== modelFilter) {
        return false;
      }
      if (caseTypeFilter && String(row.caseTypeId) !== caseTypeFilter) {
        return false;
      }
      if (stockFilter === 'low' && !row.isLowStock) return false;
      if (stockFilter === 'out' && row.stockQty > 0) return false;
      if (stockFilter === 'unavailable' && row.isAvailable) return false;

      if (!q) return true;
      return (
        row.sku.toLowerCase().includes(q) ||
        row.blankColor.toLowerCase().includes(q) ||
        (row.phoneModel?.name || '').toLowerCase().includes(q) ||
        (row.phoneModel?.brand?.name || '').toLowerCase().includes(q) ||
        (row.caseType?.name || '').toLowerCase().includes(q)
      );
    });
  }, [stocks, brandFilter, modelFilter, caseTypeFilter, stockFilter, search]);

  const lowStockRows = useMemo(
    () => stocks.filter((row) => row.isLowStock),
    [stocks]
  );

  const openCreateModal = () => {
    setEditingRow(null);
    setForm({
      ...INITIAL_FORM,
      phoneModelId: models[0]?.id ? String(models[0].id) : '',
      caseTypeId: caseTypes[0]?.id ? String(caseTypes[0].id) : '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (row) => {
    setEditingRow(row);
    setForm({
      phoneModelId: String(row.phoneModelId),
      caseTypeId: String(row.caseTypeId),
      blankColor: row.blankColor || 'Black',
      sku: row.sku || '',
      stockQty: row.stockQty ?? 0,
      lowStockAlert: row.lowStockAlert ?? 5,
      priceOverride:
        row.priceOverride !== null && row.priceOverride !== undefined
          ? String(row.priceOverride)
          : '',
      isAvailable: Boolean(row.isAvailable),
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async () => {
    setFormError('');
    setSubmitting(true);
    try {
      const payload = {
        phoneModelId: Number.parseInt(form.phoneModelId, 10),
        caseTypeId: Number.parseInt(form.caseTypeId, 10),
        blankColor: form.blankColor.trim() || 'Black',
        sku: form.sku.trim() || undefined,
        stockQty: Number.parseInt(form.stockQty, 10) || 0,
        lowStockAlert: Number.parseInt(form.lowStockAlert, 10) || 0,
        priceOverride:
          form.priceOverride !== '' ? Number(form.priceOverride) : null,
        isAvailable: Boolean(form.isAvailable),
      };

      const res = await availabilityApi.upsert(payload);
      setStocks((prev) => {
        const idx = prev.findIndex((item) => item.id === res.data.id);
        if (idx >= 0) {
          return prev.map((item) => (item.id === res.data.id ? res.data : item));
        }
        return [res.data, ...prev];
      });
      toast.success(`Saved stock for ${res.data.sku}`);
      setModalOpen(false);
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to save stock availability'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjust = async (row, patch) => {
    setBusyId(row.id);
    try {
      const res = await availabilityApi.adjust(row.id, patch);
      setStocks((prev) =>
        prev.map((item) => (item.id === row.id ? res.data : item))
      );
      if (patch.delta !== undefined) {
        toast.success(`${row.sku}: stock is now ${res.data.stockQty}`);
      } else if (patch.isAvailable !== undefined) {
        toast.success(
          `${row.sku} marked ${res.data.isAvailable ? 'available' : 'unavailable'}`
        );
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to adjust stock'));
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkRestock = async () => {
    const delta = Number.parseInt(bulkDelta, 10);
    if (!Number.isInteger(delta) || delta <= 0) {
      setBulkError('Restock quantity must be a positive integer');
      return;
    }
    if (lowStockRows.length === 0) {
      setBulkOpen(false);
      return;
    }

    setBulkSubmitting(true);
    setBulkError('');
    try {
      const updates = lowStockRows.map((row) => ({
        id: row.id,
        delta,
        isAvailable: true,
      }));
      await availabilityApi.bulkUpdate(updates);
      toast.success(
        `Restocked ${lowStockRows.length} low-stock SKU(s) by +${delta}`
      );
      setBulkOpen(false);
      await fetchAll();
    } catch (err) {
      setBulkError(getErrorMessage(err, 'Bulk restock failed'));
    } finally {
      setBulkSubmitting(false);
    }
  };

  const columns = [
    {
      key: 'phoneModel',
      label: 'Phone & Case',
      sortable: true,
      sortValue: (r) => `${r.phoneModel?.brand?.name || ''} ${r.phoneModel?.name || ''}`,
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">
            {row.phoneModel?.brand?.name} {row.phoneModel?.name}
          </p>
          <p className="text-xs text-slate-500">
            {row.caseType?.name} •{' '}
            <span className="font-medium text-slate-700">{row.blankColor}</span>
          </p>
        </div>
      ),
    },
    {
      key: 'sku',
      label: 'SKU',
      sortable: true,
      render: (row) => (
        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
          {row.sku}
        </span>
      ),
    },
    {
      key: 'effectivePrice',
      label: 'Unit Price',
      sortable: true,
      render: (row) => (
        <div className="text-sm">
          <span className="font-semibold text-slate-900">
            {formatMoney(row.effectivePrice)}
          </span>
          {row.priceOverride !== null && (
            <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
              Override
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'stockQty',
      label: 'Stock Qty',
      sortable: true,
      render: (row) => {
        const isZero = row.stockQty <= 0;
        const isLow = row.isLowStock;

        return (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busyId === row.id || isZero}
              onClick={() => handleAdjust(row, { delta: -1 })}
              className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
              title="Decrease by 1"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>

            <span
              className={`inline-flex min-w-[3.2rem] items-center justify-center rounded-lg px-2 py-1 text-xs font-bold ${
                isZero
                  ? 'bg-rose-100 text-rose-800'
                  : isLow
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {row.stockQty}
            </span>

            <button
              type="button"
              disabled={busyId === row.id}
              onClick={() => handleAdjust(row, { delta: 1 })}
              className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
              title="Increase by 1"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              disabled={busyId === row.id}
              onClick={() => handleAdjust(row, { delta: 5 })}
              className="rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
              title="Restock +5"
            >
              +5
            </button>
          </div>
        );
      },
    },
    {
      key: 'isAvailable',
      label: 'Available',
      align: 'center',
      sortable: true,
      render: (row) => (
        <ToggleSwitch
          size="sm"
          checked={row.isAvailable}
          loading={busyId === row.id}
          onChange={(val) => handleAdjust(row, { isAvailable: val })}
        />
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <button
          type="button"
          onClick={() => openEditModal(row)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Edit2 className="h-3.5 w-3.5" />
          Edit
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Availability &amp; Blank Stock
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track blank case inventory per phone model and sync availability live to the Samsung Tab.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {lowStockRows.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setBulkError('');
                setBulkOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800 hover:bg-amber-100"
            >
              <PackagePlus className="h-4 w-4" />
              Restock Low ({lowStockRows.length})
            </button>
          )}
          <button
            type="button"
            onClick={fetchAll}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            Add Stock Variant
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setStockFilter('all')}
          className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-colors ${
            stockFilter === 'all'
              ? 'border-brand-300 bg-brand-50/40'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">
              Total SKUs
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {stats.total}
            </p>
          </div>
          <Boxes className="h-6 w-6 text-slate-400" />
        </button>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4">
          <div>
            <p className="text-xs font-semibold uppercase text-emerald-600">
              In Stock
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {stats.inStock}
            </p>
          </div>
          <CheckCircle2 className="h-6 w-6 text-emerald-500" />
        </div>

        <button
          type="button"
          onClick={() => setStockFilter(stockFilter === 'low' ? 'all' : 'low')}
          className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-colors ${
            stockFilter === 'low'
              ? 'border-amber-300 bg-amber-50'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase text-amber-700">
              Low Stock
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {stats.lowStock}
            </p>
          </div>
          <AlertTriangle className="h-6 w-6 text-amber-500" />
        </button>

        <button
          type="button"
          onClick={() => setStockFilter(stockFilter === 'out' ? 'all' : 'out')}
          className={`flex items-center justify-between rounded-2xl border p-4 text-left transition-colors ${
            stockFilter === 'out'
              ? 'border-rose-300 bg-rose-50'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase text-rose-600">
              Out of Stock
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {stats.outOfStock}
            </p>
          </div>
          <XCircle className="h-6 w-6 text-rose-500" />
        </button>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKU, model, case, color..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none"
          />
        </div>

        <select
          value={brandFilter}
          onChange={(e) => {
            setBrandFilter(e.target.value);
            setModelFilter('');
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>

        <select
          value={modelFilter}
          onChange={(e) => setModelFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Phone Models</option>
          {filteredModelsForSelect.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>

        <select
          value={caseTypeFilter}
          onChange={(e) => setCaseTypeFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Case Types</option>
          {caseTypes.map((ct) => (
            <option key={ct.id} value={ct.id}>
              {ct.name}
            </option>
          ))}
        </select>
      </div>

      <DataTable
        columns={columns}
        data={filteredStocks}
        loading={loading}
        initialPageSize={25}
        emptyTitle="No matching stock variants"
        emptyDescription="Add a stock variant or clear your active inventory filters."
      />

      {/* Upsert Modal */}
      <FormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
        title={
          editingRow
            ? `Edit Stock: ${editingRow.sku}`
            : 'Add Blank Case Stock Variant'
        }
        submitLabel="Save Availability"
        isSubmitting={submitting}
        error={formError}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Phone Model *
            </label>
            <select
              required
              disabled={Boolean(editingRow)}
              value={form.phoneModelId}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, phoneModelId: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              <option value="">Select Model</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.brand?.name} — {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Case Type *
            </label>
            <select
              required
              disabled={Boolean(editingRow)}
              value={form.caseTypeId}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, caseTypeId: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              <option value="">Select Case Type</option>
              {caseTypes.map((ct) => (
                <option key={ct.id} value={ct.id}>
                  {ct.name} ({formatMoney(ct.basePrice)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Blank Color *
            </label>
            <input
              type="text"
              required
              disabled={Boolean(editingRow)}
              value={form.blankColor}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, blankColor: e.target.value }))
              }
              placeholder="Black / Clear / White"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              SKU (auto-generated if blank)
            </label>
            <input
              type="text"
              value={form.sku}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, sku: e.target.value }))
              }
              placeholder="IPHONE-16-SLIM-MATTE-BLACK"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Stock Quantity *
            </label>
            <input
              type="number"
              required
              min="0"
              value={form.stockQty}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, stockQty: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Low Stock Alert Threshold
            </label>
            <input
              type="number"
              min="0"
              value={form.lowStockAlert}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, lowStockAlert: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Price Override (leave empty to use case base price)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.priceOverride}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, priceOverride: e.target.value }))
              }
              placeholder="Optional custom price"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </div>

          <div className="flex items-center">
            <ToggleSwitch
              label="Available on Kiosk"
              checked={form.isAvailable}
              onChange={(val) =>
                setForm((prev) => ({ ...prev, isAvailable: val }))
              }
            />
          </div>
        </div>
      </FormModal>

      {/* Bulk Restock Modal */}
      <FormModal
        isOpen={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onSubmit={handleBulkRestock}
        title="Bulk Restock Low Inventory"
        subtitle={`Add blank stock to all ${lowStockRows.length} low-stock SKU(s) at once.`}
        submitLabel={`Restock ${lowStockRows.length} SKUs`}
        isSubmitting={bulkSubmitting}
        error={bulkError}
        size="sm"
      >
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Quantity to Add per Low-Stock SKU
          </label>
          <input
            type="number"
            min="1"
            required
            value={bulkDelta}
            onChange={(e) => setBulkDelta(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
          />
        </div>
      </FormModal>
    </div>
  );
}
