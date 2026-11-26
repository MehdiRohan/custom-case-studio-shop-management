import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useOutlet } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import {
  RotateCcw,
  Search,
  Smartphone,
  Wifi,
  WifiOff,
} from 'lucide-react';
import PageTransition from '../components/common/PageTransition.jsx';
import OrderLookupModal from '../components/customer/OrderLookupModal.jsx';
import SelectionProgress from '../components/customer/SelectionProgress.jsx';
import { useSelection } from '../context/SelectionContext.jsx';
import { useSocket } from '../hooks/useSocket.js';

export default function CustomerLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const outlet = useOutlet();
  const {
    stationCode,
    hasStartedSelection,
    submittedOrder,
    resetSelection,
    bumpCatalogVersion,
    setIsSynced,
  } = useSelection();

  const [lookupOpen, setLookupOpen] = useState(false);

  const clearServiceWorkerCatalogCache = useCallback(() => {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_CATALOG_CACHE' });
    }
  }, []);

  const handleCatalogUpdated = useCallback(() => {
    clearServiceWorkerCatalogCache();
    bumpCatalogVersion();
  }, [bumpCatalogVersion, clearServiceWorkerCatalogCache]);

  const handleStockUpdated = useCallback(() => {
    clearServiceWorkerCatalogCache();
    bumpCatalogVersion();
  }, [bumpCatalogVersion, clearServiceWorkerCatalogCache]);

  const handleOrderStatusChanged = useCallback((payload) => {
    window.dispatchEvent(
      new CustomEvent('kiosk:order_status_changed', { detail: payload })
    );
  }, []);

  const { isConnected, joinOrderRoom, leaveOrderRoom } = useSocket({
    stationCode,
    role: 'KIOSK_TABLET',
    name: `Tablet Kiosk (${stationCode})`,
    enabled: true,
    onCatalogUpdated: handleCatalogUpdated,
    onStockUpdated: handleStockUpdated,
    onOrderStatusChanged: handleOrderStatusChanged,
  });

  useEffect(() => {
    setIsSynced(isConnected);
  }, [isConnected, setIsSynced]);

  useEffect(() => {
    const orderId = submittedOrder?.id;
    if (!isConnected || !orderId) return undefined;
    joinOrderRoom(orderId);
    return () => leaveOrderRoom(orderId);
  }, [isConnected, submittedOrder?.id, joinOrderRoom, leaveOrderRoom]);

  const handleStartOver = () => {
    resetSelection();
    navigate('/');
  };

  const isHomePage = location.pathname === '/';

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      {/* Touch-Friendly Kiosk Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            to="/"
            className="touch-card flex items-center gap-3 rounded-2xl py-1 pr-2"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-sm">
              <Smartphone className="h-6 w-6" />
            </div>
            <div>
              <p className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                Custom Case Studio
              </p>
              <p className="hidden text-xs font-medium text-slate-500 sm:block">
                Design your custom phone case in minutes
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <span
              className={`hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold sm:inline-flex ${
                isConnected
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {isConnected ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              {isConnected ? 'Live Sync' : 'Offline'}
            </span>

            <button
              type="button"
              onClick={() => setLookupOpen(true)}
              className="touch-card inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <Search className="h-4 w-4 text-brand-600" />
              <span className="hidden sm:inline">Track Order</span>
            </button>

            {(hasStartedSelection || submittedOrder) && (
              <button
                type="button"
                onClick={handleStartOver}
                className="touch-card inline-flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Start Over</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Step Progress Bar (hidden on welcome HomePage) */}
      {!isHomePage && <SelectionProgress />}

      {/* Main Content with Framer Motion Step Transition */}
      <main className="flex flex-1 flex-col overflow-x-clip">
        <AnimatePresence mode="wait" initial={false}>
          <PageTransition key={location.pathname}>
            {outlet}
          </PageTransition>
        </AnimatePresence>
      </main>

      <OrderLookupModal
        isOpen={lookupOpen}
        onClose={() => setLookupOpen(false)}
      />
    </div>
  );
}
