import { afterEach, describe, expect, it, vi } from 'vitest'
import { deleteDocument, listDocuments, uploadDocument } from './documents'
import { PROJECTS_URL } from './projects'

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

const PROJECT_ID = '6c1e0a2b-4d5f-4a6b-8c7d-9e0f1a2b3c4d'
const DOCUMENTS_URL = `${PROJECTS_URL}/${PROJECT_ID}/documents`

const document = {
  id: '2f1c0e4a-7b3d-4e1a-9c2b-6d8e4f0a1b23',
  filename: 'rules.pdf',
  size: 1234567,
  pageCount: 12,
  uploadedAt: '2026-12-04T22:00:00.000Z',
}

describe('listDocuments', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('Asks the TI API for the documents of that project.', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse([document])))
    vi.stubGlobal('fetch', fetchMock)

    await listDocuments(PROJECT_ID)

    expect(fetchMock).toHaveBeenCalledWith(DOCUMENTS_URL, { signal: expect.any(AbortSignal) })
  })

  it('Returns the documents in the order the API sent them.', async () => {
    const second = { ...document, id: '3a2d1f5b-8c4e-4f2b-8d3c-7e9f5a1b2c34', filename: 'faq.pdf' }
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse([document, second]))))

    await expect(listDocuments(PROJECT_ID)).resolves.toEqual([document, second])
  })

  it('Returns an empty list when nothing has been uploaded.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse([]))))

    await expect(listDocuments(PROJECT_ID)).resolves.toEqual([])
  })

  it('Says the project no longer exists when the API cannot find it.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({ error: 'Not Found' }, 404))))

    await expect(listDocuments(PROJECT_ID)).rejects.toThrow('That project no longer exists.')
  })

  it('Explains any other failure status from the API.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({ error: 'Internal Server Error' }, 500))))

    await expect(listDocuments(PROJECT_ID)).rejects.toThrow('TI API responded with HTTP 500.')
  })

  it.each([
    ['an object instead of a list', { documents: [] }],
    ['a list with something that is not a document', [document, { id: 1 }]],
    ['null', null],
    ['a document with no page count', [{ ...document, pageCount: undefined }]],
    ['a document with a size that is not a number', [{ ...document, size: '12' }]],
  ])('Rejects a successful response that is %s.', async (_label, body) => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(body))))

    await expect(listDocuments(PROJECT_ID)).rejects.toThrow(
      `${DOCUMENTS_URL} did not return a list of documents. Check VITE_TI_API_URL.`,
    )
  })
})

describe('uploadDocument', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const pdf = () => new File(['%PDF-1.4'], 'rules.pdf', { type: 'application/pdf' })

  it('Sends the PDF as form data in a field named file.', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(document, 201)))
    vi.stubGlobal('fetch', fetchMock)
    const file = pdf()

    await uploadDocument(PROJECT_ID, file)

    const [url, init] = fetchMock.mock.calls[0]
    const body = init?.body as FormData

    expect(url).toBe(DOCUMENTS_URL)
    expect(init?.method).toBe('POST')
    expect(body).toBeInstanceOf(FormData)
    expect(body.get('file')).toBeInstanceOf(File)
    expect((body.get('file') as File).name).toBe('rules.pdf')
  })

  it('Leaves the content type to the browser so the form boundary is included.', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(document, 201)))
    vi.stubGlobal('fetch', fetchMock)

    await uploadDocument(PROJECT_ID, pdf())

    expect(fetchMock.mock.calls[0][1]).not.toHaveProperty('headers')
  })

  it('Returns the document the API stored.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(document, 201))))

    await expect(uploadDocument(PROJECT_ID, pdf())).resolves.toEqual(document)
  })

  it.each([
    [404, 'That project no longer exists.'],
    [413, 'That PDF is too large to upload.'],
    [415, 'That file is not a PDF.'],
    [422, 'That PDF could not be read. It may be damaged or password protected.'],
    [500, 'TI API responded with HTTP 500.'],
  ])('Explains an upload the API answered with %d.', async (status, message) => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({ error: 'nope' }, status))))

    await expect(uploadDocument(PROJECT_ID, pdf())).rejects.toThrow(message)
  })

  it.each([
    ['an empty object', {}],
    ['null', null],
    ['plain text', 'stored'],
  ])('Rejects a successful response that is %s instead of a document.', async (_label, body) => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(body, 201))))

    await expect(uploadDocument(PROJECT_ID, pdf())).rejects.toThrow(
      `${DOCUMENTS_URL} did not return a document. Check VITE_TI_API_URL.`,
    )
  })

  it('Waits up to five minutes for the API to read a large PDF.', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(document, 201))))

    await uploadDocument(PROJECT_ID, pdf())

    expect(timeout).toHaveBeenCalledWith(300000)
  })
})

describe('deleteDocument', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('Asks the TI API to delete that document from that project.', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response(null, { status: 204 })))
    vi.stubGlobal('fetch', fetchMock)

    await deleteDocument(PROJECT_ID, document.id)

    expect(fetchMock).toHaveBeenCalledWith(`${DOCUMENTS_URL}/${document.id}`, {
      method: 'DELETE',
      signal: expect.any(AbortSignal),
    })
  })

  it('Resolves with nothing when the API answers with no content.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(null, { status: 204 }))))

    await expect(deleteDocument(PROJECT_ID, document.id)).resolves.toBeUndefined()
  })

  it('Keeps an unusual id from changing the path it is sent to.', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response(null, { status: 204 })))
    vi.stubGlobal('fetch', fetchMock)

    await deleteDocument(PROJECT_ID, '../x')

    expect(fetchMock.mock.calls[0][0]).toBe(`${DOCUMENTS_URL}/..%2Fx`)
  })

  it('Treats a document the API cannot find as already deleted.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({ error: 'Not Found' }, 404))))

    await expect(deleteDocument(PROJECT_ID, document.id)).resolves.toBeUndefined()
  })

  it('Does not report a delete as done when the answer is a success other than no content.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('<html></html>', { status: 200 }))))

    await expect(deleteDocument(PROJECT_ID, document.id)).rejects.toThrow(
      `${DOCUMENTS_URL}/${document.id} did not confirm the delete. Check VITE_TI_API_URL.`,
    )
  })

  it('Explains any other failure status from the API.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({ error: 'Internal Server Error' }, 500))))

    await expect(deleteDocument(PROJECT_ID, document.id)).rejects.toThrow('TI API responded with HTTP 500.')
  })

  it('Says the TI API could not be reached when the request fails.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))

    await expect(deleteDocument(PROJECT_ID, document.id)).rejects.toThrow('Could not reach the TI API (Failed to fetch).')
  })
})
