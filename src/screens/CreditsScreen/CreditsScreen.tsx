import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { actionStyles } from "../../components/shared/actions.styles";
import { layoutStyles } from "../../components/shared/layout.styles";
import { providerCardStyles } from "../shared/providerCards.styles";

const sources = [
  {
    name: "TMDB",
    text: "This product uses the TMDB API but is not endorsed or certified by TMDB.",
    url: "https://www.themoviedb.org/",
  },
  {
    name: "IGDB",
    text: "Game data and cover images provided by IGDB.com. IGDB access is subject to the Twitch Developer Service Agreement. Commercial or monetized distribution requires arranging an IGDB partnership; a Credits page alone is not approval.",
    url: "https://www.igdb.com/",
  },
  {
    name: "OMDb",
    text: "Previously imported movie and TV metadata provided by OMDb API. Content is licensed under CC BY-NC 4.0; third-party rights may apply.",
    url: "https://www.omdbapi.com/",
  },
  {
    name: "Open Library",
    text: "Book metadata and covers provided by Open Library. Each catalog result links to its source.",
    url: "https://openlibrary.org/",
  },
  {
    name: "Tenrai & MyAnimeList",
    text: "Anime and manga metadata from the MyAnimeList catalog via Tenrai. Rocket is not endorsed by these services.",
    url: "https://tenrai.org/",
  },
];

export function CreditsScreen() {
  return (
    <ScrollView
      style={layoutStyles.fill}
      contentContainerStyle={providerCardStyles.providersBody}
    >
      <Text style={providerCardStyles.vaultTitle}>Data sources & credits</Text>
      {sources.map((source) => (
        <View key={source.name} style={providerCardStyles.providerCard}>
          <Text style={providerCardStyles.providerName}>{source.name}</Text>
          {source.name === "TMDB" ? (
            <Image
              source={require("../../../assets/tmdb-logo.png")}
              style={styles.tmdbLogo}
              resizeMode="contain"
              accessible
              accessibilityLabel="The Movie Database logo"
            />
          ) : null}
          <Text style={providerCardStyles.vaultDescription}>{source.text}</Text>
          <Pressable
            onPress={() =>
              void Linking.openURL(source.url).catch(() => undefined)
            }
            style={actionStyles.quietAction}
            accessibilityRole="link"
            accessibilityLabel={`Visit ${source.name}`}
          >
            <Text style={actionStyles.quietActionText}>{source.url}</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tmdbLogo: { width: 62, height: 45 },
});
