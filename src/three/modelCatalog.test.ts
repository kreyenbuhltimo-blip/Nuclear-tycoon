import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUNDLED_CAD_CATALOG,
  computeNormalizedTransform,
  DEFAULT_SLOT_ASSIGNMENTS,
  detectModelFormat,
  MODEL_SLOTS,
  parseExternalModelUrl,
  REACTOR_CORE_STL_URLS,
  type ModelSlotId,
} from './modelCatalog';

test('detectModelFormat detects stl, 3mf, obj, glb, gltf case-insensitively with query strings', () => {
  assert.equal(detectModelFormat('cooling_tower.STL'), 'stl');
  assert.equal(detectModelFormat('/models/reactor.3mf?download=1#part'), '3mf');
  assert.equal(detectModelFormat('https://files.printables.com/abc/turbine.obj'), 'obj');
  assert.equal(detectModelFormat('vessel.glb'), 'glb');
  assert.equal(detectModelFormat('plant.gltf'), 'gltf');
  assert.equal(detectModelFormat('readme.txt'), null);
});

test('parseExternalModelUrl handles Printables project pages and allowlisted CDN files safely', () => {
  const page = parseExternalModelUrl('https://www.printables.com/model/312803-nuclear-power-plant-cooling-tower');
  assert.equal(page.kind, 'printables_model_page');
  assert.equal(page.printablesId, '312803');
  assert.equal(page.printablesSlug, 'nuclear-power-plant-cooling-tower');

  const direct = parseExternalModelUrl('https://files.printables.com/media/prints/312803/stls/tower.stl');
  assert.equal(direct.kind, 'direct_file');
  assert.equal(direct.format, 'stl');

  const blockedHttp = parseExternalModelUrl('http://files.printables.com/test.stl');
  assert.equal(blockedHttp.kind, 'invalid');

  const blockedLocalhost = parseExternalModelUrl('https://127.0.0.1/model.stl');
  assert.equal(blockedLocalhost.kind, 'invalid');

  const blockedPrivate = parseExternalModelUrl('https://192.168.1.50/model.stl');
  assert.equal(blockedPrivate.kind, 'invalid');

  const blockedUnknown = parseExternalModelUrl('https://evil.example.com/model.stl');
  assert.equal(blockedUnknown.kind, 'unsupported');
});

test('computeNormalizedTransform centers XZ and grounds bottom Y at 0 within target bounds', () => {
  const tf = computeNormalizedTransform(
    { minX: -50, maxX: 50, minY: 10, maxY: 210, minZ: -50, maxZ: 50 },
    4.0,
    5.0,
    1.0
  );
  assert.ok(Math.abs(tf.scale - 0.02) < 1e-6);
  assert.ok(Math.abs(tf.offsetX) < 1e-6);
  assert.ok(Math.abs(tf.offsetY - -10 * 0.02) < 1e-6);
  assert.ok(Math.abs(tf.offsetZ) < 1e-6);
  assert.ok(Math.abs(tf.resultingSize.y - 4.0) < 1e-6);
});

test('BUNDLED_CAD_CATALOG, REACTOR_CORE_STL_URLS, and DEFAULT_SLOT_ASSIGNMENTS cover all plant object types', () => {
  assert.ok(BUNDLED_CAD_CATALOG.length >= 16);
  for (const item of BUNDLED_CAD_CATALOG) {
    assert.ok(item.url.startsWith('/models/'));
    assert.equal(detectModelFormat(item.url), item.format);
  }
  for (const rType of ['PWR', 'BWR', 'PHWR', 'RBMK', 'VVER', 'AGR'] as const) {
    assert.ok(REACTOR_CORE_STL_URLS[rType].startsWith('/models/reactor_'));
  }
  for (const slotId of Object.keys(MODEL_SLOTS) as ModelSlotId[]) {
    assert.ok(DEFAULT_SLOT_ASSIGNMENTS[slotId] !== null);
  }
});
