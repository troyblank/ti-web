import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ProjectsPage } from './ProjectsPage'

vi.mock('@/components/ProjectList', () => ({
  ProjectList: () => <div data-testid="project-list" />,
}))

describe('ProjectsPage', () => {
  it('Shows the projects under a Projects heading.', () => {
    const { getByRole, getByTestId } = render(
      <MemoryRouter>
        <ProjectsPage />
      </MemoryRouter>,
    )

    expect(getByRole('heading', { name: 'Projects' })).toBeInTheDocument()
    expect(getByTestId('project-list')).toBeInTheDocument()
  })

  it('Offers an Add project button that goes to the new project form.', () => {
    const { getByRole } = render(
      <MemoryRouter>
        <ProjectsPage />
      </MemoryRouter>,
    )

    expect(getByRole('link', { name: 'Add project' })).toHaveAttribute('href', '/projects/new')
  })
})
