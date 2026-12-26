import { BORDER_RADIUS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

export const useStyles = createThemedStyles((p) => ({
  section: { marginTop: SPACING.roomy, gap: SPACING.sm },
  event: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    minHeight: 60,
  },
  rail: { width: 16, alignSelf: "stretch", alignItems: "center" },
  line: {
    position: "absolute",
    top: 20,
    bottom: -20,
    width: 1,
    backgroundColor: p.surfaceHighest,
  },
  marker: {
    marginTop: 15,
    width: 10,
    height: 10,
    borderRadius: BORDER_RADIUS.pill,
    borderWidth: 2,
    borderColor: p.violetText,
    backgroundColor: p.background,
  },
  current: { backgroundColor: p.violetText },
  copy: { flex: 1, gap: SPACING.xs, paddingVertical: SPACING.sm },
}));
