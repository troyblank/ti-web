import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { listProjects, type Project } from '@/api/projects'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate } from '@/utils/formatDate'
import { toErrorMessage } from '@/utils/toErrorMessage'

type ListState =
  | { kind: 'loading' }
  | { kind: 'ready'; projects: Project[] }
  | { kind: 'error'; message: string }

export function ProjectList() {
  const [state, setState] = useState<ListState>({ kind: 'loading' })
  // Bumped by "Try again" to load the list a second time.
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    listProjects(controller.signal)
      .then((projects) => {
        if (!controller.signal.aborted) setState({ kind: 'ready', projects })
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ kind: 'error', message: toErrorMessage(error) })
      })

    return () => {
      controller.abort()
    }
  }, [attempt])

  if (state.kind === 'loading') {
    return <p role="status">Loading projects…</p>
  }

  if (state.kind === 'error') {
    return (
      <Alert variant="destructive" role="alert">
        <AlertTitle>Could not load projects</AlertTitle>
        <AlertDescription>
          <p>{state.message}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => {
              setState({ kind: 'loading' })
              setAttempt((current) => current + 1)
            }}
          >
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  if (state.projects.length === 0) {
    return <p>No projects yet. Add one to get started.</p>
  }

  return (
    <ul className="flex flex-col gap-3">
      {state.projects.map((project) => (
        <li key={project.id}>
          <Card size="sm">
            <CardHeader>
              <CardTitle>
                <Link to={`/projects/${project.id}`} className="hover:underline">
                  {project.name}
                </Link>
              </CardTitle>
              <CardDescription>
                Created <time dateTime={project.createdAt}>{formatDate(project.createdAt)}</time>
              </CardDescription>
            </CardHeader>
          </Card>
        </li>
      ))}
    </ul>
  )
}
