"""Project-scoped Dovspace client. See docs/developer/agent-sdk.md."""

from __future__ import annotations

import base64
import json
import uuid
import subprocess
from pathlib import Path

_HERE = Path(__file__).resolve().parent
_PORTABLE = _HERE / "agent-sdk.mjs"
_ROOT = _HERE if _PORTABLE.is_file() else _HERE.parents[1]
_NODE = (
    ["node", str(_PORTABLE)]
    if _PORTABLE.is_file()
    else ["node", "--import", "tsx", "scripts/pm/agent-sdk.mjs"]
)


class PMError(RuntimeError):
    def __init__(self, code: str, operation_id=None, status=None):
        super().__init__(code)
        self.code = code
        self.operation_id = operation_id
        self.status = status


def compact(value) -> str:
    """Render the same compact JSON used for context budgets."""
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def _items(value):
    return [value] if isinstance(value, str) else list(value)


def _call(action, **fields):
    try:
        proc = subprocess.run(
            _NODE,
            cwd=_ROOT,
            input=compact({"action": action, **fields}),
            encoding="utf-8",
            capture_output=True,
            check=False,
        )
    except OSError as exc:
        raise PMError("NODE_UNAVAILABLE") from exc
    if proc.returncode:
        try:
            error = json.loads(proc.stderr.strip().splitlines()[-1])["error"]
            raise PMError(error["code"], error.get("operationId"), error.get("status"))
        except (ValueError, KeyError, IndexError, TypeError):
            raise PMError("SDK_PROCESS_FAILED") from None
    return json.loads(proc.stdout)


def _batch(
    connection, action, *, ids=None, since=None, max_bytes=32768, max_tokens=None
):
    # Resolve optional tokenization before any request. Never split a JSON row.
    if max_tokens is not None:
        if type(max_tokens) is not int or max_tokens <= 0:
            raise ValueError("max_tokens must be a positive integer")
        import tiktoken

        encoder = tiktoken.get_encoding("o200k_base")
    fields = {"maxBytes": max_bytes}
    if ids is not None:
        fields["ids"] = _items(ids)
    if since is not None:
        fields["since"] = since
    result = connection._send(action, **fields)
    if max_tokens is not None:
        while len(encoder.encode_ordinary(compact(result))) > max_tokens:
            if not result["items"]:
                raise ValueError("max_tokens cannot fit even the result metadata")
            result["items"].pop()
            result["omitted"] += 1
            result["truncated"] = True
    return result


class Checklist:
    def __init__(self, task_id, connection):
        self._connection = connection
        self.id = task_id

    def read(self):
        return self._connection._send("checklist", id=self.id)

    def summary(self):
        view = self.read()
        total = len(view["items"])
        completed = sum(item["checked"] for item in view["items"])
        return dict(
            total=total,
            completed=completed,
            remaining=total - completed,
            revision=view["revision"],
        )

    def set(self, items, *, revision, checked, evidence=None, dry_run=False):
        fields = {} if evidence is None else {"evidence": _items(evidence)}
        return self._connection._send(
            "setChecklist",
            id=self.id,
            revision=revision,
            items=_items(items),
            checked=checked,
            dryRun=dry_run,
            **fields,
        )

    def complete(self, item, *, revision, evidence=None, dry_run=False):
        return self.set(
            [item], revision=revision, checked=True, evidence=evidence, dry_run=dry_run
        )

    def complete_many(self, items, *, revision, evidence=None, dry_run=False):
        return self.set(
            items, revision=revision, checked=True, evidence=evidence, dry_run=dry_run
        )

    def result(self, operation_id):
        return self._connection._send(
            "editResult", id=self.id, operationId=operation_id
        )


class Task:
    def __init__(self, task_id, connection):
        self._connection = connection
        self.id = task_id
        self.checklist = Checklist(task_id, connection)

    def read(self):
        result = _batch(self._connection, "read", ids=[self.id])
        if result["truncated"]:
            raise PMError("TASK_TOO_LARGE")
        return result["items"][0]

    def brief(self, stage="analysis"):
        return self._connection._send("brief", id=self.id, stage=stage)

    def report(
        self,
        *,
        stage,
        summary=None,
        completed=None,
        remaining=None,
        next=None,
        evidence=None,
        request_id=None,
    ):
        fields = dict(
            summary=summary,
            completed=completed,
            remaining=remaining,
            next=next,
            evidence=evidence,
            requestId=request_id,
        )
        for key in ("completed", "remaining", "evidence"):
            if fields[key] is not None:
                fields[key] = _items(fields[key])
        return self._connection._send(
            "report",
            id=self.id,
            stage=stage,
            **{k: v for k, v in fields.items() if v is not None},
        )

    def report_result(self):
        return self._connection._send("reportResult", id=self.id)

    def replay(self, since="last_session", **limits):
        return Tasks([self.id], self._connection).replay(since, **limits)

    def update(self, *, revision, title=None, description=None, request_id=None):
        return self._connection._send(
            "update",
            id=self.id,
            revision=revision,
            title=title,
            description=description,
            requestId=request_id,
        )

    def assign(self, assignee_id, *, revision, request_id=None):
        return self._connection._send(
            "assign",
            id=self.id,
            revision=revision,
            assigneeId=assignee_id,
            requestId=request_id,
        )

    def dependency(self, prerequisite_id, *, revision, remove=False, request_id=None):
        return self._connection._send(
            "dependency",
            id=self.id,
            revision=revision,
            prerequisiteId=prerequisite_id,
            remove=remove,
            requestId=request_id,
        )

    def start(self, *, revision, request_id=None):
        return self._connection._send(
            "start", id=self.id, revision=revision, requestId=request_id
        )

    def complete(self, *, revision, request_id=None):
        return self._connection._send(
            "complete", id=self.id, revision=revision, requestId=request_id
        )

    def comment(self, content, *, request_id=None):
        return self._connection._send(
            "note", id=self.id, content=content, requestId=request_id
        )

    def publish(self, title, content, *, request_id=None):
        return self._connection._send(
            "publish", id=self.id, title=title, content=content, requestId=request_id
        )

    def evidence(
        self,
        *,
        method,
        scope,
        result,
        observed_at,
        artifact_version_ids=(),
        request_id=None,
    ):
        return self._connection._send(
            "evidence",
            id=self.id,
            scope=scope,
            method=method,
            result=result,
            observedAt=observed_at,
            artifactVersionIds=_items(artifact_version_ids),
            requestId=request_id,
        )

    def submit(
        self, *, revision, artifact_version_ids, evidence_ids=(), request_id=None
    ):
        return self._connection._send(
            "submit",
            id=self.id,
            revision=revision,
            artifactVersionIds=_items(artifact_version_ids),
            evidenceIds=_items(evidence_ids),
            requestId=request_id,
        )


class Tasks:
    def __init__(self, ids, connection):
        self._connection = connection
        self.ids = _items(ids)

    def read(self, **limits):
        return _batch(self._connection, "read", ids=self.ids, **limits)

    def checkpoint(self, name="last_session"):
        return self._connection._send("checkpoint", ids=self.ids, name=name)

    def replay(self, since="last_session", **limits):
        return _batch(self._connection, "replay", ids=self.ids, since=since, **limits)

    def changes(self, since="last_session", **limits):
        return _batch(self._connection, "changes", ids=self.ids, since=since, **limits)


class Account:
    """Explicit account profile. A pinned project profile cannot use these actions."""

    def __init__(self, profile):
        self.profile = profile

    def workspaces(self):
        return _call("workspaces", profile=self.profile)

    def create_workspace(self, name, *, request_id=None):
        return _call(
            "createWorkspace",
            profile=self.profile,
            name=name,
            requestId=request_id or str(uuid.uuid4()),
        )

    def workspace_result(self, request_id):
        return _call("workspaceResult", profile=self.profile, requestId=request_id)

    def workspace(self, workspace_id):
        return Workspace(self.profile, workspace_id)


class Workspace:
    def __init__(self, profile, workspace_id):
        self.profile, self.id = profile, workspace_id

    def projects(self):
        return _call("projects", profile=self.profile, workspaceId=self.id)

    def create_project(self, name, *, goal="", request_id=None, local_directory=None):
        fields = {} if local_directory is None else {"localDirectory": local_directory}
        return _call(
            "createProject",
            profile=self.profile,
            workspaceId=self.id,
            name=name,
            goal=goal,
            requestId=request_id or str(uuid.uuid4()),
            **fields,
        )

    def project_result(self, request_id):
        return _call(
            "projectResult",
            profile=self.profile,
            workspaceId=self.id,
            requestId=request_id,
        )

    def activate_project(self, project_id, *, version, request_id=None):
        return _call(
            "activateProject",
            profile=self.profile,
            workspaceId=self.id,
            projectId=project_id,
            version=version,
            requestId=request_id or str(uuid.uuid4()),
        )

    def project(self, project_id):
        return PM(self.profile, {"workspaceId": self.id, "projectId": project_id})


class PM:
    def __init__(self, profile=None, selection=None):
        self._target = {}
        if profile is not None:
            self._target["profile"] = profile
        if selection is not None:
            self._target["selection"] = selection

    @classmethod
    def current(cls, profile=None):
        return cls(profile)

    @staticmethod
    def session(workspace_id, project_id, *, bridge=None):
        """Use only the authorized PM Chat generation's project tools."""
        import os
        from .session import ProjectSession

        return ProjectSession(
            workspace_id,
            project_id,
            bridge if bridge is not None else os.environ.get("AGENT_PM_TOOL_BRIDGE"),
        )

    @staticmethod
    def account(profile):
        return Account(profile)

    def _send(self, action, **fields):
        args = {
            k: v
            for k, v in fields.items()
            if v is not None or k == "assigneeId" and action == "assign"
        }
        return _call(action, **self._target, **args)

    def list_tasks(self):
        return self._send("list")

    def share_checkpoint(self, task_id, name="last_session", *, request_id=None):
        return self._send(
            "shareCheckpoint", id=task_id, name=name, requestId=request_id
        )

    def accept_checkpoint(self, reference, *, name):
        return self._send("acceptCheckpoint", ref=reference, name=name)

    def create_task(
        self,
        title,
        *,
        description="",
        criteria=(),
        priority=None,
        assignee_id=None,
        due_date=None,
        request_id=None,
    ):
        return self._send(
            "createTask",
            title=title,
            description=description,
            criteria=_items(criteria),
            priority=priority,
            assigneeId=assignee_id,
            dueDate=due_date,
            requestId=request_id,
        )

    def result(self, request_id):
        return self._send("result", requestId=request_id)

    def knowledge(self, query=None, *, entry_id=None):
        return self._send("knowledge", query=query, entryId=entry_id)

    def stage(self, content, *, file_name, media_type="text/plain", request_id=None):
        if isinstance(content, str):
            content = content.encode("utf-8")
        return self._send(
            "stage",
            contentBase64=base64.b64encode(content).decode("ascii"),
            fileName=file_name,
            mediaType=media_type,
            requestId=request_id,
        )

    def register(self, upload, *, title, kind="document", request_id=None):
        return self._send(
            "register",
            uploadId=upload["id"],
            uploadVersion=upload["version"],
            title=title,
            kind=kind,
            requestId=request_id,
        )

    def task(self, task_id):
        return Task(task_id, self)

    def tasks(self, ids):
        return Tasks(ids, self)

    def checkpoint(self, ids, name="last_session"):
        return Tasks(ids, self).checkpoint(name)

    def changes(self, since="last_session", *, ids=None, **limits):
        return _batch(self, "changes", since=since, ids=ids, **limits)

    def resume(self, since="last_session", *, ids=None, **limits):
        return _batch(self, "resume", since=since, ids=ids, **limits)
