import { Platform } from "react-native";
import {
  controlSizingForLayout,
  TOOLBAR_CONTROL_HEIGHT,
  TOOLBAR_DISC_SIZE,
  toolbarGlyphsFor,
  type LayoutValue,
} from "@/components/ui/control-geometry";
import { isWeb } from "@/constants/platform";
import type { Theme } from "@/styles/theme";
import {
  COMPOSER_PADDING_BOTTOM,
  COMPOSER_PADDING_HORIZONTAL,
  COMPOSER_CORNER_RADIUS,
  COMPOSER_PADDING_TOP,
  composerToolbarOverhang,
} from "./toolbar-rails";

export const MIN_INPUT_HEIGHT = isWeb ? 46 : 30;

// Unistyles resolves breakpoints on the Agent surface. Plugin screens consume
// plain React Native styles, so resolve the same values before passing them in.
export function composerStyles<T extends LayoutValue | number>(
  theme: Theme,
  size: (value: LayoutValue) => T,
) {
  return {
    inputWrapper: {
      ...(Platform.OS === "ios" ? { overflow: "hidden" as const } : {}),
      flexShrink: 1,
      flexDirection: "column",
      gap: theme.spacing[3],
      backgroundColor: theme.colors.surface1,
      borderWidth: theme.borderWidth[1],
      borderColor: theme.colors.borderAccent,
      borderRadius: size(COMPOSER_CORNER_RADIUS),
      paddingTop: size(COMPOSER_PADDING_TOP),
      paddingBottom: size(COMPOSER_PADDING_BOTTOM),
      paddingHorizontal: size(COMPOSER_PADDING_HORIZONTAL),
      ...(isWeb
        ? {
            transitionProperty: "border-color",
            transitionDuration: "200ms",
            transitionTimingFunction: "ease-in-out",
          }
        : {}),
    },
    textInput: {
      flexShrink: 1,
      width: "100%",
      color: theme.colors.foreground,
      fontSize: theme.fontSize.content,
      fontWeight: theme.fontWeight.normal,
      // Native needs its natural line box so entering a trailing line doesn't shift the text.
      ...(isWeb
        ? ({
            lineHeight: theme.fontSize.content * 1.4,
            outlineStyle: "none",
            outlineWidth: 0,
            outlineColor: "transparent",
          } as object)
        : {}),
    },
    buttonRow: {
      minHeight: size(TOOLBAR_CONTROL_HEIGHT),
      flexShrink: 0,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    sendButtonDisc: {
      width: size(TOOLBAR_DISC_SIZE),
      height: size(TOOLBAR_DISC_SIZE),
      borderRadius: theme.borderRadius.md,
      backgroundColor: theme.colors.accent,
      alignItems: "center",
      justifyContent: "center",
    },
  } as const;
}

export function screenComposerStyles(theme: Theme, compact: boolean) {
  const sizing = controlSizingForLayout(compact);
  const styles = composerStyles(theme, (value) => (compact ? value.xs : value.md));
  return {
    column: { width: "100%", maxWidth: theme.contentMaxWidth, alignSelf: "center" },
    frame: { ...styles.inputWrapper, ...(compact ? theme.shadow.sm : {}) },
    input: { ...styles.textInput, minHeight: MIN_INPUT_HEIGHT },
    toolbar: {
      ...styles.buttonRow,
      marginLeft: -composerToolbarOverhang("label", sizing),
      marginRight: -composerToolbarOverhang("disc", sizing),
    },
    sendButton: styles.sendButtonDisc,
    placeholderTextColor: theme.colors.foregroundExtraMuted,
    iconSize: toolbarGlyphsFor(sizing).icon.size,
  } as const;
}
