import { useState } from "react";
import BaseLayout from "../components/BaseLayout";
import DesktopAppShell from "../components/desktop/DesktopAppShell";
import MobileAppShell from "../components/mobile/MobileAppShell";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { useTheme } from "../context/ThemeContext";

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      style={styles.switch}
    >
      <span
        style={{
          ...styles.switchTrack,
          background: checked ? "var(--color-accent)" : "var(--color-elevated)",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            ...styles.switchKnob,
            transform: checked ? "translateX(20px)" : "translateX(0)",
          }}
        />
      </span>
    </button>
  );
}

function PasswordSettings() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function reset() {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError("");
    setSuccess("");
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!currentPassword || !newPassword || !confirmPassword) {
      setError("All password fields are required.");
      return;
    }
    if (newPassword.length < 4) {
      setError("New password must be at least 4 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/me/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Couldn't change password.");
      setSuccess("Password updated.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (requestError) {
      setError(requestError.message || "Couldn't change password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section style={styles.section}>
      <div style={styles.sectionHeading}>
        <h2 style={styles.sectionTitle}>Account & Security</h2>
        <p style={styles.sectionDescription}>Change your account password.</p>
      </div>
      <form onSubmit={submit} style={styles.passwordForm}>
        {error && <div className="error-pill">{error}</div>}
        {success && <div className="success-pill">{success}</div>}
        {[
          ["Current password", currentPassword, setCurrentPassword, "current-password"],
          ["New password", newPassword, setNewPassword, "new-password"],
          ["Confirm new password", confirmPassword, setConfirmPassword, "new-password"],
        ].map(([label, value, setter, autoComplete]) => (
          <label key={label} style={styles.field}>
            <span style={styles.label}>{label}</span>
            <input
              className="glass-input"
              type={visible ? "text" : "password"}
              value={value}
              onChange={(event) => setter(event.target.value)}
              autoComplete={autoComplete}
            />
          </label>
        ))}
        <label style={styles.visibilityLabel}>
          <input type="checkbox" checked={visible} onChange={(event) => setVisible(event.target.checked)} />
          Show passwords
        </label>
        <div style={styles.formActions}>
          <button type="button" className="glass-btn-accent" onClick={reset}>Cancel</button>
          <button type="submit" className="glass-btn-primary" disabled={loading}>
            {loading ? "Saving…" : "Save password"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default function Settings() {
  const { user, isAdmin } = useAuth();
  const { preferences, loading, error, updatePreference } = useSettings();
  const { theme, setTheme } = useTheme();

  return (
    <BaseLayout>
      <style>{`
        @media (min-width: 768px) {
          .settings-main { margin-left: 0 !important; }
        }
        @media (max-width: 767px) {
          .settings-main { margin-left: 0 !important; padding-top: 0 !important; padding-bottom: 0 !important; }
        }
      `}</style>

      <DesktopAppShell
        activeView="settings"
        currentPath=""
        folderTree={[]}
        user={user}
        isAdmin={isAdmin}
        title="Settings"
        onNavigateHome={() => { window.location.href = "/gallery"; }}
        onNavigateLibrary={() => { window.location.href = "/gallery?view=library"; }}
        onNavigateAlbums={() => { window.location.href = "/gallery?view=albums"; }}
        onNavigateStarred={() => { window.location.href = "/gallery?view=starred"; }}
        onNavigateShared={() => { window.location.href = "/gallery?open=shared"; }}
        onNavigateSettings={() => { window.location.href = "/settings"; }}
        onNavigate={() => { window.location.href = "/gallery"; }}
      >
        <MobileAppShell
          activeView="settings"
          title="Settings"
          onNavigateHome={() => { window.location.href = "/gallery"; }}
          onNavigateLibrary={() => { window.location.href = "/gallery?view=library"; }}
          onNavigateAlbums={() => { window.location.href = "/gallery?view=albums"; }}
          onNavigateStarred={() => { window.location.href = "/gallery?view=starred"; }}
          onNavigateSettings={() => { window.location.href = "/settings"; }}
          searchQuery=""
          onSearchChange={() => {}}
          searchItems={[]}
          onSearchSelect={() => {}}
          folderTree={[]}
          user={user}
          currentPath=""
          onNavigateFolder={() => {}}
        >
          <main className="settings-main" style={styles.main}>

        <div style={styles.page}>
          <header style={styles.header}>
            <span style={styles.eyebrow}>Preferences</span>
            <h1 style={styles.title}>Settings</h1>
            <p style={styles.subtitle}>Manage your account and personalize your MediaVault experience.</p>
          </header>

          {error && <div className="error-pill">{error}</div>}

          <PasswordSettings />

          <section style={styles.section}>
            <div style={styles.sectionHeading}>
              <h2 style={styles.sectionTitle}>Account</h2>
              <p style={styles.sectionDescription}>Your current MediaVault account.</p>
            </div>
            <div style={styles.accountRow}>
              <div>
                <strong style={styles.accountName}>{user || "User"}</strong>
                <p style={styles.accountRole}>{isAdmin ? "Administrator" : "Private account"}</p>
              </div>
              <a href="/logout" style={styles.logoutLink}>Logout</a>
            </div>
          </section>

          <section style={styles.section}>
            <div style={styles.sectionHeading}>
              <h2 style={styles.sectionTitle}>Appearance</h2>
              <p style={styles.sectionDescription}>Choose a theme or follow your system preference.</p>
            </div>
            <div style={styles.themeChoices}>
              {["light", "dark", "system"].map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={theme === option}
                  onClick={() => setTheme(option)}
                  style={{
                    ...styles.themeChoice,
                    ...(theme === option ? styles.themeChoiceActive : {}),
                  }}
                >
                  <span style={styles.themeSwatch} data-theme-swatch={option} />
                  <span>{option[0].toUpperCase() + option.slice(1)}</span>
                </button>
              ))}
            </div>
          </section>

          <section style={styles.section}>
            <div style={styles.sectionHeading}>
              <h2 style={styles.sectionTitle}>Library Features</h2>
              <p style={styles.sectionDescription}>Control optional library interfaces. Changes save automatically.</p>
            </div>

            {loading && <div className="loading-spinner" />}

            <div style={styles.preferenceList}>
              <div style={styles.preferenceRow}>
                <div>
                  <h3 style={styles.preferenceTitle}>Password Protection</h3>
                  <p style={styles.preferenceDescription}>
                    Controls password-management options in folder interfaces. Existing protected folders still enforce their passwords.
                  </p>
                </div>
                <Switch
                  checked={preferences.enablePasswordProtection}
                  onChange={(value) => updatePreference("enablePasswordProtection", value)}
                  label="Password Protection"
                />
              </div>

              <div style={styles.preferenceRow}>
                <div>
                  <h3 style={styles.preferenceTitle}>Folder Showcase</h3>
                  <p style={styles.preferenceDescription}>
                    Controls the Showcase experience inside individual folders.
                  </p>
                </div>
                <Switch
                  checked={preferences.enableFolderShowcase}
                  onChange={(value) => updatePreference("enableFolderShowcase", value)}
                  label="Folder Showcase"
                />
              </div>
            </div>
          </section>

          <section style={styles.section}>
            <div style={styles.sectionHeading}>
              <h2 style={styles.sectionTitle}>Home Page Features</h2>
              <p style={styles.sectionDescription}>Home Page Showcase is always available.</p>
            </div>
            <div style={styles.infoRow}>
              <div>
                <h3 style={styles.preferenceTitle}>Home Page Showcase</h3>
                <p style={styles.preferenceDescription}>
                  Random Picks and the Home Page Showcase remain enabled regardless of folder preferences.
                </p>
              </div>
              <span style={styles.enabledBadge}>Enabled — always available</span>
            </div>
          </section>
        </div>
          </main>
        </MobileAppShell>
      </DesktopAppShell>
    </BaseLayout>
  );
}

const styles = {
  main: {
    minHeight: "100dvh",
    marginLeft: 264,
    padding: "16px 16px 48px",
  },
  page: {
    maxWidth: 880,
    margin: "0 auto",
    display: "flex",
    flexDirection: "column",
    gap: 20,
  },
  header: {
    padding: "28px 0 8px",
  },
  eyebrow: {
    color: "var(--color-text-secondary)",
    fontSize: "0.72rem",
    fontWeight: 700,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
  },
  title: {
    margin: "4px 0 6px",
    fontFamily: "var(--font-editorial)",
    fontStyle: "italic",
    fontWeight: 400,
    fontSize: "clamp(2.2rem, 6vw, 3.4rem)",
    color: "var(--color-text)",
  },
  subtitle: {
    margin: 0,
    color: "var(--color-text-secondary)",
  },
  section: {
    padding: 20,
    background: "var(--color-surface)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-lg)",
  },
  sectionHeading: {
    marginBottom: 18,
  },
  sectionTitle: {
    margin: 0,
    color: "var(--color-text)",
    fontSize: "1.05rem",
  },
  sectionDescription: {
    margin: "5px 0 0",
    color: "var(--color-text-secondary)",
    fontSize: "0.82rem",
  },
  passwordForm: {
    display: "flex",
    flexDirection: "column",
    gap: 14,
  },
  field: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  label: {
    color: "var(--color-text-secondary)",
    fontSize: "0.78rem",
    fontWeight: 600,
  },
  visibilityLabel: {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    color: "var(--color-text-secondary)",
    fontSize: "0.82rem",
  },
  formActions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: 8,
  },
  preferenceList: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  accountRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingTop: 14,
    borderTop: "1px solid var(--color-border)",
  },
  accountName: {
    color: "var(--color-text)",
  },
  accountRole: {
    margin: "4px 0 0",
    color: "var(--color-text-secondary)",
    fontSize: "0.78rem",
  },
  logoutLink: {
    minHeight: 44,
    display: "inline-flex",
    alignItems: "center",
    padding: "0 14px",
    background: "var(--color-danger-bg)",
    border: "1px solid var(--color-danger)",
    borderRadius: "var(--radius-md)",
    color: "var(--color-danger)",
    textDecoration: "none",
    fontWeight: 650,
  },
  themeChoices: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: 10,
  },
  themeChoice: {
    minHeight: 68,
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "0 14px",
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-lg)",
    color: "var(--color-text)",
    cursor: "pointer",
    textAlign: "left",
  },
  themeChoiceActive: {
    borderColor: "var(--color-accent)",
    background: "var(--accent-bg)",
  },
  themeSwatch: {
    width: 24,
    height: 24,
    background: "var(--color-background)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-pill)",
  },
  preferenceRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 18,
    padding: "14px 0",
    borderTop: "1px solid var(--color-border)",
  },
  preferenceTitle: {
    margin: 0,
    color: "var(--color-text)",
    fontSize: "0.92rem",
  },
  preferenceDescription: {
    margin: "5px 0 0",
    color: "var(--color-text-secondary)",
    fontSize: "0.78rem",
    lineHeight: 1.5,
  },
  switch: {
    width: 44,
    height: 44,
    padding: 0,
    border: "none",
    background: "transparent",
    cursor: "pointer",
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  switchTrack: {
    width: 44,
    height: 24,
    padding: 2,
    borderRadius: "var(--radius-pill)",
    display: "block",
  },
  switchKnob: {
    display: "block",
    width: 20,
    height: 20,
    background: "#fff",
    borderRadius: "var(--radius-pill)",
    boxShadow: "var(--shadow-sm)",
    transition: "transform var(--transition-fast)",
  },
  infoRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 18,
    paddingTop: 14,
    borderTop: "1px solid var(--color-border)",
  },
  enabledBadge: {
    padding: "6px 10px",
    background: "var(--color-success-bg)",
    border: "1px solid var(--color-success)",
    borderRadius: "var(--radius-pill)",
    color: "var(--color-success)",
    fontSize: "0.72rem",
    fontWeight: 700,
    whiteSpace: "nowrap",
  },
};
