import { Loader2 } from 'lucide-react';

const COLOR_CLASSES = {
  indigo: 'bg-brand-600 focus:ring-brand-500',
  emerald: 'bg-emerald-600 focus:ring-emerald-500',
  amber: 'bg-amber-500 focus:ring-amber-400',
};

const SIZE_MAP = {
  sm: {
    track: 'h-5 w-9',
    thumb: 'h-3.5 w-3.5',
    translate: 'translate-x-4',
  },
  md: {
    track: 'h-6 w-11',
    thumb: 'h-4 w-4',
    translate: 'translate-x-5',
  },
};

export default function ToggleSwitch({
  checked = false,
  onChange,
  disabled = false,
  loading = false,
  label,
  description,
  size = 'md',
  color = 'emerald',
  id,
}) {
  const isDisabled = disabled || loading;
  const sizing = SIZE_MAP[size] || SIZE_MAP.md;
  const activeColor = COLOR_CLASSES[color] || COLOR_CLASSES.emerald;

  const handleToggle = (event) => {
    event.stopPropagation();
    if (isDisabled || typeof onChange !== 'function') return;
    onChange(!checked);
  };

  const button = (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={label || 'Toggle switch'}
      disabled={isDisabled}
      onClick={handleToggle}
      className={`relative inline-flex shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 ${
        sizing.track
      } ${checked ? activeColor : 'bg-slate-300 focus:ring-slate-400'} ${
        isDisabled ? 'cursor-not-allowed opacity-60' : ''
      }`}
    >
      <span
        className={`pointer-events-none inline-flex items-center justify-center rounded-full bg-white shadow-sm ring-0 transition-transform duration-200 ${
          sizing.thumb
        } ${checked ? sizing.translate : 'translate-x-0.5'}`}
      >
        {loading && (
          <Loader2 className="h-2.5 w-2.5 animate-spin text-slate-500" />
        )}
      </span>
    </button>
  );

  if (!label && !description) {
    return button;
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        {label && (
          <label
            htmlFor={id}
            onClick={(e) => {
              if (!id) handleToggle(e);
            }}
            className="block cursor-pointer text-sm font-medium text-slate-800"
          >
            {label}
          </label>
        )}
        {description && (
          <p className="text-xs text-slate-500">{description}</p>
        )}
      </div>
      {button}
    </div>
  );
}
