import json

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Holding, Report
from app.schemas import ReportAnalysis, ReportCreate, ReportOut
from app.services.claude_client import analyze_report
from app.services.pdf_extract import extract_text_from_pdf

router = APIRouter(prefix="/api/holdings/{holding_id}/reports", tags=["reports"])
MAX_UPLOAD_BYTES = 10 * 1024 * 1024


def _to_report_out(report: Report) -> ReportOut:
    analysis = None
    if report.analysis_json:
        try:
            analysis = ReportAnalysis(**json.loads(report.analysis_json))
        except (ValueError, TypeError):
            analysis = None
    return ReportOut(
        id=report.id,
        holding_id=report.holding_id,
        raw_text=report.raw_text,
        analysis=analysis,
        source_filename=report.source_filename,
        created_at=report.created_at,
    )


def _get_holding_or_404(holding_id: int, db: Session) -> Holding:
    holding = db.get(Holding, holding_id)
    if not holding:
        raise HTTPException(404, "Holding not found")
    return holding


def _run_analysis_and_save(
    holding_id: int, raw_text: str, source_filename: str | None, db: Session
) -> Report:
    if not raw_text or not raw_text.strip():
        raise HTTPException(400, "No text content found to analyze")

    # Ingestion and AI enrichment are deliberately decoupled: a transient API
    # failure must not discard a report the user is trying to archive.
    try:
        analysis = analyze_report(raw_text)
    except Exception:
        analysis = None

    report = Report(
        holding_id=holding_id,
        raw_text=raw_text,
        analysis_json=json.dumps(analysis) if analysis is not None else None,
        source_filename=source_filename,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return report


@router.get("", response_model=list[ReportOut])
def list_reports(holding_id: int, db: Session = Depends(get_db)):
    _get_holding_or_404(holding_id, db)
    reports = (
        db.query(Report)
        .filter(Report.holding_id == holding_id)
        .order_by(Report.created_at.desc())
        .all()
    )
    return [_to_report_out(r) for r in reports]


@router.post("", response_model=ReportOut, status_code=201)
def create_report_from_text(
    holding_id: int, payload: ReportCreate, db: Session = Depends(get_db)
):
    _get_holding_or_404(holding_id, db)
    report = _run_analysis_and_save(holding_id, payload.raw_text, None, db)
    return _to_report_out(report)


@router.post("/upload", response_model=ReportOut, status_code=201)
async def create_report_from_file(
    holding_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)
):
    _get_holding_or_404(holding_id, db)
    filename = file.filename or "upload"
    contents = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Report is too large (10 MB maximum)")

    if filename.lower().endswith(".pdf"):
        try:
            raw_text = extract_text_from_pdf(contents)
        except Exception as e:
            raise HTTPException(400, f"Could not read PDF: {e}")
    elif filename.lower().endswith(".txt"):
        raw_text = contents.decode("utf-8", errors="replace")
    else:
        raise HTTPException(400, "Only .txt and .pdf files are supported")

    report = _run_analysis_and_save(holding_id, raw_text, filename, db)
    return _to_report_out(report)


@router.post("/{report_id}/analyze", response_model=ReportOut)
def retry_report_analysis(
    holding_id: int, report_id: int, db: Session = Depends(get_db)
):
    report = (
        db.query(Report)
        .filter(Report.id == report_id, Report.holding_id == holding_id)
        .one_or_none()
    )
    if not report:
        raise HTTPException(404, "Report not found")
    try:
        analysis = analyze_report(report.raw_text)
    except Exception:
        raise HTTPException(502, "AI analysis is currently unavailable; the report remains archived")
    report.analysis_json = json.dumps(analysis)
    db.commit()
    db.refresh(report)
    return _to_report_out(report)
