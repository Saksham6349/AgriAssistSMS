"""
Crop Recommendation Model Training Script
Trains and evaluates a Random Forest Classifier on the Kaggle Crop Recommendation dataset
(N, P, K, Temperature, Humidity, pH, Rainfall) across 22 crops.

Writes:
- ml_service/crop_recommendation_model.joblib
- ml_service/kaggle_crop_stats.json
"""

import os
import json
import datetime
import hashlib
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.metrics import accuracy_score, f1_score
import joblib

DIR = os.path.dirname(os.path.abspath(__file__))
DATASET_PATH = os.path.join(DIR, "Crop_recommendation.csv")
MODEL_OUTPUT_PATH = os.path.join(DIR, "crop_recommendation_model.joblib")
STATS_OUTPUT_PATH = os.path.join(DIR, "kaggle_crop_stats.json")

FEATURES = ['N', 'P', 'K', 'temperature', 'humidity', 'ph', 'rainfall']


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(65536), b''):
            h.update(chunk)
    return h.hexdigest()


def train():
    if not os.path.exists(DATASET_PATH):
        raise FileNotFoundError(f"Dataset not found at {DATASET_PATH}")

    print(f"Loading dataset from {DATASET_PATH}...")
    df = pd.read_csv(DATASET_PATH)
    df.columns = [c.strip() for c in df.columns]
    df = df.dropna(subset=FEATURES + ['label']).drop_duplicates()

    print(f"Cleaned dataset shape: {df.shape} ({df['label'].nunique()} crop classes)")

    X = df[FEATURES]
    y = df['label'].astype(str).str.strip().str.lower()

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )

    clf = RandomForestClassifier(
        n_estimators=200,
        max_depth=18,
        min_samples_leaf=1,
        random_state=42,
        n_jobs=1,
    )
    clf.fit(X_train, y_train)

    y_pred = clf.predict(X_test)
    test_acc = accuracy_score(y_test, y_pred)
    macro_f1 = f1_score(y_test, y_pred, average='macro')

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    cv_scores = cross_val_score(clf, X, y, cv=cv, n_jobs=1)

    print(f"Holdout Test Accuracy : {test_acc * 100:.2f}%")
    print(f"Holdout Macro F1      : {macro_f1 * 100:.2f}%")
    print(f"5-Fold CV Accuracy    : {cv_scores.mean() * 100:.2f}% (+/- {cv_scores.std() * 100:.2f}%)")

    # Save per-crop real summary stats computed directly from the dataset
    stats = {}
    for crop_name, group in df.groupby(y):
        stats[crop_name] = {
            feat: {
                "mean": round(float(group[feat].mean()), 2),
                "std": round(float(group[feat].std()), 2),
                "min": round(float(group[feat].min()), 2),
                "max": round(float(group[feat].max()), 2),
            }
            for feat in FEATURES
        }

    with open(STATS_OUTPUT_PATH, 'w') as f:
        json.dump(stats, f, indent=2)

    artifact = {
        'model': clf,
        'features': FEATURES,
        'classes': clf.classes_.tolist(),
        'dataset_source': 'Kaggle Crop Recommendation Dataset',
        'dataset_rows': int(len(df)),
        'dataset_sha256': sha256_file(DATASET_PATH),
        'trained_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'accuracy': round(float(test_acc * 100), 2),
        'macro_f1': round(float(macro_f1 * 100), 2),
        'cv_mean': round(float(cv_scores.mean() * 100), 2),
        'cv_std': round(float(cv_scores.std() * 100), 2),
        'model_name': 'RandomForestClassifier (200 trees, scikit-learn)',
    }

    tmp_path = f"{MODEL_OUTPUT_PATH}.tmp"
    joblib.dump(artifact, tmp_path)
    os.replace(tmp_path, MODEL_OUTPUT_PATH)
    print(f"Saved model artifact to {MODEL_OUTPUT_PATH}")
    print(f"Saved crop statistics to {STATS_OUTPUT_PATH}")


if __name__ == '__main__':
    train()
