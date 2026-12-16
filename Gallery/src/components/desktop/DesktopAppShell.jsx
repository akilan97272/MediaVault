import { useState } from "react";
import DesktopSidebar from "./DesktopSidebar";
import DesktopTopBar from "./DesktopTopBar";
import ContextPanel from "./ContextPanel";

export default function DesktopAppShell({
  children,
  activeView,
  currentPath,
  folderTree,
  user,
  isAdmin,
  title,
  onNavigateHome,
  onNavigateLibrary,
  onNavigateAlbums,
  onNavigateStarred,
  onNavigateShared,
  onNavigateSettings,
  onNavigate,
  onManageUsers,
  onActivityLog,
  onUpload,
  onCreateFolder,
  searchQuery,
  onSearchChange,
  searchItems,
  onSearchSelect,
  searchError,
  layout,
  onLayoutChange,
  sortMode,
  onSortChange,
  contextPanelOpen,
  onToggleContextPanel,
  contextPanel,
  onBack,
}) {
  const [internalContextOpen, setInternalContextOpen] = useState(false);
  const panelOpen = contextPanelOpen ?? internalContextOpen;
  const togglePanel = onToggleContextPanel || (() => setInternalContextOpen((open) => !open));

  return (
    <div className="desktop-app-shell">
      <style>{`
        @media (max-width: 767px) {
          .desktop-sidebar,
          .desktop-topbar,
          .desktop-context-panel { display: none !important; }
          .desktop-shell-region { margin-left: 0 !important; }
        }
        @media (min-width: 768px) {
          .desktop-app-shell { display: block; }
          .desktop-shell-region {
            margin-left: 256px;
            transition: margin-left 180ms ease;
          }
          .desktop-shell-main {
            min-height: 100dvh;
          }
          .desktop-shell-main.with-context { margin-right: 288px; }
          .desktop-sidebar[style*="width: 72px"] + .desktop-shell-region {
            margin-left: 72px;
          }
        }
        @media (min-width: 768px) and (max-width: 1023px) {
          .desktop-sidebar {
            width: 72px !important;
          }
          .desktop-shell-region {
            margin-left: 72px !important;
          }
          .desktop-sidebar .desktop-sidebar-brand-text,
          .desktop-sidebar .desktop-sidebar-nav-label,
          .desktop-sidebar .desktop-sidebar-section-label,
          .desktop-sidebar .desktop-sidebar-folder-list,
          .desktop-sidebar .desktop-sidebar-account-text,
          .desktop-sidebar .desktop-sidebar-admin-actions,
          .desktop-sidebar .desktop-sidebar-collapse {
            display: none !important;
          }
        }
      `}</style>

      <DesktopSidebar
        activeView={activeView}
        currentPath={currentPath}
        folderTree={folderTree}
        user={user}
        isAdmin={isAdmin}
        onNavigateHome={onNavigateHome}
        onNavigateLibrary={onNavigateLibrary}
        onNavigateAlbums={onNavigateAlbums}
        onNavigateStarred={onNavigateStarred}
        onNavigateShared={onNavigateShared}
        onNavigateSettings={onNavigateSettings}
        onNavigate={onNavigate}
        onManageUsers={onManageUsers}
        onActivityLog={onActivityLog}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        searchItems={searchItems}
        onSearchSelect={onSearchSelect}
        searchError={searchError}
      />

      <div className="desktop-shell-region">
        <DesktopTopBar
          layout={layout}
          onLayoutChange={onLayoutChange}
          onUpload={onUpload}
          onBack={onBack}
        />

        <main
          className={`desktop-shell-main ${panelOpen ? "with-context" : ""}`}
        >
          {children}
        </main>
      </div>

      <ContextPanel
        open={panelOpen}
        onClose={togglePanel}
        title={contextPanel?.title}
        currentPath={contextPanel?.currentPath}
        mediaCount={contextPanel?.mediaCount}
        selectedCount={contextPanel?.selectedCount}
        selectedName={contextPanel?.selectedName}
      />
    </div>
  );
}
