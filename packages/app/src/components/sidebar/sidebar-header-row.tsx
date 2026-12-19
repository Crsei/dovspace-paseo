import { PressHighlight as Pressable } from "@/components/ui/press-highlight";
import { useCallback, useState, type ComponentType, type ReactNode, type Ref } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { HEADER_INNER_HEIGHT, HEADER_INNER_HEIGHT_MOBILE } from "@/constants/layout";
import { DensityIcon } from "@/components/ui/density-icon";
import { StatusIcon } from "@/components/status-icon";
import { getSidebarRowBackdrop } from "./sidebar-row-backdrop";
import type { SidebarStateBucket } from "@/utils/sidebar-agent-state";
import { bySizing, TOUCH_TARGET } from "@/components/ui/control-geometry";
import { isWeb } from "@/constants/platform";
import { Shortcut } from "@/components/ui/shortcut";
import { densityIconBox } from "@/styles/density";
import type { ShortcutKey } from "@/utils/format-shortcut";

type SidebarHeaderRowVariant = "header" | "compact" | "inline" | "nested";

const NAV_ROW_MIN_HEIGHT = bySizing({ touch: TOUCH_TARGET, pointer: 30 });

export type SidebarRowIcon = ComponentType<{ size: number; color: string }>;

interface SidebarHeaderRowProps {
  icon: SidebarRowIcon | null;
  label: string;
  numberOfLines?: number;
  statusBucket?: SidebarStateBucket | null;
  onPress: () => void;
  isActive?: boolean;
  testID?: string;
  nativeID?: string;
  accessibilityLabel?: string;
  /**
   * "header" (default): a sidebar-height row with its own bottom separator —
   * the lone header at the top of a sidebar (settings "Back to workspace").
   * "compact": a row with no separator, for entries that
   * sit in a header group whose wrapper owns the single divider.
   * "inline": a full-width row with no inset, for a row inside a padded container such as the
   * sidebar footer.
   * "nested": an inline child row indented inside its full-width selection highlight.
   */
  variant?: SidebarHeaderRowVariant;
  /** Shown in the right slot while the row is hovered, when `trailing` is not set. */
  shortcutKeys?: ShortcutKey[][] | null;
  /**
   * The right slot. A sibling of the row's button, never inside it (web cannot nest buttons). A
   * press on the slot presses the row; a button inside it presses on its own.
   */
  trailing?: ReactNode;
  rowRef?: Ref<View>;
}

export function SidebarHeaderRow({
  icon,
  label,
  numberOfLines,
  statusBucket,
  onPress,
  isActive = false,
  testID,
  nativeID,
  accessibilityLabel,
  variant = "header",
  shortcutKeys = null,
  trailing,
  rowRef,
}: SidebarHeaderRowProps) {
  const [isHovered, setIsHovered] = useState(false);
  const handlePointerEnter = useCallback(() => setIsHovered(true), []);
  const handlePointerLeave = useCallback(() => setIsHovered(false), []);
  // The button and its trailing slot are siblings, so the row owns the pressed fill for both.
  const [isPressed, setIsPressed] = useState(false);
  const handlePressIn = useCallback(() => setIsPressed(true), []);
  const handlePressOut = useCallback(() => setIsPressed(false), []);
  const isHighlighted = isHovered || isActive;
  const glyph = rowGlyph(icon, variant, isHighlighted);

  let right = trailing ?? null;
  if (right === null && shortcutKeys && isHovered) {
    right = <Shortcut chord={shortcutKeys} />;
  }

  return (
    <View ref={rowRef} collapsable={false} style={getContainerStyle(variant)}>
      <View
        style={[
          styles.row,
          getRowHighlight(isActive, isHighlighted),
          isPressed && styles.rowPressed,
        ]}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
      >
        <Pressable
          onPress={onPress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          testID={testID}
          nativeID={nativeID}
          accessible
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityState={isActive ? SELECTED_STATE : undefined}
          aria-selected={isActive}
          style={variant === "nested" ? [styles.button, styles.nested] : styles.button}
        >
          {statusBucket && statusBucket !== "done" ? (
            <StatusIcon
              statusBucket={statusBucket}
              backdrop={getSidebarRowBackdrop({
                selected: isActive,
                isHovered,
                isHighlighted: isPressed,
              })}
            >
              {glyph}
            </StatusIcon>
          ) : (
            glyph
          )}
          <Text
            numberOfLines={numberOfLines}
            dataSet={NAV_LABEL_DATASET}
            style={[styles.label, isHighlighted && styles.labelHighlighted]}
          >
            {label}
          </Text>
        </Pressable>
        {right === null ? null : (
          <Pressable
            onPress={onPress}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            accessible={false}
            focusable={false}
            style={styles.trailing}
          >
            {right}
          </Pressable>
        )}
      </View>
    </View>
  );
}

function rowGlyph(
  icon: SidebarRowIcon | null,
  variant: SidebarHeaderRowVariant,
  highlighted: boolean,
) {
  if (!icon)
    return <View style={variant === "header" ? styles.iconSpacer : styles.iconSpacerCompact} />;
  return (
    <DensityIcon
      icon={icon}
      size={variant === "header" ? "md" : "sm"}
      color={highlighted ? "foreground" : "foregroundMuted"}
    />
  );
}

const SELECTED_STATE = { selected: true } as const;
const NAV_LABEL_DATASET = { sidebarNavLabel: "" };

function getRowHighlight(isActive: boolean, isHighlighted: boolean) {
  if (isWeb && isActive) return styles.rowSelected;
  return isHighlighted && styles.rowHighlighted;
}

const styles = StyleSheet.create((theme) => ({
  container: {
    height: {
      xs: HEADER_INNER_HEIGHT_MOBILE,
      md: HEADER_INNER_HEIGHT,
    },
    paddingHorizontal: theme.spacing[2],
    justifyContent: "center",
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    userSelect: "none",
  },
  containerCompact: {
    paddingHorizontal: theme.spacing[2],
    justifyContent: "center",
    userSelect: "none",
  },
  containerInline: {
    width: "100%",
    justifyContent: "center",
    userSelect: "none",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    // Same row geometry as the settings sidebar items. Shorter than the header
    // strip so the hover highlight clears the strip's bottom separator.
    minHeight: NAV_ROW_MIN_HEIGHT,
    borderRadius: theme.borderRadius.md,
  },
  rowHighlighted: {
    backgroundColor: theme.colors.surfaceSidebarHover,
  },
  rowSelected: {
    backgroundColor: theme.colors.surfaceSidebarSelected,
  },
  // The workspace rows' pressed fill.
  rowPressed: {
    backgroundColor: theme.colors.surface2,
  },
  button: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
    minHeight: NAV_ROW_MIN_HEIGHT,
    paddingVertical: theme.spacing[1],
    // Match the project rows' inner padding so the icons align on one vertical
    // edge with the list below.
    paddingHorizontal: theme.spacing[2],
  },
  nested: {
    paddingLeft: theme.spacing[12],
  },
  iconSpacer: { width: densityIconBox("md"), height: densityIconBox("md") },
  iconSpacerCompact: { width: densityIconBox("sm"), height: densityIconBox("sm") },
  label: {
    flexShrink: 1,
    fontSize: isWeb ? theme.fontSize.base : theme.fontSize.control,
    fontWeight: theme.fontWeight.medium,
    lineHeight: isWeb ? theme.lineHeight.body : theme.lineHeight.control,
    color: theme.colors.foregroundMuted,
  },
  labelHighlighted: {
    color: theme.colors.foreground,
  },
  trailing: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    paddingRight: theme.spacing[2],
  },
}));

function getContainerStyle(variant: SidebarHeaderRowVariant) {
  switch (variant) {
    case "header":
      return styles.container;
    case "compact":
      return styles.containerCompact;
    case "nested":
    case "inline":
      return styles.containerInline;
  }
}
