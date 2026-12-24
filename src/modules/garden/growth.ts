export function stage(value: number): "Blooming" | "Growing" | "Sprout" | "Seed" {
  return value >= 85
    ? "Blooming"
    : value >= 50
      ? "Growing"
      : value >= 25
        ? "Sprout"
        : "Seed";
}
export function growth(current: number, target: number) {
  const growthPercentage = Math.floor(
    (Math.round(current * 1000) * 100) / Math.round(target * 1000),
  );
  return { growthPercentage, growthStage: stage(growthPercentage) };
}
export function award(current: number, target: number, credit: number) {
  const before = Math.round(current * 1000);
  const after = Math.min(Math.round(target * 1000), before + Math.round(credit * 1000));
  return { currentValue: after / 1000, progressAdded: (after - before) / 1000 };
}
