import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  body: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    padding: SPACING.lg,
    paddingBottom: SPACING.xxl,
    gap: SPACING.lg,
  },
  summary: {
    backgroundColor: palette.surface,
    borderRadius: BORDER_RADIUS.xl,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: palette.line,
  },
  divider: {
    height: 1,
    backgroundColor: palette.line,
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
  },
  reminders: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  copy: { flex: 1, gap: SPACING.compact },
  heading: {
    color: palette.ink,
    fontSize: FONT_SIZES.subtitle,
    fontWeight: FONT_WEIGHTS.semibold,
  },
  description: {
    color: palette.muted,
    fontSize: FONT_SIZES.small,
    lineHeight: 21,
  },
  link: {
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: SPACING.xs,
    alignItems: "center",
    minHeight: 44,
  },
  linkText: {
    color: palette.violetText,
    fontSize: FONT_SIZES.small,
    fontWeight: FONT_WEIGHTS.semibold,
    flexShrink: 1,
  },
  pressed: { opacity: 0.7 },
  device: {
    borderTopWidth: 1,
    borderTopColor: palette.line,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    gap: SPACING.lg,
  },
  deviceLink: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  deviceTitle: {
    color: palette.ink,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.medium,
  },
  note: { color: palette.quiet, fontSize: FONT_SIZES.label, lineHeight: 19 },
  notice: {
    flexDirection: "row",
    gap: SPACING.md,
    backgroundColor: palette.errorSurface,
    padding: SPACING.lg,
    borderRadius: BORDER_RADIUS.md,
  },
  error: { color: palette.error, fontSize: FONT_SIZES.small, lineHeight: 20 },
}));
