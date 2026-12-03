export const ALLOWED_HOSTS = ["thuvien.hmu.edu.vn"] as const;

export const SAMPLE_READER_URL =
  "https://thuvien.hmu.edu.vn/pages/cms/FullBookReader.aspx?Url=/pages/cms/TempDir/books/202006051540-1cc20e3b-e6ea-4c2d-bd9f-b126c25016cf//FullPreview&TotalPage=658&ext=jpg#page/2/mode/2up";

export type SupportedExt = "jpg" | "jpeg" | "png" | "webp";

export interface ParsedBook {
  rawUrl: string;
  host: string;
  origin: string;
  basePath: string;
  bookId: string;
  totalPages: number;
  ext: SupportedExt;
  defaultFileName: string;
}

const SUPPORTED_EXTS = new Set<string>(["jpg", "jpeg", "png", "webp"]);

export function parseReaderUrl(raw: string): ParsedBook {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Vui lòng dán đường dẫn sách vào ô phía trên.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Đường dẫn chưa đúng định dạng URL. Hãy dán đầy đủ link bắt đầu bằng https://");
  }

  const host = parsed.hostname.toLowerCase();
  if (!(ALLOWED_HOSTS as readonly string[]).includes(host)) {
    throw new Error(`Hiện chỉ hỗ trợ tên miền ${ALLOWED_HOSTS.join(", ")}.`);
  }

  const bookPathRaw = parsed.searchParams.get("Url") || parsed.searchParams.get("url");
  const totalPageRaw = parsed.searchParams.get("TotalPage") || parsed.searchParams.get("totalpage");
  const extRaw = (parsed.searchParams.get("ext") || "jpg")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

  if (!bookPathRaw) {
    throw new Error(
      "Đường dẫn này chưa phải trang đọc sách. Hãy mở sách trên thuvien.hmu.edu.vn rồi sao chép đầy đủ link trên thanh địa chỉ."
    );
  }

  const totalPages = Number.parseInt(totalPageRaw ?? "", 10);
  if (!Number.isFinite(totalPages) || totalPages < 1 || totalPages > 10000) {
    throw new Error(
      "Không nhận diện được số trang của cuốn sách. Hãy chắc chắn bạn đã sao chép toàn bộ đường dẫn."
    );
  }

  if (!SUPPORTED_EXTS.has(extRaw)) {
    throw new Error(`Định dạng trang sách (.${extRaw}) hiện chưa được hỗ trợ.`);
  }

  const normalizedPath =
    "/" +
    bookPathRaw
      .replace(/\/+/g, "/")
      .replace(/^\/+/, "")
      .replace(/\/+$/, "");

  if (normalizedPath.includes("..") || !normalizedPath.toLowerCase().startsWith("/pages/cms/")) {
    throw new Error("Đường dẫn sách không hợp lệ. Vui lòng sao chép lại trực tiếp từ trình đọc sách.");
  }

  const idMatch = normalizedPath.match(/books\/([^/]+)/i);
  const bookId = idMatch ? idMatch[1] : "document";
  const shortId = bookId.slice(0, 12);

  return {
    rawUrl: trimmed,
    host,
    origin: `https://${host}`,
    basePath: normalizedPath,
    bookId,
    totalPages,
    ext: extRaw as SupportedExt,
    defaultFileName: `hmu_${shortId}.pdf`,
  };
}

export function buildPageImageUrl(book: ParsedBook, pageNum: number): string {
  const padded = String(pageNum).padStart(6, "0");
  return `${book.origin}${book.basePath}/${padded}.${book.ext}`;
}

export function buildProxyUrl(targetUrl: string): string {
  return `/api/proxy?target=${encodeURIComponent(targetUrl)}`;
}

export function sanitizeFileName(name: string): string {
  let clean = (name || "sach_hmu.pdf").trim().replace(/[<>:"/\\|?*]+/g, "_");
  if (!clean.toLowerCase().endsWith(".pdf")) {
    clean += ".pdf";
  }
  return clean;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return "Đang tính...";
  if (seconds < 1) return "Sắp xong";
  if (seconds < 60) return `Còn khoảng ${Math.ceil(seconds)} giây`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.ceil(seconds % 60);
  return `Còn khoảng ${mins} phút ${secs} giây`;
}
