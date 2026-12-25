"""Repeatable plans with explicit input, stable per-step IDs and no model-side retries."""

from uuid import UUID, uuid5
from . import compact


def _id(run_id, step):
    return str(uuid5(UUID(run_id), step))


def _plan(items):
    if not isinstance(items, list) or not 1 <= len(items) <= 100:
        raise ValueError("Expected 1..100 ordered tasks")
    seen = set()
    for row in items:
        if not isinstance(row, dict) or set(row) - {
            "key",
            "title",
            "description",
            "criteria",
            "depends_on",
        }:
            raise ValueError("Unsupported task fields")
        name = row.get("key")
        if not isinstance(name, str) or not name.strip() or name in seen:
            raise ValueError("Choose a unique task key")
        if not isinstance(row.get("title"), str) or not row["title"].strip():
            raise ValueError("Task title required")
        if not isinstance(row.get("description", ""), str):
            raise ValueError("Invalid description")
        criteria = row.get("criteria", [])
        if not isinstance(criteria, list) or any(
            not isinstance(c, str) or not c.strip() or len(c.splitlines()) != 1
            for c in criteria
        ):
            raise ValueError("Expected single-line checklist items")
        deps = row.get("depends_on", [])
        if (
            not isinstance(deps, list)
            or not all(isinstance(d, str) and d in seen for d in deps)
            or len(set(deps)) != len(deps)
        ):
            raise ValueError("Dependencies must reference distinct earlier tasks")
        seen.add(name)


def seed(pm, run_id, tasks, *, apply=False):
    """Create an ordered task graph. Replaying an identical plan recovers receipts."""
    _plan(tasks)
    steps = []
    for row in tasks:
        steps.append(
            {
                "action": "createTask",
                "key": row["key"],
                "requestId": _id(run_id, compact(["create", row["key"]])),
            }
        )
        for dep in row.get("depends_on", []):
            steps.append(
                {
                    "action": "dependency",
                    "key": row["key"],
                    "prerequisite": dep,
                    "requestId": _id(run_id, compact(["depends", row["key"], dep])),
                }
            )
    if type(apply) is not bool:
        raise ValueError("apply must be boolean")
    if not apply:
        return steps
    pm._send("reserveWorkflow", requestId=run_id, kind="seed", plan=tasks)
    spec = {row["key"]: row for row in tasks}
    receipts = {}
    for step in steps:
        name = step["key"]
        if step["action"] == "createTask":
            row = spec[name]
            receipts[name] = pm.create_task(
                row["title"],
                description=row.get("description", ""),
                criteria=row.get("criteria", []),
                request_id=step["requestId"],
            )
        else:
            current = receipts[name]
            receipts[name] = pm.task(current["id"]).dependency(
                receipts[step["prerequisite"]]["id"],
                revision=current["revision"],
                request_id=step["requestId"],
            )
    return receipts


def deliver(
    pm,
    run_id,
    *,
    task_id,
    revision,
    title,
    content,
    method,
    scope,
    result,
    observed_at,
    apply=False,
):
    """Attach a text artifact, record the actual evidence, and submit. Never sign off."""
    if result not in ("pass", "fail", "inconclusive") or not all(
        isinstance(x, str) and x.strip()
        for x in (task_id, revision, title, content, method, scope, observed_at)
    ):
        raise ValueError("Incomplete delivery")
    steps = {
        name: _id(run_id, name) for name in ("stage", "register", "evidence", "submit")
    }
    if type(apply) is not bool:
        raise ValueError("apply must be boolean")
    if not apply:
        return steps
    task = pm.task(task_id)
    checklist = task.checklist.read()
    if checklist["revision"] != revision:
        raise ValueError(
            "Revision changed. Inspect the original receipts before continuing."
        )
    if not checklist["items"] or any(
        not row["text"].strip() for row in checklist["items"]
    ):
        raise ValueError("PM submission requires nonempty acceptance criteria")
    pm._send(
        "reserveWorkflow",
        requestId=run_id,
        kind="deliver",
        plan=[task_id, revision, title, content, method, scope, result, observed_at],
    )
    upload = pm.stage(content, file_name="delivery.txt", request_id=steps["stage"])
    artifact = pm.register(upload, title=title, request_id=steps["register"])
    refs = [artifact["id"]]
    evidence = task.evidence(
        method=method,
        scope=scope,
        result=result,
        observed_at=observed_at,
        artifact_version_ids=refs,
        request_id=steps["evidence"],
    )
    submission = task.submit(
        revision=revision,
        artifact_version_ids=refs,
        evidence_ids=[evidence["id"]],
        request_id=steps["submit"],
    )
    return {"artifact": artifact, "evidence": evidence, "submission": submission}
