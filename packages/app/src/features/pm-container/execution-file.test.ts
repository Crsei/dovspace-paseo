import { expect, it } from "vitest";
import { executionFile } from "./execution-file";

it("opens only observed files within the linked workspace", () => {
  const root = "/sample/week";
  expect(executionFile("/sample/week/report.md", root, ["/sample/week/report.md"])).toBe(
    "report.md",
  );
  expect(executionFile("report.md", root, [])).toBeNull();
  for (const file of [
    "../other",
    "nested/../../secret",
    "/sample/week-old/a",
    "https://example.invalid",
    "~/settings",
    "C:\\other\\a.md",
  ]) {
    expect(executionFile(file, root, [file])).toBeNull();
  }
});
