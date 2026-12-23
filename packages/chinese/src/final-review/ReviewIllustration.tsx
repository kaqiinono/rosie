import Image from 'next/image'
import { sectionIllustrations, type SectionKey } from './sections'

function PicturePencil() {
  return <>
    <g transform="rotate(-5 27 33)">
      <rect x="5" y="12" width="44" height="42" rx="6" fill="#fff2d7" />
      <rect x="10" y="17" width="34" height="28" rx="3" fill="#a3deff" stroke="none" />
      <circle cx="19" cy="25" r="4.8" fill="#ffbc16" stroke="none" />
      <path d="M10 37 17 31Q20 29 23 32L26 35 33 27Q36 24 39 27L44 32V42Q44 45 41 45H13Q10 45 10 42Z"
        fill="#79c860" stroke="none" />
      <path d="M10 41Q21 34 32 38L44 42Q44 45 41 45H13Q10 45 10 42Z" fill="#35bc9b" stroke="none" />
    </g>
    <g transform="rotate(32 44 33)">
      <path d="M37.5 47V12Q37.5 6 44 6T50.5 12V47L44 61Z" fill="#ff889b" />
      <path d="M37.5 15H50.5V22H37.5Z" fill="#ffce28" />
      <path d="M37.5 22H50.5V47H37.5Z" fill="#c8a0f4" />
      <path d="M37.5 47Q44 44 50.5 47L44 61Z" fill="#ffefd5" />
      <path d="M42 56H46L44 60Z" fill="#501433" strokeWidth="2" />
    </g>
    <path d="m13 6 2 2m9-5-1 4" stroke="#ffb30c" strokeWidth="3.5" />
  </>
}

function Conversation() {
  return <>
    <path d="M14 7H35Q45 7 45 17V27Q45 37 35 37H22L11 45V36Q4 34 4 27V17Q4 7 14 7Z" fill="#d7aff9" />
    <path d="M14 17H34M14 25H23" fill="none" />
    <path d="M31 27H51Q60 27 60 36V45Q60 52 53 54V61L43 54H31Q22 54 22 45V36Q22 27 31 27Z" fill="#79dedd" />
    <g fill="#501433" stroke="none">
      <circle cx="32" cy="40.5" r="2.6" />
      <circle cx="41" cy="40.5" r="2.6" />
      <circle cx="50" cy="40.5" r="2.6" />
    </g>
    <path d="m51 12 3-6m0 12 6-2" stroke="#ffb30c" strokeWidth="4" />
  </>
}

export function ReviewIllustration({ name, className }: { name: SectionKey | 'picture'; className: string }) {
  if (name !== 'picture' && name !== 'expression') {
    return <Image src={sectionIllustrations[name]} alt="" width={48} height={48} unoptimized className={className} />
  }
  return <svg aria-hidden="true" viewBox="0 0 64 64" width={48} height={48} className={className}
    stroke="#501433" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
    {name === 'picture' ? <PicturePencil /> : <Conversation />}
  </svg>
}
