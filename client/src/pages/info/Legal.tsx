import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useSeo } from '../../lib/hooks'
import { Notice } from '../../components/ui'

function Legal({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  useSeo(title)
  return (
    <div className="container-page max-w-3xl py-14">
      <h1 className="text-4xl font-extrabold">{title}</h1>
      <p className="mt-2 text-sm text-slate-soft">Last updated {updated}</p>
      <Notice tone="warn" className="mt-6">
        Draft for legal review. This document has not yet been reviewed by a lawyer and does not claim compliance with any certification. It describes how Rentora currently works.
      </Notice>
      <div className="prose-legal mt-8">{children}</div>
    </div>
  )
}

export function Privacy() {
  return (
    <Legal title="Privacy policy" updated="12 December 2026">
      <h2>What we collect</h2>
      <ul>
        <li>Account details: full name, email address, mobile number and a hashed password (we never store your password itself).</li>
        <li>Student profile: college, course, year, current and preferred location, budget, move-in date, accommodation preferences, lifestyle preferences, short introduction, photo and, if you choose to give it, gender.</li>
        <li>Owner profile and listings: display name, owner type, photo, property details, address and photos.</li>
        <li>Verification requests: the college email address or student ID document you submit.</li>
        <li>Activity: saved items, connection requests, messages, enquiries, reports, notifications and contact form messages.</li>
        <li>Technical data: a session cookie that keeps you logged in, and basic server logs for security. We don’t use advertising trackers.</li>
      </ul>
      <h2>How we use it</h2>
      <ul>
        <li>To run your account and show your profile or listings to other users as described below.</li>
        <li>To calculate roommate compatibility estimates from the preferences you share. Gender and other sensitive details are not used.</li>
        <li>To deliver messages and notifications.</li>
        <li>To review listings and verification requests, investigate reports and keep the platform safe.</li>
      </ul>
      <h2>Who can see your information</h2>
      <ul>
        <li>Signed-in students can see student profiles that are not hidden: display name, photo, college, course, year, preferred area, budget, move-in date, preferences and introduction. Gender is shown only if you switch it on.</li>
        <li>If your profile is public and you opt in, your first name, photo and college may appear under “Recently joined” on the home page.</li>
        <li>Anyone can see approved listings. The exact address is shown only if the owner chooses; otherwise only the area and landmark are shown.</li>
        <li>Your email address, mobile number and full name are never shown to other users.</li>
        <li>Messages are visible only to the people in the conversation, and to administrators when investigating a report.</li>
        <li>Rentora administrators can see account details to operate and moderate the platform.</li>
      </ul>
      <h2>Verification documents</h2>
      <p>Student ID documents are stored in private storage that is not publicly accessible. Only administrators can open them, each access is recorded, and they are deleted when you delete your account.</p>
      <h2>Account deletion</h2>
      <p>You can delete your account from Account settings. We erase your profile, photos, saved items and verification documents, remove your listings and anonymise your account. Messages you already sent remain visible to the other person, labelled “Deleted user”, and moderation records are kept for safety.</p>
      <h2>Service providers</h2>
      <p>We use hosting, database and image storage providers to run Rentora. They process data only to provide those services.</p>
      <h2>Contact</h2>
      <p>Questions about privacy? Use the <Link to="/contact">contact form</Link>.</p>
    </Legal>
  )
}

export function Terms() {
  return (
    <Legal title="Terms and conditions" updated="12 December 2026">
      <h2>About Rentora</h2>
      <p>Rentora helps students discover potential roommates and accommodation, and helps owners reach students. Rentora is not a party to any rental agreement, does not collect rent or deposits, and does not inspect every property.</p>
      <h2>Your account</h2>
      <ul>
        <li>Give accurate information and keep your password secure.</li>
        <li>Student accounts are for people currently studying or about to start a course.</li>
        <li>You are responsible for activity on your account.</li>
      </ul>
      <h2>Listings</h2>
      <ul>
        <li>Owners must have the right to rent the property and must describe it honestly, including rent, deposit and rules.</li>
        <li>Listings are reviewed before publication and may be rejected or removed if they appear misleading, fraudulent or inappropriate.</li>
        <li>Owners must keep availability up to date.</li>
      </ul>
      <h2>Compatibility scores</h2>
      <p>Match scores are estimates based on the information users provide. They are not a guarantee of compatibility, safety or suitability.</p>
      <h2>Conduct</h2>
      <p>Follow the <Link to="/community-guidelines">community guidelines</Link>. We may suspend or deactivate accounts that break these terms.</p>
      <h2>Payments</h2>
      <p>Rentora does not currently charge users or process any payments.</p>
      <h2>Liability</h2>
      <p>Rentora is provided as is. Users are responsible for their own decisions, visits, agreements and payments with other users. Always follow the <Link to="/safety">safety guidelines</Link>.</p>
      <h2>Changes</h2>
      <p>We may update these terms and will note the date at the top of this page.</p>
    </Legal>
  )
}

export function Community() {
  return (
    <Legal title="Community guidelines" updated="12 December 2026">
      <p>Rentora works when people are honest and respectful. These rules apply to profiles, listings and messages.</p>
      <h2>Do</h2>
      <ul>
        <li>Be truthful about who you are, your budget and your property.</li>
        <li>Respect people’s decisions. If someone declines a request, move on.</li>
        <li>Keep conversations about finding a roommate or accommodation.</li>
      </ul>
      <h2>Don’t</h2>
      <ul>
        <li>Harass, threaten, insult or discriminate against anyone.</li>
        <li>Post fake profiles, fake listings or misleading photos.</li>
        <li>Ask for money, deposits or personal documents through messages before a visit.</li>
        <li>Spam, advertise unrelated services or share other people’s personal information.</li>
      </ul>
      <h2>Messaging conduct</h2>
      <p>Only message people who have accepted your connection or whose listing you enquired about. Use Report in the conversation menu if a message breaks these rules, and Block to stop contact.</p>
      <h2>Reporting and moderation</h2>
      <p>Reports are confidential. Administrators review them and may remove content, reject listings, or suspend accounts. Decisions are recorded.</p>
    </Legal>
  )
}

export function Safety() {
  return (
    <Legal title="Safety guidelines" updated="12 December 2026">
      <h2>Before you pay anything</h2>
      <ul>
        <li>Visit the property in person, ideally with a friend or your future roommate.</li>
        <li>Never pay a deposit or “token amount” to hold a room you haven’t seen.</li>
        <li>Ask for a written rental agreement that states rent, deposit, notice period and what’s included.</li>
        <li>Keep receipts for every payment.</li>
      </ul>
      <h2>Meeting a potential roommate</h2>
      <ul>
        <li>Meet first in a public place on or near campus.</li>
        <li>Tell a friend where you’re going.</li>
        <li>Keep chatting on Rentora until you’re comfortable sharing your number.</li>
        <li>A verified badge means a student’s enrolment was checked. It isn’t a background check.</li>
      </ul>
      <h2>Warning signs</h2>
      <ul>
        <li>Pressure to decide or pay immediately.</li>
        <li>An owner who can’t show the property, or rent far below similar listings.</li>
        <li>Requests for OTPs, passwords, bank details or ID documents in chat.</li>
      </ul>
      <h2>If something goes wrong</h2>
      <p>Report the user or listing on Rentora. If you are in danger, call 112.</p>
    </Legal>
  )
}
