import { Link, useNavigate } from 'react-router'
import { CreateProjectForm } from '@/components/CreateProjectForm'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function NewProjectPage() {
  const navigate = useNavigate()

  return (
    <section className="flex flex-col gap-4">
      <Link to="/" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'self-start')}>
        ← Back to projects
      </Link>
      <CreateProjectForm
        onCreated={() => {
          void navigate('/')
        }}
      />
    </section>
  )
}
