import { useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Loader2, Printer, Search, X } from 'lucide-react';
import { customerApi } from '../../api/customerApi.js';
import { formatMoney, getErrorMessage } from '../../utils/format.js';

const STATUS_BADGES = {
  DRAFT: { label: 'Draft', color: 'bg-slate-100 text-slate-700', icon: Clock },
  PENDING: { label: 'Waiting at Counter', color: 'bg-amber-100 text-amber-800', icon: Clock },
  CONFIRMED: { label: 'Confirmed', color: 'bg-indigo-100 text-indigo-800', icon: CheckCircle2 },
  PRINTING: { label: 'Printing Now', color: 'bg-purple-100 text-purple-800', icon: Printer },
  READY: { label: 'Ready for Pickup!', color: 'bg-emerald-100 text-emerald-800', icon: CheckCircle2 },
  COMPLETED: { label: 'Picked Up', color: 'bg-emerald-100 text-emerald-800', icon: CheckCircle2 },
  CANCELLED: { label: 'Cancelled', color: 'bg-rose-100 text-rose-800', icon: AlertCircle },
};

export default function OrderLookupModal({ isOpen, onClose }) {
  const [orderCode, setOrderCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState(null);

  if (!isOpen) return null;

  const handleLookup = async (event) => {
    event.preventDefault();
    const trimmed = orderCode.trim().toUpperCase();
    if (!trimmed) return;

    setError('');
    setLoading(true);
    try {
      const res = await customerApi.getSelection(trimmed);
      setOrder(res.data);
    } catch (err) {
      setOrder(null);
      setError(getErrorMessage(err, 'Order not found. Please check your ticket code.'));
    } finally {
      setLoading(false);
    }
  };

  const badge = order ? STATUS_BADGES[order.status] || STATUS_BADGES.PENDING : null;
  const BadgeIcon = badge?.icon || Clock;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Track Your Order
            </h2>
            <p className="text-sm text-slate-500">
              Enter your order code (e.g. CS-20261125-0001)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <form onSubmit={handleLookup} className="flex gap-2">
            <input
              type="text"
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
              placeholder="CS-YYYYMMDD-0001"
              className="h-14 flex-1 rounded-2xl border-2 border-slate-200 px-4 font-mono text-base font-semibold uppercase focus:border-brand-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !orderCode.trim()}
              className="touch-card inline-flex items-center gap-2 rounded-2xl bg-brand-600 px-5 py-3 text-base font-bold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Search className="h-5 w-5" />
              )}
              <span>Check</span>
            </button>
          </form>

          {error && (
            <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {order && badge && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-base font-extrabold text-slate-900">
                  {order.orderCode}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${badge.color}`}
                >
                  <BadgeIcon className="h-3.5 w-3.5" />
                  {badge.label}
                </span>
              </div>

              <div className="divide-y divide-slate-200 rounded-xl bg-white px-3">
                {(order.items || []).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {item.phoneModel?.brand?.name} {item.phoneModel?.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.caseType?.name} • {item.blankColor} × {item.quantity}
                      </p>
                    </div>
                    <span className="font-bold text-slate-900">
                      {formatMoney(item.lineTotal)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1 text-sm font-bold text-slate-900">
                <span>Total</span>
                <span>{formatMoney(order.totalAmount)}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
