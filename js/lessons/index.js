// index.js
// The list of lessons. Each lesson is a data file (see lesson1.js); adding a lesson is
// writing a new file and adding it here.

import lesson1 from './lesson1.js';
import lesson2 from './lesson2.js';
import lesson3 from './lesson3.js';
import lesson4 from './lesson4.js';
import lesson5 from './lesson5.js';
import lesson6 from './lesson6.js';
import lesson7 from './lesson7.js';

export const LESSONS = [lesson1, lesson2, lesson3, lesson4, lesson5, lesson6, lesson7];

// Planned lessons, shown as "soon" on the lesson map (none left for now).
export const COMING = [];
