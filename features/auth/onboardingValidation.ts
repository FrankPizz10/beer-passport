import {
  RegExpMatcher,
  englishDataset,
  englishRecommendedTransformers,
} from "obscenity";

export const ProfanityMatcher = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
});

export function validateProfileFields(username: string, age: string): string {
  if (
    !/^\d+$/.test(age) ||
    Number(age) < 21 ||
    !Number.isSafeInteger(Number(age))
  )
    return "You must be at least 21 years old.";
  if (!username) return "Please enter a username.";
  if (username.length > 16)
    return "Username cannot be longer than 16 characters.";
  if (ProfanityMatcher.hasMatch(username))
    return "Username contains profanity.";
  return "";
}
