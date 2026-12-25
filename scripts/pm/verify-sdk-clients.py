"""Only called in verify-sdk-workflow's disposable directory. No model turn or user profiles."""

import json
import os
from pathlib import Path
import select
import shutil
import subprocess
import time
import uuid
from contextlib import contextmanager

home = Path.cwd()
kit = home / "kit"
skill = "dovspace-agent-sdk"
assert home == Path(os.environ["HOME"]) and home.parent.name.startswith("portable-pm-")
env = {
    "PATH": os.environ["PATH"],
    "LANG": "C.UTF-8",
    "HOME": str(home),
    "PYTHONPATH": str(kit),
    "CODEX_HOME": str(home / ".codex"),
    "PI_CODING_AGENT_DIR": str(home / ".pi/agent"),
}
for destination in (env["CODEX_HOME"], env["PI_CODING_AGENT_DIR"]):
    shutil.copytree(kit / "skills" / skill, Path(destination) / "skills" / skill)


@contextmanager
def rpc(args):
    with subprocess.Popen(
        args,
        env=env,
        cwd=home,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        bufsize=0,
    ) as child:

        def call(payload):
            child.stdin.write((json.dumps(payload) + "\n").encode())
            if "id" not in payload:
                return
            until = time.monotonic() + 45
            while time.monotonic() < until:
                if not select.select([child.stdout], [], [], 1)[0]:
                    continue
                line = child.stdout.readline()
                if not line:
                    raise RuntimeError("Client closed")
                response = json.loads(line)
                if response.get("id") == payload["id"]:
                    assert "error" not in response, response.get("error", {}).get(
                        "code"
                    )
                    return response
            raise TimeoutError(args[0])

        try:
            yield call
        finally:
            child.terminate()
            try:
                child.wait(timeout=4)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait()


def codex():
    server = kit / "dovspace/agent-mcp.mjs"
    config = (
        '[mcp_servers.dovsdk]\ncommand = "node"\nargs = '
        + json.dumps([str(server), "--profile", "qa", "--allow-writes"])
        + "\nenv = { HOME = "
        + json.dumps(str(home))
        + " }\n"
    )
    (home / ".codex/config.toml").write_text(config, encoding="utf8")
    with rpc(["codex", "app-server", "--listen", "stdio://"]) as call:

        def request(method, params):
            return call({"method": method, "id": str(uuid.uuid4()), "params": params})[
                "result"
            ]

        request(
            "initialize",
            {
                "clientInfo": {"name": "sdkqa", "version": "1.0"},
                "capabilities": {"experimentalApi": True},
            },
        )
        call({"method": "initialized"})
        entries = request("skills/list", {"cwds": [str(home)], "forceReload": True})[
            "data"
        ]
        assert any(
            row["name"] == skill and row["enabled"]
            for scope in entries
            for row in scope["skills"]
        )
        thread = request("thread/start", {"cwd": str(home), "ephemeral": True})[
            "thread"
        ]["id"]

        def invoke(tool, action, params):
            reply = request(
                "mcpServer/tool/call",
                {
                    "threadId": thread,
                    "server": "dovsdk",
                    "tool": "dovspace_" + tool,
                    "arguments": {"action": action, "params": params},
                },
            )
            result = json.loads(reply["content"][0]["text"])
            assert not reply.get("isError"), result.get("code")
            return result

        assert "title" in invoke("help", "createTask", {})["fields"]
        print("Verified Codex SDK skill and MCP discovery", flush=True)
        task = invoke(
            "write",
            "createTask",
            {"title": "跨客户端复核", "requestId": str(uuid.uuid4())},
        )
        return task["id"]


def pi(tid):
    # A registered slash command exercises the real client, without sending a prompt to a model.
    hook = home / "sdk-check.ts"
    script = """from dovspace import PM, compact
import sys
t = PM.current('qa').task(sys.argv[1])
start=t.start(revision=t.read()['revision'])
t.complete(revision=start['revision'])
print(compact({'id':t.id, 'status':t.read()['status']}))"""
    args = json.dumps(["-B", "-c", script, tid])
    hook.write_text(
        """
import {writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
export default function(pi) {
  pi.registerCommand("sdk-check", {description:"Read SDK test task",handler:async()=>{
    const output=execFileSync("python3","""
        + args
        + """);
    writeFileSync("result.json",output,{flag:"wx"});
  }});
}
""",
        encoding="utf8",
    )
    with rpc(
        [
            "pi",
            "--mode",
            "rpc",
            "--no-tools",
            "--no-mcp",
            "--no-extensions",
            "--no-session",
            "--no-context-files",
            "-e",
            str(hook),
        ]
    ) as call:
        response = call({"type": "get_commands", "id": "commands"})
        names = [cmd["name"] for cmd in response["data"]["commands"]]
        assert "skill:" + skill in names and "sdk-check" in names
        response = call({"type": "prompt", "message": "/sdk-check", "id": "local"})
        assert response.get("success")
        path = home / "result.json"
        until = time.monotonic() + 45
        while not path.exists() and time.monotonic() < until:
            time.sleep(0.1)
        result = json.loads(path.read_text())
        assert result == {"id": tid, "status": "done"}
        print(
            "Verified Codex MCP creation -> Pi command via Python start/complete -> done"
        )


if __name__ == "__main__":
    pi(codex())
