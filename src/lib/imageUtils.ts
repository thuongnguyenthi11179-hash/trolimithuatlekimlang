export interface PreparedArtworkImages {
  visionBase64: string;
  visionMimeType: string;
  previewDataUrl: string;
  thumbnailDataUrl: string;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const ALLOWED_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

export function isAllowedImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (ALLOWED_IMAGE_TYPES.includes(mime)) return true;
  if (!mime && ALLOWED_IMAGE_EXTENSIONS.test(file.name || '')) return true;
  return false;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc dữ liệu hình ảnh.'));
    img.src = src;
  });
}

function renderScaledJpeg(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number
): string {
  const ratio = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * ratio));
  const height = Math.max(1, Math.round(img.height * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý khung hình ảnh.');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function prepareArtworkFromDataUrl(
  rawDataUrl: string
): Promise<PreparedArtworkImages> {
  const img = await loadImageElement(rawDataUrl);

  // High-clarity image for Gemini Vision analysis (max 1024px for fast, reliable upload)
  const visionDataUrl = renderScaledJpeg(img, 1024, 0.8);
  const visionBase64 = visionDataUrl.split(',')[1] || '';

  // Compact thumbnail for optional consented Firestore persistence (strictly <= 250KB)
  let quality = 0.68;
  let thumbnailDataUrl = renderScaledJpeg(img, 540, quality);
  while (thumbnailDataUrl.length > 260_000 && quality > 0.35) {
    quality -= 0.1;
    thumbnailDataUrl = renderScaledJpeg(img, 420, quality);
  }

  return {
    visionBase64,
    visionMimeType: 'image/jpeg',
    previewDataUrl: visionDataUrl,
    thumbnailDataUrl,
  };
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Không thể đọc tệp ảnh đã chọn.'));
      }
    };
    reader.onerror = () => reject(new Error('Lỗi khi đọc tệp ảnh từ thiết bị.'));
    reader.readAsDataURL(file);
  });
}

export function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export interface PrintableReportData {
  studentName: string;
  className: string;
  gradeLevel: string;
  artworkTitle: string;
  topic: string;
  generalComment: string;
  strengths: string[];
  improvements: string[];
  suggestionComposition: string;
  suggestionColor: string;
  suggestionDetail: string;
  encouragement: string;
  scores: {
    contentIdeas: number;
    composition: number;
    linesShapes: number;
    color: number;
    creativityCompletion: number;
    total: number;
  };
  teacherComment?: string;
  teacherName?: string;
  statusLabel: string;
  thumbnailDataUrl?: string;
}

export function downloadReportHtml(report: PrintableReportData): void {
  const safeImageTag =
    report.thumbnailDataUrl && report.thumbnailDataUrl.startsWith('data:image/')
      ? `<div style="margin:16px 0;text-align:center;"><img src="${report.thumbnailDataUrl}" alt="Bài vẽ học sinh" style="max-width:340px;max-height:260px;border-radius:12px;border:1px solid #cbd5e1;" /></div>`
      : '';

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Phiếu nhận xét - ${escapeHtml(report.artworkTitle)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; max-width: 780px; margin: 28px auto; padding: 24px; line-height: 1.6; }
    .header { text-align: center; border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 20px; }
    .school { font-size: 14px; font-weight: 700; color: #0369a1; letter-spacing: 0.04em; }
    h1 { font-size: 22px; margin: 6px 0 4px; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 16px; background: #f8fafc; padding: 14px; border-radius: 10px; border: 1px solid #e2e8f0; margin-bottom: 18px; font-size: 14px; }
    .section { margin-bottom: 16px; }
    .section h2 { font-size: 15px; color: #0369a1; margin-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; }
    .total-row { font-weight: 700; background: #e0f2fe; }
    .teacher-box { background: #fef9c3; border: 1px solid #fde047; padding: 14px; border-radius: 10px; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="school">TRƯỜNG TIỂU HỌC LÊ KIM LĂNG · TRỢ LÝ AI MĨ THUẬT</div>
    <h1>PHIẾU NHẬN XÉT SẢN PHẨM MĨ THUẬT</h1>
    <div style="font-size:13px;color:#475569;">Trạng thái: ${escapeHtml(report.statusLabel)}</div>
  </div>
  <div class="meta">
    <div><strong>Học sinh:</strong> ${escapeHtml(report.studentName)}</div>
    <div><strong>Lớp / Khối:</strong> ${escapeHtml(report.className)} (${escapeHtml(report.gradeLevel)})</div>
    <div><strong>Tên bài vẽ:</strong> ${escapeHtml(report.artworkTitle)}</div>
    <div><strong>Chủ đề:</strong> ${escapeHtml(report.topic)}</div>
  </div>
  ${safeImageTag}
  <div class="section">
    <h2>1. Nhận xét chung</h2>
    <p>${escapeHtml(report.generalComment)}</p>
  </div>
  <div class="section">
    <h2>2. Những điểm em đã làm tốt</h2>
    <ul>${report.strengths.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
  </div>
  <div class="section">
    <h2>3. Những điều em có thể cải thiện</h2>
    <ul>${report.improvements.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
  </div>
  <div class="section">
    <h2>4. Gợi ý để bài vẽ đẹp hơn</h2>
    <ul>
      <li><strong>Bố cục:</strong> ${escapeHtml(report.suggestionComposition)}</li>
      <li><strong>Màu sắc:</strong> ${escapeHtml(report.suggestionColor)}</li>
      <li><strong>Chi tiết:</strong> ${escapeHtml(report.suggestionDetail)}</li>
    </ul>
  </div>
  <div class="section">
    <h2>5. Bảng đánh giá theo 5 tiêu chí</h2>
    <table>
      <thead><tr><th>Tiêu chí đánh giá</th><th>Điểm tối đa</th><th>Điểm đạt được</th></tr></thead>
      <tbody>
        <tr><td>Nội dung, ý tưởng</td><td>2.0</td><td>${report.scores.contentIdeas}</td></tr>
        <tr><td>Bố cục</td><td>2.0</td><td>${report.scores.composition}</td></tr>
        <tr><td>Hình ảnh, đường nét</td><td>2.0</td><td>${report.scores.linesShapes}</td></tr>
        <tr><td>Màu sắc</td><td>2.0</td><td>${report.scores.color}</td></tr>
        <tr><td>Sự sáng tạo và hoàn thiện</td><td>2.0</td><td>${report.scores.creativityCompletion}</td></tr>
        <tr class="total-row"><td>Tổng điểm tham khảo / chính thức</td><td>10.0</td><td>${report.scores.total} / 10</td></tr>
      </tbody>
    </table>
  </div>
  <div class="section">
    <h2>6. Lời động viên</h2>
    <p><em>"${escapeHtml(report.encouragement)}"</em></p>
  </div>
  ${
    report.teacherComment
      ? `<div class="teacher-box">
          <strong>Nhận xét của Giáo viên${report.teacherName ? ` (${escapeHtml(report.teacherName)})` : ''}:</strong>
          <p style="margin:6px 0 0;">${escapeHtml(report.teacherComment)}</p>
        </div>`
      : ''
  }
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const slug = report.artworkTitle.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/(^-|-$)/g, '');
  link.download = `phieu-nhan-xet-${slug || 'bai-ve'}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
