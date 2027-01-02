interface WaitingMascotProps {
  status: 'pending' | 'approved' | 'rejected';
}

const CONFETTI_PIECES = [
  { x: '-168px', y: '-118px', rot: '-420deg', delay: '0ms', color: '#FBBF24', w: 14, h: 7, r: 2 },
  { x: '-142px', y: '-154px', rot: '310deg', delay: '35ms', color: '#818CF8', w: 12, h: 12, r: 99 },
  { x: '-112px', y: '-176px', rot: '-290deg', delay: '70ms', color: '#F97316', w: 16, h: 7, r: 2 },
  { x: '-78px', y: '-192px', rot: '390deg', delay: '20ms', color: '#38BDF8', w: 11, h: 11, r: 2 },
  { x: '-42px', y: '-204px', rot: '-350deg', delay: '55ms', color: '#FDE047', w: 15, h: 7, r: 2 },
  { x: '0px', y: '-212px', rot: '320deg', delay: '15ms', color: '#C084FC', w: 12, h: 12, r: 99 },
  { x: '44px', y: '-204px', rot: '-300deg', delay: '65ms', color: '#34D399', w: 15, h: 7, r: 2 },
  { x: '84px', y: '-190px', rot: '340deg', delay: '25ms', color: '#FB923C', w: 13, h: 8, r: 2 },
  { x: '118px', y: '-172px', rot: '-380deg', delay: '50ms', color: '#6366F1', w: 15, h: 7, r: 2 },
  { x: '148px', y: '-148px', rot: '295deg', delay: '40ms', color: '#F472B6', w: 11, h: 11, r: 99 },
  { x: '174px', y: '-112px', rot: '-330deg', delay: '80ms', color: '#FCD34D', w: 14, h: 7, r: 2 },
  { x: '-178px', y: '-58px', rot: '260deg', delay: '95ms', color: '#A5B4FC', w: 13, h: 7, r: 2 },
  { x: '182px', y: '-54px', rot: '-270deg', delay: '90ms', color: '#FDE047', w: 13, h: 7, r: 2 },
  { x: '-150px', y: '-18px', rot: '220deg', delay: '115ms', color: '#F472B6', w: 10, h: 10, r: 99 },
  { x: '154px', y: '-16px', rot: '-240deg', delay: '110ms', color: '#FFFFFF', w: 12, h: 6, r: 2 },
  { x: '-96px', y: '-128px', rot: '330deg', delay: '125ms', color: '#FBBF24', w: 11, h: 11, r: 99 },
  { x: '98px', y: '-126px', rot: '-340deg', delay: '120ms', color: '#818CF8', w: 14, h: 6, r: 2 },
  { x: '-56px', y: '-148px', rot: '370deg', delay: '145ms', color: '#FB923C', w: 10, h: 10, r: 2 },
  { x: '58px', y: '-146px', rot: '-310deg', delay: '140ms', color: '#38BDF8', w: 13, h: 7, r: 2 },
  { x: '-22px', y: '-162px', rot: '280deg', delay: '165ms', color: '#FDE047', w: 12, h: 6, r: 2 },
  { x: '24px', y: '-158px', rot: '-290deg', delay: '155ms', color: '#34D399', w: 10, h: 10, r: 99 },
  { x: '-124px', y: '-86px', rot: '310deg', delay: '130ms', color: '#FFFFFF', w: 10, h: 6, r: 2 },
  { x: '126px', y: '-82px', rot: '-315deg', delay: '135ms', color: '#F97316', w: 12, h: 7, r: 2 },
  { x: '-68px', y: '-96px', rot: '245deg', delay: '105ms', color: '#C084FC', w: 11, h: 11, r: 99 },
  { x: '70px', y: '-92px', rot: '-255deg', delay: '100ms', color: '#FBBF24', w: 14, h: 6, r: 2 },
  { x: '-162px', y: '-88px', rot: '355deg', delay: '60ms', color: '#38BDF8', w: 12, h: 6, r: 2 },
  { x: '164px', y: '-86px', rot: '-365deg', delay: '55ms', color: '#A5B4FC', w: 12, h: 6, r: 2 },
  { x: '0px', y: '-172px', rot: '400deg', delay: '85ms', color: '#FFFFFF', w: 11, h: 11, r: 99 },
];

export function WaitingMascot({ status }: WaitingMascotProps) {
  const isApproved = status === 'approved';
  const isRejected = status === 'rejected';

  return (
    <div
      className="relative flex flex-col items-center justify-end pointer-events-none select-none h-[210px] w-full -mb-[20px] z-20"
      aria-hidden="true"
    >
      {/* Anime radial starburst aura & confetti burst BEHIND the mascot when approved */}
      {isApproved && (
        <div className="absolute inset-0 flex items-end justify-center overflow-visible z-0 pb-10">
          {/* Glowing anime celebration starburst behind mascot */}
          <svg
            viewBox="0 0 260 260"
            className="mascot-anime-burst absolute -bottom-8 w-[300px] h-[300px] opacity-85"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="animeBurstGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FDE047" stopOpacity="0.65" />
                <stop offset="45%" stopColor="#818CF8" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#4F46E5" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="130" cy="130" r="118" fill="url(#animeBurstGrad)" />
            <g stroke="#FEF08A" strokeWidth="3.5" strokeLinecap="round" opacity="0.72">
              <line x1="130" y1="12" x2="130" y2="38" />
              <line x1="130" y1="222" x2="130" y2="248" />
              <line x1="12" y1="130" x2="38" y2="130" />
              <line x1="222" y1="130" x2="248" y2="130" />
              <line x1="46" y1="46" x2="66" y2="66" />
              <line x1="194" y1="194" x2="214" y2="214" />
              <line x1="214" y1="46" x2="194" y2="66" />
              <line x1="66" y1="194" x2="46" y2="214" />
            </g>
            <g stroke="#A5B4FC" strokeWidth="2.4" strokeLinecap="round" opacity="0.65">
              <line x1="86" y1="22" x2="96" y2="44" />
              <line x1="174" y1="22" x2="164" y2="44" />
              <line x1="22" y1="86" x2="44" y2="96" />
              <line x1="238" y1="86" x2="216" y2="96" />
              <line x1="22" y1="174" x2="44" y2="164" />
              <line x1="238" y1="174" x2="216" y2="164" />
            </g>
          </svg>

          {/* 28 glossy confetti pieces bursting behind mascot */}
          {CONFETTI_PIECES.map((c, idx) => (
            <span
              key={idx}
              className="mascot-confetti-piece absolute"
              style={
                {
                  width: `${c.w}px`,
                  height: `${c.h}px`,
                  borderRadius: `${c.r}px`,
                  backgroundColor: c.color,
                  boxShadow: `0 0 12px ${c.color}`,
                  animationDelay: c.delay,
                  '--cx': c.x,
                  '--cy': c.y,
                  '--cr': c.rot,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Soft contact shadow on top of the prism box */}
      <div
        className={`absolute bottom-[10px] w-40 h-5 rounded-full bg-indigo-950/80 blur-[8px] transition-all duration-300 ${
          isApproved ? 'mascot-shadow-jump' : ''
        }`}
      />

      {/* Mascot Body Wrapper */}
      <div
        className={`relative z-10 ${
          isApproved
            ? 'mascot-jump-celebrate'
            : isRejected
              ? 'mascot-sad-droop'
              : 'mascot-wait-bob'
        }`}
      >
        {/* Floating anime musical notes & sparkles while whistling (pending state) */}
        {status === 'pending' && (
          <div className="absolute -top-6 -right-14 w-32 h-28 pointer-events-none">
            <svg
              viewBox="0 0 32 32"
              className="mascot-note-1 absolute bottom-2 left-0 w-9 h-9 text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.85)]"
              fill="none"
            >
              <path
                d="M12 24V8l13-3v15"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="8.5" cy="24" r="3.8" fill="currentColor" />
              <circle cx="21.5" cy="20" r="3.8" fill="currentColor" />
            </svg>
            <svg
              viewBox="0 0 28 28"
              className="mascot-note-2 absolute bottom-8 left-11 w-8 h-8 text-orange-300 drop-shadow-[0_0_10px_rgba(251,146,60,0.85)]"
              fill="none"
            >
              <path
                d="M13 21V6c3 1.2 5.4 2.5 6.4 5.4"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <circle cx="9.6" cy="21" r="3.6" fill="currentColor" />
            </svg>
            <svg
              viewBox="0 0 24 24"
              className="mascot-note-3 absolute bottom-3 left-6 w-6 h-6 text-yellow-200 drop-shadow-[0_0_8px_rgba(253,224,71,0.85)]"
              fill="none"
            >
              <path
                d="M12 18V6l6.5 2.2"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="9" cy="18" r="3.1" fill="currentColor" />
            </svg>
            {/* Cute anime 4-point sparkle */}
            <svg
              viewBox="0 0 24 24"
              className="mascot-sparkle absolute top-3 left-4 w-5 h-5 text-yellow-100 drop-shadow-[0_0_8px_rgba(254,240,138,0.95)]"
              fill="currentColor"
            >
              <path d="M12 1l2.4 8.6L23 12l-8.6 2.4L12 23l-2.4-8.6L1 12l8.6-2.4z" />
            </svg>
          </div>
        )}

        {/* Twinkling anime stars when approved */}
        {isApproved && (
          <>
            <svg
              viewBox="0 0 24 24"
              className="mascot-sparkle absolute -top-2 -left-8 w-8 h-8 text-yellow-200 drop-shadow-[0_0_12px_rgba(254,240,138,0.95)]"
              fill="currentColor"
            >
              <path d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z" />
            </svg>
            <svg
              viewBox="0 0 24 24"
              className="mascot-sparkle absolute top-4 -right-9 w-7 h-7 text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.95)]"
              fill="currentColor"
              style={{ animationDelay: '0.35s' }}
            >
              <path d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z" />
            </svg>
          </>
        )}

        {/* Big Japanese Anime Chibi Mascot SVG (golden-orange + tilted black bowler hat) */}
        <svg
          width="206"
          height="196"
          viewBox="0 0 206 196"
          className="overflow-visible drop-shadow-[0_14px_28px_rgba(0,0,0,0.62)]"
        >
          <defs>
            {/* Cel-shaded warm golden-yellow to amber-orange body */}
            <radialGradient id="animeBodyBase" cx="38%" cy="26%" r="74%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="32%" stopColor="#FCD34D" />
              <stop offset="66%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#EA580C" />
            </radialGradient>
            {/* Deeper cel-shadow crescent on right/bottom */}
            <linearGradient id="animeBodyShade" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#EA580C" stopOpacity="0" />
              <stop offset="62%" stopColor="#EA580C" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#9A3412" stopOpacity="0.46" />
            </linearGradient>
            {/* Anime glossy eye iris gradient */}
            <linearGradient id="animeEyeIris" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#05070F" />
              <stop offset="56%" stopColor="#1E1B4B" />
              <stop offset="100%" stopColor="#4F46E5" />
            </linearGradient>
            {/* Sleek black bowler hat cel-shading */}
            <linearGradient id="animeHatGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="42%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#020617" />
            </linearGradient>
            {/* Anime soft rosy blush */}
            <radialGradient id="animeCheekGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FB7185" stopOpacity="0.82" />
              <stop offset="70%" stopColor="#F97316" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
            </radialGradient>
            <clipPath id="animeBodyClip">
              <path d="M34 170 C29 112, 34 52, 103 52 C172 52, 177 112, 172 170 C171 180, 152 184, 103 184 C54 184, 35 180, 34 170 Z" />
            </clipPath>
          </defs>

          {/* Celebratory raised anime stubby arms when approved */}
          {isApproved && (
            <g>
              <path
                d="M34 128 Q10 96 24 72"
                stroke="#451A03"
                strokeWidth="22"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M34 128 Q10 96 24 72"
                stroke="#FBBF24"
                strokeWidth="15"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M172 128 Q196 96 182 72"
                stroke="#451A03"
                strokeWidth="22"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M172 128 Q196 96 182 72"
                stroke="#FBBF24"
                strokeWidth="15"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          )}

          {/* Cute anime gloom lines on rejected */}
          {isRejected && (
            <g stroke="#818CF8" strokeWidth="3.5" strokeLinecap="round" opacity="0.72">
              <line x1="146" y1="54" x2="146" y2="76" />
              <line x1="158" y1="48" x2="158" y2="78" />
              <line x1="170" y1="58" x2="170" y2="80" />
            </g>
          )}

          {/* Main Japanese anime chibi domed body sitting right on the box */}
          <path
            d="M34 170 C29 112, 34 52, 103 52 C172 52, 177 112, 172 170 C171 180, 152 184, 103 184 C54 184, 35 180, 34 170 Z"
            fill="url(#animeBodyBase)"
            stroke="#451A03"
            strokeWidth="4.2"
            strokeLinejoin="round"
          />

          {/* Cel-shading depth overlay inside clipped body */}
          <g clipPath="url(#animeBodyClip)">
            <rect x="0" y="0" width="206" height="196" fill="url(#animeBodyShade)" />
            {/* Crisp anime shadow band along lower-right contour */}
            <path
              d="M148 52 C180 96, 178 158, 128 186 L206 196 L206 40 Z"
              fill="#C2410C"
              opacity="0.22"
            />
            {/* Warm rim light along top-left silhouette */}
            <path
              d="M42 130 C44 82, 62 60, 102 58"
              stroke="#FEF9C3"
              strokeWidth="6"
              strokeLinecap="round"
              fill="none"
              opacity="0.62"
            />
            {/* Iconic anime glossy hair/body highlight pills */}
            <ellipse
              cx="74"
              cy="76"
              rx="22"
              ry="8.5"
              transform="rotate(-22 74 76)"
              fill="#FFFFFF"
              fillOpacity="0.48"
            />
            <circle cx="102" cy="69" r="4.5" fill="#FFFFFF" fillOpacity="0.42" />
            {/* Subtle warm lower bounce glow from prism box */}
            <path
              d="M52 172 C78 179, 128 179, 154 172"
              stroke="#A5B4FC"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
              opacity="0.42"
            />
          </g>

          {/* Re-stroke clean crisp anime outer contour */}
          <path
            d="M34 170 C29 112, 34 52, 103 52 C172 52, 177 112, 172 170 C171 180, 152 184, 103 184 C54 184, 35 180, 34 170 Z"
            fill="none"
            stroke="#451A03"
            strokeWidth="4.2"
            strokeLinejoin="round"
          />

          {/* Soft anime blush cheeks + cute diagonal hash lines */}
          <g opacity={isApproved ? 1 : 0.85}>
            <ellipse cx="56" cy="130" rx={isApproved ? '17' : '13'} ry={isApproved ? '10' : '7.5'} fill="url(#animeCheekGrad)" />
            <ellipse cx="150" cy="130" rx={isApproved ? '17' : '13'} ry={isApproved ? '10' : '7.5'} fill="url(#animeCheekGrad)" />
            <g stroke="#E11D48" strokeWidth="1.8" strokeLinecap="round" opacity={isApproved ? '0.68' : '0.45'}>
              <line x1="48" y1="133" x2="52" y2="127" />
              <line x1="54" y1="133" x2="58" y2="127" />
              <line x1="60" y1="133" x2="64" y2="127" />
              <line x1="142" y1="133" x2="146" y2="127" />
              <line x1="148" y1="133" x2="152" y2="127" />
              <line x1="154" y1="133" x2="158" y2="127" />
            </g>
          </g>

          {/* Eyes */}
          {isApproved ? (
            /* Sparkling happy Japanese anime ^ ^ eyes */
            <g>
              <path
                d="M60 116 Q76 92 92 116"
                stroke="#1E1B4B"
                strokeWidth="7.5"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M114 116 Q130 92 146 116"
                stroke="#1E1B4B"
                strokeWidth="7.5"
                strokeLinecap="round"
                fill="none"
              />
              {/* Tiny golden star glint next to happy eyes */}
              <path d="M55 96l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#FEF08A" />
              <path d="M151 96l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#FEF08A" />
            </g>
          ) : isRejected ? (
            /* Teary sad anime eyes */
            <g>
              <ellipse cx="76" cy="112" rx="13" ry="15" fill="url(#animeEyeIris)" stroke="#0F172A" strokeWidth="2.5" />
              <circle cx="72" cy="105" r="4.5" fill="#FFFFFF" />
              <ellipse cx="76" cy="122" rx="7" ry="3.2" fill="#93C5FD" opacity="0.85" />
              <ellipse cx="130" cy="112" rx="13" ry="15" fill="url(#animeEyeIris)" stroke="#0F172A" strokeWidth="2.5" />
              <circle cx="126" cy="105" r="4.5" fill="#FFFFFF" />
              <ellipse cx="130" cy="122" rx="7" ry="3.2" fill="#93C5FD" opacity="0.85" />
              <path d="M60 92 L88 99" stroke="#451A03" strokeWidth="3.8" strokeLinecap="round" />
              <path d="M146 92 L118 99" stroke="#451A03" strokeWidth="3.8" strokeLinecap="round" />
            </g>
          ) : (
            /* Big luminous Japanese anime oval eyes with multi-layer highlights & gentle blink */
            <g className="mascot-blink" style={{ transformOrigin: '103px 111px' }}>
              {/* Left Eye */}
              <ellipse cx="76" cy="111" rx="14.5" ry="16.5" fill="url(#animeEyeIris)" stroke="#090D18" strokeWidth="2.8" />
              {/* Lower indigo crescent glow */}
              <path d="M65 117 Q76 127 87 117" stroke="#A5B4FC" strokeWidth="3.2" strokeLinecap="round" fill="none" opacity="0.72" />
              {/* Upper-left big glossy anime sparkle */}
              <ellipse cx="71.5" cy="103" rx="5.2" ry="6" transform="rotate(-14 71.5 103)" fill="#FFFFFF" />
              {/* Lower-right secondary catchlight */}
              <circle cx="82.5" cy="116" r="2.6" fill="#FFFFFF" fillOpacity="0.92" />
              {/* Cute thick curved upper anime eyelash */}
              <path d="M60 105 C67 91, 86 91, 91 103" stroke="#090D18" strokeWidth="4.4" strokeLinecap="round" fill="none" />

              {/* Right Eye */}
              <ellipse cx="130" cy="111" rx="14.5" ry="16.5" fill="url(#animeEyeIris)" stroke="#090D18" strokeWidth="2.8" />
              <path d="M119 117 Q130 127 141 117" stroke="#A5B4FC" strokeWidth="3.2" strokeLinecap="round" fill="none" opacity="0.72" />
              <ellipse cx="125.5" cy="103" rx="5.2" ry="6" transform="rotate(-14 125.5 103)" fill="#FFFFFF" />
              <circle cx="136.5" cy="116" r="2.6" fill="#FFFFFF" fillOpacity="0.92" />
              <path d="M115 103 C120 91, 139 91, 146 105" stroke="#090D18" strokeWidth="4.4" strokeLinecap="round" fill="none" />
            </g>
          )}

          {/* Mouth */}
          {isApproved ? (
            /* Big joyful Japanese anime cheering grin */
            <g>
              <path
                d="M78 134 Q103 168 128 134 Z"
                fill="#7F1D1D"
                stroke="#451A03"
                strokeWidth="3.8"
                strokeLinejoin="round"
              />
              <path d="M87 149 Q103 161 119 149 Q103 144 87 149 Z" fill="#FB7185" />
              <path d="M82 135 Q103 140 124 135" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" fill="none" />
            </g>
          ) : isRejected ? (
            <path
              d="M86 149 Q103 137 120 149"
              stroke="#451A03"
              strokeWidth="4.2"
              strokeLinecap="round"
              fill="none"
            />
          ) : (
            /* Iconic cute anime whistling '3' mouth from user's sketch */
            <g className="mascot-whistle-mouth" style={{ transformOrigin: '103px 141px' }}>
              <path
                d="M95 133 C107 130, 110 139, 100 141.5 C111 143.5, 108 153, 95 150"
                stroke="#451A03"
                strokeWidth="4.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              {/* Tiny whistling air puff ring */}
              <circle cx="117" cy="141" r="2.8" stroke="#FEF08A" strokeWidth="2" fill="none" opacity="0.8" />
            </g>
          )}

          {/* Resting cute stubby hands on the edge of the prism box when waiting */}
          {!isApproved && (
            <g>
              <ellipse cx="56" cy="174" rx="15" ry="9.5" fill="#FCD34D" stroke="#451A03" strokeWidth="3.6" />
              <ellipse cx="150" cy="174" rx="15" ry="9.5" fill="#FCD34D" stroke="#451A03" strokeWidth="3.6" />
            </g>
          )}

          {/* Tilted black bowler hat (exact sketch silhouette upgraded to anime cel-shading!) */}
          <g
            className={isApproved ? 'mascot-hat-jump' : status === 'pending' ? 'mascot-hat-sway' : ''}
            style={{ transformOrigin: '54px 56px' }}
          >
            <g transform="rotate(-24 54 54)">
              {/* Hat crown */}
              <path
                d="M27 54 C25 22, 83 22, 81 54 Z"
                fill="url(#animeHatGrad)"
                stroke="#020617"
                strokeWidth="3.4"
              />
              {/* Anime sheen band on crown */}
              <path
                d="M36 44 C38 30, 48 26, 56 26"
                stroke="#64748B"
                strokeWidth="4"
                strokeLinecap="round"
                fill="none"
                opacity="0.55"
              />
              {/* Subtle indigo ribbon band */}
              <path
                d="M28 49 Q54 54 80 49"
                stroke="#6366F1"
                strokeWidth="4.6"
                strokeLinecap="round"
                fill="none"
                opacity="0.85"
              />
              {/* Hat brim */}
              <ellipse
                cx="54"
                cy="55"
                rx="38"
                ry="8.5"
                fill="#090D18"
                stroke="#334155"
                strokeWidth="2.2"
              />
              {/* Cute tiny hat sparkle dots */}
              <circle cx="40" cy="36" r="2.8" fill="#FFFFFF" fillOpacity="0.82" />
              <circle cx="48" cy="31" r="1.8" fill="#FFFFFF" fillOpacity="0.55" />
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
