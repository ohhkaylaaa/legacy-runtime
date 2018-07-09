/*
 * Legacy Runtime - lifecycle stage constants and hook dispatch.
 *
 * July 2018 experiment. Extracted from prototype.js so that stages can be
 * referenced by name instead of by position in the STAGES array.
 *
 * Open question (see NOTES.md): should stages be fixed, or should the
 * manifest be able to declare its own? Left undecided here on purpose -
 * nothing outside this file depends on the stage names yet.
 */

'use strict';

/*
 * Canonical stage order. Do not reorder without updating every consumer -
 * prototype.js assumes link always precedes start.
 */
const STAGE = {
  LOAD: 'load',
  VALIDATE: 'validate',
  LINK: 'link',
  START: 'start'
};

const STAGE_ORDER = [
  STAGE.LOAD,
  STAGE.VALIDATE,
  STAGE.LINK,
  STAGE.START
];

/*
 * Dispatch a hook to a module record. Hooks are plain functions stored on
 * the record under `hooks.<stage>`. Returning a rejected promise (or
 * throwing) aborts the stage for every module - there is no per-module
 * isolation in the prototype.
 */
function dispatch(record, stage, payload) {
  if (STAGE_ORDER.indexOf(stage) === -1) {
    throw new Error('unknown lifecycle stage: ' + stage);
  }
  const hook = record.hooks && record.hooks[stage];
  if (typeof hook !== 'function') {
    return { stage: stage, id: record.id, status: 'skipped' };
  }
  try {
    hook(record, payload);
    return { stage: stage, id: record.id, status: 'ok' };
  } catch (err) {
    return { stage: stage, id: record.id, status: 'failed', error: err.message };
  }
}

/*
 * Run every stage against every record. Returns the dispatch log; the
 * caller decides whether failures are fatal.
 */
function runLifecycle(records, payload) {
  const log = [];
  STAGE_ORDER.forEach(function (stage) {
    records.forEach(function (record) {
      log.push(dispatch(record, stage, payload));
    });
  });
  return log;
}

module.exports = {
  STAGE: STAGE,
  STAGE_ORDER: STAGE_ORDER,
  dispatch: dispatch,
  runLifecycle: runLifecycle
};
