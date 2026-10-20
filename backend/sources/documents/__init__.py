"""
Document extraction source adapters.

Reserved for future adapters that extract content from:
  - PDF annual reports / filings (via pdfplumber, pymupdf, or Document AI)
  - Word documents
  - Investor presentations (PPTX → text)
  - OCR fallback for scanned documents

Source priority: PDF/document extraction sits BELOW structured sources
(XBRL, regulatory HTML) in the financial source priority chain.
Only use document extraction when structured sources are unavailable.

Adapter contract (to be formalised when Financial Engine is built):
  extract(path_or_url: str, *, page_range: tuple | None = None) -> list[dict]
where each dict represents a page/section with extracted text and metadata.
"""
