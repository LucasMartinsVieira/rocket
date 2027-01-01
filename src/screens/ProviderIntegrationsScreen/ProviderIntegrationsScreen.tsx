import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Action } from "../../components/ActivityControls";
import { Icon } from "../../components/Icon";
import {
  getProviderCredential,
  isProviderVaultAvailable,
  purgeProviderCredentials,
} from "../../providerCredentials";
import { usePalette } from "../../themeContext";
import { useProviderRows } from "../shared/providerRows.styles";
import { CredentialEditor } from "./CredentialEditor";
import { useStyles } from "./styles";

const providers = [
  {
    id: "mdblist",
    name: "MDBList",
    media: "Movies & TV shows",
    icon: "clapperboard",
    description: "Movies and TV shows",
    field: "Personal API key",
    link: "Get an MDBList API key",
    url: "https://mdblist.com/preferences/#api",
  },
  {
    id: "igdb",
    name: "IGDB",
    media: "Games",
    icon: "gamepad",
    description: "Games via Twitch",
    field: "Twitch Client Secret",
    link: "Open Twitch Developer Console",
    url: "https://dev.twitch.tv/console/apps",
  },
] as const;

const publicProviders = [
  {
    name: "Tenrai",
    media: "Anime & manga",
    icon: "sparkles",
    description: "Anime and manga from MyAnimeList",
  },
  {
    name: "Open Library",
    media: "Books",
    icon: "book",
    description: "Books by title, author or ISBN",
  },
] as const;

export type Provider = (typeof providers)[number];
type Vault =
  | { status: "loading" | "unavailable" | "failed" }
  | { status: "ready"; saved: Provider["id"][] };

export function ProviderIntegrationsScreen({
  setup = false,
}: {
  setup?: boolean;
}) {
  const palette = usePalette();
  const rows = useProviderRows();
  const styles = useStyles();
  const [vault, setVault] = useState<Vault>({ status: "loading" });
  const [editor, setEditor] = useState<Provider | null>(null);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);

  useEffect(() => {
    if (vault.status !== "loading") return;
    let active = true;
    async function load() {
      try {
        if (Platform.OS === "web" || !(await isProviderVaultAvailable())) {
          if (active) setVault({ status: "unavailable" });
          return;
        }
        const saved = await Promise.all(
          providers.map(async ({ id }) =>
            (await getProviderCredential(id)) ? id : null,
          ),
        );
        if (active) {
          setVault({
            status: "ready",
            saved: saved.filter((id) => id !== null),
          });
        }
      } catch {
        if (active) setVault({ status: "failed" });
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [vault.status]);

  const reload = () => setVault({ status: "loading" });

  const removeAll = async () => {
    if (pending.current) return;
    pending.current = true;
    setRemoving(true);
    setError("");
    try {
      await purgeProviderCredentials();
      setVault({ status: "ready", saved: [] });
    } catch {
      // Individual deletes can succeed even when another provider fails.
      setError(
        "Couldn’t remove all credentials. Check secure storage and try again.",
      );
      reload();
    } finally {
      pending.current = false;
      setRemoving(false);
    }
  };
  const confirmRemoval = () =>
    Alert.alert(
      "Remove all credentials?",
      "This removes all saved provider credentials from this device. Your library stays intact.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove all",
          style: "destructive",
          onPress: () => void removeAll(),
        },
      ],
    );

  const publicRows = publicProviders.map((provider) => (
    <View key={provider.name} style={rows.row}>
      <View style={!setup && rows.mediaIcon}>
        <Icon
          name={provider.icon}
          size={21}
          color={setup ? palette.muted : palette.violetText}
        />
      </View>
      <View
        style={[
          rows.label,
          rows.seam,
          styles.flexible,
          setup && styles.compact,
        ]}
      >
        <View style={[rows.copy, styles.identity]}>
          <Text style={rows.name}>
            {setup ? provider.media : provider.name}
          </Text>
          <Text style={rows.description}>
            {setup ? provider.name : provider.description}
          </Text>
        </View>
        {setup && (
          <View style={styles.status}>
            <Icon name="check" size={16} color={palette.backupSuccess} />
            <Text style={rows.description}>Ready</Text>
          </View>
        )}
      </View>
    </View>
  ));
  const content = (
    <>
      <View>
        <Text style={rows.heading} accessibilityRole="header">
          {setup ? "Catalog integrations" : "Personal credentials"}
        </Text>
        <Text style={rows.prose}>
          {setup
            ? "Find covers and details online. You can also add titles manually."
            : "Use your own credentials for catalog lookup and Discovery."}
        </Text>
        <View style={styles.providers}>
          {setup && publicRows}
          {vault.status === "loading" ? (
            <Text style={rows.description} accessibilityLiveRegion="polite">
              Checking saved credentials…
            </Text>
          ) : vault.status === "ready" ? (
            providers.map((provider) => {
              const saved = vault.saved.includes(provider.id);
              const label = saved ? "Saved" : "Set up";
              return (
                <Pressable
                  key={provider.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${provider.name}, ${provider.description}, ${label}`}
                  accessibilityHint={
                    saved
                      ? "Edit or remove saved credentials"
                      : "Add credentials"
                  }
                  accessibilityState={{ disabled: removing }}
                  disabled={removing}
                  onPress={() => {
                    setError("");
                    setEditor(provider);
                  }}
                  style={({ pressed }) => [
                    rows.row,
                    pressed && rows.pressed,
                    removing && styles.dim,
                  ]}
                >
                  <View style={!setup && rows.mediaIcon}>
                    <Icon
                      name={provider.icon}
                      size={21}
                      color={setup ? palette.muted : palette.violetText}
                    />
                  </View>
                  <View
                    style={[
                      rows.label,
                      rows.seam,
                      styles.flexible,
                      setup && styles.compact,
                    ]}
                  >
                    <View style={[rows.copy, styles.identity]}>
                      <Text style={rows.name}>
                        {setup ? provider.media : provider.name}
                      </Text>
                      <Text style={rows.description}>
                        {setup
                          ? provider.id === "igdb"
                            ? "IGDB via Twitch"
                            : provider.name
                          : provider.description}
                      </Text>
                    </View>
                    <View
                      style={[styles.status, !setup && !saved && styles.setup]}
                    >
                      <Text
                        accessibilityLiveRegion="polite"
                        style={[rows.linkText, saved && styles.saved]}
                      >
                        {label}
                      </Text>
                      <Icon
                        name={saved || setup ? "chevronRight" : "plus"}
                        size={16}
                        color={saved ? palette.muted : palette.violetText}
                      />
                    </View>
                  </View>
                </Pressable>
              );
            })
          ) : (
            <View style={styles.notice}>
              <Text accessibilityRole="alert" style={rows.errorText}>
                {vault.status === "failed"
                  ? "Couldn’t read saved credentials. Check your device’s secure storage."
                  : "Secure storage is unavailable. Set up MDBList and IGDB on an Android or iOS device with secure storage."}
              </Text>
              {Platform.OS !== "web" ? (
                <Action label="Try again" onPress={reload} />
              ) : null}
            </View>
          )}
        </View>
      </View>
      {!setup && (
        <View>
          <Text style={rows.heading} accessibilityRole="header">
            No key needed
          </Text>
          {publicRows}
        </View>
      )}
      {!setup && vault.status === "ready" ? (
        <View style={styles.storage}>
          <View style={styles.privacy}>
            <Icon name="lock" size={18} color={palette.muted} />
            <Text style={[rows.description, styles.fill]}>
              Credentials stay in secure storage on this device, outside Rocket
              backups. Saving doesn’t verify them.
            </Text>
          </View>
          {error ? (
            <Text accessibilityRole="alert" style={rows.errorText}>
              {error}
            </Text>
          ) : null}
          {vault.saved.length || error ? (
            <Pressable
              onPress={confirmRemoval}
              disabled={removing}
              accessibilityRole="button"
              accessibilityState={{ busy: removing, disabled: removing }}
              style={({ pressed }) => [
                styles.remove,
                (pressed || removing) && styles.dim,
              ]}
            >
              <Icon name="trash" size={18} color={palette.error} />
              <Text style={styles.removeLabel}>
                {removing ? "Removing credentials…" : "Remove all credentials"}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </>
  );
  return (
    <>
      {setup ? (
        content
      ) : (
        <ScrollView contentContainerStyle={rows.body}>{content}</ScrollView>
      )}
      {editor && vault.status === "ready" ? (
        <CredentialEditor
          setup={setup}
          provider={editor}
          saved={vault.saved.includes(editor.id)}
          onClose={() => setEditor(null)}
          onChanged={(saved) => {
            const others = vault.saved.filter((id) => id !== editor.id);
            setVault({
              status: "ready",
              saved: saved ? [...others, editor.id] : others,
            });
            setEditor(null);
          }}
        />
      ) : null}
    </>
  );
}
