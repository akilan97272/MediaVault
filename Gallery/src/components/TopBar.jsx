import { useEffect, useRef, useState } from "react";
import { useTheme } from "../context/ThemeContext";

const THEME_LABELS = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

function ThemeIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" width="18" height="18" aria-hidden="true">
      <circle cx="10" cy="10" r="3.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.35 4.35l1.4 1.4M14.25 14.25l1.4 1.4M4.35 15.65l1.4-1.4M14.25 5.75l1.4-1.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" width="20" height="20" aria-hidden="true">
      <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" width="18" height="18" aria-hidden="true">
      <path d="M10 13V3M6 7l4-4 4 4M3 13v3a1 1 0 001 1h12a1 1 0 001-1v-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function TopBar({
  breadcrumb = "All Media",
  onMenuClick,
  onUpload,
  user,
  isAdmin,
  onManageUsers,
  mobileOnly = false,
}) {
  const { theme, setTheme } = useTheme();
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!themeMenuOpen && !accountMenuOpen) return;
    const closeMenus = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setThemeMenuOpen(false);
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", closeMenus);
    return () => window.removeEventListener("mousedown", closeMenus);
  }, [themeMenuOpen, accountMenuOpen]);

  const selectTheme = (nextTheme) => {
    setTheme(nextTheme);
    setThemeMenuOpen(false);
  };

  return (
    <header className={`mv-topbar ${mobileOnly ? "mv-topbar-mobile-only" : ""}`} style={styles.topbar}>
      <div className="mv-topbar-mobile-control" style={styles.mobileControl}>
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation"
          style={styles.iconButton}
        >
          <MenuIcon />
        </button>
        <div style={styles.mobileTitle}>
          <span style={styles.brandText}>MediaVault</span>
          <span style={styles.mobileBreadcrumb}>{breadcrumb}</span>
        </div>
      </div>

      <div className="mv-topbar-desktop-title" style={styles.titleBlock}>
        <span style={styles.eyebrow}>MediaVault</span>
        <h1 style={styles.title}>{breadcrumb}</h1>
      </div>

      <div ref={menuRef} style={styles.actions}>
        {onUpload && (
          <button type="button" onClick={onUpload} style={styles.uploadButton}>
            <UploadIcon />
            <span>Upload</span>
          </button>
        )}

        <div style={styles.menuAnchor}>
          <button
            type="button"
            onClick={() => setThemeMenuOpen((open) => !open)}
            aria-haspopup="menu"
            aria-expanded={themeMenuOpen}
            style={styles.iconButton}
            title={`Theme: ${THEME_LABELS[theme]}`}
          >
            <ThemeIcon />
          </button>
          {themeMenuOpen && (
            <div role="menu" style={styles.menu}>
              {THEME_ORDER.map((option) => (
                <button
                  key={option}
                  type="button"
                  role="menuitem"
                  onClick={() => selectTheme(option)}
                  style={{
                    ...styles.menuItem,
                    ...(theme === option ? styles.menuItemActive : {}),
                  }}
                >
                  {THEME_LABELS[option]}
                  {theme === option && <span aria-hidden="true">✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        {user && (
          <div style={styles.menuAnchor}>
            <button
              type="button"
              onClick={() => setAccountMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={accountMenuOpen}
              style={styles.accountButton}
            >
              <span style={styles.avatar}>{user[0]?.toUpperCase()}</span>
              <span style={styles.accountName}>{user}</span>
              <span aria-hidden="true">⌄</span>
            </button>
            {/* {accountMenuOpen && (
              <div role="menu" style={styles.menu}>
                {isAdmin && onManageUsers && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onManageUsers();
                      setAccountMenuOpen(false);
                    }}
                    style={styles.menuItem}
                  >
                    Manage users
                  </button>
                )}
                <a href="/logout" role="menuitem" style={styles.menuLink}>
                  Sign out
                </a>
              </div>
            )} */}
          </div>
        )}
      </div>

      <style>{`
        @media (max-width: 767px) {
          .mv-topbar {
            position: fixed !important;
            top: 0;
            left: 0;
            right: 0;
            height: calc(58px + env(safe-area-inset-top));
            padding-top: env(safe-area-inset-top) !important;
            z-index: 220;
          }
          .mv-topbar-mobile-control { display: flex !important; }
          .mv-topbar-desktop-title { display: none !important; }
        }
        @media (min-width: 768px) {
          .mv-topbar-mobile-control { display: none !important; }
          .mv-topbar-mobile-only { display: none !important; }
        }
      `}</style>
    </header>
  );
}

const THEME_ORDER = ["light", "dark", "system"];

const styles = {
  topbar: {
    position: "sticky",
    top: 0,
    zIndex: 180,
    minHeight: 64,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    padding: "8px 12px",
    background: "color-mix(in srgb, var(--color-surface) 94%, transparent)",
    borderBottom: "1px solid var(--color-border)",
  },
  mobileControl: {
    display: "none",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  mobileTitle: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  brandText: {
    fontFamily: "var(--font-editorial)",
    fontStyle: "italic",
    fontSize: "1.1rem",
    color: "var(--color-text)",
  },
  mobileBreadcrumb: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: "var(--color-text-secondary)",
    fontSize: "0.72rem",
  },
  titleBlock: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  eyebrow: {
    color: "var(--color-text-secondary)",
    fontSize: "0.72rem",
    fontWeight: 650,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
  },
  title: {
    margin: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: "var(--color-text)",
    fontSize: "1.05rem",
    fontWeight: 650,
  },
  actions: {
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  iconButton: {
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
  },
  uploadButton: {
    minHeight: 44,
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    padding: "0 14px",
    background: "var(--color-accent)",
    border: "1px solid transparent",
    borderRadius: "var(--radius-md)",
    color: "var(--color-accent-contrast)",
    cursor: "pointer",
    fontWeight: 650,
  },
  menuAnchor: {
    position: "relative",
  },
  menu: {
    position: "absolute",
    top: "calc(100% + 8px)",
    right: 0,
    minWidth: 180,
    padding: 6,
    background: "var(--color-surface)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-lg)",
    boxShadow: "var(--shadow-md)",
    zIndex: 400,
  },
  menuItem: {
    width: "100%",
    minHeight: 44,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "0 12px",
    background: "transparent",
    border: "none",
    borderRadius: "var(--radius-md)",
    color: "var(--color-text)",
    cursor: "pointer",
    textAlign: "left",
    textDecoration: "none",
  },
  menuItemActive: {
    background: "var(--accent-bg)",
    color: "var(--accent)",
  },
  accountButton: {
    minHeight: 44,
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    padding: "0 10px",
    background: "var(--color-elevated)",
    border: "1px solid var(--color-border)",
    borderRadius: "var(--radius-pill)",
    color: "var(--color-text)",
    cursor: "pointer",
  },
  avatar: {
    width: 28,
    height: 28,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: "var(--accent-bg)",
    borderRadius: "var(--radius-pill)",
    color: "var(--accent)",
    fontWeight: 700,
  },
  accountName: {
    maxWidth: 120,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  menuLink: {
    minHeight: 44,
    display: "flex",
    alignItems: "center",
    padding: "0 12px",
    borderRadius: "var(--radius-md)",
    color: "var(--color-danger)",
    textDecoration: "none",
  },
};
