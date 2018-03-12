#!/usr/bin/env node
/*
 * Legacy Runtime - v1 prototype boot loop.
 *
 * Written March 2018 against Node 8. No dependencies, no build step.
 * Deliberately flat: modules are booted in manifest order and nothing
 * resolves anything. The registry work in 2020 replaced all of this.
 */

'use strict';

const fs = require('fs');

const STAGES = ['load', 'validate', 'link', 'start'];

function loadManifest(path) {
  let raw;
  try {
    raw = fs.readFileSync(path, 'utf8');
  } catch (err) {
    fail('cannot read manifest: ' + err.message);
  }

  let manifest;
  try {
    manifest = JSON.parse(raw);
  } catch (err) {
    fail('manifest is not valid JSON (' + path + '): ' + err.message);
  }

  if (!manifest || typeof manifest !== 'object') {
    fail('manifest root must be an object');
  }
  if (!Array.isArray(manifest.modules)) {
    fail('manifest.modules must be an array');
  }
  return manifest;
}

function validateModule(mod, index) {
  const where = 'modules[' + index + ']';
  if (typeof mod.id !== 'string' || mod.id.length === 0) {
    fail(where + ': missing id');
  }
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(mod.id)) {
    fail(where + ': id "' + mod.id + '" contains unsupported characters');
  }
  if (typeof mod.entry !== 'string') {
    fail(where + ': missing entry');
  }
  if (mod.entry.charAt(0) !== '.') {
    fail(where + ': entry must be a relative path');
  }
  // version is optional in the prototype; the registry makes it mandatory later
  return {
    id: mod.id,
    entry: mod.entry,
    version: typeof mod.version === 'string' ? mod.version : '0.0.0',
    stage: 'cold',
    hooks: {}
  };
}

function buildTable(manifest) {
  const table = [];
  const seen = Object.create(null);

  manifest.modules.forEach(function (mod, index) {
    const record = validateModule(mod, index);
    if (seen[record.id]) {
      fail('duplicate module id: ' + record.id);
    }
    seen[record.id] = true;
    table.push(record);
  });

  return table;
}

/*
 * Boot loop. Each stage visits every module in table order. Hooks are
 * looked up on the record itself; there is no global dispatch table yet
 * (that is what lifecycle.js experiments with).
 */
function runStages(table, manifest) {
  STAGES.forEach(function (stage) {
    table.forEach(function (record) {
      const hook = record.hooks[stage];
      if (typeof hook === 'function') {
        hook(record, manifest);
      }
      if (stage === 'start') {
        record.stage = 'running';
      } else {
        record.stage = stage + ':ok';
      }
    });
  });
}

function printTable(table) {
  console.log('id                    version    stage');
  console.log('--------------------  ---------  ------------');
  table.forEach(function (record) {
    console.log(
      pad(record.id, 20) + '  ' + pad(record.version, 9) + '  ' + record.stage
    );
  });
}

function pad(value, width) {
  let out = String(value);
  while (out.length < width) out += ' ';
  return out;
}

function fail(message) {
  console.error('prototype: ' + message);
  process.exit(1);
}

function main(argv) {
  if (argv.length < 2) {
    fail('usage: prototype.js <manifest.json>');
  }
  const manifest = loadManifest(argv[0]);
  const table = buildTable(manifest);
  runStages(table, manifest);
  printTable(table);
  console.log('boot: ok (' + table.length + ' modules)');
}

main(process.argv.slice(2));
