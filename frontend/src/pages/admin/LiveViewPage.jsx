import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  Monitor,
  Printer,
  Radio,
  RefreshCw,
  Search,
  Tablet,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { selectionsApi } from '../../api/adminApi.js';
import { resolveAssetUrl } from '../../api/client.js';
import FormModal from '../../components/admin/FormModal.jsx';
import LiveSelectionCard from '../../components/admin/LiveSelectionCard.jsx';
import { LiveQueueSkeleton } from '../../components/common/SkeletonLoader.jsx';
import CasePreviewCanvas from '../../components/customer/CasePreviewCanvas.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useSocket } from '../../hooks/useSocket.js';
import { useSocketStore } from '../../store/useSocketStore.js';
import { formatMoney, getErrorMessage } from '../../utils/format.js';

const STATUS_TABS = [
  { key: 'ACTIVE', label: 'All Active Queue' },
  { key: 'PENDING', label: 'Pending' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'PRINTING', label: 'Printing' },
  { key: 'READY', label: 'Ready' },
  { key: 'COMPLETED', label: 'Recent Completed' },
];

function playNotificationBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Ignore browser audio autoplay restrictions
  }
}

export default function LiveViewPage() {
  const toast = useToast();
  const [statusTab, setStatusTab] = useState('ACTIVE');
  const [search, setSearch] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [inspectedOrder, setInspectedOrder] = useState(null);

  const handleOrderCreated = useCallback(
    (payload) => {
      if (soundEnabled) {
        playNotificationBeep();
      }
      if (payload?.order?.orderCode) {
        toast.info(`New order received: ${payload.order.orderCode}`);
      }
    },
    [soundEnabled, toast]
  );

  const {
    isConnected,
    stations,
    liveOrders,
    liveDrafts,
    eventFeed,
    requestSnapshot,
    updateOrderStatusRealtime,
    clearEventFeed,
  } = useSocket({
    stationCode: 'PC-COUNTER-01',
    role: 'ADMIN_PC',
    name: 'Main Counter PC & Print Station',
    onOrderCreated: handleOrderCreated,
  });

  const handleRefreshSnapshot = useCallback(async () => {
    setRefreshing(true);
    try {
      await requestSnapshot();
    } catch {
      try {
        const res = await selectionsApi.queue();
        useSocketStore.setState({ liveOrders: res.data || [] });
      } catch (err) {
        toast.error(getErrorMessage(err, 'Failed to refresh live queue'));
      }
    } finally {
      setRefreshing(false);
    }
  }, [requestSnapshot, toast]);

  useEffect(() => {
    if (isConnected) {
      requestSnapshot().catch(() => {});
    }
  }, [isConnected, requestSnapshot]);

  const counts = useMemo(() => {
    const map = {
      ACTIVE: 0,
      PENDING: 0,
      CONFIRMED: 0,
      PRINTING: 0,
      READY: 0,
      COMPLETED: 0,
    };

    for (const order of liveOrders) {
      if (map[order.status] !== undefined) {
        map[order.status] += 1;
      }
      if (['PENDING', 'CONFIRMED', 'PRINTING', 'READY'].includes(order.status)) {
        map.ACTIVE += 1;
      }
    }

    return map;
  }, [liveOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();

    return liveOrders
      .filter((order) => {
        if (statusTab === 'ACTIVE') {
          if (
            !['PENDING', 'CONFIRMED', 'PRINTING', 'READY'].includes(
              order.status
            )
          ) {
            return false;
          }
        } else if (order.status !== statusTab) {
          return false;
        }

        if (!q) return true;
        return (
          order.orderCode.toLowerCase().includes(q) ||
          (order.customerName || '').toLowerCase().includes(q) ||
          (order.customerPhone || '').toLowerCase().includes(q) ||
          (order.items || []).some((i) =>
            (i.phoneModel?.name || '').toLowerCase().includes(q)
          )
        );
      })
      .sort((a, b) => {
        if (a.priority === 'EXPRESS' && b.priority !== 'EXPRESS') return -1;
        if (b.priority === 'EXPRESS' && a.priority !== 'EXPRESS') return 1;
        return new Date(a.createdAt) - new Date(b.createdAt);
      });
  }, [liveOrders, statusTab, search]);

  const handleStatusChange = async (orderId, nextStatus) => {
    setUpdatingOrderId(orderId);
    try {
      if (isConnected) {
        await updateOrderStatusRealtime({
          orderId,
          status: nextStatus,
          cancelReason:
            nextStatus === 'CANCELLED' ? 'Cancelled by counter operator' : undefined,
        });
      } else {
        const res = await selectionsApi.updateStatus(orderId, {
          status: nextStatus,
        });
        useSocketStore.setState((prev) => ({
          liveOrders: prev.liveOrders.map((o) =>
            o.id === orderId ? res.data : o
          ),
        }));
      }
      toast.success(`Order updated to ${nextStatus}`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update order status'));
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const activeDraftList = Object.values(liveDrafts || {});

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900">
              Live Counter &amp; Print Monitor
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                isConnected
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              <Radio
                className={`h-3.5 w-3.5 ${isConnected ? 'animate-pulse' : ''}`}
              />
              {isConnected ? 'Socket.io Live' : 'Reconnecting'}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Real-time Samsung Tab drafts, incoming selections, and print status synchronization.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              soundEnabled
                ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
            <span>{soundEnabled ? 'Sound On' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={handleRefreshSnapshot}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
            />
            Sync Now
          </button>
        </div>
      </div>

      {/* Connected Devices + Live Tablet Activity */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              Local Network Stations ({stations.length})
            </h2>
            <span className="text-xs text-slate-400">PC &amp; Samsung Tab</span>
          </div>

          {stations.length === 0 ? (
            <p className="text-xs text-slate-500">
              No registered stations yet. Open the customer UI on the Samsung Tab to connect.
            </p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {stations.map((st) => {
                const draft = liveDrafts?.[st.stationCode];
                const isTablet = st.role === 'KIOSK_TABLET';

                return (
                  <div
                    key={st.id || st.stationCode}
                    className={`rounded-xl border p-3 ${
                      st.isOnline
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : 'border-slate-200 bg-slate-50/60 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {isTablet ? (
                          <Tablet className="h-4 w-4 text-brand-600" />
                        ) : (
                          <Monitor className="h-4 w-4 text-slate-700" />
                        )}
                        <span className="text-xs font-extrabold text-slate-900">
                          {st.stationCode}
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                          st.isOnline ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {st.isOnline ? (
                          <Wifi className="h-3 w-3" />
                        ) : (
                          <WifiOff className="h-3 w-3" />
                        )}
                        {st.isOnline ? 'Online' : 'Offline'}
                      </span>
                    </div>

                    <p className="mt-1 truncate text-xs text-slate-500">
                      {st.name} {st.ipAddress ? `• ${st.ipAddress}` : ''}
                    </p>

                    {draft?.draft && (
                      <div className="mt-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-brand-800 ring-1 ring-brand-200">
                        <span className="font-bold uppercase">Live Draft:</span>{' '}
                        {[
                          draft.draft.brandName,
                          draft.draft.modelName,
                          draft.draft.caseTypeName,
                          draft.draft.designTitle,
                        ]
                          .filter(Boolean)
                          .join(' → ') || draft.step}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Activity Feed */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-brand-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Real-Time Event Log
              </h2>
            </div>
            {eventFeed.length > 0 && (
              <button
                type="button"
                onClick={clearEventFeed}
                className="text-xs font-medium text-slate-400 hover:text-slate-700"
              >
                Clear
              </button>
            )}
          </div>

          {eventFeed.length === 0 && activeDraftList.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              Waiting for live kiosk or counter events...
            </p>
          ) : (
            <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {eventFeed.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5"
                >
                  <span className="text-slate-700">{ev.message}</span>
                  <span className="shrink-0 font-mono text-[10px] text-slate-400">
                    {new Date(ev.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Status Filter Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_TABS.map((tab) => {
            const active = statusTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusTab(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                  }`}
                >
                  {counts[tab.key] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter ticket or phone..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Live Selection Cards Grid */}
      {refreshing && filteredOrders.length === 0 ? (
        <LiveQueueSkeleton count={3} />
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
          <Printer className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-base font-bold text-slate-800">
            No orders in this queue view
          </p>
          <p className="mt-1 text-sm text-slate-500">
            New customer submissions from the Samsung Tab appear here instantly.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredOrders.map((order) => (
            <LiveSelectionCard
              key={order.id}
              order={order}
              isUpdating={updatingOrderId === order.id}
              onStatusChange={handleStatusChange}
              onInspect={(selected) => setInspectedOrder(selected)}
            />
          ))}
        </div>
      )}

      {/* Print Operator Inspection Modal */}
      <FormModal
        isOpen={Boolean(inspectedOrder)}
        onClose={() => setInspectedOrder(null)}
        title={`Print Inspection: ${inspectedOrder?.orderCode || ''}`}
        subtitle="Full artwork details, customization coordinates, and downloadable print file."
        hideFooter
        size="lg"
      >
        {inspectedOrder && (
          <div className="space-y-4">
            {(inspectedOrder.items || []).map((item) => {
              const assetUrl =
                item.printFileUrl ||
                item.uploadedAsset?.publicUrl ||
                item.designTemplate?.imageUrl ||
                '';

              return (
                <div
                  key={item.id}
                  className="grid items-center gap-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12"
                >
                  <div className="flex justify-center sm:col-span-5">
                    <CasePreviewCanvas
                      phoneModel={item.phoneModel}
                      caseType={item.caseType}
                      blankColor={item.blankColor}
                      imageUrl={assetUrl}
                      customText={item.customText || ''}
                      customization={item.customizationJson || {}}
                      size="sm"
                    />
                  </div>

                  <div className="space-y-3 sm:col-span-7">
                    <div>
                      <p className="text-base font-bold text-slate-900">
                        {item.phoneModel?.brand?.name} {item.phoneModel?.name}
                      </p>
                      <p className="text-xs text-slate-600">
                        {item.caseType?.name} • {item.blankColor} • Qty{' '}
                        {item.quantity} ({formatMoney(item.lineTotal)})
                      </p>
                    </div>

                    {item.customizationJson && (
                      <div className="rounded-xl bg-white p-3 font-mono text-xs text-slate-700 ring-1 ring-slate-200">
                        <p>Scale: {item.customizationJson.scale ?? 1}x</p>
                        <p>
                          Offset: X={item.customizationJson.offsetX ?? 0}, Y=
                          {item.customizationJson.offsetY ?? 0}
                        </p>
                        <p>Rotation: {item.customizationJson.rotation ?? 0}°</p>
                        <p>Filter: {item.customizationJson.filter ?? 'none'}</p>
                        <p>
                          Bg: {item.customizationJson.backgroundColor ?? '#0f172a'}
                        </p>
                      </div>
                    )}

                    {assetUrl && (
                      <a
                        href={resolveAssetUrl(assetUrl)}
                        target="_blank"
                        rel="noreferrer"
                        download
                        className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white hover:bg-brand-700"
                      >
                        <Download className="h-4 w-4" />
                        Open / Download Full-Res Artwork
                      </a>
                    )}
                  </div>
                </div>
              );
            })}

            <div className="flex items-center justify-end gap-2 pt-2">
              {inspectedOrder.status !== 'COMPLETED' &&
                inspectedOrder.status !== 'CANCELLED' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const next =
                        inspectedOrder.status === 'PENDING' ||
                        inspectedOrder.status === 'CONFIRMED'
                          ? 'PRINTING'
                          : inspectedOrder.status === 'PRINTING'
                            ? 'READY'
                            : 'COMPLETED';
                      await handleStatusChange(inspectedOrder.id, next);
                      setInspectedOrder(null);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Advance Order Status
                  </button>
                )}
            </div>
          </div>
        )}
      </FormModal>
    </div>
  );
}
