import { TI_API_URL } from '../config'
import { requestJson } from './request'

export type Project = {
  id: string
  name: string
  createdAt: string
}

export const PROJECTS_URL = `${TI_API_URL}/api/projects`

export const PROJECTS_TIMEOUT_MS = 10000

// The API refuses longer names, so the form stops them before they are sent.
export const MAX_PROJECT_NAME_LENGTH = 255

const isProject = (body: unknown): body is Project => {
  if (typeof body !== 'object' || body === null) return false

  const { id, name, createdAt } = body as Record<string, unknown>

  return typeof id === 'string' && typeof name === 'string' && typeof createdAt === 'string'
}

const isProjectList = (body: unknown): body is Project[] => Array.isArray(body) && body.every(isProject)

export const createProject = (name: string, signal?: AbortSignal): Promise<Project> =>
  requestJson(
    PROJECTS_URL,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    },
    {
      timeoutMs: PROJECTS_TIMEOUT_MS,
      signal,
      isValid: isProject,
      invalidMessage: `${PROJECTS_URL} did not return a project. Check VITE_TI_API_URL.`,
    },
  )

// Oldest first, as the API returns them.
export const listProjects = (signal?: AbortSignal): Promise<Project[]> =>
  requestJson(
    PROJECTS_URL,
    {},
    {
      timeoutMs: PROJECTS_TIMEOUT_MS,
      signal,
      isValid: isProjectList,
      invalidMessage: `${PROJECTS_URL} did not return a list of projects. Check VITE_TI_API_URL.`,
    },
  )

export const getProject = (projectId: string, signal?: AbortSignal): Promise<Project> =>
  requestJson(
    `${PROJECTS_URL}/${encodeURIComponent(projectId)}`,
    {},
    {
      timeoutMs: PROJECTS_TIMEOUT_MS,
      signal,
      isValid: isProject,
      invalidMessage: `${PROJECTS_URL} did not return a project. Check VITE_TI_API_URL.`,
      statusMessages: { 404: 'That project does not exist.' },
    },
  )
