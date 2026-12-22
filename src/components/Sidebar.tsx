"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Sun,
  MessageSquareWarning,
  Stethoscope,
  History,
  LayoutDashboard,
  Bot,
  TrendingUp,
  LifeBuoy,
  Sprout,
  UserCheck,
  Users,
  ShieldCheck,
  MapPin,
  Phone,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/hooks/useTranslation';
import React, { useState, useEffect } from 'react';
import { Skeleton } from './ui/skeleton';
import { Badge } from './ui/badge';
import { useAppContext } from '@/context/AppContext';

interface NavItem {
  href: string;
  labelKey: string;
  defaultLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

interface SidebarProps {
  isOpen?: boolean;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({ isOpen = true, mobileOpen = false, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const { registeredFarmer } = useAppContext();
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const isFarmerPortal = pathname.startsWith('/farmer');

  const navSections: NavSection[] = [
    {
      title: 'Core Services',
      items: [
        {
          href: isFarmerPortal ? '/farmer' : '/dashboard',
          labelKey: 'sidebar.dashboard',
          defaultLabel: 'Dashboard',
          icon: LayoutDashboard,
        },
        {
          href: '/farmers',
          labelKey: 'sidebar.farmers',
          defaultLabel: 'Farmers & Groups',
          icon: Users,
          adminOnly: true,
        },
      ],
    },
    {
      title: 'Farm Tools',
      items: [
        {
          href: isFarmerPortal ? '/farmer/crop-recommendation' : '/crop-recommendation',
          labelKey: 'sidebar.cropRecommendation',
          defaultLabel: 'Crop & Soil Guide',
          icon: Sprout,
        },
        {
          href: isFarmerPortal ? '/farmer/diagnosis' : '/diagnosis',
          labelKey: 'sidebar.diagnosis',
          defaultLabel: 'Crop Health Check',
          icon: Stethoscope,
        },
        {
          href: '/chat',
          labelKey: 'sidebar.chat',
          defaultLabel: 'Farm Help Chat',
          icon: Bot,
          adminOnly: true,
        },
      ],
    },
    {
      title: 'Weather & Markets',
      items: [
        {
          href: isFarmerPortal ? '/farmer/weather' : '/weather',
          labelKey: 'sidebar.weather',
          defaultLabel: 'Weather Forecast',
          icon: Sun,
        },
        {
          href: isFarmerPortal ? '/farmer/advisory' : '/advisory',
          labelKey: 'sidebar.advisory',
          defaultLabel: 'SMS Advisories',
          icon: MessageSquareWarning,
        },
        {
          href: isFarmerPortal ? '/farmer/market-prices' : '/market-prices',
          labelKey: 'sidebar.market',
          defaultLabel: 'Mandi Prices',
          icon: TrendingUp,
        },
      ],
    },
    {
      title: 'Management',
      items: [
        {
          href: isFarmerPortal ? '/farmer/history' : '/history',
          labelKey: 'sidebar.history',
          defaultLabel: 'SMS History',
          icon: History,
        },
        {
          href: '/admins',
          labelKey: 'sidebar.admins',
          defaultLabel: 'Admin Team',
          icon: ShieldCheck,
          adminOnly: true,
        },
        {
          href: isFarmerPortal ? '/farmer/help' : '/help',
          labelKey: 'sidebar.help',
          defaultLabel: 'Help Center',
          icon: LifeBuoy,
        },
      ],
    },
  ];

  const renderContent = (closeOnClick = false) => (
    <div className="flex flex-col justify-between h-full">
      <div className="space-y-5">
        {navSections.map((section) => {
          const visibleItems = section.items.filter(
            (item) => !item.adminOnly || !isFarmerPortal
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={section.title} className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80 px-3">
                {section.title}
              </span>

              <nav className="space-y-0.5 pt-1">
                {visibleItems.map((item) => {
                  const isActive = pathname === item.href;
                  const Icon = item.icon;

                  return (
                    <Button
                      key={item.href}
                      asChild
                      variant="ghost"
                      className={cn(
                        'w-full justify-start text-left text-xs font-medium rounded-xl h-10 px-3 transition-all',
                        isActive
                          ? 'bg-primary text-primary-foreground font-semibold shadow-sm hover:bg-primary/95 hover:text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground hover:bg-muted/80'
                      )}
                      onClick={() => {
                        if (closeOnClick && onCloseMobile) onCloseMobile();
                      }}
                    >
                      <Link href={item.href} className="flex items-center gap-2.5 w-full truncate">
                        <Icon className={cn('h-4 w-4 shrink-0', isActive ? 'text-primary-foreground' : 'text-muted-foreground')} />
                        <span className="truncate">{t(item.labelKey, item.defaultLabel)}</span>
                      </Link>
                    </Button>
                  );
                })}
              </nav>
            </div>
          );
        })}
      </div>

      {registeredFarmer && (
        <div className="mt-4 p-3 bg-gradient-to-br from-primary/5 via-primary/10 to-transparent border border-primary/20 rounded-2xl shadow-sm">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="p-1 bg-primary text-primary-foreground rounded-full">
              <UserCheck className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-bold text-foreground truncate">
              {registeredFarmer.name}
            </span>
          </div>

          <div className="space-y-1 text-[11px] text-muted-foreground font-medium pl-1">
            <div className="flex items-center gap-1.5 truncate">
              <MapPin className="w-3 h-3 text-primary shrink-0" />
              <span className="truncate">
                {[registeredFarmer.village, registeredFarmer.district, registeredFarmer.state].filter(Boolean).join(', ')}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Phone className="w-3 h-3 text-primary shrink-0" />
              <span className="font-mono text-[10px]">{registeredFarmer.phone}</span>
            </div>
            {registeredFarmer.crop && (
              <div className="flex items-center gap-1.5 pt-0.5">
                <Badge variant="outline" className="text-[9px] px-1.5 py-0 bg-background/80 border-primary/20 text-primary">
                  {registeredFarmer.crop}
                </Badge>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (!isMounted) {
    return (
      <aside className={cn(
        'border-r p-4 hidden md:block bg-card/60 backdrop-blur-sm sticky top-16 h-[calc(100vh-4rem)] transition-all duration-200',
        isOpen ? 'w-64' : 'w-0 p-0 border-r-0 overflow-hidden'
      )}>
        <div className="flex flex-col space-y-3">
          {[...Array(7)].map((_, i) => (
            <Skeleton key={i} className="h-10 w-full rounded-xl" />
          ))}
        </div>
      </aside>
    );
  }

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={cn(
          'border-r border-border/80 hidden md:flex flex-col bg-card/50 backdrop-blur-sm sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto transition-all duration-200 shrink-0',
          isOpen ? 'w-64 p-3 opacity-100' : 'w-0 p-0 border-r-0 opacity-0 overflow-hidden'
        )}
      >
        {isOpen && renderContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-card border-r border-border h-full p-4 overflow-y-auto shadow-2xl flex flex-col">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-border/70">
              <span className="text-sm font-bold text-foreground">Navigation</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-lg"
                onClick={onCloseMobile}
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
