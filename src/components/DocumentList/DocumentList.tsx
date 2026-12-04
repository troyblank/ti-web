import { useEffect, useState } from 'react'
import { listDocuments, type ProjectDocument } from '@/api/documents'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatBytes } from '@/utils/formatBytes'
import { formatDate } from '@/utils/formatDate'
import { toErrorMessage } from '@/utils/toErrorMessage'

type ListState =
  | { kind: 'loading' }
  | { kind: 'ready'; documents: ProjectDocument[] }
  | { kind: 'error'; message: string }

type DocumentListProps = {
  projectId: string
  // Changing this loads the list again, e.g. after an upload.
  refreshKey?: number
}

const pageCountText = (pageCount: number): string => `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`

export function DocumentList({ projectId, refreshKey = 0 }: DocumentListProps) {
  const [state, setState] = useState<ListState>({ kind: 'loading' })
  // Bumped by "Try again" to load the list a second time.
  const [attempt, setAttempt] = useState(0)

  // A reload keeps showing the current list until the new one arrives.
  useEffect(() => {
    const controller = new AbortController()

    listDocuments(projectId, controller.signal)
      .then((documents) => {
        if (!controller.signal.aborted) setState({ kind: 'ready', documents })
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ kind: 'error', message: toErrorMessage(error) })
      })

    return () => {
      controller.abort()
    }
  }, [projectId, refreshKey, attempt])

  if (state.kind === 'loading') {
    return <p role="status">Loading PDFs…</p>
  }

  if (state.kind === 'error') {
    return (
      <Alert variant="destructive" role="alert">
        <AlertTitle>Could not load the PDFs</AlertTitle>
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

  if (state.documents.length === 0) {
    return <p>No PDFs uploaded yet. Upload one to get started.</p>
  }

  return (
    <ul className="flex flex-col gap-3">
      {state.documents.map((document) => (
        <li key={document.id}>
          <Card size="sm">
            <CardHeader>
              <CardTitle>{document.filename}</CardTitle>
              <CardDescription>
                {pageCountText(document.pageCount)} · {formatBytes(document.size)} · Uploaded{' '}
                <time dateTime={document.uploadedAt}>{formatDate(document.uploadedAt)}</time>
              </CardDescription>
            </CardHeader>
          </Card>
        </li>
      ))}
    </ul>
  )
}
