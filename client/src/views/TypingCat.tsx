// The Ediechatt kitty, alive — the owner's REAL tricolour kitten from
// his own photo (kitten-avatar.jpg), not a drawing. She sits at an
// open notebook and types on it: the photo itself bobs gently as she
// "types", her two white front paws tap the keyboard in turns, text
// lines sit on the notebook screen and its cursor blinks. The photo
// is the cat; only the notebook, keyboard and the typing paw motion
// are drawn around her. Pure CSS animation (see theme.css,
// .typing-cat-*), switched off under prefers-reduced-motion.

import kittenPhoto from "../assets/kitten-avatar.jpg";
import { useSettings } from "../settings";

export function TypingCat({
  size = 112,
  className = "",
  label,
}: {
  size?: number;
  className?: string;
  label?: string;
}) {
  const { tu } = useSettings();
  const ariaLabel = label ?? tu("catAria");
  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className={className}
      style={{
        position: "relative",
        width: size,
        height: size,
        flexShrink: 0,
      }}
    >
      {/* Blue disc backdrop with the notebook screen behind her. */}
      <svg
        viewBox="0 0 220 220"
        width={size}
        height={size}
        aria-hidden="true"
        style={{ position: "absolute", inset: 0 }}
      >
        <circle cx="110" cy="110" r="106" fill="#8ec9f0" />
        <rect x="34" y="66" width="152" height="104" rx="10" fill="#2b4a7a" />
        <rect x="42" y="74" width="136" height="88" rx="6" fill="#dff2ff" />
        <g fill="#7fb2dd">
          <rect x="50" y="84" width="30" height="6" rx="3" />
          <rect x="50" y="96" width="38" height="6" rx="3" />
          <rect x="50" y="108" width="24" height="6" rx="3" />
          <rect x="140" y="84" width="30" height="6" rx="3" />
          <rect x="132" y="96" width="38" height="6" rx="3" />
          <rect x="146" y="108" width="24" height="6" rx="3" />
        </g>
      </svg>

      {/* The real kitten photo — she bobs as she types. */}
      <img
        src={kittenPhoto}
        alt=""
        className="typing-cat-photo"
        style={{
          position: "absolute",
          left: "21%",
          top: "9%",
          width: "58%",
          height: "58%",
          objectFit: "cover",
          borderRadius: "50%",
          border: "3px solid rgba(255,255,255,0.85)",
          boxShadow: "0 4px 14px rgba(20,40,80,0.3)",
        }}
      />

      {/* Notebook base, keyboard and her typing paws, in front. */}
      <svg
        viewBox="0 0 220 220"
        width={size}
        height={size}
        aria-hidden="true"
        style={{ position: "absolute", inset: 0 }}
      >
        <path d="M40 164 L180 164 L196 198 L24 198 Z" fill="#2b4a7a" />
        <path d="M40 164 L180 164 L188 180 L32 180 Z" fill="#3a639c" />
        <g fill="#223c61">
          <rect x="58" y="168" width="14" height="5" rx="2" />
          <rect x="76" y="168" width="14" height="5" rx="2" />
          <rect x="94" y="168" width="14" height="5" rx="2" />
          <rect x="112" y="168" width="14" height="5" rx="2" />
          <rect x="130" y="168" width="14" height="5" rx="2" />
          <rect x="148" y="168" width="14" height="5" rx="2" />
          <rect x="66" y="184" width="20" height="5" rx="2" />
          <rect x="90" y="184" width="40" height="5" rx="2" />
          <rect x="134" y="184" width="20" height="5" rx="2" />
        </g>
        <rect
          className="typing-cat-cursor"
          x="152"
          y="146"
          width="10"
          height="10"
          rx="2"
          fill="#2b4a7a"
        />
        {/* Her white front paws tapping the keys, left and right in turns. */}
        <g className="typing-cat-paw-l">
          <ellipse cx="84" cy="174" rx="16" ry="10" fill="#fffaf3" />
          <ellipse cx="84" cy="179" rx="7" ry="4" fill="#f6c9d4" />
          <path
            d="M77 168 q1 5 0 9 M85 167 q1 5 0 10 M93 168 q1 5 0 9"
            fill="none"
            stroke="#d9b08c"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
        <g className="typing-cat-paw-r">
          <ellipse cx="136" cy="174" rx="16" ry="10" fill="#fffaf3" />
          <ellipse cx="136" cy="179" rx="7" ry="4" fill="#f6c9d4" />
          <path
            d="M129 168 q1 5 0 9 M137 167 q1 5 0 10 M145 168 q1 5 0 9"
            fill="none"
            stroke="#d9b08c"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </div>
  );
}
