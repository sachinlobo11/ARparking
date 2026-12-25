/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import JSZip from 'jszip';
import { Download } from 'lucide-react';
import { ArViewport } from './components/ArViewport';
import { CodeDrawer, type CodeStack } from './components/CodeDrawer';
import { ControlDock } from './components/ControlDock';
import { PhotoArPreview } from './components/PhotoArPreview';
import { ALLOY_MAP } from './data/alloys';
import { generateKotlinProject } from './generators/kotlinProject';
import { generateWebXrProject } from './generators/webxrProject';
import { type ArucoDictId } from './scene/arucoRuntime';
import { generateDefaultMarkerDataUrl } from './scene/markerGenerator';

const EXTINGUISHER_PHOTO_SRC = '/assets/aistudio/Image_December_24__2026_at_9_17_AM_64cb78ba';
import type {
  AlloyId,
  BarConfig,
  CameraPreset,
  InteractionMode,
  PlacedBar,
} from './types/ar';

const DEFAULT_CONFIG: BarConfig = {
  alloyId: 'steel',
  dimensions: {
    length: 1.0,
    width: 0.04,
    height: 0.025,
  },
  roughness: ALLOY_MAP.steel.defaultRoughness,
  showPlaneGrid: true,
  showFeaturePoints: true,
  showContactShadow: true,
  showHalfCircle: true,
  arcRadiusM: 5.3,
  arcDirection: 'right',
  arcFacing: 'front',
  carWidthM: 1.79,
  wheelbaseM: 2.61,
  maxAnchors: 8,
};

function createInitialBar(config: BarConfig): PlacedBar {
  return {
    id: 'bar-1',
    label: 'Bar 1',
    x: 0,
    z: 0,
    rotationY: (18 * Math.PI) / 180,
    alloyId: config.alloyId,
    dimensions: { ...config.dimensions },
    roughness: config.roughness,
    placedAt: Date.now(),
  };
}

export default function App() {
  const [config, setConfig] = useState<BarConfig>(DEFAULT_CONFIG);
  const [bars, setBars] = useState<PlacedBar[]>(() => [createInitialBar(DEFAULT_CONFIG)]);
  const [nextIndex, setNextIndex] = useState(2);
  const [selectedBarId, setSelectedBarId] = useState<string | null>('bar-1');
  const [mode, setMode] = useState<InteractionMode>('place');
  const [nextRotationDeg, setNextRotationDeg] = useState(18);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hero');
  const [cameraPresetNonce, setCameraPresetNonce] = useState(0);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [xrSupported, setXrSupported] = useState(false);
  const [xrActive, setXrActive] = useState(false);
  const [xrToggleNonce, setXrToggleNonce] = useState(0);
  const [xrStatus, setXrStatus] = useState<string | null>(null);
  const [arucoDict, setArucoDict] = useState<ArucoDictId>('ARUCO_4X4_1000');
  const [arucoId, setArucoId] = useState(0);
  const [markerSrc, setMarkerSrc] = useState<string>(() =>
    generateDefaultMarkerDataUrl('ARUCO_4X4_1000', 0),
  );
  const [carPlaying, setCarPlaying] = useState(false);
  const [carSpeed, setCarSpeedState] = useState(1.0);
  const [markerWidthCm, setMarkerWidthCm] = useState(12);
  const [activeView, setActiveView] = useState<'photo' | 'studio'>('photo');
  const [photoYawOffsetDeg, setPhotoYawOffsetDeg] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [codeStack, setCodeStack] = useState<CodeStack>('webxr');
  const [downloading, setDownloading] = useState(false);

  const selectedBar = useMemo(
    () => bars.find((b) => b.id === selectedBarId) ?? null,
    [bars, selectedBarId],
  );

  const webxrFiles = useMemo(
    () => generateWebXrProject(config, nextRotationDeg, markerWidthCm),
    [config, nextRotationDeg, markerWidthCm],
  );

  const kotlinFiles = useMemo(
    () => generateKotlinProject(config, nextRotationDeg),
    [config, nextRotationDeg],
  );

  // Keyboard shortcuts: H hides/shows dock, Escape closes drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const handlePlaceBar = useCallback(
    (x: number, z: number, y = 0, rotationRad?: number) => {
      const id = `bar-${nextIndex}`;
      const newBar: PlacedBar = {
        id,
        label: `Bar ${nextIndex}`,
        x,
        y,
        z,
        rotationY: rotationRad ?? (nextRotationDeg * Math.PI) / 180,
        alloyId: config.alloyId,
        dimensions: { ...config.dimensions },
        roughness: config.roughness,
        placedAt: Date.now(),
      };
      setNextIndex((n) => n + 1);
      setBars((prev) => {
        const trimmed = prev.length >= config.maxAnchors ? prev.slice(1) : prev;
        return [...trimmed, newBar];
      });
      setSelectedBarId(id);
    },
    [config, nextIndex, nextRotationDeg],
  );

  const handleMoveBar = useCallback((id: string, x: number, z: number) => {
    setBars((prev) => prev.map((b) => (b.id === id ? { ...b, x, z } : b)));
  }, []);

  const handleAlloyChange = useCallback(
    (alloyId: AlloyId) => {
      const defaultRoughness = ALLOY_MAP[alloyId].defaultRoughness;
      setConfig((prev) => ({ ...prev, alloyId, roughness: defaultRoughness }));
      setBars((prev) =>
        prev.map((b) =>
          b.id === selectedBarId ? { ...b, alloyId, roughness: defaultRoughness } : b,
        ),
      );
    },
    [selectedBarId],
  );

  const handleDimensionChange = useCallback(
    (key: 'length' | 'width' | 'height', value: number) => {
      setConfig((prev) => ({
        ...prev,
        dimensions: { ...prev.dimensions, [key]: value },
      }));
      setBars((prev) =>
        prev.map((b) =>
          b.id === selectedBarId
            ? { ...b, dimensions: { ...b.dimensions, [key]: value } }
            : b,
        ),
      );
    },
    [selectedBarId],
  );

  const handleRoughnessChange = useCallback(
    (roughness: number) => {
      setConfig((prev) => ({ ...prev, roughness }));
      setBars((prev) =>
        prev.map((b) => (b.id === selectedBarId ? { ...b, roughness } : b)),
      );
    },
    [selectedBarId],
  );

  const handleRotationChange = useCallback(
    (deg: number) => {
      setNextRotationDeg(deg);
      const rad = (deg * Math.PI) / 180;
      setBars((prev) =>
        prev.map((b) => (b.id === selectedBarId ? { ...b, rotationY: rad } : b)),
      );
    },
    [selectedBarId],
  );

  const handleUndo = useCallback(() => {
    setBars((prev) => {
      if (prev.length === 0) return prev;
      const next = prev.slice(0, -1);
      setSelectedBarId(next.length > 0 ? next[next.length - 1].id : null);
      return next;
    });
  }, []);

  const handleClear = useCallback(() => {
    setBars([]);
    setSelectedBarId(null);
  }, []);

  const handleResetScene = useCallback(() => {
    const initial = createInitialBar(DEFAULT_CONFIG);
    setConfig(DEFAULT_CONFIG);
    setBars([initial]);
    setSelectedBarId(initial.id);
    setNextIndex(2);
    setNextRotationDeg(18);
    setMode('place');
    setCameraPreset('hero');
    setCameraPresetNonce((n) => n + 1);
  }, []);

  const handleToggleCarAnimation = useCallback(() => {
    setCarPlaying((p) => !p);
  }, []);

  const handleSetCarSpeed = useCallback((mps: number) => {
    setCarSpeedState(mps);
  }, []);

  const handleCameraPreset = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraPresetNonce((n) => n + 1);
  }, []);

  const handleCameraError = useCallback((message: string | null) => {
    setCameraError(message);
    if (message) {
      setCameraEnabled(false);
    }
  }, []);

  const handleToggleCamera = useCallback(() => {
    setCameraError(null);
    setActiveView('studio');
    setCameraEnabled((prev) => {
      const next = !prev;
      if (next && xrActive) {
        setXrToggleNonce((n) => n + 1);
      }
      return next;
    });
  }, [xrActive]);

  const handleToggleXr = useCallback(() => {
    setCameraError(null);
    setActiveView('studio');
    setCameraEnabled(false);
    setXrToggleNonce((n) => n + 1);
  }, []);

  const handleMarkerUpload = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMarkerSrc(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }, []);

  const handleArucoDictChange = useCallback(
    (dict: ArucoDictId) => {
      setArucoDict(dict);
      setMarkerSrc(generateDefaultMarkerDataUrl(dict, arucoId));
    },
    [arucoId],
  );

  const handleArucoIdChange = useCallback(
    (id: number) => {
      setArucoId(id);
      setMarkerSrc(generateDefaultMarkerDataUrl(arucoDict, id));
    },
    [arucoDict],
  );

  const handleQuickDownload = useCallback(async () => {
    setDownloading(true);
    try {
      const zip = new JSZip();
      const root = zip.folder('MetalBarAR-WebXR');
      if (root) {
        for (const file of webxrFiles) {
          root.file(file.path, file.content);
        }
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'MetalBarAR-WebXR-ThreeJS.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  }, [webxrFiles]);

  const openCodeStack = useCallback((stack: CodeStack) => {
    setCodeStack(stack);
    setDrawerOpen(true);
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#181b20] text-zinc-100">
      {activeView === 'photo' ? (
        <PhotoArPreview
          imageSrc={EXTINGUISHER_PHOTO_SRC}
          config={config}
          yawOffsetDeg={photoYawOffsetDeg}
          onYawOffsetChange={setPhotoYawOffsetDeg}
        />
      ) : (
        <ArViewport
          bars={bars}
          selectedBarId={selectedBarId}
          config={config}
          mode={mode}
          nextRotationDeg={nextRotationDeg}
          cameraPreset={cameraPreset}
          cameraPresetNonce={cameraPresetNonce}
          cameraEnabled={cameraEnabled}
          xrToggleNonce={xrToggleNonce}
          markerSrc={markerSrc}
          markerWidthCm={markerWidthCm}
          arucoDict={arucoDict}
          onXrSupportChange={setXrSupported}
          onXrActiveChange={setXrActive}
          onXrStatusChange={setXrStatus}
          onCameraError={handleCameraError}
          onPlaceBar={handlePlaceBar}
          onSelectBar={setSelectedBarId}
          onMoveBar={handleMoveBar}
          carPlaying={carPlaying}
          carSpeed={carSpeed}
        />
      )}

      {/* Minimal Top Bar: 3 clean zones separated by gap-8 */}
      <header className="pointer-events-auto fixed top-0 left-0 right-0 z-20 flex h-16 items-center justify-between gap-8 border-b border-white/10 bg-[#14171c]/95 px-6">
        {/* Zone 1: Brand wordmark only */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleCameraPreset('hero');
          }}
          className="text-base font-semibold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Metal Bar AR
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-300">
          <button
            type="button"
            onClick={() => {
              setActiveView('photo');
              setDrawerOpen(false);
            }}
            className={`transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:underline ${
              activeView === 'photo' ? 'text-white font-semibold' : 'hover:text-white'
            }`}
          >
            Photo Fit
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveView('studio');
              setDrawerOpen(false);
            }}
            className={`transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:underline ${
              activeView === 'studio' ? 'text-white font-semibold' : 'hover:text-white'
            }`}
          >
            3D Studio
          </button>
          <button
            type="button"
            onClick={() => openCodeStack('webxr')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:underline"
          >
            WebXR Code
          </button>
          <button
            type="button"
            onClick={() => openCodeStack('kotlin')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:underline"
          >
            Kotlin Code
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleQuickDownload}
            disabled={downloading}
            className="flex h-9 items-center gap-2 rounded bg-amber-500 px-4 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{downloading ? 'Packaging...' : 'Download Three.js'}</span>
          </button>
        </div>
      </header>

      {/* Quiet top-left inline interaction hint & camera fallback note (unboxed, non-obtrusive) */}
      <div className="pointer-events-none fixed top-20 left-6 z-20 flex max-w-md flex-col gap-1 text-xs">
        {activeView === 'photo' ? (
          <div className="flex flex-wrap items-center gap-2 text-zinc-300/90">
            <span>{config.dimensions.length.toFixed(2)} m bar touching extinguisher</span>
            <span aria-hidden="true">·</span>
            <span>Click floor to nudge anchor</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-zinc-300/90">
            <span>{mode === 'place' ? 'Click floor to place bar' : 'Drag any bar to reposition'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {bars.length} {bars.length === 1 ? 'anchor' : 'anchors'}
            </span>
            {selectedBar && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-zinc-400 tabular-nums">
                  ({selectedBar.x.toFixed(2)}m, {(selectedBar.y ?? 0).toFixed(2)}m, {selectedBar.z.toFixed(2)}m)
                </span>
              </>
            )}
          </div>
        )}
        {xrStatus && (
          <p className="text-zinc-200">{xrStatus}</p>
        )}
        {cameraError && (
          <p className="text-amber-300/95">{cameraError}</p>
        )}
        {/* Quick mobile links */}
        <div className="pointer-events-auto mt-1 flex items-center gap-4 md:hidden">
          <button
            type="button"
            onClick={() => setActiveView(activeView === 'photo' ? 'studio' : 'photo')}
            className="text-left font-medium text-amber-400 underline underline-offset-4"
          >
            {activeView === 'photo' ? '3D Studio' : 'Photo Fit'}
          </button>
          <button
            type="button"
            onClick={() => openCodeStack('webxr')}
            className="text-left font-medium text-zinc-300 underline underline-offset-4"
          >
            WebXR Code
          </button>
        </div>
      </div>

      {/* Collapsible unified bottom control dock */}
      <ControlDock
        config={config}
        selectedBar={selectedBar}
        barsCount={bars.length}
        mode={mode}
        nextRotationDeg={nextRotationDeg}
        cameraEnabled={cameraEnabled}
        xrSupported={xrSupported}
        xrActive={xrActive}
        markerSrc={markerSrc}
        markerWidthCm={markerWidthCm}
        arucoDict={arucoDict}
        arucoId={arucoId}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
        onModeChange={setMode}
        onAlloyChange={handleAlloyChange}
        onDimensionChange={handleDimensionChange}
        onRoughnessChange={handleRoughnessChange}
        onRotationChange={handleRotationChange}
        onToggleGrid={() => setConfig((prev) => ({ ...prev, showPlaneGrid: !prev.showPlaneGrid }))}
        onTogglePoints={() =>
          setConfig((prev) => ({ ...prev, showFeaturePoints: !prev.showFeaturePoints }))
        }
        onToggleShadow={() =>
          setConfig((prev) => ({ ...prev, showContactShadow: !prev.showContactShadow }))
        }
        onToggleHalfCircle={() =>
          setConfig((prev) => ({ ...prev, showHalfCircle: !prev.showHalfCircle }))
        }
        onArcRadiusChange={(arcRadiusM) => setConfig((prev) => ({ ...prev, arcRadiusM }))}
        onArcDirectionChange={(arcDirection) => setConfig((prev) => ({ ...prev, arcDirection }))}
        onArcFacingChange={(arcFacing) => setConfig((prev) => ({ ...prev, arcFacing }))}
        onCarWidthChange={(carWidthM) => setConfig((prev) => ({ ...prev, carWidthM }))}
        onWheelbaseChange={(wheelbaseM) => setConfig((prev) => ({ ...prev, wheelbaseM }))}
        onToggleCamera={handleToggleCamera}
        onToggleXr={handleToggleXr}
        onMarkerUpload={handleMarkerUpload}
        onMarkerWidthChange={setMarkerWidthCm}
        onArucoDictChange={handleArucoDictChange}
        onArucoIdChange={handleArucoIdChange}
        onCameraPreset={handleCameraPreset}
        onUndo={handleUndo}
        onClear={handleClear}
        onResetScene={handleResetScene}
        carPlaying={carPlaying}
        carSpeed={carSpeed}
        onToggleCarAnimation={handleToggleCarAnimation}
        onSetCarSpeed={handleSetCarSpeed}
      />

      {/* Slide-over WebXR (Three.js) & Kotlin (ARCore) Project Source Drawer */}
      <CodeDrawer
        open={drawerOpen}
        stack={codeStack}
        onStackChange={setCodeStack}
        webxrFiles={webxrFiles}
        kotlinFiles={kotlinFiles}
        onClose={() => setDrawerOpen(false)}
      />
    </main>
  );
}
