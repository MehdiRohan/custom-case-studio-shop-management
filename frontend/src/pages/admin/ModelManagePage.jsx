import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Edit2,
  Plus,
  Search,
  Smartphone,
  Star,
  Trash2,
} from 'lucide-react';
import { brandsApi, mediaApi, modelsApi } from '../../api/adminApi.js';
import DataTable from '../../components/admin/DataTable.jsx';
import FormModal from '../../components/admin/FormModal.jsx';
import ImageUploader from '../../components/admin/ImageUploader.jsx';
import ToggleSwitch from '../../components/admin/ToggleSwitch.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getErrorMessage, slugifyText } from '../../utils/format.js';

const CAMERA_LAYOUTS = [
  'standard',
  'triple-square-top-left',
  'dual-vertical-top-left',
  'dual-diagonal-top-left',
  'vertical-quad-top-left',
  'vertical-triple-top-left',
  'circular-center-top',
  'circular-offset-left',
  'squircle-center-top',
  'horizontal-pill-top',
];

const INITIAL_FORM = {
  brandId: '',
  name: '',
  slug: '',
  modelCode: '',
  cameraLayout: 'standard',
  widthMm: '',
  heightMm: '',
  cornerRadiusMm: '',
  mockupImageUrl: '',
  mockupFile: null,
  maskImageUrl: '',
  maskFile: null,
  isPopular: false,
  isActive: true,
  sortOrder: 0,
  initializeDefaultStock: true,
  initialStockQty: 15,
};

export default function ModelManagePage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [models, setModels] = useState([]);
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [popularOnly, setPopularOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [togglingId, setTogglingId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingModel, setEditingModel] = useState(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [modelsRes, brandsRes] = await Promise.all([
        modelsApi.list({ includeInactive: true, all: true }),
        brandsApi.list({ includeInactive: true, all: true }),
      ]);
      setModels(modelsRes.data || []);
      setBrands(brandsRes.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load phone models'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return models.filter((model) => {
      if (brandFilter && String(model.brandId) !== brandFilter) return false;
      if (popularOnly && !model.isPopular) return false;
      if (statusFilter === 'active' && !model.isActive) return false;
      if (statusFilter === 'inactive' && model.isActive) return false;
      if (!q) return true;

      return (
        model.name.toLowerCase().includes(q) ||
        model.slug.toLowerCase().includes(q) ||
        (model.modelCode || '').toLowerCase().includes(q) ||
        (model.brand?.name || '').toLowerCase().includes(q)
      );
    });
  }, [models, brandFilter, popularOnly, statusFilter, search]);

  const openCreateModal = () => {
    setEditingModel(null);
    setSlugTouched(false);
    setForm({
      ...INITIAL_FORM,
      brandId: brands[0]?.id ? String(brands[0].id) : '',
      sortOrder: models.length + 1,
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (model) => {
    setEditingModel(model);
    setSlugTouched(true);
    setForm({
      brandId: String(model.brandId || ''),
      name: model.name || '',
      slug: model.slug || '',
      modelCode: model.modelCode || '',
      cameraLayout: model.cameraLayout || 'standard',
      widthMm: model.dimensionsMm?.widthMm ?? '',
      heightMm: model.dimensionsMm?.heightMm ?? '',
      cornerRadiusMm: model.dimensionsMm?.cornerRadiusMm ?? '',
      mockupImageUrl: model.mockupImageUrl || '',
      mockupFile: null,
      maskImageUrl: model.maskImageUrl || '',
      maskFile: null,
      isPopular: Boolean(model.isPopular),
      isActive: Boolean(model.isActive),
      sortOrder: model.sortOrder ?? 0,
      initializeDefaultStock: false,
      initialStockQty: 0,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async () => {
    setFormError('');
    setSubmitting(true);

    try {
      let mockupImageUrl = form.mockupImageUrl?.trim() || null;
      if (form.mockupFile) {
        const res = await mediaApi.uploadPreview(form.mockupFile, 'preview', false);
        mockupImageUrl = res.data?.publicUrl || mockupImageUrl;
      }

      let maskImageUrl = form.maskImageUrl?.trim() || null;
      if (form.maskFile) {
        const res = await mediaApi.uploadPreview(form.maskFile, 'preview', false);
        maskImageUrl = res.data?.publicUrl || maskImageUrl;
      }

      const hasDims =
        form.widthMm !== '' || form.heightMm !== '' || form.cornerRadiusMm !== '';

      const dimensionsMm = hasDims
        ? {
            widthMm: Number(form.widthMm) || 75,
            heightMm: Number(form.heightMm) || 155,
            cornerRadiusMm: Number(form.cornerRadiusMm) || 9,
          }
        : null;

      const payload = {
        brandId: Number.parseInt(form.brandId, 10),
        name: form.name.trim(),
        slug: form.slug.trim() || slugifyText(form.name),
        modelCode: form.modelCode.trim() || null,
        cameraLayout: form.cameraLayout.trim() || 'standard',
        dimensionsMm,
        mockupImageUrl,
        maskImageUrl,
        isPopular: Boolean(form.isPopular),
        isActive: Boolean(form.isActive),
        sortOrder: Number.parseInt(form.sortOrder, 10) || 0,
      };

      if (editingModel) {
        await modelsApi.update(editingModel.id, payload);
        toast.success(`Updated model "${payload.name}"`);
      } else {
        await modelsApi.create({
          ...payload,
          initializeDefaultStock: Boolean(form.initializeDefaultStock),
          initialStockQty: Number.parseInt(form.initialStockQty, 10) || 0,
        });
        toast.success(`Created model "${payload.name}"`);
      }

      setModalOpen(false);
      await fetchData();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to save phone model'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (model) => {
    setTogglingId(model.id);
    try {
      const res = await modelsApi.toggle(model.id);
      setModels((prev) =>
        prev.map((m) => (m.id === model.id ? res.data : m))
      );
      toast.success(
        `${model.name} is now ${res.data.isActive ? 'active' : 'hidden'}`
      );
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to toggle model status'));
    } finally {
      setTogglingId(null);
    }
  };

  const handleTogglePopular = async (model) => {
    try {
      const res = await modelsApi.update(model.id, {
        isPopular: !model.isPopular,
      });
      setModels((prev) =>
        prev.map((m) => (m.id === model.id ? res.data : m))
      );
      toast.success(
        `${model.name} ${res.data.isPopular ? 'marked popular' : 'unmarked popular'}`
      );
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update popular flag'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await modelsApi.remove(deleteTarget.id);
      toast.success(`Deleted model "${deleteTarget.name}"`);
      setDeleteTarget(null);
      await fetchData();
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'Cannot delete phone model'));
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Phone Model',
      sortable: true,
      render: (model) => (
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500">
            <Smartphone className="h-4 w-4" />
          </div>
          <div>
            <p className="font-semibold text-slate-900">{model.name}</p>
            <p className="text-xs text-slate-500">
              {model.brand?.name}
              {model.modelCode ? ` • ${model.modelCode}` : ''}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'dimensionsMm',
      label: 'Canvas Dimensions',
      render: (model) =>
        model.dimensionsMm ? (
          <div className="text-xs text-slate-600">
            <p className="font-medium">
              {model.dimensionsMm.widthMm} × {model.dimensionsMm.heightMm} mm
            </p>
            <p className="text-slate-400">{model.cameraLayout}</p>
          </div>
        ) : (
          <span className="text-xs text-slate-400">{model.cameraLayout}</span>
        ),
    },
    {
      key: 'stockCount',
      label: 'In-Stock Variants',
      align: 'center',
      sortable: true,
      sortValue: (m) => m._count?.caseStocks ?? 0,
      render: (model) => (
        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
          {model._count?.caseStocks ?? 0} available
        </span>
      ),
    },
    {
      key: 'isPopular',
      label: 'Popular',
      align: 'center',
      sortable: true,
      render: (model) => (
        <button
          type="button"
          onClick={() => handleTogglePopular(model)}
          title="Toggle popular badge on kiosk"
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
            model.isPopular
              ? 'bg-amber-100 text-amber-800'
              : 'bg-slate-100 text-slate-400 hover:text-slate-600'
          }`}
        >
          <Star
            className={`h-3.5 w-3.5 ${model.isPopular ? 'fill-amber-500 text-amber-500' : ''}`}
          />
          {model.isPopular ? 'Popular' : 'Standard'}
        </button>
      ),
    },
    {
      key: 'isActive',
      label: 'Status',
      align: 'center',
      sortable: true,
      render: (model) => (
        <ToggleSwitch
          size="sm"
          checked={model.isActive}
          loading={togglingId === model.id}
          onChange={() => handleToggleActive(model)}
        />
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (model) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => openEditModal(model)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Edit2 className="h-3.5 w-3.5" />
            Edit
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setDeleteError('');
                setDeleteTarget(model);
              }}
              className="inline-flex items-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
              title="Delete model"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Phone Models</h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure supported phone models, dimensions, camera cutouts, and mockup overlays.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          disabled={brands.length === 0}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Add Phone Model
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search model name or code..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>

        <select
          value={brandFilter}
          onChange={(e) => setBrandFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500 focus:outline-none"
        >
          <option value="">All Brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500 focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active Only</option>
          <option value="inactive">Hidden Only</option>
        </select>

        <button
          type="button"
          onClick={() => setPopularOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
            popularOnly
              ? 'border-amber-300 bg-amber-50 text-amber-800'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Star className="h-3.5 w-3.5" />
          Popular Only
        </button>
      </div>

      <DataTable
        columns={columns}
        data={filteredModels}
        loading={loading}
        emptyTitle="No phone models match your filters"
        emptyDescription="Add a phone model or clear your active search filters."
      />

      {/* Create / Edit Modal */}
      <FormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
        title={
          editingModel ? `Edit Model: ${editingModel.name}` : 'Add Phone Model'
        }
        subtitle="Set exact dimensions and mockup assets for accurate Samsung Tab previews."
        submitLabel={editingModel ? 'Save Model' : 'Create Model'}
        isSubmitting={submitting}
        error={formError}
        size="lg"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Brand *
            </label>
            <select
              required
              value={form.brandId}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, brandId: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            >
              <option value="">Select Brand</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Model Name *
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => {
                const name = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  name,
                  slug: slugTouched ? prev.slug : slugifyText(name),
                }));
              }}
              placeholder="e.g. iPhone 16 Pro Max"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Slug
            </label>
            <input
              type="text"
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                setForm((prev) => ({ ...prev, slug: e.target.value }));
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Manufacturer Model Code
            </label>
            <input
              type="text"
              value={form.modelCode}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, modelCode: e.target.value }))
              }
              placeholder="e.g. A3296 / SM-S938"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Camera Cutout Layout
            </label>
            <select
              value={form.cameraLayout}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, cameraLayout: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            >
              {CAMERA_LAYOUTS.map((layout) => (
                <option key={layout} value={layout}>
                  {layout}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Width (mm)
            </label>
            <input
              type="number"
              step="0.1"
              value={form.widthMm}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, widthMm: e.target.value }))
              }
              placeholder="77.6"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Height (mm)
            </label>
            <input
              type="number"
              step="0.1"
              value={form.heightMm}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, heightMm: e.target.value }))
              }
              placeholder="163.0"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <ImageUploader
            label="Phone Mockup Overlay (optional)"
            value={form.mockupImageUrl}
            file={form.mockupFile}
            onChange={({ file, url }) =>
              setForm((prev) => ({
                ...prev,
                mockupFile: file,
                mockupImageUrl: url,
              }))
            }
            helperText="Transparent PNG frame overlay"
          />

          <ImageUploader
            label="Print Mask Image (optional)"
            value={form.maskImageUrl}
            file={form.maskFile}
            onChange={({ file, url }) =>
              setForm((prev) => ({
                ...prev,
                maskFile: file,
                maskImageUrl: url,
              }))
            }
            helperText="Camera cutout & bleed mask PNG"
          />
        </div>

        <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Corner Radius (mm)
            </label>
            <input
              type="number"
              step="0.5"
              value={form.cornerRadiusMm}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, cornerRadiusMm: e.target.value }))
              }
              placeholder="10.0"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </div>

          <div className="flex items-center">
            <ToggleSwitch
              label="Popular Model"
              checked={form.isPopular}
              color="amber"
              onChange={(val) =>
                setForm((prev) => ({ ...prev, isPopular: val }))
              }
            />
          </div>

          <div className="flex items-center">
            <ToggleSwitch
              label="Active"
              checked={form.isActive}
              onChange={(val) =>
                setForm((prev) => ({ ...prev, isActive: val }))
              }
            />
          </div>
        </div>

        {!editingModel && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
            <ToggleSwitch
              label="Initialize Stock for All Active Case Types"
              description="Automatically creates blank stock rows for this phone model"
              color="indigo"
              checked={form.initializeDefaultStock}
              onChange={(val) =>
                setForm((prev) => ({ ...prev, initializeDefaultStock: val }))
              }
            />
            {form.initializeDefaultStock && (
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  Initial Qty:
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.initialStockQty}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      initialStockQty: e.target.value,
                    }))
                  }
                  className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-semibold"
                />
              </div>
            )}
          </div>
        )}
      </FormModal>

      {/* Delete Confirm Modal */}
      <FormModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onSubmit={handleDelete}
        title="Delete Phone Model"
        submitLabel="Delete Model"
        isSubmitting={deleting}
        error={deleteError}
        size="sm"
      >
        <p className="text-sm text-slate-600">
          Delete <strong className="text-slate-900">{deleteTarget?.name}</strong>?
          Models referenced by existing orders cannot be deleted and should be
          toggled inactive instead.
        </p>
      </FormModal>
    </div>
  );
}
