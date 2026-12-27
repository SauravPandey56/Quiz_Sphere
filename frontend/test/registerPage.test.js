// Renders the real registration page (real providers, services and API client)
// in jsdom. Only the network layer is replaced.
import test, { after, afterEach, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

const COURSES = [{ _id: 'c1', name: 'B.tech' }, { _id: 'c2', name: 'MCA' }];
const PASSWORD = 'Test#Pass1234';

const dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/register', pretendToBeVisual: true });
dom.window.scrollTo = () => {};
const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
for (const name of ['document', 'navigator', 'localStorage', 'sessionStorage', 'HTMLElement', 'CustomEvent', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  const value = dom.window[name];
  define(name, name.endsWith('AnimationFrame') ? value.bind(dom.window) : value);
}
define('window', dom.window);
define('IS_REACT_ACT_ENVIRONMENT', true);

let vite;
let React;
let createRoot;
let router;
let AppProviders;
let RegisterPage;
let apiClient;
let root;
let requests;
let responses;

before(async () => {
  vite = await createServer({
    root: new URL('..', import.meta.url).pathname.replace(/^\/(?=[A-Za-z]:)/, ''),
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  React = (await import('react')).default;
  ({ createRoot } = await import('react-dom/client'));
  router = await import('react-router-dom');
  AppProviders = (await vite.ssrLoadModule('/src/app/AppProviders.jsx')).default;
  RegisterPage = (await vite.ssrLoadModule('/src/features/auth/pages/RegisterPage.jsx')).default;
  apiClient = (await vite.ssrLoadModule('/src/services/apiClient.js')).default;
  apiClient.defaults.adapter = async (config) => {
    const key = `${config.method.toUpperCase()} ${config.url}`;
    requests.push({ key, body: config.data ? JSON.parse(config.data) : undefined });
    if (!(key in responses)) throw new Error(`No response for ${key}`);
    return { data: responses[key], status: 200, statusText: 'OK', headers: {}, config };
  };
});

after(async () => {
  await vite?.close();
  dom.window.close();
});

beforeEach((t) => {
  t.mock?.method(console, 'error', () => {});
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.className = '';
  requests = [];
  responses = { 'GET /api/courses': COURSES, 'GET /api/settings': [] };
});

afterEach(async () => {
  await React.act(async () => root?.unmount());
  root = undefined;
  document.body.innerHTML = '';
});

const settle = () => React.act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });

const renderPage = async () => {
  const h = React.createElement;
  const container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  await React.act(async () => root.render(
    h(AppProviders, null,
      h(router.MemoryRouter, { initialEntries: ['/register'] },
        h(router.Routes, null,
          h(router.Route, { path: '/register', element: h(RegisterPage) }),
          h(router.Route, { path: '/', element: h('p', null, 'Home page') })))),
  ));
  await settle();
};

const field = (name) => document.querySelector(`[name="${name}"]`);

const fill = (name, value) => React.act(async () => {
  const el = field(name);
  const proto = el.tagName === 'SELECT' ? dom.window.HTMLSelectElement : dom.window.HTMLInputElement;
  Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, value);
  el.dispatchEvent(new dom.window.Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
});

const click = async (el) => {
  await React.act(async () => el.click());
  await settle();
};
const button = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent === text);
const submit = () => click(document.querySelector('form button[type="submit"]'));
const heading = () => document.querySelector('form h2')?.textContent;

const goToAcademicStep = async () => {
  await renderPage();
  await fill('name', 'Test User');
  await fill('email', 'test@example.com');
  await fill('password', PASSWORD);
  await fill('confirmPassword', PASSWORD);
  await submit();
  assert.equal(heading(), 'Academic details', document.body.textContent);
};

const courseOptions = () => [...field('course').options].map((o) => o.textContent);

test('registration page renders, and its theme toggle uses the theme context', async () => {
  await renderPage();
  assert.equal(heading(), 'Your account');
  await click(document.querySelector('[aria-label="Switch to dark theme"]'));
  assert.ok(document.querySelector('[aria-label="Switch to light theme"]'));
  assert.ok(document.documentElement.classList.contains('dark'));
  assert.equal(localStorage.getItem('theme'), 'dark');
});

test('an invalid stored theme falls back to the light look', async () => {
  localStorage.setItem('theme', 'not-a-theme');
  await renderPage();
  assert.equal(heading(), 'Your account');
  assert.ok(document.querySelector('[aria-label="Switch to dark theme"]'));
  assert.equal(document.documentElement.classList.contains('dark'), false);
});

test('academic step opens without crashing and lists the courses', async () => {
  await goToAcademicStep();
  const select = field('course');
  assert.deepEqual(courseOptions(), ['Choose your course', 'B.tech', 'MCA']);
  assert.equal(select.disabled, false);
  assert.equal(document.querySelector(`label[for="${select.id}"]`)?.textContent, 'Course*');
});

test('an empty course list shows the empty state and blocks the step', async () => {
  responses['GET /api/courses'] = [];
  await goToAcademicStep();
  assert.equal(field('course').disabled, true);
  assert.deepEqual(courseOptions(), ['No courses available']);
  assert.match(document.querySelector('[role="status"]').textContent, /No courses are available right now/);
  await submit();
  assert.equal(heading(), 'Academic details');
  assert.equal(field('course').getAttribute('aria-invalid'), 'true');
});

test('a failed course request shows an error, and Retry loads the courses', async () => {
  delete responses['GET /api/courses'];
  await goToAcademicStep();
  assert.match(document.querySelector('[role="alert"]').textContent, /Could not load courses/);
  responses['GET /api/courses'] = COURSES;
  await click(button('Retry'));
  assert.deepEqual(courseOptions(), ['Choose your course', 'B.tech', 'MCA']);
  assert.equal(document.querySelector('[role="alert"]'), null);
});

test('the chosen course is submitted with the registration', async () => {
  responses['POST /api/auth/register'] = { _id: 'u1', name: 'Test User', role: 'candidate', token: 'test-token' };
  await goToAcademicStep();
  await fill('course', 'c2');
  await fill('universityCampus', 'GEU DEHRADUN');
  await fill('branch', 'CSE');
  await fill('section', 'A');
  await submit();
  assert.equal(heading(), 'Contact details');
  await submit();

  const sent = requests.filter((r) => r.key === 'POST /api/auth/register');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].body.course, 'c2');
  assert.equal(sent[0].body.email, 'test@example.com');
  assert.match(document.body.textContent, /Home page/);
});
