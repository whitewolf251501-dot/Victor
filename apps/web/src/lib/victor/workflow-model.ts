import type { Workflow, WorkflowNode } from './types'

export type NodeKind = WorkflowNode['kind']

export const NODE_KINDS: { kind: NodeKind; label: string; description: string; defaultLabel: string }[] = [
  { kind: 'trigger', label: 'Trigger', description: 'Starts the workflow on a schedule or event.', defaultLabel: 'When a schedule or event occurs' },
  { kind: 'condition', label: 'Condition', description: 'Continues only when a rule is true.', defaultLabel: 'If a condition is true' },
  { kind: 'tool', label: 'Tool', description: 'Uses a registered tool or skill.', defaultLabel: 'Use a tool' },
  { kind: 'agent', label: 'Agent', description: 'Hands a step to an agent.', defaultLabel: 'Ask an agent' },
  { kind: 'approval', label: 'Approval gate', description: 'Pauses until you approve.', defaultLabel: 'Wait for my approval' },
  { kind: 'action', label: 'Action', description: 'Produces an outcome.', defaultLabel: 'Do something' },
]

export const NAME_MAX_LENGTH = 80
export const LABEL_MAX_LENGTH = 120

export interface WorkflowIssue {
  severity: 'error' | 'warning'
  message: string
}

let counter = 0

export function createId(prefix: string): string {
  counter += 1
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`
}

export function createNode(kind: NodeKind): WorkflowNode {
  const definition = NODE_KINDS.find((item) => item.kind === kind)
  return {
    id: createId('node'),
    kind,
    label: definition?.defaultLabel ?? 'Step',
    detail: '',
  }
}

export function createDraftWorkflow(): Workflow {
  return {
    id: createId('wf'),
    name: 'Untitled workflow',
    status: 'draft',
    nodes: [createNode('trigger')],
  }
}

export function insertNode(nodes: WorkflowNode[], node: WorkflowNode, afterIndex: number | null): WorkflowNode[] {
  const position = afterIndex === null ? nodes.length : afterIndex + 1
  return [...nodes.slice(0, position), node, ...nodes.slice(position)]
}

export function moveNode(nodes: WorkflowNode[], index: number, direction: -1 | 1): WorkflowNode[] {
  const target = index + direction
  if (index < 0 || index >= nodes.length || target < 0 || target >= nodes.length) return nodes
  const next = [...nodes]
  const [moved] = next.splice(index, 1)
  next.splice(target, 0, moved)
  return next
}

export function removeNode(nodes: WorkflowNode[], index: number): WorkflowNode[] {
  return nodes.filter((_, position) => position !== index)
}

export function validateWorkflow(workflow: Pick<Workflow, 'name' | 'nodes'>): WorkflowIssue[] {
  const issues: WorkflowIssue[] = []
  const name = workflow.name.trim()

  if (!name) issues.push({ severity: 'error', message: 'Give the workflow a name.' })
  if (name.length > NAME_MAX_LENGTH) {
    issues.push({ severity: 'error', message: `Keep the name under ${NAME_MAX_LENGTH} characters.` })
  }
  if (workflow.nodes.length === 0) {
    issues.push({ severity: 'error', message: 'Add a trigger to start the workflow.' })
    return issues
  }

  const triggers = workflow.nodes.filter((node) => node.kind === 'trigger').length
  if (workflow.nodes[0].kind !== 'trigger') {
    issues.push({ severity: 'error', message: 'The first step must be a trigger.' })
  }
  if (triggers > 1) issues.push({ severity: 'error', message: 'A workflow can have only one trigger.' })

  if (workflow.nodes.some((node) => node.label.trim().length === 0)) {
    issues.push({ severity: 'error', message: 'Every step needs a label.' })
  }
  if (workflow.nodes.some((node) => node.label.length > LABEL_MAX_LENGTH)) {
    issues.push({ severity: 'error', message: `Keep step labels under ${LABEL_MAX_LENGTH} characters.` })
  }

  const actionIndex = workflow.nodes.findIndex((node) => node.kind === 'action')
  if (actionIndex === -1) {
    issues.push({ severity: 'warning', message: 'No action yet, so this workflow would produce no outcome.' })
  } else if (!workflow.nodes.slice(0, actionIndex).some((node) => node.kind === 'approval')) {
    issues.push({ severity: 'warning', message: 'An action runs without an approval gate before it.' })
  }

  return issues
}

export function hasBlockingErrors(issues: WorkflowIssue[]): boolean {
  return issues.some((issue) => issue.severity === 'error')
}
