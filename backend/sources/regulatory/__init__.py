"""
Regulatory data source adapters.

Reserved for future adapters that fetch from:
  - Companies House (UK)
  - SEC EDGAR (US)
  - AMF (France)
  - FINMA (Switzerland)
  - Any jurisdiction-specific regulatory body

Each adapter should follow the pattern:
  fetch(identifier: str, ...) -> bytes | str
where the return value is raw content (HTML, XML, XBRL, JSON).
Extraction and normalization happen in the engine layers.
"""
