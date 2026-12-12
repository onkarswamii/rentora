import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const U = (id: string) => `https://images.unsplash.com/photo-${id}?w=1200&h=900&fit=crop&q=75&auto=format`;
const ext = ['1567496898669-ee935f5f647a','1574362848149-11496d93a7c7','1460317442991-0ec209397118','1545324418-cc1a3fa10c00','1600585154340-be6161a56a0c','1568605114967-8130f3a36994','1512917774080-9991f1c4c750','1580587771525-78b9dba3b914','1600596542815-ffad4c1539a9','1600607687939-ce8a6c25118c','1600566753190-17f0baa2a6c3'];
const bed = ['1505691938895-1758d7feb511','1540518614846-7eded433c457','1616594039964-ae9021a400a0','1617806118233-18e1de247200','1631049307264-da0ec9d70304','1595526114035-0d45ed16cfbf','1598928506311-c55ded91a20c','1513694203232-719a280e022f'];
const living = ['1522708323590-d24dbb6b0267','1502672260266-1c1ef2d93688','1560448204-e02f11c3d0e2','1493809842364-78817add7ffb','1560185007-cde436f6a4d0','1560184897-ae75f418493e','1556020685-ae41abfc9365','1586023492125-27b2c045efd7','1554995207-c18c203602cb','1618221195710-dd6b41faaea6','1615874959474-d609969a20ed','1582268611958-ebfd161ef9cf','1536376072261-38c75010e6c9','1600210492486-724fe5c67fb0','1502005229762-cf1b2da7c5d6','1484154218962-a197022b5858'];
const hostel = '1555854877-bab0e564b8d5';
export default (async () => {
  const props = await prisma.property.findMany({ where: { owner: { email: { endsWith: '@demo.rentora.local' } } }, orderBy: { createdAt: 'asc' } });
  for (const [n, p] of props.entries()) {
    const shared = ['HOSTEL', 'PG', 'SHARED_ROOM'].includes(p.propertyType);
    const urls = [shared && n % 2 === 0 ? hostel : ext[n % ext.length], bed[n % bed.length], living[n % living.length], living[(n + 7) % living.length]];
    await prisma.propertyImage.deleteMany({ where: { propertyId: p.id } });
    await prisma.propertyImage.createMany({ data: urls.map((u, j) => ({ propertyId: p.id, url: U(u), storageKey: 'demo', sortOrder: j, altText: `${p.title}, photo ${j + 1}` })) });
  }
  console.log(`Updated photos on ${props.length} listings`);
  await prisma.$disconnect();
})();
