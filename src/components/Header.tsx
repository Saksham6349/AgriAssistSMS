"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Leaf, ArrowLeft, LogOut, PanelLeftClose, PanelLeftOpen, Menu } from 'lucide-react';
import { Button } from './ui/button';
import { useAppContext } from '@/context/AppContext';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface HeaderProps {
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onToggleMobileSidebar?: () => void;
}

export function Header({
  sidebarOpen = true,
  onToggleSidebar,
  onToggleMobileSidebar,
}: HeaderProps) {
  const router = useRouter();
  const { registeredFarmer } = useAppContext();

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.push('/admin/login');
      router.refresh();
    }
  };

  return (
    <header className="sticky top-0 z-50 py-3 px-4 md:px-6 bg-card/85 backdrop-blur-md border-b border-border/80 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        {/* Left: Sidebar Toggle + Brand */}
        <div className="flex items-center gap-2">
          {/* Mobile menu button */}
          {onToggleMobileSidebar && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleMobileSidebar}
              className="h-9 w-9 rounded-xl md:hidden text-muted-foreground hover:text-foreground"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
          )}

          {/* Desktop sidebar collapse toggle */}
          {onToggleSidebar && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={onToggleSidebar}
                    className="h-9 w-9 rounded-xl hidden md:inline-flex text-muted-foreground hover:text-foreground"
                    aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
                  >
                    {sidebarOpen ? (
                      <PanelLeftClose className="h-5 w-5" />
                    ) : (
                      <PanelLeftOpen className="h-5 w-5" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{sidebarOpen ? 'Close sidebar' : 'Open sidebar'}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}

          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground" asChild>
                  <Link href="/">
                    <ArrowLeft className="h-4 w-4" />
                    <span className="sr-only">Home</span>
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Back to Landing</TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <Link href="/dashboard" className="flex items-center gap-2.5 group">
            <div className="p-2 bg-primary/10 rounded-xl group-hover:bg-primary/20 transition-colors shadow-sm">
              <Leaf className="text-primary w-5 h-5" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-foreground">
                AgriAssist
              </span>
              <span className="text-xs font-semibold px-1.5 py-0.5 bg-primary/10 text-primary rounded-md font-mono">
                SMS
              </span>
            </div>
          </Link>
        </div>

        {/* Right: Active Farmer Status & Portal Switcher */}
        <div className="flex items-center gap-3">
          {registeredFarmer ? (
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-primary/5 border border-primary/20 rounded-full text-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-muted-foreground">Active:</span>
              <strong className="text-foreground font-semibold max-w-[140px] truncate">
                {registeredFarmer.name}
              </strong>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-muted/60 border border-border rounded-full text-xs text-muted-foreground">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span>No Farmer Selected</span>
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleLogout}
            className="rounded-xl gap-1.5 text-xs font-semibold"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Log out</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
