import { Link } from 'react-router'
import AccountMenu from '@/components/AccountMenu'
import Logo from '@/components/Logo'
import { useCurrentShop } from '@/lib/current-shop'

// Top bar of the plan, payment, privacy, terms and contact pages: logo (home page) and my account.
export default function PlanHeader() {
  const { shop } = useCurrentShop()

  return (
    <header className="brand-bar">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4 md:px-8">
        <Link to="/" className="shrink-0">
          <Logo light />
        </Link>
        <AccountMenu shop={shop} />
      </div>
    </header>
  )
}
