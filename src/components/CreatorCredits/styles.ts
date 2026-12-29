import { FONT_SIZES, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  credits: { gap: SPACING.xs },
  credit: {
    minHeight: 44,
    minWidth: 44,
    paddingVertical: SPACING.xs,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  copy: { flex: 1 },
  indicator: { width: 16, height: 16 },
  lookup: {
    flexShrink: 1,
    color: palette.violetText,
    fontSize: FONT_SIZES.small,
  },
  name: { color: palette.violetText, fontSize: FONT_SIZES.body },
  role: { color: palette.muted, fontSize: FONT_SIZES.label },
  pressed: { opacity: 0.75 },
}));
