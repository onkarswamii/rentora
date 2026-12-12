/**
 * Seeds reference data only: Pune areas, colleges and (inactive) monetisation plans.
 * It does NOT create fake students, owners, listings, reviews or testimonials.
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

const PUNE_AREAS = [
  'Lohegaon', 'Charholi Budruk', 'Dhanori', 'Wagholi', 'Viman Nagar', 'Vishrantwadi', 'Tingre Nagar', 'Kharadi',
  'Yerawada', 'Kalyani Nagar', 'Vadgaon Sheri', 'Chandan Nagar', 'Koregaon Park', 'Hadapsar', 'Magarpatta',
  'Shivajinagar', 'Deccan Gymkhana', 'Kothrud', 'Karve Nagar', 'Aundh', 'Baner', 'Balewadi', 'Wakad',
  'Hinjewadi', 'Pimple Saudagar', 'Pimpri', 'Chinchwad', 'Akurdi', 'Nigdi', 'Bhosari', 'Katraj', 'Kondhwa',
];

// Colleges: Ajeenkya DY Patil University is the launch institution (Lohegaon). Others are major Pune
// institutions so students from nearby colleges can register; their areas are not asserted here.
const COLLEGES: { name: string; shortName: string; area?: string }[] = [
  { name: 'Ajeenkya DY Patil University', shortName: 'ADYPU', area: 'Lohegaon' },
  { name: 'Savitribai Phule Pune University', shortName: 'SPPU' },
  { name: 'COEP Technological University', shortName: 'COEP' },
  { name: 'Symbiosis International University', shortName: 'SIU' },
  { name: 'MIT World Peace University', shortName: 'MIT-WPU' },
  { name: 'Vishwakarma Institute of Technology', shortName: 'VIT Pune' },
  { name: 'Fergusson College', shortName: 'Fergusson' },
  { name: 'Pune Institute of Computer Technology', shortName: 'PICT' },
];

const PLANS = [
  { code: 'student_free', name: 'Student', audience: 'STUDENT', pricePaise: 0, interval: 'month', features: ['Roommate discovery', 'Property search', 'Messaging', 'Saved items'], isActive: true },
  { code: 'student_plus', name: 'Student Plus (planned)', audience: 'STUDENT', pricePaise: 9900, interval: 'month', features: ['Advanced discovery filters', 'Priority profile placement'], isActive: false },
  { code: 'owner_basic', name: 'Owner Basic', audience: 'OWNER', pricePaise: 0, interval: 'month', features: ['Up to 3 active listings', 'Enquiry inbox'], isActive: true },
  { code: 'owner_pro', name: 'Owner Pro (planned)', audience: 'OWNER', pricePaise: 49900, interval: 'month', features: ['Unlimited listings', 'Listing performance insights'], isActive: false },
  { code: 'featured_listing', name: 'Featured listing (planned)', audience: 'OWNER', pricePaise: 29900, interval: 'one_time', features: ['Highlighted placement for 14 days'], isActive: false },
] as const;

async function main() {
  for (const name of PUNE_AREAS) {
    await prisma.location.upsert({
      where: { slug: slug(`${name}-pune`) },
      create: { name, slug: slug(`${name}-pune`), city: 'Pune', state: 'Maharashtra' },
      update: {},
    });
  }
  for (const c of COLLEGES) {
    const loc = c.area ? await prisma.location.findUnique({ where: { slug: slug(`${c.area}-pune`) } }) : null;
    await prisma.college.upsert({
      where: { slug: slug(c.name) },
      create: { name: c.name, shortName: c.shortName, slug: slug(c.name), city: 'Pune', locationId: loc?.id },
      update: { shortName: c.shortName, locationId: loc?.id },
    });
  }
  for (const p of PLANS) {
    await prisma.subscriptionPlan.upsert({ where: { code: p.code }, create: { ...p, features: [...p.features] }, update: {} });
  }
  console.log(`Seeded ${PUNE_AREAS.length} areas, ${COLLEGES.length} colleges, ${PLANS.length} plans.`);
}

main().finally(() => prisma.$disconnect());
