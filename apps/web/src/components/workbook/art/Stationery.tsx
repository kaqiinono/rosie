import type { ReactNode } from 'react'

function Album({color,photo=false}:{color:string;photo?:boolean}) {
  return <g transform="rotate(-7 32 32)">
    <rect x="10" y="7" width="45" height="51" rx="6" fill="#ffefce"/>
    <rect x="10" y="5" width="45" height="48" rx="6" fill={color}/>
    <path d="M19 6v46M8 15h7M8 25h7M8 35h7M8 45h7"/>
    <rect x="25" y="16" width="24" height="21" rx="3" fill="#fff9e8"/>
    {photo?<><circle cx="32" cy="22" r="3" fill="#ffbd46" stroke="none"/>
      <path d="m26 33 6-5 4 3 6-7 6 8v4H26Z" fill="#58bc9e" strokeWidth="1.7"/></>:
      <path d="M30 23h14M30 30h9" strokeWidth="2.5"/>}
  </g>
}

export const stationery:Record<string,ReactNode>={
  '✏':<g transform="rotate(-46 32 32)">
    <path d="M2 32 17 23h36q6 0 6 6v6q0 6-6 6H17Z" fill="#ffdcab"/>
    <path d="M17 23h30v18H17l3-6-3-3 3-4Z" fill="#ffbf34"/>
    <path d="M20 35h26v5H18Z" fill="#f48a31" stroke="none"/>
    <path d="M20 28h24M20 35h24" stroke="#aa5829" strokeWidth="1.6"/>
    <path d="M2 32 9 28v8Z" fill="#463c51"/>
    <path d="M49 23h5q6 0 6 6v6q0 6-6 6h-5Z" fill="#ff8282"/>
    <rect x="43" y="22" width="8" height="20" rx="2" fill="#8fdbd2"/>
    <path d="M47 26v11" stroke="#4d8c91" strokeWidth="1.6"/>
  </g>,
  '🖊':<g transform="rotate(40 32 32)">
    <rect x="25" y="8" width="14" height="37" rx="3" fill="#72c7ec"/>
    <path d="M29 8V4h6v4M25 32h14v14l-7 13-7-13Z" fill="#518add"/>
    <path d="M25 44h14l-7 15Z" fill="#f1ede3"/>
    <path d="M31 54h2M39 12h6v15" strokeWidth="3"/>
  </g>,
  '🖌':<g transform="rotate(38 32 32)">
    <path d="M28 37V10q4-12 8 0v27" fill="#d68c42"/>
    <path d="M27 34q-6 7-2 16 2 5-1 10 24-6 13-26Z" fill="#ffe4bb"/>
    <path d="M24 44q7 3 15-1 2 12-15 17c4-7-1-10 0-16Z" fill="#4b4652"/>
    <rect x="25" y="27" width="14" height="10" rx="2" fill="#f5b438"/>
  </g>,
  '📏':<g transform="rotate(-34 32 32)">
    <rect x="2" y="21" width="60" height="22" rx="4" fill="#ffd056"/>
    <path d="M8 22v10m6-10v5m6-5v10m6-10v5m6-5v10m6-10v5m6-5v10m6-10v5m6-5v10" strokeWidth="2"/>
    <circle cx="10" cy="37" r="2.2" fill="#fff8df" strokeWidth="1.5"/>
  </g>,
  '📒':<Album color="#ffca4d"/>,
  '画册':<Album color="#ff9280" photo/>,
  '相册':<Album color="#92b3ff" photo/>,
  '📚':<g>
    {['#83cbb4','#ffbf52','#f28b86'].map((c,i)=><g key={c} transform={`translate(${i===1?11:6} ${43-i*16})`}>
      <rect width="46" height="14" rx="4" fill={c}/>
      <path d="M45 3H14q-4 4 0 8h31Z" fill="#fff8de" strokeWidth="1.5"/>
      <path d="M6 4v6"/>
    </g>)}
  </g>,
  '墨条':<g transform="rotate(22 32 32)">
    <rect x="19" y="6" width="26" height="52" rx="4" fill="#464256"/>
    <path d="M25 12h14v40H25Z" stroke="#edb954" strokeWidth="1.7"/>
    <path d="m32 20 4 8-4 8-4-8Z" fill="#ffc356" stroke="none"/>
  </g>,
  '宣纸':<g>
    <path d="m7 21 37-11 12 39-37 11Z" fill="#f6ce92"/>
    <path d="m13 8 41 4-5 43-41-4Z" fill="#fff6df"/>
    <path d="m16 18 30 3m-31 6 30 3m-31 6 30 3" stroke="#d3a669"/>
    <path d="m41 45 4 .5-.4 4-4-.4Z" stroke="#e75b48" fill="#e75b48"/>
  </g>,
  '砚台':<g>
    <rect x="5" y="16" width="54" height="36" rx="12" fill="#434051"/>
    <rect x="5" y="11" width="54" height="35" rx="12" fill="#787487"/>
    <ellipse cx="32" cy="28" rx="20" ry="11" fill="#312f3d"/>
    <path d="M20 30c3 3 8 4 13 4" stroke="#747182"/>
  </g>,
  '笔袋':<g transform="rotate(-8 32 32)">
    <rect x="5" y="15" width="54" height="35" rx="9" fill="#70cbbb"/>
    <path d="M6 25h52M48 25v9"/>
    <rect x="45" y="31" width="6" height="7" rx="2" fill="#ffd463"/>
    <path d="M16 37q1-8 7-3 6-5 7 3l-7 7Z" fill="#ff8676"/>
  </g>,
  '书签':<g transform="rotate(12 32 32)">
    <path d="M18 11h28v47L32 47 18 58Z" fill="#ff846d"/>
    <path d="M26 30h12M32 21V6" strokeWidth="3"/>
    <circle cx="32" cy="19" r="4" fill="#ffda6e"/>
  </g>,
  '剪刀':<g>
    <path d="m17 6 18 24-5 6C23 27 13 17 17 6Z" fill="#b2d6f0"/>
    <path d="M47 6 18 46l8 3c6-12 25-32 21-43Z" fill="#d1e2ef"/>
    <path d="m33 32 10 14" strokeWidth="5"/>
    <circle cx="32" cy="32" r="3" fill="#ffd583"/>
    {[19,45].map(x=><g key={x}><circle cx={x} cy="47" r="11" fill="#fc8975"/>
      <circle cx={x} cy="47" r="5" fill="#fff9e8"/></g>)}
  </g>,
  '贴纸':<g>
    <circle cx="32" cy="32" r="25" fill="#fff"/>
    <path d="m32 12 6 13 14 2-11 10 2 14-11-7-12 7 3-14-11-10 14-2Z" fill="#ffcc58"/>
    <path d="M28 30v2m8-2v2m-7 5q3 3 6 0"/>
  </g>,
}
