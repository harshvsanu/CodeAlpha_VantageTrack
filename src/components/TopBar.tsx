import React from 'react';
import { Camera, Menu, Square } from 'lucide-react';
import { useVision } from '../context/VisionContext';
import { NavSection } from '../vision/types';

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

const SECTION_TITLES: Record<NavSection, string> = {
  home: 'Home Dashboard',
  live: 'Live Detection',
  upload: 'Video Upload',
  monitor: 'Detection Monitor',
  analytics: 'Analytics Dashboard',
  history: 'Detection History',
  settings: 'Settings',
};

export const TopBar: React.FC<TopBarProps> = ({ onOpenMobileMenu }) => {
  const {
    activeSection,
    setActiveSection,
    isRunning,
    sourceName,
    startWebcam,
    stopProcessing,
    modelState,
  } = useVision();

  const handlePrimaryAction = async () => {
    if (isRunning) {
      stopProcessing(true);
    } else {
      setActiveSection('live');
      await startWebcam();
    }
  };

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-6 border-b border-slate-800/80 bg-[#0B0F17] px-4 sm:px-6">
      {/* Left: Mobile Menu + Breadcrumb */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-100 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className="hidden text-slate-500 sm:inline whitespace-nowrap">VantageTrack</span>
          <span className="hidden text-slate-700 sm:inline" aria-hidden="true">
            /
          </span>
          <h1 className="truncate font-display text-sm font-semibold text-slate-100 sm:text-base">
            {SECTION_TITLES[activeSection]}
          </h1>
          {isRunning && sourceName && (
            <>
              <span className="hidden text-slate-700 md:inline" aria-hidden="true">
                ·
              </span>
              <span className="hidden max-w-[220px] truncate text-xs text-slate-400 md:inline">
                {sourceName}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Right: Single Primary Action */}
      <div className="flex shrink-0 items-center">
        <button
          type="button"
          onClick={handlePrimaryAction}
          disabled={modelState === 'loading'}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50 ${
            isRunning
              ? 'bg-rose-600 text-white hover:bg-rose-500'
              : 'bg-blue-600 text-white hover:bg-blue-500'
          }`}
        >
          {isRunning ? (
            <>
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Stop Session</span>
            </>
          ) : (
            <>
              <Camera className="h-3.5 w-3.5" />
              <span>Start Live Camera</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
};
