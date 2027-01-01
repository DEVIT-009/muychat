import type { ReactNode } from 'react'
import { siMessenger, siTelegram, type SimpleIcon } from 'simple-icons'
import './StepScenes.css'

// Our own animated pictures for "Start in three steps" on the home page.
// The bottom left corner stays empty: the step number sits there.

const NAVY = '#1a1d46'
const SLATE = '#3b3b5e'
const ROSE = '#d5b0b0'
const CREAM = '#f4f0eb'
const SAND = '#e4dcd3'

// Step 1: a shop front. The name is typed on the sign, then the shop opens.
export function ShopScene() {
  return (
    <Scene label="A small shop. Its name is typed on the sign and an Open sign appears on the door." background={ROSE}>
      <clipPath id="shop-sign">
        <rect x="140" y="34" width="230" height="56" />
      </clipPath>
      <rect y="318" width="480" height="42" fill={SLATE} />

      <rect x="126" y="112" width="258" height="206" fill={CREAM} />
      <rect x="140" y="34" width="230" height="56" fill={NAVY} />
      <path d="M170 90v18M340 90v18" stroke={NAVY} strokeWidth="6" />
      <g clipPath="url(#shop-sign)">
        <text x="255" y="74" textAnchor="middle" fontSize="36" fill="#ffffff" className="font-heading font-bold">
          Dara Shop
        </text>
        {/* Navy cover that moves away, with the typing cursor on its edge. */}
        <g className="scene-type" transform="translate(190 0)">
          <rect x="182" y="34" width="260" height="56" fill={NAVY} />
          <rect x="182" y="44" width="4" height="36" fill={ROSE} className="scene-cursor" />
        </g>
      </g>

      {/* Awning */}
      {Array.from({ length: 9 }, (_, i) => (
        <path
          key={i}
          d={`M${111 + i * 32} 106h32v34a16 16 0 0 1-32 0z`}
          fill={i % 2 === 0 ? NAVY : '#ffffff'}
        />
      ))}

      {/* Window with clothes */}
      <rect x="146" y="176" width="136" height="112" fill={SAND} />
      <path d="M146 186h136" stroke={SLATE} strokeWidth="5" />
      <g className="scene-sway">
        <Dress x={164} y={186} />
      </g>
      <g className="scene-sway" style={{ animationDelay: '-1.6s' }}>
        <Shirt x={222} y={186} />
      </g>

      {/* Door */}
      <rect x="302" y="176" width="64" height="142" fill={SLATE} />
      <rect x="348" y="246" width="7" height="18" fill={ROSE} />
      <g className="scene-pop scene-open">
        <rect x="308" y="198" width="52" height="28" fill="#ffffff" />
        <text x="334" y="219" textAnchor="middle" fontSize="20" fill={NAVY} className="font-heading font-bold">
          Open
        </text>
      </g>
    </Scene>
  )
}

// Step 2: Messenger and Telegram get connected and flow into MuyChat.
export function ConnectScene() {
  return (
    <Scene label="Messenger and Telegram connected to MuyChat, with messages flowing in." background={NAVY}>
      <Wire d="M150 98H226V152H300" className="scene-first" />
      <Wire d="M150 214H226V178H300" className="scene-second" />
      <ChannelTile icon={siMessenger} y={56} className="scene-first" />
      <ChannelTile icon={siTelegram} y={172} className="scene-second" />

      {/* MuyChat symbol, same shapes as assets/logo/symbol-light.svg */}
      <g className="scene-logo">
        <svg x="294" y="92" width="140" height="146" viewBox="8 8 104 108">
          <path
            d="M38 8H82A30 30 0 0 1 112 38V68A30 30 0 0 1 82 98H40L15 114Q8 118 8 110V38A30 30 0 0 1 38 8Z"
            fill={ROSE}
          />
          <path
            d="M59 44C59 52 54 55 48 55C39 55 34 49 34 42C34 30 45 22 60 22C76 22 86 32 86 47V58C86 74 76 84 60 84C47 84 38 79 35 71"
            fill="none"
            stroke={NAVY}
            strokeWidth="10.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </g>
    </Scene>
  )
}

// Step 3: a customer asks about a dress, the shop answers, the customer sees it.
export function AnswerScene() {
  return (
    <Scene label="A chat on a phone. A customer asks for a dress in size M and the shop answers." background={SAND}>
      <rect x="122" y="22" width="250" height="360" fill={NAVY} />
      <rect x="132" y="72" width="230" height="300" fill="#ffffff" />
      <rect x="138" y="32" width="30" height="30" fill={ROSE} />
      <text x="153" y="54" textAnchor="middle" fontSize="20" fill={NAVY} className="font-heading font-bold">
        S
      </text>
      <text x="178" y="55" fontSize="22" fill="#ffffff" className="font-heading font-bold">
        Sophea
      </text>
      <BrandIcon icon={siMessenger} x={334} y={36} size={22} />

      <g className="scene-pop scene-photo">
        <rect x="146" y="86" width="92" height="98" fill={ROSE} />
        <Dress x={168} y={96} />
      </g>
      <g className="scene-pop scene-question">
        <rect x="146" y="192" width="92" height="36" fill={CREAM} />
        <text x="158" y="216" fontSize="18" fill={NAVY}>
          Size M?
        </text>
      </g>

      <g className="scene-dots">
        <rect x="282" y="242" width="66" height="36" fill={SLATE} />
        {[0, 1, 2].map((i) => (
          <rect
            key={i}
            x={297 + i * 14}
            y="257"
            width="7"
            height="7"
            fill="#ffffff"
            className="scene-dot"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </g>
      <g className="scene-pop scene-reply">
        <rect x="188" y="242" width="160" height="40" fill={SLATE} />
        <text x="202" y="268" fontSize="18" fill="#ffffff">
          Yes, we have it
        </text>
      </g>
      <g className="scene-tick">
        <path d="M318 300l6 6 12-13M330 304l2 2 12-13" fill="none" stroke={NAVY} strokeWidth="3" />
      </g>
    </Scene>
  )
}

function Scene({ label, background, children }: { label: string; background: string; children: ReactNode }) {
  return (
    <svg role="img" aria-label={label} viewBox="0 0 480 360" className="block w-full select-none">
      <rect width="480" height="360" fill={background} />
      {children}
    </svg>
  )
}

function BrandIcon({ icon, x, y, size }: { icon: SimpleIcon; x: number; y: number; size: number }) {
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="0 0 24 24" fill={`#${icon.hex}`}>
      <path d={icon.path} />
    </svg>
  )
}

function ChannelTile({ icon, y, className }: { icon: SimpleIcon; y: number; className: string }) {
  return (
    <>
      <rect x="66" y={y} width="84" height="84" fill="#ffffff" />
      <BrandIcon icon={icon} x={84} y={y + 18} size={48} />
      <g className={`scene-pop ${className}`}>
        <rect x="134" y={y - 14} width="30" height="30" fill={ROSE} />
        <path d={`M141 ${y + 1}l6 6 11-12`} fill="none" stroke={NAVY} strokeWidth="4" />
      </g>
    </>
  )
}

// A line that is always there, plus moving messages once it is connected.
function Wire({ d, className }: { d: string; className: string }) {
  return (
    <>
      <path d={d} fill="none" stroke={SLATE} strokeWidth="8" />
      <g className={`scene-pop ${className}`}>
        <path d={d} fill="none" stroke={ROSE} strokeWidth="8" strokeDasharray="12 20" className="scene-flow" />
      </g>
    </>
  )
}

// Clothes on a hanger, hanging from (x + 24, y).
function Dress({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M24 0v8M10 16l14-8 14 8" fill="none" stroke={NAVY} strokeWidth="3" />
      <path d="M12 14h6q6 9 12 0h6l-2 24 14 40H0l14-40z" fill={SLATE} />
      <path d="M14 38h20" stroke={CREAM} strokeWidth="4" />
    </g>
  )
}

function Shirt({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M24 0v8M10 16l14-8 14 8" fill="none" stroke={NAVY} strokeWidth="3" />
      <path d="M10 14h8q6 8 12 0h8l12 14-9 9-4-4v33H11V33l-4 4-9-9z" fill="#ffffff" />
      <path d="M11 44h26M11 54h26" stroke={ROSE} strokeWidth="4" />
    </g>
  )
}
