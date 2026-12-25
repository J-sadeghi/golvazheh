import fa, { type Strings } from './fa.ts';
import en from './en.ts';
import type { Lang } from '../game/types.ts';

export type { Strings };
export const TEXT: Record<Lang, Strings> = { fa, en };

const digits = '۰۱۲۳۴۵۶۷۸۹';
export const toPersianDigits = (s: string): string => s.replace(/\d/g, (d) => digits[+d]);
/** Reads a number typed with Latin, Persian or Arabic digits. */
export const parseNumber = (s: string): number => Number(s
  .replace(/[۰-۹]/g, (d) => String(digits.indexOf(d)))
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/\D/g, ''));

/** Fills "{n}" placeholders. */
export const fill = (text: string, vars: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
