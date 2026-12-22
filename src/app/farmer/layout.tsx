"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { FarmerAppProvider } from "@/context/FarmerAppContext";
import { FarmerHeader } from "@/components/FarmerHeader";
import { Sidebar } from "@/components/Sidebar";

export default function FarmerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('agri_farmer_sidebar_open');
      if (saved !== null) {
        setSidebarOpen(saved === 'true');
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const toggleSidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('agri_farmer_sidebar_open', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  return (
    <FarmerAppProvider>
      <FarmerHeader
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
    </FarmerAppProvider>
  );
}
