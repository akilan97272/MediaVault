export default function ContextPanel({
  open,
  onClose,
  title,
  currentPath,
  mediaCount,
  selectedCount,
  selectedName,
}) {
  if (!open) return null;

  return (
    <aside className="desktop-context-panel" style={styles.panel} aria-label="Context information">
      <div style={styles.header}>
        <div>
          <span style={styles.eyebrow}>Context</span>
          <h2 style={styles.title}>{title || "Details"}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close details panel" style={styles.closeButton}>
          ×
        </button>
      </div>

      <div style={styles.content}>
        <div style={styles.infoBlock}>
          <span style={styles.label}>Location</span>
          <span style={styles.value}>{currentPath || "Home"}</span>
        </div>
        <div style={styles.infoBlock}>
          <span style={styles.label}>Media</span>
          <span style={styles.value}>{mediaCount} items</span>
        </div>
        {selectedCount > 0 && (
          <div style={styles.selection}>
            <span style={styles.label}>Selection</span>
            <strong style={styles.selectionCount}>{selectedCount} selected</strong>
            {selectedName && <span style={styles.value}>{selectedName}</span>}
          </div>
        )}
      </div>
    </aside>
  );
}

const styles = {
  panel: {
    position: "fixed",
    top: 64,
    right: 0,
    bottom: 0,
    zIndex: 210,
    width: 288,
    background: "var(--color-surface)",
    borderLeft: "1px solid var(--color-border)",
  },
  header: {
    minHeight: 64,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "0 16px",
    borderBottom: "1px solid var(--color-border)",
  },
  eyebrow: {
    color: "var(--color-text-secondary)",
    fontSize: "0.66rem",
    fontWeight: 700,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
  },
  title: {
    margin: "3px 0 0",
    color: "var(--color-text)",
    fontSize: "0.95rem",
  },
  closeButton: {
    width: 36,
    height: 36,
    background: "transparent",
    border: "none",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text-secondary)",
    cursor: "pointer",
    fontSize: "1.2rem",
  },
  content: {
    display: "flex",
    flexDirection: "column",
    gap: 18,
    padding: 16,
  },
  infoBlock: {
    display: "flex",
    flexDirection: "column",
    gap: 5,
  },
  label: {
    color: "var(--color-text-secondary)",
    fontSize: "0.68rem",
    fontWeight: 700,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
  },
  value: {
    color: "var(--color-text)",
    fontSize: "0.82rem",
  },
  selection: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
    padding: 12,
    background: "var(--accent-bg)",
    border: "1px solid var(--accent-border)",
    borderRadius: "var(--radius-lg)",
  },
  selectionCount: {
    color: "var(--accent)",
  },
};
