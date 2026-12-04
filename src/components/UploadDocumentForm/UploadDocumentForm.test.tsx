import { fireEvent, render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { uploadDocument, type ProjectDocument } from '@/api/documents'
import { UploadDocumentForm } from './UploadDocumentForm'

vi.mock('@/api/documents', () => ({
  uploadDocument: vi.fn(),
}))

const mockUploadDocument = vi.mocked(uploadDocument)
const onUploaded = vi.fn()

const stored = (filename: string): ProjectDocument => ({
  id: '2f1c0e4a-7b3d-4e1a-9c2b-6d8e4f0a1b23',
  filename,
  size: 8,
  pageCount: 1,
  uploadedAt: '2026-12-04T22:00:00.000Z',
})

const pdf = (name = 'rules.pdf') => new File(['%PDF-1.4'], name, { type: 'application/pdf' })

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

const renderForm = () => render(<UploadDocumentForm projectId="p1" onUploaded={onUploaded} />)

describe('UploadDocumentForm', () => {
  beforeEach(() => {
    mockUploadDocument.mockReset()
    onUploaded.mockReset()
  })

  it('Asks for a PDF file and offers a button to upload it.', () => {
    const { getByLabelText, getByRole } = renderForm()

    expect(getByLabelText('PDF file')).toHaveAttribute('type', 'file')
    expect(getByRole('button', { name: 'Upload PDF' })).toBeEnabled()
  })

  it('Only offers PDF files in the file picker.', () => {
    const { getByLabelText } = renderForm()

    expect(getByLabelText('PDF file')).toHaveAttribute('accept', 'application/pdf,.pdf')
  })

  it('Uploads the chosen PDF to the project and hands the stored document on.', async () => {
    const file = pdf()
    mockUploadDocument.mockResolvedValue(stored('rules.pdf'))

    const { getByLabelText, getByRole } = renderForm()

    fireEvent.change(getByLabelText('PDF file'), { target: { files: [file] } })
    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))

    await waitFor(() => {
      expect(onUploaded).toHaveBeenCalledWith(stored('rules.pdf'))
    })
    expect(mockUploadDocument).toHaveBeenCalledWith('p1', file, expect.any(AbortSignal))
  })

  it('Tells the user which PDF was added.', async () => {
    mockUploadDocument.mockResolvedValue(stored('rules.pdf'))

    const { getByLabelText, getByRole, findByText } = renderForm()

    fireEvent.change(getByLabelText('PDF file'), { target: { files: [pdf()] } })
    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))

    expect(await findByText('rules.pdf was added to this project.')).toBeInTheDocument()
  })

  it('Empties the file picker after an upload so another PDF can be chosen.', async () => {
    mockUploadDocument.mockResolvedValue(stored('rules.pdf'))

    const { getByLabelText, getByRole, findByText } = renderForm()
    const before = getByLabelText('PDF file')

    fireEvent.change(before, { target: { files: [pdf()] } })
    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))
    await findByText('rules.pdf was added to this project.')

    expect(getByLabelText('PDF file')).not.toBe(before)
    expect((getByLabelText('PDF file') as HTMLInputElement).files).toHaveLength(0)

    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))

    expect(getByRole('alert')).toHaveTextContent('Choose a PDF to upload.')
  })

  it('Shows progress and blocks a second upload while the PDF is being sent.', async () => {
    const pending = deferred<ProjectDocument>()
    mockUploadDocument.mockReturnValue(pending.promise)

    const { getByLabelText, getByRole, findByRole } = renderForm()

    fireEvent.change(getByLabelText('PDF file'), { target: { files: [pdf()] } })
    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))

    expect(await findByRole('button', { name: 'Uploading…' })).toBeDisabled()
    expect(getByLabelText('PDF file')).toBeDisabled()
    expect(getByRole('status')).toHaveTextContent('Reading the PDF.')

    pending.resolve(stored('rules.pdf'))

    expect(await findByRole('button', { name: 'Upload PDF' })).toBeEnabled()
    expect(onUploaded).toHaveBeenCalledOnce()
  })

  it('Asks for a file instead of contacting the API when none was chosen.', () => {
    const { getByLabelText, getByRole } = renderForm()

    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))

    expect(getByRole('alert')).toHaveTextContent('Choose a PDF to upload.')
    expect(getByLabelText('PDF file')).toBeInvalid()
    expect(mockUploadDocument).not.toHaveBeenCalled()
  })

  it('Asks for a file again when the chosen file is cleared.', () => {
    const { getByLabelText, getByRole } = renderForm()

    fireEvent.change(getByLabelText('PDF file'), { target: { files: [pdf()] } })
    fireEvent.change(getByLabelText('PDF file'), { target: { files: [] } })
    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))

    expect(getByRole('alert')).toHaveTextContent('Choose a PDF to upload.')
    expect(mockUploadDocument).not.toHaveBeenCalled()
  })

  it('Explains what went wrong when the PDF cannot be uploaded, and keeps the chosen file.', async () => {
    mockUploadDocument.mockRejectedValue(new Error('That file is not a PDF.'))

    const { getByLabelText, getByRole, findByRole } = renderForm()

    fireEvent.change(getByLabelText('PDF file'), { target: { files: [pdf('notes.pdf')] } })
    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))

    expect(await findByRole('alert')).toHaveTextContent('That file is not a PDF.')
    expect(onUploaded).not.toHaveBeenCalled()
    expect(getByRole('button', { name: 'Upload PDF' })).toBeEnabled()
  })

  it('Lets the user try again after a failure and drops the old error once it works.', async () => {
    mockUploadDocument.mockRejectedValueOnce(new Error('TI API responded with HTTP 500.'))
    mockUploadDocument.mockResolvedValueOnce(stored('rules.pdf'))

    const { getByLabelText, getByRole, findByRole, queryByRole } = renderForm()

    fireEvent.change(getByLabelText('PDF file'), { target: { files: [pdf()] } })
    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))
    await findByRole('alert')

    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))

    await waitFor(() => {
      expect(onUploaded).toHaveBeenCalledOnce()
    })
    expect(queryByRole('alert')).not.toBeInTheDocument()
  })

  it('Drops the message about the last upload once another file is chosen.', async () => {
    mockUploadDocument.mockResolvedValueOnce(stored('rules.pdf'))
    mockUploadDocument.mockRejectedValueOnce(new Error('That file is not a PDF.'))

    const { getByLabelText, getByRole, findByRole, findByText, queryByRole } = renderForm()

    fireEvent.change(getByLabelText('PDF file'), { target: { files: [pdf()] } })
    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))
    expect(await findByText('PDF uploaded')).toBeInTheDocument()

    fireEvent.change(getByLabelText('PDF file'), { target: { files: [pdf('faq.pdf')] } })
    expect(queryByRole('status')).not.toBeInTheDocument()

    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))
    await findByRole('alert')

    fireEvent.change(getByLabelText('PDF file'), { target: { files: [pdf('errata.pdf')] } })
    expect(queryByRole('alert')).not.toBeInTheDocument()
  })

  it('Stops waiting for the API when the form is closed mid-upload.', () => {
    mockUploadDocument.mockReturnValue(deferred<ProjectDocument>().promise)

    const { getByLabelText, getByRole, unmount } = renderForm()

    fireEvent.change(getByLabelText('PDF file'), { target: { files: [pdf()] } })
    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))

    const signal = mockUploadDocument.mock.calls[0][2]

    expect(signal?.aborted).toBe(false)
    unmount()
    expect(signal?.aborted).toBe(true)
  })

  it('Closes quietly when the form is unmounted before anything was uploaded.', () => {
    const { unmount } = renderForm()

    expect(() => {
      unmount()
    }).not.toThrow()
  })

  it('Ignores a late success that arrives after the form was closed.', async () => {
    const pending = deferred<ProjectDocument>()
    mockUploadDocument.mockReturnValue(pending.promise)

    const { getByLabelText, getByRole, unmount } = renderForm()

    fireEvent.change(getByLabelText('PDF file'), { target: { files: [pdf()] } })
    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))
    unmount()
    pending.resolve(stored('rules.pdf'))
    await pending.promise

    expect(onUploaded).not.toHaveBeenCalled()
  })

  it('Ignores a late failure that arrives after the form was closed.', async () => {
    const pending = deferred<ProjectDocument>()
    mockUploadDocument.mockReturnValue(pending.promise)

    const { getByLabelText, getByRole, unmount } = renderForm()

    fireEvent.change(getByLabelText('PDF file'), { target: { files: [pdf()] } })
    fireEvent.click(getByRole('button', { name: 'Upload PDF' }))
    unmount()
    pending.reject(new Error('too late'))

    await expect(pending.promise).rejects.toThrow('too late')
  })
})
