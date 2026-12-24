import Image from "next/image";
import { motion, useReducedMotion } from "motion/react";
import { BookOpen, Dumbbell, Globe, Laptop } from "lucide-react";
import type { Goal, Garden } from "@/modules/garden/service";

const icons = { aster: Dumbbell, lotus: BookOpen, daisy: Laptop, tulip: Globe };

function Watering({ size }: { size: number }) {
  return (
    <motion.div
      className="watering"
      style={{ bottom: "calc(" + size * 100 + "% + 50px)" }}
      initial={{ opacity: 0, y: -25 }}
      animate={{ opacity: [0, 1, 1, 0], y: 0 }}
      transition={{ duration: 2, times: [0, 0.15, 0.82, 1] }}
    >
      <motion.svg
        viewBox="0 0 140 106"
        animate={{ rotate: [0, -28, -28, 0] }}
        transition={{ duration: 2 }}
        style={{ transformOrigin: "8% 70%" }}
      >
        <defs>
          <linearGradient id="olive">
            <stop stopColor="#51572c" />
            <stop offset=".55" stopColor="#b5b465" />
            <stop offset="1" stopColor="#74773a" />
          </linearGradient>
        </defs>
        <g fill="url(#olive)" stroke="#e4ba60" strokeWidth="3">
          <path
            d="M65 37C50 -8 119 -7 108 48M110 42Q153 38 115 83"
            fill="none"
            strokeWidth="7"
          />
          <path d="M65 94L16 77L17 70L68 78M18 74L6 63L3 86Z" />
          <rect x="59" y="37" width="60" height="62" rx="6" />
          <ellipse cx="89" cy="38" rx="30" ry="6" fill="#575233" />
        </g>
        <text x="75" y="80" fill="#ffc6aa" fontSize="32">
          ✿
        </text>
      </motion.svg>
      {Array.from({ length: 18 }, (_, i) => (
        <motion.i
          key={i}
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 0], x: [0, -12, -25 + i * 2], y: [0, 30, 90] }}
          transition={{ delay: 0.32 + i * 0.055, duration: 0.63 }}
        />
      ))}
    </motion.div>
  );
}

function GardenPlant({
  goal,
  value,
  watering,
  open,
}: {
  goal: Goal;
  value: number;
  watering: boolean;
  open: () => void;
}) {
  const Icon = icons[goal.plant];
  const reduced = useReducedMotion();
  const phase = goal.stage;
  const size = { Seed: 0.6, Sprout: 0.74, Growing: 0.84, Blooming: 1 }[phase];
  return (
    <button
      id={"plant-" + goal.plantId}
      className={"plant slot-" + goal.x + (watering && !reduced ? " receiving" : "")}
      style={{ left: goal.x + "%", top: goal.y + "%" }}
      aria-label={goal.name + ", " + value + "%, " + phase}
      onClick={open}
    >
      <motion.div
        className="stem"
        whileHover={{ scale: reduced ? size : size * 1.05 }}
        animate={{ scale: size }}
        transition={{ duration: 0.7, delay: watering ? 0.85 : 0 }}
      >
        <motion.div
          className="relative h-full"
          animate={
            watering && !reduced
              ? { rotate: [0, 0, -5, 4, -2, 0], scale: [1, 1, 1.13, 1] }
              : { rotate: 0, scale: 1 }
          }
          transition={{ duration: 2 }}
        >
          <motion.div
            className="absolute inset-0 origin-bottom"
            key={phase}
            initial={watering && !reduced ? { scale: 0.65, opacity: 0.7 } : false}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.65, duration: 0.7 }}
          >
            <Image
              src={
                "/images/plants/" +
                (phase === "Seed" ? "seed" : phase === "Sprout" ? "sprout" : goal.plant) +
                ".webp"
              }
              alt=""
              fill
              unoptimized
              className="object-contain object-bottom"
            />
          </motion.div>
        </motion.div>
      </motion.div>
      <span className="tag glass" style={{ bottom: size * 100 + "%" }}>
        <Icon size={21} />
        <span>
          {goal.name}
          <small>{value}%</small>
        </span>
        <span className="track">
          <span style={{ width: value + "%" }} />
        </span>
      </span>
      {watering && !reduced && (
        <>
          <Watering size={size} />
          {Array.from({ length: 12 }, (_, i) => (
            <motion.span
              key={i}
              className="spark"
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 1, 0], x: Math.sin(i * 8) * 78, y: -30 - i * 13 }}
              transition={{ delay: 0.65 + i * 0.07, duration: 1 }}
            >
              ✦
            </motion.span>
          ))}
        </>
      )}
    </button>
  );
}

export function Scene({
  garden,
  active,
  select,
}: {
  garden: Garden;
  active?: string;
  select: (g: Goal) => void;
}) {
  const reduced = useReducedMotion();
  return (
    <section aria-label="Goal plants" className="scene">
      <Image src="/images/garden/meadow.webp" alt="" fill unoptimized priority />
      <motion.span
        aria-hidden
        className="butterfly"
        animate={
          reduced ? {} : { x: [0, 32, 15, 0], y: [0, -19, 6, 0], rotate: [-20, 12, -20] }
        }
        transition={{ duration: 8, repeat: Infinity }}
      >
        <svg
          width="42"
          viewBox="0 0 50 44"
          fill="#f7af43"
          stroke="#603019"
          strokeWidth="2"
        >
          <path d="M25 28C-5 31 1 6 4 5Q13 2 25 26Q35 -3 46 3C52 11 47 24 26 28C48 20 41 45 29 37L25 31C15 49 -2 30 25 28Z" />
          <path d="M25 30Q25 17 20 14M25 27L29 13" fill="none" />
          <path d="M6 10L10 18M44 8L41 15" stroke="#fff7cf" strokeWidth="3" />
        </svg>
      </motion.span>
      {garden.goals.map((g) => (
        <GardenPlant
          key={g.plantId}
          goal={g}
          value={g.progress}
          watering={active === g.plantId}
          open={() => select(g)}
        />
      ))}
    </section>
  );
}
