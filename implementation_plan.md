# Implementation Plan - Enhancing Woof-BnB

This plan outlines a comprehensive upgrade for Woof-BnB, converting it from a basic pet-handler locator into a premium, interactive pet-care marketplace. We will upgrade the visual aesthetics to a modern, responsive design and add new backend models, booking management, review submission, and an administrative panel.

## Proposed Features

### 1. Database & Backend Upgrade
- **Database Column Alterations**: Add support for handler profile avatars, rates (pricing), and descriptions.
- **Review System**: Create a database model for ratings and reviews. Calculate and return average ratings for search results.
- **Booking Requests**: Create a database model to record booking requests (e.g., dates, pet information, status, message) submitted by owners.
- **Robust Auto-Migration**: Embed a check in `app.py` that automatically modifies existing tables to add these fields, ensuring compatibility without manual database drops.

### 2. Premium Frontend & Aesthetics
- **Design System**: A polished, responsive layout with glassmorphic elements, warm gradients, custom scrollbars, and interactive hover feedback.
- **Custom Map UI**: Transparent search radius circle, user geolocator, and visual pin markers matching selected avatars.
- **Interactive Modals**: Modern dialog views for profile details, booking inquiries, and writing reviews (with custom star-rating selections).
- **Search Filters**: Live filtering by facility options and a radius slider (1 km to 10 km).
- **Sorting Options**: Sort listing results dynamically by distance, daily rate, or rating.

### 3. Administrative Portal (`/admin`)
- **Dashboard**: Simple, secure dashboard containing key app metrics (Total Handlers, Active Bookings, Avg Rating).
- **Handler Status Manager**: Approve, suspend, or delete pet handlers dynamically.
- **Inquiry/Booking Manager**: View and manage booking requests (Approve/Decline states).

---

## User Review Required

> [!IMPORTANT]
> The admin page will run under `/admin` and use a simple admin login (using `ADMIN_PASSWORD` in `.env`, default password `admin`).
> Handlers will now default to `approved` status for ease of testing, but their status can be managed from the `/admin` portal.

---

## Open Questions

> [!NOTE]
> No immediate blockers are present. The database will auto-migrate itself on startup. The app uses Leaflet and free geocoding.

---

## Proposed Changes

### Database & Backend
***

#### [MODIFY] [app.py](file:///Users/sanchitbatra/Desktop/woof-bnb-docker/app.py)
- Import `db` models for `Review` and `Booking`.
- Add `price`, `bio`, and `avatar` fields to `PetHandler`.
- Implement dynamic table check on startup to run `ALTER TABLE` commands if columns are missing.
- Add routes:
  - `GET /api/handlers/<id>/reviews` and `POST /api/handlers/<id>/reviews`
  - `POST /api/bookings`
  - `GET /api/bookings` (admin only)
  - `PATCH /api/bookings/<id>` (admin only)
  - `GET /api/admin/handlers` (admin only)
  - `PATCH /api/admin/handlers/<id>` (admin only)
  - `DELETE /api/admin/handlers/<id>` (admin only)
  - `POST /api/admin/login` and `GET /api/admin/logout`
  - `GET /admin` (renders admin UI)
- Return reviews and calculated avg rating in `to_dict()`.

#### [MODIFY] [config.py](file:///Users/sanchitbatra/Desktop/woof-bnb-docker/config.py)
- Load `ADMIN_PASSWORD` from environment variables, defaulting to `admin`.

#### [MODIFY] [.env.example](file:///Users/sanchitbatra/Desktop/woof-bnb-docker/.env.example)
- Document the new `ADMIN_PASSWORD` variable.

### Frontend Pages
***

#### [MODIFY] [templates/index.html](file:///Users/sanchitbatra/Desktop/woof-bnb-docker/templates/index.html)
- Add radius selection slider, facility filter pills, and sorting dropdown.
- Add detail modal, booking request modal, and review modal.
- Include Google fonts (Outfit and Inter) and standard icon support (via custom inline SVG or emojis).

#### [MODIFY] [templates/register.html](file:///Users/sanchitbatra/Desktop/woof-bnb-docker/templates/register.html)
- Add input field for daily rate (`price`), description (`bio`).
- Include an interactive avatar picker containing 8 cute pet selection tags.
- Apply the upgraded form layout.

#### [NEW] [templates/admin.html](file:///Users/sanchitbatra/Desktop/woof-bnb-docker/templates/admin.html)
- Create a beautiful admin interface for handler approvals, booking request management, and overall dashboard stats.

### Frontend Assets
***

#### [MODIFY] [static/css/style.css](file:///Users/sanchitbatra/Desktop/woof-bnb-docker/static/css/style.css)
- Implement updated variables (gradients, font weights, active states, modal styles, tags, review stars, stats metrics).
- Implement interactive components: glassmorphism cards, radius sliders, toggle pills, responsive lists, and modal drawers.

#### [MODIFY] [static/js/search.js](file:///Users/sanchitbatra/Desktop/woof-bnb-docker/static/js/search.js)
- Enhance geocoding lookup and map rendering.
- Render dynamic avatar pins and circle bounds on the map.
- Handle multi-facility filtering, radius updates, and sorting changes locally.
- Implement review submission, booking submissions, and display flow.

#### [MODIFY] [static/js/register.js](file:///Users/sanchitbatra/Desktop/woof-bnb-docker/static/js/register.js)
- Handle avatar selection state, price inputs, description inputs, and form validation.

---

## Verification Plan

### Automated Tests
- Since the workspace does not have a test framework configured, we will verify the code works correctly by building and starting the Flask server.
- Run `python3 app.py` and inspect console output for any syntax or import errors.

### Manual Verification
- Launch the application locally and register a new handler using the updated avatar picker, price input, and location coordinates.
- Perform a search in the neighborhood, test facility filters, and change the radius.
- Submit a rating review and verify that the average star rating and review list updates immediately.
- Submit a booking request and verify it saves.
- Access `/admin` using default credentials, verify statistics load, approve/reject bookings, and suspend/approve handlers.
