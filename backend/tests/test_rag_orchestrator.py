from rag.orchestrator import classify_request


def test_greeting_skips_retrieval():
    route = classify_request("Hello")
    assert route["intent"] == "direct"
    assert route["requires_rag"] is False


def test_model_identity_skips_retrieval():
    route = classify_request("Which AI model is this?")
    assert route["intent"] == "direct"
    assert route["requires_rag"] is False


def test_assistant_identity_skips_retrieval():
    route = classify_request("Who are you?")
    assert route["intent"] == "direct"
    assert route["requires_rag"] is False


def test_source_followup_reuses_evidence():
    route = classify_request("Can you explain S2?", "conversation-1")
    assert route["intent"] == "conversation_followup"
    assert route["reuse_evidence"] is True
    assert route["requires_rag"] is False


def test_short_followup_reuses_conversation_context():
    route = classify_request("Why does that matter?", "conversation-1")
    assert route["intent"] == "conversation_followup"
    assert route["reuse_evidence"] is True


def test_new_intelligence_domain_requires_fresh_retrieval():
    route = classify_request("What about their technology investments?", "conversation-1")
    assert route["intent"] == "fresh_research"
    assert route["requires_rag"] is True


def test_time_sensitive_request_requires_fresh_retrieval():
    route = classify_request("Show the latest hiring developments", "conversation-1")
    assert route["intent"] == "fresh_research"
    assert route["requires_rag"] is True


def test_without_conversation_followup_is_not_assumed():
    route = classify_request("Explain that")
    assert route["intent"] == "fresh_research"
    assert route["requires_rag"] is True
