import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  buildPageImageUrl,
  buildProxyUrl,
  sanitizeFileName,
  type ParsedBook,
} from "@/lib/reader-url";
import { buildPdfBlob, parseJpegInfo, triggerBrowserDownload } from "@/lib/pdf-builder";

export interface CoverPreviewData {
  objectUrl: string;
  byteLength: number;
  width: number | null;
  height: number | null;
}

export function useCoverPreviewQuery(book: ParsedBook | null) {
  const objectUrlRef = useRef<string | null>(null);

  const query = useQuery<CoverPreviewData, Error>({
    queryKey: ["book-cover", book?.origin, book?.basePath, book?.ext],
    enabled: Boolean(book),
    staleTime: 1000 * 60 * 10,
    retry: 1,
    queryFn: async ({ signal }) => {
      if (!book) throw new Error("No book");
      const proxyUrl = buildProxyUrl(buildPageImageUrl(book, 1));
      const res = await fetch(proxyUrl, { signal });
      if (!res.ok) {
        throw new Error(`Không tải được trang bìa (HTTP ${res.status}).`);
      }
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.byteLength === 0) {
        throw new Error("Ảnh trang bìa trống.");
      }
      const info = parseJpegInfo(bytes);
      const blob = new Blob([bytes as BlobPart], {
        type: res.headers.get("content-type") || "image/jpeg",
      });
      const objectUrl = URL.createObjectURL(blob);

      if (objectUrlRef.current && objectUrlRef.current !== objectUrl) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      objectUrlRef.current = objectUrl;

      return {
        objectUrl,
        byteLength: bytes.byteLength,
        width: info?.width ?? null,
        height: info?.height ?? null,
      };
    },
  });

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  return query;
}

export type DownloadPhase =
  | "idle"
  | "downloading"
  | "building"
  | "done"
  | "cancelled"
  | "error";

export interface DownloadProgressState {
  phase: DownloadPhase;
  percent: number;
  completedPages: number;
  totalPages: number;
  failedPages: number[];
  downloadedBytes: number;
  etaSeconds: number | null;
  pdfSizeBytes: number | null;
  fileName: string;
  errorMessage: string | null;
}

export interface DownloadBookInput {
  book: ParsedBook;
  startPage: number;
  endPage: number;
  concurrency: number;
  fileName: string;
}

const INITIAL_PROGRESS: DownloadProgressState = {
  phase: "idle",
  percent: 0,
  completedPages: 0,
  totalPages: 0,
  failedPages: [],
  downloadedBytes: 0,
  etaSeconds: null,
  pdfSizeBytes: null,
  fileName: "",
  errorMessage: null,
};

async function fetchPageWithRetry(
  book: ParsedBook,
  pageNum: number,
  signal: AbortSignal,
  maxAttempts = 4
): Promise<Uint8Array> {
  const proxyUrl = buildProxyUrl(buildPageImageUrl(book, pageNum));
  let lastErr: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    try {
      const res = await fetch(proxyUrl, { signal });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const buffer = await res.arrayBuffer();
      if (buffer.byteLength === 0) {
        throw new Error("Empty image");
      }
      return new Uint8Array(buffer);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }
      lastErr = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => window.setTimeout(r, 400 * attempt));
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error("Tải trang thất bại");
}

export function useBookDownloadMutation() {
  const [progress, setProgress] = useState<DownloadProgressState>(INITIAL_PROGRESS);
  const abortRef = useRef<AbortController | null>(null);
  const lastBlobRef = useRef<{ blob: Blob; fileName: string } | null>(null);

  const mutation = useMutation({
    mutationFn: async (input: DownloadBookInput) => {
      const { book, startPage, endPage, concurrency } = input;
      const safeName = sanitizeFileName(input.fileName);

      const pageNumbers: number[] = [];
      for (let p = startPage; p <= endPage; p++) {
        pageNumbers.push(p);
      }
      const total = pageNumbers.length;

      const controller = new AbortController();
      abortRef.current = controller;
      lastBlobRef.current = null;

      setProgress({
        phase: "downloading",
        percent: 0,
        completedPages: 0,
        totalPages: total,
        failedPages: [],
        downloadedBytes: 0,
        etaSeconds: null,
        pdfSizeBytes: null,
        fileName: safeName,
        errorMessage: null,
      });

      const results = new Array<Uint8Array | undefined>(total);
      const failedPages: number[] = [];
      let nextIdx = 0;
      let completed = 0;
      let downloadedBytes = 0;
      const startedAt = performance.now();

      const updateProgress = () => {
        const elapsed = (performance.now() - startedAt) / 1000;
        const eta =
          completed > 2 && elapsed > 0.5
            ? (total - completed) / (completed / elapsed)
            : null;
        const percent = Math.round((completed / total) * 90);
        setProgress((prev) => ({
          ...prev,
          phase: "downloading",
          percent,
          completedPages: completed,
          failedPages: [...failedPages],
          downloadedBytes,
          etaSeconds: eta,
        }));
      };

      const workerCount = Math.min(Math.max(1, concurrency), total, 8);
      const worker = async () => {
        while (!controller.signal.aborted) {
          const idx = nextIdx++;
          if (idx >= total) break;
          const pageNum = pageNumbers[idx];
          try {
            const bytes = await fetchPageWithRetry(book, pageNum, controller.signal);
            results[idx] = bytes;
            downloadedBytes += bytes.byteLength;
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") {
              return;
            }
            failedPages.push(pageNum);
          }
          completed++;
          updateProgress();
        }
      };

      await Promise.all(Array.from({ length: workerCount }, () => worker()));

      if (controller.signal.aborted) {
        setProgress((prev) => ({
          ...prev,
          phase: "cancelled",
          etaSeconds: null,
        }));
        return null;
      }

      const validPages = results.filter((p): p is Uint8Array => Boolean(p));
      if (validPages.length === 0) {
        throw new Error("Không tải được trang nào từ thư viện. Hãy kiểm tra lại đường dẫn.");
      }

      setProgress((prev) => ({
        ...prev,
        phase: "building",
        percent: 91,
        etaSeconds: 0,
      }));

      const pdfBlob = await buildPdfBlob(validPages, (done, sum) => {
        const pct = 90 + Math.round((done / sum) * 10);
        setProgress((prev) => ({
          ...prev,
          phase: "building",
          percent: pct,
        }));
      });

      lastBlobRef.current = { blob: pdfBlob, fileName: safeName };
      triggerBrowserDownload(pdfBlob, safeName);

      setProgress((prev) => ({
        ...prev,
        phase: "done",
        percent: 100,
        pdfSizeBytes: pdfBlob.size,
        etaSeconds: 0,
      }));

      window.dispatchEvent(
        new CustomEvent("book_download_complete", {
          detail: {
            host: book.host,
            fileName: safeName,
            pages: validPages.length,
            failed: failedPages.length,
            bytes: pdfBlob.size,
          },
        })
      );

      return {
        fileName: safeName,
        pages: validPages.length,
        failedPages,
        sizeBytes: pdfBlob.size,
      };
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Đã xảy ra lỗi không xác định.";
      setProgress((prev) => ({
        ...prev,
        phase: "error",
        errorMessage: msg,
        etaSeconds: null,
      }));
    },
    onSettled: () => {
      abortRef.current = null;
    },
  });

  const cancel = () => {
    abortRef.current?.abort();
  };

  const resetProgress = () => {
    abortRef.current?.abort();
    lastBlobRef.current = null;
    setProgress(INITIAL_PROGRESS);
    mutation.reset();
  };

  const reDownloadLast = () => {
    if (lastBlobRef.current) {
      triggerBrowserDownload(lastBlobRef.current.blob, lastBlobRef.current.fileName);
    }
  };

  return {
    ...mutation,
    progress,
    cancel,
    resetProgress,
    reDownloadLast,
    hasCachedPdf: Boolean(lastBlobRef.current),
  };
}
