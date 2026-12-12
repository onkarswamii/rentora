import type {
  College,
  Location,
  OwnerProfile,
  Property,
  PropertyImage,
  RoommatePreference,
  StudentProfile,
  User,
} from '@prisma/client';

type FullStudent = StudentProfile & { preference: RoommatePreference | null; college: College | null; preferredLocation: Location | null };

const LIFESTYLE_KEYS: (keyof RoommatePreference)[] = [
  'cleanliness',
  'noiseTolerance',
  'sleepSchedule',
  'studyHabit',
  'smoking',
  'food',
  'socialStyle',
  'pets',
  'guests',
];

export function profileCompletion(p: FullStudent | null) {
  if (!p) return { percent: 0, missing: [] as string[] };
  const checks: [string, boolean][] = [
    ['Profile photo', Boolean(p.photoUrl)],
    ['College', Boolean(p.collegeId || p.collegeOther)],
    ['Course', Boolean(p.course)],
    ['Year of study', Boolean(p.yearOfStudy)],
    ['Short introduction', Boolean(p.bio && p.bio.length >= 20)],
    ['Current location', Boolean(p.currentLocation)],
    ['Preferred area', Boolean(p.preferredLocationId)],
    ['Budget range', p.budgetMax != null],
    ['Move-in date', Boolean(p.moveInDate)],
    ['Accommodation type', Boolean(p.accommodationType)],
    ['Room sharing preference', Boolean(p.roomSharing)],
    ['Lifestyle preferences (at least 5)', LIFESTYLE_KEYS.filter((k) => p.preference && p.preference[k] != null).length >= 5],
  ];
  const done = checks.filter(([, ok]) => ok).length;
  return { percent: Math.round((done / checks.length) * 100), missing: checks.filter(([, ok]) => !ok).map(([n]) => n) };
}

export function serializeMe(
  u: User & { studentProfile: FullStudent | null; ownerProfile: OwnerProfile | null },
) {
  return {
    id: u.id,
    email: u.email,
    role: u.role,
    fullName: u.fullName,
    phone: u.phone,
    status: u.status,
    emailVerified: Boolean(u.emailVerifiedAt),
    createdAt: u.createdAt,
    student: u.studentProfile
      ? {
          ...u.studentProfile,
          photoKey: undefined,
          completion: profileCompletion(u.studentProfile),
        }
      : null,
    owner: u.ownerProfile ? { ...u.ownerProfile, photoKey: undefined } : null,
  };
}

/** What other students may see. Never includes email, phone, full name, gender (unless opted in) or documents. */
export function publicStudent(p: FullStudent) {
  return {
    userId: p.userId,
    displayName: p.displayName,
    photoUrl: p.photoUrl,
    college: p.college ? { id: p.college.id, name: p.college.name, shortName: p.college.shortName } : p.collegeOther ? { id: null, name: p.collegeOther, shortName: null } : null,
    course: p.course,
    yearOfStudy: p.yearOfStudy,
    gender: p.showGender ? p.gender : null,
    bio: p.bio,
    preferredLocation: p.preferredLocation ? { id: p.preferredLocation.id, name: p.preferredLocation.name, city: p.preferredLocation.city } : null,
    budgetMin: p.budgetMin,
    budgetMax: p.budgetMax,
    moveInDate: p.moveInDate,
    accommodationType: p.accommodationType,
    roomSharing: p.roomSharing,
    lookingForRoommate: p.lookingForRoommate,
    verified: p.verificationStatus === 'VERIFIED',
    preference: p.preference
      ? {
          cleanliness: p.preference.cleanliness,
          noiseTolerance: p.preference.noiseTolerance,
          sleepSchedule: p.preference.sleepSchedule,
          studyHabit: p.preference.studyHabit,
          smoking: p.preference.smoking,
          food: p.preference.food,
          socialStyle: p.preference.socialStyle,
          pets: p.preference.pets,
          guests: p.preference.guests,
          otherNotes: p.preference.otherNotes,
        }
      : null,
    joinedAt: p.createdAt,
  };
}

type FullProperty = Property & {
  images: PropertyImage[];
  location: Location;
  nearbyCollege: College | null;
  owner?: (User & { ownerProfile: OwnerProfile | null }) | null;
  _count?: { enquiries?: number; savedBy?: number };
};

/**
 * Public view of a listing. The exact address is shown only if the owner opted in.
 * Owner contact details (email/phone) are never included — students use Contact/Enquiry.
 */
export function publicProperty(p: FullProperty, opts: { isOwner?: boolean; isAdmin?: boolean } = {}) {
  const privileged = opts.isOwner || opts.isAdmin;
  return {
    id: p.id,
    title: p.title,
    description: p.description,
    address: p.showExactAddress || privileged ? p.addressLine : null,
    showExactAddress: p.showExactAddress,
    location: { id: p.location.id, name: p.location.name, city: p.location.city },
    nearbyCollege: p.nearbyCollege ? { id: p.nearbyCollege.id, name: p.nearbyCollege.name, shortName: p.nearbyCollege.shortName } : null,
    landmark: p.landmark,
    rent: p.rent,
    deposit: p.deposit,
    maintenance: p.maintenance,
    propertyType: p.propertyType,
    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    availableRooms: p.availableRooms,
    furnishing: p.furnishing,
    sharedAccommodation: p.sharedAccommodation,
    amenities: p.amenities,
    rules: p.rules,
    availableFrom: p.availableFrom,
    status: p.status,
    availability: p.availability,
    moderationNote: privileged ? p.moderationNote : null,
    isFeatured: p.isFeatured && (!p.featuredUntil || p.featuredUntil > new Date()),
    viewCount: privileged ? p.viewCount : undefined,
    enquiryCount: privileged ? p._count?.enquiries : undefined,
    saveCount: privileged ? p._count?.savedBy : undefined,
    images: p.images.sort((a, b) => a.sortOrder - b.sortOrder).map((i) => ({ id: i.id, url: i.url, altText: i.altText })),
    owner: p.owner
      ? {
          id: p.owner.id,
          displayName: p.owner.ownerProfile?.displayName ?? p.owner.fullName.split(' ')[0],
          ownerType: p.owner.ownerProfile?.ownerType ?? null,
          photoUrl: p.owner.ownerProfile?.photoUrl ?? null,
          verified: p.owner.ownerProfile?.verificationStatus === 'VERIFIED',
          memberSince: p.owner.createdAt,
        }
      : null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export const propertyInclude = {
  images: true,
  location: true,
  nearbyCollege: true,
  owner: { include: { ownerProfile: true } },
} as const;

export const studentInclude = { preference: true, college: true, preferredLocation: true } as const;
