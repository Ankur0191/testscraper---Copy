"""
Financial filing source adapters.

Reserved for future adapters that parse structured financial filings:
  - XBRL (eXtensible Business Reporting Language)
  - iXBRL (Inline XBRL embedded in HTML)
  - EDGAR full-text search results
  - SEDAR+ (Canada)

Adapter contract (to be formalised when Financial Engine is built):
  parse(content: bytes | str, filing_type: str) -> dict[str, Any]
where the return value is structured financial data before normalization.
"""
