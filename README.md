# Woof BnB

A pet-handler locator and registration app.
- **Homepage** — search an area, browse pet handlers within 2 km, see them as a list (left) and map pins (right), synced together.
- **/register** — pet handlers register with contact info, working hours, facilities, and a map pin for their location.

Stack: Flask + MySQL (SQLAlchemy) on the backend, vanilla JS + Leaflet.js (OpenStreetMap) on the frontend — no paid map/geocoding API key needed.

---

## 1. Prerequisites

- Python 3.10+ (you're on 3.14 via Homebrew, that's fine)
- MySQL server running locally (or a remote instance)
- A Gmail account + App Password, if you want confirmation emails to actually send (optional — registration works without it)

## 2. Set up the virtual environment

From the project folder:

```bash
python3 -m venv venv
source venv/bin/activate        # on Mac/Linux
pip install -r requirements.txt --break-system-packages   # only add this flag if pip complains about "externally managed environment"
```

If `pip install` fails without the flag, just run it plain first:
```bash
pip install -r requirements.txt
```

## 3. Create the MySQL database

You don't have to run `schema.sql` by hand — `app.py` calls `db.create_all()` on
startup and will create the `pet_handlers` table for you, **as long as the
database itself already exists**. So just create the empty database:

```bash
mysql -u root -p -e "CREATE DATABASE woof_bnb CHARACTER SET utf8mb4;"
```

(`schema.sql` is included if you'd rather create the table manually or inspect the structure.)

## 4. Configure environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in:
- `DB_PASSWORD` — your MySQL password
- `MAIL_USERNAME` / `MAIL_PASSWORD` — Gmail address + App Password (Google Account → Security → 2-Step Verification → App Passwords). Leave these blank and registration still works — the app just skips sending the email and logs a note instead of crashing.

## 5. Run it

```bash
python app.py
```

Visit `http://localhost:5000`.

---

## How the pieces fit together

- **Search flow** (`static/js/search.js`): the address you type is geocoded client-side via the free Nominatim (OpenStreetMap) API, then the resulting lat/lng is sent to `GET /api/handlers/search?lat=&lng=&radius_km=2`, which filters handlers server-side using the Haversine formula.
- **Registration flow** (`static/js/register.js`): typing an address auto-geocodes and drops a pin; clicking/dragging the map sets the pin manually and stops further auto-updates from the address field (so your manual placement isn't overwritten). On submit, `POST /api/handlers` saves the handler and triggers a confirmation email.
- **Facilities** are stored as a JSON list in a `TEXT` column (`app.py`'s `FACILITY_OPTIONS`), so adding a new facility later is a one-line change, no migration needed.
- Every newly registered handler defaults to `status="approved"`, so they show up in search immediately — flip that default in `app.py` if you want an admin approval step later.

## Project structure

```
woof-bnb/
├── app.py                 # Flask app: models, routes, search + registration logic
├── config.py               # env-driven config (DB, mail)
├── schema.sql              # reference SQL (optional, app.py auto-creates the table)
├── requirements.txt
├── .env.example
├── templates/
│   ├── index.html          # search + split listing/map view
│   └── register.html       # registration form + pin map
└── static/
    ├── css/style.css
    └── js/
        ├── search.js
        └── register.js
```

## Suggested next steps

1. Get it running locally end-to-end with a couple of test registrations.
2. Add basic input validation feedback (e.g. phone number format) on the form.
3. If you want an approval workflow, add an admin-only route that flips `status` from `pending` to `approved`.
4. Deploy: this is a good candidate for your DevOps stack — containerize with Docker, put MySQL in RDS, host on EC2/ECS or Render, and wire up CI/CD like your other projects.
