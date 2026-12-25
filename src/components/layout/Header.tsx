'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { APP_NAME } from '@/lib/constants';

const PAGE_TITLES: Record<string, string> = {
  '/home-inventory': 'Dashboard',
  '/products': 'Products',
  '/products/new': 'Add Product',
  '/shopping-list': 'Shopping List',
  '/scanner': 'Scanner',
};

export function Header() {
  const pathname = usePathname();
  const title = PAGE_TITLES[pathname] || APP_NAME;

  return (
    <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-gray-200 md:hidden">
      <div className="flex items-center gap-3 h-14 px-4">
        <Link href="/" aria-label="Terug" className="text-xl text-gray-400 hover:text-gray-600">
          ←
        </Link>
        <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-blue-100 text-lg">🏠</span>
        <h1 className="text-lg font-semibold text-blue-900">{title}</h1>
      </div>
    </header>
  );
}
