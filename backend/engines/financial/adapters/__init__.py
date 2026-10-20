"""
Financial source adapters — STUB
===================================
Each adapter is responsible for fetching raw content from one source type
and returning it in a format the extractors can parse.

Planned adapters (implement when Financial Engine is built):

    sec.py          — SEC EDGAR: fetch XBRL/iXBRL filings by CIK
    xbrl.py         — Generic XBRL document parser
    ixbrl.py        — Inline XBRL parser (XBRL embedded in HTML)
    regulatory.py   — Generic regulatory body HTML adapters
    company_ir.py   — Company IR/investor-relations website scraper
    pdf.py          — PDF text extraction (pdfplumber / pymupdf)

Adapter contract (to be formalized):
    fetch(identifier: str, **kwargs) -> AdapterResult
    where AdapterResult contains:
        content: bytes | str
        source_ref: SourceRef
        content_type: str  ("xbrl", "html", "pdf", etc.)
"""
