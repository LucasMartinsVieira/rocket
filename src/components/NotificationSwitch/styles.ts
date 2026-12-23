import { FONT_SIZES, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  row: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  copy: { flex: 1, gap: SPACING.xs },
  label: { color: palette.ink, fontSize: FONT_SIZES.body },
  description: {
    color: palette.muted,
    fontSize: FONT_SIZES.small,
    lineHeight: 20,
  },
  pressed: { backgroundColor: palette.surface },
}));
