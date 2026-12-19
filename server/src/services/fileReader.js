'use strict';


const fs = require('fs');
const path = require('path');
const { PDFParse } = require('pdf-parse');

async function pdfParse(buffer) {
  const parser = new PDFParse({ data: buffer });

  try {
    return await parser.getText();
  } finally {
    await parser.destroy();
  }
}
const officeParser = require('officeparser');
const pool = require('../db/pool');
const { UPLOAD_DIR } = require('../controllers/courses');

// pictures Gemini can look at
const IMAGE_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};
const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // a picture or scanned PDF sent to Gemini: 10 MB at most
const SCANNED_PDF_LIMIT = 50; // a PDF with less text than this is treated as a scanned PDF

function makeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// flie er dhoron dekhe likha ber kore ane. extra space baad dey
async function readBufferText(buffer, name) {
  const ext = path.extname(name).toLowerCase();
  let text = '';

  if (ext === '.pdf') {
    const data = await pdfParse(buffer);
    text = data.text;
  } else if (ext === '.pptx' || ext === '.docx') {
    text = await officeParser.parseOfficeAsync(buffer);
  } else if (ext === '.txt') {
    text = buffer.toString('utf8');
  } else {
    throw makeError(400, `"${name}" cannot be read. Please use PDF, PPTX, DOCX, TXT or a picture (PNG, JPG).`);
  }

  // remove extra spaces and new lines
  return text.replace(/\s+/g, ' ').trim();
}

// Turns a file into { title, text, media }.
// text  = the words we could read
// media = what Gemini should look at itself: a picture, or a scanned PDF  [{ mimeType, data }]
async function bufferToSource(buffer, name, title) {
  const ext = path.extname(name).toLowerCase();

  if (IMAGE_TYPES[ext]) {
    if (buffer.length > MAX_MEDIA_BYTES) {
      throw makeError(400, `The picture "${name}" is too big. The maximum size is 10 MB.`);
    }
    return { title, text: '', media: [{ mimeType: IMAGE_TYPES[ext], data: buffer.toString('base64') }] };
  }

  const text = await readBufferText(buffer, name);

  // a scanned PDF has no real text, so Gemini reads the pages as pictures
  if (ext === '.pdf' && text.length < SCANNED_PDF_LIMIT && buffer.length <= MAX_MEDIA_BYTES) {
    return { title, text, media: [{ mimeType: 'application/pdf', data: buffer.toString('base64') }] };
  }

  return { title, text, media: [] };
}

// Only the text of a file uploaded in this request (kept for other features).
async function readFileText(file) {
  return readBufferText(file.buffer, file.originalname);
}

// A file uploaded in this request (multer keeps it in memory). Returns { title, text, media }.
async function readFileSource(file) {
  return bufferToSource(file.buffer, file.originalname, file.originalname);
}

// A note saved earlier. Returns { title, text, media }.
async function readMaterialText(id) {
  const result = await pool.query(
    'SELECT title, original_name, stored_name FROM materials WHERE id = $1',
    [id]
  );
  if (result.rows.length === 0) {
    throw makeError(404, 'One of the selected notes was not found.');
  }

  const material = result.rows[0];
  let buffer;
  try {
    buffer = await fs.promises.readFile(path.join(UPLOAD_DIR, path.basename(material.stored_name)));
  } catch (readError) {
    throw makeError(404, `The file for "${material.title}" is missing on this computer.`);
  }

  return bufferToSource(buffer, material.original_name, material.title);
}

module.exports = { readFileText, readFileSource, readMaterialText };