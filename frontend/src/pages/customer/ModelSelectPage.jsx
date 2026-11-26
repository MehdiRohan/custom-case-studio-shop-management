import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Smartphone, Star } from 'lucide-react';
import { customerApi } from '../../api/customerApi.js';
import { CardGridSkeleton } from '../../components/common/SkeletonLoader.jsx';
import PriceSummaryBar from '../../components/customer/PriceSummaryBar.jsx';
import TouchSearchBar from '../../components/customer/TouchSearchBar.jsx';
import { useSelection } from '../../context/SelectionContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getErrorMessage } from '../../utils/format.js';

export default function ModelSelectPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const {
    brand: selectedBrand,
    phoneModel: selectedModel,
    selectBrand,
    selectPhoneModel,
    catalogVersion,
  } = useSelection();

  const [models, setModels] = useState([]);
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeBrandId, setActiveBrandId] = useState(
    selectedBrand?.id ? String(selectedBrand.id) : ''
  );
  const [popularOnly, setPopularOnly] = useState(false);

  useEffect(() => {
    setActiveBrandId(selectedBrand?.id ? String(selectedBrand.id) : '');
  }, [selectedBrand]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [modelsRes, brandsRes] = await Promise.all([
        customerApi.listModels(),
        customerApi.listBrands(),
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
    loadData();
  }, [loadData, catalogVersion]);

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return models.filter((model) => {
      if (activeBrandId && String(model.brandId) !== activeBrandId) {
        return false;
      }
      if (popularOnly && !model.isPopular) return false;
      if (!q) return true;

      return (
        model.name.toLowerCase().includes(q) ||
        (model.modelCode || '').toLowerCase().includes(q) ||
        (model.brand?.name || '').toLowerCase().includes(q)
      );
    });
  }, [models, activeBrandId, popularOnly, search]);

  const handleSelectModel = (model) => {
    selectPhoneModel(model);
    navigate('/case-types');
  };

  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div>
          <p className="text-sm font-bold uppercase tracking-wider text-brand-600">
            Step 2 of 5
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900">
            Choose Your Phone Model
          </h1>
          <p className="mt-1 text-base text-slate-500">
            Search by model name or number (e.g. &quot;iPhone 16&quot;, &quot;S25 Ultra&quot;, &quot;A55&quot;)
          </p>
        </div>

        {/* Big Touch Search + Brand Filter Chips */}
        <div className="space-y-3">
          <TouchSearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search phone model or code..."
          />

          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setActiveBrandId('');
                selectBrand(null);
              }}
              className={`touch-card shrink-0 rounded-2xl px-4 py-2.5 text-sm font-bold ${
                activeBrandId === ''
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              All Brands
            </button>

            {brands.map((brand) => (
              <button
                key={brand.id}
                type="button"
                onClick={() => {
                  setActiveBrandId(String(brand.id));
                  selectBrand(brand);
                }}
                className={`touch-card shrink-0 rounded-2xl px-4 py-2.5 text-sm font-bold ${
                  activeBrandId === String(brand.id)
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {brand.name}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setPopularOnly((v) => !v)}
              className={`touch-card inline-flex shrink-0 items-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm font-bold ${
                popularOnly
                  ? 'bg-amber-500 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Star className="h-4 w-4" />
              Popular
            </button>
          </div>
        </div>

        {/* Models Grid */}
        {loading ? (
          <CardGridSkeleton count={9} cardHeightClass="h-28" />
        ) : filteredModels.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center">
            <Smartphone className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-lg font-bold text-slate-800">
              No matching phone models found
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Try clearing the search text or switching to &quot;All Brands&quot;.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setActiveBrandId('');
                setPopularOnly(false);
              }}
              className="touch-card mt-4 rounded-2xl bg-brand-600 px-5 py-3 text-sm font-bold text-white"
            >
              Show All Models
            </button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredModels.map((model) => {
              const isSelected = selectedModel?.id === model.id;
              const stockCount = model._count?.caseStocks ?? 0;

              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => handleSelectModel(model)}
                  className={`touch-card relative flex min-h-[112px] items-center gap-4 rounded-3xl border-2 p-5 text-left shadow-sm ${
                    isSelected
                      ? 'border-brand-600 bg-brand-50/70 ring-4 ring-brand-500/15'
                      : 'border-slate-200 bg-white hover:border-brand-400 hover:shadow-md'
                  }`}
                >
                  <div
                    className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${
                      isSelected
                        ? 'bg-brand-600 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {isSelected ? (
                      <Check className="h-7 w-7" />
                    ) : (
                      <Smartphone className="h-7 w-7" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-brand-600">
                        {model.brand?.name}
                      </span>
                      {model.isPopular && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-500" />
                          Popular
                        </span>
                      )}
                    </div>

                    <h2 className="truncate text-lg font-extrabold text-slate-900">
                      {model.name}
                    </h2>

                    <p className="mt-0.5 text-xs text-slate-500">
                      {model.modelCode ? `${model.modelCode} • ` : ''}
                      {stockCount > 0
                        ? `${stockCount} case option(s) ready`
                        : 'Check availability'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <PriceSummaryBar
        onBack={() => navigate('/brands')}
        backLabel="Brands"
        title={
          selectedModel
            ? `${selectedModel.brand?.name || ''} ${selectedModel.name}`
            : 'No model selected'
        }
        subtitle="Tap a phone model card above to proceed"
        onNext={selectedModel ? () => navigate('/case-types') : undefined}
        nextLabel="Choose Case Type"
      />
    </div>
  );
}
