'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { APP_NAME } from '@/lib/constants';

const NAV_ITEMS = [
  { href: '/home-inventory', label: 'Dashboard', icon: '🏠' },
  { href: '/products', label: 'Products', icon: '📦' },
  { href: '/groups', label: 'Groups', icon: '🔗' },
  { href: '/shopping-list', label: 'Shopping List', icon: '🛒' },
  { href: '/scanner', label: 'Scanner', icon: '📷' },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden md:flex md:flex-col md:w-56 lg:w-64 bg-white border-r border-gray-200 h-screen sticky top-0">
      <div className="flex items-center gap-3 p-4 border-b border-gray-200">
        <Link href="/" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
          ←
        </Link>
        <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-blue-100 text-lg">🏠</span>
        <h1 className="text-lg font-bold text-blue-900">{APP_NAME}</h1>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors
                ${isActive ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'}`}
            >
              <span className="text-lg">{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="p-3 border-t border-gray-100">
        <Link href="/tv-dashboard" className="text-xs text-gray-400 hover:text-gray-600">
          Tv-dashboard
        </Link>
      </div>
    </aside>
  );
}
