// Phase F (B-1/B-2): the hot exam queries use an index (no collection scan)
// on a real MongoDB with the indexes Mongoose builds from the schemas.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { startIntegration, models } from './helpers.js';

let ctx;
before(async () => { ctx = await startIntegration('perf_indexes'); });
after(async () => { await ctx?.stop(); });

const planStages = (plan) => {
  const out = [];
  const walk = (p) => {
    if (!p) return;
    out.push(p.stage);
    if (p.inputStage) walk(p.inputStage);
    (p.inputStages || []).forEach(walk);
    if (p.queryPlan) walk(p.queryPlan);
  };
  walk(plan);
  return out;
};
const winning = async (query) => {
  const e = await query.explain('queryPlanner');
  const qp = (Array.isArray(e) ? e[0] : e).queryPlanner;
  return { stages: planStages(qp.winningPlan), index: JSON.stringify(qp.winningPlan) };
};
const assertIndexed = async (label, query, indexName) => {
  const { stages, index } = await winning(query);
  assert.ok(!stages.includes('COLLSCAN'), `${label}: ${stages.join('<')}`);
  assert.ok(index.includes(indexName), `${label} should use ${indexName}: ${index}`);
};

test('the expected indexes exist in MongoDB', async () => {
  const q = (await models.Question.collection.indexes()).map((i) => i.name);
  const s = (await models.ExamSession.collection.indexes()).map((i) => i.name);
  assert.ok(q.includes('quiz_order'), q.join());
  assert.ok(s.includes('candidate_deployment_status') && s.includes('deployment_status'), s.join());
});

test('hot queries use the new indexes', async () => {
  const quiz = new mongoose.Types.ObjectId();
  const candidate = new mongoose.Types.ObjectId();
  const deployment = new mongoose.Types.ObjectId();
  await assertIndexed('questions of a quiz', models.Question.find({ quiz }), 'quiz_order');
  await assertIndexed('attempt-limit count', models.ExamSession.find({ candidate, examDeployment: deployment }), 'candidate_deployment_status');
  await assertIndexed('attempt history', models.ExamSession.find({ candidate }), 'candidate_deployment_status');
  await assertIndexed('active-session guard',
    models.ExamSession.find({ examDeployment: { $in: [deployment] }, status: 'in_progress' }), 'IXSCAN'); // any index (planner may pick the partial one)
  await assertIndexed('finished sessions of deployments',
    models.ExamSession.find({ examDeployment: { $in: [deployment] }, status: { $in: ['submitted', 'auto_submitted'] } }), 'deployment_status');
});

test('existing behaviour: retakes allowed, two in-progress attempts still refused', async () => {
  const candidate = new mongoose.Types.ObjectId();
  const examDeployment = new mongoose.Types.ObjectId();
  await models.ExamSession.collection.insertMany([
    { candidate, examDeployment, status: 'submitted' },
    { candidate, examDeployment, status: 'submitted' },
    { candidate, examDeployment, status: 'in_progress' },
  ]);
  await assert.rejects(models.ExamSession.collection.insertOne({ candidate, examDeployment, status: 'in_progress' }), { code: 11000 });
  assert.equal(await models.ExamSession.countDocuments({ candidate, examDeployment }), 3);
});
