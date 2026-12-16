import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { CatalogResult } from "../../catalog";
import type { MediaEntry } from "../../model";
import { getRelatedTitles, relatedTitlePath } from "../../relatedTitles";
import { useDiscoveryRequest } from "../../screens/DiscoveryScreen/useDiscoveryRequest";
import { usePalette } from "../../themeContext";
import { Icon } from "../Icon";
import { Cover } from "../MediaUI";
import { useActionStyles } from "../shared/actions.styles";
import { useStyles } from "./styles";

export function RelatedTitles({
  title,
  onOpen,
}: {
  title: Pick<MediaEntry, "type" | "sourceUrl">;
  onOpen: (title: CatalogResult) => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const actionStyles = useActionStyles();
  const path = relatedTitlePath(title);
  const [expandedPath, setExpandedPath] = useState("");
  const expanded = !!path && path === expandedPath;
  const load = useCallback(
    (signal: AbortSignal) => getRelatedTitles(path, signal),
    [path],
  );
  const { result, error, loading, retry } = useDiscoveryRequest(
    expanded ? load : null,
  );

  if (!path) return null;
  return (
    <View style={styles.section}>
      <Pressable
        onPress={() => setExpandedPath(expanded ? "" : path)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Text style={[styles.heading, styles.copy]}>Related titles</Text>
        <Icon
          name={expanded ? "chevronDown" : "chevronRight"}
          size={20}
          color={palette.violetText}
        />
      </Pressable>
      {expanded ? (
        <>
          {loading ? (
            <Text style={styles.meta} accessibilityLiveRegion="polite">
              Loading related titles…
            </Text>
          ) : null}
          {error ? (
            <View style={styles.row}>
              <Text
                style={[styles.meta, styles.copy]}
                accessibilityLiveRegion="polite"
              >
                Could not load related titles.
              </Text>
              <Pressable
                onPress={retry}
                accessibilityRole="button"
                style={actionStyles.quietAction}
              >
                <Text style={actionStyles.quietActionText}>Retry</Text>
              </Pressable>
            </View>
          ) : null}
          {result?.cached ? (
            <Text style={styles.meta}>
              MyAnimeList via Tenrai · Saved{" "}
              {new Date(result.fetchedAt).toLocaleDateString()}
            </Text>
          ) : result?.data.length ? (
            <Text style={styles.meta}>MyAnimeList via Tenrai</Text>
          ) : null}
          {result?.data.length === 0 ? (
            <Text style={styles.meta}>No related titles found.</Text>
          ) : null}
          {result?.data.map(({ relation, titles }) => (
            <View key={relation} style={styles.group}>
              <Text style={styles.meta} accessibilityRole="header">
                {relation}
              </Text>
              {titles.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => onOpen(item)}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.title}, ${item.type}, ${relation}`}
                  style={({ pressed }) => [
                    styles.row,
                    pressed && styles.pressed,
                  ]}
                >
                  <View
                    style={styles.cover}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    <Cover uri={item.coverUri} type={item.type} />
                  </View>
                  <View style={styles.copy}>
                    <Text style={styles.title}>{item.title}</Text>
                    <Text style={styles.meta}>{item.type}</Text>
                  </View>
                  <Icon name="chevronRight" size={18} color={palette.muted} />
                </Pressable>
              ))}
            </View>
          ))}
        </>
      ) : null}
    </View>
  );
}
