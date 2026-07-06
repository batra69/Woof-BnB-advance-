-- Run this once if you'd rather create the table by hand instead of letting
-- Flask-SQLAlchemy auto-create it on first run (app.py does this for you).

CREATE DATABASE IF NOT EXISTS woof_bnb CHARACTER SET utf8mb4;
USE woof_bnb;

CREATE TABLE IF NOT EXISTS pet_handlers (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    full_name       VARCHAR(120)  NOT NULL,
    address         VARCHAR(255)  NOT NULL,
    phone           VARCHAR(20)   NOT NULL,
    email           VARCHAR(120)  NOT NULL,
    working_hours   VARCHAR(120)  NOT NULL,
    latitude        DOUBLE        NOT NULL,
    longitude       DOUBLE        NOT NULL,
    facilities      TEXT          NOT NULL,   -- JSON-encoded list, e.g. ["Pet Walking","Grooming"]
    status          VARCHAR(20)   NOT NULL DEFAULT 'approved',
    created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_pet_handlers_lat_lng ON pet_handlers (latitude, longitude);
