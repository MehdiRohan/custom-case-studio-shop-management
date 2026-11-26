import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Palette,
  RefreshCw,
  Shield,
  Smartphone,
  Sparkles,
  Star,
  Tag,
} from 'lucide-react';
import {
  brandsApi,
  caseTypesApi,
  designsApi,
  modelsApi,
} from '../../api/adminApi.js';
import ToggleSwitch from '../../components/admin/ToggleSwitch.jsx';
import LazyImage from '../../components/common/LazyImage.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  formatMoney,
  getErrorMessage,
  moveItemInList,
} from '../../utils/format.js';

const TABS = [
  { id: 'designs', label: 'Featured Designs', icon: Sparkles },
  { id: 'models', label: 'Popular Phone Models', icon: Smartphone },
  { id: 'order', label: 'Brands & Case Order', icon: Tag },
];

export default function FeaturedManagePage() {
  const toast = useToast();

  const [activeTab, setActiveTab] = useState('designs');
  const [loading, setLoading] = useState(true);
  const [savingOrder, setSavingOrder] = useState(false);

  const [designs, setDesigns] = useState([]);
  const [models, setModels] = useState([]);
  const [brands, setBrands] = useState([]);
  const [caseTypes, setCaseTypes] = useState([]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [designsRes, modelsRes, brandsRes, casesRes] = await Promise.all([
        designsApi.list({ all: true }),
        modelsApi.list({ all: true }),
        brandsApi.list({ all: true }),
        caseTypesApi.list({ all: true }),
      ]);
      setDesigns(designsRes.data || []);
      setModels(modelsRes.data || []);
      setBrands(brandsRes.data || []);
      setCaseTypes(casesRes.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load featured items'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const featuredDesigns = useMemo(
    () => designs.filter((d) => d.isFeatured),
    [designs]
  );

  const popularModels = useMemo(
    () => models.filter((m) => m.isPopular),
    [models]
  );

  const handleToggleFeaturedDesign = async (design) => {
    try {
      const res = await designsApi.update(design.id, {
        isFeatured: !design.isFeatured,
      });
      setDesigns((prev) =>
        prev.map((d) => (d.id === design.id ? res.data : d))
      );
      toast.success(
        `${design.title} ${res.data.isFeatured ? 'added to featured' : 'removed from featured'}`
      );
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update featured design'));
    }
  };

  const handleReorderDesigns = async (designId, direction) => {
    const index = featuredDesigns.findIndex((d) => d.id === designId);
    const moved = moveItemInList(featuredDesigns, index, direction);
    if (moved === featuredDesigns) return;

    const nonFeatured = designs.filter((d) => !d.isFeatured);
    const nextAll = [...moved, ...nonFeatured];
    setDesigns(nextAll);

    setSavingOrder(true);
    try {
      await designsApi.reorder(nextAll.map((d) => d.id));
      toast.success('Featured design order saved');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save design order'));
      await fetchAll();
    } finally {
      setSavingOrder(false);
    }
  };

  const handleTogglePopularModel = async (model) => {
    try {
      const res = await modelsApi.update(model.id, {
        isPopular: !model.isPopular,
      });
      setModels((prev) =>
        prev.map((m) => (m.id === model.id ? res.data : m))
      );
      toast.success(
        `${model.name} ${res.data.isPopular ? 'marked popular' : 'removed from popular'}`
      );
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update popular model'));
    }
  };

  const handleReorderModels = async (modelId, direction) => {
    const index = popularModels.findIndex((m) => m.id === modelId);
    const moved = moveItemInList(popularModels, index, direction);
    if (moved === popularModels) return;

    const standardModels = models.filter((m) => !m.isPopular);
    const nextAll = [...moved, ...standardModels];
    setModels(nextAll);

    setSavingOrder(true);
    try {
      await modelsApi.reorder(nextAll.map((m) => m.id));
      toast.success('Popular phone model order saved');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save model order'));
      await fetchAll();
    } finally {
      setSavingOrder(false);
    }
  };

  const handleReorderBrands = async (brandId, direction) => {
    const index = brands.findIndex((b) => b.id === brandId);
    const reordered = moveItemInList(brands, index, direction);
    if (reordered === brands) return;

    setBrands(reordered);
    setSavingOrder(true);
    try {
      const res = await brandsApi.reorder(reordered.map((b) => b.id));
      setBrands(res.data || reordered);
      toast.success('Brand kiosk order saved');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save brand order'));
      await fetchAll();
    } finally {
      setSavingOrder(false);
    }
  };

  const handleReorderCaseTypes = async (caseTypeId, direction) => {
    const index = caseTypes.findIndex((c) => c.id === caseTypeId);
    const reordered = moveItemInList(caseTypes, index, direction);
    if (reordered === caseTypes) return;

    setCaseTypes(reordered);
    setSavingOrder(true);
    try {
      const res = await caseTypesApi.reorder(reordered.map((c) => c.id));
      setCaseTypes(res.data || reordered);
      toast.success('Case type kiosk order saved');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save case type order'));
      await fetchAll();
    } finally {
      setSavingOrder(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Featured &amp; Kiosk Priority
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Control featured designs, popular phone shortcuts, and display order on the Samsung Tab.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAll}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Featured Designs */}
      {activeTab === 'designs' && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Pinned Featured Queue */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Featured Gallery ({featuredDesigns.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Shown first in the Samsung Tab design picker
                </p>
              </div>
              <Sparkles className="h-5 w-5 text-purple-600" />
            </div>

            {featuredDesigns.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
                No featured designs yet. Enable designs from the catalog list on the right.
              </p>
            ) : (
              <div className="space-y-2.5">
                {featuredDesigns.map((design, idx) => (
                  <div
                    key={design.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="w-5 text-center text-xs font-bold text-slate-400">
                        {idx + 1}
                      </span>
                      <div className="h-12 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
                        {design.thumbnailUrl || design.imageUrl ? (
                          <LazyImage
                            src={design.thumbnailUrl || design.imageUrl}
                            alt={design.title}
                            wrapperClassName="h-full w-full"
                            className="h-full w-full object-cover"
                            fallback={<Palette className="m-auto h-4 w-4 text-slate-400" />}
                          />
                        ) : (
                          <Palette className="m-auto h-4 w-4 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {design.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          {design.category?.name}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={savingOrder || idx === 0}
                        onClick={() => handleReorderDesigns(design.id, -1)}
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={
                          savingOrder || idx === featuredDesigns.length - 1
                        }
                        onClick={() => handleReorderDesigns(design.id, 1)}
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <ToggleSwitch
                        size="sm"
                        color="indigo"
                        checked={design.isFeatured}
                        onChange={() => handleToggleFeaturedDesign(design)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* All Active Designs Pool */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-1 text-base font-bold text-slate-900">
              All Active Designs ({designs.length})
            </h2>
            <p className="mb-4 text-xs text-slate-500">
              Toggle designs to highlight them in the Featured Gallery
            </p>

            <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
              {designs.map((design) => (
                <div
                  key={design.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2.5 hover:bg-slate-50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="h-10 w-8 shrink-0 overflow-hidden rounded border border-slate-200 bg-slate-50">
                      <LazyImage
                        src={design.thumbnailUrl || design.imageUrl}
                        alt={design.title}
                        wrapperClassName="h-full w-full"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {design.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {design.category?.name} • {design.usageCount ?? 0} orders
                      </p>
                    </div>
                  </div>
                  <ToggleSwitch
                    size="sm"
                    color="indigo"
                    checked={design.isFeatured}
                    onChange={() => handleToggleFeaturedDesign(design)}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Popular Phone Models */}
      {activeTab === 'models' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Popular Shortcuts ({popularModels.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Quick-select devices shown at top of the Samsung Tab
                </p>
              </div>
              <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
            </div>

            {popularModels.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
                No popular models pinned yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {popularModels.map((model, idx) => (
                  <div
                    key={model.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-5 text-center text-xs font-bold text-slate-400">
                        {idx + 1}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {model.brand?.name} {model.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {model.modelCode || model.slug}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={savingOrder || idx === 0}
                        onClick={() => handleReorderModels(model.id, -1)}
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={savingOrder || idx === popularModels.length - 1}
                        onClick={() => handleReorderModels(model.id, 1)}
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <ToggleSwitch
                        size="sm"
                        color="amber"
                        checked={model.isPopular}
                        onChange={() => handleTogglePopularModel(model)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-1 text-base font-bold text-slate-900">
              All Active Phone Models ({models.length})
            </h2>
            <p className="mb-4 text-xs text-slate-500">
              Pin or unpin models in the Popular section
            </p>

            <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
              {models.map((model) => (
                <div
                  key={model.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2.5 hover:bg-slate-50"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {model.brand?.name} {model.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {model._count?.caseStocks ?? 0} blank stocks available
                    </p>
                  </div>
                  <ToggleSwitch
                    size="sm"
                    color="amber"
                    checked={model.isPopular}
                    onChange={() => handleTogglePopularModel(model)}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Brands & Case Type Order */}
      {activeTab === 'order' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Brand Display Order
                </h2>
                <p className="text-xs text-slate-500">
                  Controls brand tab order on the Samsung Tab
                </p>
              </div>
              <Tag className="h-5 w-5 text-brand-600" />
            </div>

            <div className="space-y-2">
              {brands.map((brand, idx) => (
                <div
                  key={brand.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-5 text-xs font-bold text-slate-400">
                      {idx + 1}
                    </span>
                    <span className="text-sm font-semibold text-slate-900">
                      {brand.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={savingOrder || idx === 0}
                      onClick={() => handleReorderBrands(brand.id, -1)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={savingOrder || idx === brands.length - 1}
                      onClick={() => handleReorderBrands(brand.id, 1)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Case Type Display Order
                </h2>
                <p className="text-xs text-slate-500">
                  Controls case option ordering for customers
                </p>
              </div>
              <Shield className="h-5 w-5 text-emerald-600" />
            </div>

            <div className="space-y-2">
              {caseTypes.map((ct, idx) => (
                <div
                  key={ct.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-5 text-xs font-bold text-slate-400">
                      {idx + 1}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {ct.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {ct.finish} • {formatMoney(ct.basePrice)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={savingOrder || idx === 0}
                      onClick={() => handleReorderCaseTypes(ct.id, -1)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={savingOrder || idx === caseTypes.length - 1}
                      onClick={() => handleReorderCaseTypes(ct.id, 1)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
