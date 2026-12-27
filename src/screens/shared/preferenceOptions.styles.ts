import { BORDER_RADIUS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const usePreferenceOptions = createThemedStyles((palette) => ({
  options: { gap: SPACING.sm },
  option: {
    minHeight: 68,
    padding: SPACING.md,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: BORDER_RADIUS.md,
  },
  selectedOption: {
    borderColor: palette.violetText,
    backgroundColor: palette.violetWash,
  },
  pressed: { opacity: 0.75 },
  mark: {
    width: 22,
    height: 22,
    borderRadius: BORDER_RADIUS.pill,
    borderWidth: 1,
    borderColor: palette.faint,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedMark: {
    borderColor: palette.violet,
    backgroundColor: palette.violet,
  },
}));
