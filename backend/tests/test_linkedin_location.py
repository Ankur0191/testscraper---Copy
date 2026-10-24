from engines.linkedin.jobs import (
    _extract_location_from_metadata,
    _find_jobposting_location,
    _format_schema_location,
)


def test_schema_job_location_formats_city_region_and_country():
    location = _format_schema_location({
        "address": {
            "addressLocality": "Hyderabad",
            "addressRegion": "Telangana",
            "addressCountry": {"name": "India"},
        }
    })
    assert location == "Hyderabad, Telangana, India"


def test_jobposting_jsonld_location_is_found_inside_graph():
    payload = {
        "@graph": [
            {"@type": "WebPage", "name": "SGS careers"},
            {
                "@type": "JobPosting",
                "title": "Master Data Governance",
                "jobLocation": {
                    "address": {
                        "addressLocality": "Hyderabad",
                        "addressRegion": "Telangana",
                        "addressCountry": "IN",
                    }
                },
            },
        ]
    }
    assert _find_jobposting_location(payload) == "Hyderabad, Telangana, India"


def test_top_card_location_ignores_company_and_search_metadata():
    location, confidence = _extract_location_from_metadata(
        "SGS · Telangana, India · Full-time · 49 minutes ago",
        "Master Data Governance",
        "SGS",
    )
    assert location == "Telangana, India"
    assert confidence == "high"


def test_company_name_alone_is_not_a_location():
    location, confidence = _extract_location_from_metadata(
        "SGS",
        "Master Data Governance",
        "SGS",
    )
    assert location is None
    assert confidence == "none"
