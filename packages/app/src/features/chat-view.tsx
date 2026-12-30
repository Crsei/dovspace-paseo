import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Check, ChevronDown, ListFilter } from "lucide-react-native";
import { DensityIcon } from "@/components/ui/density-icon";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";

import { useAppSettings, type ChatDisplay } from "@/hooks/use-settings";

export const CHAT_DISPLAYS: readonly ChatDisplay[] = ["full", "collapseToolCalls", "collapseTurns"];

const check = <DensityIcon icon={Check} size="sm" color="foreground" />;
export const ChatDisplayMenu = memo(function ChatDisplayMenu() {
  const { t } = useTranslation();
  const {
    settings: { chatDisplay },
    updateSettings,
  } = useAppSettings();
  const label = t("settings.general.chatDisplay.label");
  const current = t(`settings.general.chatDisplay.options.${chatDisplay}`);
  const choose = useMemo(() => {
    const action = (value: ChatDisplay) => () => {
      if (value !== chatDisplay) void updateSettings({ chatDisplay: value });
    };
    return {
      full: action("full"),
      collapseToolCalls: action("collapseToolCalls"),
      collapseTurns: action("collapseTurns"),
    };
  }, [chatDisplay, updateSettings]);
  return (
    <View style={styles.rail}>
      <View style={styles.line}>
        <DropdownMenu compactMode="sheet">
          <DropdownMenuTrigger
            accessibilityRole="button"
            accessibilityLabel={label + " · " + current}
            style={styles.trigger}
            testID="chat-display-menu"
          >
            <DensityIcon icon={ListFilter} size="sm" color="foregroundMuted" />
            <Text style={styles.secondary} numberOfLines={1}>
              {current}
            </Text>
            <DensityIcon icon={ChevronDown} size="sm" color="foregroundMuted" />
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" width={264}>
            <DropdownMenuLabel>{label}</DropdownMenuLabel>
            {CHAT_DISPLAYS.map((value) => (
              <DropdownMenuItem
                key={value}
                testID={"chat-display-" + value}
                trailing={value === chatDisplay ? check : undefined}
                onSelect={choose[value]}
              >
                {t(`settings.general.chatDisplay.options.${value}`)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </View>
    </View>
  );
});

const styles = StyleSheet.create((theme) => ({
  rail: {
    alignItems: "center",
    paddingHorizontal: theme.spacing[4],
    paddingVertical: theme.spacing[1],
  },
  line: { width: "100%", maxWidth: theme.contentMaxWidth, alignItems: "flex-start" },
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    paddingHorizontal: theme.spacing[2],
    minHeight: 30,
    borderRadius: theme.borderRadius.lg,
    backgroundColor: theme.colors.surface1,
  },
  secondary: { color: theme.colors.foregroundMuted, fontSize: theme.fontSize.sm, flexShrink: 1 },
}));
