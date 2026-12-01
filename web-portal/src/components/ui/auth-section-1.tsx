import { ReactNode } from 'react';
import { GrainGradient } from '@paper-design/shaders-react';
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
  return (
    <section className="min-h-screen bg-white p-3 text-black antialiased [font-synthesis:none]">
      <div className="grid min-h-[calc(100vh-1.5rem)] gap-4 lg:grid-cols-[0.94fr_1.06fr]">
        {/* Left Auth Form Panel */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 24 }}
          className="flex items-center rounded-2xl border border-black/12 bg-white px-6 py-10 sm:px-10 lg:px-14 xl:px-16"
        >
          <div className="mx-auto w-full max-w-[480px]">
            <div className="mb-8">
              <h1 className="text-3xl font-bold tracking-[-0.04em] text-slate-950 sm:text-4xl lg:text-[42px] lg:leading-[1.08]">
                {title}
              </h1>
              <p className="mt-2.5 text-base text-black/55 sm:text-lg">{subtitle}</p>
            </div>

            {leftContent}
          </div>
        </motion.div>

        {/* Right GrainGradient Shader Showcase Panel */}
        <div className="relative flex min-h-[540px] overflow-hidden rounded-2xl bg-black p-8 text-white sm:p-12 lg:min-h-0">
          <GrainGradient
            speed={0.9}
            scale={1}
            rotation={0}
            offsetX={0}
            offsetY={0}
            softness={0.5}
            intensity={0.5}
            noise={0.25}
            shape="corners"
            frame={2854.5}
            colors={gradientColors}
            colorBack="#00000000"
            className="absolute inset-0 bg-black"
          />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/35 z-[2]" />

          <div className="relative z-10 flex h-full w-full flex-col justify-between gap-8">
            <motion.h2
              initial={{ opacity: 0, y: 20, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ type: 'spring', stiffness: 240, damping: 24, delay: 0.1 }}
              className="max-w-[540px] pt-2 text-4xl font-semibold tracking-[-0.04em] text-white sm:text-5xl lg:pt-8 lg:text-[56px] lg:leading-[1.02]"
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
