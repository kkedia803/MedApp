// How a medicine looks and whether to take it with food. The database checks the same lists.

import { strings } from '@/i18n';

export const SHAPES = ['capsule', 'tablet', 'softgel', 'drops'] as const;
export const COLOURS = ['indigo', 'white', 'coral', 'amber', 'green', 'blue'] as const;
export const FOODS = ['before', 'after', 'any'] as const;

export type Shape = (typeof SHAPES)[number];
export type Colour = (typeof COLOURS)[number];
export type Food = (typeof FOODS)[number];

/** All optional: medicines saved before these existed have none. */
export type Look = { shape?: Shape; colour?: Colour; food?: Food };

export const SWATCHES: Record<Colour, string> = {
  indigo: '#4F46C8',
  white: '#ECEBF2',
  coral: '#FF7A6B',
  amber: '#FFC46B',
  green: '#4CC79C',
  blue: '#5AA7E8',
};
/** Said beside a dose; "any time" needs no saying. */
export const foodNote = (food: Food | undefined): string | null =>
  food && food !== 'any' ? strings().form.foodNotes[food] : null;

/** Only the values that are set, from a database row. */
export const lookOf = (row: { shape?: string | null; colour?: string | null; food?: string | null }): Look => ({
  ...(row.shape && { shape: row.shape as Shape }),
  ...(row.colour && { colour: row.colour as Colour }),
  ...(row.food && { food: row.food as Food }),
});
