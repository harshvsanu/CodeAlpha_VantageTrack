/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { AnalyticsDashboardView } from './components/views/AnalyticsDashboardView';
import { DetectionHistoryView } from './components/views/DetectionHistoryView';
import { DetectionMonitorView } from './components/views/DetectionMonitorView';
import { HomeDashboard } from './components/views/HomeDashboard';
import { LiveDetectionView } from './components/views/LiveDetectionView';
import { SettingsView } from './components/views/SettingsView';
import { VideoUploadView } from './components/views/VideoUploadView';
import { useVision, VisionProvider } from './context/VisionContext';

const DashboardShell: React.FC = () => {
  const { activeSection } = useVision();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const renderSection = () => {
    switch (activeSection) {
      case 'home':
        return <HomeDashboard />;
      case 'live':
        return <LiveDetectionView />;
      case 'upload':
        return <VideoUploadView />;
      case 'monitor':
        return <DetectionMonitorView />;
      case 'analytics':
        return <AnalyticsDashboardView />;
      case 'history':
        return <DetectionHistoryView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <HomeDashboard />;
    }
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#0B0F17] text-slate-100">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1400px]">{renderSection()}</div>
        </main>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <VisionProvider>
      <DashboardShell />
    </VisionProvider>
  );
}
