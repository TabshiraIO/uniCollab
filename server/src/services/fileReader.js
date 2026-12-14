'use strict';

// server/src/services/fileReader.js
// Reads the text out of PDF, PPTX, DOCX or TXT files.
// Two sources: a file uploaded right now, or a note saved earlier in the Notes feature.

const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse/lib/pdf-parse.js');
const officeParser = require('officeparser');
const pool = require('../db/pool');
const { UPLOAD_DIR } = require('../controllers/courses');

function makeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Turns file bytes into plain text. "name" is only used to know the file type.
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
    throw makeError(400, `"${name}" cannot be read. Please use PDF, PPTX, DOCX or TXT files.`);
  }

  // remove extra spaces and new lines
  return text.replace(/\s+/g, ' ').trim();
}

// A file uploaded in this request (multer keeps it in memory).
async function readFileText(file) {
  return readBufferText(file.buffer, file.originalname);
}

// A note saved earlier. Returns { title, text }.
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

  const text = await readBufferText(buffer, material.original_name);
  return { title: material.title, text };
}

module.exports = { readFileText, readMaterialText };
