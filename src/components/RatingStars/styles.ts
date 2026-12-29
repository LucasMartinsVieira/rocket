import { StyleSheet } from "react-native";
import { SPACING } from "../../theme";

export const styles = StyleSheet.create({
  dim: { opacity: 0.55 },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: SPACING.xxs,
  },
  ratingStarButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  ratingClear: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: SPACING.xs,
    alignItems: "center",
    justifyContent: "center",
  },
});
