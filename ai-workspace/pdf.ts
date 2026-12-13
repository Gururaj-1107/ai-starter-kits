/// <reference types="vite/client" />
export async function readPdf(file: File) {
  if (file.size > 10 * 1024 * 1024) throw Error('Choose a PDF under 10 MB.');
  const pdf = await import('pdfjs-dist');
  const url = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdf.GlobalWorkerOptions.workerSrc = url.default;
  const task = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useWasm: false });
  try {
    const doc = await task.promise.catch(() => {
      throw Error('Choose a readable, unlocked PDF.');
    });
    if (doc.numPages > 100) throw Error('Choose a PDF with up to 100 pages.');
    const pages: string[] = [];
    let length = 0;
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const { items } = await page.getTextContent();
      const text = items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
        .join('')
        .trim();
      length += text.length;
      if (length > 300000) throw Error('Choose a shorter document (300,000 characters maximum).');
      pages.push(text);
      page.cleanup();
    }
    if (!pages.some(Boolean)) throw Error('No selectable text found. Run OCR on scanned documents first.');
    return pages;
  } finally {
    await task.destroy();
  }
}
