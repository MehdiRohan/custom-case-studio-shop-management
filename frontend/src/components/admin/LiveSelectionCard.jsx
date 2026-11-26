import {
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  Printer,
  Smartphone,
  Sparkles,
  Tablet,
  XCircle,
  Zap,
} from 'lucide-react';
import LazyImage from '../common/LazyImage.jsx';
import { formatMoney } from '../../utils/format.js';

const STATUS_CONFIG = {
  PENDING: {
    label: 'Pending',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    primaryAction: { status: 'PRINTING', label: 'Start Printing', color: 'bg-purple-600 hover:bg-purple-700' },
    secondaryAction: { status: 'CONFIRMED', label: 'Confirm' },
  },
  CONFIRMED: {
    label: 'Confirmed',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    primaryAction: { status: 'PRINTING', label: 'Start Printing', color: 'bg-purple-600 hover:bg-purple-700' },
  },
  PRINTING: {
    label: 'Printing Now',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
    primaryAction: { status: 'READY', label: 'Mark Ready', color: 'bg-emerald-600 hover:bg-emerald-700' },
  },
  READY: {
    label: 'Ready for Pickup',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    primaryAction: { status: 'COMPLETED', label: 'Complete & Handover', color: 'bg-slate-900 hover:bg-slate-800' },
  },
  COMPLETED: {
    label: 'Completed',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  CANCELLED: {
    label: 'Cancelled',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
};

function formatElapsedTime(isoDate) {
  if (!isoDate) return '';
  const diffSeconds = Math.max(
    0,
    Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000)
  );
  if (diffSeconds < 60) return `${diffSeconds}s ago`;
  const mins = Math.floor(diffSeconds / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}

export default function LiveSelectionCard({
  order,
  isUpdating = false,
  onStatusChange,
  onInspect,
}) {
  const statusInfo = STATUS_CONFIG[order.status] || STATUS_CONFIG.PENDING;
  const isExpress = order.priority === 'EXPRESS';
  const canCancel = !['COMPLETED', 'CANCELLED'].includes(order.status);

  return (
    <div
      className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-sm transition-all ${
        isExpress && order.status !== 'COMPLETED'
          ? 'border-amber-300 ring-2 ring-amber-400/20'
          : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      {/* Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-base font-extrabold text-slate-900">
                {order.orderCode}
              </span>
              {isExpress && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-800">
                  <Zap className="h-3 w-3 fill-amber-500 text-amber-600" />
                  Express
                </span>
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {formatElapsedTime(order.createdAt)}
              </span>
              {order.stationId && (
                <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
                  <Tablet className="h-3 w-3" />
                  {order.stationId}
                </span>
              )}
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold ${statusInfo.badgeClass}`}
          >
            {order.status === 'PRINTING' && <Printer className="h-3.5 w-3.5" />}
            {order.status === 'READY' && <Sparkles className="h-3.5 w-3.5" />}
            {order.status === 'COMPLETED' && <CheckCircle2 className="h-3.5 w-3.5" />}
            {statusInfo.label}
          </span>
        </div>

        {/* Customer Name & Phone */}
        {(order.customerName || order.customerPhone) && (
          <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs">
            <span className="font-semibold text-slate-800">
              {order.customerName || 'Walk-in Customer'}
            </span>
            {order.customerPhone && (
              <span className="ml-2 text-slate-500">{order.customerPhone}</span>
            )}
          </div>
        )}

        {/* Order Items */}
        <div className="space-y-2">
          {(order.items || []).map((item) => {
            const thumb =
              item.previewImageUrl ||
              item.designTemplate?.thumbnailUrl ||
              item.designTemplate?.imageUrl ||
              item.uploadedAsset?.publicUrl;

            return (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-2.5"
              >
                <div className="flex h-14 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                  {thumb ? (
                    <LazyImage
                      src={thumb}
                      alt="Artwork preview"
                      wrapperClassName="h-full w-full"
                      className="h-full w-full object-cover"
                      fallback={<Smartphone className="h-5 w-5 text-slate-400" />}
                    />
                  ) : (
                    <Smartphone className="h-5 w-5 text-slate-400" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {item.phoneModel?.brand?.name} {item.phoneModel?.name}
                  </p>
                  <p className="truncate text-xs text-slate-600">
                    {item.caseType?.name} • {item.blankColor} × {item.quantity}
                  </p>
                  <p className="truncate text-[11px] font-medium text-brand-700">
                    {item.designSource === 'CATALOG'
                      ? item.designTemplate?.title || 'Catalog Design'
                      : item.designSource === 'CUSTOMER_UPLOAD'
                        ? `Photo: ${item.uploadedAsset?.originalName || 'Upload'}`
                        : `Text: "${item.customText || ''}"`}
                  </p>
                </div>

                <span className="text-sm font-extrabold text-slate-900">
                  {formatMoney(item.lineTotal)}
                </span>
              </div>
            );
          })}
        </div>

        {order.notes && (
          <p className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
            <strong>Note:</strong> {order.notes}
          </p>
        )}
      </div>

      {/* Footer Actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-black text-slate-900">
            {formatMoney(order.totalAmount)}
          </span>
          {onInspect && (
            <button
              type="button"
              onClick={() => onInspect(order)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <Eye className="h-3.5 w-3.5" />
              Inspect
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {statusInfo.secondaryAction && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() =>
                onStatusChange?.(order.id, statusInfo.secondaryAction.status)
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {statusInfo.secondaryAction.label}
            </button>
          )}

          {statusInfo.primaryAction && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() =>
                onStatusChange?.(order.id, statusInfo.primaryAction.status)
              }
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white shadow-sm disabled:opacity-50 ${statusInfo.primaryAction.color}`}
            >
              {isUpdating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{statusInfo.primaryAction.label}</span>
            </button>
          )}

          {canCancel && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onStatusChange?.(order.id, 'CANCELLED')}
              title="Cancel order & restore stock"
              className="rounded-xl border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
            >
              <XCircle className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
