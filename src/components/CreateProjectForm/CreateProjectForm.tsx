import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { createProject, MAX_PROJECT_NAME_LENGTH, type Project } from '@/api/projects'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toErrorMessage } from '@/utils/toErrorMessage'

type FormState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'error'; message: string }

type CreateProjectFormProps = {
  // Called once the API has created the project.
  onCreated: (project: Project) => void
}

export function CreateProjectForm({ onCreated }: CreateProjectFormProps) {
  const inputId = useId()
  const [name, setName] = useState('')
  const [state, setState] = useState<FormState>({ kind: 'idle' })
  const controller = useRef<AbortController | null>(null)

  // Stop waiting for the API if the form goes away mid-request.
  useEffect(
    () => () => {
      controller.current?.abort()
    },
    [],
  )

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const trimmed = name.trim()

    if (trimmed === '') {
      setState({ kind: 'error', message: 'Enter a name for the project.' })

      return
    }

    const request = new AbortController()

    controller.current = request
    setState({ kind: 'saving' })

    try {
      const project = await createProject(trimmed, request.signal)

      if (request.signal.aborted) return
      setState({ kind: 'idle' })
      onCreated(project)
    } catch (error) {
      if (request.signal.aborted) return
      setState({ kind: 'error', message: toErrorMessage(error) })
    }
  }

  const saving = state.kind === 'saving'

  return (
    <Card>
      <CardHeader>
        <CardTitle>New project</CardTitle>
        <CardDescription>
          A project is one subject, such as a board game, with its own rulebooks and questions.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor={inputId}>Project name</Label>
            <Input
              id={inputId}
              value={name}
              maxLength={MAX_PROJECT_NAME_LENGTH}
              placeholder="Frosthaven"
              autoComplete="off"
              aria-invalid={state.kind === 'error'}
              disabled={saving}
              onChange={(event) => {
                setName(event.target.value)
              }}
            />
          </div>
          <Button type="submit" disabled={saving} className="self-start">
            {saving ? 'Creating…' : 'Create project'}
          </Button>
        </form>
        {state.kind === 'error' && (
          <Alert variant="destructive" role="alert" className="mt-4">
            <AlertTitle>Could not create the project</AlertTitle>
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  )
}
