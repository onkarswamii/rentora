export const inr = (n?: number | null) => (n == null ? '—' : `₹${n.toLocaleString('en-IN')}`)

export const budgetRange = (min?: number | null, max?: number | null) =>
  max == null ? 'Budget not set' : min ? `${inr(min)} – ${inr(max)}` : `Up to ${inr(max)}`

export const date = (d?: string | Date | null, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  d ? new Date(d).toLocaleDateString('en-IN', opts) : '—'

export const monthYear = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : 'Flexible')

export function timeAgo(d: string | Date) {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`
  return date(d, { day: 'numeric', month: 'short' })
}

export const clockTime = (d: string) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })

export const toInputDate = (d?: string | null) => (d ? new Date(d).toISOString().slice(0, 10) : '')

export const LABELS: Record<string, Record<string, string>> = {
  accommodationType: { FLAT: 'Shared flat', PG: 'PG', HOSTEL: 'Hostel', ANY: 'Open to any' },
  roomSharing: { PRIVATE_ROOM: 'Private room', SHARED_ROOM: 'Shared room', ANY: 'Either' },
  propertyType: { APARTMENT: 'Apartment', INDEPENDENT_HOUSE: 'Independent house', PG: 'PG', HOSTEL: 'Hostel', SHARED_ROOM: 'Shared room', STUDIO: 'Studio' },
  furnishing: { FURNISHED: 'Furnished', SEMI_FURNISHED: 'Semi-furnished', UNFURNISHED: 'Unfurnished' },
  sleepSchedule: { EARLY_BIRD: 'Early riser', NIGHT_OWL: 'Night owl', FLEXIBLE: 'Flexible' },
  studyHabit: { QUIET_AT_HOME: 'Studies quietly at home', GROUP_STUDY: 'Likes group study', STUDY_OUTSIDE: 'Studies outside (library/café)', FLEXIBLE: 'Flexible' },
  smoking: { NON_SMOKER: 'Non-smoker', OCCASIONAL: 'Smokes occasionally', SMOKER: 'Smoker' },
  food: { VEGETARIAN: 'Vegetarian', EGGETARIAN: 'Eggetarian', NON_VEGETARIAN: 'Non-vegetarian', VEGAN: 'Vegan', JAIN: 'Jain' },
  socialStyle: { INTROVERT: 'Introvert', AMBIVERT: 'Ambivert', EXTROVERT: 'Extrovert' },
  pets: { NO_PETS: 'Prefers no pets', OK_WITH_PETS: 'Fine with pets', HAVE_PETS: 'Has a pet' },
  guests: { RARELY: 'Guests rarely', SOMETIMES: 'Guests sometimes', OFTEN: 'Guests often' },
  gender: { FEMALE: 'Female', MALE: 'Male', NON_BINARY: 'Non-binary', PREFER_NOT_TO_SAY: 'Prefer not to say' },
  visibility: { PUBLIC: 'Public', STUDENTS_ONLY: 'Signed-in students only', HIDDEN: 'Hidden' },
  ownerType: { INDIVIDUAL: 'Individual owner', BROKER: 'Broker', PG_OPERATOR: 'PG / hostel operator' },
  listingStatus: { PENDING: 'In review', APPROVED: 'Live', REJECTED: 'Needs changes', REMOVED: 'Removed' },
  availability: { AVAILABLE: 'Available', UNAVAILABLE: 'Paused', RENTED: 'Rented' },
  reason: {
    SPAM: 'Spam',
    SCAM_OR_FRAUD: 'Scam or fraud',
    FAKE_PROFILE: 'Fake profile',
    FAKE_LISTING: 'Fake listing',
    HARASSMENT: 'Harassment',
    INAPPROPRIATE_CONTENT: 'Inappropriate content',
    MISLEADING_INFORMATION: 'Misleading information',
    OTHER: 'Something else',
  },
}

export const label = (group: string, v?: string | null) => (v ? (LABELS[group]?.[v] ?? v) : '—')

export const options = (group: string) => Object.entries(LABELS[group]).map(([value, l]) => ({ value, label: l }))

export const yearLabel = (y?: number | null) => (y ? `${y}${['th', 'st', 'nd', 'rd'][y] ?? 'th'} year` : '')
