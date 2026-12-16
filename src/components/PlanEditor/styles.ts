import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  header: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingHorizontal: SPACING.sm,
    gap: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: palette.line,
  },
  heading: {
    flexShrink: 1,
    color: palette.ink,
    fontSize: FONT_SIZES.heading,
    fontWeight: FONT_WEIGHTS.semibold,
  },
  body: { gap: SPACING.lg, paddingVertical: SPACING.lg },
  fields: {
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    paddingHorizontal: SPACING.lg,
    gap: SPACING.sm,
  },
  error: { color: palette.error, fontSize: FONT_SIZES.small },
  save: {
    minHeight: 48,
    backgroundColor: palette.accentSurface,
    borderRadius: BORDER_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: {
    color: palette.onAccent,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.semibold,
  },
}));
