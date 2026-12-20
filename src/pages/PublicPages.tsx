import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, FileSearch, EyeOff, Scale, ShieldCheck, Clock, ClipboardCheck, FileArchive } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { Button, Input, SafeImage, Textarea } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';

const HERO_IMG = '/src/assets/images/hero_evidence_desk_1797743963117.jpg';
const REVIEW_IMG = '/src/assets/images/feature_document_review_1797743963092.jpg';
const SECURITY_IMG = '/src/assets/images/security_archive_vault_1797743962530.jpg';

export function HomePage() {
  const { user } = useAuth();
  return (
    <PublicLayout>
      {/* Hero section */}
      <section className="mx-auto max-w-7xl px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold text-teal-800 tracking-wide">
              Cross-Statement Evidence Intelligence
            </p>
            <h1 className="mt-3 font-display font-bold tracking-tight text-slate-900 leading-[1.08]" style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)' }}>
              Beyond Contradictions. Into Evidence.
            </h1>
            <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-xl">
              TRUTHTRACE AI analyses multiple statements side by side, surfaces potential
              contradictions and omitted information, and anchors every finding to verified verbatim
              excerpts for human investigation.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={user ? '/app/dashboard' : '/register'}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
              >
                {user ? 'Go to Dashboard' : 'Start an Investigation'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/how-it-works"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-900 hover:bg-slate-50 transition-colors"
              >
                See How It Works
              </Link>
            </div>
            <p className="mt-6 text-xs text-slate-500">
              Supports PDF, DOCX & TXT · Deterministic local engine + optional Gemini AI · Human-in-the-loop review
            </p>
          </div>
          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] lg:min-h-[420px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              <SafeImage
                src={HERO_IMG}
                alt="Editorial view of investigation dossiers and documents on a research desk"
                fallbackTitle="Evidence Research Workspace"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width capability summary strip */}
        <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-b border-slate-200 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          {[
            { num: '01', label: 'Document Formats', detail: 'PDF, DOCX, and TXT with page-level tracking' },
            { num: '02', label: 'Silence Detector', detail: 'Separates omitted details from contradictions' },
            { num: '03', label: 'Substring Verification', detail: 'Rejects any citation absent from source text' },
            { num: '04', label: 'Audit-Ready PDF', detail: 'Keeps AI findings separate from human decisions' },
          ].map((item) => (
            <div key={item.num} className="px-5 py-6">
              <p className="font-mono text-xs tabular-nums text-teal-800 font-medium">{item.num}</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">{item.label}</p>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Core Capabilities — Asymmetric Editorial Grid */}
      <section className="border-t border-slate-200 bg-slate-50/70 py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold tracking-tight text-slate-900">
              Structured evidence analysis built for accountability
            </h2>
            <p className="mt-3 text-base text-slate-600 leading-relaxed">
              Instead of opaque summaries, TRUTHTRACE AI converts raw multi-document records into
              auditable chains linking documents, extracted claims, comparisons, and human review.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white overflow-hidden grid grid-cols-1 md:grid-cols-2">
              <div className="p-8 flex flex-col justify-between">
                <div>
                  <p className="font-mono text-xs text-teal-800 font-medium">01. Cross-Document Comparison</p>
                  <h3 className="mt-2 text-xl font-semibold text-slate-900">
                    Side-by-side statement reconciliation
                  </h3>
                  <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                    Extract dates, arrival times, locations, quantities, cargo conditions, and
                    sign-off records across every uploaded file. Compare pairs side by side with
                    exact page and paragraph references.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-500">
                  Classifications: Potential contradiction · Consistent · Partial match · Needs review
                </div>
              </div>
              <div className="min-h-[240px] bg-slate-100 border-t md:border-t-0 md:border-l border-slate-200">
                <SafeImage
                  src={REVIEW_IMG}
                  alt="Side-by-side printed operational statements prepared for comparison"
                  fallbackTitle="Side-by-Side Comparison"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-8 flex flex-col justify-between">
              <div>
                <p className="font-mono text-xs text-teal-800 font-medium">02. Silence Detector</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-900">
                  Spot what a statement leaves out
                </h3>
                <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                  Missing arrival times, absent recipient signatures, or omitted condition notes are
                  tracked in a document-by-dimension matrix. Omissions are never conflated with
                  direct contradictions.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-500">
                Non-accusatory framing with alternative hypotheses
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-8">
              <p className="font-mono text-xs text-teal-800 font-medium">03. Alternative Explanations</p>
              <h3 className="mt-2 text-lg font-semibold text-slate-900">
                Separate discrepancy from intent
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Every flagged conflict proposes plausible operational explanations—such as clock
                skew, staged unloading, or rounding—explicitly marked as unverified hypotheses.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-8">
              <p className="font-mono text-xs text-teal-800 font-medium">04. Chronological Timeline</p>
              <h3 className="mt-2 text-lg font-semibold text-slate-900">
                Sequence events across sources
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Plot dated events, dispatch milestones, and arrival claims along a unified timeline
                while surfacing missing dates, conflicting timestamps, and uncertain phrasing.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-8">
              <p className="font-mono text-xs text-teal-800 font-medium">05. Human Review Centre</p>
              <h3 className="mt-2 text-lg font-semibold text-slate-900">
                Keep investigators in command
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Confirm, reject, reclassify, or escalate findings with investigator notes. Original
                AI conclusions stay preserved separately alongside your timestamped decisions.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Security & Privacy Split */}
      <section className="mx-auto max-w-7xl px-6 py-16 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-5">
            <div className="h-full min-h-[280px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              <SafeImage
                src={SECURITY_IMG}
                alt="Architectural corporate records archive corridor"
                fallbackTitle="Isolated Evidence Storage"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-7 flex flex-col justify-center">
            <h2 className="text-3xl font-semibold tracking-tight text-slate-900">
              Designed for strict evidence handling and user isolation
            </h2>
            <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-2xl">
              Uploaded documents are treated strictly as untrusted data. Every investigation is
              scoped to its owner on the server, passwords use salted scrypt hashing, and generated
              AI excerpts are rejected if they cannot be located verbatim in the original text.
            </p>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-700">
              {[
                'Salted scrypt password hashing & revocable server sessions',
                'Magic-byte file validation & SHA-256 duplicate detection',
                'Prompt-injection boundary isolation for document text',
                'Full audit trail across uploads, analyses, and reviews',
              ].map((line) => (
                <div key={line} className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                  <span>{line}</span>
                </div>
              ))}
            </div>
            <div className="mt-8">
              <Link
                to="/security"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 hover:underline underline-offset-4"
              >
                Review security architecture
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="border-t border-slate-200 bg-slate-900 text-white py-16">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <h2 className="text-3xl font-semibold tracking-tight">
            Test the full workflow with a fictional 3-document case
          </h2>
          <p className="mt-3 text-base text-slate-300 max-w-2xl mx-auto">
            Create an account to load Meridian Cold-Chain Delivery #MC-4821 in one click—complete
            with conflicting times, different dates, Silence Detector omissions, timeline analysis,
            human review, and a downloadable PDF report.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={user ? '/app/dashboard' : '/register'}
              className="rounded-lg bg-teal-600 px-6 py-3 text-sm font-medium text-white hover:bg-teal-500 transition-colors"
            >
              {user ? 'Open Dashboard' : 'Create Free Account'}
            </Link>
            <Link
              to="/contact"
              className="rounded-lg border border-slate-600 px-6 py-3 text-sm font-medium text-slate-100 hover:bg-slate-800 transition-colors"
            >
              Contact Team
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

export function ProductPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-5xl px-6 py-16">
        <p className="text-xs font-semibold text-teal-800">Product Overview</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          One workspace from raw statements to audit-ready dossiers
        </h1>
        <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-3xl">
          TRUTHTRACE AI unifies document ingestion, structured claim extraction, cross-statement
          comparison, omission detection, timeline sequencing, and human review inside a single
          traceable investigation platform.
        </p>

        <div className="mt-12 space-y-10 divide-y divide-slate-200">
          {[
            {
              title: 'Explainable by architecture',
              body: 'Every automated claim and cross-document finding retains a direct reference to its source document, page number, paragraph index, and character offsets. Excerpts that do not match the extracted text verbatim are rejected before saving.',
            },
            {
              title: 'Deterministic core with optional Gemini AI reasoning',
              body: 'The platform runs locally out of the box using deterministic rule-based claim parsing for dates, times, quantities, locations, signatures, and cargo conditions. When a server-side Gemini API key is configured, investigators can also invoke AI cross-document reasoning with strict verbatim grounding.',
            },
            {
              title: 'Separation of automated analysis and human decisions',
              body: 'Investigators review each finding independently—confirming, rejecting, reclassifying, or flagging items for further investigation with written notes. Original AI outputs remain intact for full audit transparency.',
            },
            {
              title: 'Database abstraction ready for scale',
              body: 'Initial persistence runs cleanly on embedded SQLite with WAL mode, foreign keys, and SQL migrations. All repositories adhere to a typed DatabaseAdapter interface with matching PostgreSQL migration SQL ready when scaling to hosted Postgres.',
            },
          ].map((block) => (
            <div key={block.title} className="pt-8 first:pt-0 grid grid-cols-1 md:grid-cols-3 gap-6">
              <h2 className="text-lg font-semibold text-slate-900">{block.title}</h2>
              <p className="md:col-span-2 text-sm text-slate-600 leading-relaxed">{block.body}</p>
            </div>
          ))}
        </div>
      </div>
    </PublicLayout>
  );
}

export function FeaturesPage() {
  const features = [
    { icon: <FileSearch className="h-5 w-5 text-teal-700" />, title: 'Multi-Format Ingestion', desc: 'Upload PDF, DOCX, and TXT files with MIME checking, magic-byte verification, SHA-256 duplicate handling, and page-level extraction logs.' },
    { icon: <Scale className="h-5 w-5 text-teal-700" />, title: 'Side-by-Side Comparison', desc: 'Inspect Document A and Document B excerpts side by side with classification filters, search, and discrepancy explanations.' },
    { icon: <EyeOff className="h-5 w-5 text-teal-700" />, title: 'Silence Detector Matrix', desc: 'Map expected factual dimensions across all uploaded documents to surface omitted timestamps, signatures, or condition notes.' },
    { icon: <Clock className="h-5 w-5 text-teal-700" />, title: 'Chronological Timeline', desc: 'Review dated events in sequence with conflict indicators, missing-date flags, and uncertainty markers linked back to source text.' },
    { icon: <ClipboardCheck className="h-5 w-5 text-teal-700" />, title: 'Human Review Centre', desc: 'Confirm, reject, reclassify, or escalate findings with investigator notes and timestamped attribution.' },
    { icon: <FileArchive className="h-5 w-5 text-teal-700" />, title: 'Downloadable PDF Reports', desc: 'Generate structured investigation PDFs containing document inventory, findings, verbatim excerpts, hypotheses, and review history.' },
  ];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl px-6 py-16">
        <p className="text-xs font-semibold text-teal-800">Capabilities</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          Every module required for defensible review
        </h1>
        <p className="mt-3 text-base text-slate-600 max-w-2xl">
          Purpose-built tooling for compliance reviewers, claims auditors, legal analysts, and
          journalists inspecting multi-source statements.
        </p>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10 border-t border-slate-200 pt-10">
          {features.map((f) => (
            <div key={f.title}>
              <div className="mb-3">{f.icon}</div>
              <h2 className="text-base font-semibold text-slate-900">{f.title}</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </PublicLayout>
  );
}

export function HowItWorksPage() {
  const steps = [
    { num: '01', title: 'Create an investigation workspace', desc: 'Open a new case with a unique reference code, category, and scope description. Every investigation is isolated to your account.' },
    { num: '02', title: 'Upload multiple statements', desc: 'Add PDF, DOCX, or TXT files. Each upload undergoes extension, MIME, and header checks, duplicate hashing, and page-by-page text extraction.' },
    { num: '03', title: 'Extract claims and run cross-comparison', desc: 'Parse dates, times, locations, quantities, people, signatures, and cargo conditions into structured claims tied to exact text offsets.' },
    { num: '04', title: 'Inspect contradictions and Silence Detector gaps', desc: 'Compare conflicting values side by side and inspect omitted details separately. Read alternative explanations framed as unverified hypotheses.' },
    { num: '05', title: 'Record human reviews and export PDF', desc: 'Confirm, reject, or reclassify findings with audit notes, inspect the chronological timeline, and download an evidence dossier PDF.' },
  ];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-6 py-16">
        <p className="text-xs font-semibold text-teal-800">Workflow</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          How TRUTHTRACE AI works
        </h1>
        <p className="mt-3 text-base text-slate-600">
          Five transparent stages from raw files to verified human-reviewed findings.
        </p>

        <ol className="mt-12 divide-y divide-slate-200 border-t border-b border-slate-200">
          {steps.map((s) => (
            <li key={s.num} className="py-7 flex flex-col sm:flex-row gap-4 sm:gap-8">
              <span className="font-mono text-sm font-semibold text-teal-800 tabular-nums shrink-0 w-10">
                {s.num}
              </span>
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{s.title}</h2>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{s.desc}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-10">
          <Link
            to="/register"
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-medium text-white hover:bg-slate-800"
          >
            Try with the Demo Investigation
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}

export function SecurityPage() {
  const controls = [
    { heading: 'Authentication & Sessions', text: 'Passwords are hashed with per-user random salt via scrypt and verified in constant time. Session tokens are hashed with HMAC-SHA256 before database storage, support explicit server-side revocation, expiry, remember-me TTLs, and active session management.' },
    { heading: 'User-Level Data Isolation', text: 'Every backend query for investigations, documents, claims, findings, timeline events, reviews, reports, and notifications filters strictly by the authenticated user ID. Cross-user access attempts return 404/401.' },
    { heading: 'Safe File Ingestion', text: 'Uploaded files are checked against an allowlist of extensions (.pdf, .docx, .txt), MIME types, magic-byte file signatures, and a 10 MB size ceiling. Files are stored under server-generated keys inside a confined directory verified with path boundary checks. Uploaded content is never executed.' },
    { heading: 'AI Prompt-Injection Guardrails', text: 'Document text is treated strictly as untrusted data, sanitized of framing tags, and wrapped in explicit delimiters when invoking an LLM. Every returned excerpt is checked verbatim against the original extracted text—unverified citations are rejected.' },
    { heading: 'Web & API Hardening', text: 'Security headers (nosniff, Referrer-Policy, CSP, Permissions-Policy), CORS allowlisting, Origin verification on cookie-authenticated mutations, Zod request validation, parameterized SQL queries, login rate limiting, and audit logs protect core workflows.' },
    { heading: 'Honest Limitations', text: 'No web platform should claim to be unconditionally secure without independent penetration testing and operational hardening. In development environments without an email provider, password reset tokens can be previewed locally; disable DEV_SHOW_RESET_TOKEN in production.' },
  ];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-5xl px-6 py-16">
        <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
          <ShieldCheck className="h-4 w-4" />
          Security & Privacy
        </div>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          Security built into the evidence pipeline
        </h1>
        <p className="mt-3 text-base text-slate-600 max-w-3xl">
          Because sensitive statements require strict confidentiality and integrity, security controls
          operate across storage, API boundaries, file ingestion, and AI analysis.
        </p>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-8 border-t border-slate-200 pt-10">
          {controls.map((c) => (
            <div key={c.heading} className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900">{c.heading}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{c.text}</p>
            </div>
          ))}
        </div>
      </div>
    </PublicLayout>
  );
}

export function AboutPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-6 py-16">
        <p className="text-xs font-semibold text-teal-800">About</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-slate-900">
          Built to clarify evidence, never replace human judgement
        </h1>
        <p className="mt-4 text-base text-slate-600 leading-relaxed">
          TRUTHTRACE AI was conceived and engineered for HACKDAY 2.0 (FOR07) by Sandeep Kumar
          representing Team POTTER HEAD (solo entry).
        </p>

        <div className="mt-10 border-t border-b border-slate-200 py-8 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Product Philosophy</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Automated tools frequently overreach when reviewing human statements—confusing an honest
            omission with deception, or hallucinating citations that do not exist in the source
            record. TRUTHTRACE AI enforces a stricter standard: surface potential contradictions
            neutrally, track missing information separately through the Silence Detector, propose
            alternative explanations as unverified hypotheses, and anchor every single finding to an
            exact verified excerpt.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm">
          <div>
            <p className="text-xs text-slate-500">Team</p>
            <p className="mt-1 font-semibold text-slate-900">POTTER HEAD</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Founder & Developer</p>
            <p className="mt-1 font-semibold text-slate-900">Sandeep Kumar</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Track</p>
            <p className="mt-1 font-semibold text-slate-900">HACKDAY 2.0 · FOR07</p>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}

export function ContactPage() {
  const [fullName, setFullName] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/api/contact', { fullName, workEmail, organization, message });
      setSubmitted(true);
      setFullName('');
      setWorkEmail('');
      setOrganization('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl px-6 py-16">
        <p className="text-xs font-semibold text-teal-800">Contact</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
          Get in touch
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Questions about TRUTHTRACE AI, architecture, PostgreSQL migration, or hackathon demo
          walkthroughs? Send a message directly to the team.
        </p>

        {submitted ? (
          <div className="mt-8 rounded-lg border border-teal-200 bg-teal-50 p-6">
            <div className="flex items-center gap-2 text-teal-900 font-semibold">
              <CheckCircle2 className="h-5 w-5" />
              Inquiry recorded
            </div>
            <p className="mt-1 text-sm text-teal-800">
              Your message has been saved securely. We will respond using the work email provided.
            </p>
            <Button className="mt-4" variant="secondary" onClick={() => setSubmitted(false)}>
              Send another message
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            )}
            <Input
              label="Full name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Avery Chen"
            />
            <Input
              label="Work email"
              type="email"
              required
              value={workEmail}
              onChange={(e) => setWorkEmail(e.target.value)}
              placeholder="avery@organization.org"
            />
            <Input
              label="Organization"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="Optional"
            />
            <Textarea
              label="Message"
              required
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe your document review workflow or question..."
            />
            <Button type="submit" loading={loading}>
              Submit Inquiry
            </Button>
          </form>
        )}
      </div>
    </PublicLayout>
  );
}
