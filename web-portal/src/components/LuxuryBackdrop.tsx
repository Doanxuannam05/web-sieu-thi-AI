import React, { Suspense } from 'react';

const LazyStructureFlow = React.lazy(() =>
  import('@designcodeio/threeui/components/StructureFlowCollection').then((m) => ({
    default: m.StructureFlowCollection,
  }))
);

const LazyLiquidForm = React.lazy(() =>
  import('@designcodeio/threeui/components/LiquidFormBackground').then((m) => ({
    default: m.LiquidFormBackground,
  }))
);

interface LuxuryBackdropProps {
  theme: 'emerald' | 'indigo' | 'crimson';
}

export const LuxuryBackdrop: React.FC<LuxuryBackdropProps> = ({ theme }) => {
  const fallbackBg =
    theme === 'emerald'
      ? 'bg-gradient-to-br from-[#021a14] via-[#062e23] to-[#02120e]'
      : theme === 'indigo'
      ? 'bg-gradient-to-br from-[#070b1a] via-[#111936] to-[#060914]'
      : 'bg-gradient-to-br from-[#1f060a] via-[#3a0a12] to-[#120407]';

  return (
    <div className={`absolute inset-0 overflow-hidden pointer-events-none ${fallbackBg}`}>
      <Suspense fallback={null}>
        {theme === 'emerald' && (
          <div className="absolute inset-0 w-full h-full opacity-90">
            <LazyStructureFlow variant="emerald-horizon" />
          </div>
        )}
        {theme === 'indigo' && (
          <div className="absolute inset-0 w-full h-full opacity-85">
            <LazyLiquidForm
              speed={0.65}
              morph={0.9}
              mouseAmount={0.18}
              metal={1}
              tintHue={232}
              tintAmount={0.38}
            />
          </div>
        )}
        {theme === 'crimson' && (
          <div className="absolute inset-0 w-full h-full opacity-80">
            <LazyLiquidForm
              speed={0.55}
              morph={0.85}
              mouseAmount={0.12}
              metal={0.95}
              tintHue={352}
              tintAmount={0.45}
            />
          </div>
        )}
      </Suspense>
      {/* Subtle dark vignette for crisp text readability */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/20 to-black/35" />
    </div>
  );
};
