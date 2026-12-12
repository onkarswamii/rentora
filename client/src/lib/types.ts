export type Role = 'STUDENT' | 'OWNER' | 'ADMIN'

export interface Ref {
  id: string
  name: string
  shortName?: string | null
  city?: string
}

export interface Preference {
  cleanliness?: number | null
  noiseTolerance?: number | null
  sleepSchedule?: string | null
  studyHabit?: string | null
  smoking?: string | null
  okWithSmoker?: boolean | null
  food?: string | null
  okWithNonVeg?: boolean | null
  socialStyle?: string | null
  pets?: string | null
  guests?: string | null
  drinkingOk?: boolean | null
  otherNotes?: string | null
}

export interface StudentSelf {
  id: string
  userId: string
  displayName: string
  photoUrl: string | null
  collegeId: string | null
  college: Ref | null
  collegeOther: string | null
  course: string | null
  yearOfStudy: number | null
  gender: string | null
  showGender: boolean
  currentLocation: string | null
  preferredLocationId: string | null
  preferredLocation: Ref | null
  bio: string | null
  budgetMin: number | null
  budgetMax: number | null
  moveInDate: string | null
  accommodationType: string | null
  roomSharing: string | null
  lookingForRoommate: boolean
  visibility: 'PUBLIC' | 'STUDENTS_ONLY' | 'HIDDEN'
  showOnHomePage: boolean
  verificationStatus: 'NOT_SUBMITTED' | 'PENDING' | 'VERIFIED' | 'REJECTED'
  preference: Preference | null
  completion: { percent: number; missing: string[] }
}

export interface Me {
  id: string
  email: string
  role: Role
  fullName: string
  phone: string | null
  status: string
  emailVerified: boolean
  createdAt: string
  student: StudentSelf | null
  owner: { displayName: string; ownerType: string; bio: string | null; photoUrl: string | null; verificationStatus: string } | null
}

export interface StudentCardData {
  userId: string
  displayName: string
  photoUrl: string | null
  college: { id: string | null; name: string; shortName: string | null } | null
  course: string | null
  yearOfStudy: number | null
  bio: string | null
  preferredLocation: Ref | null
  budgetMin: number | null
  budgetMax: number | null
  moveInDate: string | null
  accommodationType: string | null
  roomSharing: string | null
  verified: boolean
  compatibility?: { score: number; highlights: string[]; completeness: number } | null
  saved?: boolean
  connection?: { id: string; status: string; direction: 'incoming' | 'outgoing' } | null
  preference?: Preference | null
  gender?: string | null
}

export interface PropertyData {
  id: string
  title: string
  description?: string
  address: string | null
  showExactAddress: boolean
  location: Ref
  nearbyCollege: Ref | null
  landmark: string | null
  rent: number
  deposit: number
  maintenance: number | null
  propertyType: string
  bedrooms: number
  bathrooms: number
  availableRooms: number
  furnishing: string
  sharedAccommodation: boolean
  amenities: string[]
  rules: string | null
  availableFrom: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REMOVED'
  availability: 'AVAILABLE' | 'UNAVAILABLE' | 'RENTED'
  moderationNote: string | null
  isFeatured: boolean
  viewCount?: number
  enquiryCount?: number
  saveCount?: number
  images: { id: string; url: string; altText: string | null }[]
  owner: { id: string; displayName: string; ownerType: string | null; photoUrl: string | null; verified: boolean; memberSince: string } | null
  createdAt: string
  saved?: boolean
}

export interface Paged<T> {
  items: T[]
  total: number
  page: number
  totalPages: number
}

export interface MatchFactor {
  factor: string
  label: string
  value: number
  weight: number
  known: boolean
  note: string
}
