import type { Money } from "./FundraisingCard";

export type EstimateAmounts = {
  planned: Money;
  per_child: Money;
  per_accompanying_adult: Money;
  per_accompanying_child: Money;
};

export type EstimateItem = EstimateAmounts & {
  id: number;
  title: string;
  division_rule: string;
};

export type FundraisingEstimate = {
  items: EstimateItem[];
  totals: EstimateAmounts;
};
