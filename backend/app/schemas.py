from datetime import date, datetime
from typing import Optional, List, Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models import AssetType


# ---------- Holdings ----------

class HoldingBase(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

    name: str = Field(min_length=1, max_length=200)
    ticker: str = Field(min_length=1, max_length=30)
    asset_type: AssetType
    quantity: float = Field(gt=0)
    cost_basis: float = Field(ge=0, description="Cost basis PER UNIT")
    purchase_date: Optional[date] = None
    sector: Optional[str] = Field(default=None, max_length=100)
    country: Optional[str] = Field(default=None, max_length=100)
    currency: Optional[str] = Field(default=None, min_length=3, max_length=3)

    @field_validator("name", "ticker")
    @classmethod
    def must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("must not be blank")
        return value

    @field_validator("sector", "country", "currency")
    @classmethod
    def normalize_optional_metadata(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.strip()
        return value or None

    @field_validator("currency")
    @classmethod
    def uppercase_currency(cls, value: Optional[str]) -> Optional[str]:
        return value.upper() if value else value


class HoldingCreate(HoldingBase):
    pass


class HoldingUpdate(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

    name: Optional[str] = None
    ticker: Optional[str] = None
    asset_type: Optional[AssetType] = None
    quantity: Optional[float] = Field(default=None, gt=0)
    cost_basis: Optional[float] = Field(default=None, ge=0)
    purchase_date: Optional[date] = None
    sector: Optional[str] = Field(default=None, max_length=100)
    country: Optional[str] = Field(default=None, max_length=100)
    currency: Optional[str] = Field(default=None, min_length=3, max_length=3)


class HoldingOut(HoldingBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime


class HoldingWithMetrics(HoldingOut):
    current_price: Optional[float] = None
    price_last_updated: Optional[datetime] = None
    market_value: Optional[float] = None
    total_cost: float
    gain_loss: Optional[float] = None
    gain_loss_pct: Optional[float] = None
    latest_report_at: Optional[datetime] = None


# ---------- Dashboard ----------

class AllocationSlice(BaseModel):
    asset_type: str
    value: float
    pct: float


class SectorAllocationSlice(BaseModel):
    label: str
    value: float
    pct: float


class DashboardOut(BaseModel):
    total_value: float
    total_cost: float
    total_gain_loss: float
    total_gain_loss_pct: float
    holdings: List[HoldingWithMetrics]
    allocation: List[AllocationSlice]
    sector_allocation: List[SectorAllocationSlice]
    sector_coverage_pct: float
    prices_stale: bool
    usd_to_cad_rate: Optional[float] = None


# ---------- Prices ----------

class PriceRefreshResult(BaseModel):
    ticker: str
    price: Optional[float]
    ok: bool
    error: Optional[str] = None


class PriceRefreshOut(BaseModel):
    results: List[PriceRefreshResult]


# ---------- Reports ----------

class ReportAnalysis(BaseModel):
    summary: Optional[str] = None
    rating: Optional[str] = None
    price_target: Optional[str] = None
    thesis: Optional[str] = None
    risks: Optional[List[str]] = None
    opportunities: Optional[List[str]] = None
    key_metrics: Optional[dict] = None


class ReportCreate(BaseModel):
    raw_text: str = Field(min_length=1, max_length=500_000)


class ReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    holding_id: int
    raw_text: str
    analysis: Optional[ReportAnalysis] = None
    source_filename: Optional[str] = None
    created_at: datetime


# ---------- Portfolio summary / snapshots ----------

class PortfolioSummaryOut(BaseModel):
    summary: str
    diversification_recommendations: List[str] = Field(default_factory=list)


class SnapshotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    snapshot_date: date
    total_value: float
    total_cost: float


class SnapshotCreateOut(BaseModel):
    snapshot: SnapshotOut
    created: bool


# ---------- Portfolio analysis ----------

class BreakdownSlice(BaseModel):
    label: str
    value: float
    pct: float


class RiskMetrics(BaseModel):
    annualized_return_pct: Optional[float] = None
    annualized_volatility_pct: Optional[float] = None
    max_drawdown_pct: Optional[float] = None
    sharpe_ratio: Optional[float] = None
    sortino_ratio: Optional[float] = None
    beta: Optional[float] = None
    benchmark_return_pct: Optional[float] = None
    benchmark_correlation: Optional[float] = None
    observations: int = 0
    period_start: Optional[date] = None
    period_end: Optional[date] = None


class ConcentrationMetrics(BaseModel):
    largest_holding_pct: float
    top_three_pct: float
    hhi: float
    effective_holdings: float
    level: str


class PortfolioAnalysisOut(BaseModel):
    benchmark: str
    risk: RiskMetrics
    concentration: ConcentrationMetrics
    sector_allocation: List[BreakdownSlice]
    country_allocation: List[BreakdownSlice]
    currency_allocation: List[BreakdownSlice]
    sector_coverage_pct: float
    history_coverage_pct: float
    warnings: List[str]
