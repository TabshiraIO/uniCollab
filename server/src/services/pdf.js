
'use strict';

const { PDFParse } = require('pdf-parse');

const MAX_EXTRACTED_CHARACTERS = 60000;

async function extractPdfText(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('The uploaded PDF is empty.');
  }

  // Verify the actual PDF signature, not just the filename or MIME type.
  if (buffer.subarray(0, 5).toString() !== '%PDF-') {
    throw new Error('The uploaded file is not a valid PDF.');
  }

  const parser = new PDFParse({ data: buffer });

  try {
    const result = await parser.getText();
    const text = (result.text || '').trim();

    if (!text) {
      throw new Error(
        'No readable text was found. Scanned PDFs are not supported yet.'
      );
    }

    return {
      text: text.slice(0, MAX_EXTRACTED_CHARACTERS),
      truncated: text.length > MAX_EXTRACTED_CHARACTERS,
    };
  } finally {
    await parser.destroy();
  }
}

module.exports = { extractPdfText };
