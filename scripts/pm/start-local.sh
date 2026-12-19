#!/usr/bin/env bash
# Dedicated local stack. Run only one PM API and worker against this data root.
set -euo pipefail
umask 077

ROOT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)
PM_REPO=$(cd "${PM_REPO:-$ROOT_DIR/../project-management-agent-v4}" && pwd -P)
STATE_DIR=${PM_STATE_DIR:-$ROOT_DIR/.dev/pm-integration}
mkdir -p "$STATE_DIR"
STATE_DIR=$(realpath "$STATE_DIR")
API_PORT=${PM_API_PORT:-4195}
AGENT_PORT=${PM_AGENT_PORT:-4325}
GATEWAY_PORT=${PM_GATEWAY_PORT:-3225}
API_URL="http://127.0.0.1:$API_PORT"
AGENT_URL="http://127.0.0.1:$AGENT_PORT"
GATEWAY_URL="http://127.0.0.1:$GATEWAY_PORT"
PUBLIC_ORIGIN=${PM_PUBLIC_ORIGIN:-$GATEWAY_URL}
cd "$PM_REPO"
# npm can put Paseo's Node ahead of the version manager shim on PATH.
if [[ -z ${NODE_BINARY:-} && -n ${VP_PATH_INJECTED_TOOLS:-} ]]; then
  NODE_BINARY=$(vp env exec node -p 'process.execPath')
fi
NODE=$("${NODE_BINARY:-node}" -p 'process.execPath')
export PATH="${NODE%/*}:$PATH"

declare -A entry=(
  [api]=dist/apps/server/pm/src/main.js
  [worker]=dist/apps/server/worker/src/main.js
  [agent]=apps/server/agent/src/index.ts
  [gateway]=apps/server/gateway/src/index.ts
)

# A stale pid file must never authorize stopping a different process.
owned_pid() {
  local role=$1 pid
  [[ -f "$STATE_DIR/$role.pid" ]] || return 1
  pid=$(<"$STATE_DIR/$role.pid")
  [[ $pid =~ ^[1-9][0-9]*$ && $(readlink "/proc/$pid/cwd") == "$PM_REPO" ]] || return 1
  grep -Fzxq -- "${entry[$role]}" "/proc/$pid/cmdline" || return 1
  echo "$pid"
}

launch() {
  local role=$1 port=$2 pid
  shift 2
  if pid=$(owned_pid "$role"); then
    echo "$role already running (pid $pid)"
    return
  fi
  if [[ -n $port ]] && (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
    echo "$role: port $port is already in use outside this stack." >&2
    exit 1
  fi
  [[ -f ${entry[$role]} ]] || { echo "Missing ${entry[$role]}; build PM in $PM_REPO first." >&2; exit 1; }
  setsid "$@" "${entry[$role]}" 9>&- >>"$STATE_DIR/$role.log" 2>&1 </dev/null &
  echo "$!" >"$STATE_DIR/$role.pid"
}

wait_for() {
  local role=$1 url=$2
  for ((i = 0; i < 60; i++)); do
    if curl --noproxy '*' -fs --max-time 2 -o /dev/null "$url" && owned_pid "$role" >/dev/null; then return; fi
    kill -0 "$(<"$STATE_DIR/$role.pid")" 2>/dev/null || break
    sleep 0.5
  done
  echo "$role did not respond at $url. See $STATE_DIR/$role.log" >&2
  exit 1
}

# Keep DB, blob and task-session credentials confined to their respective roles.
common=(env -i PATH="$PATH" HOME="$HOME" LANG="${LANG:-C.UTF-8}" PUBLIC_ORIGIN="$PUBLIC_ORIGIN")
start_api() {
  local files=(--env-file=.env) knowledge=()
  local catalog="$STATE_DIR/deployed-config/knowledge.json"
  if [[ -f "$STATE_DIR/api.env" ]]; then files+=("--env-file=$STATE_DIR/api.env"); fi
  if [[ -f $catalog ]]; then knowledge=(PM_KNOWLEDGE_CATALOG="$catalog"); fi
  launch api "$API_PORT" "${common[@]}" HOST=127.0.0.1 PORT="$API_PORT" PM_BOOTS_LOCAL=1 "${knowledge[@]}" "$NODE" "${files[@]}"
  wait_for api "$API_URL/health/live"
}

start_agent() (
  local config="$STATE_DIR/deployed-config"
  if [[ -z ${PM_PASEO_TASK_CONFIG:-} && -f $config/task-sessions.json ]]; then
    export PM_PASEO_TASK_CONFIG="$config/task-sessions.json" PM_PASEO_SDK_ROOT="$ROOT_DIR"
    if [[ ! -s $config/paseo-host-credential ]]; then
      echo "Missing local credential for $config/task-sessions.json" >&2
      exit 1
    fi
    export PM_PASEO_LOCAL_CREDENTIAL
    PM_PASEO_LOCAL_CREDENTIAL=$(<"$config/paseo-host-credential")
  fi
  export HOST=127.0.0.1 PORT="$AGENT_PORT" PM_API_URL="$API_URL" AGENT_WORKSPACE_API_ONLY=1
  launch agent "$AGENT_PORT" "$NODE" --env-file=.env.agent --conditions=development
  wait_for agent "$AGENT_URL/api/access"
)

status() {
  local failed=0 role
  for role in worker api agent gateway; do
    if ! owned_pid "$role" >/dev/null; then
      echo "$role not running in this stack. See $STATE_DIR/$role.log" >&2
      failed=1
    fi
  done
  "$NODE" --input-type=module - "$API_URL" "$AGENT_URL" "$GATEWAY_URL" <<'NODE' || failed=1
const [api, agent, gateway] = process.argv.slice(2);
async function probe(url, valid) {
  try {
    const response = await fetch(url, {signal: AbortSignal.timeout(5000), redirect: 'error'});
    const data = await response.json();
    const ok = response.ok && valid(data);
    console.log(url, response.status, ok ? 'ok' : 'not ready', data.checks ?? '');
    if (!ok) process.exitCode = 1;
  } catch (error) {
    console.error(url, error.message);
    process.exitCode = 1;
  }
}
const access = data => typeof data.authorized === 'boolean';
await Promise.all([
  probe(`${api}/health/live`, data => data.status === 'alive'),
  probe(`${gateway}/health/ready`, ({ status, checks }) =>
    status === 'ready' && checks.database && checks.storage && checks.worker && checks.core && checks.quarantinedEvents === 0),
  probe(`${agent}/api/access`, access),
  probe(`${gateway}/pm-api/agent/api/access`, access),
]);
NODE
  return "$failed"
}

start() {
  start_api
  launch worker '' "${common[@]}" PM_AUTOMATION_AGENT_URL="$AGENT_URL" "$NODE" --env-file=.env.worker
  start_agent
  launch gateway "$GATEWAY_PORT" "${common[@]}" PUBLIC_HOST=127.0.0.1 PUBLIC_PORT="$GATEWAY_PORT" \
    PM_URL="$API_URL" AGENT_URL="$AGENT_URL" "$NODE"
  wait_for gateway "$GATEWAY_URL/health/live"
  status
  echo "PM integration: $GATEWAY_URL/pm (origin $PUBLIC_ORIGIN)"
}

stop() {
  local role pid
  for role in "$@"; do
    if pid=$(owned_pid "$role"); then
      kill -TERM "$pid"
      for ((i = 0; i < 200; i++)); do
        owned_pid "$role" >/dev/null || break
        sleep 0.1
      done
      if owned_pid "$role" >/dev/null; then echo "$role still stopping (pid $pid)" >&2; exit 1; fi
      rm -f "$STATE_DIR/$role.pid"
      echo "stopped $role (pid $pid)"
    fi
  done
}

exec 9>"$STATE_DIR/stack.lock"
flock -n 9 || { echo 'Another PM stack command is in progress.' >&2; exit 1; }
case "${1:-start}" in
  start) start ;;
  start-api) start_api ;;
  stop) stop gateway agent api worker ;;
  restart) stop gateway agent api worker; start ;;
  restart-agent) stop agent; start_agent ;;
  status) status ;;
  *) echo "Usage: $0 [start|start-api|stop|restart|restart-agent|status]" >&2; exit 2 ;;
esac
