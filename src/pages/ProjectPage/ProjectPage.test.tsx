import { act, fireEvent, render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectDocument } from '@/api/documents'
import { getProject, type Project } from '@/api/projects'
import { ProjectPage } from './ProjectPage'

vi.mock('@/api/projects', () => ({
  getProject: vi.fn(),
}))

vi.mock('@/components/UploadDocumentForm', () => ({
  UploadDocumentForm: ({
    projectId,
    onUploaded,
  }: {
    projectId: string
    onUploaded: (document: ProjectDocument) => void
  }) => (
    <button
      onClick={() => {
        onUploaded({ id: 'd', filename: 'rules.pdf', size: 1, pageCount: 1, uploadedAt: '2026-12-04T22:00:00.000Z' })
      }}
    >
      Upload into {projectId}
    </button>
  ),
}))

vi.mock('@/components/DocumentList', () => ({
  DocumentList: ({ projectId, refreshKey }: { projectId: string; refreshKey: number }) => (
    <p>
      PDFs of {projectId}, refresh {refreshKey}
    </p>
  ),
}))

const mockGetProject = vi.mocked(getProject)

const frosthaven: Project = {
  id: '6c1e0a2b-4d5f-4a6b-8c7d-9e0f1a2b3c4d',
  name: 'Frosthaven',
  createdAt: '2026-12-04T22:00:00.000Z',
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

const renderPage = (path = `/projects/${frosthaven.id}`) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/projects/:projectId" element={<ProjectPage />} />
      </Routes>
    </MemoryRouter>,
  )

describe('ProjectPage', () => {
  beforeEach(() => {
    mockGetProject.mockReset()
  })

  it('Tells the user the project is loading while it waits for the API.', () => {
    mockGetProject.mockReturnValue(deferred<Project>().promise)

    const { getByRole, queryByRole } = renderPage()

    expect(getByRole('status')).toHaveTextContent('Loading project…')
    expect(queryByRole('heading')).not.toBeInTheDocument()
  })

  it('Loads the project named in the address.', () => {
    mockGetProject.mockReturnValue(deferred<Project>().promise)

    renderPage()

    expect(mockGetProject).toHaveBeenCalledWith(frosthaven.id, expect.any(AbortSignal))
  })

  it('Shows the project name as the page heading.', async () => {
    mockGetProject.mockResolvedValue(frosthaven)

    const { findByRole } = renderPage()

    expect(await findByRole('heading', { level: 2, name: 'Frosthaven' })).toBeInTheDocument()
  })

  it('Offers the upload form and the list of PDFs for that project.', async () => {
    mockGetProject.mockResolvedValue(frosthaven)

    const { findByRole, getByRole, getByText } = renderPage()

    expect(await findByRole('button', { name: `Upload into ${frosthaven.id}` })).toBeInTheDocument()
    expect(getByRole('heading', { level: 3, name: 'PDFs' })).toBeInTheDocument()
    expect(getByText(`PDFs of ${frosthaven.id}, refresh 0`)).toBeInTheDocument()
  })

  it('Refreshes the list of PDFs each time an upload finishes.', async () => {
    mockGetProject.mockResolvedValue(frosthaven)

    const { findByRole, getByText } = renderPage()

    fireEvent.click(await findByRole('button', { name: `Upload into ${frosthaven.id}` }))
    expect(getByText(`PDFs of ${frosthaven.id}, refresh 1`)).toBeInTheDocument()

    fireEvent.click(await findByRole('button', { name: `Upload into ${frosthaven.id}` }))
    expect(getByText(`PDFs of ${frosthaven.id}, refresh 2`)).toBeInTheDocument()
  })

  it('Offers a way back to the project list.', () => {
    mockGetProject.mockReturnValue(deferred<Project>().promise)

    const { getByRole } = renderPage()

    expect(getByRole('link', { name: '← Back to projects' })).toHaveAttribute('href', '/')
  })

  it('Explains what went wrong when the project cannot be loaded, without showing the upload form.', async () => {
    mockGetProject.mockRejectedValue(new Error('That project does not exist.'))

    const { findByRole, queryByRole, getByRole } = renderPage()

    expect(await findByRole('alert')).toHaveTextContent('That project does not exist.')
    expect(queryByRole('button', { name: /^Upload into/ })).not.toBeInTheDocument()
    expect(getByRole('link', { name: '← Back to projects' })).toBeInTheDocument()
  })

  it('Lets the user try again after the project failed to load.', async () => {
    mockGetProject.mockRejectedValueOnce(new Error('Could not reach the TI API (offline).'))
    mockGetProject.mockResolvedValueOnce(frosthaven)

    const { findByRole, getByRole, queryByRole } = renderPage()

    await findByRole('alert')
    fireEvent.click(getByRole('button', { name: 'Try again' }))

    expect(await findByRole('heading', { level: 2, name: 'Frosthaven' })).toBeInTheDocument()
    expect(queryByRole('alert')).not.toBeInTheDocument()
    expect(mockGetProject).toHaveBeenCalledTimes(2)
  })

  it('Stops waiting for the API when the user leaves the page.', () => {
    mockGetProject.mockReturnValue(deferred<Project>().promise)

    const { unmount } = renderPage()
    const signal = mockGetProject.mock.calls[0][1]

    expect(signal?.aborted).toBe(false)
    unmount()
    expect(signal?.aborted).toBe(true)
  })

  it('Ignores a late project from a request that was cancelled.', async () => {
    const stale = deferred<Project>()
    mockGetProject.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(frosthaven)

    const { findByRole, queryByText } = render(
      <StrictMode>
        <MemoryRouter initialEntries={[`/projects/${frosthaven.id}`]}>
          <Routes>
            <Route path="/projects/:projectId" element={<ProjectPage />} />
          </Routes>
        </MemoryRouter>
      </StrictMode>,
    )

    await findByRole('heading', { level: 2, name: 'Frosthaven' })

    await act(async () => {
      stale.resolve({ ...frosthaven, name: 'Stale name' })
      await stale.promise
    })

    expect(queryByText('Stale name')).not.toBeInTheDocument()
  })

  it('Ignores a late failure from a request that was cancelled.', async () => {
    const stale = deferred<Project>()
    mockGetProject.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(frosthaven)

    const { findByRole, queryByRole } = render(
      <StrictMode>
        <MemoryRouter initialEntries={[`/projects/${frosthaven.id}`]}>
          <Routes>
            <Route path="/projects/:projectId" element={<ProjectPage />} />
          </Routes>
        </MemoryRouter>
      </StrictMode>,
    )

    await findByRole('heading', { level: 2, name: 'Frosthaven' })

    await act(async () => {
      stale.reject(new Error('too late'))
      await stale.promise.catch(() => undefined)
    })

    expect(queryByRole('alert')).not.toBeInTheDocument()
  })
})
