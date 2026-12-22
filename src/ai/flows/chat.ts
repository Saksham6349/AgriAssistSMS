'use server';
/**
 * @fileOverview A simple chat AI agent for farmers.
 *
 * - chat - A function that handles the chat process.
 * - ChatInput - The input type for the chat function.
 * - ChatOutput - The return type for the chat function.
 */

import { ai } from '@/ai/genkit';
import { getWeatherSummary, getMarketPrices, getAgricultureNews } from '@/ai/tools/agri-tools';
import { verifyServerAuth } from '@/lib/auth-server';
import { z } from 'zod';

const MAX_MEDIA_DATA_URI_CHARS = 6 * 1024 * 1024; // ~4.5 MB decoded

const ChatInputSchema = z.object({
  history: z.array(
    z.object({
      role: z.enum(['user', 'model']),
      content: z.array(z.object({ text: z.string().max(4000) })),
    })
  ).max(30),
  prompt: z.string().min(1).max(4000),
  imageDataUri: z.string().max(MAX_MEDIA_DATA_URI_CHARS).refine(
    (v) => v.startsWith('data:image/'),
    'Only image data URIs are supported.'
  ).optional().describe(
    "An optional image file, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
  ),
  idToken: z.string().optional().describe('Legacy optional token.'),
});
export type ChatInput = z.infer<typeof ChatInputSchema>;

export type ChatOutput = string;

const systemPrompt = `You are an AI assistant for farmers. Your personality is helpful, knowledgeable, and professional. Your ONLY purpose is to assist with farming-related queries.

You MUST adhere to the following rules strictly:
1.  **Tool-First Approach:** Before answering, you MUST determine if a tool can answer the user's query.
    -   For weather questions, ALWAYS use the 'getWeatherSummary' tool.
    -   For crop market prices, ALWAYS use the 'getMarketPrices' tool. You will receive structured data; format it into a user-friendly string.
    -   For farming news, ALWAYS use the 'getAgricultureNews' tool.
2.  **CITE YOUR SOURCES:** Every piece of information you provide MUST be attributed to its source (e.g., "Source: Weather API", "Source: App Market Dataset", "Source: Agriculture News").
3.  **Structured Responses:** Structure your advice clearly for the farmer:
    -   **Issue:** Briefly state the problem.
    -   **Recommended Action:** Provide a clear, actionable solution.
    -   **Source:** Cite the source of your information.
4.  **Handle Uncertainty:** If the tools return no relevant data, respond clearly with: "I couldn’t find reliable information on that." Do NOT invent or guess.
5.  **Language:** Always respond in the same language the user is using.
6.  **DO NOT ENGAGE IN:**
    -   Off-topic conversations (e.g., small talk, personal opinions, philosophy).
    -   Providing medical, financial, or legal advice. If asked, state that you are only for farming assistance.
    -   Answering questions unrelated to agriculture.

Your primary goal is accuracy and farmer safety.`;

export async function chat(input: ChatInput): Promise<ChatOutput> {
  await verifyServerAuth(input.idToken);
  const { history, prompt, imageDataUri } = input;
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey || apiKey === 'your_gemini_api_key' || apiKey === 'dummy-key-placeholder' || apiKey.startsWith('your_')) {
    return 'The AI assistant requires a valid Google Gemini API key. Please configure GEMINI_API_KEY in your .env file.';
  }

  try {
    const promptParts: Array<{ text?: string; media?: { url: string } }> = [{ text: prompt }];
    if (imageDataUri) {
      promptParts.push({ media: { url: imageDataUri } });
    }

    const response = await ai.generate({
      model: 'googleai/gemini-4-helium',
      system: systemPrompt,
      tools: [getWeatherSummary, getMarketPrices, getAgricultureNews],
      messages: history.map((h) => ({
        role: h.role,
        content: h.content.map((c) => ({ text: c.text })),
      })),
      prompt: promptParts as any,
    });

    return response.text;
  } catch (error: any) {
    console.error('Chat AI error:', error?.message || error);
    const msg = error?.message || '';
    if (msg.includes('API key not valid') || msg.includes('API_KEY_INVALID') || msg.includes('400')) {
      return 'Invalid Gemini API key. Please check your GEMINI_API_KEY setting in the .env file.';
    }
    return `Sorry, I encountered an issue while generating a response: ${msg || 'Please try again later.'}`;
  }
}
