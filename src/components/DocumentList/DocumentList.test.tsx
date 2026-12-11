import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteDocument, listDocuments, type ProjectDocument } from '@/api/documents'
import { DocumentList } from './DocumentList'

vi.mock('@/api/documents', () => ({
  listDocuments: vi.fn(),
  deleteDocument: vi.fn(),
}))

const mockListDocuments = vi.mocked(listDocuments)
const mockDeleteDocument = vi.mocked(deleteDocument)

const rulebook: ProjectDocument = {
  id: '2f1c0e4a-7b3d-4e1a-9c2b-6d8e4f0a1b23',
  filename: 'Rulebook.pdf',
  size: 1234567,
  pageCount: 12,
  uploadedAt: '2026-12-04T22:00:00.000Z',
}

const errata: ProjectDocument = {
  id: '3a2d1f5b-8c4e-4f2b-8d3c-7e9f5a1b2c34',
  filename: 'Errata.pdf',
  size: 2048,
  pageCount: 1,
  uploadedAt: '2026-12-05T10:30:00.000Z',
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

describe('DocumentList', () => {
  beforeEach(() => {
    mockListDocuments.mockReset()
    mockDeleteDocument.mockReset()
  })

  it('Tells the user the PDFs are loading while it waits for the API.', () => {
    mockListDocuments.mockReturnValue(deferred<ProjectDocument[]>().promise)

    const { getByRole } = render(<DocumentList projectId="p1" />)

    expect(getByRole('status')).toHaveTextContent('Loading PDFs…')
  })

  it('Loads the PDFs of the project it was given.', () => {
    mockListDocuments.mockReturnValue(deferred<ProjectDocument[]>().promise)

    render(<DocumentList projectId="p1" />)

    expect(mockListDocuments).toHaveBeenCalledWith('p1', expect.any(AbortSignal))
  })

  it('Shows the file name of every PDF, in the order the API gave them.', async () => {
    mockListDocuments.mockResolvedValue([rulebook, errata])

    const { findAllByRole, queryByRole } = render(<DocumentList projectId="p1" />)

    const items = await findAllByRole('listitem')

    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Rulebook.pdf')
    expect(items[1]).toHaveTextContent('Errata.pdf')
    expect(queryByRole('status')).not.toBeInTheDocument()
  })

  it('Shows how many pages and how big each PDF is.', async () => {
    mockListDocuments.mockResolvedValue([rulebook, errata])

    const { findAllByRole } = render(<DocumentList projectId="p1" />)

    const items = await findAllByRole('listitem')

    expect(items[0]).toHaveTextContent('12 pages · 1.2 MB')
    expect(items[1]).toHaveTextContent('1 page · 2 KB')
  })

  it('Shows when each PDF was uploaded.', async () => {
    mockListDocuments.mockResolvedValue([rulebook])

    const { findByText } = render(<DocumentList projectId="p1" />)

    const uploaded = (await findByText('Uploaded', { exact: false })).querySelector('time')

    expect(uploaded).toHaveAttribute('datetime', '2026-12-04T22:00:00.000Z')
    expect(uploaded).toHaveTextContent(/2026/)
  })

  it('Invites the user to upload when there are no PDFs.', async () => {
    mockListDocuments.mockResolvedValue([])

    const { findByText, queryByRole } = render(<DocumentList projectId="p1" />)

    expect(await findByText('No PDFs uploaded yet. Upload one to get started.')).toBeInTheDocument()
    expect(queryByRole('list')).not.toBeInTheDocument()
  })

  it('Explains what went wrong when the PDFs cannot be loaded.', async () => {
    mockListDocuments.mockRejectedValue(new Error('Could not reach the TI API (Failed to fetch).'))

    const { findByRole } = render(<DocumentList projectId="p1" />)

    expect(await findByRole('alert')).toHaveTextContent('Could not reach the TI API (Failed to fetch).')
  })

  it('Loads the PDFs again when the user chooses to try again.', async () => {
    mockListDocuments.mockRejectedValueOnce(new Error('TI API responded with HTTP 500.'))
    mockListDocuments.mockResolvedValueOnce([rulebook])

    const { findByRole, getByRole, findAllByRole, queryByRole } = render(<DocumentList projectId="p1" />)

    await findByRole('alert')
    fireEvent.click(getByRole('button', { name: 'Try again' }))

    expect(getByRole('status')).toHaveTextContent('Loading PDFs…')
    expect(await findAllByRole('listitem')).toHaveLength(1)
    expect(queryByRole('alert')).not.toBeInTheDocument()
  })

  it('Shows the new list after the refresh key changes, without going blank in between.', async () => {
    const next = deferred<ProjectDocument[]>()
    mockListDocuments.mockResolvedValueOnce([rulebook])
    mockListDocuments.mockReturnValueOnce(next.promise)

    const { findAllByRole, rerender, getAllByRole, queryByRole } = render(<DocumentList projectId="p1" refreshKey={0} />)

    expect(await findAllByRole('listitem')).toHaveLength(1)

    rerender(<DocumentList projectId="p1" refreshKey={1} />)

    expect(getAllByRole('listitem')).toHaveLength(1)
    expect(queryByRole('status')).not.toBeInTheDocument()

    await act(async () => {
      next.resolve([rulebook, errata])
      await next.promise
    })

    expect(getAllByRole('listitem')).toHaveLength(2)
  })

  it('Loads the list of a different project when the project changes.', async () => {
    mockListDocuments.mockResolvedValue([])

    const { rerender } = render(<DocumentList projectId="p1" />)

    rerender(<DocumentList projectId="p2" />)

    expect(mockListDocuments.mock.calls.map(([id]) => id)).toEqual(['p1', 'p2'])
  })

  it('Stops waiting for the API when the user leaves the page.', () => {
    mockListDocuments.mockReturnValue(deferred<ProjectDocument[]>().promise)

    const { unmount } = render(<DocumentList projectId="p1" />)
    const signal = mockListDocuments.mock.calls[0][1]

    expect(signal?.aborted).toBe(false)
    unmount()
    expect(signal?.aborted).toBe(true)
  })

  it('Ignores a late list from a request that was cancelled.', async () => {
    const stale = deferred<ProjectDocument[]>()
    mockListDocuments.mockReturnValueOnce(stale.promise).mockResolvedValueOnce([rulebook])

    const { findAllByRole, queryByText } = render(
      <StrictMode>
        <DocumentList projectId="p1" />
      </StrictMode>,
    )

    expect(await findAllByRole('listitem')).toHaveLength(1)

    await act(async () => {
      stale.resolve([errata])
      await stale.promise
    })

    expect(queryByText('Errata.pdf')).not.toBeInTheDocument()
  })

  it('Ignores a late failure from a request that was cancelled.', async () => {
    const stale = deferred<ProjectDocument[]>()
    mockListDocuments.mockReturnValueOnce(stale.promise).mockResolvedValueOnce([rulebook])

    const { findAllByRole, queryByRole } = render(
      <StrictMode>
        <DocumentList projectId="p1" />
      </StrictMode>,
    )

    expect(await findAllByRole('listitem')).toHaveLength(1)

    await act(async () => {
      stale.reject(new Error('too late'))
      await stale.promise.catch(() => undefined)
    })

    expect(queryByRole('alert')).not.toBeInTheDocument()
  })

  describe('deleting a PDF', () => {
    it('Asks before deleting, and does not call the API yet.', async () => {
      mockListDocuments.mockResolvedValue([rulebook])

      const { findByRole, getByRole } = render(<DocumentList projectId="p1" />)

      fireEvent.click(await findByRole('button', { name: 'Delete Rulebook.pdf' }))

      expect(getByRole('status')).toHaveTextContent('Delete Rulebook.pdf from this project? This cannot be undone.')
      expect(mockDeleteDocument).not.toHaveBeenCalled()
    })

    it('Keeps the PDF when the user cancels.', async () => {
      mockListDocuments.mockResolvedValue([rulebook])

      const { findByRole, getByRole, queryByRole } = render(<DocumentList projectId="p1" />)

      fireEvent.click(await findByRole('button', { name: 'Delete Rulebook.pdf' }))
      fireEvent.click(getByRole('button', { name: 'Cancel' }))

      expect(queryByRole('button', { name: 'Yes, delete' })).not.toBeInTheDocument()
      expect(getByRole('button', { name: 'Delete Rulebook.pdf' })).toBeInTheDocument()
      expect(mockDeleteDocument).not.toHaveBeenCalled()
    })

    it('Deletes the PDF from its project and removes it from the list once confirmed.', async () => {
      mockListDocuments.mockResolvedValue([rulebook, errata])
      mockDeleteDocument.mockResolvedValue()

      const { findByRole, getByRole, getAllByRole, queryByText } = render(<DocumentList projectId="p1" />)

      fireEvent.click(await findByRole('button', { name: 'Delete Rulebook.pdf' }))
      fireEvent.click(getByRole('button', { name: 'Yes, delete' }))

      await waitFor(() => {
        expect(queryByText('Rulebook.pdf')).not.toBeInTheDocument()
      })
      expect(mockDeleteDocument).toHaveBeenCalledWith('p1', rulebook.id, expect.any(AbortSignal))
      expect(getAllByRole('listitem')).toHaveLength(1)
      expect(mockListDocuments).toHaveBeenCalledTimes(1)
    })

    it('Invites the user to upload again once the last PDF is deleted.', async () => {
      mockListDocuments.mockResolvedValue([rulebook])
      mockDeleteDocument.mockResolvedValue()

      const { findByRole, getByRole, findByText } = render(<DocumentList projectId="p1" />)

      fireEvent.click(await findByRole('button', { name: 'Delete Rulebook.pdf' }))
      fireEvent.click(getByRole('button', { name: 'Yes, delete' }))

      expect(await findByText('No PDFs uploaded yet. Upload one to get started.')).toBeInTheDocument()
    })

    it('Shows that it is deleting, and cannot be pressed again, while the API works.', async () => {
      const pending = deferred<void>()
      mockListDocuments.mockResolvedValue([rulebook])
      mockDeleteDocument.mockReturnValue(pending.promise)

      const { findByRole, getByRole } = render(<DocumentList projectId="p1" />)

      fireEvent.click(await findByRole('button', { name: 'Delete Rulebook.pdf' }))
      fireEvent.click(getByRole('button', { name: 'Yes, delete' }))

      expect(getByRole('button', { name: 'Deleting…' })).toBeDisabled()
      expect(getByRole('button', { name: 'Cancel' })).toBeDisabled()

      await act(async () => {
        pending.resolve()
        await pending.promise
      })
    })

    it('Moves focus to Cancel when asking to confirm, so the keyboard user is not left behind.', async () => {
      mockListDocuments.mockResolvedValue([rulebook])

      const { findByRole, getByRole } = render(<DocumentList projectId="p1" />)

      fireEvent.click(await findByRole('button', { name: 'Delete Rulebook.pdf' }))

      expect(getByRole('button', { name: 'Cancel' })).toHaveFocus()
    })

    it('Puts focus back on Delete when the user cancels.', async () => {
      mockListDocuments.mockResolvedValue([rulebook])

      const { findByRole, getByRole } = render(<DocumentList projectId="p1" />)

      fireEvent.click(await findByRole('button', { name: 'Delete Rulebook.pdf' }))
      fireEvent.click(getByRole('button', { name: 'Cancel' }))

      expect(getByRole('button', { name: 'Delete Rulebook.pdf' })).toHaveFocus()
    })

    it('Puts focus back on Delete when the delete fails.', async () => {
      mockListDocuments.mockResolvedValue([rulebook])
      mockDeleteDocument.mockRejectedValue(new Error('TI API responded with HTTP 500.'))

      const { findByRole, getByRole } = render(<DocumentList projectId="p1" />)

      fireEvent.click(await findByRole('button', { name: 'Delete Rulebook.pdf' }))
      fireEvent.click(getByRole('button', { name: 'Yes, delete' }))
      await findByRole('alert')

      expect(getByRole('button', { name: 'Delete Rulebook.pdf' })).toHaveFocus()
    })

    it('Keeps the PDF and says why when it cannot be deleted.', async () => {
      mockListDocuments.mockResolvedValue([rulebook, errata])
      mockDeleteDocument.mockRejectedValue(new Error('TI API responded with HTTP 500.'))

      const { findByRole, getByRole, getAllByRole, queryByRole } = render(<DocumentList projectId="p1" />)

      fireEvent.click(await findByRole('button', { name: 'Delete Rulebook.pdf' }))
      fireEvent.click(getByRole('button', { name: 'Yes, delete' }))

      expect(await findByRole('alert')).toHaveTextContent('Could not delete the PDF')
      expect(getByRole('alert')).toHaveTextContent('TI API responded with HTTP 500.')
      expect(getAllByRole('listitem')).toHaveLength(2)
      expect(queryByRole('button', { name: 'Yes, delete' })).not.toBeInTheDocument()
    })

    it('Clears the error when the user tries to delete again.', async () => {
      mockListDocuments.mockResolvedValue([rulebook])
      mockDeleteDocument.mockRejectedValueOnce(new Error('TI API responded with HTTP 500.'))

      const { findByRole, getByRole, queryByRole } = render(<DocumentList projectId="p1" />)

      fireEvent.click(await findByRole('button', { name: 'Delete Rulebook.pdf' }))
      fireEvent.click(getByRole('button', { name: 'Yes, delete' }))
      await findByRole('alert')
      fireEvent.click(getByRole('button', { name: 'Delete Rulebook.pdf' }))

      expect(queryByRole('alert')).not.toBeInTheDocument()
    })

    it('Ignores the answer to a delete when the user has left the page.', async () => {
      const pending = deferred<void>()
      mockListDocuments.mockResolvedValue([rulebook])
      mockDeleteDocument.mockReturnValue(pending.promise)

      const { findByRole, getByRole, unmount } = render(<DocumentList projectId="p1" />)

      fireEvent.click(await findByRole('button', { name: 'Delete Rulebook.pdf' }))
      fireEvent.click(getByRole('button', { name: 'Yes, delete' }))

      const signal = mockDeleteDocument.mock.calls[0][2]

      unmount()
      expect(signal?.aborted).toBe(true)

      await act(async () => {
        pending.resolve()
        await pending.promise
      })
    })

    it('Ignores a failure that arrives after the user has left the page.', async () => {
      const pending = deferred<void>()
      mockListDocuments.mockResolvedValue([rulebook])
      mockDeleteDocument.mockReturnValue(pending.promise)

      const { findByRole, getByRole, unmount } = render(<DocumentList projectId="p1" />)

      fireEvent.click(await findByRole('button', { name: 'Delete Rulebook.pdf' }))
      fireEvent.click(getByRole('button', { name: 'Yes, delete' }))
      unmount()

      await act(async () => {
        pending.reject(new Error('too late'))
        await pending.promise.catch(() => undefined)
      })
    })
  })
})
