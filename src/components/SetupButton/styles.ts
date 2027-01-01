import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((p) => ({
  button: {
    minHeight: 48,
    minWidth: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.xl,
  },
  primary: {
    minHeight: 52,
    borderRadius: BORDER_RADIUS.pill,
    backgroundColor: p.setupFill,
    borderWidth: 1,
    borderColor: p.setupBorder,
  },
  label: {
    flexShrink: 1,
    textAlign: "center",
    color: p.setupInk,
    fontWeight: FONT_WEIGHTS.semibold,
    fontSize: FONT_SIZES.body,
  },
  secondary: { color: p.violetText, fontWeight: FONT_WEIGHTS.medium },
  dim: { opacity: 0.5 },
}));
