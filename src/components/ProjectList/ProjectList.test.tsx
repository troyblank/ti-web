import { act, fireEvent, render } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listProjects, type Project } from '@/api/projects'
import { ProjectList } from './ProjectList'

vi.mock('@/api/projects', () => ({
  listProjects: vi.fn(),
}))

const mockListProjects = vi.mocked(listProjects)

const frosthaven: Project = {
  id: '6c1e0a2b-4d5f-4a6b-8c7d-9e0f1a2b3c4d',
  name: 'Frosthaven',
  createdAt: '2026-12-04T22:00:00.000Z',
}

const gloomhaven: Project = {
  id: '7d2f1b3c-5e60-4b7c-9d8e-0f1a2b3c4d5e',
  name: 'Gloomhaven',
  createdAt: '2026-12-05T10:30:00.000Z',
}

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

describe('ProjectList', () => {
  beforeEach(() => {
    mockListProjects.mockReset()
  })

  it('Tells the user the projects are loading while it waits for the API.', () => {
    mockListProjects.mockReturnValue(deferred<Project[]>().promise)

    const { getByRole } = render(<ProjectList />, { wrapper: MemoryRouter })

    expect(getByRole('status')).toHaveTextContent('Loading projects…')
  })

  it('Shows the name of every project, in the order the API gave them.', async () => {
    mockListProjects.mockResolvedValue([frosthaven, gloomhaven])

    const { findAllByRole, queryByRole } = render(<ProjectList />, { wrapper: MemoryRouter })

    const items = await findAllByRole('listitem')

    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Frosthaven')
    expect(items[1]).toHaveTextContent('Gloomhaven')
    expect(queryByRole('status')).not.toBeInTheDocument()
  })

  it('Links each project to its own page.', async () => {
    mockListProjects.mockResolvedValue([frosthaven, gloomhaven])

    const { findByRole } = render(<ProjectList />, { wrapper: MemoryRouter })

    expect(await findByRole('link', { name: 'Frosthaven' })).toHaveAttribute('href', `/projects/${frosthaven.id}`)
    expect(await findByRole('link', { name: 'Gloomhaven' })).toHaveAttribute('href', `/projects/${gloomhaven.id}`)
  })

  it('Shows when each project was created.', async () => {
    mockListProjects.mockResolvedValue([frosthaven])

    const { findByText } = render(<ProjectList />, { wrapper: MemoryRouter })

    const created = (await findByText('Created', { exact: false })).querySelector('time')

    expect(created).toHaveAttribute('datetime', '2026-12-04T22:00:00.000Z')
    expect(created).toHaveTextContent(/2026/)
  })

  it('Invites the user to add a project when there are none.', async () => {
    mockListProjects.mockResolvedValue([])

    const { findByText, queryByRole } = render(<ProjectList />, { wrapper: MemoryRouter })

    expect(await findByText('No projects yet. Add one to get started.')).toBeInTheDocument()
    expect(queryByRole('list')).not.toBeInTheDocument()
  })

  it('Explains what went wrong when the projects cannot be loaded.', async () => {
    mockListProjects.mockRejectedValue(new Error('Could not reach the TI API (Failed to fetch).'))

    const { findByRole } = render(<ProjectList />, { wrapper: MemoryRouter })

    expect(await findByRole('alert')).toHaveTextContent('Could not reach the TI API (Failed to fetch).')
  })

  it('Loads the projects again when the user chooses to try again.', async () => {
    mockListProjects.mockRejectedValueOnce(new Error('TI API responded with HTTP 500.'))
    mockListProjects.mockResolvedValueOnce([frosthaven])

    const { findByRole, getByRole, findAllByRole, queryByRole } = render(<ProjectList />, { wrapper: MemoryRouter })

    await findByRole('alert')
    fireEvent.click(getByRole('button', { name: 'Try again' }))

    expect(getByRole('status')).toHaveTextContent('Loading projects…')
    expect(await findAllByRole('listitem')).toHaveLength(1)
    expect(queryByRole('alert')).not.toBeInTheDocument()
    expect(mockListProjects).toHaveBeenCalledTimes(2)
  })

  it('Stops waiting for the API when the user leaves the page.', () => {
    mockListProjects.mockReturnValue(deferred<Project[]>().promise)

    const { unmount } = render(<ProjectList />, { wrapper: MemoryRouter })
    const signal = mockListProjects.mock.calls[0][0]

    expect(signal?.aborted).toBe(false)
    unmount()
    expect(signal?.aborted).toBe(true)
  })

  // StrictMode runs the effect twice, so the first request belongs to a cleaned-up effect.
  // Its late answer must not replace the current one.
  it('Ignores a late list from a request that was cancelled.', async () => {
    const stale = deferred<Project[]>()
    mockListProjects.mockReturnValueOnce(stale.promise).mockResolvedValueOnce([frosthaven])

    const { findAllByRole, queryByText } = render(
      <StrictMode>
        <MemoryRouter>
          <ProjectList />
        </MemoryRouter>
      </StrictMode>,
    )

    expect(await findAllByRole('listitem')).toHaveLength(1)

    await act(async () => {
      stale.resolve([gloomhaven])
      await stale.promise
    })

    expect(queryByText('Gloomhaven')).not.toBeInTheDocument()
  })

  it('Ignores a late failure from a request that was cancelled.', async () => {
    const stale = deferred<Project[]>()
    mockListProjects.mockReturnValueOnce(stale.promise).mockResolvedValueOnce([frosthaven])

    const { findAllByRole, queryByRole } = render(
      <StrictMode>
        <MemoryRouter>
          <ProjectList />
        </MemoryRouter>
      </StrictMode>,
    )

    expect(await findAllByRole('listitem')).toHaveLength(1)

    await act(async () => {
      stale.reject(new Error('too late'))
      await stale.promise.catch(() => undefined)
    })

    expect(queryByRole('alert')).not.toBeInTheDocument()
  })
})
