import { calculationGrid } from '../../../../../utils/g3/lesson2-grid'

export default function CalculationGrid({ split = false }: { split?: boolean }) {
  const { viewBox, paths } = calculationGrid(4, 2, 3, split)

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={viewBox}
      width={320}
      role="img"
      aria-label="四行方格，每行有左右两组，每组三个方格"
      className="mx-auto max-w-full"
    >
      {paths.map(({ d, fill, stroke, dash }) => (
        <path key={d} d={d} fill={fill} stroke={stroke} strokeDasharray={dash} />
      ))}
    </svg>
  )
}
