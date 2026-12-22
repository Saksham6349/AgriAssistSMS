"use client";

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Header } from '@/components/Header';
import { Sidebar } from '@/components/Sidebar';

export function MainContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('agri_sidebar_open');
      if (saved !== null) {
        setSidebarOpen(saved === 'true');
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const toggleSidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('agri_sidebar_open', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  // Don't render the main Header and Sidebar on landing, role selection, admin login, or farmer portal pages
  if (
    pathname === '/' ||
    pathname === '/role-selection' ||
    pathname.startsWith('/admin/login') ||
    pathname.startsWith('/farmer')
  ) {
    return <>{children}</>;
  }

  return (
    <>
      <Header
        sidebarOpen={sidebarOpen}
        onToggleSidebar={toggleSidebar}
        onToggleMobileSidebar={() => setMobileOpen((prev) => !prev)}
      />
      <div className="flex relative">
        <Sidebar
          isOpen={sidebarOpen}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
        <main className="flex-1 min-w-0 overflow-y-auto transition-all duration-200">
          {children}
        </main>
      </div>
    </>
  );
}
