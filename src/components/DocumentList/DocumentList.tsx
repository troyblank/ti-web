import { useEffect, useRef, useState } from 'react'
import { deleteDocument, listDocuments, type ProjectDocument } from '@/api/documents'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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

type DocumentRowProps = {
  projectId: string
  document: ProjectDocument
  onDeleted: (documentId: string) => void
}

// One PDF. Deleting asks first, because it cannot be undone.
function DocumentRow({ projectId, document, onDeleted }: DocumentRowProps) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string>()
  const deleteButton = useRef<HTMLButtonElement>(null)
  // Set when the confirmation goes away, so focus goes back to Delete instead of being lost with the buttons.
  const restoreFocus = useRef(false)
  // Aborts a delete still in flight when the row goes away, so it does not set state on nothing.
  const controller = useRef<AbortController>(undefined)

  useEffect(
    () => () => {
      controller.current?.abort()
    },
    [],
  )

  useEffect(() => {
    if (!confirming && restoreFocus.current) {
      restoreFocus.current = false
      ;(deleteButton.current as HTMLButtonElement).focus()
    }
  }, [confirming])

  const remove = () => {
    controller.current = new AbortController()
    const { signal } = controller.current

    setDeleting(true)
    setError(undefined)
    deleteDocument(projectId, document.id, signal)
      .then(() => {
        if (!signal.aborted) onDeleted(document.id)
      })
      .catch((failure: unknown) => {
        if (signal.aborted) return
        restoreFocus.current = true
        setDeleting(false)
        setConfirming(false)
        setError(toErrorMessage(failure))
      })
  }

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{document.filename}</CardTitle>
        <CardDescription>
          {pageCountText(document.pageCount)} · {formatBytes(document.size)} · Uploaded{' '}
          <time dateTime={document.uploadedAt}>{formatDate(document.uploadedAt)}</time>
        </CardDescription>
        <CardAction className="flex items-center gap-2">
          {confirming ? (
            <>
              <Button variant="destructive" size="sm" disabled={deleting} onClick={remove}>
                {deleting ? 'Deleting…' : 'Yes, delete'}
              </Button>
              {/* Cancel is the safe default for a destructive action, so it gets focus first. */}
              <Button
                variant="outline"
                size="sm"
                autoFocus
                disabled={deleting}
                onClick={() => {
                  restoreFocus.current = true
                  setConfirming(false)
                }}
              >
                Cancel
              </Button>
            </>
          ) : (
            <Button
              ref={deleteButton}
              variant="outline"
              size="sm"
              aria-label={`Delete ${document.filename}`}
              onClick={() => {
                setError(undefined)
                setConfirming(true)
              }}
            >
              Delete
            </Button>
          )}
        </CardAction>
      </CardHeader>
      {confirming && (
        <p className="px-4 text-sm" role="status">
          Delete {document.filename} from this project? This cannot be undone.
        </p>
      )}
      {error !== undefined && (
        <Alert variant="destructive" role="alert" className="mx-4 w-auto">
          <AlertTitle>Could not delete the PDF</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </Card>
  )
}

export function DocumentList({ projectId, refreshKey = 0 }: DocumentListProps) {
  const [state, setState] = useState<ListState>({ kind: 'loading' })
  // Bumped by "Try again" to load the list a second time.
  const [attempt, setAttempt] = useState(0)
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set())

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

  // The API has deleted these, so they are hidden without loading the whole list again.
  // Ids are never reused, so a later reload can leave them in this set harmlessly.
  const removeFromList = (documentId: string) => {
    setRemoved((current) => new Set(current).add(documentId))
  }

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

  const documents = state.documents.filter(({ id }) => !removed.has(id))

  if (documents.length === 0) {
    return <p>No PDFs uploaded yet. Upload one to get started.</p>
  }

  return (
    <ul className="flex flex-col gap-3">
      {documents.map((document) => (
        <li key={document.id}>
          <DocumentRow projectId={projectId} document={document} onDeleted={removeFromList} />
        </li>
      ))}
    </ul>
  )
}
