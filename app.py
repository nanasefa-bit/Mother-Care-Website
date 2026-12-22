"""Mother Care local storefront. Run with Python 3.10 or newer."""
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import time
import urllib.error
import urllib.parse
import urllib.request
from contextlib import contextmanager
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB = Path(os.environ.get("MOTHER_DATABASE", ROOT / "mothercare.sqlite3"))
PORT = int(os.environ.get("PORT", "8000"))
CATEGORIES = ["Maternity essentials", "Baby clothing", "Feeding accessories", "Skincare", "Diapers", "Nursery items", "Health products", "Kids dresses", "Antiques"]
PHOTO_FILES = ["maternity", "clothing", "feeding", "skincare", "diapers", "nursery", "wrap", "bath", "dress-1", "dress-2", "dress-3", "antique-1", "antique-2"]
SEED = [
    ("Maternity Nursing Pillow", 0, 185, 24, "A soft support cushion for comfortable feeding."),
    ("Cotton Baby Bodysuit", 1, 95, 40, "A breathable everyday bodysuit with easy snaps."),
    ("Silicone Feeding Set", 2, 125, 28, "A suction bowl and easy-grip spoon for first meals."),
    ("Gentle Baby Oil", 3, 78, 30, "A lightweight oil for your baby's care routine."),
    ("Soft Fit Diapers", 4, 110, 50, "Soft, flexible everyday diapers."),
    ("Woven Nursery Basket", 5, 460, 12, "A woven basket with a removable cotton lining."),
    ("Maternity Support Wrap", 0, 145, 20, "A soft, adjustable wrap for everyday comfort."),
    ("Baby Bath Wash", 6, 72, 32, "A gentle wash for the baby bath routine."),
    ("White Tulle Party Dress", 7, 165, 12, "A light white tulle dress for special occasions."),
    ("Floral Girls Dress", 7, 135, 18, "A floral dress for everyday outings."),
    ("Children’s Dress Collection", 7, 150, 15, "A selection of colourful children's dresses."),
    ("Rustic Ceramic Vase", 8, 220, 3, "A vintage-style ceramic vase for display."),
    ("Vintage Wooden Mantel Clock", 8, 380, 2, "An ornate wooden clock for a vintage interior."),
]


@contextmanager
def connect():
    conn = sqlite3.connect(DB, timeout=15)
    conn.row_factory = sqlite3.Row
    try:
        with conn:
            yield conn
    finally:
        conn.close()


def initialize():
    with connect() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, name TEXT, category TEXT, price INTEGER, stock INTEGER, description TEXT, image INTEGER, active INTEGER DEFAULT 1);
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, password TEXT);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER, role TEXT, expires INTEGER);
        CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, user_id INTEGER, email TEXT, name TEXT, phone TEXT, address TEXT, city TEXT, total INTEGER, status TEXT, reference TEXT UNIQUE, created INTEGER);
        CREATE TABLE IF NOT EXISTS lines(order_id TEXT, product_id INTEGER, name TEXT, price INTEGER, quantity INTEGER, PRIMARY KEY(order_id,product_id));
        CREATE TABLE IF NOT EXISTS reviews(user_id INTEGER, product_id INTEGER, rating INTEGER, body TEXT, PRIMARY KEY(user_id,product_id));
        CREATE TABLE IF NOT EXISTS enquiries(id INTEGER PRIMARY KEY, name TEXT, email TEXT, message TEXT, status TEXT DEFAULT 'new');
        """)
        for i, (name, cat, price, stock, description) in enumerate(SEED, 1):
            c.execute("INSERT OR IGNORE INTO products VALUES(?,?,?,?,?,?,?,1)",
                      (i, name, CATEGORIES[cat], price * 100, stock, description, i - 1))


def password_hash(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100000).hex()


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def session(c, user_id, role):
    token = secrets.token_urlsafe(32)
    c.execute("INSERT INTO sessions VALUES(?,?,?,?)", (token_hash(token), user_id, role, int(time.time()) + 2592000))
    return token


def rows(cursor):
    return [dict(r) for r in cursor.fetchall()]


def text(value, limit=500):
    value = str(value or "").strip()
    if not value or len(value) > limit:
        raise ValueError("Please complete all required fields.")
    return value


def email(value):
    value = text(value, 254).lower()
    if "@" not in value or "." not in value.split("@")[-1]:
        raise ValueError("Enter a valid email address.")
    return value


def paystack(path, payload=None):
    key = os.environ.get("PAYSTACK_SECRET_KEY", "")
    if not key:
        raise ValueError("Payments are not configured. Set PAYSTACK_SECRET_KEY first.")
    req = urllib.request.Request(
        "https://api.paystack.co/" + path,
        data=json.dumps(payload).encode() if payload is not None else None,
        headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            result = json.load(response)
        if not result.get("status"):
            raise ValueError("Payment provider could not complete the request.")
        return result["data"]
    except (urllib.error.URLError, TimeoutError, KeyError) as exc:
        raise ValueError("Payment provider is unavailable. Please try again.") from exc


def release(c, order_id, status):
    changed = c.execute("UPDATE orders SET status=? WHERE id=? AND status='pending'", (status, order_id)).rowcount
    if changed:
        c.execute("UPDATE products SET stock=stock+(SELECT quantity FROM lines WHERE order_id=? AND product_id=products.id) WHERE id IN (SELECT product_id FROM lines WHERE order_id=?)", (order_id, order_id))


def verify(c, reference):
    order = c.execute("SELECT * FROM orders WHERE reference=?", (reference,)).fetchone()
    if not order:
        raise ValueError("Order not found.")
    data = paystack("transaction/verify/" + urllib.parse.quote(reference, safe=""))
    if (data.get("status") == "success" and data.get("amount") == order["total"]
            and data.get("currency") == "GHS" and data.get("reference") == reference
            and data.get("customer", {}).get("email", "").lower() == order["email"]):
        c.execute("UPDATE orders SET status=CASE WHEN status='pending' THEN 'paid' WHEN status IN ('expired','failed') THEN 'review' ELSE status END WHERE id=?", (order["id"],))
    return dict(c.execute("SELECT * FROM orders WHERE id=?", (order["id"],)).fetchone())


def order_list(c, user_id=None):
    orders = rows(c.execute("SELECT * FROM orders " + ("WHERE user_id=? " if user_id else "") + "ORDER BY created DESC LIMIT 100", (user_id,) if user_id else ()))
    for order in orders:
        order["items"] = rows(c.execute("SELECT * FROM lines WHERE order_id=?", (order["id"],)))
    return orders


class Handler(BaseHTTPRequestHandler):
    server_version = "MotherCare"

    def respond(self, data, status=200, cookie=None):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        if cookie is not None:
            self.send_header("Set-Cookie", "mc_session=" + cookie + "; Path=/; HttpOnly; SameSite=Lax" + ("; Max-Age=2592000" if cookie else "; Max-Age=0"))
        self.end_headers()
        self.wfile.write(body)

    def current_user(self, c):
        cookies = SimpleCookie()
        try:
            cookies.load(self.headers.get("Cookie", ""))
            token = cookies["mc_session"].value
        except (KeyError, ValueError):
            return None
        row = c.execute("SELECT s.user_id id,s.role,u.name,u.email FROM sessions s LEFT JOIN users u ON u.id=s.user_id WHERE token=? AND expires>?", (token_hash(token), int(time.time()))).fetchone()
        return dict(row) if row else None

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if path == "/api/bootstrap":
            with connect() as c:
                for old in c.execute("SELECT id FROM orders WHERE status='pending' AND created<?", (int(time.time()) - 3600,)).fetchall():
                    release(c, old["id"], "expired")
                products = rows(c.execute("SELECT * FROM products WHERE active=1 ORDER BY id"))
                for p in products:
                    p["price"] /= 100
                reviews = rows(c.execute("SELECT r.*,u.name FROM reviews r JOIN users u ON u.id=r.user_id"))
                self.respond({"products": products, "categories": CATEGORIES, "reviews": reviews, "user": self.current_user(c)})
            return
        allowed_photos = set(PHOTO_FILES) | {"mother-1", "mother-2", "mother-3", "mother-4"}
        if path.startswith("/photos/") and path.endswith(".jpg"):
            name = path.removeprefix("/photos/").removesuffix(".jpg")
            if name in allowed_photos:
                self.file_bytes((ROOT / "photos" / (name + ".jpg")).read_bytes(), "image/jpeg")
                return
        files = {"/": ("index.html", "text/html; charset=utf-8"), "/style.css": ("style.css", "text/css"), "/store.js": ("store.js", "text/javascript")}
        if path not in files:
            self.send_error(404)
            return
        name, content_type = files[path]
        self.file_bytes((ROOT / name).read_bytes(), content_type)

    def file_bytes(self, body, content_type):
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != "/api/action":
            self.send_error(404)
            return
        origin = self.headers.get("Origin")
        if origin and urllib.parse.urlsplit(origin).netloc != self.headers.get("Host"):
            self.respond({"error": "Request origin is not allowed."}, 403)
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 65536:
                raise ValueError("Invalid request size.")
            data = json.loads(self.rfile.read(size))
            with connect() as c:
                result, cookie = self.action(c, data)
            self.respond(result, cookie=cookie)
        except (ValueError, KeyError, TypeError, sqlite3.IntegrityError) as exc:
            self.respond({"error": str(exc) if isinstance(exc, ValueError) else "The request could not be completed."}, 400)
        except Exception as exc:
            print("Request failed:", type(exc).__name__)
            self.respond({"error": "The request could not be completed."}, 500)

    def action(self, c, d):
        action = d.get("action")
        user = self.current_user(c)
        if action in ("register", "login", "admin_login"):
            password = text(d.get("password"), 256)
            if action == "admin_login":
                expected = os.environ.get("MOTHER_ADMIN_PASSWORD", "")
                if not expected or not hmac.compare_digest(password.encode(), expected.encode()):
                    raise ValueError("Administrator credentials are invalid or unconfigured.")
                return {"ok": True}, session(c, None, "admin")
            address = email(d.get("email"))
            if len(password) < 8:
                raise ValueError("Use at least 8 characters for your password.")
            if action == "register":
                salt = secrets.token_hex(16)
                name = text(d.get("name"), 100)
                cur = c.execute("INSERT INTO users(name,email,password) VALUES(?,?,?)", (name, address, salt + ":" + password_hash(password, salt)))
                return {"ok": True}, session(c, cur.lastrowid, "customer")
            row = c.execute("SELECT * FROM users WHERE email=?", (address,)).fetchone()
            if not row:
                raise ValueError("Incorrect email or password.")
            salt, digest = row["password"].split(":")
            if not hmac.compare_digest(password_hash(password, salt), digest):
                raise ValueError("Incorrect email or password.")
            return {"ok": True}, session(c, row["id"], "customer")
        if action == "logout":
            cookies = SimpleCookie()
            cookies.load(self.headers.get("Cookie", ""))
            if "mc_session" in cookies:
                c.execute("DELETE FROM sessions WHERE token=?", (token_hash(cookies["mc_session"].value),))
            return {"ok": True}, ""
        if action == "enquiry":
            c.execute("INSERT INTO enquiries(name,email,message) VALUES(?,?,?)", (text(d.get("name"), 100), email(d.get("email")), text(d.get("message"), 3000)))
            return {"ok": True}, None
        if not user:
            raise ValueError("Please sign in first.")
        if action.startswith("admin_") and user["role"] != "admin":
            raise ValueError("Administrator access required.")
        if action == "admin_data":
            products = rows(c.execute("SELECT * FROM products ORDER BY id"))
            for p in products:
                p["price"] /= 100
            return {"products": products, "orders": order_list(c), "enquiries": rows(c.execute("SELECT * FROM enquiries ORDER BY id DESC"))}, None
        if action == "admin_product":
            p = d["product"]
            category = p["category"]
            price, stock, image = round(float(p["price"]) * 100), int(p["stock"]), int(p["image"])
            if category not in CATEGORIES or price <= 0 or stock < 0 or not 0 <= image < len(PHOTO_FILES):
                raise ValueError("Check product details.")
            values = (text(p["name"], 100), category, price, stock, text(p["description"]), image, int(bool(p.get("active", True))))
            if p.get("id"):
                c.execute("UPDATE products SET name=?,category=?,price=?,stock=?,description=?,image=?,active=? WHERE id=?", values + (int(p["id"]),))
            else:
                c.execute("INSERT INTO products(name,category,price,stock,description,image,active) VALUES(?,?,?,?,?,?,?)", values)
            return {"ok": True}, None
        if action == "admin_order":
            order = c.execute("SELECT status FROM orders WHERE id=?", (d["id"],)).fetchone()
            next_status = {"paid": "processing", "processing": "shipped", "shipped": "delivered"}
            if not order or next_status.get(order["status"]) != d["status"]:
                raise ValueError("Status change unavailable.")
            c.execute("UPDATE orders SET status=? WHERE id=?", (d["status"], d["id"]))
            return {"ok": True}, None
        if action == "admin_enquiry":
            if d["status"] not in ("new", "resolved"):
                raise ValueError("Invalid status.")
            c.execute("UPDATE enquiries SET status=? WHERE id=?", (d["status"], int(d["id"])))
            return {"ok": True}, None
        if action == "verify":
            ref = text(d.get("reference"), 100)
            order = c.execute("SELECT user_id FROM orders WHERE reference=?", (ref,)).fetchone()
            if not order or (user["role"] != "admin" and order["user_id"] != user["id"]):
                raise ValueError("Order not found.")
            return {"order": verify(c, ref)}, None
        if user["role"] != "customer":
            raise ValueError("Customer account required.")
        if action == "orders":
            return {"orders": order_list(c, user["id"])}, None
        if action == "review":
            pid, rating = int(d["product_id"]), int(d["rating"])
            if rating not in range(1, 6) or not c.execute("SELECT id FROM products WHERE id=? AND active=1", (pid,)).fetchone():
                raise ValueError("Invalid review.")
            c.execute("INSERT OR REPLACE INTO reviews VALUES(?,?,?,?)", (user["id"], pid, rating, text(d["body"], 2000)))
            return {"ok": True}, None
        if action == "checkout":
            if not os.environ.get("PAYSTACK_SECRET_KEY"):
                raise ValueError("Payments are not configured. Set PAYSTACK_SECRET_KEY first.")
            phone, address, city = (text(d.get(k)) for k in ("phone", "address", "city"))
            quantities = {}
            for item in d.get("items", []):
                pid, qty = int(item["id"]), int(item["quantity"])
                quantities[pid] = quantities.get(pid, 0) + qty
            if not quantities or any(q < 1 or q > 20 for q in quantities.values()):
                raise ValueError("Your bag is empty or contains invalid quantities.")
            c.execute("BEGIN IMMEDIATE")
            for old in c.execute("SELECT id FROM orders WHERE status='pending' AND created<?", (int(time.time()) - 3600,)).fetchall():
                release(c, old["id"], "expired")
            selected = []
            for pid, qty in quantities.items():
                p = c.execute("SELECT * FROM products WHERE id=? AND active=1", (pid,)).fetchone()
                if not p or p["stock"] < qty:
                    raise ValueError("An item is out of stock.")
                selected.append((p, qty))
            total = sum(p["price"] * q for p, q in selected)
            oid, ref = "MC-" + secrets.token_hex(5).upper(), "mc-" + secrets.token_hex(16)
            c.execute("INSERT INTO orders VALUES(?,?,?,?,?,?,?,?,?,?,?)", (oid, user["id"], user["email"], user["name"], phone, address, city, total, "pending", ref, int(time.time())))
            for p, qty in selected:
                c.execute("INSERT INTO lines VALUES(?,?,?,?,?)", (oid, p["id"], p["name"], p["price"], qty))
                c.execute("UPDATE products SET stock=stock-? WHERE id=?", (qty, p["id"]))
            c.commit()
            try:
                base = os.environ.get("MOTHER_BASE_URL", "http://localhost:" + str(PORT)).rstrip("/")
                payment = paystack("transaction/initialize", {"email": user["email"], "amount": total, "currency": "GHS", "reference": ref, "channels": ["mobile_money", "card"], "callback_url": base + "/?reference=" + ref + "#/track"})
                return {"url": payment["authorization_url"]}, None
            except ValueError:
                release(c, oid, "failed")
                c.commit()
                raise
        raise ValueError("Unknown action.")


if __name__ == "__main__":
    initialize()
    print("Mother Care running at http://localhost:" + str(PORT), flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
