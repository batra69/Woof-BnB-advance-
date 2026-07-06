"""
Entry point for production servers (gunicorn, etc).
Flask's built-in dev server (app.run()) is single-threaded and not meant
for real traffic - gunicorn runs multiple worker processes instead.
"""
from app import app

if __name__ == "__main__":
    app.run()
