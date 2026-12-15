import { StatusBar } from "expo-status-bar";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useColorScheme } from "react-native";
import { type AppearancePreference, resolveAppearance } from "./appearance";
import { appearanceRepository } from "./repositories/appearanceRepository";
import { darkPalette, lightPalette } from "./theme";
import { PaletteContext } from "./themeContext";

type AppearanceSettings = {
  preference: AppearancePreference;
  failedChoice: AppearancePreference | null;
  select: (choice: AppearancePreference) => void;
};

const AppearanceContext = createContext<AppearanceSettings>({
  preference: "dark",
  failedChoice: null,
  select: () => {},
});

export function useAppearanceSettings() {
  return useContext(AppearanceContext);
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const deviceScheme = useColorScheme();
  const [preference, setPreference] = useState<AppearancePreference | null>(
    null,
  );
  const [failedChoice, setFailedChoice] = useState<AppearancePreference | null>(
    null,
  );
  const savedPreference = useRef<AppearancePreference>("dark");
  const pendingWrite = useRef(Promise.resolve());
  const latestSelection = useRef(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const saved = await appearanceRepository
        .load()
        .catch(() => "dark" as const);
      if (active) {
        savedPreference.current = saved;
        setPreference(saved);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  if (preference === null) return null;

  const select = (choice: AppearancePreference) => {
    const selection = ++latestSelection.current;
    setPreference(choice);
    setFailedChoice(null);
    // Commit in tap order so a slower write cannot replace a newer choice.
    pendingWrite.current = pendingWrite.current.then(async () => {
      try {
        await appearanceRepository.save(choice);
        savedPreference.current = choice;
      } catch {
        if (selection === latestSelection.current) {
          setPreference(savedPreference.current);
          setFailedChoice(choice);
        }
      }
    });
  };

  const light = resolveAppearance(preference, deviceScheme) === "light";
  return (
    <AppearanceContext.Provider value={{ preference, failedChoice, select }}>
      <PaletteContext.Provider value={light ? lightPalette : darkPalette}>
        <StatusBar style={light ? "dark" : "light"} />
        {children}
      </PaletteContext.Provider>
    </AppearanceContext.Provider>
  );
}
