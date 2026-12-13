import './styles.css';

document.documentElement.classList.add('js');

/* ------------------------------------------------------------------ */
/* App links — dev servers run separately; the built app is served by  */
/* the API at /app. Keep production links same-origin.                 */
/* ------------------------------------------------------------------ */
const isDevSite = ['4321', '4322'].includes(window.location.port);
document.querySelectorAll('.app-link').forEach((link) => {
  const href = link.getAttribute('href');
  if (!href || !href.startsWith('/app')) return;
  link.setAttribute(
    'href',
    isDevSite ? `http://localhost:5173${href.slice(4) || '/'}` : href,
  );
});

/* ------------------------------------------------------------------ */
/* Mobile menu                                                         */
/* ------------------------------------------------------------------ */
const menu = document.getElementById('mobile-menu');
const menuToggle = document.getElementById('menu-toggle');
const menuClose = document.getElementById('menu-close');

function setMenu(open) {
  if (!menu || !menuToggle) return;
  menu.hidden = !open;
  menu.classList.toggle('is-open', open);
  menuToggle.setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('menu-open', open);
}

menuToggle?.addEventListener('click', () => setMenu(true));
menuClose?.addEventListener('click', () => setMenu(false));
menu?.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => setMenu(false)));
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setMenu(false);
});

/* ------------------------------------------------------------------ */
/* Scroll reveal                                                       */
/* ------------------------------------------------------------------ */
const revealables = [...document.querySelectorAll('.reveal')];
revealables.forEach((element, index) => {
  element.style.setProperty('--reveal-delay', `${Math.min((index % 3) * 70, 140)}ms`);
});

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      });
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  revealables.forEach((element) => observer.observe(element));
} else {
  revealables.forEach((element) => element.classList.add('is-revealed'));
}

/* ------------------------------------------------------------------ */
/* Interactive Clerk demo                                              */
/* ------------------------------------------------------------------ */
const scenarios = {
  capture: {
    label: 'capture',
    command: 'Scrape https://www.blaze.ai and build the brand kit.',
    steps: [
      ['Reading the page', 'HTTP 200 · 48 KB'],
      ['Keeping the palette and type', '7 colors · 3 faces'],
      ['Naming the honest gaps', '6 open questions'],
      ['Writing the folder', 'brand.json · layer 4'],
    ],
    title: 'Blaze brand kit',
    tag: '78% complete',
    body: 'Palette, type, offers, proof, and six honest gaps. Ready to finish with the founder.',
    chips: ['7 colors', '3 typefaces', 'brand.json'],
  },
  deck: {
    label: 'deck',
    command: 'Make a 10-slide brand deck for a prospective client.',
    steps: [
      ['Reading brand.json', 'kit at 78%'],
      ['Choosing the arc', 'idea · offer · proof'],
      ['Writing in the brand’s voice', 'direct, warm, no filler'],
      ['Rendering the deck', 'HTML + PPTX + MD'],
    ],
    title: 'Blaze — brand deck',
    tag: '10 slides',
    body: 'A real presentation with editable text, a PPTX handoff, and the outline in markdown.',
    chips: ['HTML', 'PPTX', 'markdown'],
  },
  proposal: {
    label: 'proposal',
    command: 'Draft a retainer proposal for a new brand client.',
    steps: [
      ['Reading the offer and proof', '4 offers · 5 receipts'],
      ['Setting the scope', 'one clear engagement'],
      ['Naming the next step', 'no invented pricing'],
      ['Rendering the one-pager', 'markdown + print HTML'],
    ],
    title: 'Retainer proposal',
    tag: 'one page',
    body: 'A branded proposal with a clear scope, the proof behind it, and a next step that can be sent today.',
    chips: ['markdown', 'print PDF', 'branded'],
  },
};

const commandEl = document.getElementById('demo-command');
const stepsEl = document.getElementById('demo-steps');
const resultEl = document.getElementById('demo-result');
const resultTitle = document.getElementById('demo-result-title');
const resultTag = document.getElementById('demo-result-tag');
const resultBody = document.getElementById('demo-result-body');
const resultChips = document.getElementById('demo-result-chips');
const scenarioLabel = document.getElementById('demo-scenario-label');
const runButton = document.getElementById('demo-run');
const scenarioButtons = [...document.querySelectorAll('[data-scenario]')];
const stepItems = stepsEl ? [...stepsEl.querySelectorAll('li')] : [];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let activeScenario = 'capture';
let runToken = 0;
let hasAutoRun = false;

function setScenario(name, { reset = true } = {}) {
  const scenario = scenarios[name];
  if (!scenario) return;
  activeScenario = name;
  if (scenarioLabel) scenarioLabel.textContent = scenario.label;
  if (commandEl) commandEl.textContent = scenario.command;
  scenarioButtons.forEach((button) => {
    const selected = button.dataset.scenario === name;
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  if (reset) {
    runToken += 1;
    stepItems.forEach((item) => {
      item.classList.remove('is-active', 'is-done');
      const state = item.querySelector('.step-state');
      if (state) state.textContent = 'queued';
    });
    const texts = scenario.steps.map((step) => step[0]);
    stepItems.forEach((item, index) => {
      const text = item.querySelector('.step-text');
      if (text) text.textContent = texts[index] ?? text.textContent;
    });
    resultEl?.classList.remove('is-visible');
    if (runButton) {
      runButton.disabled = false;
      const label = runButton.querySelector('span');
      if (label) label.textContent = 'Run the job';
    }
  }
}

function typeCommand(text, token) {
  if (!commandEl || reducedMotion) {
    if (commandEl) commandEl.textContent = text;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let index = 0;
    commandEl.textContent = '';
    const tick = () => {
      if (token !== runToken) return resolve();
      index += 1;
      commandEl.textContent = text.slice(0, index);
      if (index < text.length) {
        window.setTimeout(tick, 16 + Math.random() * 22);
      } else {
        window.setTimeout(resolve, 160);
      }
    };
    window.setTimeout(tick, 120);
  });
}

function wait(ms, token) {
  if (reducedMotion) return Promise.resolve(token === runToken);
  return new Promise((resolve) => {
    window.setTimeout(() => resolve(token === runToken), ms);
  });
}

async function runDemo() {
  const scenario = scenarios[activeScenario];
  if (!scenario || !runButton) return;
  const token = ++runToken;
  runButton.disabled = true;
  const buttonLabel = runButton.querySelector('span');
  if (buttonLabel) buttonLabel.textContent = 'Clerk is working';
  resultEl?.classList.remove('is-visible');

  stepItems.forEach((item) => {
    item.classList.remove('is-active', 'is-done');
    const state = item.querySelector('.step-state');
    if (state) state.textContent = 'queued';
  });

  await typeCommand(scenario.command, token);
  if (token !== runToken) return;

  for (let index = 0; index < scenario.steps.length; index += 1) {
    if (token !== runToken) return;
    const item = stepItems[index];
    if (!item) continue;
    item.classList.add('is-active');
    const state = item.querySelector('.step-state');
    if (state) state.textContent = 'working';
    const ok = await wait(reducedMotion ? 0 : 560 + Math.random() * 260, token);
    if (!ok) return;
    item.classList.remove('is-active');
    item.classList.add('is-done');
    if (state) state.textContent = scenario.steps[index][1];
  }

  if (token !== runToken) return;
  if (resultTitle) resultTitle.textContent = scenario.title;
  if (resultTag) resultTag.textContent = scenario.tag;
  if (resultBody) resultBody.textContent = scenario.body;
  if (resultChips) {
    resultChips.innerHTML = scenario.chips.map((chip) => `<span class="result-chip">${chip}</span>`).join('');
  }
  resultEl?.classList.add('is-visible');
  if (buttonLabel) buttonLabel.textContent = 'Run it again';
  runButton.disabled = false;
}

runButton?.addEventListener('click', runDemo);
scenarioButtons.forEach((button) => {
  button.addEventListener('click', () => {
    setScenario(button.dataset.scenario ?? 'capture');
    // Switching tabs cancels an in-flight run but keeps the user in control.
  });
});

setScenario('capture', { reset: false });

if ('IntersectionObserver' in window) {
  const demoObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && !hasAutoRun) {
          hasAutoRun = true;
          window.setTimeout(() => {
            if (!runButton?.disabled) runDemo();
          }, 500);
          demoObserver.disconnect();
        }
      });
    },
    { threshold: 0.35 },
  );
  const demoSection = document.getElementById('demo');
  if (demoSection) demoObserver.observe(demoSection);
}

const clock = document.getElementById('demo-clock');
if (clock) {
  let seconds = 12;
  window.setInterval(() => {
    seconds += 1;
    clock.textContent = `00:00:${String(seconds % 60).padStart(2, '0')}`;
  }, 1000);
}

/* ------------------------------------------------------------------ */
/* Deck carousel                                                       */
/* ------------------------------------------------------------------ */
const slides = [...document.querySelectorAll('.deck-slide')];
const dots = [...document.querySelectorAll('.deck-dot')];
const deckCount = document.getElementById('deck-count');
const deckViewport = document.getElementById('deck-viewport');
let slideIndex = 0;

function showSlide(nextIndex) {
  if (!slides.length) return;
  slideIndex = (nextIndex + slides.length) % slides.length;
  slides.forEach((slide, index) => slide.classList.toggle('is-active', index === slideIndex));
  dots.forEach((dot, index) => dot.classList.toggle('is-active', index === slideIndex));
  if (deckCount) deckCount.textContent = `${String(slideIndex + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`;
}

document.getElementById('deck-prev')?.addEventListener('click', () => showSlide(slideIndex - 1));
document.getElementById('deck-next')?.addEventListener('click', () => showSlide(slideIndex + 1));
dots.forEach((dot, index) => dot.addEventListener('click', () => showSlide(index)));

deckViewport?.setAttribute('tabindex', '0');
deckViewport?.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowRight') {
    event.preventDefault();
    showSlide(slideIndex + 1);
  }
  if (event.key === 'ArrowLeft') {
    event.preventDefault();
    showSlide(slideIndex - 1);
  }
});

// Touch swipe on the deck.
let touchStartX = 0;
deckViewport?.addEventListener(
  'touchstart',
  (event) => {
    touchStartX = event.changedTouches[0]?.clientX ?? 0;
  },
  { passive: true },
);
deckViewport?.addEventListener(
  'touchend',
  (event) => {
    const delta = (event.changedTouches[0]?.clientX ?? 0) - touchStartX;
    if (Math.abs(delta) > 40) showSlide(slideIndex + (delta < 0 ? 1 : -1));
  },
  { passive: true },
);

/* ------------------------------------------------------------------ */
/* FAQ — one open at a time                                            */
/* ------------------------------------------------------------------ */
const faqItems = [...document.querySelectorAll('.faq-list details')];
faqItems.forEach((item) => {
  item.addEventListener('toggle', () => {
    if (!item.open) return;
    faqItems.forEach((other) => {
      if (other !== item) other.open = false;
    });
  });
});

// Links such as "Read the deploy notes" point at a collapsed FAQ item.
// Open the target before scrolling so the answer is actually visible.
function revealHashDetails() {
  if (!location.hash) return;
  const target = document.getElementById(location.hash.slice(1));
  if (!(target instanceof HTMLDetailsElement)) return;
  target.open = true;
  target.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
window.addEventListener('hashchange', revealHashDetails);
window.requestAnimationFrame(revealHashDetails);
