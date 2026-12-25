import { homedir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import {
  loginCli,
  logoutCli,
  savedSession,
  serviceOrigin,
} from "../../../project-management-agent-v4/packages/pm-cli/auth.ts";
import {
  readPrivateFile,
  writePrivateFile,
} from "../../../project-management-agent-v4/packages/pm-cli/private-files.ts";
import { SdkError } from "../../packages/pm-integration/src/agent-sdk.ts";

function home(name) {
  if (typeof name !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(name))
    throw new SdkError("PROFILE_REQUIRED");
  return path.join(homedir(), ".pm-cli-sessions", "dovspace-agent", name);
}
async function identify(origin, directory) {
  if (serviceOrigin(origin) !== origin) throw new SdkError("INVALID_ORIGIN");
  const session = await savedSession(origin, { PM_CLI_SESSION_DIR: directory });
  if (!session) throw new SdkError("LOGIN_REQUIRED");
  const response = await fetch(origin + "/api/v1/auth/me", {
    headers: { authorization: "Bearer " + session.token },
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new SdkError("LOGIN_REQUIRED");
  const { actor } = await response.json();
  if (!actor?.id || !actor.email) throw new SdkError("UNKNOWN_ACTOR");
  return { actorId: actor.id, email: actor.email, token: session.token };
}
export async function profile(name) {
  const directory = home(name);
  const data = await readPrivateFile(path.join(directory, "profile.json"));
  if (!data) throw new SdkError("LOGIN_REQUIRED");
  const config = JSON.parse(data);
  const { actorId, email, token } = await identify(config.origin, directory);
  if (actorId !== config.actorId || email !== config.email) throw new SdkError("ACTOR_CHANGED");
  return { ...config, directory, token };
}

// Provisioning is separate from the JSON action channel. Passwords are read by
// PM's CLI on a terminal, never from requests or distributed SDK resources.
export async function configure(action, args) {
  const { values } = parseArgs({
    args,
    options: {
      profile: { type: "string" },
      origin: { type: "string" },
      email: { type: "string" },
      account: { type: "boolean" },
      workspace: { type: "string" },
      project: { type: "string" },
    },
  });
  const directory = home(values.profile);
  const file = path.join(directory, "profile.json");
  const prior = JSON.parse((await readPrivateFile(file)) ?? "null");
  if (action === "logout") {
    if (!prior) throw new SdkError("LOGIN_REQUIRED");
    return logoutCli({ PM_API_URL: serviceOrigin(prior.origin), PM_CLI_SESSION_DIR: directory });
  }
  if (!values.origin || !values.email) throw new SdkError("ORIGIN_AND_EMAIL_REQUIRED");
  const origin = serviceOrigin(values.origin);
  const mode = values.account ? "account" : "project";
  const { workspace: workspaceId, project: projectId } = values;
  if (mode === "account" ? !!(workspaceId || projectId) : !workspaceId || !projectId)
    throw new SdkError("SELECT_ACCOUNT_OR_PROJECT");
  if (
    prior &&
    (prior.mode !== mode ||
      prior.origin !== origin ||
      prior.workspaceId !== workspaceId ||
      prior.projectId !== projectId ||
      prior.email !== values.email)
  )
    throw new SdkError("PROFILE_ALREADY_BOUND");
  await loginCli(values.email, { PM_API_URL: origin, PM_CLI_SESSION_DIR: directory });
  const { actorId, email } = await identify(origin, directory);
  if (prior && actorId !== prior.actorId) throw new SdkError("ACTOR_CHANGED");
  await writePrivateFile(
    file,
    JSON.stringify({ mode, origin, actorId, email, workspaceId, projectId }),
  );
  return { profile: values.profile, mode, actorId, workspaceId, projectId };
}
