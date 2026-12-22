'use server';

import {
  SoilAndClimateInput,
  predictOptimalCrops,
  MLRecommendationResult,
} from '@/lib/ml/crop-recommender';

export async function getCropRecommendationAction(
  input: SoilAndClimateInput
): Promise<MLRecommendationResult> {
  const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000';

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.ML_SERVICE_API_KEY) {
      headers['X-API-Key'] = process.env.ML_SERVICE_API_KEY;
    }

    const response = await fetch(`${ML_SERVICE_URL}/predict/crop`, {
      method: 'POST',
      headers,
      body: JSON.stringify(input),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (response.ok) {
      const data = await response.json();
      const inAppResult = predictOptimalCrops(input);
      const apiTop: Array<{ crop: string; confidence: number }> = Array.isArray(data.top_recommendations)
        ? data.top_recommendations
        : [];

      const mergedTopCrops = apiTop.length > 0
        ? apiTop.map((rec) => {
            const existing = inAppResult.topCrops.find(
              (r) => r.crop.toLowerCase() === rec.crop.toLowerCase()
            );
            return {
              ...(existing || inAppResult.topCrops[0]),
              crop: rec.crop,
              confidence: rec.confidence,
            };
          })
        : inAppResult.topCrops;

      return {
        ...inAppResult,
        topCrops: mergedTopCrops,
        primaryRecommendation: mergedTopCrops[0] || inAppResult.primaryRecommendation,
        modelMetadata: {
          algorithm: data.model || 'Python Scikit-Learn RandomForestClassifier (Live FastAPI Service)',
          featuresUsed: ['N', 'P', 'K', 'temperature', 'humidity', 'ph', 'rainfall'],
          inferenceTimeMs: inAppResult.modelMetadata.inferenceTimeMs,
          trainingDataset: `${data.dataset_source || 'Kaggle Crop Recommendation Dataset'}${data.dataset_rows ? ` (${data.dataset_rows} records)` : ''}${data.cv_mean ? ` - ${data.cv_mean}% 5-fold CV` : ''}`,
        },
      };
    }
  } catch {
    // Python service not running; fallback to in-app Kaggle ensemble engine
  }

  return predictOptimalCrops(input);
}
