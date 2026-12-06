from rag.orchestrator import classify_request


def test_chat_is_the_default_and_never_runs_rag():
    route = classify_request("Hi, how are you doing today?")
    assert route["intent"] == "chat"
    assert route["requires_rag"] is False
    assert route["reuse_evidence"] is False


def test_chat_never_runs_rag_for_market_questions():
    route = classify_request("What market strategy should we follow this quarter?", "conversation-1")
    assert route["intent"] == "chat"
    assert route["requires_rag"] is False


def test_chat_never_runs_rag_for_freshness_language():
    route = classify_request("What changed today across competitors?", "conversation-1", mode="chat")
    assert route["intent"] == "chat"
    assert route["requires_rag"] is False


def test_investigate_explicitly_enables_rag():
    route = classify_request("Compare hiring activity across competitors", mode="investigate")
    assert route["intent"] == "investigate"
    assert route["requires_rag"] is True


def test_investigate_enables_rag_for_cross_check():
    route = classify_request("Can you cross-check that?", "conversation-1", mode="investigate")
    assert route["intent"] == "investigate"
    assert route["requires_rag"] is True


def test_investigate_is_never_inferred_from_question_text():
    route = classify_request("Show the latest hiring developments", "conversation-1")
    assert route["intent"] == "chat"
    assert route["requires_rag"] is False
