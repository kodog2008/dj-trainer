// index.js
// The list of lessons. Each lesson is a data file (see lesson1.js); adding a lesson is
// writing a new file and adding it here.

import lesson1 from './lesson1.js';
import lesson3 from './lesson3.js';

export const LESSONS = [lesson1, lesson3];

// Planned lessons (CLAUDE.md, Milestone 3), shown as "soon".
export const COMING = [
  { number: 2, title: 'Counting phrases' },
  { number: 4, title: 'EQ blend' },
  { number: 5, title: 'Filter fade' },
  { number: 6, title: 'Loop the outro' },
  { number: 7, title: 'Echo out' },
];
