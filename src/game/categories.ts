import type { Lang } from './types.ts';

const both: Lang[] = ['fa', 'en'];

/** Order shown on the setup screen. Names are in src/i18n. */
export const CATEGORIES: { id: string; langs: Lang[] }[] = [
  { id: 'animals', langs: both },
  { id: 'food', langs: both },
  { id: 'produce', langs: both },
  { id: 'household', langs: both },
  { id: 'everyday', langs: both },
  { id: 'jobs', langs: both },
  { id: 'sports', langs: both },
  { id: 'places', langs: both },
  { id: 'famous', langs: both },
  { id: 'movies', langs: both },
  { id: 'cartoon', langs: both },
  { id: 'fictional', langs: both },
  { id: 'family', langs: both },
  { id: 'life', langs: both },
  { id: 'situations', langs: both },
  { id: 'expressions', langs: both },
  { id: 'behavior', langs: both },
  { id: 'emotions', langs: both },
  { id: 'actions', langs: both },
  { id: 'school', langs: both },
  { id: 'culture', langs: ['fa'] },
  { id: 'holidays', langs: both },
  { id: 'travel', langs: both },
  { id: 'tech', langs: both },
  { id: 'nature', langs: both },
  { id: 'body', langs: both },
  { id: 'funny', langs: both },
  { id: 'challenge', langs: both },
];
