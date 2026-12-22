'use server';

import {
  getMandiPriceForecast,
  getAllCropsAndMandis,
  MandiPriceForecast,
} from '@/lib/ml/mandi-forecaster';

export async function fetchMandiPriceForecast(
  crop?: string,
  location?: string
): Promise<MandiPriceForecast> {
  const pythonApiUrl = process.env.ML_SERVICE_URL || 'http://localhost:8000';

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1200);

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.ML_SERVICE_API_KEY) {
      headers['X-API-Key'] = process.env.ML_SERVICE_API_KEY;
    }

    const response = await fetch(`${pythonApiUrl}/predict/mandi-prices`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ crop, location }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      const fallback = getMandiPriceForecast(crop, location);
      const modalPrice = typeof data.currentModalPrice === 'number' ? data.currentModalPrice : fallback.currentModalPrice;
      const msp = typeof data.msp === 'number' ? data.msp : fallback.msp;
      const mspDifferencePct = msp > 0 ? Math.round(((modalPrice - msp) / msp) * 1000) / 10 : fallback.mspDifferencePct;

      return {
        ...fallback,
        currentModalPrice: modalPrice,
        minPrice: typeof data.minPrice === 'number' ? data.minPrice : fallback.minPrice,
        maxPrice: typeof data.maxPrice === 'number' ? data.maxPrice : fallback.maxPrice,
        msp,
        mspDifferencePct,
        forecast7Day: typeof data.forecast7Day === 'number' ? data.forecast7Day : fallback.forecast7Day,
        forecast14Day: typeof data.forecast14Day === 'number' ? data.forecast14Day : fallback.forecast14Day,
        priceChange7DayPct: typeof data.priceChange7DayPct === 'number' ? data.priceChange7DayPct : fallback.priceChange7DayPct,
        trend: data.trend || fallback.trend,
        sellingAdvisory: {
          ...fallback.sellingAdvisory,
          ...(data.sellingAdvisory || {}),
        },
      };
    }
  } catch {
    // Microservice offline - seamlessly fallback to in-app ML engine
  }

  return getMandiPriceForecast(crop, location);
}

export async function getMarketCatalog() {
  return getAllCropsAndMandis();
}

export interface AgmarknetSyncResult {
  success: boolean;
  timestamp: string;
  arrivalDate: string;
  commoditiesSynced: number;
  totalApmcMandis: number;
  portalConnected: boolean;
  message: string;
}

export async function syncLiveAgmarknetAction(): Promise<AgmarknetSyncResult> {
  const pythonApiUrl = process.env.ML_SERVICE_URL || 'http://localhost:8000';
  const now = new Date();
  const todayStr = now.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.ML_SERVICE_API_KEY) {
      headers['X-API-Key'] = process.env.ML_SERVICE_API_KEY;
    }

    const res = await fetch(`${pythonApiUrl}/sync/agmarknet`, {
      method: 'POST',
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      return {
        success: true,
        timestamp: data.timestamp || now.toLocaleTimeString(),
        arrivalDate: data.arrival_date || todayStr,
        commoditiesSynced: data.commodities_synced || 10,
        totalApmcMandis: data.total_apmc_mandis || 40,
        portalConnected: data.portal_connected ?? false,
        message: data.note || 'Mandi catalog refreshed from local snapshot (configure data.gov.in API for live Agmarknet rates).',
      };
    }
  } catch {
    // Microservice offline - fallback to honest status
  }

  return {
    success: false,
    timestamp: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    arrivalDate: todayStr,
    commoditiesSynced: 0,
    totalApmcMandis: 0,
    portalConnected: false,
    message: 'ML service is unreachable. Showing cached reference mandi rates.',
  };
}

