import { StyleSheet } from "react-native";
import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  control: { alignItems: "flex-start", gap: SPACING.xs },
  header: { justifyContent: "flex-start", gap: SPACING.md },
  headerTitle: { flex: 1, paddingVertical: SPACING.sm },
  languageRail: { flexGrow: 0 },
  workTitle: { color: palette.muted, fontSize: FONT_SIZES.label },
  content: { paddingHorizontal: SPACING.roomy, paddingBottom: SPACING.roomy },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.md,
    minHeight: 44,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  selected: { backgroundColor: palette.violetWash },
  pressed: { backgroundColor: palette.surface },
  cover: {
    width: 48,
    height: 72,
    borderRadius: BORDER_RADIUS.md,
    overflow: "hidden",
  },
  info: { gap: SPACING.xs },
  rowInfo: { flex: 1 },
  title: {
    color: palette.ink,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.medium,
  },
  metadata: { color: palette.muted, fontSize: FONT_SIZES.label },
  marker: {
    color: palette.violetText,
    fontSize: FONT_SIZES.label,
    fontWeight: FONT_WEIGHTS.semibold,
  },
  footer: {
    paddingHorizontal: SPACING.roomy,
    borderTopWidth: 1,
    borderColor: palette.line,
  },
  message: { marginVertical: SPACING.md },
}));
