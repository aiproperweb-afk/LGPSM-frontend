// The food of a guest on a card that prints it (the Rotary card): the Excel column "Food", whose cells say Veg, Non-Veg or None.
// The same reading as the server's (utils/foodType.ts there), so the preview shows what will be imported.
export type FoodType = "VEG" | "NON_VEG" | "NONE";
export const FOOD_OPTIONS: { value: FoodType; label: string }[] = [
  { value: "VEG", label: "Veg" },
  { value: "NON_VEG", label: "Non-Veg" },
  { value: "NONE", label: "None" },
];

/** A heading that means the food column: "Food", "Meal", "Diet", "Food Preference", "Veg / Non-Veg", "Food Type" ... */
export const isFoodHeader = (heading: string): boolean => /\b(food|meal|meals|diet|dietary|veg|vegetarian|nonveg|non-veg|cuisine)\b/i.test(String(heading).replace(/[_/]/g, " "));

export function parseFoodType(raw: unknown): FoodType | null {
  const t = String(raw ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (!t) return null;
  if (["veg", "vegetarian", "green"].includes(t)) return "VEG";
  if (["nonveg", "nonvegetarian", "nv", "red", "meat"].includes(t)) return "NON_VEG";
  if (["none", "no", "na", "nil", "white"].includes(t)) return "NONE";
  return null;
}

export const foodProblem = (text: string): string | null => (parseFoodType(text) ? null : text ? `Invalid Food '${text}' (write Veg, Non-Veg or None)` : "Food is required (Veg, Non-Veg or None)");
