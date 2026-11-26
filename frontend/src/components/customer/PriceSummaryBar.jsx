import { ArrowLeft, ArrowRight } from 'lucide-react';
import { formatMoney } from '../../utils/format.js';

export default function PriceSummaryBar({
  title,
  subtitle,
  price,
  onBack,
  backLabel = 'Back',
  onNext,
  nextLabel = 'Continue',
  nextDisabled = false,
}) {
  return (
    <div className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="touch-card inline-flex h-14 items-center gap-2 rounded-2xl border-2 border-slate-200 bg-white px-5 py-3 text-base font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-5 w-5" />
              <span>{backLabel}</span>
            </button>
          )}
          <div className="min-w-0">
            {title && (
              <p className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {title}
              </p>
            )}
            {subtitle && (
              <p className="truncate text-xs text-slate-500 sm:text-sm">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4">
          {price !== undefined && price !== null && (
            <div className="text-right">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Estimated
              </p>
              <p className="text-xl font-extrabold text-slate-900">
                {formatMoney(price)}
              </p>
            </div>
          )}

          {onNext && (
            <button
              type="button"
              disabled={nextDisabled}
              onClick={onNext}
              className="touch-card inline-flex items-center gap-2 rounded-2xl bg-brand-600 px-7 py-3.5 text-base font-bold text-white shadow-md hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>{nextLabel}</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
