import json
from datetime import datetime
from math import radians, cos, sin, asin, sqrt

from flask import Flask, render_template, request, jsonify, session
from flask_sqlalchemy import SQLAlchemy
from flask_mail import Mail, Message

from config import Config

app = Flask(__name__)
app.config.from_object(Config)

db = SQLAlchemy(app)
mail = Mail(app)

FACILITY_OPTIONS = [
    "Pet Walking",
    "Air-Conditioned Environment",
    "Pet Boarding",
    "Pet Sitting",
    "Grooming",
    "Medication Administration",
    "Play Area Access",
]


# ---------------------------------------------------------------- models --
class PetHandler(db.Model):
    __tablename__ = "pet_handlers"

    id = db.Column(db.Integer, primary_key=True)
    full_name = db.Column(db.String(120), nullable=False)
    address = db.Column(db.String(255), nullable=False)
    phone = db.Column(db.String(20), nullable=False)
    email = db.Column(db.String(120), nullable=False)
    working_hours = db.Column(db.String(120), nullable=False)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    facilities = db.Column(db.Text, nullable=False, default="[]")
    status = db.Column(db.String(20), nullable=False, default="approved")
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    # Added fields
    bio = db.Column(db.Text, nullable=True)
    price = db.Column(db.Float, nullable=False, default=20.0)
    avatar = db.Column(db.String(50), nullable=True)

    # Relationships
    reviews = db.relationship('Review', backref='pet_handler', cascade='all, delete-orphan', lazy=True)
    bookings = db.relationship('Booking', backref='pet_handler', cascade='all, delete-orphan', lazy=True)

    def to_dict(self, distance_km=None):
        ratings = [r.rating for r in self.reviews]
        avg_rating = round(sum(ratings) / len(ratings), 1) if ratings else 0.0

        data = {
            "id": self.id,
            "full_name": self.full_name,
            "address": self.address,
            "phone": self.phone,
            "email": self.email,
            "working_hours": self.working_hours,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "facilities": json.loads(self.facilities or "[]"),
            "bio": self.bio or "",
            "price": self.price,
            "avatar": self.avatar or "dog-1",
            "avg_rating": avg_rating,
            "review_count": len(ratings),
            "status": self.status
        }
        if distance_km is not None:
            data["distance_km"] = round(distance_km, 2)
        return data


class Review(db.Model):
    __tablename__ = "reviews"

    id = db.Column(db.Integer, primary_key=True)
    handler_id = db.Column(db.Integer, db.ForeignKey('pet_handlers.id', ondelete='CASCADE'), nullable=False)
    reviewer_name = db.Column(db.String(120), nullable=False)
    rating = db.Column(db.Integer, nullable=False) # 1 to 5
    comment = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "handler_id": self.handler_id,
            "reviewer_name": self.reviewer_name,
            "rating": self.rating,
            "comment": self.comment,
            "created_at": self.created_at.strftime('%Y-%m-%d %H:%M:%S')
        }


class Booking(db.Model):
    __tablename__ = "bookings"

    id = db.Column(db.Integer, primary_key=True)
    handler_id = db.Column(db.Integer, db.ForeignKey('pet_handlers.id', ondelete='CASCADE'), nullable=False)
    owner_name = db.Column(db.String(120), nullable=False)
    owner_email = db.Column(db.String(120), nullable=False)
    owner_phone = db.Column(db.String(20), nullable=False)
    pet_name = db.Column(db.String(120), nullable=False)
    pet_type = db.Column(db.String(50), nullable=False, default="Dog") # Dog, Cat, Bird, Reptile, Other
    start_date = db.Column(db.String(20), nullable=False) # Store as YYYY-MM-DD
    end_date = db.Column(db.String(20), nullable=False)
    message = db.Column(db.Text, nullable=True)
    status = db.Column(db.String(20), nullable=False, default="pending") # pending, accepted, declined
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        handler = PetHandler.query.get(self.handler_id)
        return {
            "id": self.id,
            "handler_id": self.handler_id,
            "handler_name": handler.full_name if handler else "Unknown Handler",
            "owner_name": self.owner_name,
            "owner_email": self.owner_email,
            "owner_phone": self.owner_phone,
            "pet_name": self.pet_name,
            "pet_type": self.pet_type,
            "start_date": self.start_date,
            "end_date": self.end_date,
            "message": self.message or "",
            "status": self.status,
            "created_at": self.created_at.strftime('%Y-%m-%d %H:%M:%S')
        }



# -------------------------------------------------------------- helpers --
def haversine_km(lat1, lon1, lat2, lon2):
    """Great-circle distance between two lat/lng points, in km."""
    lat1, lon1, lat2, lon2 = map(radians, [lat1, lon1, lat2, lon2])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    a = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
    return 2 * 6371 * asin(sqrt(a))


def send_confirmation_email(handler):
    if not app.config["MAIL_ENABLED"]:
        app.logger.info("Mail not configured - skipping confirmation email.")
        return
    try:
        msg = Message(
            subject="Welcome to Woof BnB 🐾",
            recipients=[handler.email],
            body=(
                f"Hi {handler.full_name},\n\n"
                "Thanks for registering with Woof BnB as a Pet Handler!\n"
                "Your profile has been submitted successfully and is now "
                "visible to pet owners searching in your area.\n\n"
                "- The Woof BnB Team"
            ),
        )
        mail.send(msg)
    except Exception as exc:  # don't let email failure break registration
        app.logger.warning(f"Confirmation email failed to send: {exc}")


def send_booking_notification_email(booking, handler):
    if not app.config["MAIL_ENABLED"]:
        app.logger.info("Mail not configured - skipping booking notification email.")
        return
    try:
        msg = Message(
            subject=f"New Booking Request on Woof BnB 🐾",
            recipients=[handler.email],
            body=(
                f"Hi {handler.full_name},\n\n"
                f"You have received a new booking request from {booking.owner_name}!\n\n"
                f"Booking Details:\n"
                f"- Pet Name: {booking.pet_name} ({booking.pet_type})\n"
                f"- Dates: {booking.start_date} to {booking.end_date}\n"
                f"- Contact: {booking.owner_phone} / {booking.owner_email}\n"
                f"- Message: {booking.message}\n\n"
                f"Please log into the admin portal to manage this request.\n\n"
                f"- The Woof BnB Team"
            ),
        )
        mail.send(msg)
    except Exception as exc:
        app.logger.warning(f"Booking notification email failed: {exc}")


# --------------------------------------------------------------- routes --
@app.route("/health")
def health():
    return jsonify({"status": "ok"})


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/register")
def register_page():
    return render_template("register.html", facility_options=FACILITY_OPTIONS)


@app.route("/api/handlers/search")
def search_handlers():
    try:
        lat = float(request.args.get("lat"))
        lng = float(request.args.get("lng"))
    except (TypeError, ValueError):
        return jsonify({"error": "lat and lng query params are required"}), 400

    radius_km = float(request.args.get("radius_km", 2))

    handlers = PetHandler.query.filter_by(status="approved").all()
    results = []
    for h in handlers:
        dist = haversine_km(lat, lng, h.latitude, h.longitude)
        if dist <= radius_km:
            results.append(h.to_dict(distance_km=dist))

    results.sort(key=lambda h: h["distance_km"])
    return jsonify({"count": len(results), "results": results})


def is_admin():
    return session.get("is_admin") is True


@app.route("/api/handlers", methods=["POST"])
def create_handler():
    data = request.get_json(silent=True) or request.form

    required = ["full_name", "address", "phone", "email", "working_hours", "latitude", "longitude"]
    missing = [f for f in required if not data.get(f) and data.get(f) != 0]
    if missing:
        return jsonify({"error": f"Missing required fields: {', '.join(missing)}"}), 400

    facilities = data.get("facilities", [])
    if isinstance(facilities, str):
        try:
            facilities = json.loads(facilities)
        except json.JSONDecodeError:
            facilities = [facilities]

    try:
        handler = PetHandler(
            full_name=data["full_name"].strip(),
            address=data["address"].strip(),
            phone=data["phone"].strip(),
            email=data["email"].strip(),
            working_hours=data["working_hours"].strip(),
            latitude=float(data["latitude"]),
            longitude=float(data["longitude"]),
            facilities=json.dumps(facilities),
            status="approved",
            bio=data.get("bio", "").strip() or None,
            price=float(data.get("price", 20.0)),
            avatar=data.get("avatar", "dog-1").strip() or None,
        )
    except (ValueError, KeyError) as exc:
        return jsonify({"error": f"Invalid data: {exc}"}), 400

    db.session.add(handler)
    db.session.commit()

    send_confirmation_email(handler)

    return jsonify({"message": "Registration successful", "handler": handler.to_dict()}), 201


@app.route("/api/handlers")
def list_handlers():
    handlers = PetHandler.query.filter_by(status="approved").all()
    return jsonify({"count": len(handlers), "results": [h.to_dict() for h in handlers]})


@app.route("/api/facilities")
def facilities():
    return jsonify(FACILITY_OPTIONS)


# ------------------------------------------------------------- review api --
@app.route("/api/handlers/<int:handler_id>/reviews", methods=["GET"])
def get_reviews(handler_id):
    handler = PetHandler.query.get_or_404(handler_id)
    reviews = Review.query.filter_by(handler_id=handler_id).order_by(Review.created_at.desc()).all()
    return jsonify({"count": len(reviews), "results": [r.to_dict() for r in reviews]})


@app.route("/api/handlers/<int:handler_id>/reviews", methods=["POST"])
def create_review(handler_id):
    handler = PetHandler.query.get_or_404(handler_id)
    data = request.get_json(silent=True) or request.form

    required = ["reviewer_name", "rating", "comment"]
    missing = [f for f in required if not data.get(f) and data.get(f) != 0]
    if missing:
        return jsonify({"error": f"Missing required fields: {', '.join(missing)}"}), 400

    try:
        rating = int(data["rating"])
        if rating < 1 or rating > 5:
            return jsonify({"error": "Rating must be an integer between 1 and 5"}), 400

        review = Review(
            handler_id=handler_id,
            reviewer_name=data["reviewer_name"].strip(),
            rating=rating,
            comment=data["comment"].strip()
        )
    except (ValueError, KeyError) as exc:
        return jsonify({"error": f"Invalid data: {exc}"}), 400

    db.session.add(review)
    db.session.commit()

    return jsonify({"message": "Review submitted successfully", "review": review.to_dict()}), 201


# ------------------------------------------------------------ booking api --
@app.route("/api/bookings", methods=["POST"])
def create_booking():
    data = request.get_json(silent=True) or request.form

    required = ["handler_id", "owner_name", "owner_email", "owner_phone", "pet_name", "start_date", "end_date"]
    missing = [f for f in required if not data.get(f)]
    if missing:
        return jsonify({"error": f"Missing required fields: {', '.join(missing)}"}), 400

    handler = PetHandler.query.get(data["handler_id"])
    if not handler:
        return jsonify({"error": "Pet handler not found"}), 404

    try:
        booking = Booking(
            handler_id=int(data["handler_id"]),
            owner_name=data["owner_name"].strip(),
            owner_email=data["owner_email"].strip(),
            owner_phone=data["owner_phone"].strip(),
            pet_name=data["pet_name"].strip(),
            pet_type=data.get("pet_type", "Dog").strip(),
            start_date=data["start_date"].strip(),
            end_date=data["end_date"].strip(),
            message=data.get("message", "").strip(),
            status="pending"
        )
    except Exception as exc:
        return jsonify({"error": f"Invalid data: {exc}"}), 400

    db.session.add(booking)
    db.session.commit()

    send_booking_notification_email(booking, handler)

    return jsonify({"message": "Booking request submitted successfully", "booking": booking.to_dict()}), 201


# -------------------------------------------------------------- admin api --
@app.route("/admin")
def admin_page():
    return render_template("admin.html")


@app.route("/api/admin/login", methods=["POST"])
def admin_login():
    data = request.get_json(silent=True) or request.form
    password = data.get("password")
    if password == app.config["ADMIN_PASSWORD"]:
        session["is_admin"] = True
        return jsonify({"message": "Login successful"})
    return jsonify({"error": "Invalid password"}), 401


@app.route("/api/admin/logout", methods=["POST"])
def admin_logout():
    session.pop("is_admin", None)
    return jsonify({"message": "Logout successful"})


@app.route("/api/admin/stats")
def admin_stats():
    if not is_admin():
        return jsonify({"error": "Unauthorized"}), 401

    total_handlers = PetHandler.query.count()
    total_bookings = Booking.query.count()

    all_reviews = Review.query.all()
    avg_rating = round(sum(r.rating for r in all_reviews) / len(all_reviews), 1) if all_reviews else 0.0

    return jsonify({
        "total_handlers": total_handlers,
        "total_bookings": total_bookings,
        "avg_rating": avg_rating,
        "is_admin": True
    })


@app.route("/api/admin/handlers")
def admin_list_handlers():
    if not is_admin():
        return jsonify({"error": "Unauthorized"}), 401
    handlers = PetHandler.query.order_by(PetHandler.created_at.desc()).all()
    return jsonify({"results": [h.to_dict() for h in handlers]})


@app.route("/api/admin/handlers/<int:handler_id>", methods=["PATCH"])
def admin_update_handler(handler_id):
    if not is_admin():
        return jsonify({"error": "Unauthorized"}), 401
    handler = PetHandler.query.get_or_404(handler_id)
    data = request.get_json(silent=True) or request.form

    if "status" in data:
        handler.status = data["status"]

    db.session.commit()
    return jsonify({"message": f"Handler status updated to {handler.status}", "handler": handler.to_dict()})


@app.route("/api/admin/handlers/<int:handler_id>", methods=["DELETE"])
def admin_delete_handler(handler_id):
    if not is_admin():
        return jsonify({"error": "Unauthorized"}), 401
    handler = PetHandler.query.get_or_404(handler_id)
    db.session.delete(handler)
    db.session.commit()
    return jsonify({"message": "Handler deleted successfully"})


@app.route("/api/bookings")
def list_bookings():
    if not is_admin():
        return jsonify({"error": "Unauthorized"}), 401
    bookings = Booking.query.order_by(Booking.created_at.desc()).all()
    return jsonify({"results": [b.to_dict() for b in bookings]})


@app.route("/api/bookings/<int:booking_id>", methods=["PATCH"])
def update_booking(booking_id):
    if not is_admin():
        return jsonify({"error": "Unauthorized"}), 401
    booking = Booking.query.get_or_404(booking_id)
    data = request.get_json(silent=True) or request.form

    if "status" in data:
        booking.status = data["status"]

    db.session.commit()
    return jsonify({"message": f"Booking status updated to {booking.status}", "booking": booking.to_dict()})


# --------------------------------------------------------- initialization --
with app.app_context():
    db.create_all()

    # Dynamic DB columns migration
    from sqlalchemy import inspect
    inspector = inspect(db.engine)
    if 'pet_handlers' in inspector.get_table_names():
        columns = [col['name'] for col in inspector.get_columns('pet_handlers')]
        with db.engine.begin() as conn:
            if 'bio' not in columns:
                conn.execute(db.text("ALTER TABLE pet_handlers ADD COLUMN bio TEXT NULL"))
            if 'price' not in columns:
                conn.execute(db.text("ALTER TABLE pet_handlers ADD COLUMN price FLOAT NOT NULL DEFAULT 20.0"))
            if 'avatar' not in columns:
                conn.execute(db.text("ALTER TABLE pet_handlers ADD COLUMN avatar VARCHAR(50) NULL"))


if __name__ == "__main__":
    app.run(debug=True, port=5000)
