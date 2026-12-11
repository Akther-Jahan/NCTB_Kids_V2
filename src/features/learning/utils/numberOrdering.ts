import { normalizeDigits } from "../../../utils/normalizeDigits";

type Item = { label?: string; target: string };

// Only recognized numeric ordering lessons are upgraded; other drag games stay unchanged.
export function getNumberOrdering(prompt: string, items: readonly Item[]) {
  const text = prompt.normalize("NFC").replace(/\s+/g, " ");
  const descending = /বড় থেকে ছোট|বড় থেকে ছোট|largest to smallest|descending/i.test(text);
  const ascending = /ছোট থেকে বড়|ছোট থেকে বড়|smallest to largest|ascending/i.test(text);
  if (descending === ascending || items.length < 2) return null;
  const values = items.map(item => normalizeDigits(item.label?.trim() ?? ""));
  if (!values.every(value => /^\d+$/.test(value))) return null;
  const numbers = values.map(Number);
  if (!numbers.every(Number.isSafeInteger) || new Set(numbers).size !== numbers.length) return null;
  return { numbers, expected: [...numbers].sort((a,b) => descending ? b-a : a-b), descending };
}

export function shuffleOrdering(numbers: readonly number[], expected: readonly number[], random = Math.random) {
  const bank = [...numbers];
  for (let i = bank.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [bank[i], bank[j]] = [bank[j], bank[i]];
  }
  if (bank.every((n,i) => n === expected[i])) [bank[0], bank[1]] = [bank[1], bank[0]];
  return bank;
}

export function isCorrectOrdering(order: readonly number[], expected: readonly number[]) {
  return order.length === expected.length && order.every((n,i) => n === expected[i]);
}
