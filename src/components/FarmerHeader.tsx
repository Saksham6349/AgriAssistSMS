"use client";

import Link from 'next/link';
import {
  Leaf,
  Languages,
  ArrowLeft,
  PhoneCall,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
} from 'lucide-react';
import { useFarmerAppContext } from '@/context/FarmerAppContext';
import { useAppContext } from '@/context/AppContext';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from './ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface FarmerHeaderProps {
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onToggleMobileSidebar?: () => void;
}

export function FarmerHeader({
  sidebarOpen = true,
  onToggleSidebar,
  onToggleMobileSidebar,
}: FarmerHeaderProps) {
  const farmerContext = useFarmerAppContext();
  const { registeredFarmer } = useAppContext();
  const { language = 'English', setLanguage = () => {}, availableLanguages = {} } = farmerContext || {};

  return (
    <header className="sticky top-0 z-50 py-3 px-4 md:px-6 bg-card/85 backdrop-blur-md border-b border-border/80 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        {/* Left: Sidebar Toggle + Brand */}
        <div className="flex items-center gap-2">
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

          <Link href="/farmer" className="flex items-center gap-2.5 group">
            <div className="p-2 bg-primary/10 rounded-xl group-hover:bg-primary/20 transition-colors shadow-sm">
              <Leaf className="text-primary w-5 h-5" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-foreground">
                AgriAssist
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 rounded-md hidden sm:inline">
                Farmer
              </span>
            </div>
          </Link>
        </div>

        {/* Right: Helpline, Language & Portal Switcher */}
        <div className="flex items-center gap-2.5">
          <a
            href="tel:18001801551"
            className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20 rounded-xl text-xs font-semibold hover:bg-emerald-100/70 transition-colors"
            title="National Kisan Call Centre (24x7 Toll Free)"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>1800-180-1551</span>
          </a>

          {registeredFarmer && (
            <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 bg-primary/5 border border-primary/20 rounded-full text-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <strong className="text-foreground font-semibold max-w-[120px] truncate">
                {registeredFarmer.name}
              </strong>
            </div>
          )}

          <div className="flex items-center gap-1 px-2 py-1 bg-muted/80 border border-border rounded-xl text-xs">
            <Languages className="h-3.5 w-3.5 text-primary shrink-0" />
            <Select value={language} onValueChange={setLanguage}>
              <SelectTrigger className="h-7 border-0 bg-transparent text-xs font-medium text-foreground shadow-none focus:ring-0 px-1 gap-1">
                <SelectValue placeholder="Language" />
              </SelectTrigger>
              <SelectContent align="end">
                {Object.entries(availableLanguages).map(([key, value]) => (
                  <SelectItem key={key} value={key} className="text-xs">
                    {String(value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Portal Switcher removed from Farmer portal so farmers only see farmer tools */}
        </div>
      </div>
    </header>
  );
}
