import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";

it("pins the committed PM contract and refuses to publish or bless local drift", async () => {
  // Run the actual generator with disposable outputs and the repo's YAML dependency.
  const root = path.resolve(import.meta.dirname, "../../..");
  const scratch = await mkdtemp(path.join(root, ".pm-contract-test-"));
  try {
    const pm = path.join(scratch, "alternate-checkout-name");
    const script = "scripts/pm/sync-contract.mjs";
    const manifest = path.join(scratch, "docs/pm-integration-baseline.json");
    const contract = path.join(pm, "docs/contracts/openapi.yaml");
    const metadata = path.join(pm, "package.json");
    await Promise.all(
      [
        "scripts/pm",
        "docs",
        "packages/pm-integration/src/generated",
        "alternate-checkout-name/docs/contracts",
      ].map((dir) => mkdir(path.join(scratch, dir), { recursive: true })),
    );
    await copyFile(path.join(root, script), path.join(scratch, script));
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: pm, encoding: "utf8" }).trim();
    const sync = (...args: string[]) =>
      execFileSync(process.execPath, [script, "--pm-repo", pm, ...args], {
        cwd: scratch,
        stdio: "pipe",
      });
    const yaml = "openapi: 3.1.0\ninfo: {version: 1.0.0}\npaths: {}\n";
    const pkg = { name: "example-pm", version: "1.0.0" };
    await writeFile(contract, yaml);
    await writeFile(metadata, JSON.stringify(pkg));
    git("init", "-q");
    git("add", "package.json", "docs/contracts/openapi.yaml");
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.test",
      "-c",
      "commit.gpgSign=false",
      "commit",
      "-qm",
      "contract",
    );
    await writeFile(path.join(pm, "unrelated.txt"), "local");
    sync();
    const original = await readFile(manifest, "utf8");
    expect(JSON.parse(original)).toMatchObject({
      pmRepo: pkg.name,
      pmCommit: git("rev-parse", "HEAD"),
      pmVersion: pkg.version,
    });
    sync("--check");
    await writeFile(contract, yaml + "# local\n");
    git("add", "docs/contracts/openapi.yaml");
    expect(() => sync()).toThrow(/differs from PM HEAD/);
    expect(() => sync("--check")).toThrow(/differs from PM HEAD/);
    await writeFile(contract, yaml);
    await writeFile(metadata, JSON.stringify({ ...pkg, version: "2.0.0" }));
    expect(() => sync()).toThrow(/differs from PM HEAD/);
    expect(await readFile(manifest, "utf8")).toBe(original);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});
