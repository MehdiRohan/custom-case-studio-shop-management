import { Search, X } from 'lucide-react';

export default function TouchSearchBar({
  value = '',
  onChange,
  placeholder = 'Search...',
  autoFocus = false,
}) {
  return (
    <div className="relative w-full">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
      <input
        type="text"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        className="h-14 w-full rounded-2xl border-2 border-slate-200 bg-white pl-12 pr-12 text-base font-medium text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange?.('')}
          aria-label="Clear search"
          className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
        >
          <X className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}
