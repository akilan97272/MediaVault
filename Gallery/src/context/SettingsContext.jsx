import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";

const SettingsContext = createContext();

const DEFAULT_SETTINGS = {
  enablePasswordProtection: true,
  enableFolderShowcase: true,
};

function normalizeSettings(value) {
  return {
    enablePasswordProtection:
      typeof value?.enablePasswordProtection === "boolean"
        ? value.enablePasswordProtection
        : true,
    enableFolderShowcase:
      typeof value?.enableFolderShowcase === "boolean"
        ? value.enableFolderShowcase
        : true,
  };
}

function cacheKey(user) {
  return `mediavault-settings:${encodeURIComponent(user)}`;
}

function readCached(user) {
  try {
    const value = localStorage.getItem(cacheKey(user));
    return value ? normalizeSettings(JSON.parse(value)) : null;
  } catch {
    return null;
  }
}

function writeCached(user, value) {
  try {
    localStorage.setItem(cacheKey(user), JSON.stringify(value));
  } catch {
    // Backend persistence remains authoritative when storage is unavailable.
  }
}

export function SettingsProvider({ children }) {
  const { user } = useAuth();
  const [preferences, setPreferences] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) {
      setPreferences(DEFAULT_SETTINGS);
      setLoading(false);
      setError("");
      return;
    }

    let active = true;
    const cached = readCached(user);
    if (cached) setPreferences(cached);
    setLoading(true);
    setError("");

    fetch("/api/settings")
      .then(async (response) => {
        if (!response.ok) throw new Error("Couldn't load settings.");
        return response.json();
      })
      .then((value) => {
        if (!active) return;
        const normalized = normalizeSettings(value);
        setPreferences(normalized);
        writeCached(user, normalized);
      })
      .catch(() => {
        if (!active) return;
        setError("Couldn't load settings. Safe defaults are in use.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user]);

  const updatePreference = useCallback(async (key, value) => {
    if (!user || !Object.hasOwn(DEFAULT_SETTINGS, key) || typeof value !== "boolean") {
      return;
    }

    const previous = preferences;
    const next = { ...previous, [key]: value };
    setPreferences(next);
    writeCached(user, next);
    setError("");

    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: value }),
      });
      if (!response.ok) throw new Error("Couldn't save setting.");
      const saved = normalizeSettings(await response.json());
      setPreferences(saved);
      writeCached(user, saved);
    } catch {
      setPreferences(previous);
      writeCached(user, previous);
      setError("Couldn't save the setting. Please try again.");
    }
  }, [preferences, user]);

  const value = useMemo(() => ({
    preferences,
    loading,
    error,
    updatePreference,
  }), [preferences, loading, error, updatePreference]);

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
