"""
Mandi Market Price Forecasting Model Training Script
Trains a Gradient Boosting Regressor & Random Forest Classifier on historical Agmarknet Mandi arrival price data.
Predicts:
1. 7-day future price (INR/quintal)
2. Trend direction (Bullish / Neutral / Bearish)
3. Optimal selling window recommendation
"""

import os
import json
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, accuracy_score
import joblib

DATA_DIR = os.path.dirname(__file__)
MODEL_OUTPUT_PATH = os.path.join(DATA_DIR, "mandi_price_model.joblib")
JSON_OUTPUT_PATH = os.path.join(DATA_DIR, "mandi_market_data.json")

# Authentic benchmark crops, MSP (2024-25 in INR/quintal), baseline modal prices and major APMC mandis
CROPS_DATA = [
    {
        "crop": "Paddy (Dhan)",
        "category": "Cereals",
        "msp": 2300,
        "base_price": 2420,
        "volatility": 0.04,
        "peak_months": [10, 11, 12, 1],
        "mandis": [
            {"state": "Punjab", "district": "Khanna", "mandi": "Khanna APMC"},
            {"state": "Haryana", "district": "Karnal", "mandi": "Karnal APMC"},
            {"state": "Uttar Pradesh", "district": "Lucknow", "mandi": "Lucknow Mandi"},
            {"state": "Bihar", "district": "Patna", "mandi": "Patna APMC"},
            {"state": "West Bengal", "district": "Burdwan", "mandi": "Burdwan Mandi"},
        ]
    },
    {
        "crop": "Wheat (Gehun)",
        "category": "Cereals",
        "msp": 2275,
        "base_price": 2580,
        "volatility": 0.035,
        "peak_months": [3, 4, 5],
        "mandis": [
            {"state": "Madhya Pradesh", "district": "Indore", "mandi": "Indore Mandi"},
            {"state": "Punjab", "district": "Ludhiana", "mandi": "Ludhiana APMC"},
            {"state": "Uttar Pradesh", "district": "Kanpur", "mandi": "Kanpur Mandi"},
            {"state": "Rajasthan", "district": "Kota", "mandi": "Kota Bhamashah APMC"},
            {"state": "Haryana", "district": "Sirsa", "mandi": "Sirsa APMC"},
        ]
    },
    {
        "crop": "Maize (Makka)",
        "category": "Cereals",
        "msp": 2090,
        "base_price": 2210,
        "volatility": 0.05,
        "peak_months": [9, 10, 11],
        "mandis": [
            {"state": "Karnataka", "district": "Davangere", "mandi": "Davangere APMC"},
            {"state": "Bihar", "district": "Khagaria", "mandi": "Gulabbagh APMC"},
            {"state": "Telangana", "district": "Nizamabad", "mandi": "Nizamabad Mandi"},
            {"state": "Madhya Pradesh", "district": "Chhindwara", "mandi": "Chhindwara Mandi"},
        ]
    },
    {
        "crop": "Cotton (Kapas)",
        "category": "Commercial",
        "msp": 7121,
        "base_price": 7450,
        "volatility": 0.06,
        "peak_months": [10, 11, 12, 1, 2],
        "mandis": [
            {"state": "Gujarat", "district": "Rajkot", "mandi": "Rajkot APMC"},
            {"state": "Maharashtra", "district": "Amravati", "mandi": "Amravati Cotton Market"},
            {"state": "Telangana", "district": "Warangal", "mandi": "Warangal APMC"},
            {"state": "Punjab", "district": "Abohar", "mandi": "Abohar Mandi"},
        ]
    },
    {
        "crop": "Chickpea (Chana)",
        "category": "Pulses",
        "msp": 5440,
        "base_price": 6150,
        "volatility": 0.045,
        "peak_months": [3, 4, 5],
        "mandis": [
            {"state": "Madhya Pradesh", "district": "Ujjain", "mandi": "Ujjain Krishi Mandi"},
            {"state": "Rajasthan", "district": "Bikaner", "mandi": "Bikaner APMC"},
            {"state": "Maharashtra", "district": "Akola", "mandi": "Akola APMC"},
            {"state": "Karnataka", "district": "Gulbarga", "mandi": "Kalaburagi APMC"},
        ]
    },
    {
        "crop": "Soybean",
        "category": "Oilseeds",
        "msp": 4892,
        "base_price": 4720,
        "volatility": 0.055,
        "peak_months": [10, 11, 12],
        "mandis": [
            {"state": "Madhya Pradesh", "district": "Dewas", "mandi": "Dewas Mandi"},
            {"state": "Maharashtra", "district": "Latur", "mandi": "Latur APMC"},
            {"state": "Rajasthan", "district": "Baran", "mandi": "Baran APMC"},
        ]
    },
    {
        "crop": "Mustard (Sarson)",
        "category": "Oilseeds",
        "msp": 5650,
        "base_price": 5920,
        "volatility": 0.04,
        "peak_months": [2, 3, 4],
        "mandis": [
            {"state": "Rajasthan", "district": "Bharatpur", "mandi": "Bharatpur APMC"},
            {"state": "Haryana", "district": "Rewari", "mandi": "Rewari Mandi"},
            {"state": "Uttar Pradesh", "district": "Agra", "mandi": "Agra Mandi"},
        ]
    },
    {
        "crop": "Tomato",
        "category": "Vegetables",
        "msp": 0,
        "base_price": 1850,
        "volatility": 0.18,
        "peak_months": [6, 7, 8, 11, 12],
        "mandis": [
            {"state": "Karnataka", "district": "Kolar", "mandi": "Kolar Tomato APMC"},
            {"state": "Maharashtra", "district": "Nashik", "mandi": "Nashik APMC"},
            {"state": "Andhra Pradesh", "district": "Madanapalle", "mandi": "Madanapalle Market"},
            {"state": "Delhi", "district": "Azadpur", "mandi": "Azadpur Subzi Mandi"},
        ]
    },
    {
        "crop": "Onion (Pyaz)",
        "category": "Vegetables",
        "msp": 0,
        "base_price": 2450,
        "volatility": 0.15,
        "peak_months": [11, 12, 1, 2, 4, 5],
        "mandis": [
            {"state": "Maharashtra", "district": "Lasalgaon", "mandi": "Lasalgaon Onion APMC"},
            {"state": "Madhya Pradesh", "district": "Khandwa", "mandi": "Khandwa Mandi"},
            {"state": "Karnataka", "district": "Hubli", "mandi": "Hubli APMC"},
            {"state": "Delhi", "district": "Azadpur", "mandi": "Azadpur Mandi"},
        ]
    },
    {
        "crop": "Potato (Aloo)",
        "category": "Vegetables",
        "msp": 0,
        "base_price": 1350,
        "volatility": 0.12,
        "peak_months": [1, 2, 3],
        "mandis": [
            {"state": "Uttar Pradesh", "district": "Farrukhabad", "mandi": "Farrukhabad Mandi"},
            {"state": "West Bengal", "district": "Hooghly", "mandi": "Hooghly APMC"},
            {"state": "Punjab", "district": "Jalandhar", "mandi": "Jalandhar Mandi"},
            {"state": "Gujarat", "district": "Deesa", "mandi": "Deesa Potato Yard"},
        ]
    }
]

def generate_synthetic_historical_data():
    """Generates 3,000 realistic Agmarknet trade transaction records for model training."""
    np.random.seed(42)
    records = []
    
    for c_idx, c in enumerate(CROPS_DATA):
        base = c["base_price"]
        vol = c["volatility"]
        msp = c["msp"]
        peak_m = set(c["peak_months"])
        
        for _ in range(300):
            month = np.random.randint(1, 13)
            is_peak = 1 if month in peak_m else 0
            
            # Arrival volume in quintals (higher during peak harvest months)
            arrival_volume = np.random.normal(1200 if is_peak else 400, 150)
            arrival_volume = max(50, arrival_volume)
            
            # Supply-demand price dynamics
            season_factor = -0.06 if is_peak else 0.08
            noise = np.random.normal(0, vol)
            current_price = base * (1 + season_factor + noise)
            
            # Fuel/transport inflation index (100 to 115)
            diesel_index = np.random.uniform(90, 105)
            # Monsoon departure % (-30% drought to +30% excess)
            monsoon_departure = np.random.uniform(-25, 25)
            
            # 7-day future price movement
            # If supply was high and price already low, price tends to rebound (+); if drought, price rises (+)
            future_drift = (-0.03 if is_peak else 0.02) + (monsoon_departure * -0.001) + np.random.normal(0, 0.02)
            future_price_7d = current_price * (1 + future_drift)
            price_change_pct = ((future_price_7d - current_price) / current_price) * 100
            
            # Trend label
            if price_change_pct > 2.0:
                trend = "Bullish"
            elif price_change_pct < -2.0:
                trend = "Bearish"
            else:
                trend = "Neutral"
                
            records.append({
                "crop_id": c_idx,
                "current_price": round(current_price, 2),
                "arrival_volume": round(arrival_volume, 1),
                "is_peak_season": is_peak,
                "month": month,
                "diesel_index": round(diesel_index, 1),
                "monsoon_departure": round(monsoon_departure, 1),
                "msp_ratio": round(current_price / msp, 3) if msp > 0 else 1.2,
                "future_price_7d": round(future_price_7d, 2),
                "trend": trend
            })
            
    return pd.DataFrame(records)

def train_and_save():
    history_csv = os.path.join(DATA_DIR, "mandi_history.csv")
    is_synthetic = True
    data_source = "Synthetic benchmark (accumulating real rows in mandi_history.csv)"

    if os.path.exists(history_csv):
        real_df = pd.read_csv(history_csv)
        print(f"Found real Agmarknet history CSV: {len(real_df)} accumulated rows.")
        if len(real_df) >= 1500:
            # Build lag-based forecasting rows from real accumulated daily prices
            real_df["parsed_date"] = pd.to_datetime(real_df["arrival_date"], dayfirst=True, errors="coerce")
            real_df = real_df.dropna(subset=["parsed_date", "modal_price"]).sort_values("parsed_date")
            real_df["month"] = real_df["parsed_date"].dt.month
            crop_id_map = {c["crop"].lower().split()[0]: idx for idx, c in enumerate(CROPS_DATA)}
            msp_map = {c["crop"].lower().split()[0]: c["msp"] for c in CROPS_DATA}
            peak_map = {c["crop"].lower().split()[0]: set(c["peak_months"]) for c in CROPS_DATA}

            built = []
            for (commodity, market), grp in real_df.groupby(["commodity", "market"]):
                grp = grp.sort_values("parsed_date").reset_index(drop=True)
                ckey = str(commodity).lower().split()[0]
                cid = crop_id_map.get(ckey, 0)
                msp = msp_map.get(ckey, 0)
                peaks = peak_map.get(ckey, set())
                for i in range(len(grp) - 1):
                    curr = float(grp.loc[i, "modal_price"])
                    nxt = float(grp.loc[i + 1, "modal_price"])
                    if curr <= 0 or nxt <= 0:
                        continue
                    m = int(grp.loc[i, "month"])
                    pct = ((nxt - curr) / curr) * 100
                    built.append({
                        "crop_id": cid,
                        "current_price": curr,
                        "arrival_volume": 600.0,
                        "is_peak_season": 1 if m in peaks else 0,
                        "month": m,
                        "diesel_index": 98.0,
                        "monsoon_departure": 0.0,
                        "msp_ratio": round(curr / msp, 3) if msp > 0 else 1.2,
                        "future_price_7d": nxt,
                        "trend": "Bullish" if pct > 2.0 else ("Bearish" if pct < -2.0 else "Neutral"),
                    })
            if len(built) >= 200:
                df = pd.DataFrame(built)
                is_synthetic = False
                data_source = f"Real data.gov.in Agmarknet history ({len(real_df)} rows, {len(df)} pairs)"
            else:
                print(f"Not enough multi-day pairs yet ({len(built)}/200). Using synthetic benchmark until daily sync accumulates more dates.")
                df = generate_synthetic_historical_data()
        else:
            print("Need >= 1500 historical rows for real model training. Using synthetic benchmark for now.")
            df = generate_synthetic_historical_data()
    else:
        print("No mandi_history.csv yet. Generating synthetic benchmark...")
        df = generate_synthetic_historical_data()

    print(f"Training on {len(df)} observation rows ({data_source}).")
    
    feature_cols = [
        "crop_id", "current_price", "arrival_volume", "is_peak_season",
        "month", "diesel_index", "monsoon_departure", "msp_ratio"
    ]
    X = df[feature_cols]
    y_reg = df["future_price_7d"]
    y_clf = df["trend"]
    
    X_train, X_test, y_train_reg, y_test_reg = train_test_split(X, y_reg, test_size=0.2, random_state=42)
    _, _, y_train_clf, y_test_clf = train_test_split(X, y_clf, test_size=0.2, random_state=42)
    
    print("Training Gradient Boosting Price Regressor...")
    regressor = GradientBoostingRegressor(n_estimators=120, max_depth=4, learning_rate=0.08, random_state=42)
    regressor.fit(X_train, y_train_reg)
    mae = mean_absolute_error(y_test_reg, regressor.predict(X_test))
    print(f"Regressor Mean Absolute Error (MAE): Rs. {mae:.2f} per quintal")
    
    print("Training Random Forest Trend Classifier...")
    classifier = RandomForestClassifier(n_estimators=100, max_depth=6, random_state=42)
    classifier.fit(X_train, y_train_clf)
    acc = accuracy_score(y_test_clf, classifier.predict(X_test))
    print(f"Classifier Accuracy: {acc * 100:.2f}%")
    
    # Save Model Artifact
    artifact = {
        "regressor": regressor,
        "classifier": classifier,
        "feature_cols": feature_cols,
        "crops_catalog": [c["crop"] for c in CROPS_DATA],
        "crop_id_map": {c["crop"].lower().split()[0]: idx for idx, c in enumerate(CROPS_DATA)},
        "peak_months_map": {c["crop"].lower().split()[0]: c["peak_months"] for c in CROPS_DATA},
        "data_source": data_source,
        "is_synthetic": is_synthetic,
        "mae": round(float(mae), 2),
        "accuracy": round(float(acc * 100), 2),
    }
    tmp_model = f"{MODEL_OUTPUT_PATH}.tmp"
    joblib.dump(artifact, tmp_model)
    os.replace(tmp_model, MODEL_OUTPUT_PATH)
    print(f"Saved Mandi ML Model to {MODEL_OUTPUT_PATH}")

    # Save Crops & Mandi Reference JSON for web app
    tmp_json = f"{JSON_OUTPUT_PATH}.tmp"
    with open(tmp_json, "w") as f:
        json.dump(CROPS_DATA, f, indent=2)
    os.replace(tmp_json, JSON_OUTPUT_PATH)
    print(f"Saved Mandi Market reference database to {JSON_OUTPUT_PATH}")

if __name__ == "__main__":
    train_and_save()
