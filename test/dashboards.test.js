import assert from 'node:assert/strict';
import test from 'node:test';
import { useFixedSite } from '../storage.js';
import { tool as addGadget } from '../tools/add_dashboard_gadget.js';
import { tool as createDashboard } from '../tools/create_dashboard.js';
import { tool as getGadgets } from '../tools/get_dashboard_gadgets.js';

test('dashboards are private by default and gadgets can be listed and added', async t => {
  const originalFetch = globalThis.fetch;
  useFixedSite(() => ({ id: 's', name: 'Test', siteUrl: 'https://example.atlassian.net', username: 'a@b', token: 'x' }));
  t.after(() => { globalThis.fetch = originalFetch; useFixedSite(null); });
  const posts = [];
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname.replace('/rest/api/3', '');
    if (options.method !== 'POST') {
      assert.equal(path, '/dashboard/gadgets');
      return Response.json({ gadgets: [{ title: 'Pie Chart', uri: 'pie.xml' }, { title: 'Activity', moduleKey: 'activity' }] });
    }
    const body = JSON.parse(options.body);
    posts.push({ path, body });
    return Response.json({ id: 10, title: 'Pie Chart', ...body });
  };
  const run = async (tool, args) => (await tool.handler({ siteId: 's', ...args })).content[0].text;

  assert.match(await run(createDashboard, { name: 'Bugs' }), /Sharing: private/);
  assert.match(await run(createDashboard, { name: 'Team', shareWithLoggedInUsers: true }), /shared \(authenticated\)/);
  const listed = await run(getGadgets, { query: 'pie' });
  assert.match(listed, /uri: pie\.xml/);
  assert.doesNotMatch(listed, /Activity/);
  assert.match(await run(addGadget, { dashboardId: '10', uri: 'pie.xml', position: { column: 1, row: 0 } }), /not configured yet/);
  assert.match(await run(addGadget, { dashboardId: '10' }), /either moduleKey or uri/);
  assert.match(await run(addGadget, { dashboardId: '10', uri: 'a', moduleKey: 'b' }), /either moduleKey or uri/);

  assert.deepEqual(posts, [
    { path: '/dashboard', body: { name: 'Bugs', sharePermissions: [], editPermissions: [] } },
    { path: '/dashboard', body: { name: 'Team', sharePermissions: [{ type: 'authenticated' }], editPermissions: [] } },
    { path: '/dashboard/10/gadget', body: { uri: 'pie.xml', position: { column: 1, row: 0 } } },
  ]);
});
