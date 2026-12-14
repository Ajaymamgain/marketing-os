// Percentage weights for the product example. Live scores always come from the scoring service.
export const sampleWeights = [35, 40, 25];
export function sampleScore(
  fit: number,
  intent: number,
  coverage: number,
  weights = sampleWeights,
) {
  const total = weights.reduce((sum, w) => sum + w, 0);
  return total
    ? Math.round(
        ((fit * weights[0] + intent * weights[1] + coverage * weights[2]) *
          10) /
          total,
      ) / 10
    : 0;
}
