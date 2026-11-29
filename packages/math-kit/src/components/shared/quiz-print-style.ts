export const QUIZ_PRINT_STYLE = `
  .print-sheet { color: #0f172a; }
  .print-volume-break {
    page-break-after: always;
    break-after: page;
  }
  .problem-item {
    page-break-inside: avoid;
    break-inside: avoid;
    margin-bottom: 1rem;
  }
  .problem-text { line-height: 1.8; }
  .problem-text .q-num {
    font-weight: 700;
    margin-right: 0.15rem;
  }
  .problem-text .q-pts {
    font-size: 0.8em;
    color: #64748b;
    margin-right: 0.25rem;
  }
  .problem-text .q-title {
    font-size: 0.9em;
    font-weight: 700;
    color: #334155;
    margin-right: 0.35rem;
  }
  .problem-text p {
    display: inline;
    margin: 0;
  }
  .problem-figure {
    display: flex;
    justify-content: center;
  }
  .quiz-print-raster {
    max-width: 200px;
    max-height: 200px;
    width: auto;
    height: auto;
    object-fit: contain;
  }
  .solution-space { height: 9em; }
  .answer-block,
  .scratch-print,
  .print-solution {
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .print-scratch-img {
    max-height: 320px;
    object-fit: contain;
  }

  @media print {
    @page {
      size: A4;
      margin: 14mm 12mm;
    }
    html, body {
      background: #ffffff !important;
    }
    .no-print { display: none !important; }
    .print-root {
      background: #ffffff !important;
      min-height: 0 !important;
    }
    .print-sheet {
      box-shadow: none !important;
      padding: 0 !important;
    }
    .solution-space { height: 8em; }
    .print-scratch-img { max-height: none; }
    .quiz-print-raster {
      max-width: 200px;
      max-height: 200px;
    }
  }
`
