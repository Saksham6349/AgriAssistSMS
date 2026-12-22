"use client";

import { useEffect, useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Users,
  MapPin,
  ChevronDown,
  ChevronRight,
  Send,
  Search,
  RefreshCw,
  Loader2,
  Phone,
  PhoneCall,
  Leaf,
  Building2,
  Home,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface FarmerRecord {
  id: string;
  name: string;
  phone: string;
  state: string;
  district: string;
  village: string;
  crop: string;
  secondaryCrop?: string;
  language: string;
  prefersVoice?: boolean;
}

interface TargetGroup {
  label: string;
  state: string;
  district?: string;
  village?: string;
  count: number;
}

export default function FarmersDirectoryPage() {
  const [farmers, setFarmers] = useState<FarmerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expandedStates, setExpandedStates] = useState<Record<string, boolean>>({});
  const [expandedDistricts, setExpandedDistricts] = useState<Record<string, boolean>>({});
  const [smsTarget, setSmsTarget] = useState<TargetGroup | null>(null);
  const [smsMessage, setSmsMessage] = useState('');
  const [voiceMode, setVoiceMode] = useState<'none' | 'opted_in' | 'all'>('opted_in');
  const [sending, setSending] = useState(false);
  const { toast } = useToast();

  const loadFarmers = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/farmers');
      const data = await res.json();
      if (Array.isArray(data.farmers)) {
        setFarmers(data.farmers);
        // Auto-expand first state
        const firstState = data.farmers[0]?.state || 'Unspecified';
        setExpandedStates((prev) => (Object.keys(prev).length === 0 ? { [firstState]: true } : prev));
      }
    } catch {
      toast({
        variant: 'destructive',
        title: 'Could not load farmers',
        description: 'Check your MongoDB connection and try again.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFarmers();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredFarmers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return farmers;
    return farmers.filter((f) =>
      [f.name, f.phone, f.state, f.district, f.village, f.crop]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q))
    );
  }, [farmers, search]);

  // Group: State -> District -> Village -> Farmer[]
  const grouped = useMemo(() => {
    const tree: Record<string, Record<string, Record<string, FarmerRecord[]>>> = {};
    for (const f of filteredFarmers) {
      const st = f.state?.trim() || 'Unspecified';
      const dist = f.district?.trim() || 'Unspecified';
      const vil = f.village?.trim() || 'Unspecified';
      tree[st] ??= {};
      tree[st][dist] ??= {};
      tree[st][dist][vil] ??= [];
      tree[st][dist][vil].push(f);
    }
    return tree;
  }, [filteredFarmers]);

  const countInState = (st: string) =>
    Object.values(grouped[st] || {}).reduce(
      (sum, distMap) => sum + Object.values(distMap).reduce((s, list) => s + list.length, 0),
      0
    );

  const countInDistrict = (st: string, dist: string) =>
    Object.values(grouped[st]?.[dist] || {}).reduce((s, list) => s + list.length, 0);

  const handleSendGroupSms = async () => {
    if (!smsTarget || !smsMessage.trim()) return;
    setSending(true);
    try {
      const res = await fetch('/api/farmers/send-group-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          state: smsTarget.state,
          district: smsTarget.district,
          village: smsTarget.village,
          message: smsMessage.trim(),
          voiceMode,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error || 'Failed to send group SMS.');
      }

      const voiceSummary =
        payload.voiceCallsPlaced > 0 || payload.voiceCallsFailed > 0
          ? ` • ${payload.voiceCallsPlaced} voice call${payload.voiceCallsPlaced === 1 ? '' : 's'} placed`
          : '';

      toast({
        title: `Sent to ${payload.sent} Farmer${payload.sent === 1 ? '' : 's'}`,
        description:
          payload.failed > 0
            ? `${payload.sent} SMS delivered/simulated, ${payload.failed} failed${voiceSummary}.`
            : `All messages dispatched for ${smsTarget.label}${voiceSummary} and logged in MongoDB.`,
      });
      setSmsTarget(null);
      setSmsMessage('');
      setVoiceMode('opted_in');
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Group SMS Failed',
        description: err?.message || 'Could not send messages.',
      });
    } finally {
      setSending(false);
    }
  };

  const stateNames = Object.keys(grouped).sort();

  return (
    <div className="min-h-[calc(100vh-4rem)] p-4 md:p-8 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2.5">
            <Users className="w-6 h-6 text-primary" />
            Farmers by Area
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            All registered farmers grouped by State → District → Village for fast area-wise SMS alerts.
          </p>
        </div>

        <Button onClick={loadFarmers} variant="outline" className="rounded-xl gap-2 w-fit" disabled={loading}>
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Summary & Search */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="rounded-2xl">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total Farmers</p>
              <p className="text-xl font-bold text-foreground">{farmers.length}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">States Covered</p>
              <p className="text-xl font-bold text-foreground">{stateNames.length}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl md:col-span-2 flex items-center px-4">
          <div className="relative w-full py-2">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Search by name, phone, state, district, village, or crop..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 rounded-xl h-10 bg-background"
            />
          </div>
        </Card>
      </div>

      {/* Grouped Tree */}
      {loading ? (
        <Card className="rounded-2xl p-12 flex items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-primary" />
        </Card>
      ) : stateNames.length === 0 ? (
        <Card className="rounded-2xl p-10 text-center">
          <CardTitle className="text-base">No farmers found</CardTitle>
          <CardDescription className="mt-1">
            Register farmers on the Dashboard (or upload a CSV sheet) to see them grouped here.
          </CardDescription>
        </Card>
      ) : (
        <div className="space-y-4">
          {stateNames.map((stateName) => {
            const stateCount = countInState(stateName);
            const stateOpen = Boolean(expandedStates[stateName]);
            const districtNames = Object.keys(grouped[stateName]).sort();

            return (
              <Card key={stateName} className="rounded-2xl overflow-hidden border-border/80 shadow-sm">
                <CardHeader className="py-4 px-5 bg-muted/30 flex flex-row items-center justify-between gap-3 space-y-0">
                  <button
                    type="button"
                    onClick={() => setExpandedStates((p) => ({ ...p, [stateName]: !p[stateName] }))}
                    className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                  >
                    {stateOpen ? <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />}
                    <MapPin className="w-4 h-4 text-primary shrink-0" />
                    <span className="font-bold text-base text-foreground truncate">{stateName}</span>
                    <Badge variant="secondary" className="ml-1 text-xs">
                      {stateCount} {stateCount === 1 ? 'farmer' : 'farmers'}
                    </Badge>
                  </button>

                  <Button
                    size="sm"
                    className="rounded-xl gap-1.5 shrink-0"
                    onClick={() =>
                      setSmsTarget({
                        label: stateName,
                        state: stateName,
                        count: stateCount,
                      })
                    }
                  >
                    <Send className="w-3.5 h-3.5" />
                    SMS State ({stateCount})
                  </Button>
                </CardHeader>

                {stateOpen && (
                  <CardContent className="p-4 space-y-3">
                    {districtNames.map((districtName) => {
                      const distKey = `${stateName}__${districtName}`;
                      const distCount = countInDistrict(stateName, districtName);
                      const distOpen = expandedDistricts[distKey] ?? true;
                      const villageNames = Object.keys(grouped[stateName][districtName]).sort();

                      return (
                        <div key={distKey} className="rounded-xl border border-border/70 bg-background/60 overflow-hidden">
                          <div className="px-4 py-3 bg-muted/20 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedDistricts((p) => ({ ...p, [distKey]: !distOpen }))
                              }
                              className="flex items-center gap-2 text-left flex-1 min-w-0"
                            >
                              {distOpen ? <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />}
                              <Building2 className="w-4 h-4 text-sky-600 shrink-0" />
                              <span className="font-semibold text-sm text-foreground truncate">{districtName}</span>
                              <Badge variant="outline" className="text-[11px]">
                                {distCount}
                              </Badge>
                            </button>

                            <Button
                              size="sm"
                              variant="outline"
                              className="rounded-lg h-8 text-xs gap-1.5 shrink-0"
                              onClick={() =>
                                setSmsTarget({
                                  label: `${districtName}, ${stateName}`,
                                  state: stateName,
                                  district: districtName,
                                  count: distCount,
                                })
                              }
                            >
                              <Send className="w-3 h-3" />
                              SMS District ({distCount})
                            </Button>
                          </div>

                          {distOpen && (
                            <div className="p-3 space-y-3">
                              {villageNames.map((villageName) => {
                                const list = grouped[stateName][districtName][villageName];
                                return (
                                  <div key={villageName} className="rounded-lg border border-border/50 p-3 space-y-2.5 bg-card">
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <Home className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                        <span className="text-xs font-bold text-foreground truncate">{villageName}</span>
                                        <span className="text-[11px] text-muted-foreground">({list.length})</span>
                                      </div>

                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 px-2.5 text-xs gap-1 text-primary hover:text-primary"
                                        onClick={() =>
                                          setSmsTarget({
                                            label: `${villageName}, ${districtName}`,
                                            state: stateName,
                                            district: districtName,
                                            village: villageName,
                                            count: list.length,
                                          })
                                        }
                                      >
                                        <Send className="w-3 h-3" />
                                        SMS Village
                                      </Button>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                      {list.map((f) => (
                                        <div
                                          key={f.id}
                                          className="p-2.5 rounded-lg bg-muted/40 border border-border/50 flex flex-col gap-1"
                                        >
                                          <span className="text-xs font-semibold text-foreground truncate">{f.name}</span>
                                          <span className="text-[11px] font-mono text-muted-foreground flex items-center gap-1">
                                            <Phone className="w-3 h-3" /> {f.phone}
                                          </span>
                                          <span className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1 flex-wrap">
                                            <Leaf className="w-3 h-3" /> {f.crop} • {f.language}
                                            {f.prefersVoice && (
                                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                                <PhoneCall className="w-2.5 h-2.5" /> Voice
                                              </span>
                                            )}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Group SMS Dialog */}
      <Dialog open={Boolean(smsTarget)} onOpenChange={(open) => !open && setSmsTarget(null)}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle>Send SMS to {smsTarget?.label}</DialogTitle>
            <DialogDescription>
              This message will be sent to <strong>{smsTarget?.count}</strong> registered farmer{smsTarget?.count === 1 ? '' : 's'} in this area.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Textarea
                rows={4}
                maxLength={160}
                placeholder="Write a concise alert (max 160 characters)..."
                value={smsMessage}
                onChange={(e) => setSmsMessage(e.target.value)}
                className="rounded-xl"
              />
              <div className="flex justify-between text-[11px] text-muted-foreground font-mono">
                <span>Standard GSM SMS</span>
                <span>{smsMessage.length}/160 chars</span>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5 text-primary" />
                Voice Call (in each farmer&apos;s language)
              </label>
              <select
                value={voiceMode}
                onChange={(e) => setVoiceMode(e.target.value as 'none' | 'opted_in' | 'all')}
                className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs font-medium"
              >
                <option value="opted_in">Call opted-in farmers only (recommended)</option>
                <option value="all">Call everyone in this group (urgent alert)</option>
                <option value="none">SMS only (no voice calls)</option>
              </select>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" className="rounded-xl" onClick={() => setSmsTarget(null)} disabled={sending}>
              Cancel
            </Button>
            <Button
              className="rounded-xl gap-2"
              onClick={handleSendGroupSms}
              disabled={sending || !smsMessage.trim()}
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Send to {smsTarget?.count}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
