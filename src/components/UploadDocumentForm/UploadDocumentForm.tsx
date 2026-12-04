import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { uploadDocument, type ProjectDocument } from '@/api/documents'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toErrorMessage } from '@/utils/toErrorMessage'

type FormState =
  | { kind: 'idle' }
  | { kind: 'uploading' }
  | { kind: 'uploaded'; filename: string }
  | { kind: 'error'; message: string }

type UploadDocumentFormProps = {
  projectId: string
  // Called once the API has stored the PDF.
  onUploaded: (document: ProjectDocument) => void
}

export function UploadDocumentForm({ projectId, onUploaded }: UploadDocumentFormProps) {
  const inputId = useId()
  const [file, setFile] = useState<File | undefined>()
  // A file input cannot be cleared from React state, so a new key gives a fresh, empty one.
  const [inputKey, setInputKey] = useState(0)
  const [state, setState] = useState<FormState>({ kind: 'idle' })
  const controller = useRef<AbortController | null>(null)

  // Stop waiting for the API if the form goes away mid-upload.
  useEffect(
    () => () => {
      controller.current?.abort()
    },
    [],
  )

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    // A file input always has a list of files, empty when nothing is chosen.
    const [chosen] = event.target.files as FileList

    setFile(chosen)
    // The last upload's message is about the previous file, not this one.
    setState({ kind: 'idle' })
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (file === undefined) {
      setState({ kind: 'error', message: 'Choose a PDF to upload.' })

      return
    }

    const request = new AbortController()

    controller.current = request
    setState({ kind: 'uploading' })

    try {
      const document = await uploadDocument(projectId, file, request.signal)

      if (request.signal.aborted) return
      setFile(undefined)
      setInputKey((current) => current + 1)
      setState({ kind: 'uploaded', filename: document.filename })
      onUploaded(document)
    } catch (error) {
      if (request.signal.aborted) return
      setState({ kind: 'error', message: toErrorMessage(error) })
    }
  }

  const uploading = state.kind === 'uploading'

  return (
    <Card>
      <CardHeader>
        <CardTitle>Upload a PDF</CardTitle>
        <CardDescription>Add a rulebook, FAQ, or errata sheet to this project.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor={inputId}>PDF file</Label>
            <Input
              key={inputKey}
              id={inputId}
              type="file"
              accept="application/pdf,.pdf"
              aria-invalid={state.kind === 'error'}
              disabled={uploading}
              onChange={choose}
            />
          </div>
          <Button type="submit" disabled={uploading} className="self-start">
            {uploading ? 'Uploading…' : 'Upload PDF'}
          </Button>
        </form>
        {uploading && (
          <p role="status" className="mt-4 text-sm text-muted-foreground">
            Reading the PDF. A large rulebook can take a little while.
          </p>
        )}
        {state.kind === 'uploaded' && (
          <Alert role="status" className="mt-4">
            <AlertTitle>PDF uploaded</AlertTitle>
            <AlertDescription>{state.filename} was added to this project.</AlertDescription>
          </Alert>
        )}
        {state.kind === 'error' && (
          <Alert variant="destructive" role="alert" className="mt-4">
            <AlertTitle>Could not upload the PDF</AlertTitle>
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  )
}
