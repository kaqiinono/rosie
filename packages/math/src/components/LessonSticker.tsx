import type { ReactElement } from 'react'
import type { CourseCardData } from '@rosie/core'
import { lessonIdFromHref } from '@rosie/math-kit/utils/lesson-grade'

const ink = '#47375C'
const coral = '#FF8582'
const gold = '#FFCF52'
const mint = '#6DE0B6'
const sky = '#80CEFF'
const lilac = '#C3A5FF'
const cream = '#FFF9E8'

function Cube({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0 10 5V17L0 22-10 17V5Z" fill={color} />
      <path d="M-10 5 0 10 10 5M0 10V22" />
    </g>
  )
}

const gradeTwo = {
  '2-1': (
    <g transform="rotate(-6 24 24)">
      <rect x="4" y="6" width="40" height="36" rx="6" fill={coral} />
      <rect x="9" y="10" width="30" height="28" rx="3" fill={cream} />
      <path d="M9 15H39M9 24H39M9 33H39" />
      <g strokeWidth="2">
        <rect x="12" y="11" width="7" height="8" rx="3" fill={gold} />
        <rect x="19" y="11" width="7" height="8" rx="3" fill={gold} />
        <rect x="23" y="20" width="7" height="8" rx="3" fill={mint} />
        <rect x="30" y="20" width="7" height="8" rx="3" fill={mint} />
        <rect x="12" y="29" width="7" height="8" rx="3" fill={sky} />
      </g>
    </g>
  ),
  '2-2': (
    <>
      <rect x="5" y="7" width="31" height="36" rx="5" fill={cream} />
      <path d="M5 17V12Q5 7 10 7H31Q36 7 36 12V17Z" fill={sky} />
      <path d="M13 4V10M21 4V10M29 4V10M12 24H24M12 31H19" />
      <g transform="rotate(26 34 28)">
        <path d="M29 15H39V37L34 44 29 37Z" fill={gold} />
        <rect x="29" y="10" width="10" height="8" rx="3" fill={coral} />
        <path d="M29 36H39L34 44Z" fill={cream} />
      </g>
    </>
  ),
  '2-3': (
    <>
      <path d="M11 21Q4 16 3 25Q3 36 11 36T19 25Q18 16 11 21Z" fill={coral} />
      <path d="M11 20Q10 11 18 11Q19 18 11 20Z" fill={mint} />
      <path d="M23 22H29M23 29H29" strokeWidth="3.5" />
      <circle cx="38" cy="16" r="7" fill={gold} />
      <circle cx="38" cy="34" r="7" fill={gold} />
    </>
  ),
  '2-4': (
    <>
      <rect x="5" y="31" width="10" height="12" rx="3" fill={sky} />
      <rect x="19" y="22" width="10" height="21" rx="3" fill={mint} />
      <rect x="33" y="13" width="10" height="30" rx="3" fill={coral} />
      <path d="M4 19 22 7 19 4 31 4 28 16 25 12 8 25Z" fill={gold} />
    </>
  ),
  '2-5': (
    <>
      <circle cx="12" cy="12" r="9" fill={coral} />
      <path d="M35 3 45 20H25ZM13 26 23 43H3Z" fill={gold} />
      <rect x="26" y="26" width="19" height="19" rx="6" fill={sky} />
      <path d="M32 33C32 28 40 29 39 33Q39 35 36 36V37M36 41H36.1" />
    </>
  ),
  '2-6': (
    <>
      <g transform="rotate(-15 16 22)">
        <rect x="5" y="5" width="22" height="32" rx="5" fill={lilac} />
        <path d="M10 16 15 13V28M11 28H18" strokeWidth="3.5" />
      </g>
      <g transform="rotate(10 31 27)">
        <rect x="20" y="11" width="22" height="32" rx="5" fill={gold} />
        <path d="M26 23C26 16 37 17 36 24Q36 27 26 34H36" strokeWidth="3.5" />
      </g>
    </>
  ),
  '2-7': (
    <g transform="rotate(6 24 24)">
      <path d="M11 21V16A13 13 0 0 1 37 16V21H30V16A6 6 0 0 0 18 16V21Z" fill={sky} />
      <rect x="5" y="18" width="38" height="26" rx="7" fill={gold} />
      <circle cx="24" cy="31" r="9" fill={cream} />
      <path d="M24 31 28 27" strokeWidth="3.5" />
      <path d="M10 31H11M37 31H38" />
    </g>
  ),
  '2-9': (
    <>
      <path d="M8 8 21 21M8 21 21 8M23 32H40" strokeWidth="11" />
      <path d="M8 8 21 21M8 21 21 8" stroke={coral} strokeWidth="5.5" />
      <path d="M23 32H40" stroke={mint} strokeWidth="5.5" />
      <circle cx="31.5" cy="21" r="3.5" fill={mint} />
      <circle cx="31.5" cy="42.5" r="3.5" fill={mint} />
      <path d="M38 3 40 8 45 10 40 12 38 17 36 12 31 10 36 8Z" fill={gold} />
      <path d="M10 31 12 35 16 37 12 39 10 43 8 39 4 37 8 35Z" fill={lilac} />
    </>
  ),
  '2-10': (
    <>
      <path d="M24 19C14 1 28-4 31 16H34C38-4 50 1 41 20C51 37 40 42 31 42S12 34 24 19Z" fill={cream} />
      <path d="M25 9 27 15M40 9 38 15" stroke={coral} />
      <path d="M29 26V28M40 26V28M33 31 35 33 37 31" />
      <path d="M10 23C1 14 11 10 14 16C17 9 25 14 19 23Z" fill={coral} />
      <circle cx="15" cy="32" r="12" fill={gold} />
      <path d="M9 30V32M21 30V32" />
      <path d="M11 36 15 33 19 36 15 39Z" fill={coral} strokeWidth="2" />
    </>
  ),
  '2-11': (
    <>
      <path d="M4 19 17 6 30 19V41H4Z" fill={sky} />
      <path d="M4 19H30L4 41M4 19 30 41" />
      <g transform="rotate(23 35 27)">
        <rect x="32" y="14" width="6" height="31" rx="3" fill={gold} />
        <ellipse cx="35" cy="13" rx="5" ry="7" fill={coral} />
      </g>
    </>
  ),
  '2-12': (
    <>
      <path d="M21 40 23 10H25L27 40Z" fill={gold} />
      <path d="M13 44Q13 37 24 37T35 44Z" fill={lilac} />
      <path d="M7 11H41M3 26 11 11 19 26M29 26 37 11 45 26" />
      <path d="M3 26H19A8 8 0 0 1 3 26Z" fill={coral} />
      <path d="M29 26H45A8 8 0 0 1 29 26Z" fill={sky} />
      <circle cx="24" cy="10" r="5.5" fill={gold} />
    </>
  ),
  '2-13': (
    <>
      <path d="M20 28H28L30 43H18Z" fill={gold} />
      <path d="M12 15C13-1 35-1 36 15C51 20 44 39 30 34Q24 39 18 34C4 39-3 20 12 15Z" fill={mint} />
      <path d="M16 21V23M32 21V23M21 26Q24 30 27 26" />
      <circle cx="27" cy="12" r="4" fill={coral} strokeWidth="2" />
      <path d="M9 43H39" />
    </>
  ),
  '2-14': (
    <>
      <g fill={coral}>
        <circle cx="13" cy="12" r="6" />
        <circle cx="9" cy="23" r="6" />
        <circle cx="19" cy="23" r="6" />
      </g>
      <g fill={mint}>
        <circle cx="30" cy="23" r="6" />
        <circle cx="39" cy="23" r="6" />
      </g>
      <path d="M3 26H23L20 41H6Z" fill={gold} />
      <path d="M25 26H45L42 41H28Z" fill={sky} />
    </>
  ),
  '2-15': (
    <>
      <Cube x={14} y={20} color={sky} />
      <Cube x={34} y={20} color={coral} />
      <Cube x={24} y={3} color={gold} />
    </>
  ),
  '2-16': (
    <g transform="rotate(-7 24 24)">
      <path d="M23 11H40Q44 11 44 15V33Q44 37 40 37H37A5 5 0 1 1 29 37H23Z" fill={mint} />
      <path d="M23 11V20A5 5 0 1 1 23 28V37H8Q4 37 4 33V15Q4 11 8 11H10A5 5 0 1 1 18 11Z" fill={gold} />
      <path d="M10 21C10 15 19 16 18 21Q18 24 10 30H18M33 21 39 27M33 27 39 21" />
    </g>
  ),
}

// 按完整讲次键配图，同一主题跨年级复用。
const stickers: Record<string, ReactElement> = {
  ...gradeTwo,
  '1-12': gradeTwo['2-1'],
  '1-13': gradeTwo['2-13'],
  '1-15': (
    <g transform="rotate(-8 24 24)">
      <circle cx="17" cy="16" r="13" fill={coral} />
      <circle cx="31" cy="32" r="13" fill={sky} />
      <path d="M10 16H24M17 9V23M24 32H38" strokeWidth="4" />
    </g>
  ),
  '1-18': gradeTwo['2-4'],
  '1-23': (
    <>
      <path d="M28 28 40 40" strokeWidth="11" />
      <path d="M28 28 40 40" stroke={coral} strokeWidth="5.5" />
      <circle cx="19" cy="19" r="16" fill={gold} />
      <circle cx="19" cy="19" r="11.5" fill={sky} />
      <path d="M15 16C15 10 24 10 23 16Q23 18 19 20V21M19 26H19.1" />
    </>
  ),
  '1-29': (
    <>
      <path d="M24 14V10Q24 5 29 5H34" />
      <path d="M15 12H33Q41 12 43 23L45 35Q45 45 36 40L30 33H18L12 40Q3 45 3 35L5 23Q7 12 15 12Z" fill={lilac} />
      <path d="M9 23H19M14 18V28" strokeWidth="4" />
      <circle cx="29" cy="25" r="4" fill={gold} />
      <circle cx="37" cy="20" r="4" fill={mint} />
    </>
  ),
  '1-30': (
    <>
      <path d="M8 9H4V39H8" />
      <rect x="12" y="4" width="11" height="10" rx="3" fill={coral} />
      <rect x="12" y="19" width="22" height="10" rx="3" fill={gold} />
      <rect x="12" y="34" width="33" height="10" rx="3" fill={mint} />
      <path d="M23 19V29M23 34V44M34 34V44" />
    </>
  ),
  '1-34': (
    <>
      <path d="M18 15 12 5Q15 2 20 5T29 5Q33 2 36 5L30 15Q42 25 42 35Q42 44 24 44T6 35Q6 25 18 15Z" fill={lilac} />
      <rect x="14" y="12" width="20" height="6" rx="3" fill={gold} />
      <path d="M19 27C19 20 30 20 29 27Q29 30 24 31V32M24 38H24.1" strokeWidth="3.5" />
    </>
  ),
  '1-35': gradeTwo['2-3'],
  '1-36': (
    <g transform="rotate(5 24 24)">
      <rect x="5" y="8" width="38" height="35" rx="6" fill={cream} />
      <path d="M5 18V14Q5 8 11 8H37Q43 8 43 14V18Z" fill={coral} />
      <path d="M15 4V12M33 4V12M18 24H30L22 37" strokeWidth="3.5" />
    </g>
  ),
  '1-37': gradeTwo['2-10'],
  '1-38': (
    <>
      <path d="M24 7 35 41 7 19H41L13 41Z" fill={gold} />
      <circle cx="24" cy="7" r="4" fill={coral} />
      <circle cx="7" cy="19" r="4" fill={mint} />
      <circle cx="41" cy="19" r="4" fill={sky} />
      <circle cx="13" cy="41" r="4" fill={lilac} />
      <circle cx="35" cy="41" r="4" fill={coral} />
    </>
  ),
  '1-39': gradeTwo['2-12'],
  '1-40': (
    <>
      <path d="M5 4 44 43H5ZM15 27V33H21Z" fill={mint} fillRule="evenodd" />
      <path d="M5 17H9M5 24H9M5 31H9M17 43V39M24 43V39M31 43V39" strokeWidth="2" />
      <path d="M24 5H42V23Z" fill={gold} />
    </>
  ),
  '1-41': (
    <g transform="rotate(9 24 24)">
      <circle cx="24" cy="9" r="5" fill={coral} />
      <circle cx="24" cy="37" r="7" fill={coral} />
      <path d="M10 24A14 14 0 0 1 38 24Q38 29 42 33Q45 37 39 37H9Q3 37 6 33Q10 29 10 24Z" fill={gold} />
      <path d="M9 13 5 10M39 13 43 10M6 20 3 19M42 20 45 19" />
    </g>
  ),
  '1-42': (
    <>
      <rect x="17" y="31" width="14" height="13" rx="5" fill={sky} />
      <path d="M17 35C17 30 10 29 10 21A14 14 0 0 1 38 21C38 29 31 30 31 35Z" fill={gold} />
      <path d="M18 19V21M30 19V21M21 25Q24 29 27 25M17 39H31" />
      <path d="M10 8 7 5M38 8 41 5M6 20H3M42 20H45" />
    </>
  ),
  '1-43': (
    <>
      <rect x="4" y="31" width="40" height="12" rx="3" fill={sky} />
      <rect x="17" y="19" width="27" height="12" rx="3" fill={mint} />
      <rect x="30" y="7" width="14" height="12" rx="3" fill={coral} />
      <path d="M17 31V43M30 19V43" />
      <circle cx="10" cy="24" r="4.5" fill={gold} />
    </>
  ),
  '1-44': (
    <>
      <path d="M24 6V13M36 16 41 11" strokeWidth="5" />
      <rect x="17" y="3" width="14" height="6" rx="2" fill={coral} />
      <circle cx="24" cy="28" r="17" fill={sky} />
      <circle cx="24" cy="28" r="12.5" fill={cream} />
      <path d="M24 28V16A12 12 0 0 1 36 28Z" fill={gold} />
      <path d="M24 28 17 33" strokeWidth="3.5" />
    </>
  ),
  '1-45': gradeTwo['2-11'],
  '1-46': (
    <>
      <path d="M11 39V44M37 39V44" strokeWidth="4" />
      <rect x="6" y="4" width="36" height="36" rx="5" fill={lilac} />
      <rect x="10" y="8" width="28" height="12" rx="3" fill={gold} />
      <path d="M10 24H38L44 30H4Z" fill={cream} />
      <rect x="4" y="30" width="40" height="12" rx="3" fill={mint} />
      <path d="M20 14H28M20 36H28" />
    </>
  ),
  '1-47': (
    <g transform="rotate(-5 24 24)">
      <rect x="5" y="5" width="38" height="38" rx="5" fill={cream} />
      <path d="M5 18V10Q5 5 10 5H18V18Z" fill={sky} />
      <path d="M18 18H30V30H18Z" fill={gold} />
      <path d="M30 30H43V38Q43 43 38 43H30Z" fill={coral} />
      <path d="M5 18H43M5 30H43M18 5V43M30 5V43" />
    </g>
  ),
}

export default function LessonSticker({ course, size = 40 }: { course: CourseCardData; size?: number }) {
  const id = lessonIdFromHref(course.href)
  const sticker = id && stickers[id]
  if (!sticker) return <span aria-hidden style={{ fontSize: size }}>{course.icon}</span>

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      stroke={ink}
      strokeWidth="2.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      {sticker}
    </svg>
  )
}
