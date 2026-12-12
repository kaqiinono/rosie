import type { ReactNode } from 'react'

// Wide, decorative landscapes shared by the catalogue and the recitation sheet.
const skies = {
  spring: ['#c9ede6', '#96d4c0', '#54ae97', '#95d9cc'],
  peach: ['#ffe6cf', '#e7bbc0', '#918cab', '#a5caca'],
  snow: ['#e1f0f3', '#b7d4df', '#719bae', '#bcdde3'],
  dusk: ['#ffcd92', '#f4a070', '#b76960', '#ffce7e'],
  night: ['#393864', '#52558c', '#292f59', '#626fac'],
  mist: ['#eee4fc', '#c4b3df', '#827cb4', '#b3c5e5'],
  breeze: ['#c2e6fc', '#90cace', '#549d9f', '#81ceda'],
}

function Cloud({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return <path transform={`translate(${x} ${y}) scale(${s})`} fill="#fffdf2"
    d="M0 0a4 4 0 0 1 4-4h8a7 7 0 0 1 9-5 11 11 0 0 1 21 3q11-4 12 3h12a3 3 0 0 1 3 3ZM13 4h24q3 0 3 2H10q0-2 3-2Z" />
}

function Birds({ x, y, light = false }: { x: number; y: number; light?: boolean }) {
  return <g transform={`translate(${x} ${y})`} stroke={light ? '#fffef5' : '#524354'} strokeWidth="1.7" fill="none">
    <path d="M0 4q5-1 8 3 1-6 7-7m7-6q4-1 6 2 2-4 5-4M18 12q4-1 6 2 1-4 5-5" />
  </g>
}

function Lake({ sky, sun = 245, children }: {
  sky: keyof typeof skies
  sun?: number
  children?: ReactNode
}) {
  const [air, far, near, water] = skies[sky]
  const night = sky === 'night'
  return <>
    <rect width="360" height="108" fill={air} />
    {sun > 0 && <circle cx={sun} cy={night ? 33 : 40} r={night ? 22 : 24}
      fill={night ? '#fff3c6' : sky === 'dusk' ? '#fff1a8' : '#ff9273'} />}
    {night ? (
      <g fill="#fff4b7">
        <path d="M124 7l2 6 6 2-6 1-2 7-2-7-6-1 6-2Zm180 18 1 4 5 1-5 1-1 5-1-5-4-1 4-1Z" />
        {[12, 48, 66, 90, 134, 165, 180, 207, 252, 299, 343].map(x =>
          <circle key={x} cx={x} cy={x * 17 % 32 + 4} r="1.1" />)}
      </g>
    ) : <><Cloud x={25} y={26} s={0.84} /><Cloud x={270} y={21} s={0.7} /></>}
    <path fill={far} d="M0 54 24 38l17 8 23-18q6-5 15 4l17 16 9-6 21 11 36-25q6-5 11 1l20 15 7-2 31 15 24-9 15 4 24-18q6-5 10 0l11 9 23-13 22 11v53H0Z" />
    <path fill={near} d="M0 43q24 3 50 19l30-7 25 11 43-12q9-3 21 2l37 13 32-8 14 4 40-14 16 4 52-23v61H0Z" />
    <path fill={water} d="M0 72q93-1 129 1t88-1 143-1v37H0Z" />
    <g fill="none" stroke={night ? '#b8c8ef' : '#fff9e8'} strokeWidth="1.6">
      <path d="M0 74h96m9 0h26m57 3h42m33-2h54m20 0h23M65 86h28m8 0h6m24 16h24m35-15h38m8 0h12m62 10h25M21 97h21" />
      {sun > 0 && <path transform={`translate(${sun} 0)`} d="M-21 73h42m-35 5h24m-14 4h20m-30 8h22m-15 7H7m-10 6h4" />}
    </g>
    {children}
  </>
}

function Blossom({ x, y, size = 1, pale = false }: { x: number; y: number; size?: number; pale?: boolean }) {
  return <g transform={`translate(${x} ${y}) scale(${size}) rotate(${x % 70})`}>
    {[0, 72, 144, 216, 288].map(angle =>
      <circle key={angle} transform={`rotate(${angle})`} cy="-5.6" r="5.1" fill={pale ? '#ff9eaa' : '#eb4854'} />)}
    <path fill="#b93251" d="M0-6 2-2 6-1 3 2 4 6 0 4-4 6-3 2-6-1-2-2Z" />
    <circle r="2.7" fill="#ffdc71" />
  </g>
}

function FlowerBranch({ pink = false }: { pink?: boolean }) {
  return <g>
    <g fill="none" stroke="#593846">
      <path strokeWidth="9" d="M-5 95 22 70 48 63 68 40 96 36" />
      <path strokeWidth="4.5" d="M14 78 24 44 44 17m19 29 10-29 12-7M82 38l30-7 29-20m-94 51 29 2 17-8 22 4 23-11 24 2" />
      <path strokeWidth="2.7" d="M25 47 15 24m95 7 5-17m6 13 26 2 16-11M96 57l8-13m16 13 16 12 17-1M49 62l-1 17 14 9" />
    </g>
    {[[14, 31, .74], [32, 34, 1.05], [44, 17, .54], [44, 62, 1.25], [55, 73, .72],
      [71, 33, .95], [81, 15, .68], [94, 38, .75], [109, 23, 1.1], [136, 15, .58],
      [149, 27, .76], [91, 58, .62], [116, 56, .94], [138, 67, .55], [153, 51, .68]].map(([x, y, size], i) =>
        <Blossom key={i} x={x} y={y} size={size} pale={pink || i % 3 === 0} />)}
    <path fill="#f87182" d="M172 48q8-3 9 5-7 1-9-5m12 25q1-6 8-5-2 7-8 5M75 81q7-2 9 4-7 2-9-4m75 14q5-7 10-3-5 5-10 3" />
  </g>
}

function Willow() {
  return <g>
    <path d="M-5 8Q37 24 72 10T145-2M16 10 65 5" fill="none" stroke="#386558" strokeWidth="6" />
    {[6, 23, 39, 55, 75, 91, 107, 122, 138].map((x, i) => (
      <g key={x} transform={`translate(${x} ${i < 4 ? 12 : 5}) scale(1 ${1.22 - i * .09})`}
        fill={i % 2 ? '#579c55' : '#398256'}>
        <path d="M0 0q-8 24 5 58" stroke="#52914f" strokeWidth="1.6" fill="none" />
        <path d="M-2 9q9 7 8 19-7-7-8-19m0 12q-9 8-8 19 8-6 8-19m2 10q10 8 10 20Q2 42 0 31m3 15q-7 11-3 22 6-12 3-22" />
      </g>
    ))}
  </g>
}

function Pine({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path d="M0 0q3-14-4-26l8-17m-6 26 14-10m-15 3-12-7" fill="none" stroke="#453c45" strokeWidth="4" />
    <path fill="#205952" d="M-28-29q3-10 12-8 6-7 15 6l-1 4h-25ZM0-20q4-12 13-11 6-6 16 7l-2 4Zm-11-19q3-10 9-9 8-9 14 0 8 1 9 8Z" />
    <path fill="#37816a" d="M-9-43q5-6 8-5 9-9 15 3Zm-17 11q7-9 14-4l6 3Zm35 5q7-9 16 2Z" />
  </g>
}

function Tower({ night = false }: { night?: boolean }) {
  return <g transform="translate(85 9)">
    <path fill={night ? '#201e43' : '#643749'} d="M-2 0h4v15h-4zM-23 67h46v21h-46z" />
    {[0, 1, 2].map(i => <g key={i} transform={`translate(0 ${i * 20 + 5}) scale(${.72 + i * .16} 1)`}>
      <path fill={night ? '#3b2854' : '#9b3e36'} d="M-24 12h48v19h-48z" />
      {[-16, -8, 0, 8, 16].map(x => <rect key={x} x={x - 2.3} y="17" width="4.6" height="8" rx="1" fill="#ffd179" />)}
      <path d="M-35 11Q-25 16-6 1H6Q22 15 35 11l-6 6h-58Z" fill={night ? '#1e193a' : '#493240'} />
      <path d="M-35 11Q-25 16-6 1H6Q22 15 35 11" stroke="#ffa562" strokeWidth="1.8" fill="none" />
    </g>)}
    <path d="M-91 64Q-46 70-26 77Q6 74 42 85L120 99H-91Z" fill={night ? '#211e3d' : '#69364a'} />
    <Pine x={-46} y={80} scale={.94} /><Pine x={42} y={88} scale={.58} />
  </g>
}

function Boat({ x = 200, fishing = false, child = false }: { x?: number; fishing?: boolean; child?: boolean }) {
  return <g transform={`translate(${x} 90)`}>
    <path d="M-34 5h57m-36 4h46" stroke="#fffcdf" strokeWidth="2" />
    <path d="M-40-10q20 6 42 3l37-4L24 0h-49Z" fill="#5c3841" />
    <path d="M-29-6q29 4 59-1" stroke="#dc8850" strokeWidth="2" fill="none" />
    <path d="M-6-8q0-18 10-16 8 1 9 16" fill={child ? '#f36a45' : '#344359'} />
    <circle cx="5" cy="-26" r="5" fill="#f5b681" />
    {child ? <path d="M-1-25q-3-12 10-7l2 5-8-1v5Z" fill="#432939" />
      : <path d="M-7-26 4-35l14 9Z" fill="#a87343" />}
    {fishing ? <path d="M8-16q27-19 53-10V1" stroke="#423545" strokeWidth="1.5" fill="none" />
      : <path d="M-31-35 19 7" stroke="#674232" strokeWidth="2.5" />}
  </g>
}

function Lotus({ x, y, white = false }: { x: number; y: number; white?: boolean }) {
  return <g transform={`translate(${x} ${y})`}>
    <path d="M-4 27Q3 14 0 0" stroke="#23755e" strokeWidth="3" fill="none" />
    <path d="M0 0q-12-10 0-29Q12-10 0 0" fill={white ? '#fff9dc' : '#ef658a'} />
    <path d="M0 0q-16 1-18-22 11 2 18 18 7-16 18-18Q16 1 0 0" fill={white ? '#fffef2' : '#ff9eb1'} />
    <path d="M0 0q-18 3-24-11Q-8-12 0 0q8-12 24-11Q18 3 0 0" fill={white ? '#ffeab8' : '#f97597'} />
  </g>
}

function Pond({ id }: { id: string }) {
  return <Lake sky="spring" sun={id === 'xiao-chi' ? 97 : 267}>
    <Willow />
    {id === 'chi-shang' ? <Boat x={156} child /> : <Birds x={168} y={21} />}
    <path fill="#4ba471" d="M-10 86Q29 72 74 86L49 89Q67 102-10 97ZM206 92q55-18 85-4l-23 4q-39 9-62 0ZM325 80q36-13 51 0v15Z" />
    <path fill="#237a62" d="M-8 109q13-18 54-8 20-14 67 1l-24 7Zm186 0q30-12 83-4 25-16 74-8 8-9 30-8v20Z" />
    <Lotus x={52} y={77} white={id === 'chi-shang'} />
    <Lotus x={303} y={78} white={id === 'chi-shang'} />
    {id === 'xiao-chi' && <g transform="translate(292 37) rotate(-18)">
      <path d="M0 0q-27-12-22-2 2 4 22 2-19 7-13 10 4 1 13-10Q17 9 21 4q3-5-21-4 11-11 6-11Z" fill="#fff6df" />
      <path d="M-3 3 7-4" stroke="#cb483b" strokeWidth="3" />
    </g>}
  </Lake>
}

function Waterfall() {
  return <Lake sky="mist" sun={96}>
    <path fill="#575487" d="M120 108 148 85l13-5 21-47 17-11 11 8 13-19 40 2 12 12 34-18 51 17v84Z" />
    <path fill="#363e70" d="M245 108 268 52l12-10 12-24 20 28 16-12 32 9v65Z" />
    <path fill="#a0ddeb" d="M210 25h43l-13 18-6 35 11 23-62 2q32-43 27-78Z" />
    <path fill="#fffef5" d="M210 25h11q-2 46-27 71l-14 2q34-50 30-73Zm23 0h7q-11 33-13 61l-9 6Z" />
    <Cloud x={142} y={101} s={1.84} /><Cloud x={247} y={96} s={.9} />
    <Cloud x={95} y={50} s={1.03} /><Cloud x={268} y={40} />
    <Birds x={35} y={48} /><Pine x={49} y={114} scale={1.35} /><Pine x={333} y={102} scale={1.5} />
  </Lake>
}

function Pasture({ id }: { id: string }) {
  const sheep = id === 'chi-le-ge'
  const harvest = id === 'min-nong' || id === 'hua-ji'
  return <Lake sky={harvest ? 'dusk' : 'breeze'} sun={sheep ? 0 : 257}>
    <Cloud x={130} y={24} s={1.4} />
    <path fill={harvest ? '#eab04e' : '#9ec865'} d="M0 62q52-18 157 4t203-11v53H0Z" />
    <path fill={harvest ? '#d98538' : '#549555'} d="M0 101Q85 83 168 90t192-14v32H0Z" />
    {sheep ? <>
      {[74, 113, 252].map((x, i) => <g key={x} transform={`translate(${x} ${i === 1 ? 87 : 75})`}>
        <path d="M-5 0v10M6 0v10" stroke="#433d45" strokeWidth="3" />
        <path d="M-10 0a6 6 0 0 1 5-9q3-6 10-2 10-1 8 9Q13 7 0 6q-10 1-10-6" fill="#fffcdf" />
        <ellipse cx="11" cy="2" rx="5" ry="6" fill="#56403e" />
      </g>)}
      <path d="M188 70q3-7 13-5l21 3 5-6 3 6 6-2-3 6-4 9h-6l-3-6-3 13h-4l-2-11h-13l-1 11h-4l-3-16-5 7Z" fill="#844537" />
    </> : <Birds x={193} y={39} />}
    {id === 'min-nong' && <>
      <path d="M30 105 109 76m-31 32 54-30m-12 32 32-31m77 0 77 31m-52-33 102 31"
        stroke="#f6bc52" strokeWidth="5" />
      <g transform="translate(183 78)">
        <path d="M-9-4-14 17M-8-2 5 18M13-4l14 25" stroke="#50303a" strokeWidth="4" />
        <path d="M-19-4q5-25 25-16L3-9l11 5-3 5L-2-6l-2 5Z" fill="#385569" />
        <circle cx="8" cy="-18" r="6" fill="#a04f34" />
        <path d="M-8-24 12-32 25-14Z" fill="#ffe492" />
      </g>
    </>}
    {id === 'fu-de-gu-yuan-cao' && (
      <path d="M18 72q126-16 184 0c60 13-103 10-37 36h-38c-45-26 100-28 69-33Q136 60 18 72Z" fill="#f4d687" />
    )}
    {id === 'cun-ju' && <>
      <Willow />
      <path d="M302 98Q244 60 237 23" stroke="#816655" strokeWidth="1.2" fill="none" />
      <path d="M221 23 234 9l15 6-9 23Z" fill="#ef6051" /><path d="M221 23 234 9l6 29Z" fill="#ffbb3b" />
      <path d="M240 38q-6 5 1 10t1 9" stroke="#ef6051" strokeWidth="2" fill="none" />
    </>}
    {id === 'hua-ji' && <g transform="translate(114 90)">
      <path d="M-3-9v13m14-14V4" stroke="#914032" strokeWidth="4" />
      <path d="M-15-20q-25-40-43-7 16-7 25 7-14-6-23 11 17-9 36 4Z" fill="#214350" />
      <path d="M-34-30q35 16 38-9 16-15 23 1l-1 17Q22 4-9-5Z" fill="#fff9ea" />
      <path d="M7-37q-5-16 5-11 6-12 10 2 11-2 5 10ZM23-31q12 11 0 13Z" fill="#d93c3b" />
      <circle cx="20" cy="-33" r="2" fill="#433341" /><path d="M26-34 36-30 26-28Z" fill="#df812b" />
    </g>}
    <g fill={harvest ? '#ffc555' : '#317858'}>
      {[0, 22, 45, 161, 306, 326, 348].map(x =>
        <path key={x} transform={`translate(${x} 109)`} d="M-9 0q0-13-10-25 13 5 16 17 0-18 7-27L3-8q6-11 13-12L8 0Z" />)}
    </g>
  </Lake>
}

function FishingBank() {
  return <Lake sky="spring" sun={266}>
    <Willow />
    <path fill="#2d8061" d="M0 65Q22 47 42 65q22-14 30 8l44 5 27 18H0Z" />
    <path fill="#6fa451" d="M0 79q68-17 115-3l22 9H0Z" />
    <g transform="translate(106 75)">
      <path d="M0-6h16l9 13" stroke="#343959" strokeWidth="8" fill="none" />
      <path d="M-9 0q-4-26 10-23l17 13-6 5-7-4 2 9Z" fill="#db5738" />
      <circle cy="-32" r="12" fill="#ffc697" />
      <path d="M-6-21q-14-10-4-20 12-10 23 4L3-35-2-27Z" fill="#3b3642" />
      <circle cx="6" cy="-32" r="1.4" fill="#3b3642" />
      <path d="M-18-34Q-4-61 18-41Z" fill="#f6b946" />
      <path d="M12-8q57-42 108-26" stroke="#734836" strokeWidth="2.7" fill="none" />
      <path d="M120-34V15" stroke="#455d59" strokeWidth="1.3" />
      <ellipse cx="120" cy="16" rx="13" ry="2.5" fill="none" stroke="#ffffef" />
    </g>
    <path d="M245 99q10-11 23-1l8-5v11l-8-4q-16 5-23-1" fill="#f4774b" />
    <Lotus x={335} y={88} />
  </Lake>
}

function Scene({ id }: { id: string }) {
  switch (id) {
    case 'mei-hua':
      return <Lake sky="snow" sun={261}>
        <path fill="#fffdf4" d="M0 83q28-13 110 9l38 16H0Zm360 1q-50-2-108 24h108Z" />
        <Pine x={336} y={92} scale={.76} /><Birds x={199} y={32} /><FlowerBranch />
      </Lake>
    case 'xiao-er-chui-diao':
      return <FishingBank />
    case 'deng-guan-que-lou':
      return <Lake sky="dusk"><Tower /><Birds x={171} y={31} /></Lake>
    case 'wang-lu-shan-pu-bu':
      return <Waterfall />
    case 'jiang-xue':
      return <Lake sky="snow" sun={0}>
        <path fill="#fff" d="M44 39 63 27q8-4 16 6l5 5-14-4-6 4-4-3Zm101 0 17-13q6-5 14 3l9 10-16-6-7 5-5-3ZM0 75q42-6 96 33H0Zm360 6-83 27h83Z" />
        <Boat x={154} fishing />
        {Array.from({ length: 42 }, (_, i) =>
          <circle key={i} cx={i * 79 % 359} cy={(i * 41 + i * i) % 103} r={i % 3 ? 1.5 : 2.4} fill="#fff" />)}
      </Lake>
    case 'ye-su-shan-si':
      return <Lake sky="night"><Tower night /><Cloud x={118} y={75} s={1.3} /><Cloud x={-13} y={66} /></Lake>
    case 'jing-ye-si':
      return <Lake sky="night"><Pine x={27} y={112} scale={1.8} /><Pine x={101} y={114} /></Lake>
    case 'chi-shang':
    case 'xiao-chi':
    case 'xiao-chu-jing-ci-si':
      return <Pond id={id} />
    case 'chi-le-ge':
    case 'fu-de-gu-yuan-cao':
    case 'hua-ji':
    case 'min-nong':
    case 'cun-ju':
      return <Pasture id={id} />
    case 'zeng-wang-lun':
      return <Lake sky="peach"><Boat x={234} /><FlowerBranch pink /></Lake>
    case 'chun-xiao':
      return <Lake sky="spring"><FlowerBranch pink /><Birds x={175} y={32} /></Lake>
    case 'xun-yin-zhe':
      return <Lake sky="mist" sun={0}>
        <Cloud x={112} y={59} s={1.8} /><Cloud x={230} y={68} />
        <Pine x={53} y={115} scale={1.86} /><Pine x={105} y={117} scale={1.15} />
      </Lake>
    case 'jiang-shang-yu-zhe':
      return <Lake sky="breeze" sun={0}><Birds x={81} y={24} /><Boat x={184} />
        <path fill="#347c9e" d="M0 77Q60 109 96 84t80 12q42 5 91-15 42-23 93 5v22H0Z" />
        <path fill="#fff" d="M18 94q47 5 89-14-23 22-89 14m220 3q91-38 104-14-37-7-104 14" />
      </Lake>
    case 'jue-ju':
      return <Lake sky="breeze" sun={0}>
        <Willow /><Birds x={209} y={29} light /><Boat x={286} />
        <path d="M0 93q67-41 130-26l38-12" stroke="#543946" strokeWidth="5" />
        {[59, 117].map((x, i) => (
          <g key={x} transform={`translate(${x} ${i ? 54 : 57}) scale(${i ? -1 : 1} 1)`}>
            <path d="M-8 0-29 10-8 8Z" fill="#3c3742" />
            <path d="M-17 2q7-6 13-8 9-20 17-6Q16 9 0 9q-11 1-17-7" fill="#ffcf3c" />
            <path d="M-17 2q9-9 17-4-3 8-17 4M4-10l10-2 5 4-6 1Z" fill="#493647" />
          </g>
        ))}
      </Lake>
    case 'yong-liu':
    default:
      return <Lake sky="spring"><Willow /><Birds x={175} y={28} /><g transform="translate(360 0) scale(-.68 .72)"><Willow /></g></Lake>
  }
}

export default function PoemScenery({ poemId }: { poemId: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 360 108" fill="none" strokeLinecap="round"
      strokeLinejoin="round" className="block h-auto w-full overflow-hidden">
      <Scene id={poemId} />
    </svg>
  )
}
