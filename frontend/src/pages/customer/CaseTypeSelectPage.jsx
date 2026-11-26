import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Magnet,
  Shield,
  Smartphone,
} from 'lucide-react';
import { customerApi } from '../../api/customerApi.js';
import { CardGridSkeleton } from '../../components/common/SkeletonLoader.jsx';
import PriceSummaryBar from '../../components/customer/PriceSummaryBar.jsx';
import { useSelection } from '../../context/SelectionContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatMoney, getErrorMessage } from '../../utils/format.js';

const COLOR_DOT_CLASSES = {
  black: 'bg-slate-900',
  white: 'bg-white border-slate-300',
  clear: 'bg-sky-100 border-sky-300',
  smoke: 'bg-slate-500',
  blue: 'bg-blue-600',
  pink: 'bg-pink-400',
  green: 'bg-emerald-600',
  red: 'bg-rose-600',
};

export default function CaseTypeSelectPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const {
    phoneModel,
    caseType: selectedCaseType,
    blankColor: selectedColor,
    hasDesignSelected,
    pricing,
    catalogVersion,
    selectCaseType,
  } = useSelection();

  const [caseOptions, setCaseOptions] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadAvailability = useCallback(async () => {
    if (!phoneModel?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const res = await customerApi.getModelAvailability(phoneModel.id);
      setCaseOptions(res.data?.caseOptions || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load available cases'));
    } finally {
      setLoading(false);
    }
  }, [phoneModel?.id, toast]);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability, catalogVersion]);

  if (!phoneModel) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-12 text-center">
        <Smartphone className="h-14 w-14 text-slate-300" />
        <h1 className="mt-4 text-2xl font-extrabold text-slate-900">
          Choose a Phone Model First
        </h1>
        <p className="mt-2 text-base text-slate-500">
          Pick your phone model so we can show only compatible in-stock cases.
        </p>
        <button
          type="button"
          onClick={() => navigate('/models')}
          className="touch-card mt-6 rounded-2xl bg-brand-600 px-7 py-4 text-base font-bold text-white shadow-md"
        >
          Select Phone Model
        </button>
      </div>
    );
  }

  const handleChooseOption = (option, preferredVariant = null) => {
    const availableVariants = option.variants.filter(
      (v) => v.isAvailable && v.stockQty > 0
    );
    const chosenVariant = preferredVariant || availableVariants[0];
    if (!chosenVariant) return;

    selectCaseType(
      option.caseType,
      chosenVariant.blankColor,
      chosenVariant.effectivePrice
    );
  };

  const handleContinue = () => {
    if (!selectedCaseType) return;
    navigate(hasDesignSelected ? '/summary' : '/designs');
  };

  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div>
          <p className="text-sm font-bold uppercase tracking-wider text-brand-600">
            Step 3 of 5
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900">
            Choose Case Style for {phoneModel.name}
          </h1>
          <p className="mt-1 text-base text-slate-500">
            All options below reflect live shop inventory for your phone model
          </p>
        </div>

        {loading ? (
          <CardGridSkeleton
            count={4}
            columnsClass="grid gap-5 md:grid-cols-2"
            cardHeightClass="h-52"
          />
        ) : caseOptions.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center">
            <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
            <p className="mt-3 text-lg font-bold text-slate-900">
              No blank cases are currently configured for {phoneModel.name}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Please ask a counter staff member or choose another phone model.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {caseOptions.map((option) => {
              const ct = option.caseType;
              const isSelectedCase = selectedCaseType?.id === ct.id;
              const availableVariants = option.variants.filter(
                (v) => v.isAvailable && v.stockQty > 0
              );
              const isOut = !option.inStock || availableVariants.length === 0;
              const isLow =
                !isOut &&
                availableVariants.every((v) => v.stockQty <= v.lowStockAlert);

              const activeVariant =
                (isSelectedCase &&
                  option.variants.find((v) => v.blankColor === selectedColor)) ||
                availableVariants[0] ||
                option.variants[0];

              const displayPrice =
                Number(activeVariant?.effectivePrice ?? ct.basePrice) +
                Number(ct.printSetupFee ?? 0);

              return (
                <div
                  key={ct.id}
                  role="button"
                  tabIndex={isOut ? -1 : 0}
                  onClick={() => !isOut && handleChooseOption(option)}
                  onKeyDown={(e) => {
                    if (!isOut && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      handleChooseOption(option);
                    }
                  }}
                  className={`touch-card relative flex flex-col justify-between rounded-3xl border-2 p-6 text-left shadow-sm ${
                    isOut
                      ? 'cursor-not-allowed border-slate-200 bg-slate-100/80 opacity-60'
                      : isSelectedCase
                        ? 'border-brand-600 bg-brand-50/60 ring-4 ring-brand-500/15'
                        : 'cursor-pointer border-slate-200 bg-white hover:border-brand-400 hover:shadow-md'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                            isSelectedCase
                              ? 'bg-brand-600 text-white'
                              : 'bg-indigo-50 text-brand-600'
                          }`}
                        >
                          {isSelectedCase ? (
                            <Check className="h-6 w-6" />
                          ) : (
                            <Shield className="h-6 w-6" />
                          )}
                        </div>
                        <div>
                          <h2 className="text-xl font-extrabold text-slate-900">
                            {ct.name}
                          </h2>
                          <p className="text-xs font-semibold text-slate-500">
                            {ct.material}
                          </p>
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="text-2xl font-black text-slate-900">
                          {formatMoney(displayPrice)}
                        </p>
                        <span
                          className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            isOut
                              ? 'bg-rose-100 text-rose-700'
                              : isLow
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isOut
                            ? 'Out of Stock'
                            : isLow
                              ? `Low Stock (${option.totalStockQty} left)`
                              : 'In Stock'}
                        </span>
                      </div>
                    </div>

                    {ct.description && (
                      <p className="text-sm leading-relaxed text-slate-600">
                        {ct.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                        {ct.finish}
                      </span>
                      {ct.supportsMagSafe && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-sky-100 px-2.5 py-1 text-xs font-bold text-sky-800">
                          <Magnet className="h-3.5 w-3.5" />
                          MagSafe Compatible
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Color Swatch Picker */}
                  <div className="mt-5 border-t border-slate-200/80 pt-4">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                      Blank Case Color
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {option.variants.map((variant) => {
                        const variantUnavailable =
                          !variant.isAvailable || variant.stockQty <= 0;
                        const isChosenColor =
                          isSelectedCase && selectedColor === variant.blankColor;
                        const dotClass =
                          COLOR_DOT_CLASSES[variant.blankColor.toLowerCase()] ||
                          'bg-slate-400';

                        return (
                          <button
                            key={variant.id}
                            type="button"
                            disabled={variantUnavailable}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleChooseOption(option, variant);
                            }}
                            className={`touch-card inline-flex items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-xs font-bold ${
                              variantUnavailable
                                ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through'
                                : isChosenColor
                                  ? 'border-brand-600 bg-white text-brand-700 shadow-sm'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                            }`}
                          >
                            <span
                              className={`h-3.5 w-3.5 rounded-full border ${dotClass}`}
                            />
                            <span>{variant.blankColor}</span>
                            <span className="text-[10px] opacity-70">
                              ({variant.stockQty})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <PriceSummaryBar
        onBack={() => navigate('/models')}
        backLabel="Models"
        title={
          selectedCaseType
            ? `${selectedCaseType.name} (${selectedColor})`
            : 'Select a case style'
        }
        subtitle={`${phoneModel.brand?.name || ''} ${phoneModel.name}`}
        price={selectedCaseType ? pricing.estimatedTotal : null}
        onNext={handleContinue}
        nextLabel={hasDesignSelected ? 'Review Order' : 'Choose Design'}
        nextDisabled={!selectedCaseType}
      />
    </div>
  );
}
