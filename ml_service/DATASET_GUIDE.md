# AgriAssist SMS — Dataset & Retraining Guide

This service is designed to train and serve lightweight scikit-learn models that run comfortably on a standard laptop CPU/RAM while remaining honest about dataset provenance and cross-validation accuracy.

## Currently Bundled Datasets

| Model | File | Rows | Status |
| :--- | :--- | :--- | :--- |
| Crop Recommendation | `ml_service/Crop_recommendation.csv` | 2,200 (22 crops) | **Real Kaggle dataset** |
| Fertilizer Prescription | `ml_service/Fertilizer_Prediction.csv` | 99 (7 fertilizers) | **Real Kaggle dataset (small — upgrade recommended)** |
| Crop Nutrient Reference | `ml_service/fertilizer.csv` | 22 crops | **Reference target NPK/pH/moisture table** |
| Mandi Price Forecast | `ml_service/train_mandi_model.py` | 3,000 generated | **Synthetic benchmark — replace with real Agmarknet CSV** |
| Plant Disease Detection | Gemini Vision (`diagnose-crop-health.ts`) | Cloud VLM | No local fake hash fallback; RGB check in `/predict/disease` is preliminary only |

## Recommended Real Datasets to Upgrade With

Download these manually (Kaggle/data.gov.in require your own account/API key) and place them inside `ml_service/`:

1. **Larger Fertilizer Dataset (Kaggle):**
   - Replace `Fertilizer_Prediction.csv` (99 rows) with a larger verified soil/fertilizer CSV containing columns:
     `Temperature, Humidity, Moisture, Soil Type, Crop Type, Nitrogen, Potassium, Phosphorus, Fertilizer Name`
   - Run: `python ml_service/train_fertilizer_model.py`

2. **Real Daily Mandi Prices (data.gov.in / Agmarknet):**
   - Register for a free API key at `https://data.gov.in` and export the **Current Daily Price of Various Commodities from Various Markets (Mandi)** dataset.
   - Save historical rows as CSV to train a real time-series forecasting model (replacing the synthetic benchmark generator).

3. **Plant Disease Classification (if running fully offline):**
   - Kaggle *New Plant Diseases Dataset* (87k images, 38 classes) — train MobileNetV2/EfficientNet-Lite externally (e.g., Google Colab free GPU) and export to **ONNX** so the laptop/server only runs lightweight CPU inference.

## Retraining Locally

All training scripts use `n_jobs=1` by default for compatibility with Windows/Python 3.13 and low memory usage:

```bash
python ml_service/train_crop_model.py
python ml_service/train_fertilizer_model.py
python ml_service/train_mandi_model.py
```

## Notes

- Model artifacts are written atomically (`*.tmp` → `os.replace`) alongside dataset SHA-256 hashes and real CV metrics.
- `ml_service/app.py` requires `ML_SERVICE_API_KEY` in production (`ENVIRONMENT=production`).
