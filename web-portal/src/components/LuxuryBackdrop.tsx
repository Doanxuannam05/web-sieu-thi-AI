import React from 'react';

interface LuxuryBackdropProps {
  theme: 'emerald' | 'indigo' | 'crimson';
}

const THEME_CONFIG: Record<
  LuxuryBackdropProps['theme'],
  {
    base: string;
    orbPrimary: string;
    orbSecondary: string;
    orbAccent: string;
  }
> = {
  emerald: {
    base: 'linear-gradient(135deg, #021a14 0%, #063729 48%, #02120e 100%)',
    orbPrimary: 'radial-gradient(circle at 20% 20%, rgba(16, 185, 129, 0.42) 0%, transparent 62%)',
    orbSecondary: 'radial-gradient(circle at 85% 75%, rgba(6, 182, 212, 0.28) 0%, transparent 58%)',
    orbAccent: 'radial-gradient(circle at 55% 40%, rgba(52, 211, 153, 0.16) 0%, transparent 65%)',
  },
  indigo: {
    base: 'linear-gradient(135deg, #070b1a 0%, #141e42 48%, #060914 100%)',
    orbPrimary: 'radial-gradient(circle at 22% 24%, rgba(99, 102, 241, 0.42) 0%, transparent 62%)',
    orbSecondary: 'radial-gradient(circle at 82% 78%, rgba(56, 189, 248, 0.24) 0%, transparent 58%)',
    orbAccent: 'radial-gradient(circle at 60% 30%, rgba(168, 85, 247, 0.18) 0%, transparent 65%)',
  },
  crimson: {
    base: 'linear-gradient(135deg, #1f060a 0%, #4a0e1b 50%, #140508 100%)',
    orbPrimary: 'radial-gradient(circle at 18% 25%, rgba(244, 63, 94, 0.44) 0%, transparent 60%)',
    orbSecondary: 'radial-gradient(circle at 84% 72%, rgba(251, 146, 60, 0.28) 0%, transparent 58%)',
    orbAccent: 'radial-gradient(circle at 58% 35%, rgba(225, 29, 72, 0.22) 0%, transparent 65%)',
  },
};

export const LuxuryBackdrop: React.FC<LuxuryBackdropProps> = ({ theme }) => {
  const palette = THEME_CONFIG[theme];

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden pointer-events-none select-none"
      style={{ background: palette.base }}
    >
      {/* Pure CSS layered aurora gradients (GPU composited, zero WebGL overhead) */}
      <div className="absolute inset-0" style={{ backgroundImage: palette.orbPrimary }} />
      <div className="absolute inset-0" style={{ backgroundImage: palette.orbSecondary }} />
      <div className="absolute inset-0" style={{ backgroundImage: palette.orbAccent }} />
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.35) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />
      {/* Subtle dark vignette for crisp text readability */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-black/30" />
    </div>
  );
};
