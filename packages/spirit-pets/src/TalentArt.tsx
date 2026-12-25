import type { PetId } from './growth'
import './talent.css'

const fleck = 'M0 -6 Q1 -1 5 0 Q1 1 0 6 Q-1 1 -5 0 Q-1 -1 0 -6Z'
const petal = 'M0 5 C-9 -1 -4 -9 0 -5 C5 -10 8 0 0 5Z'
const orbit = [0, 60, 120, 180, 240, 300]

function Motif({ id }: { id: PetId }) {
  switch (id) {
    case 'unicorn':
      return <>
        {['#ec6597','#f3a943','#43b59e','#9779e8'].map((color,i) =>
          <path key={color} className="cast-line" stroke={color} strokeWidth="3" fill="none"
            pathLength="1" d={`M8 ${50+i*3} Q50 ${-31+i*3} 92 ${50+i*3}`} />)}
        {[15,32,68,85].map((x,i) => <g key={x} transform={`translate(${x} 38)`}>
          <path fill="#ffb21e" className="cast-rain" style={{ animationDelay: 450+i*120+'ms' }} d={fleck} />
        </g>)}
      </>
    case 'qinglong':
      return <>
        <path className="cast-line" d="M13 73 C-6 43 55 1 82 20 S36 83 21 63 S51 23 89 51"
          pathLength="1" stroke="#137865" strokeWidth="5" strokeLinecap="round" fill="none" />
        {[[20,60],[76,17],[84,61]].map(([x,y],i) =>
          <g key={x} transform={`translate(${x} ${y})`}>
            <g className="cast-flower" style={{ animationDelay: 250+i*250+'ms' }}>
              {orbit.map(angle => <ellipse key={angle} transform={`rotate(${angle})`} cy="-5" ry="5" rx="3" fill="#ff8595" />)}
              <circle r="3" fill="#ffcf49" />
            </g>
          </g>)}
      </>
    case 'xuanwu':
      return <>
        {[0,1,2].map(i => <path key={i} d="M50 8 L86 22 Q91 69 50 92 Q9 69 14 22Z"
          className="cast-shield" stroke={i === 1 ? '#e6ae40' : '#249bda'} strokeWidth="3"
          fill="none" style={{ animationDelay: i*200+'ms' }} />)}
      </>
    case 'suanni':
      return <>
        {orbit.flatMap(angle => [angle,angle+30]).map(angle =>
          <g key={angle} transform={`rotate(${angle} 50 50)`}>
            <path d="M45 21 Q51 14 49 4 Q59 13 54 21Z" fill={angle%60 ? '#ffbf29' : '#ef5926'}
              className="cast-fire" style={{ animationDelay: angle%60 ? '250ms' : '100ms' }} />
          </g>)}
      </>
    case 'jiuweihu':
      return <>
        {[11,26,39,65,80,90].map((x,i) => <g key={x} transform={`translate(${x} ${8+i%3*9})`}>
          <path d={petal} fill={i%2 ? '#f772a0' : '#ffb3cd'} className="cast-freeze"
            style={{ animationDelay: i*45+'ms' }} />
        </g>)}
      </>
    case 'baize':
      return <>
        {['#e9a021','#ec6186','#428cda','#22ac88'].map((color,i) =>
          <g key={color} transform={`rotate(${45+i*90} 50 50)`}>
            <g className="cast-gather">
              <path d="M50 2V19" stroke={color} strokeWidth="4" strokeLinecap="round" />
              <circle cx="50" cy="19" r="6" fill={color} />
            </g>
          </g>)}
      </>
    case 'pixiu':
      return <>
        {orbit.map(angle => <g key={angle} transform={`rotate(${angle} 50 50)`}>
          <path className="cast-gem" fill="#f9a20c" d="M50 3L56 11L50 19L44 11Z" />
        </g>)}
      </>
  }
}

export function TalentArt({ id }: { id: PetId }) {
  return <svg width="100" height="100" viewBox="0 0 100 100" aria-hidden className="spirit-cast-art">
    <Motif id={id} />
  </svg>
}
