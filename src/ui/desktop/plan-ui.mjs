// Pure WORK plan rendering. No runtime values are invented in this module.

const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => MAP[char]);
const lines = (items) => (items || []).map((item) => `<li>${esc(item)}</li>`).join('');

function statusLabel(status) {
  return {
    awaiting_approval: 'AWAITING YOU',
    approved: 'APPROVED',
    superseded: 'MODIFIED',
    rejected: 'REJECTED',
    running: 'RUNNING',
    blocked: 'BLOCKED',
    done: 'VERIFIED',
  }[status] || 'UNAVAILABLE';
}

function renderStep(step) {
  const tools = (step.tools || []).map((tool) => `${tool.name} / CLASS ${tool.authority_class}`).join(', ') || 'NO TOOLS';
  return `<article class="plan-step" data-step-id="${esc(step.id)}">
    <div class="plan-step-head"><b>${esc(step.id)}</b><span>${esc(step.objective)}</span></div>
    <div class="plan-step-meta">DEPENDS ${esc((step.depends_on || []).join(', ') || 'NONE')} - TOOLS ${esc(tools)}</div>
    <div class="plan-step-meta">VERIFY ${esc((step.verify || []).join(' AND '))}</div>
    <div class="plan-step-meta">RISK ${esc((step.risks || []).join('; '))}</div>
    <div class="plan-step-meta">ROLLBACK ${esc(step.rollback)}</div>
  </article>`;
}

function renderModifyStep(step) {
  return `<fieldset class="plan-edit-step" data-edit-step="${esc(step.id)}">
    <legend>${esc(step.id)}</legend>
    <input type="hidden" name="step-id" value="${esc(step.id)}">
    <input type="hidden" name="step-depends" value="${esc((step.depends_on || []).join(','))}">
    <label>Objective<input name="step-objective" required maxlength="1000" value="${esc(step.objective)}"></label>
    <label>Tools (comma-separated capability names)<input name="step-tools" value="${esc((step.tools || []).map((tool) => tool.name).join(', '))}"></label>
    <label>Verification (one per line)<textarea name="step-verify" required>${esc((step.verify || []).join('\n'))}</textarea></label>
    <label>Risks (one per line)<textarea name="step-risks" required>${esc((step.risks || []).join('\n'))}</textarea></label>
    <label>Rollback<input name="step-rollback" required maxlength="1000" value="${esc(step.rollback)}"></label>
  </fieldset>`;
}

export function renderPlanCard({ plan, goal = null, error = null, sourceRoute = '/api/plan/current' } = {}) {
  if (error) return `<div class="plan-empty plan-error"><b>UNAVAILABLE</b><p>${esc(error)}</p><span>${esc(sourceRoute)}</span></div>`;
  if (!plan) return `<div class="plan-empty"><b>NO PLAN</b><p>No plan-of-record is awaiting approval for this goal.</p><span>${esc(sourceRoute)}</span></div>`;
  const awaiting = plan.status === 'awaiting_approval';
  const steps = (plan.steps || []).map(renderStep).join('');
  const editSteps = (plan.steps || []).map(renderModifyStep).join('');
  const decisions = awaiting ? `<div class="plan-actions">
      <button id="plan-approve" class="plan-btn plan-approve" type="button">APPROVE</button>
      <button id="plan-modify" class="plan-btn" type="button">MODIFY</button>
      <button id="plan-reject" class="plan-btn plan-reject" type="button">REJECT</button>
    </div>
    <form id="plan-modify-form" class="plan-edit" hidden>
      ${editSteps}
      <label>Revision reason<input name="revision-reason" maxlength="1000" value="operator revision"></label>
      <button class="plan-btn" type="submit">CREATE NEW UNAPPROVED REVISION</button>
    </form>
    <div class="plan-lock">RUN LOCKED UNTIL THIS REVISION IS APPROVED</div>` : '';
  return `<div class="plan-card" data-plan-id="${esc(plan.id)}" data-plan-version="${esc(plan.version)}" data-goal-id="${esc(plan.goal_id)}">
    <div class="plan-card-top"><span class="plan-state">${esc(statusLabel(plan.status))}</span><span>PLAN ${esc(plan.id)} / v${esc(plan.version)}</span></div>
    <div class="plan-identity">GOAL ${esc(plan.goal_id)} - SHA ${esc(String(plan.content_sha256 || '').slice(0, 12))}</div>
    <p class="plan-objective">${esc(plan.objective)}</p>
    <details class="plan-acceptance"><summary>GOAL ACCEPTANCE</summary><ul>${lines(plan.acceptance)}</ul></details>
    <div class="plan-steps">${steps || '<span>NO STEPS</span>'}</div>
    ${decisions}
    <div id="plan-action-result" class="plan-action-result" role="status" aria-live="polite"></div>
    <div class="plan-provenance">SOURCE ${esc(sourceRoute)} - PC OPERATOR ONLY - TABLET CANNOT APPROVE</div>
  </div>`;
}

function attemptTools(attempt) {
  const tools = [...(attempt.tool_calls || [])];
  if (attempt.dispatch?.delegate?.specialist) tools.push(`delegate:${attempt.dispatch.delegate.specialist}`);
  return tools.length ? tools.join(', ') : 'NO TOOL OBSERVED';
}

export function renderTimeline(goal) {
  if (!goal) return '<div class="plan-empty"><b>UNAVAILABLE</b><p>The goal execution record could not be read.</p></div>';
  const attempts = Array.isArray(goal.attempts) ? goal.attempts : [];
  if (!attempts.length) return `<div class="plan-empty"><b>NO EXECUTION ATTEMPTS</b><p>Goal state: ${esc(goal.status || 'unknown')}. The approved plan has not produced an attempt.</p></div>`;
  return `<ol class="plan-timeline">${attempts.map((attempt) => {
    const events = attempt.execution_trace?.events || [];
    const receipts = [...new Set(events.map((event) => event.data?.receipt_id).filter(Boolean))];
    const checks = (attempt.checks || []).map((check) => `${check.status}: ${check.criterion} - ${check.detail}`).join(' | ');
    return `<li class="plan-attempt" data-step-id="${esc(attempt.step_id || 'UNPLANNED')}">
      <div class="plan-attempt-head"><b>${esc(attempt.step_id || 'UNPLANNED')}</b><span>ATTEMPT ${esc(attempt.n)} - ${esc(attempt.verdict || 'UNVERIFIED')}</span></div>
      <div class="plan-step-meta">TOOLS ${esc(attemptTools(attempt))}</div>
      <div class="plan-step-meta">${esc(attempt.summary || 'no summary')}</div>
      <div class="plan-step-meta">CHECKS ${esc(checks || 'NOT RECORDED')}</div>
      <div class="plan-step-meta">TRACE ${esc(attempt.trace_id || '-')} - RECEIPTS ${esc(receipts.join(', ') || '-')}</div>
    </li>`;
  }).join('')}</ol>`;
}
