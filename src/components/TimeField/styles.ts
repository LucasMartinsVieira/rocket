import { FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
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
  pressed: { backgroundColor: palette.surface },
  label: { flex: 1, color: palette.ink, fontSize: FONT_SIZES.body },
  time: {
    color: palette.violetText,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.medium,
  },
}));
