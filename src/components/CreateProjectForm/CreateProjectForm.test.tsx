import { fireEvent, render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createProject } from '@/api/projects'
import { CreateProjectForm } from './CreateProjectForm'

vi.mock('@/api/projects', () => ({
  MAX_PROJECT_NAME_LENGTH: 255,
  createProject: vi.fn(),
}))

const mockCreateProject = vi.mocked(createProject)
const onCreated = vi.fn()

const project = (name: string) => ({ id: '6c1e0a2b-4d5f-4a6b-8c7d-9e0f1a2b3c4d', name, createdAt: '2026-12-04T22:00:00.000Z' })

// A promise whose settlement the test controls.
const deferred = <T,>() => {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })

  return { promise, resolve, reject }
}

describe('CreateProjectForm', () => {
  beforeEach(() => {
    mockCreateProject.mockReset()
    onCreated.mockReset()
  })

  it('Asks for a project name and offers a button to create the project.', () => {
    const { getByLabelText, getByRole } = render(<CreateProjectForm onCreated={onCreated} />)

    expect(getByLabelText('Project name')).toHaveValue('')
    expect(getByRole('button', { name: 'Create project' })).toBeEnabled()
  })

  it('Limits the name to the length the API accepts.', () => {
    const { getByLabelText } = render(<CreateProjectForm onCreated={onCreated} />)

    expect(getByLabelText('Project name')).toHaveAttribute('maxlength', '255')
  })

  it('Creates the project with the typed name and hands the new project on.', async () => {
    mockCreateProject.mockResolvedValue(project('Frosthaven'))

    const { getByLabelText, getByRole } = render(<CreateProjectForm onCreated={onCreated} />)

    fireEvent.change(getByLabelText('Project name'), { target: { value: 'Frosthaven' } })
    fireEvent.click(getByRole('button', { name: 'Create project' }))

    await waitFor(() => {
      expect(onCreated).toHaveBeenCalledWith(project('Frosthaven'))
    })
    expect(mockCreateProject).toHaveBeenCalledWith('Frosthaven', expect.any(AbortSignal))
  })

  it('Trims spaces around the name before creating the project.', async () => {
    mockCreateProject.mockResolvedValue(project('Frosthaven'))

    const { getByLabelText, getByRole } = render(<CreateProjectForm onCreated={onCreated} />)

    fireEvent.change(getByLabelText('Project name'), { target: { value: '  Frosthaven  ' } })
    fireEvent.click(getByRole('button', { name: 'Create project' }))

    await waitFor(() => {
      expect(onCreated).toHaveBeenCalled()
    })
    expect(mockCreateProject).toHaveBeenCalledWith('Frosthaven', expect.any(AbortSignal))
  })

  it('Shows progress and blocks a second submit while the project is being created.', async () => {
    const pending = deferred<ReturnType<typeof project>>()
    mockCreateProject.mockReturnValue(pending.promise)

    const { getByLabelText, getByRole, findByRole } = render(<CreateProjectForm onCreated={onCreated} />)

    fireEvent.change(getByLabelText('Project name'), { target: { value: 'Frosthaven' } })
    fireEvent.click(getByRole('button', { name: 'Create project' }))

    expect(await findByRole('button', { name: 'Creating…' })).toBeDisabled()
    expect(getByLabelText('Project name')).toBeDisabled()

    pending.resolve(project('Frosthaven'))

    expect(await findByRole('button', { name: 'Create project' })).toBeEnabled()
    expect(onCreated).toHaveBeenCalledOnce()
  })

  it.each([
    ['nothing is typed', ''],
    ['only spaces are typed', '   '],
  ])('Asks for a name instead of contacting the API when %s.', (_label, value) => {
    const { getByLabelText, getByRole } = render(<CreateProjectForm onCreated={onCreated} />)

    fireEvent.change(getByLabelText('Project name'), { target: { value } })
    fireEvent.click(getByRole('button', { name: 'Create project' }))

    expect(getByRole('alert')).toHaveTextContent('Enter a name for the project.')
    expect(getByLabelText('Project name')).toBeInvalid()
    expect(mockCreateProject).not.toHaveBeenCalled()
  })

  it('Explains what went wrong when the project cannot be created, and keeps the typed name.', async () => {
    mockCreateProject.mockRejectedValue(new Error('Could not reach the TI API (Failed to fetch).'))

    const { getByLabelText, getByRole, findByRole } = render(<CreateProjectForm onCreated={onCreated} />)

    fireEvent.change(getByLabelText('Project name'), { target: { value: 'Frosthaven' } })
    fireEvent.click(getByRole('button', { name: 'Create project' }))

    expect(await findByRole('alert')).toHaveTextContent('Could not reach the TI API (Failed to fetch).')
    expect(onCreated).not.toHaveBeenCalled()
    expect(getByLabelText('Project name')).toHaveValue('Frosthaven')
    expect(getByRole('button', { name: 'Create project' })).toBeEnabled()
  })

  it('Lets the user try again after a failure and drops the old error once it works.', async () => {
    mockCreateProject.mockRejectedValueOnce(new Error('TI API responded with HTTP 500.'))
    mockCreateProject.mockResolvedValueOnce(project('Frosthaven'))

    const { getByLabelText, getByRole, findByRole, queryByRole } = render(<CreateProjectForm onCreated={onCreated} />)

    fireEvent.change(getByLabelText('Project name'), { target: { value: 'Frosthaven' } })
    fireEvent.click(getByRole('button', { name: 'Create project' }))
    await findByRole('alert')

    fireEvent.click(getByRole('button', { name: 'Create project' }))

    await waitFor(() => {
      expect(onCreated).toHaveBeenCalledWith(project('Frosthaven'))
    })
    expect(queryByRole('alert')).not.toBeInTheDocument()
  })

  it('Stops waiting for the API when the form is closed mid-request.', () => {
    mockCreateProject.mockReturnValue(deferred<ReturnType<typeof project>>().promise)

    const { getByLabelText, getByRole, unmount } = render(<CreateProjectForm onCreated={onCreated} />)

    fireEvent.change(getByLabelText('Project name'), { target: { value: 'Frosthaven' } })
    fireEvent.click(getByRole('button', { name: 'Create project' }))

    const signal = mockCreateProject.mock.calls[0][1]

    expect(signal?.aborted).toBe(false)
    unmount()
    expect(signal?.aborted).toBe(true)
  })

  it('Closes quietly when the form is unmounted before anything was submitted.', () => {
    const { unmount } = render(<CreateProjectForm onCreated={onCreated} />)

    expect(() => {
      unmount()
    }).not.toThrow()
  })

  it('Ignores a late success that arrives after the form was closed.', async () => {
    const pending = deferred<ReturnType<typeof project>>()
    mockCreateProject.mockReturnValue(pending.promise)

    const { getByLabelText, getByRole, unmount } = render(<CreateProjectForm onCreated={onCreated} />)

    fireEvent.change(getByLabelText('Project name'), { target: { value: 'Frosthaven' } })
    fireEvent.click(getByRole('button', { name: 'Create project' }))
    unmount()
    pending.resolve(project('Frosthaven'))
    await pending.promise

    expect(onCreated).not.toHaveBeenCalled()
  })

  it('Ignores a late failure that arrives after the form was closed.', async () => {
    const pending = deferred<ReturnType<typeof project>>()
    mockCreateProject.mockReturnValue(pending.promise)

    const { getByLabelText, getByRole, unmount } = render(<CreateProjectForm onCreated={onCreated} />)

    fireEvent.change(getByLabelText('Project name'), { target: { value: 'Frosthaven' } })
    fireEvent.click(getByRole('button', { name: 'Create project' }))
    unmount()
    pending.reject(new Error('too late'))

    await expect(pending.promise).rejects.toThrow('too late')
  })
})
