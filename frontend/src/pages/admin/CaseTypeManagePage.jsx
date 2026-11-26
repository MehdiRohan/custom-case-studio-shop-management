import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Edit2,
  Magnet,
  Plus,
  Search,
  Shield,
  Trash2,
} from 'lucide-react';
import { caseTypesApi } from '../../api/adminApi.js';
import DataTable from '../../components/admin/DataTable.jsx';
import FormModal from '../../components/admin/FormModal.jsx';
import ToggleSwitch from '../../components/admin/ToggleSwitch.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  formatMoney,
  getErrorMessage,
  slugifyText,
} from '../../utils/format.js';

const FINISH_OPTIONS = [
  'MATTE',
  'GLOSSY',
  'CLEAR',
  'FROSTED',
  'MAGSAFE',
  'RUGGED',
  'LEATHER',
];

const INITIAL_FORM = {
  name: '',
  slug: '',
  material: '',
  finish: 'MATTE',
  description: '',
  basePrice: '15.00',
  printSetupFee: '0.00',
  supportsMagSafe: false,
  isActive: true,
  sortOrder: 0,
};

export default function CaseTypeManagePage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [caseTypes, setCaseTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [finishFilter, setFinishFilter] = useState('');
  const [togglingId, setTogglingId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const fetchCaseTypes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await caseTypesApi.list({ includeInactive: true, all: true });
      setCaseTypes(res.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load case types'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchCaseTypes();
  }, [fetchCaseTypes]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return caseTypes.filter((item) => {
      if (finishFilter && item.finish !== finishFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.material.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q)
      );
    });
  }, [caseTypes, search, finishFilter]);

  const openCreateModal = () => {
    setEditingItem(null);
    setSlugTouched(false);
    setForm({
      ...INITIAL_FORM,
      sortOrder: caseTypes.length + 1,
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setSlugTouched(true);
    setForm({
      name: item.name || '',
      slug: item.slug || '',
      material: item.material || '',
      finish: item.finish || 'MATTE',
      description: item.description || '',
      basePrice: String(item.basePrice ?? 0),
      printSetupFee: String(item.printSetupFee ?? 0),
      supportsMagSafe: Boolean(item.supportsMagSafe),
      isActive: Boolean(item.isActive),
      sortOrder: item.sortOrder ?? 0,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async () => {
    setFormError('');
    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim() || slugifyText(form.name),
        material: form.material.trim(),
        finish: form.finish,
        description: form.description.trim() || null,
        basePrice: Number(form.basePrice),
        printSetupFee: Number(form.printSetupFee) || 0,
        supportsMagSafe: Boolean(form.supportsMagSafe),
        isActive: Boolean(form.isActive),
        sortOrder: Number.parseInt(form.sortOrder, 10) || 0,
      };

      if (editingItem) {
        await caseTypesApi.update(editingItem.id, payload);
        toast.success(`Updated "${payload.name}"`);
      } else {
        await caseTypesApi.create(payload);
        toast.success(`Created "${payload.name}"`);
      }

      setModalOpen(false);
      await fetchCaseTypes();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to save case type'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (item) => {
    setTogglingId(item.id);
    try {
      const res = await caseTypesApi.toggle(item.id);
      setCaseTypes((prev) =>
        prev.map((ct) => (ct.id === item.id ? res.data : ct))
      );
      toast.success(
        `${item.name} is now ${res.data.isActive ? 'active' : 'hidden'}`
      );
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to toggle case type'));
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await caseTypesApi.remove(deleteTarget.id);
      toast.success(`Deleted "${deleteTarget.name}"`);
      setDeleteTarget(null);
      await fetchCaseTypes();
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'Cannot delete case type'));
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Case Type',
      sortable: true,
      render: (item) => (
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Shield className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="font-semibold text-slate-900">{item.name}</p>
              {item.supportsMagSafe && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                  <Magnet className="h-3 w-3" />
                  MagSafe
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">{item.material}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'finish',
      label: 'Finish',
      sortable: true,
      render: (item) => (
        <span className="inline-flex rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
          {item.finish}
        </span>
      ),
    },
    {
      key: 'basePrice',
      label: 'Pricing',
      sortable: true,
      render: (item) => (
        <div className="text-sm">
          <p className="font-semibold text-slate-900">
            {formatMoney(item.basePrice)}
          </p>
          {item.printSetupFee > 0 && (
            <p className="text-xs text-slate-500">
              +{formatMoney(item.printSetupFee)} setup
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'stockLinks',
      label: 'Model SKUs',
      align: 'center',
      sortable: true,
      sortValue: (i) => i._count?.modelStocks ?? 0,
      render: (item) => (
        <span className="text-xs font-medium text-slate-600">
          {item._count?.modelStocks ?? 0} linked
        </span>
      ),
    },
    {
      key: 'isActive',
      label: 'Status',
      align: 'center',
      sortable: true,
      render: (item) => (
        <ToggleSwitch
          size="sm"
          checked={item.isActive}
          loading={togglingId === item.id}
          onChange={() => handleToggle(item)}
        />
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (item) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => openEditModal(item)}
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
                setDeleteTarget(item);
              }}
              className="inline-flex items-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
              title="Delete case type"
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
          <h1 className="text-2xl font-bold text-slate-900">Case Types</h1>
          <p className="mt-1 text-sm text-slate-500">
            Define blank case materials, finishes, MagSafe compatibility, and base pricing.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" />
          Add Case Type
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
            placeholder="Search case types or materials..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none"
          />
        </div>

        <select
          value={finishFilter}
          onChange={(e) => setFinishFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500 focus:outline-none"
        >
          <option value="">All Finishes</option>
          {FINISH_OPTIONS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </div>

      <DataTable
        columns={columns}
        data={filteredItems}
        loading={loading}
        emptyTitle="No case types found"
        emptyDescription="Add a case type to configure material finishes and pricing."
      />

      {/* Create / Edit Modal */}
      <FormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
        title={
          editingItem ? `Edit Case Type: ${editingItem.name}` : 'Add Case Type'
        }
        submitLabel={editingItem ? 'Save Case Type' : 'Create Case Type'}
        isSubmitting={submitting}
        error={formError}
        size="lg"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Case Type Name *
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
              placeholder="e.g. Clear MagSafe Hybrid"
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
              Material *
            </label>
            <input
              type="text"
              required
              value={form.material}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, material: e.target.value }))
              }
              placeholder="e.g. Polycarbonate + TPU Bumper"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Finish *
            </label>
            <select
              value={form.finish}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, finish: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            >
              {FINISH_OPTIONS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Description
          </label>
          <textarea
            rows={2}
            value={form.description}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, description: e.target.value }))
            }
            placeholder="Shown to customers on the Samsung Tab kiosk..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Base Price *
            </label>
            <input
              type="number"
              required
              min="0"
              step="0.01"
              value={form.basePrice}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, basePrice: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Print Setup Fee
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.printSetupFee}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, printSetupFee: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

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
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
          <ToggleSwitch
            label="Supports MagSafe"
            description="Highlights magnetic ring badge on kiosk"
            color="indigo"
            checked={form.supportsMagSafe}
            onChange={(val) =>
              setForm((prev) => ({ ...prev, supportsMagSafe: val }))
            }
          />
          <ToggleSwitch
            label="Active on Kiosk"
            description="Allow customers to choose this case"
            checked={form.isActive}
            onChange={(val) =>
              setForm((prev) => ({ ...prev, isActive: val }))
            }
          />
        </div>
      </FormModal>

      <FormModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onSubmit={handleDelete}
        title="Delete Case Type"
        submitLabel="Delete Case Type"
        isSubmitting={deleting}
        error={deleteError}
        size="sm"
      >
        <p className="text-sm text-slate-600">
          Delete <strong className="text-slate-900">{deleteTarget?.name}</strong>?
          Case types linked to existing orders cannot be deleted; deactivate them
          instead.
        </p>
      </FormModal>
    </div>
  );
}
