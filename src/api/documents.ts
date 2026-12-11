import { PROJECTS_URL } from './projects'
import { ApiStatusError, requestJson, requestNoContent } from './request'

// A PDF stored in a project, as the API describes it.
export type ProjectDocument = {
  id: string
  filename: string
  size: number
  pageCount: number
  uploadedAt: string
}

export const DOCUMENTS_TIMEOUT_MS = 10000

// An upload is read page by page before the API answers, so a big rulebook needs longer.
export const UPLOAD_TIMEOUT_MS = 300000

const documentsUrl = (projectId: string): string => `${PROJECTS_URL}/${encodeURIComponent(projectId)}/documents`

const isProjectDocument = (body: unknown): body is ProjectDocument => {
  if (typeof body !== 'object' || body === null) return false

  const { id, filename, size, pageCount, uploadedAt } = body as Record<string, unknown>

  return (
    typeof id === 'string' &&
    typeof filename === 'string' &&
    typeof size === 'number' &&
    typeof pageCount === 'number' &&
    typeof uploadedAt === 'string'
  )
}

const isProjectDocumentList = (body: unknown): body is ProjectDocument[] =>
  Array.isArray(body) && body.every(isProjectDocument)

const PROJECT_GONE = 'That project no longer exists.'

// Oldest upload first, as the API returns them.
export const listDocuments = (projectId: string, signal?: AbortSignal): Promise<ProjectDocument[]> =>
  requestJson(
    documentsUrl(projectId),
    {},
    {
      timeoutMs: DOCUMENTS_TIMEOUT_MS,
      signal,
      isValid: isProjectDocumentList,
      invalidMessage: `${documentsUrl(projectId)} did not return a list of documents. Check VITE_TI_API_URL.`,
      statusMessages: { 404: PROJECT_GONE },
    },
  )

export const uploadDocument = (projectId: string, file: File, signal?: AbortSignal): Promise<ProjectDocument> => {
  const body = new FormData()

  body.append('file', file)

  // No Content-Type header: the browser adds it, with the boundary the API needs.
  return requestJson(
    documentsUrl(projectId),
    { method: 'POST', body },
    {
      timeoutMs: UPLOAD_TIMEOUT_MS,
      signal,
      isValid: isProjectDocument,
      invalidMessage: `${documentsUrl(projectId)} did not return a document. Check VITE_TI_API_URL.`,
      statusMessages: {
        404: PROJECT_GONE,
        413: 'That PDF is too large to upload.',
        415: 'That file is not a PDF.',
        422: 'That PDF could not be read. It may be damaged or password protected.',
      },
    },
  )
}

// A document that is already gone counts as deleted: the PDF is not there, which is what was asked for.
export const deleteDocument = async (projectId: string, documentId: string, signal?: AbortSignal): Promise<void> => {
  const url = `${documentsUrl(projectId)}/${encodeURIComponent(documentId)}`

  try {
    await requestNoContent(
      url,
      { method: 'DELETE' },
      {
        timeoutMs: DOCUMENTS_TIMEOUT_MS,
        signal,
        invalidMessage: `${url} did not confirm the delete. Check VITE_TI_API_URL.`,
      },
    )
  } catch (error) {
    if (!(error instanceof ApiStatusError && error.status === 404)) throw error
  }
}
