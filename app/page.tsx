'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import {
  Workflow,
  Zap,
  Shield,
  Activity,
  ArrowRight,
  Blocks,
  Plug,
  Eye,
  Lock,
  Users,
  Sparkles,
  ChevronRight,
  Check,
  Globe,
  Database,
  Mail,
  MessageSquare,
  FileText,
  BarChart3,
  GitBranch,
  Play,
  CircleDot,
  Bot,
  Layers,
  Timer,
  Settings,
  Code2,
  Rocket,
  Clock,
  Star,
  Server,
  Cloud,
  Split,
  Terminal,
  Cpu,
  Sliders,
  ShieldCheck,
  CheckCircle2,
  Radio,
  RotateCcw,
  Calendar,
  Key,
  Compass,
  Route,
} from 'lucide-react';

/* ─── Animated floating node for hero background ─── */
function FloatingNode({
  icon: Icon,
  label,
  x,
  y,
  delay,
  color,
}: {
  icon: React.ElementType;
  label: string;
  x: string;
  y: string;
  delay: number;
  color: string;
}) {
  return (
    <div
      className="absolute hidden 2xl:flex items-center gap-2 px-3 py-2 rounded-field border border-outline-variant bg-surface-container-low/90 shadow-sm backdrop-blur-sm text-xs font-medium text-on-surface-variant select-none pointer-events-none z-0"
      style={{
        left: x,
        top: y,
        animation: `float ${3 + delay}s ease-in-out ${delay}s infinite alternate`,
      }}
    >
      <Icon className="h-3.5 w-3.5" style={{ color }} />
      {label}
    </div>
  );
}

/* ─── Stat counter ─── */
function StatCounter({ value, label }: { value: string; label: string }) {
  return (
    <div className="text-center">
      <div className="text-headline-medium md:text-headline-large font-medium text-primary">
        {value}
      </div>
      <div className="text-sm text-on-surface-variant mt-1 font-medium">{label}</div>
    </div>
  );
}

/* ─── Workflow preview node ─── */
function WorkflowPreviewNode({
  icon: Icon,
  label,
  subtitle,
  color,
  active,
}: {
  icon: React.ElementType;
  label: string;
  subtitle?: string;
  color: string;
  active?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 px-4 py-3 rounded-card border text-sm font-medium transition-all duration-300 ${
        active
          ? 'shadow-lg scale-105 border-primary/50 bg-primary/5'
          : 'border-outline-variant bg-surface-container-low/95 hover:border-outline shadow-sm'
      }`}
      style={{
        boxShadow: active
          ? '0 10px 25px -5px color-mix(in srgb, var(--primary) 18%, transparent)'
          : undefined,
      }}
    >
      <div
        className="h-9 w-9 rounded-field flex items-center justify-center shrink-0"
        style={{ backgroundColor: `color-mix(in srgb, ${color} 10%, transparent)`, color }}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="text-left">
        <div className="text-on-surface font-semibold text-xs md:text-sm">{label}</div>
        {subtitle && (
          <div className="text-label-small text-on-surface-variant font-normal">{subtitle}</div>
        )}
      </div>
    </div>
  );
}

/* ═════════════════════════════════════════════════ */
/*                    MAIN PAGE                      */
/* ═════════════════════════════════════════════════ */
export default function LandingPage() {
  const [activeStep, setActiveStep] = useState(0);
  const [activeCategory, setActiveCategory] = useState<'all' | 'data' | 'apps' | 'ai' | 'triggers'>(
    'all',
  );

  useEffect(() => {
    const interval = setInterval(() => {
      setActiveStep((prev) => (prev + 1) % 5);
    }, 2400);
    return () => clearInterval(interval);
  }, []);

  return (
    <main
      id="main-content"
      className="min-h-screen bg-background text-foreground font-sans overflow-x-hidden selection:bg-primary/15 selection:text-primary"
    >
      {/* ── HERO ── */}
      <section className="relative overflow-hidden bg-background px-6 py-16 md:py-24">
        {/* Floating nodes */}
        <FloatingNode
          icon={Calendar}
          label="CRON Scheduler"
          x="7%"
          y="18%"
          delay={0}
          color="var(--primary)"
        />
        <FloatingNode
          icon={Zap}
          label="Webhook Trigger"
          x="14%"
          y="42%"
          delay={0.4}
          color="var(--warning)"
        />
        <FloatingNode
          icon={Database}
          label="PostgreSQL & Vector"
          x="6%"
          y="68%"
          delay={1.2}
          color="var(--success)"
        />
        <FloatingNode
          icon={Bot}
          label="Autonomous Agent"
          x="84%"
          y="16%"
          delay={0.6}
          color="var(--info)"
        />
        <FloatingNode
          icon={MessageSquare}
          label="Slack & Teams Node"
          x="78%"
          y="48%"
          delay={1}
          color="var(--tertiary)"
        />
        <FloatingNode
          icon={Code2}
          label="Custom Python Node"
          x="85%"
          y="74%"
          delay={1.6}
          color="var(--primary)"
        />

        <div className="relative max-w-5xl mx-auto text-center z-10">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-chip bg-primary/10 border border-primary/20 text-primary text-xs font-semibold uppercase tracking-wider mb-8 backdrop-blur-sm shadow-sm">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Enterprise Agent Platform
          </div>

          {/* Headline */}
          <h1 className="text-display-medium md:text-display-large font-normal tracking-tight leading-tight text-balance mb-6">
            <span className="text-primary">Agents </span>
            <span className="text-primary">Everything.</span>
            <br />
            <span className="text-headline-small md:text-headline-medium text-on-surface-variant font-normal">
              Build &amp; Host Custom AI Agents
            </span>
          </h1>

          {/* Sub */}
          <p className="type-body-large text-on-surface-variant max-w-3xl mx-auto mb-10 leading-relaxed text-pretty">
            The complete Enterprise Agent Platform to build, trigger, and govern autonomous AI
            agents across your systems. Connect out-of-the-box enterprise tools, define custom
            nodes, and execute with full RBAC and observability.
          </p>

          {/* CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/signup"
              className="group w-full sm:w-auto flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-8 py-4 rounded-card text-lg font-bold transition-all duration-300 shadow-xl shadow-primary/20 hover:shadow-primary/30 hover:scale-[1.02] active:scale-[0.98]"
            >
              Start Free
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              href="/admin"
              className="group w-full sm:w-auto flex items-center justify-center gap-2 bg-surface-container-low border border-outline-variant text-on-surface-variant px-8 py-4 rounded-card text-lg font-bold hover:bg-secondary hover:border-primary/30 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] shadow-sm"
            >
              <Play className="h-5 w-5 text-primary" />
              View Live Demo
            </Link>
          </div>

          {/* Trust bar */}
          <div className="mt-14 flex flex-wrap items-center justify-center gap-8 md:gap-12">
            <StatCounter value="100K+" label="Agent Executions" />
            <div className="h-8 w-px bg-outline-variant hidden md:block" />
            <StatCounter value="50+" label="Out-of-Box Nodes" />
            <div className="h-8 w-px bg-outline-variant hidden md:block" />
            <StatCounter value="99.95%" label="Uptime SLA" />
            <div className="h-8 w-px bg-outline-variant hidden md:block" />
            <StatCounter value="100%" label="Self-Host or Cloud" />
          </div>
        </div>
      </section>

      {/* ── SERVICES OFFERED ── */}
      <section
        id="services"
        aria-labelledby="services-heading"
        className="px-6 py-20 md:py-28 border-t border-outline-variant bg-surface-container-low"
      >
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-14">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-chip bg-primary/10 border border-primary/20 text-primary text-xs font-semibold uppercase tracking-wider mb-3">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Services Offered
            </div>
            <h2
              id="services-heading"
              className="text-headline-large md:text-display-small text-on-surface font-normal tracking-tight text-balance mb-4"
            >
              From first discovery to <span className="text-primary">managed agent operations</span>
            </h2>
            <p className="text-on-surface-variant text-base md:text-lg leading-relaxed">
              Partner with our team across every stage of your adoption lifecycle — whether you are
              exploring your first use case or running governed autonomous agents in production.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                step: '01',
                icon: Compass,
                title: 'Consulting',
                tagline: 'Journey to the Agent Land',
                accent: 'var(--primary)',
                desc: 'Hands-on advisory to align stakeholders, uncover high-ROI workflows, and guide teams into agentic operations.',
                points: [
                  'AI readiness & maturity assessment',
                  'High-value use-case discovery workshops',
                  'Team enablement & change onboarding',
                ],
              },
              {
                step: '02',
                icon: Route,
                title: 'Strategy',
                tagline: 'Path to Agentic AI',
                accent: 'var(--info)',
                desc: 'Practical architecture and governance blueprints to move safely from isolated pilots to enterprise-wide scale.',
                points: [
                  'Phased roadmap & target architecture',
                  'Model, RAG & MCP ecosystem selection',
                  'RBAC, safety & cost-control frameworks',
                ],
              },
              {
                step: '03',
                icon: Code2,
                title: 'Development',
                tagline: 'Build Production Agents',
                accent: 'var(--success)',
                desc: 'Full-cycle engineering to design, integrate, test, and launch reliable multi-step agents inside your stack.',
                points: [
                  'Custom agents, tools & Python SDK nodes',
                  'Enterprise connectors, OAuth & MCP hubs',
                  'Cited RAG pipelines & approval gates',
                ],
              },
              {
                step: '04',
                icon: ShieldCheck,
                title: 'Management',
                tagline: 'Operate & Govern at Scale',
                accent: 'var(--warning)',
                desc: 'Ongoing operations, monitoring, and optimization so your deployed agents stay accurate, secure, and cost-effective.',
                points: [
                  'Managed cloud or private VPC operations',
                  '24/7 MELT tracing & incident response',
                  'Guardrail tuning, evals & spend controls',
                ],
              },
            ].map((service) => (
              <div
                key={service.title}
                className="group flex flex-col p-6 rounded-card border border-outline-variant bg-surface-container hover:border-primary/40 hover:shadow-lg transition-all duration-300"
              >
                <div className="flex items-center justify-between mb-5">
                  <div
                    className="h-11 w-11 rounded-field flex items-center justify-center transition-transform duration-300 group-hover:scale-105"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${service.accent} 12%, transparent)`,
                      color: service.accent,
                    }}
                  >
                    <service.icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="text-xs font-mono font-semibold text-on-surface-variant">
                    {service.step}
                  </span>
                </div>

                <h3 className="text-title-large font-semibold text-on-surface">{service.title}</h3>
                <p
                  className="text-xs font-semibold uppercase tracking-wider mt-1 mb-3"
                  style={{ color: service.accent }}
                >
                  {service.tagline}
                </p>
                <p className="text-sm text-on-surface-variant leading-relaxed mb-5">
                  {service.desc}
                </p>

                <ul className="space-y-2.5 mt-auto pt-4 border-t border-outline-variant/80">
                  {service.points.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2 text-xs text-on-surface-variant leading-relaxed"
                    >
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0 mt-0.5"
                        style={{ color: service.accent }}
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 p-6 rounded-card border border-outline-variant bg-surface-container">
            <div>
              <h3 className="text-title-medium font-semibold text-on-surface">
                Not sure where to start your agentic journey?
              </h3>
              <p className="text-sm text-on-surface-variant mt-0.5">
                Start with a focused advisory sprint or engage our engineering team for full
                end-to-end delivery.
              </p>
            </div>
            <Link
              href="/signup"
              className="group shrink-0 inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-6 py-3 rounded-card text-sm font-bold transition-all duration-300 shadow-md shadow-primary/20 hover:shadow-primary/30"
            >
              Start a Conversation
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </section>

      {/* ── INTERACTIVE CANVAS PREVIEW (Triggers, Conditions, Custom Nodes, OOTB) ── */}
      <section className="px-6 py-20 md:py-28 border-t border-outline-variant bg-surface-container">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-14">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-chip bg-primary/10 border border-primary/20 text-primary text-xs font-semibold uppercase tracking-wider mb-3">
              <Workflow className="h-3.5 w-3.5" />
              Live Agent Execution Architecture
            </div>
            <h2 className="text-headline-large md:text-display-small text-on-surface font-normal tracking-tight text-balance mb-4">
              Trigger, branch, and orchestrate <span className="text-primary">visually</span>
            </h2>
            <p className="text-on-surface-variant text-lg max-w-2xl mx-auto">
              From incoming webhooks or scheduled cron triggers to intelligent conditional
              branching, pre-built enterprise connectors, and custom Python nodes.
            </p>
          </div>

          {/* Canvas Card */}
          <div className="relative rounded-card border border-outline-variant bg-surface-container-low shadow-xl shadow-slate-200/50 p-6 md:p-10 overflow-hidden">
            {/* Dot grid */}
            <div
              className="absolute inset-0 opacity-[0.035]"
              style={{
                backgroundImage:
                  'radial-gradient(circle, var(--on-surface-variant) 1px, transparent 1px)',
                backgroundSize: '24px 24px',
              }}
            />

            {/* Top Bar Mockup */}
            <div className="relative flex flex-wrap items-center justify-between pb-6 mb-8 border-b border-outline-variant gap-4">
              <div className="flex items-center gap-3">
                <div className="flex gap-1.5">
                  <div className="h-3 w-3 rounded-chip bg-destructive" />
                  <div className="h-3 w-3 rounded-chip bg-warning" />
                  <div className="h-3 w-3 rounded-chip bg-success" />
                </div>
                <span className="text-xs font-semibold text-on-surface-variant pl-2">
                  Customer Support AI Agent · v2.4 (Active)
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-chip bg-success-container text-on-success-container border border-outline-variant font-medium">
                  <CircleDot className="h-3 w-3 text-success animate-pulse" />
                  Live Running
                </span>
                <span className="px-2.5 py-1 rounded-chip bg-surface-container-high text-on-surface-variant border border-outline-variant font-medium">
                  RBAC: Builder+
                </span>
              </div>
            </div>

            {/* Nodes Layout */}
            <div className="relative flex flex-col lg:flex-row items-center justify-center gap-3 lg:gap-5 py-4">
              {/* 1. Multiple Triggers */}
              <WorkflowPreviewNode
                icon={Zap}
                label="Trigger Source"
                subtitle="Webhook / REST API"
                color="var(--primary)"
                active={activeStep === 0}
              />

              <ChevronRight
                className={`h-5 w-5 hidden lg:block transition-colors duration-300 ${
                  activeStep === 0 ? 'text-primary' : 'text-inverse-on-surface'
                }`}
              />

              {/* 2. Conditional Execution */}
              <WorkflowPreviewNode
                icon={Split}
                label="Conditional Router"
                subtitle="If SLA < 1h OR High Tier"
                color="var(--warning)"
                active={activeStep === 1}
              />

              <ChevronRight
                className={`h-5 w-5 hidden lg:block transition-colors duration-300 ${
                  activeStep === 1 ? 'text-primary' : 'text-inverse-on-surface'
                }`}
              />

              {/* 3. Out of Box System */}
              <WorkflowPreviewNode
                icon={Database}
                label="OOTB System"
                subtitle="PostgreSQL + Vector Query"
                color="var(--success)"
                active={activeStep === 2}
              />

              <ChevronRight
                className={`h-5 w-5 hidden lg:block transition-colors duration-300 ${
                  activeStep === 2 ? 'text-primary' : 'text-inverse-on-surface'
                }`}
              />

              {/* 4. AI Agent Node */}
              <WorkflowPreviewNode
                icon={Bot}
                label="Reasoning Agent"
                subtitle="Claude / GPT / Gemini"
                color="var(--info)"
                active={activeStep === 3}
              />

              <ChevronRight
                className={`h-5 w-5 hidden lg:block transition-colors duration-300 ${
                  activeStep === 3 ? 'text-primary' : 'text-inverse-on-surface'
                }`}
              />

              {/* 5. Custom Node & Dispatch */}
              <WorkflowPreviewNode
                icon={Code2}
                label="Custom Node"
                subtitle="Slack + CRM Sync"
                color="var(--tertiary)"
                active={activeStep === 4}
              />
            </div>

            {/* Step Explanation Banner */}
            <div className="mt-8 p-4 rounded-field bg-surface-container border border-outline-variant/80 text-xs md:text-sm text-on-surface-variant flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-bold text-primary">Step {activeStep + 1} of 5:</span>
                <span>
                  {activeStep === 0 &&
                    'Webhook event received with payload verification and rate limiting.'}
                  {activeStep === 1 &&
                    'Dynamic conditional logic evaluates user tier and routes execution path.'}
                  {activeStep === 2 &&
                    'Out-of-the-box DB connector runs vector search for relevant customer history.'}
                  {activeStep === 3 &&
                    'AI Agent processes context with tool calling and strict response guardrails.'}
                  {activeStep === 4 &&
                    'Custom Python node executes enterprise CRM update and notifies Slack channel.'}
                </span>
              </div>
              <div className="text-on-surface-variant font-mono text-label-small shrink-0">
                Latency: 184ms · Token Cost: $0.0018
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 1: DEPLOYMENT FLEXIBILITY (HOSTED VS SHARED) ── */}
      <section className="px-6 py-20 md:py-28 border-t border-outline-variant bg-surface-container-low">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-chip bg-primary/10 border border-primary/20 text-primary text-xs font-semibold uppercase tracking-wider mb-3">
              <Server className="h-3.5 w-3.5" />
              Deployment Flexibility
            </div>
            <h2 className="text-headline-large md:text-display-small font-normal tracking-tight text-balance mb-4">
              Your Infrastructure, or Our Managed Cloud
            </h2>
            <p className="text-on-surface-variant text-lg max-w-2xl mx-auto">
              Run Enterprise Agent Platform on your own private infrastructure for strict
              compliance, or spin up on our scalable shared cloud instantly.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Self-Hosted / On-Prem */}
            <div className="p-8 md:p-10 rounded-card border-2 border-primary/25 bg-surface-container-low shadow-sm hover:shadow-xl transition-all duration-300">
              <div className="flex items-center justify-between mb-6">
                <div className="h-12 w-12 rounded-card bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                  <Server className="h-6 w-6" />
                </div>
                <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-chip bg-primary/10 text-primary">
                  Private &amp; Air-Gapped
                </span>
              </div>
              <h3 className="text-headline-small font-normal text-on-surface mb-2">
                Self-Hosted Dedicated Platform
              </h3>
              <p className="text-on-surface-variant text-sm mb-6 leading-relaxed">
                Deploy inside your own AWS/GCP/Azure VPC or on-premise hardware. Zero data leaves
                your perimeter.
              </p>
              <ul className="space-y-3.5 text-sm text-on-surface-variant">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                  <span>
                    <strong>100% Data Sovereignty:</strong> Prompts, credentials &amp; logs remain
                    within your VPC.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                  <span>
                    <strong>Docker &amp; Kubernetes Native:</strong> Helm charts, Docker Compose,
                    air-gapped readiness.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                  <span>
                    <strong>Internal Network Access:</strong> Direct query access to internal
                    databases, SAP, and legacy APIs.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                  <span>
                    <strong>Bring Your Own LLM:</strong> Route through local Ollama, vLLM, or
                    dedicated Azure OpenAI endpoints.
                  </span>
                </li>
              </ul>
            </div>

            {/* Managed Shared Cloud */}
            <div className="p-8 md:p-10 rounded-card border border-outline-variant bg-surface-container-low shadow-sm hover:shadow-xl transition-all duration-300">
              <div className="flex items-center justify-between mb-6">
                <div className="h-12 w-12 rounded-card bg-info-container border border-info/20 flex items-center justify-center text-info">
                  <Cloud className="h-6 w-6" />
                </div>
                <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-chip bg-info-container text-on-info-container">
                  Instant Setup
                </span>
              </div>
              <h3 className="text-headline-small font-normal text-on-surface mb-2">
                Shared Multi-Tenant Cloud
              </h3>
              <p className="text-on-surface-variant text-sm mb-6 leading-relaxed">
                Instant provisioning with zero infrastructure maintenance. Built for fast-moving
                teams and production workloads.
              </p>
              <ul className="space-y-3.5 text-sm text-on-surface-variant">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-info shrink-0" />
                  <span>
                    <strong>Zero Ops Overhead:</strong> Managed upgrades, automatic backups, and
                    99.95% uptime SLA.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-info shrink-0" />
                  <span>
                    <strong>Isolated Multi-Tenancy:</strong> Strict tenant boundaries, KMS-backed
                    encrypted secrets.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-info shrink-0" />
                  <span>
                    <strong>Elastic Auto-Scaling:</strong> From 10 to 1,000,000 executions per day
                    without throttling.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-info shrink-0" />
                  <span>
                    <strong>Global Low-Latency Edge:</strong> Execute webhooks and triggers close to
                    your users worldwide.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 2: MULTIPLE TRIGGERS ── */}
      <section className="px-6 py-20 md:py-28 border-t border-outline-variant bg-surface-container">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-chip bg-warning-container border border-outline-variant text-on-warning-container text-xs font-semibold uppercase tracking-wider mb-3">
              <Zap className="h-3.5 w-3.5" />
              Any Event. Any Schedule.
            </div>
            <h2 className="text-headline-large md:text-display-small font-normal tracking-tight text-balance mb-4">
              Multiple Triggers to Wake Up Your Agents
            </h2>
            <p className="text-on-surface-variant text-lg max-w-2xl mx-auto">
              Never poll manually. Run agents on clockwork schedules, incoming webhooks, stream
              messages, or human-in-the-loop decisions.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Trigger 1: Scheduler / CRON */}
            <div className="p-6 rounded-card border border-outline-variant bg-surface-container-low shadow-sm hover:shadow-lg transition-all duration-300">
              <div className="h-10 w-10 rounded-field bg-primary/10 text-primary flex items-center justify-center mb-4">
                <Calendar className="h-5 w-5" />
              </div>
              <h3 className="text-title-large font-medium text-on-surface mb-1">CRON Scheduler</h3>
              <p className="text-xs text-on-surface-variant mb-4 font-mono">
                cron: &quot;0 8 * * 1-5&quot;
              </p>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Run daily executive digests, nightly database reconciliations, and periodic
                synchronization routines automatically.
              </p>
            </div>

            {/* Trigger 2: Webhooks & REST */}
            <div className="p-6 rounded-card border border-outline-variant bg-surface-container-low shadow-sm hover:shadow-lg transition-all duration-300">
              <div className="h-10 w-10 rounded-field bg-info-container text-on-info-container flex items-center justify-center mb-4">
                <Globe className="h-5 w-5" />
              </div>
              <h3 className="text-title-large font-medium text-on-surface mb-1">
                REST API &amp; Webhooks
              </h3>
              <p className="text-xs text-on-surface-variant mb-4 font-mono">
                POST /api/v1/agents/invoke
              </p>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Trigger agents directly from microservices, Stripe, GitHub, or Shopify. Supports
                synchronous &amp; async execution.
              </p>
            </div>

            {/* Trigger 3: Event Streams & Queues */}
            <div className="p-6 rounded-card border border-outline-variant bg-surface-container-low shadow-sm hover:shadow-lg transition-all duration-300">
              <div className="h-10 w-10 rounded-field bg-success-container text-on-success-container flex items-center justify-center mb-4">
                <Radio className="h-5 w-5" />
              </div>
              <h3 className="text-title-large font-medium text-on-surface mb-1">
                Event Streams &amp; Queues
              </h3>
              <p className="text-xs text-on-surface-variant mb-4 font-mono">
                Kafka · SQS · RabbitMQ
              </p>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Consume high-volume message streams. Process customer events, change-data-capture
                logs, or IoT telemetry in real-time.
              </p>
            </div>

            {/* Trigger 4: Inbound Communications */}
            <div className="p-6 rounded-card border border-outline-variant bg-surface-container-low shadow-sm hover:shadow-lg transition-all duration-300">
              <div className="h-10 w-10 rounded-field bg-tertiary-container text-on-tertiary-container flex items-center justify-center mb-4">
                <Mail className="h-5 w-5" />
              </div>
              <h3 className="text-title-large font-medium text-on-surface mb-1">
                Inbound Email &amp; Chat
              </h3>
              <p className="text-xs text-on-surface-variant mb-4 font-mono">
                IMAP · Slack · MS Teams
              </p>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Activate agents upon incoming customer emails, PDF attachments, Slack slash
                commands, or support tickets.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 3: CONDITIONAL EXECUTION & SMART ROUTING ── */}
      <section className="px-6 py-20 md:py-28 border-t border-outline-variant bg-surface-container-low">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-chip bg-primary/10 border border-primary/20 text-primary text-xs font-semibold uppercase tracking-wider mb-4">
                <Split className="h-3.5 w-3.5" />
                Intelligent Control Flow
              </div>
              <h2 className="text-3xl md:text-5xl font-medium tracking-tight mb-6">
                Conditional Execution, Branching &amp; Loops
              </h2>
              <p className="text-on-surface-variant text-lg leading-relaxed mb-8">
                Autonomous agents are not linear pipelines. Power dynamic decision-making with
                conditional branches, iterative loops, and resilient fallback paths.
              </p>

              <div className="space-y-4">
                <div className="p-4 rounded-card border border-outline-variant bg-surface-container flex gap-4">
                  <div className="h-10 w-10 rounded-field bg-warning-container text-warning flex items-center justify-center shrink-0">
                    <Split className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-on-surface text-base">
                      Multi-Condition Branching
                    </h4>
                    <p className="text-sm text-on-surface-variant mt-0.5">
                      Route workflows dynamically based on JSON payloads, intent sentiment, customer
                      tier, or confidence scores.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-card border border-outline-variant bg-surface-container flex gap-4">
                  <div className="h-10 w-10 rounded-field bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Bot className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-on-surface text-base">
                      LLM Semantic Intent Routing
                    </h4>
                    <p className="text-sm text-on-surface-variant mt-0.5">
                      Let an LLM classify incoming requests and route execution to specialized
                      sub-agents with strict output schemas.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-card border border-outline-variant bg-surface-container flex gap-4">
                  <div className="h-10 w-10 rounded-field bg-success-container0/10 text-success flex items-center justify-center shrink-0">
                    <RotateCcw className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-on-surface text-base">
                      Automatic Fallbacks &amp; Retries
                    </h4>
                    <p className="text-sm text-on-surface-variant mt-0.5">
                      Never fail on API errors. Auto-failover from OpenAI to Anthropic or
                      self-hosted models when rate-limited.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Visual Logic Diagram Mockup */}
            <div className="rounded-card border border-outline-variant bg-inverse-surface text-inverse-on-surface p-6 md:p-8 shadow-xl">
              <div className="flex items-center justify-between pb-4 mb-6 border-b border-inverse-on-surface/15">
                <span className="text-xs font-mono text-inverse-on-surface/70">
                  Router Node :: Execution Plan
                </span>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-chip bg-success-container0/20 text-on-success-container">
                  Evaluated: True
                </span>
              </div>

              <div className="space-y-4 font-mono text-xs">
                <div className="p-3.5 rounded-field bg-inverse-on-surface/10 border border-inverse-on-surface/20">
                  <div className="text-secondary font-bold mb-1">IF condition_match:</div>
                  <div className="text-inverse-on-surface">
                    payload.priority == &quot;critical&quot; &amp;&amp; agent.confidence &gt;= 0.85
                  </div>
                  <div className="mt-2 text-on-success-container flex items-center gap-1.5 text-label-small">
                    <Check className="h-3.5 w-3.5" /> Branch taken: Execute Autonomous Resolution
                    Sub-Agent
                  </div>
                </div>

                <div className="p-3.5 rounded-field bg-inverse-on-surface/5 border border-inverse-on-surface/15 opacity-60">
                  <div className="text-on-warning-container font-bold mb-1">
                    ELSE IF human_required:
                  </div>
                  <div className="text-inverse-on-surface/70">
                    Route to Human-in-the-Loop Slack Approval Gate
                  </div>
                </div>

                <div className="p-3.5 rounded-field bg-inverse-on-surface/5 border border-inverse-on-surface/15 opacity-60">
                  <div className="text-on-error-container font-bold mb-1">
                    ON_FAILURE (Rate Limit / Timeout):
                  </div>
                  <div className="text-inverse-on-surface/70">
                    Switch provider to Azure OpenAI Backup · Retry with backoff
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 4: OUT-OF-THE-BOX NODES FOR COMMON SYSTEMS ── */}
      <section className="px-6 py-20 md:py-28 border-t border-outline-variant bg-surface-container">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-14">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-chip bg-success-container border border-outline-variant text-on-success-container text-xs font-semibold uppercase tracking-wider mb-3">
              <Plug className="h-3.5 w-3.5" />
              50+ Pre-Built Integrations
            </div>
            <h2 className="text-headline-large md:text-display-small font-normal tracking-tight text-balance mb-4">
              Out-of-the-Box Nodes for Common Systems
            </h2>
            <p className="text-on-surface-variant text-lg max-w-2xl mx-auto">
              Connect to your databases, vector stores, enterprise apps, and LLMs without writing
              glue code.
            </p>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center justify-center gap-2 mt-8">
              {(
                [
                  { id: 'all', label: 'All Systems' },
                  { id: 'data', label: 'Databases & Vector' },
                  { id: 'apps', label: 'Enterprise Apps' },
                  { id: 'ai', label: 'AI Models' },
                  { id: 'triggers', label: 'Triggers & Ops' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveCategory(tab.id)}
                  className={`px-4 py-2 rounded-field text-sm font-semibold transition-all duration-200 ${
                    activeCategory === tab.id
                      ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                      : 'bg-surface-container-low text-on-surface-variant border border-outline-variant hover:border-outline hover:bg-surface-container'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grid of Nodes */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {[
              { icon: Database, name: 'PostgreSQL', cat: 'data', color: 'var(--primary)' },
              { icon: Database, name: 'MongoDB', cat: 'data', color: 'var(--success)' },
              { icon: Database, name: 'Redis', cat: 'data', color: 'var(--destructive)' },
              { icon: Database, name: 'Qdrant Vector', cat: 'data', color: 'var(--destructive)' },
              { icon: Database, name: 'Pinecone', cat: 'data', color: 'var(--on-surface)' },
              { icon: Database, name: 'Snowflake', cat: 'data', color: 'var(--info)' },
              { icon: MessageSquare, name: 'Slack', cat: 'apps', color: 'var(--primary)' },
              { icon: Users, name: 'Salesforce', cat: 'apps', color: 'var(--info)' },
              { icon: Layers, name: 'SAP ERP', cat: 'apps', color: 'var(--info)' },
              { icon: Mail, name: 'Email / SMTP', cat: 'apps', color: 'var(--destructive)' },
              { icon: FileText, name: 'Google Workspace', cat: 'apps', color: 'var(--success)' },
              { icon: Users, name: 'HubSpot', cat: 'apps', color: 'var(--tertiary)' },
              { icon: Bot, name: 'OpenAI (GPT-4o)', cat: 'ai', color: 'var(--success)' },
              { icon: Bot, name: 'Anthropic Claude', cat: 'ai', color: 'var(--tertiary)' },
              { icon: Bot, name: 'Google Gemini', cat: 'ai', color: 'var(--info)' },
              { icon: Cpu, name: 'Ollama / Local', cat: 'ai', color: 'var(--warning)' },
              { icon: Bot, name: 'vLLM Endpoints', cat: 'ai', color: 'var(--primary)' },
              { icon: FileText, name: 'PDF Document OCR', cat: 'ai', color: 'var(--tertiary)' },
              { icon: Calendar, name: 'CRON Scheduler', cat: 'triggers', color: 'var(--primary)' },
              { icon: Globe, name: 'REST / Webhooks', cat: 'triggers', color: 'var(--info)' },
              { icon: Radio, name: 'Kafka Streams', cat: 'triggers', color: 'var(--on-surface)' },
              { icon: Key, name: 'Secret Vault', cat: 'triggers', color: 'var(--warning)' },
              {
                icon: ShieldCheck,
                name: 'RBAC Policy Gate',
                cat: 'triggers',
                color: 'var(--success)',
              },
              { icon: Code2, name: 'Custom SDK Node', cat: 'triggers', color: 'var(--primary)' },
            ]
              .filter((item) => activeCategory === 'all' || item.cat === activeCategory)
              .map((node) => (
                <div
                  key={node.name}
                  className="p-4 rounded-card border border-outline-variant bg-surface-container-low hover:border-primary/40 hover:shadow-md transition-all duration-300 flex flex-col items-center text-center group"
                >
                  <div
                    className="h-11 w-11 rounded-field flex items-center justify-center mb-2.5 transition-transform group-hover:scale-110"
                    style={{ backgroundColor: `${node.color}15`, color: node.color }}
                  >
                    <node.icon className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-bold text-on-surface">{node.name}</span>
                </div>
              ))}
          </div>
        </div>
      </section>

      {/* ── SECTION 5: DEFINE YOUR OWN NODES (DEV SDK) ── */}
      <section className="px-6 py-20 md:py-28 border-t border-outline-variant bg-surface-container-low">
        <div className="max-w-5xl mx-auto">
          <div className="relative rounded-card border border-primary/15 bg-surface-container-low p-8 md:p-14 overflow-hidden shadow-sm">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-chip bg-primary/10 border border-primary/20 text-primary text-xs font-semibold uppercase tracking-wider mb-6">
                  <Code2 className="h-3.5 w-3.5" />
                  Developer Node SDK
                </div>
                <h2 className="text-headline-large md:text-display-small font-normal tracking-tight text-balance mb-4">
                  Define your own custom nodes
                </h2>
                <p className="text-on-surface-variant leading-relaxed mb-6">
                  Write custom agent logic in Python or TypeScript. Package them with Pydantic type
                  safety, hot-reload during development, and share across teams via your private
                  node registry.
                </p>
                <ul className="space-y-3">
                  {[
                    'Type-safe inputs, outputs & parameter schemas',
                    'Hot-reload during local agent development',
                    'Direct access to DB connections, LLM clients, and vector search',
                    'Private organizational registry with semantic versioning',
                    'Full automated test harness included',
                  ].map((item) => (
                    <li
                      key={item}
                      className="flex items-center gap-2 text-sm text-on-surface-variant"
                    >
                      <Check className="h-4 w-4 text-primary shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Code preview */}
              <div className="rounded-card border border-inverse-on-surface/15 bg-inverse-surface p-6 font-mono text-xs overflow-x-auto text-inverse-on-surface shadow-2xl">
                <div className="flex items-center justify-between mb-4 border-b border-inverse-on-surface/15 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="h-3 w-3 rounded-chip bg-destructive/80" />
                    <div className="h-3 w-3 rounded-chip bg-warning/80" />
                    <div className="h-3 w-3 rounded-chip bg-success-container0/80" />
                    <span className="ml-2 text-xs text-inverse-on-surface/70">
                      custom_agent_node.py
                    </span>
                  </div>
                  <span className="text-label-small text-secondary font-bold">PYTHON SDK</span>
                </div>
                <pre className="leading-relaxed">
                  <code>{`from eap import AgentNode, Field, Context

class CustomerSupportResolver(AgentNode):
    """Custom Node with Vector Store + CRM action."""
    
    ticket_id: str = Field(description="Unique ticket ID")
    urgency_score: float = Field(default=0.0)
    
    async def run(self, ctx: Context):
        # 1. Vector similarity search on internal docs
        kb_chunks = await ctx.vector_db.search(
            collection="knowledge_base",
            query=ctx.input.text,
            top_k=3
        )
        
        # 2. Invoke designated agent model
        resolution = await ctx.agent.execute(
            system="Resolve enterprise support ticket",
            context=kb_chunks
        )
        
        return {
            "resolved": True,
            "response": resolution.text,
            "latency_ms": ctx.elapsed_ms
        }`}</code>
                </pre>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 6: ENTERPRISE RBAC & OBSERVABILITY ── */}
      <section className="px-6 py-20 md:py-28 border-t border-outline-variant bg-surface-container">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">
            {/* RBAC Column */}
            <div>
              <div className="flex items-center gap-3 mb-6">
                <div className="h-10 w-10 rounded-field bg-warning-container border border-warning/20 flex items-center justify-center">
                  <Lock className="h-5 w-5 text-warning" />
                </div>
                <h3 className="type-headline-small">Enterprise RBAC &amp; Governance</h3>
              </div>
              <p className="text-on-surface-variant mb-8 leading-relaxed">
                Granular permissions that scale with your organization. Control who can build
                agents, execute workflows, approve high-risk actions, and view execution telemetry.
              </p>
              <div className="space-y-3.5">
                {[
                  {
                    role: 'Admin',
                    perms: 'Org management · API key rotation · Audit trail · SSO / SAML',
                    color: 'var(--destructive)',
                  },
                  {
                    role: 'Agent Builder',
                    perms: 'Create agents · Define custom nodes · Deploy to staging/prod',
                    color: 'var(--warning)',
                  },
                  {
                    role: 'Operator',
                    perms: 'Trigger executions · Review approval gates · Monitor runs',
                    color: 'var(--success)',
                  },
                  {
                    role: 'Auditor & Viewer',
                    perms: 'Read-only access · Cost & token analytics · Compliance logs',
                    color: 'var(--primary)',
                  },
                ].map((item) => (
                  <div
                    key={item.role}
                    className="flex items-start gap-3 p-4 rounded-field border border-outline-variant bg-surface-container-low hover:bg-surface-container shadow-sm transition-colors duration-300"
                  >
                    <div
                      className="h-8 w-8 rounded-field flex items-center justify-center text-xs font-bold text-white shrink-0 mt-0.5"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${item.color} 12%, transparent)`,
                        color: item.color,
                      }}
                    >
                      {item.role[0]}
                    </div>
                    <div>
                      <div className="font-semibold text-on-surface text-sm">{item.role}</div>
                      <div className="text-xs text-on-surface-variant mt-0.5">{item.perms}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Observability Column */}
            <div>
              <div className="flex items-center gap-3 mb-6">
                <div className="h-10 w-10 rounded-field bg-tertiary-container border border-tertiary/20 flex items-center justify-center">
                  <BarChart3 className="h-5 w-5 text-tertiary" />
                </div>
                <h3 className="type-headline-small">Full Telemetry &amp; MELT Observability</h3>
              </div>
              <p className="text-on-surface-variant mb-8 leading-relaxed">
                Complete observability out-of-the-box. Every agent execution, node transition, and
                tool call is traced, measured for token spend, and logged.
              </p>
              <div className="space-y-3.5">
                {[
                  {
                    icon: Activity,
                    metric: 'Metrics & Cost',
                    desc: 'Real-time token usage, cost attribution, and node latency',
                    value: '$0.0012 avg',
                    color: 'var(--primary)',
                  },
                  {
                    icon: Zap,
                    metric: 'Events & State',
                    desc: 'Trigger fires, conditional evaluations, tool call transitions',
                    value: 'Real-time',
                    color: 'var(--info)',
                  },
                  {
                    icon: FileText,
                    metric: 'Structured Logs',
                    desc: 'Correlation IDs for end-to-end debugging across microservices',
                    value: 'Immutable',
                    color: 'var(--success)',
                  },
                  {
                    icon: GitBranch,
                    metric: 'Distributed Tracing',
                    desc: 'OpenTelemetry-compliant waterfall spans for every node execution',
                    value: 'End-to-End',
                    color: 'var(--warning)',
                  },
                ].map((item) => (
                  <div
                    key={item.metric}
                    className="flex items-center justify-between p-4 rounded-field border border-outline-variant bg-surface-container-low hover:bg-surface-container shadow-sm transition-colors duration-300 group"
                  >
                    <div className="flex items-center gap-3">
                      <item.icon
                        className="h-4 w-4 transition-transform group-hover:scale-110"
                        style={{ color: item.color }}
                      />
                      <div>
                        <div className="font-semibold text-on-surface text-sm">{item.metric}</div>
                        <div className="text-xs text-on-surface-variant">{item.desc}</div>
                      </div>
                    </div>
                    <span
                      className="text-xs font-bold px-2.5 py-1 rounded-field"
                      style={{
                        backgroundColor: `${item.color}15`,
                        color: item.color,
                      }}
                    >
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 7: BUILT-IN CAPABILITIES & PLATFORM COMPARISON ── */}
      <section
        id="comparison"
        className="px-6 py-20 md:py-28 border-t border-outline-variant bg-surface-container-low"
      >
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="text-center max-w-3xl mx-auto mb-14">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-container text-on-primary-container text-xs font-medium mb-4">
              <Sparkles className="h-3.5 w-3.5" />
              Why Teams Choose Enterprise LLM Gateway
            </div>
            <h2 className="text-headline-large md:text-display-small text-on-surface font-normal tracking-tight text-balance mb-4">
              Built for production agents, not just prototypes
            </h2>
            <p className="text-on-surface-variant text-base md:text-lg leading-relaxed">
              Combine deterministic orchestration, multi-provider tool calling, cited RAG, and
              enterprise governance out of the box—without stitching five separate platforms
              together.
            </p>
          </div>

          {/* Built-In Today Pillars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-16">
            {[
              {
                icon: Bot,
                title: 'Agents & MCP Hub',
                accent: 'var(--primary)',
                items: [
                  'Multi-provider LLM agents with tool calling',
                  'Unified MCP Hub with OAuth & auto-discovery',
                  'Per-tool Agent vs. Gateway governance toggles',
                ],
              },
              {
                icon: FileText,
                title: 'Knowledge & Extraction',
                accent: 'var(--info)',
                items: [
                  'Hybrid RAG search with source citations',
                  'Structured document extraction & chunking',
                  'Engine-agnostic NLP & NER analysis',
                ],
              },
              {
                icon: Plug,
                title: 'Connectors & Channels',
                accent: 'var(--success)',
                items: [
                  'Gmail & Outlook mail readers',
                  'Email, Webhook & structured Log alerts',
                  'REST API requests, DB nodes & S3 watcher',
                ],
              },
              {
                icon: ShieldCheck,
                title: 'Guardrails & Governance',
                accent: 'var(--warning)',
                items: [
                  'PII, content & output guardrails',
                  'Human-in-the-loop approval gates',
                  'End-to-end tracing, cost audit & RBAC',
                ],
              },
            ].map((pillar) => (
              <div
                key={pillar.title}
                className="p-5 rounded-card border border-outline-variant bg-surface-container hover:border-primary/40 transition-colors duration-300"
              >
                <div
                  className="h-9 w-9 rounded-field flex items-center justify-center mb-4"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${pillar.accent} 12%, transparent)`,
                    color: pillar.accent,
                  }}
                >
                  <pillar.icon className="h-4.5 w-4.5" />
                </div>
                <h3 className="text-title-medium font-semibold text-on-surface mb-3">
                  {pillar.title}
                </h3>
                <ul className="space-y-2">
                  {pillar.items.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 text-xs text-on-surface-variant leading-relaxed"
                    >
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0 mt-0.5"
                        style={{ color: pillar.accent }}
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Capability-First Comparison Matrix */}
          <div className="rounded-card border border-outline-variant bg-surface-container overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-container-high/60">
                    <th className="py-4 px-6 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                      Platform Type
                    </th>
                    <th className="py-4 px-6 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                      Best For
                    </th>
                    <th className="py-4 px-6 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                      Typical Gap We Solve
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {[
                    {
                      type: 'Workflow Automators',
                      bestFor: 'Deterministic backend integrations',
                      gap: 'Enterprise multi-tenant governance, built-in RBAC & compliance guardrails',
                      highlight: false,
                    },
                    {
                      type: 'No-Code Connector Tools',
                      bestFor: 'Fast, lightweight SaaS triggers',
                      gap: 'Multi-step reasoning, cited RAG, HITL approval gates & predictable costs',
                      highlight: false,
                    },
                    {
                      type: 'RAG App Builders',
                      bestFor: 'Chatbots & knowledge Q&A UIs',
                      gap: 'Event-driven streaming, operational workflows & tenant policy enforcement',
                      highlight: false,
                    },
                    {
                      type: 'Python Flow Frameworks',
                      bestFor: 'Custom code-first experimentation',
                      gap: 'Out-of-the-box RBAC, approval gates, MCP federation & execution audit dashboards',
                      highlight: false,
                    },
                    {
                      type: 'Closed AIOps Suites',
                      bestFor: 'Turnkey legacy ITSM ecosystems',
                      gap: 'Open model/tool choice (MCP), custom workflows & lower vendor lock-in',
                      highlight: false,
                    },
                    {
                      type: 'Enterprise LLM Gateway',
                      bestFor: 'Governed multi-tenant agentic ops',
                      gap: 'Deterministic tools + LLM reasoning + cited RAG + MCP Hub + guardrails + MELT tracing',
                      highlight: true,
                    },
                  ].map((row) => (
                    <tr
                      key={row.type}
                      className={
                        row.highlight
                          ? 'bg-primary-container/35'
                          : 'hover:bg-surface-container-high/40 transition-colors'
                      }
                    >
                      <td className="py-4 px-6 text-sm font-semibold text-on-surface whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {row.highlight && (
                            <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                          )}
                          <span className={row.highlight ? 'text-primary' : ''}>{row.type}</span>
                        </div>
                      </td>
                      <td className="py-4 px-6 text-sm text-on-surface-variant">{row.bestFor}</td>
                      <td className="py-4 px-6 text-sm text-on-surface">{row.gap}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* ── FINAL CTA ── */}
      <section className="px-6 py-20 md:py-28 border-t border-outline-variant bg-surface-container">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-3xl md:text-5xl font-medium tracking-tight mb-6">
            Ready to deploy your enterprise agents?
          </h2>
          <p className="text-on-surface-variant text-lg max-w-xl mx-auto mb-10">
            Start free on our shared cloud, or talk to our team for a private, dedicated on-premise
            installation.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/signup"
              className="group w-full sm:w-auto flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-10 py-4 rounded-card text-lg font-bold transition-all duration-300 shadow-xl shadow-primary/20 hover:shadow-primary/30 hover:scale-[1.02] active:scale-[0.98]"
            >
              Get Started Free
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              href="/admin"
              className="w-full sm:w-auto flex items-center justify-center gap-2 text-on-surface-variant hover:text-on-surface text-lg font-semibold transition-colors duration-300"
            >
              Explore Console
              <ChevronRight className="h-5 w-5" />
            </Link>
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="px-6 py-12 border-t border-outline-variant bg-surface-container-low">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-field bg-primary flex items-center justify-center">
              <Workflow className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="text-lg font-bold tracking-tight text-primary">
              Enterprise Agent Platform
            </span>
          </div>
          <div className="flex gap-8 text-sm text-on-surface-variant font-medium">
            <Link href="#" className="hover:text-primary transition-colors duration-200">
              Documentation
            </Link>
            <Link href="#" className="hover:text-primary transition-colors duration-200">
              Privacy
            </Link>
            <Link href="#" className="hover:text-primary transition-colors duration-200">
              Terms
            </Link>
            <Link href="#" className="hover:text-primary transition-colors duration-200">
              GitHub
            </Link>
          </div>
          <p className="text-sm text-on-surface-variant">
            &copy; {new Date().getFullYear()} Enterprise Agent Platform. All rights reserved.
          </p>
        </div>
      </footer>

      {/* ── GLOBAL KEYFRAMES ── */}
      <style jsx global>{`
        @keyframes float {
          0% {
            transform: translateY(0px);
          }
          100% {
            transform: translateY(-12px);
          }
        }
      `}</style>
    </main>
  );
}
