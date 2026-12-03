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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

export function BookWorkspace() {
  const [urlInput, setUrlInput] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [book, setBook] = useState<ParsedBook | null>(null);

  const [fileName, setFileName] = useState("");
  const [startPage, setStartPage] = useState("1");
  const [endPage, setEndPage] = useState("1");
  const [concurrency, setConcurrency] = useState("4");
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
        setParseError("Bộ nhớ tạm đang trống. Hãy sao chép link từ trình đọc sách trước.");
        return;
      }
      setUrlInput(text.trim());
      applyParsedUrl(text.trim());
    } catch {
      setParseError("Trình duyệt không cấp quyền đọc clipboard. Bạn hãy bấm Ctrl+V vào ô nhập.");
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
        `Khoảng trang phải nằm trong 1–${book.totalPages} và trang đầu không lớn hơn trang cuối.`
      );
      return;
    }

    download.mutate({
      book,
      startPage: start,
      endPage: end,
      concurrency: Number.parseInt(concurrency, 10) || 4,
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
              Đường dẫn sách từ FullBookReader
            </Label>
            <span className="text-xs text-muted-foreground">
              Hỗ trợ <span className="font-mono text-foreground/80">thuvien.hmu.edu.vn</span>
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
                placeholder="https://thuvien.hmu.edu.vn/pages/cms/FullBookReader.aspx?Url=...&TotalPage=658&ext=jpg"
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
                Dán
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
                Dán link đọc sách để xem trước và xuất PDF
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Mở sách trên thư viện Đại học Y Hà Nội, sao chép toàn bộ URL trên thanh địa chỉ
                có chứa <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px] text-foreground">Url=</code>,{" "}
                <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px] text-foreground">TotalPage=</code> và{" "}
                <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px] text-foreground">ext=</code>.
                File PDF hoàn chỉnh sẽ được lưu thẳng vào thư mục{" "}
                <span className="font-medium text-foreground">Downloads</span> trên máy của bạn.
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
              Thử sách mẫu (658 trang)
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 divide-y divide-border md:grid-cols-[232px_1fr] md:divide-x md:divide-y-0">
          {/* Left Rail: Cover Preview & Telemetry */}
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
                <dt className="text-muted-foreground">Nguồn</dt>
                <dd className="truncate font-mono text-[11px] font-medium text-foreground">
                  {book.host}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Tổng số trang</dt>
                <dd className="tabular-nums font-semibold text-foreground">
                  {book.totalPages} trang
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Định dạng gốc</dt>
                <dd>
                  <Badge variant="accent" className="font-mono uppercase">
                    {book.ext}
                  </Badge>
                </dd>
              </div>
              {coverQuery.data?.width && coverQuery.data?.height && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Kích thước ảnh</dt>
                  <dd className="tabular-nums font-mono text-[11px] text-foreground">
                    {coverQuery.data.width} × {coverQuery.data.height} px
                  </dd>
                </div>
              )}
              {estimatedBytes !== null && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Ước tính PDF</dt>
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
                <Label htmlFor="pdf-filename">Tên file PDF lưu về máy</Label>
                <Input
                  id="pdf-filename"
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  disabled={isBusy}
                  placeholder="ten_sach.pdf"
                  className="font-mono text-xs sm:text-[13px]"
                />
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <FolderDown className="h-3.5 w-3.5 text-primary" />
                  Trình duyệt sẽ tự lưu thẳng vào thư mục{" "}
                  <span className="font-medium text-foreground">Downloads</span> trên máy bạn.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="page-start">Từ trang</Label>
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

                <div className="space-y-1.5">
                  <Label htmlFor="concurrency-select">Số luồng tải</Label>
                  <Select
                    value={concurrency}
                    onValueChange={setConcurrency}
                    disabled={isBusy}
                  >
                    <SelectTrigger id="concurrency-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="2">2 luồng · Ổn định</SelectItem>
                      <SelectItem value="4">4 luồng · Khuyên dùng</SelectItem>
                      <SelectItem value="6">6 luồng · Tốc độ cao</SelectItem>
                    </SelectContent>
                  </Select>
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
                  Toàn bộ ({book.totalPages})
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
                    ? "Đang xử lý..."
                    : `Tải PDF về Downloads (${selectedPageCount} trang)`}
                </Button>

                {isBusy && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="lg"
                    onClick={download.cancel}
                  >
                    <Square className="h-3.5 w-3.5" />
                    Hủy tải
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
                    {download.progress.phase === "downloading" && "Đang tải ảnh các trang sách..."}
                    {download.progress.phase === "building" && "Đang ghép thành file PDF nguyên gốc..."}
                    {download.progress.phase === "done" && "Hoàn tất và đã gửi file vào thư mục Downloads"}
                    {download.progress.phase === "cancelled" && "Đã hủy quá trình tải xuống"}
                    {download.progress.phase === "error" && "Tải xuống không thành công"}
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
                      ? ` · lỗi ${download.progress.failedPages.length}`
                      : ""}
                  </span>
                  <span>
                    {download.progress.pdfSizeBytes !== null
                      ? `PDF: ${formatBytes(download.progress.pdfSizeBytes)}`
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
                        ` Không tải được ${download.progress.failedPages.length} trang: ${download.progress.failedPages.slice(0, 8).join(", ")}${download.progress.failedPages.length > 8 ? "..." : ""}.`}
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
