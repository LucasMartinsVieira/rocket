import { BORDER_RADIUS, FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((palette) => ({
  grid: { width: "100%", maxWidth: 520, alignSelf: "center" },
  monthBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingStart: SPACING.lg,
  },
  month: {
    flex: 1,
    fontSize: FONT_SIZES.heading,
    fontWeight: FONT_WEIGHTS.semibold,
    color: palette.ink,
  },
  week: { flexDirection: "row", alignItems: "center" },
  weekday: {
    flex: 1,
    textAlign: "center",
    color: palette.faint,
    fontSize: FONT_SIZES.label,
    paddingVertical: SPACING.sm,
  },
  outside: { color: palette.faint, opacity: 0.45 },
  day: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  dayMark: {
    minWidth: 34,
    maxWidth: "100%",
    minHeight: 36,
    paddingHorizontal: SPACING.xs,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
    borderColor: "transparent",
  },
  dayNumber: { color: palette.ink, fontSize: FONT_SIZES.body },
  selectedDayNumber: { color: palette.onViolet },
  selectedDot: { backgroundColor: palette.onViolet },
  today: { borderColor: palette.faint },
  selected: { backgroundColor: palette.violet },
  pressed: { backgroundColor: palette.surfaceHighest },
  dot: {
    position: "absolute",
    bottom: SPACING.xxs,
    width: 4,
    height: 4,
    borderRadius: BORDER_RADIUS.pill,
    backgroundColor: palette.ink,
  },
}));
