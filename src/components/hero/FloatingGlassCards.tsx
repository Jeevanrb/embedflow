import React from 'react';

interface FloatingGlassCardsProps {
  visible: boolean;
}

const cardStyle: React.CSSProperties = {
  width: '56px',
  height: '56px',
  borderRadius: '16px',
  background: 'rgba(255, 255, 255, 0.72)',
  backdropFilter: 'blur(14px)',
  WebkitBackdropFilter: 'blur(14px)',
  border: '1px solid rgba(255, 255, 255, 0.92)',
  boxShadow: '0 10px 28px rgba(162, 128, 137, 0.16)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  pointerEvents: 'none',
  userSelect: 'none',
};

/** 3 gently bobbing frosted-glass UI badges (Chat, Analytics, AI Chip) orbiting EVE on the hero stage */
export const FloatingGlassCards: React.FC<FloatingGlassCardsProps> = ({ visible }) => {
  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-10 pointer-events-none transition-opacity duration-500 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Left: Chat Bubble Badge */}
      <div
        className="auth-float hidden sm:flex absolute"
        style={{
          left: 'calc(50% - min(220px, 24vw))',
          top: '36%',
          animationDelay: '0s',
          animationDuration: '5.2s',
        }}
      >
        <div style={cardStyle}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="4" width="13" height="10" rx="3" fill="url(#efHeroG1)" />
            <rect x="9" y="10" width="12" height="9" rx="3" fill="url(#efHeroG2)" opacity="0.88" />
            <defs>
              <linearGradient id="efHeroG1" x1="3" y1="4" x2="16" y2="14">
                <stop stopColor="#51e2f5" />
                <stop offset="1" stopColor="#a28089" />
              </linearGradient>
              <linearGradient id="efHeroG2" x1="9" y1="10" x2="21" y2="19">
                <stop stopColor="#ffa8B6" />
                <stop offset="1" stopColor="#51e2f5" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>

      {/* Top-Right: Analytics Chart Badge */}
      <div
        className="auth-float hidden sm:flex absolute"
        style={{
          left: 'calc(50% + min(150px, 16vw))',
          top: '28%',
          animationDelay: '-1.8s',
          animationDuration: '5.8s',
        }}
      >
        <div style={cardStyle}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <rect x="4" y="13" width="3.5" height="7" rx="1.5" fill="#9df9ef" />
            <rect x="10.25" y="9" width="3.5" height="11" rx="1.5" fill="#ffa8B6" />
            <rect x="16.5" y="5" width="3.5" height="15" rx="1.5" fill="#51e2f5" />
          </svg>
        </div>
      </div>

      {/* Bottom-Right: AI Chip Badge */}
      <div
        className="auth-float hidden sm:flex absolute"
        style={{
          left: 'calc(50% + min(176px, 20vw))',
          top: '56%',
          animationDelay: '-3.1s',
          animationDuration: '4.9s',
        }}
      >
        <div style={cardStyle}>
          <span
            style={{
              fontWeight: 800,
              fontSize: '15px',
              background: 'linear-gradient(135deg, #51e2f5, #a28089, #ffa8B6)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              fontFamily: 'system-ui, sans-serif',
            }}
          >
            AI
          </span>
        </div>
      </div>
    </div>
  );
};
