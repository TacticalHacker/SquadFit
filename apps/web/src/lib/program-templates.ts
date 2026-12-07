import type { ProgramInput } from "@calci/shared";

/**
 * Feature 027: a starting point for the admin form (the 30-Day Lean Cut). Everything here is a suggestion; only the
 * checks decide whether a day counts. The admin edits the start date and anything else before saving.
 */
export const LEAN_CUT_TEMPLATE: ProgramInput = {
  name: "30-Day Lean Cut",
  pitch: "Two proper meals and some movement a day. Swap meals freely; showing up is what counts.",
  startDate: "2000-01-01",
  lengthDays: 30,
  checks: { meals: { min: 2 }, moved: true },
  clearDays: 20,
  sections: [
    {
      title: "Meal structure",
      body: "Lunch and dinner: 1 carb + 1 protein or gravy + veg or salad, with an optional side.\nCarb: rice or 2 roti / chapathi.\nProtein: chicken, paneer, eggs, dal or legumes.",
    },
    {
      title: "Weekly rotation (suggested)",
      body: "3 chicken days, 2 paneer days, 2 veg or legume days.\nMore chicken days than that is totally fine.",
    },
    {
      title: "Prep (optional)",
      body: "Batch-cook a gravy and a protein twice a week if it helps. Nothing here is tracked.",
    },
    {
      title: "Move",
      body: "A gym session, any activity, or your step goal counts as moving for the day.",
    },
  ],
  weekFocus: ["Set the routine", "Dial in portions", "Push the lifts", "Finish strong"],
  suggestedTargets: { dailyCalorieTarget: 2050, dailyProteinTarget: 150 },
};
