import type { WorksheetFigure as Figure } from '@rosie/math-content/utils/g2/worksheets/model'

export default function WorksheetFigure({ figure }: { figure: Figure }) {
  if (figure.kind === 'text') return <pre className="my-3 max-w-full overflow-x-auto whitespace-pre font-mono text-base leading-relaxed print:overflow-visible">{figure.lines.join('\n')}</pre>
  if (figure.kind === 'images') return <div className="my-3 flex flex-wrap gap-2">
    {figure.images.map((img, i) =>
      // eslint-disable-next-line @next/next/no-img-element -- Preserve the exact figure bytes frozen with the paper.
      <img key={i} src={img.src} alt={img.alt} className="max-h-72 max-w-full object-contain" />)}
  </div>
  return <svg viewBox={figure.viewBox} role="img" aria-label="题图" className="my-3 h-auto max-h-64 w-full max-w-md">
    {figure.paths.map((p, i) => <path key={i} d={p.d} fill={p.fill ?? 'none'} stroke={p.stroke ?? 'currentColor'} strokeWidth="1.5" strokeDasharray={p.dash} />)}
    {figure.labels?.map((l, i) => <text key={i} x={l.x} y={l.y} fontSize="11" textAnchor="middle" fill="currentColor">{l.text}</text>)}
  </svg>
}
