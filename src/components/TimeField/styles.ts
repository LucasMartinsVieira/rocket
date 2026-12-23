import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  field: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  spacious: { gap: SPACING.md },
  pressed: { opacity: 0.7 },
  label: { flex: 1, color: palette.ink, fontSize: FONT_SIZES.body },
  value: { flexDirection: "row", alignItems: "center", gap: SPACING.xs },
  highlight: {
    backgroundColor: palette.violetWash,
    borderRadius: BORDER_RADIUS.md,
    paddingVertical: SPACING.sm,
    paddingStart: SPACING.md,
    paddingEnd: SPACING.compact,
  },
  time: {
    color: palette.violetText,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.medium,
  },
}));
