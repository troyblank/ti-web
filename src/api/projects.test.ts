import { afterEach, describe, expect, it, vi } from 'vitest'
import { createProject, getProject, listProjects, PROJECTS_URL } from './projects'

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

const project = { id: '6c1e0a2b-4d5f-4a6b-8c7d-9e0f1a2b3c4d', name: 'Frosthaven', createdAt: '2026-12-04T22:00:00.000Z' }

// Behaves like fetch with respect to aborting: rejects with the signal's reason.
const abortableFetch = (response: Response) =>
  vi.fn((_url: string, init?: RequestInit) =>
    init?.signal?.aborted ? Promise.reject(init.signal.reason) : Promise.resolve(response),
  )

describe('createProject', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('Sends the project name as JSON to the projects endpoint of the TI API.', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(project, 201)))
    vi.stubGlobal('fetch', fetchMock)

    await createProject('Frosthaven')

    expect(fetchMock).toHaveBeenCalledWith(PROJECTS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Frosthaven' }),
      signal: expect.any(AbortSignal),
    })
    expect(PROJECTS_URL).toMatch(/\/api\/projects$/)
  })

  it('Returns the project the API created.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(project, 201))))

    await expect(createProject('Frosthaven')).resolves.toEqual(project)
  })

  it('Explains a failure status from the API.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({ error: 'Bad Request' }, 400))))

    await expect(createProject('Frosthaven')).rejects.toThrow('TI API responded with HTTP 400.')
  })

  it('Explains network failures.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))

    await expect(createProject('Frosthaven')).rejects.toThrow('Could not reach the TI API (Failed to fetch).')
  })

  it('Explains network failures that are not Error instances.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject('offline')))

    await expect(createProject('Frosthaven')).rejects.toThrow('Could not reach the TI API (offline).')
  })

  it('Rejects a successful response that is not JSON.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('<!doctype html>', { status: 200 }))))

    await expect(createProject('Frosthaven')).rejects.toThrow(
      `${PROJECTS_URL} did not return a project. Check VITE_TI_API_URL.`,
    )
  })

  it.each([
    ['an empty object', {}],
    ['null', null],
    ['a project with no name', { id: project.id, createdAt: project.createdAt }],
    ['a project with no id', { name: project.name, createdAt: project.createdAt }],
    ['a project with no creation time', { id: project.id, name: project.name }],
  ])('Rejects a successful response that is %s.', async (_label, body) => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(body, 201))))

    await expect(createProject('Frosthaven')).rejects.toThrow('did not return a project')
  })

  it('Gives up with a clear message when the API does not respond in time.', async () => {
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(
      AbortSignal.abort(new DOMException('The operation timed out.', 'TimeoutError')),
    )
    vi.stubGlobal('fetch', abortableFetch(jsonResponse(project, 201)))

    await expect(createProject('Frosthaven', new AbortController().signal)).rejects.toThrow(
      'TI API did not respond within 10 seconds.',
    )
  })

  it('Stops the request when the caller aborts.', async () => {
    const controller = new AbortController()
    controller.abort()
    vi.stubGlobal('fetch', abortableFetch(jsonResponse(project, 201)))

    await expect(createProject('Frosthaven', controller.signal)).rejects.toThrow('Could not reach the TI API')
  })
})

describe('listProjects', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('Asks the projects endpoint of the TI API for every project.', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse([project])))
    vi.stubGlobal('fetch', fetchMock)

    await listProjects()

    expect(fetchMock).toHaveBeenCalledWith(PROJECTS_URL, { signal: expect.any(AbortSignal) })
  })

  it('Returns the projects in the order the API sent them.', async () => {
    const second = { ...project, id: '7d2f1b3c-5e60-4b7c-9d8e-0f1a2b3c4d5e', name: 'Gloomhaven' }
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse([project, second]))))

    await expect(listProjects()).resolves.toEqual([project, second])
  })

  it('Returns an empty list when there are no projects yet.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse([]))))

    await expect(listProjects()).resolves.toEqual([])
  })

  it('Explains a failure status from the API.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({ error: 'Internal Server Error' }, 500))))

    await expect(listProjects()).rejects.toThrow('TI API responded with HTTP 500.')
  })

  it.each([
    ['an object instead of a list', { projects: [] }],
    ['a list with something that is not a project', [project, { id: 1 }]],
    ['null', null],
  ])('Rejects a successful response that is %s.', async (_label, body) => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(body))))

    await expect(listProjects()).rejects.toThrow(
      `${PROJECTS_URL} did not return a list of projects. Check VITE_TI_API_URL.`,
    )
  })

  it('Stops the request when the caller aborts.', async () => {
    const controller = new AbortController()
    controller.abort()
    vi.stubGlobal('fetch', abortableFetch(jsonResponse([])))

    await expect(listProjects(controller.signal)).rejects.toThrow('Could not reach the TI API')
  })
})

describe('getProject', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('Asks the TI API for the one project with that id.', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(project)))
    vi.stubGlobal('fetch', fetchMock)

    await getProject(project.id)

    expect(fetchMock).toHaveBeenCalledWith(`${PROJECTS_URL}/${project.id}`, { signal: expect.any(AbortSignal) })
  })

  it('Keeps an unusual id from changing the address that is called.', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(project)))
    vi.stubGlobal('fetch', fetchMock)

    await getProject('../health?x=1')

    expect(fetchMock.mock.calls[0][0]).toBe(`${PROJECTS_URL}/..%2Fhealth%3Fx%3D1`)
  })

  it('Returns the project.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(project))))

    await expect(getProject(project.id)).resolves.toEqual(project)
  })

  it('Says the project does not exist when the API cannot find it.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({ error: 'Not Found' }, 404))))

    await expect(getProject(project.id)).rejects.toThrow('That project does not exist.')
  })

  it('Explains any other failure status from the API.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({ error: 'Internal Server Error' }, 500))))

    await expect(getProject(project.id)).rejects.toThrow('TI API responded with HTTP 500.')
  })

  it('Rejects a successful response that is not a project.', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({}))))

    await expect(getProject(project.id)).rejects.toThrow('did not return a project')
  })
})
