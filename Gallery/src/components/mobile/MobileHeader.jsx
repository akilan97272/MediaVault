import { useTheme } from "../../context/ThemeContext";

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" width="22" height="22" aria-hidden="true">
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.7" />
      <path d="M16 16l5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" width="20" height="20" aria-hidden="true">
      <path d="M12 15V4M7 9l5-5 5 5M4 15v4a1 1 0 001 1h14a1 1 0 001-1v-4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" width="20" height="20" aria-hidden="true">
      <path d="M3 7a2 2 0 012-2h5l2 2h7a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  );
}

export default function MobileHeader({
  title,
  mediaCount,
  onBack,
  onSearch,
  onUpload,
  onOpenFolders,
  layout,
  onLayoutChange,
  sortMode,
  onSortChange,
  showLibraryToolbar,
}) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <>
      <style>{`
        @media (max-width: 360px) {
          .mobile-media-count { display: none !important; }
          .mobile-sort-select { display: none !important; }
        }
      `}</style>
      <header className="mobile-header" style={styles.header}>
      <div style={styles.topRow}>
        <div style={styles.context}>
          {onBack && (
            <button type="button" onClick={onBack} aria-label="Go back" style={styles.iconButton}>
              ‹
            </button>
          )}
          <div style={styles.titleBlock}>
            <span style={styles.brand}>MediaVault</span>
            <span style={styles.title}>{title}</span>
          </div>
        </div>

        <div style={styles.actions}>
          <button type="button" onClick={onSearch} aria-label="Search" style={styles.iconButton}>
            <SearchIcon />
          </button>
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} theme`}
            style={styles.iconButton}
          >
            {resolvedTheme === "dark" ? "☀" : "◐"}
          </button>
        </div>
      </div>

      {showLibraryToolbar && (
        <div style={styles.toolbar}>
          <button type="button" onClick={onUpload} aria-label="Upload media" style={styles.uploadButton}>
            <UploadIcon />
            <span>Upload</span>
          </button>
          <button type="button" onClick={onOpenFolders} aria-label="Browse folders" style={styles.iconButton}>
            <FolderIcon />
          </button>
          <div style={styles.layoutSwitcher} aria-label="Gallery layout">
            <button
              type="button"
              aria-pressed={layout === "grid"}
              onClick={() => onLayoutChange?.("grid")}
              style={{ ...styles.layoutButton, ...(layout === "grid" ? styles.layoutButtonActive : {}) }}
            >
              Grid
            </button>
            <button
              type="button"
              aria-pressed={layout === "masonry"}
              onClick={() => onLayoutChange?.("masonry")}
              style={{ ...styles.layoutButton, ...(layout === "masonry" ? styles.layoutButtonActive : {}) }}
            >
              Masonry
            </button>
          </div>
          {onSortChange && (
            <select
              className="mobile-sort-select"
              aria-label="Sort media"
              value={sortMode}
              onChange={(event) => onSortChange(event.target.value)}
              style={styles.sortSelect}
            >
              <option value="name">Name</option>
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
            </select>
          )}
          {typeof mediaCount === "number" && (
            <span className="mobile-media-count" style={styles.count}>{mediaCount} media</span>
          )}
        </div>
      )}
      </header>
    </>
  );
}

const styles = {
  header: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 500,
    padding: "calc(8px + env(safe-area-inset-top)) 12px 8px",
    background: "color-mix(in srgb, var(--color-surface) 96%, transparent)",
    borderBottom: "1px solid var(--color-border)",
  },
  topRow: {
    minHeight: 44,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  context: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    minWidth: 0,
  },
  titleBlock: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  brand: {
    color: "var(--color-text)",
    fontFamily: "var(--font-editorial)",
    fontStyle: "italic",
    fontSize: "1.05rem",
    lineHeight: 1.1,
  },
  title: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: "var(--color-text-secondary)",
    fontSize: "0.72rem",
  },
  actions: {
    display: "flex",
    alignItems: "center",
    gap: 6,
  },
  iconButton: {
    width: 44,
    height: 44,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text)",
    cursor: "pointer",
    fontSize: "1.35rem",
  },
  toolbar: {
    minHeight: 48,
    display: "flex",
    alignItems: "center",
    gap: 8,
    paddingTop: 8,
  },
  uploadButton: {
    minHeight: 44,
    display: "inline-flex",
    alignItems: "center",
    gap: 7,
    padding: "0 12px",
    background: "var(--color-accent)",
    border: "none",
    borderRadius: "var(--radius-md)",
    color: "var(--color-accent-contrast)",
    cursor: "pointer",
    fontWeight: 650,
  },
  layoutSwitcher: {
    display: "inline-flex",
    padding: 3,
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
  },
  layoutButton: {
    minHeight: 44,
    padding: "0 9px",
    background: "transparent",
    border: "none",
    borderRadius: "var(--radius-sm)",
    color: "var(--color-text-secondary)",
    cursor: "pointer",
    fontSize: "0.76rem",
  },
  layoutButtonActive: {
    background: "var(--color-surface)",
    color: "var(--color-text)",
  },
  sortSelect: {
    minHeight: 44,
    maxWidth: 78,
    padding: "0 8px",
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text)",
    fontSize: "0.72rem",
  },
  count: {
    marginLeft: "auto",
    color: "var(--color-text-secondary)",
    fontSize: "0.72rem",
    whiteSpace: "nowrap",
  },
};
