"""
Unit tests for AgriAssist ML microservice endpoints and security guards.
Run with: python -m unittest discover -s ml_service -p "test_*.py" -v
"""

import os
import sys
import unittest
from fastapi import HTTPException

DIR = os.path.dirname(os.path.abspath(__file__))
if DIR not in sys.path:
    sys.path.insert(0, DIR)

import app as ml_app  # noqa: E402


class TestMLService(unittest.TestCase):
    def test_health_endpoint(self):
        result = ml_app.health()
        self.assertEqual(result["status"], "ok")
        self.assertIn("models_loaded", result)
        self.assertTrue(result["models_loaded"]["crop_recommendation"])
        self.assertTrue(result["models_loaded"]["fertilizer_prescription"])
        self.assertTrue(result["models_loaded"]["mandi_forecasting"])

    def test_predict_crop_rice(self):
        res = ml_app.predict_crop(
            ml_app.SoilInput(
                nitrogen=85,
                phosphorus=40,
                potassium=40,
                temperature=24.0,
                humidity=82.0,
                ph=6.5,
                rainfall=220.0,
            )
        )
        self.assertFalse(res["is_fallback"])
        self.assertEqual(res["primary_crop"], "Rice")
        self.assertEqual(res["dataset_rows"], 2200)
        self.assertGreater(res["confidence"], 50.0)
        self.assertEqual(len(res["top_recommendations"]), 4)

    def test_predict_fertilizer_case_insensitive(self):
        res = ml_app.predict_fertilizer(
            ml_app.FertilizerRequest(
                crop="wheat",
                soilType="loamy",
                nitrogen=40,
                phosphorus=0,
                potassium=0,
                moisture=50,
                temperature=33,
                humidity=64,
            )
        )
        self.assertTrue(res["known_soil_type"])
        self.assertTrue(res["known_crop_type"])
        self.assertEqual(res["fertilizer"], "Urea")
        self.assertGreater(res["confidence"], 50.0)
        self.assertIn("alternatives", res)

    def test_predict_mandi_prices_honest_metadata(self):
        res = ml_app.predict_mandi_prices(
            ml_app.MandiPriceRequest(crop="Wheat", location="Indore")
        )
        self.assertEqual(res["crop"], "Wheat")
        self.assertIn("forecast7Day", res)
        self.assertIn("trend", res)
        self.assertTrue(res["is_synthetic"])
        self.assertIn("sellingAdvisory", res)

    def test_api_key_enforcement_when_configured(self):
        orig_key = ml_app.ML_SERVICE_API_KEY
        orig_prod = ml_app.IS_PRODUCTION
        try:
            ml_app.ML_SERVICE_API_KEY = "test-secret-key"
            ml_app.IS_PRODUCTION = True

            # Missing header should fail with 401
            with self.assertRaises(HTTPException) as ctx:
                ml_app.verify_api_key(None)
            self.assertEqual(ctx.exception.status_code, 401)

            # Wrong header should fail with 401
            with self.assertRaises(HTTPException) as ctx:
                ml_app.verify_api_key("wrong-key")
            self.assertEqual(ctx.exception.status_code, 401)

            # Correct header should succeed
            ml_app.verify_api_key("test-secret-key")

            # Missing server key in production should fail closed (500)
            ml_app.ML_SERVICE_API_KEY = ""
            with self.assertRaises(HTTPException) as ctx:
                ml_app.verify_api_key("anything")
            self.assertEqual(ctx.exception.status_code, 500)
        finally:
            ml_app.ML_SERVICE_API_KEY = orig_key
            ml_app.IS_PRODUCTION = orig_prod


if __name__ == "__main__":
    unittest.main()
