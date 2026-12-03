import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileText,
  FolderDown,
  RefreshCw,
  Search,
  Square,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useBookDownloadMutation,
  useCoverPreviewQuery,
} from "@/hooks/use-book-download";
import {
  SAMPLE_READER_URL,
  formatBytes,
  formatEta,
  parseReaderUrl,
  type ParsedBook,
} from "@/lib/reader-url";

const DEFAULT_CONCURRENCY = 4;

export function BookWorkspace() {
  const [urlInput, setUrlInput] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [book, setBook] = useState<ParsedBook | null>(null);

  const [fileName, setFileName] = useState("");
  const [startPage, setStartPage] = useState("1");
  const [endPage, setEndPage] = useState("1");
  const [rangeError, setRangeError] = useState<string | null>(null);

  const coverQuery = useCoverPreviewQuery(book);
  const download = useBookDownloadMutation();

  const isBusy =
    download.progress.phase === "downloading" ||
    download.progress.phase === "building";

  const applyParsedUrl = (raw: string) => {
    setParseError(null);
    setRangeError(null);
    try {
      const parsed = parseReaderUrl(raw);
      setBook(parsed);
      setFileName(parsed.defaultFileName);
      setStartPage("1");
      setEndPage(String(parsed.totalPages));
      download.resetProgress();

      window.dispatchEvent(
        new CustomEvent("book_url_parsed", {
          detail: { host: parsed.host, totalPages: parsed.totalPages },
        })
      );
    } catch (err) {
      setBook(null);
      setParseError(err instanceof Error ? err.message : "Đường dẫn không hợp lệ.");
    }
  };

  useEffect(() => {
    const prefilled = new URLSearchParams(window.location.search).get("link");
    if (prefilled) {
      setUrlInput(prefilled);
      applyParsedUrl(prefilled);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmitUrl = (e: FormEvent) => {
    e.preventDefault();
    applyParsedUrl(urlInput);
  };

  const handlePaste = async () => {
    setParseError(null);
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setParseError("Chưa có đường dẫn nào được sao chép. Hãy sao chép link sách trước.");
        return;
      }
      setUrlInput(text.trim());
      applyParsedUrl(text.trim());
    } catch {
      setParseError("Trình duyệt không cho dán tự động. Bạn hãy bấm Ctrl+V vào ô nhập.");
    }
  };

  const handleUseSample = () => {
    setUrlInput(SAMPLE_READER_URL);
    applyParsedUrl(SAMPLE_READER_URL);
  };

  const handleStartDownload = () => {
    if (!book) return;
    setRangeError(null);

    const start = Number.parseInt(startPage, 10);
    const end = Number.parseInt(endPage, 10);

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 1 ||
      end > book.totalPages ||
      start > end
    ) {
      setRangeError(
        `Trang tải phải nằm trong khoảng 1 đến ${book.totalPages}, và trang bắt đầu không lớn hơn trang kết thúc.`
      );
      return;
    }

    download.mutate({
      book,
      startPage: start,
      endPage: end,
      concurrency: DEFAULT_CONCURRENCY,
      fileName,
    });
  };

  const parsedStart = Number.parseInt(startPage, 10);
  const parsedEnd = Number.parseInt(endPage, 10);
  const selectedPageCount =
    book &&
    Number.isFinite(parsedStart) &&
    Number.isFinite(parsedEnd) &&
    parsedStart >= 1 &&
    parsedEnd <= book.totalPages &&
    parsedStart <= parsedEnd
      ? parsedEnd - parsedStart + 1
      : 0;

  const estimatedBytes =
    coverQuery.data && selectedPageCount > 0
      ? coverQuery.data.byteLength * selectedPageCount
      : null;

  const setPresetRange = (from: number, to: number) => {
    if (!book) return;
    setRangeError(null);
    setStartPage(String(from));
    setEndPage(String(Math.min(to, book.totalPages)));
  };

  return (
    <div className="rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(23,25,28,0.04),0_8px_24px_rgba(23,25,28,0.03)]">
      {/* URL Input Bar */}
      <form onSubmit={handleSubmitUrl} className="p-5 sm:p-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="reader-url-input" className="text-sm font-semibold text-foreground">
              Dán đường dẫn trang đọc sách
            </Label>
            <span className="text-xs text-muted-foreground">
              Hỗ trợ <span className="font-medium text-foreground/80">thuvien.hmu.edu.vn</span>
            </span>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Input
                id="reader-url-input"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                disabled={isBusy}
                placeholder="https://thuvien.hmu.edu.vn/pages/cms/FullBookReader.aspx?..."
                className="pr-9 font-mono text-xs sm:text-[13px]"
                autoComplete="off"
                spellCheck={false}
              />
              {urlInput && !isBusy && (
                <button
                  type="button"
                  onClick={() => {
                    setUrlInput("");
                    setParseError(null);
                  }}
                  aria-label="Xóa đường dẫn"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handlePaste}
                disabled={isBusy}
                className="flex-1 sm:flex-none"
              >
                <ClipboardPaste />
                Dán link
              </Button>
              <Button
                type="submit"
                disabled={isBusy || !urlInput.trim()}
                className="flex-1 sm:flex-none"
              >
                <Search />
                Kiểm tra
              </Button>
            </div>
          </div>

          {parseError && (
            <div
              role="alert"
              className="mt-1 flex items-start gap-2 rounded-md border border-destructive/25 bg-destructive/5 px-3 py-2 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}
        </div>
      </form>

      <Separator />

      {/* Empty State vs Loaded Book Workspace */}
      {!book ? (
        <div className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl space-y-1.5">
              <h2 className="text-sm font-semibold text-foreground">
                Dán link sách đang đọc để tải về dạng PDF
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Mở cuốn sách bạn cần trên{" "}
                <span className="font-medium text-foreground">Thư viện Đại học Y Hà Nội</span>,
                sao chép toàn bộ đường dẫn trên thanh địa chỉ trình duyệt rồi dán vào ô phía trên.
                File PDF hoàn chỉnh sẽ tự động lưu vào thư mục{" "}
                <span className="font-medium text-foreground">Downloads</span> trên máy bạn.
              </p>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleUseSample}
              className="self-start sm:self-center"
            >
              <BookOpen />
              Xem thử sách mẫu (658 trang)
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 divide-y divide-border md:grid-cols-[224px_1fr] md:divide-x md:divide-y-0">
          {/* Left Rail: Cover Preview & Simple Info */}
          <div className="flex flex-col gap-4 bg-muted/45 p-5 sm:p-6">
            <div className="mx-auto w-40 overflow-hidden rounded-lg border border-border bg-card shadow-xs md:w-full">
              <div className="relative aspect-[2/3] w-full bg-secondary/50">
                {coverQuery.isPending ? (
                  <Skeleton className="h-full w-full rounded-none" />
                ) : coverQuery.isError ? (
                  <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
                    <FileText className="h-6 w-6 text-muted-foreground" />
                    <p className="text-xs text-muted-foreground">
                      Không tải được trang bìa
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void coverQuery.refetch()}
                    >
                      <RefreshCw className="h-3 w-3" />
                      Thử lại
                    </Button>
                  </div>
                ) : (
                  <img
                    src={coverQuery.data.objectUrl}
                    alt="Trang bìa sách"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
            </div>

            <dl className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Thư viện</dt>
                <dd className="truncate font-medium text-foreground">
                  ĐH Y Hà Nội
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Tổng số trang</dt>
                <dd className="tabular-nums font-semibold text-foreground">
                  {book.totalPages} trang
                </dd>
              </div>
              {estimatedBytes !== null && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Dung lượng dự kiến</dt>
                  <dd className="tabular-nums font-medium text-foreground">
                    ~{formatBytes(estimatedBytes)}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* Right Pane: Export Controls & Live Progress */}
          <div className="flex flex-col justify-between gap-5 p-5 sm:p-6">
            <div className="space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="pdf-filename">Tên file PDF khi lưu</Label>
                <Input
                  id="pdf-filename"
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  disabled={isBusy}
                  placeholder="ten_sach.pdf"
                  className="text-sm"
                />
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <FolderDown className="h-3.5 w-3.5 text-primary" />
                  File sẽ tự động lưu vào thư mục{" "}
                  <span className="font-medium text-foreground">Downloads</span> trên máy bạn.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="page-start">Tải từ trang</Label>
                  <Input
                    id="page-start"
                    type="number"
                    min={1}
                    max={book.totalPages}
                    value={startPage}
                    onChange={(e) => setStartPage(e.target.value)}
                    disabled={isBusy}
                    className="tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="page-end">Đến trang</Label>
                  <Input
                    id="page-end"
                    type="number"
                    min={1}
                    max={book.totalPages}
                    value={endPage}
                    onChange={(e) => setEndPage(e.target.value)}
                    disabled={isBusy}
                    className="tabular-nums"
                  />
                </div>
              </div>

              {/* Quick page presets */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">Chọn nhanh:</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => setPresetRange(1, book.totalPages)}
                >
                  Cả cuốn ({book.totalPages} trang)
                </Button>
                {book.totalPages > 10 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => setPresetRange(1, 10)}
                  >
                    10 trang đầu
                  </Button>
                )}
                {book.totalPages > 50 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => setPresetRange(1, 50)}
                  >
                    50 trang đầu
                  </Button>
                )}
              </div>

              {rangeError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-destructive/25 bg-destructive/5 px-3 py-2 text-xs text-destructive"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{rangeError}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button
                  type="button"
                  size="lg"
                  onClick={handleStartDownload}
                  disabled={isBusy || selectedPageCount === 0}
                >
                  <Download />
                  {isBusy
                    ? "Đang tải sách..."
                    : `Tải sách PDF (${selectedPageCount} trang)`}
                </Button>

                {isBusy && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="lg"
                    onClick={download.cancel}
                  >
                    <Square className="h-3.5 w-3.5" />
                    Dừng tải
                  </Button>
                )}

                {download.progress.phase === "done" && download.hasCachedPdf && (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={download.reDownloadLast}
                  >
                    <FolderDown />
                    Lưu lại file vừa tạo
                  </Button>
                )}
              </div>
            </div>

            {/* Live Progress / Result Panel */}
            {download.progress.phase !== "idle" && (
              <div className="space-y-3 rounded-lg border border-border bg-muted/55 p-4">
                <div className="flex items-center justify-between gap-2 text-xs font-medium">
                  <span className="text-foreground">
                    {download.progress.phase === "downloading" && "Đang tải các trang sách..."}
                    {download.progress.phase === "building" && "Đang gom thành file PDF..."}
                    {download.progress.phase === "done" && "Tải xong! File đã được lưu về máy"}
                    {download.progress.phase === "cancelled" && "Đã dừng tải xuống"}
                    {download.progress.phase === "error" && "Chưa tải được sách"}
                  </span>
                  <span className="tabular-nums font-semibold text-primary">
                    {download.progress.percent}%
                  </span>
                </div>

                <Progress value={download.progress.percent} />

                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
                  <span>
                    {download.progress.completedPages} / {download.progress.totalPages} trang
                    {download.progress.failedPages.length > 0
                      ? ` · thiếu ${download.progress.failedPages.length} trang`
                      : ""}
                  </span>
                  <span>
                    {download.progress.pdfSizeBytes !== null
                      ? formatBytes(download.progress.pdfSizeBytes)
                      : formatBytes(download.progress.downloadedBytes)}
                  </span>
                  <span>
                    {download.progress.phase === "downloading"
                      ? formatEta(download.progress.etaSeconds)
                      : download.progress.phase === "done"
                        ? download.progress.fileName
                        : "—"}
                  </span>
                </div>

                {download.progress.phase === "done" && (
                  <div className="flex items-start gap-2 rounded-md border border-[#b9dfd9] bg-accent/70 px-3 py-2 text-xs text-accent-foreground">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Đã lưu <strong className="font-mono">{download.progress.fileName}</strong>{" "}
                      ({download.progress.completedPages - download.progress.failedPages.length}{" "}
                      trang,{" "}
                      {formatBytes(download.progress.pdfSizeBytes ?? download.progress.downloadedBytes)}
                      ) vào thư mục Downloads.
                      {download.progress.failedPages.length > 0 &&
                        ` Có ${download.progress.failedPages.length} trang bị lỗi mạng nên không tải được: ${download.progress.failedPages.slice(0, 8).join(", ")}${download.progress.failedPages.length > 8 ? "..." : ""}.`}
                    </span>
                  </div>
                )}

                {download.progress.phase === "error" && download.progress.errorMessage && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-md border border-destructive/25 bg-destructive/5 px-3 py-2 text-xs text-destructive"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{download.progress.errorMessage}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
