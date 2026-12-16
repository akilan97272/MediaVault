export default function MobileSearch({
  open,
  query,
  onQueryChange,
  items,
  onSelect,
  onClose,
}) {
  if (!open) return null;

  const normalized = query.trim().toLowerCase();
  const matches = items
    .filter((item) => !normalized || item.label.toLowerCase().includes(normalized))
    .slice(0, 20);

  return (
    <div role="dialog" aria-modal="true" aria-label="Search" style={styles.overlay}>
      <header style={styles.header}>
        <button type="button" onClick={onClose} aria-label="Close search" style={styles.closeButton}>
          ‹
        </button>
        <input
          autoFocus
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search media and folders"
          aria-label="Search media and folders"
          style={styles.input}
        />
      </header>

      <div style={styles.results}>
        {matches.length === 0 && (
          <div style={styles.empty}>No matches for “{query}”</div>
        )}
        {matches.map((item) => (
          <button
            key={`${item.type}-${item.path}`}
            type="button"
            onClick={() => onSelect(item)}
            style={styles.item}
          >
            <span style={styles.type}>{item.type}</span>
            <span style={styles.label}>{item.label}</span>
            {item.path && <span style={styles.path}>{item.path}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

const styles = {
  overlay: {
    position: "fixed",
    inset: 0,
    zIndex: 900,
    display: "flex",
    flexDirection: "column",
    background: "var(--color-background)",
  },
  header: {
    minHeight: "calc(64px + env(safe-area-inset-top))",
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "calc(8px + env(safe-area-inset-top)) 12px 8px",
    background: "var(--color-surface)",
    borderBottom: "1px solid var(--color-border)",
  },
  closeButton: {
    width: 44,
    height: 44,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text)",
    cursor: "pointer",
    fontSize: "1.35rem",
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: 44,
    padding: "0 12px",
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text)",
  },
  results: {
    flex: 1,
    overflowY: "auto",
    padding: "10px 12px calc(20px + env(safe-area-inset-bottom))",
  },
  empty: {
    padding: "48px 20px",
    color: "var(--color-text-secondary)",
    textAlign: "center",
  },
  item: {
    width: "100%",
    display: "grid",
    gridTemplateColumns: "58px 1fr",
    gap: 8,
    alignItems: "center",
    padding: "12px",
    background: "var(--color-surface)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-lg)",
    color: "var(--color-text)",
    cursor: "pointer",
    textAlign: "left",
    marginBottom: 8,
  },
  type: {
    color: "var(--color-text-secondary)",
    fontSize: "0.68rem",
    fontWeight: 700,
    textTransform: "uppercase",
  },
  label: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  path: {
    gridColumn: "2",
    color: "var(--color-text-secondary)",
    fontSize: "0.72rem",
  },
};
