import { AwakeningMote } from './AwakeningMotes'
import type { PetId } from './growth'

export const themes = {
  baize: { name: '青玉云起', ink: '#2aab9e', light: '#dff8f1' },
  qinglong: { name: '竹风腾云', ink: '#2b9964', light: '#e6fae4' },
  xuanwu: { name: '碧海潮生', ink: '#318ccd', light: '#d4f1ff' },
  unicorn: { name: '虹桥星雨', ink: '#a578d8', light: '#f1e8ff' },
  suanni: { name: '焰火初升', ink: '#ed7445', light: '#ffecd7' },
  jiuweihu: { name: '月下花开', ink: '#db699b', light: '#ffe2ed' },
  pixiu: { name: '金星落宝', ink: '#e49a23', light: '#fff3ce' },
} as const

const glint = 'M0-13 Q1-2 10 0 Q1 2 0 13 Q-1 2-10 0 Q-1-2 0-13Z'
const sides = ['translate(0 0)', 'translate(640 0) scale(-1 1)']

export function AwakeningEmblem({ id }: { id: PetId }) {
  return <svg width="26" height="26" aria-hidden="true" viewBox="-18 -18 36 36">
    <AwakeningMote id={id} />
  </svg>
}

export function GuardianCrest() {
  return <svg className="awakening-guardian absolute inset-0 size-full" viewBox="0 0 640 360">
    {sides.map(side => <g key={side} transform={side}>
      <g className="awakening-wing" fill="#fff2bf" stroke="#cc8836" strokeWidth="2" strokeLinejoin="round">
        <path d="M108 246Q18 206 34 93Q59 153 102 178Q64 117 88 60Q97 132 129 161Q123 220 108 246Z" />
        <path d="M122 242Q53 247 33 192Q78 220 111 207L115 163Q155 191 122 242Z" fill="#ffdb77" />
        <path d="M112 181L133 213L112 251L92 213Z" fill="#fff6cf" />
        <path d="M112 197L123 213L112 231L101 213Z" fill="#42bdad" />
      </g>
    </g>)}
    <g transform="translate(320 331)" fill="#f9cf62" stroke="#b27928" strokeWidth="1.6">
      <path d="M-144 0Q-56-5-26 0Q-56 5-144 0M144 0Q56-5 26 0Q56 5 144 0" />
      <path d={glint} transform="scale(1.5)" />
    </g>
  </svg>
}
