import { useEffect, useMemo, useState } from 'react';
import JSZip from 'jszip';
import { Check, Copy, Download, FileCode2, FileText, X } from 'lucide-react';
import type { KotlinProjectFile } from '../types/ar';

export type CodeStack = 'webxr' | 'kotlin';

interface CodeDrawerProps {
  open: boolean;
  stack: CodeStack;
  onStackChange: (stack: CodeStack) => void;
  webxrFiles: KotlinProjectFile[];
  kotlinFiles: KotlinProjectFile[];
  onClose: () => void;
}

const CODE_KEYWORDS = new Set([
  'package',
  'import',
  'export',
  'from',
  'async',
  'await',
  'function',
  'let',
  'const',
  'new',
  'class',
  'object',
  'interface',
  'fun',
  'val',
  'var',
  'private',
  'override',
  'return',
  'if',
  'else',
  'when',
  'for',
  'of',
  'in',
  'is',
  'as',
  'null',
  'true',
  'false',
  'try',
  'catch',
  'throw',
  'companion',
  'lateinit',
  'this',
  'super',
  'break',
  'continue',
  'apply',
  'synchronized',
  'filter',
  'Unit',
]);

function renderHighlightedLine(line: string, language: KotlinProjectFile['language']) {
  const trimmed = line.trimStart();
  if (
    (language === 'kotlin' || language === 'javascript' || language === 'gradle') &&
    (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*'))
  ) {
    return <span className="text-zinc-500 italic">{line}</span>;
  }

  if (language === 'xml' || language === 'html') {
    return <span className="text-zinc-200">{line}</span>;
  }

  const parts = line.split(/(\s+|"[^"]*"|'[^']*'|`[^`]*`|[(){}[\],.:=<>!&|+-]+|\b\d+(?:\.\d+)?f?\b)/g);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (
      (part.startsWith('"') && part.endsWith('"')) ||
      (part.startsWith("'") && part.endsWith("'")) ||
      (part.startsWith('`') && part.endsWith('`'))
    ) {
      return (
        <span key={idx} className="text-emerald-300">
          {part}
        </span>
      );
    }
    if (CODE_KEYWORDS.has(part)) {
      return (
        <span key={idx} className="text-amber-300 font-medium">
          {part}
        </span>
      );
    }
    if (/^\d+(?:\.\d+)?f?$/.test(part)) {
      return (
        <span key={idx} className="text-sky-300">
          {part}
        </span>
      );
    }
    if (/^[A-Z][A-Za-z0-9_]*$/.test(part)) {
      return (
        <span key={idx} className="text-indigo-200">
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function CodeDrawer({
  open,
  stack,
  onStackChange,
  webxrFiles,
  kotlinFiles,
  onClose,
}: CodeDrawerProps) {
  const files = stack === 'webxr' ? webxrFiles : kotlinFiles;
  const [activePath, setActivePath] = useState(files[0]?.path ?? '');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // Reset selected file when switching between WebXR and Kotlin stacks
  useEffect(() => {
    setActivePath(files[0]?.path ?? '');
  }, [stack, files]);

  const activeFile = useMemo(
    () => files.find((f) => f.path === activePath) ?? files[0],
    [files, activePath],
  );

  const lines = useMemo(() => (activeFile ? activeFile.content.split('\n') : []), [activeFile]);

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore if clipboard access is blocked
    }
  };

  const handleDownloadZip = async () => {
    setDownloading(true);
    try {
      const zip = new JSZip();
      const folderName = stack === 'webxr' ? 'MetalBarAR-WebXR' : 'MetalBarAR';
      const zipName =
        stack === 'webxr'
          ? 'MetalBarAR-WebXR-ThreeJS.zip'
          : 'MetalBarAR-Kotlin-ARCore.zip';
      const root = zip.folder(folderName);
      if (root) {
        for (const file of files) {
          root.file(file.path, file.content);
        }
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = zipName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 flex justify-end bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="Metal Bar AR Source Code"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-5xl flex-col border-l border-white/10 bg-[#12151a] text-zinc-100 shadow-2xl">
        {/* Drawer header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-4">
          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 rounded-md bg-white/[0.05] p-0.5">
                <button
                  type="button"
                  onClick={() => onStackChange('webxr')}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    stack === 'webxr'
                      ? 'bg-amber-500 text-zinc-950'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  Three.js + WebXR
                </button>
                <button
                  type="button"
                  onClick={() => onStackChange('kotlin')}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    stack === 'kotlin'
                      ? 'bg-amber-500 text-zinc-950'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  Kotlin + ARCore
                </button>
              </div>
            </div>
            <p className="text-xs text-zinc-400">
              {stack === 'webxr'
                ? 'Three.js + WebXR immersive-ar hit-test · Zero build required · Synced to your current bar'
                : 'OpenGL ES 3.0 · ARCore 1.45.0 · Constants synced to your current bar'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={downloading}
              className="flex h-9 items-center gap-2 rounded bg-amber-500 px-4 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{downloading ? 'Packaging...' : 'Download .zip'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close code drawer"
              className="flex h-9 w-9 items-center justify-center rounded border border-white/10 text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* File list + syntax-highlighted editor */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="studio-scroll flex max-h-48 w-full flex-col gap-0.5 overflow-y-auto border-b border-white/10 bg-[#0f1216] p-3 md:max-h-none md:w-64 md:border-b-0 md:border-r">
            <div className="px-2 pb-2 text-xs font-medium text-zinc-500">Project Files</div>
            {files.map((file) => {
              const isActive = activeFile?.path === file.path;
              const isCode =
                file.language === 'kotlin' ||
                file.language === 'javascript' ||
                file.language === 'gradle';
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setActivePath(file.path)}
                  className={`flex items-center gap-2 rounded px-2.5 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    isActive
                      ? 'bg-white/[0.09] text-white font-medium'
                      : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                  }`}
                >
                  {isCode ? (
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 text-amber-400/90" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  )}
                  <span className="truncate">{file.name}</span>
                </button>
              );
            })}
          </aside>

          <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#12151a]">
            {activeFile && (
              <>
                <div className="flex items-center justify-between gap-4 border-b border-white/8 px-5 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs text-zinc-200">{activeFile.path}</div>
                    <div className="truncate text-xs text-zinc-500">{activeFile.description}</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="flex h-8 items-center gap-1.5 rounded border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy File</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="studio-scroll flex-1 overflow-auto p-4 font-mono text-[12.5px] leading-relaxed text-zinc-200">
                  <table className="w-full border-collapse">
                    <tbody>
                      {lines.map((line, i) => (
                        <tr key={i} className="hover:bg-white/[0.025]">
                          <td className="w-10 select-none pr-4 text-right align-top text-xs text-zinc-600 tabular-nums">
                            {i + 1}
                          </td>
                          <td className="whitespace-pre align-top">
                            {renderHighlightedLine(line, activeFile.language)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
