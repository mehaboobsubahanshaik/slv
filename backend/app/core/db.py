"""Database engine / session factory (sync SQLAlchemy 2 + psycopg 3 on Neon)."""
from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings

_engine = create_engine(
    settings.sqlalchemy_url,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=5,
    pool_recycle=280,
    # Neon's pooled endpoint is pgbouncer in transaction mode: no server-side prepared statements.
    connect_args={"prepare_threshold": None},
)

# The test-suite points every table at an isolated schema so real data is never touched.
engine = (
    _engine.execution_options(schema_translate_map={None: settings.DB_SCHEMA})
    if settings.DB_SCHEMA
    else _engine
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, class_=Session)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
