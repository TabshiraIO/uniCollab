'use strict';

// server/src/controllers/pdfs.js
// The functions behind each /api/pdfs route (PDF Workspace feature).
// Moved from feature2-pdf-workspace/server/server.js. The behaviour is the same;
// errors are now thrown and handled in one place (routes/pdfs.js).

const pool = require('../db/pool');

// An error that is safe to show to the user (the route's error middleware checks "expose").
function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  error.expose = true;
  return error;
}

// GET /api/pdfs/highlights?lecture_file=/pdfs/lecture1.pdf
async function listHighlights(req, res) {
  const { lecture_file } = req.query;
  if (!lecture_file) throw httpError(400, 'Lecture file is required');

  const result = await pool.query(
    `SELECT * FROM pdf_highlights
      WHERE lecture_file = $1
      ORDER BY created_at ASC`,
    [lecture_file]
  );
  res.json(result.rows);
}

// POST /api/pdfs/highlights   body: { lecture_file, selected_text, page_number, color, rectangles }
async function createHighlight(req, res) {
  const { lecture_file, selected_text, page_number, color, rectangles } = req.body || {};

  if (
    !lecture_file ||
    !selected_text ||
    !Number.isInteger(page_number) ||
    page_number < 1 ||
    !color ||
    !Array.isArray(rectangles)
  ) {
    throw httpError(400, 'Invalid highlight data');
  }

  const result = await pool.query(
    `INSERT INTO pdf_highlights
       (lecture_file, selected_text, page_number, color, rectangles)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [lecture_file, selected_text, page_number, color, JSON.stringify(rectangles)]
  );
  res.status(201).json(result.rows[0]);
}

// DELETE /api/pdfs/highlights/:id
async function deleteHighlight(req, res) {
  const { id } = req.params;
  if (!/^\d+$/.test(id)) throw httpError(400, 'Invalid highlight ID');

  const result = await pool.query(
    `DELETE FROM pdf_highlights
      WHERE id = $1
      RETURNING id`,
    [id]
  );
  if (result.rowCount === 0) throw httpError(404, 'Highlight not found');

  res.json({ message: 'Highlight deleted successfully' });
}

// POST /api/pdfs/highlighted-pdf   multipart form: lecture_file + pdf (the file)
async function saveHighlightedPdf(req, res) {
  const lecture_file = req.body ? req.body.lecture_file : undefined;
  const pdf = req.file;
  if (!lecture_file || !pdf) throw httpError(400, 'Lecture file and PDF are required');

  // Check that the uploaded file really is a PDF (every PDF starts with "%PDF-").
  const pdfSignature = pdf.buffer.subarray(0, 5).toString('ascii');
  if (pdf.mimetype !== 'application/pdf' || pdfSignature !== '%PDF-') {
    throw httpError(400, 'Please upload a valid PDF file');
  }

  const result = await pool.query(
    `INSERT INTO highlighted_pdfs
       (lecture_file, file_name, pdf_data, updated_at)
     VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
     ON CONFLICT (lecture_file)
     DO UPDATE SET
       file_name = EXCLUDED.file_name,
       pdf_data = EXCLUDED.pdf_data,
       updated_at = CURRENT_TIMESTAMP
     RETURNING id, lecture_file, file_name, updated_at`,
    [lecture_file, pdf.originalname, pdf.buffer]
  );

  res.status(201).json({
    message: 'Highlighted PDF saved in database successfully',
    pdf: result.rows[0],
  });
}

// GET /api/pdfs/highlighted-pdf?lecture_file=/pdfs/lecture1.pdf
async function getHighlightedPdf(req, res) {
  const { lecture_file } = req.query;
  if (!lecture_file) throw httpError(400, 'Lecture file is required');

  const result = await pool.query(
    `SELECT file_name, pdf_data
       FROM highlighted_pdfs
      WHERE lecture_file = $1`,
    [lecture_file]
  );
  if (result.rowCount === 0) throw httpError(404, 'No saved highlighted PDF found');

  const savedPdf = result.rows[0];
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${savedPdf.file_name.replace(/["\\]/g, '_')}"`
  );
  res.send(savedPdf.pdf_data);
}

module.exports = {
  listHighlights,
  createHighlight,
  deleteHighlight,
  saveHighlightedPdf,
  getHighlightedPdf,
};
