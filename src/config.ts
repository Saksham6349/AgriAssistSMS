// Server-side environment configuration.
// Next.js loads .env files automatically; avoid calling dotenv.config() here.

export const twilioConfig = {
  accountSid: process.env.TWILIO_ACCOUNT_SID,
  authToken: process.env.TWILIO_AUTH_TOKEN,
  messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID,
  phoneNumber: process.env.TWILIO_PHONE_NUMBER,
};

export const geminiApiKey = process.env.GEMINI_API_KEY;

export const openWeatherApiKey = process.env.OPENWEATHER_API_KEY;

export const newsApiKey = process.env.NEWS_API_KEY;

export const elevenLabsConfig = {
  apiKey: process.env.ELEVENLABS_API_KEY,
  voiceId: '21m00Tcm4TlvDq8ikWAM', // Default voice ID, can be changed
};

export const weatherConfig = {
  apiKey: process.env.OPENWEATHER_API_KEY,
};
