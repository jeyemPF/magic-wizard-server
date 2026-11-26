import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { app } from '../src/app.ts';
import { apiRouter } from '../src/routes/index.ts';

let server;
let base;
const originalEnv = process.env.NODE_ENV;

before(async () => {
    apiRouter.get('/test-failure', () => { throw new Error('private detail'); });
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
});

after(async () => {
    if (originalEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnv;
    await new Promise(resolve => server.close(resolve));
});

const readResponse = async (response, status) => {
    assert.equal(response.status, status);
    assert.match(response.headers.get('content-type'), /application\/json/);
    return response.json();
};

const assertError = async (response, status, messageType, message) => {
    const body = await readResponse(response, status);
    const codes = { 400: 'E0002', 404: 'E0001', 405: 'E0004', 500: 'E0003' };
    assert.match(body.responseTime, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{3}$/);
    assert.deepEqual(body, {
        type: 'ERROR', message, messageType,
        className: status === 404 ? 'NotFoundMiddleware' : 'ErrorMiddleware',
        methodName: status === 404 ? 'notFoundMiddleware' : 'errorMiddleware',
        data: null, code: codes[status], jsonUtility: null, responseTime: body.responseTime,
    });
};

test('health returns the nine-field success response with matching UTC timestamps', async () => {
    const start = Date.now();
    const body = await readResponse(await fetch(base + '/health'), 200);
    const timestamp = body.data.timestamp;
    const time = Date.parse(timestamp);
    assert.ok(time >= start && time <= Date.now());
    assert.deepEqual(body, {
        type: 'SUCCESS',
        message: 'API is running successfully',
        messageType: 'SUCCESSFULLY_FETCHED',
        className: 'HealthController',
        methodName: 'getHealth',
        data: { status: 'healthy', timestamp: new Date(time).toISOString() },
        code: 'S0001',
        jsonUtility: null,
        responseTime: timestamp.replace('T', ' ').slice(0, -1),
    });
});

test('unknown paths return the resource not found error', async () => {
    await assertError(await fetch(base + '/missing'), 404, 'RESOURCE_NOT_FOUND', 'Resource not found');
});
test('health advertises its methods and supports HEAD and OPTIONS', async () => {
    const response = await fetch(base + '/health', { method: 'POST' });
    await assertError(response, 405, 'REQUEST_FAILED', 'Method Not Allowed');
    const options = await fetch(base + '/health', { method: 'OPTIONS' });
    assert.equal(options.status, 200);
    for (const result of [response, options]) {
        assert.deepEqual(result.headers.get('allow').split(/,\s*/).sort(), ['GET', 'HEAD', 'OPTIONS']);
    }
    const head = await fetch(base + '/health', { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
});

for (const env of [undefined, 'production']) {
    test('malformed JSON gets a safe message with NODE_ENV ' + env, async () => {
        if (env === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = env;
        const response = await fetch(base + '/health', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{private detail',
        });
        await assertError(response, 400, 'VALIDATION_ERROR', 'Invalid request');
    });
}

test('unexpected exceptions return a generic 500', async () => {
    await assertError(await fetch(base + '/test-failure'), 500, 'INTERNAL_SERVER_ERROR', 'Internal Server Error');
});


