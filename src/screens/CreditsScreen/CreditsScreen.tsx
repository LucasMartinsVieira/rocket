import { useRef, useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { Action, ActivitySheet } from "../../components/ActivityControls";
import { Icon } from "../../components/Icon";
import { usePalette } from "../../themeContext";
import { useProviderRows } from "../shared/providerRows.styles";
import { lucideLicense } from "./lucideLicense";
import { useStyles } from "./styles";

const sources = [
  {
    name: "MDBList",
    icon: "clapperboard",
    credit: "Movies, TV shows and weekly charts",
    url: "https://mdblist.com/",
    notice:
      "MDBList provides movie and TV metadata and weekly charts. The original providers’ terms also apply to their data and artwork.",
    terms: "MDBList terms",
    termsUrl: "https://mdblist.com/terms/",
  },
  {
    name: "Tenrai",
    icon: "sparkles",
    credit: "Anime and manga from MyAnimeList",
    url: "https://tenrai.org/",
    notice:
      "Tenrai provides access to the MyAnimeList catalog. Rights to the underlying content and artwork remain with their owners. Neither service endorses Rocket.",
    terms: "Tenrai terms",
    termsUrl: "https://tenrai.org/terms",
  },
  {
    name: "Open Library",
    icon: "book",
    credit: "Book details, editions and covers",
    url: "https://openlibrary.org/",
    notice:
      "Open Library provides book metadata and covers. Each result links to its source. Individual contributions and cover art may carry separate rights.",
    terms: "Open Library licensing",
    termsUrl: "https://openlibrary.org/developers/licensing",
  },
  {
    name: "IGDB",
    icon: "gamepad",
    credit: "Game details and cover art",
    url: "https://www.igdb.com/",
    notice:
      "Game data and cover images come from IGDB.com. Access is subject to the Twitch Developer Service Agreement. Commercial or monetized distribution requires an IGDB partnership. Attribution alone does not grant approval.",
    terms: "Twitch Developer Service Agreement",
    termsUrl: "https://www.twitch.tv/p/legal/developer-agreement/",
  },
  {
    name: "OMDb",
    icon: "history",
    credit: "Earlier movie and TV imports",
    url: "https://www.omdbapi.com/",
    notice:
      "Earlier movie and TV imports used the OMDb API. OMDb licenses its content under CC BY-NC 4.0 for noncommercial use. Third-party rights may also apply.",
    terms: "OMDb terms",
    termsUrl: "https://www.omdbapi.com/legal.htm",
  },
] as const;

const notices = [
  {
    kind: "catalog",
    title: "Catalog terms",
    description: "Data and artwork rights",
    icon: "info",
  },
  {
    kind: "icons",
    title: "Open-source licenses",
    description: "Lucide and Feather icons",
    icon: "grid",
  },
] as const;

export function CreditsScreen() {
  const styles = useProviderRows();
  const licenses = useStyles();
  const palette = usePalette();
  const [notice, setNotice] = useState<(typeof notices)[number] | null>(null);
  const [failedUrl, setFailedUrl] = useState("");
  const opening = useRef(false);

  async function open(url: string) {
    if (opening.current) return;
    opening.current = true;
    setFailedUrl("");
    try {
      await Linking.openURL(url);
    } catch {
      setFailedUrl(url);
    } finally {
      opening.current = false;
    }
  }

  const linkError = (
    <View style={styles.error}>
      <Text style={styles.errorText} accessibilityLiveRegion="polite">
        Couldn’t open this page. Try again or copy the link into a browser.
      </Text>
      <Text selectable style={styles.address}>
        {failedUrl}
      </Text>
    </View>
  );
  const close = () => {
    setNotice(null);
    setFailedUrl("");
  };

  return (
    <>
      <ScrollView contentContainerStyle={styles.body}>
        <View>
          <Text accessibilityRole="header" style={styles.heading}>
            Data sources
          </Text>
          {sources.map((source) => (
            <View key={source.url}>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`Visit ${source.name}, ${source.credit}`}
                onPress={() => void open(source.url)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={styles.mediaIcon}>
                  <Icon
                    name={source.icon}
                    size={21}
                    color={palette.violetText}
                  />
                </View>
                <View style={[styles.label, styles.seam]}>
                  <View style={styles.copy}>
                    <Text style={styles.name}>{source.name}</Text>
                    <Text style={styles.description}>{source.credit}</Text>
                  </View>
                  <Icon name="externalLink" size={17} color={palette.quiet} />
                </View>
              </Pressable>
              {failedUrl === source.url ? linkError : null}
            </View>
          ))}
        </View>
        <View>
          <Text accessibilityRole="header" style={styles.heading}>
            Licenses & terms
          </Text>
          <View style={licenses.notices}>
            {notices.map((item, index) => (
              <Pressable
                key={item.kind}
                accessibilityRole="button"
                accessibilityLabel={`${item.title}, ${item.description}`}
                onPress={() => setNotice(item)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <Icon name={item.icon} size={20} color={palette.muted} />
                <View style={[styles.label, index === 0 && styles.seam]}>
                  <View style={styles.copy}>
                    <Text style={styles.name}>{item.title}</Text>
                    <Text style={styles.description}>{item.description}</Text>
                  </View>
                  <Icon name="chevronRight" size={20} color={palette.quiet} />
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
      {notice ? (
        <ActivitySheet
          title={notice.title}
          subtitle={
            notice.kind === "icons"
              ? "Lucide (ISC) and Feather (MIT)"
              : undefined
          }
          closeLabel={`Close ${notice.title.toLowerCase()}`}
          onClose={close}
          footer={
            <View style={licenses.footer}>
              <Action label="Done" onPress={close} />
            </View>
          }
        >
          {notice.kind === "catalog" ? (
            sources.map((source) => (
              <View key={source.url} style={licenses.notice}>
                <Text accessibilityRole="header" style={styles.name}>
                  {source.name}
                </Text>
                <Text selectable style={styles.prose}>
                  {source.notice}
                </Text>
                <Pressable
                  accessibilityRole="link"
                  onPress={() => void open(source.termsUrl)}
                  style={({ pressed }) => [
                    styles.link,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.linkText}>{source.terms}</Text>
                  <Icon
                    name="externalLink"
                    size={15}
                    color={palette.violetText}
                  />
                </Pressable>
                {failedUrl === source.termsUrl ? linkError : null}
              </View>
            ))
          ) : (
            <Text selectable style={styles.prose}>
              {lucideLicense}
            </Text>
          )}
        </ActivitySheet>
      ) : null}
    </>
  );
}
