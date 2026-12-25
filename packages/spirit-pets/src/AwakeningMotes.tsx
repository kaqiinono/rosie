import type { PetId } from './growth'

// Centered on the particle origin. The scene controls depth, rotation and travel.
const motes = {
  baize: <>
    <path fill="#a9efdf" stroke="#268c87" d="M-15 8Q-10 8-11 2C-12-4-7-6-4-5C0-14 11-10 10-3C17-2 16 8 9 8Z" />
    <path fill="#51c6bb" d="M-12 7Q-9 6-9 2C-2 8 9 1 14 1Q15 7 8 7Z" />
    <path fill="none" stroke="#fffbe8" strokeWidth="2.4" d="M-7 3H1C10 3 8-8 2-6Q-3-4 1-1" />
  </>,
  qinglong: <>
    <path fill="#b6e875" stroke="#327956" d="M-14 11C-8-10 2-5 14-12C10-2 9 9-14 11Z" />
    <path fill="#49ae78" d="M-12 10Q3 6 12-9Q8 7-12 10Z" />
    <path stroke="#f8ffcd" fill="none" d="M-10 8Q1 3 7-4" />
  </>,
  xuanwu: <>
    <path fill="#88ddff" stroke="#3575b6" d="M0-15C-3-10-11-3-11 3A11 11 0 0 0 11 3C11-3 3-10 0-15Z" />
    <path fill="#469fe3" d="M-8 8Q6 12 7-4C16 8 0 20-8 8Z" />
    <path stroke="#f4ffff" strokeWidth="3" fill="none" d="M-7 3Q-7 0-4-4" />
  </>,
  unicorn: <>
    <path fill="#ffbfde" stroke="#a166bf" d="M0-15 5-5 15-3 8 4 9 14 0 9-9 14-8 4-15-3-5-5Z" />
    <path fill="#bda1ff" d="M0 0 13-2 7 4 8 12 0 8Z" />
    <path fill="#80dcf2" d="M0 0V8L-8 12-7 4Z" />
    <path fill="#fff2ac" d="M0-10 3-3 9-2 4 2 5 8 0 5-5 8-4 2-9-2-3-3Z" />
  </>,
  suanni: <>
    <path fill="#ff8350" stroke="#c55337" d="M-3-15Q7-10 6 0Q9-2 9-6C17 8 6 14 0 14S-15 8-9-4Q-8 0-6 0Q-1-6-3-15Z" />
    <path fill="#ffcf56" d="M1-6C2 1 7 1 6 7C5 16-9 14-6 5Q-1 2 1-6Z" />
    <path fill="#fff5c9" d="M0 3Q7 12 0 12Q-5 11 0 3Z" />
  </>,
  jiuweihu: <>
    <path fill="#ffcbdb" stroke="#d86a8c" d="M-10-2C-11-11-4-18 1-9C11-19 18 3-3 14Q-10 8-10-2Z" />
    <path fill="#f28caf" d="M-3 13C-6 4 7 6 10-4Q11 5-3 13Z" />
    <path fill="none" stroke="#fff6ef" strokeWidth="2.3" d="M-6-5Q-8 0-4 6" />
  </>,
  pixiu: <>
    <path fill="#ffce4f" stroke="#ba7626" d="M-15-3-8-11H8L15-3 0 14Z" />
    <path fill="#f69d2f" d="M-13-3H13L0 12Z" />
    <path fill="#fff3a6" d="M-13-3-8-10-5-3 0-10 5-3 8-10 13-3Z" />
    <path fill="#ffdf69" d="M-5-3H5L0 12Z" />
  </>,
}

export function AwakeningMote({ id }: { id: PetId }) {
  return <g stroke="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{motes[id]}</g>
}
