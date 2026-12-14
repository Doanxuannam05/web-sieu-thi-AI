import { ReactNode } from 'react';
import { motion } from 'framer-motion';

export interface AuthSectionOneProps {
  title: string;
  subtitle: string;
  heroHeading: ReactNode;
  gradientColors?: [string, string, string, string];
  leftContent: ReactNode;
  rightFooter?: ReactNode;
}

export default function AuthSectionOne({
  title,
  subtitle,
  heroHeading,
  gradientColors = ['#FFFFFF', '#FC7819', '#FC7819', '#FFFFFF'],
  leftContent,
  rightFooter,
}: AuthSectionOneProps) {
  const [c0, c1, c2, c3] = gradientColors;

  return (
    <section className="min-h-screen bg-white p-2.5 sm:p-3 text-black antialiased [font-synthesis:none] overflow-x-clip">
      <div className="grid min-h-[calc(100vh-1.5rem)] gap-3 sm:gap-4 lg:grid-cols-[0.94fr_1.06fr]">
        {/* Left Auth Form Panel */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="min-w-0 flex items-center rounded-2xl border border-black/12 bg-white px-4 py-7 sm:px-10 sm:py-10 lg:px-14 xl:px-16"
        >
          <div className="mx-auto w-full max-w-[480px] min-w-0">
            <div className="mb-6 sm:mb-8">
              <h1 className="text-2xl font-bold tracking-[-0.04em] text-slate-950 sm:text-4xl lg:text-[42px] lg:leading-[1.08]">
                {title}
              </h1>
              <p className="mt-2 text-sm text-black/55 sm:mt-2.5 sm:text-lg">{subtitle}</p>
            </div>

            {leftContent}
          </div>
        </motion.div>

        {/* Right Pure-CSS Mesh Gradient Showcase Panel */}
        <div
          className="relative flex min-h-[210px] sm:min-h-[300px] lg:min-h-0 min-w-0 overflow-hidden rounded-2xl bg-[#0b0d14] p-5 sm:p-10 lg:p-12 text-white"
          style={{
            backgroundImage: [
              `radial-gradient(circle at 18% 18%, ${c1}cc 0%, transparent 52%)`,
              `radial-gradient(circle at 82% 76%, ${c2}b8 0%, transparent 54%)`,
              `radial-gradient(circle at 84% 16%, ${c3}36 0%, transparent 46%)`,
              `radial-gradient(circle at 14% 86%, ${c0}26 0%, transparent 46%)`,
              'linear-gradient(145deg, #090b12 0%, #141926 55%, #090b12 100%)',
            ].join(', '),
          }}
        >
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/35 z-[2]" />

          <div className="relative z-10 flex h-full w-full flex-col justify-between gap-6 sm:gap-8">
            <motion.h2
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1], delay: 0.05 }}
              className="max-w-[540px] pt-1 sm:pt-2 text-2xl font-semibold tracking-[-0.04em] text-white sm:text-4xl lg:pt-8 lg:text-[56px] lg:leading-[1.02]"
            >
              {heroHeading}
            </motion.h2>

            {rightFooter && <div className="w-full">{rightFooter}</div>}
          </div>
        </div>
      </div>
    </section>
  );
}
