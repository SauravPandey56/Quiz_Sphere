import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRouter } from 'react-router';
import {
  UNSAVED_CHANGES_MESSAGE,
  resolveBlockedNavigation,
  shouldBlockBuilderNavigation,
} from '../src/features/exam/utils/unsavedChangesGuard.js';

const BUILDER = '/quizzes/abc/builder';
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

// Drives a real React Router data router (the same engine createBrowserRouter
// uses) with the production guard functions, mirroring QuestionBuilderPage:
// useBlocker(fn) + an effect that resolves the blocked navigation via confirm.
const setup = ({ entries = ['/', BUILDER], index = 1, dirty = true } = {}) => {
  const router = createMemoryRouter(
    [
      { path: '/', element: null },
      { path: '/quizzes/:quizId/builder', element: null },
      { path: '/other', element: null },
    ],
    { initialEntries: entries, initialIndex: index }
  );
  const state = { isDirty: dirty, bypass: false };
  const confirms = [];
  let answer = false;

  router.getBlocker('builder', ({ currentLocation, nextLocation }) =>
    shouldBlockBuilderNavigation({
      isDirty: state.isDirty,
      bypass: state.bypass,
      currentLocation,
      nextLocation,
    })
  );

  router.subscribe((routerState) => {
    const blocker = routerState.blockers.get('builder');
    if (blocker?.state !== 'blocked') return;
    resolveBlockedNavigation(blocker, (msg) => {
      confirms.push(msg);
      return answer;
    });
  });

  return {
    router,
    state,
    confirms,
    setAnswer: (value) => {
      answer = value;
    },
    path: () => router.state.location.pathname,
    blockerState: () => router.state.blockers.get('builder')?.state ?? 'unblocked',
  };
};

describe('D-1: unsaved Question Builder changes vs router navigation', () => {
  it('browser Back with dirty state + Cancel keeps the user on the builder', async () => {
    const t = setup();
    t.setAnswer(false);
    await t.router.navigate(-1);
    await settle();
    assert.equal(t.path(), BUILDER);
    assert.deepEqual(t.confirms, [UNSAVED_CHANGES_MESSAGE]);
    assert.equal(t.blockerState(), 'unblocked');
  });

  it('browser Back with dirty state + Confirm leaves the builder', async () => {
    const t = setup();
    t.setAnswer(true);
    await t.router.navigate(-1);
    await settle();
    assert.equal(t.path(), '/');
    assert.equal(t.confirms.length, 1);
  });

  it('browser Forward with dirty state is blocked and honours Cancel/Confirm', async () => {
    const t = setup({ entries: ['/', BUILDER, '/other'], index: 1 });
    t.setAnswer(false);
    await t.router.navigate(1);
    await settle();
    assert.equal(t.path(), BUILDER);
    assert.equal(t.confirms.length, 1);

    t.setAnswer(true);
    await t.router.navigate(1);
    await settle();
    assert.equal(t.path(), '/other');
    assert.equal(t.confirms.length, 2);
  });

  it('asks again (exactly once) on a second Back after Cancel — no loop, no duplicate dialog', async () => {
    const t = setup();
    t.setAnswer(false);
    await t.router.navigate(-1);
    await settle();
    await t.router.navigate(-1);
    await settle();
    assert.equal(t.path(), BUILDER);
    assert.equal(t.confirms.length, 2);
  });

  it('in-app navigation with dirty state is blocked unless already confirmed in-app', async () => {
    const t = setup();
    t.setAnswer(false);
    await t.router.navigate('/');
    await settle();
    assert.equal(t.path(), BUILDER);
    assert.equal(t.confirms.length, 1);

    // "Back to Dashboard" already asked via handleRequestClose -> bypass
    t.state.bypass = true;
    await t.router.navigate('/');
    await settle();
    assert.equal(t.path(), '/');
    assert.equal(t.confirms.length, 1, 'no second dialog after in-app confirmation');
  });

  it('does not warn after saving (clean state) on Back, Forward or push', async () => {
    const t = setup({ entries: ['/', BUILDER, '/other'], index: 1, dirty: false });
    await t.router.navigate(1);
    await settle();
    assert.equal(t.path(), '/other');
    await t.router.navigate(-1);
    await settle();
    await t.router.navigate(-1);
    await settle();
    assert.equal(t.path(), '/');
    assert.equal(t.confirms.length, 0);
  });

  it('does not block navigation that stays on the same builder URL', () => {
    const loc = { pathname: BUILDER, search: '' };
    assert.equal(
      shouldBlockBuilderNavigation({ isDirty: true, currentLocation: loc, nextLocation: { ...loc } }),
      false
    );
    assert.equal(
      shouldBlockBuilderNavigation({
        isDirty: true,
        currentLocation: loc,
        nextLocation: { pathname: BUILDER, search: '?q=2' },
      }),
      true
    );
  });

  it('resolveBlockedNavigation ignores non-blocked blockers', () => {
    let calls = 0;
    const result = resolveBlockedNavigation({ state: 'unblocked' }, () => {
      calls += 1;
      return true;
    });
    assert.equal(result, null);
    assert.equal(calls, 0);
  });
});
