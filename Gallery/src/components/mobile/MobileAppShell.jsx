import { useState } from "react";
import MobileHeader from "./MobileHeader";
import MobileBottomNavigation from "./MobileBottomNavigation";
import MobileSearch from "./MobileSearch";
import MobileFolderBrowser from "./MobileFolderBrowser";

export default function MobileAppShell({
  children,
  activeView,
  title,
  mediaCount,
  onBack,
  onNavigateHome,
  onNavigateLibrary,
  onNavigateAlbums,
  onNavigateStarred,
  onNavigateSettings,
  onUpload,
  layout,
  onLayoutChange,
  sortMode,
  onSortChange,
  searchQuery,
  onSearchChange,
  searchItems = [],
  onSearchSelect,
  folderTree,
  user,
  currentPath,
  onNavigateFolder,
  onCreateFolder,
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [folderOpen, setFolderOpen] = useState(false);
  const showLibraryToolbar = activeView === "folder";

  return (
    <div className="mobile-app-shell">
      <style>{`
        @media (max-width: 767px) {
          .mobile-app-shell { display: block; }
          .mobile-app-content {
            min-height: 100dvh;
            padding-top: ${showLibraryToolbar ? "118px" : "68px"};
            padding-bottom: calc(76px + env(safe-area-inset-bottom));
          }
        }
        /* On desktop the page content is nested inside this component, so it
           must stay visible. Only the mobile chrome (header, bottom nav,
           search, folder browser) is hidden. */
        @media (min-width: 768px) {
          .mobile-app-shell { display: block; }
          .mobile-chrome { display: none !important; }
          .mobile-app-content { padding: 0; min-height: 0; }
        }
      `}</style>

      <div className="mobile-chrome">
      <MobileHeader
        title={title}
        mediaCount={mediaCount}
        onBack={onBack}
        onSearch={() => setSearchOpen(true)}
        onUpload={onUpload}
        onOpenFolders={() => setFolderOpen(true)}
        layout={layout}
        onLayoutChange={onLayoutChange}
        sortMode={sortMode}
        onSortChange={onSortChange}
        showLibraryToolbar={showLibraryToolbar}
      />

      </div>

      <div className="mobile-app-content">{children}</div>

      <div className="mobile-chrome">
      <MobileBottomNavigation
        activeView={activeView}
        onNavigateHome={onNavigateHome}
        onNavigateLibrary={onNavigateLibrary}
        onNavigateAlbums={onNavigateAlbums}
        onNavigateStarred={onNavigateStarred}
        onNavigateSettings={onNavigateSettings}
      />

      <MobileSearch
        open={searchOpen}
        query={searchQuery}
        onQueryChange={onSearchChange}
        items={searchItems}
        onSelect={(item) => {
          onSearchSelect(item);
          setSearchOpen(false);
        }}
        onClose={() => setSearchOpen(false)}
      />

      <MobileFolderBrowser
        open={folderOpen}
        onClose={() => setFolderOpen(false)}
        folderTree={folderTree}
        user={user}
        currentPath={currentPath}
        onNavigate={onNavigateFolder}
        onCreateFolder={onCreateFolder}
      />
      </div>
    </div>
  );
}
