import { useLocation, useNavigate } from 'react-router-dom';
import { Check, Palette, Shield, ShoppingBag, Smartphone, Tag } from 'lucide-react';
import { useSelection } from '../../context/SelectionContext.jsx';

export default function SelectionProgress() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    brand,
    phoneModel,
    caseType,
    blankColor,
    designSource,
    designTemplate,
    uploadedAsset,
    customText,
    hasDesignSelected,
    submittedOrder,
  } = useSelection();

  if (submittedOrder) return null;

  const steps = [
    {
      id: 'brand',
      label: '1. Brand',
      sublabel: brand?.name || 'Choose brand',
      path: '/brands',
      icon: Tag,
      completed: Boolean(brand),
      accessible: true,
    },
    {
      id: 'model',
      label: '2. Phone',
      sublabel: phoneModel?.name || 'Choose model',
      path: '/models',
      icon: Smartphone,
      completed: Boolean(phoneModel),
      accessible: true,
    },
    {
      id: 'case',
      label: '3. Case',
      sublabel: caseType ? `${caseType.name} (${blankColor})` : 'Choose case',
      path: '/case-types',
      icon: Shield,
      completed: Boolean(caseType),
      accessible: Boolean(phoneModel),
    },
    {
      id: 'design',
      label: '4. Design',
      sublabel:
        designSource === 'CATALOG'
          ? designTemplate?.title || 'Pick artwork'
          : designSource === 'CUSTOMER_UPLOAD'
            ? uploadedAsset?.originalName || 'Your photo'
            : customText.trim() || 'Custom text',
      path: '/designs',
      icon: Palette,
      completed: hasDesignSelected,
      accessible: Boolean(phoneModel && caseType),
    },
    {
      id: 'summary',
      label: '5. Review',
      sublabel: 'Confirm & print',
      path: '/summary',
      icon: ShoppingBag,
      completed: false,
      accessible: Boolean(phoneModel && caseType && hasDesignSelected),
    },
  ];

  const getActiveIndex = () => {
    const p = location.pathname;
    if (p.startsWith('/brands')) return 0;
    if (p.startsWith('/models')) return 1;
    if (p.startsWith('/case-types')) return 2;
    if (p.startsWith('/designs')) return 3;
    if (p.startsWith('/summary')) return 4;
    return -1;
  };

  const activeIndex = getActiveIndex();

  return (
    <div className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
          {steps.map((step, idx) => {
            const Icon = step.icon;
            const isActive = idx === activeIndex;
            const isDone = step.completed && !isActive;

            return (
              <button
                key={step.id}
                type="button"
                disabled={!step.accessible}
                onClick={() => step.accessible && navigate(step.path)}
                className={`touch-card flex min-w-[145px] flex-1 items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left ${
                  isActive
                    ? 'border-brand-500 bg-brand-50 text-brand-900 shadow-sm ring-2 ring-brand-500/20'
                    : isDone
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-50'
                      : step.accessible
                        ? 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                        : 'cursor-not-allowed border-slate-100 bg-slate-50/40 text-slate-400 opacity-65'
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isActive
                      ? 'bg-brand-600 text-white'
                      : isDone
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white text-slate-500 ring-1 ring-slate-200'
                  }`}
                >
                  {isDone ? (
                    <Check className="h-4 w-4 stroke-[2.5]" />
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold uppercase tracking-wide">
                    {step.label}
                  </p>
                  <p className="truncate text-xs opacity-80">{step.sublabel}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
