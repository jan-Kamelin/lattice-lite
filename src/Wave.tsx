import { memo } from 'react'

// A ribbon of offset curves. The two edges twist past each other in projection.
export const Wave = memo(function Wave() {
  return (
    <svg className="wave" viewBox="0 0 220 110" aria-hidden="true">
      <defs>
        <linearGradient id="spectrum" x1="0" x2="1" y1="0.2" y2="0.65">
          <stop stopColor="#ab80ff" />
          <stop offset=".35" stopColor="#8440fc" />
          <stop offset=".7" stopColor="#5742ed" />
          <stop offset="1" stopColor="#9581ff" />
        </linearGradient>
      </defs>
      <g stroke="url(#spectrum)" fill="none" strokeWidth="1.05" transform="translate(0 12) scale(1 .78)">
        {Array.from({ length: 40 }, (_, i) => {
          const t = i / 39
          return (
            <path
              key={i}
              opacity={0.55 + 0.4 * t}
              d={`
          M ${5 + 18 * t} ${64 - 19 * t}
          C ${41 - t * 10} ${61 - 97 * t}, ${57 + 17 * t} ${-53 + 186 * t}, ${106 + 8 * t} ${55 + 5 * t}
          S ${157 + 14 * t} ${149 - 207 * t}, ${214 - 15 * t} ${47 + 20 * t}
          C ${184 + 21 * t} ${97 + 12 * t}, ${150 - 12 * t} ${2 + 148 * t}, ${109 - 10 * t} ${49 - 2 * t}
          S ${38 - 20 * t} ${132 - 160 * t}, ${5 + 18 * t} ${64 - 19 * t}
        `}
            />
          )
        })}
      </g>
    </svg>
  )
})
