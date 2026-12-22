import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';

export interface LiveMandiEntry {
  crop: string;
  category: string;
  msp: number;
  base_price: number;
  state: string;
  district: string;
  mandi: string;
  min_price: number;
  modal_price: number;
  max_price: number;
  arrival_date: string;
  source: string;
}

/**
 * GET /api/mandi-rates?state=...&district=...
 * Serves real Agmarknet mandi rates from ml_service/mandi_market_data.json
 * filtered by State and/or District.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const stateFilter = (searchParams.get('state') || '').trim().toLowerCase();
  const districtFilter = (searchParams.get('district') || '').trim().toLowerCase();

  try {
    const filePath = path.join(process.cwd(), 'ml_service', 'mandi_market_data.json');
    const raw = await fs.readFile(filePath, 'utf-8');
    const catalog = JSON.parse(raw) as Array<{
      crop: string;
      category: string;
      msp: number;
      base_price: number;
      arrival_date?: string;
      source?: string;
      mandis?: Array<{
        state: string;
        district: string;
        mandi: string;
        min_price?: number;
        modal_price?: number;
        max_price?: number;
        arrival_date?: string;
      }>;
    }>;

    const allEntries: LiveMandiEntry[] = [];
    const statesSet = new Set<string>();
    const districtsByState: Record<string, string[]> = {};

    for (const item of catalog) {
      for (const m of item.mandis || []) {
        const st = (m.state || '').trim();
        const dist = (m.district || '').trim();
        if (st) {
          statesSet.add(st);
          if (!districtsByState[st]) districtsByState[st] = [];
          if (dist && !districtsByState[st].includes(dist)) {
            districtsByState[st].push(dist);
          }
        }
        allEntries.push({
          crop: item.crop,
          category: item.category,
          msp: item.msp,
          base_price: item.base_price,
          state: st,
          district: dist,
          mandi: m.mandi,
          min_price: m.min_price ?? Math.round(item.base_price * 0.94),
          modal_price: m.modal_price ?? item.base_price,
          max_price: m.max_price ?? Math.round(item.base_price * 1.06),
          arrival_date: m.arrival_date || item.arrival_date || '',
          source: item.source || 'Agmarknet',
        });
      }
    }

    let filtered = allEntries;
    let matchScope: 'district' | 'state' | 'all' = 'all';

    if (stateFilter && districtFilter) {
      const distMatches = allEntries.filter(
        (e) =>
          e.state.toLowerCase().includes(stateFilter) &&
          e.district.toLowerCase().includes(districtFilter)
      );
      if (distMatches.length > 0) {
        filtered = distMatches;
        matchScope = 'district';
      } else {
        const stateMatches = allEntries.filter((e) =>
          e.state.toLowerCase().includes(stateFilter)
        );
        if (stateMatches.length > 0) {
          filtered = stateMatches;
          matchScope = 'state';
        }
      }
    } else if (stateFilter) {
      filtered = allEntries.filter((e) => e.state.toLowerCase().includes(stateFilter));
      matchScope = 'state';
    } else if (districtFilter) {
      filtered = allEntries.filter((e) => e.district.toLowerCase().includes(districtFilter));
      matchScope = 'district';
    }

    return NextResponse.json({
      matchScope,
      totalMatches: filtered.length,
      states: Array.from(statesSet).sort(),
      districtsByState,
      entries: filtered.slice(0, 60),
    });
  } catch (err) {
    console.error('GET /api/mandi-rates failed:', err);
    return NextResponse.json({ matchScope: 'all', totalMatches: 0, states: [], districtsByState: {}, entries: [] });
  }
}
