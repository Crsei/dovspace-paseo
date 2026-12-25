"""Invoked only by verify-agent-sdk.mjs with an isolated CLI profile."""

import json
import sys
import uuid

from dovspace import PM, PMError, compact

pm = PM.current()


def expect_error(code, call):
    try:
        call()
    except PMError as exc:
        assert exc.code == code, (code, exc.code)
        return
    raise AssertionError(f"expected {code}")


def prepare(ids, other):
    tasks = pm.tasks(ids)
    batch = tasks.read()
    assert not batch["truncated"] and [x["id"] for x in batch["items"]] == ids
    expect_error("SOURCE_MISMATCH", lambda: pm.tasks([ids[0], other]).read())
    assert pm.task(ids[0]).brief("review")["pages"][0]["stage"] == "review"
    report = pm.task(ids[1])
    first = report.report(stage="working")
    assert first["version"] == 1 and first["id"] == report.report_result()["id"]
    assert tasks.checkpoint()["ids"] == ids
    assert pm.changes()["total"] == 0


def edit(ids):
    box = pm.task(ids[0]).checklist
    before = box.read()
    keys = [i["id"] for i in before["items"][:2]]
    assert len(keys) == 2
    preview = box.complete_many(keys, revision=before["revision"], dry_run=True)
    assert not preview["written"] and preview["changed"] == keys
    assert box.read() == before
    change = box.complete_many(keys, revision=before["revision"], evidence=["E1"])
    assert change["revision"] == preview["expectedRevision"]
    assert box.result(change["operationId"])["matchesExpected"]
    after = box.read()
    assert all(i["checked"] for i in after["items"][:2])
    assert box.summary()["remaining"] == 1
    assert not box.complete(keys[0], revision=after["revision"])["written"]
    expect_error(
        "REVISION_CONFLICT", lambda: box.complete(keys[0], revision=before["revision"])
    )
    task = pm.task(ids[1])
    original = task.report_result()
    request = dict(
        stage="checking",
        completed=["复验上海时区"],
        remaining=["等待审核"],
        evidence=["E2"],
        request_id=str(uuid.uuid4()),
    )
    update = task.report(**request)
    assert update["id"] == original["id"] and update["version"] == 2
    assert task.report(**request)["recovered"]
    expect_error(
        "REQUEST_ID_CONFLICT", lambda: task.report(**{**request, "stage": "blocked"})
    )
    last = task.report(
        stage="blocked", summary="时区复验通过，需人工审核 E2", next="等待审核"
    )
    assert last["id"] == original["id"] and last["version"] == 3


def measure(ids, baseline):
    import tiktoken

    encoder = tiktoken.get_encoding("o200k_base")
    tasks = pm.tasks(ids)
    full = tasks.read()
    delta = pm.changes()
    replay = tasks.replay()
    restored = pm.resume()
    assert restored["items"][0]["done"] == 2
    assert restored["items"][1]["progress"]["next"] == "等待审核"
    assert restored["items"][1]["display"]["version"] == 1
    assert not any(obj["truncated"] for obj in [full, delta, replay, restored])
    assert [r["id"] for r in delta["items"]] == ids[:2]
    assert replay["items"][0]["events"] and replay["items"][0]["revisionChanged"]
    assert len(replay["items"][0]["checklist"]) == 2
    progress = replay["items"][1]["comments"][0]
    assert progress["version"] == 3 and progress["earlier"][0]["version"] == 2
    assert pm.changes() == delta
    budget = pm.resume(max_tokens=500)
    assert budget["truncated"] and len(encoder.encode_ordinary(compact(budget))) <= 500
    assert budget["omitted"] + len(budget["items"]) == len(ids)
    counts = {}
    for name, value in [
        ("full", baseline),
        ("changedOnly", baseline[:2]),
        ("batch", full),
        ("changes", delta),
        ("replay", replay),
        ("resume", restored),
        ("budget", budget),
    ]:
        text = compact(value)
        counts[name] = dict(
            characters=len(text), tokens=len(encoder.encode_ordinary(text))
        )
    print(compact({"o200k_base": counts, "budgetReturnedTasks": len(budget["items"])}))


if __name__ == "__main__":
    data = json.load(sys.stdin)
    selected = data["ids"]
    if data["step"] == "prepare":
        prepare(selected, data["other"])
    elif data["step"] == "edit":
        edit(selected)
    elif data["step"] == "measure":
        measure(selected, data["baseline"])
    elif data["step"] == "query":
        assert pm.changes()["total"] == data["expected"]
    elif data["step"] == "revoked":
        expect_error("SCOPE_DENIED", pm.resume)
        expect_error("SCOPE_DENIED", pm.task(selected[1]).report_result)
    else:
        raise ValueError("Unknown step")
