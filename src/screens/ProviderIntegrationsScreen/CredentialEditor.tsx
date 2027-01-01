import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Keyboard,
  Linking,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { Action, ActivitySheet } from "../../components/ActivityControls";
import { Icon } from "../../components/Icon";
import { SetupButton } from "../../components/SetupButton";
import { useFormStyles } from "../../components/shared/form.styles";
import {
  deleteProviderCredential,
  getProviderCredential,
  saveProviderCredential,
} from "../../providerCredentials";
import { parseIgdbCredentials } from "../../providers/igdb";
import { usePalette } from "../../themeContext";
import { useProviderRows } from "../shared/providerRows.styles";
import type { Provider } from "./ProviderIntegrationsScreen";
import { useStyles } from "./styles";

export function CredentialEditor({
  setup,
  provider,
  saved,
  onClose,
  onChanged,
}: {
  setup?: boolean;
  provider: Provider;
  saved: boolean;
  onClose: () => void;
  onChanged: (saved: boolean) => void;
}) {
  const palette = usePalette();
  const rows = useProviderRows();
  const styles = useStyles();
  const form = useFormStyles();
  const twitch = provider.id === "igdb";
  const steps = twitch
    ? [
        "Sign in to Twitch and enable two-factor authentication.",
        "Register an application. Choose Confidential as the client type.",
        "Copy the Client ID and generate a Client Secret.",
      ]
    : [
        "Sign in to MDBList or create an account.",
        "Go to Preferences → API.",
        "Copy your personal API key.",
      ];
  const [read, setRead] = useState<"loading" | "failed" | "ready">(
    saved ? "loading" : "ready",
  );
  const [clientId, setClientId] = useState("");
  const [secret, setSecret] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState("");
  const [linkFailed, setLinkFailed] = useState(false);
  const [operation, setOperation] = useState<"save" | "remove" | null>(null);
  const writing = useRef(false);
  const opening = useRef(false);
  const secretInput = useRef<ComponentRef<typeof TextInput>>(null);
  const [original, setOriginal] = useState({ clientId: "", secret: "" });
  const busy = operation !== null;

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") setRevealed(false);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (read !== "loading") return;
    let active = true;
    async function load() {
      try {
        const value = await getProviderCredential(provider.id);
        if (!active) return;
        const fields =
          twitch && value
            ? parseIgdbCredentials(value)
            : { clientId: "", clientSecret: value ?? "" };
        setOriginal({ clientId: fields.clientId, secret: fields.clientSecret });
        setClientId(fields.clientId);
        setSecret(fields.clientSecret);
        setRead("ready");
      } catch {
        if (active) setRead("failed");
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [provider.id, read, twitch]);

  const canSave =
    !busy &&
    read === "ready" &&
    !!secret.trim() &&
    (!twitch || !!clientId.trim()) &&
    (clientId.trim() !== original.clientId ||
      secret.trim() !== original.secret);

  const close = () => {
    if (writing.current) return;
    Keyboard.dismiss();
    onClose();
  };
  const openSetup = async () => {
    if (opening.current || writing.current) return;
    opening.current = true;
    setRevealed(false);
    setLinkFailed(false);
    Keyboard.dismiss();
    try {
      await Linking.openURL(provider.url);
    } catch {
      setLinkFailed(true);
    } finally {
      opening.current = false;
    }
  };

  const write = async (action: "save" | "remove") => {
    if (writing.current || (action === "save" && !canSave)) return;
    Keyboard.dismiss();
    setRevealed(false);
    let value = secret.trim();
    if (action === "save" && twitch) {
      value = JSON.stringify({
        clientId: clientId.trim(),
        clientSecret: value,
      });
      try {
        parseIgdbCredentials(value);
      } catch {
        setError(
          "Use only letters and numbers in the Twitch Client ID and Client Secret.",
        );
        return;
      }
    }
    writing.current = true;
    setOperation(action);
    setError("");
    try {
      if (action === "save") await saveProviderCredential(provider.id, value);
      else await deleteProviderCredential(provider.id);
    } catch {
      setError(
        action === "save"
          ? "Couldn’t save credentials. Your changes are still here. Try again."
          : "Couldn’t remove credentials. Try again.",
      );
      writing.current = false;
      setOperation(null);
      return;
    }
    onChanged(action === "save");
  };

  const confirmRemoval = () => {
    setRevealed(false);
    Keyboard.dismiss();
    Alert.alert(
      `Remove ${provider.name} credentials?`,
      `This removes ${twitch ? "the Twitch Client ID and Client Secret" : "your MDBList API key"} from this device. Your library stays intact.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => void write("remove"),
        },
      ],
    );
  };

  return (
    <ActivitySheet
      title={setup ? provider.media : provider.name}
      subtitle={setup ? undefined : provider.description}
      titleIcon={setup ? provider.icon : undefined}
      closeLabel={`Close ${provider.name} settings`}
      onClose={close}
      busy={busy}
    >
      <View style={styles.instructions}>
        <Text style={rows.prose}>
          {twitch
            ? "Rocket uses IGDB for game details. You’ll need a Twitch developer application."
            : "One MDBList API key lets you look up both movies and TV shows."}
        </Text>
        {steps.map((step, index) => (
          <View key={step} style={styles.step}>
            <View style={styles.number}>
              <Text style={rows.linkText}>{index + 1}</Text>
            </View>
            <Text style={[styles.fill, rows.prose]}>{step}</Text>
          </View>
        ))}
        <Pressable
          accessibilityRole="link"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() => void openSetup()}
          style={({ pressed }) => [
            rows.link,
            styles.outlined,
            pressed && rows.pressed,
          ]}
        >
          <Text style={rows.linkText}>{provider.link}</Text>
          <Icon name="externalLink" size={16} color={palette.violetText} />
        </Pressable>
        {linkFailed ? (
          <View style={rows.error}>
            <Text accessibilityRole="alert" style={rows.errorText}>
              Couldn’t open this page. Try again or copy the link into a
              browser.
            </Text>
            <Text selectable style={rows.address}>
              {provider.url}
            </Text>
          </View>
        ) : null}
      </View>
      {read === "loading" ? (
        <Text style={rows.description} accessibilityLiveRegion="polite">
          Opening saved credentials…
        </Text>
      ) : read === "failed" ? (
        <View>
          <Text style={rows.errorText} accessibilityRole="alert">
            Couldn’t open these credentials. Try again or remove them to start
            over.
          </Text>
          <Action
            label="Try again"
            disabled={busy}
            onPress={() => setRead("loading")}
          />
        </View>
      ) : (
        <>
          {twitch ? (
            <View>
              <Text style={form.fieldLabel}>Twitch Client ID</Text>
              <TextInput
                accessibilityLabel="Twitch Client ID"
                value={clientId}
                editable={!busy}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                placeholder="Paste client ID"
                placeholderTextColor={palette.faint}
                style={form.input}
                returnKeyType="next"
                onSubmitEditing={() => secretInput.current?.focus()}
                onChangeText={(value) => {
                  setClientId(value);
                  setError("");
                }}
              />
            </View>
          ) : null}
          <View>
            <Text style={form.fieldLabel}>{provider.field}</Text>
            <View style={styles.inputRow}>
              <TextInput
                ref={secretInput}
                accessibilityLabel={provider.field}
                value={secret}
                editable={!busy}
                secureTextEntry={!revealed}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                importantForAutofill="no"
                placeholder={twitch ? "Paste client secret" : "Paste API key"}
                placeholderTextColor={palette.faint}
                style={[form.input, styles.secretInput]}
                onChangeText={(value) => {
                  if (!value) setRevealed(false);
                  setSecret(value);
                  setError("");
                }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${revealed ? "Hide" : "Show"} ${provider.field}`}
                accessibilityState={{ disabled: busy || !secret }}
                disabled={busy || !secret}
                onPress={() => setRevealed((value) => !value)}
                style={({ pressed }) => [
                  styles.eye,
                  (pressed || busy || !secret) && styles.dim,
                ]}
              >
                <Icon
                  name={revealed ? "eyeOff" : "eye"}
                  size={20}
                  color={palette.muted}
                />
              </Pressable>
            </View>
          </View>
          <View style={styles.privacy}>
            <Icon name="lock" size={15} color={palette.muted} />
            <Text style={[rows.description, styles.fill]}>
              Stored securely on this device.{" "}
              {twitch
                ? "Only Twitch receives your secret. Rocket keeps the access token in memory and sends it with your Client ID to IGDB."
                : "For lookup and Discovery, Rocket sends your key directly to MDBList over HTTPS."}
            </Text>
          </View>
        </>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={rows.errorText}>
          {error}
        </Text>
      ) : null}
      {read === "ready" ? (
        <SetupButton
          label={operation === "save" ? "Saving…" : "Save"}
          disabled={!canSave}
          onPress={() => void write("save")}
        />
      ) : null}
      {setup && !saved && (
        <SetupButton
          secondary
          label="Set up later"
          disabled={busy}
          onPress={close}
        />
      )}
      {saved && read !== "loading" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy, busy: operation === "remove" }}
          disabled={busy}
          onPress={confirmRemoval}
          style={({ pressed }) => [
            styles.remove,
            (pressed || busy) && styles.dim,
          ]}
        >
          <Icon name="trash" size={18} color={palette.error} />
          <Text style={styles.removeLabel}>
            {operation === "remove" ? "Removing…" : "Remove credentials"}
          </Text>
        </Pressable>
      ) : null}
    </ActivitySheet>
  );
}
