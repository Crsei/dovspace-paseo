import { StyleSheet } from "react-native-unistyles";
import { bySizing, TOUCH_TARGET } from "@/components/ui/control-geometry";

export const styles = StyleSheet.create((theme) => ({
  group: { gap: theme.spacing[2] },
  section: { gap: theme.spacing[2], marginBottom: theme.spacing[3] },
  line: { flexDirection: "row", alignItems: "center", gap: theme.spacing[2] },
  grow: { flex: 1, minWidth: 0 },
  list: { flex: 1, minHeight: 0 },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[3],
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[3],
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.lg,
    minHeight: 48,
  },
  highlight: { backgroundColor: theme.colors.surface2 },
  title: {
    fontSize: theme.fontSize.base,
    color: theme.colors.foreground,
    fontWeight: theme.fontWeight.medium,
  },
  label: {
    fontSize: theme.fontSize.sm,
    color: theme.colors.foreground,
    fontWeight: theme.fontWeight.medium,
  },
  muted: {
    fontSize: theme.fontSize.sm,
    color: theme.colors.foregroundMuted,
    lineHeight: theme.lineHeight.meta,
  },
  small: { fontSize: theme.fontSize.sm, color: theme.colors.foregroundMuted },
  danger: { fontSize: theme.fontSize.sm, color: theme.colors.statusDanger },
  accent: {
    fontSize: theme.fontSize.sm,
    color: theme.colors.accent,
    fontWeight: theme.fontWeight.medium,
  },
  state: { fontSize: theme.fontSize.sm, color: theme.colors.foregroundMuted },
  busy: {
    fontSize: theme.fontSize.sm,
    color: theme.colors.statusDotRunning,
    fontWeight: theme.fontWeight.medium,
  },
  footer: {
    flex: 1,
  },
  copy: {
    fontSize: theme.fontSize.sm,
    color: theme.colors.foreground,
    lineHeight: theme.lineHeight.body,
  },
  row: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    flexDirection: "row",
    alignItems: "flex-start",
  },
  check: {
    minHeight: bySizing({ touch: TOUCH_TARGET, pointer: 36 }),
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: theme.spacing[2],
    marginTop: theme.spacing[1],
    borderRadius: theme.borderRadius.md,
  },
  body: {
    gap: theme.spacing[1],
    padding: theme.spacing[2],
    paddingVertical: theme.spacing[3],
    borderRadius: theme.borderRadius.md,
  },
  excerpt: {
    padding: theme.spacing[3],
    gap: theme.spacing[2],
    backgroundColor: theme.colors.surface1,
    borderRadius: theme.borderRadius.lg,
    marginBottom: theme.spacing[3],
  },
  option: {
    paddingVertical: theme.spacing[1],
    flexDirection: "row",
    gap: theme.spacing[2],
    alignItems: "center",
  },
  result: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingVertical: theme.spacing[3],
    gap: theme.spacing[1],
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.spacing[2],
  },
}));
