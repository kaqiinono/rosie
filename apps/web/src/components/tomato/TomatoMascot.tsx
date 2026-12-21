import { useId } from 'react'

type Expression = 'idle' | 'focus' | 'paused' | 'break' | 'celebrate'

export function TomatoMascot({ expr, size = 184 }: { expr: Expression; size?: number }) {
  const gradientId = useId()
  const isFocus = expr === "focus";
  const isBreak = expr === "break";
  const isCelebrate = expr === "celebrate";
  const isPaused = expr === "paused";
  const wrapClass = isCelebrate ? "anim-celebrate" : isFocus ? "anim-focus" : "anim-bob";

  // Expressive Eyes & Mouth centered around (110, 122)
  let eyesSvg;
  let mouthSvg;
  if (isBreak) {
    eyesSvg = <>
      <path d="M80 122 Q88 112 96 122" fill="none" stroke="#422B27" strokeWidth="4.2" strokeLinecap="round"/>
      <path d="M124 122 Q132 112 140 122" fill="none" stroke="#422B27" strokeWidth="4.2" strokeLinecap="round"/>
    </>;
    mouthSvg = <path d="M100 137 Q110 147 120 137" fill="none" stroke="#422B27" strokeWidth="3.8" strokeLinecap="round"/>;
  } else if (isCelebrate) {
    eyesSvg = <>
      <text x="88" y="128" textAnchor="middle" fontSize="22" fill="#FFB703" stroke="#422B27" strokeWidth="0.8">★</text>
      <text x="132" y="128" textAnchor="middle" fontSize="22" fill="#FFB703" stroke="#422B27" strokeWidth="0.8">★</text>
    </>;
    mouthSvg = <path d="M98 136 Q110 153 122 136 Z" fill="#FF6B78" stroke="#422B27" strokeWidth="3.4" strokeLinejoin="round"/>;
  } else if (isPaused) {
    eyesSvg = <>
      <path d="M80 121 L96 121" stroke="#422B27" strokeWidth="4.2" strokeLinecap="round"/>
      <path d="M124 121 L140 121" stroke="#422B27" strokeWidth="4.2" strokeLinecap="round"/>
      <text x="166" y="88" fontSize="22" fontWeight="900" fill="#8B5CF6" className="float-spark">💤</text>
    </>;
    mouthSvg = <circle cx="110" cy="139" r="4.5" fill="#FF8C94" stroke="#422B27" strokeWidth="2.8"/>;
  } else {
    eyesSvg = <>
      <g className="eye-blink-group">
        <circle cx="88" cy="120" r="7.8" fill="#3B2521"/>
        <circle cx="85" cy="117" r="2.8" fill="#FFFFFF"/>
        <circle cx="91" cy="123" r="1.4" fill="#FFFFFF"/>
        <circle cx="132" cy="120" r="7.8" fill="#3B2521"/>
        <circle cx="129" cy="117" r="2.8" fill="#FFFFFF"/>
        <circle cx="135" cy="123" r="1.4" fill="#FFFFFF"/>
      </g>
    </>;
    mouthSvg = isFocus
      ? <path d="M102 137 Q110 144 118 137" fill="none" stroke="#422B27" strokeWidth="3.6" strokeLinecap="round"/>
      : <path d="M99 136 Q110 147 121 136" fill="none" stroke="#422B27" strokeWidth="3.8" strokeLinecap="round"/>;
  }

  // Focus Study Glasses or Held Prop
  const focusProps = isFocus
    ? <>
      <g opacity="0.95">
        <circle cx="88" cy="120" r="13.5" fill="rgba(255,255,255,0.22)" stroke="#6B4C43" strokeWidth="3"/>
        <circle cx="132" cy="120" r="13.5" fill="rgba(255,255,255,0.22)" stroke="#6B4C43" strokeWidth="3"/>
        <path d="M101.5 120 L118.5 120" stroke="#6B4C43" strokeWidth="3"/>
        <g transform="translate(152,138) rotate(12)">
          <rect x="0" y="0" width="26" height="20" rx="4" fill="#FFFDF5" stroke="#5E433B" strokeWidth="2.5"/>
          <line x1="13" y1="2" x2="13" y2="18" stroke="#D1C1B8" strokeWidth="2"/>
          <line x1="4" y1="7" x2="10" y2="7" stroke="#FF8A7A" strokeWidth="2" strokeLinecap="round"/>
          <line x1="16" y1="7" x2="22" y2="7" stroke="#68D391" strokeWidth="2" strokeLinecap="round"/>
        </g>
      </g>
    </>
    : null;

  const breakProps = isBreak
    ? <>
      <g className="float-spark">
        <circle cx="44" cy="96" r="7" fill="rgba(120,230,210,0.45)" stroke="#38B2AC" strokeWidth="1.8"/>
        <circle cx="176" cy="86" r="9" fill="rgba(120,230,210,0.45)" stroke="#38B2AC" strokeWidth="1.8"/>
        <circle cx="184" cy="108" r="5" fill="rgba(255,255,255,0.75)" stroke="#38B2AC" strokeWidth="1.5"/>
      </g>
    </>
    : null;

  // Character Base Geometry
  const bodySvg = <>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stopColor="#FF8978"/>
          <stop offset="55%" stopColor="#FF5F52"/>
          <stop offset="100%" stopColor="#E64133"/>
        </linearGradient>
      </defs>
      {/* Cute Little Arms */}
      <path d="M51 138 Q34 128 38 146 Q43 156 55 148" fill="#FF6B5B" stroke="#522B26" strokeWidth="3.8" strokeLinecap="round"/>
      <path d="M169 138 Q186 128 182 146 Q177 156 165 148" fill="#FF6B5B" stroke="#522B26" strokeWidth="3.8" strokeLinecap="round"/>
      {/* Plump Tomato Body */}
      <ellipse cx="110" cy="130" rx="62" ry="54" fill={`url(#${gradientId})`} stroke="#522B26" strokeWidth="4.2"/>
      {/* Glossy Specular Highlight */}
      <ellipse cx="78" cy="100" rx="16" ry="8" transform="rotate(-26 78 100)" fill="#FFFFFF" opacity="0.45"/>
      <circle cx="96" cy="91" r="3.8" fill="#FFFFFF" opacity="0.55"/>
      {/* Green Leafy Crown */}
      <path d="M110 74 C96 58, 70 68, 74 82 C88 80, 97 82, 106 86 C100 94, 118 94, 114 86 C123 82, 132 80, 146 82 C150 68, 124 58, 110 74 Z" fill="#52C97A" stroke="#2D6A43" strokeWidth="3.4" strokeLinejoin="round"/>
      <path d="M110 74 Q112 52 126 50" fill="none" stroke="#2D6A43" strokeWidth="4" strokeLinecap="round"/>
      {/* Rosy Cheeks */}
      <ellipse cx="72" cy="134" rx="10" ry="6" fill="#FFAFB0" opacity="0.72"/>
      <ellipse cx="148" cy="134" rx="10" ry="6" fill="#FFAFB0" opacity="0.72"/>
    </>;
  return (
    <svg className={`mascot-svg ${wrapClass}`} style={{ width: size, height: size }} viewBox="0 0 220 220" aria-hidden="true">
      <ellipse cx="110" cy="193" rx="52" ry="10" fill="rgba(80,45,35,0.12)"/>
      {bodySvg}
      {eyesSvg}
      {mouthSvg}
      {focusProps}
      {breakProps}
    </svg>
  );
}
