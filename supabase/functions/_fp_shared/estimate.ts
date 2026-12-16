// Launch estimate for the sample pitch. Deliberately simple and shown with its
// assumptions, so nobody mistakes it for a promise.

export type Estimate = {
  label: string;
  price: number;
  followers: number;
  engagement_pct: number | null;
  buyers_low: number;
  buyers_high: number;
  revenue_low: number;
  revenue_high: number;
  assumptions: string[];
};

export function launchEstimate(followersIn: unknown, engagementIn: unknown, priceIn: unknown): Estimate {
  const followers = Math.max(0, Math.round(Number(followersIn) || 0));
  const eng = Number(engagementIn);
  const engagement = Number.isFinite(eng) && eng > 0 ? eng : null;
  const price = Math.max(1, Math.round((Number(priceIn) || 19) * 100) / 100);

  // Base: 0.1%–0.5% of followers buy a first low-priced ebook in launch week.
  let low = 0.001, high = 0.005;
  const assumptions = [
    "Between 0.1% and 0.5% of followers buy a first ebook in launch week.",
    "Based on follower count only; real results depend on the offer, the launch posts and timing.",
  ];
  if (engagement !== null && engagement >= 3) {
    low *= 1.5; high *= 1.5;
    assumptions.push(`Engagement is ${engagement}%, above the usual ~3%, so the range is raised by half.`);
  } else if (engagement !== null && engagement < 1) {
    low *= 0.5; high *= 0.5;
    assumptions.push(`Engagement is ${engagement}%, below 1%, so the range is halved.`);
  }
  const buyersLow = Math.floor(followers * low);
  const buyersHigh = Math.ceil(followers * high);
  return {
    label: "Estimate only. This is not a promise of sales or income.",
    price,
    followers,
    engagement_pct: engagement,
    buyers_low: buyersLow,
    buyers_high: buyersHigh,
    revenue_low: Math.round(buyersLow * price),
    revenue_high: Math.round(buyersHigh * price),
    assumptions,
  };
}
