/** DEMO DATA for local preview only. Remove with: npx tsx prisma/seed-demo.ts --remove */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const prisma = new PrismaClient();
const DOMAIN = '@demo.rentora.local';
const pick = <T,>(a: T[], i: number) => a[i % a.length];

async function remove() {
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  console.log('Demo data removed');
}

async function main() {
  if (process.argv.includes('--remove')) return remove();
  await remove();
  const hash = await bcrypt.hash('Demo@1234', 10);
  const locs = await prisma.location.findMany();
  const cols = await prisma.college.findMany();
  const adypu = cols.find((c) => c.shortName === 'ADYPU')!;
  const ownerNames = ['Ramesh Patil', 'Sunita Joshi', 'Vikram Shinde', 'Anita Deshmukh', 'Kiran Pawar', 'Meera Kulkarni'];
  const owners = [];
  for (const [i, n] of ownerNames.entries())
    owners.push(await prisma.user.create({ data: { email: `owner${i}${DOMAIN}`, passwordHash: hash, role: 'OWNER', fullName: n, phone: '9000000000', termsAcceptedAt: new Date(), emailVerifiedAt: new Date(),
      ownerProfile: { create: { displayName: n, ownerType: pick(['INDIVIDUAL', 'BROKER', 'PG_OPERATOR'], i) as any, verificationStatus: i % 2 ? 'NOT_SUBMITTED' : 'VERIFIED' } } } }));

  const types = ['APARTMENT', 'PG', 'HOSTEL', 'SHARED_ROOM', 'STUDIO', 'INDEPENDENT_HOUSE'] as const;
  const furn = ['FURNISHED', 'SEMI_FURNISHED', 'UNFURNISHED'] as const;
  const amen = ['Wi-Fi', 'Power backup', 'Water purifier', 'Washing machine', 'Geyser', 'Housekeeping', 'Meals included', 'Parking', 'Security / CCTV', 'Study table', 'Wardrobe'];
  const label: Record<string, string> = { APARTMENT: '2BHK flat', PG: 'PG for students', HOSTEL: 'Student hostel', SHARED_ROOM: 'Shared room', STUDIO: 'Studio room', INDEPENDENT_HOUSE: 'Independent house' };
  let n = 0;
  for (const loc of locs) {
    const count = loc.name === 'Lohegaon' ? 12 : 4;
    for (let k = 0; k < count; k++, n++) {
      const t = pick([...types], n);
      const rent = [4500, 6000, 7500, 9000, 11000, 14000, 18000, 22000][n % 8];
      const beds = t === 'APARTMENT' ? 2 + (n % 2) : t === 'INDEPENDENT_HOUSE' ? 3 : 1;
      await prisma.property.create({ data: {
        ownerId: pick(owners, n).id, title: `${label[t]} in ${loc.name}${k ? ` #${k + 1}` : ''}`,
        description: `Well-maintained ${label[t].toLowerCase()} in ${loc.name}, Pune. Good ventilation, reliable water supply, close to shops, food and public transport. Suitable for college students.`,
        addressLine: `Demo address, ${loc.name}, Pune`, locationId: loc.id,
        nearbyCollegeId: ['Lohegaon', 'Charholi Budruk', 'Dhanori', 'Wagholi', 'Viman Nagar', 'Vishrantwadi'].includes(loc.name) ? adypu.id : pick(cols, n).id,
        landmark: 'Near main road', rent, deposit: rent * 2, maintenance: n % 3 ? 500 : null, propertyType: t, bedrooms: beds, bathrooms: Math.max(1, beds - 1),
        availableRooms: Math.max(1, beds - (n % 2)), furnishing: pick([...furn], n), sharedAccommodation: ['PG', 'HOSTEL', 'SHARED_ROOM'].includes(t) || n % 3 === 0,
        amenities: amen.filter((_, j) => (j + n) % 3 !== 0), rules: 'No smoking indoors. Visitors allowed until 9 pm.',
        availableFrom: new Date(Date.now() + ((n % 6) - 1) * 20 * 86400000), status: 'APPROVED', isFeatured: n % 9 === 0, viewCount: (n * 7) % 60,
        images: { create: [0, 1, 2].map((j) => ({ url: `https://picsum.photos/seed/rentora-${n}-${j}/1200/900`, storageKey: 'demo', sortOrder: j, altText: `${label[t]} photo ${j + 1}` })) },
      } });
    }
  }

  const first = ['Aarav', 'Priya', 'Rohan', 'Sneha', 'Aditya', 'Isha', 'Kunal', 'Neha', 'Siddharth', 'Pooja', 'Yash', 'Ananya', 'Omkar', 'Riya', 'Harsh', 'Tanvi', 'Varun', 'Shruti', 'Nikhil', 'Kavya', 'Pranav', 'Sakshi', 'Tejas', 'Mansi'];
  const courses = ['B.Tech CSE', 'BBA', 'B.Des', 'MBA', 'B.Tech Mechanical', 'BCA', 'B.Com', 'MCA'];
  const near = locs.filter((l) => ['Lohegaon', 'Dhanori', 'Viman Nagar', 'Wagholi', 'Charholi Budruk', 'Vishrantwadi', 'Kharadi'].includes(l.name));
  for (const [i, f] of first.entries()) {
    const max = [7000, 9000, 10000, 12000, 15000, 8000][i % 6];
    await prisma.user.create({ data: { email: `student${i}${DOMAIN}`, passwordHash: hash, role: 'STUDENT', fullName: `${f} Demo`, phone: '9000000000', termsAcceptedAt: new Date(), emailVerifiedAt: new Date(),
      studentProfile: { create: {
        displayName: f, collegeId: i % 4 === 3 ? pick(cols, i).id : adypu.id, course: pick(courses, i), yearOfStudy: (i % 4) + 1, currentLocation: pick(['Nashik', 'Nagpur', 'Mumbai', 'Aurangabad', 'Kolhapur', 'Indore'], i),
        preferredLocationId: pick(near, i).id, bio: `${pick(courses, i)} student looking for a friendly, tidy roommate near campus. I like a calm routine during exams.`,
        budgetMin: max - 3000, budgetMax: max, moveInDate: new Date(Date.now() + (i % 5) * 15 * 86400000), accommodationType: pick(['FLAT', 'PG', 'HOSTEL', 'ANY'], i) as any, roomSharing: pick(['SHARED_ROOM', 'PRIVATE_ROOM', 'ANY'], i) as any,
        visibility: 'PUBLIC', showOnHomePage: i < 8, verificationStatus: i % 3 === 0 ? 'VERIFIED' : 'NOT_SUBMITTED',
        preference: { create: { cleanliness: (i % 5) + 1, noiseTolerance: ((i + 2) % 5) + 1, sleepSchedule: pick(['EARLY_BIRD', 'NIGHT_OWL', 'FLEXIBLE'], i) as any, studyHabit: pick(['QUIET_AT_HOME', 'GROUP_STUDY', 'FLEXIBLE'], i) as any,
          smoking: i % 7 === 0 ? 'OCCASIONAL' : 'NON_SMOKER', okWithSmoker: i % 2 === 0, food: pick(['VEGETARIAN', 'NON_VEGETARIAN', 'EGGETARIAN', 'JAIN'], i) as any, okWithNonVeg: i % 3 !== 0,
          socialStyle: pick(['INTROVERT', 'AMBIVERT', 'EXTROVERT'], i) as any, pets: pick(['NO_PETS', 'OK_WITH_PETS'], i) as any, guests: pick(['RARELY', 'SOMETIMES', 'OFTEN'], i) as any } },
      } } } });
  }
  await import('./demo-photos');
  console.log(`Demo data: ${owners.length} owners, ${n} listings, ${first.length} students. Password for all: Demo@1234`);
}
main().finally(() => prisma.$disconnect());
