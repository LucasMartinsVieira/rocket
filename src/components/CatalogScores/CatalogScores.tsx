import { Text, View } from "react-native";
import type { CatalogScore } from "../../catalog";
import { usePalette } from "../../themeContext";
import { Icon, type IconName } from "../Icon";
import { useStyles } from "./styles";

const scorePresentation = {
  imdb: {
    label: "IMDb score",
    caption: "Community score",
    icon: "star",
    suffix: " / 10",
  },
  tomatoes: {
    label: "Rotten Tomatoes",
    caption: "Critics’ score",
    icon: "clapperboard",
    suffix: "%",
  },
  popcorn: {
    label: "Rotten Tomatoes",
    caption: "Audience score",
    icon: "popcorn",
    suffix: "%",
  },
  letterboxd: {
    label: "Letterboxd",
    caption: "Community score",
    icon: "film",
    suffix: " / 5",
  },
  myanimelist: {
    label: "MyAnimeList score",
    caption: "Community score",
    icon: "star",
    suffix: " / 10",
  },
  openlibrary: {
    label: "Open Library",
    caption: "Community score",
    icon: "star",
    suffix: " / 5",
  },
  "igdb-users": {
    label: "IGDB users",
    caption: "User score",
    icon: "star",
    suffix: " / 100",
  },
  "igdb-critics": {
    label: "IGDB external critics",
    caption: "Critic score",
    icon: "trophy",
    suffix: " / 100",
  },
} satisfies Record<
  CatalogScore["source"],
  { label: string; caption: string; icon: IconName; suffix: string }
>;

export function CatalogScores({
  scores,
}: {
  scores?: readonly CatalogScore[];
}) {
  const palette = usePalette();
  const styles = useStyles();
  if (!scores?.length) return null;
  return (
    <View style={styles.scorePanel}>
      {scores.map(({ source, value, count }) => {
        const { caption, icon, label, suffix } = scorePresentation[source];
        const formattedValue =
          source === "myanimelist" || source === "openlibrary"
            ? value.toFixed(2)
            : String(value);
        return (
          <View key={source} style={styles.scoreItem}>
            <View style={styles.scoreLabelRow}>
              <View style={styles.scoreIcon}>
                <Icon
                  name={icon}
                  size={15}
                  color={palette.secondary}
                  accessible={false}
                />
              </View>
              <Text style={[styles.meta, styles.scoreLabel]}>{label}</Text>
            </View>
            <Text
              style={styles.scoreValue}
            >{`${formattedValue}${suffix}`}</Text>
            <Text style={styles.meta}>{caption}</Text>
            {count === undefined ? null : (
              <Text style={styles.meta}>
                {count.toLocaleString()} {count === 1 ? "rating" : "ratings"}
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
}
