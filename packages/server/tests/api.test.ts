/// <reference path="./test_runner.d.ts" />
import assert from 'assert';
import http from 'http';
import { createApp } from '../src/app';
import { MockDatabasePool } from './test_helper';

let supertestModule: any = null;
try {
  supertestModule = require('supertest');
} catch {
  // Optional dependency fallback
}

function request(app: any) {
  if (supertestModule) {
    return supertestModule(app);
  }
  return {
    get(path: string) {
      return this._exec('GET', path);
    },
    post(path: string) {
      return this._exec('POST', path);
    },
    put(path: string) {
      return this._exec('PUT', path);
    },
    delete(path: string) {
      return this._exec('DELETE', path);
    },
    _exec(method: string, path: string) {
      let bodyData: any = undefined;
      const headers: Record<string, string> = {};
      const chain = {
        set(header: string, value: string) {
          headers[header] = value;
          return chain;
        },
        send(data: any) {
          bodyData = data;
          headers['Content-Type'] = 'application/json';
          return chain;
        },
        then(resolve: (val: any) => void, reject: (err: any) => void) {
          return new Promise<any>((res, rej) => {
            const server = http.createServer(app);
            server.listen(0, '127.0.0.1', () => {
              const addr = server.address() as any;
              const payload = bodyData !== undefined ? JSON.stringify(bodyData) : undefined;
              if (payload) {
                headers['Content-Length'] = Buffer.byteLength(payload).toString();
              }
              const req = http.request(
                {
                  hostname: '127.0.0.1',
                  port: addr.port,
                  method,
                  path,
                  headers,
                },
                (response) => {
                  let raw = '';
                  response.on('data', (chunk) => (raw += chunk));
                  response.on('end', () => {
                    server.close();
                    let parsed: any = raw;
                    try {
                      parsed = JSON.parse(raw);
                    } catch {}
                    res({
                      status: response.statusCode || 200,
                      body: parsed,
                      text: raw,
                      headers: response.headers,
                    });
                  });
                }
              );
              req.on('error', (err) => {
                server.close();
                rej(err);
              });
              if (payload) {
                req.write(payload);
              }
              req.end();
            });
          }).then(resolve, reject);
        },
      };
      return chain;
    },
  };
}

describe('REST API Endpoints Integration Tests', () => {
  let pool: MockDatabasePool;
  let app: any;

  beforeEach(() => {
    pool = new MockDatabasePool();
    app = createApp({ pool });
  });

  it('GET /health returns 200 OK', async () => {
    const res = await request(app).get('/health');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.status, 'ok');
  });

  it('POST /api/v1/properties creates property and returns 201 Created', async () => {
    const res = await request(app)
      .post('/api/v1/properties')
      .send({
        businessId: '1',
        name: 'Grand Palms',
        address1: '777 Palm Way',
        city: 'Melbourne',
        state: 'FL',
        zipcode: '32901',
        units: 1,
      });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.name, 'Grand Palms');
    assert.ok(res.body.propertyId);
  });

  it('GET /api/v1/properties lists properties with or without businessId filter', async () => {
    await request(app)
      .post('/api/v1/properties')
      .send({
        businessId: '1',
        name: 'Grand Palms',
        address1: '777 Palm Way',
        city: 'Melbourne',
        state: 'FL',
        zipcode: '32901',
        units: 1,
      });

    const resWithBu = await request(app).get('/api/v1/properties?businessId=1');
    assert.strictEqual(resWithBu.status, 200);
    assert.ok(Array.isArray(resWithBu.body.properties));
    assert.ok(resWithBu.body.properties.length >= 1);

    const resAll = await request(app).get('/api/v1/properties');
    assert.strictEqual(resAll.status, 200);
    assert.ok(Array.isArray(resAll.body.properties));
    assert.ok(resAll.body.properties.length >= 1);
  });

  it('GET /api/v1/properties/:id returns 404 for unknown property', async () => {
    const res = await request(app).get('/api/v1/properties/99999');
    assert.strictEqual(res.status, 404);
  });

  it('PUT /api/v1/properties/:id returns 409 Conflict on stale timestamp', async () => {
    const createRes = await request(app)
      .post('/api/v1/properties')
      .send({
        businessId: '1',
        name: 'Original Name',
        address1: '500 Main St',
        city: 'Melbourne',
        zipcode: '32901',
        units: 1,
      });

    const propertyId = createRes.body.propertyId;
    const initialUpdatedAt = createRes.body.updatedAt;

    // Mutate to change timestamp
    const record = pool.properties.get(propertyId);
    record.updated_at = new Date(Date.now() + 5000);

    // Now attempt update with stale initialUpdatedAt
    const updateRes = await request(app)
      .put(`/api/v1/properties/${propertyId}`)
      .set('If-Match', initialUpdatedAt)
      .send({
        businessId: '1',
        name: 'New Name',
      });

    assert.strictEqual(updateRes.status, 409);
  });

  it('GET /api/v1/contacts/business-units returns active business units', async () => {
    const res = await request(app).get('/api/v1/contacts/business-units');
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
    assert.strictEqual(res.body.length, 2);
    assert.strictEqual(res.body[0].businessName, 'Brevard Property Management LLC');
  });

  it('GET /api/v1/business-units top-level route returns active business units', async () => {
    const res = await request(app).get('/api/v1/business-units');
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
    assert.strictEqual(res.body[0].businessId, '1');
  });

  it('GET /api/v1/business-units/hierarchy returns recursive portfolio hierarchy', async () => {
    const res = await request(app).get('/api/v1/business-units/hierarchy');
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
    assert.strictEqual(res.body.length, 1); // 1 root portfolio
    const root = res.body[0];
    assert.strictEqual(root.businessId, '1');
    assert.strictEqual(root.businessName, 'Brevard Property Management LLC');
    assert.ok(Array.isArray(root.children));
    assert.strictEqual(root.children.length, 1);
    assert.strictEqual(root.children[0].businessId, '2');
    assert.strictEqual(root.children[0].parentBusinessId, '1');
  });

  it('GET /api/v1/navigation/roles returns available user roles', async () => {
    const res = await request(app).get('/api/v1/navigation/roles');
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
    assert.ok(res.body.some((r: any) => r.roleName === 'MANAGER'));
    assert.ok(res.body.some((r: any) => r.roleName === 'OWNER'));
    assert.ok(res.body.some((r: any) => r.roleName === 'ADMIN'));
  });

  it('GET /api/v1/navigation/tabs filtered by role returns role-tailored tabs', async () => {
    const res = await request(app).get('/api/v1/navigation/tabs?role=OWNER');
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
    const tabNames = res.body.map((t: any) => t.tabName);
    assert.ok(tabNames.includes('home'));
    assert.ok(tabNames.includes('financials'));
    assert.ok(!tabNames.includes('properties')); // MANAGER-only tab
  });

  it('GET /api/v1/navigation/tree returns role navigation tree with subtabs', async () => {
    const res = await request(app).get('/api/v1/navigation/tree?role=MANAGER');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.role, 'MANAGER');
    assert.ok(Array.isArray(res.body.tabs));
    const homeTab = res.body.tabs.find((t: any) => t.tabName === 'home');
    assert.ok(homeTab, 'home tab exists in tree');
    assert.ok(Array.isArray(homeTab.subtabs), 'home has subtabs array');
    assert.ok(homeTab.subtabs.length > 0, 'home has nested subtabs');
  });

  it('GET /api/v1/navigation/menus/:tabName returns contextual L3 menus, pages, and links', async () => {
    const res = await request(app).get('/api/v1/navigation/menus/home');
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
    assert.strictEqual(res.body.length, 1);
    const menu = res.body[0];
    assert.strictEqual(menu.menuName, 'overview');
    assert.ok(Array.isArray(menu.pages));
    assert.strictEqual(menu.pages.length, 1);
    assert.strictEqual(menu.pages[0].pageName, 'dashboard');
    assert.ok(Array.isArray(menu.links));
    assert.strictEqual(menu.links.length, 1);
    assert.strictEqual(menu.links[0].linkTitle, 'External Report');
  });

  it('PUT /api/v1/business-units/:id updates business unit and enforces optimistic concurrency', async () => {
    const getRes = await request(app).get('/api/v1/business-units/2');
    assert.strictEqual(getRes.status, 200);

    const updateRes = await request(app)
      .put('/api/v1/business-units/2')
      .set('If-Match', getRes.body.updatedAt)
      .send({ businessName: 'Space Coast Property Holdings' });

    assert.strictEqual(updateRes.status, 200);
    assert.strictEqual(updateRes.body.businessName, 'Space Coast Property Holdings');
  });

  it('GET /api/v1/business-units/tree returns recursive hierarchy tree', async () => {
    const res = await request(app).get('/api/v1/business-units/tree');
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
    assert.strictEqual(res.body[0].businessId, '1');
  });

  it('GET /api/v1/business-units/:id/properties returns portfolio grouped properties (Menu3 parity)', async () => {
    pool.properties.set('p-test', {
      property_id: 'p-test',
      business_id: '1',
      name: 'Sunset Villas',
      address1: '123 Ocean Dr',
      status: 'ACTIVE',
    });

    const res = await request(app).get('/api/v1/business-units/1/properties?includeSubunits=true');
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body));
    const bu1 = res.body.find((b: any) => b.businessId === '1');
    assert.ok(bu1);
    assert.ok(bu1.properties.some((p: any) => p.name === 'Sunset Villas'));
  });

  it('Navigation admin endpoints (tabs, menus, pages, links) execute successfully', async () => {
    // 1. Create tab
    const tabRes = await request(app)
      .post('/api/v1/navigation/tabs')
      .send({
        tabName: 'admin_test',
        tabTitle: 'Admin Test Tab',
        displaySeq: 99,
      });
    assert.strictEqual(tabRes.status, 201);

    // 2. Create menu
    const menuRes = await request(app)
      .post('/api/v1/navigation/menus')
      .send({
        tabName: 'admin_test',
        menuName: 'settings',
        menuTitle: 'System Settings',
        displaySeq: 10,
      });
    assert.strictEqual(menuRes.status, 201);

    // 3. Create page
    const pageRes = await request(app)
      .post('/api/v1/navigation/pages')
      .send({
        tabName: 'admin_test',
        menuName: 'settings',
        pageName: 'config',
        pageTitle: 'Configuration',
        bodyContent: '<p>System Config</p>',
      });
    assert.strictEqual(pageRes.status, 201);

    // 4. Create link
    const linkRes = await request(app)
      .post('/api/v1/navigation/links')
      .send({
        tabName: 'admin_test',
        menuName: 'settings',
        linkTitle: 'Docs',
        linkUrl: 'https://visulate.com/docs',
      });
    assert.strictEqual(linkRes.status, 201);

    // 5. Delete menu and tab
    const delMenuRes = await request(app).delete('/api/v1/navigation/menus/admin_test/settings');
    assert.strictEqual(delMenuRes.status, 204);

    const delTabRes = await request(app).delete('/api/v1/navigation/tabs/admin_test');
    assert.strictEqual(delTabRes.status, 204);
  });
});
