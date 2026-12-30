import { useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { AppearanceText as Text } from "@/appearance/text";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Monitor, Smartphone } from "lucide-react-native";
import { Button } from "@/components/ui/button";
import type { ChatDisplay } from "@/hooks/use-settings";
import { AppearancePreview } from "../appearance/appearance-preview";

const selected = { selected: true };
const unselected = { selected: false };
// The sample has no session, store actions or tool handlers. The device toggle
// constrains only this surface, independently of the saved chat preference.
export function ChatDisplayPreview({ mode }: { mode: ChatDisplay }) {
  const { t } = useTranslation();
  const [phone, setPhone] = useState(false);
  const showPhone = useCallback(() => setPhone(true), []);
  const showDesktop = useCallback(() => setPhone(false), []);
  return (
    <View style={styles.preview} testID="chat-display-preview">
      <View style={styles.header}>
        <Text style={styles.secondary}>{t("panels.file.editor.preview")}</Text>
        <Button
          size="sm"
          variant={phone ? "ghost" : "secondary"}
          accessibilityState={phone ? unselected : selected}
          onPress={showDesktop}
          leftIcon={Monitor}
        >
          {t("settings.diagnostics.app.progress.desktop")}
        </Button>
        <Button
          size="sm"
          variant={phone ? "secondary" : "ghost"}
          accessibilityState={phone ? selected : unselected}
          onPress={showPhone}
          leftIcon={Smartphone}
        >
          {t("onboarding.setup.steps.phone.label")}
        </Button>
      </View>
      <View style={[styles.sample, phone && styles.phone]}>
        <Text style={styles.secondary}>
          report.md · {t("settings.general.chatDisplay.options." + mode)}
        </Text>
        {mode === "full" ? (
          <>
            <Text style={styles.detail}>report.md</Text>
            <Text style={styles.detail}>
              $ npm test · <Text style={styles.failed}>{t("paneFind.failed")}</Text>
            </Text>
            <Text style={styles.detail}>$ npm test · ✓</Text>
          </>
        ) : (
          <Text style={styles.detail}>
            {mode === "collapseTurns"
              ? t("toolCallGroup.editedFiles.one", { count: 1 }) + " · "
              : ""}
            {t("toolCallGroup.commands.other", { count: 2 })} ·{" "}
            <Text style={styles.failed}>{t("paneFind.failed")} 1</Text>
          </Text>
        )}
        <AppearancePreview />
        <Text style={styles.detail}>{t("sidebar.statusBucket.needsInput")} · 1 / 3</Text>
      </View>
    </View>
  );
}
const styles = StyleSheet.create((theme) => ({
  secondary: { color: theme.colors.foregroundMuted, fontSize: theme.fontSize.sm, flexShrink: 1 },
  preview: { gap: theme.spacing[2], padding: theme.spacing[3] },
  header: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing[2], alignItems: "center" },
  sample: { gap: theme.spacing[2], width: "100%", alignSelf: "center" },
  phone: { maxWidth: 358 },
  detail: { color: theme.colors.foreground, fontSize: theme.fontSize.sm },
  failed: { color: theme.colors.destructive },
}));
