import { View } from "react-native";
import { useLibraryControlStyles } from "../../components/LibraryControls";
import {
  getWideCoverGrid,
  useLayoutStyles,
} from "../../components/shared/layout.styles";
import { useSkeletonStyles, useStyles } from "./styles";

export function LibrarySkeleton({
  wide,
  width,
}: {
  wide: boolean;
  width: number;
}) {
  const styles = useStyles();
  const controls = useLibraryControlStyles();
  const skeletonStyles = useSkeletonStyles();
  const layoutStyles = useLayoutStyles();
  const wideGrid = wide ? getWideCoverGrid(width) : undefined;
  const columns = wideGrid?.columns ?? 2;
  const slots = Array.from({ length: columns }, (_, index) => `slot-${index}`);

  return (
    <>
      <View style={controls.searchBox}>
        <View style={skeletonStyles.searchLine} />
      </View>
      <View style={controls.libraryTools}>
        <View style={layoutStyles.fill}>
          <View style={skeletonStyles.count} />
        </View>
        <View style={skeletonStyles.toggle} />
      </View>
      <View style={skeletonStyles.grid}>
        {["first", "second"].map((row) => (
          <View
            key={row}
            style={[
              skeletonStyles.row,
              wide ? layoutStyles.wideGrid : styles.cardRow,
            ]}
          >
            {slots.map((slot) => (
              <View
                key={slot}
                style={[
                  skeletonStyles.card,
                  wideGrid && { width: wideGrid.cardWidth },
                ]}
              >
                <View style={skeletonStyles.poster} />
                <View style={skeletonStyles.titleLine} />
                <View style={skeletonStyles.metadataLine} />
                <View style={skeletonStyles.statusPill} />
              </View>
            ))}
          </View>
        ))}
      </View>
    </>
  );
}
