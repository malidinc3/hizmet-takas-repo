from review import classify, schedule


def test_queue_requires_both_directions():
    good = {"score": 95, "reason": None}
    weak = {"score": 49, "reason": None}
    conflict = {"score": 90, "reason": "quantity"}
    for pair in ([weak, good], [good, weak]):
        assert classify(pair) == "borderline"
    assert classify([conflict, good]) == "flagged"
    assert classify([good, conflict]) == "flagged"
    assert classify([dict(weak, score=55)] * 2) == "borderline"
    assert classify([dict(weak, score=60)] * 2) == "ready"


def test_sample_preserves_all_cards():
    cards = [dict(id=i, total=i, bucket=b) for i, b in enumerate(
        ["ready"] * 3 + ["borderline"] * 11 + ["flagged"] * 9)]
    ordered = schedule(cards)
    assert [c["id"] for c in ordered[:3]] == [2, 1, 0]
    assert sum(bool(c.get("audit")) for c in ordered) == 3
    assert sorted(c["id"] for c in ordered) == list(range(23))


def test_urgency_within_review_groups():
    cards = [dict(id=i, total=score, urgency=p, bucket=b)
             for i, score, p, b in [(1, 98, 0, "ready"), (2, 73, 1, "ready"),
                                    (3, 85, 1, "ready"), (4, 99, 1, "flagged")]]
    assert [c["id"] for c in schedule(cards)] == [3, 2, 1, 4]
