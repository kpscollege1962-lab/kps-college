const { PDFDocument } = require('pdf-lib');

// How many pages an uploaded file has: a PDF = its pages, a photo (JPG / PNG / WebP) = 1.
// null = a file whose pages cannot be counted (Word...) or a broken PDF. Checked by the bytes.
const pageCountOf = async (buffer) => {
  if (!buffer || buffer.length < 12) return null;
  const head = buffer.subarray(0, 12);
  if (head.subarray(0, 5).toString('latin1') === '%PDF-') {
    try {
      const doc = await PDFDocument.load(buffer, { ignoreEncryption: true, updateMetadata: false });
      return doc.getPageCount();
    } catch {
      return null;
    }
  }
  const jpg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  const png = head[0] === 0x89 && head.subarray(1, 4).toString('latin1') === 'PNG';
  const webp = head.subarray(0, 4).toString('latin1') === 'RIFF' && head.subarray(8, 12).toString('latin1') === 'WEBP';
  return jpg || png || webp ? 1 : null;
};

module.exports = { pageCountOf };
