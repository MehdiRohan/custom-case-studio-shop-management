import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Edit2,
  FolderCog,
  Palette,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { designsApi } from '../../api/adminApi.js';
import DataTable from '../../components/admin/DataTable.jsx';
import FormModal from '../../components/admin/FormModal.jsx';
import ImageUploader from '../../components/admin/ImageUploader.jsx';
import ToggleSwitch from '../../components/admin/ToggleSwitch.jsx';
import LazyImage from '../../components/common/LazyImage.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  formatMoney,
  getErrorMessage,
  slugifyText,
} from '../../utils/format.js';

const INITIAL_DESIGN_FORM = {
  categoryId: '',
  title: '',
  slug: '',
  tags: '',
  extraPrice: '0.00',
  sortOrder: 0,
  isFeatured: false,
  isActive: true,
  imageUrl: '',
  imageFile: null,
};

const INITIAL_CATEGORY_FORM = {
  id: null,
  name: '',
  slug: '',
  description: '',
  sortOrder: 0,
  isActive: true,
};

export default function DesignManagePage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [designs, setDesigns] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDesign, setEditingDesign] = useState(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [form, setForm] = useState(INITIAL_DESIGN_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catForm, setCatForm] = useState(INITIAL_CATEGORY_FORM);
  const [catSubmitting, setCatSubmitting] = useState(false);
  const [catError, setCatError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [designsRes, categoriesRes] = await Promise.all([
        designsApi.list({ includeInactive: true, all: true }),
        designsApi.listCategories({ includeInactive: true }),
      ]);
      setDesigns(designsRes.data || []);
      setCategories(categoriesRes.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load design catalog'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const filteredDesigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return designs.filter((item) => {
      if (categoryFilter && String(item.categoryId) !== categoryFilter) {
        return false;
      }
      if (featuredOnly && !item.isFeatured) return false;
      if (!q) return true;

      const tagsMatch = Array.isArray(item.tags)
        ? item.tags.some((t) => t.toLowerCase().includes(q))
        : false;

      return (
        item.title.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        (item.category?.name || '').toLowerCase().includes(q) ||
        tagsMatch
      );
    });
  }, [designs, categoryFilter, featuredOnly, search]);

  const openCreateDesign = () => {
    setEditingDesign(null);
    setSlugTouched(false);
    setForm({
      ...INITIAL_DESIGN_FORM,
      categoryId: categories[0]?.id ? String(categories[0].id) : '',
      sortOrder: designs.length + 1,
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditDesign = (design) => {
    setEditingDesign(design);
    setSlugTouched(true);
    setForm({
      categoryId: String(design.categoryId || ''),
      title: design.title || '',
      slug: design.slug || '',
      tags: Array.isArray(design.tags) ? design.tags.join(', ') : '',
      extraPrice: String(design.extraPrice ?? 0),
      sortOrder: design.sortOrder ?? 0,
      isFeatured: Boolean(design.isFeatured),
      isActive: Boolean(design.isActive),
      imageUrl: design.imageUrl || '',
      imageFile: null,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveDesign = async () => {
    setFormError('');

    if (!form.imageFile && !form.imageUrl.trim()) {
      setFormError('Please upload a design image or enter an image URL');
      return;
    }

    setSubmitting(true);
    try {
      const slugValue = form.slug.trim() || slugifyText(form.title);
      let payload;

      if (form.imageFile) {
        const fd = new FormData();
        fd.append('categoryId', String(form.categoryId));
        fd.append('title', form.title.trim());
        fd.append('slug', slugValue);
        fd.append('tags', form.tags);
        fd.append('extraPrice', String(Number(form.extraPrice) || 0));
        fd.append('sortOrder', String(Number.parseInt(form.sortOrder, 10) || 0));
        fd.append('isFeatured', String(Boolean(form.isFeatured)));
        fd.append('isActive', String(Boolean(form.isActive)));
        fd.append('image', form.imageFile);
        payload = fd;
      } else {
        payload = {
          categoryId: Number.parseInt(form.categoryId, 10),
          title: form.title.trim(),
          slug: slugValue,
          tags: form.tags,
          extraPrice: Number(form.extraPrice) || 0,
          sortOrder: Number.parseInt(form.sortOrder, 10) || 0,
          isFeatured: Boolean(form.isFeatured),
          isActive: Boolean(form.isActive),
          imageUrl: form.imageUrl.trim(),
        };
      }

      if (editingDesign) {
        await designsApi.update(editingDesign.id, payload);
        toast.success(`Updated design "${form.title.trim()}"`);
      } else {
        await designsApi.create(payload);
        toast.success(`Created design "${form.title.trim()}"`);
      }

      setModalOpen(false);
      await fetchAll();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to save design'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleDesign = async (design) => {
    setTogglingId(design.id);
    try {
      const res = await designsApi.toggle(design.id);
      setDesigns((prev) =>
        prev.map((d) => (d.id === design.id ? res.data : d))
      );
      toast.success(
        `${design.title} is now ${res.data.isActive ? 'active' : 'hidden'}`
      );
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to toggle design status'));
    } finally {
      setTogglingId(null);
    }
  };

  const handleToggleFeatured = async (design) => {
    try {
      const res = await designsApi.update(design.id, {
        isFeatured: !design.isFeatured,
      });
      setDesigns((prev) =>
        prev.map((d) => (d.id === design.id ? res.data : d))
      );
      toast.success(
        `${design.title} ${res.data.isFeatured ? 'featured' : 'unfeatured'}`
      );
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update featured flag'));
    }
  };

  const handleDeleteDesign = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await designsApi.remove(deleteTarget.id);
      toast.success(`Deleted design "${deleteTarget.title}"`);
      setDeleteTarget(null);
      await fetchAll();
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'Cannot delete design'));
    } finally {
      setDeleting(false);
    }
  };

  // Category Manager Handlers
  const handleSaveCategory = async (event) => {
    event.preventDefault();
    setCatError('');
    setCatSubmitting(true);
    try {
      const payload = {
        name: catForm.name.trim(),
        slug: catForm.slug.trim() || slugifyText(catForm.name),
        description: catForm.description.trim() || null,
        sortOrder: Number.parseInt(catForm.sortOrder, 10) || 0,
        isActive: Boolean(catForm.isActive),
      };

      if (catForm.id) {
        await designsApi.updateCategory(catForm.id, payload);
        toast.success(`Updated category "${payload.name}"`);
      } else {
        await designsApi.createCategory(payload);
        toast.success(`Created category "${payload.name}"`);
      }

      setCatForm(INITIAL_CATEGORY_FORM);
      await fetchAll();
    } catch (err) {
      setCatError(getErrorMessage(err, 'Failed to save category'));
    } finally {
      setCatSubmitting(false);
    }
  };

  const handleToggleCategory = async (cat) => {
    try {
      await designsApi.toggleCategory(cat.id);
      await fetchAll();
      toast.success(`Toggled category "${cat.name}"`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to toggle category'));
    }
  };

  const handleDeleteCategory = async (cat) => {
    try {
      await designsApi.deleteCategory(cat.id);
      await fetchAll();
      toast.success(`Deleted category "${cat.name}"`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Cannot delete category'));
    }
  };

  const columns = [
    {
      key: 'title',
      label: 'Design',
      sortable: true,
      render: (design) => (
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
            {design.thumbnailUrl || design.imageUrl ? (
              <LazyImage
                src={design.thumbnailUrl || design.imageUrl}
                alt={design.title}
                wrapperClassName="h-full w-full"
                className="h-full w-full object-cover"
                fallback={<Palette className="h-4 w-4 text-slate-400" />}
              />
            ) : (
              <Palette className="h-4 w-4 text-slate-400" />
            )}
          </div>
          <div>
            <p className="font-semibold text-slate-900">{design.title}</p>
            <p className="text-xs text-slate-500">{design.category?.name}</p>
            {Array.isArray(design.tags) && design.tags.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {design.tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'extraPrice',
      label: 'Add-On Price',
      sortable: true,
      render: (design) =>
        design.extraPrice > 0 ? (
          <span className="font-semibold text-slate-900">
            +{formatMoney(design.extraPrice)}
          </span>
        ) : (
          <span className="text-xs font-medium text-emerald-700">Included</span>
        ),
    },
    {
      key: 'usageCount',
      label: 'Orders',
      align: 'center',
      sortable: true,
      render: (design) => (
        <span className="text-xs font-semibold text-slate-600">
          {design.usageCount ?? 0}
        </span>
      ),
    },
    {
      key: 'isFeatured',
      label: 'Featured',
      align: 'center',
      sortable: true,
      render: (design) => (
        <button
          type="button"
          onClick={() => handleToggleFeatured(design)}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
            design.isFeatured
              ? 'bg-purple-100 text-purple-800'
              : 'bg-slate-100 text-slate-400 hover:text-slate-600'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          {design.isFeatured ? 'Featured' : 'Normal'}
        </button>
      ),
    },
    {
      key: 'isActive',
      label: 'Status',
      align: 'center',
      sortable: true,
      render: (design) => (
        <ToggleSwitch
          size="sm"
          checked={design.isActive}
          loading={togglingId === design.id}
          onChange={() => handleToggleDesign(design)}
        />
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (design) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => openEditDesign(design)}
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
                setDeleteTarget(design);
              }}
              className="inline-flex items-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
              title="Delete design"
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
          <h1 className="text-2xl font-bold text-slate-900">
            Design Templates
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Upload artwork with automatic Sharp print optimization &amp; WebP kiosk thumbnails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setCatForm({
                ...INITIAL_CATEGORY_FORM,
                sortOrder: categories.length + 1,
              });
              setCatError('');
              setCatModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FolderCog className="h-4 w-4" />
            Categories ({categories.length})
          </button>

          <button
            type="button"
            onClick={openCreateDesign}
            disabled={categories.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Add Design
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search design title, tag, or category..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setFeaturedOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              featuredOnly
                ? 'border-purple-300 bg-purple-50 text-purple-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Featured Only
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCategoryFilter('')}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              categoryFilter === ''
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(String(cat.id))}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                categoryFilter === String(cat.id)
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredDesigns}
        loading={loading}
        emptyTitle="No designs found"
        emptyDescription="Upload a design template or adjust your category/search filters."
      />

      {/* Create / Edit Design Modal */}
      <FormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSaveDesign}
        title={
          editingDesign
            ? `Edit Design: ${editingDesign.title}`
            : 'Upload New Design Template'
        }
        subtitle="Uploaded images are automatically resized and converted with Sharp for crisp printing and fast tablet loading."
        submitLabel={editingDesign ? 'Save Design' : 'Create Design'}
        isSubmitting={submitting}
        error={formError}
        size="lg"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Category *
            </label>
            <select
              required
              value={form.categoryId}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, categoryId: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Select Category</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Design Title *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => {
                const title = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  title,
                  slug: slugTouched ? prev.slug : slugifyText(title),
                }));
              }}
              placeholder="e.g. Liquid Sunset Waves"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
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
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Extra Add-On Price
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.extraPrice}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, extraPrice: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Search Tags (comma-separated)
          </label>
          <input
            type="text"
            value={form.tags}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, tags: e.target.value }))
            }
            placeholder="minimal, botanical, pastel"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <ImageUploader
          label="Design Artwork *"
          value={form.imageUrl}
          file={form.imageFile}
          onChange={({ file, url }) =>
            setForm((prev) => ({ ...prev, imageFile: file, imageUrl: url }))
          }
          helperText="High-res PNG, JPG, or WebP (auto-optimized with Sharp)"
        />

        <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Sort Order
            </label>
            <input
              type="number"
              value={form.sortOrder}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, sortOrder: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </div>

          <div className="flex items-center">
            <ToggleSwitch
              label="Featured"
              color="indigo"
              checked={form.isFeatured}
              onChange={(val) =>
                setForm((prev) => ({ ...prev, isFeatured: val }))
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
      </FormModal>

      {/* Design Categories Manager Modal */}
      <FormModal
        isOpen={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Manage Design Categories"
        subtitle="Create, rename, or toggle categories shown on the design gallery."
        hideFooter
        size="lg"
      >
        <form
          onSubmit={handleSaveCategory}
          className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
        >
          {catError && (
            <p className="text-xs font-semibold text-rose-600">{catError}</p>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={catForm.name}
              onChange={(e) =>
                setCatForm((prev) => ({
                  ...prev,
                  name: e.target.value,
                  slug: prev.id ? prev.slug : slugifyText(e.target.value),
                }))
              }
              placeholder="Category name"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={catForm.slug}
              onChange={(e) =>
                setCatForm((prev) => ({ ...prev, slug: e.target.value }))
              }
              placeholder="slug"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={catSubmitting}
                className="flex-1 rounded-xl bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {catForm.id ? 'Update' : 'Add Category'}
              </button>
              {catForm.id && (
                <button
                  type="button"
                  onClick={() => setCatForm(INITIAL_CATEGORY_FORM)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-600"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </form>

        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {cat.name}{' '}
                  <span className="ml-1 text-xs font-normal text-slate-400">
                    ({cat._count?.designs ?? 0} designs)
                  </span>
                </p>
                <p className="text-xs text-slate-500">/{cat.slug}</p>
              </div>
              <div className="flex items-center gap-2">
                <ToggleSwitch
                  size="sm"
                  checked={cat.isActive}
                  onChange={() => handleToggleCategory(cat)}
                />
                <button
                  type="button"
                  onClick={() =>
                    setCatForm({
                      id: cat.id,
                      name: cat.name,
                      slug: cat.slug,
                      description: cat.description || '',
                      sortOrder: cat.sortOrder ?? 0,
                      isActive: Boolean(cat.isActive),
                    })
                  }
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat)}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </FormModal>

      {/* Delete Design Confirm Modal */}
      <FormModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onSubmit={handleDeleteDesign}
        title="Delete Design Template"
        submitLabel="Delete Design"
        isSubmitting={deleting}
        error={deleteError}
        size="sm"
      >
        <p className="text-sm text-slate-600">
          Delete{' '}
          <strong className="text-slate-900">{deleteTarget?.title}</strong>?
          Designs linked to past orders cannot be deleted; hide them instead.
        </p>
      </FormModal>
    </div>
  );
}
