import { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Grid3x3,
  Move,
  PlusSquare,
  RotateCcw,
  RotateCw,
  Scan,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { ALLOYS, ALLOY_MAP, computeBarMassKg } from '../data/alloys';
import { ARUCO_DICT_OPTIONS, type ArucoDictId } from '../scene/arucoRuntime';
import type {
  AlloyId,
  BarConfig,
  CameraPreset,
  InteractionMode,
  PlacedBar,
} from '../types/ar';

interface ControlDockProps {
  config: BarConfig;
  selectedBar: PlacedBar | null;
  barsCount: number;
  mode: InteractionMode;
  nextRotationDeg: number;
  cameraEnabled: boolean;
  xrSupported: boolean;
  xrActive: boolean;
  markerSrc: string;
  markerWidthCm: number;
  arucoDict: ArucoDictId;
  arucoId: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onModeChange: (mode: InteractionMode) => void;
  onAlloyChange: (alloyId: AlloyId) => void;
  onDimensionChange: (key: 'length' | 'width' | 'height', value: number) => void;
  onRoughnessChange: (roughness: number) => void;
  onRotationChange: (deg: number) => void;
  onToggleGrid: () => void;
  onTogglePoints: () => void;
  onToggleShadow: () => void;
  onToggleHalfCircle: () => void;
  onArcRadiusChange: (radiusM: number) => void;
  onArcDirectionChange: (direction: 'left' | 'right') => void;
  onArcFacingChange: (facing: 'front' | 'rear') => void;
  onCarWidthChange: (widthM: number) => void;
  onWheelbaseChange: (wheelbaseM: number) => void;
  onToggleCamera: () => void;
  onToggleXr: () => void;
  onMarkerUpload: (file: File) => void;
  onMarkerWidthChange: (cm: number) => void;
  onArucoDictChange: (dict: ArucoDictId) => void;
  onArucoIdChange: (id: number) => void;
  onCameraPreset: (preset: CameraPreset) => void;
  onUndo: () => void;
  onClear: () => void;
  onResetScene: () => void;
  carPlaying: boolean;
  carSpeed: number;
  onToggleCarAnimation: () => void;
  onSetCarSpeed: (mps: number) => void;
}

type DockTab = 'placement' | 'bar' | 'ar';

export function ControlDock({
  config,
  selectedBar,
  barsCount,
  mode,
  nextRotationDeg,
  cameraEnabled,
  xrSupported,
  xrActive,
  markerSrc,
  markerWidthCm,
  arucoDict,
  arucoId,
  collapsed,
  onToggleCollapse,
  onModeChange,
  onAlloyChange,
  onDimensionChange,
  onRoughnessChange,
  onRotationChange,
  onToggleGrid,
  onTogglePoints,
  onToggleShadow,
  onToggleHalfCircle,
  onArcRadiusChange,
  onArcDirectionChange,
  onArcFacingChange,
  onCarWidthChange,
  onWheelbaseChange,
  onToggleCamera,
  onToggleXr,
  onMarkerUpload,
  onMarkerWidthChange,
  onArucoDictChange,
  onArucoIdChange,
  onCameraPreset,
  onUndo,
  onClear,
  onResetScene,
  carPlaying,
  carSpeed,
  onToggleCarAnimation,
  onSetCarSpeed,
}: ControlDockProps) {
  const [activeTab, setActiveTab] = useState<DockTab>('placement');
  const activeAlloy = ALLOY_MAP[config.alloyId];
  const massKg = computeBarMassKg(config.dimensions, config.alloyId);

  return (
    <div
      className={`pointer-events-none fixed bottom-4 left-1/2 z-20 flex w-[min(860px,94vw)] -translate-x-1/2 flex-col items-center transition-transform duration-200 ease-out ${
        collapsed ? 'translate-y-[calc(100%-36px)]' : 'translate-y-0'
      }`}
    >
      {/* Collapse / expand handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        className="pointer-events-auto flex h-9 items-center gap-1.5 border border-b-0 border-white/10 bg-[#14171c]/95 px-4 text-xs font-medium text-zinc-300 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-t-md whitespace-nowrap shrink-0"
      >
        {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
      </button>

      {/* Main unified bottom dock (solid opaque rgba surface — no backdrop-filter over WebGL) */}
      <div className="pointer-events-auto w-full border border-white/10 bg-[#14171c]/95 shadow-2xl rounded-md">
        {/* Top segmented tab row + live compact spec readout */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 px-4 py-2.5">
          <div className="flex items-center gap-1 bg-white/[0.04] p-0.5 rounded-md">
            {(
              [
                { id: 'placement', label: 'Placement' },
                { id: 'bar', label: 'Metal Bar' },
                { id: 'ar', label: 'AR Floor' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  activeTab === tab.id
                    ? 'bg-amber-500 text-zinc-950'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
            <span className="text-zinc-200 font-medium">{activeAlloy.name}</span>
            <span aria-hidden="true">·</span>
            <span>
              {config.dimensions.length.toFixed(2)} m ×{' '}
              {(config.dimensions.width * 100).toFixed(1)} cm ×{' '}
              {(config.dimensions.height * 100).toFixed(1)} cm
            </span>
            <span aria-hidden="true">·</span>
            <span>{massKg.toFixed(1)} kg</span>
          </div>
        </div>

        {/* Active tab content */}
        <div className="px-4 py-3.5">
          {activeTab === 'placement' && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              {/* Mode selector */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onModeChange('place')}
                  className={`flex h-9 items-center gap-2 px-3.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    mode === 'place'
                      ? 'border-amber-500/80 bg-amber-500/15 text-amber-300'
                      : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
                  }`}
                >
                  <PlusSquare className="h-3.5 w-3.5" />
                  <span>Tap to Place</span>
                </button>
                <button
                  type="button"
                  onClick={() => onModeChange('move')}
                  className={`flex h-9 items-center gap-2 px-3.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    mode === 'move'
                      ? 'border-amber-500/80 bg-amber-500/15 text-amber-300'
                      : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
                  }`}
                >
                  <Move className="h-3.5 w-3.5" />
                  <span>Select & Move</span>
                </button>
              </div>

              {/* Yaw rotation slider */}
              <div className="flex min-w-[180px] flex-1 max-w-[260px] flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-zinc-400 tabular-nums">
                  <span>{selectedBar ? `${selectedBar.label} rotation` : 'Next bar rotation'}</span>
                  <span className="font-mono text-zinc-200">{Math.round(nextRotationDeg)}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={5}
                  value={nextRotationDeg}
                  onChange={(e) => onRotationChange(Number(e.target.value))}
                  aria-label="Metal bar yaw rotation in degrees"
                  className="studio-slider"
                />
              </div>

              {/* Quick actions */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onRotationChange((nextRotationDeg + 45) % 360)}
                  title="Rotate 45 degrees"
                  className="flex h-9 items-center gap-1.5 border border-white/10 bg-white/[0.03] px-3 text-xs font-medium text-zinc-200 rounded transition-colors hover:bg-white/[0.08] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>45°</span>
                </button>
                <button
                  type="button"
                  onClick={onUndo}
                  disabled={barsCount === 0}
                  className="flex h-9 items-center gap-1.5 border border-white/10 bg-white/[0.03] px-3 text-xs font-medium text-zinc-200 rounded transition-colors hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  onClick={onClear}
                  disabled={barsCount === 0}
                  className="flex h-9 items-center gap-1.5 border border-white/10 bg-white/[0.03] px-3 text-xs font-medium text-zinc-200 rounded transition-colors hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
                <button
                  type="button"
                  onClick={onResetScene}
                  title="Reset default center bar"
                  className="flex h-9 items-center justify-center border border-white/10 bg-white/[0.03] px-2.5 text-xs text-zinc-300 rounded transition-colors hover:bg-white/[0.08] hover:text-white shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {activeTab === 'bar' && (
            <div className="flex flex-col gap-3.5">
              {/* Alloy swatches */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {ALLOYS.map((alloy) => {
                    const selected = alloy.id === config.alloyId;
                    return (
                      <button
                        key={alloy.id}
                        type="button"
                        onClick={() => onAlloyChange(alloy.id)}
                        className={`flex h-9 items-center gap-2 rounded border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                          selected
                            ? 'border-amber-500 bg-white/[0.08] text-white'
                            : 'border-white/10 bg-white/[0.02] text-zinc-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-sm border border-white/20 shrink-0"
                          style={{ background: alloy.swatchGradient }}
                        />
                        <span>{alloy.name}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs text-zinc-400">{activeAlloy.grade}</span>
              </div>

              {/* Dimensions + roughness sliders */}
              <div className="grid grid-cols-2 gap-x-5 gap-y-2.5 sm:grid-cols-4">
                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-zinc-400">Length</span>
                    <span className="font-mono text-zinc-200">
                      {config.dimensions.length.toFixed(2)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.5}
                    step={0.05}
                    value={config.dimensions.length}
                    onChange={(e) => onDimensionChange('length', Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-zinc-400">Width</span>
                    <span className="font-mono text-zinc-200">
                      {(config.dimensions.width * 100).toFixed(1)} cm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.02}
                    max={0.15}
                    step={0.005}
                    value={config.dimensions.width}
                    onChange={(e) => onDimensionChange('width', Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-zinc-400">Height</span>
                    <span className="font-mono text-zinc-200">
                      {(config.dimensions.height * 100).toFixed(1)} cm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.01}
                    max={0.1}
                    step={0.005}
                    value={config.dimensions.height}
                    onChange={(e) => onDimensionChange('height', Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-zinc-400">Roughness</span>
                    <span className="font-mono text-zinc-200">{config.roughness.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.08}
                    max={0.75}
                    step={0.01}
                    value={config.roughness}
                    onChange={(e) => onRoughnessChange(Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'ar' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Toggle plane visuals & live webcam */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleXr}
                    title={
                      xrSupported
                        ? 'Launch WebXR image-tracking + floor AR'
                        : 'WebXR requires an ARCore-compatible phone over HTTPS'
                    }
                    className={`flex h-9 items-center gap-2 rounded border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      xrActive
                        ? 'border-amber-400 bg-amber-500 text-zinc-950'
                        : 'border-amber-500/60 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                    }`}
                  >
                    <Scan className="h-3.5 w-3.5" />
                    <span>{xrActive ? 'Exit WebXR AR' : 'Enter WebXR AR'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleCamera}
                    className={`flex h-9 items-center gap-2 rounded border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      cameraEnabled
                        ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                        : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
                    }`}
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>{cameraEnabled ? 'Stop Camera' : 'ArUco Camera'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleGrid}
                    className={`flex h-9 items-center gap-2 rounded border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      config.showPlaneGrid
                        ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                        : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
                    }`}
                  >
                    <Grid3x3 className="h-3.5 w-3.5" />
                    <span>Floor Grid</span>
                  </button>
                  <button
                    type="button"
                    onClick={onTogglePoints}
                    className={`hidden sm:flex h-9 items-center gap-2 rounded border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      config.showFeaturePoints
                        ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                        : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
                    }`}
                  >
                    <span>Feature Points</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleHalfCircle}
                    className={`flex h-9 items-center gap-2 rounded border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      config.showHalfCircle
                        ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                        : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
                    }`}
                  >
                    <span>{config.arcRadiusM.toFixed(1)} m Path</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleShadow}
                    className={`hidden sm:flex h-9 items-center gap-2 rounded border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      config.showContactShadow
                        ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                        : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
                    }`}
                  >
                    <span>Shadow</span>
                  </button>
                  {config.showHalfCircle && (
                    <div className="flex flex-wrap items-center gap-3 pl-1">
                      <div className="flex items-center gap-0.5 rounded-md bg-white/[0.05] p-0.5">
                        {(['left', 'right'] as const).map((dir) => (
                          <button
                            key={dir}
                            type="button"
                            onClick={() => onArcDirectionChange(dir)}
                            className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                              config.arcDirection === dir
                                ? 'bg-amber-500 text-zinc-950'
                                : 'text-zinc-300 hover:text-white'
                            }`}
                          >
                            {dir}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-0.5 rounded-md bg-white/[0.05] p-0.5">
                        {(
                          [
                            { id: 'front', label: 'Ahead' },
                            { id: 'rear', label: 'Rear Side' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onArcFacingChange(opt.id)}
                            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                              config.arcFacing === opt.id
                                ? 'bg-amber-500 text-zinc-950'
                                : 'text-zinc-300 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <label className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                        <span>Radius</span>
                        <input
                          type="range"
                          min={3.0}
                          max={8.0}
                          step={0.1}
                          value={config.arcRadiusM}
                          onChange={(e) => onArcRadiusChange(Number(e.target.value))}
                          aria-label="Turning radius in meters"
                          className="studio-slider w-20"
                        />
                        <span className="font-mono text-zinc-200 w-10">
                          {config.arcRadiusM.toFixed(1)}m
                        </span>
                      </label>
                      <label className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                        <span>Width</span>
                        <input
                          type="range"
                          min={1.4}
                          max={2.2}
                          step={0.01}
                          value={config.carWidthM}
                          onChange={(e) => onCarWidthChange(Number(e.target.value))}
                          aria-label="Car wheel track width in meters"
                          className="studio-slider w-16"
                        />
                        <span className="font-mono text-zinc-200 w-10">
                          {config.carWidthM.toFixed(2)}m
                        </span>
                      </label>
                      <label className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                        <span className="text-sky-300">Front WB</span>
                        <input
                          type="range"
                          min={2.0}
                          max={3.2}
                          step={0.01}
                          value={config.wheelbaseM}
                          onChange={(e) => onWheelbaseChange(Number(e.target.value))}
                          aria-label="Wheelbase in meters for front wheel outline"
                          className="studio-slider w-16"
                        />
                        <span className="font-mono text-sky-200 w-10">
                          {config.wheelbaseM.toFixed(2)}m
                        </span>
                      </label>
                      {/* Car animation controls */}
                      <div className="flex items-center gap-2 rounded-md bg-white/[0.04] p-0.5">
                        <button
                          type="button"
                          onClick={onToggleCarAnimation}
                          className={`flex h-9 items-center gap-2 rounded border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                            carPlaying
                              ? 'border-amber-500/70 bg-amber-500/15 text-amber-300'
                              : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
                          }`}
                        >
                          <span className={`text-${carPlaying ? 'amber' : 'zinc'}`}>
                            {carPlaying ? '⏸' : '▶'}
                          </span>
                          <span>Car</span>
                        </button>
                        <label className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                          <span>Speed</span>
                          <input
                            type="range"
                            min={0.1}
                            max={4.0}
                            step={0.1}
                            value={carSpeed}
                            onChange={(e) => onSetCarSpeed(Number(e.target.value))}
                            aria-label="Car animation speed in m/s"
                            className="studio-slider w-16"
                          />
                          <span className="font-mono text-zinc-200 w-10">{carSpeed.toFixed(1)}m/s</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                {/* Smooth camera angles */}
                <div className="hidden md:flex items-center gap-1 bg-white/[0.04] p-0.5 rounded-md">
                  {(
                    [
                      { id: 'hero', label: 'Hero' },
                      { id: 'low', label: 'Low' },
                      { id: 'top', label: 'Top' },
                      { id: 'orbit', label: 'Side' },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onCameraPreset(preset.id)}
                      className="px-3 py-1.5 text-xs font-medium text-zinc-300 rounded transition-colors hover:bg-white/[0.08] hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Real ArUco Marker & Dictionary row (works in ArUco Camera with zero Chrome flags) */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/8 pt-2.5">
                <div className="flex items-center gap-3">
                  <img
                    src={markerSrc}
                    alt="ArUco tracking marker"
                    className="h-10 w-10 rounded border border-white/20 bg-white object-contain shrink-0"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <div className="flex flex-col">
                    <span className="text-xs font-medium text-zinc-200">
                      ArUco Marker #{arucoId}
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      Tap ArUco Camera to detect live · black border {markerWidthCm} cm
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="ArUco dictionary"
                    value={arucoDict}
                    onChange={(e) => onArucoDictChange(e.target.value as ArucoDictId)}
                    className="h-8 rounded border border-white/10 bg-[#1c2027] px-2 text-xs text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    {ARUCO_DICT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.shortLabel}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1 text-xs text-zinc-400 tabular-nums">
                    <span>ID</span>
                    <input
                      type="number"
                      min={0}
                      max={49}
                      value={arucoId}
                      onChange={(e) =>
                        onArucoIdChange(Math.max(0, Math.min(49, Number(e.target.value) || 0)))
                      }
                      className="h-8 w-12 rounded border border-white/10 bg-[#1c2027] px-1.5 text-center font-mono text-xs text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-zinc-400 tabular-nums">
                    <span>Size</span>
                    <input
                      type="range"
                      min={5}
                      max={30}
                      step={1}
                      value={markerWidthCm}
                      onChange={(e) => onMarkerWidthChange(Number(e.target.value))}
                      className="studio-slider w-16"
                    />
                    <span className="font-mono text-zinc-200 w-9">{markerWidthCm}cm</span>
                  </label>
                  <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded border border-white/10 bg-white/[0.04] px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] whitespace-nowrap shrink-0">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onMarkerUpload(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <a
                    href={markerSrc}
                    download={`aruco-${arucoDict.toLowerCase()}-id${arucoId}.png`}
                    className="flex h-8 items-center gap-1.5 rounded border border-white/10 bg-white/[0.04] px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>ArUco PNG</span>
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
