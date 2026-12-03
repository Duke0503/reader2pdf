import { BookOpen } from "lucide-react";
import { AdSlot } from "@/components/AdSlot";
import { BookWorkspace } from "@/components/BookWorkspace";

export function App() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <BookOpen className="h-4.5 w-4.5" />
            </div>
            <div>
              <h1 className="text-[15px] font-semibold leading-tight tracking-[-0.01em] text-foreground">
                HMU BookReader PDF
              </h1>
              <p className="text-xs text-muted-foreground">
                Chuyển đổi link đọc sách sang file PDF nguyên gốc
              </p>
            </div>
          </div>

          <span className="hidden text-xs text-muted-foreground sm:inline">
            Ghép PDF trực tiếp trên trình duyệt
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <AdSlot id="ad-slot-top" label="Vị trí Banner trên cùng" />

        <BookWorkspace />

        <section className="space-y-2 px-1 text-xs leading-relaxed text-muted-foreground">
          <p>
            <strong className="font-medium text-foreground">Cách hoạt động:</strong>{" "}
            Ứng dụng đọc tham số <code className="font-mono text-[11px]">Url</code>,{" "}
            <code className="font-mono text-[11px]">TotalPage</code> và{" "}
            <code className="font-mono text-[11px]">ext</code> từ link{" "}
            <code className="font-mono text-[11px]">FullBookReader.aspx</code>, tải từng trang ảnh
            qua proxy có cache, rồi đóng gói trực tiếp dòng byte JPEG vào chuẩn PDF 1.4 ngay trên
            máy bạn mà không nén lại ảnh.
          </p>
          <p>
            Vui lòng chỉ sử dụng tài liệu cho mục đích học tập, nghiên cứu cá nhân và tuân thủ quy
            định bản quyền của thư viện và nhà xuất bản.
          </p>
        </section>

        <AdSlot id="ad-slot-bottom" label="Vị trí Banner dưới cùng" />
      </main>

      <footer className="border-t border-border bg-card/60">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <span>HMU BookReader PDF</span>
          <span>Lưu trực tiếp vào thư mục Downloads · Sẵn sàng cho Vercel</span>
        </div>
      </footer>
    </div>
  );
}

export default App;
