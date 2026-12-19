import { SidebarAgentListSkeleton } from "@/components/sidebar-agent-list-skeleton";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { SidebarViewSelection } from "./selection";

export function SidebarViewFrame({
  selection,
  catalogPending,
  fallback,
  children,
}: {
  selection: SidebarViewSelection;
  catalogPending: boolean;
  fallback: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { state, reload, error } = selection;
  if (catalogPending || state.status === "loading") return <SidebarAgentListSkeleton />;
  if (state.status === "error")
    return (
      <>
        <View style={styles.failure}>
          <Text style={styles.text}>{t("sidebar.view.readFailed")}</Text>
          <Button onPress={reload}>{t("common.actions.retry")}</Button>
        </View>
        {fallback}
      </>
    );
  return (
    <>
      {error ? <Text style={styles.saveError}>{error.message}</Text> : null}
      {children ?? fallback}
    </>
  );
}
const styles = StyleSheet.create((theme) => ({
  saveError: { paddingHorizontal: theme.spacing[3], color: theme.colors.foreground },
  failure: { padding: theme.spacing[4], gap: theme.spacing[3] },
  text: { color: theme.colors.foreground },
}));
