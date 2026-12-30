import { download, notify } from "../ui";

export function saveJson(name: string, content: unknown) {
  download(name + ".json", JSON.stringify(content, null, 2), "application/json");
}

export function openJson<T>(accept: (candidate: T) => boolean, apply: (value: T) => void) {
  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = ".json,application/json";
  picker.addEventListener(
    "change",
    async () => {
      const file = picker.files?.[0];
      if (!file) return;
      try {
        if (file.size > 5 * 1024 * 1024) {
          notify("Select a project smaller than 5 MB.");
          return;
        }
        const parsed = JSON.parse(await file.text()) as T;
        if (!parsed || !accept(parsed)) throw Error();
        apply(parsed);
        notify("Project opened");
      } catch {
        notify("Choose a project JSON saved from this editor.");
      }
    },
    { once: true },
  );
  picker.click();
}
export function tableCSV(rows: unknown[][]) {
  return rows
    .map((row) =>
      row
        .map(
          (cell) =>
            '"' +
            String(cell ?? "")
              .replace(/^[=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
}
