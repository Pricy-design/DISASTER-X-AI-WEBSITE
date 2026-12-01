import { ArrowRight, CheckCircle2, Clock, Cpu, Loader2, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { buildCollaborativeAgentPlan } from '../services/inferenceAdapter';
import {
  AgentExecutionStatus,
  CollaborativePlan,
  MissionAssessment,
} from '../types/disaster';
import { MissionSelectorBar } from './MissionSelectorBar';

interface AgenticResponsePlannerProps {
  missions: MissionAssessment[];
  activeMission: MissionAssessment;
  onSelectMission: (missionId: string) => void;
  onPlanUpdated: (plan: CollaborativePlan) => void;
}

function AgentStatusLabel({ status }: { status: AgentExecutionStatus }) {
  if (status === 'Completed') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs text-emerald-400 font-semibold">
        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Completed</span>
      </span>
    );
  }
  if (status === 'Running') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs text-yellow-400 font-semibold">
        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
        <span>Processing</span>
      </span>
    );
  }
  if (status === 'Queued') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-400">
        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Queued</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-500">
      <span>Standby</span>
    </span>
  );
}

export function AgenticResponsePlanner({
  missions,
  activeMission,
  onSelectMission,
  onPlanUpdated,
}: AgenticResponsePlannerProps) {
  const [plan, setPlan] = useState<CollaborativePlan>(() =>
    buildCollaborativeAgentPlan(activeMission)
  );
  const [statuses, setStatuses] = useState<Record<string, AgentExecutionStatus>>(() => {
    const initial: Record<string, AgentExecutionStatus> = {};
    buildCollaborativeAgentPlan(activeMission).agents.forEach((a) => {
      initial[a.id] = 'Completed';
    });
    return initial;
  });
  const [isRunning, setIsRunning] = useState(false);
  const [liveMessage, setLiveMessage] = useState('');

  useEffect(() => {
    const nextPlan = buildCollaborativeAgentPlan(activeMission);
    setPlan(nextPlan);
    onPlanUpdated(nextPlan);
    const done: Record<string, AgentExecutionStatus> = {};
    nextPlan.agents.forEach((a) => {
      done[a.id] = 'Completed';
    });
    setStatuses(done);
    setIsRunning(false);
  }, [activeMission.id]);

  const handleRunCollaboration = async () => {
    if (isRunning) return;
    setIsRunning(true);
    setLiveMessage('Starting collaborative 5-agent disaster planning pipeline.');

    const freshPlan = buildCollaborativeAgentPlan(activeMission);
    setPlan(freshPlan);

    const queued: Record<string, AgentExecutionStatus> = {};
    freshPlan.agents.forEach((a) => {
      queued[a.id] = 'Queued';
    });
    setStatuses(queued);

    for (const agent of freshPlan.agents) {
      setStatuses((prev) => ({ ...prev, [agent.id]: 'Running' }));
      setLiveMessage(`${agent.name} processing.`);
      await new Promise((r) => setTimeout(r, 240));
      setStatuses((prev) => ({ ...prev, [agent.id]: 'Completed' }));
    }

    onPlanUpdated(freshPlan);
    setIsRunning(false);
    setLiveMessage('All five agents completed. Explainable emergency response plan updated.');
  };

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite">
        {liveMessage}
      </div>

      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-yellow-400">
            Multi-Agent Orchestration · Simulated Explainable Pipeline
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            Agentic AI Response Planner
          </h1>
        </div>

        <button
          type="button"
          disabled={isRunning}
          onClick={() => void handleRunCollaboration()}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-yellow-400 text-slate-950 rounded-md hover:bg-yellow-300 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 focus-visible:outline-offset-2"
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {isRunning ? 'Executing 5-Agent Handoff...' : 'Run Collaborative Agent Plan'}
          </span>
        </button>
      </div>

      <MissionSelectorBar
        label="Target Mission:"
        missions={missions}
        activeMissionId={activeMission.id}
        onSelect={onSelectMission}
      />

      {/* Five-Agent Workflow Visualization Strip */}
      <section
        aria-label="Five-agent workflow sequence"
        className="border border-slate-800 bg-[#0B1324] rounded-lg p-5"
      >
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="font-display text-sm font-semibold text-white">
            Five-Agent Collaboration Flow
          </h2>
          <span className="font-mono text-[11px] text-slate-400">
            Sequential Context Handoff
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {plan.agents.map((agent, idx) => {
            const st = statuses[agent.id] || 'Completed';
            return (
              <div
                key={agent.id}
                className={`p-3.5 rounded-md border transition-colors ${
                  st === 'Running'
                    ? 'border-yellow-400 bg-[#131F3A]'
                    : st === 'Completed'
                      ? 'border-emerald-500/40 bg-[#070D1A]'
                      : 'border-slate-800 bg-[#070D1A]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                  <span className="text-yellow-400 font-bold">0{idx + 1}</span>
                  <AgentStatusLabel status={st} />
                </div>
                <p className="font-display text-xs font-semibold text-white mt-2 leading-snug">
                  {agent.name}
                </p>
                <p className="font-mono text-[11px] text-slate-400 mt-1 tabular-nums">
                  Conf {(agent.confidence * 100).toFixed(0)}% · {agent.latencyMs}ms
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Five Collaborative Agents Detail Cards */}
      <section aria-label="AI agent execution pipeline" className="space-y-4">
        {plan.agents.map((agent, index) => {
          const currentStatus = statuses[agent.id] || 'Completed';
          const isCompleted = currentStatus === 'Completed';

          return (
            <article
              key={agent.id}
              className={`border rounded-lg p-5 transition-colors ${
                currentStatus === 'Running'
                  ? 'border-yellow-400/70 bg-[#111C33]'
                  : 'border-slate-800 bg-[#0B1324]'
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-800">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-md bg-[#060B16] border border-slate-700 flex items-center justify-center font-mono text-xs font-bold text-yellow-400 shrink-0">
                    0{index + 1}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="font-display text-base font-semibold text-white">
                        {agent.name}
                      </h2>
                      <span className="font-mono text-[11px] text-slate-400">
                        · {agent.role}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1">{agent.taskDescription}</p>
                  </div>
                </div>

                <div className="flex items-center gap-5 shrink-0">
                  <div className="text-right font-mono text-xs">
                    <span className="text-slate-400">Confidence </span>
                    <span className="text-white font-semibold tabular-nums">
                      {(agent.confidence * 100).toFixed(0)}%
                    </span>
                  </div>
                  <AgentStatusLabel status={currentStatus} />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4 text-xs">
                <div className="lg:col-span-4 space-y-1.5">
                  <p className="font-mono text-[11px] text-slate-400">Upstream Input Context</p>
                  <p className="text-slate-200 leading-relaxed">{agent.inputContext}</p>
                </div>

                <div className="lg:col-span-8 space-y-2">
                  <p className="font-mono text-[11px] text-slate-400">
                    Agent Output &amp; Evidence Trace
                  </p>
                  {isCompleted ? (
                    <>
                      <p className="text-white font-medium leading-relaxed">
                        {agent.outputSummary}
                      </p>
                      <ul className="space-y-1 text-slate-300 pt-1">
                        {agent.findings.map((finding, fIdx) => (
                          <li key={fIdx} className="flex items-start gap-2">
                            <ArrowRight
                              className="w-3.5 h-3.5 text-yellow-400 shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>{finding}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="text-slate-400 font-mono">
                      {currentStatus === 'Running'
                        ? 'Evaluating upstream detections and geospatial constraints...'
                        : 'Waiting for upstream agent completion...'}
                    </p>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* Unified Explainable Response Action Plan */}
      <section
        aria-label="Explainable emergency response plan"
        className="border border-slate-800 bg-[#0B1324] rounded-lg p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-yellow-400" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Explainable Emergency Response Plan
              </h2>
              <p className="text-xs text-slate-400">
                Synthesized by all 5 agents for {activeMission.name} · Simulated Prototype Plan
              </p>
            </div>
          </div>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {new Date(plan.generatedAt).toLocaleTimeString()} UTC
          </span>
        </div>

        <p className="text-sm text-slate-200 leading-relaxed">{plan.executiveBrief}</p>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {plan.priorities.map((action) => {
            const priorityTone =
              action.priority === 'P1 Immediate'
                ? 'text-rose-400'
                : action.priority === 'P2 Urgent'
                  ? 'text-yellow-400'
                  : 'text-sky-400';

            return (
              <div
                key={action.id}
                className="p-5 rounded-md border border-slate-800 bg-[#070D1A] flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 font-mono text-xs">
                    <span className={`font-bold ${priorityTone}`}>{action.priority}</span>
                    <span className="text-slate-400 tabular-nums">
                      {action.targetCoordinates}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-white">
                    {action.actionTitle}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{action.rationale}</p>
                </div>

                <div className="pt-3 border-t border-slate-800 text-xs">
                  <p className="text-slate-400">Recommended Allocation</p>
                  <p className="font-medium text-yellow-300 mt-0.5">{action.assignedUnits}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
