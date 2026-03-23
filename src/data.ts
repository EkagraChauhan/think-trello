export type TaskStatus = 'todo' | 'in-progress' | 'in-review' | 'done'
export type Priority = 'Critical' | 'High' | 'Medium' | 'Low'
export type ViewMode = 'kanban' | 'list' | 'timeline'
export type SortKey = 'title' | 'priority' | 'dueDate'

export type SortState = {
  key: SortKey
  direction: 'asc' | 'desc'
}

export type Assignee = {
  id: string
  name: string
}

export type Task = {
  id: string
  title: string
  description: string
  status: TaskStatus
  priority: Priority
  assignee: Assignee
  startDate: string | null
  dueDate: string
}

export type PresenceUser = {
  id: string
  name: string
  color: string
  taskId: string
  mode: 'viewing' | 'editing'
}

export const STATUSES: TaskStatus[] = ['todo', 'in-progress', 'in-review', 'done']
export const PRIORITY_ORDER: Priority[] = ['Critical', 'High', 'Medium', 'Low']

export const ASSIGNEES: Assignee[] = [
  { id: 'maya-chen', name: 'Maya Chen' },
  { id: 'arjun-patel', name: 'Arjun Patel' },
  { id: 'noah-kim', name: 'Noah Kim' },
  { id: 'sofia-reed', name: 'Sofia Reed' },
  { id: 'liam-woods', name: 'Liam Woods' },
  { id: 'ava-johnson', name: 'Ava Johnson' },
]

const verbs = ['Design', 'Refine', 'Ship', 'Review', 'Audit', 'Prototype', 'Polish']
const objects = ['onboarding', 'search', 'permissions', 'dashboard', 'timeline', 'handoff']
const nouns = ['flow', 'experience', 'model', 'pipeline', 'widget', 'release']

export function generateTasks(count: number) {
  const tasks: Task[] = []
  const today = new Date()
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)

  for (let index = 0; index < count; index += 1) {
    const dueOffset = (index % 38) - 12
    const dueDate = addDays(monthStart, dueOffset + 12)
    const hasStartDate = index % 6 !== 0
    tasks.push({
      id: `task-${index + 1}`,
      title: `${pick(verbs, index)} ${pick(objects, index + 2)} ${pick(nouns, index + 5)}`,
      description: `Coordinate ${pick(objects, index + 3)} details with ${ASSIGNEES[index % ASSIGNEES.length].name}.`,
      status: STATUSES[index % STATUSES.length],
      priority: PRIORITY_ORDER[index % PRIORITY_ORDER.length],
      assignee: ASSIGNEES[index % ASSIGNEES.length],
      startDate: hasStartDate
        ? addDays(new Date(`${dueDate}T00:00:00`), -((index % 7) + 1))
        : null,
      dueDate,
    })
  }

  return tasks
}

function pick(list: string[], index: number) {
  return list[index % list.length]
}

function addDays(date: Date, amount: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next.toISOString().slice(0, 10)
}
