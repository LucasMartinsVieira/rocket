import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { releaseUrl, repositoryUrl } from "../../appUpdates";
import { Icon, type IconName } from "../../components/Icon";
import { usePalette } from "../../themeContext";
import type { AppUpdates } from "../../useAppUpdates";
import { useStyles } from "./styles";

const resources = [
  {
    label: "Rocket guide",
    icon: "book",
    url: "https://lucasmartinsvieira.github.io/rocket/docs.html",
  },
  { label: "Source code on GitHub", icon: "braces", url: repositoryUrl },
] as const;

function updateStatus({ release, feedback }: AppUpdates): {
  icon: IconName;
  title: string;
  detail: string;
} {
  if (release) {
    return {
      icon: "circleArrowUp",
      title: `Rocket ${release.version} is available`,
      detail:
        "Download the APK from GitHub and install it over your current copy to keep your library.",
    };
  }
  if (feedback?.kind === "error") {
    return {
      icon: "triangleAlert",
      title: "Couldn’t check for updates",
      detail: feedback.message,
    };
  }
  const current = feedback?.kind === "current";
  return {
    icon: current ? "circleCheck" : "clock",
    title: current ? "Rocket is up to date." : "App updates",
    detail:
      "Rocket checks GitHub for stable Android releases once a day when you open the app.",
  };
}

const previewLines = 6;

export function ReleaseNotes({ notes }: { notes: string }) {
  const styles = useStyles();
  const palette = usePalette();
  const [expanded, setExpanded] = useState(false);
  const [counts, setCounts] = useState<number[]>([]);
  const lines = notes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && line !== "---");
  // One bullet can wrap across several lines, especially with larger text.
  const limits: number[] = [];
  let remaining = previewLines;
  while (remaining > 0 && limits.length < lines.length) {
    const count = counts[limits.length] ?? 1;
    limits.push(remaining);
    remaining -= count;
  }
  const canExpand = remaining < 0 || limits.length < lines.length;
  const visible = expanded ? lines : lines.slice(0, limits.length);
  return (
    <View style={styles.notes}>
      <Text accessibilityRole="header" style={styles.heading}>
        Release notes
      </Text>
      {lines.length ? (
        visible.map((item, index) => {
          const bullet = item.startsWith("• ");
          const content = bullet ? item.slice(2) : item;
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: Published lines have a fixed order and may repeat.
            <View key={index} style={styles.noteRow}>
              {bullet ? <Text style={styles.bullet}>•</Text> : null}
              <View style={styles.noteBody}>
                {index < limits.length ? (
                  <Text
                    accessible={false}
                    importantForAccessibility="no"
                    pointerEvents="none"
                    style={[styles.note, styles.measure]}
                    numberOfLines={previewLines + 1}
                    onTextLayout={({ nativeEvent }) => {
                      const count = nativeEvent.lines.length;
                      if (count === 0 || count === counts[index]) return;
                      setCounts((previous) => {
                        const next = [...previous];
                        next[index] = count;
                        return next;
                      });
                    }}
                  >
                    {content}
                  </Text>
                ) : null}
                <Text
                  selectable
                  style={styles.note}
                  numberOfLines={expanded ? undefined : limits[index]}
                >
                  {content}
                </Text>
              </View>
            </View>
          );
        })
      ) : (
        <Text style={styles.copy}>No release notes were published.</Text>
      )}
      {canExpand ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={
            expanded
              ? "Show less of the release notes"
              : "Show more of the release notes"
          }
          onPress={() => setExpanded((value) => !value)}
          style={({ pressed }) => [styles.toggle, pressed && styles.dim]}
        >
          <Text style={[styles.actionText, styles.secondaryText]}>
            {expanded ? "Show less" : "Show more"}
          </Text>
          <Icon
            name={expanded ? "chevronUp" : "chevronDown"}
            size={18}
            color={palette.violetText}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

export function AboutScreen({ updates }: { updates: AppUpdates }) {
  const {
    installedVersion,
    build,
    supported,
    checking,
    feedback,
    release,
    lastCheckedAt,
  } = updates;
  const [failedUrl, setFailedUrl] = useState("");
  const styles = useStyles();
  const palette = usePalette();
  const status = updateStatus(updates);
  const url = release ? releaseUrl(release.version) : "";
  const error = feedback?.kind === "error" ? feedback.message : "";
  const checkColor = release ? palette.violetText : palette.headerActionInk;

  const open = async (link: string) => {
    setFailedUrl("");
    try {
      await Linking.openURL(link);
    } catch {
      setFailedUrl(link);
    }
  };

  const linkError = failedUrl ? (
    <Text selectable accessibilityLiveRegion="polite" style={styles.error}>
      Couldn’t open this page. Copy the link into a browser: {failedUrl}
    </Text>
  ) : null;

  return (
    <ScrollView contentContainerStyle={styles.body}>
      <View style={styles.identity}>
        <Image
          source={require("../../../assets/icon.png")}
          style={styles.logo}
          accessible={false}
        />
        <View style={styles.identityText}>
          <Text accessibilityRole="header" style={styles.name}>
            Rocket
          </Text>
          {installedVersion ? (
            <Text selectable style={styles.copy}>
              Version {installedVersion}
              {build ? ` (build ${build})` : ""}
            </Text>
          ) : null}
        </View>
      </View>

      {supported ? (
        <View style={styles.panel}>
          <View style={styles.status}>
            <Icon
              name={status.icon}
              size={23}
              color={error && !release ? palette.error : palette.violetText}
            />
            <Text
              accessibilityLiveRegion="polite"
              accessibilityRole="header"
              style={styles.heading}
            >
              {status.title}
            </Text>
          </View>
          <Text style={styles.copy}>{status.detail}</Text>
          {lastCheckedAt !== null || !checking ? (
            <Text style={styles.lastChecked}>
              Last checked:{" "}
              {lastCheckedAt === null
                ? "Never"
                : new Date(lastCheckedAt).toLocaleString(undefined, {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
            </Text>
          ) : null}
          {release ? (
            <>
              <Pressable
                accessibilityRole="link"
                accessibilityHint="Opens this release on GitHub"
                style={({ pressed }) => [
                  styles.action,
                  styles.primary,
                  pressed && styles.dim,
                ]}
                onPress={() => void open(url)}
              >
                <Text style={styles.actionText}>View release on GitHub</Text>
                <Icon
                  name="externalLink"
                  size={17}
                  color={palette.headerActionInk}
                />
              </Pressable>
              {failedUrl === url ? linkError : null}
              {error ? (
                <Text accessibilityLiveRegion="polite" style={styles.error}>
                  {error}
                </Text>
              ) : null}
            </>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy: checking, disabled: checking }}
            disabled={checking}
            onPress={updates.check}
            style={({ pressed }) => [
              styles.action,
              release ? styles.secondary : styles.primary,
              pressed && styles.dim,
            ]}
          >
            {checking ? (
              <ActivityIndicator size="small" color={checkColor} />
            ) : (
              <Icon name="refresh" size={17} color={checkColor} />
            )}
            <Text style={[styles.actionText, release && styles.secondaryText]}>
              {checking ? "Checking…" : "Check for updates"}
            </Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.copy}>
          Open an installed Rocket Android release to check for updates.
        </Text>
      )}

      {release ? (
        <ReleaseNotes key={release.version} notes={release.notes} />
      ) : null}
      <View style={styles.resources}>
        {resources.map((resource) => (
          <Pressable
            key={resource.url}
            accessibilityRole="link"
            onPress={() => void open(resource.url)}
            style={({ pressed }) => [styles.resource, pressed && styles.dim]}
          >
            <Icon name={resource.icon} size={20} color={palette.violetText} />
            <Text style={styles.resourceLabel}>{resource.label}</Text>
            <Icon name="externalLink" size={16} color={palette.faint} />
          </Pressable>
        ))}
        {resources.some((resource) => resource.url === failedUrl)
          ? linkError
          : null}
      </View>
    </ScrollView>
  );
}
