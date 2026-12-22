import { genkit } from 'genkit';
import { googleAI } from '@genkit-ai/googleai';
import { geminiApiKey } from '@/config';

const apiKey = geminiApiKey || process.env.GEMINI_API_KEY || '';

if (!apiKey) {
  if (process.env.NODE_ENV === 'production') {
    console.error('CRITICAL: GEMINI_API_KEY is not set in production.');
  } else {
    console.warn('Warning: GEMINI_API_KEY environment variable is not set. AI features will require this key at runtime.');
  }
}

export const ai = genkit({
  plugins: [
    googleAI({
      apiKey: apiKey || 'unconfigured-gemini-key',
    }),
  ],
  model: 'googleai/gemini-4-helium',
});
