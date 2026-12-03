interface AdSlotProps {
  id: string;
  label: string;
  /** Bật thành true khi muốn hiện khung giữ chỗ lúc cấu hình vị trí đặt banner */
  showPlaceholder?: boolean;
}

/**
 * Khu vực gắn mã quảng cáo / banner / thông báo đối tác.
 * Thay nội dung bên trong component này bằng mã nhúng thực tế khi triển khai.
 */
export function AdSlot({ id, label, showPlaceholder = false }: AdSlotProps) {
  if (!showPlaceholder) return null;

  return (
    <aside
      id={id}
      aria-label={label}
      className="flex min-h-16 items-center justify-center rounded-lg border border-dashed border-border bg-muted/60 px-4 py-3 text-center text-xs text-muted-foreground"
    >
      <span>{label} — chỉnh sửa trong <code className="font-mono text-[11px]">src/components/AdSlot.tsx</code></span>
    </aside>
  );
}
