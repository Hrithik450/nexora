import { useEffect, useRef, useState } from 'react';
import * as mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import * as XLSX from 'xlsx';
import { FileText, ShieldAlert } from 'lucide-react';
import type { LmsClient } from '@lms/sdk';
import type { Material } from '@lms/shared';
import { Modal } from '../components/modal.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

export interface DocumentViewerModalProps {
  api: LmsClient;
  material: Material | null;
  onClose: () => void;
}

type ViewerContent =
  | { type: 'pdf'; data: Uint8Array }
  | { type: 'docx'; html: string }
  | { type: 'spreadsheet'; sheets: { name: string; html: string }[] }
  | { type: 'image'; url: string }
  | { type: 'audio'; url: string }
  | { type: 'text'; text: string }
  | { type: 'unsupported'; fileName: string; mimeType: string; sizeBytes: number };

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'json',
  'log',
  'js',
  'jsx',
  'ts',
  'tsx',
  'py',
  'java',
  'c',
  'cpp',
  'h',
  'css',
  'scss',
  'html',
  'htm',
  'xml',
  'yaml',
  'yml',
  'sql',
  'sh',
  'env',
]);

function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx + 1).toLowerCase() : '';
}

function PdfCanvasViewer({ data }: { data: Uint8Array }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = '';
    setRenderError(null);

    const loadingTask = pdfjsLib.getDocument({ data: data.slice() });
    loadingTask.promise
      .then(async (pdf) => {
        if (cancelled) return;
        const scale = 1.4;

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
          if (cancelled) return;
          const page = await pdf.getPage(pageNum);
          if (cancelled) return;

          const viewport = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');
          if (!context) continue;

          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.className = 'mx-auto block w-full max-w-[780px] bg-white';
          canvas.oncontextmenu = (e) => e.preventDefault();

          container.appendChild(canvas);
          await page.render({ canvasContext: context, viewport, canvas }).promise;
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : 'Unable to render PDF');
        }
      });

    return () => {
      cancelled = true;
      void loadingTask.destroy();
    };
  }, [data]);

  if (renderError) {
    return (
      <div className="flex items-center gap-2 rounded-[6px] border border-[#f5c2b8] bg-[#fff5f5] p-3 text-xs text-[#b32d0f]">
        <ShieldAlert className="h-4 w-4 shrink-0" />
        <span>{renderError}</span>
      </div>
    );
  }

  return <div ref={containerRef} className="space-y-1" />;
}

export interface DocumentViewerContentProps {
  api: LmsClient;
  material: Material;
}

export function DocumentViewerContent({ api, material }: DocumentViewerContentProps) {
  const [content, setContent] = useState<ViewerContent | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setContent(null);
    setActiveSheetIdx(0);
    setError(null);

    let cancelled = false;
    let objectUrl: string | null = null;

    if (material.kind === 'note' && !material.fileName) {
      setContent({ type: 'text', text: material.noteContent ?? 'Empty note' });
      return;
    }

    setLoading(true);
    api
      .viewMaterialBlob(material.id)
      .then(async ({ blob, fileName, mimeType }) => {
        if (cancelled) return;
        const lowerMime = mimeType.toLowerCase();
        const ext = getExtension(material.fileName ?? fileName);

        if (lowerMime.includes('pdf') || ext === 'pdf') {
          const buf = await blob.arrayBuffer();
          if (!cancelled) setContent({ type: 'pdf', data: new Uint8Array(buf) });
          return;
        }

        if (
          ext === 'docx' ||
          lowerMime.includes('wordprocessingml.document')
        ) {
          const buf = await blob.arrayBuffer();
          const result = await mammoth.convertToHtml({ arrayBuffer: buf });
          if (!cancelled) setContent({ type: 'docx', html: result.value });
          return;
        }

        if (
          ext === 'xlsx' ||
          ext === 'xls' ||
          ext === 'csv' ||
          lowerMime.includes('spreadsheetml') ||
          lowerMime.includes('ms-excel') ||
          lowerMime.includes('text/csv')
        ) {
          const buf = await blob.arrayBuffer();
          const workbook = XLSX.read(buf, { type: 'array' });
          const sheets = workbook.SheetNames.map((name) => {
            const rawHtml = XLSX.utils.sheet_to_html(workbook.Sheets[name]!);
            const bodyMatch = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(rawHtml);
            return {
              name,
              html: bodyMatch ? bodyMatch[1]! : rawHtml,
            };
          });
          if (!cancelled) setContent({ type: 'spreadsheet', sheets });
          return;
        }

        if (lowerMime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) {
          objectUrl = URL.createObjectURL(blob);
          if (!cancelled) setContent({ type: 'image', url: objectUrl });
          return;
        }

        if (lowerMime.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a', 'aac'].includes(ext)) {
          objectUrl = URL.createObjectURL(blob);
          if (!cancelled) setContent({ type: 'audio', url: objectUrl });
          return;
        }

        if (lowerMime.startsWith('text/') || lowerMime.includes('json') || TEXT_EXTENSIONS.has(ext)) {
          const text = await blob.text();
          if (!cancelled) setContent({ type: 'text', text });
          return;
        }

        if (!cancelled) {
          setContent({
            type: 'unsupported',
            fileName: material.fileName ?? fileName,
            mimeType,
            sizeBytes: blob.size,
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to preview resource');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [api, material]);

  const isViewOnly = !material.downloadEnabled;

  return (
    <div
      onContextMenu={isViewOnly ? (e) => e.preventDefault() : undefined}
      className={`space-y-4 ${isViewOnly ? 'select-none' : ''}`}
    >
        {loading ? (
          <div className="flex h-64 items-center justify-center text-xs text-[#6a6f73]">
            Loading document preview...
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 rounded-[6px] border border-[#f5c2b8] bg-[#fff5f5] p-3 text-xs text-[#b32d0f]">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : content?.type === 'pdf' ? (
          <div className="max-h-[65vh] overflow-y-auto">
            <PdfCanvasViewer data={content.data} />
          </div>
        ) : content?.type === 'docx' ? (
          <div
            className="lms-doc-rich max-h-[65vh] overflow-auto rounded-[8px] border border-[#eaecf0] bg-white p-5 text-sm leading-relaxed text-[#1c1d1f] [&_h1]:mb-3 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mb-1.5 [&_h3]:mt-3 [&_h3]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_p]:mb-2.5 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-[#d1d7dc] [&_td]:p-2 [&_th]:border [&_th]:border-[#d1d7dc] [&_th]:bg-[#f7f9fa] [&_th]:p-2"
            dangerouslySetInnerHTML={{ __html: content.html }}
          />
        ) : content?.type === 'spreadsheet' ? (
          <div className="space-y-3">
            {content.sheets.length > 1 ? (
              <div className="flex flex-wrap gap-1.5">
                {content.sheets.map((sheet, idx) => (
                  <button
                    key={sheet.name}
                    type="button"
                    onClick={() => setActiveSheetIdx(idx)}
                    className={`rounded-[6px] border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      activeSheetIdx === idx
                        ? 'border-[#6d28d2] bg-[#f5efff] text-[#5b3df5]'
                        : 'border-[#d1d7dc] bg-white text-[#2d2f31]'
                    }`}
                  >
                    {sheet.name}
                  </button>
                ))}
              </div>
            ) : null}
            <div
              className="lms-doc-rich max-h-[60vh] overflow-auto rounded-[8px] border border-[#eaecf0] bg-white p-3 text-xs [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-[#d1d7dc] [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:border [&_th]:border-[#d1d7dc] [&_th]:bg-[#f7f9fa] [&_th]:px-2.5 [&_th]:py-1.5"
              dangerouslySetInnerHTML={{
                __html: content.sheets[activeSheetIdx]?.html ?? '',
              }}
            />
          </div>
        ) : content?.type === 'image' ? (
          <div className="flex max-h-[65vh] items-center justify-center overflow-auto rounded-[8px] border border-[#eaecf0] bg-[#f7f9fa] p-3">
            <img
              src={content.url}
              alt={material.title}
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              className="max-h-[60vh] max-w-full rounded-[6px] object-contain"
            />
          </div>
        ) : content?.type === 'audio' ? (
          <div className="rounded-[8px] border border-[#eaecf0] bg-[#f7f9fa] p-4">
            <audio
              src={content.url}
              controls
              controlsList={isViewOnly ? 'nodownload' : undefined}
              className="w-full"
            />
          </div>
        ) : content?.type === 'text' ? (
          <pre className="max-h-[65vh] overflow-auto whitespace-pre-wrap break-words rounded-[8px] border border-[#eaecf0] bg-[#f7f9fa] p-4 font-mono text-xs leading-relaxed text-[#1c1d1f]">
            {content.text}
          </pre>
        ) : content?.type === 'unsupported' ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-[8px] border border-[#eaecf0] bg-[#f7f9fa] px-6 py-10 text-center">
            <FileText className="h-8 w-8 text-[#6a6f73]" />
            <p className="text-sm font-bold text-[#1c1d1f]">
              Inline preview is not supported for this file format
            </p>
            <p className="text-xs text-[#6a6f73]">
              {content.fileName} ({content.mimeType}, {(content.sizeBytes / 1024).toFixed(1)} KB)
            </p>
          </div>
        ) : null}
      </div>
  );
}

export function DocumentViewerModal({ api, material, onClose }: DocumentViewerModalProps) {
  if (!material) return null;
  const isViewOnly = !material.downloadEnabled;

  return (
    <Modal
      open={Boolean(material)}
      onClose={onClose}
      wide
      title={material.title}
      subtitle={
        isViewOnly
          ? 'View Only: online reading enabled, downloading disabled'
          : 'Resource Preview'
      }
    >
      <DocumentViewerContent api={api} material={material} />
    </Modal>
  );
}
