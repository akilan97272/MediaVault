import { useTheme } from "../../context/ThemeContext";

const THEME_LABELS = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

export default function DesktopTopBar({
  layout,
  onLayoutChange,
  onUpload,
  onBack,
}) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <header className="desktop-topbar" style={styles.topbar}>
      <div style={styles.titleBlock}>
        {onBack && (
          <button type="button" onClick={onBack} aria-label="Go back" style={styles.backButton}>
            ‹
          </button>
        )}
        <h1 style={styles.title}>MediaVault</h1>
      </div>

      <div style={styles.actions}>
        {onUpload && (
          <button type="button" onClick={onUpload} style={styles.primaryButton}>
            Upload
          </button>
        )}

        {onLayoutChange && (
          <div style={styles.segmented} aria-label="Gallery layout">
            <button
              type="button"
              aria-pressed={layout === "grid"}
              onClick={() => onLayoutChange("grid")}
              style={{ ...styles.segment, ...(layout === "grid" ? styles.segmentActive : {}) }}
            >
              Grid
            </button>
            <button
              type="button"
              aria-pressed={layout === "masonry"}
              onClick={() => onLayoutChange("masonry")}
              style={{ ...styles.segment, ...(layout === "masonry" ? styles.segmentActive : {}) }}
            >
              Masonry
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} theme`}
          title={`Theme: ${THEME_LABELS[resolvedTheme]}`}
          style={styles.iconButton}
        >
          {resolvedTheme === "dark" ? "☀" : "◐"}
        </button>
      </div>

      <style>{`
      `}</style>
    </header>
  );
}

const styles = {
  topbar: {
    position: "sticky",
    top: 0,
    zIndex: 220,
    height: 64,
    display: "grid",
    gridTemplateColumns: "1fr auto",
    alignItems: "center",
    gap: 16,
    padding: "0 18px",
    background: "color-mix(in srgb, var(--color-surface) 96%, transparent)",
    borderBottom: "1px solid var(--color-border)",
  },
  titleBlock: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  eyebrow: {
    display: "block",
    color: "var(--color-text-secondary)",
    fontSize: "0.66rem",
    fontWeight: 700,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
  },
  title: {
    margin: "2px 0 0",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: "var(--color-text)",
    fontSize: "1rem",
    fontWeight: 700,
  },
  actions: {
    display: "flex",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 8,
  },
  primaryButton: {
    height: 40,
    padding: "0 14px",
    background: "var(--color-accent)",
    border: "none",
    borderRadius: "var(--radius-md)",
    color: "var(--color-accent-contrast)",
    cursor: "pointer",
    fontWeight: 650,
  },
  segmented: {
    display: "inline-flex",
    padding: 3,
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
  },
  segment: {
    height: 32,
    padding: "0 9px",
    background: "transparent",
    border: "none",
    borderRadius: "var(--radius-sm)",
    color: "var(--color-text-secondary)",
    cursor: "pointer",
    fontSize: "0.76rem",
  },
  segmentActive: {
    background: "var(--color-surface)",
    color: "var(--color-text)",
  },
  select: {
    height: 40,
    padding: "0 10px",
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text)",
  },
  iconButton: {
    width: 40,
    height: 40,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text)",
    cursor: "pointer",
  },
  backButton: {
    width: 36,
    height: 36,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text)",
    cursor: "pointer",
    fontSize: "1.2rem",
  },
};
