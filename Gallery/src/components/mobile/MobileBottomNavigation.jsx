const Icon = ({ children }) => (
  <svg viewBox="0 0 24 24" fill="none" width="22" height="22" aria-hidden="true">
    {children}
  </svg>
);

function HomeIcon() {
  return <Icon><path d="M3 10.5L12 3l9 7.5V21h-6v-6h-6v6H3V10.5z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /></Icon>;
}

function LibraryIcon() {
  return <Icon><rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.7" /><path d="M8 4v16M12 9h5M12 13h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></Icon>;
}

function AlbumIcon() {
  return <Icon><rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="1.7" /><path d="M3 16l5-5 4 4 3-3 6 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></Icon>;
}

function StarIcon() {
  return <Icon><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /></Icon>;
}

function SettingsIcon() {
  return <Icon><circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.7" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></Icon>;
}

export default function MobileBottomNavigation({
  activeView,
  onNavigateHome,
  onNavigateLibrary,
  onNavigateAlbums,
  onNavigateStarred,
  onNavigateSettings,
}) {
  const items = [
    { key: "home", label: "Home", icon: <HomeIcon />, action: onNavigateHome },
    { key: "folder", label: "Library", icon: <LibraryIcon />, action: onNavigateLibrary },
    { key: "albums", label: "Albums", icon: <AlbumIcon />, action: onNavigateAlbums },
    { key: "starred", label: "Starred", icon: <StarIcon />, action: onNavigateStarred },
    { key: "settings", label: "Settings", icon: <SettingsIcon />, action: onNavigateSettings },
  ];

  return (
    <nav aria-label="Primary mobile navigation" style={styles.nav}>
      {items.map((item) => {
        const active = activeView === item.key || (item.key === "albums" && activeView === "album");
        return (
          <button
            key={item.key}
            type="button"
            onClick={item.action}
            aria-current={active ? "page" : undefined}
            style={{
              ...styles.item,
              color: active ? "var(--color-accent)" : "var(--color-text-secondary)",
            }}
          >
            {item.icon}
            <span style={styles.label}>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

const styles = {
  nav: {
    position: "fixed",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 520,
    minHeight: "calc(64px + env(safe-area-inset-bottom))",
    display: "grid",
    gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
    padding: "6px 8px env(safe-area-inset-bottom)",
    background: "var(--color-surface)",
    borderTop: "1px solid var(--color-border)",
  },
  item: {
    minWidth: 0,
    minHeight: 52,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    background: "transparent",
    border: "none",
    cursor: "pointer",
  },
  label: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    fontSize: "0.68rem",
    fontWeight: 650,
  },
};
