"""PM Chat generation transport. No local profile or credentials are consulted."""

import http.client
import json
import re
import uuid

from . import PM, PMError, compact

_READ = {
    "list",
    "read",
    "brief",
    "knowledge",
    "result",
    "changes",
    "replay",
    "resume",
    "checklist",
    "editResult",
    "reportResult",
}
_WRITE = {
    "seed",
    "deliver",
    "createTask",
    "update",
    "assign",
    "start",
    "complete",
    "note",
    "report",
    "publish",
    "dependency",
    "stage",
    "register",
    "evidence",
    "submit",
    "reserveWorkflow",
    "checkpoint",
    "acceptCheckpoint",
    "shareCheckpoint",
    "setChecklist",
}


class ProjectSession(PM):
    def __init__(self, workspace_id, project_id, bridge):
        endpoint = re.fullmatch(r"http://127\.0\.0\.1:(\d{1,5})", bridge or "")
        if not endpoint or not 1 <= int(endpoint[1]) <= 65535:
            raise PMError("SESSION_BRIDGE_REQUIRED")
        self._port = int(endpoint[1])
        self._target = {
            "workspaceId": str(uuid.UUID(workspace_id)),
            "projectId": project_id,
        }
        self._transport = str(uuid.uuid4())

    def _send(self, action, **fields):
        if action not in _READ | _WRITE:
            raise PMError("SESSION_ACTION_UNAVAILABLE")
        write = action in _WRITE
        params = {
            k: v
            for k, v in fields.items()
            if v is not None or action == "assign" and k == "assigneeId"
        }
        if write:
            params.setdefault("requestId", str(uuid.uuid4()))
        request = {
            "transportId": self._transport,
            "requestId": str(uuid.uuid4()),
            "name": "dovspace_write" if write else "dovspace_read",
            "arguments": {"action": action, "target": self._target, "params": params},
        }
        client = http.client.HTTPConnection("127.0.0.1", self._port, timeout=90)
        try:
            client.request(
                "POST",
                "/tools/mcp-call",
                body=compact(request).encode("utf8"),
                headers={"Content-Type": "application/json"},
            )
            response = client.getresponse()
            if response.status != 200:
                raise PMError(
                    "SESSION_DENIED", params.get("requestId"), response.status
                )
            record = json.load(response)
        except (OSError, http.client.HTTPException, ValueError) as error:
            raise PMError(
                "COMMAND_UNRESOLVED" if write else "SESSION_UNAVAILABLE",
                params.get("requestId"),
            ) from error
        finally:
            client.close()
        if record.get("status") != "succeeded":
            raise PMError(
                record.get("error", {}).get("code", "SESSION_UNAVAILABLE"),
                params.get("requestId"),
            )
        return record["result"]

    def list_tasks(self):
        items = []
        cursor = None
        seen = set()
        while True:
            page = self._send("list", after=cursor)
            items.extend(page["items"])
            cursor = page.get("nextCursor")
            if cursor is None:
                return items
            if cursor in seen:
                raise PMError("INVALID_CURSOR")
            seen.add(cursor)
