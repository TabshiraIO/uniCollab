require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { GoogleGenAI } = require('@google/genai');

const app = express();
app.use(cors());
app.use(express.json());

const UPLOAD_DIR = path.join(__dirname, 'uploads');
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'materials.json');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;

const MODEL_NAME = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

const defaultMaterials = [
  {
    id: 'seed-1',
    title: 'Lecture 5 - Graph Algorithms',
    courseCode: 'CSE327',
    uploadedBy: 'Student A',
    fileType: 'seed',
    chunks: [
      {
        pageNumber: 14,
        heading: 'Breadth-First Search',
        content:
          'BFS explores a graph level by level using a queue and visits every vertex once. Useful for shortest paths in unweighted graphs.',
        highlightCount: 5
      },
      {
        pageNumber: 21,
        heading: "Dijkstra's Algorithm",
        content:
          'Finds shortest paths from a source vertex in graphs with non-negative edge weights using a priority queue.',
        highlightCount: 3
      },
      {
        pageNumber: 30,
        heading: 'Dynamic Programming',
        content:
          'Solves problems by breaking them into overlapping subproblems and storing intermediate results.',
        highlightCount: 2
      }
    ]
  }
];

function readMaterials() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(defaultMaterials, null, 2));
    return defaultMaterials;
  }
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    return defaultMaterials;
  }
}

function writeMaterials(list) {
  fs.writeFileSync(DB_FILE, JSON.stringify(list, null, 2));
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const safeName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    cb(null, safeName);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }
});

function normalizeCourseCode(raw = '') {
  const match = String(raw).match(/[A-Za-z]{2,5}\s?\d{2,4}/i);
  return match
    ? match[0].replace(/\s+/g, '').toUpperCase()
    : String(raw || 'CSE327').trim().toUpperCase();
}

function parseJsonFromText(text = '') {
  const cleaned = text.replace(/```json|```/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) {
    throw new Error('Model response did not contain valid JSON');
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

async function callGeminiWithRetry(fn, retries = 2) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const msg = String(err?.message || '');
      const retryable =
        err?.status === 503 ||
        err?.status === 429 ||
        msg.includes('503') ||
        msg.includes('429') ||
        msg.includes('UNAVAILABLE');
      if (!retryable || attempt === retries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, attempt * 800));
    }
  }
}

function buildLocalFallbackChunks(title, courseCode, mimeType) {
  return [
    {
      pageNumber: 1,
      heading: title,
      content: `Uploaded ${mimeType || 'study file'} ("${title}") for ${courseCode}. Ready for exam review.`,
      highlightCount: 2
    }
  ];
}

async function extractStudyChunksWithGemini(filePath, mimeType, title, courseCode) {
  const fallback = buildLocalFallbackChunks(title, courseCode, mimeType);
  if (!ai) return fallback;

  try {
    const fileBytes = fs.readFileSync(filePath);
    const response = await callGeminiWithRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: [
          {
            inlineData: {
              mimeType: mimeType || 'application/pdf',
              data: fileBytes.toString('base64')
            }
          },
          `You are helping university students prepare for exams in ${courseCode}.
Analyze this uploaded study file ("${title}") and extract 2 to 5 distinct study chunks/topics.
Return ONLY valid JSON in this exact shape:
{
  "chunks": [
    {
      "pageNumber": 1,
      "heading": "Short topic heading",
      "content": "Clear 1-2 sentence study summary from the file",
      "highlightCount": 2
    }
  ]
}`
        ]
      })
    );

    const parsed = parseJsonFromText(response.text || '');
    const chunks = Array.isArray(parsed.chunks) ? parsed.chunks : [];
    if (chunks.length === 0) return fallback;

    return chunks.map((ch, idx) => ({
      pageNumber: Number(ch.pageNumber) || idx + 1,
      heading: String(ch.heading || `${title} - Topic ${idx + 1}`).slice(0, 120),
      content: String(ch.content || fallback[0].content).slice(0, 600),
      highlightCount: Number(ch.highlightCount) || 1
    }));
  } catch (err) {
    console.warn('Gemini extraction fallback used:', err.message);
    return fallback;
  }
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', geminiEnabled: Boolean(ai), model: MODEL_NAME });
});

app.get('/api/materials', (req, res) => {
  const all = readMaterials();
  const course = req.query.course ? normalizeCourseCode(req.query.course) : null;
  res.json(course ? all.filter((m) => m.courseCode === course) : all);
});

app.post('/api/materials/upload', (req, res) => {
  upload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: uploadErr.message || 'Invalid file upload.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Please select a PDF or image file first.' });
    }

    try {
      const courseCode = normalizeCourseCode(req.body.courseCode || 'CSE327');
      const uploadedBy = (req.body.uploadedBy || 'Group Member').trim() || 'Group Member';
      const title = (req.body.title || req.file.originalname).trim() || req.file.originalname;

      const chunks = await extractStudyChunksWithGemini(
        req.file.path,
        req.file.mimetype,
        title,
        courseCode
      );

      const newMaterial = {
        id: `mat-${Date.now()}`,
        title,
        courseCode,
        uploadedBy,
        fileName: req.file.filename,
        fileType: req.file.mimetype,
        createdAt: new Date().toISOString(),
        chunks
      };

      const current = readMaterials();
      current.unshift(newMaterial);
      writeMaterials(current);

      return res.status(201).json({
        message: 'File uploaded and added to course materials.',
        material: newMaterial
      });
    } catch (err) {
      console.error('Upload route error:', err);
      return res.status(500).json({ error: 'Could not save uploaded material.' });
    }
  });
});

app.post('/api/exam-mode/prepare', async (req, res) => {
  const { prompt = '', days = 3 } = req.body || {};
  if (typeof prompt !== 'string' || !prompt.trim()) {
    return res.status(400).json({ error: 'Please enter a course name and exam topics.' });
  }
  const courseCode = normalizeCourseCode(prompt);
  const numDays = Math.max(1, Math.min(14, Number(days) || 3));

  const allMaterials = readMaterials();
  const matchingMaterials = allMaterials.filter((m) => m.courseCode === courseCode);

  const sourceChunks = [];
  matchingMaterials.forEach((mat) => {
    (mat.chunks || []).forEach((ch) => {
      sourceChunks.push({
        ...ch,
        materialTitle: mat.title,
        uploadedBy: mat.uploadedBy
      });
    });
  });

  const buildFallback = () => {
    const ranked = [...sourceChunks]
      .sort((a, b) => (b.highlightCount || 1) - (a.highlightCount || 1))
      .slice(0, 6);
    const top = ranked[0]?.highlightCount || 1;

    const importantTopics = ranked.map((item, idx) => ({
      rank: idx + 1,
      title: item.heading,
      summary: item.content,
      pageNumber: item.pageNumber || 1,
      materialTitle: item.materialTitle,
      uploadedBy: item.uploadedBy,
      importancePercent: Math.max(35, Math.round(((item.highlightCount || 1) / top) * 100)),
      sourceTag: `From ${item.materialTitle} (${item.uploadedBy})`
    }));

    const practiceQuestions = ranked.map((item) => ({
      question: `Explain "${item.heading}" from ${item.materialTitle} (p.${item.pageNumber}) and give an exam example.`
    }));

    const revisionPlan = Array.from({ length: numDays }, (_, idx) => {
      const topic = importantTopics[idx % Math.max(1, importantTopics.length)];
      return {
        day: `Day ${idx + 1}`,
        focus: topic ? `${topic.title} (${topic.materialTitle})` : `Review ${courseCode} notes`
      };
    });

    return {
      courseCode,
      materialsCount: matchingMaterials.length,
      importantTopics,
      practiceQuestions,
      revisionPlan
    };
  };

  if (!ai) {
    if (sourceChunks.length > 0) return res.json(buildFallback());
    return res.status(503).json({ error: 'AI service is not configured.' });
  }

  try {
    const compactNotes = sourceChunks.slice(0, 12).map((c, i) => ({
      id: i + 1,
      materialTitle: c.materialTitle,
      uploadedBy: c.uploadedBy,
      pageNumber: c.pageNumber,
      heading: c.heading,
      content: c.content
    }));

    const response = await callGeminiWithRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: [
          `You are an exam preparation analyzer for course ${courseCode}.
Student request: "${prompt}"
Revision days requested: ${numDays}

Here are extracted study chunks from uploaded course materials and group notes:
${JSON.stringify(compactNotes, null, 2)}

Create an exam prep guide for the student request, for any academic subject.
If relevant materials exist, prioritize them and cite only actual supplied metadata.
If no relevant materials exist, use general academic knowledge. Do not invent a university syllabus.
If a course code alone is ambiguous, ask for the course name or topics rather than guessing.
For clear requests, provide at least five useful topics with definitions, explanations and examples, five practice questions, and a revision plan for ${numDays} days.
For general-knowledge topics use pageNumber: null, materialTitle: "AI Generated Notes", uploadedBy: "Gemini AI", sourceTag: "AI-generated study notes".
Importance percentages are estimated study priorities, not exam predictions.
Return ONLY valid JSON in this exact shape:
{
  "importantTopics": [
    {
      "rank": 1,
      "title": "Topic title",
      "summary": "Concise exam-focused summary",
      "pageNumber": null,
      "materialTitle": "AI Generated Notes",
      "uploadedBy": "Gemini AI",
      "importancePercent": 95,
      "sourceTag": "AI-generated study notes"
    }
  ],
  "practiceQuestions": [
    { "question": "Relevant exam practice question" }
  ],
  "revisionPlan": [
    { "day": "Day 1", "focus": "Specific topic(s) to revise" }
  ]
}`
        ]
      })
    );

    const parsed = parseJsonFromText(response.text || '');
    if (!Array.isArray(parsed.importantTopics) || !parsed.importantTopics.length) {
      throw new Error('No study topics returned');
    }
    if (sourceChunks.length === 0) {
      parsed.importantTopics = parsed.importantTopics.map(topic => ({
        ...topic, pageNumber: null, materialTitle: 'AI Generated Notes',
        uploadedBy: 'Gemini AI', sourceTag: 'AI-generated study notes'
      }));
    }
    return res.json({
      courseCode,
      materialsCount: matchingMaterials.length,
      importantTopics: Array.isArray(parsed.importantTopics) ? parsed.importantTopics : [],
      practiceQuestions: Array.isArray(parsed.practiceQuestions) ? parsed.practiceQuestions : [],
      revisionPlan: Array.isArray(parsed.revisionPlan) ? parsed.revisionPlan : []
    });
  } catch (err) {
    console.warn('Gemini prepare error:', err.message);
    if (sourceChunks.length > 0) return res.json(buildFallback());
    return res.status(503).json({ error: 'Unable to generate study notes right now. Please try again.' });
  }
});

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT} (model: ${MODEL_NAME})`);
});