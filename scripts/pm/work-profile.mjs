import { homedir } from "node:os";
import path from "node:path";

// Real project work never inherits the dashboard probe's credentials or the PM checkout's .env.
export const cli = new URL(
  "../../../project-management-agent-v4/packages/pm-cli/",
  import.meta.url,
);
const directory = path.join(homedir(), ".pm-cli-sessions", "dovspace-paseo");

export async function workSettings() {
  const { readPrivateFile } = await import(new URL("private-files.ts", cli));
  const { serviceOrigin } = await import(new URL("auth.ts", cli));
  const file = path.join(directory, "work.json");
  const data = await readPrivateFile(file);
  if (!data) throw new Error(`Configure the local PM operator in ${file} first.`);
  const { origin, actorId, email, workspaceId, projectId } = JSON.parse(data);
  if (
    !origin ||
    origin !== serviceOrigin(origin) ||
    !actorId ||
    !email ||
    !workspaceId ||
    !projectId
  ) {
    throw new Error("Incomplete PM work profile.");
  }
  if (process.env.PM_SESSION_TOKEN || process.env.PM_PASSWORD || process.env.PM_EMAIL) {
    throw new Error("Remove ambient PM credentials before using the work profile.");
  }
  return { origin, actorId, email, workspaceId, projectId, directory };
}

export async function workProfile(login = false) {
  const settings = await workSettings();
  const { origin, actorId, email } = settings;
  const { savedSession, loginCli } = await import(new URL("auth.ts", cli));
  if (login) {
    await loginCli(email, { PM_API_URL: origin, PM_CLI_SESSION_DIR: directory });
  }
  const session = await savedSession(origin, { PM_CLI_SESSION_DIR: directory });
  if (!session) throw new Error("No operator session. Run npm run pm:work -- login.");
  const response = await fetch(`${origin}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${session.token}` },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Could not verify the PM account (HTTP ${response.status}).`);
  const { actor } = await response.json();
  if (actor?.id !== actorId || actor.email !== email) {
    throw new Error("The signed-in account does not match the PM work profile. No command sent.");
  }
  return { ...settings, token: session.token };
}
