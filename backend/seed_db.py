import argparse
from app.database import Base, SessionLocal, engine
from app.seed import seed_all


def main():
    parser = argparse.ArgumentParser(description="Seed or reset Ek Insurance demo database.")
    parser.add_argument("--reset", action="store_true", help="Drop existing demo rows and re-seed fresh data.")
    args = parser.parse_args()

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_all(db, force_reset=args.reset)
        print("Ek Insurance database seeded successfully.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
