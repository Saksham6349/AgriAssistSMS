"use client";

import React, { useState, useEffect, useRef, ChangeEvent, useTransition, useMemo } from "react";
import Image from "next/image";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  UserPlus,
  UserCheck,
  FilePenLine,
  Loader2,
  Upload,
  X,
  ShieldCheck,
  ShieldAlert,
  BadgeCheck,
  FileText,
  User,
  Phone,
  MapPin,
  Leaf,
  Globe,
  Lightbulb,
  CheckCircle2,
  Lock,
  Search,
  FileSpreadsheet,
  PhoneCall,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useAppContext } from "@/context/AppContext";
import { useToast } from "@/hooks/use-toast";
import { verifyId, VerifyIdOutput } from "@/ai/flows/verify-id";
import { Alert, AlertTitle, AlertDescription } from "./ui/alert";
import { Progress } from "./ui/progress";
import { useTranslation } from "@/hooks/useTranslation";
import { suggestCrops } from "@/ai/flows/suggest-crops";
import {
  INDIAN_STATES,
  getDistrictsForState,
  getCurrentIndianSeason,
} from "@/lib/india-locations";

export type FarmerData = {
  name: string;
  phone: string;
  state?: string;
  district: string;
  village: string;
  crop: string;
  secondaryCrop: string;
  language: string;
  prefersVoice?: boolean;
  idProof?: string;
};

const CROP_OPTIONS = [
  "Apples", "Bananas", "Barley", "Chickpeas", "Coffee", "Corn", "Cotton",
  "Grapes", "Jute", "Lentils", "Mangoes", "Millet", "Mustard", "Onions",
  "Potatoes", "Rice", "Soybeans", "Sugarcane", "Tea", "Tomatoes", "Wheat",
];

const LANGUAGE_OPTIONS = [
  "English", "Hindi", "Bengali", "Telugu", "Marathi",
  "Tamil", "Urdu", "Gujarati", "Kannada", "Punjabi",
];

const initialFormData: FarmerData = {
  name: '',
  phone: '',
  state: '',
  district: '',
  village: '',
  crop: '',
  secondaryCrop: '',
  language: 'English',
  prefersVoice: false,
  idProof: '',
};

type VerificationStatus = 'unverified' | 'pending' | 'success' | 'failed';
type FilePreview = { url: string; type: 'image' } | { name: string; type: 'pdf' };

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function UserManagement({ isAdmin = false }: { isAdmin?: boolean }) {
  const { registeredFarmer, setRegisteredFarmer, isLoaded } = useAppContext();
  const [formData, setFormData] = useState<FarmerData>(initialFormData);
  const [mode, setMode] = useState<'manual' | 'csv'>('manual');
  const [pincode, setPincode] = useState('');
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [villageOptions, setVillageOptions] = useState<string[]>([]);
  const [customVillageMode, setCustomVillageMode] = useState(false);

  const [filePreview, setFilePreview] = useState<FilePreview | null>(null);
  const [isVerifyPending, startVerifyTransition] = useTransition();
  const [isRegisterPending, startRegisterTransition] = useTransition();
  const [isSuggestPending, startSuggestTransition] = useTransition();
  const [isCsvPending, startCsvTransition] = useTransition();
  const [csvSummary, setCsvSummary] = useState<{ inserted: number; skippedDuplicates: number; invalidRows: number } | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>('unverified');
  const [verificationResult, setVerificationResult] = useState<VerifyIdOutput | null>(null);
  const [suggestedCrops, setSuggestedCrops] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const { t } = useTranslation();

  const T = (key: string, defaultText: string) => isAdmin ? defaultText : t(key);

  const districtOptions = useMemo(() => {
    return getDistrictsForState(formData.state || '');
  }, [formData.state]);

  useEffect(() => {
    if (isLoaded) {
      if (registeredFarmer) {
        setFormData({ ...initialFormData, ...registeredFarmer });
        if (registeredFarmer.idProof) {
          if (registeredFarmer.idProof.startsWith('data:image')) {
            setFilePreview({ url: registeredFarmer.idProof, type: 'image' });
          } else if (registeredFarmer.idProof.startsWith('data:application/pdf')) {
            setFilePreview({ name: 'id_proof.pdf', type: 'pdf' });
          }
          setVerificationStatus('success');
        }
      } else {
        setFormData(initialFormData);
        setFilePreview(null);
        setVerificationStatus('unverified');
        setSuggestedCrops([]);
        setVillageOptions([]);
        setCustomVillageMode(false);
        setPincode('');
      }
    }
  }, [registeredFarmer, isLoaded]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSelectChange = (name: keyof FarmerData) => (value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleStateChange = (newState: string) => {
    setFormData(prev => ({ ...prev, state: newState, district: '', village: '' }));
    setVillageOptions([]);
    setCustomVillageMode(false);
    setSuggestedCrops([]);
  };

  const handleDistrictChange = (newDistrict: string) => {
    setFormData(prev => ({ ...prev, district: newDistrict, village: '' }));
    setVillageOptions([]);
    setCustomVillageMode(false);
    setSuggestedCrops([]);
  };

  const handlePincodeLookup = async () => {
    const pin = pincode.trim();
    if (!/^\d{6}$/.test(pin)) {
      toast({
        variant: 'destructive',
        title: 'Invalid Pincode',
        description: 'Enter a valid 6-digit Indian pincode.',
      });
      return;
    }

    setPincodeLoading(true);
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`);
      const json = await res.json();
      const postOffices: Array<{ Name: string; District: string; State: string }> =
        json?.[0]?.PostOffice || [];

      if (!Array.isArray(postOffices) || postOffices.length === 0) {
        toast({
          variant: 'destructive',
          title: 'Pincode Not Found',
          description: 'No post offices found for that pincode. You can select State/District manually.',
        });
        return;
      }

      const rawState = postOffices[0].State || '';
      const matchedState =
        INDIAN_STATES.find((s) => s.toLowerCase() === rawState.toLowerCase()) || rawState;
      const matchedDistrict = postOffices[0].District || '';
      const towns = Array.from(new Set(postOffices.map((p) => p.Name).filter(Boolean))).sort();

      setFormData((prev) => ({
        ...prev,
        state: matchedState,
        district: matchedDistrict,
        village: towns[0] || prev.village,
      }));
      setVillageOptions(towns);
      setCustomVillageMode(false);

      toast({
        title: 'Location Found',
        description: `Loaded ${towns.length} towns/villages in ${matchedDistrict}, ${matchedState}.`,
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Lookup Failed',
        description: 'Could not reach India Post lookup. Please select State and District manually.',
      });
    } finally {
      setPincodeLoading(false);
    }
  };

  const handleCsvUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setCsvSummary(null);

    startCsvTransition(async () => {
      try {
        const text = await file.text();
        const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        if (lines.length < 2) {
          throw new Error('CSV must include a header row and at least one farmer row.');
        }

        const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().trim());
        const farmers = lines.slice(1).map((line) => {
          const cols = parseCsvLine(line);
          const get = (names: string[]) => {
            const idx = headers.findIndex((h) => names.includes(h));
            return idx >= 0 ? (cols[idx] || '').trim() : '';
          };
          return {
            name: get(['name', 'farmer_name', 'farmer name', 'full_name']),
            phone: get(['phone', 'mobile', 'phone_number', 'contact']),
            state: get(['state']),
            district: get(['district']),
            village: get(['village', 'town', 'city']),
            crop: get(['crop', 'primary_crop', 'primary crop']),
            secondaryCrop: get(['secondarycrop', 'secondary_crop', 'secondary crop']),
            language: get(['language', 'lang']) || 'Hindi',
          };
        });

        const res = await fetch('/api/farmers/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ farmers }),
        });

        const payload = await res.json();
        if (!res.ok) {
          throw new Error(payload?.error || 'Bulk import failed.');
        }

        setCsvSummary({
          inserted: payload.inserted ?? 0,
          skippedDuplicates: payload.skippedDuplicates ?? 0,
          invalidRows: payload.invalidRows ?? 0,
        });

        toast({
          title: 'Bulk Import Complete',
          description: `Added ${payload.inserted} farmers (${payload.skippedDuplicates} duplicates skipped).`,
        });
      } catch (err: any) {
        toast({
          variant: 'destructive',
          title: 'CSV Import Failed',
          description: err?.message || 'Could not process the CSV file.',
        });
      } finally {
        if (csvInputRef.current) csvInputRef.current.value = '';
      }
    });
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 4 * 1024 * 1024) {
        toast({
          variant: "destructive",
          title: "File too large",
          description: "Please upload a file smaller than 4 MB.",
        });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUri = reader.result as string;
        setFormData(prev => ({ ...prev, idProof: dataUri }));
        if (file.type.startsWith('image/')) {
          setFilePreview({ url: dataUri, type: 'image' });
        } else if (file.type === 'application/pdf') {
          setFilePreview({ name: file.name, type: 'pdf' });
        }
        setVerificationStatus('unverified');
        setVerificationResult(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveFile = () => {
    setFormData(prev => ({ ...prev, idProof: undefined }));
    setFilePreview(null);
    setVerificationStatus('unverified');
    setVerificationResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleVerify = () => {
    if (!formData.idProof) {
      toast({ variant: "destructive", title: "No ID selected", description: "Please upload an ID document to verify." });
      return;
    }
    setVerificationResult(null);
    setVerificationStatus('pending');
    startVerifyTransition(async () => {
      try {
        const result = await verifyId({ photoDataUri: formData.idProof! });
        setVerificationResult(result);
        if (result.isIdCard) {
          setVerificationStatus('success');
          if (result.extractedName) {
            setFormData(prev => ({ ...prev, name: result.extractedName! }));
          }
          toast({ title: "ID Verified", description: result.reason });
        } else {
          setVerificationStatus('failed');
          toast({ variant: "destructive", title: "Verification Failed", description: result.reason });
        }
      } catch (error) {
        console.error("Verification failed:", error);
        setVerificationStatus('failed');
        setVerificationResult({ isIdCard: false, reason: 'An unexpected error occurred during verification.' });
        toast({ variant: "destructive", title: "Verification Error", description: "Could not verify the ID. Please try again." });
      }
    });
  };

  async function registerFarmerInMongoDB(data: FarmerData) {
    const normalizedPhone = data.phone.trim().startsWith('+')
      ? data.phone.trim()
      : `+${data.phone.trim()}`;

    const res = await fetch('/api/farmers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: data.name.trim(),
        phone: normalizedPhone,
        state: (data.state || '').trim(),
        district: data.district.trim(),
        village: data.village.trim(),
        crop: data.crop.trim(),
        secondaryCrop: (data.secondaryCrop || '').trim(),
        language: (data.language || '').trim() || 'English',
        prefersVoice: Boolean(data.prefersVoice),
      }),
    });

    if (!res.ok) {
      const payload = await res.json().catch(() => ({}));
      throw new Error(payload?.error || payload?.message || 'MongoDB unavailable.');
    }
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (formData.idProof && verificationStatus !== 'success') {
      toast({
        variant: "destructive",
        title: "ID Not Verified",
        description: "Please verify the uploaded ID document or remove it before registering.",
      });
      return;
    }

    startRegisterTransition(async () => {
      let savedInDb = false;
      let dbError = '';
      try {
        await registerFarmerInMongoDB(formData);
        savedInDb = true;
      } catch (error: any) {
        dbError = error?.message || 'Could not reach database.';
        console.warn("MongoDB registration skipped or offline:", dbError);
      }

      setRegisteredFarmer({
        ...formData,
        language: (formData.language || '').trim() || 'English',
      });

      if (savedInDb) {
        toast({
          title: "Farmer Registered",
          description: `${formData.name} is saved to MongoDB and ready to receive SMS alerts.`,
        });
      } else {
        toast({
          variant: "destructive",
          title: "Saved Locally Only",
          description: `${formData.name} is active for this session, but database save failed: ${dbError}`,
        });
      }
    });
  };

  const handleSuggestCrops = () => {
    if (!formData.state && !formData.district) {
      toast({
        variant: "destructive",
        title: "Location Needed",
        description: "Select a state and district first to see regional crop suggestions.",
      });
      return;
    }
    setSuggestedCrops([]);
    startSuggestTransition(async () => {
      try {
        const result = await suggestCrops({
          state: formData.state,
          district: formData.district,
          village: formData.village,
          season: getCurrentIndianSeason(),
          location: [formData.village, formData.district, formData.state].filter(Boolean).join(', '),
        });
        setSuggestedCrops(result.suggestedCrops);
      } catch (error) {
        console.error("Crop suggestion failed:", error);
        toast({
          variant: "destructive",
          title: "Suggestion Error",
          description: "Could not load crop suggestions right now.",
        });
      }
    });
  };

  const handleReset = () => {
    setRegisteredFarmer(null);
  };

  const requiredFields = [
    formData.name,
    formData.phone,
    formData.state,
    formData.district,
    formData.village,
    formData.crop,
  ];
  const filledCount = requiredFields.filter(Boolean).length;
  const isFormValid = filledCount === 6 && (!formData.idProof || verificationStatus === 'success');

  if (!isLoaded) {
    return (
      <Card className="rounded-2xl p-12 flex items-center justify-center border-border/80">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
      </Card>
    );
  }

  return (
    <Card className="rounded-2xl border-border/80 shadow-sm overflow-hidden">
      <CardHeader className="bg-muted/30 border-b border-border/70 px-6 py-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              {registeredFarmer ? <UserCheck className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
            </div>
            <div>
              <CardTitle className="text-lg font-bold text-foreground">
                {registeredFarmer
                  ? T('userManagement.currentFarmer', 'Active Farmer Profile')
                  : T('userManagement.registration', 'Register a Farmer')}
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                {registeredFarmer
                  ? T('userManagement.ready', 'This farmer is subscribed to receive weather, mandi, and crop SMS alerts.')
                  : T('userManagement.registerPrompt', 'Add a farmer manually or import a CSV sheet of consented farmers.')}
              </CardDescription>
            </div>
          </div>

          {!registeredFarmer && isAdmin && (
            <div className="flex items-center gap-1 p-1 bg-background border border-border rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setMode('manual')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  mode === 'manual' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Single Form
              </button>
              <button
                type="button"
                onClick={() => setMode('csv')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  mode === 'csv' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Bulk CSV
              </button>
            </div>
          )}

          {!registeredFarmer && !isAdmin && (
            <Badge variant="outline" className="w-fit text-xs font-medium bg-background">
              {filledCount}/6 required details
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-6 md:p-8">
        {registeredFarmer ? (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border/70">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold text-xl tracking-wide shadow-sm shrink-0">
                  {registeredFarmer.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-bold text-foreground">{registeredFarmer.name}</h3>
                    <BadgeCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                  </div>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    {[registeredFarmer.village, registeredFarmer.district, registeredFarmer.state].filter(Boolean).join(', ')}
                  </p>
                </div>
              </div>

              <Badge className="w-fit bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-50 px-3 py-1.5 text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                Active SMS Subscriber
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="p-4 rounded-xl bg-muted/40 border border-border/60 space-y-1">
                <span className="text-xs text-muted-foreground flex items-center gap-1.5 font-medium">
                  <Phone className="w-3.5 h-3.5 text-primary" /> Mobile Number
                </span>
                <p className="text-sm font-semibold font-mono text-foreground">{registeredFarmer.phone}</p>
              </div>

              <div className="p-4 rounded-xl bg-muted/40 border border-border/60 space-y-1">
                <span className="text-xs text-muted-foreground flex items-center gap-1.5 font-medium">
                  <MapPin className="w-3.5 h-3.5 text-primary" /> Location
                </span>
                <p className="text-sm font-semibold text-foreground truncate">
                  {[registeredFarmer.village, registeredFarmer.district, registeredFarmer.state].filter(Boolean).join(', ')}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-muted/40 border border-border/60 space-y-1">
                <span className="text-xs text-muted-foreground flex items-center gap-1.5 font-medium">
                  <Leaf className="w-3.5 h-3.5 text-primary" /> Crops Grown
                </span>
                <p className="text-sm font-semibold text-foreground truncate">
                  {registeredFarmer.crop}
                  {registeredFarmer.secondaryCrop ? `, ${registeredFarmer.secondaryCrop}` : ''}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-muted/40 border border-border/60 space-y-1">
                <span className="text-xs text-muted-foreground flex items-center gap-1.5 font-medium">
                  <Globe className="w-3.5 h-3.5 text-primary" /> Alerts Language
                </span>
                <p className="text-sm font-semibold text-foreground">
                  {registeredFarmer.language}
                  {registeredFarmer.prefersVoice ? ' + Voice Call' : ''}
                </p>
              </div>
            </div>

            {registeredFarmer.idProof && filePreview?.type === 'image' && (
              <div className="p-4 rounded-xl bg-muted/30 border border-border/60 flex items-center gap-4">
                <Image
                  src={filePreview.url}
                  alt="Verified ID Proof"
                  width={120}
                  height={76}
                  className="rounded-lg object-cover border shadow-sm"
                />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    ID Proof Verified (Session Only)
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Document is not stored in browser storage or MongoDB for privacy.
                  </p>
                </div>
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <Button onClick={handleReset} variant="outline" className="rounded-xl gap-2">
                <FilePenLine className="w-4 h-4" />
                <span>{T('userManagement.registerAnother', 'Register Another Farmer')}</span>
              </Button>
            </div>
          </div>
        ) : mode === 'csv' && isAdmin ? (
          <div className="space-y-5">
            <div
              className="border-2 border-dashed border-border hover:border-primary/60 rounded-2xl p-8 text-center cursor-pointer bg-muted/20 hover:bg-primary/5 transition-all"
              onClick={() => csvInputRef.current?.click()}
            >
              <input
                type="file"
                ref={csvInputRef}
                onChange={handleCsvUpload}
                accept=".csv,text/csv"
                className="hidden"
              />
              <div className="flex flex-col items-center gap-2.5">
                <div className="w-12 h-12 rounded-full bg-background border flex items-center justify-center shadow-sm">
                  {isCsvPending ? (
                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                  ) : (
                    <FileSpreadsheet className="w-6 h-6 text-primary" />
                  )}
                </div>
                <p className="text-sm font-semibold text-foreground">
                  {isCsvPending ? 'Importing farmers into MongoDB...' : 'Click to upload a farmers CSV file'}
                </p>
                <p className="text-xs text-muted-foreground max-w-md">
                  Required columns: <code className="font-mono text-[11px] bg-muted px-1.5 py-0.5 rounded">name, phone, state, district, village, crop</code>
                  <br />Optional: <code className="font-mono text-[11px] bg-muted px-1.5 py-0.5 rounded">secondaryCrop, language</code> (duplicates skipped automatically)
                </p>
              </div>
            </div>

            {csvSummary && (
              <Alert className="rounded-xl border-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/30">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <AlertTitle>Import Summary</AlertTitle>
                <AlertDescription className="text-xs">
                  Added <strong>{csvSummary.inserted}</strong> new farmers • Skipped <strong>{csvSummary.skippedDuplicates}</strong> duplicates • <strong>{csvSummary.invalidRows}</strong> invalid rows.
                </AlertDescription>
              </Alert>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-8">
            {/* Section 1: Personal & Location Details */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center">
                    1
                  </span>
                  <h3 className="text-sm font-bold text-foreground">Personal & Location Details</h3>
                </div>
                <Badge variant="outline" className="text-[11px] font-medium">
                  {filledCount}/6 required
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pl-0 md:pl-8">
                <div className="space-y-1.5">
                  <label htmlFor="name" className="text-xs font-semibold text-foreground">
                    {T('userManagement.farmerName', 'Full Name')} <span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="name"
                      name="name"
                      placeholder="e.g., Ramesh Kumar"
                      value={formData.name}
                      onChange={handleChange}
                      required
                      className="pl-10 h-11 rounded-xl bg-background"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="phone" className="text-xs font-semibold text-foreground">
                    {T('userManagement.phone', 'Mobile Number')} <span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="phone"
                      name="phone"
                      type="tel"
                      placeholder="e.g., +919876543210"
                      value={formData.phone}
                      onChange={handleChange}
                      required
                      className="pl-10 h-11 rounded-xl bg-background font-mono text-sm"
                    />
                  </div>
                </div>

                {/* Optional Pincode auto-fill */}
                <div className="space-y-1.5 md:col-span-2">
                  <label htmlFor="pincode" className="text-xs font-semibold text-foreground">
                    Pincode Auto-Fill <span className="text-muted-foreground font-normal">(optional — fills State, District & Village list)</span>
                  </label>
                  <div className="flex gap-2 max-w-sm">
                    <Input
                      id="pincode"
                      placeholder="e.g., 302001"
                      maxLength={6}
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                      className="h-10 rounded-xl bg-background font-mono"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handlePincodeLookup}
                      disabled={pincodeLoading || pincode.length !== 6}
                      className="rounded-xl gap-1.5 shrink-0"
                    >
                      {pincodeLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                      Lookup
                    </Button>
                  </div>
                </div>

                {/* State dropdown */}
                <div className="space-y-1.5">
                  <label htmlFor="state-select" className="text-xs font-semibold text-foreground">
                    State / UT <span className="text-destructive">*</span>
                  </label>
                  <Select value={formData.state || ''} onValueChange={handleStateChange} required>
                    <SelectTrigger id="state-select" className="h-11 rounded-xl bg-background">
                      <SelectValue placeholder="Select state" />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      {INDIAN_STATES.map((st) => (
                        <SelectItem key={st} value={st}>{st}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* District dropdown (cascading from State) */}
                <div className="space-y-1.5">
                  <label htmlFor="district-select" className="text-xs font-semibold text-foreground">
                    District <span className="text-destructive">*</span>
                  </label>
                  {districtOptions.length > 0 ? (
                    <Select
                      value={formData.district}
                      onValueChange={handleDistrictChange}
                      required
                    >
                      <SelectTrigger id="district-select" className="h-11 rounded-xl bg-background">
                        <SelectValue placeholder="Select district" />
                      </SelectTrigger>
                      <SelectContent className="max-h-72">
                        {districtOptions.map((d) => (
                          <SelectItem key={d} value={d}>{d}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      id="district-select"
                      name="district"
                      placeholder={formData.state ? "Enter district" : "Select a state first"}
                      value={formData.district}
                      onChange={handleChange}
                      disabled={!formData.state}
                      required
                      className="h-11 rounded-xl bg-background"
                    />
                  )}
                </div>

                {/* Village / Town (dropdown after pincode lookup OR manual input) */}
                <div className="space-y-1.5 md:col-span-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="village" className="text-xs font-semibold text-foreground">
                      {T('userManagement.location', 'Village / Town')} <span className="text-destructive">*</span>
                    </label>
                    {villageOptions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCustomVillageMode((prev) => !prev)}
                        className="text-[11px] font-semibold text-primary hover:underline"
                      >
                        {customVillageMode ? 'Pick from dropdown' : 'Type manually instead'}
                      </button>
                    )}
                  </div>

                  {villageOptions.length > 0 && !customVillageMode ? (
                    <Select value={formData.village} onValueChange={handleSelectChange('village')} required>
                      <SelectTrigger id="village" className="h-11 rounded-xl bg-background">
                        <SelectValue placeholder="Select village / town" />
                      </SelectTrigger>
                      <SelectContent className="max-h-72">
                        {villageOptions.map((v) => (
                          <SelectItem key={v} value={v}>{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <div className="relative">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="village"
                        name="village"
                        placeholder={formData.district ? `Enter village/town in ${formData.district}` : "Enter village or town"}
                        value={formData.village}
                        onChange={handleChange}
                        required
                        className="pl-10 h-11 rounded-xl bg-background"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            <hr className="border-border/70" />

            {/* Section 2: Crops & Language */}
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center">
                  2
                </span>
                <h3 className="text-sm font-bold text-foreground">Crops & SMS Language</h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pl-0 md:pl-8">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="crop-select" className="text-xs font-semibold text-foreground">
                      {T('userManagement.primaryCropLabel', 'Primary Crop')} <span className="text-destructive">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleSuggestCrops}
                      disabled={isSuggestPending || (!formData.state && !formData.district)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline disabled:opacity-40 disabled:no-underline"
                    >
                      {isSuggestPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Lightbulb className="w-3 h-3" />}
                      Suggest ({getCurrentIndianSeason()})
                    </button>
                  </div>
                  <Select name="crop" value={formData.crop} onValueChange={handleSelectChange('crop')} required>
                    <SelectTrigger id="crop-select" className="h-11 rounded-xl bg-background">
                      <SelectValue placeholder={T('userManagement.selectCrop', 'Select primary crop')} />
                    </SelectTrigger>
                    <SelectContent>
                      {CROP_OPTIONS.map((crop) => (
                        <SelectItem key={crop} value={crop}>{crop}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {suggestedCrops.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {suggestedCrops.map((crop) => (
                        <Badge
                          key={crop}
                          variant="outline"
                          className="cursor-pointer hover:bg-primary/10 hover:border-primary/40 text-[11px] font-medium"
                          onClick={() => handleSelectChange('crop')(crop)}
                        >
                          {crop}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="secondary-crop-select" className="text-xs font-semibold text-foreground">
                    {T('userManagement.secondaryCropLabel', 'Secondary Crop')} <span className="text-muted-foreground font-normal">(optional)</span>
                  </label>
                  <Select name="secondaryCrop" value={formData.secondaryCrop} onValueChange={handleSelectChange('secondaryCrop')}>
                    <SelectTrigger id="secondary-crop-select" className="h-11 rounded-xl bg-background">
                      <SelectValue placeholder={T('userManagement.selectSecondaryCrop', 'Select if applicable')} />
                    </SelectTrigger>
                    <SelectContent>
                      {CROP_OPTIONS.map((crop) => (
                        <SelectItem key={crop} value={crop}>{crop}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="language-select" className="text-xs font-semibold text-foreground">
                    {T('userManagement.preferredLanguage', 'Preferred SMS Language')}
                  </label>
                  <Select name="language" value={formData.language} onValueChange={handleSelectChange('language')}>
                    <SelectTrigger id="language-select" className="h-11 rounded-xl bg-background">
                      <SelectValue placeholder={T('userManagement.selectLanguage', 'Select language')} />
                    </SelectTrigger>
                    <SelectContent>
                      {LANGUAGE_OPTIONS.map((lang) => (
                        <SelectItem key={lang} value={lang}>{lang}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Voice Call opt-in for farmers who prefer listening over reading */}
                <div className="md:col-span-3">
                  <label
                    htmlFor="prefers-voice"
                    className="flex items-start gap-3 p-3.5 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 cursor-pointer hover:border-primary/40 transition-colors"
                  >
                    <input
                      id="prefers-voice"
                      type="checkbox"
                      checked={Boolean(formData.prefersVoice)}
                      onChange={(e) => setFormData((prev) => ({ ...prev, prefersVoice: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 rounded border-border accent-emerald-600"
                    />
                    <div className="space-y-0.5">
                      <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <PhoneCall className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        Also call with a voice message in my language (बोलकर सुनें)
                      </span>
                      <p className="text-[11px] text-muted-foreground">
                        Recommended if reading SMS is difficult — alerts will also be spoken aloud in {formData.language || 'your language'}.
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            <hr className="border-border/70" />

            {/* Section 3: Identity Document (Optional) */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center">
                    3
                  </span>
                  <h3 className="text-sm font-bold text-foreground">
                    Identity Verification <span className="text-muted-foreground font-normal text-xs">(optional)</span>
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Lock className="w-3 h-3" />
                  Never stored in browser or database
                </span>
              </div>

              <div className="pl-0 md:pl-8 space-y-3">
                <div
                  className="relative border-2 border-dashed border-border hover:border-primary/60 rounded-2xl p-6 text-center cursor-pointer bg-muted/20 hover:bg-primary/5 transition-all"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    type="file"
                    id="id-proof-upload"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    className="hidden"
                    accept="image/png, image/jpeg, image/webp, application/pdf"
                  />
                  {filePreview ? (
                    <div className="relative group w-fit mx-auto">
                      {filePreview.type === 'image' ? (
                        <Image
                          src={filePreview.url}
                          alt="ID preview"
                          width={220}
                          height={130}
                          className="rounded-xl mx-auto max-h-36 w-auto object-contain border shadow-sm"
                        />
                      ) : (
                        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-background border shadow-sm">
                          <FileText className="w-8 h-8 text-primary" />
                          <span className="text-sm font-semibold text-foreground">{filePreview.name}</span>
                        </div>
                      )}
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        className="absolute -top-2.5 -right-2.5 h-7 w-7 rounded-full shadow-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveFile();
                        }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-muted-foreground">
                      <div className="w-11 h-11 rounded-full bg-background border flex items-center justify-center shadow-sm">
                        <Upload className="w-5 h-5 text-primary" />
                      </div>
                      <p className="text-sm font-semibold text-foreground">
                        {T('userManagement.uploadId', 'Click to upload ID document')}
                      </p>
                      <p className="text-xs">
                        {T('userManagement.idTypes', 'Aadhaar, PAN, Ration Card, or Gas Connection')} • PNG, JPG, PDF (max 4 MB)
                      </p>
                    </div>
                  )}
                </div>

                {filePreview && (
                  <div className="space-y-2.5">
                    <Button
                      type="button"
                      variant={verificationStatus === 'success' ? 'secondary' : 'outline'}
                      onClick={handleVerify}
                      disabled={isVerifyPending || verificationStatus === 'success'}
                      className="rounded-xl gap-2"
                    >
                      {(isVerifyPending || verificationStatus === 'pending') && <><Loader2 className="w-4 h-4 animate-spin" /> Checking document...</>}
                      {verificationStatus === 'unverified' && !isVerifyPending && <><ShieldCheck className="w-4 h-4" /> Verify Document</>}
                      {verificationStatus === 'success' && <><BadgeCheck className="w-4 h-4 text-emerald-600" /> Document Verified</>}
                      {verificationStatus === 'failed' && <><ShieldAlert className="w-4 h-4 text-destructive" /> Retry Verification</>}
                    </Button>

                    {verificationResult && verificationStatus === 'failed' && (
                      <Alert variant="destructive" className="rounded-xl">
                        <ShieldAlert className="h-4 w-4" />
                        <AlertTitle>Verification Failed</AlertTitle>
                        <AlertDescription className="text-xs">{verificationResult.reason}</AlertDescription>
                      </Alert>
                    )}

                    {verificationResult && verificationStatus === 'success' && verificationResult.confidenceScore && (
                      <div className="space-y-1 max-w-xs">
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>Verification Match</span>
                          <span>{(verificationResult.confidenceScore * 100).toFixed(0)}%</span>
                        </div>
                        <Progress value={verificationResult.confidenceScore * 100} className="h-2" />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-border/70">
              <p className="text-xs text-muted-foreground">
                {isFormValid ? (
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Ready to register farmer
                  </span>
                ) : (
                  <span>Please fill all required fields marked with *</span>
                )}
              </p>

              <Button
                type="submit"
                size="lg"
                className="rounded-xl px-8 gap-2 font-semibold shadow-sm"
                disabled={!isFormValid || isRegisterPending}
              >
                {isRegisterPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                <span>{T('userManagement.registerFarmer', 'Register Farmer')}</span>
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
