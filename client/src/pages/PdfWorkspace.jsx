import { useState, useEffect } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import { PDFDocument, rgb } from 'pdf-lib';
import 'react-pdf/dist/Page/TextLayer.css';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import '../components/pdf/PdfWorkspace.css';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const API_URL = import.meta.env.VITE_API_URL || '/api/pdfs';

const lectures = [
  { title: 'Lecture 1', file: '/pdfs/lecture1.pdf' },
  { title: 'Lecture 2', file: '/pdfs/lecture2.pdf' },
];

const colors = [
  { name: 'Yellow', value: '#ffeb70' },
  { name: 'Green', value: '#a8e6a3' },
  { name: 'Blue', value: '#a9d7ff' },
  { name: 'Pink', value: '#f8b7d8' },
];

function hexToRgb(hex) {
  const cleanHex = hex.replace('#', '');

  return rgb(
    parseInt(cleanHex.substring(0, 2), 16) / 255,
    parseInt(cleanHex.substring(2, 4), 16) / 255,
    parseInt(cleanHex.substring(4, 6), 16) / 255
  );
}

function formatHighlight(item) {
  return {
    id: item.id,
    page: item.page_number,
    text: item.selected_text,
    rectangles: item.rectangles,
    color: item.color,
  };
}

function getSelectedTextInfo() {
  const selection = window.getSelection();

  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }

  const range = selection.getRangeAt(0);
  const text = selection.toString().trim();

  if (!text) return null;

  const getElement = (node) =>
    node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;

  const startPage = getElement(range.startContainer)?.closest('.pdf-page');
  const endPage = getElement(range.endContainer)?.closest('.pdf-page');

  if (!startPage || startPage !== endPage) return null;

  const pageRect = startPage.getBoundingClientRect();

  const rectangles = Array.from(range.getClientRects())
    .filter((rect) => rect.width > 0 && rect.height > 0)
    .map((rect) => ({
      x: rect.left - pageRect.left,
      y: rect.top - pageRect.top,
      width: rect.width,
      height: rect.height,
    }));

  if (!rectangles.length) return null;

  return {
    page: Number(startPage.dataset.pageNumber),
    text,
    rectangles,
  };
}

// Generate a complete PDF with all saved highlights
// and upload that PDF to PostgreSQL.
async function createAndUploadHighlightedPDF(lectureFile, savedHighlights) {
  const originalResponse = await fetch(lectureFile);

  if (!originalResponse.ok) {
    throw new Error('Could not load the original PDF.');
  }

  const originalBytes = await originalResponse.arrayBuffer();
  const pdfDocument = await PDFDocument.load(originalBytes);
  const pdfPages = pdfDocument.getPages();

  savedHighlights.forEach((highlight) => {
    const pageIndex = highlight.page_number - 1;
    const pdfPage = pdfPages[pageIndex];

    if (!pdfPage) return;

    const pageWidth = pdfPage.getWidth();
    const pageHeight = pdfPage.getHeight();

    const scale = pageWidth / 800;
    const color = hexToRgb(highlight.color);

    highlight.rectangles.forEach((rect) => {
      pdfPage.drawRectangle({
        x: rect.x * scale,
        y: pageHeight - (rect.y + rect.height) * scale,
        width: rect.width * scale,
        height: rect.height * scale,
        color,
        opacity: 0.38,
        borderWidth: 0,
      });
    });
  });

  const pdfBytes = await pdfDocument.save();

  const lectureName =
    lectures.find((lecture) => lecture.file === lectureFile)?.title ||
    'Lecture';

  const fileName = `${lectureName.replace(/\s+/g, '_')}_Highlighted.pdf`;

  const formData = new FormData();

  formData.append('lecture_file', lectureFile);

  formData.append(
    'pdf',
    new Blob([pdfBytes], { type: 'application/pdf' }),
    fileName
  );

  const uploadResponse = await fetch(`${API_URL}/highlighted-pdf`, {
    method: 'POST',
    body: formData,
  });

  const uploadData = await uploadResponse.json();

  if (!uploadResponse.ok) {
    throw new Error(uploadData.error || 'Could not save the highlighted PDF.');
  }

  return new Uint8Array(pdfBytes);
}

function PdfWorkspace() {
  const [selectedLecture, setSelectedLecture] = useState(lectures[0].file);
  const [pdfSource, setPdfSource] = useState(lectures[0].file);
  const [pdfRevision, setPdfRevision] = useState(0);

  const [numPages, setNumPages] = useState(0);
  const [selectedColor, setSelectedColor] = useState(colors[0].value);

  const [highlights, setHighlights] = useState({});
  const [drafts, setDrafts] = useState({});

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [pdfNeedsSaving, setPdfNeedsSaving] = useState(false);

  const lectureHighlights = highlights[selectedLecture] || [];
  const lectureDrafts = drafts[selectedLecture] || [];

  // Load saved highlights and the saved PDF from PostgreSQL.
  useEffect(() => {
    let cancelled = false;

    async function loadLectureData() {
      setError('');
      setNumPages(0);
      setPdfSource(selectedLecture);
      setPdfNeedsSaving(false);

      try {
        const highlightsResponse = await fetch(
          `${API_URL}/highlights?lecture_file=${encodeURIComponent(selectedLecture)}`
        );

        if (!highlightsResponse.ok) {
          throw new Error('Could not load saved highlights.');
        }

        const highlightsData = await highlightsResponse.json();

        if (!cancelled) {
          setHighlights((previous) => ({
            ...previous,
            [selectedLecture]: highlightsData.map(formatHighlight),
          }));
        }

        const pdfResponse = await fetch(
          `${API_URL}/highlighted-pdf?lecture_file=${encodeURIComponent(selectedLecture)}`
        );

        if (pdfResponse.ok) {
          const pdfBytes = await pdfResponse.arrayBuffer();

          if (!cancelled) {
            setPdfSource({
              data: new Uint8Array(pdfBytes),
            });

            setPdfRevision((previous) => previous + 1);
          }
        } else if (pdfResponse.status !== 404) {
          throw new Error('Could not retrieve the saved PDF.');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Could not connect to the backend.');
        }
      }
    }

    loadLectureData();

    return () => {
      cancelled = true;
    };
  }, [selectedLecture]);

  // Automatically highlight selected PDF text.
  function handleTextSelection() {
    requestAnimationFrame(() => {
      const selected = getSelectedTextInfo();

      if (!selected) return;

      const newDraft = {
        id: crypto.randomUUID(),
        page: selected.page,
        text: selected.text,
        rectangles: selected.rectangles,
        color: selectedColor,
      };

      setDrafts((previous) => ({
        ...previous,
        [selectedLecture]: [
          ...(previous[selectedLecture] || []),
          newDraft,
        ],
      }));

      window.getSelection()?.removeAllRanges();
    });
  }

  // Change lecture.
  function changeLecture(event) {
    setSelectedLecture(event.target.value);
    setPdfSource(event.target.value);
    setNumPages(0);
    setError('');
    window.getSelection()?.removeAllRanges();
  }

  // Remove the latest unsaved highlight.
  function cancelLastHighlight() {
    setDrafts((previous) => ({
      ...previous,
      [selectedLecture]: lectureDrafts.slice(0, -1),
    }));
  }

  // Save highlight information and the complete highlighted PDF.
  async function saveFile() {
    if (
      saving ||
      (lectureDrafts.length === 0 && !pdfNeedsSaving)
    ) {
      return;
    }

    const lectureFile = selectedLecture;
    const draftsToSave = [...lectureDrafts];

    setSaving(true);
    setError('');

    const successfullySaved = [];
    const failedDrafts = [];

    try {
      // Save new highlight information.
      for (const draft of draftsToSave) {
        try {
          const response = await fetch(`${API_URL}/highlights`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              lecture_file: lectureFile,
              selected_text: draft.text,
              page_number: draft.page,
              color: draft.color,
              rectangles: draft.rectangles,
            }),
          });

          const data = await response.json();

          if (!response.ok) {
            throw new Error(data.error || 'Could not save highlight.');
          }

          successfullySaved.push(data);
        } catch {
          failedDrafts.push(draft);
        }
      }

      setDrafts((previous) => ({
        ...previous,
        [lectureFile]: failedDrafts,
      }));

      if (successfullySaved.length > 0) {
        setHighlights((previous) => ({
          ...previous,
          [lectureFile]: [
            ...(previous[lectureFile] || []),
            ...successfullySaved.map(formatHighlight),
          ],
        }));
      }

      // Retrieve all saved highlights from PostgreSQL.
      const response = await fetch(
        `${API_URL}/highlights?lecture_file=${encodeURIComponent(lectureFile)}`
      );

      if (!response.ok) {
        throw new Error('Highlights were saved, but could not be retrieved.');
      }

      const savedData = await response.json();

      setHighlights((previous) => ({
        ...previous,
        [lectureFile]: savedData.map(formatHighlight),
      }));

      // Generate and upload the complete highlighted PDF.
      setPdfNeedsSaving(true);

      const pdfBytes = await createAndUploadHighlightedPDF(
        lectureFile,
        savedData
      );

      if (selectedLecture === lectureFile) {
        setPdfSource({
          data: new Uint8Array(pdfBytes),
        });

        setPdfRevision((previous) => previous + 1);
      }

      setPdfNeedsSaving(false);

      if (failedDrafts.length > 0) {
        setError(
          `${successfullySaved.length} highlight(s) saved. ${failedDrafts.length} could not be saved. Please try again.`
        );
      }
    } catch (err) {
      setPdfNeedsSaving(true);

      setError(
        err.message ||
          'The highlights could not be saved as a complete PDF. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  }

  // Download the actual highlighted PDF stored in PostgreSQL.
  async function downloadHighlightedPDF() {
    if (
      downloading ||
      saving ||
      pdfNeedsSaving ||
      lectureDrafts.length > 0 ||
      lectureHighlights.length === 0
    ) {
      return;
    }

    setDownloading(true);
    setError('');

    try {
      const response = await fetch(
        `${API_URL}/highlighted-pdf?lecture_file=${encodeURIComponent(selectedLecture)}`
      );

      if (!response.ok) {
        throw new Error('Could not retrieve the saved highlighted PDF.');
      }

      const pdfBlob = await response.blob();
      const downloadUrl = URL.createObjectURL(pdfBlob);

      const lectureName =
        lectures.find((lecture) => lecture.file === selectedLecture)?.title ||
        'Lecture';

      const link = document.createElement('a');

      link.href = downloadUrl;
      link.download = `${lectureName.replace(/\s+/g, '_')}_Highlighted.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    } catch (err) {
      setError(err.message || 'Could not download the highlighted PDF.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="pdf-workspace">
    <main className="app">
      <header className="app-header">
        <h1>UniCollab PDF Workspace</h1>
        <p>Select important text and save colored highlights.</p>
      </header>

      <section className="highlight-toolbar">
        <div className="toolbar-row">
          <div className="lecture-picker">
            <label htmlFor="lecture-select">Lecture</label>

            <select
              id="lecture-select"
              value={selectedLecture}
              onChange={changeLecture}
              disabled={saving}
            >
              {lectures.map((lecture) => (
                <option key={lecture.file} value={lecture.file}>
                  {lecture.title}
                </option>
              ))}
            </select>
          </div>

          <div className="color-picker">
            <span className="toolbar-label">Highlight color</span>

            <div className="color-options">
              {colors.map((color) => (
                <button
                  key={color.value}
                  type="button"
                  className={`color-choice ${
                    selectedColor === color.value ? 'selected' : ''
                  }`}
                  style={{ backgroundColor: color.value }}
                  onClick={() => setSelectedColor(color.value)}
                  title={color.name}
                  aria-label={color.name}
                />
              ))}
            </div>
          </div>

          <div className="toolbar-buttons">
            <button
              type="button"
              className="primary-button"
              disabled={
                (lectureDrafts.length === 0 && !pdfNeedsSaving) || saving
              }
              onClick={saveFile}
            >
              {saving ? 'Saving...' : 'Save File'}
            </button>

            <button
              type="button"
              className="secondary-button"
              disabled={lectureDrafts.length === 0 || saving}
              onClick={cancelLastHighlight}
            >
              Undo Last
            </button>

            <button
              type="button"
              className="primary-button"
              disabled={
                lectureHighlights.length === 0 ||
                lectureDrafts.length > 0 ||
                saving ||
                downloading ||
                pdfNeedsSaving
              }
              onClick={downloadHighlightedPDF}
            >
              {downloading ? 'Preparing PDF...' : 'Download Highlighted PDF'}
            </button>
          </div>
        </div>

        <div className="selection-preview">
          {lectureDrafts.length > 0 ? (
            <>
              <span className="selection-status">
                {lectureDrafts.length} unsaved highlight(s) · Ready to save
              </span>

              <p>
                Select more text or click Save File to save all your
                highlights and the complete PDF.
              </p>
            </>
          ) : pdfNeedsSaving ? (
            <span className="selection-status">
              The PDF needs to be saved. Click Save File to try again.
            </span>
          ) : (
            <span className="selection-hint">
              Choose a color and select text in the PDF. Your selection will
              be highlighted automatically.
            </span>
          )}
        </div>
      </section>

      {error && <p className="error-message">{error}</p>}

      <section className="pdf-panel">
        <div className="pdf-heading">
          <h2>Lecture PDF</h2>

          {numPages > 0 && <span>{numPages} pages</span>}
        </div>

        <div className="pdf-viewer" onMouseUp={handleTextSelection}>
          <Document
            key={`${selectedLecture}-${pdfRevision}`}
            file={pdfSource}
            onLoadSuccess={({ numPages: totalPages }) => {
              setNumPages(totalPages);
            }}
            onLoadError={() => {
              setError(
                'Could not load the PDF. Check that the file exists in client/public/pdfs/.'
              );
            }}
            loading={<p className="loading-message">Loading PDF...</p>}
            error={<p className="error-message">Could not display this PDF.</p>}
          >
            {Array.from({ length: numPages }, (_, index) => {
              const pageNumber = index + 1;

              const pageHighlights = [
                ...lectureHighlights,
                ...lectureDrafts,
              ].filter((item) => item.page === pageNumber);

              return (
                <div
                  className="pdf-page"
                  data-page-number={pageNumber}
                  key={`${selectedLecture}-${pageNumber}`}
                >
                  <Page pageNumber={pageNumber} width={800} />

                  <div className="highlight-layer">
                    {pageHighlights.map((highlight) =>
                      highlight.rectangles.map((rect, rectIndex) => (
                        <span
                          className="saved-highlight"
                          key={`${highlight.id}-${rectIndex}`}
                          style={{
                            left: rect.x,
                            top: rect.y,
                            width: rect.width,
                            height: rect.height,
                            backgroundColor: highlight.color,
                          }}
                          title={highlight.text}
                        />
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </Document>
        </div>
      </section>

      <footer className="app-footer">
        Complete highlighted PDFs are stored in PostgreSQL. You can reopen
        lectures or download their saved PDFs.
      </footer>
    </main>
    </div>
  );
}

export default PdfWorkspace;
