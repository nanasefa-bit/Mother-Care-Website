"""Offline functional tests. Run with python -m unittest -v."""
import json
import os
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
import http.cookiejar
from pathlib import Path
from unittest.mock import patch
from http.server import ThreadingHTTPServer
import app


class StoreTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_patch = patch.object(app, "DB", Path(self.tmp.name) / "test.sqlite3")
        self.db_patch.start()
        app.initialize()
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), app.Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base = "http://127.0.0.1:" + str(self.server.server_port)
        self.client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        self.db_patch.stop()
        self.tmp.cleanup()

    def request(self, path, data=None):
        req = urllib.request.Request(self.base + path, data=json.dumps(data).encode() if data is not None else None,
                                     headers={"Content-Type": "application/json"})
        try:
            with self.client.open(req) as r:
                body = r.read()
                return r.status, json.loads(body) if path.startswith("/api/") else body
        except urllib.error.HTTPError as e:
            with e:
                return e.code, json.loads(e.read())

    def action(self, action, **data):
        return self.request("/api/action", {"action": action, **data})

    def test_catalog_and_pages(self):
        status, data = self.request("/api/bootstrap")
        self.assertEqual(status, 200)
        self.assertEqual(len(data["products"]), 13)
        for path in ("/", "/style.css", "/store.js", "/photos/mother-1.jpg", "/photos/mother-4.jpg", "/photos/dress-1.jpg", "/photos/antique-1.jpg"):
            self.assertEqual(self.request(path)[0], 200)

    def test_account_review_enquiry_and_admin(self):
        self.assertEqual(self.action("register", name="Ama", email="ama@example.com", password="test-password")[0], 200)
        self.assertEqual(self.action("review", product_id=1, rating=5, body="Comfortable and soft.")[0], 200)
        self.assertEqual(self.action("enquiry", name="Ama", email="ama@example.com", message="When is delivery?")[0], 200)
        self.assertEqual(self.action("admin_data")[0], 400)
        self.action("logout")
        with patch.dict(os.environ, {"MOTHER_ADMIN_PASSWORD": "test-admin-password"}):
            self.assertEqual(self.action("admin_login", password="test-admin-password")[0], 200)
        status, data = self.action("admin_data")
        self.assertEqual(status, 200)
        self.assertEqual(len(data["enquiries"]), 1)
        self.assertEqual(self.action("admin_enquiry", id=1, status="resolved")[0], 200)

    def test_checkout_and_payment_confirmation(self):
        self.action("register", name="Ama", email="ama@example.com", password="test-password")
        def fake_paystack(path, payload=None):
            if path == "transaction/initialize":
                return {"authorization_url": "https://example.com/checkout"}
            return {"status": "success", "amount": 37000, "currency": "GHS",
                    "reference": path.split("/")[-1], "customer": {"email": "ama@example.com"}}
        with patch.dict(os.environ, {"PAYSTACK_SECRET_KEY": "test-key"}), patch.object(app, "paystack", fake_paystack):
            status, result = self.action("checkout", phone="0200000000", address="Test address",
                                         city="Accra", items=[{"id": 1, "quantity": 2}])
            self.assertEqual(status, 200)
            self.assertIn("url", result)
            orders = self.action("orders")[1]["orders"]
            self.assertEqual(len(orders), 1)
            self.assertEqual(orders[0]["status"], "pending")
            self.assertEqual(self.request("/api/bootstrap")[1]["products"][0]["stock"], 22)
            verified = self.action("verify", reference=orders[0]["reference"])[1]["order"]
            self.assertEqual(verified["status"], "paid")

    def test_failed_payment_releases_stock(self):
        self.action("register", name="Ama", email="ama@example.com", password="test-password")
        with patch.dict(os.environ, {"PAYSTACK_SECRET_KEY": "test-key"}), patch.object(app, "paystack", side_effect=ValueError("Unavailable")):
            self.assertEqual(self.action("checkout", phone="0200000000", address="Test address",
                                        city="Accra", items=[{"id": 1, "quantity": 2}])[0], 400)
        self.assertEqual(self.request("/api/bootstrap")[1]["products"][0]["stock"], 24)


if __name__ == "__main__":
    unittest.main()
