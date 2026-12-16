// pages/GalleryDashboard.jsx
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import BaseLayout from "../components/BaseLayout";
import DesktopAppShell from "../components/desktop/DesktopAppShell";
import MobileAppShell from "../components/mobile/MobileAppShell";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";

const ENABLE_FEATURED_MEMORIES = false;
const ENABLE_RECENTLY_ADDED = false;

/* ── helpers ─────────────────────────────────────────────── */
function buildBreadcrumb(path) {
  if (!path) return "All Media";
  return path.split("/").join(" / ");
}

function mediaPathFromUrl(url) {
  return url.replace(/^\/media\//, "").split("/").map(decodeURIComponent).join("/");
}

function mediaUrl(path) {
  return `/media/${path.split("/").map(encodeURIComponent).join("/")}`;
}

function flattenFolderTree(nodes, parent = "") {
  const result = [];
  for (const node of nodes || []) {
    const path = parent ? `${parent}/${node.name}` : node.name;
    result.push({ label: node.name, path, type: "folder" });
    result.push(...flattenFolderTree(node.children || [], path));
  }
  return result;
}

function initialGalleryView() {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("view");
  if (requested === "albums") return "albums";
  if (requested === "starred") return "starred";
  if (requested === "library") return "folder";
  return "home";
}

/* ────────────────────────────────────────────────────────────
   Context Menu (right-click / long-press)
   Works for both files and folders.
   ──────────────────────────────────────────────────────────── */
function ContextMenu({ x, y, items, onClose }) {
  const ref = useRef(null);

  // Adjust position so the menu stays on-screen
  const [pos, setPos] = useState({ x, y });
  useEffect(() => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setPos({
      x: x + rect.width  > vw ? vw - rect.width  - 8 : x,
      y: y + rect.height > vh ? vh - rect.height - 8 : y,
    });
  }, [x, y]);

  // Close on click-outside or scroll
  useEffect(() => {
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("touchstart", close);
    window.addEventListener("scroll",    onClose, true);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("touchstart", close);
      window.removeEventListener("scroll",    onClose, true);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      style={{
        position: "fixed",
        left: pos.x,
        top:  pos.y,
        zIndex: 600,
        minWidth: 180,
        background: "var(--glass-bg)",
        backdropFilter: "blur(24px) saturate(200%)",
        WebkitBackdropFilter: "blur(24px) saturate(200%)",
        border: "1px solid var(--glass-border)",
        borderRadius: 14,
        boxShadow: "0 1px 0 var(--glass-shine) inset, 0 16px 48px var(--glass-shadow)",
        padding: "5px 0",
        animation: "ctxFadeIn 0.12s ease",
      }}
    >
      {items.map((item, i) =>
        item === "divider" ? (
          <div key={i} style={{ height: 1, background: "var(--glass-border)", margin: "4px 0" }} />
        ) : (
          <button
            key={i}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "9px 14px",
              background: "transparent",
              border: "none",
              borderRadius: 0,
              cursor: "pointer",
              fontFamily: "inherit",
              fontSize: "0.87rem",
              fontWeight: 500,
              color: item.danger ? "var(--error)" : "var(--text-1)",
              textAlign: "left",
              transition: "background 0.12s",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = item.danger ? "rgba(255,107,107,0.08)" : "rgba(128,128,128,0.1)")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            onClick={() => { item.action(); onClose(); }}
          >
            <span style={{ opacity: 0.75, lineHeight: 0 }}>{item.icon}</span>
            {item.label}
          </button>
        )
      )}

      {selected.size > 0 && (
        <button
          style={gs.selAction}
          onClick={() => setAlbumPickerTarget([...selected].map((name) => currentPath ? `${currentPath}/${name}` : name))}
        >
          Add to Album
        </button>
      )}

      {selected.size > 0 && (
        <button
          style={gs.selAction}
          onClick={() => {
            for (const name of selected) {
              toggleStar(currentPath ? `${currentPath}/${name}` : name);
            }
          }}
        >
          Star
        </button>
      )}
    </div>
  );
}

/* ── Move Modal — Drive-style folder browser ───────────────
   items: [{ srcDir, srcName }]  — each item's OWN current folder,
   so this same modal works for single files, whole-folder moves,
   multi-select bulk moves, and cross-folder Random-Photos moves. */
function FolderMoveModal({ items, folderTree, onClose, onMoved }) {
  const [browsePath, setBrowsePath]           = useState("");
  const [loading, setLoading]                 = useState(false);
  const [error, setError]                     = useState("");
  // Local, patchable copy of the tree so a folder created from inside this
  // dialog shows up immediately without waiting on a parent refetch.
  const [localTree, setLocalTree]             = useState(folderTree || []);
  const [showCreateFolder, setShowCreateFolder] = useState(false);

  useEffect(() => { setLocalTree(folderTree || []); }, [folderTree]);

  function getChildren(path) {
    if (!path) return localTree;
    let nodes = localTree;
    for (const part of path.split("/")) {
      const found = nodes.find((n) => n.name === part);
      if (!found) return [];
      nodes = found.children || [];
    }
    return nodes;
  }

  function insertFolderNode(nodes, path, newName) {
    if (!path) return [...nodes, { name: newName, children: [] }];
    const [head, ...rest] = path.split("/");
    return nodes.map((n) =>
      n.name !== head ? n : { ...n, children: insertFolderNode(n.children || [], rest.join("/"), newName) }
    );
  }

  function handleFolderCreated(newName) {
    setLocalTree((t) => insertFolderNode(t, browsePath, newName));
    // Drive-style: hop straight into the folder you just made
    setBrowsePath(browsePath ? `${browsePath}/${newName}` : newName);
  }

  const children     = getChildren(browsePath);
  const crumbs       = browsePath ? browsePath.split("/") : [];
  const alreadyThere = items.every((it) => it.srcDir === browsePath);

  async function moveHere() {
    setLoading(true); setError("");
    try {
      for (const it of items) {
        if (it.srcDir === browsePath) continue; // no-op — already in this folder
        const res = await fetch("/api/move", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ src_path: it.srcDir, filename: it.srcName, dest_path: browsePath }),
        });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          setError(d.error || d.detail || `Failed to move "${it.srcName}"`);
          setLoading(false);
          return;
        }
      }
      onMoved(); onClose();
    } catch { setError("Network error"); }
    finally { setLoading(false); }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="glass-modal" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Move {items.length} item{items.length !== 1 ? "s" : ""}</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          {error && <div className="error-pill">{error}</div>}

          {/* Breadcrumb trail + New Folder */}
          <div style={fm.breadcrumbRow}>
            <div style={fm.breadcrumb}>
              <button style={fm.crumbBtn} onClick={() => setBrowsePath("")}>
                <svg viewBox="0 0 20 20" fill="none" width="13" height="13">
                  <path d="M3 9.5L10 4l7 5.5M5 8v7a1 1 0 001 1h8a1 1 0 001-1V8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Home
              </button>
              {crumbs.map((c, i) => (
                <span key={i} style={fm.crumbGroup}>
                  <span style={fm.crumbSep}>/</span>
                  <button style={fm.crumbBtn} onClick={() => setBrowsePath(crumbs.slice(0, i + 1).join("/"))}>
                    {c}
                  </button>
                </span>
              ))}
            </div>
            <button style={fm.newFolderBtn} onClick={() => setShowCreateFolder(true)} title="Create new folder here">
              <svg viewBox="0 0 20 20" fill="none" width="13" height="13">
                <path d="M3 6a1 1 0 011-1h4l1.5 2H16a1 1 0 011 1v7a1 1 0 01-1 1H4a1 1 0 01-1-1V6z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                <path d="M10 8.5v3.5M8.25 10.25h3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              New Folder
            </button>
          </div>

          {/* Folder browser */}
          <div style={fm.folderGrid} className="fm-folder-grid">
            {children.length === 0 && (
              <div style={fm.emptyNote}>No subfolders here</div>
            )}
            {children.map((node) => {
              const isShared = !browsePath && node.name === "shared";
              return (
              <button
                key={node.name}
                style={{ ...fm.folderTile, ...(isShared ? fm.folderTileShared : null) }}
                onClick={() => setBrowsePath(browsePath ? `${browsePath}/${node.name}` : node.name)}
                title={`Open ${node.name}`}
              >
                <svg viewBox="0 0 48 40" fill="none" width="32" height="27">
                  <path
                    d="M2 8a4 4 0 014-4h12l4 4h20a4 4 0 014 4v22a4 4 0 01-4 4H6a4 4 0 01-4-4V8z"
                    fill={isShared ? "var(--folder-shared-fill)" : "var(--folder-fill)"}
                    stroke={isShared ? "var(--folder-shared-stroke)" : "var(--folder-stroke)"} strokeWidth="1.4"
                  />
                </svg>
                <span style={fm.folderTileName}>{node.name}</span>
              </button>
              );
            })}
          </div>

          <button className="glass-btn-primary" onClick={moveHere} disabled={loading || alreadyThere}>
            {loading ? "Moving…" : alreadyThere ? "Already here" : `Move Here${browsePath ? ` — /${browsePath}` : " — / (root)"}`}
          </button>
        </div>
      </div>

      {showCreateFolder && (
        <CreateFolderModal
          currentPath={browsePath}
          onClose={() => setShowCreateFolder(false)}
          onCreated={handleFolderCreated}
        />
      )}
    </div>
  );
}

const fm = {
  breadcrumbRow: {
    display: "flex", alignItems: "stretch", gap: 8,
  },
  breadcrumb: {
    flex: 1, minWidth: 0,
    display: "flex", alignItems: "center", flexWrap: "wrap", gap: 4,
    padding: "8px 10px",
    background: "var(--bg-mid)", border: "1px solid var(--glass-border)",
  },
  newFolderBtn: {
    display: "flex", alignItems: "center", gap: 6, flexShrink: 0,
    padding: "8px 12px",
    background: "var(--accent-bg)", border: "1px solid var(--glass-border)",
    color: "var(--text-1)", cursor: "pointer",
    fontSize: "0.78rem", fontWeight: 700, fontFamily: "inherit",
    whiteSpace: "nowrap",
  },
  crumbGroup: { display: "flex", alignItems: "center", gap: 4 },
  crumbSep: { color: "var(--text-3)", fontSize: "0.8rem" },
  crumbBtn: {
    display: "flex", alignItems: "center", gap: 5,
    background: "transparent", border: "none",
    color: "var(--text-2)", cursor: "pointer",
    fontSize: "0.8rem", fontWeight: 600, fontFamily: "inherit",
    padding: "3px 6px",
  },
  folderGrid: {
    display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(84px, 1fr))",
    gap: 8, padding: "4px 2px",
    minHeight: 90,
    maxHeight: 260,        // adaptive — shrinks to fit a few folders, caps
                            // and scrolls once there are many. The overflow
                            // rule that actually matters lives in the
                            // .fm-folder-grid CSS class below (see the
                            // embedded <style> block further down) — it
                            // needs !important to survive a CSS bleed from
                            // the Random Photos widget's own styling.
    overflowY: "auto",
    overflowX: "hidden",
    alignContent: "start",
  },
  folderTile: {
    display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
    padding: "10px 6px",
    background: "var(--glass-bg)", border: "1px solid var(--glass-border)",
    cursor: "pointer", fontFamily: "inherit",
  },
  folderTileShared: {
    border: "1.5px solid var(--folder-shared-stroke)",
  },
  folderTileName: {
    fontSize: "0.74rem", fontWeight: 600, color: "var(--text-2)",
    textAlign: "center", overflow: "hidden", whiteSpace: "nowrap",
    textOverflow: "ellipsis", width: "100%",
  },
  emptyNote: {
    gridColumn: "1 / -1", textAlign: "center", color: "var(--text-3)",
    fontSize: "0.8rem", padding: "20px 0",
  },
};

/* ── Shared Folder Grid — rich cards with uploader/date/size/download ── */
function SharedFolderGrid({ folders, items, loading, starredSet, onToggleStar, onOpenFolder, onOpenLightbox, onDelete, onFolderContextMenu, currentPath }) {
  function fmtSize(bytes) {
    if (!bytes) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let i = 0, n = bytes;
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
  }
  function fmtDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  return (
    <div>
      <div style={sf.header}>
        <div>
          <h2 style={sf.title}>Shared Library</h2>
          <p style={sf.subtitle}>
            {currentPath === "shared" ? "Shared root" : currentPath.replace(/^shared\/?/, "")}
          </p>
        </div>
        <span style={sf.badge}>Shared</span>
      </div>
      <main style={sf.grid}>
      {loading && (
        <div style={gs.loadingState}>
          <div className="loading-spinner" />
          <span style={{ color: "var(--text-3)", fontSize: "0.9rem" }}>Loading…</span>
        </div>
      )}

      {!loading && folders.length === 0 && items.length === 0 && (
        <div style={gs.emptyState}>
          <div style={{ fontSize: "2.5rem" }}>🤝</div>
          <p style={{ color: "var(--text-3)", fontSize: "0.9rem" }}>Nothing shared here yet</p>
        </div>
      )}

      {/* Subfolders within shared, if any — plain folder cards, with the
          same right-click menu (including delete) as the main grid */}
      {!loading && folders.map((folder) => (
        <div key={folder} style={{ position: "relative" }} className="folder-card-wrap">
          <FolderCard
            name={folder}
            onClick={() => onOpenFolder(folder)}
            onContextMenu={(x, y) => onFolderContextMenu?.(x, y, folder)}
          />
          <span className="rc-hint">right-click</span>
        </div>
      ))}

      {/* Files — compact detail cards */}
      {!loading && items.map((item) => {
        const relPath = mediaPathFromUrl(item.url);
        const starred = starredSet.has(relPath);
        return (
          <div key={item.url} style={sf.card}>
            <div style={sf.thumbWrap} onClick={() => onOpenLightbox(item.url)}>
              {item.is_video ? (
                <div style={gs.videoThumb}>
                  <svg viewBox="0 0 24 24" fill="none" width="24" height="24" style={{ color: "rgba(255,255,255,0.85)" }}>
                    <polygon points="6,4 20,12 6,20" fill="currentColor" />
                  </svg>
                </div>
              ) : (
                <img src={item.url} loading="lazy" decoding="async" style={sf.thumb} alt="" />
              )}
              {onToggleStar && (
                <button
                  style={gs.starToggle}
                  onClick={(e) => { e.stopPropagation(); onToggleStar(relPath); }}
                  title={starred ? "Remove from Starred" : "Add to Starred"}
                >
                  <svg viewBox="0 0 20 20" width="14" height="14" fill={starred ? "#f5cb5c" : "none"}>
                    <path d="M10 2.5l2.35 4.76 5.25.76-3.8 3.7.9 5.23L10 14.5l-4.7 2.45.9-5.23-3.8-3.7 5.25-.76z"
                      stroke={starred ? "#f5cb5c" : "#fff"} strokeWidth="1.3" strokeLinejoin="round" />
                  </svg>
                </button>
              )}
            </div>
            <div style={sf.meta}>
              <div style={sf.metaRow}>
                <svg viewBox="0 0 20 20" fill="none" width="12" height="12" style={{ flexShrink: 0, color: "var(--text-3)" }}>
                  <circle cx="10" cy="7" r="3" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M4 17c0-3.314 2.686-6 6-6s6 2.686 6 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
                <span style={sf.metaText}>{item.uploader}</span>
              </div>
              <div style={sf.metaRow}>
                <span style={sf.metaSub}>{fmtDate(item.uploaded_at)} · {fmtSize(item.size)}</span>
              </div>
            </div>
            <div style={sf.actionsRow}>
              <a href={item.url} download={item.filename} style={sf.downloadBtn} title="Download">
                <svg viewBox="0 0 20 20" fill="none" width="13" height="13">
                  <path d="M10 3v10M6 9l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M3 15v1a1 1 0 001 1h12a1 1 0 001-1v-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                Download
              </a>
              {onDelete && (
                <button style={sf.deleteBtn} onClick={() => onDelete(item)} title="Delete">
                  <svg viewBox="0 0 20 20" fill="none" width="13" height="13">
                    <path d="M5 6h10M8 6V4h4v2M7 9v6M10 9v6M13 9v6M6 6l.75 10h6.5L14 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        );
      })}
      </main>
    </div>
  );
}

const sf = {
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "14px 2px",
  },
  title: {
    margin: 0,
    fontSize: "1.2rem",
    color: "var(--color-text)",
  },
  subtitle: {
    margin: "4px 0 0",
    color: "var(--color-text-secondary)",
    fontSize: "0.82rem",
  },
  badge: {
    padding: "5px 10px",
    background: "var(--folder-shared-fill)",
    border: "1px solid var(--folder-shared-stroke)",
    borderRadius: "var(--radius-pill)",
    color: "var(--folder-shared-stroke)",
    fontSize: "0.72rem",
    fontWeight: 700,
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
    gap: 12, padding: "10px 0",
  },
  card: {
    display: "flex", flexDirection: "column",
    background: "var(--glass-bg)", border: "1px solid var(--glass-border)",
    overflow: "hidden",
  },
  thumbWrap: { position: "relative", aspectRatio: "1", cursor: "pointer", background: "rgba(128,128,128,0.08)" },
  thumb: { width: "100%", height: "100%", objectFit: "cover", display: "block" },
  meta: { padding: "7px 9px 4px", display: "flex", flexDirection: "column", gap: 3 },
  metaRow: { display: "flex", alignItems: "center", gap: 5, minWidth: 0 },
  metaText: {
    fontSize: "0.76rem", fontWeight: 600, color: "var(--text-1)",
    overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis",
  },
  metaSub: { fontSize: "0.68rem", color: "var(--text-3)" },
  actionsRow: {
    display: "flex", gap: 6,
    margin: "6px 9px 9px",
  },
  downloadBtn: {
    flex: 1,
    display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
    padding: "6px 8px",
    background: "var(--accent-bg)", border: "1px solid var(--glass-border)",
    color: "var(--text-1)", textDecoration: "none",
    fontSize: "0.72rem", fontWeight: 700,
  },
  deleteBtn: {
    flexShrink: 0,
    display: "flex", alignItems: "center", justifyContent: "center",
    width: 30,
    background: "var(--bg-mid)", border: "1px solid var(--error)",
    color: "var(--error)", cursor: "pointer",
  },
};

/* ── Folder Card ─────────────────────────────────────────── */
/* ── Pagination Bar ────────────────────────────────────── */
function PaginationBar({ page, totalPages, setPage }) {
  // Build page number windows: always show first, last, current ±1, with ellipsis
  function getPages() {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i);
    const pages = new Set([0, totalPages - 1, page]);
    if (page > 0) pages.add(page - 1);
    if (page < totalPages - 1) pages.add(page + 1);
    const sorted = [...pages].sort((a, b) => a - b);
    // Insert ellipsis markers
    const result = [];
    for (let i = 0; i < sorted.length; i++) {
      if (i > 0 && sorted[i] - sorted[i - 1] > 1) result.push("…");
      result.push(sorted[i]);
    }
    return result;
  }

  const btnBase = {
    minWidth: 36, height: 36, borderRadius: 999,
    border: "1px solid var(--glass-border)",
    background: "var(--glass-bg)",
    color: "var(--text-2)", cursor: "pointer",
    fontSize: "0.83rem", fontFamily: "inherit", fontWeight: 600,
    display: "flex", alignItems: "center", justifyContent: "center",
    padding: "0 12px",
    backdropFilter: "blur(8px)",
    WebkitBackdropFilter: "blur(8px)",
    transition: "background 0.15s, color 0.15s, border-color 0.15s",
    whiteSpace: "nowrap",
  };
  const btnActive = {
    background: "rgba(255,255,255,0.15)",
    border: "1px solid rgba(255,255,255,0.35)",
    color: "var(--text-1)",
    boxShadow: "0 1px 0 rgba(255,255,255,0.12) inset",
  };
  const btnDisabled = { opacity: 0.35, cursor: "not-allowed" };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap", justifyContent: "center", padding: "10px 0" }}>
      {/* PREV */}
      <button
        style={{ ...btnBase, ...(page === 0 ? btnDisabled : {}) }}
        onClick={() => page > 0 && setPage(page - 1)}
        disabled={page === 0}
      >
        PREV
      </button>

      {/* Page numbers + ellipsis */}
      {getPages().map((p, i) =>
        p === "…" ? (
          <span key={`ellipsis-${i}`} style={{ color: "var(--text-3)", fontSize: "0.85rem", padding: "0 2px", letterSpacing: "0.1em" }}>
            …
          </span>
        ) : (
          <button
            key={p}
            style={{ ...btnBase, ...(p === page ? btnActive : {}), minWidth: 36, padding: "0 2px" }}
            onClick={() => setPage(p)}
          >
            {p + 1}
          </button>
        )
      )}

      {/* NEXT */}
      <button
        style={{ ...btnBase, ...(page === totalPages - 1 ? btnDisabled : {}) }}
        onClick={() => page < totalPages - 1 && setPage(page + 1)}
        disabled={page === totalPages - 1}
      >
        NEXT
      </button>
    </div>
  );
}

function FolderCard({ name, onClick, onContextMenu, selected, shared }) {
  const longPressTimer = useRef(null);

  function startLongPress(e) {
    // Mobile long-press → context menu
    const touch = e.touches?.[0];
    longPressTimer.current = setTimeout(() => {
      onContextMenu(touch?.clientX ?? 80, touch?.clientY ?? 80);
    }, 500);
  }
  function cancelLongPress() {
    clearTimeout(longPressTimer.current);
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Open folder ${name}`}
      style={{
        ...gs.folderCard,
        ...(selected ? gs.folderCardSelected : {}),
        ...(shared ? gs.folderCardShared : {}),
      }}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick();
        }
      }}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onContextMenu(e.clientX, e.clientY); }}
      onTouchStart={startLongPress}
      onTouchEnd={cancelLongPress}
      onTouchMove={cancelLongPress}
    >
      <div style={gs.folderCardInner}>
        <svg viewBox="0 0 48 40" fill="none" width="48" height="40">
          <path
            d="M2 8a4 4 0 014-4h12l4 4h20a4 4 0 014 4v22a4 4 0 01-4 4H6a4 4 0 01-4-4V8z"
            fill={selected ? "var(--accent-bg)" : shared ? "var(--folder-shared-fill)" : "var(--folder-fill)"}
            stroke={selected ? "var(--accent)" : shared ? "var(--folder-shared-stroke)" : "var(--folder-stroke)"}
            strokeWidth="1.4"
          />
          {shared && (
            // Small people icon on the folder, reinforcing "shared" beyond just color
            <g transform="translate(31, 22)">
              <circle cx="0" cy="0" r="3.4" fill="var(--folder-shared-stroke)" />
              <path d="M-4 6c0-2.2 1.8-4 4-4s4 1.8 4 4" stroke="var(--folder-shared-stroke)" strokeWidth="1.3" fill="none" strokeLinecap="round" />
            </g>
          )}
        </svg>
        <span style={gs.folderName}>{name}</span>
        {shared && <span style={gs.sharedBadge}>Shared</span>}
      </div>
      {selected && (
        <div style={gs.folderCheckmark}>
          <svg viewBox="0 0 16 16" fill="none" width="12" height="12">
            <circle cx="8" cy="8" r="7" fill="var(--accent)" />
            <path d="M5 8l2 2 4-4" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </div>
  );
}

/* ── Media Card ──────────────────────────────────────────── */
function MediaCard({
  src,
  filename,
  isVideo,
  selected,
  onLightbox,
  onContextMenu,
  starred,
  onToggleStar,
  layout = "grid",
  onLongPressStart,
  onTouchSelectionMove,
}) {
  const longPressTimer = useRef(null);
  const didLongPress   = useRef(false);
  const [duration, setDuration] = useState(null);

  function startLongPress(e) {
    didLongPress.current = false;
    const touch = e.touches?.[0];
    longPressTimer.current = setTimeout(() => {
      didLongPress.current = true;
      navigator.vibrate?.(40);
      if (onLongPressStart) {
        onLongPressStart();
      } else {
        onContextMenu(touch?.clientX ?? 80, touch?.clientY ?? 80);
      }
    }, 500);
  }
  function cancelLongPress() {
    clearTimeout(longPressTimer.current);
  }

  function handleTouchMove(e) {
    if (!didLongPress.current) {
      cancelLongPress();
      return;
    }
    e.preventDefault();
    const touch = e.touches?.[0];
    if (touch) onTouchSelectionMove?.(touch.clientX, touch.clientY);
  }

  function formatDuration(seconds) {
    if (!Number.isFinite(seconds)) return "";
    const minutes = Math.floor(seconds / 60);
    const remainder = Math.floor(seconds % 60);
    return `${minutes}:${remainder.toString().padStart(2, "0")}`;
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Open ${filename}`}
      style={{
        ...gs.mediaCard,
        ...(layout === "masonry" ? gs.mediaCardMasonry : {}),
        ...(selected ? gs.mediaCardSelected : {}),
      }}
      onClick={(e) => {
        if (didLongPress.current) { didLongPress.current = false; return; }
        onLightbox(e);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onLightbox(event);
        }
      }}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onContextMenu(e.clientX, e.clientY); }}
      onTouchStart={startLongPress}
      onTouchEnd={cancelLongPress}
      onTouchMove={handleTouchMove}
    >
      {isVideo ? (
        <>
          <video
            src={src}
            muted
            preload="metadata"
            playsInline
            onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
            style={layout === "masonry" ? gs.videoMasonry : gs.videoUniform}
          />
          <div style={gs.videoPlayOverlay}>
            <svg viewBox="0 0 24 24" fill="none" width="28" height="28" style={{ color: "rgba(255,255,255,0.9)" }}>
              <polygon points="6,4 20,12 6,20" fill="currentColor" />
            </svg>
          </div>
          {duration && <span style={gs.videoDuration}>{formatDuration(duration)}</span>}
        </>
      ) : (
        <img
          src={src}
          loading="lazy"
          decoding="async"
          style={layout === "masonry" ? gs.mediaImgMasonry : gs.mediaImg}
          alt={filename}
          draggable="false"
        />
      )}

      {/* Selection indicator — only shows when selected */}
      {selected && (
        <div style={gs.selIndicator}>
          <svg viewBox="0 0 16 16" fill="none" width="16" height="16">
            <circle cx="8" cy="8" r="7" fill="var(--accent)" />
            <path d="M5 8l2 2 4-4" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
      )}

      {/* Star toggle — top-right corner, opposite the selection dot */}
      {onToggleStar && (
        <button
          style={gs.starToggle}
          onClick={(e) => { e.stopPropagation(); onToggleStar(); }}
          title={starred ? "Remove from Starred" : "Add to Starred"}
        >
          <svg viewBox="0 0 20 20" width="15" height="15" fill={starred ? "#f5cb5c" : "none"}>
            <path d="M10 2.5l2.35 4.76 5.25.76-3.8 3.7.9 5.23L10 14.5l-4.7 2.45.9-5.23-3.8-3.7 5.25-.76z"
              stroke={starred ? "#f5cb5c" : "#fff"} strokeWidth="1.3" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </div>
  );
}

/* ── Lightbox ────────────────────────────────────────────── */
const SLIDESHOW_SPEEDS = [10, 15, 20, 25, 30];

function Lightbox({ files, index, onClose, onPrev, onNext, slideshowInterval, setSlideshowInterval, folderTree, onFileRemoved, starredSet, onToggleStar, onAddToAlbum, progressMap, onSaveProgress, onClearProgress }) {
  const file = files[index];
  const [playing, setPlaying] = useState(false);
  const [showSpeedPicker, setShowSpeedPicker] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const timerRef = useRef(null);
  // ── Zoom & pan state ─────────────────────────────────
  const [zoom, setZoom]           = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const dragState  = useRef({ dragging: false, startX: 0, startY: 0, startOffset: { x: 0, y: 0 } });
  const pinchState = useRef({ active: false, startDist: 0, startZoom: 1 });
  const swipeState = useRef({ active: false, startX: 0, startY: 0, dx: 0 });

  // ── Move / Delete state ──────────────────────────────
  const [showMovePicker, setShowMovePicker] = useState(false);
  const [actionBusy, setActionBusy]         = useState(false);
  const [actionError, setActionError]       = useState("");

  // ── Video resume state ────────────────────────────────
  const videoRef = useRef(null);
  const [resumeChoicePending, setResumeChoicePending] = useState(false);
  const lastSavedAt = useRef(0);

  if (!file) return null;
  const isVideo = /\.(mp4|webm|mkv)$/i.test(file);

  // Derive the folder path + filename this photo actually lives at, straight
  // from its /media/ URL — works whether it came from the folder-scoped
  // gallery grid or the cross-folder Random Photos widget.
  const relPath  = mediaPathFromUrl(file);
  const slashIdx = relPath.lastIndexOf("/");
  const srcDir   = slashIdx >= 0 ? relPath.slice(0, slashIdx) : "";
  const srcName  = slashIdx >= 0 ? relPath.slice(slashIdx + 1) : relPath;

  const savedProgress = isVideo ? progressMap?.[relPath] : null;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Whenever we land on a new video, decide whether to ask "resume or start
  // over?" before it starts playing.
  useEffect(() => {
    if (isVideo && savedProgress?.position > 5) {
      setResumeChoicePending(true);
    } else {
      setResumeChoicePending(false);
    }
  }, [relPath, isVideo]);

  // Periodically persist progress while playing (throttled to ~5s), and
  // always save once more when leaving this video (prev/next/close) so the
  // last few seconds of watching aren't lost.
  function reportProgress(force) {
    const v = videoRef.current;
    if (!v || !isVideo || resumeChoicePending) return;
    const now = Date.now();
    if (!force && now - lastSavedAt.current < 5000) return;
    lastSavedAt.current = now;
    onSaveProgress?.(relPath, v.currentTime, v.duration || 0);
  }

  useEffect(() => {
    return () => { reportProgress(true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [relPath]);

  function handleResume(fromStart) {
    setResumeChoicePending(false);
    const v = videoRef.current;
    if (v) {
      v.currentTime = fromStart ? 0 : (savedProgress?.position || 0);
      v.play().catch(() => {});
    }
    if (fromStart) onClearProgress?.(relPath);
  }

  function formatTime(secs) {
    if (!secs || !isFinite(secs)) return "0:00";
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  }

  async function handleDelete() {
    if (!confirm(`Delete "${srcName}"? This cannot be undone.`)) return;
    setActionBusy(true); setActionError("");
    try {
      const res = await fetch(
        `/api/media?path=${encodeURIComponent(srcDir)}&filename=${encodeURIComponent(srcName)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setPlaying(false);
        onFileRemoved?.(file);
      } else {
        const d = await res.json().catch(() => ({}));
        setActionError(d.error || d.detail || "Failed to delete");
      }
    } catch {
      setActionError("Network error while deleting");
    } finally {
      setActionBusy(false);
    }
  }

  // Reset move/delete UI when navigating to a different photo
  useEffect(() => {
    setShowMovePicker(false);
    setActionError("");
  }, [file]);

  // Keyboard nav
  useEffect(() => {
    const handler = (e) => {
      if (e.key === "ArrowLeft")  { onPrev(); }
      if (e.key === "ArrowRight") { onNext(); }
      if (e.key === "Escape")     { setPlaying(false); onClose(); }
      if (e.key === " ")          { e.preventDefault(); setPlaying((p) => !p); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose, onPrev, onNext]);

  // Slideshow auto-advance
  useEffect(() => {
    clearInterval(timerRef.current);
    if (playing) {
      timerRef.current = setInterval(() => {
        onNext();
      }, slideshowInterval * 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [playing, slideshowInterval, onNext]);

  // Stop slideshow when closed
  useEffect(() => () => { clearInterval(timerRef.current); }, []);

  // Image-only files for slideshow (skip videos)
  const imageFiles = files.filter((f) => !/\.(mp4|webm|mkv)$/i.test(f));
  // Reset zoom on file change
  useEffect(() => {
    setZoom(1);
    setPanOffset({ x: 0, y: 0 });
    dragState.current.dragging  = false;
    pinchState.current.active   = false;
  }, [index]);

  // Zoom helpers
  function handleWheel(e) {
    if (isVideo) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.15 : 0.15;
    setZoom((z) => {
      const next = Math.min(Math.max(z + delta, 1), 5);
      if (next <= 1) setPanOffset({ x: 0, y: 0 });
      return next;
    });
  }
  function handleDoubleClick() {
    if (isVideo) return;
    if (zoom > 1) { setZoom(1); setPanOffset({ x: 0, y: 0 }); }
    else setZoom(2.5);
  }
  function handleMouseDown(e) {
    if (zoom <= 1) return;
    dragState.current = { dragging: true, startX: e.clientX, startY: e.clientY, startOffset: { ...panOffset } };
  }
  function handleMouseMove(e) {
    if (!dragState.current.dragging) return;
    setPanOffset({
      x: dragState.current.startOffset.x + (e.clientX - dragState.current.startX),
      y: dragState.current.startOffset.y + (e.clientY - dragState.current.startY),
    });
  }
  function handleMouseUp() { dragState.current.dragging = false; }

  function getTouchDist(touches) {
    return Math.hypot(
      touches[0].clientX - touches[1].clientX,
      touches[0].clientY - touches[1].clientY
    );
  }
  const SWIPE_THRESHOLD = 50; // px — minimum horizontal travel to count as a swipe

  function handleTouchStart(e) {
    if (isVideo) return;
    if (e.touches.length === 2) {
      pinchState.current = { active: true, startDist: getTouchDist(e.touches), startZoom: zoom };
    } else if (e.touches.length === 1 && zoom > 1) {
      dragState.current = { dragging: true, startX: e.touches[0].clientX, startY: e.touches[0].clientY, startOffset: { ...panOffset } };
    } else if (e.touches.length === 1 && zoom <= 1) {
      // Not zoomed in — a single-finger horizontal drag means "swipe to next/prev photo"
      swipeState.current = { active: true, startX: e.touches[0].clientX, startY: e.touches[0].clientY, dx: 0 };
    }
  }
  function handleTouchMove(e) {
    if (isVideo) return;
    if (pinchState.current.active && e.touches.length === 2) {
      const next = Math.min(Math.max(pinchState.current.startZoom * (getTouchDist(e.touches) / pinchState.current.startDist), 1), 5);
      setZoom(next);
      if (next <= 1) setPanOffset({ x: 0, y: 0 });
    } else if (dragState.current.dragging && e.touches.length === 1) {
      setPanOffset({
        x: dragState.current.startOffset.x + (e.touches[0].clientX - dragState.current.startX),
        y: dragState.current.startOffset.y + (e.touches[0].clientY - dragState.current.startY),
      });
    } else if (swipeState.current.active && e.touches.length === 1) {
      swipeState.current.dx = e.touches[0].clientX - swipeState.current.startX;
      swipeState.current.dy = e.touches[0].clientY - swipeState.current.startY;
    }
  }
  function handleTouchEnd() {
    if (isVideo) return;
    pinchState.current.active   = false;
    dragState.current.dragging  = false;

    if (swipeState.current.active) {
      const { dx, dy = 0 } = swipeState.current;
      // Only treat it as a swipe if the motion was mostly horizontal
      if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) onNext(); else onPrev();
      }
      swipeState.current = { active: false, startX: 0, startY: 0, dx: 0, dy: 0 };
    }
  }

  return (
    <div
      style={lb.overlay}
      onClick={() => setControlsVisible((visible) => !visible)}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
    >
      <style>{`
        @media (max-width: 767px) {
          .mv-lightbox-content {
            max-width: 100vw !important;
            max-height: calc(100dvh - 120px) !important;
          }
          .mv-lightbox-media {
            max-width: 100vw !important;
            max-height: calc(100dvh - 120px) !important;
            border-radius: 0 !important;
          }
          .mv-lightbox-nav { display: none !important; }
          .mv-lightbox-mobile-toolbar { display: flex !important; }
        }
        @media (min-width: 768px) {
          .mv-lightbox-mobile-toolbar { display: none !important; }
        }
      `}</style>

      {/* ── Top-left close + filename ── */}
      <div
        style={{
          ...lb.topLeft,
          opacity: controlsVisible ? 1 : 0,
          pointerEvents: controlsVisible ? "auto" : "none",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          style={lb.iconBtn}
          onClick={() => { setPlaying(false); onClose(); }}
          aria-label="Close media viewer"
          title="Close"
        >
          ✕
        </button>
        <span style={lb.filename}>{srcName}</span>
      </div>

      {/* ── Top-right buttons ── */}
      <div
        style={{
          ...lb.topRight,
          opacity: controlsVisible ? 1 : 0,
          pointerEvents: controlsVisible ? "auto" : "none",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Star / Unstar */}
        {onToggleStar && (
          <button
            style={lb.iconBtn}
            onClick={() => onToggleStar(relPath)}
            title={starredSet?.has(relPath) ? "Remove from Starred" : "Add to Starred"}
          >
            <svg viewBox="0 0 20 20" width="15" height="15" fill={starredSet?.has(relPath) ? "#f5cb5c" : "none"}>
              <path d="M10 2.5l2.35 4.76 5.25.76-3.8 3.7.9 5.23L10 14.5l-4.7 2.45.9-5.23-3.8-3.7 5.25-.76z"
                stroke={starredSet?.has(relPath) ? "#f5cb5c" : "currentColor"} strokeWidth="1.3" strokeLinejoin="round" />
            </svg>
          </button>
        )}

        {onAddToAlbum && (
          <button
            style={lb.iconBtn}
            onClick={() => onAddToAlbum(relPath)}
            title="Add to Album"
            aria-label="Add to Album"
          >
            <svg viewBox="0 0 20 20" fill="none" width="15" height="15">
              <path d="M3 6a1 1 0 011-1h4l1.5 2H16a1 1 0 011 1v7a1 1 0 01-1 1H4a1 1 0 01-1-1V6z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
              <path d="M10 9v4M8 11h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        )}

        {/* Download */}
        <a href={file} download style={lb.iconBtn} title="Download">
          <svg viewBox="0 0 20 20" fill="none" width="15" height="15">
            <path d="M10 3v10M6 9l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M3 15v1a1 1 0 001 1h12a1 1 0 001-1v-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </a>

        {/* Move to… */}
        <button
          style={lb.iconBtn}
          onClick={() => { setShowMovePicker(true); setActionError(""); }}
          title="Move to folder"
          disabled={actionBusy}
        >
          <svg viewBox="0 0 20 20" fill="none" width="15" height="15">
            <path d="M3 6a1 1 0 011-1h4l1.5 2H16a1 1 0 011 1v7a1 1 0 01-1 1H4a1 1 0 01-1-1V6z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
            <path d="M10 9v4M8 11h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </button>
        {showMovePicker && (
          <FolderMoveModal
            items={[{ srcDir, srcName }]}
            folderTree={folderTree}
            onClose={() => setShowMovePicker(false)}
            onMoved={() => { setPlaying(false); onFileRemoved?.(file); }}
          />
        )}

        {/* Delete */}
        <button
          style={{ ...lb.iconBtn, color: "#ff8080" }}
          onClick={handleDelete}
          title="Delete"
          disabled={actionBusy}
        >
          <svg viewBox="0 0 20 20" fill="none" width="15" height="15">
            <path d="M5 6h10M8 6V4h4v2M7 9v6M10 9v6M13 9v6M6 6l.75 10h6.5L14 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {/* Slideshow toggle — images only */}
        {!isVideo && (
          <button
            style={{ ...lb.iconBtn, background: playing ? "rgba(99,185,255,0.3)" : "rgba(255,255,255,0.1)", border: playing ? "1px solid var(--accent)" : "none" }}
            onClick={() => setPlaying((p) => !p)}
            title={playing ? "Pause slideshow (Space)" : "Start slideshow (Space)"}
          >
            {playing ? (
              <svg viewBox="0 0 20 20" fill="none" width="15" height="15">
                <rect x="5" y="4" width="3" height="12" rx="1" fill="currentColor" />
                <rect x="12" y="4" width="3" height="12" rx="1" fill="currentColor" />
              </svg>
            ) : (
              <svg viewBox="0 0 20 20" fill="none" width="15" height="15">
                <polygon points="5,3 17,10 5,17" fill="currentColor" />
              </svg>
            )}
          </button>
        )}

        {/* Speed picker */}
        {!isVideo && (
          <div style={{ position: "relative" }}>
            <button
              style={lb.iconBtn}
              onClick={() => setShowSpeedPicker((s) => !s)}
              title="Slideshow speed"
            >
              <span style={{ fontSize: "0.7rem", fontWeight: 700, color: "#fff", letterSpacing: "-0.5px" }}>
                {slideshowInterval}s
              </span>
            </button>
            {showSpeedPicker && (
              <div style={lb.speedPicker}>
                <div style={{ fontSize: "0.7rem", color: "rgba(255,255,255,0.5)", padding: "6px 10px 4px", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Interval
                </div>
                {SLIDESHOW_SPEEDS.map((s) => (
                  <button
                    key={s}
                    style={{
                      ...lb.speedOption,
                      background: s === slideshowInterval ? "rgba(99,185,255,0.2)" : "transparent",
                      color: s === slideshowInterval ? "var(--accent)" : "#fff",
                    }}
                    onClick={() => { setSlideshowInterval(s); setShowSpeedPicker(false); setPlaying(true); }}
                  >
                    {s} sec
                    {s === slideshowInterval && (
                      <svg viewBox="0 0 16 16" fill="none" width="12" height="12" style={{ marginLeft: "auto" }}>
                        <path d="M3 8l3 3 7-7" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

      </div>

      {/* Progress bar when slideshow playing */}
      {playing && (
        <div style={lb.progressTrack}>
          <div
            key={`${index}-${slideshowInterval}`}
            style={{
              ...lb.progressBar,
              animation: `lbProgress ${slideshowInterval}s linear forwards`,
            }}
          />
        </div>
      )}

      {/* Nav arrows */}
      <button className="mv-lightbox-nav" style={{ ...lb.navBtn, left: 12 }} onClick={(e) => { e.stopPropagation(); onPrev(); }}>‹</button>
      <button className="mv-lightbox-nav" style={{ ...lb.navBtn, right: 12 }} onClick={(e) => { e.stopPropagation(); onNext(); }}>›</button>

      {/* Media */}
      <div
        className="mv-lightbox-content"
        style={{
          ...lb.content,
          overflow: "visible",
          cursor: !isVideo && zoom > 1 ? (dragState.current.dragging ? "grabbing" : "grab") : "default",
        }}
        onClick={(e) => {
          e.stopPropagation();
          setControlsVisible((visible) => !visible);
        }}
        onWheel={isVideo ? undefined : handleWheel}
        onDoubleClick={isVideo ? undefined : handleDoubleClick}
        onMouseDown={isVideo ? undefined : handleMouseDown}
        onMouseMove={isVideo ? undefined : handleMouseMove}
        onMouseUp={isVideo ? undefined : handleMouseUp}
        onMouseLeave={isVideo ? undefined : handleMouseUp}
        onTouchStart={isVideo ? undefined : handleTouchStart}
        onTouchMove={isVideo ? undefined : handleTouchMove}
        onTouchEnd={isVideo ? undefined : handleTouchEnd}
      >
      {isVideo
          ? (
            <div style={{ position: "relative" }}>
              <video
                ref={videoRef}
                src={file}
                controls
                className="mv-lightbox-media"
                style={lb.media}
                onTimeUpdate={() => reportProgress(false)}
                onPause={() => reportProgress(true)}
                onEnded={() => onClearProgress?.(relPath)}
              />
              {resumeChoicePending && (
                <div style={lb.resumeOverlay} onClick={(e) => e.stopPropagation()}>
                  <div style={lb.resumeCard}>
                    <p style={lb.resumeText}>
                      You left off at {formatTime(savedProgress?.position)}. Continue watching, or start over?
                    </p>
                    <div style={lb.resumeBtnRow}>
                      <button style={lb.resumeBtnPrimary} onClick={() => handleResume(false)}>
                        Resume
                      </button>
                      <button style={lb.resumeBtnSecondary} onClick={() => handleResume(true)}>
                        Start Over
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )
          : (
            <img
              src={file}
              alt=""
              className="mv-lightbox-media"
              style={{
                ...lb.media,
                transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom})`,
                transition: dragState.current.dragging ? "none" : "transform 0.15s ease-out",
                touchAction: "none",
              }}
              draggable={false}
            />
          )
        }
      </div>

      {/* Counter */}
      <div style={lb.counter}>
        {index + 1} / {files.length}
      </div>

      <div
        className="mv-lightbox-mobile-toolbar"
        style={{
          ...lb.mobileToolbar,
          opacity: controlsVisible ? 1 : 0,
          pointerEvents: controlsVisible ? "auto" : "none",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button style={lb.mobileToolbarBtn} onClick={onPrev} aria-label="Previous media">‹</button>
        <span style={lb.mobileToolbarCounter}>{index + 1} / {files.length}</span>
        <button style={lb.mobileToolbarBtn} onClick={onNext} aria-label="Next media">›</button>
      </div>

     {!isVideo && zoom > 1 && (
        <div style={{ ...lb.counter, bottom: "auto", top: 16, left: 16, transform: "none" }}>
          {Math.round(zoom * 100)}% · double-click to reset
        </div>
      )}

      {/* Delete error banner (move errors show inline in the move picker) */}
      {actionError && !showMovePicker && (
        <div style={lb.actionErrorBanner} onClick={(e) => e.stopPropagation()}>
          {actionError}
        </div>
      )}
    </div>

  );
}

const lb = {
  overlay: {
    position: "fixed", inset: 0, zIndex: 500,
    background: "rgba(0,0,0,0.94)", display: "flex",
    alignItems: "center", justifyContent: "center",
  },
  resumeOverlay: {
    position: "absolute", inset: 0, zIndex: 5,
    background: "rgba(0,0,0,0.6)",
    display: "flex", alignItems: "center", justifyContent: "center",
    padding: 16,
  },
  resumeCard: {
    background: "var(--bg-mid)", border: "2px solid var(--glass-border)",
    padding: "18px 20px", maxWidth: 320, width: "100%",
    display: "flex", flexDirection: "column", gap: 12,
    boxShadow: "5px 5px 0 rgba(0,0,0,0.6)",
  },
  resumeText: { fontSize: "0.88rem", color: "var(--text-1)", lineHeight: 1.4, margin: 0 },
  resumeBtnRow: { display: "flex", gap: 8, flexWrap: "wrap" },
  resumeBtnPrimary: {
    flex: "1 1 100px", padding: "10px 14px",
    background: "var(--accent)", border: "2px solid var(--glass-border)",
    color: "var(--bg-deep)", fontWeight: 700, fontSize: "0.84rem",
    cursor: "pointer", fontFamily: "inherit",
  },
  resumeBtnSecondary: {
    flex: "1 1 100px", padding: "10px 14px",
    background: "transparent", border: "2px solid var(--glass-border)",
    color: "var(--text-1)", fontWeight: 600, fontSize: "0.84rem",
    cursor: "pointer", fontFamily: "inherit",
  },
  topRight: {
    position: "absolute",
    top: "calc(12px + env(safe-area-inset-top))",
    right: "calc(12px + env(safe-area-inset-right))",
    display: "flex", alignItems: "center", gap: 6,
    zIndex: 10,
  },
  topLeft: {
    position: "absolute",
    top: "calc(12px + env(safe-area-inset-top))",
    left: "calc(12px + env(safe-area-inset-left))",
    display: "flex",
    alignItems: "center",
    gap: 10,
    maxWidth: "calc(100vw - 180px)",
    zIndex: 10,
    transition: "opacity 0.15s",
  },
  filename: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: "#fff",
    fontSize: "0.82rem",
    fontWeight: 600,
  },
  iconBtn: {
    width: 36, height: 36, borderRadius: "50%",
    background: "rgba(255,255,255,0.1)", border: "none",
    color: "#fff", cursor: "pointer", fontSize: "1rem",
    display: "flex", alignItems: "center", justifyContent: "center",
    transition: "background 0.15s",
    textDecoration: "none",
  },
  navBtn: {
    position: "absolute", top: "50%", transform: "translateY(-50%)",
    width: 44, height: 44, borderRadius: "50%",
    background: "rgba(255,255,255,0.1)", border: "none",
    color: "#fff", fontSize: "1.5rem", cursor: "pointer",
    display: "flex", alignItems: "center", justifyContent: "center",
    zIndex: 10,
  },
  content: { maxWidth: "92vw", maxHeight: "88vh" },
  media: { maxWidth: "92vw", maxHeight: "88vh", objectFit: "contain", borderRadius: 12 },
  counter: {
    position: "absolute", bottom: 16, left: "50%", transform: "translateX(-50%)",
    fontSize: "0.78rem", color: "rgba(255,255,255,0.5)", fontWeight: 500,
    background: "rgba(0,0,0,0.4)", padding: "4px 12px", borderRadius: 999,
  },
  mobileToolbar: {
    position: "absolute",
    bottom: "calc(12px + env(safe-area-inset-bottom))",
    left: "50%",
    transform: "translateX(-50%)",
    display: "none",
    alignItems: "center",
    gap: 12,
    padding: "6px",
    background: "rgba(17,18,22,.78)",
    border: "1px solid rgba(255,255,255,.16)",
    borderRadius: 999,
    zIndex: 12,
    transition: "opacity 0.15s",
  },
  mobileToolbarBtn: {
    width: 44,
    height: 44,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: "transparent",
    border: "none",
    color: "#fff",
    cursor: "pointer",
    fontSize: "1.35rem",
  },
  mobileToolbarCounter: {
    minWidth: 52,
    textAlign: "center",
    color: "#fff",
    fontSize: "0.78rem",
  },
  progressTrack: {
    position: "absolute", top: 0, left: 0, right: 0, height: 2,
    background: "rgba(255,255,255,0.1)", zIndex: 10,
  },
  progressBar: {
    height: "100%",
    background: "var(--accent)",
    width: "0%",
  },
  speedPicker: {
    position: "absolute", top: "calc(100% + 8px)", right: 0,
    background: "rgba(20,24,36,0.95)",
    backdropFilter: "blur(20px)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 12, minWidth: 120,
    boxShadow: "0 12px 40px rgba(0,0,0,0.5)",
    overflow: "hidden",
    zIndex: 20,
  },
  speedOption: {
    width: "100%", display: "flex", alignItems: "center",
    padding: "8px 10px", gap: 6,
    border: "none", cursor: "pointer",
    fontSize: "0.84rem", fontWeight: 500, fontFamily: "inherit",
    transition: "background 0.12s",
  },
  actionErrorBanner: {
    position: "absolute", bottom: 56, left: "50%", transform: "translateX(-50%)",
    background: "rgba(178,38,30,0.92)",
    border: "2px solid #ff8080",
    color: "#fff", padding: "8px 16px",
    fontSize: "0.82rem", fontWeight: 600,
    zIndex: 20, whiteSpace: "nowrap",
  },
};

/* ── Modal: Create Folder ────────────────────────────────── */
function CreateFolderModal({ currentPath, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    if (!name.trim()) return setError("Enter a folder name");
    setLoading(true); setError("");
    const fd = new FormData();
    fd.append("name", name.trim());
    fd.append("path", currentPath);
    const res = await fetch("/api/folder", { method: "POST", body: fd });
    const data = await res.json();
    setLoading(false);
    if (res.ok) { onCreated(data.name); onClose(); }
    else setError(data.error || "Failed");
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="glass-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>New Folder</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          {error && <div className="error-pill">{error}</div>}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ fontSize: "0.82rem", color: "var(--text-2)", fontWeight: 500 }}>Folder Name</label>
            <input
              className="glass-input" placeholder="e.g. Vacation 2024"
              value={name} onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && create()}
              autoFocus
            />
          </div>
          <button className="glass-btn-primary" onClick={create} disabled={loading}>
            {loading ? "Creating…" : "Create Folder"}
          </button>
        </div>
      </div>
    </div>
  );
}

//  ─ Modal: User Manager ───────────────────────────────────── */
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function UserManagerModal({ onClose }) {
  const [users, setUsers]               = useState([]);
  const [restrictions, setRestrictions] = useState({}); // { username: {enabled, allowed_days} }
  const [newUser, setNewUser]           = useState("");
  const [newPass, setNewPass]           = useState("");
  const [msg, setMsg]                   = useState({ type: "", text: "" });
  const [savingUser, setSavingUser]     = useState(null); // username currently saving

  useEffect(() => { loadUsers(); loadRestrictions(); }, []);

  async function loadUsers() {
    const res = await fetch("/api/users");
    if (res.ok) {
      const d = await res.json();
      setUsers(Array.isArray(d) ? d : (d.users || []));
    }
  }

  async function loadRestrictions() {
    const res = await fetch("/api/restrictions");
    if (res.ok) {
      const d = await res.json();
      // Expecting { username: { enabled, allowed_days } }
      setRestrictions(d.restrictions || d || {});
    }
  }

  async function createUser() {
    const fd = new FormData();
    fd.append("username", newUser);
    fd.append("password", newPass);
    const res = await fetch("/api/users", { method: "POST", body: fd });
    const d = await res.json();
    if (res.ok) {
      setMsg({ type: "success", text: `User "${newUser}" created` });
      setNewUser(""); setNewPass("");
      loadUsers();
    } else {
      setMsg({ type: "error", text: d.error || "Failed" });
    }
  }

  async function deleteUser(username) {
    if (!confirm(`Delete user "${username}"?`)) return;
    await fetch(`/api/users/${username}`, { method: "DELETE" });
    loadUsers();
  }

  function getRestriction(username) {
    return restrictions[username] || { enabled: false, allowed_days: [] };
  }

  async function saveRestriction(username, next) {
    setSavingUser(username);
    setRestrictions((prev) => ({ ...prev, [username]: next }));
    try {
      const res = await fetch(`/api/restrictions/${username}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setMsg({ type: "error", text: d.error || "Failed to update restriction" });
        loadRestrictions(); // revert on failure
      }
    } catch {
      setMsg({ type: "error", text: "Network error updating restriction" });
      loadRestrictions();
    } finally {
      setSavingUser(null);
    }
  }

  function toggleEnabled(username) {
    const cur = getRestriction(username);
    saveRestriction(username, { ...cur, enabled: !cur.enabled });
  }

  function toggleDay(username, dayIdx) {
    const cur = getRestriction(username);
    const has = cur.allowed_days.includes(dayIdx);
    const allowed_days = has
      ? cur.allowed_days.filter((d) => d !== dayIdx)
      : [...cur.allowed_days, dayIdx].sort();
    saveRestriction(username, { ...cur, allowed_days });
  }

  async function clearRestriction(username) {
    setSavingUser(username);
    try {
      const res = await fetch(`/api/restrictions/${username}`, { method: "DELETE" });
      if (res.ok) {
        setRestrictions((prev) => {
          const next = { ...prev };
          delete next[username];
          return next;
        });
      }
    } finally {
      setSavingUser(null);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="glass-modal" style={{ maxWidth: 600 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Manage Users</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          {/* Add user */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h3 style={um.sectionTitle}>Add New User</h3>
            {msg.text && <div className={msg.type === "error" ? "error-pill" : "success-pill"}>{msg.text}</div>}
            <div style={{ display: "flex", gap: 8 }}>
              <input className="glass-input" placeholder="Username" value={newUser} onChange={(e) => setNewUser(e.target.value)} style={{ flex: 1 }} />
              <input className="glass-input" type="password" placeholder="Password" value={newPass} onChange={(e) => setNewPass(e.target.value)} style={{ flex: 1 }} />
              <button className="glass-btn-accent" onClick={createUser}>Add</button>
            </div>
          </div>

          {/* Existing users */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h3 style={um.sectionTitle}>Existing Users</h3>
            {users.filter(u => u !== "admin").length === 0 && (
              <p style={{ fontSize: "0.82rem", color: "var(--text-3)", textAlign: "center", padding: "12px 0" }}>
                No users yet
              </p>
            )}
            {users.filter(u => u !== "admin").map((u) => {
              const r = getRestriction(u);
              const saving = savingUser === u;
              return (
                <div key={u} style={um.userCard}>
                  {/* Top row: name + delete */}
                  <div style={um.userTopRow}>
                    <div style={um.userNameWrap}>
                      <div style={um.avatar}>{u[0]?.toUpperCase()}</div>
                      <span style={um.userName}>{u}</span>
                    </div>
                    <button onClick={() => deleteUser(u)} style={um.deleteBtn}>
                      <svg viewBox="0 0 20 20" fill="none" width="13" height="13">
                        <path d="M5 6h10M8 6V4h4v2M7 9v6M10 9v6M13 9v6M6 6l.75 10h6.5L14 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      Delete
                    </button>
                  </div>

                  {/* Restriction toggle */}
                  <div style={um.restrictionRow}>
                    <button
                      style={{
                        ...um.toggle,
                        background: r.enabled ? "var(--accent)" : "rgba(128,128,128,0.18)",
                      }}
                      onClick={() => toggleEnabled(u)}
                      disabled={saving}
                      title={r.enabled ? "Disable access restriction" : "Enable access restriction"}
                    >
                      <span style={{
                        ...um.toggleKnob,
                        transform: r.enabled ? "translateX(16px)" : "translateX(0px)",
                      }} />
                    </button>
                    <span style={um.restrictionLabel}>
                      {r.enabled ? "Restricted access — allowed on:" : "No access restriction"}
                    </span>
                    {r.enabled && r.allowed_days.length > 0 && (
                      <button style={um.clearBtn} onClick={() => clearRestriction(u)} disabled={saving}>
                        Clear
                      </button>
                    )}
                  </div>

                  {/* Day picker — only when enabled */}
                  {r.enabled && (
                    <div style={um.dayRow}>
                      {WEEKDAYS.map((label, idx) => {
                        const active = r.allowed_days.includes(idx);
                        return (
                          <button
                            key={idx}
                            style={{
                              ...um.dayChip,
                              background: active ? "var(--accent-bg)" : "transparent",
                              border: active ? "1px solid var(--accent-border)" : "1px solid var(--glass-border)",
                              color: active ? "var(--accent)" : "var(--text-3)",
                              fontWeight: active ? 700 : 500,
                              opacity: saving ? 0.6 : 1,
                            }}
                            onClick={() => toggleDay(u, idx)}
                            disabled={saving}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── User Manager Styles ─────────────────────────────────── */
const um = {
  sectionTitle: { fontSize: "0.86rem", fontWeight: 600, color: "var(--text-1)" },
  userCard: {
    display: "flex", flexDirection: "column", gap: 10,
    padding: "12px 14px", borderRadius: 14,
    background: "var(--glass-bg)",
    border: "1px solid var(--glass-border)",
  },
  userTopRow: {
    display: "flex", alignItems: "center", justifyContent: "space-between",
  },
  userNameWrap: {
    display: "flex", alignItems: "center", gap: 9,
  },
  avatar: {
    width: 26, height: 26, borderRadius: "50%",
    background: "var(--accent-bg)", border: "1px solid var(--accent-border)",
    color: "var(--accent)", fontSize: "0.7rem", fontWeight: 700,
    display: "flex", alignItems: "center", justifyContent: "center",
    flexShrink: 0,
  },
  userName: { fontSize: "0.9rem", fontWeight: 600, color: "var(--text-1)" },
  deleteBtn: {
    display: "flex", alignItems: "center", gap: 5,
    background: "rgba(255,107,107,0.1)",
    border: "1px solid rgba(255,107,107,0.3)",
    borderRadius: 8, padding: "5px 10px",
    color: "var(--error)", cursor: "pointer",
    fontSize: "0.76rem", fontWeight: 600, fontFamily: "inherit",
  },
  restrictionRow: {
    display: "flex", alignItems: "center", gap: 10,
    paddingTop: 8, borderTop: "1px solid var(--glass-border)",
    flexWrap: "wrap",
  },
  toggle: {
    width: 34, height: 18, borderRadius: 999,
    border: "none", cursor: "pointer", position: "relative",
    padding: 0, transition: "background 0.2s", flexShrink: 0,
  },
  toggleKnob: {
    position: "absolute", top: 2, left: 2,
    width: 14, height: 14, borderRadius: "50%",
    background: "#fff",
    boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
    transition: "transform 0.2s",
  },
  restrictionLabel: {
    fontSize: "0.78rem", color: "var(--text-2)", fontWeight: 500, flex: 1,
  },
  clearBtn: {
    background: "transparent",
    border: "1px solid var(--glass-border)",
    borderRadius: 8, padding: "3px 10px",
    color: "var(--text-3)", cursor: "pointer",
    fontSize: "0.72rem", fontWeight: 600, fontFamily: "inherit",
  },
  dayRow: {
    display: "flex", gap: 6, flexWrap: "wrap",
    paddingTop: 4,
  },
  dayChip: {
    padding: "5px 12px", borderRadius: 999,
    cursor: "pointer", fontSize: "0.76rem", fontFamily: "inherit",
    transition: "all 0.15s",
  },
};

/* ── Modal: Activity Log ─────────────────────────────────── */
function ActivityLogModal({ onClose }) {
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
      fetch("/api/activity-log")
        .then((r) => r.json())
        .then((d) => {
          // API returns { activities: [...] } — map to the shape ActivityLogModal renders
          const raw = d.activities || d.activity || [];
          setActivity(raw.map((e) => ({
            ts:     (e.timestamp || e.ts || "").replace("T", " ").slice(0, 19),
            user:   e.username   || e.user   || "—",
            ip:     e.ip_address || e.ip     || "—",
            device: e.device_info
              ? `${e.device_info.browser || ""} · ${e.device_info.os || ""} · ${e.device_info.device_type || ""}`
              : (e.device || "—"),
            action: e.success === false ? "failed" : (e.action || "login"),
          })));
        })
        .catch((err) => console.error("[ActivityLogModal]", err))
        .finally(() => setLoading(false));
    }, []);

  function timeAgo(ts) {
    const s = Math.floor((Date.now() - new Date(ts)) / 1000);
    if (s < 60) return s + "s ago";
    if (s < 3600) return Math.floor(s / 60) + "m ago";
    if (s < 86400) return Math.floor(s / 3600) + "h ago";
    return Math.floor(s / 86400) + "d ago";
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="glass-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Login Activity Log</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: "0.82rem", color: "var(--text-3)" }}>Device Connection History</p>
          {loading && <div style={{ display: "flex", justifyContent: "center", padding: 24 }}><div className="loading-spinner" /></div>}
          {!loading && activity.length === 0 && <p style={{ color: "var(--text-3)", fontSize: "0.86rem", textAlign: "center", padding: 24 }}>No activity recorded yet</p>}
          {activity.map((a, i) => (
            <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 0", borderBottom: "1px solid var(--glass-border)" }}>
              <div style={{
                width: 8, height: 8, borderRadius: "50%",
                background: a.action === "failed" ? "var(--error)" : "#4dd9ac",
                marginTop: 5, flexShrink: 0,
                boxShadow: `0 0 6px ${a.action === "failed" ? "rgba(255,107,107,0.5)" : "rgba(77,217,172,0.5)"}`,
              }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: "0.84rem", fontWeight: 600, color: "var(--text-1)" }}>
                  {a.user} <span style={{ fontWeight: 400, color: "var(--text-3)" }}>
                    {a.action === "failed" ? "failed to log in" : `logged in (${a.action})`}
                  </span>
                </div>
                <div style={{ fontSize: "0.74rem", color: "var(--text-3)", marginTop: 2, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                  {a.device} · {a.ip}
                </div>
              </div>
              <div style={{ fontSize: "0.72rem", color: "var(--text-3)", whiteSpace: "nowrap", flexShrink: 0, marginTop: 2 }}>
                {timeAgo(a.ts)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── Random Photos Widget ────────────────────────────────── */
const RANDOM_COUNTS = [10, 20, 30, 40, 50];

function FolderSourceModal({ folderTree, selectedFolders, onChange, onClose }) {
  const [browsePath, setBrowsePath]         = useState("");
  const [localSelected, setLocalSelected]   = useState(selectedFolders);
  const isAll = localSelected.includes("__all__");

  function getChildren(path) {
    if (!path) return folderTree || [];
    let nodes = folderTree || [];
    for (const part of path.split("/")) {
      const found = nodes.find((n) => n.name === part);
      if (!found) return [];
      nodes = found.children || [];
    }
    return nodes;
  }

  function toggleAll() { setLocalSelected(["__all__"]); }
  function toggleFolder(path) {
    if (isAll) { setLocalSelected([path]); return; }
    const has  = localSelected.includes(path);
    const next = has ? localSelected.filter((p) => p !== path) : [...localSelected, path];
    setLocalSelected(next.length ? next : ["__all__"]);
  }

  // Only fetch a new batch of photos once, when the picker actually closes —
  // not on every individual checkbox click, which would fire one network
  // request per folder selected instead of one for the whole selection.
  function applyAndClose() {
    const changed = localSelected.length !== selectedFolders.length ||
      localSelected.some((f) => !selectedFolders.includes(f));
    if (changed) onChange(localSelected);
    onClose();
  }

  const children = getChildren(browsePath);
  const crumbs   = browsePath ? browsePath.split("/") : [];

  return (
    <div className="modal-overlay" onClick={applyAndClose}>
      <div className="glass-modal" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Photo Source</h2>
          <button className="modal-close" onClick={applyAndClose}>✕</button>
        </div>
        <div className="modal-body">
          {/* All folders — quick toggle, same semantics as before */}
          <button style={fsm.allRow} onClick={toggleAll}>
            <span style={{ ...fsm.checkbox, ...(isAll ? fsm.checkboxActive : null) }}>
              {isAll && <CheckMark />}
            </span>
            <span style={{ fontWeight: 600, color: isAll ? "var(--accent)" : "var(--text-1)" }}>
              All folders
            </span>
          </button>

          {/* Breadcrumb trail — browse in to see subfolders */}
          <div style={fm.breadcrumb}>
            <button style={fm.crumbBtn} onClick={() => setBrowsePath("")}>
              <svg viewBox="0 0 20 20" fill="none" width="13" height="13">
                <path d="M3 9.5L10 4l7 5.5M5 8v7a1 1 0 001 1h8a1 1 0 001-1V8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Home
            </button>
            {crumbs.map((c, i) => (
              <span key={i} style={fm.crumbGroup}>
                <span style={fm.crumbSep}>/</span>
                <button style={fm.crumbBtn} onClick={() => setBrowsePath(crumbs.slice(0, i + 1).join("/"))}>
                  {c}
                </button>
              </span>
            ))}
          </div>

          {/* Folder tiles — click the checkbox to select as a source,
              click the folder itself to browse into its subfolders */}
          <div style={fm.folderGrid} className="fm-folder-grid">
            {children.length === 0 && (
              <div style={fm.emptyNote}>No subfolders here</div>
            )}
            {children.map((node) => {
              const path    = browsePath ? `${browsePath}/${node.name}` : node.name;
              const checked = !isAll && localSelected.includes(path);
              const isShared = !browsePath && node.name === "shared";
              return (
                <div key={node.name} style={{ ...fsm.tile, ...(isShared ? fm.folderTileShared : null) }}>
                  <button
                    style={{ ...fsm.checkbox, ...(checked ? fsm.checkboxActive : null), ...fsm.tileCheckbox }}
                    onClick={() => toggleFolder(path)}
                    title={checked ? "Remove from selection" : "Add as photo source"}
                  >
                    {checked && <CheckMark />}
                  </button>
                  <button
                    style={fsm.tileOpen}
                    onClick={() => setBrowsePath(path)}
                    title={`Open ${node.name}`}
                  >
                    <svg viewBox="0 0 48 40" fill="none" width="30" height="25">
                      <path
                        d="M2 8a4 4 0 014-4h12l4 4h20a4 4 0 014 4v22a4 4 0 01-4 4H6a4 4 0 01-4-4V8z"
                        fill={isShared ? "var(--folder-shared-fill)" : "var(--folder-fill)"}
                        stroke={isShared ? "var(--folder-shared-stroke)" : "var(--folder-stroke)"} strokeWidth="1.4"
                      />
                    </svg>
                    <span style={fm.folderTileName}>{node.name}</span>
                  </button>
                </div>
              );
            })}
          </div>

          <button className="glass-btn-primary" onClick={applyAndClose}>Done</button>
        </div>
      </div>
    </div>
  );
}

const CheckMark = () => (
  <svg viewBox="0 0 16 16" fill="none" width="11" height="11">
    <path d="M3 8l3 3 7-7" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const fsm = {
  allRow: {
    display: "flex", alignItems: "center", gap: 8,
    padding: "10px 12px",
    background: "var(--glass-bg)", border: "1px solid var(--glass-border)",
    cursor: "pointer", fontFamily: "inherit", fontSize: "0.86rem",
    width: "100%", textAlign: "left",
  },
  checkbox: {
    width: 16, height: 16, borderRadius: 4, flexShrink: 0,
    border: "1.5px solid var(--text-3)",
    background: "transparent",
    display: "flex", alignItems: "center", justifyContent: "center",
  },
  checkboxActive: {
    border: "1.5px solid var(--accent)",
    background: "var(--accent-bg)",
  },
  tile: {
    position: "relative",
    display: "flex", flexDirection: "column", alignItems: "center",
    background: "var(--glass-bg)", border: "1px solid var(--glass-border)",
  },
  tileCheckbox: {
    position: "absolute", top: 6, left: 6, zIndex: 2,
    background: "var(--bg-mid)",
  },
  tileOpen: {
    width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
    padding: "10px 6px",
    background: "transparent", border: "none",
    cursor: "pointer", fontFamily: "inherit",
  },
};

/* ── Starred Grid View ──────────────────────────────────── */
function StarredGridView({
  photos, loading, starredSet, onToggleStar, onOpenLightbox, onAddToAlbum,
  suggestions, onCreateFromSuggestion, onDismissSuggestion,
}) {
  const [ctxMenu, setCtxMenu] = useState(null);
  const [creatingFolder, setCreatingFolder] = useState(null); // folder currently being turned into an album
  const [selected, setSelected] = useState(new Set());
  const [selectionMode, setSelectionMode] = useState(false);
  const [sort, setSort] = useState("original");
  const [layout, setLayout] = useState(() => {
    try {
      return localStorage.getItem("mv-starred-layout") === "masonry" ? "masonry" : "grid";
    } catch {
      return "grid";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("mv-starred-layout", layout);
    } catch {
      // Keep the current-session layout when storage is unavailable.
    }
  }, [layout]);

  useEffect(() => {
    setSelected(new Set());
    setSelectionMode(false);
  }, [photos]);

  const sortedPhotos = useMemo(() => {
    const next = [...photos];
    if (sort === "name") {
      next.sort((a, b) => mediaPathFromUrl(a).localeCompare(mediaPathFromUrl(b)));
    }
    return next;
  }, [photos, sort]);

  function relPathOf(url) {
    return mediaPathFromUrl(url);
  }

  async function handleCreate(sugg) {
    setCreatingFolder(sugg.folder);
    try {
      await onCreateFromSuggestion(sugg);
    } finally {
      setCreatingFolder(null);
    }

    function toggleSelected(url) {
      setSelected((previous) => {
        const next = new Set(previous);
        if (next.has(url)) next.delete(url);
        else next.add(url);
        return next;
      });
    }

    async function removeSelected() {
      for (const url of selected) await onToggleStar(relPathOf(url));
      setSelected(new Set());
      setSelectionMode(false);
    }

    function addSelectedToAlbum() {
      onAddToAlbum([...selected].map(relPathOf));
      setSelected(new Set());
      setSelectionMode(false);
    }

    function handleTouchSelectionStart(url) {
      setSelectionMode(true);
      setSelected((previous) => {
        const next = new Set(previous);
        next.add(url);
        return next;
      });
    }

    function handleTouchSelectionMove(x, y) {
      const target = document.elementFromPoint(x, y)?.closest("[data-media-file]");
      if (!target?.dataset.mediaFile) return;
      setSelected((previous) => {
        const next = new Set(previous);
        next.add(target.dataset.mediaFile);
        return next;
      });
    }
  }

  return (
    <div>
      {suggestions?.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
          {suggestions.map((sugg) => (
            <div key={sugg.folder} style={sv.suggestionCard}>
              <span style={sv.suggestionIcon}>✨</span>
              <span style={sv.suggestionText}>
                You starred {sugg.count} photos from <strong>{sugg.folder.split("/").pop()}</strong> this week — want to make an album?
              </span>
              <button
                className="glass-btn-accent"
                style={{ flexShrink: 0 }}
                onClick={() => handleCreate(sugg)}
                disabled={creatingFolder === sugg.folder}
              >
                {creatingFolder === sugg.folder ? "Creating…" : "Create Album"}
              </button>
              <button style={sv.suggestionDismiss} onClick={() => onDismissSuggestion(sugg.folder)} title="Dismiss">✕</button>
            </div>
          ))}
        </div>
      )}

      <div style={sv.header}>
        <div>
          <h2 style={sv.title}>Starred</h2>
          <span style={sv.count}>{photos.length} photo{photos.length !== 1 ? "s" : ""}</span>
        </div>
        <div style={sv.controls}>
          <select
            aria-label="Sort starred media"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            style={sv.select}
          >
            <option value="original">Original order</option>
            <option value="name">Filename</option>
          </select>
          <div style={sv.layoutSwitcher}>
            <button
              type="button"
              aria-pressed={layout === "grid"}
              onClick={() => setLayout("grid")}
              style={{ ...sv.layoutBtn, ...(layout === "grid" ? sv.layoutBtnActive : {}) }}
            >
              Grid
            </button>
            <button
              type="button"
              aria-pressed={layout === "masonry"}
              onClick={() => setLayout("masonry")}
              style={{ ...sv.layoutBtn, ...(layout === "masonry" ? sv.layoutBtnActive : {}) }}
            >
              Masonry
            </button>
          </div>
          <button
            type="button"
            className="glass-btn-accent"
            aria-pressed={selectionMode}
            onClick={() => {
              setSelectionMode((active) => !active);
              setSelected(new Set());
            }}
          >
            {selectionMode ? "Done" : "Select"}
          </button>
        </div>
      </div>

      {selected.size > 0 && (
        <div style={sv.bulkBar}>
          <span>{selected.size} selected</span>
          <button type="button" className="glass-btn-accent" onClick={addSelectedToAlbum}>Add to album</button>
          <button type="button" className="glass-btn-accent" onClick={removeSelected}>Remove from Starred</button>
          <button type="button" style={sv.clearBtn} onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      {loading && (
        <div style={gs.loadingState}>
          <div className="loading-spinner" />
          <span style={{ color: "var(--text-3)", fontSize: "0.9rem" }}>Loading…</span>
        </div>
      )}

      {!loading && photos.length === 0 && (
        <div style={gs.emptyState}>
          <div style={{ fontSize: "2.5rem" }}>★</div>
          <p style={{ color: "var(--text-3)", fontSize: "0.9rem" }}>
            No starred photos yet — tap the star on any photo to add it here.
          </p>
        </div>
      )}

      <main style={layout === "masonry" ? gs.masonryGrid : gs.grid}>
        {sortedPhotos.map((url) => {
          const relPath  = relPathOf(url);
          const filename = relPath.split("/").pop();
          const isVideo  = /\.(mp4|webm|mkv)$/i.test(url);
          return (
            <div key={url} data-media-file={url} style={{ position: "relative", breakInside: "avoid" }}>
              <MediaCard
                src={url} filename={filename} isVideo={isVideo}
                selected={selected.has(url)}
                starred={starredSet.has(relPath)}
                onToggleStar={() => onToggleStar(relPath)}
                onLightbox={() => {
                  if (selectionMode) toggleSelected(url);
                  else onOpenLightbox(photos.indexOf(url));
                }}
                onContextMenu={(x, y) => setCtxMenu({ x, y, relPath })}
                layout={layout}
                onLongPressStart={() => handleTouchSelectionStart(url)}
                onTouchSelectionMove={handleTouchSelectionMove}
              />
            </div>
          );
        })}
      </main>

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x} y={ctxMenu.y}
          onClose={() => setCtxMenu(null)}
          items={[
            {
              label: "Add to Album",
              icon: (
                <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
                  <path d="M3 6a1 1 0 011-1h4l1.5 2H16a1 1 0 011 1v7a1 1 0 01-1 1H4a1 1 0 01-1-1V6z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                </svg>
              ),
              action: () => onAddToAlbum(ctxMenu.relPath),
            },
            {
              label: "Remove from Starred",
              icon: (
                <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
                  <path d="M10 2.5l2.35 4.76 5.25.76-3.8 3.7.9 5.23L10 14.5l-4.7 2.45.9-5.23-3.8-3.7 5.25-.76z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                </svg>
              ),
              action: () => onToggleStar(ctxMenu.relPath),
              danger: true,
            },
          ]}
        />
      )}
    </div>
  );
}

/* ── Albums List View ──────────────────────────────────── */
function AlbumsGridView({ albums, loading, onOpen, onCreated, onDeleted }) {
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName]       = useState("");
  const [creating, setCreating]     = useState(false);
  const [error, setError]           = useState("");

  async function createAlbum() {
    const name = newName.trim();
    if (!name) return;
    setCreating(true); setError("");
    try {
      const res = await fetch("/api/albums", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (res.ok) {
        setShowCreate(false); setNewName("");
        onCreated();
      } else {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to create album");
      }
    } finally {
      setCreating(false);
    }
  }

  async function deleteAlbum(id, e) {
    e.stopPropagation();
    if (!confirm("Delete this album? The photos inside it are not deleted — only the grouping.")) return;
    await fetch(`/api/albums/${id}`, { method: "DELETE" });
    onDeleted();
  }

  return (
    <div>
      <div style={sv.header}>
        <div>
          <h2 style={sv.title}>Albums</h2>
          <span style={sv.count}>Cross-folder collections that keep your original media in place.</span>
        </div>
        <button className="glass-btn-accent" onClick={() => setShowCreate(true)}>+ New Album</button>
      </div>

      {loading && (
        <div style={gs.loadingState}>
          <div className="loading-spinner" />
          <span style={{ color: "var(--text-3)", fontSize: "0.9rem" }}>Loading…</span>
        </div>
      )}

      {!loading && albums.length === 0 && (
        <div style={gs.emptyState}>
          <div style={{ fontSize: "2.5rem" }}>🗂</div>
          <p style={{ color: "var(--text-3)", fontSize: "0.9rem" }}>
            No albums yet — group photos from anywhere in your library without moving the files.
          </p>
        </div>
      )}

      <main style={{ ...gs.grid, gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
        {albums.map((a) => (
          <div key={a.id} style={av.tile} onClick={() => onOpen(a.id)}>
            <div style={av.cover}>
              {a.cover ? (
                <img src={a.cover} loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover" }} alt="" />
              ) : (
                <svg viewBox="0 0 48 40" fill="none" width="40" height="34">
                  <path
                    d="M2 8a4 4 0 014-4h12l4 4h20a4 4 0 014 4v22a4 4 0 01-4 4H6a4 4 0 01-4-4V8z"
                    fill="var(--folder-fill)" stroke="var(--folder-stroke)" strokeWidth="1.4"
                  />
                </svg>
              )}
            </div>
            <div style={av.meta}>
              <span style={av.name}>{a.name}</span>
              <span style={av.count}>{a.count} photo{a.count !== 1 ? "s" : ""}</span>
            </div>
            <button style={av.deleteBtn} onClick={(e) => deleteAlbum(a.id, e)} title="Delete album">✕</button>
          </div>
        ))}
      </main>

      {showCreate && (
        <div className="modal-overlay" onClick={() => setShowCreate(false)}>
          <div className="glass-modal" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>New Album</h2>
              <button className="modal-close" onClick={() => setShowCreate(false)}>✕</button>
            </div>
            <div className="modal-body">
              {error && <div className="error-pill">{error}</div>}
              <input
                className="glass-input" placeholder="Album name" value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && createAlbum()}
                autoFocus
              />
              <button className="glass-btn-primary" onClick={createAlbum} disabled={creating || !newName.trim()}>
                {creating ? "Creating…" : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Single Album View ─────────────────────────────────── */
function AlbumDetailGridView({ album, loading, starredSet, onToggleStar, onOpenLightbox, onRemovePhoto, onSetCover, onReorder, onBack }) {
  const [ctxMenu, setCtxMenu] = useState(null);
  const [localOrder, setLocalOrder] = useState([]); // photo URLs, optimistic drag order
  const dragFrom = useRef(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);

  function relPathOf(url) {
    return mediaPathFromUrl(url);
  }

  // Keep local drag order in sync whenever the album's real photo list changes
  useEffect(() => {
    setLocalOrder(album?.photos || []);
  }, [album?.photos]);

  function handleDrop(dropIdx) {
    if (dragFrom.current === null || dragFrom.current === dropIdx) {
      dragFrom.current = null; setDragOverIdx(null);
      return;
    }
    const next = [...localOrder];
    const [moved] = next.splice(dragFrom.current, 1);
    next.splice(dropIdx, 0, moved);
    setLocalOrder(next);
    dragFrom.current = null; setDragOverIdx(null);
    onReorder(next.map(relPathOf));
  }

  if (loading || !album) {
    return (
      <div style={gs.loadingState}>
        <div className="loading-spinner" />
        <span style={{ color: "var(--text-3)", fontSize: "0.9rem" }}>Loading…</span>
      </div>
    );
  }

  return (
    <div>
      <div className="back-bar" style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 0" }}>
        <button style={gs.backBtn} className="back-btn" onClick={onBack}>
          <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
            <path d="M13 5l-5 5 5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Albums
        </button>
      </div>

      <div style={sv.header}>
        <h2 style={sv.title}>{album.name}</h2>
        <span style={sv.count}>{album.photos.length} photo{album.photos.length !== 1 ? "s" : ""}</span>
      </div>

      {album.photos.length === 0 && (
        <div style={gs.emptyState}>
          <div style={{ fontSize: "2.5rem" }}>🗂</div>
          <p style={{ color: "var(--text-3)", fontSize: "0.9rem" }}>
            Empty — right-click any photo anywhere in your library and choose "Add to Album."
          </p>
        </div>
      )}

      {album.photos.length > 1 && (
        <p style={{ fontSize: "0.74rem", color: "var(--text-3)", margin: "0 0 8px" }}>
          Drag photos to reorder them.
        </p>
      )}

      <main style={gs.grid}>
        {localOrder.map((url, i) => {
          const relPath  = relPathOf(url);
          const filename = relPath.split("/").pop();
          const isVideo  = /\.(mp4|webm|mkv)$/i.test(url);
          const isCover  = album.cover === url;
          return (
            <div
              key={url}
              style={{
                position: "relative",
                opacity: dragFrom.current === i ? 0.4 : 1,
                outline: dragOverIdx === i ? "2px dashed var(--accent)" : "none",
                outlineOffset: 2,
              }}
              draggable
              onDragStart={() => { dragFrom.current = i; }}
              onDragOver={(e) => { e.preventDefault(); setDragOverIdx(i); }}
              onDragLeave={() => setDragOverIdx((cur) => (cur === i ? null : cur))}
              onDrop={(e) => { e.preventDefault(); handleDrop(i); }}
              onDragEnd={() => { dragFrom.current = null; setDragOverIdx(null); }}
            >
              <MediaCard
                src={url} filename={filename} isVideo={isVideo}
                selected={false}
                starred={starredSet.has(relPath)}
                onToggleStar={() => onToggleStar(relPath)}
                onLightbox={() => onOpenLightbox(i)}
                onContextMenu={(x, y) => setCtxMenu({ x, y, relPath, url })}
              />
              {isCover && <span style={av.coverBadge}>Cover</span>}
            </div>
          );
        })}
      </main>

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x} y={ctxMenu.y}
          onClose={() => setCtxMenu(null)}
          items={[
            {
              label: "Set as Cover",
              icon: (
                <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
                  <rect x="3" y="3" width="14" height="14" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M3 13l4-4 3 3 2-2 5 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ),
              action: () => onSetCover(ctxMenu.relPath),
            },
            {
              label: "Remove from Album",
              icon: (
                <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
                  <path d="M5 10h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              ),
              action: () => onRemovePhoto(ctxMenu.relPath),
              danger: true,
            },
          ]}
        />
      )}
    </div>
  );
}

/* ── Add-to-Album Picker ───────────────────────────────── */
function AlbumPickerModal({ paths, onClose }) {
  const [albums, setAlbums]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [addedTo, setAddedTo] = useState(new Set());
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError]     = useState("");

  useEffect(() => {
    fetch("/api/albums")
      .then((r) => r.json())
      .then((d) => { setAlbums(d.albums || []); setLoading(false); });
  }, []);

  async function addTo(albumId) {
    setError("");
    try {
      const res = await fetch(`/api/albums/${albumId}/photos/add`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paths }),
      });
      if (res.ok) {
        setAddedTo((prev) => new Set(prev).add(albumId));
      } else {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to add");
      }
    } catch {
      setError("Network error");
    }
  }

  async function createAndAdd() {
    const name = newName.trim();
    if (!name) return;
    setCreating(true); setError("");
    try {
      const res = await fetch("/api/albums", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (res.ok) {
        const album = await res.json();
        setAlbums((prev) => [album, ...prev]);
        setNewName("");
        await addTo(album.id);
      } else {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to create album");
      }
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="glass-modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Add {paths.length > 1 ? `${paths.length} Photos` : "Photo"} to Album</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          {error && <div className="error-pill">{error}</div>}

          <div style={{ display: "flex", gap: 8 }}>
            <input
              className="glass-input" placeholder="New album name" value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && createAndAdd()}
            />
            <button className="glass-btn-accent" onClick={createAndAdd} disabled={creating || !newName.trim()}>
              {creating ? "…" : "Create"}
            </button>
          </div>

          {loading && (
            <div style={{ display: "flex", justifyContent: "center", padding: 20 }}>
              <div className="loading-spinner" />
            </div>
          )}

          {!loading && albums.length === 0 && (
            <p style={{ fontSize: "0.84rem", color: "var(--text-3)", textAlign: "center", padding: "12px 0" }}>
              No albums yet — create one above.
            </p>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 260, overflowY: "auto" }}>
            {albums.map((a) => {
              const added = addedTo.has(a.id);
              return (
                <button
                  key={a.id}
                  style={{
                    display: "flex", alignItems: "center", gap: 10,
                    padding: "10px 12px",
                    background: added ? "var(--accent-bg)" : "var(--glass-bg)",
                    border: "1px solid var(--glass-border)",
                    cursor: added ? "default" : "pointer",
                    fontFamily: "inherit", textAlign: "left",
                  }}
                  onClick={() => !added && addTo(a.id)}
                  disabled={added}
                >
                  <span style={{ flex: 1, fontSize: "0.86rem", fontWeight: 600, color: added ? "var(--accent)" : "var(--text-1)" }}>
                    {a.name}
                  </span>
                  <span style={{ fontSize: "0.74rem", color: "var(--text-3)" }}>{a.count} photo{a.count !== 1 ? "s" : ""}</span>
                  {added && <CheckMark />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

const sv = {
  header: {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    padding: "10px 2px 14px", flexWrap: "wrap", gap: 10,
  },
  title: { fontSize: "1.1rem", fontWeight: 700, color: "var(--text-1)", margin: 0 },
  count: { fontSize: "0.82rem", color: "var(--text-3)" },
  controls: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  select: {
    minHeight: 44,
    padding: "0 12px",
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text)",
  },
  layoutSwitcher: {
    display: "inline-flex",
    padding: 3,
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
  },
  layoutBtn: {
    minHeight: 38,
    padding: "0 10px",
    background: "transparent",
    border: "none",
    borderRadius: "var(--radius-sm)",
    color: "var(--color-text-secondary)",
    cursor: "pointer",
  },
  layoutBtnActive: {
    background: "var(--color-surface)",
    color: "var(--color-text)",
  },
  bulkBar: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "10px 0",
    flexWrap: "wrap",
  },
  clearBtn: {
    minHeight: 44,
    padding: "0 12px",
    background: "transparent",
    border: "none",
    color: "var(--color-text-secondary)",
    cursor: "pointer",
  },
  suggestionCard: {
    display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap",
    background: "var(--accent-bg)", border: "1px solid var(--accent-border)",
    padding: "10px 14px",
  },
  suggestionIcon: { fontSize: "1.1rem", flexShrink: 0 },
  suggestionText: { flex: 1, fontSize: "0.84rem", color: "var(--text-1)", minWidth: 180 },
  suggestionDismiss: {
    background: "transparent", border: "none", cursor: "pointer",
    color: "var(--text-3)", fontSize: "0.8rem", flexShrink: 0, padding: "2px 4px",
  },
};

const av = {
  tile: {
    position: "relative",
    display: "flex", flexDirection: "column",
    background: "var(--color-surface)", border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-lg)", cursor: "pointer", overflow: "hidden",
    boxShadow: "var(--shadow-sm)",
  },
  cover: {
    aspectRatio: "4 / 3", width: "100%",
    background: "var(--color-elevated)",
    display: "flex", alignItems: "center", justifyContent: "center",
  },
  meta: { padding: "14px", display: "flex", flexDirection: "column", gap: 4 },
  name: {
    fontSize: "0.96rem", fontWeight: 650, color: "var(--color-text)",
    overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis",
  },
  count: { fontSize: "0.72rem", color: "var(--text-3)" },
  deleteBtn: {
    position: "absolute", top: 6, right: 6,
    width: 22, height: 22,
    background: "rgba(0,0,0,0.5)", color: "#fff",
    border: "none", cursor: "pointer", fontSize: "0.7rem",
    display: "flex", alignItems: "center", justifyContent: "center",
  },
  coverBadge: {
    position: "absolute", bottom: 6, left: 6,
    background: "rgba(0,0,0,0.65)", color: "#f5cb5c",
    fontSize: "0.65rem", fontWeight: 700, textTransform: "uppercase",
    letterSpacing: "0.04em", padding: "2px 6px",
    pointerEvents: "none",
  },
};

/* ── Continue Watching Widget ──────────────────────────── */
function ContinueWatchingWidget({ videos, loading, onOpen, onRemove }) {
  function fmtTime(secs) {
    if (!secs || !isFinite(secs)) return "0:00";
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  }

  if (!loading && videos.length === 0) return null;

  return (
    <div style={rw.wrap} className="glass-card">
      <div style={rw.header}>
        <div style={rw.titleRow}>
          <svg viewBox="0 0 20 20" fill="none" width="15" height="15" style={{ color: "var(--accent)", flexShrink: 0 }}>
            <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.3" />
            <path d="M8 7l5 3-5 3V7z" fill="currentColor" />
          </svg>
          <span style={rw.title}>Continue Watching</span>
        </div>
      </div>

      {loading && (
        <div style={{ display: "flex", justifyContent: "center", padding: "24px 0" }}>
          <div className="loading-spinner" />
        </div>
      )}

      {!loading && (
        <div style={cw.grid}>
          {videos.map((v, i) => {
            const pct = v.duration > 0 ? Math.min(100, (v.position / v.duration) * 100) : 0;
            return (
              <div key={v.path} style={cw.tile} onClick={() => onOpen(i)}>
                <video src={v.path} preload="metadata" muted style={cw.thumb} />
                <div style={cw.playOverlay}>
                  <svg viewBox="0 0 24 24" fill="none" width="26" height="26">
                    <circle cx="12" cy="12" r="11" fill="rgba(0,0,0,0.45)" />
                    <polygon points="10,8 17,12 10,16" fill="#fff" />
                  </svg>
                </div>
                <button
                  style={cw.removeBtn}
                  onClick={(e) => { e.stopPropagation(); onRemove(mediaPathFromUrl(v.path)); }}
                  title="Remove from Continue Watching"
                >✕</button>
                <div style={cw.progressTrack}>
                  <div style={{ ...cw.progressFill, width: `${pct}%` }} />
                </div>
                <div style={cw.timeLabel}>{fmtTime(v.position)} / {fmtTime(v.duration)}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const cw = {
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
    gap: 10, padding: 12,
  },
  tile: {
    position: "relative", cursor: "pointer",
    background: "#000", border: "1px solid var(--glass-border)",
    aspectRatio: "16 / 10", overflow: "hidden",
  },
  thumb: { width: "100%", height: "100%", objectFit: "cover", display: "block", pointerEvents: "none" },
  playOverlay: {
    position: "absolute", inset: 0,
    display: "flex", alignItems: "center", justifyContent: "center",
    pointerEvents: "none",
  },
  removeBtn: {
    position: "absolute", top: 4, right: 4,
    width: 20, height: 20,
    background: "rgba(0,0,0,0.55)", color: "#fff",
    border: "none", cursor: "pointer", fontSize: "0.62rem",
    display: "flex", alignItems: "center", justifyContent: "center",
  },
  progressTrack: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    height: 4, background: "rgba(255,255,255,0.25)",
  },
  progressFill: { height: "100%", background: "var(--accent)" },
  timeLabel: {
    position: "absolute", bottom: 8, right: 6,
    background: "rgba(0,0,0,0.6)", color: "#fff",
    fontSize: "0.64rem", fontWeight: 600, padding: "1px 5px",
  },
};

function RandomPhotosWidget({
  photos, count, available, onCountChange, onRefresh, loading, onPhotoClick,
  folderTree, selectedFolders, onFoldersChange,
  showFolderPicker, setShowFolderPicker,
  title = "Showcase", showFolderControl = true,
}) {
  const shortfall = typeof available === "number" && available < count;
  return (
    <div style={{ ...rw.wrap, position: "relative" }} className="glass-card rw-wrap-override">
      {/* Header */}
      <div style={rw.header}>
        <div style={rw.titleRow}>
          <svg viewBox="0 0 20 20" fill="none" width="15" height="15" style={{ color: "var(--accent)", flexShrink: 0 }}>
            <path d="M3 5a2 2 0 012-2h10a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V5z" stroke="currentColor" strokeWidth="1.3" />
            <path d="M3 13l4-4 3 3 2-2 5 5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" />
          </svg>
          <span style={rw.title}>{title}</span>
        </div>

        <div style={rw.controls}>
          {/* Count selector pills — options beyond what's available are disabled, not removed,
              so the user can still see what tiers exist without breaking the request. */}
          <div style={rw.pills}>
            {RANDOM_COUNTS.map((n) => {
              const disabled = typeof available === "number" && available < n;
              return (
                <button
                  key={n}
                  style={{
                    ...rw.pill,
                    background: n === count ? "var(--accent-bg)" : "transparent",
                    border: n === count ? "1px solid var(--accent-border)" : "1px solid var(--glass-border)",
                    color: disabled ? "var(--text-3)" : (n === count ? "var(--accent)" : "var(--text-3)"),
                    fontWeight: n === count ? 700 : 500,
                    opacity: disabled ? 0.4 : 1,
                    cursor: disabled ? "default" : "pointer",
                  }}
                  onClick={() => !disabled && onCountChange(n)}
                  disabled={disabled}
                  title={disabled ? `Only ${available} photo${available !== 1 ? "s" : ""} available` : undefined}
                >
                  {n}
                </button>
              );
            })}
          </div>

          {/* Refresh */}
          <button style={rw.refreshBtn} onClick={onRefresh} title="Shuffle" disabled={loading}>
            <svg
              viewBox="0 0 20 20" fill="none" width="13" height="13"
              style={{ animation: loading ? "rwSpin 0.7s linear infinite" : "none" }}
            >
              <path d="M4 4v5h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M16 16v-5h-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M4.93 9A7 7 0 0115.07 11M15.07 11A7 7 0 014.93 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            Shuffle
          </button>

          {/* Folder picker — opens the same Drive-style modal used for Move to */}
          {showFolderControl && (
            <>
              <button
                style={rw.refreshBtn}
                title="Choose folders"
                onClick={() => setShowFolderPicker(true)}
              >
                <svg viewBox="0 0 20 20" fill="none" width="13" height="13">
                  <path d="M2 6a2 2 0 012-2h3.586a1 1 0 01.707.293L9.414 5.5H16a2 2 0 012 2v7a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" stroke="currentColor" strokeWidth="1.4" />
                </svg>
                Folders
                {!selectedFolders.includes("__all__") && (
                  <span style={rw.folderBadge}>{selectedFolders.length}</span>
                )}
              </button>

              {showFolderPicker && (
                <FolderSourceModal
                  folderTree={folderTree}
                  selectedFolders={selectedFolders}
                  onChange={onFoldersChange}
                  onClose={() => setShowFolderPicker(false)}
                />
              )}
            </>
          )}
        </div>
      </div>

      {/* Shortfall note — shown when fewer photos exist than the selected tier */}
      {!loading && shortfall && photos.length > 0 && (
        <div style={rw.shortfallNote}>
          Only {available} photo{available !== 1 ? "s" : ""} available — showing all of them.
        </div>
      )}

      {/* Grid */}
      {loading && (
        <div style={rw.loadingRow}>
          <div className="loading-spinner" />
          <span style={{ fontSize: "0.82rem", color: "var(--text-3)" }}>Loading…</span>
        </div>
      )}

      {!loading && photos.length === 0 && (
        <div style={rw.empty}>No photos found</div>
      )}

      {!loading && photos.length > 0 && (
        <div style={rw.grid} className="rw-grid">
          {photos.map((url, i) => (
            <div
              key={i}
              style={rw.thumb}
              className="rw-thumb"
              onClick={() => onPhotoClick(i)}
              title="Click to view"
            >
              <img
                src={url}
                loading="lazy"
                decoding="async"
                alt=""
                style={rw.img}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function HomeDashboard({
  user,
  files,
  loading,
  mediaError,
  onRetry,
  albums,
  albumsLoading,
  albumsError,
  randomPhotos,
  randomCount,
  randomAvailable,
  randomLoading,
  randomError,
  randomFolders,
  onRandomCountChange,
  onRandomRefresh,
  onRandomPhoto,
  folderTree,
  showFolderPicker,
  setShowFolderPicker,
  onFoldersChange,
  continueWatching,
  continueWatchingLoading,
  onContinueOpen,
  onContinueRemove,
  onOpenMedia,
  onOpenAlbum,
  onOpenStarred,
  onNavigateShared,
  onBrowse,
}) {
  const mediaFiles = files.filter((file) => /\.(jpg|jpeg|png|gif|webp|mp4|webm|mkv)$/i.test(file));
  const featured = mediaFiles.slice(0, 4);
  const recent = mediaFiles.slice(0, 8);

  return (
    <div className="mv-home-dashboard">
      <style>{`
        .mv-home-dashboard { display: flex; flex-direction: column; gap: 28px; padding: 18px 0 8px; }
        .mv-home-heading { display: flex; align-items: end; justify-content: space-between; gap: 18px; }
        .mv-home-heading h2 { margin: 2px 0 0; font-family: var(--font-editorial); font-style: italic; font-weight: 400; font-size: clamp(2rem, 5vw, 3.25rem); line-height: 1; }
        .mv-home-heading p { margin: 8px 0 0; color: var(--color-text-secondary); }
        .mv-home-section { display: flex; flex-direction: column; gap: 12px; }
        .mv-home-section-header { display: flex; align-items: end; justify-content: space-between; gap: 12px; }
        .mv-home-section-header h3 { margin: 0; font-size: 1.05rem; }
        .mv-home-section-header p { margin: 3px 0 0; color: var(--color-text-secondary); font-size: .82rem; }
        .mv-home-featured-grid { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 10px; min-height: 330px; }
        .mv-home-featured-main { grid-row: span 2; }
        .mv-home-featured-side { min-height: 160px; }
        .mv-home-recent-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
        .mv-home-album-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
        .mv-home-quick-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
        @media (max-width: 1024px) {
          .mv-home-featured-grid { grid-template-columns: 2fr 1fr; min-height: 280px; }
          .mv-home-featured-side:last-child { display: none; }
          .mv-home-recent-grid, .mv-home-album-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        }
        @media (max-width: 767px) {
          .mv-home-dashboard { gap: 22px; padding-top: 10px; }
          .mv-home-heading { align-items: flex-start; flex-direction: column; }
          .mv-home-featured-grid { grid-template-columns: 1fr 1fr; min-height: 0; }
          .mv-home-featured-main { grid-column: 1 / -1; grid-row: auto; min-height: 260px; }
          .mv-home-featured-side { min-height: 130px; }
          .mv-home-featured-side:last-child { display: block; }
          .mv-home-recent-grid, .mv-home-album-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .mv-home-quick-grid { grid-template-columns: 1fr; }
        }
      `}</style>

      <div className="mv-home-heading">
        <div>
          <span style={{ color: "var(--color-text-secondary)", fontSize: "0.78rem", fontWeight: 650, letterSpacing: "0.08em", textTransform: "uppercase" }}>
            Personal library
          </span>
          <h2>Welcome back, {user || "friend"}.</h2>
          <p>Your memories, recently added media and favorite collections in one place.</p>
        </div>
        <button type="button" className="glass-btn-accent" onClick={onBrowse}>
          Browse full library
        </button>
      </div>

      {mediaError && (
        <div className="error-pill">
          <span>{mediaError}</span>
          <button type="button" className="glass-btn-accent" onClick={onRetry}>Retry</button>
        </div>
      )}

      {ENABLE_FEATURED_MEMORIES && (
      <section className="mv-home-section" aria-labelledby="featured-memories-heading">
        <div className="mv-home-section-header">
          <div>
            <h3 id="featured-memories-heading">Featured Memories</h3>
            <p>A quiet selection from your latest additions.</p>
          </div>
        </div>
        {loading && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 48 }}>
            <div className="loading-spinner" />
          </div>
        )}
        {!loading && featured.length === 0 && (
          <div className="glass-card" style={{ padding: 28, textAlign: "center", color: "var(--color-text-secondary)" }}>
            Add photos or videos to create your first featured memory.
          </div>
        )}
        {!loading && featured.length > 0 && (
          <div className="mv-home-featured-grid">
            {featured.map((file, index) => (
              <HomeMediaTile
                key={file}
                file={file}
                onOpen={() => onOpenMedia(file)}
                className={index === 0 ? "mv-home-featured-main" : "mv-home-featured-side"}
              />
            ))}
          </div>
        )}
      </section>
      )}

      <section className="mv-home-section" aria-labelledby="random-picks-heading">
        <div className="mv-home-section-header">
          <div>
            <h3 id="random-picks-heading">Random Picks</h3>
            <p>Shuffle a selection from all or chosen folders.</p>
          </div>
        </div>
        {randomError && <div className="error-pill">{randomError}</div>}
        <RandomPhotosWidget
          photos={randomPhotos}
          count={randomCount}
          available={randomAvailable}
          onCountChange={onRandomCountChange}
          onRefresh={onRandomRefresh}
          loading={randomLoading}
          onPhotoClick={onRandomPhoto}
          folderTree={folderTree}
          selectedFolders={randomFolders}
          onFoldersChange={onFoldersChange}
          showFolderPicker={showFolderPicker}
          setShowFolderPicker={setShowFolderPicker}
        />
      </section>

      {ENABLE_RECENTLY_ADDED && (
      <section className="mv-home-section" aria-labelledby="recent-media-heading">
        <div className="mv-home-section-header">
          <div>
            <h3 id="recent-media-heading">Recently Added</h3>
            <p>The latest media in your library.</p>
          </div>
          <button type="button" className="glass-btn-accent" onClick={onBrowse}>View all</button>
        </div>
        {!loading && recent.length === 0 && (
          <div className="glass-card" style={{ padding: 24, color: "var(--color-text-secondary)" }}>
            No recent media yet.
          </div>
        )}
        {!loading && recent.length > 0 && (
          <div className="mv-home-recent-grid">
            {recent.map((file) => (
              <HomeMediaTile key={file} file={file} onOpen={() => onOpenMedia(file)} />
            ))}
          </div>
        )}
      </section>
      )}

      <section className="mv-home-section" aria-labelledby="album-previews-heading">
        <div className="mv-home-section-header">
          <div>
            <h3 id="album-previews-heading">Album Previews</h3>
            <p>Cross-folder collections without duplicating media.</p>
          </div>
        </div>
        {albumsError && <div className="error-pill">{albumsError}</div>}
        {albumsLoading && <div className="loading-spinner" />}
        {!albumsLoading && albums.length === 0 && (
          <div className="glass-card" style={{ padding: 24, color: "var(--color-text-secondary)" }}>
            No albums yet.
          </div>
        )}
        {!albumsLoading && albums.length > 0 && (
          <div className="mv-home-album-grid">
            {albums.slice(0, 4).map((album) => (
              <button
                key={album.id}
                type="button"
                onClick={() => onOpenAlbum(album.id)}
                style={{
                  padding: 0,
                  overflow: "hidden",
                  background: "var(--color-surface)",
                  border: "1px solid var(--color-border)",
                  borderRadius: "var(--radius-lg)",
                  color: "var(--color-text)",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                <div style={{ aspectRatio: "4 / 3", background: "var(--color-elevated)" }}>
                  {album.cover ? (
                    <img src={album.cover} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--color-text-secondary)" }}>Album</div>
                  )}
                </div>
                <div style={{ padding: 12 }}>
                  <div style={{ fontWeight: 650 }}>{album.name}</div>
                  <div style={{ color: "var(--color-text-secondary)", fontSize: "0.78rem" }}>{album.count} media</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="mv-home-section" aria-labelledby="quick-access-heading">
        <div className="mv-home-section-header">
          <div>
            <h3 id="quick-access-heading">Quick Access</h3>
            <p>Jump to your favorite and shared media.</p>
          </div>
        </div>
        <div className="mv-home-quick-grid">
          <button type="button" onClick={onOpenStarred} style={homeQuickStyle}>Starred media</button>
          <button type="button" onClick={onNavigateShared} style={homeQuickStyle}>Shared folder</button>
        </div>
      </section>

      {(continueWatchingLoading || continueWatching.length > 0) && (
        <ContinueWatchingWidget
          videos={continueWatching}
          loading={continueWatchingLoading}
          onOpen={onContinueOpen}
          onRemove={onContinueRemove}
        />
      )}
    </div>
  );
}

function HomeMediaTile({ file, onOpen, className = "" }) {
  const isVideo = /\.(mp4|webm|mkv)$/i.test(file);
  return (
    <button
      type="button"
      className={className}
      onClick={onOpen}
      aria-label={`Open ${file}`}
      style={{
        position: "relative",
        minHeight: 150,
        overflow: "hidden",
        background: "#000",
        border: "1px solid var(--color-border)",
        borderRadius: "var(--radius-lg)",
        cursor: "pointer",
      }}
    >
      {isVideo ? (
        <video src={mediaUrl(file)} muted preload="metadata" playsInline style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
      ) : (
        <img src={mediaUrl(file)} alt={file} loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
      )}
      <span style={{ position: "absolute", left: 10, bottom: 10, maxWidth: "calc(100% - 20px)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", padding: "4px 8px", background: "rgba(17,18,22,.72)", color: "#fff", borderRadius: "var(--radius-sm)", fontSize: "0.72rem" }}>
        {file}
      </span>
    </button>
  );
}

const homeQuickStyle = {
  minHeight: 64,
  padding: "0 18px",
  background: "var(--color-elevated)",
  border: "1px solid var(--color-border)",
  borderRadius: "var(--radius-lg)",
  color: "var(--color-text)",
  cursor: "pointer",
  textAlign: "left",
  fontWeight: 650,
};

const rw = {
  wrap: {
    borderRadius: 18,
    overflow: "visible",
    marginBottom: 4,
    /* keep visual card shape via box-shadow / border on inner elements */
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "12px 14px",
    borderBottom: "1px solid var(--glass-border)",
    gap: 10,
    flexWrap: "wrap",
  },
  titleRow: {
    display: "flex",
    alignItems: "center",
    gap: 7,
    flexShrink: 0,
  },
  title: {
    fontSize: "0.84rem",
    fontWeight: 600,
    color: "var(--text-1)",
    letterSpacing: "0.02em",
  },
  controls: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  pills: {
    display: "flex",
    gap: 4,
  },
  pill: {
    padding: "3px 9px",
    borderRadius: 999,
    cursor: "pointer",
    fontSize: "0.72rem",
    fontFamily: "inherit",
    transition: "all 0.15s",
  },
  refreshBtn: {
    display: "flex",
    alignItems: "center",
    gap: 5,
    padding: "4px 10px",
    background: "var(--glass-bg)",
    border: "1px solid var(--glass-border)",
    borderRadius: 8,
    color: "var(--text-2)",
    cursor: "pointer",
    fontSize: "0.75rem",
    fontFamily: "inherit",
    fontWeight: 500,
    transition: "background 0.15s",
  },
  loadingRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "20px 14px",
    color: "var(--text-3)",
  },
  empty: {
    padding: "24px 14px",
    textAlign: "center",
    color: "var(--text-3)",
    fontSize: "0.84rem",
  },
  shortfallNote: {
    padding: "8px 14px 0",
    fontSize: "0.74rem",
    color: "var(--text-3)",
    fontStyle: "italic",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
    gap: 10,
    padding: 12,
  },
  thumb: {
    position: "relative",
    display: "block",
    isolation: "isolate",              // own stacking context — nothing from
                                        // outside can paint over/under it oddly
    width: "100%",
    paddingTop: "100%", // bulletproof 1:1 square — height derives purely from width
    borderRadius: 10,
    overflow: "hidden",
    cursor: "pointer",
    border: "1px solid var(--glass-border)",
    transition: "transform 0.15s, box-shadow 0.15s",
    background: "rgba(128,128,128,0.07)",
    boxSizing: "border-box",
  },
  img: {
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    objectFit: "cover",
    display: "block",
    transition: "transform 0.2s",
  },
};

/* ── Main GalleryDashboard ───────────────────────────────── */
export default function GalleryDashboard() {
  const [currentPath, setCurrentPath] = useState("");
  const [view, setView] = useState(initialGalleryView); // "home" | "folder" | "starred" | "albums" | "album"
  const [currentAlbumId, setCurrentAlbumId] = useState(null);
  const [starredSet, setStarredSet]   = useState(new Set()); // rel paths, without leading /media/
  const [starredPhotos, setStarredPhotos] = useState([]);    // full /media/ urls for the Starred view
  const [starredLoading, setStarredLoading] = useState(false);
  const [albums, setAlbums]           = useState([]);
  const [albumsLoading, setAlbumsLoading] = useState(false);
  const [albumsError, setAlbumsError] = useState("");
  const [albumDetail, setAlbumDetail] = useState(null); // { id, name, photos }
  const [albumDetailLoading, setAlbumDetailLoading] = useState(false);
  const [albumPickerTarget, setAlbumPickerTarget] = useState(null); // rel path(s) being added to an album
  const [suggestions, setSuggestions] = useState([]);
  const [dismissedSuggestions, setDismissedSuggestions] = useState(new Set()); // folder names, session-only
  const [uploadNotice, setUploadNotice] = useState(null); // duplicate-upload banner text
  const [uploadState, setUploadState] = useState({
    active: false,
    total: 0,
    completed: 0,
    failed: 0,
    errors: [],
  });
  const [continueWatching, setContinueWatching] = useState([]); // [{path, position, duration, updated_at}]
  const [continueWatchingLoading, setContinueWatchingLoading] = useState(false);
  const [continueLightbox, setContinueLightbox] = useState(null); // index into continueWatching
  const [sharedItems, setSharedItems] = useState([]);       // rich listing when browsing the shared folder
  const [sharedItemsLoading, setSharedItemsLoading] = useState(false);
  const [files, setFiles]             = useState([]);
  const [folders, setFolders]         = useState([]);
  const [loadedMediaPath, setLoadedMediaPath] = useState(null);
  const [folderTree, setFolderTree]   = useState([]);
  const [loading, setLoading]         = useState(true);
  const [mediaError, setMediaError]   = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortMode, setSortMode] = useState("newest");
  const [contextPanelOpen, setContextPanelOpen] = useState(false);
  const [galleryLayout, setGalleryLayout] = useState(() => {
    try {
      return localStorage.getItem("mv-gallery-layout") === "masonry" ? "masonry" : "grid";
    } catch {
      return "grid";
    }
  });
  const [selected, setSelected]       = useState(new Set());   // filenames
  const [selectedFolders, setSelectedFolders] = useState(new Set());
  const [selectionMode, setSelectionMode] = useState(false);
  const selectionAnchorRef = useRef(null);
  const [marquee, setMarquee] = useState(null);
  const gridRef = useRef(null);
  const marqueeRef = useRef(null);
  const draggedSelectionRef = useRef(false);
  const suppressContextMenuRef = useRef(false);
  const [lightboxIndex, setLightboxIndex]     = useState(null);
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [showUserManager,  setShowUserManager]  = useState(false);
  const [showActivityLog,  setShowActivityLog]  = useState(false);
  // Context menu state
  const [ctxMenu, setCtxMenu] = useState(null);
  const [bgCtxMenu, setBgCtxMenu] = useState(null); // { x, y }
  // { x, y, items: [] }
  // Move modal
  const [moveTarget, setMoveTarget] = useState(null);
  const [slideshow, setSlideshow]         = useState(false);
  const [slideshowInterval, setSlideshowInterval] = useState(10); // seconds
  const [randomPhotos, setRandomPhotos]       = useState([]);
  const [randomAvailable, setRandomAvailable] = useState(null); // total photos available for current folder selection
  const [randomCount, setRandomCount]         = useState(20);
  const [randomLoading, setRandomLoading]     = useState(false);
  const [randomError, setRandomError]         = useState("");
  const [randomLightbox, setRandomLightbox]   = useState(null); // index into randomPhotos
  const [folderShowcasePhotos, setFolderShowcasePhotos] = useState([]);
  const [folderShowcaseAvailable, setFolderShowcaseAvailable] = useState(null);
  const [folderShowcaseLoading, setFolderShowcaseLoading] = useState(false);
  const [folderShowcaseLightbox, setFolderShowcaseLightbox] = useState(null);
  const [starredLightbox, setStarredLightbox] = useState(null); // index into starredPhotos
  const [albumLightbox, setAlbumLightbox]     = useState(null); // index into albumDetail.photos
  const [randomFolders, setRandomFolders]     = useState(["__all__"]); // selected folder paths; "__all__" = everything
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const [randomPreferencesUser, setRandomPreferencesUser] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const dragState = useRef({ dragging: false, startX: 0, startY: 0, startOffset: { x: 0, y: 0 } });

  const fileInputRef = useRef(null);

const { user, isAdmin } = useAuth();
  const { preferences } = useSettings();

  useEffect(() => {
    setRandomPreferencesUser(null);
    if (!user || isAdmin) return;

    try {
      const key = `mediavault-showcase:${encodeURIComponent(user)}`;
      const stored = localStorage.getItem(key);
      if (stored) {
        const preferences = JSON.parse(stored);
        if (RANDOM_COUNTS.includes(preferences.count)) setRandomCount(preferences.count);
        if (
          Array.isArray(preferences.folders) &&
          preferences.folders.length > 0 &&
          preferences.folders.every((folder) => typeof folder === "string")
        ) {
          setRandomFolders(preferences.folders);
        }
      }
    } catch (error) {
      console.warn("Couldn't read saved Showcase preferences.", error);
    }
    setRandomPreferencesUser(user);
  }, [user, isAdmin]);

  useEffect(() => {
    if (!user || isAdmin || randomPreferencesUser !== user) return;
    try {
      localStorage.setItem(
        `mediavault-showcase:${encodeURIComponent(user)}`,
        JSON.stringify({ count: randomCount, folders: randomFolders }),
      );
    } catch (error) {
      console.warn("Couldn't save Showcase preferences.", error);
    }
  }, [user, isAdmin, randomPreferencesUser, randomCount, randomFolders]);

  /* ── Load folder tree once ─────────────────────────────── */
  useEffect(() => {
    fetch("/api/tree")
      .then((r) => r.json())
      .then((d) => setFolderTree(d.tree || []));
  }, []);

  /* ── Deep link: admin's "shared folder" shortcut button lands here
         as /gallery?open=shared ─────────────────────────────── */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("open") === "shared") {
      navigate("shared");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (
      view === "folder" &&
      currentPath === "" &&
      user &&
      params.get("open") !== "shared"
    ) {
      setCurrentPath(user);
    }
  }, [view, currentPath, user]);

  /* ── Load starred set once so star icons are correct everywhere,
         not just while viewing the Starred page ────────────── */
  const loadStarred = useCallback(async () => {
    if (isAdmin) return;
    setStarredLoading(true);
    try {
      const res = await fetch("/api/favorites");
      if (res.ok) {
        const d = await res.json();
        const photos = d.photos || [];
        setStarredPhotos(photos);
        setStarredSet(new Set(photos.map(mediaPathFromUrl)));
      }
    } finally {
      setStarredLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => { loadStarred(); }, [isAdmin]);

  async function toggleStar(relPath) {
    try {
      const res = await fetch("/api/favorites/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: relPath }),
      });
      if (res.ok) {
        const d = await res.json();
        setStarredSet((prev) => {
          const next = new Set(prev);
          if (d.starred) next.add(relPath); else next.delete(relPath);
          return next;
        });
        // Keep the Starred view itself in sync if it's the one currently open
        if (view === "starred") loadStarred();
      }
    } catch (e) { console.error(e); }
  }

  /* ── Continue Watching (video resume) ──────────────────── */
  const loadContinueWatching = useCallback(async () => {
    setContinueWatchingLoading(true);
    try {
      const res = await fetch("/api/watch-progress");
      if (res.ok) setContinueWatching((await res.json()).videos || []);
    } finally {
      setContinueWatchingLoading(false);
    }
  }, []);

  useEffect(() => {
    if (currentPath === "" && (view === "home" || view === "folder") && !isAdmin) loadContinueWatching();
  }, [currentPath, view, isAdmin, loadContinueWatching]);

  const progressMap = useMemo(() => {
    const map = {};
    for (const v of continueWatching) {
      map[mediaPathFromUrl(v.path)] = v;
    }
    return map;
  }, [continueWatching]);

  async function saveWatchProgress(relPath, position, duration) {
    try {
      await fetch("/api/watch-progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: relPath, position, duration }),
      });
    } catch (e) { console.error(e); }
  }

  async function clearWatchProgress(relPath) {
    try {
      await fetch(`/api/watch-progress?path=${encodeURIComponent(relPath)}`, { method: "DELETE" });
    } catch (e) { console.error(e); }
  }

  /* ── Shared folder detail listing ──────────────────────── */
  async function loadSharedItems(path) {
    setSharedItemsLoading(true);
    try {
      const res = await fetch(`/api/shared-items?path=${encodeURIComponent(path)}`);
      if (res.ok) setSharedItems((await res.json()).items || []);
      else setSharedItems([]);
    } finally {
      setSharedItemsLoading(false);
    }
  }

  const isSharedPath = currentPath === "shared" || currentPath.startsWith("shared/");
  useEffect(() => {
    if (view === "folder" && isSharedPath) loadSharedItems(currentPath);
  }, [currentPath, view]);

  /* ── Albums ─────────────────────────────────────────────── */
  const loadAlbums = useCallback(async () => {
    setAlbumsLoading(true);
    setAlbumsError("");
    try {
      const res = await fetch("/api/albums");
      if (!res.ok) throw new Error("Couldn't load albums.");
      setAlbums((await res.json()).albums || []);
    } catch (error) {
      setAlbumsError(error.message || "Couldn't load albums.");
    } finally {
      setAlbumsLoading(false);
    }
  }, []);

  async function loadAlbumDetail(id) {
    setAlbumDetailLoading(true);
    try {
      const res = await fetch(`/api/albums/${id}`);
      if (res.ok) setAlbumDetail(await res.json());
    } finally {
      setAlbumDetailLoading(false);
    }
  }

  async function loadSuggestions() {
    if (isAdmin) return;
    try {
      const res = await fetch("/api/albums/suggestions");
      if (res.ok) setSuggestions((await res.json()).suggestions || []);
    } catch (e) { console.error(e); }
  }

  async function createAlbumFromSuggestion(sugg) {
    const relPaths = sugg.paths.map(mediaPathFromUrl);
    const name = sugg.folder.split("/").pop();
    try {
      const res = await fetch("/api/albums", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (res.ok) {
        const album = await res.json();
        await fetch(`/api/albums/${album.id}/photos/add`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paths: relPaths }),
        });
      }
    } finally {
      setDismissedSuggestions((prev) => new Set(prev).add(sugg.folder));
    }
  }

  function openStarredView() {
    setView("starred");
    loadStarred();
    loadSuggestions();
  }
  function openAlbumsView() {
    setView("albums");
    loadAlbums();
  }
  function openAlbum(id) {
    setView("album");
    setCurrentAlbumId(id);
    loadAlbumDetail(id);
  }

  function openAlbumPicker(relPath) {
    setAlbumPickerTarget([relPath]);
  }

  useEffect(() => {
    setZoom(1);
    setPanOffset({ x: 0, y: 0 });
  }, [lightboxIndex]);

  useEffect(() => {
    try {
      localStorage.setItem("mv-gallery-layout", galleryLayout);
    } catch {
      // The layout still changes for the current session when storage is unavailable.
    }
  }, [galleryLayout]);

  useEffect(() => {
    if (currentPath === "" && (view === "home" || view === "folder") && !isAdmin) loadAlbums();
  }, [currentPath, view, isAdmin, loadAlbums]);

  useEffect(() => {
    if (view === "albums") loadAlbums();
    if (view === "starred") {
      loadStarred();
      loadSuggestions();
    }
  }, [view, loadAlbums, loadStarred]);

  useEffect(() => {
    if (!uploadState.active) return;
    const preventDismissal = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", preventDismissal);
    return () => window.removeEventListener("beforeunload", preventDismissal);
  }, [uploadState.active]);

  /* ── Load media on path change ─────────────────────────── */
  const loadMedia = useCallback(async (path = currentPath) => {
    setLoading(true);
    setMediaError("");
    setFiles([]); setFolders([]);
    setLoadedMediaPath(null);
    setSelected(new Set()); setSelectedFolders(new Set());
    selectionAnchorRef.current = null;
    setSelectionMode(false); setMarquee(null);
    try {
      const res = await fetch(`/api/media?path=${encodeURIComponent(path)}`);
      if (res.status === 401) { window.location.href = "/"; return; }
      if (!res.ok) throw new Error("Couldn't load your media.");
      const data = await res.json();
      setFiles(data.files   || []);
      setFolders(data.folders || []);
      setLoadedMediaPath(path);
    } catch (error) {
      setMediaError(error.message || "Couldn't load your media.");
    } finally {
      setLoading(false);
    }
  }, [currentPath]);

  const loadRandomPhotos = useCallback(async (count, folders) => {
    if (isAdmin) return;
    setRandomLoading(true);
    setRandomError("");
    try {
      const params = new URLSearchParams();
      params.set("count", count);
      if (!folders.includes("__all__")) {
        folders.forEach((f) => params.append("folders", f));
      }
      const res = await fetch(`/api/random-photos?${params.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setRandomPhotos(d.photos || []);
        setRandomAvailable(typeof d.available === "number" ? d.available : (d.photos || []).length);
      } else {
        throw new Error("Couldn't load Random Picks.");
      }
    } catch (error) {
      setRandomError(error.message || "Couldn't load Random Picks.");
    }
    finally { setRandomLoading(false); }
  }, [isAdmin]);

  const loadFolderShowcase = useCallback(async (path, count) => {
    if (isAdmin || !path) return;
    setFolderShowcaseLoading(true);
    try {
      const params = new URLSearchParams({ count: String(count), recursive: "false" });
      params.set("folders", path);
      const res = await fetch(`/api/random-photos?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setFolderShowcasePhotos(data.photos || []);
        setFolderShowcaseAvailable(
          typeof data.available === "number" ? data.available : (data.photos || []).length,
        );
      }
    } catch (error) {
      console.error(error);
    } finally {
      setFolderShowcaseLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (
      currentPath === "" && !isAdmin && user &&
      randomPreferencesUser === user
    ) {
      loadRandomPhotos(randomCount, randomFolders);
    }
  }, [currentPath, isAdmin, user, randomPreferencesUser, randomCount, randomFolders, loadRandomPhotos]);

  useEffect(() => { loadMedia(currentPath); }, [currentPath]);

  useEffect(() => {
    const hasPhotos = files.some((file) => /\.(jpg|jpeg|png|gif|webp)$/i.test(file));
    if (
      currentPath && preferences.enableFolderShowcase && !isAdmin && loadedMediaPath === currentPath &&
      !loading && hasPhotos
    ) {
      loadFolderShowcase(currentPath, randomCount);
    } else {
      setFolderShowcasePhotos([]);
      setFolderShowcaseAvailable(null);
      setFolderShowcaseLightbox(null);
    }
  }, [currentPath, files, isAdmin, loadedMediaPath, loading, randomCount, loadFolderShowcase, preferences.enableFolderShowcase]);

  function navigate(path) { setView("folder"); setCurrentPath(path); }

  function openHome() {
    setView("home");
    setCurrentPath("");
  }

  function openLibrary() {
    setView("folder");
    setCurrentPath(user || "");
  }

  function goUp() {
    const parts = currentPath.split("/");
    parts.pop();
    navigate(parts.join("/"));
  }

  const visibleFolders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = folders.filter((folder) => !query || folder.toLowerCase().includes(query));
    const sorted = [...filtered];
    if (sortMode === "name") sorted.sort((a, b) => a.localeCompare(b));
    if (sortMode === "oldest") sorted.reverse();
    return sorted;
  }, [folders, searchQuery, sortMode]);

  const visibleFiles = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = files.filter((file) => !query || file.toLowerCase().includes(query));
    const sorted = [...filtered];
    if (sortMode === "name") sorted.sort((a, b) => a.localeCompare(b));
    if (sortMode === "oldest") sorted.reverse();
    return sorted;
  }, [files, searchQuery, sortMode]);

  /* ── Pagination ────────────────────────────────────────── */
  const pageFiles = visibleFiles;

  /* ── Selection helpers ─────────────────────────────────── */
  const totalSelected = selected.size + selectedFolders.size;

  function toggleSelectFile(filename) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(filename)) next.delete(filename); else next.add(filename);
      return next;
    });
  }

  function toggleSelectFolder(name) {
    setSelectedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name); else next.add(name);
      return next;
    });
  }

  function clearSelection() {
    setSelected(new Set());
    setSelectedFolders(new Set());
    setSelectionMode(false);
    selectionAnchorRef.current = null;
  }

  function handleMediaClick(file, event) {
    if (event?.metaKey || event?.ctrlKey) {
      toggleSelectFile(file);
      selectionAnchorRef.current = file;
      return;
    }

    if (event?.shiftKey && selectionAnchorRef.current) {
      const anchor = visibleFiles.indexOf(selectionAnchorRef.current);
      const target = visibleFiles.indexOf(file);
      if (anchor >= 0 && target >= 0) {
        const start = Math.min(anchor, target);
        const end = Math.max(anchor, target);
        setSelected(new Set(visibleFiles.slice(start, end + 1)));
      }
      return;
    }

    if (selectionMode || totalSelected > 0) {
      toggleSelectFile(file);
      selectionAnchorRef.current = file;
      return;
    }

    const globalIdx = lightboxUrls.indexOf(mediaUrl(currentPath ? `${currentPath}/${file}` : file));
    if (globalIdx >= 0) setLightboxIndex(globalIdx);
  }

  function handleTouchSelectionStart(file) {
    selectionAnchorRef.current = file;
    setSelectionMode(true);
    setSelected((previous) => {
      const next = new Set(previous);
      next.add(file);
      return next;
    });
  }

  function handleTouchSelectionMove(x, y) {
    const target = document.elementFromPoint(x, y)?.closest("[data-media-file]");
    if (!target?.dataset.mediaFile) return;
    setSelected((previous) => {
      const next = new Set(previous);
      next.add(target.dataset.mediaFile);
      return next;
    });
  }

  function startMarquee(e) {
    if (e.button !== 2 || e.target.closest("button, a")) return;
    if (e.target !== e.currentTarget && !e.target.closest("[data-media-file]")) return;

    marqueeRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      additive: e.shiftKey,
      selected: new Set(selected),
      selectedFolders: new Set(selectedFolders),
      marqueeStarted: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function moveMarquee(e) {
    const start = marqueeRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    const dx = e.clientX - start.startX;
    const dy = e.clientY - start.startY;
    if (!start.marqueeStarted && Math.hypot(dx, dy) < 6) return;
    start.marqueeStarted = true;
    e.preventDefault();
    setMarquee({
      x: Math.min(start.startX, e.clientX),
      y: Math.min(start.startY, e.clientY),
      width: Math.abs(e.clientX - start.startX),
      height: Math.abs(e.clientY - start.startY),
    });
  }

  function finishMarquee(e) {
    const start = marqueeRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    marqueeRef.current = null;
    if (!start.marqueeStarted) {
      setMarquee(null);
      return;
    }

    suppressContextMenuRef.current = true;
    setTimeout(() => { suppressContextMenuRef.current = false; }, 0);
    setMarquee(null);

    const rect = {
      left: Math.min(start.startX, e.clientX),
      right: Math.max(start.startX, e.clientX),
      top: Math.min(start.startY, e.clientY),
      bottom: Math.max(start.startY, e.clientY),
    };
    const next = start.additive ? start.selected : new Set();
    for (const card of gridRef.current?.querySelectorAll("[data-media-file]") || []) {
      const bounds = card.getBoundingClientRect();
      if (bounds.left < rect.right && bounds.right > rect.left &&
          bounds.top < rect.bottom && bounds.bottom > rect.top) {
        next.add(card.dataset.mediaFile);
      }

    }
    setSelected(next);
    setSelectedFolders(start.additive ? start.selectedFolders : new Set());
    draggedSelectionRef.current = true;
    requestAnimationFrame(() => { draggedSelectionRef.current = false; });
  }

  function handleGridContextMenu(event) {
    if (!suppressContextMenuRef.current) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function cancelMarquee(e) {
    if (marqueeRef.current?.pointerId !== e.pointerId) return;
    marqueeRef.current = null;
    setMarquee(null);
  }

  /* ── Delete helpers ────────────────────────────────────── */
  async function deleteFile(filename) {
    const res = await fetch(
      `/api/media?path=${encodeURIComponent(currentPath)}&filename=${encodeURIComponent(filename)}`,
      { method: "DELETE" }
    );
    return res.ok;
  }

  async function deleteFolderByName(name) {
    const fullPath = currentPath ? `${currentPath}/${name}` : name;
    const res = await fetch(
      `/api/media?path=${encodeURIComponent(fullPath)}&filename=`,
      { method: "DELETE" }
    );
    return res.ok;
  }

  async function deleteSelected() {
    const fileNames   = [...selected];
    const folderNames = [...selectedFolders].filter(
      (name) => !(currentPath === "" && name === "shared"),
    );
    const total = fileNames.length + folderNames.length;
    if (!total) return;
    if (!confirm(
      `Delete ${total} item${total !== 1 ? "s" : ""}` +
      (folderNames.length ? ` (${folderNames.length} folder${folderNames.length !== 1 ? "s" : ""} and everything inside ${folderNames.length !== 1 ? "them" : "it"})` : "") +
      "? This cannot be undone."
    )) return;

    // Folders first — if a selected file happens to live inside a selected
    // folder that's about to be removed, deleting the folder first avoids
    // a pointless "not found" race on the file's own delete call. Both
    // helpers already tolerate an already-gone target as success anyway.
    const folderResults = await Promise.all(folderNames.map((name) => deleteFolderByName(name)));
    const fileResults   = await Promise.all(fileNames.map((name) => deleteFile(name)));

    const failedFolders = folderNames.filter((_, i) => !folderResults[i]);
    const failedFiles    = fileNames.filter((_, i) => !fileResults[i]);

    clearSelection();
    loadMedia(currentPath);
    fetch("/api/tree").then((r) => r.json()).then((d) => setFolderTree(d.tree || []));

    if (failedFolders.length || failedFiles.length) {
      const parts = [];
      if (failedFolders.length) parts.push(`${failedFolders.length} folder${failedFolders.length !== 1 ? "s" : ""}`);
      if (failedFiles.length)   parts.push(`${failedFiles.length} file${failedFiles.length !== 1 ? "s" : ""}`);
      alert(`Couldn't delete ${parts.join(" and ")} — you may not have permission, or they were already removed.`);
    }
  }

  /* ── Download helper ───────────────────────────────────── */
  function downloadFile(filename) {
    const url  = mediaUrl(currentPath ? `${currentPath}/${filename}` : filename);
    const link = document.createElement("a");
    link.href     = url;
    link.download = filename;
    link.click();
  }

  /* ── Download all selected ─────────────────────────────── */
  function downloadSelected() {
    for (const name of selected) downloadFile(name);
  }

  /* ── Upload ────────────────────────────────────────────── */
  async function handleUpload(e) {
    const uploadFiles = Array.from(e.target.files || []);
    if (!uploadFiles.length) return;
    e.target.value = "";
    const dupNotes = [];
    const errors = [];
    let processed = 0;
    let failed = 0;
    setUploadState({
      active: true,
      total: uploadFiles.length,
      completed: 0,
      failed: 0,
      errors: [],
    });

    for (const file of uploadFiles) {
      const fd = new FormData();
      fd.append("path", currentPath);
      fd.append("file", file);
      try {
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        if (res.ok) {
          const d = await res.json();
          if (d.duplicate_of?.length) {
            dupNotes.push(`"${file.name}" looks like a duplicate of ${d.duplicate_of.length} existing photo${d.duplicate_of.length !== 1 ? "s" : ""}`);
          }
        } else {
          failed += 1;
          const d = await res.json().catch(() => ({}));
          errors.push(`${file.name}: ${d.error || d.detail || "Upload failed"}`);
        }
      } catch (err) {
        failed += 1;
        errors.push(`${file.name}: Network error`);
        console.error(err);
      } finally {
        processed += 1;
        setUploadState({
          active: true,
          total: uploadFiles.length,
          completed: processed,
          failed,
          errors: [...errors],
        });
      }
    }
    setUploadState({
      active: false,
      total: uploadFiles.length,
      completed: processed,
      failed,
      errors,
    });
    if (dupNotes.length) {
      setUploadNotice(dupNotes.join(" · "));
      setTimeout(() => setUploadNotice(null), 8000);
    }
    loadMedia(currentPath);
  }

  /* ── Lightbox URLs ─────────────────────────────────────── */
  const lightboxUrls = visibleFiles
    .filter((f) => /\.(jpg|jpeg|png|gif|mp4|webm|mkv)$/i.test(f))
    .map((f) => mediaUrl(currentPath ? `${currentPath}/${f}` : f));

  const desktopSearchItems = useMemo(() => {
    const folderItems = flattenFolderTree(folderTree);
    const fileItems = visibleFiles.map((file) => ({
      label: file,
      path: mediaUrl(currentPath ? `${currentPath}/${file}` : file),
      type: "media",
    }));
    return [...folderItems, ...fileItems];
  }, [folderTree, visibleFiles, currentPath]);

  function handleDesktopSearchSelect(item) {
    if (item.type === "folder") {
      navigate(item.path);
      setSearchQuery("");
      return;
    }
    const index = lightboxUrls.indexOf(item.path);
    if (index >= 0) setLightboxIndex(index);
    setSearchQuery("");
  }

  /* ── Context menu builders ─────────────────────────────── */
  function openFileContextMenu(x, y, filename, fileIdx) {
    const isSelected = selected.has(filename);
    const relPath = currentPath ? `${currentPath}/${filename}` : filename;
    const isStarred = starredSet.has(relPath);

    setCtxMenu({
      x, y,
      items: [
        // If multiple already selected show "bulk" options at top
        ...(totalSelected > 1 ? [
          {
            label: `Open (${totalSelected > 1 ? "1" : ""})`,
            icon:  <EyeIcon />,
            action: () => setLightboxIndex(fileIdx),
          },
        ] : [
          {
            label: "Open",
            icon:  <EyeIcon />,
            action: () => setLightboxIndex(fileIdx),
          },
        ]),
        {
          label: isSelected ? "Deselect" : "Select",
          icon:  <CheckIcon />,
          action: () => toggleSelectFile(filename),
        },
        ...(files.length + folders.length > 1 ? [
          {
            label: `Select All (${files.length + folders.length})`,
            icon:  <CheckAllIcon />,
            action: () => { setSelected(new Set(files)); setSelectedFolders(new Set(folders)); },
          },
        ] : []),
        "divider",
        {
          label: "Download",
          icon:  <DownloadIcon />,
          action: () => downloadFile(filename),
        },
        ...(selected.size > 1 ? [
          {
            label: `Download ${selected.size} selected`,
            icon:  <DownloadIcon />,
            action: downloadSelected,
          },
        ] : []),
        {
          label: "Move to…",
          icon:  <MoveIcon />,
          action: () => setMoveTarget({ items: [{ srcDir: currentPath, srcName: filename }] }),
        },
        ...(!isAdmin ? [
          {
            label: isStarred ? "Remove from Starred" : "Add to Starred",
            icon: (
              <svg viewBox="0 0 20 20" fill={isStarred ? "#f5cb5c" : "none"} width="14" height="14">
                <path d="M10 2.5l2.35 4.76 5.25.76-3.8 3.7.9 5.23L10 14.5l-4.7 2.45.9-5.23-3.8-3.7 5.25-.76z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
              </svg>
            ),
            action: () => toggleStar(relPath),
          },
          {
            label: "Add to Album",
            icon: (
              <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
                <path d="M3 6a1 1 0 011-1h4l1.5 2H16a1 1 0 011 1v7a1 1 0 01-1 1H4a1 1 0 01-1-1V6z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
              </svg>
            ),
            action: () => setAlbumPickerTarget([relPath]),
          },
        ] : []),
        "divider",
        {
          label: "Delete",
          icon:  <TrashIcon />,
          danger: true,
          action: async () => {
            if (!confirm(`Delete "${filename}"?`)) return;
            const ok = await deleteFile(filename);
            loadMedia(currentPath);
            if (!ok) alert(`Couldn't delete "${filename}" — you may not have permission.`);
          },
        },
        ...(totalSelected > 1 ? [
          {
            label: `Delete ${totalSelected} selected`,
            icon:  <TrashIcon />,
            danger: true,
            action: deleteSelected,
          },
        ] : []),
      ],
    });
  }

  function openFolderContextMenu(x, y, folderName) {
    const isSelected = selectedFolders.has(folderName);
    setCtxMenu({
      x, y,
      items: [
        {
          label: "Open Folder",
          icon:  <FolderOpenIcon />,
          action: () => navigate(currentPath ? `${currentPath}/${folderName}` : folderName),
        },
        {
          label: isSelected ? "Deselect" : "Select",
          icon:  <CheckIcon />,
          action: () => toggleSelectFolder(folderName),
        },
        ...(files.length + folders.length > 1 ? [
          {
            label: `Select All (${files.length + folders.length})`,
            icon:  <CheckAllIcon />,
            action: () => { setSelected(new Set(files)); setSelectedFolders(new Set(folders)); },
          },
        ] : []),
        "divider",
        {
          label: "Move to…",
          icon:  <MoveIcon />,
          action: () => setMoveTarget({ items: [{ srcDir: currentPath, srcName: folderName }] }),
        },
        "divider",
        ...(currentPath === "" && folderName === "shared" ? [] : [
          {
            label: "Delete Folder",
            icon:  <TrashIcon />,
            danger: true,
            action: async () => {
              if (!confirm(`Delete folder "${folderName}" and all its contents? This cannot be undone.`)) return;
              const ok = await deleteFolderByName(folderName);
              loadMedia(currentPath);
              fetch("/api/tree").then((r) => r.json()).then((d) => setFolderTree(d.tree || []));
              if (!ok) alert(`Couldn't delete "${folderName}" — you may not have permission.`);
            },
          },
        ]),
        ...(totalSelected > 1 ? [
          {
            label: `Delete ${totalSelected} selected`,
            icon:  <TrashIcon />,
            danger: true,
            action: deleteSelected,
          },
        ] : []),
      ],
    });
  }

  function handleWheel(e) {
  if (isVideo) return;
  e.preventDefault();
  const delta = e.deltaY > 0 ? -0.15 : 0.15;
  setZoom((z) => Math.min(Math.max(z + delta, 1), 5));
  if (zoom + delta <= 1) setPanOffset({ x: 0, y: 0 });
}

function handleDoubleClick() {
  if (isVideo) return;
  if (zoom > 1) {
    setZoom(1);
    setPanOffset({ x: 0, y: 0 });
  } else {
    setZoom(2.5);
  }
}

function handleMouseDown(e) {
  if (zoom <= 1) return;
  dragState.current = {
    dragging: true,
    startX: e.clientX, startY: e.clientY,
    startOffset: { ...panOffset },
  };
}
function handleMouseMove(e) {
  if (!dragState.current.dragging) return;
  const dx = e.clientX - dragState.current.startX;
  const dy = e.clientY - dragState.current.startY;
  setPanOffset({
    x: dragState.current.startOffset.x + dx,
    y: dragState.current.startOffset.y + dy,
  });
}
function handleMouseUp() {
  dragState.current.dragging = false;
}

// Touch pinch-to-zoom
const pinchState = useRef({ active: false, startDist: 0, startZoom: 1 });

function getTouchDist(touches) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

function handleTouchStart(e) {
  if (e.touches.length === 2) {
    pinchState.current = {
      active: true,
      startDist: getTouchDist(e.touches),
      startZoom: zoom,
    };
  } else if (e.touches.length === 1 && zoom > 1) {
    dragState.current = {
      dragging: true,
      startX: e.touches[0].clientX, startY: e.touches[0].clientY,
      startOffset: { ...panOffset },
    };
  }
}
function handleTouchMove(e) {
  if (pinchState.current.active && e.touches.length === 2) {
    const dist = getTouchDist(e.touches);
    const ratio = dist / pinchState.current.startDist;
    const next = Math.min(Math.max(pinchState.current.startZoom * ratio, 1), 5);
    setZoom(next);
    if (next <= 1) setPanOffset({ x: 0, y: 0 });
  } else if (dragState.current.dragging && e.touches.length === 1) {
    const dx = e.touches[0].clientX - dragState.current.startX;
    const dy = e.touches[0].clientY - dragState.current.startY;
    setPanOffset({
      x: dragState.current.startOffset.x + dx,
      y: dragState.current.startOffset.y + dy,
    });
  }
}
function handleTouchEnd() {
  pinchState.current.active = false;
  dragState.current.dragging = false;
}

  const breadcrumb = view === "home"
    ? "Home"
    : view === "starred"
      ? "Starred"
      : view === "albums"
        ? "Albums"
        : view === "album"
          ? albumDetail?.name || "Album"
          : buildBreadcrumb(currentPath);

  return (
    <BaseLayout>
      <style>{`
        .rw-wrap-override,
        .rw-wrap-override * { overflow: visible !important; }
        /* restore overflow on elements that actually need it */
        .rw-wrap-override .rw-grid,
        .rw-wrap-override .rw-thumb,
        .rw-wrap-override .fp-list { overflow: hidden !important; }
        .rw-wrap-override .fp-list { overflow-y: auto !important; }
        /* Move-to / Photo-source folder grids can render as a descendant of
           the Random Photos card (e.g. opened via its "Folders" picker) —
           without this, the "overflow: visible !important" rule above wins
           over these grids' own scroll and lets folder tiles spill out
           uncontained instead of scrolling. */
        .fm-folder-grid,
        .rw-wrap-override .fm-folder-grid {
          overflow-y: auto !important;
          overflow-x: hidden !important;
        }
        @media (max-width: 767px) {
          /* Keep folder picker from bleeding off left edge on mobile */
          .fp-dropdown { right: 0 !important; left: auto !important; }
          .mobile-layout-switcher,
          .mobile-select-button { display: inline-flex !important; }
        }
        @media (min-width: 768px) {
          .mobile-layout-switcher,
          .mobile-select-button { display: none !important; }
        }
        .back-btn:hover {
          background: var(--accent-bg) !important;
          box-shadow: 3px 3px 0 var(--glass-shadow) !important;
        }
        @keyframes ctxFadeIn {
          from { opacity: 0; transform: scale(0.96) translateY(-4px); }
          to   { opacity: 1; transform: scale(1)    translateY(0); }
        }
        @media (min-width: 768px) {
          .bottom-nav-mobile { display: none !important; }
          .main-content      { margin-left: 0 !important; }
        }
        @media (max-width: 767px) {
          .main-content { margin-left: 0 !important; padding-bottom: 0 !important; padding-top: 0 !important; }
          .desktop-toolbar { display: none !important; }
          .gallery-toolbar { display: none !important; }
          .mobile-selection-bar {
            position: fixed !important;
            left: 10px !important;
            right: 10px !important;
            bottom: calc(76px + env(safe-area-inset-bottom)) !important;
            z-index: 700 !important;
            margin: 0 !important;
            background: var(--color-surface) !important;
            border-radius: var(--radius-lg) !important;
            box-shadow: var(--shadow-md) !important;
          }
        }
        @media (min-width: 768px) {
          .desktop-toolbar { display: flex !important; }
        }
        }
        @keyframes slideInLeft {
          from { transform: translateX(-100%); opacity: 0; }
          to   { transform: translateX(0);     opacity: 1; }
        }
        @keyframes slideUp {
          from { transform: translateY(40px); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }
        .folder-card:hover  { transform: translateY(-2px); box-shadow: 0 8px 24px var(--glass-shadow); }
        .media-card:hover   { transform: scale(1.02); }
        .sidebar-nav-btn:hover { background: rgba(128,128,128,0.1); color: var(--text-1) !important; }
        [data-theme="light"] .glass-input { background: rgba(255,255,255,0.55); }
        /* Right-click hint — desktop only */
        .rc-hint {
          position: absolute;
          bottom: 5px; right: 6px;
          font-size: 0.58rem;
          color: var(--text-3);
          pointer-events: none;
          opacity: 0;
          transition: opacity 0.2s;
          font-weight: 500;
        }
        .folder-card:hover .rc-hint,
        .media-card:hover  .rc-hint { opacity: 1; }
        @media (max-width: 767px) { .rc-hint { display: none; } }
        /* select <option> dark mode fix */
        select option { background: #1a2235; color: #eee; }
        [data-theme="light"] select option { background: #fff; color: #111; }
        @keyframes lbProgress {
          from { width: 0%; }
          to   { width: 100%; }
        }
        @keyframes rwSpin { to { transform: rotate(360deg); } }
        .rw-thumb:hover { box-shadow: 3px 3px 0 var(--glass-shadow); }
        .rw-thumb:hover img { transform: scale(1.06); }
        @media (max-width: 767px) {
          .rw-grid { grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)) !important; gap: 5px !important; padding: 8px !important; }
        }
        @media (max-width: 767px) {
          .paginationBar-bottom { margin-bottom: 100px !important; }
        }
      `}</style>

      <DesktopAppShell
        activeView={view}
        currentPath={currentPath}
        folderTree={folderTree}
        user={user}
        isAdmin={isAdmin}
        title={breadcrumb}
        onNavigateHome={openHome}
        onNavigateLibrary={openLibrary}
        onNavigateAlbums={openAlbumsView}
        onNavigateStarred={openStarredView}
        onNavigateShared={() => navigate("shared")}
        onNavigateSettings={() => { window.location.href = "/settings"; }}
        onNavigate={navigate}
        onManageUsers={() => setShowUserManager(true)}
        onActivityLog={() => setShowActivityLog(true)}
        onUpload={() => fileInputRef.current?.click()}
        onCreateFolder={() => setShowCreateFolder(true)}
        onBack={
          view === "album"
            ? openAlbumsView
            : currentPath && currentPath !== user && currentPath !== "shared"
              ? goUp
              : undefined
        }
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchItems={desktopSearchItems}
        onSearchSelect={handleDesktopSearchSelect}
        layout={view === "folder" ? galleryLayout : undefined}
        onLayoutChange={view === "folder" ? setGalleryLayout : undefined}
        sortMode={view === "folder" ? sortMode : undefined}
        onSortChange={view === "folder" ? setSortMode : undefined}
        contextPanelOpen={contextPanelOpen}
        onToggleContextPanel={() => setContextPanelOpen((open) => !open)}
        contextPanel={{
          title: view === "folder" ? "Folder details" : breadcrumb,
          currentPath,
          mediaCount: visibleFiles.length,
          selectedCount: totalSelected,
          selectedName: [...selected][0] || [...selectedFolders][0] || "",
        }}
      >
        <MobileAppShell
          activeView={view}
          title={breadcrumb}
          mediaCount={visibleFiles.length}
          onBack={
            view === "album"
              ? openAlbumsView
              : currentPath && currentPath !== user && currentPath !== "shared"
                ? goUp
                : undefined
          }
          onNavigateHome={openHome}
          onNavigateLibrary={openLibrary}
          onNavigateAlbums={openAlbumsView}
          onNavigateStarred={openStarredView}
          onNavigateSettings={() => { window.location.href = "/settings"; }}
          onUpload={() => fileInputRef.current?.click()}
          layout={galleryLayout}
          onLayoutChange={setGalleryLayout}
          sortMode={sortMode}
          onSortChange={setSortMode}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchItems={desktopSearchItems}
          onSearchSelect={handleDesktopSearchSelect}
          folderTree={folderTree}
          user={user}
          currentPath={currentPath}
          onNavigateFolder={navigate}
          onCreateFolder={() => setShowCreateFolder(true)}
        >
          {/* ── Main content ────────────────────────────────── */}
          <div
            className="main-content"
            style={gs.mainContent}
            onContextMenu={(e) => {
          if (view === "home") {
            e.preventDefault();
            return;
          }
          // Only fire if the click landed directly on the background, not on a card
          if (e.target === e.currentTarget || e.currentTarget.contains(e.target)) {
            e.preventDefault();
            setBgCtxMenu({ x: e.clientX, y: e.clientY });
          }
            }}
          >

        {/* Hidden file input */}
        <input
          ref={fileInputRef} type="file" multiple
          accept=".jpg,.jpeg,.png,.gif,.mp4,.webm,.mkv"
          style={{ display: "none" }}
          onChange={handleUpload}
        />

        {/* Duplicate-upload notice */}
        {uploadNotice && (
          <div style={gs.uploadNotice}>
            <svg viewBox="0 0 20 20" fill="none" width="15" height="15" style={{ flexShrink: 0 }}>
              <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.4" />
              <path d="M10 6.5v4M10 13.2v.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <span>{uploadNotice}</span>
            <button style={gs.uploadNoticeClose} onClick={() => setUploadNotice(null)}>✕</button>
          </div>
        )}

        {uploadState.active && (
          <div style={gs.uploadProgress}>
            <div style={gs.uploadProgressText}>
              <span>Uploading {uploadState.completed} of {uploadState.total}</span>
              <span>{uploadState.failed > 0 ? `${uploadState.failed} failed` : ""}</span>
            </div>
            <div style={gs.uploadProgressTrack}>
              <div
                style={{
                  ...gs.uploadProgressFill,
                  width: `${uploadState.total ? (uploadState.completed / uploadState.total) * 100 : 0}%`,
                }}
              />
            </div>
          </div>
        )}

        {!uploadState.active && uploadState.errors.length > 0 && (
          <div className="error-pill">
            {uploadState.errors.join(" · ")}
          </div>
        )}

        {view === "home" && (
          <HomeDashboard
            user={user}
            files={files}
            loading={loading}
            mediaError={mediaError}
            onRetry={() => loadMedia(currentPath)}
            albums={albums}
            albumsLoading={albumsLoading}
            albumsError={albumsError}
            randomPhotos={randomPhotos}
            randomCount={randomCount}
            randomAvailable={randomAvailable}
            randomLoading={randomLoading}
            randomError={randomError}
            randomFolders={randomFolders}
            onRandomCountChange={setRandomCount}
            onRandomRefresh={() => loadRandomPhotos(randomCount, randomFolders)}
            onRandomPhoto={(i) => setRandomLightbox(i)}
            folderTree={folderTree}
            showFolderPicker={showFolderPicker}
            setShowFolderPicker={setShowFolderPicker}
            onFoldersChange={setRandomFolders}
            continueWatching={continueWatching}
            continueWatchingLoading={continueWatchingLoading}
            onContinueOpen={(i) => setContinueLightbox(i)}
            onContinueRemove={async (relPath) => {
              await clearWatchProgress(relPath);
              loadContinueWatching();
            }}
            onOpenMedia={(filename) => {
              const index = lightboxUrls.indexOf(mediaUrl(filename));
              if (index >= 0) setLightboxIndex(index);
            }}
            onOpenAlbum={openAlbum}
            onOpenStarred={openStarredView}
            onNavigateShared={() => navigate("shared")}
            onBrowse={openLibrary}
          />
        )}

        {view === "folder" && (<>
        {/* ── Selection action bar ──────────────────────── */}
        {totalSelected > 0 && (
          <div className="mobile-selection-bar" style={gs.selectionBar}>
            <button style={gs.selCancel} onClick={clearSelection}>
              <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
                <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              Cancel
            </button>

            <span style={{ fontSize: "0.84rem", color: "var(--text-2)", fontWeight: 500 }}>
              {totalSelected} selected
            </span>

            {/* Download selected (files only) */}
            {selected.size > 0 && (
              <button style={gs.selAction} onClick={downloadSelected} title="Download selected">
                <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
                  <path d="M10 3v10M6 9l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M3 15v1a1 1 0 001 1h12a1 1 0 001-1v-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                Download
              </button>
            )}

            {/* Move selected — only if single item */}
            {totalSelected > 0 && (
                <button
                  style={gs.selAction}
                  onClick={() => setMoveTarget({
                    items: [...selected, ...selectedFolders].map((name) => ({ srcDir: currentPath, srcName: name })),
                  })}
                >
                <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
                  <path d="M4 10h12M12 6l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Move
              </button>
            )}

            <button style={gs.selDelete} onClick={deleteSelected}>
              <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
                <path d="M5 6h10M8 6V4h4v2M7 9v6M10 9v6M13 9v6M6 6l.75 10h6.5L14 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Delete
            </button>
          </div>
        )}
        {currentPath !== "" && preferences.enableFolderShowcase && !isAdmin && loadedMediaPath === currentPath &&
          !loading && folderShowcaseAvailable > 0 && (
          <RandomPhotosWidget
            photos={folderShowcasePhotos}
            count={randomCount}
            available={folderShowcaseAvailable}
            onCountChange={setRandomCount}
            onRefresh={() => loadFolderShowcase(currentPath, randomCount)}
            loading={folderShowcaseLoading}
            onPhotoClick={(i) => setFolderShowcaseLightbox(i)}
            showFolderControl={false}
          />
        )}

        {/* ── Media grid ───────────────────────────────── */}
        {!isSharedPath && (
          <div style={gs.galleryToolbar} className="gallery-toolbar">
            <div style={gs.galleryToolbarTitle}>
              <span style={gs.pathLabel}>{breadcrumb}</span>
              <span style={gs.mediaCount}>{visibleFiles.length} media</span>
            </div>

            <div style={gs.galleryToolbarActions}>
              <select
                aria-label="Sort media"
                value={sortMode}
                onChange={(event) => setSortMode(event.target.value)}
                style={gs.toolbarSelect}
              >
                <option value="name">Name</option>
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
              </select>
            </div>

            {selectionMode && (
              <span style={gs.selectHint}>Drag across media or tap cards to select.</span>
            )}
          </div>
        )}
        {isSharedPath ? (
          <SharedFolderGrid
            folders={folders}
            items={sharedItems}
            loading={sharedItemsLoading || loading}
            starredSet={starredSet}
            onToggleStar={isAdmin ? null : toggleStar}
            onAddToAlbum={openAlbumPicker}
            onOpenFolder={(folder) => navigate(currentPath ? `${currentPath}/${folder}` : folder)}
            onOpenLightbox={(url) => {
              const idx = lightboxUrls.indexOf(url);
              if (idx >= 0) setLightboxIndex(idx);
            }}
            onFolderContextMenu={(x, y, folder) => openFolderContextMenu(x, y, folder)}
            onDelete={async (item) => {
              if (!confirm(`Delete "${item.filename}"? This cannot be undone.`)) return;
              const ok = await deleteFile(item.filename);
              loadSharedItems(currentPath);
              loadMedia(currentPath);
              if (!ok) alert(`Couldn't delete "${item.filename}" — you may not have permission.`);
            }}
            currentPath={currentPath}
          />
        ) : (
        <main
          id="full-library"
          ref={gridRef}
          style={{
            ...(galleryLayout === "masonry" ? gs.masonryGrid : gs.grid),
            ...(selectionMode ? gs.gridSelecting : {}),
          }}
          onPointerDown={startMarquee}
          onPointerMove={moveMarquee}
          onPointerUp={finishMarquee}
          onPointerCancel={cancelMarquee}
          onContextMenuCapture={handleGridContextMenu}
          onClickCapture={(e) => {
            if (draggedSelectionRef.current) {
              e.preventDefault();
              e.stopPropagation();
              draggedSelectionRef.current = false;
            }
          }}
        >
          {marquee && (
            <div
              aria-hidden="true"
              style={{
                ...gs.marquee,
                left: marquee.x,
                top: marquee.y,
                width: marquee.width,
                height: marquee.height,
              }}
            />
          )}

          {loading && (
            <div style={gs.loadingState}>
              <div className="loading-spinner" />
              <span style={{ color: "var(--text-3)", fontSize: "0.9rem" }}>Loading…</span>
            </div>
          )}

          {!loading && visibleFolders.length === 0 && visibleFiles.length === 0 && (
            <div style={gs.emptyState}>
              <div style={{ fontSize: "2.5rem" }}>🖼</div>
              <p style={{ color: "var(--text-3)", fontSize: "0.9rem" }}>No media here yet</p>
              <button style={gs.emptyUploadBtn} onClick={() => fileInputRef.current?.click()}>
                Upload Files
              </button>
            </div>
          )}

          {/* Folders */}
          {!loading && visibleFolders.map((folder) => (
            <div key={folder} style={{ position: "relative", breakInside: "avoid" }} className="folder-card-wrap">
              <FolderCard
                name={folder}
                selected={selectedFolders.has(folder)}
                shared={currentPath === "" && folder === "shared"}
                onClick={() => {
                  // If in selection mode, toggle instead of navigate
                  if (totalSelected > 0) { toggleSelectFolder(folder); return; }
                  navigate(currentPath ? `${currentPath}/${folder}` : folder);
                }}
                onContextMenu={(x, y) => openFolderContextMenu(x, y, folder)}
              />
              <span className="rc-hint">right-click</span>
            </div>
          ))}

          {/* Files */}
          {!loading && pageFiles.map((file) => {
            const globalIdx = lightboxUrls.indexOf(
              mediaUrl(currentPath ? `${currentPath}/${file}` : file)
            );
            const isVideo = /\.(mp4|webm|mkv)$/i.test(file);
            const relPath  = currentPath ? `${currentPath}/${file}` : file;
            const src     = mediaUrl(relPath);
            return (
              <div key={file} data-media-file={file} style={{ position: "relative", breakInside: "avoid" }} className="media-card-wrap">
                <MediaCard
                  src={src} filename={file} isVideo={isVideo}
                  selected={selected.has(file)}
                  starred={starredSet.has(relPath)}
                  onToggleStar={isAdmin ? null : () => toggleStar(relPath)}
                  onLightbox={(event) => handleMediaClick(file, event)}
                  onContextMenu={(x, y) => openFileContextMenu(x, y, file, globalIdx)}
                  layout={galleryLayout}
                  onLongPressStart={() => handleTouchSelectionStart(file)}
                  onTouchSelectionMove={handleTouchSelectionMove}
                />
                <span className="rc-hint">right-click</span>
              </div>
            );
          })}
        </main>
        )}

        </>)}

        {/* ── Starred view ─────────────────────────────────── */}
        {view === "starred" && (
          <StarredGridView
            photos={starredPhotos}
            loading={starredLoading}
            starredSet={starredSet}
            onToggleStar={toggleStar}
            onOpenLightbox={(i) => setStarredLightbox(i)}
            onAddToAlbum={(relPaths) => setAlbumPickerTarget(Array.isArray(relPaths) ? relPaths : [relPaths])}
            suggestions={suggestions.filter((s) => !dismissedSuggestions.has(s.folder))}
            onCreateFromSuggestion={createAlbumFromSuggestion}
            onDismissSuggestion={(folder) => setDismissedSuggestions((prev) => new Set(prev).add(folder))}
          />
        )}

        {/* ── Albums list view ─────────────────────────────── */}
        {view === "albums" && (
          <AlbumsGridView
            albums={albums}
            loading={albumsLoading}
            onOpen={openAlbum}
            onCreated={loadAlbums}
            onDeleted={loadAlbums}
          />
        )}

        {/* ── Single album view ────────────────────────────── */}
        {view === "album" && (
          <AlbumDetailGridView
            album={albumDetail}
            loading={albumDetailLoading}
            starredSet={starredSet}
            onToggleStar={toggleStar}
            onOpenLightbox={(i) => setAlbumLightbox(i)}
            onRemovePhoto={async (relPath) => {
              await fetch(`/api/albums/${currentAlbumId}/photos/remove`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ paths: [relPath] }),
              });
              loadAlbumDetail(currentAlbumId);
            }}
            onSetCover={async (relPath) => {
              await fetch(`/api/albums/${currentAlbumId}/cover`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ path: relPath }),
              });
              loadAlbumDetail(currentAlbumId);
            }}
            onReorder={async (relPaths) => {
              await fetch(`/api/albums/${currentAlbumId}/reorder`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ paths: relPaths }),
              });
              // No refetch here — the grid already reflects the new order
              // optimistically, and refetching mid-drag would just flicker.
            }}
            onBack={openAlbumsView}
          />
        )}


      {/* ── Lightbox ─────────────────────────────────────── */}
      {lightboxIndex !== null && (
        <Lightbox
          files={lightboxUrls}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onPrev={() => setLightboxIndex((i) => (i - 1 + lightboxUrls.length) % lightboxUrls.length)}
          onNext={() => setLightboxIndex((i) => (i + 1) % lightboxUrls.length)}
          slideshowInterval={slideshowInterval}
          setSlideshowInterval={setSlideshowInterval}
          folderTree={folderTree}
          starredSet={starredSet}
          onToggleStar={isAdmin ? null : toggleStar}
          onAddToAlbum={openAlbumPicker}
          progressMap={progressMap}
          onSaveProgress={saveWatchProgress}
          onClearProgress={clearWatchProgress}
          onFileRemoved={() => {
            setLightboxIndex(null);
            loadMedia(currentPath);
            fetch("/api/tree").then((r) => r.json()).then((d) => setFolderTree(d.tree || []));
          }}
        />
      )}

      {/* ── Random photos lightbox ───────────────────── */}
      {randomLightbox !== null && (
        <Lightbox
          files={randomPhotos}
          index={randomLightbox}
          onClose={() => setRandomLightbox(null)}
          onPrev={() => setRandomLightbox((i) => (i - 1 + randomPhotos.length) % randomPhotos.length)}
          onNext={() => setRandomLightbox((i) => (i + 1) % randomPhotos.length)}
          slideshowInterval={slideshowInterval}
          setSlideshowInterval={setSlideshowInterval}
          folderTree={folderTree}
          starredSet={starredSet}
          onToggleStar={isAdmin ? null : toggleStar}
          onAddToAlbum={openAlbumPicker}
          progressMap={progressMap}
          onSaveProgress={saveWatchProgress}
          onClearProgress={clearWatchProgress}
          onFileRemoved={() => {
            setRandomLightbox(null);
            loadRandomPhotos(randomCount, randomFolders);
          }}
        />
      )}

      {folderShowcaseLightbox !== null && (
        <Lightbox
          files={folderShowcasePhotos}
          index={folderShowcaseLightbox}
          onClose={() => setFolderShowcaseLightbox(null)}
          onPrev={() => setFolderShowcaseLightbox((i) => (i - 1 + folderShowcasePhotos.length) % folderShowcasePhotos.length)}
          onNext={() => setFolderShowcaseLightbox((i) => (i + 1) % folderShowcasePhotos.length)}
          slideshowInterval={slideshowInterval}
          setSlideshowInterval={setSlideshowInterval}
          folderTree={folderTree}
          starredSet={starredSet}
          onToggleStar={toggleStar}
          onAddToAlbum={openAlbumPicker}
          progressMap={progressMap}
          onSaveProgress={saveWatchProgress}
          onClearProgress={clearWatchProgress}
          onFileRemoved={() => {
            setFolderShowcaseLightbox(null);
            loadMedia(currentPath);
          }}
        />
      )}

      {/* ── Starred lightbox ──────────────────────────── */}
      {starredLightbox !== null && (
        <Lightbox
          files={starredPhotos}
          index={starredLightbox}
          onClose={() => setStarredLightbox(null)}
          onPrev={() => setStarredLightbox((i) => (i - 1 + starredPhotos.length) % starredPhotos.length)}
          onNext={() => setStarredLightbox((i) => (i + 1) % starredPhotos.length)}
          slideshowInterval={slideshowInterval}
          setSlideshowInterval={setSlideshowInterval}
          folderTree={folderTree}
          starredSet={starredSet}
          onToggleStar={toggleStar}
          onAddToAlbum={openAlbumPicker}
          progressMap={progressMap}
          onSaveProgress={saveWatchProgress}
          onClearProgress={clearWatchProgress}
          onFileRemoved={() => {
            setStarredLightbox(null);
            loadStarred();
          }}
        />
      )}

      {/* ── Album lightbox ────────────────────────────── */}
      {albumLightbox !== null && albumDetail && (
        <Lightbox
          files={albumDetail.photos}
          index={albumLightbox}
          onClose={() => setAlbumLightbox(null)}
          onPrev={() => setAlbumLightbox((i) => (i - 1 + albumDetail.photos.length) % albumDetail.photos.length)}
          onNext={() => setAlbumLightbox((i) => (i + 1) % albumDetail.photos.length)}
          slideshowInterval={slideshowInterval}
          setSlideshowInterval={setSlideshowInterval}
          folderTree={folderTree}
          starredSet={starredSet}
          onToggleStar={isAdmin ? null : toggleStar}
          onAddToAlbum={openAlbumPicker}
          progressMap={progressMap}
          onSaveProgress={saveWatchProgress}
          onClearProgress={clearWatchProgress}
          onFileRemoved={() => {
            setAlbumLightbox(null);
            loadAlbumDetail(currentAlbumId);
          }}
        />
      )}

      {/* ── Continue Watching lightbox ─────────────────── */}
      {continueLightbox !== null && (
        <Lightbox
          files={continueWatching.map((v) => v.path)}
          index={continueLightbox}
          onClose={() => setContinueLightbox(null)}
          onPrev={() => setContinueLightbox((i) => (i - 1 + continueWatching.length) % continueWatching.length)}
          onNext={() => setContinueLightbox((i) => (i + 1) % continueWatching.length)}
          slideshowInterval={slideshowInterval}
          setSlideshowInterval={setSlideshowInterval}
          folderTree={folderTree}
          starredSet={starredSet}
          onToggleStar={isAdmin ? null : toggleStar}
          onAddToAlbum={openAlbumPicker}
          progressMap={progressMap}
          onSaveProgress={saveWatchProgress}
          onClearProgress={clearWatchProgress}
          onFileRemoved={() => {
            setContinueLightbox(null);
            loadContinueWatching();
          }}
        />
      )}

      {/* ── Add to Album picker ───────────────────────── */}
      {albumPickerTarget && (
        <AlbumPickerModal
          paths={albumPickerTarget}
          onClose={() => setAlbumPickerTarget(null)}
        />
      )}

      {/* ── Context menu ─────────────────────────────────── */}
      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x} y={ctxMenu.y}
          items={ctxMenu.items}
          onClose={() => setCtxMenu(null)}
        />
      )}

      {/* ── Move modal ───────────────────────────────────── */}
      {moveTarget && (
        <FolderMoveModal
          items={moveTarget.items}
          folderTree={folderTree}
          onClose={() => setMoveTarget(null)}
          onMoved={() => {
            loadMedia(currentPath);
            fetch("/api/tree").then((r) => r.json()).then((d) => setFolderTree(d.tree || []));
          }}
        />
      )}

      {/* ── Other modals ─────────────────────────────────── */}
      {showCreateFolder && (
        <CreateFolderModal
          currentPath={currentPath}
          onClose={() => setShowCreateFolder(false)}
          onCreated={() => {
            loadMedia(currentPath);
            fetch("/api/tree").then((r) => r.json()).then((d) => setFolderTree(d.tree || []));
          }}
        />
      )}
      {showUserManager && <UserManagerModal onClose={() => setShowUserManager(false)} />}
      {showActivityLog  && <ActivityLogModal onClose={() => setShowActivityLog(false)} />}
      {bgCtxMenu && (
        <ContextMenu
          x={bgCtxMenu.x}
          y={bgCtxMenu.y}
          onClose={() => setBgCtxMenu(null)}
          items={[
            {
              label: "Upload Photo",
              icon: (
                <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
                  <path d="M10 13V3M6 7l4-4 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M3 15v1a1 1 0 001 1h12a1 1 0 001-1v-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              ),
              action: () => fileInputRef.current?.click(),
            },
            {
              label: "New Folder",
              icon: (
                <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
                  <path d="M2 6a2 2 0 012-2h3.586a1 1 0 01.707.293L9.414 5.5H16a2 2 0 012 2v7a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" stroke="currentColor" strokeWidth="1.3" />
                  <path d="M10 9v4M8 11h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              ),
              action: () => setShowCreateFolder(true),
            },
          ]}
        />
      )}
          </div>
        </MobileAppShell>
      </DesktopAppShell>
    </BaseLayout>
  );
}

/* ── Inline icon components ─────────────────────────────── */
const EyeIcon = () => (
  <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
    <path d="M1 10s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6z" stroke="currentColor" strokeWidth="1.4"/>
    <circle cx="10" cy="10" r="2.5" stroke="currentColor" strokeWidth="1.4"/>
  </svg>
);
const CheckIcon = () => (
  <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
    <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.4"/>
    <path d="M7 10l2 2 4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
  </svg>
);
const CheckAllIcon = () => (
  <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
    <path d="M2 10l4 4 8-8M6 14l4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);
const DownloadIcon = () => (
  <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
    <path d="M10 3v10M6 9l4 4 4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M3 15v1a1 1 0 001 1h12a1 1 0 001-1v-1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
  </svg>
);
const MoveIcon = () => (
  <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
    <path d="M4 10h12M12 6l4 4-4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);
const TrashIcon = () => (
  <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
    <path d="M5 6h10M8 6V4h4v2M7 9v6M10 9v6M13 9v6M6 6l.75 10h6.5L14 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);
const FolderOpenIcon = () => (
  <svg viewBox="0 0 20 20" fill="none" width="14" height="14">
    <path d="M2 6a2 2 0 012-2h3.586a1 1 0 01.707.293L9.414 5.5H16a2 2 0 012 2v1H2V6z" stroke="currentColor" strokeWidth="1.3"/>
    <path d="M2 8.5h16l-1.5 7H3.5L2 8.5z" stroke="currentColor" strokeWidth="1.3"/>
  </svg>
);

/* ── Gallery Styles ─────────────────────────────────────── */
const gs = {
  mainContent: {
    marginLeft: 268,
    padding: "16px 16px 32px",   // was "0 12px 32px"
    minHeight: "100dvh",
    transition: "margin-left 0.3s",
  },
  desktopToolbar: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "10px 0 4px",
  },
  gridToolbar: {
    display: "flex", alignItems: "center", gap: 12,
    margin: "8px 0 2px",
    minHeight: 36,
    flexWrap: "wrap",
  },
  selectTool: {
    display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7,
    padding: "7px 12px",
    background: "var(--glass-bg)", border: "1px solid var(--glass-border)",
    borderRadius: 9, color: "var(--text-2)", cursor: "pointer",
    fontSize: "0.82rem", fontFamily: "inherit", fontWeight: 600,
  },
  selectToolActive: {
    background: "var(--accent-bg)", borderColor: "var(--accent-border)",
    color: "var(--accent)",
  },
  selectHint: {
    color: "var(--text-3)", fontSize: "0.78rem",
  },
  gridSelecting: {
    touchAction: "none",
    cursor: "crosshair",
  },
  marquee: {
    position: "fixed", zIndex: 100,
    pointerEvents: "none",
    background: "var(--accent-bg)",
    border: "1px solid var(--accent)",
    boxShadow: "0 0 0 1px var(--accent-glow)",
  },
  selectionBar: {
    display: "flex", alignItems: "center", gap: 8,
    margin: "10px 0 0",
    padding: "8px 14px",
    background: "var(--glass-bg)",
    backdropFilter: "blur(var(--glass-blur))",
    border: "1px solid var(--glass-border)",
    borderRadius: 14,
    flexWrap: "wrap",
  },
  selCancel: {
    display: "flex", alignItems: "center", gap: 6,
    background: "transparent", border: "none",
    color: "var(--text-2)", cursor: "pointer",
    fontSize: "0.84rem", fontFamily: "inherit",
  },
  selAction: {
    display: "flex", alignItems: "center", gap: 6,
    background: "var(--accent-bg)", border: "1px solid var(--accent-border)",
    borderRadius: 9, padding: "6px 12px",
    color: "var(--accent)", cursor: "pointer",
    fontSize: "0.82rem", fontFamily: "inherit", fontWeight: 600,
  },
  selDelete: {
    display: "flex", alignItems: "center", gap: 6,
    marginLeft: "auto",
    background: "rgba(255,107,107,0.1)",
    border: "1px solid rgba(255,107,107,0.3)",
    borderRadius: 9, padding: "6px 12px",
    color: "var(--error)", cursor: "pointer",
    fontSize: "0.82rem", fontFamily: "inherit", fontWeight: 600,
  },
  pathNav: {
    display: "flex", alignItems: "center", gap: 10,
    padding: "10px 0 0",
  },
  topBar: {
    display: "flex", alignItems: "center", gap: 10,
    padding: "8px 0",
    position: "sticky", top: 0,
    zIndex: 40,
    backdropFilter: "blur(12px)",
    WebkitBackdropFilter: "blur(12px)",
  },
  backBtn: {
    display: "flex", alignItems: "center", gap: 6,
    background: "var(--glass-bg)",
    border: "2px solid var(--glass-border)",
    padding: "7px 16px",
    color: "var(--text-1)", cursor: "pointer",
    fontSize: "0.84rem", fontFamily: "inherit", fontWeight: 600,
    boxShadow: "3px 3px 0 var(--glass-shadow)",
    backdropFilter: "blur(8px)",
    WebkitBackdropFilter: "blur(8px)",
    transition: "box-shadow 0.18s, background 0.18s",
    whiteSpace: "nowrap",
  },
  pathLabel: {
    fontSize: "0.82rem", color: "var(--text-3)",
    overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", flex: 1,
  },
  mediaCount: {
    color: "var(--color-text-secondary)",
    fontSize: "0.78rem",
  },
  newFolderBtn: {
    background: "var(--accent-bg)", border: "1px solid var(--accent-border)",
    borderRadius: 10, padding: "7px 12px",
    color: "var(--accent)", cursor: "pointer",
    fontSize: "0.82rem", fontFamily: "inherit", fontWeight: 600,
    whiteSpace: "nowrap",
  },
  uploadBtn: {
    display: "flex", alignItems: "center", gap: 6,
    background: "var(--accent-bg)", border: "1px solid var(--accent-border)",
    borderRadius: 10, padding: "7px 14px",
    color: "var(--accent)", cursor: "pointer", fontFamily: "inherit",
    fontSize: "0.84rem", fontWeight: 600,
    transition: "background 0.18s",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
    gap: 10,
    padding: "10px 0",
  },
  masonryGrid: {
    display: "block",
    columnWidth: 220,
    columnGap: 12,
    padding: "10px 0",
  },
  galleryToolbar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "10px 0",
    flexWrap: "wrap",
  },
  galleryToolbarTitle: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  galleryToolbarActions: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  toolbarBtn: {
    minHeight: 44,
    padding: "0 14px",
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text)",
    cursor: "pointer",
    fontWeight: 600,
  },
  toolbarSelect: {
    minHeight: 44,
    padding: "0 12px",
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text)",
  },
  layoutSwitcher: {
    display: "inline-flex",
    padding: 3,
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
  },
  layoutBtn: {
    minHeight: 38,
    padding: "0 10px",
    background: "transparent",
    border: "none",
    borderRadius: "var(--radius-sm)",
    color: "var(--color-text-secondary)",
    cursor: "pointer",
  },
  layoutBtnActive: {
    background: "var(--color-surface)",
    color: "var(--color-text)",
    boxShadow: "var(--shadow-sm)",
  },
  loadingState: {
    gridColumn: "1 / -1",
    display: "flex", alignItems: "center", justifyContent: "center",
    gap: 12, padding: 64, color: "var(--text-3)",
  },
  uploadNotice: {
    display: "flex", alignItems: "center", gap: 8,
    background: "var(--bg-mid)", border: "1px solid var(--accent-border)",
    color: "var(--text-1)", padding: "10px 14px",
    fontSize: "0.82rem", fontWeight: 500,
    margin: "0 0 10px",
  },
  uploadNoticeClose: {
    marginLeft: "auto", background: "transparent", border: "none",
    color: "var(--text-3)", cursor: "pointer", fontSize: "0.8rem",
    padding: "2px 4px", flexShrink: 0,
  },
  uploadProgress: {
    padding: "12px 14px",
    marginBottom: 10,
    background: "var(--color-surface)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-lg)",
  },
  uploadProgressText: {
    display: "flex",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 8,
    color: "var(--color-text-secondary)",
    fontSize: "0.78rem",
  },
  uploadProgressTrack: {
    height: 6,
    overflow: "hidden",
    background: "var(--color-elevated)",
    borderRadius: "var(--radius-pill)",
  },
  uploadProgressFill: {
    height: "100%",
    background: "var(--color-accent)",
    transition: "width 180ms ease",
  },
  emptyState: {
    gridColumn: "1 / -1",
    display: "flex", flexDirection: "column", alignItems: "center",
    justifyContent: "center", gap: 12, padding: 64,
  },
  emptyUploadBtn: {
    background: "var(--accent-bg)", border: "1px solid var(--accent-border)",
    borderRadius: 999, padding: "10px 20px",
    color: "var(--accent)", cursor: "pointer",
    fontSize: "0.86rem", fontFamily: "inherit", fontWeight: 600,
  },
  folderCard: {
    position: "relative",
    background: "var(--glass-bg)",
    border: "1px solid var(--glass-border)",
    borderRadius: 12, justifyContent: "center", aspectRatio: "1",
    cursor: "pointer",
    transition: "transform 0.18s, box-shadow 0.18s",
    display: "flex", flexDirection: "column",
    WebkitUserSelect: "none", userSelect: "none",
  },
  folderCardSelected: {
    border: "1.5px solid var(--accent)",
    background: "var(--accent-bg)",
    boxShadow: "0 0 0 2px var(--accent-glow)",
  },
  folderCardShared: {
    border: "1.5px solid var(--folder-shared-stroke)",
  },
  folderCardInner: {
    display: "flex", flexDirection: "column", alignItems: "center", gap: 8,
  },
  folderName: {
    fontSize: "0.78rem", fontWeight: 500, color: "var(--text-2)",
    textAlign: "center", overflow: "hidden", whiteSpace: "nowrap",
    textOverflow: "ellipsis", width: "100%",
  },
  sharedBadge: {
    fontSize: "0.6rem", fontWeight: 700, textTransform: "uppercase",
    letterSpacing: "0.04em", color: "var(--folder-shared-stroke)",
    background: "var(--folder-shared-fill)",
    border: "1px solid var(--folder-shared-stroke)",
    padding: "1px 6px", marginTop: 2,
  },
  folderCheckmark: {
    position: "absolute", top: 6, left: 6,
  },
  mediaCard: {
    aspectRatio: "1",
    background: "rgba(128,128,128,0.08)",
    border: "1px solid var(--glass-border)",
    borderRadius: 12, overflow: "hidden",
    position: "relative", cursor: "pointer",
    transition: "transform 0.18s, box-shadow 0.18s",
    WebkitUserSelect: "none", userSelect: "none",
  },
  mediaCardMasonry: {
    aspectRatio: "auto",
    marginBottom: 12,
  },
  mediaCardSelected: {
    border: "2px solid var(--accent)",
    boxShadow: "0 0 0 2px var(--accent-glow)",
  },
  mediaImg: {
    width: "100%", height: "100%", objectFit: "cover", display: "block",
  },
  mediaImgMasonry: {
    width: "100%",
    height: "auto",
    display: "block",
  },
  videoThumb: {
    width: "100%", height: "100%",
    background: "rgba(0,0,0,0.4)",
    display: "flex", alignItems: "center", justifyContent: "center",
  },
  videoUniform: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    display: "block",
  },
  videoMasonry: {
    width: "100%",
    height: "auto",
    display: "block",
  },
  videoPlayOverlay: {
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    pointerEvents: "none",
  },
  videoDuration: {
    position: "absolute",
    right: 8,
    bottom: 8,
    padding: "2px 6px",
    background: "rgba(17,18,22,.72)",
    color: "#fff",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.68rem",
  },
  selIndicator: {
    position: "absolute", top: 6, left: 6,
    filter: "drop-shadow(0 1px 3px rgba(0,0,0,0.5))",
  },
  starToggle: {
    position: "absolute", top: 6, right: 6,
    width: 26, height: 26,
    background: "rgba(0,0,0,0.45)",
    border: "none", cursor: "pointer",
    display: "flex", alignItems: "center", justifyContent: "center",
    filter: "drop-shadow(0 1px 3px rgba(0,0,0,0.5))",
  },
  pagination: {
    display: "flex", alignItems: "center", justifyContent: "center",
    gap: 6, padding: "16px 0",
  },
  pageBtn: {
    width: 34, height: 34, borderRadius: 9,
    background: "var(--glass-bg)", border: "1px solid var(--glass-border)",
    color: "var(--text-2)", cursor: "pointer",
    fontSize: "0.84rem", fontFamily: "inherit",
    display: "flex", alignItems: "center", justifyContent: "center",
    transition: "background 0.15s",
  },
  pageBtnActive: {
    background: "var(--accent-bg)", border: "1px solid var(--accent-border)",
    color: "var(--accent)", fontWeight: 700,
  },
  paginationBar: {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    gap: 12, padding: "10px 4px",
    flexWrap: "wrap",
  },
  fileCount: {
    fontSize: "0.78rem", color: "var(--text-3)", fontWeight: 500,
    whiteSpace: "nowrap",
  },
  
};