// index.js
// The list of lessons, in order. Each lesson is a data file (see lesson1.js).

import lesson1 from './lesson1.js';

export const LESSONS = [lesson1];

// Planned lessons (CLAUDE.md, Milestone 3), shown as "coming soon".
export const COMING = [
  { number: 2, title: 'Counting phrases' },
  { number: 3, title: 'Bass swap' },
  { number: 4, title: 'EQ blend' },
  { number: 5, title: 'Filter fade' },
  { number: 6, title: 'Loop the outro' },
  { number: 7, title: 'Echo out' },
];
