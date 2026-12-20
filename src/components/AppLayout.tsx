import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Clock,
  ClipboardCheck,
  EyeOff,
  FileArchive,
  FilePlus2,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  Scale,
  Settings,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';

interface NavGroup {
  heading: string;
  items: Array<{ label: string; to: string; icon: ReactNode; count?: number }>;
}

export function AppLayout({ children }: { children: ReactNode }) {
  const { user, logout, unreadNotifications } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navGroups: NavGroup[] = [
    {
      heading: 'Workspace',
      items: [
        { label: 'Overview', to: '/app/dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
        { label: 'New Investigation', to: '/app/investigations/new', icon: <FilePlus2 className="h-4 w-4" /> },
        { label: 'Investigations', to: '/app/investigations', icon: <FolderKanban className="h-4 w-4" /> },
        { label: 'Document Library', to: '/app/documents', icon: <FileText className="h-4 w-4" /> },
      ],
    },
    {
      heading: 'Analysis',
      items: [
        { label: 'Evidence Comparison', to: '/app/comparison', icon: <Scale className="h-4 w-4" /> },
        { label: 'Silence Detector', to: '/app/silence', icon: <EyeOff className="h-4 w-4" /> },
        { label: 'Timeline Analysis', to: '/app/timeline', icon: <Clock className="h-4 w-4" /> },
        { label: 'Evidence Explorer', to: '/app/explorer', icon: <Network className="h-4 w-4" /> },
      ],
    },
    {
      heading: 'Governance',
      items: [
        { label: 'Review Centre', to: '/app/reviews', icon: <ClipboardCheck className="h-4 w-4" /> },
        { label: 'Reports', to: '/app/reports', icon: <FileArchive className="h-4 w-4" /> },
        {
          label: 'Notifications',
          to: '/app/notifications',
          icon: <Bell className="h-4 w-4" />,
          count: unreadNotifications > 0 ? unreadNotifications : undefined,
        },
      ],
    },
    {
      heading: 'Account',
      items: [
        { label: 'Profile', to: '/app/profile', icon: <User className="h-4 w-4" /> },
        { label: 'Account Settings', to: '/app/settings', icon: <Settings className="h-4 w-4" /> },
        { label: 'Security Settings', to: '/app/security-settings', icon: <ShieldCheck className="h-4 w-4" /> },
      ],
    },
  ];

  const handleLogout = async () => {
    await logout();
    notify('You have been signed out securely.', 'info');
    navigate('/login');
  };

  const currentTitle = (() => {
    for (const g of navGroups) {
      for (const it of g.items) {
        if (location.pathname === it.to) return it.label;
      }
    }
    if (location.pathname.startsWith('/app/investigations/')) return 'Investigation Workspace';
    return 'Workspace';
  })();

  const initials = (user?.fullName || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-50 border-r border-slate-200">
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
        <Link to="/app/dashboard" className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
          TRUTHTRACE AI
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden text-slate-500 hover:text-slate-900"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Application navigation">
        {navGroups.map((group) => (
          <div key={group.heading}>
            <p className="px-3 mb-1.5 text-xs font-semibold text-slate-500">{group.heading}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/app/investigations'}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-900'
                      }`
                    }
                  >
                    <span className="shrink-0">{item.icon}</span>
                    <span className="truncate flex-1">{item.label}</span>
                    {item.count !== undefined && (
                      <span className="text-xs font-mono tabular-nums text-teal-700 font-semibold group-[.active]:text-white">
                        {item.count}
                      </span>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-3">
        <div className="flex items-center gap-3 px-2 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900">{user?.fullName}</p>
            <p className="truncate text-xs text-slate-500">{user?.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-white text-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile slide-over drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8 h-14">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <Link to="/app/dashboard" className="text-slate-500 hover:text-slate-900 whitespace-nowrap hidden sm:inline">
                TRUTHTRACE AI
              </Link>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 truncate">{currentTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/app/notifications"
              className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 whitespace-nowrap"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="font-mono text-xs tabular-nums font-semibold text-teal-700">
                  {unreadNotifications}
                </span>
              )}
            </Link>
            <Link
              to="/app/investigations/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              New Investigation
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
