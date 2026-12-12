import { Link } from 'react-router-dom'
import { Logo } from './Logo'

const cols = [
  {
    title: 'Students',
    links: [
      ['/roommates', 'Find roommates'],
      ['/properties', 'Find properties'],
      ['/how-it-works', 'How it works'],
      ['/register', 'Create an account'],
    ],
  },
  {
    title: 'Property owners',
    links: [
      ['/register?role=owner', 'List a property'],
      ['/how-it-works#owners', 'How listing works'],
      ['/pricing', 'Plans'],
    ],
  },
  {
    title: 'Rentora',
    links: [
      ['/about', 'About us'],
      ['/faq', 'FAQ'],
      ['/contact', 'Contact and support'],
    ],
  },
  {
    title: 'Policies',
    links: [
      ['/privacy', 'Privacy policy'],
      ['/terms', 'Terms and conditions'],
      ['/community-guidelines', 'Community guidelines'],
      ['/safety', 'Safety guidelines'],
    ],
  },
]

export function Footer() {
  return (
    <footer className="mt-auto bg-navy text-white/80">
      <div className="container-page grid gap-10 py-14 md:grid-cols-[1.3fr_repeat(4,1fr)]">
        <div className="max-w-xs">
          <Logo onDark />
          <p className="mt-4 text-sm leading-relaxed">Find Your People. Find Your Place. Roommate matching and student accommodation, starting in Lohegaon, Pune.</p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <p className="text-sm font-bold text-white">{c.title}</p>
            <ul className="mt-3 space-y-2 text-sm">
              {c.links.map(([to, l]) => (
                <li key={to}>
                  <Link to={to} className="hover:text-white hover:underline">
                    {l}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-white/60 sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} Rentora. Built by students in Pune.</p>
          <p>Questions? Use the <Link to="/contact" className="underline hover:text-white">contact form</Link>; we read every message.</p>
        </div>
      </div>
    </footer>
  )
}
