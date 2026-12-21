import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RichText } from '@rosie/ui/RichText'
import ProblemSolutionView from '@rosie/ui/ProblemSolutionView'

describe('shared rich text rendering', () => {
  it('preserves math markup and drops controls, inline styles and embedded images', () => {
    const { container } = render(
      <RichText format="problem" html={'<strong style="display:none">面积</strong> 3<sup>2</sup><input><img src="/other">'}/>
    )
    expect(container.querySelector('strong')).toHaveTextContent('面积')
    expect(container.querySelector('sup')).toHaveTextContent('2')
    expect(container.querySelector('input, img, [style]')).toBeNull()
  })

  it('keeps note formatting and only images belonging to the selected project bucket', () => {
    const { container } = render(
      <RichText format="note" imageBucket="math" html={`
        <p><mark data-color="#fef08a">重点</mark></p>
        <img src="/api/project-media/math/notes/example.png" data-img-width-pct="60">
        <img src="/api/project-media/other/notes/example.png">
        <img src="/api/project-media/math/unrelated/example.png">
      `} />
    )
    expect(container.querySelector('mark')?.style.backgroundColor).toBeTruthy()
    expect(container.querySelectorAll('img')).toHaveLength(1)
    expect(container.querySelector('img')).toHaveClass('rich-img-pct-60')
  })

  it('keeps plain analysis literal and sanitizes formatted lesson steps', () => {
    const analysis = ['<strong>46</strong><input>']
    const { container, rerender } = render(<ProblemSolutionView analysis={analysis} />)
    expect(container.querySelector('li')).toHaveTextContent(analysis[0])
    rerender(<ProblemSolutionView analysis={analysis} formattedAnalysis />)
    expect(container.querySelector('li strong')).toHaveTextContent('46')
    expect(container.querySelector('input')).toBeNull()
  })
})
