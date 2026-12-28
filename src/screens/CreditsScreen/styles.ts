import { StyleSheet } from "react-native";
import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  body: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: SPACING.roomy,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: SPACING.xl,
  },
  heading: {
    fontSize: FONT_SIZES.heading,
    lineHeight: 26,
    fontWeight: FONT_WEIGHTS.semibold,
    letterSpacing: -0.35,
    color: palette.ink,
    marginBottom: SPACING.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
  },
  mediaIcon: {
    width: 40,
    height: 40,
    borderRadius: BORDER_RADIUS.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.surface,
  },
  label: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    minHeight: 72,
    gap: SPACING.md,
    paddingVertical: SPACING.md,
  },
  seam: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  copy: { flex: 1, gap: SPACING.xxs },
  name: {
    color: palette.ink,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.medium,
    lineHeight: 22,
  },
  description: {
    color: palette.muted,
    fontSize: FONT_SIZES.label,
    lineHeight: 18,
  },
  notices: {
    paddingLeft: SPACING.roomy,
    paddingRight: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: palette.surface,
  },
  notice: { gap: SPACING.xs },
  prose: {
    color: palette.muted,
    fontSize: FONT_SIZES.small,
    lineHeight: 22,
  },
  link: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    maxWidth: "100%",
    gap: SPACING.sm,
    minHeight: 44,
    paddingVertical: SPACING.sm,
  },
  linkText: {
    flexShrink: 1,
    color: palette.violetText,
    fontSize: FONT_SIZES.small,
    fontWeight: FONT_WEIGHTS.semibold,
  },
  pressed: { backgroundColor: palette.violetWash },
  error: { gap: SPACING.xs, paddingVertical: SPACING.md },
  errorText: {
    color: palette.error,
    fontSize: FONT_SIZES.small,
    lineHeight: 20,
  },
  address: { color: palette.ink, fontSize: FONT_SIZES.small, lineHeight: 20 },
  footer: {
    borderTopColor: palette.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: SPACING.xs,
  },
}));
