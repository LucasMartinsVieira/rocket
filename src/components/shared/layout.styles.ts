import { FONT_SIZES, FONT_WEIGHTS, SPACING } from "../../theme";
import { createThemedStyles } from "../../themeContext";

const coverGap = SPACING.lg;

export function getWideCoverGrid(windowWidth: number, minimumWidth = 160) {
  const contentWidth = Math.max(0, windowWidth - 2 * SPACING.lg);
  const columns = Math.max(
    1,
    Math.floor((contentWidth + coverGap) / (minimumWidth + coverGap)),
  );
  const cardWidth = (contentWidth - (columns - 1) * coverGap) / columns;
  return { columns, cardWidth };
}

export const useLayoutStyles = createThemedStyles((palette) => ({
  screen: { flex: 1, backgroundColor: palette.background },
  chipRail: {
    gap: SPACING.sm,
    alignItems: "center",
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.xs,
  },
  fill: { flex: 1 },
  wideGrid: { justifyContent: "flex-start", columnGap: coverGap },
  collectionBody: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    paddingBottom: 88,
    flexGrow: 1,
  },
  emptyState: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.xxl,
    paddingVertical: SPACING.section,
  },
  emptyTitle: {
    color: palette.ink,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.bold,
    marginTop: SPACING.roomy,
    textAlign: "center",
  },
  emptyBody: {
    color: palette.muted,
    fontSize: FONT_SIZES.label,
    lineHeight: 19,
    textAlign: "center",
    marginTop: SPACING.compact,
  },
  modalHeader: {
    minHeight: 58,
    paddingHorizontal: SPACING.roomy,
    backgroundColor: palette.background,
    borderBottomWidth: 1,
    borderBottomColor: palette.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: {
    color: palette.ink,
    fontSize: FONT_SIZES.body,
    fontWeight: FONT_WEIGHTS.bold,
  },
}));
