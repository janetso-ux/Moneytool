"""Extract plain text from an uploaded PDF's raw bytes."""

import io

import pdfplumber

MAX_PDF_PAGES = 200
MAX_EXTRACTED_CHARACTERS = 500_000


def extract_text_from_pdf(file_bytes: bytes) -> str:
    text_parts: list[str] = []
    with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
        if len(pdf.pages) > MAX_PDF_PAGES:
            raise ValueError(f"PDF has more than {MAX_PDF_PAGES} pages")
        for page in pdf.pages:
            page_text = page.extract_text()
            if page_text:
                text_parts.append(page_text)
            if sum(len(part) for part in text_parts) > MAX_EXTRACTED_CHARACTERS:
                raise ValueError("PDF contains too much extracted text")
    return "\n\n".join(text_parts).strip()
