import test from 'node:test';
import assert from 'node:assert/strict';

import Feedback from '../src/modules/feedback/feedback.model.js';
import { submitFeedback } from '../src/modules/feedback/feedback.controller.js';
import feedbackRoutes from '../src/modules/feedback/feedback.routes.js';

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    }
  };
}

test('ISS-07: feedbackRoutes mounts POST /feedback and not plural /feedbacks', () => {
  const routes = feedbackRoutes.stack
    .filter(layer => layer.route)
    .map(layer => ({
      path: layer.route.path,
      methods: Object.keys(layer.route.methods)
    }));

  const hasFeedbackPost = routes.some(r => r.path === '/feedback' && r.methods.includes('post'));
  const hasFeedbacksPost = routes.some(r => r.path === '/feedbacks');

  assert.equal(hasFeedbackPost, true, 'POST /feedback must exist');
  assert.equal(hasFeedbacksPost, false, 'POST /feedbacks must NOT exist');
});

test('ISS-07: submitFeedback succeeds with 201 for authenticated user payload', async () => {
  const origCreate = Feedback.create;
  try {
    let createdDoc = null;
    Feedback.create = async (data) => {
      createdDoc = { _id: 'fb123', ...data };
      return createdDoc;
    };

    const req = {
      body: {
        name: 'Dr. John Doe',
        email: 'john@example.com',
        message: 'Great testing platform!'
      }
    };
    const res = mockRes();

    await submitFeedback(req, res);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.feedback.name, 'Dr. John Doe');
    assert.equal(res.body.feedback.email, 'john@example.com');
    assert.equal(res.body.feedback.message, 'Great testing platform!');
  } finally {
    Feedback.create = origCreate;
  }
});

test('ISS-07: submitFeedback succeeds with 201 for guest submission with fallback name', async () => {
  const origCreate = Feedback.create;
  try {
    let createdDoc = null;
    Feedback.create = async (data) => {
      createdDoc = { _id: 'fb124', ...data };
      return createdDoc;
    };

    // Payload as constructed by Footer.jsx for unauthenticated visitor
    const req = {
      body: {
        name: 'Website Visitor',
        email: 'visitor@gmail.com',
        message: 'Found an issue with timer display.'
      }
    };
    const res = mockRes();

    await submitFeedback(req, res);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.feedback.name, 'Website Visitor');
    assert.equal(res.body.feedback.email, 'visitor@gmail.com');
  } finally {
    Feedback.create = origCreate;
  }
});

test('ISS-07: submitFeedback rejects requests with missing required fields (400)', async () => {
  // Missing name
  const res1 = mockRes();
  await submitFeedback({ body: { email: 'test@example.com', message: 'Hello' } }, res1);
  assert.equal(res1.statusCode, 400);

  // Missing email
  const res2 = mockRes();
  await submitFeedback({ body: { name: 'Visitor', message: 'Hello' } }, res2);
  assert.equal(res2.statusCode, 400);

  // Missing message
  const res3 = mockRes();
  await submitFeedback({ body: { name: 'Visitor', email: 'test@example.com' } }, res3);
  assert.equal(res3.statusCode, 400);
});
