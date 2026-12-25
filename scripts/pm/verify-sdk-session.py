"""Only used with the disposable PM Chat generation created in verify-sdk-session.mjs."""

import datetime
import sys
import uuid
from dovspace import PM, PMError
from dovspace.workflows import seed, deliver


def key():
    return str(uuid.uuid4())


def denied(code, call):
    try:
        call()
    except PMError as error:
        assert error.code == code, error.code
        return
    raise AssertionError(code)


def check_queue(pm, task):
    spec = [
        {"key": "verify", "title": "校验范围", "criteria": ["日期已核准"]},
        {"key": "export", "title": "导出", "depends_on": ["verify"]},
    ]
    run = key()
    preview = seed(pm, run, spec)
    assert pm._send("seed", tasks=spec, requestId=run) == preview
    assert len(preview) == 3 and len(pm.list_tasks()) == 1
    created = seed(pm, run, spec, apply=True)
    assert pm._send("seed", tasks=spec, requestId=run, apply=True) == created
    assert len(pm.list_tasks()) == 3
    denied("WORKFLOW_CHANGED", lambda: seed(pm, run, spec[:1], apply=True))
    other = created["export"]["id"]
    assert created["verify"]["id"] in pm.task(other).read()["dependencies"]
    print(
        "Verified plan preview, seed, dependency and stable step receipts", flush=True
    )
    pm.checkpoint([task.id, other], "team")
    assert pm.changes("team")["total"] == 0
    print("Verified authorized checkpoint and empty delta", flush=True)


def submit(pm, task):
    box = task.checklist
    first = box.read()
    chosen = [item["id"] for item in first["items"]]
    assert len(chosen) == 2 and len(set(chosen)) == 2
    denied(
        "AMBIGUOUS_CHECKLIST",
        lambda: box.complete("verified", revision=first["revision"]),
    )
    preview = box.complete_many(chosen, revision=first["revision"], dry_run=True)
    assert not preview["written"] and first == box.read()
    change = box.complete_many(chosen, revision=first["revision"], evidence=["QA"])
    assert change["revision"] == preview["expectedRevision"]
    assert box.result(change["operationId"])["matchesExpected"]
    denied(
        "REVISION_CONFLICT", lambda: box.complete(chosen[0], revision=first["revision"])
    )
    assert not box.complete(chosen[0], revision=change["revision"])["written"]
    print(
        "Verified dry run, checked revision readback, stale and repeated edit",
        flush=True,
    )
    first_report = task.report(stage="working")
    second = task.report(stage="checking", completed=["日期核准"])
    assert first_report["id"] == second["id"] and second["version"] == 2
    assert task.report_result()["id"] == first_report["id"]
    assert pm.changes("team")["total"] == 1
    item = pm.tasks([task.id]).replay("team")["items"][0]
    assert (
        item["revisionChanged"]
        and item["events"]
        and len(item["checklist"]) == len(chosen)
    )
    assert any(
        c["kind"] == "progress"
        and c["version"] == 2
        and c["earlier"][0]["version"] == 1
        for c in item["comments"]
    )
    state = pm.resume("team")
    assert state["items"][0]["id"] == task.id and state["items"][0]["done"] == len(
        chosen
    )
    assert pm.resume("team", max_bytes=280)["truncated"]
    print(
        "Verified automatic progress, checklist delta, comment history and resume",
        flush=True,
    )
    run = key()
    values = dict(
        task_id=task.id,
        revision=change["revision"],
        title="周报样例",
        content="跨月核对通过",
        method="逐行核对",
        scope="日期",
        result="pass",
        observed_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
    )
    steps = deliver(pm, run, **values)
    command = dict(values, requestId=run)
    command["id"] = command.pop("task_id")
    command["observedAt"] = command.pop("observed_at")
    assert pm._send("deliver", **command) == steps
    delivered = deliver(pm, run, **values, apply=True)
    assert pm._send("deliver", **command, apply=True) == delivered
    submission = delivered["submission"]
    assert submission["workItemId"] == task.id and submission["contentRevision"] > 0
    assert submission["artifactVersionIds"] == [delivered["artifact"]["id"]]
    assert submission["evidenceIds"] == [delivered["evidence"]["id"]]
    assert delivered == deliver(pm, run, **values, apply=True)
    for field, step in [
        ("artifact", "register"),
        ("evidence", "evidence"),
        ("submission", "submit"),
    ]:
        assert pm.result(steps[step])["id"] == delivered[field]["id"]
    assert task.read()["status"] == "in_progress"
    print(
        "Verified immutable artifact, linked evidence, submission, reconciliation and unchanged lifecycle",
        flush=True,
    )


pm = PM.session(sys.argv[1], sys.argv[2])
task = pm.task(sys.argv[3])
action, op = sys.argv[4:6]
if action == "verify":
    assert task.read()["status"] == "done"
    receipt = pm.result(op)
    assert receipt["status"] == "succeeded" and receipt["taskStatus"] == "done"
    assert pm.resume("team")["items"][0]["status"] == "done"
    ref = pm.share_checkpoint(task.id, "team")
    denied(
        "HANDOFF_CHANGED",
        lambda: pm.accept_checkpoint({**ref, "digest": "wrong"}, name="copy"),
    )
    assert pm.accept_checkpoint(ref, name="copy")["ids"][0] == task.id
    assert pm.changes("copy")["total"] == 1
else:
    if action == "start":
        check_queue(pm, task)
        row = task.read()
        assert row["status"] == "todo"
        row = task.update(title="SDK acceptance", revision=row["revision"])
    else:
        submit(pm, task)
        row = task.read()
    try:
        getattr(task, action)(revision=row["revision"], request_id=op)
        raise AssertionError("missing approval")
    except PMError as error:
        assert (
            error.code == "APPROVAL_REQUIRED" and error.operation_id == op
        ), error.code
