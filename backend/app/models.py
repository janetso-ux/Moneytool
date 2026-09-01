import enum

from sqlalchemy import (
    Column,
    Integer,
    String,
    Float,
    Date,
    DateTime,
    Text,
    ForeignKey,
    Enum as SAEnum,
    func,
)
from sqlalchemy.orm import relationship

from app.database import Base


class AssetType(str, enum.Enum):
    STOCK = "Stock"
    ETF = "ETF"
    CRYPTO = "Crypto"
    OTHER = "Other"


class Holding(Base):
    __tablename__ = "holdings"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    ticker = Column(String, nullable=False, index=True)
    asset_type = Column(SAEnum(AssetType), nullable=False, default=AssetType.STOCK)
    quantity = Column(Float, nullable=False)
    # Cost basis is PER UNIT (average price paid per share/coin), not total.
    cost_basis = Column(Float, nullable=False)
    purchase_date = Column(Date, nullable=True)
    sector = Column(String, nullable=True)
    country = Column(String, nullable=True)
    currency = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())

    reports = relationship(
        "Report", back_populates="holding", cascade="all, delete-orphan"
    )


class PriceCache(Base):
    __tablename__ = "price_cache"

    ticker = Column(String, primary_key=True, index=True)
    price = Column(Float, nullable=True)
    last_updated = Column(DateTime, server_default=func.now(), onupdate=func.now())


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    holding_id = Column(Integer, ForeignKey("holdings.id"), nullable=False, index=True)
    raw_text = Column(Text, nullable=False)
    analysis_json = Column(Text, nullable=True)  # JSON-encoded string
    source_filename = Column(String, nullable=True)
    created_at = Column(DateTime, server_default=func.now())

    holding = relationship("Holding", back_populates="reports")


class PortfolioSnapshot(Base):
    __tablename__ = "portfolio_snapshots"

    id = Column(Integer, primary_key=True, index=True)
    snapshot_date = Column(Date, nullable=False, unique=True, index=True)
    total_value = Column(Float, nullable=False)
    total_cost = Column(Float, nullable=False)
    created_at = Column(DateTime, server_default=func.now())


class FxRate(Base):
    __tablename__ = "fx_rates"

    pair = Column(String, primary_key=True)  # e.g. "USD_CAD"
    rate = Column(Float, nullable=False)
    last_updated = Column(DateTime, server_default=func.now(), onupdate=func.now())
