import { Text } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { SettingsCard, SettingsRow, SettingsSection, SettingsSelect } from "@/components/settings";
import { Button } from "@/components/ui/button";
import { useInstalledPlugins } from "../registry";
import { sidebarViews, WORKBENCH_VIEW_ID } from "./catalog";
import { useSidebarViewSelection } from "./selection";

export function SidebarViewPicker() {
  const { t } = useTranslation();
  const views = sidebarViews(useInstalledPlugins());
  const { state, reload, setSelection, pending, error } = useSidebarViewSelection(views);
  let content;
  if (state.status === "loading") {
    content = (
      <SettingsRow label={t("settings.appearance.sidebar.view.label")}>
        <Text style={styles.message}>{t("common.loading")}</Text>
      </SettingsRow>
    );
  } else if (state.status === "error") {
    content = (
      <SettingsRow
        label={t("settings.appearance.sidebar.view.label")}
        hint={t("sidebar.view.readFailed")}
      >
        <Button onPress={reload}>{t("common.actions.retry")}</Button>
      </SettingsRow>
    );
  } else {
    if (state.workbenchAvailable && views.length === 1 && !state.missing) return null;
    const defaultLabel = state.workbenchAvailable
      ? t("sidebar.view.workbench")
      : t("settings.appearance.sidebar.view.default");
    let hint: string | undefined;
    if (state.missing)
      hint = t("settings.appearance.sidebar.view.unavailable", { view: defaultLabel });
    if (error) hint = error.message;
    const options = [
      { value: state.workbenchAvailable ? WORKBENCH_VIEW_ID : "default", label: defaultLabel },
    ];
    for (const view of views) {
      if (state.workbenchAvailable && view.id === WORKBENCH_VIEW_ID) continue;
      options.push({ value: view.id, label: view.title });
    }
    content = (
      <SettingsSelect
        label={t("settings.appearance.sidebar.view.label")}
        value={state.selection}
        options={options}
        onValueChange={setSelection}
        disabled={pending || options.length === 1}
        hint={hint}
      />
    );
  }
  return (
    <SettingsSection title={t("settings.appearance.sidebar.view.title")}>
      <SettingsCard>{content}</SettingsCard>
    </SettingsSection>
  );
}
const styles = StyleSheet.create((theme) => ({ message: { color: theme.colors.foregroundMuted } }));
