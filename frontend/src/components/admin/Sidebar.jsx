import { NavLink } from 'react-router-dom';
import {
  Boxes,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Palette,
  Radio,
  Shield,
  Smartphone,
  Star,
  Tag,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';

const NAV_GROUPS = [
  {
    title: 'Overview',
    items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/admin/live', label: 'Live Monitor', icon: Radio },
    ],
  },
  {
    title: 'Catalog Setup',
    items: [
      { to: '/admin/brands', label: 'Phone Brands', icon: Tag },
      { to: '/admin/models', label: 'Phone Models', icon: Smartphone },
      { to: '/admin/case-types', label: 'Case Types', icon: Shield },
    ],
  },
  {
    title: 'Inventory & Kiosk',
    items: [
      { to: '/admin/availability', label: 'Availability', icon: Boxes },
      { to: '/admin/designs', label: 'Designs', icon: Palette },
      { to: '/admin/featured', label: 'Featured & Order', icon: Star },
    ],
  },
];

export default function Sidebar({
  isOpen = false,
  onClose,
  isCollapsed = false,
  onToggleCollapse,
  isConnected = false,
}) {
  const { user, logout } = useAuth();

  return (
    <>
      {/* Mobile / Tablet Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-white transition-all duration-200 lg:static ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${isCollapsed ? 'w-20' : 'w-64'}`}
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <Smartphone className="h-5 w-5" />
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">
                  Case Studio
                </p>
                <p className="truncate text-[11px] font-medium text-slate-500">
                  Shop Admin Counter
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>

          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 lg:inline-flex"
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {isCollapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              {!isCollapsed && (
                <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.title}
                </p>
              )}
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={onClose}
                      title={isCollapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-brand-50 text-brand-700'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        } ${isCollapsed ? 'justify-center' : ''}`
                      }
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      {!isCollapsed && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Live Sync Status & Staff Profile */}
        <div className="border-t border-slate-200 p-3 space-y-2.5">
          <div
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
              isConnected
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            } ${isCollapsed ? 'justify-center px-2' : ''}`}
            title={
              isConnected
                ? 'Real-time LAN sync connected'
                : 'Reconnecting to Socket.io server'
            }
          >
            {isConnected ? (
              <Wifi className="h-4 w-4 shrink-0" />
            ) : (
              <WifiOff className="h-4 w-4 shrink-0" />
            )}
            {!isCollapsed && (
              <span>{isConnected ? 'Live LAN Sync Active' : 'Sync Offline'}</span>
            )}
          </div>

          <div
            className={`flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 ${
              isCollapsed ? 'justify-center px-2' : ''
            }`}
          >
            {!isCollapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-800">
                  {user?.displayName || user?.username || 'Staff'}
                </p>
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  {user?.role || 'OPERATOR'}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
