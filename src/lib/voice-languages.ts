/**
 * Maps farmer language names to BCP-47 voice call locale codes.
 */
export const LANGUAGE_TO_VOICE_CODE: Record<string, string> = {
  English: 'en-IN',
  Hindi: 'hi-IN',
  Bengali: 'bn-IN',
  Telugu: 'te-IN',
  Marathi: 'mr-IN',
  Tamil: 'ta-IN',
  Urdu: 'ur-IN',
  Gujarati: 'gu-IN',
  Kannada: 'kn-IN',
  Punjabi: 'pa-IN',
};

export function getVoiceLocaleForLanguage(language?: string): string {
  if (!language) return 'hi-IN';
  return LANGUAGE_TO_VOICE_CODE[language.trim()] || 'hi-IN';
}
