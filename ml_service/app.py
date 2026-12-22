"""
FastAPI Machine Learning Inference Server for AgriAssist SMS
Serves predictions for:
1. Soil & Climate Crop Recommendation (/predict/crop)
2. Soil Nutrient Deficit & Fertilizer Prescription (/predict/fertilizer)
3. Mandi Market Price Trend & 7-Day Forecasting (/predict/mandi-prices)
4. Plant Leaf Disease Identification (/predict/disease)
"""

from fastapi import FastAPI, HTTPException, UploadFile, File, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional, List
import numpy as np
import pandas as pd
import joblib
import os
import io
import secrets
import datetime
from sync_agmarknet import scrape_daily_mandi_bulletins

MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
ML_SERVICE_API_KEY = os.getenv("ML_SERVICE_API_KEY", "").strip()
IS_PRODUCTION = os.getenv("ENVIRONMENT", "development").lower() == "production"

app = FastAPI(
    title="AgriAssist ML Microservice",
    description="Machine Learning inference microservice for AgriAssist SMS",
    version="2.0.0"
)

# Restrict CORS to explicit frontend origins (never wildcard with credentials)
allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "http://localhost:9002,http://localhost:3000")
allowed_origins = [o.strip() for o in allowed_origins_env.split(",") if o.strip() and o.strip() != "*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-API-Key"],
)


def verify_api_key(x_api_key: Optional[str] = Header(default=None)):
    """Enforces internal API key authentication when configured or in production."""
    if not ML_SERVICE_API_KEY:
        if IS_PRODUCTION:
            raise HTTPException(status_code=500, detail="Server misconfigured: ML_SERVICE_API_KEY is not set.")
        return
    if not x_api_key or not secrets.compare_digest(x_api_key, ML_SERVICE_API_KEY):
        raise HTTPException(status_code=401, detail="Unauthorized")

DIR = os.path.dirname(__file__)
CROP_MODEL_PATH = os.path.join(DIR, "crop_recommendation_model.joblib")
FERT_MODEL_PATH = os.path.join(DIR, "fertilizer_model.joblib")
MANDI_MODEL_PATH = os.path.join(DIR, "mandi_price_model.joblib")

crop_model_artifact = None
fert_model_artifact = None
mandi_model_artifact = None

if os.path.exists(CROP_MODEL_PATH):
    try:
        crop_model_artifact = joblib.load(CROP_MODEL_PATH)
        print("Loaded Random Forest Crop Model successfully.")
    except Exception as e:
        print(f"Failed loading crop model: {e}")

if os.path.exists(FERT_MODEL_PATH):
    try:
        fert_model_artifact = joblib.load(FERT_MODEL_PATH)
        print("Loaded Random Forest Fertilizer Model successfully.")
    except Exception as e:
        print(f"Failed loading fertilizer model: {e}")

if os.path.exists(MANDI_MODEL_PATH):
    try:
        mandi_model_artifact = joblib.load(MANDI_MODEL_PATH)
        print("Loaded Mandi Forecasting Model successfully.")
    except Exception as e:
        print(f"Failed loading mandi model: {e}")

# ----------------- SCHEMAS -----------------

class SoilInput(BaseModel):
    nitrogen: float = Field(..., ge=0, le=140, description="Nitrogen content (mg/kg)")
    phosphorus: float = Field(..., ge=5, le=145, description="Phosphorus content (mg/kg)")
    potassium: float = Field(..., ge=5, le=205, description="Potassium content (mg/kg)")
    temperature: float = Field(..., ge=8, le=45, description="Temperature (°C)")
    humidity: float = Field(..., ge=14, le=100, description="Relative humidity (%)")
    ph: float = Field(..., ge=3.5, le=9.9, description="Soil pH level")
    rainfall: float = Field(..., ge=20, le=300, description="Rainfall (mm)")

class FertilizerRequest(BaseModel):
    crop: str = "Rice"
    soilType: str = "Loamy"
    nitrogen: float = 40.0
    phosphorus: float = 30.0
    potassium: float = 20.0
    moisture: float = 45.0
    temperature: Optional[float] = 26.0
    humidity: Optional[float] = 60.0

class MandiPriceRequest(BaseModel):
    crop: Optional[str] = "Wheat"
    location: Optional[str] = "Indore"

# ----------------- ENDPOINTS -----------------

@app.get("/health")
def health():
    """Lightweight liveness/readiness probe for containers and load balancers."""
    return {
        "status": "ok",
        "models_loaded": {
            "crop_recommendation": crop_model_artifact is not None,
            "fertilizer_prescription": fert_model_artifact is not None,
            "mandi_forecasting": mandi_model_artifact is not None,
        },
    }

@app.get("/")
def index():
    return {
        "status": "online",
        "service": "AgriAssist SMS Machine Learning Microservice",
        "models": {
            "crop_recommendation": crop_model_artifact is not None,
            "fertilizer_prescription": fert_model_artifact is not None,
            "mandi_forecasting": mandi_model_artifact is not None,
        },
        "endpoints": [
            "/predict/crop",
            "/predict/fertilizer",
            "/predict/mandi-prices",
            "/predict/disease",
            "/sync/agmarknet",
            "/docs"
        ]
    }

@app.post("/sync/agmarknet", dependencies=[Depends(verify_api_key)])
def sync_agmarknet():
    """
    Executes Agmarknet mandi arrival synchronization (POST only, authenticated).
    """
    try:
        report = scrape_daily_mandi_bulletins()
        return report
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Agmarknet sync failed: {str(e)}")

@app.post("/predict/crop", dependencies=[Depends(verify_api_key)])
def predict_crop(data: SoilInput):
    """
    Accepts 7 soil/climate values and returns top recommended crops with probability scores.
    """
    sample = np.array([[
        data.nitrogen,
        data.phosphorus,
        data.potassium,
        data.temperature,
        data.humidity,
        data.ph,
        data.rainfall
    ]])

    if crop_model_artifact is not None:
        clf = crop_model_artifact['model']
        classes = crop_model_artifact['classes']
        features = crop_model_artifact.get('features', ['N', 'P', 'K', 'temperature', 'humidity', 'ph', 'rainfall'])
        sample_df = pd.DataFrame(sample, columns=features)
        probs = clf.predict_proba(sample_df)[0]
        top_indices = np.argsort(probs)[::-1][:4]

        predictions = []
        for idx in top_indices:
            predictions.append({
                "crop": classes[idx].capitalize(),
                "confidence": round(float(probs[idx] * 100), 1)
            })

        return {
            "model": crop_model_artifact.get("model_name", "RandomForestClassifier (scikit-learn)"),
            "dataset_source": crop_model_artifact.get("dataset_source", "Kaggle Crop Recommendation Dataset"),
            "dataset_rows": crop_model_artifact.get("dataset_rows"),
            "test_accuracy": crop_model_artifact.get("accuracy"),
            "cv_mean": crop_model_artifact.get("cv_mean"),
            "is_fallback": False,
            "primary_crop": predictions[0]["crop"],
            "confidence": predictions[0]["confidence"],
            "top_recommendations": predictions
        }
    else:
        raise HTTPException(
            status_code=503,
            detail="Crop recommendation model artifact is not loaded. Run ml_service/train_crop_model.py first."
        )

@app.post("/predict/fertilizer", dependencies=[Depends(verify_api_key)])
def predict_fertilizer(req: FertilizerRequest):
    """
    Predicts optimal fertilizer using the trained model artifact.
    Uses case-insensitive class lookup matching train_fertilizer_model.py.
    """
    if fert_model_artifact is None:
        raise HTTPException(
            status_code=503,
            detail="Fertilizer model artifact is not loaded. Run ml_service/train_fertilizer_model.py first."
        )

    try:
        clf = fert_model_artifact["model"]
        soil_classes = fert_model_artifact["soil_classes"]
        crop_classes = fert_model_artifact["crop_classes"]
        fertilizer_classes = fert_model_artifact["fertilizer_classes"]
        feature_cols = fert_model_artifact.get(
            "features",
            ['Temperature', 'Humidity', 'Moisture', 'Soil_Code', 'Crop_Code', 'Nitrogen', 'Potassium', 'Phosphorus']
        )

        soil_map = {c.strip().lower(): i for i, c in enumerate(soil_classes)}
        crop_map = {c.strip().lower(): i for i, c in enumerate(crop_classes)}

        soil_key = req.soilType.strip().lower()
        crop_key = req.crop.strip().lower()
        soil_code = soil_map.get(soil_key, 0)
        crop_code = crop_map.get(crop_key, 0)

        temp = req.temperature if req.temperature is not None else 26.0
        humidity = req.humidity if req.humidity is not None else 60.0

        sample_df = pd.DataFrame(
            [[temp, humidity, req.moisture, soil_code, crop_code, req.nitrogen, req.potassium, req.phosphorus]],
            columns=feature_cols,
        )
        probs = clf.predict_proba(sample_df)[0]
        pred_idx = int(np.argmax(probs))
        pred_fert = fertilizer_classes[pred_idx]
        confidence = round(float(probs[pred_idx] * 100), 1)

        top_indices = np.argsort(probs)[::-1][:3]
        alternatives = [
            {"fertilizer": fertilizer_classes[int(i)], "confidence": round(float(probs[int(i)] * 100), 1)}
            for i in top_indices
        ]

        return {
            "fertilizer": pred_fert,
            "confidence": confidence,
            "alternatives": alternatives,
            "model": fert_model_artifact.get("model_name", "RandomForestClassifier (scikit-learn)"),
            "dataset_source": fert_model_artifact.get("dataset_source", "Kaggle Fertilizer Prediction Dataset"),
            "dataset_rows": fert_model_artifact.get("dataset_rows"),
            "cv_mean": fert_model_artifact.get("cv_mean"),
            "known_soil_type": soil_key in soil_map,
            "known_crop_type": crop_key in crop_map,
            "crop": req.crop,
            "soilType": req.soilType,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Fertilizer prediction failed: {str(e)}")

@app.post("/predict/mandi-prices", dependencies=[Depends(verify_api_key)])
def predict_mandi_prices(req: MandiPriceRequest):
    """
    Forecasting endpoint: Predicts 7-day future price and trend using real crop/month features.
    """
    crop = req.crop or "Wheat"
    location = req.location or "Indore"

    msp_benchmarks = {
        "wheat": 2275, "paddy": 2300, "rice": 2300, "maize": 2090,
        "cotton": 7121, "chickpea": 5440, "chana": 5440, "soybean": 4892, "mustard": 5650
    }
    base_prices = {
        "wheat": 2580, "paddy": 2420, "rice": 2420, "maize": 2210,
        "cotton": 7450, "chickpea": 6150, "chana": 6150, "soybean": 4720,
        "mustard": 5920, "tomato": 1850, "onion": 2450, "potato": 1350
    }

    crop_lower = crop.lower().split()[0]
    base_modal = base_prices.get(crop_lower, 2400)
    msp = msp_benchmarks.get(crop_lower, 0)
    current_month = datetime.date.today().month

    if mandi_model_artifact is None:
        raise HTTPException(
            status_code=503,
            detail="Mandi price model artifact is not loaded. Run ml_service/train_mandi_model.py first."
        )

    regressor = mandi_model_artifact["regressor"]
    classifier = mandi_model_artifact["classifier"]
    feature_cols = mandi_model_artifact["feature_cols"]
    crop_id_map = mandi_model_artifact.get("crop_id_map", {})
    peak_months_map = mandi_model_artifact.get("peak_months_map", {})

    crop_id = crop_id_map.get(crop_lower, 0)
    is_peak = 1 if current_month in peak_months_map.get(crop_lower, []) else 0
    est_arrival = 1200.0 if is_peak else 400.0
    msp_ratio = (base_modal / msp) if msp > 0 else 1.2

    sample_df = pd.DataFrame(
        [[crop_id, base_modal, est_arrival, is_peak, current_month, 98.0, 0.0, msp_ratio]],
        columns=feature_cols,
    )
    forecast_7d = round(float(regressor.predict(sample_df)[0]), 2)
    trend = str(classifier.predict(sample_df)[0])

    price_change_pct = round(((forecast_7d - base_modal) / base_modal) * 100, 1)

    return {
        "crop": crop,
        "location": location,
        "currentModalPrice": base_modal,
        "minPrice": round(base_modal * 0.94),
        "maxPrice": round(base_modal * 1.06),
        "msp": msp,
        "forecast7Day": forecast_7d,
        "forecast14Day": round(forecast_7d * 1.015, 2),
        "priceChange7DayPct": price_change_pct,
        "trend": trend,
        "model": "GradientBoostingRegressor + RandomForestClassifier",
        "data_source": mandi_model_artifact.get("data_source", "Synthetic benchmark"),
        "is_synthetic": mandi_model_artifact.get("is_synthetic", True),
        "sellingAdvisory": {
            "action": "HOLD" if price_change_pct > 1 else ("SELL" if price_change_pct < -1 else "GRADUAL"),
            "headline": "Favorable price momentum" if price_change_pct > 0 else "High supply pressure",
            "details": f"Expected 7-day target: Rs. {forecast_7d}/quintal."
        }
    }

@app.post("/predict/disease", dependencies=[Depends(verify_api_key)])
async def predict_disease(file: UploadFile = File(...)):
    """
    Accepts an uploaded leaf image (max 5MB, JPEG/PNG/WebP) and performs plant disease classification.
    """
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Unsupported image type. Use JPEG, PNG, or WebP.")

    try:
        contents = await file.read(MAX_UPLOAD_BYTES + 1)
        if len(contents) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="Image too large. Maximum allowed size is 5MB.")

        from PIL import Image
        Image.MAX_IMAGE_PIXELS = 20_000_000
        img = Image.open(io.BytesIO(contents)).convert('RGB')
        
        img_np = np.array(img.resize((128, 128)))
        green_channel = img_np[:, :, 1]
        red_channel = img_np[:, :, 0]
        
        necrotic_ratio = float(np.sum((red_channel > 120) & (green_channel < 90)) / (128 * 128))
        is_healthy = necrotic_ratio < 0.05

        return {
            "crop": "Unknown (use vision model for species identification)",
            "condition": "No major necrotic spotting detected (preliminary check)" if is_healthy else "Possible foliar discoloration/lesion detected (preliminary check)",
            "is_healthy": is_healthy,
            "confidence": None,
            "severity": "None" if is_healthy else ("Moderate" if necrotic_ratio < 0.2 else "Severe"),
            "necrotic_ratio": round(necrotic_ratio, 4),
            "model": "RGB Necrosis Heuristic (not a trained plant-disease CNN)",
            "is_preliminary": True,
            "note": "Do not apply chemical pesticides based on this preliminary color heuristic alone. Use the Gemini Vision diagnosis flow or consult a local agricultural extension officer.",
            "organic_action": "Monitor foliage and maintain airflow." if is_healthy else "Isolate affected leaves and seek confirmed diagnosis before treatment.",
            "chemical_action": "No chemical treatment recommended without confirmed diagnosis."
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Image processing failed: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    reload_enabled = os.getenv("UVICORN_RELOAD", "false").lower() == "true"
    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("app:app", host="0.0.0.0", port=port, reload=reload_enabled)
