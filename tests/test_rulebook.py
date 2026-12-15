"""Problem B rulebook v2026-12-15.1, checked against the running API."""

import pytest
from conftest import FIXTURES

CASES = FIXTURES["cases"]


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_rulebook_case(api, case):
    status, body = api("POST", "/api/applications", case["answers"])
    expect = case["expect"]

    if expect["outcome"] == "error":
        assert status == 400
        assert any(expect["errorContains"] in e for e in body["errors"])
        return

    assert status == 201
    assert body["status"] == expect["outcome"]
    assert body["ruleVersion"] == FIXTURES["ruleVersion"]

    if expect["outcome"] == "quoted":
        assert body["premium"] == expect["premium"]
        assert body["currency"] == "MYR"
        assert [line["code"] for line in body["breakdown"]] == expect["breakdown"]
        assert sum(line["amount"] for line in body["breakdown"]) == body["premium"]
    else:
        assert body["premium"] is None, "review means no price"
        assert body["breakdown"] is None
        assert [r["code"] for r in body["rules"]] == expect["rules"]
        buy_status, _ = api("POST", f"/api/applications/{body['id']}/purchase", {})
        assert buy_status == 409, "review means no Buy"


@pytest.mark.parametrize("missing", [None, "", "maybe"])
def test_fryer_must_be_answered_explicitly(api, missing):
    answers = {"buildingType": "wood", "staffCount": 3, "annualRevenue": 400000, "hasFryer": missing}
    status, body = api("POST", "/api/applications", answers)
    assert status == 400
    assert any("Deep fryer" in e for e in body["errors"])


def test_snake_case_has_fryer_is_also_required(api):
    status, _ = api("POST", "/api/applications", {"building_type": "wood", "staff_count": 3, "annual_revenue": 400000})
    assert status == 400
    status, body = api("POST", "/api/applications", {"building_type": "concrete", "staff_count": 3, "has_fryer": True, "annual_revenue": 400000})
    assert status == 201 and body["premium"] == 720


@pytest.mark.parametrize("field", ["staffCount", "annualRevenue"])
@pytest.mark.parametrize("blank", [None, ""])
def test_blank_numbers_are_not_treated_as_zero(api, field, blank):
    answers = {"buildingType": "concrete", "staffCount": 0, "hasFryer": False, "annualRevenue": 0, field: blank}
    status, _ = api("POST", "/api/applications", answers)
    assert status == 400


def test_zero_staff_and_zero_revenue_are_valid(api):
    status, body = api("POST", "/api/applications", {"buildingType": "brick", "staffCount": 0, "hasFryer": False, "annualRevenue": 0})
    assert status == 201 and body["premium"] == 600


def test_review_is_not_a_decline(api):
    _, body = api("POST", "/api/applications", CASES[1]["answers"])
    assert body["status"] == "referred"
    _, queue = api("GET", "/api/referrals")
    assert any(a["id"] == body["id"] for a in queue)


def test_demo_picker_serves_the_same_cases(api):
    status, body = api("GET", "/api/demo-cases")
    assert status == 200 and body == FIXTURES
