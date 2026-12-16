import { useMemo, useState } from "react";

function FolderNode({ node, parentPath, currentPath, onNavigate, depth = 0 }) {
  const [open, setOpen] = useState(depth === 0);
  const path = parentPath ? `${parentPath}/${node.name}` : node.name;
  const active = currentPath === path;

  return (
    <div>
      <div style={{ ...styles.nodeRow, paddingLeft: 12 + depth * 18 }}>
        {node.children?.length > 0 && (
          <button type="button" onClick={() => setOpen((value) => !value)} aria-label={`${open ? "Collapse" : "Expand"} ${node.name}`} style={styles.expandButton}>
            {open ? "⌄" : "›"}
          </button>
        )}
        <button
          type="button"
          onClick={() => onNavigate(path)}
          style={{
            ...styles.folderButton,
            ...(active ? styles.folderButtonActive : {}),
          }}
        >
          <span style={styles.folderIcon}>▰</span>
          <span style={styles.folderName}>{node.name}</span>
        </button>
      </div>
      {open && node.children?.map((child) => (
        <FolderNode
          key={`${path}/${child.name}`}
          node={child}
          parentPath={path}
          currentPath={currentPath}
          onNavigate={onNavigate}
          depth={depth + 1}
        />
      ))}
    </div>
  );
}

export default function MobileFolderBrowser({
  open,
  onClose,
  folderTree,
  user,
  currentPath,
  onNavigate,
  onCreateFolder,
}) {
  const personalRoot = useMemo(
    () => (folderTree || []).find((node) => node.name === user),
    [folderTree, user],
  );

  if (!open) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Folder browser" style={styles.overlay}>
      <button type="button" aria-label="Close folder browser" onClick={onClose} style={styles.backdrop} />
      <section style={styles.sheet}>
        <div style={styles.handle} />
        <header style={styles.header}>
          <div>
            <h2 style={styles.title}>Folders</h2>
            <p style={styles.subtitle}>Your personal library</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" style={styles.closeButton}>×</button>
        </header>

        <div style={styles.content}>
          {!personalRoot?.children?.length && (
            <div style={styles.empty}>No child folders yet.</div>
          )}
          {personalRoot?.children?.map((node) => (
            <FolderNode
              key={node.name}
              node={node}
              parentPath={user}
              currentPath={currentPath}
              onNavigate={(path) => {
                onNavigate(path);
                onClose();
              }}
            />
          ))}
        </div>

        {onCreateFolder && (
          <button type="button" onClick={onCreateFolder} style={styles.createButton}>
            + New folder
          </button>
        )}
      </section>
    </div>
  );
}

const styles = {
  overlay: {
    position: "fixed",
    inset: 0,
    zIndex: 950,
    display: "flex",
    alignItems: "flex-end",
  },
  backdrop: {
    position: "absolute",
    inset: 0,
    background: "rgba(17,18,22,.55)",
    border: "none",
  },
  sheet: {
    position: "relative",
    width: "100%",
    maxHeight: "72dvh",
    display: "flex",
    flexDirection: "column",
    padding: "8px 12px calc(12px + env(safe-area-inset-bottom))",
    background: "var(--color-surface)",
    borderTop: "1px solid var(--color-border)",
    borderRadius: "var(--radius-xl) var(--radius-xl) 0 0",
  },
  handle: {
    width: 38,
    height: 4,
    margin: "2px auto 8px",
    background: "var(--color-border)",
    borderRadius: "var(--radius-pill)",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "8px 2px 12px",
  },
  title: {
    margin: 0,
    color: "var(--color-text)",
    fontSize: "1.05rem",
  },
  subtitle: {
    margin: "3px 0 0",
    color: "var(--color-text-secondary)",
    fontSize: "0.72rem",
  },
  closeButton: {
    width: 44,
    height: 44,
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-pill)",
    color: "var(--color-text)",
    cursor: "pointer",
    fontSize: "1.2rem",
  },
  content: {
    flex: 1,
    overflowY: "auto",
  },
  empty: {
    padding: "28px 12px",
    color: "var(--color-text-secondary)",
    textAlign: "center",
  },
  nodeRow: {
    display: "flex",
    alignItems: "center",
  },
  expandButton: {
    width: 36,
    height: 44,
    background: "transparent",
    border: "none",
    color: "var(--color-text-secondary)",
    cursor: "pointer",
  },
  folderButton: {
    flex: 1,
    minHeight: 44,
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "0 12px",
    background: "transparent",
    border: "none",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text)",
    cursor: "pointer",
    textAlign: "left",
  },
  folderButtonActive: {
    background: "var(--accent-bg)",
    color: "var(--accent)",
  },
  folderIcon: {
    color: "var(--color-accent)",
  },
  folderName: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  createButton: {
    minHeight: 44,
    marginTop: 10,
    background: "var(--color-accent)",
    border: "none",
    borderRadius: "var(--radius-md)",
    color: "var(--color-accent-contrast)",
    cursor: "pointer",
    fontWeight: 650,
  },
};
