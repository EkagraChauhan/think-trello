import {
  type CSSProperties,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react'
import './App.css'
import {
  ASSIGNEES,
  PRIORITY_ORDER,
  STATUSES,
  generateTasks,
  type PresenceUser,
  type Priority,
  type SortKey,
  type SortState,
  type Task,
  type TaskStatus,
  type ViewMode,
} from './data'

type Filters = {
  statuses: TaskStatus[]
  priorities: Priority[]
  assignees: string[]
  dueFrom: string
  dueTo: string
}

type DragState = {
  taskId: string
  sourceStatus: TaskStatus
  rect: DOMRect
  offsetX: number
  offsetY: number
  x: number
  y: number
  overStatus: TaskStatus | null
  returning: boolean
}

type AppState = {
  tasks: Task[]
  filters: Filters
  view: ViewMode
  sort: SortState
}

type Action =
  | { type: 'set-view'; view: ViewMode }
  | { type: 'set-sort'; sort: SortState }
  | { type: 'set-filters'; filters: Filters }
  | { type: 'patch-filters'; patch: Partial<Filters> }
  | { type: 'toggle-filter'; key: 'statuses' | 'priorities' | 'assignees'; value: string }
  | { type: 'update-status'; taskId: string; status: TaskStatus }

const statusLabels: Record<TaskStatus, string> = {
  todo: 'To Do',
  'in-progress': 'In Progress',
  'in-review': 'In Review',
  done: 'Done',
}

const priorityColors: Record<Priority, string> = {
  Critical: '#c2410c',
  High: '#dc2626',
  Medium: '#ca8a04',
  Low: '#0f766e',
}

const rowHeight = 72
const rowBuffer = 5
const dayWidth = 52

function App() {
  const initialTasks = useMemo(() => generateTasks(540), [])
  const [state, dispatch] = useReducer(reducer, initialTasks, createInitialState)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [presence, setPresence] = useState<PresenceUser[]>(() => seedPresence(initialTasks))
  const pointerId = useRef<number | null>(null)
  const month = useMemo(() => getMonthRange(), [])

  useEffect(() => {
    const onPopState = () => {
      dispatch({ type: 'set-filters', filters: parseFilters() })
      dispatch({ type: 'set-view', view: parseView() })
    }

    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    const url = new URL(window.location.href)
    syncFilters(url, state.filters)
    url.searchParams.set('view', state.view)
    window.history.pushState({}, '', url)
  }, [state.filters, state.view])

  useEffect(() => {
    const interval = window.setInterval(() => {
      setPresence((current) =>
        current.map((user, index) => ({
          ...user,
          taskId: initialTasks[(index * 19 + Math.floor(Math.random() * 80)) % initialTasks.length].id,
          mode: Math.random() > 0.6 ? 'editing' : 'viewing',
        })),
      )
    }, 2500)
    return () => window.clearInterval(interval)
  }, [initialTasks])

  const filteredTasks = useMemo(
    () =>
      state.tasks.filter((task) => {
        if (state.filters.statuses.length && !state.filters.statuses.includes(task.status)) return false
        if (state.filters.priorities.length && !state.filters.priorities.includes(task.priority)) return false
        if (state.filters.assignees.length && !state.filters.assignees.includes(task.assignee.id)) return false
        if (state.filters.dueFrom && task.dueDate < state.filters.dueFrom) return false
        if (state.filters.dueTo && task.dueDate > state.filters.dueTo) return false
        return true
      }),
    [state.filters, state.tasks],
  )

  const sortedTasks = useMemo(() => {
    const next = [...filteredTasks]
    next.sort((a, b) => compareTasks(a, b, state.sort))
    return next
  }, [filteredTasks, state.sort])

  const presenceByTask = useMemo(() => {
    const record: Record<string, PresenceUser[]> = {}
    presence.forEach((user) => {
      if (!record[user.taskId]) record[user.taskId] = []
      record[user.taskId].push(user)
    })
    return record
  }, [presence])

  const hasFilters =
    state.filters.statuses.length > 0 ||
    state.filters.priorities.length > 0 ||
    state.filters.assignees.length > 0 ||
    Boolean(state.filters.dueFrom || state.filters.dueTo)

  function startDrag(task: Task, event: React.PointerEvent<HTMLElement>) {
    if (event.button !== 0 && event.pointerType !== 'touch') return
    const rect = event.currentTarget.getBoundingClientRect()
    pointerId.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrag({
      taskId: task.id,
      sourceStatus: task.status,
      rect,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      x: rect.left,
      y: rect.top,
      overStatus: task.status,
      returning: false,
    })
  }

  const finishDrag = useCallback((x: number, y: number) => {
    const target = getDropStatus(x, y)
    pointerId.current = null
    setDrag((current) => {
      if (!current) return current
      if (target) {
        dispatch({ type: 'update-status', taskId: current.taskId, status: target })
        return null
      }
      return {
        ...current,
        returning: true,
        x: current.rect.left,
        y: current.rect.top,
        overStatus: null,
      }
    })
  }, [])

  useEffect(() => {
    if (!drag || drag.returning) {
      return
    }

    const onMove = (event: PointerEvent) => {
      if (pointerId.current !== event.pointerId) {
        return
      }
      const overStatus = getDropStatus(event.clientX, event.clientY)
      setDrag((current) =>
        current
          ? {
              ...current,
              x: event.clientX - current.offsetX,
              y: event.clientY - current.offsetY,
              overStatus,
            }
          : current,
      )
    }

    const onUp = (event: PointerEvent) => {
      if (pointerId.current !== event.pointerId) {
        return
      }
      finishDrag(event.clientX, event.clientY)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [drag, finishDrag])

  return (
    <div className="app-shell">
      <div className="orb orb-left" />
      <div className="orb orb-right" />

      <header className="hero">
        <div>
          <p className="eyebrow">Shared Project Dataset</p>
          <h1>Track work across board, table, and timeline without losing state.</h1>
          <p className="lede">
            Custom drag-and-drop, virtual scrolling, live collaboration indicators, and
            URL-backed filters all run on one in-memory task set.
          </p>
        </div>
        <section className="presence-summary">
          <div className="presence-stack">
            {presence.map((user) => (
              <span key={user.id} className="avatar top-avatar" style={{ '--avatar-color': user.color } as CSSProperties}>
                {initials(user.name)}
              </span>
            ))}
          </div>
          <div>
            <strong>{presence.length} people are viewing this board</strong>
            <p>Presence shifts between tasks every few seconds to simulate live collaboration.</p>
          </div>
        </section>
      </header>

      <section className="toolbar">
        <div className="view-switcher" role="tablist" aria-label="Views">
          {(['kanban', 'list', 'timeline'] as ViewMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={state.view === mode}
              className={state.view === mode ? 'view-button active' : 'view-button'}
              onClick={() => dispatch({ type: 'set-view', view: mode })}
            >
              {mode === 'kanban' ? 'Kanban' : mode === 'list' ? 'List' : 'Timeline'}
            </button>
          ))}
        </div>
        {hasFilters ? (
          <button
            type="button"
            className="clear-button"
            onClick={() => dispatch({ type: 'set-filters', filters: emptyFilters() })}
          >
            Clear all filters
          </button>
        ) : null}
      </section>

      <section className="filters">
        <FilterChips
          title="Status"
          options={STATUSES}
          selected={state.filters.statuses}
          label={(item) => statusLabels[item]}
          onToggle={(item) =>
            dispatch({ type: 'toggle-filter', key: 'statuses', value: item })
          }
        />
        <FilterChips
          title="Priority"
          options={PRIORITY_ORDER}
          selected={state.filters.priorities}
          label={(item) => item}
          onToggle={(item) =>
            dispatch({ type: 'toggle-filter', key: 'priorities', value: item })
          }
        />
        <FilterChips
          title="Assignee"
          options={ASSIGNEES}
          selected={state.filters.assignees}
          label={(item) => item.name}
          value={(item) => item.id}
          onToggle={(item) =>
            dispatch({ type: 'toggle-filter', key: 'assignees', value: item.id })
          }
        />
        <div className="date-group">
          <label>
            Due from
            <input
              type="date"
              value={state.filters.dueFrom}
              onChange={(event) =>
                dispatch({
                  type: 'patch-filters',
                  patch: { dueFrom: event.target.value },
                })
              }
            />
          </label>
          <label>
            Due to
            <input
              type="date"
              value={state.filters.dueTo}
              onChange={(event) =>
                dispatch({
                  type: 'patch-filters',
                  patch: { dueTo: event.target.value },
                })
              }
            />
          </label>
        </div>
      </section>

      <main className="panel">
        {state.view === 'kanban' ? (
          <KanbanView tasks={filteredTasks} drag={drag} presenceByTask={presenceByTask} onDragStart={startDrag} />
        ) : null}
        {state.view === 'list' ? (
          <ListView
            tasks={sortedTasks}
            sort={state.sort}
            setSort={(sort) => dispatch({ type: 'set-sort', sort })}
            updateStatus={(taskId, status) =>
              dispatch({ type: 'update-status', taskId, status })
            }
            clearFilters={() => dispatch({ type: 'set-filters', filters: emptyFilters() })}
          />
        ) : null}
        {state.view === 'timeline' ? <TimelineView tasks={sortedTasks} month={month} /> : null}
      </main>

      {drag ? (
        <DragCard
          task={state.tasks.find((task) => task.id === drag.taskId) ?? null}
          drag={drag}
          presence={presenceByTask[drag.taskId] ?? []}
          onDone={() => drag.returning && setDrag(null)}
        />
      ) : null}
    </div>
  )
}

function FilterChips<T>({ title, options, selected, label, value, onToggle }: {
  title: string
  options: T[]
  selected: string[]
  label: (option: T) => string
  value?: (option: T) => string
  onToggle: (option: T) => void
}) {
  return (
    <section className="filter-group">
      <p>{title}</p>
      <div className="chip-row">
        {options.map((option) => {
          const key = value ? value(option) : String(option)
          return (
            <button key={key} type="button" className={selected.includes(key) ? 'chip active' : 'chip'} onClick={() => onToggle(option)}>
              {label(option)}
            </button>
          )
        })}
      </div>
    </section>
  )
}

function KanbanView({ tasks, drag, presenceByTask, onDragStart }: {
  tasks: Task[]
  drag: DragState | null
  presenceByTask: Record<string, PresenceUser[]>
  onDragStart: (task: Task, event: React.PointerEvent<HTMLElement>) => void
}) {
  return (
    <div className="kanban-grid">
      {STATUSES.map((status) => {
        const items = tasks.filter((task) => task.status === status)
        return (
          <section key={status} className={drag?.overStatus === status ? 'column drag-over' : 'column'} data-drop-status={status}>
            <header className="column-header">
              <div>
                <p>{statusLabels[status]}</p>
                <span>{items.length} tasks</span>
              </div>
            </header>
            <div className="column-body">
              {items.length === 0 ? (
                <div className="empty-state">
                  <strong>No tasks here yet</strong>
                  <p>Drag a card into this lane to populate it.</p>
                </div>
              ) : null}
              {items.map((task) => (
                <div key={task.id}>
                  {drag?.taskId === task.id ? (
                    <div className="placeholder" style={{ height: `${drag.rect.height}px` }} />
                  ) : (
                    <TaskCard task={task} presence={presenceByTask[task.id] ?? []} onPointerDown={onDragStart} />
                  )}
                </div>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

function TaskCard({ task, presence, onPointerDown }: {
  task: Task
  presence: PresenceUser[]
  onPointerDown?: (task: Task, event: React.PointerEvent<HTMLElement>) => void
}) {
  const due = dueLabel(task.dueDate)
  return (
    <article className="task-card" onPointerDown={onPointerDown ? (event) => onPointerDown(task, event) : undefined}>
      <div className="card-top">
        <span className="badge" style={{ '--badge-color': priorityColors[task.priority] } as CSSProperties}>{task.priority}</span>
        <PresenceDots users={presence} />
      </div>
      <h3>{task.title}</h3>
      <div className="card-meta">
        <span className="assignee-pill">{initials(task.assignee.name)}</span>
        <span className={due.overdue ? 'due overdue' : 'due'}>{due.text}</span>
      </div>
    </article>
  )
}

function PresenceDots({ users }: { users: PresenceUser[] }) {
  if (!users.length) return null
  const visible = users.slice(0, 2)
  return (
    <div className="presence-dots">
      {visible.map((user) => (
        <span key={user.id} className="avatar mini-avatar" style={{ '--avatar-color': user.color } as CSSProperties}>
          {initials(user.name)}
        </span>
      ))}
      {users.length > 2 ? <span className="avatar mini-avatar overflow">+{users.length - 2}</span> : null}
    </div>
  )
}

function ListView({ tasks, sort, setSort, updateStatus, clearFilters }: {
  tasks: Task[]
  sort: SortState
  setSort: (value: SortState) => void
  updateStatus: (taskId: string, status: TaskStatus) => void
  clearFilters: () => void
}) {
  const [scrollTop, setScrollTop] = useState(0)
  const viewportHeight = 540
  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - rowBuffer)
  const end = Math.min(tasks.length, Math.ceil((scrollTop + viewportHeight) / rowHeight) + rowBuffer)
  const visible = tasks.slice(start, end)

  return (
    <section className="list-view">
      <div className="list-head">
        <SortButton label="Title" sortKey="title" sort={sort} onChange={setSort} />
        <SortButton label="Priority" sortKey="priority" sort={sort} onChange={setSort} />
        <SortButton label="Due date" sortKey="dueDate" sort={sort} onChange={setSort} />
        <span>Status</span>
        <span>Assignee</span>
      </div>
      {tasks.length === 0 ? (
        <div className="empty-state tall-empty">
          <strong>No tasks match these filters</strong>
          <button type="button" className="clear-button" onClick={clearFilters}>Clear filters</button>
        </div>
      ) : (
        <div className="virtual-list" onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}>
          <div style={{ height: `${tasks.length * rowHeight}px`, position: 'relative' }}>
            <div style={{ transform: `translateY(${start * rowHeight}px)` }}>
              {visible.map((task) => {
                const due = dueLabel(task.dueDate)
                return (
                  <div key={task.id} className="list-row">
                    <div>
                      <strong>{task.title}</strong>
                      <p>{task.description}</p>
                    </div>
                    <span className="badge" style={{ '--badge-color': priorityColors[task.priority] } as CSSProperties}>{task.priority}</span>
                    <span className={due.overdue ? 'due overdue' : 'due'}>{due.text}</span>
                    <select value={task.status} onChange={(event) => updateStatus(task.id, event.target.value as TaskStatus)}>
                      {STATUSES.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                    </select>
                    <div className="assignee-cell">
                      <span className="assignee-pill">{initials(task.assignee.name)}</span>
                      <span>{task.assignee.name}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function SortButton({ label, sortKey, sort, onChange }: {
  label: string
  sortKey: SortKey
  sort: SortState
  onChange: (value: SortState) => void
}) {
  const active = sort.key === sortKey
  const nextDirection = active && sort.direction === 'asc' ? 'desc' : 'asc'
  return (
    <button type="button" className={active ? 'sort-button active' : 'sort-button'} onClick={() => onChange({ key: sortKey, direction: nextDirection })}>
      {label} <span>{active ? (sort.direction === 'asc' ? 'Up' : 'Down') : 'Sort'}</span>
    </button>
  )
}

function TimelineView({ tasks, month }: { tasks: Task[]; month: ReturnType<typeof getMonthRange> }) {
  const todayIndex = month.today ? diffDays(month.start, month.today) : null
  return (
    <section className="timeline">
      <div className="timeline-scroll">
        <div className="timeline-grid" style={{ width: `${260 + month.days.length * dayWidth}px` }}>
          <div className="timeline-head sticky">Task</div>
          {month.days.map((day) => <div key={day} className="timeline-head day">{new Date(day).getDate()}</div>)}
          {tasks.slice(0, 140).map((task) => {
            const start = task.startDate ?? task.dueDate
            const startIndex = clamp(diffDays(month.start, maxDate(start, month.start)), 0, month.days.length - 1)
            const dueIndex = clamp(diffDays(month.start, minDate(task.dueDate, month.end)), 0, month.days.length - 1)
            return (
              <div key={task.id} className="timeline-fragment">
                <div className="timeline-task sticky">
                  <strong>{task.title}</strong>
                  <span>{task.assignee.name}</span>
                </div>
                <div className="timeline-row">
                  <div className="timeline-bar" style={{ marginLeft: `${startIndex * dayWidth}px`, width: `${Math.max(1, dueIndex - startIndex + 1) * dayWidth - 6}px`, backgroundColor: priorityColors[task.priority] }}>
                    {task.startDate ? task.priority : 'Due'}
                  </div>
                </div>
              </div>
            )
          })}
          {todayIndex !== null ? <div className="today-line" style={{ left: `${260 + todayIndex * dayWidth}px` }} /> : null}
        </div>
      </div>
    </section>
  )
}

function DragCard({ task, drag, presence, onDone }: {
  task: Task | null
  drag: DragState
  presence: PresenceUser[]
  onDone: () => void
}) {
  if (!task) return null
  return (
    <div className={drag.returning ? 'drag-card returning' : 'drag-card'} style={{ width: `${drag.rect.width}px`, transform: `translate(${drag.x}px, ${drag.y}px)` }} onTransitionEnd={onDone}>
      <TaskCard task={task} presence={presence} />
    </div>
  )
}

function emptyFilters(): Filters {
  return { statuses: [], priorities: [], assignees: [], dueFrom: '', dueTo: '' }
}

function createInitialState(tasks: Task[]): AppState {
  return {
    tasks,
    filters: parseFilters(),
    view: parseView(),
    sort: { key: 'dueDate', direction: 'asc' },
  }
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'set-view':
      return { ...state, view: action.view }
    case 'set-sort':
      return { ...state, sort: action.sort }
    case 'set-filters':
      return { ...state, filters: action.filters }
    case 'patch-filters':
      return { ...state, filters: { ...state.filters, ...action.patch } }
    case 'toggle-filter': {
      const list = state.filters[action.key] as string[]
      return {
        ...state,
        filters: {
          ...state.filters,
          [action.key]: list.includes(action.value)
            ? list.filter((item) => item !== action.value)
            : [...list, action.value],
        },
      }
    }
    case 'update-status':
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.taskId ? { ...task, status: action.status } : task,
        ),
      }
    default:
      return state
  }
}

function parseFilters(): Filters {
  const params = new URLSearchParams(window.location.search)
  return {
    statuses: parseList(params.get('status'), STATUSES),
    priorities: parseList(params.get('priority'), PRIORITY_ORDER),
    assignees: parseList(params.get('assignee'), ASSIGNEES.map((item) => item.id)),
    dueFrom: params.get('dueFrom') ?? '',
    dueTo: params.get('dueTo') ?? '',
  }
}

function parseView(): ViewMode {
  const value = new URLSearchParams(window.location.search).get('view')
  return value === 'list' || value === 'timeline' || value === 'kanban' ? value : 'kanban'
}

function parseList<T extends string>(value: string | null, allowed: readonly T[]) {
  if (!value) return []
  return value.split(',').filter((item): item is T => allowed.includes(item as T))
}

function syncFilters(url: URL, filters: Filters) {
  setList(url, 'status', filters.statuses)
  setList(url, 'priority', filters.priorities)
  setList(url, 'assignee', filters.assignees)
  setValue(url, 'dueFrom', filters.dueFrom)
  setValue(url, 'dueTo', filters.dueTo)
}

function setList(url: URL, key: string, values: string[]) {
  if (values.length) url.searchParams.set(key, values.join(','))
  else url.searchParams.delete(key)
}

function setValue(url: URL, key: string, value: string) {
  if (value) url.searchParams.set(key, value)
  else url.searchParams.delete(key)
}

function compareTasks(a: Task, b: Task, sort: SortState) {
  const result =
    sort.key === 'title'
      ? a.title.localeCompare(b.title)
      : sort.key === 'priority'
        ? PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority)
        : a.dueDate.localeCompare(b.dueDate)
  return sort.direction === 'asc' ? result : result * -1
}

function seedPresence(tasks: Task[]): PresenceUser[] {
  return ['Maya Lee', 'Jordan West', 'Priya Nair'].map((name, index) => ({
    id: `presence-${index + 1}`,
    name,
    color: ['#2563eb', '#db2777', '#7c3aed'][index],
    taskId: tasks[(index + 2) * 11].id,
    mode: index === 0 ? 'editing' : 'viewing',
  }))
}

function getDropStatus(x: number, y: number): TaskStatus | null {
  const match = document.elementsFromPoint(x, y).find((node) => (node as HTMLElement).dataset.dropStatus) as HTMLElement | undefined
  const status = match?.dataset.dropStatus
  return status && STATUSES.includes(status as TaskStatus) ? (status as TaskStatus) : null
}

function initials(name: string) {
  return name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()
}

function dueLabel(value: string) {
  const today = startOfDay(new Date())
  const due = new Date(`${value}T00:00:00`)
  const diff = Math.floor((due.getTime() - today.getTime()) / 86400000)
  if (diff === 0) return { text: 'Due Today', overdue: false }
  if (diff < -7) return { text: `${Math.abs(diff)} days overdue`, overdue: true }
  if (diff < 0) return { text: formatDate(value), overdue: true }
  return { text: formatDate(value), overdue: false }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(`${value}T00:00:00`))
}

function getMonthRange() {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), 1)
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  const days: string[] = []
  for (let date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) days.push(date.toISOString().slice(0, 10))
  const today = now >= start && now <= end ? now.toISOString().slice(0, 10) : null
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10), days, today }
}

function diffDays(start: string, end: string) {
  return Math.floor((new Date(`${end}T00:00:00`).getTime() - new Date(`${start}T00:00:00`).getTime()) / 86400000)
}

function maxDate(a: string, b: string) {
  return a > b ? a : b
}

function minDate(a: string, b: string) {
  return a < b ? a : b
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export default App
