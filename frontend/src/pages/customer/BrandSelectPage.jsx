import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Smartphone, Tag } from 'lucide-react';
import { customerApi } from '../../api/customerApi.js';
import LazyImage from '../../components/common/LazyImage.jsx';
import { CardGridSkeleton } from '../../components/common/SkeletonLoader.jsx';
import PriceSummaryBar from '../../components/customer/PriceSummaryBar.jsx';
import { useSelection } from '../../context/SelectionContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getErrorMessage } from '../../utils/format.js';

export default function BrandSelectPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { brand: selectedBrand, selectBrand, catalogVersion } = useSelection();

  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadBrands = useCallback(async () => {
    setLoading(true);
    try {
      const res = await customerApi.listBrands();
      setBrands(res.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load phone brands'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadBrands();
  }, [loadBrands, catalogVersion]);

  const handleSelectBrand = (brand) => {
    selectBrand(brand);
    navigate('/models');
  };

  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-brand-600">
              Step 1 of 5
            </p>
            <h1 className="mt-1 text-3xl font-extrabold text-slate-900">
              Select Your Phone Brand
            </h1>
            <p className="mt-1 text-base text-slate-500">
              Tap your phone manufacturer below to see compatible models
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/models')}
            className="touch-card inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <Smartphone className="h-4 w-4 text-brand-600" />
            <span>Search All Models Instead</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <CardGridSkeleton count={6} cardHeightClass="h-40" />
        ) : brands.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center">
            <Tag className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-lg font-bold text-slate-800">
              No brands available right now
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {brands.map((brand) => {
              const isSelected = selectedBrand?.id === brand.id;
              return (
                <button
                  key={brand.id}
                  type="button"
                  onClick={() => handleSelectBrand(brand)}
                  className={`touch-card relative flex min-h-[156px] flex-col items-center justify-center gap-3 rounded-3xl border-2 p-6 text-center shadow-sm ${
                    isSelected
                      ? 'border-brand-600 bg-brand-50/70 ring-4 ring-brand-500/15'
                      : 'border-slate-200 bg-white hover:border-brand-400 hover:shadow-md'
                  }`}
                >
                  {isSelected && (
                    <span className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-white">
                      <Check className="h-5 w-5" />
                    </span>
                  )}

                  <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-slate-100 p-2">
                    {brand.logoUrl ? (
                      <LazyImage
                        src={brand.logoUrl}
                        alt={brand.name}
                        wrapperClassName="h-full w-full"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="text-2xl font-black text-brand-600">
                        {brand.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>

                  <div>
                    <h2 className="text-xl font-extrabold text-slate-900">
                      {brand.name}
                    </h2>
                    <p className="mt-0.5 text-sm font-medium text-slate-500">
                      {brand._count?.models ?? 0} phone models
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <PriceSummaryBar
        onBack={() => navigate('/')}
        backLabel="Home"
        title={selectedBrand ? `Selected: ${selectedBrand.name}` : 'No brand selected'}
        subtitle="Or tap any brand card above to continue"
        onNext={selectedBrand ? () => navigate('/models') : undefined}
        nextLabel="Choose Model"
      />
    </div>
  );
}
