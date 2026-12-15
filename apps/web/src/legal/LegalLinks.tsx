import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { LEGAL } from './legal'

/** Link a termini di servizio e informativa privacy */
export function LegalLinks({ className, linkClassName }: { className?: string; linkClassName?: string }) {
  return (
    <p className={cn('flex flex-wrap gap-x-4 gap-y-1 text-xs', className)}>
      {(['terms', 'privacy'] as const).map((doc) => (
        <Link key={doc} to={LEGAL[doc].path} className={cn('font-semibold hover:underline', linkClassName)}>
          {LEGAL[doc].title}
        </Link>
      ))}
    </p>
  )
}
