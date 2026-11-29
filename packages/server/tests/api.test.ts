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
});
