import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

const PUBLIC_NAV = [
  { label: 'Product', to: '/product' },
  { label: 'Features', to: '/features' },
  { label: 'How It Works', to: '/how-it-works' },
  { label: 'Security', to: '/security' },
  { label: 'About', to: '/about' },
];

export function PublicLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            TRUTHTRACE AI
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600" aria-label="Primary">
            {PUBLIC_NAV.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline underline-offset-8 decoration-teal-700 ${
                    active ? 'text-slate-900 underline' : ''
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={user ? '/app/dashboard' : '/login'}
              className="hidden sm:inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {user ? 'Open Workspace' : 'Sign In'}
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700"
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-6 py-4 space-y-3">
            {PUBLIC_NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="block py-2 text-sm font-medium text-slate-700 hover:text-slate-900"
              >
                {item.label}
              </Link>
            ))}
            <Link
              to="/contact"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm font-medium text-slate-700 hover:text-slate-900"
            >
              Contact
            </Link>
            <div className="pt-2 border-t border-slate-200 flex gap-3">
              <Link
                to={user ? '/app/dashboard' : '/login'}
                onClick={() => setMobileOpen(false)}
                className="flex-1 text-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white"
              >
                {user ? 'Open Workspace' : 'Sign In'}
              </Link>
              {!user && (
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-900"
                >
                  Create Account
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-7xl px-6 py-12">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
            <div className="md:col-span-2">
              <p className="font-display text-base font-bold tracking-tight text-slate-900">
                TRUTHTRACE AI
              </p>
              <p className="mt-2 max-w-md text-sm text-slate-600 leading-relaxed">
                Beyond Contradictions. Into Evidence. Explainable cross-statement fact-checking and
                evidence intelligence built to support human investigators.
              </p>
              <p className="mt-4 text-xs text-slate-500">
                HACKDAY 2.0 · FOR07 · Team POTTER HEAD · Developed by Sandeep Kumar
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Platform</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li><Link to="/product" className="hover:text-slate-900">Product Overview</Link></li>
                <li><Link to="/features" className="hover:text-slate-900">Features</Link></li>
                <li><Link to="/how-it-works" className="hover:text-slate-900">How It Works</Link></li>
                <li><Link to="/security" className="hover:text-slate-900">Security & Privacy</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Access</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li><Link to="/about" className="hover:text-slate-900">About</Link></li>
                <li><Link to="/contact" className="hover:text-slate-900">Contact</Link></li>
                <li><Link to="/login" className="hover:text-slate-900">Sign In</Link></li>
                <li><Link to="/register" className="hover:text-slate-900">Create Account</Link></li>
              </ul>
            </div>
          </div>
          <div className="mt-10 border-t border-slate-200 pt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
            <span>© {new Date().getFullYear()} TRUTHTRACE AI. All rights reserved.</span>
            <span>Evidence support tool — automated findings do not replace human judgement.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
