import { Link } from 'react-router'
import { ProjectList } from '@/components/ProjectList'
import { buttonVariants } from '@/components/ui/button'

export function ProjectsPage() {
  return (
    <section aria-labelledby="projects-heading" className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 id="projects-heading" className="text-xl font-semibold">
          Projects
        </h2>
        <Link to="/projects/new" className={buttonVariants()}>
          Add project
        </Link>
      </div>
      <ProjectList />
    </section>
  )
}
