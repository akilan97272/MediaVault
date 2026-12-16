import { useEffect, useMemo, useRef, useState } from "react";

const Icon = ({ children }) => (
  <svg viewBox="0 0 24 24" fill="none" width="18" height="18" aria-hidden="true">
    {children}
  </svg>
);

function HomeIcon() {
  return (
    <Icon>
      <path d="M3 10.5L12 3l9 7.5V21h-6v-6h-6v6H3V10.5z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </Icon>
  );
}

function LibraryIcon() {
  return (
    <Icon>
      <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 4v16M12 9h5M12 13h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </Icon>
  );
}

function AlbumIcon() {
  return (
    <Icon>
      <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3 16l5-5 4 4 3-3 6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </Icon>
  );
}

function StarIcon() {
  return (
    <Icon>
      <path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </Icon>
  );
}

function SharedIcon() {
  return (
    <Icon>
      <circle cx="9" cy="8" r="3" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="17" cy="9" r="2.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3 21c0-4 2.7-7 6-7s6 3 6 7M14 15c3.7 0 6 2.4 6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </Icon>
  );
}

function SettingsIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </Icon>
  );
}

function SearchIcon() {
  return (
    <Icon>
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.6" />
      <path d="M16 16l5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </Icon>
  );
}

function LogoutIcon() {
  return (
    <Icon>
      <path d="M10 4H5a2 2 0 00-2 2v12a2 2 0 002 2h5M15 8l4 4-4 4M19 12H9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </Icon>
  );
}

function FolderIcon({ shared }) {
  return (
    <Icon>
      <path d="M2.5 6.5A2.5 2.5 0 015 4h4l2 2h8a2.5 2.5 0 012.5 2.5v9A2.5 2.5 0 0119 20H5a2.5 2.5 0 01-2.5-2.5v-11z" stroke={shared ? "var(--color-accent)" : "currentColor"} strokeWidth="1.6" strokeLinejoin="round" />
    </Icon>
  );
}

function flattenTree(nodes, parent = "") {
  const result = [];
  for (const node of nodes || []) {
    const path = parent ? `${parent}/${node.name}` : node.name;
    result.push({ name: node.name, path, children: node.children || [] });
    result.push(...flattenTree(node.children || [], path));
  }
  return result;
}

export default function DesktopSidebar({
  activeView,
  currentPath,
  folderTree,
  user,
  isAdmin,
  onNavigateHome,
  onNavigateLibrary,
  onNavigateAlbums,
  onNavigateStarred,
  onNavigateShared,
  onNavigateSettings,
  onNavigate,
  onManageUsers,
  onActivityLog,
  searchQuery,
  onSearchChange,
  searchItems = [],
  onSearchSelect,
  searchError,
}) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("mv-desktop-sidebar-collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [expandedFolders, setExpandedFolders] = useState(() => new Set());
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem("mv-desktop-sidebar-collapsed", collapsed ? "1" : "0");
    } catch {
      // Collapse state remains available for the current session.
    }
  }, [collapsed]);

  useEffect(() => {
    function handleShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
        setTimeout(() => searchRef.current?.focus(), 0);
      }
      if (event.key === "Escape") setSearchOpen(false);
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const visibleFolders = useMemo(() => {
    const personalRoot = (folderTree || []).find((node) => node.name === user);
    return (personalRoot?.children || []).slice(0, 8).map((node) => ({
      ...node,
      path: `${user}/${node.name}`,
    }));
  }, [folderTree, user]);
  const filteredSearchItems = useMemo(() => {
    const query = (searchQuery || "").trim().toLowerCase();
    return searchItems
      .filter((item) => !query || item.label.toLowerCase().includes(query))
      .slice(0, 10);
  }, [searchItems, searchQuery]);

  const navItems = [
    { key: "home", label: "Home", icon: <HomeIcon />, action: onNavigateHome },
    { key: "folder", label: "Library", icon: <LibraryIcon />, action: onNavigateLibrary },
    ...(!isAdmin ? [
      { key: "albums", label: "Albums", icon: <AlbumIcon />, action: onNavigateAlbums },
      { key: "starred", label: "Starred", icon: <StarIcon />, action: onNavigateStarred },
    ] : []),
    { key: "shared", label: "Shared", icon: <SharedIcon />, action: onNavigateShared },
  ];

  function isActive(item) {
    if (item.key === "folder") return activeView === "folder";
    if (item.key === "home") return activeView === "home";
    if (item.key === "shared") return activeView === "folder" && (currentPath === "shared" || currentPath.startsWith("shared/"));
    return activeView === item.key || (item.key === "albums" && activeView === "album");
  }

  function toggleFolder(path) {
    setExpandedFolders((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function renderFolder(folder) {
    const active = activeView === "folder" && currentPath === folder.path;
    const hasChildren = folder.children.length > 0;
    const open = expandedFolders.has(folder.path);
    const shared = folder.path === "shared" || folder.path.startsWith("shared/");

    return (
      <div key={folder.path}>
        <div style={styles.folderRow}>
          {hasChildren && (
            <button
              type="button"
              onClick={() => toggleFolder(folder.path)}
              aria-label={`${open ? "Collapse" : "Expand"} ${folder.name}`}
              style={styles.folderToggle}
            >
              {open ? "⌄" : "›"}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate(folder.path)}
            title={collapsed ? folder.name : undefined}
            style={{
              ...styles.navItem,
              ...(active ? styles.navItemActive : {}),
              paddingLeft: hasChildren ? 5 : 14,
            }}
          >
            <FolderIcon shared={shared} />
            {!collapsed && <span style={styles.navLabel}>{folder.name}</span>}
          </button>
        </div>
        {!collapsed && open && folder.children.map((child) => {
          const childPath = `${folder.path}/${child.name}`;
          return (
            <button
              key={childPath}
              type="button"
              onClick={() => onNavigate(childPath)}
              style={{
                ...styles.childFolder,
                ...(currentPath === childPath ? styles.navItemActive : {}),
              }}
            >
              {child.name}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <aside
      className="desktop-sidebar"
      style={{ ...styles.sidebar, width: collapsed ? 72 : 256 }}
      aria-label="Primary navigation"
    >
      <div style={styles.brandRow}>
        <div style={styles.brandMark}>M</div>
        {!collapsed && (
          <div className="desktop-sidebar-brand-text" style={styles.brandText}>
            <span style={styles.brandName}>MediaVault</span>
            <span style={styles.brandSubtitle}>Private library</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="desktop-sidebar-collapse"
          style={styles.collapseButton}
        >
          {collapsed ? "›" : "‹"}
        </button>
      </div>

      <nav style={styles.nav}>
        {!collapsed && <span className="desktop-sidebar-section-label" style={styles.sectionLabel}>Workspace</span>}
        {navItems.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={item.action}
            title={collapsed ? item.label : undefined}
            aria-current={isActive(item) ? "page" : undefined}
            style={{
              ...styles.navItem,
              ...(isActive(item) ? styles.navItemActive : {}),
            }}
          >
            {item.icon}
            {!collapsed && <span className="desktop-sidebar-nav-label" style={styles.navLabel}>{item.label}</span>}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setSearchOpen((open) => !open)}
          title={collapsed ? "Search" : undefined}
          style={styles.navItem}
        >
          <SearchIcon />
          {!collapsed && <span style={styles.navLabel}>Search</span>}
        </button>

        {!collapsed && visibleFolders.length > 0 && (
          <>
            <span className="desktop-sidebar-section-label" style={styles.sectionLabel}>Folders</span>
            <div className="desktop-sidebar-folder-list" style={styles.folderList}>
              {visibleFolders.map(renderFolder)}
            </div>
          </>
        )}
      </nav>

      <div style={styles.bottom}>
        {isAdmin && (
          <div className="desktop-sidebar-admin-actions" style={styles.adminActions}>
            {!collapsed && <span className="desktop-sidebar-section-label" style={styles.sectionLabel}>Admin</span>}
            <button type="button" onClick={onManageUsers} title={collapsed ? "Manage users" : undefined} style={styles.navItem}>
              <span aria-hidden="true">◎</span>
              {!collapsed && <span className="desktop-sidebar-nav-label" style={styles.navLabel}>Manage users</span>}
            </button>
            <button type="button" onClick={onActivityLog} title={collapsed ? "Activity log" : undefined} style={styles.navItem}>
              <span aria-hidden="true">↗</span>
              {!collapsed && <span className="desktop-sidebar-nav-label" style={styles.navLabel}>Activity log</span>}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onNavigateSettings}
          title={collapsed ? "Settings" : undefined}
          style={{
            ...styles.navItem,
            ...(activeView === "settings" ? styles.navItemActive : {}),
          }}
        >
          <SettingsIcon />
          {!collapsed && <span className="desktop-sidebar-nav-label" style={styles.navLabel}>Settings</span>}
        </button>

        <div style={styles.account}>
          <div style={styles.avatar}>{user?.[0]?.toUpperCase() || "M"}</div>
          {!collapsed && (
            <div className="desktop-sidebar-account-text" style={styles.accountText}>
              <span style={styles.accountName}>{user || "User"}</span>
              <span style={styles.accountRole}>{isAdmin ? "Administrator" : "Private account"}</span>
            </div>
          )}
        </div>

        <a href="/logout" style={styles.logoutLink}>
          <LogoutIcon />
          {!collapsed && <span style={styles.navLabel}>Logout</span>}
        </a>
      </div>

      {searchOpen && (
        <div
          role="dialog"
          aria-label="Search media and folders"
          style={{
            ...styles.searchPanel,
            left: collapsed ? 72 : 256,
          }}
        >
          <input
            ref={searchRef}
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchChange?.(event.target.value)}
            aria-label="Search media and folders"
            placeholder="Search media and folders"
            style={styles.searchInput}
          />
          <span style={styles.searchShortcut}>⌘ K</span>
          {searchError && <div className="error-pill">{searchError}</div>}
          {!searchError && filteredSearchItems.length === 0 && (
            <div style={styles.searchEmpty}>No matches</div>
          )}
          {!searchError && filteredSearchItems.map((item) => (
            <button
              key={`${item.type}-${item.path}`}
              type="button"
              onClick={() => {
                onSearchSelect?.(item);
                setSearchOpen(false);
              }}
              style={styles.searchItem}
            >
              <span style={styles.searchType}>{item.type}</span>
              <span style={styles.searchLabel}>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}

const styles = {
  sidebar: {
    position: "fixed",
    inset: "0 auto 0 0",
    zIndex: 240,
    display: "flex",
    flexDirection: "column",
    background: "var(--color-surface)",
    borderRight: "1px solid var(--color-border)",
    transition: "width 180ms ease",
    overflow: "hidden",
  },
  brandRow: {
    minHeight: 64,
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "0 12px",
    borderBottom: "1px solid var(--color-border)",
  },
  brandMark: {
    width: 38,
    height: 38,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    background: "var(--color-accent)",
    borderRadius: "var(--radius-md)",
    color: "var(--color-accent-contrast)",
    fontFamily: "var(--font-editorial)",
    fontSize: "1.35rem",
  },
  brandText: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  brandName: {
    color: "var(--color-text)",
    fontWeight: 700,
  },
  brandSubtitle: {
    color: "var(--color-text-secondary)",
    fontSize: "0.72rem",
  },
  collapseButton: {
    width: 36,
    height: 36,
    marginLeft: "auto",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: "transparent",
    border: "none",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text-secondary)",
    cursor: "pointer",
  },
  nav: {
    flex: 1,
    overflowY: "auto",
    padding: "14px 10px",
  },
  sectionLabel: {
    display: "block",
    padding: "14px 10px 6px",
    color: "var(--color-text-secondary)",
    fontSize: "0.68rem",
    fontWeight: 700,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
  },
  navItem: {
    width: "100%",
    minHeight: 44,
    display: "flex",
    alignItems: "center",
    gap: 11,
    padding: "0 12px",
    background: "transparent",
    border: "none",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text-secondary)",
    cursor: "pointer",
    textAlign: "left",
    fontWeight: 600,
  },
  navItemActive: {
    background: "var(--accent-bg)",
    color: "var(--accent)",
  },
  navLabel: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  folderList: {
    display: "flex",
    flexDirection: "column",
    gap: 2,
  },
  folderRow: {
    display: "flex",
    alignItems: "center",
  },
  folderToggle: {
    width: 28,
    height: 44,
    background: "transparent",
    border: "none",
    color: "var(--color-text-secondary)",
    cursor: "pointer",
  },
  childFolder: {
    width: "calc(100% - 18px)",
    minHeight: 36,
    marginLeft: 18,
    padding: "0 12px",
    background: "transparent",
    border: "none",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text-secondary)",
    cursor: "pointer",
    textAlign: "left",
    fontSize: "0.78rem",
  },
  bottom: {
    padding: "10px",
    borderTop: "1px solid var(--color-border)",
  },
  adminActions: {
    marginBottom: 6,
  },
  account: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "10px 8px 2px",
  },
  avatar: {
    width: 36,
    height: 36,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    background: "var(--accent-bg)",
    borderRadius: "var(--radius-pill)",
    color: "var(--accent)",
    fontWeight: 700,
  },
  accountText: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  accountName: {
    color: "var(--color-text)",
    fontSize: "0.82rem",
    fontWeight: 650,
  },
  accountRole: {
    color: "var(--color-text-secondary)",
    fontSize: "0.68rem",
  },
  logoutLink: {
    minHeight: 44,
    display: "flex",
    alignItems: "center",
    gap: 11,
    padding: "0 12px",
    borderRadius: "var(--radius-md)",
    color: "var(--color-danger)",
    textDecoration: "none",
    fontWeight: 650,
  },
  searchPanel: {
    position: "fixed",
    top: 76,
    width: 360,
    maxWidth: "calc(100vw - 84px)",
    padding: 10,
    background: "var(--color-surface)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-lg)",
    boxShadow: "var(--shadow-md)",
    zIndex: 500,
  },
  searchInput: {
    width: "100%",
    height: 44,
    padding: "0 72px 0 12px",
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text)",
  },
  searchShortcut: {
    position: "absolute",
    top: 19,
    right: 20,
    color: "var(--color-text-secondary)",
    fontSize: "0.68rem",
  },
  searchEmpty: {
    padding: "18px 10px",
    color: "var(--color-text-secondary)",
    textAlign: "center",
    fontSize: "0.82rem",
  },
  searchItem: {
    width: "100%",
    display: "grid",
    gridTemplateColumns: "54px 1fr",
    gap: 8,
    alignItems: "center",
    padding: "9px 10px",
    background: "transparent",
    border: "none",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text)",
    cursor: "pointer",
    textAlign: "left",
  },
  searchType: {
    color: "var(--color-text-secondary)",
    fontSize: "0.66rem",
    fontWeight: 700,
    textTransform: "uppercase",
  },
  searchLabel: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
};
