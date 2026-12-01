import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCustomFields } from '../custom-fields.js';
import { getCreateCustomFields, textToAdf } from '../jira.js';
import { tool as updateIssue } from '../tools/update_issue.js';
import { useFixedSite } from '../storage.js';

const site = { id: 's', name: 'Test', siteUrl: 'https://example.atlassian.net', username: 'a@b', token: 'x' };
const field = (id, name, schema) => ({ id: `customfield_${id}`, name, schema });

test('custom field values are converted to the format Jira expects', () => {
  const fields = [
    field(1, 'Notes', { type: 'string', custom: 'x:textarea' }),
    field(2, 'Points', { type: 'number' }),
    field(3, 'Team', { type: 'option' }),
    field(4, 'Areas', { type: 'array', items: 'option' }),
    field(5, 'Reviewer', { type: 'user' }),
    field(6, 'Due', { type: 'date' }),
    field(7, 'Sprint', { type: 'array', items: 'json' }),
    field(8, 'Region', { type: 'option-with-child' }),
    field(9, 'Dup', { type: 'string' }),
    field(10, 'Dup', { type: 'string' }),
  ];
  const region = { value: 'EU', child: { value: 'TR' } };
  assert.deepEqual(buildCustomFields(fields, {
    notes: 'Hi', Points: '5', Team: 'Core', Areas: ['A', { id: '7' }], customfield_5: 'abc',
    Due: '2026-12-01', Sprint: 37, Region: region, customfield_10: null,
  }), {
    customfield_1: textToAdf('Hi'), customfield_2: 5, customfield_3: { value: 'Core' },
    customfield_4: [{ value: 'A' }, { id: '7' }], customfield_5: { accountId: 'abc' },
    customfield_6: '2026-12-01', customfield_7: 37, customfield_8: region, customfield_10: null,
  });
  assert.throws(() => buildCustomFields(fields, { Dup: 'x' }), /customfield_9, customfield_10/);
  assert.throws(() => buildCustomFields(fields, { Team: 'x', customfield_3: 'y' }), /more than once/);
  assert.throws(() => buildCustomFields(fields, { Points: 'many' }), /needs a number/);
  assert.throws(() => buildCustomFields(fields, { summary: 'x' }), /cannot be set here/);
});

test('custom fields are resolved from Jira metadata without allowing standard fields', async t => {
  const originalFetch = globalThis.fetch;
  useFixedSite(() => site);
  t.after(() => { globalThis.fetch = originalFetch; useFixedSite(null); });
  const puts = [];
  globalThis.fetch = async (url, options) => {
    if (options.method === 'PUT') {
      puts.push(JSON.parse(options.body));
      return new Response(null, { status: 204 });
    }
    if (url.endsWith('/editmeta')) {
      return Response.json({ fields: {
        summary: { name: 'Summary', schema: { type: 'string' } },
        customfield_1: { name: 'Team', schema: { type: 'option' } },
      } });
    }
    const startAt = Number(new URL(url).searchParams.get('startAt'));
    if (url.includes('/issuetypes?')) return Response.json({ issueTypes: [{ id: '10', name: 'Bug' }], total: 1 });
    assert.match(url, /\/issuetypes\/10\?/);
    return Response.json({ fields: [{ fieldId: startAt ? 'customfield_2' : 'summary', name: 'F' }], total: 2 });
  };

  const updated = await updateIssue.handler({ siteId: 's', key: 'A-1', customFields: { team: 'Core' } });
  assert.ok(!updated.isError, JSON.stringify(updated));
  const refused = await updateIssue.handler({ siteId: 's', key: 'A-1', customFields: { summary: 'x' } });
  assert.equal(refused.isError, true);
  assert.deepEqual(puts, [{ fields: { customfield_1: { value: 'Core' } } }]);
  assert.deepEqual((await getCreateCustomFields(site, 'A', 'bug')).map(f => f.id), ['customfield_2']);
  await assert.rejects(getCreateCustomFields(site, 'A', 'Epic'), /Available: Bug/);
});
