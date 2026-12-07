import React from 'react';
import {
  Activity,
  BarChart3,
  Camera,
  FileVideo,
  History,
  LayoutDashboard,
  ScanEye,
  Settings,
  X,
} from 'lucide-react';
import { useVision } from '../context/VisionContext';
import { NavSection } from '../vision/types';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home Dashboard', icon: LayoutDashboard },
  { id: 'live', label: 'Live Detection', icon: Camera },
  { id: 'upload', label: 'Video Upload', icon: FileVideo },
  { id: 'monitor', label: 'Detection Monitor', icon: ScanEye },
  { id: 'analytics', label: 'Analytics Dashboard', icon: BarChart3 },
  { id: 'history', label: 'Detection History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const {
    activeSection,
    setActiveSection,
    modelState,
    computeBackend,
    settings,
    isRunning,
    fps,
    activeTracks,
  } = useVision();

  const handleSelect = (id: NavSection) => {
    setActiveSection(id);
    onCloseMobile();
  };

  const content = (
    <div className="flex h-full w-60 flex-col border-r border-slate-800/80 bg-[#0D121C]">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5">
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-white">
            <Activity className="h-4 w-4" />
          </span>
          <span className="font-display text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap">
            VantageTrack
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                active
                  ? 'bg-blue-600/15 text-blue-400'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-500'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Real Active Runtime Summary */}
      <div className="border-t border-slate-800/80 px-5 py-4 text-xs text-slate-400">
        <div className="flex items-center justify-between">
          <span className="text-slate-500">Inference Engine</span>
          <span className="font-mono text-slate-200">
            {modelState === 'ready'
              ? computeBackend.toUpperCase()
              : modelState === 'loading'
              ? 'Loading'
              : 'Error'}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between">
          <span className="text-slate-500">Tracker</span>
          <span className="font-mono text-slate-200 uppercase">
            {settings.trackerAlgorithm === 'deepsort'
              ? 'Deep SORT'
              : settings.trackerAlgorithm === 'bytetrack'
              ? 'ByteTrack'
              : 'SORT'}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between">
          <span className="text-slate-500">Stream</span>
          <span className="font-mono tabular-nums text-slate-200">
            {isRunning ? `${fps.toFixed(1)} FPS · ${activeTracks.length} obj` : 'Idle'}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block lg:shrink-0">{content}</aside>

      {/* Mobile slide-over sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full">{content}</div>
        </div>
      )}
    </>
  );
};
