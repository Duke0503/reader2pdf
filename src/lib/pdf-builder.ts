// Zero-dependency lossless JPEG-to-PDF 1.4 builder.
// Embeds raw JPEG byte streams directly with /DCTDecode (equivalent to img2pdf).
// Falls back to Canvas JPEG conversion for PNG/WebP images.

export interface JpegInfo {
  width: number;
  height: number;
  components: number;
  precision: number;
}

const textEncoder = new TextEncoder();

export function parseJpegInfo(bytes: Uint8Array): JpegInfo | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return null;
  }

  let i = 2;
  while (i < bytes.length - 1) {
    if (bytes[i] !== 0xff) {
      i++;
      continue;
    }
    while (i < bytes.length && bytes[i] === 0xff) {
      i++;
    }
    if (i >= bytes.length) break;

    const marker = bytes[i++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;

    if (i + 1 >= bytes.length) break;
    const segLen = (bytes[i] << 8) | bytes[i + 1];
    if (segLen < 2 || i + segLen > bytes.length) break;

    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSof && segLen >= 8) {
      const precision = bytes[i + 2];
      const height = (bytes[i + 3] << 8) | bytes[i + 4];
      const width = (bytes[i + 5] << 8) | bytes[i + 6];
      const components = bytes[i + 7];
      if (width > 0 && height > 0) {
        return { width, height, components, precision };
      }
    }

    i += segLen;
  }

  return null;
}

async function convertToJpeg(bytes: Uint8Array): Promise<Uint8Array> {
  const blob = new Blob([bytes as BlobPart]);
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Không khởi tạo được Canvas 2D để chuyển đổi ảnh.");
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Chuyển đổi ảnh sang JPEG thất bại."))),
      "image/jpeg",
      0.92
    );
  });

  return new Uint8Array(await jpegBlob.arrayBuffer());
}

async function preparePage(raw: Uint8Array): Promise<{ bytes: Uint8Array; info: JpegInfo }> {
  const direct = parseJpegInfo(raw);
  if (direct) {
    return { bytes: raw, info: direct };
  }
  const converted = await convertToJpeg(raw);
  const info = parseJpegInfo(converted);
  if (!info) {
    throw new Error("Không đọc được kích thước trang ảnh sau khi chuyển đổi.");
  }
  return { bytes: converted, info };
}

export async function buildPdfBlob(
  imagePages: Uint8Array[],
  onProgress?: (done: number, total: number) => void
): Promise<Blob> {
  if (imagePages.length === 0) {
    throw new Error("Không có trang ảnh nào để ghép PDF.");
  }

  const totalPages = imagePages.length;
  const chunks: BlobPart[] = [];
  let offset = 0;

  const pushStr = (str: string) => {
    const encoded = textEncoder.encode(str);
    chunks.push(encoded);
    offset += encoded.byteLength;
  };

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes as BlobPart);
    offset += bytes.byteLength;
  };

  // PDF 1.4 header + binary marker
  pushStr("%PDF-1.4\n");
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const totalObjects = 2 + totalPages * 3;
  const offsets = new Array<number>(totalObjects + 1).fill(0);

  // 1: Catalog
  offsets[1] = offset;
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
  const kidsRefs: string[] = [];
  for (let i = 0; i < totalPages; i++) {
    kidsRefs.push(`${3 + i * 3} 0 R`);
  }
  offsets[2] = offset;
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${kidsRefs.join(" ")}] /Count ${totalPages} >>\nendobj\n`
  );

  const TARGET_WIDTH_PT = 595.28; // Standard A4 width in PDF points

  for (let i = 0; i < totalPages; i++) {
    const { bytes, info } = await preparePage(imagePages[i]);
    const pageObjId = 3 + i * 3;
    const imgObjId = 4 + i * 3;
    const contentObjId = 5 + i * 3;

    const widthPt = Number(TARGET_WIDTH_PT.toFixed(2));
    const heightPt = Number(((info.height / info.width) * TARGET_WIDTH_PT).toFixed(2));

    let colorSpace = "/DeviceRGB";
    let extraDict = "";
    if (info.components === 1) {
      colorSpace = "/DeviceGray";
    } else if (info.components === 4) {
      colorSpace = "/DeviceCMYK";
      extraDict = " /Decode [1 0 1 0 1 0 1 0]";
    }

    offsets[pageObjId] = offset;
    pushStr(
      `${pageObjId} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] ` +
        `/Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> ` +
        `/Contents ${contentObjId} 0 R >>\n` +
        `endobj\n`
    );

    offsets[imgObjId] = offset;
    pushStr(
      `${imgObjId} 0 obj\n` +
        `<< /Type /XObject /Subtype /Image /Width ${info.width} /Height ${info.height} ` +
        `/ColorSpace ${colorSpace}${extraDict} /BitsPerComponent ${info.precision || 8} ` +
        `/Filter /DCTDecode /Length ${bytes.byteLength} >>\n` +
        `stream\n`
    );
    pushBytes(bytes);
    pushStr("\nendstream\nendobj\n");

    const contentStream = `q\n${widthPt} 0 0 ${heightPt} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentBytes = textEncoder.encode(contentStream);
    offsets[contentObjId] = offset;
    pushStr(`${contentObjId} 0 obj\n<< /Length ${contentBytes.byteLength} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr("endstream\nendobj\n");

    onProgress?.(i + 1, totalPages);
  }

  const xrefOffset = offset;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let id = 1; id <= totalObjects; id++) {
    pushStr(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  return new Blob(chunks, { type: "application/pdf" });
}

export function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}
