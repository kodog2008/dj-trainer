// nav.js: getting around the app. The main page has four views, picked by the address:
//   (nothing) → home: four big choices
//   #learn    → the lesson map
//   #practice → the two decks and the controller drawing
//   #settings → learning the controller, sound output, checklist, MIDI messages
//   #tour     → practice, with the controller tour started
// Each part of the page says which views it shows in (data-views="..."); the CSS hides the rest,
// using <body data-view="...">. Nothing here changes how a feature works, only which part you see.
// (Playground is its own page, playground.html, with the same top bar.)

const VIEWS = ['home', 'learn', 'practice', 'settings'];
const $ = (id) => document.getElementById(id);

// Shows one view. `addToHistory` adds it to the browser's Back button.
export function go(view, addToHistory = true) {
  if (view === 'tour') {
    show('practice', addToHistory);
    // Start the tour, unless it's already running (tour.js listens to this button).
    if ($('tour-bar').hidden) $('tour-start-btn').click();
    markHere('tour');
    return;
  }
  // (#mix?... is a Playground lesson: main.js opens it over the lesson map)
  show(VIEWS.includes(view) ? view : view.startsWith('mix?') ? 'learn' : 'home', addToHistory && !view.startsWith('mix?'));
}

function show(view, addToHistory) {
  document.body.dataset.view = view;
  const hash = view === 'home' ? '' : `#${view}`;
  if (addToHistory && location.hash !== hash) history.pushState(null, '', hash || location.pathname);
  markHere(view);
  window.scrollTo(0, 0);
}

// Lights up the top bar's link for where you are.
function markHere(view) {
  document.querySelectorAll('.topbar [data-go]').forEach((a) => a.classList.toggle('here', a.dataset.go === view));
}

// While the tour runs, the top bar shows "Controller tour"; when it ends, "Practice" again.
new MutationObserver(() => {
  if (document.body.dataset.view === 'practice') markHere($('tour-bar').hidden ? 'practice' : 'tour');
}).observe($('tour-bar'), { attributes: true, attributeFilter: ['hidden'] });

// Links and buttons marked data-go="view" switch views without reloading the page.
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-go]');
  if (!a || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  go(a.dataset.go);
});

// Starting the tour or learning controls happens on the practice screen (it has the drawing).
document.querySelectorAll('.tour-start, .learn-go, #learn-new-btn, #tour-relearn').forEach((b) => {
  b.addEventListener('click', () => { if (document.body.dataset.view !== 'practice') show('practice', true); });
});

// The browser's Back and Forward buttons.
const fromAddress = () => go(location.hash.slice(1) || 'home', false);
window.addEventListener('popstate', fromAddress);
fromAddress();
if (location.hash === '#tour') history.replaceState(null, '', '#practice'); // (a reload won't restart the tour)
