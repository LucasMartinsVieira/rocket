import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  settingsBody: {
    gap: SPACING.md,
    paddingBottom: SPACING.lg,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  settingsLink: {
    minHeight: 76,
    paddingHorizontal: SPACING.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: palette.surface,
  },
  pressed: { backgroundColor: palette.violetWash },
  settingsLinkIcon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: palette.line,
  },
  settingsLinkCopy: { flex: 1, gap: SPACING.xs },
  settingsLinkTitle: {
    color: palette.ink,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.semibold,
  },
  settingsLinkSubtitle: {
    color: palette.muted,
    fontSize: FONT_SIZES.finePrint,
    lineHeight: 15,
  },
}));
