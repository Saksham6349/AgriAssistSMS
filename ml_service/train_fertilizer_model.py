"""
Fertilizer Recommendation Model Training Script
Trains and evaluates a Random Forest Classifier on Fertilizer_Prediction.csv.
Also saves normalized class lists (lowercase lookups) so app.py never hits KeyError
or fails on case differences.

Note: The bundled Kaggle Fertilizer_Prediction.csv has ~99 rows, so CV metrics
will reflect small-sample variance. Drop in a larger verified CSV to retrain.
"""

import os
import datetime
import hashlib
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.preprocessing import LabelEncoder
from sklearn.metrics import accuracy_score, f1_score
import joblib

DIR = os.path.dirname(os.path.abspath(__file__))
DATASET_PATH = os.path.join(DIR, "Fertilizer_Prediction.csv")
MODEL_OUTPUT_PATH = os.path.join(DIR, "fertilizer_model.joblib")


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

    # Normalize column headers (handles trailing spaces and Kaggle 'Temparature' typo)
    df.columns = [col.strip() for col in df.columns]
    df = df.rename(columns={
        'Temparature': 'Temperature',
        'Phosphorous': 'Phosphorus',
    })

    required = ['Temperature', 'Humidity', 'Moisture', 'Soil Type', 'Crop Type', 'Nitrogen', 'Potassium', 'Phosphorus', 'Fertilizer Name']
    df = df.dropna(subset=required).drop_duplicates()

    df['Soil Type'] = df['Soil Type'].astype(str).str.strip()
    df['Crop Type'] = df['Crop Type'].astype(str).str.strip()
    df['Fertilizer Name'] = df['Fertilizer Name'].astype(str).str.strip()

    print(f"Cleaned dataset shape: {df.shape} ({df['Fertilizer Name'].nunique()} fertilizer classes)")

    soil_encoder = LabelEncoder()
    crop_encoder = LabelEncoder()
    fertilizer_encoder = LabelEncoder()

    df['Soil_Code'] = soil_encoder.fit_transform(df['Soil Type'])
    df['Crop_Code'] = crop_encoder.fit_transform(df['Crop Type'])
    df['Target'] = fertilizer_encoder.fit_transform(df['Fertilizer Name'])

    feature_cols = [
        'Temperature', 'Humidity', 'Moisture',
        'Soil_Code', 'Crop_Code',
        'Nitrogen', 'Potassium', 'Phosphorus',
    ]
    X = df[feature_cols]
    y = df['Target']

    min_class_count = int(y.value_counts().min())
    stratify_y = y if min_class_count >= 2 else None

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=stratify_y
    )

    clf = RandomForestClassifier(
        n_estimators=200,
        max_depth=12,
        random_state=42,
        n_jobs=1,
    )
    clf.fit(X_train, y_train)

    y_pred = clf.predict(X_test)
    test_acc = accuracy_score(y_test, y_pred)
    macro_f1 = f1_score(y_test, y_pred, average='macro', zero_division=0)

    n_splits = max(2, min(5, min_class_count))
    cv = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=42)
    cv_scores = cross_val_score(clf, X, y, cv=cv, n_jobs=1)

    print(f"Holdout Test Accuracy : {test_acc * 100:.2f}% (n_test={len(X_test)})")
    print(f"Holdout Macro F1      : {macro_f1 * 100:.2f}%")
    print(f"{n_splits}-Fold CV Accuracy    : {cv_scores.mean() * 100:.2f}% (+/- {cv_scores.std() * 100:.2f}%)")

    artifact = {
        'model': clf,
        'features': feature_cols,
        'soil_classes': soil_encoder.classes_.tolist(),
        'crop_classes': crop_encoder.classes_.tolist(),
        'fertilizer_classes': fertilizer_encoder.classes_.tolist(),
        'dataset_source': 'Kaggle Fertilizer Prediction Dataset',
        'dataset_rows': int(len(df)),
        'dataset_sha256': sha256_file(DATASET_PATH),
        'trained_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'accuracy': round(float(test_acc * 100), 2),
        'macro_f1': round(float(macro_f1 * 100), 2),
        'cv_mean': round(float(cv_scores.mean() * 100), 2),
        'cv_std': round(float(cv_scores.std() * 100), 2),
        'cv_folds': n_splits,
        'model_name': 'RandomForestClassifier (200 trees, scikit-learn)',
    }

    tmp_path = f"{MODEL_OUTPUT_PATH}.tmp"
    joblib.dump(artifact, tmp_path)
    os.replace(tmp_path, MODEL_OUTPUT_PATH)
    print(f"Saved model artifact to {MODEL_OUTPUT_PATH}")


if __name__ == '__main__':
    train()
