import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App'

vi.mock('./pages/ProjectsPage', () => ({
  ProjectsPage: () => <div data-testid="projects-page" />,
}))

vi.mock('./pages/ProjectPage', () => ({
  ProjectPage: () => <div data-testid="project-page" />,
}))

vi.mock('./pages/NewProjectPage', () => ({
  NewProjectPage: () => <div data-testid="new-project-page" />,
}))

vi.mock('./components/HealthStatus', () => ({
  HealthStatus: () => <div data-testid="health-status" />,
}))

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )

describe('App', () => {
  it('Shows the application title that links back to the project list.', () => {
    const { getByRole } = renderAt('/')

    expect(getByRole('heading', { level: 1 })).toHaveTextContent('TI')
    expect(getByRole('link', { name: 'TI' })).toHaveAttribute('href', '/')
  })

  it('Shows the project list on the home page.', () => {
    const { getByTestId, queryByTestId } = renderAt('/')

    expect(getByTestId('projects-page')).toBeInTheDocument()
    expect(queryByTestId('new-project-page')).not.toBeInTheDocument()
  })

  it('Shows the new project form at its own address.', () => {
    const { getByTestId, queryByTestId } = renderAt('/projects/new')

    expect(getByTestId('new-project-page')).toBeInTheDocument()
    expect(queryByTestId('projects-page')).not.toBeInTheDocument()
  })

  it('Shows a project\'s own page at its address.', () => {
    const { getByTestId, queryByTestId } = renderAt('/projects/6c1e0a2b-4d5f-4a6b-8c7d-9e0f1a2b3c4d')

    expect(getByTestId('project-page')).toBeInTheDocument()
    expect(queryByTestId('new-project-page')).not.toBeInTheDocument()
  })

  it('Sends an unknown address back to the project list.', () => {
    const { getByTestId } = renderAt('/no/such/page')

    expect(getByTestId('projects-page')).toBeInTheDocument()
  })

  it('Shows the API health check on every page.', () => {
    const home = renderAt('/')

    expect(home.getByTestId('health-status')).toBeInTheDocument()
    home.unmount()

    const form = renderAt('/projects/new')

    expect(form.getByTestId('health-status')).toBeInTheDocument()
  })
})
