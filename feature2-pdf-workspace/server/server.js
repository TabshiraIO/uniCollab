const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");
const multer = require("multer");
require("dotenv").config();

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());

// PostgreSQL connection
const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST || "localhost",
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT) || 5432,
});

// Multer configuration
const storage = multer.memoryStorage();

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 25 * 1024 * 1024, // Maximum 25 MB
  },
});


app.get("/", (req, res) => {
  res.json({
    message: "UniCollab backend is running!",
  });
});


app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT NOW()");

    res.json({
      server: "connected",
      database: "connected",
    });
  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      server: "connected",
      database: "not connected",
    });
  }
});


app.get("/api/highlights", async (req, res) => {
  try {
    const { lecture_file } = req.query;

    if (!lecture_file) {
      return res.status(400).json({
        error: "Lecture file is required",
      });
    }

    const result = await pool.query(
      `SELECT * FROM pdf_highlights
       WHERE lecture_file = $1
       ORDER BY created_at ASC`,
      [lecture_file]
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Fetch error:", error.message);

    res.status(500).json({
      error: "Could not fetch highlights",
    });
  }
});

// Save a new highlight
app.post("/api/highlights", async (req, res) => {
  try {
    const {
      lecture_file,
      selected_text,
      page_number,
      color,
      rectangles,
    } = req.body;

    if (
      !lecture_file ||
      !selected_text ||
      !Number.isInteger(page_number) ||
      page_number < 1 ||
      !color ||
      !Array.isArray(rectangles)
    ) {
      return res.status(400).json({
        error: "Invalid highlight data",
      });
    }

    const result = await pool.query(
      `INSERT INTO pdf_highlights
       (lecture_file, selected_text, page_number, color, rectangles)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        lecture_file,
        selected_text,
        page_number,
        color,
        JSON.stringify(rectangles),
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("Save error:", error.message);

    res.status(500).json({
      error: "Could not save highlight",
    });
  }
});

// Delete a highlight
app.delete("/api/highlights/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        error: "Invalid highlight ID",
      });
    }

    const result = await pool.query(
      `DELETE FROM pdf_highlights
       WHERE id = $1
       RETURNING id`,
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        error: "Highlight not found",
      });
    }

    res.json({
      message: "Highlight deleted successfully",
    });
  } catch (error) {
    console.error("Delete error:", error.message);

    res.status(500).json({
      error: "Could not delete highlight",
    });
  }
});

// ========================================
// NEW: SAVE COMPLETE HIGHLIGHTED PDF
// ========================================

app.post(
  "/api/highlighted-pdf",
  upload.single("pdf"),
  async (req, res) => {
    try {
      const { lecture_file } = req.body;
      const pdf = req.file;

      if (!lecture_file || !pdf) {
        return res.status(400).json({
          error: "Lecture file and PDF are required",
        });
      }

      // Check that the uploaded file is a PDF
      const pdfSignature = pdf.buffer
        .subarray(0, 5)
        .toString("ascii");

      if (
        pdf.mimetype !== "application/pdf" ||
        pdfSignature !== "%PDF-"
      ) {
        return res.status(400).json({
          error: "Please upload a valid PDF file",
        });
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
        [
          lecture_file,
          pdf.originalname,
          pdf.buffer,
        ]
      );

      res.status(201).json({
        message: "Highlighted PDF saved in database successfully",
        pdf: result.rows[0],
      });
    } catch (error) {
      console.error("PDF upload error:", error.message);

      res.status(500).json({
        error: "Could not save highlighted PDF",
      });
    }
  }
);

// ========================================
// NEW: GET COMPLETE HIGHLIGHTED PDF
// ========================================

app.get("/api/highlighted-pdf", async (req, res) => {
  try {
    const { lecture_file } = req.query;

    if (!lecture_file) {
      return res.status(400).json({
        error: "Lecture file is required",
      });
    }

    const result = await pool.query(
      `SELECT file_name, pdf_data
       FROM highlighted_pdfs
       WHERE lecture_file = $1`,
      [lecture_file]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        error: "No saved highlighted PDF found",
      });
    }

    const savedPDF = result.rows[0];

    res.setHeader("Content-Type", "application/pdf");

    res.setHeader(
      "Content-Disposition",
      `inline; filename="${savedPDF.file_name.replace(/["\\]/g, "_")}"`
    );

    res.send(savedPDF.pdf_data);
  } catch (error) {
    console.error("PDF retrieval error:", error.message);

    res.status(500).json({
      error: "Could not retrieve highlighted PDF",
    });
  }
});

// ========================================
// MULTER ERROR HANDLING
// ========================================

app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      error:
        error.code === "LIMIT_FILE_SIZE"
          ? "PDF size cannot exceed 25 MB"
          : error.message,
    });
  }

  console.error("Server error:", error.message);

  res.status(500).json({
    error: "Something went wrong on the server",
  });
});

// Start server
app.listen(PORT, () => {
  console.log(
    `UniCollab server running at http://localhost:${PORT}`
  );
});
