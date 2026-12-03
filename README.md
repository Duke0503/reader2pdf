# HMU BookReader PDF (React + Tailwind + shadcn/ui + TanStack Query + Vercel)

Ứng dụng web chuyển đổi link đọc sách `FullBookReader.aspx` (`thuvien.hmu.edu.vn`) sang file PDF nguyên gốc và tải trực tiếp vào thư mục **Downloads** trên máy người dùng.

## Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, shadcn/ui (Radix Primitives), Lucide Icons
- **State & Fetching:** TanStack Query v5 (`useQuery` xem trước bìa & metadata, `useMutation` tải song song có retry/cancel)
- **PDF Engine:** `src/lib/pdf-builder.ts` — nhúng trực tiếp luồng JPEG vào PDF 1.4 (không nén lại, không cần thư viện ngoài)
- **Backend Proxy:** `api/proxy.ts` — Vercel Serverless Function có whitelist domain, chống SSRF và cache CDN (`s-maxage=86400`)

## Chạy local

```powershell
cd C:\Project\personal\dl_tool
npm install
npm run dev
```

Mở `http://localhost:5173`. Vite đã gắn sẵn middleware `/api/proxy` nên chạy local giống hệt khi deploy lên Vercel.

## Deploy lên Vercel

1. Push thư mục `dl_tool` lên GitHub.
2. Vào **Vercel Dashboard → Add New Project → Import Repo**.
3. Giữ nguyên mặc định (Framework: `Vite`, Build: `npm run build`, Output: `dist`). Vercel sẽ tự nhận `api/proxy.ts` làm Serverless Function.

## Gắn Tracking & Quảng cáo

- **Analytics:** Dán script Google Analytics (GA4) hoặc Vercel Analytics vào vùng `ANALYTICS / TRACKING SLOT` trong `index.html`.
- **Custom events:** Lắng nghe `book_url_parsed` và `book_download_complete` trên `window` để đo số lượt kiểm tra link & số lượt tải PDF thành công.
- **Vị trí banner:** Chỉnh sửa `src/components/AdSlot.tsx`.
