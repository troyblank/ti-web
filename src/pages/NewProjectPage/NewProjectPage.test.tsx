import { fireEvent, render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { Project } from '@/api/projects'
import { NewProjectPage } from './NewProjectPage'

vi.mock('@/components/CreateProjectForm', () => ({
  CreateProjectForm: ({ onCreated }: { onCreated: (project: Project) => void }) => (
    <button
      onClick={() => {
        onCreated({ id: 'id', name: 'Frosthaven', createdAt: '2026-12-04T22:00:00.000Z' })
      }}
    >
      Finish the form
    </button>
  ),
}))

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/projects/new']}>
      <Routes>
        <Route path="/" element={<p>The project list</p>} />
        <Route path="/projects/new" element={<NewProjectPage />} />
      </Routes>
    </MemoryRouter>,
  )

describe('NewProjectPage', () => {
  it('Shows the new project form.', () => {
    const { getByRole } = renderPage()

    expect(getByRole('button', { name: 'Finish the form' })).toBeInTheDocument()
  })

  it('Offers a way back to the project list.', () => {
    const { getByRole } = renderPage()

    expect(getByRole('link', { name: '← Back to projects' })).toHaveAttribute('href', '/')
  })

  it('Takes the user back to the project list once the project is created.', async () => {
    const { getByRole, findByText } = renderPage()

    fireEvent.click(getByRole('button', { name: 'Finish the form' }))

    expect(await findByText('The project list')).toBeInTheDocument()
  })
})
