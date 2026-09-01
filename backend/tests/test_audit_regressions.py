import unittest
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import AssetType, Holding, PriceCache
from app.routers.dashboard import get_dashboard
from app.routers.reports import _run_analysis_and_save, retry_report_analysis
from app.schemas import HoldingCreate


class AuditRegressionTests(unittest.TestCase):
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

    @patch("app.routers.dashboard.refresh_prices")
    def test_missing_price_is_not_counted_as_a_total_loss(self, _refresh):
        priced = Holding(
            name="Priced", ticker="GOOD", asset_type=AssetType.STOCK,
            quantity=1, cost_basis=100, sector="Technology",
        )
        missing = Holding(
            name="Missing", ticker="MISS", asset_type=AssetType.STOCK,
            quantity=1, cost_basis=200,
        )
        self.db.add_all([priced, missing, PriceCache(ticker="GOOD", price=150)])
        self.db.commit()

        result = get_dashboard(self.db)

        self.assertEqual(result.total_cost, 300)
        self.assertEqual(result.total_value, 150)
        self.assertEqual(result.total_gain_loss, 50)
        self.assertEqual(result.total_gain_loss_pct, 50)
        self.assertEqual(result.sector_allocation[0].label, "Technology")
        self.assertEqual(result.sector_coverage_pct, 100)

    @patch("app.routers.reports.analyze_report", side_effect=RuntimeError("offline"))
    def test_report_is_archived_when_ai_enrichment_fails(self, _analyze):
        holding = Holding(
            name="Example", ticker="EX", asset_type=AssetType.STOCK,
            quantity=1, cost_basis=10,
        )
        self.db.add(holding)
        self.db.commit()

        report = _run_analysis_and_save(holding.id, "Useful research", "weekly.txt", self.db)

        self.assertIsNotNone(report.id)
        self.assertIsNone(report.analysis_json)

    @patch("app.routers.reports.analyze_report", return_value={"summary": "Recovered"})
    def test_archived_report_analysis_can_be_retried(self, _analyze):
        holding = Holding(
            name="Example", ticker="EX", asset_type=AssetType.STOCK,
            quantity=1, cost_basis=10,
        )
        self.db.add(holding)
        self.db.commit()
        with patch("app.routers.reports.analyze_report", side_effect=RuntimeError("offline")):
            report = _run_analysis_and_save(holding.id, "Useful research", "weekly.txt", self.db)

        result = retry_report_analysis(holding.id, report.id, self.db)

        self.assertEqual(result.analysis.summary, "Recovered")

    def test_non_finite_and_negative_holdings_are_rejected(self):
        for quantity in (-1, float("nan"), float("inf")):
            with self.assertRaises(ValueError):
                HoldingCreate(
                    name="Bad", ticker="BAD", asset_type=AssetType.STOCK,
                    quantity=quantity, cost_basis=1,
                )


if __name__ == "__main__":
    unittest.main()
