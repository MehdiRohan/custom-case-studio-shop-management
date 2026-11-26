import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit2,
  Plus,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { brandsApi, mediaApi } from '../../api/adminApi.js';
import DataTable from '../../components/admin/DataTable.jsx';
import FormModal from '../../components/admin/FormModal.jsx';
import ImageUploader from '../../components/admin/ImageUploader.jsx';
import ToggleSwitch from '../../components/admin/ToggleSwitch.jsx';
import LazyImage from '../../components/common/LazyImage.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  getErrorMessage,
  moveItemInList,
  slugifyText,
} from '../../utils/format.js';

const INITIAL_FORM = {
  name: '',
  slug: '',
  logoUrl: '',
  logoFile: null,
  sortOrder: 0,
  isActive: true,
};

export default function BrandManagePage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [togglingId, setTogglingId] = useState(null);
  const [reordering, setReordering] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const fetchBrands = useCallback(async () => {
    setLoading(true);
    try {
      const res = await brandsApi.list({ includeInactive: true, all: true });
      setBrands(res.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load brands'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchBrands();
  }, [fetchBrands]);

  const filteredBrands = useMemo(() => {
    const q = search.trim().toLowerCase();
    return brands.filter((brand) => {
      if (statusFilter === 'active' && !brand.isActive) return false;
      if (statusFilter === 'inactive' && brand.isActive) return false;
      if (!q) return true;
      return (
        brand.name.toLowerCase().includes(q) ||
        brand.slug.toLowerCase().includes(q)
      );
    });
  }, [brands, search, statusFilter]);

  const openCreateModal = () => {
    setEditingBrand(null);
    setSlugTouched(false);
    setForm({
      ...INITIAL_FORM,
      sortOrder: brands.length + 1,
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (brand) => {
    setEditingBrand(brand);
    setSlugTouched(true);
    setForm({
      name: brand.name || '',
      slug: brand.slug || '',
      logoUrl: brand.logoUrl || '',
      logoFile: null,
      sortOrder: brand.sortOrder ?? 0,
      isActive: Boolean(brand.isActive),
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async () => {
    setFormError('');
    setSubmitting(true);

    try {
      let resolvedLogoUrl = form.logoUrl?.trim() || null;
      if (form.logoFile) {
        const uploadRes = await mediaApi.uploadPreview(form.logoFile, 'preview', false);
        resolvedLogoUrl = uploadRes.data?.publicUrl || resolvedLogoUrl;
      }

      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim() || slugifyText(form.name),
        logoUrl: resolvedLogoUrl,
        sortOrder: Number.parseInt(form.sortOrder, 10) || 0,
        isActive: Boolean(form.isActive),
      };

      if (editingBrand) {
        await brandsApi.update(editingBrand.id, payload);
        toast.success(`Updated brand "${payload.name}"`);
      } else {
        await brandsApi.create(payload);
        toast.success(`Created brand "${payload.name}"`);
      }

      setModalOpen(false);
      await fetchBrands();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to save brand'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (brand) => {
    setTogglingId(brand.id);
    try {
      const res = await brandsApi.toggle(brand.id);
      setBrands((prev) =>
        prev.map((item) => (item.id === brand.id ? res.data : item))
      );
      toast.success(
        `${brand.name} is now ${res.data.isActive ? 'active' : 'inactive'}`
      );
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update brand status'));
    } finally {
      setTogglingId(null);
    }
  };

  const handleMove = async (brandId, direction) => {
    const index = brands.findIndex((b) => b.id === brandId);
    const reordered = moveItemInList(brands, index, direction);
    if (reordered === brands) return;

    setBrands(reordered);
    setReordering(true);
    try {
      const res = await brandsApi.reorder(reordered.map((b) => b.id));
      setBrands(res.data || reordered);
      toast.success('Brand order updated');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to reorder brands'));
      await fetchBrands();
    } finally {
      setReordering(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await brandsApi.remove(deleteTarget.id);
      toast.success(`Deleted brand "${deleteTarget.name}"`);
      setDeleteTarget(null);
      await fetchBrands();
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'Cannot delete brand'));
    } finally {
      setDeleting(false);
    }
  };

  const canReorder = !search.trim() && statusFilter === 'all';

  const columns = [
    {
      key: 'sortOrder',
      label: 'Order',
      sortable: true,
      width: '100px',
      render: (brand, rowIndex) => (
        <div className="flex items-center gap-1.5">
          <span className="w-6 text-xs font-semibold text-slate-500">
            #{brand.sortOrder}
          </span>
          {canReorder && (
            <div className="flex items-center">
              <button
                type="button"
                disabled={reordering || rowIndex === 0}
                onClick={() => handleMove(brand.id, -1)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                title="Move up"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={reordering || rowIndex === filteredBrands.length - 1}
                onClick={() => handleMove(brand.id, 1)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                title="Move down"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'name',
      label: 'Brand',
      sortable: true,
      render: (brand) => (
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            {brand.logoUrl ? (
              <LazyImage
                src={brand.logoUrl}
                alt={brand.name}
                wrapperClassName="h-full w-full"
                className="h-full w-full object-contain p-1"
                fallback={<Tag className="h-4 w-4 text-slate-400" />}
              />
            ) : (
              <Tag className="h-4 w-4 text-slate-400" />
            )}
          </div>
          <div>
            <p className="font-semibold text-slate-900">{brand.name}</p>
            <p className="text-xs text-slate-500">/{brand.slug}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'modelsCount',
      label: 'Models',
      sortable: true,
      sortValue: (b) => b._count?.models ?? 0,
      align: 'center',
      render: (brand) => (
        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
          {brand._count?.models ?? 0} models
        </span>
      ),
    },
    {
      key: 'isActive',
      label: 'Status',
      sortable: true,
      align: 'center',
      render: (brand) => (
        <div className="inline-flex items-center gap-2">
          <ToggleSwitch
            size="sm"
            checked={brand.isActive}
            loading={togglingId === brand.id}
            onChange={() => handleToggle(brand)}
          />
          <span
            className={`text-xs font-medium ${
              brand.isActive ? 'text-emerald-700' : 'text-slate-400'
            }`}
          >
            {brand.isActive ? 'Active' : 'Hidden'}
          </span>
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (brand) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => openEditModal(brand)}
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
                setDeleteTarget(brand);
              }}
              className="inline-flex items-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
              title="Delete brand"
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
          <h1 className="text-2xl font-bold text-slate-900">Phone Brands</h1>
          <p className="mt-1 text-sm text-slate-500">
            Add, toggle, and order phone brands shown on the customer kiosk.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" />
          Add Brand
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search brands..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>

        <div className="flex items-center gap-2">
          {['all', 'active', 'inactive'].map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                statusFilter === status
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredBrands}
        loading={loading}
        initialPageSize={25}
        emptyTitle="No phone brands found"
        emptyDescription="Create your first phone brand to start adding phone models."
        emptyAction={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            Add Brand
          </button>
        }
      />

      {/* Create / Edit Modal */}
      <FormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
        title={editingBrand ? `Edit Brand: ${editingBrand.name}` : 'Add Phone Brand'}
        subtitle="Configure brand details and kiosk visibility."
        submitLabel={editingBrand ? 'Save Brand' : 'Create Brand'}
        isSubmitting={submitting}
        error={formError}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Brand Name *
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
              placeholder="e.g. Apple"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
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
              placeholder="apple"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        </div>

        <ImageUploader
          label="Brand Logo (optional)"
          value={form.logoUrl}
          file={form.logoFile}
          onChange={({ file, url }) =>
            setForm((prev) => ({ ...prev, logoFile: file, logoUrl: url }))
          }
          helperText="Square PNG, JPG, or WebP recommended"
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Sort Order
            </label>
            <input
              type="number"
              value={form.sortOrder}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, sortOrder: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div className="flex items-end pb-1">
            <ToggleSwitch
              label="Active on Kiosk"
              description="Show this brand to customers"
              checked={form.isActive}
              onChange={(val) =>
                setForm((prev) => ({ ...prev, isActive: val }))
              }
            />
          </div>
        </div>
      </FormModal>

      {/* Delete Confirm Modal */}
      <FormModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onSubmit={handleDelete}
        title="Delete Phone Brand"
        subtitle="This action permanently removes the brand and any unused models under it."
        submitLabel="Delete Brand"
        isSubmitting={deleting}
        error={deleteError}
        size="sm"
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to delete{' '}
          <strong className="text-slate-900">{deleteTarget?.name}</strong>? If
          this brand is linked to past orders, deactivate it instead.
        </p>
      </FormModal>
    </div>
  );
}
