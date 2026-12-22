"use client";

import Link from 'next/link';
import { UserManagement } from '@/components/UserManagement';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Sprout,
  Stethoscope,
  Sun,
  TrendingUp,
  MessageSquare,
  Users,
  Wheat,
  Globe2,
  ArrowRight,
  Send,
  Leaf,
} from 'lucide-react';
import { useAppContext } from '@/context/AppContext';

export default function DashboardPage() {
  const { registeredFarmer, smsHistory } = useAppContext();

  const quickActions = [
    {
      title: 'Crop & Soil Guide',
      desc: 'Choose suitable crops and fertilizer doses based on soil and local weather.',
      href: '/crop-recommendation',
      icon: Sprout,
      accent: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/20',
    },
    {
      title: 'Crop Health Check',
      desc: 'Upload a clear leaf photo to inspect for common pests, spots, or deficiencies.',
      href: '/diagnosis',
      icon: Stethoscope,
      accent: 'text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10 border-sky-200/70 dark:border-sky-500/20',
    },
    {
      title: 'Weather Forecast',
      desc: 'Check upcoming rain, temperature, and spraying conditions for your village.',
      href: '/weather',
      icon: Sun,
      accent: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border-amber-200/70 dark:border-amber-500/20',
    },
    {
      title: 'Mandi Market Rates',
      desc: 'Compare current mandi rates and plan the right time to sell your harvest.',
      href: '/market-prices',
      icon: TrendingUp,
      accent: 'text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10 border-teal-200/70 dark:border-teal-500/20',
    },
  ];

  const stats = [
    {
      label: 'Active Farmer',
      value: registeredFarmer ? registeredFarmer.name : 'None yet',
      sub: registeredFarmer
        ? `${registeredFarmer.village}, ${registeredFarmer.district}`
        : 'Register below to begin',
      icon: Users,
      tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400',
    },
    {
      label: 'Primary Crop',
      value: registeredFarmer?.crop || '—',
      sub: registeredFarmer?.secondaryCrop
        ? `Also: ${registeredFarmer.secondaryCrop}`
        : 'Selected on profile',
      icon: Wheat,
      tint: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400',
    },
    {
      label: 'SMS Alerts Sent',
      value: `${smsHistory.length}`,
      sub: smsHistory.length === 1 ? '1 message delivered' : `${smsHistory.length} messages in log`,
      icon: Send,
      tint: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-400',
    },
    {
      label: 'Languages',
      value: '10 Regional',
      sub: registeredFarmer?.language
        ? `Current: ${registeredFarmer.language}`
        : 'Hindi, Marathi, Tamil & more',
      icon: Globe2,
      tint: 'bg-teal-50 text-teal-700 dark:bg-teal-500/10 dark:text-teal-400',
    },
  ];

  return (
    <div className="min-h-[calc(100vh-4rem)] p-4 md:p-8 space-y-8 max-w-6xl mx-auto">
      {/* Clean Welcome Header */}
      <div className="rounded-3xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50 via-white to-teal-50/60 dark:from-emerald-950/40 dark:via-card dark:to-teal-950/30 p-6 md:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Leaf className="w-3.5 h-3.5" />
              <span>AgriAssist Farmer Support Desk</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
              {registeredFarmer
                ? `Supporting ${registeredFarmer.name}`
                : 'Welcome to the Farmer Dashboard'}
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Register farmers, share local weather and mandi updates, check crop health, and send clear SMS advisories in their preferred language.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Button asChild className="rounded-xl gap-2 shadow-sm">
              <Link href="/advisory">
                <Send className="w-4 h-4" />
                <span>Send SMS Advisory</span>
              </Link>
            </Button>
            <Button asChild variant="outline" className="rounded-xl gap-2 bg-background/80">
              <Link href="/chat">
                <MessageSquare className="w-4 h-4" />
                <span>Farm Help Chat</span>
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Clean KPI Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="rounded-2xl border-border/80 bg-card shadow-sm">
              <CardContent className="p-5 flex items-start gap-3.5">
                <div className={`p-2.5 rounded-xl shrink-0 ${item.tint}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
                  <p className="text-lg font-bold text-foreground truncate mt-0.5">{item.value}</p>
                  <p className="text-[11px] text-muted-foreground truncate mt-0.5">{item.sub}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Farmer Services Grid */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-foreground">Farm Services</h2>
            <p className="text-xs text-muted-foreground">Everyday tools for crop care, weather, and market rates</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link key={action.title} href={action.href} className="group">
                <Card className="h-full rounded-2xl border-border/80 bg-card hover:border-primary/40 hover:shadow-md transition-all duration-200">
                  <CardContent className="p-5 flex flex-col h-full gap-4">
                    <div className={`w-11 h-11 rounded-xl border flex items-center justify-center ${action.accent}`}>
                      <Icon className="w-5 h-5" />
                    </div>

                    <div className="space-y-1.5 flex-1">
                      <h3 className="font-semibold text-sm text-foreground group-hover:text-primary transition-colors">
                        {action.title}
                      </h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {action.desc}
                      </p>
                    </div>

                    <div className="flex items-center text-xs font-semibold text-primary">
                      <span>Open</span>
                      <ArrowRight className="w-3.5 h-3.5 ml-1 transition-transform group-hover:translate-x-1" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Farmer Registration Section */}
      <section className="space-y-3.5 pb-6">
        <div>
          <h2 className="text-lg font-bold text-foreground">
            {registeredFarmer ? 'Registered Farmer Profile' : 'Farmer Registration'}
          </h2>
          <p className="text-xs text-muted-foreground">
            {registeredFarmer
              ? 'Active subscriber details for weather, mandi, and crop SMS alerts'
              : 'Add farmer contact details, village, crops, and preferred language to enable SMS alerts'}
          </p>
        </div>
        <UserManagement isAdmin={true} />
      </section>
    </div>
  );
}
