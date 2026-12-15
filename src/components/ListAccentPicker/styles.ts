import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  choices: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.xs,
    padding: SPACING.xs,
    borderRadius: BORDER_RADIUS.lg,
    backgroundColor: palette.surfaceInset,
  },
  choice: {
    flexBasis: 52,
    flexGrow: 1,
    minHeight: 58,
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.xs,
    borderRadius: BORDER_RADIUS.md,
    backgroundColor: palette.surface,
  },
  choiceSelected: { backgroundColor: palette.surfaceSelected },
  swatch: { width: 18, height: 18, borderRadius: BORDER_RADIUS.pill },
  swatchSelected: { borderWidth: 2, borderColor: palette.ink },
  label: { color: palette.muted, fontSize: FONT_SIZES.caption },
  labelSelected: { color: palette.ink, fontWeight: FONT_WEIGHTS.semibold },
}));
