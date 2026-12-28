import { useState } from 'react';
import JSZip from 'jszip';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { ASSIGNMENT_KIT_FILES, type KitFile } from '../data/assignmentKit.ts';

const GROUPS: KitFile['group'][] = [
  'Backend (FastAPI)',
  'Frontend (Vue 3)',
  'Docker & CI/CD',
  'Documentation',
];

export function AssignmentKitView() {
  const [selectedPath, setSelectedPath] = useState(ASSIGNMENT_KIT_FILES[0].path);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const activeFile =
    ASSIGNMENT_KIT_FILES.find((f) => f.path === selectedPath) ??
    ASSIGNMENT_KIT_FILES[0];

  async function handleCopyFile() {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard may be restricted
    }
  }

  async function handleDownloadZip() {
    setDownloading(true);
    try {
      const zip = new JSZip();
      for (const file of ASSIGNMENT_KIT_FILES) {
        zip.file(file.path, file.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'phonebook-assignment.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="font-display text-xl font-semibold text-[var(--t-ink)]">
            Assignment Deliverables
          </h2>
          <p className="text-sm text-[var(--t-muted)] mt-1.5 leading-relaxed">
            Complete reference project matching your assignment brief: Python FastAPI +
            SQLAlchemy backend, Vue 3 + Pinia + Axios frontend, Docker Compose, GitHub
            Actions workflow, pytest and Vitest suites, and README.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          disabled={downloading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[var(--t-accent)] hover:bg-[var(--t-accent-hover)] disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>{downloading ? 'Preparing ZIP...' : 'Download ZIP'}</span>
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <nav
          aria-label="Assignment files"
          className="lg:col-span-4 bg-[var(--t-surface)] border border-[var(--t-border)] rounded-xl divide-y divide-[var(--t-border)] overflow-hidden"
        >
          {GROUPS.map((group) => {
            const files = ASSIGNMENT_KIT_FILES.filter((f) => f.group === group);
            return (
              <div key={group} className="p-3">
                <p className="px-2.5 pb-1.5 text-xs font-semibold text-[var(--t-muted)]">
                  {group}
                </p>
                <div className="space-y-0.5">
                  {files.map((file) => {
                    const isActive = file.path === activeFile.path;
                    return (
                      <button
                        key={file.path}
                        type="button"
                        onClick={() => {
                          setSelectedPath(file.path);
                          setCopied(false);
                        }}
                        className={`w-full text-left flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-mono cursor-pointer ${
                          isActive
                            ? 'bg-[var(--t-accent-soft)] text-[var(--t-accent-ink)] font-medium'
                            : 'text-[var(--t-ink-secondary)] hover:bg-[var(--t-surface-muted)]'
                        }`}
                      >
                        <FileCode2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isActive
                              ? 'text-[var(--t-accent-ink)]'
                              : 'text-[#94A3B8]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{file.path}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="lg:col-span-8 bg-[var(--t-surface)] border border-[var(--t-border)] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--t-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-sm font-medium text-[var(--t-ink)] truncate">
                {activeFile.path}
              </p>
              <p className="text-xs text-[var(--t-muted)] mt-0.5">
                {activeFile.summary}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyFile}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--t-ink-secondary)] bg-[var(--t-surface-muted)] border border-[var(--t-border-strong)] hover:bg-[var(--t-surface-muted)] rounded-md self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy file</span>
                </>
              )}
            </button>
          </div>
          <pre className="p-5 bg-[#0F172A] dark:bg-[#020617] text-[#E2E8F0] text-xs font-mono overflow-x-auto leading-relaxed max-h-[620px]">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
