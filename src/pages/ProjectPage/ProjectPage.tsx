import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { getProject, type Project } from '@/api/projects'
import { DocumentList } from '@/components/DocumentList'
import { UploadDocumentForm } from '@/components/UploadDocumentForm'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { toErrorMessage } from '@/utils/toErrorMessage'

type ProjectState =
  | { kind: 'loading' }
  | { kind: 'ready'; project: Project }
  | { kind: 'error'; message: string }

export function ProjectPage() {
  // The route is /projects/:projectId, so the id is always there.
  const { projectId } = useParams() as { projectId: string }
  const [state, setState] = useState<ProjectState>({ kind: 'loading' })
  // Bumped after each upload so the list of PDFs loads again.
  const [uploads, setUploads] = useState(0)
  // Bumped by "Try again" to load the project a second time.
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    setState({ kind: 'loading' })
    getProject(projectId, controller.signal)
      .then((project) => {
        if (!controller.signal.aborted) setState({ kind: 'ready', project })
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ kind: 'error', message: toErrorMessage(error) })
      })

    return () => {
      controller.abort()
    }
  }, [projectId, attempt])

  return (
    <section className="flex flex-col gap-4">
      <Link to="/" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'self-start')}>
        ← Back to projects
      </Link>
      {state.kind === 'loading' && <p role="status">Loading project…</p>}
      {state.kind === 'error' && (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Could not load the project</AlertTitle>
          <AlertDescription>
            <p>{state.message}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={() => {
                setAttempt((current) => current + 1)
              }}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {state.kind === 'ready' && (
        <>
          <h2 className="text-xl font-semibold">{state.project.name}</h2>
          <UploadDocumentForm
            projectId={projectId}
            onUploaded={() => {
              setUploads((current) => current + 1)
            }}
          />
          <h3 className="text-lg font-semibold">PDFs</h3>
          <DocumentList projectId={projectId} refreshKey={uploads} />
        </>
      )}
    </section>
  )
}
