"use client";

import { useState, useTransition, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { UserManagement } from '@/components/UserManagement';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Sprout,
  Stethoscope,
  Sun,
  TrendingUp,
  ArrowRight,
  PhoneCall,
  Volume2,
  VolumeX,
  Send,
  Loader2,
  ShieldCheck,
  Leaf,
  MapPin,
  Wheat,
} from 'lucide-react';
import { useAppContext } from '@/context/AppContext';
import { useToast } from '@/hooks/use-toast';
import { sendSms } from '@/ai/flows/send-sms';
import { textToSpeech } from '@/ai/flows/text-to-speech';
import { getMandiPriceForecast } from '@/lib/ml/mandi-forecaster';

export default function FarmerPage() {
  const { registeredFarmer, addSmsToHistory } = useAppContext();
  const { toast } = useToast();

  const [isSmsPending, startSmsTransition] = useTransition();
  const [isAudioPending, startAudioTransition] = useTransition();
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioInstance, setAudioInstance] = useState<HTMLAudioElement | null>(null);
  const [liveLocalRate, setLiveLocalRate] = useState<{
    mandi: string;
    modal_price: number;
    arrival_date: string;
  } | null>(null);

  const locationLabel = useMemo(() => {
    if (!registeredFarmer) return '';
    return [registeredFarmer.village, registeredFarmer.district, registeredFarmer.state]
      .filter(Boolean)
      .join(', ');
  }, [registeredFarmer]);

  const mandiBrief = useMemo(() => {
    const crop = registeredFarmer?.crop || "Wheat";
    const district = registeredFarmer?.district || "Indore";
    return getMandiPriceForecast(crop, district);
  }, [registeredFarmer]);

  // Try loading a real live mandi rate matching the farmer's State/District
  useEffect(() => {
    if (!registeredFarmer?.state && !registeredFarmer?.district) {
      setLiveLocalRate(null);
      return;
    }
    const params = new URLSearchParams();
    if (registeredFarmer.state) params.set('state', registeredFarmer.state);
    if (registeredFarmer.district) params.set('district', registeredFarmer.district);
    fetch(`/api/mandi-rates?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        const entries = Array.isArray(data.entries) ? data.entries : [];
        const cropMatch = entries.find((e: any) =>
          e.crop.toLowerCase().includes((registeredFarmer.crop || '').toLowerCase())
        );
        const pick = cropMatch || entries[0];
        if (pick) {
          setLiveLocalRate({
            mandi: `${pick.mandi} (${pick.district})`,
            modal_price: pick.modal_price,
            arrival_date: pick.arrival_date,
          });
        } else {
          setLiveLocalRate(null);
        }
      })
      .catch(() => setLiveLocalRate(null));
  }, [registeredFarmer]);

  const displayRate = liveLocalRate?.modal_price ?? mandiBrief.currentModalPrice;
  const displayCrop = registeredFarmer?.crop || "Wheat";

  const dailyBriefingText = useMemo(() => {
    const farmerName = registeredFarmer?.name ? `${registeredFarmer.name} ji` : "Kisan bhai";
    const area = registeredFarmer?.district ? ` (${registeredFarmer.district})` : '';
    return `Namaste ${farmerName}${area}: ${displayCrop} rate Rs.${displayRate}/qtl. Advice: ${mandiBrief.sellingAdvisory.action}. Check rain forecast before spraying. AgriAssist SMS`;
  }, [registeredFarmer, displayCrop, displayRate, mandiBrief]);

  const handleSendDailySms = () => {
    if (!registeredFarmer) {
      toast({
        variant: "destructive",
        title: "No Profile Yet",
        description: "Please register your details below to receive daily SMS updates.",
      });
      return;
    }

    startSmsTransition(async () => {
      try {
        await sendSms({
          to: registeredFarmer.phone,
          message: dailyBriefingText.slice(0, 160),
        });

        addSmsToHistory({
          to: registeredFarmer.phone,
          message: dailyBriefingText.slice(0, 160),
          type: "Advisory",
        });

        toast({
          title: "Daily Briefing Sent",
          description: `SMS sent to ${registeredFarmer.name} (${registeredFarmer.phone}).`,
        });
      } catch (err: any) {
        toast({
          variant: "destructive",
          title: "SMS Error",
          description: err?.message || "Could not send SMS right now.",
        });
      }
    });
  };

  const handleToggleVoice = () => {
    if (isPlayingAudio) {
      if (audioInstance) {
        audioInstance.pause();
        setAudioInstance(null);
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      setIsPlayingAudio(false);
      return;
    }

    startAudioTransition(async () => {
      try {
        const res = await textToSpeech({ text: dailyBriefingText });
        if (res.audioDataUri) {
          const newAudio = new Audio(res.audioDataUri);
          setAudioInstance(newAudio);
          setIsPlayingAudio(true);
          newAudio.play();
          newAudio.addEventListener("ended", () => {
            setIsPlayingAudio(false);
            setAudioInstance(null);
          });
          return;
        }
      } catch {
        // Fallback to browser speech synthesis below
      }

      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(dailyBriefingText);
        utterance.rate = 0.95;
        utterance.onend = () => setIsPlayingAudio(false);
        setIsPlayingAudio(true);
        window.speechSynthesis.speak(utterance);
      }
    });
  };

  const services = [
    {
      title: 'Crop & Soil Guide',
      hindi: 'फसल और खाद की सही सलाह',
      desc: 'See suitable crops for your soil and practical Urea and DAP dosage guidance.',
      href: '/farmer/crop-recommendation',
      icon: Sprout,
      accent: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/20',
      actionText: 'Open Guide',
    },
    {
      title: 'Leaf Health Check',
      hindi: 'पौधे की बीमारी की जांच',
      desc: 'Upload a clear leaf photo to check for common pests, spots, or deficiencies.',
      href: '/farmer/diagnosis',
      icon: Stethoscope,
      accent: 'text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10 border-sky-200/70 dark:border-sky-500/20',
      actionText: 'Check Leaf Photo',
    },
    {
      title: 'Weather Forecast',
      hindi: 'मौसम और बारिश का अनुमान',
      desc: 'Check rain chance, wind speed, and spraying safety for your village.',
      href: '/farmer/weather',
      icon: Sun,
      accent: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border-amber-200/70 dark:border-amber-500/20',
      actionText: 'Check Weather',
    },
    {
      title: 'Mandi Prices',
      hindi: 'मंडी भाव और बेचने का समय',
      desc: 'View regional APMC mandi rates and decide the best time to sell your harvest.',
      href: '/farmer/market-prices',
      icon: TrendingUp,
      accent: 'text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-500/10 border-teal-200/70 dark:border-teal-500/20',
      actionText: 'View Mandi Rates',
    },
  ];

  return (
    <div className="min-h-[calc(100vh-4rem)] p-4 md:p-8 space-y-8 max-w-6xl mx-auto">
      {/* Clean Welcome Header */}
      <div className="rounded-3xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50 via-white to-teal-50/60 dark:from-emerald-950/40 dark:via-card dark:to-teal-950/30 p-6 md:p-8 shadow-sm">
        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <Leaf className="w-3.5 h-3.5" />
            <span>Kisan Service Portal (किसान सेवा केंद्र)</span>
          </div>

          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
            {registeredFarmer ? `Namaste, ${registeredFarmer.name} ji` : 'Welcome to AgriAssist'}
          </h1>

          <p className="text-sm text-muted-foreground leading-relaxed">
            {registeredFarmer
              ? `Your weather alerts, mandi rates, and crop guidance are personalized for ${locationLabel || registeredFarmer.district} and ${registeredFarmer.crop}.`
              : 'Register your farm details below to receive local weather forecasts, mandi prices, and crop advisories directly on your phone.'}
          </p>

          {registeredFarmer && (
            <div className="flex flex-wrap gap-2 pt-1">
              <Badge variant="outline" className="bg-background/80 gap-1 text-xs font-medium">
                <MapPin className="w-3 h-3 text-primary" />
                {locationLabel}
              </Badge>
              <Badge variant="outline" className="bg-background/80 gap-1 text-xs font-medium">
                <Wheat className="w-3 h-3 text-amber-600" />
                {registeredFarmer.crop}
              </Badge>
            </div>
          )}
        </div>
      </div>

      {/* Today's Simple Farm Briefing */}
      <Card className="rounded-2xl border-border/80 shadow-sm overflow-hidden">
        <CardHeader className="bg-muted/30 border-b border-border/70 px-6 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold text-foreground">
                Today&apos;s Farm Summary (आज का किसान बुलेटिन)
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Quick snapshot of your crop rate, weather reminder, and fertilizer tip
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                onClick={handleToggleVoice}
                disabled={isAudioPending}
                variant="outline"
                size="sm"
                className="rounded-xl gap-1.5 text-xs font-semibold"
              >
                {isAudioPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isPlayingAudio ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-rose-600" />
                    Stop Voice
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-primary" />
                    Listen Aloud (सुनें)
                  </>
                )}
              </Button>

              <Button
                onClick={handleSendDailySms}
                disabled={isSmsPending || !registeredFarmer}
                size="sm"
                className="rounded-xl gap-1.5 text-xs font-semibold"
              >
                {isSmsPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Send SMS to My Phone
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 space-y-1">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <Sun className="w-4 h-4" /> Weather Reminder
              </p>
              <p className="text-xs text-foreground leading-relaxed pt-0.5">
                Check the Weather page for rain chances in {registeredFarmer?.district || 'your area'} before spraying or watering.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40 space-y-1">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4" /> {displayCrop} Rate
                </span>
                <span className="font-mono font-bold">₹{displayRate.toLocaleString('en-IN')}/qtl</span>
              </p>
              <p className="text-xs text-foreground leading-relaxed pt-0.5">
                {liveLocalRate
                  ? `Latest at ${liveLocalRate.mandi} (${liveLocalRate.arrival_date}).`
                  : `Suggested action: ${mandiBrief.sellingAdvisory.action}.`}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-900/40 space-y-1">
              <p className="text-xs font-semibold text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                <Sprout className="w-4 h-4" /> Soil Care Tip
              </p>
              <p className="text-xs text-foreground leading-relaxed pt-0.5">
                Split Urea into two top dressings with irrigation to reduce nutrient loss and boost crop yield.
              </p>
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-xl bg-muted/40 border border-border/60 flex items-center justify-between gap-3 text-xs">
            <span className="font-mono text-foreground truncate">{dailyBriefingText}</span>
            <span className="text-[11px] font-mono text-muted-foreground shrink-0">
              {dailyBriefingText.length}/160
            </span>
          </div>
        </CardContent>
      </Card>

      {/* 4 Core Farmer Services */}
      <section className="space-y-3.5">
        <div>
          <h2 className="text-lg font-bold text-foreground">Farm Services</h2>
          <p className="text-xs text-muted-foreground">What would you like to check today?</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {services.map((service) => {
            const Icon = service.icon;
            return (
              <Link key={service.title} href={service.href} className="group">
                <Card className="h-full rounded-2xl border-border/80 bg-card hover:border-primary/40 hover:shadow-md transition-all duration-200">
                  <CardContent className="p-5 flex flex-col h-full gap-3.5">
                    <div className={`w-11 h-11 rounded-xl border flex items-center justify-center ${service.accent}`}>
                      <Icon className="w-5 h-5" />
                    </div>

                    <div className="space-y-1 flex-1">
                      <h3 className="font-semibold text-sm text-foreground group-hover:text-primary transition-colors">
                        {service.title}
                      </h3>
                      <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        {service.hindi}
                      </p>
                      <p className="text-xs text-muted-foreground leading-relaxed pt-0.5">
                        {service.desc}
                      </p>
                    </div>

                    <div className="flex items-center text-xs font-semibold text-primary">
                      <span>{service.actionText}</span>
                      <ArrowRight className="w-3.5 h-3.5 ml-1 transition-transform group-hover:translate-x-1" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Support & Helplines */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <a href="tel:18001801551" className="block">
          <Card className="rounded-2xl border-border/80 p-4 flex items-center gap-3.5 hover:border-primary/40 transition-colors">
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
              <PhoneCall className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Kisan Call Centre</p>
              <p className="text-base font-bold font-mono text-foreground">1800-180-1551</p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">24×7 Toll-Free Help</p>
            </div>
          </Card>
        </a>

        <Card className="rounded-2xl border-border/80 p-4 flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground font-medium">Crop Insurance (PMFBY)</p>
            <p className="text-sm font-bold text-foreground">Fasal Bima Yojana</p>
            <p className="text-[11px] text-muted-foreground">Report crop loss within 72 hours</p>
          </div>
        </Card>

        <Card className="rounded-2xl border-border/80 p-4 flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400">
            <Sprout className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground font-medium">Local Soil Testing</p>
            <p className="text-sm font-bold text-foreground">Krishi Vigyan Kendra</p>
            <p className="text-[11px] text-muted-foreground">Certified seeds & soil health cards</p>
          </div>
        </Card>
      </div>

      {/* Personal Profile / Single-Farmer Registration (No Bulk CSV) */}
      <section className="space-y-3.5 pb-6">
        <div>
          <h2 className="text-lg font-bold text-foreground">
            {registeredFarmer ? 'My Farmer Profile' : 'Register Your Farm'}
          </h2>
          <p className="text-xs text-muted-foreground">
            {registeredFarmer
              ? 'Your saved contact details for daily SMS advisories'
              : 'Enter your details below to personalize weather, mandi prices, and SMS alerts'}
          </p>
        </div>
        <UserManagement isAdmin={false} />
      </section>
    </div>
  );
}

