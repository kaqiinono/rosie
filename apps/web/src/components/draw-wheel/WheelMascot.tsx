import type { WheelView } from './wheelSession'

export function WheelMascot({ reward, mood }: { reward: boolean; mood: WheelView['mood'] }) {
  if (reward) {
    const eyes = mood === "win"
      ? <><text x="34" y="51" fontSize="12" textAnchor="middle">⭐</text><text x="66" y="51" fontSize="12" textAnchor="middle">⭐</text></>
      : mood === "spin"
      ? <><circle cx="36" cy="48" r="5" fill="#3d243b"/><circle cx="64" cy="48" r="5" fill="#3d243b"/><circle cx="38" cy="46" r="2" fill="#fff"/><circle cx="66" cy="46" r="2" fill="#fff"/></>
      : <><circle cx="36" cy="48" r="4.5" fill="#3d243b"/><circle cx="64" cy="48" r="4.5" fill="#3d243b"/><circle cx="37.5" cy="46.5" r="1.8" fill="#fff"/><circle cx="65.5" cy="46.5" r="1.8" fill="#fff"/></>;
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        {/* Bunny Ears */}
        <ellipse cx="33" cy="22" rx="10" ry="20" transform="rotate(-12 33 22)" fill="#fff" stroke="#ff7a59" strokeWidth="3.5"/>
        <ellipse cx="33" cy="23" rx="5" ry="13" transform="rotate(-12 33 23)" fill="#ffb5c2"/>
        <ellipse cx="67" cy="22" rx="10" ry="20" transform="rotate(12 67 22)" fill="#fff" stroke="#ff7a59" strokeWidth="3.5"/>
        <ellipse cx="67" cy="23" rx="5" ry="13" transform="rotate(12 67 23)" fill="#ffb5c2"/>
        {/* Mini Crown */}
        <polygon points="40,26 45,14 50,22 55,14 60,26" fill="#ffb703" stroke="#d98d00" strokeWidth="2"/>
        {/* Face */}
        <circle cx="50" cy="56" r="32" fill="#ffffff" stroke="#ff7a59" strokeWidth="3.5"/>
        {/* Cheeks */}
        <ellipse cx="28" cy="58" rx="6" ry="3.8" fill="#ffb5c2" opacity="0.85"/>
        <ellipse cx="72" cy="58" rx="6" ry="3.8" fill="#ffb5c2" opacity="0.85"/>
        {eyes}
        {/* Cute Nose & Smile */}
        <ellipse cx="50" cy="54" rx="3.5" ry="2.5" fill="#ff6b57"/>
        <path d="M43 60 Q50 67 57 60" fill="none" stroke="#3d243b" strokeWidth="3" strokeLinecap="round"/>
      </svg>
    )
  } else {
    // Cute Mischievous Monster
    const mouth = mood === "win"
      ? <><path d="M35 60 Q50 74 65 60 Z" fill="#ff4791" stroke="#fff" strokeWidth="2"/></>
      : <><path d="M37 61 Q50 70 63 61" fill="none" stroke="#00f5d4" strokeWidth="3.5" strokeLinecap="round"/>
         <polygon points="41,62 44,68 47,62" fill="#fff"/>
         <polygon points="53,62 56,68 59,62" fill="#fff"/></>;
    return (
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        {/* Cute Monster Horns */}
        <path d="M26 36 Q18 14 36 22" fill="#00f5d4" stroke="#1e123b" strokeWidth="3"/>
        <path d="M74 36 Q82 14 64 22" fill="#00f5d4" stroke="#1e123b" strokeWidth="3"/>
        {/* Body/Head */}
        <rect x="18" y="24" width="64" height="62" rx="28" fill="#8338ec" stroke="#00f5d4" strokeWidth="3.5"/>
        {/* Eyes */}
        <circle cx="37" cy="48" r="8.5" fill="#fff"/>
        <circle cx="63" cy="48" r="8.5" fill="#fff"/>
        <circle cx="39" cy="48" r="4.5" fill="#1e123b"/>
        <circle cx="61" cy="48" r="4.5" fill="#1e123b"/>
        <circle cx="40.5" cy="46.5" r="1.8" fill="#fff"/>
        <circle cx="62.5" cy="46.5" r="1.8" fill="#fff"/>
        {/* Cheeks */}
        <circle cx="27" cy="58" r="4.5" fill="#ff4791" opacity="0.7"/>
        <circle cx="73" cy="58" r="4.5" fill="#ff4791" opacity="0.7"/>
        {mouth}
      </svg>
    )
  }
}


export function WheelDecor({ reward }: { reward: boolean }) {
  const icons = reward
    ? ['⭐', '✨', '🎈', '🍬', '🌈', '☁️', '🎁', '🍀']
    : ['⚡', '👾', '💥', '🌟', '🎪', '🌀', '✨', '🔮']
  return (
    <div className="ambient-layer" data-wheel-part="ambient-layer" aria-hidden="true">
      {Array.from({ length: 14 }, (_, i) => (
        <div className="float-shape" key={i} style={{
          left: `${(i * 7.3 + (i * 17 % 4)) % 96}%`,
          fontSize: 18 + i % 4 * 7,
          animationDuration: `${14 + i % 5 * 4}s`,
          animationDelay: `${-i * 2.3}s`,
        }}>{icons[i % icons.length]}</div>
      ))}
    </div>
  )
}
