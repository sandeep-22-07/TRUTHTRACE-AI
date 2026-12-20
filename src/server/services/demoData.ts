import fs from 'node:fs';
import { config, resolveSafePath } from '../config.ts';
import type { DatabaseAdapter } from '../db/adapter.ts';
import { analyzeInvestigationDocuments } from './analyzer.ts';
import { computeSha256 } from './extractor.ts';
import { generateId, generateReferenceCode } from './security.ts';

const DEMO_DOCUMENTS = [
  {
    filename: 'Statement_A_Driver_Log.txt',
    sourceLabel: 'Document A — Driver Trip Log (Fictional)',
    content: `FICTIONAL DEMO RECORD — NOT REAL EVIDENCE
TRUTHTRACE AI SAMPLE CASE: Meridian Cold-Chain Delivery #MC-4821

Driver Statement and Dispatch Trip Log
Statement Date: March 15, 2026
Prepared by: Driver Marcus Reed

On March 14, 2026, freight vehicle TR-209 departed Warehouse North at 05:30 AM carrying 48 crates of refrigerated medical supplies under cold-chain seal #CC-882.

I arrived at Loading Bay 4 at 08:15 AM and reported immediately to the receiving counter. All 48 crates were unloaded with the seal intact and no temperature excursion was observed during transit.

The delivery manifest was signed by Supervisor Elena Vance before my vehicle exited Loading Bay 4.`,
  },
  {
    filename: 'Statement_B_Receiving_Dock_Report.txt',
    sourceLabel: 'Document B — Receiving Dock Report (Fictional)',
    content: `FICTIONAL DEMO RECORD — NOT REAL EVIDENCE
TRUTHTRACE AI SAMPLE CASE: Meridian Cold-Chain Delivery #MC-4821

Receiving Dock Incident & Intake Summary
Statement Date: March 15, 2026
Prepared by: Supervisor Elena Vance

Shipment #MC-4821 from Warehouse North arrived at Loading Bay 4 on March 15, 2026. The delivery vehicle arrived at 09:40 AM according to the dock intake register.

Our receiving team counted 48 crates on arrival. However, inspection noted a broken seal on crate batch #CC-882 and raised a routine quality hold for temperature verification.

Receiving intake form was signed by Supervisor Elena Vance following physical inspection at Loading Bay 4.`,
  },
  {
    filename: 'Statement_C_Night_Security_Summary.txt',
    sourceLabel: 'Document C — Security Gate Summary (Fictional)',
    content: `FICTIONAL DEMO RECORD — NOT REAL EVIDENCE
TRUTHTRACE AI SAMPLE CASE: Meridian Cold-Chain Delivery #MC-4821

Security Shift Handover Note
Statement Date: March 15, 2026
Prepared by: Officer Priya Nair

Routine freight movement was noted overnight between Warehouse North and Loading Bay 4. Vehicle TR-209 cleared the outbound dispatch check at 05:30 AM on March 14, 2026 carrying 48 crates.

Note: This summary covers outbound gate clearance only and does not record the physical arrival timestamp at the destination bay or the recipient sign-off status. Further review of automated badge reader logs is recommended.`,
  },
];

export async function createDemoInvestigationForUser(
  db: DatabaseAdapter,
  userId: string,
  ipAddress = 'local',
): Promise<{ investigationId: string }> {
  const investigationId = generateId();
  db.createInvestigation({
    id: investigationId,
    userId,
    title: 'Fictional Demo — Meridian Cold-Chain Delivery #MC-4821',
    referenceCode: generateReferenceCode(),
    description:
      'Sample investigation using three fictional delivery statements to demonstrate conflicting arrival times, differing event dates, Silence Detector omission tracking, condition discrepancy, alternative explanations, timeline analysis, human review, and PDF reporting.',
    category: 'Supply Chain & Logistics (Fictional Demo)',
    status: 'active',
    isDemo: true,
  });

  const docsWithPages = [];

  for (const demoDoc of DEMO_DOCUMENTS) {
    const buffer = Buffer.from(demoDoc.content, 'utf8');
    const storageKey = `demo_${generateId()}_${demoDoc.filename}`;
    const safePath = resolveSafePath(config.uploadDir, storageKey);
    fs.writeFileSync(safePath, buffer, { mode: 0o600 });

    const docId = generateId();
    const docRecord = db.createDocument({
      id: docId,
      investigationId,
      userId,
      originalFilename: demoDoc.filename,
      storageKey,
      mimeType: 'text/plain',
      fileExtension: '.txt',
      fileSizeBytes: buffer.length,
      sha256Hash: computeSha256(buffer),
      pageCount: 1,
      extractionStatus: 'extracted',
      extractionLog: `Loaded fictional demonstration statement (${buffer.length} bytes, UTF-8 text verified).`,
      extractedText: demoDoc.content,
      sourceLabel: demoDoc.sourceLabel,
      isDemo: true,
    });

    const pageId = generateId();
    db.saveDocumentPages(docId, [
      { id: pageId, pageNumber: 1, textContent: demoDoc.content },
    ]);

    docsWithPages.push({
      doc: docRecord,
      pages: [{ id: pageId, documentId: docId, pageNumber: 1, textContent: demoDoc.content }],
    });
  }

  // Always run deterministic engine for one-click demo so it works identically with or without an API key
  const analysis = await analyzeInvestigationDocuments({
    docsWithPages,
    requestedMode: 'deterministic',
    isDemo: true,
  });

  db.replaceInvestigationAnalysis(investigationId, userId, {
    mode: analysis.mode,
    claims: analysis.claims,
    findings: analysis.findings,
    timelineEvents: analysis.timelineEvents,
  });

  const contradictions = analysis.findings.filter(
    (f) => f.classification === 'potential_contradiction',
  ).length;
  const gaps = analysis.findings.filter(
    (f) => f.classification === 'information_gap',
  ).length;

  db.logAudit({
    id: generateId(),
    userId,
    investigationId,
    action: 'DEMO_INVESTIGATION_CREATED',
    entityType: 'investigation',
    entityId: investigationId,
    details: `Created fictional 3-document demo case with ${contradictions} potential contradictions and ${gaps} information gaps.`,
    ipAddress,
  });

  db.createNotification({
    id: generateId(),
    userId,
    investigationId,
    title: 'Fictional demo investigation ready',
    message: `Meridian Cold-Chain Delivery #MC-4821 analyzed: ${contradictions} potential contradiction(s) and ${gaps} information gap(s) queued for human review.`,
    kind: 'info',
  });

  return { investigationId };
}
