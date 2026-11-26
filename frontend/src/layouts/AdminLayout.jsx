import { useCallback, useState } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { Menu } from 'lucide-react';
import Sidebar from '../components/admin/Sidebar.jsx';
import PageTransition from '../components/common/PageTransition.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../hooks/useSocket.js';

export default function AdminLayout() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const outlet = useOutlet();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const handleCatalogEvent = useCallback((payload) => {
    window.dispatchEvent(new CustomEvent('shop:catalog_updated', { detail: payload }));
  }, []);

  const handleStockEvent = useCallback((payload) => {
    window.dispatchEvent(new CustomEvent('shop:stock_updated', { detail: payload }));
  }, []);

  const handleOrderEvent = useCallback((payload) => {
    window.dispatchEvent(new CustomEvent('shop:order_updated', { detail: payload }));
  }, []);

  const { isConnected } = useSocket({
    enabled: isAuthenticated,
    onCatalogUpdated: handleCatalogEvent,
    onStockUpdated: handleStockEvent,
    onOrderCreated: handleOrderEvent,
    onOrderStatusChanged: handleOrderEvent,
  });

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        isConnected={isConnected}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Mobile Bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
            <span className="text-sm font-semibold text-slate-900">
              Case Studio Admin
            </span>
          </button>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
              isConnected
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isConnected ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            {isConnected ? 'Synced' : 'Offline'}
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <AnimatePresence mode="wait" initial={false}>
              <PageTransition key={location.pathname} variant="fade" className="w-full">
                {outlet}
              </PageTransition>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  );
}
