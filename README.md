# Mother Care Ghana

A standalone local storefront for VS Code, built with Python, SQLite, HTML, CSS and JavaScript. It includes your four family photographs, static product photography, a product catalog, search and filters, a shopping bag, customer accounts, reviews, enquiries, a parenting journal, order tracking and a vendor dashboard.

This is a separate local implementation of the Mother Care concept. It uses SQLite and static photographs. The earlier hosted version uses a different stack.

## Run in VS Code

1. Open the **MotherCare** folder in VS Code.
2. Open **Terminal → New Terminal**.
3. Run `python app.py` (or `py -3 app.py` on Windows).
4. Open **http://localhost:8000** in your browser.

Python 3.10 or newer is required. No pip or npm packages are needed. The database is created automatically as `mothercare.sqlite3`. Stop the server with Ctrl+C.

You can also run the **Run Mother Care** VS Code task. The debugger configuration requires the Microsoft Python extension.

## Vendor dashboard

In a PowerShell terminal, set a unique local administrator password before starting:

```powershell
$env:MOTHER_ADMIN_PASSWORD = Read-Host "Enter your local admin password"
python app.py
```

Open **http://localhost:8000/#/admin** and sign in. The dashboard manages products, stock, orders, payment verification, enquiries and sales totals. Without the environment variable, administrator sign-in is unavailable.

## Mobile Money and card payments

Checkout uses Paystack hosted payment pages in Ghana cedis. To try it, set the vendor's **Paystack test secret key** in the terminal before starting:

```powershell
$env:PAYSTACK_SECRET_KEY = Read-Host "Enter Paystack test secret key"
python app.py
```

The key is read from the environment and is never included in the frontend. Payment confirmation is checked with Paystack when the customer returns to the tracking page. A working Paystack merchant account and internet access are required. Live payments have not been tested. For a public deployment, a publicly reachable payment notification endpoint and production hosting need to be implemented and verified.

## Tests

```powershell
python -m unittest -v
```

The offline tests cover the catalog, accounts, reviews, enquiries, administrator access, checkout, stock reservation and payment confirmation using a simulated payment provider.

## Local scope

This server binds to the local computer. It is intended for development and testing. Sample products, prices and stock are illustrative. Before public operation, replace them with actual inventory and arrange production hosting, payment notifications, account recovery and operational review.

To use another local port, set `PORT` before starting. `MOTHER_DATABASE` can specify a different SQLite file. `MOTHER_BASE_URL` controls the payment return address.

## Photography

The four mother and child photographs were supplied by you. Product photographs are illustrative stock images from Pexels under the [Pexels license](https://www.pexels.com/license/). They do not represent verified inventory. Replace them with your own product photos before selling.

Sources are listed in `PHOTO-CREDITS.md`. The site uses static JPEG files in `photos/`.
