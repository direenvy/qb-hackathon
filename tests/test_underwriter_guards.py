"""Guardrails on the underwriter's decision.

Every price an underwriter sets must be one the customer can actually be
charged, and every decision must carry a reason the customer can read.
"""

import pytest

from app.main import MAX_OFFER

WOOD_CAFE = {
    "building_type": "wood", "staff_count": 3,
    "has_fryer": True, "annual_revenue": 400_000,
}


def _referred(client) -> int:
    q = client.post("/api/quotes", json=WOOD_CAFE).json()
    assert q["status"] == "REFERRED"
    return q["id"]


def _decide_raw(client, qid, raw_json: str):
    return client.post(
        f"/api/quotes/{qid}/decide", content=raw_json,
        headers={"content-type": "application/json"},
    )


@pytest.mark.parametrize("action", ["accept", "counter"])
@pytest.mark.parametrize("price", [-50, 0, MAX_OFFER + 1, 1e300])
def test_an_offer_price_must_be_above_zero_and_within_the_cap(client, action, price):
    qid = _referred(client)
    r = client.post(f"/api/quotes/{qid}/decide",
                    json={"action": action, "price": price, "note": "ok"})
    assert r.status_code == 422
    assert client.get(f"/api/quotes/{qid}").json()["status"] == "REFERRED"


@pytest.mark.parametrize("action", ["accept", "counter"])
@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_an_offer_price_must_be_a_real_number(client, action, literal):
    """NaN slipped past `price <= 0` and was stored as no price at all,
    leaving an offer that could never be bought."""
    qid = _referred(client)
    r = _decide_raw(client, qid, f'{{"action":"{action}","price":{literal},"note":"x"}}')
    assert r.status_code == 422
    assert client.get(f"/api/quotes/{qid}").json()["status"] == "REFERRED"


@pytest.mark.parametrize("action", ["accept", "counter"])
def test_an_offer_needs_a_price(client, action):
    qid = _referred(client)
    r = client.post(f"/api/quotes/{qid}/decide", json={"action": action, "note": "x"})
    assert r.status_code == 422


def test_the_cap_itself_is_allowed(client):
    qid = _referred(client)
    r = client.post(f"/api/quotes/{qid}/decide",
                    json={"action": "counter", "price": MAX_OFFER, "note": "x"})
    assert r.status_code == 200
    assert r.json()["payable_price"] == MAX_OFFER


@pytest.mark.parametrize("note", ["", "   ", "\n\t"])
def test_a_blank_note_is_refused(client, note):
    qid = _referred(client)
    r = client.post(f"/api/quotes/{qid}/decide", json={"action": "decline", "note": note})
    assert r.status_code == 422
    assert client.get(f"/api/quotes/{qid}").json()["status"] == "REFERRED"


def test_the_note_is_stored_trimmed(client):
    qid = _referred(client)
    r = client.post(f"/api/quotes/{qid}/decide",
                    json={"action": "decline", "note": "  wooden kitchen  "})
    assert r.json()["note"] == "wooden kitchen"


def test_a_caller_cannot_claim_to_be_someone_else(client):
    qid = _referred(client)
    client.post(f"/api/quotes/{qid}/decide", json={
        "action": "counter", "price": 900, "note": "x", "actor": "customer",
    })
    q = client.get(f"/api/quotes/{qid}").json()
    assert q["decided_by"] == "underwriter"
    assert q["events"][-1]["actor"] == "underwriter"


def test_a_decline_ignores_any_price_sent(client):
    qid = _referred(client)
    r = client.post(f"/api/quotes/{qid}/decide",
                    json={"action": "decline", "price": None, "note": "no"})
    assert r.status_code == 200
    assert r.json()["status"] == "DECLINED"
    assert r.json()["payable_price"] is None
