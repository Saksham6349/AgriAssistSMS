'use server';
/**
 * @fileOverview Suggests crops suitable for a given Indian state, district, village, and season.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { getCurrentIndianSeason } from '@/lib/india-locations';

const SuggestCropsInputSchema = z.object({
  location: z.string().optional().describe('Combined location fallback.'),
  state: z.string().optional().describe('Indian state or UT.'),
  district: z.string().optional().describe('District within the state.'),
  village: z.string().optional().describe('Village or town name.'),
  season: z.string().optional().describe('Cropping season (Kharif, Rabi, or Zaid).'),
});
export type SuggestCropsInput = z.infer<typeof SuggestCropsInputSchema>;

const SuggestCropsOutputSchema = z.object({
  suggestedCrops: z.array(z.string()).describe('A list of 5-8 crop names suitable for the given location and season.'),
});
export type SuggestCropsOutput = z.infer<typeof SuggestCropsOutputSchema>;

export async function suggestCrops(input: SuggestCropsInput): Promise<SuggestCropsOutput> {
  return suggestCropsFlow(input);
}

const prompt = ai.definePrompt({
  name: 'suggestCropsPrompt',
  input: { schema: SuggestCropsInputSchema },
  output: { schema: SuggestCropsOutputSchema },
  prompt: `You are an expert Indian agricultural advisor. Based on the provided location and cropping season, suggest 5 to 8 crops that are commonly and successfully grown in that area.

State: {{{state}}}
District: {{{district}}}
Village/Town: {{{village}}}
Fallback Location: {{{location}}}
Current Season: {{{season}}}

Return ONLY practical crop names (short English names like "Wheat", "Rice", "Cotton", "Chickpeas", "Soybeans", "Mustard", "Sugarcane", "Corn", "Onions", "Potatoes", "Tomatoes", "Millet").`,
});

const suggestCropsFlow = ai.defineFlow(
  {
    name: 'suggestCropsFlow',
    inputSchema: SuggestCropsInputSchema,
    outputSchema: SuggestCropsOutputSchema,
  },
  async (input) => {
    const season = input.season || getCurrentIndianSeason();
    const enriched = { ...input, season };
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'your_gemini_api_key' || apiKey === 'dummy-key-placeholder' || apiKey.startsWith('your_')) {
      return {
        suggestedCrops: season === 'Kharif'
          ? ['Rice', 'Corn', 'Cotton', 'Soybeans', 'Millet', 'Sugarcane']
          : season === 'Zaid'
          ? ['Tomatoes', 'Onions', 'Corn', 'Millet', 'Potatoes']
          : ['Wheat', 'Chickpeas', 'Potatoes', 'Mustard', 'Onions', 'Barley'],
      };
    }

    try {
      const { output } = await prompt(enriched, { model: 'googleai/gemini-4-helium' });
      return output || {
        suggestedCrops: ['Rice', 'Wheat', 'Corn', 'Cotton', 'Soybeans', 'Chickpeas'],
      };
    } catch (error: any) {
      console.error('suggestCropsFlow error:', error?.message || error);
      return {
        suggestedCrops: ['Rice', 'Wheat', 'Corn', 'Cotton', 'Soybeans', 'Chickpeas'],
      };
    }
  }
);
