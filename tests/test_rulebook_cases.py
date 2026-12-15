"""The rulebook's own test cases, from fixtures/rulebook_cases.json.

GET /api/demo-cases serves the same file, so the demo can use exactly what
we test.

Each case runs twice: once against the rules module alone, once through the
API, so a gap between the two (like a default on the request model) fails here.
"""

import json
from pathlib import Path

import pytest

from app import pricing

FIXTURES = json.loads(
    (Path(__file__).resolve().parent.parent / "fixtures" / "rulebook_cases.json").read_text()
)
CASES = FIXTURES["cases"]
IDS = [c["id"] for c in CASES]


def test_fixtures_match_the_live_rule_version():
    """If the rules change, these expectations must be reviewed, not trusted."""
    assert FIXTURES["rule_version"] == pricing.RULE_VERSION


@pytest.mark.parametrize("case", CASES, ids=IDS)
def test_rules_module(case):
    expect = case["expect"]
    if expect["status"] == "ERROR":
        with pytest.raises(pricing.InvalidAnswers, match=expect["field"]):
            pricing.assess(case["answers"])
        return

    result = pricing.assess(case["answers"])
    if expect["status"] == "QUOTED":
        assert result.outcome == "QUOTE"
        assert result.price == expect["price"]
        assert [f.code for f in result.factors] == expect["factors"]
    else:
        assert result.outcome == "REFER"
        assert result.price is None
        assert len(result.referral_reasons) == expect["reasons"]


@pytest.mark.parametrize("case", CASES, ids=IDS)
def test_api(client, case):
    expect = case["expect"]
    res = client.post("/api/quotes", json=case["answers"])

    if expect["status"] == "ERROR":
        assert res.status_code == 422
        assert expect["field"] in res.text
        assert client.get("/api/quotes").json()["quotes"] == [], "no quote row is created"
        return

    assert res.status_code == 201
    q = res.json()
    assert q["status"] == expect["status"]
    assert q["rule_version"] == FIXTURES["rule_version"]

    if expect["status"] == "QUOTED":
        assert q["quoted_price"] == expect["price"]
        assert [f["code"] for f in q["factors"]] == expect["factors"]
        assert sum(f["amount"] for f in q["factors"]) == q["quoted_price"]
    else:
        # Review: no price and no Buy. Review is not a decline.
        assert q["quoted_price"] is None and q["payable_price"] is None
        assert len(q["referral_reasons"]) == expect["reasons"]
        assert q["allowedActions"] == ["decide"]
        assert client.post(f"/api/quotes/{q['id']}/buy").status_code == 409


# --- an unanswered fryer question is never read as "No" ------------------

WOOD = {"building_type": "wood", "staff_count": 3, "annual_revenue": 400_000}


@pytest.mark.parametrize("fryer", [None, "", "maybe", []], ids=["null", "blank", "maybe", "list"])
def test_api_rejects_a_fryer_answer_that_is_not_yes_or_no(client, fryer):
    assert client.post("/api/quotes", json={**WOOD, "has_fryer": fryer}).status_code == 422


@pytest.mark.parametrize("fryer", ["no", None, "", 0])
def test_rules_never_coerce_the_fryer_answer(fryer):
    """bool("no") is True and bool(None) is False: both would invent an answer."""
    with pytest.raises(pricing.InvalidAnswers, match="has_fryer"):
        pricing.assess({**WOOD, "has_fryer": fryer})


@pytest.mark.parametrize("bad", [
    {"staff_count": 3.9},
    {"staff_count": True},
    {"annual_revenue": float("nan")},
    {"annual_revenue": float("inf")},
    {"annual_revenue": ""},
    {"annual_revenue": None},
], ids=["fractional-staff", "bool-staff", "nan-revenue", "inf-revenue", "blank-revenue", "null-revenue"])
def test_rules_reject_answers_that_would_otherwise_be_guessed(bad):
    with pytest.raises(pricing.InvalidAnswers):
        pricing.assess({**WOOD, "has_fryer": False, **bad})


def test_zero_staff_and_zero_revenue_are_real_answers(client):
    q = client.post("/api/quotes", json={"building_type": "brick", "staff_count": 0,
                                         "has_fryer": False, "annual_revenue": 0}).json()
    assert q["status"] == "QUOTED" and q["quoted_price"] == 600


def test_the_demo_serves_these_exact_cases(client):
    assert client.get("/api/demo-cases").json() == FIXTURES
