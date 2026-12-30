import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { CheckSquare, ChevronDown, ChevronUp, LockKeyhole, Square } from "lucide-react-native";
import { DensityIcon } from "@/components/ui/density-icon";
import { PressHighlight } from "@/components/ui/press-highlight";
import { getSessionTitle } from "@/components/import-session-sheet-view-model";
import { canImport, isBusy, isReadOnly, type SessionRow } from "./model";
import { styles } from "./styles";

function displayTime(value: string, language: string) {
  return new Date(value).toLocaleString(language, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function SessionItem({
  row,
  expanded,
  selected,
  toggle,
  preview,
}: {
  row: SessionRow;
  expanded: boolean;
  selected: boolean;
  toggle: (row: SessionRow) => void;
  preview: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const busy = isReadOnly(row);
  const title = getSessionTitle(row);
  const details = row.details;
  const state = details?.writerLocked && !isBusy(row) ? "occupied" : (details?.state ?? "unknown");
  const onSelect = useCallback(() => toggle(row), [row, toggle]);
  const onPreview = useCallback(
    () => preview(row.providerHandleId),
    [preview, row.providerHandleId],
  );
  const checked = useMemo(() => ({ checked: selected }), [selected]);
  const disclosure = useMemo(() => ({ expanded }), [expanded]);
  const summary = [
    displayTime(row.lastActivityAt, i18n.language),
    details?.turnCount !== undefined
      ? t("importSession.project.turns", { total: details.turnCount })
      : null,
    details?.model,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View testID={`project-import-row-${row.providerHandleId}`}>
      <View style={styles.row}>
        {!canImport(row) ? (
          <View style={styles.check}>
            <DensityIcon icon={LockKeyhole} color="foregroundMuted" size="md" />
          </View>
        ) : (
          <PressHighlight
            accessibilityRole="checkbox"
            accessibilityState={checked}
            accessibilityLabel={title}
            testID={`project-import-select-${row.providerHandleId}`}
            style={styles.check}
            highlightStyle={styles.highlight}
            onPress={onSelect}
          >
            <DensityIcon
              icon={selected ? CheckSquare : Square}
              color={selected ? "accent" : "foregroundMuted"}
              size="md"
            />
          </PressHighlight>
        )}
        <View style={styles.grow}>
          <PressHighlight
            accessibilityRole="button"
            accessibilityState={disclosure}
            onPress={onPreview}
            style={styles.body}
            highlightStyle={styles.highlight}
          >
            <View style={styles.line}>
              <View style={styles.grow}>
                <Text style={styles.title} numberOfLines={expanded ? undefined : 2}>
                  {title}
                </Text>
              </View>
              <Text style={busy ? styles.busy : styles.state}>
                {t(`importSession.project.${state}`)}
              </Text>
              <DensityIcon
                icon={expanded ? ChevronUp : ChevronDown}
                size="sm"
                color="foregroundMuted"
              />
            </View>
            <Text style={styles.muted}>{summary}</Text>
            {row.lastPromptPreview && row.lastPromptPreview !== title && !expanded ? (
              <Text style={styles.small} numberOfLines={1}>
                {row.lastPromptPreview}
              </Text>
            ) : null}
          </PressHighlight>
        </View>
      </View>
      {expanded ? <ReadOnlyPreview row={row} /> : null}
    </View>
  );
}

function ReadOnlyPreview({ row }: { row: SessionRow }) {
  const { t, i18n } = useTranslation();
  const details = row.details;
  const busy = isBusy(row);
  const occurrences = new Map<string, number>();
  const snippets = (details?.excerpts ?? []).map((message) => {
    const key = message.role + ":" + message.text;
    const ordinal = (occurrences.get(key) ?? 0) + 1;
    occurrences.set(key, ordinal);
    return { message, key: key + ":" + ordinal };
  });
  const prompts = [...new Set([row.firstPromptPreview, row.lastPromptPreview].filter(Boolean))];
  return (
    <View style={styles.excerpt} testID="project-import-preview">
      <View style={styles.line}>
        <DensityIcon icon={LockKeyhole} color="foregroundMuted" size="sm" />
        <Text style={styles.label}>{t("importSession.project.preview")}</Text>
      </View>
      <Text selectable style={styles.small}>
        {row.cwd}
      </Text>
      <Text selectable style={styles.small}>
        {row.providerHandleId}
      </Text>
      {details?.createdAt ? (
        <Text style={styles.small}>
          {t("importSession.project.created", {
            time: displayTime(details.createdAt, i18n.language),
          })}
        </Text>
      ) : null}
      {busy ? <Text style={styles.muted}>{t("importSession.project.busyHint")}</Text> : null}
      {!busy && details?.writerLocked ? (
        <Text style={styles.copy}>{t("importSession.project.writerHint")}</Text>
      ) : null}
      {snippets.length
        ? snippets.map(({ message, key }) => (
            <View key={key}>
              <Text style={styles.label}>
                {message.role === "user" ? t("importSession.project.you") : row.providerLabel}
              </Text>
              <Text selectable style={styles.copy}>
                {message.text}
              </Text>
            </View>
          ))
        : null}
      {!snippets.length && prompts.length
        ? prompts.map((text) => (
            <Text selectable style={styles.copy} key={text}>
              {text}
            </Text>
          ))
        : null}
      {!prompts.length && !snippets.length ? (
        <Text style={styles.muted}>{t("importSession.preview.noPrompt")}</Text>
      ) : null}
    </View>
  );
}
