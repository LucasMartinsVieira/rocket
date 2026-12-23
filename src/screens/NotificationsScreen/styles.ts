import { FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  body: { padding: SPACING.lg, gap: SPACING.md },
  heading: {
    color: palette.ink,
    fontSize: FONT_SIZES.heading,
    fontWeight: FONT_WEIGHTS.medium,
  },
  note: { color: palette.muted, fontSize: FONT_SIZES.small, lineHeight: 21 },
  error: { color: palette.error, fontSize: FONT_SIZES.small },
}));
