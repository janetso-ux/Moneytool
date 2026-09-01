import unittest
from unittest.mock import patch

import numpy as np
import pandas as pd
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import AssetType, Holding, PriceCache
from app.services.analytics import analyze_portfolio, calculate_risk_metrics
from app.routers.portfolio import _portfolio_diagnostics


class AnalyticsTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        self.db = sessionmaker(bind=self.engine)()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_risk_metrics_are_calculated_from_weighted_daily_returns(self):
        dates = pd.bdate_range("2025-01-01", periods=80)
        x = np.arange(80)
        a_returns = 0.0008 + np.sin(x / 4) * 0.01
        b_returns = 0.0003 + np.cos(x / 5) * 0.006
        benchmark_returns = 0.0005 + np.sin(x / 4) * 0.008
        close = pd.DataFrame(
            {
                "AAA": 100 * np.cumprod(1 + a_returns),
                "BBB": 80 * np.cumprod(1 + b_returns),
                "SPY": 200 * np.cumprod(1 + benchmark_returns),
            },
            index=dates,
        )

        result = calculate_risk_metrics(close, {"AAA": 0.6, "BBB": 0.4}, "SPY")

        self.assertEqual(result["observations"], 79)
        self.assertGreater(result["annualized_volatility_pct"], 0)
        self.assertLessEqual(result["max_drawdown_pct"], 0)
        self.assertIsNotNone(result["beta"])
        self.assertGreaterEqual(result["benchmark_correlation"], -1)
        self.assertLessEqual(result["benchmark_correlation"], 1)

    def test_portfolio_diagnostics_describe_concentration_and_sector_weights(self):
        diagnostics = _portfolio_diagnostics([
            {
                "ticker": "AAA", "asset_type": "Stock", "sector": "Technology",
                "market_value": 600,
            },
            {
                "ticker": "BBB", "asset_type": "ETF", "sector": None,
                "market_value": 400,
            },
        ])

        self.assertEqual(diagnostics["largest_holding_pct"], 60)
        self.assertEqual(diagnostics["top_three_pct"], 100)
        self.assertEqual(diagnostics["asset_type_weights_pct"], {"Stock": 60, "ETF": 40})
        self.assertEqual(diagnostics["sector_coverage_pct"], 60)

    @patch("app.services.analytics.enrich_holding_metadata", return_value=[])
    @patch("app.services.analytics.fetch_adjusted_close")
    def test_analysis_builds_sector_and_concentration_breakdowns(self, fetch, _enrich):
        dates = pd.bdate_range("2025-01-01", periods=60)
        fetch.return_value = pd.DataFrame(
            {
                "AAA": np.linspace(100, 120, 60),
                "BBB": np.linspace(80, 85, 60),
                "SPY": np.linspace(200, 220, 60),
            },
            index=dates,
        )
        first = Holding(
            name="A", ticker="AAA", asset_type=AssetType.STOCK, quantity=6,
            cost_basis=90, sector="Technology", country="United States", currency="USD",
        )
        second = Holding(
            name="B", ticker="BBB", asset_type=AssetType.STOCK, quantity=4,
            cost_basis=70, sector="Financial Services", country="Canada", currency="CAD",
        )
        self.db.add_all([first, second])
        self.db.flush()
        self.db.add_all([PriceCache(ticker="AAA", price=100), PriceCache(ticker="BBB", price=100)])
        self.db.commit()

        result = analyze_portfolio(self.db, [first, second], "SPY")

        self.assertAlmostEqual(result["concentration"]["largest_holding_pct"], 60)
        self.assertEqual(result["concentration"]["level"], "High")
        self.assertEqual(result["sector_allocation"][0]["label"], "Technology")
        self.assertEqual(result["sector_coverage_pct"], 100)
        self.assertEqual(result["history_coverage_pct"], 100)


if __name__ == "__main__":
    unittest.main()
