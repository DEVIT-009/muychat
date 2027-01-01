// A drawing that looks like a QR code but holds nothing (demo payment only).
const SIZE = 25

function isCorner(x: number, y: number) {
  return (x < 8 && y < 8) || (x > SIZE - 9 && y < 8) || (x < 8 && y > SIZE - 9)
}

const DOTS: string[] = []
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const isLabel = y > 9 && y < 15 && x > 5 && x < 19
    if (!isCorner(x, y) && !isLabel && (x * 7 + y * 13 + x * y * 3) % 5 < 2) DOTS.push(`M${x} ${y}h1v1h-1z`)
  }
}

export default function DemoQr({ className }: { className?: string }) {
  return (
    <svg role="img" aria-label="Demo QR code, does not work" viewBox="-2 -2 29 29" className={className}>
      <rect x="-2" y="-2" width="29" height="29" fill="#ffffff" />
      <path d={DOTS.join('')} fill="#1a1d46" />
      {[
        [0, 0],
        [SIZE - 7, 0],
        [0, SIZE - 7],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`} fill="none" stroke="#1a1d46">
          <rect x={x + 0.5} y={y + 0.5} width="6" height="6" />
          <rect x={x + 2} y={y + 2} width="3" height="3" fill="#1a1d46" stroke="none" />
        </g>
      ))}
      <rect x="6.5" y="10.5" width="12" height="4" fill="#d5b0b0" />
      <text x="12.5" y="13.7" textAnchor="middle" fontSize="3.4" fill="#1a1d46" className="font-heading font-bold">
        DEMO
      </text>
    </svg>
  )
}
