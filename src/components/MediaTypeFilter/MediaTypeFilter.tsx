import { ScrollView } from "react-native";
import { MEDIA_TYPES, type MediaType } from "../../model";
import { Chip } from "../MediaUI";
import { useLayoutStyles } from "../shared/layout.styles";

export const mediaTypeLabels: Record<MediaType | "All", string> = {
  All: "All",
  Anime: "Anime",
  Manga: "Manga",
  Movie: "Movies",
  "TV Show": "TV Shows",
  Book: "Books",
  Game: "Games",
};

export function MediaTypeFilter({
  value,
  onChange,
}: {
  value: MediaType | "All";
  onChange: (value: MediaType | "All") => void;
}) {
  const layoutStyles = useLayoutStyles();
  return (
    <ScrollView
      horizontal
      style={layoutStyles.horizontalFilterRail}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={layoutStyles.chipRail}
    >
      {(["All", ...MEDIA_TYPES] as const).map((type) => (
        <Chip
          key={type}
          label={mediaTypeLabels[type]}
          selected={value === type}
          onPress={() => onChange(type)}
        />
      ))}
    </ScrollView>
  );
}
