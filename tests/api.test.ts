import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createDatabaseAdapter, setDbForTesting } from '../src/server/db/index.ts';
import { apiRouter } from '../src/server/routes/api.ts';
import { securityHeaders } from '../src/server/services/security.ts';

let server: Server;
let baseUrl: string;
let tempDir: string;
let dbPath: string;

async function jsonReq(
  urlPath: string,
  opts: { method?: string; body?: unknown; token?: string; headers?: Record<string, string> } = {},
) {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(opts.headers || {}),
  };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  let body: BodyInit | undefined;
  if (opts.body instanceof FormData) {
    body = opts.body;
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: opts.method || 'GET',
    headers,
    body,
  });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data, headers: res.headers };
}

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'truthtrace-test-'));
  dbPath = path.join(tempDir, 'test.sqlite');
  const adapter = createDatabaseAdapter(dbPath);
  setDbForTesting(adapter);

  const app = express();
  app.use(securityHeaders);
  app.use(cookieParser());
  app.use(express.json());
  app.use('/api', apiRouter);

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  setDbForTesting(null);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('TRUTHTRACE AI End-to-End API & Security Suite', () => {
  let tokenA = '';
  let tokenB = '';
  let demoInvId = '';
  let customInvId = '';
  let sampleFindingId = '';
  let generatedReportId = '';

  test('health endpoint returns ok and sqlite driver', async () => {
    const res = await jsonReq('/api/health');
    assert.equal(res.status, 200);
    assert.equal((res.data as { status: string }).status, 'ok');
    assert.equal((res.data as { dbDriver: string }).dbDriver, 'sqlite');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  });

  test('public contact form stores inquiry cleanly', async () => {
    const res = await jsonReq('/api/contact', {
      method: 'POST',
      body: {
        fullName: 'Taylor Morgan',
        workEmail: 'taylor@example.org',
        organization: 'Audit Lab',
        message: 'Testing public contact form persistence for HACKDAY 2.0.',
      },
    });
    assert.equal(res.status, 201);
  });

  test('unauthenticated requests to protected routes are blocked', async () => {
    const res = await jsonReq('/api/dashboard');
    assert.equal(res.status, 401);
    const invRes = await jsonReq('/api/investigations');
    assert.equal(invRes.status, 401);
  });

  test('registers two separate users and rejects duplicate/weak credentials', async () => {
    const weak = await jsonReq('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Weak Pass',
        email: 'weak@example.org',
        password: 'short',
        confirmPassword: 'short',
        acceptedTerms: true,
      },
    });
    assert.equal(weak.status, 400);

    const userA = await jsonReq('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Alice Investigator',
        email: 'alice@example.org',
        organization: 'Unit Alpha',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        acceptedTerms: true,
      },
    });
    assert.equal(userA.status, 201);
    tokenA = (userA.data as { token: string }).token;
    assert.ok(tokenA);

    const dup = await jsonReq('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Alice Duplicate',
        email: 'alice@example.org',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        acceptedTerms: true,
      },
    });
    assert.equal(dup.status, 409);

    const userB = await jsonReq('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Bob Reviewer',
        email: 'bob@example.org',
        organization: 'Unit Beta',
        password: 'Password456!',
        confirmPassword: 'Password456!',
        acceptedTerms: true,
      },
    });
    assert.equal(userB.status, 201);
    tokenB = (userB.data as { token: string }).token;
    assert.ok(tokenB);
  });

  test('rejects invalid login credentials', async () => {
    const bad = await jsonReq('/api/auth/login', {
      method: 'POST',
      body: { email: 'alice@example.org', password: 'WrongPassword1!' },
    });
    assert.equal(bad.status, 401);
  });

  test('loads fictional 3-document demo case with contradictions, Silence gaps, and verified excerpts', async () => {
    const res = await jsonReq('/api/demo/load', { method: 'POST', token: tokenA });
    assert.equal(res.status, 201);
    demoInvId = (res.data as { investigation: { id: string } }).investigation.id;
    assert.ok(demoInvId);

    const detail = await jsonReq(`/api/investigations/${demoInvId}`, { token: tokenA });
    assert.equal(detail.status, 200);
    const body = detail.data as {
      documents: Array<{ id: string }>;
      claims: Array<{ excerptVerified: boolean }>;
      findings: Array<{ id: string; classification: string; evidenceReferences: Array<{ verifiedSubstring: boolean }> }>;
      timelineEvents: Array<unknown>;
    };

    assert.equal(body.documents.length, 3);
    assert.ok(body.claims.length >= 6);
    assert.ok(body.claims.every((c) => c.excerptVerified));

    const contradictions = body.findings.filter((f) => f.classification === 'potential_contradiction');
    const gaps = body.findings.filter((f) => f.classification === 'information_gap');
    const consistent = body.findings.filter((f) => f.classification === 'consistent');

    assert.ok(contradictions.length >= 2, 'Expected conflicting times/dates/condition');
    assert.ok(gaps.length >= 1, 'Expected Silence Detector omission gap');
    assert.ok(consistent.length >= 1, 'Expected consistent quantity/location match');
    assert.ok(body.timelineEvents.length >= 2);

    // Every finding's evidence reference must be verified verbatim
    for (const f of body.findings) {
      assert.ok(f.evidenceReferences.every((ref) => ref.verifiedSubstring));
    }

    sampleFindingId = contradictions[0].id;
  });

  test('cross-user isolation strictly blocks User B from User A data', async () => {
    const readDetail = await jsonReq(`/api/investigations/${demoInvId}`, { token: tokenB });
    assert.equal(readDetail.status, 404);

    const patchInv = await jsonReq(`/api/investigations/${demoInvId}`, {
      method: 'PATCH',
      token: tokenB,
      body: { title: 'Tampered' },
    });
    assert.equal(patchInv.status, 404);

    const delInv = await jsonReq(`/api/investigations/${demoInvId}`, {
      method: 'DELETE',
      token: tokenB,
    });
    assert.equal(delInv.status, 404);

    const reviewAttempt = await jsonReq(`/api/findings/${sampleFindingId}/reviews`, {
      method: 'POST',
      token: tokenB,
      body: { decision: 'rejected', notes: 'Unauthorized attempt' },
    });
    assert.equal(reviewAttempt.status, 404);
  });

  test('human review records decision separately while preserving AI classification', async () => {
    const rev = await jsonReq(`/api/findings/${sampleFindingId}/reviews`, {
      method: 'POST',
      token: tokenA,
      body: {
        decision: 'reclassified',
        overrideClassification: 'needs_human_review',
        notes: 'Checking gate badge reader timestamps before confirming.',
      },
    });
    assert.equal(rev.status, 201);
    const updated = (rev.data as { finding: { classification: string; humanDecision: string; humanClassification: string } }).finding;
    assert.equal(updated.classification, 'potential_contradiction');
    assert.equal(updated.humanDecision, 'reclassified');
    assert.equal(updated.humanClassification, 'needs_human_review');
  });

  test('validates file uploads, rejects spoofed/invalid files, detects duplicates, and analyzes TXT uploads', async () => {
    const created = await jsonReq('/api/investigations', {
      method: 'POST',
      token: tokenA,
      body: { title: 'Upload Validation Case', category: 'Audit' },
    });
    assert.equal(created.status, 201);
    customInvId = (created.data as { investigation: { id: string } }).investigation.id;

    // Invalid extension (.exe)
    const badExt = new FormData();
    badExt.append('files', new Blob(['hello'], { type: 'application/octet-stream' }), 'malware.exe');
    const badExtRes = await jsonReq(`/api/investigations/${customInvId}/documents`, {
      method: 'POST',
      token: tokenA,
      body: badExt,
    });
    assert.equal(badExtRes.status, 400);

    // Spoofed PDF header
    const spoofPdf = new FormData();
    spoofPdf.append('files', new Blob(['NOT_A_PDF_HEADER'], { type: 'application/pdf' }), 'fake.pdf');
    const spoofRes = await jsonReq(`/api/investigations/${customInvId}/documents`, {
      method: 'POST',
      token: tokenA,
      body: spoofPdf,
    });
    assert.equal(spoofRes.status, 400);

    // Valid TXT upload #1 & #2
    const txt1 = 'On April 02, 2026, shipment arrived at Dock B at 10:00 AM with 20 pallets.';
    const txt2 = 'On April 02, 2026, shipment arrived at Dock B at 11:30 AM with 20 pallets.';
    const goodForm = new FormData();
    goodForm.append('files', new Blob([txt1], { type: 'text/plain' }), 'doc1.txt');
    goodForm.append('files', new Blob([txt2], { type: 'text/plain' }), 'doc2.txt');

    const upRes = await jsonReq(`/api/investigations/${customInvId}/documents`, {
      method: 'POST',
      token: tokenA,
      body: goodForm,
    });
    assert.equal(upRes.status, 201);
    assert.equal((upRes.data as { uploaded: unknown[] }).uploaded.length, 2);

    // Duplicate upload detection
    const dupForm = new FormData();
    dupForm.append('files', new Blob([txt1], { type: 'text/plain' }), 'doc1-copy.txt');
    const dupRes = await jsonReq(`/api/investigations/${customInvId}/documents`, {
      method: 'POST',
      token: tokenA,
      body: dupForm,
    });
    assert.equal(dupRes.status, 409);
    assert.equal((dupRes.data as { duplicates: unknown[] }).duplicates.length, 1);

    // Run deterministic analysis
    const anRes = await jsonReq(`/api/investigations/${customInvId}/analyze`, {
      method: 'POST',
      token: tokenA,
      body: { mode: 'deterministic' },
    });
    assert.equal(anRes.status, 200);
    assert.ok((anRes.data as { contradictionCount: number }).contradictionCount >= 1);
  });

  test('generates real downloadable PDF report and enforces ownership on download', async () => {
    const gen = await jsonReq(`/api/investigations/${demoInvId}/reports`, {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(gen.status, 201);
    generatedReportId = (gen.data as { report: { id: string } }).report.id;

    // User B cannot download User A's report
    const blocked = await jsonReq(`/api/reports/${generatedReportId}/download`, { token: tokenB });
    assert.equal(blocked.status, 404);

    // User A receives real PDF bytes starting with %PDF-
    const dl = await jsonReq(`/api/reports/${generatedReportId}/download`, { token: tokenA });
    assert.equal(dl.status, 200);
    assert.equal(dl.headers.get('content-type'), 'application/pdf');
    const bytes = new Uint8Array(dl.data as ArrayBuffer);
    const sig = String.fromCharCode(...bytes.slice(0, 5));
    assert.equal(sig, '%PDF-');
  });

  test('logout invalidates server-side session token', async () => {
    const out = await jsonReq('/api/auth/logout', { method: 'POST', token: tokenA });
    assert.equal(out.status, 200);

    const afterOut = await jsonReq('/api/auth/me', { token: tokenA });
    assert.equal(afterOut.status, 401);
  });

  test('dashboard returns live metrics scoped to authenticated user', async () => {
    const dashB = await jsonReq('/api/dashboard', { token: tokenB });
    assert.equal(dashB.status, 200);
    assert.equal((dashB.data as { totalInvestigations: number }).totalInvestigations, 0);
  });
});
