import type { Goal } from "@/modules/garden/service";
export function appearance(goal: Goal) {
  const { stage, plant } = goal;
  const image = {
    Seed: "seed",
    Sprout: "sprout",
    Growing: "sprout",
    Developing: plant,
    Blooming: plant,
  }[stage];
  return {
    src: "/images/plants/" + image + ".webp",
    size: { Seed: 0.56, Sprout: 0.67, Growing: 0.86, Developing: 0.91, Blooming: 1 }[
      stage
    ],
    label: {
      Seed: "Seed",
      Sprout: "Small sprout",
      Growing: "Growing plant",
      Developing: "Developing flower",
      Blooming: "Fully blooming flower",
    }[stage],
  };
}
export function days(goal: Goal) {
  return goal.completedDays + "/" + goal.durationDays + " days";
}
