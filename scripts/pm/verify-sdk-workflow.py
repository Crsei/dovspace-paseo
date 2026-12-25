"""Run with verify-sdk-workflow.mjs. No access to the developer profile."""

import datetime
import json
import sys
import uuid
from dovspace import PM, PMError, compact
from dovspace.workflows import seed, deliver


def key():
    return str(uuid.uuid4())


def denied(code, call):
    try:
        call()
    except PMError as exc:
        assert exc.code == code, exc.code
        return
    raise AssertionError(code)


def create():
    account = PM.account("qa")
    op = key()
    new = account.create_workspace("SDK 协作", request_id=op)
    assert new == account.workspace_result(op)
    wid = new["workspaceId"]
    assert any(row["id"] == wid for row in account.workspaces())
    denied(
        "integration_access_denied",
        lambda: account.workspace(wid).create_project("尚未批准"),
    )
    return dict(workspaceId=wid)


def project(wid):
    ws = PM.account("qa").workspace(wid)
    op = key()
    project = ws.create_project("跨月周报", request_id=op)
    pid = project["id"]
    assert ws.project_result(op)["id"] == pid
    assert any(row["id"] == pid for row in ws.projects())
    assert ws.activate_project(pid, version=project["version"])["status"] == "active"
    pm = ws.project(pid)
    op = key()
    args = dict(
        description="按上海时区", criteria=["首尾各一条", "排除重复"], request_id=op
    )
    row = pm.create_task("导出", **args)
    assert pm.create_task("导出", **args)["id"] == row["id"]
    denied("REQUEST_ID_CONFLICT", lambda: pm.create_task("不同任务", **args))
    assert len(pm.list_tasks()) == 1
    pm.checkpoint([row["id"]], "owner")
    handoff = pm.share_checkpoint(row["id"], "owner")
    return dict(workspaceId=wid, projectId=pid, id=row["id"], handoff=handoff)


def task(pm, tid, handoff, hidden, actor):
    denied(
        "ACCOUNT_PROFILE_REQUIRED", lambda: PM.account("qa").create_workspace("无权")
    )
    denied(
        "PINNED_TARGET",
        lambda: PM.account("qa").workspace(key()).project("PRJ-999").list_tasks(),
    )
    denied(
        "HANDOFF_CHANGED",
        lambda: pm.accept_checkpoint({**handoff, "digest": "bad"}, name="incoming"),
    )
    assert pm.accept_checkpoint(handoff, name="incoming")["ids"] == [tid]
    assert pm.resume("incoming")["items"][0]["id"] == tid
    entries = pm.knowledge("周报")
    assert len(entries) == 1 and entries[0]["id"] != hidden
    denied("KNOWLEDGE_NOT_FOUND", lambda: pm.knowledge(entry_id=hidden))
    entry = entries[0]
    assert "上海" in pm.knowledge(entry_id=entry["id"])["body"]
    t = pm.task(tid)
    old = t.read()["revision"]
    row = t.update(title="导出跨月周报", description="复验首末日", revision=old)
    row = t.assign(actor, revision=row["revision"])
    denied("REVISION_CONFLICT", lambda: t.start(revision=old))
    prerequisite = pm.create_task("时区复核", criteria=["已对照"])
    added = t.dependency(prerequisite["id"], revision=row["revision"])
    assert prerequisite["id"] in t.read()["dependencies"]
    removed = t.dependency(prerequisite["id"], revision=added["revision"], remove=True)
    t.start(revision=removed["revision"])
    t.report(stage="working")
    view = t.checklist.read()
    t.checklist.complete_many(
        [i["id"] for i in view["items"]], revision=view["revision"]
    )
    revision = t.read()["revision"]
    upload = pm.stage("2 月 28 日和 3 月 1 日各一条", file_name="check.txt")
    version = pm.register(upload, title="周报样例")
    refs = [version["id"]]
    evidence = t.evidence(
        method="样例逐行对照",
        scope="两天",
        result="pass",
        observed_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
        artifact_version_ids=refs,
    )
    submission = t.submit(
        revision=revision, artifact_version_ids=refs, evidence_ids=[evidence["id"]]
    )
    assert pm.result(submission["commandId"])["id"] == submission["id"]
    display = t.publish("复验", "测试样例核对完成")
    assert t.read()["display"]["id"] == display["id"]
    done = t.complete(revision=revision)
    return dict(status=done["status"])


def templates(pm):
    before = len(pm.list_tasks())
    group = key()
    spec = [
        {"key": "design", "title": "确认导出范围", "criteria": ["范围包含首日及末日"]},
        {"key": "build", "title": "实施导出", "depends_on": ["design"]},
    ]
    assert len(seed(pm, group, spec)) == 3 and len(pm.list_tasks()) == before
    rows = seed(pm, group, spec, apply=True)
    assert seed(pm, group, spec, apply=True) == rows
    denied("WORKFLOW_CHANGED", lambda: seed(pm, group, spec[:1], apply=True))
    assert len(pm.list_tasks()) == before + 2
    tid = rows["design"]["id"]
    assert tid in pm.task(rows["build"]["id"]).read()["dependencies"]
    revision = pm.task(tid).start(revision=rows["design"]["revision"])["revision"]
    submission = key()
    inputs = dict(
        task_id=tid,
        revision=revision,
        title="范围",
        content="包含首尾",
        method="逐行复核",
        scope="跨月",
        result="pass",
        observed_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
    )
    keys = deliver(pm, submission, **inputs)
    sent = deliver(pm, submission, **inputs, apply=True)
    assert sent["submission"]["commandId"] == keys["submit"]
    assert deliver(pm, submission, **inputs, apply=True) == sent
    assert pm.task(tid).read()["status"] != "done"


def run(step, args):
    if step == "create":
        return create()
    if step == "project":
        return project(args["workspaceId"])
    if step == "verify":
        pm = PM.account("qa").workspace(args["workspaceId"]).project(args["projectId"])
        row = pm.task(args["id"]).read()
        assert row["done"] == 2 and row["status"] == args["status"] == "done", row
    if step == "task":
        return task(
            PM.current("qa"), args["id"], args["handoff"], args["hidden"], args["actor"]
        )
    if step == "templates":
        templates(PM.current("qa"))
    if step == "revoked":
        denied("SCOPE_DENIED", lambda: PM.current("qa").task(args["id"]).read())
    return {}


print(compact(run(sys.argv[1], json.load(sys.stdin))))
