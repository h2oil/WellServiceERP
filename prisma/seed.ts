/**
 * Seed data for H2Oil Well Services ERP.
 * Run with: npm run db:seed
 * Demo login password for all seeded users: h2oil-demo
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();

const YEAR = new Date().getFullYear();
const now = new Date();
const days = (n: number) => new Date(now.getTime() + n * 24 * 60 * 60 * 1000);
const at = (d: Date, h: number, m = 0) => {
  const x = new Date(d);
  x.setHours(h, m, 0, 0);
  return x;
};

async function main() {
  console.log("Seeding database…");

  // Wipe in dependency order so the seed is idempotent.
  await prisma.activityLog.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.invoiceLine.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.wellTestReading.deleteMany();
  await prisma.ticketLine.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.jobEquipment.deleteMany();
  await prisma.jobAssignment.deleteMany();
  await prisma.jobPhase.deleteMany();
  await prisma.job.deleteMany();
  await prisma.availabilityWindow.deleteMany();
  await prisma.quoteLine.deleteMany();
  await prisma.quote.deleteMany();
  await prisma.priceBookItem.deleteMany();
  await prisma.priceBook.deleteMany();
  await prisma.catalogItem.deleteMany();
  await prisma.equipmentService.deleteMany();
  await prisma.equipment.deleteMany();
  await prisma.well.deleteMany();
  await prisma.contact.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.user.deleteMany();

  // --- Users -----------------------------------------------------------
  const password = hashPassword("h2oil-demo");
  const [admin, manager, dispatcher, tech1, tech2, finance] = await Promise.all([
    prisma.user.create({
      data: {
        name: "James Stenhouse",
        email: "admin@h2oil.co.uk",
        role: "ADMIN",
        jobTitle: "Managing Director",
        passwordHash: password,
      },
    }),
    prisma.user.create({
      data: {
        name: "Paul Overton",
        email: "ops@h2oil.co.uk",
        role: "MANAGER",
        jobTitle: "Operations Director",
        passwordHash: password,
      },
    }),
    prisma.user.create({
      data: {
        name: "Elena Pop",
        email: "dispatch@h2oil.co.uk",
        role: "DISPATCHER",
        jobTitle: "Operations Coordinator",
        passwordHash: password,
      },
    }),
    prisma.user.create({
      data: {
        name: "Andrei Munteanu",
        email: "tech1@h2oil.co.uk",
        role: "FIELD_TECH",
        jobTitle: "Senior Well Test Operator",
        passwordHash: password,
      },
    }),
    prisma.user.create({
      data: {
        name: "Callum Reid",
        email: "tech2@h2oil.co.uk",
        role: "FIELD_TECH",
        jobTitle: "Well Test Operator",
        passwordHash: password,
      },
    }),
    prisma.user.create({
      data: {
        name: "Sophie Ward",
        email: "finance@h2oil.co.uk",
        role: "FINANCE",
        jobTitle: "Finance Manager",
        passwordHash: password,
      },
    }),
  ]);

  // --- Customers, contacts, wells --------------------------------------
  const carpathian = await prisma.customer.create({
    data: {
      code: "CARP",
      name: "Carpathian Energy SRL",
      currency: "EUR",
      country: "Romania",
      taxTreatment: "REVERSE_CHARGE",
      taxRatePct: 0,
      paymentTermsDays: 45,
      billingAddress: "Strada Republicii 14, Bucharest, Romania",
      vatNumber: "RO18345672",
      notes: "Onshore gas operator, NE Romania. Long-term well test call-off.",
      contacts: {
        create: [
          {
            name: "Ioana Dragomir",
            jobTitle: "Drilling & Completions Manager",
            email: "i.dragomir@carpathian-energy.example",
            phone: "+40 21 555 0142",
            isPrimary: true,
          },
          {
            name: "Mihai Stancu",
            jobTitle: "Procurement Lead",
            email: "m.stancu@carpathian-energy.example",
          },
        ],
      },
      wells: {
        create: [
          { name: "Bistrita-3", field: "Bistrita", type: "ONSHORE", country: "Romania" },
          { name: "Bistrita-4z", field: "Bistrita", type: "ONSHORE", country: "Romania" },
          { name: "Solca-1", field: "Solca", type: "ONSHORE", country: "Romania" },
        ],
      },
    },
    include: { contacts: true, wells: true },
  });

  const northsea = await prisma.customer.create({
    data: {
      code: "NSP",
      name: "North Sea Petroleum Ltd",
      currency: "GBP",
      country: "United Kingdom",
      taxTreatment: "OUTSIDE_SCOPE",
      taxRatePct: 0,
      paymentTermsDays: 30,
      billingAddress: "1 Queens Terrace, Aberdeen AB10 1XL, United Kingdom",
      vatNumber: "GB554433221",
      notes: "UKCS operator. Work beyond 12nm — outside scope of UK VAT.",
      contacts: {
        create: [
          {
            name: "Fiona MacLeod",
            jobTitle: "Wells Superintendent",
            email: "f.macleod@nsp.example",
            phone: "+44 1224 555 019",
            isPrimary: true,
          },
        ],
      },
      wells: {
        create: [
          { name: "Dunlin Flank DF-02", field: "Dunlin Flank", type: "OFFSHORE", country: "UK" },
          { name: "Kestrel K-11", field: "Kestrel", type: "OFFSHORE", country: "UK" },
        ],
      },
    },
    include: { contacts: true, wells: true },
  });

  const desertstar = await prisma.customer.create({
    data: {
      code: "DSO",
      name: "Desert Star Oil Co",
      currency: "USD",
      country: "Oman",
      taxTreatment: "OUTSIDE_SCOPE",
      taxRatePct: 0,
      paymentTermsDays: 60,
      billingAddress: "PO Box 887, Muscat, Oman",
      notes: "Middle East operator — EPF and flowback campaigns.",
      contacts: {
        create: [
          {
            name: "Khalid Al-Busaidi",
            jobTitle: "Production Operations Manager",
            email: "k.albusaidi@desertstar.example",
            isPrimary: true,
          },
        ],
      },
      wells: {
        create: [
          { name: "Wadi Amal WA-7", field: "Wadi Amal", type: "ONSHORE", country: "Oman" },
          { name: "Wadi Amal WA-9", field: "Wadi Amal", type: "ONSHORE", country: "Oman" },
        ],
      },
    },
    include: { contacts: true, wells: true },
  });

  const prospect = await prisma.customer.create({
    data: {
      code: "AEGIR",
      name: "Aegir Exploration AS",
      status: "PROSPECT",
      currency: "USD",
      country: "Norway",
      taxTreatment: "REVERSE_CHARGE",
      taxRatePct: 0,
      notes: "Prospect — enquiry for 2027 appraisal well test.",
    },
  });

  // --- Catalog ----------------------------------------------------------
  const ci = async (
    code: string,
    name: string,
    category: string,
    unit: string,
    defaultPrice: number,
    description?: string
  ) =>
    prisma.catalogItem.create({
      data: { code, name, category, unit, defaultPrice, description },
    });

  const catSurfacePkg = await ci(
    "SVC-SWT-PKG",
    "Surface Well Test Package (10k)",
    "SERVICE",
    "day",
    8500,
    "Complete 10,000 psi surface well test spread incl. flowhead, choke manifold, separator, surge tank, transfer pump, flare system and ESD."
  );
  const catEpf = await ci(
    "SVC-EPF",
    "Early Production Facility — operating day rate",
    "SERVICE",
    "day",
    6200
  );
  const catFlowback = await ci("SVC-FLB", "Flowback & Clean-up Spread", "SERVICE", "day", 5400);
  const catMob = await ci(
    "SVC-MOB",
    "Mobilization / Demobilization",
    "SERVICE",
    "lot",
    18000,
    "Trucking, lifting and personnel travel to/from wellsite."
  );
  const catDaq = await ci("SVC-DAQ", "Data Acquisition & Reporting", "SERVICE", "day", 950);
  const catN2 = await ci("SVC-N2", "Nitrogen Pumping Unit & Crew", "SERVICE", "day", 4800);
  const catSampling = await ci("SVC-SMP", "PVT / Surface Sampling", "SERVICE", "run", 2400);
  const catStandby = await ci("SVC-STBY", "Operational Standby", "SERVICE", "day", 4250);

  const catSep = await ci("EQP-SEP-1440", "Test Separator 1440 psi", "EQUIPMENT", "day", 1450);
  const catSurge = await ci("EQP-SRG-100", "Vertical Surge Tank 100 bbl", "EQUIPMENT", "day", 620);
  const catHeat = await ci("EQP-STM-EX", "Steam Heat Exchanger", "EQUIPMENT", "day", 740);
  const catChoke = await ci("EQP-CHK-10K", "Choke Manifold 10k", "EQUIPMENT", "day", 380);
  const catFlare = await ci(
    "EQP-FLR-60",
    "Flare Boom 60 ft c/w Burner Heads",
    "EQUIPMENT",
    "day",
    890
  );
  const catEsd = await ci("EQP-ESD", "ESD System c/w SSV", "EQUIPMENT", "day", 410);
  const catSand = await ci("EQP-SND-DP", "Dual Pod Sand Filter", "EQUIPMENT", "day", 520);
  const catGauges = await ci(
    "EQP-MEM-GA",
    "Downhole Memory Gauges (pair)",
    "EQUIPMENT",
    "day",
    310
  );
  const catLab = await ci("EQP-LAB", "Wellsite Laboratory Cabin", "EQUIPMENT", "day", 450);

  const catSup = await ci("PER-WTS", "Well Test Supervisor", "PERSONNEL", "day", 1450);
  const catOp = await ci("PER-WTO", "Well Test Operator", "PERSONNEL", "day", 980);
  const catDataEng = await ci("PER-DE", "Data Engineer", "PERSONNEL", "day", 1050);
  const catNightOp = await ci("PER-NWTO", "Night Well Test Operator", "PERSONNEL", "day", 1080);
  const catWss = await ci("PER-WSS", "Wellsite Supervisor", "PERSONNEL", "day", 1600);

  const catMeoh = await ci("CON-MEOH", "Methanol Injection Fluid", "CONSUMABLE", "each", 18);
  const catDraeger = await ci("CON-DRG", "Draeger Tubes (H2S/CO2)", "CONSUMABLE", "each", 12);
  const catBottles = await ci("CON-SMPB", "Sample Bottles & Cylinders", "CONSUMABLE", "each", 85);

  const catCrane = await ci("DSB-CRANE", "Third-party Crane Hire", "DISBURSEMENT", "lot", 3200);
  const catAccom = await ci("DSB-ACCOM", "Crew Accommodation & Meals", "DISBURSEMENT", "day", 240);

  const allCatalog = [
    catSurfacePkg, catEpf, catFlowback, catMob, catDaq, catN2, catSampling, catStandby,
    catSep, catSurge, catHeat, catChoke, catFlare, catEsd, catSand, catGauges, catLab,
    catSup, catOp, catDataEng, catNightOp, catWss,
    catMeoh, catDraeger, catBottles, catCrane, catAccom,
  ];

  // --- Price books ------------------------------------------------------
  await prisma.priceBook.create({
    data: {
      name: `Standard Rate Book ${YEAR}`,
      isDefault: true,
      currency: "USD",
      effectiveFrom: new Date(`${YEAR}-01-01`),
      notes: "Baseline list rates. Customer agreements override these prices.",
      items: {
        create: allCatalog.map((c) => ({
          catalogItemId: c.id,
          unitPrice: c.defaultPrice,
        })),
      },
    },
  });

  await prisma.priceBook.create({
    data: {
      name: `North Sea Petroleum — Call-off Agreement ${YEAR}`,
      customerId: northsea.id,
      currency: "GBP",
      effectiveFrom: new Date(`${YEAR}-01-01`),
      notes: "Negotiated GBP rates under 3-year call-off. 8–12% below list.",
      items: {
        create: [
          { catalogItemId: catSurfacePkg.id, unitPrice: 6100 },
          { catalogItemId: catMob.id, unitPrice: 13500 },
          { catalogItemId: catDaq.id, unitPrice: 720 },
          { catalogItemId: catSup.id, unitPrice: 1120 },
          { catalogItemId: catOp.id, unitPrice: 760 },
          { catalogItemId: catNightOp.id, unitPrice: 840 },
          { catalogItemId: catDataEng.id, unitPrice: 810 },
          { catalogItemId: catSep.id, unitPrice: 1090 },
          { catalogItemId: catFlare.id, unitPrice: 660 },
          { catalogItemId: catEsd.id, unitPrice: 310 },
          { catalogItemId: catStandby.id, unitPrice: 3200, discountPct: 0 },
        ],
      },
    },
  });

  await prisma.priceBook.create({
    data: {
      name: `Carpathian Energy — Frame Agreement ${YEAR}`,
      customerId: carpathian.id,
      currency: "EUR",
      effectiveFrom: new Date(`${YEAR}-03-01`),
      items: {
        create: [
          { catalogItemId: catSurfacePkg.id, unitPrice: 7300 },
          { catalogItemId: catFlowback.id, unitPrice: 4700 },
          { catalogItemId: catMob.id, unitPrice: 9500 },
          { catalogItemId: catSup.id, unitPrice: 1250 },
          { catalogItemId: catOp.id, unitPrice: 850 },
          { catalogItemId: catSand.id, unitPrice: 440 },
        ],
      },
    },
  });

  // --- Equipment fleet ---------------------------------------------------
  const eq = async (
    assetCode: string,
    name: string,
    category: string,
    extra: Partial<Parameters<typeof prisma.equipment.create>[0]["data"]> = {}
  ) =>
    prisma.equipment.create({
      data: {
        assetCode,
        name,
        category,
        baseLocation: "Baia Mare Yard",
        status: "AVAILABLE",
        ...extra,
      },
    });

  const sep01 = await eq("SEP-1440-01", "Test Separator #1 (1440 psi)", "Test Separator", {
    manufacturer: "GOSCO",
    serialNumber: "TS-2019-0142",
    pressureRating: "1,440 psi",
    dayRate: 1450,
    certificationExpiry: days(210),
    lastInspection: days(-60),
    nextInspectionDue: days(120),
    status: "ON_JOB",
  });
  const sep02 = await eq("SEP-1440-02", "Test Separator #2 (1440 psi)", "Test Separator", {
    pressureRating: "1,440 psi",
    dayRate: 1450,
    certificationExpiry: days(25),
    lastInspection: days(-300),
    nextInspectionDue: days(25),
  });
  const surge01 = await eq("SRG-100-01", "Surge Tank 100 bbl #1", "Surge Tank", {
    dayRate: 620,
    certificationExpiry: days(400),
    nextInspectionDue: days(200),
    status: "ON_JOB",
  });
  const chk01 = await eq("CHK-10K-01", "Choke Manifold 10k #1", "Choke Manifold", {
    pressureRating: "10,000 psi",
    dayRate: 380,
    certificationExpiry: days(90),
    nextInspectionDue: days(90),
    status: "ON_JOB",
  });
  const chk02 = await eq("CHK-10K-02", "Choke Manifold 10k #2", "Choke Manifold", {
    pressureRating: "10,000 psi",
    dayRate: 380,
    certificationExpiry: days(-12),
    nextInspectionDue: days(-12),
    status: "OUT_OF_SERVICE",
    notes: "Recertification overdue — do not dispatch.",
  });
  const flare01 = await eq("FLR-60-01", "Flare Boom 60 ft c/w Burners", "Flare Boom", {
    dayRate: 890,
    certificationExpiry: days(160),
    nextInspectionDue: days(75),
    status: "ON_JOB",
  });
  const esd01 = await eq("ESD-01", "ESD System #1", "ESD System", {
    dayRate: 410,
    certificationExpiry: days(310),
    nextInspectionDue: days(140),
    status: "ON_JOB",
  });
  const heat01 = await eq("STM-EX-01", "Steam Heat Exchanger #1", "Steam Exchanger", {
    dayRate: 740,
    certificationExpiry: days(120),
    nextInspectionDue: days(45),
    status: "MAINTENANCE",
    notes: "Coil replacement in progress.",
  });
  const sand01 = await eq("SND-DP-01", "Dual Pod Sand Filter #1", "Sand Filter", {
    dayRate: 520,
    certificationExpiry: days(280),
    nextInspectionDue: days(180),
  });
  const daq01 = await eq("DAQ-CAB-01", "Data Acquisition Cabin #1", "Data Acquisition", {
    dayRate: 450,
    certificationExpiry: days(500),
    nextInspectionDue: days(220),
    status: "ON_JOB",
  });
  const gauge01 = await eq("MEM-GA-01", "Memory Gauge Set #1 (pair)", "Downhole Gauge", {
    dayRate: 310,
    certificationExpiry: days(60),
    nextInspectionDue: days(60),
  });
  const lab01 = await eq("LAB-CAB-01", "Laboratory Cabin #1", "Laboratory Cabin", {
    dayRate: 450,
    certificationExpiry: days(330),
    nextInspectionDue: days(150),
  });
  const n2u01 = await eq("N2U-01", "Nitrogen Pumping Unit #1", "Nitrogen Unit", {
    dayRate: 2100,
    certificationExpiry: days(240),
    nextInspectionDue: days(100),
  });

  // --- Equipment service records -----------------------------------------
  await prisma.equipmentService.createMany({
    data: [
      {
        equipmentId: chk02.id,
        type: "CERTIFICATION",
        status: "IN_PROGRESS",
        title: "5-year recertification & hydrostatic body test",
        description: "Full strip-down, NDT and 15,000 psi body test at certified workshop.",
        dueDate: days(20),
        performedById: tech2.id,
      },
      {
        equipmentId: heat01.id,
        type: "REPAIR",
        status: "IN_PROGRESS",
        title: "Replace steam coil and relief valve",
        findings: "Coil wall thickness below limit at two points (UTT survey).",
        dueDate: days(14),
        cost: 6400,
        performedById: tech2.id,
      },
      {
        equipmentId: sep02.id,
        type: "INSPECTION",
        status: "OPEN",
        title: "Pre-deployment inspection & PSV calibration",
        description: "Annual vessel inspection, PSV bench test, instrumentation check.",
        dueDate: days(25),
      },
      {
        equipmentId: sep01.id,
        type: "MAINTENANCE",
        status: "COMPLETED",
        title: "Quarterly preventive maintenance",
        description: "Level bridles flushed, dump valves serviced, transmitters calibrated.",
        completedDate: days(-60),
        cost: 1850,
        performedById: tech1.id,
      },
      {
        equipmentId: gauge01.id,
        type: "CERTIFICATION",
        status: "OPEN",
        title: "Gauge calibration (DWT verification)",
        dueDate: days(55),
      },
    ],
  });

  // --- Quotes -------------------------------------------------------------
  const quoteNsp = await prisma.quote.create({
    data: {
      number: `QT-${YEAR}-0001`,
      customerId: northsea.id,
      contactId: northsea.contacts[0].id,
      wellId: northsea.wells[0].id,
      title: "Surface Well Test — Dunlin Flank DF-02 Appraisal",
      serviceType: "Surface Well Testing",
      status: "CONVERTED",
      currency: "GBP",
      taxRatePct: 0,
      validUntil: days(40),
      sentAt: days(-35),
      decidedAt: days(-28),
      createdById: manager.id,
      approvedById: admin.id,
      description:
        "14-day surface well test programme incl. clean-up, main flow and build-up, with full data acquisition and daily reporting.",
      lines: {
        create: [
          { catalogItemId: catMob.id, section: "Mobilization", description: "Mobilization / demobilization — Aberdeen base to installation", quantity: 1, unit: "lot", unitPrice: 13500, sortOrder: 1 },
          { catalogItemId: catSurfacePkg.id, section: "Equipment", description: "Surface well test package (10k) — operating day rate", quantity: 14, unit: "day", unitPrice: 6100, sortOrder: 2 },
          { catalogItemId: catSep.id, section: "Equipment", description: "Backup test separator on standby", quantity: 14, unit: "day", unitPrice: 1090, discountPct: 50, sortOrder: 3 },
          { catalogItemId: catSup.id, section: "Personnel", description: "Well test supervisor (2 on rotation)", quantity: 28, unit: "day", unitPrice: 1120, sortOrder: 4 },
          { catalogItemId: catOp.id, section: "Personnel", description: "Well test operators (4 on rotation)", quantity: 56, unit: "day", unitPrice: 760, sortOrder: 5 },
          { catalogItemId: catDataEng.id, section: "Personnel", description: "Data engineer", quantity: 14, unit: "day", unitPrice: 810, sortOrder: 6 },
          { catalogItemId: catDaq.id, section: "Services", description: "Data acquisition, AGA-3 gas measurement & daily client reporting", quantity: 14, unit: "day", unitPrice: 720, sortOrder: 7 },
          { catalogItemId: catSampling.id, section: "Services", description: "Separator sampling runs (gas + oil sets)", quantity: 4, unit: "run", unitPrice: 2400, sortOrder: 8 },
        ],
      },
    },
  });

  await prisma.quote.create({
    data: {
      number: `QT-${YEAR}-0002`,
      customerId: carpathian.id,
      contactId: carpathian.contacts[0].id,
      wellId: carpathian.wells[2].id,
      title: "Flowback & Clean-up — Solca-1",
      serviceType: "Flowback & Clean-up",
      status: "SENT",
      currency: "EUR",
      taxRatePct: 0,
      validUntil: days(21),
      sentAt: days(-6),
      createdById: manager.id,
      description: "Post-stimulation flowback with sand management, est. 10 operating days.",
      lines: {
        create: [
          { catalogItemId: catMob.id, section: "Mobilization", description: "Mobilization / demobilization — Baia Mare to Solca", quantity: 1, unit: "lot", unitPrice: 9500, sortOrder: 1 },
          { catalogItemId: catFlowback.id, section: "Equipment", description: "Flowback spread day rate", quantity: 10, unit: "day", unitPrice: 4700, sortOrder: 2 },
          { catalogItemId: catSand.id, section: "Equipment", description: "Dual pod sand filter", quantity: 10, unit: "day", unitPrice: 440, sortOrder: 3 },
          { catalogItemId: catSup.id, section: "Personnel", description: "Well test supervisor", quantity: 10, unit: "day", unitPrice: 1250, sortOrder: 4 },
          { catalogItemId: catOp.id, section: "Personnel", description: "Well test operators (2)", quantity: 20, unit: "day", unitPrice: 850, sortOrder: 5 },
        ],
      },
    },
  });

  await prisma.quote.create({
    data: {
      number: `QT-${YEAR}-0003`,
      customerId: desertstar.id,
      contactId: desertstar.contacts[0].id,
      wellId: desertstar.wells[1].id,
      title: "EPF Operations — Wadi Amal WA-9 (90-day extension)",
      serviceType: "Early Production Facility",
      status: "DRAFT",
      currency: "USD",
      taxRatePct: 0,
      validUntil: days(30),
      createdById: manager.id,
      lines: {
        create: [
          { catalogItemId: catEpf.id, section: "Services", description: "EPF operating day rate (24h ops)", quantity: 90, unit: "day", unitPrice: 6200, sortOrder: 1 },
          { catalogItemId: catWss.id, section: "Personnel", description: "Wellsite supervisor", quantity: 90, unit: "day", unitPrice: 1600, sortOrder: 2 },
          { catalogItemId: catAccom.id, section: "Disbursements", description: "Crew accommodation & meals", quantity: 90, unit: "day", unitPrice: 240, sortOrder: 3 },
        ],
      },
    },
  });

  // --- Jobs ----------------------------------------------------------------
  const jobNsp = await prisma.job.create({
    data: {
      number: `JOB-${YEAR}-0001`,
      customerId: northsea.id,
      wellId: northsea.wells[0].id,
      quoteId: quoteNsp.id,
      title: "Surface Well Test — Dunlin Flank DF-02",
      serviceType: "Surface Well Testing",
      status: "IN_PROGRESS",
      priority: "HIGH",
      scheduledStart: days(-5),
      scheduledEnd: days(9),
      actualStart: days(-4),
      poNumber: "NSP-PO-88412",
      afeNumber: "AFE-26-DF02-077",
      costCenter: "DF02-TEST",
      location: "Dunlin Flank platform, UKCS Block 211/23",
      description: "14-day appraisal well test: clean-up, 4-step main flow, PBU, sampling.",
      assignments: {
        create: [
          { userId: tech1.id, roleOnJob: "Well Test Supervisor", fromDate: days(-5), toDate: days(9) },
          { userId: tech2.id, roleOnJob: "Well Test Operator", fromDate: days(-5), toDate: days(9) },
        ],
      },
      equipment: {
        create: [
          { equipmentId: sep01.id, fromDate: days(-5), toDate: days(9) },
          { equipmentId: surge01.id, fromDate: days(-5), toDate: days(9) },
          { equipmentId: chk01.id, fromDate: days(-5), toDate: days(9) },
          { equipmentId: flare01.id, fromDate: days(-5), toDate: days(9) },
          { equipmentId: esd01.id, fromDate: days(-5), toDate: days(9) },
          { equipmentId: daq01.id, fromDate: days(-5), toDate: days(9) },
        ],
      },
      phases: {
        create: [
          { name: "Rig Up", startDate: days(-5), endDate: days(-4), crewSize: 6, sortOrder: 1 },
          { name: "Well Test", startDate: days(-4), endDate: days(9), crewSize: 6, sortOrder: 2, notes: "Clean-up, 4-step main flow, PBU, sampling" },
        ],
      },
    },
  });

  const jobCarp = await prisma.job.create({
    data: {
      number: `JOB-${YEAR}-0002`,
      customerId: carpathian.id,
      wellId: carpathian.wells[0].id,
      title: "Well Test — Bistrita-3 (completed campaign)",
      serviceType: "Surface Well Testing",
      status: "INVOICED",
      scheduledStart: days(-40),
      scheduledEnd: days(-30),
      actualStart: days(-40),
      actualEnd: days(-31),
      poNumber: "CARP-PO-2026-031",
      location: "Bistrita field, Suceava county, Romania",
      description: "9-day clean-up and test of Bistrita-3 gas well.",
      assignments: {
        create: [{ userId: tech1.id, roleOnJob: "Well Test Supervisor", fromDate: days(-40), toDate: days(-31) }],
      },
    },
  });

  await prisma.job.create({
    data: {
      number: `JOB-${YEAR}-0003`,
      customerId: desertstar.id,
      wellId: desertstar.wells[0].id,
      title: "Flowback — Wadi Amal WA-7",
      serviceType: "Flowback & Clean-up",
      status: "PLANNED",
      priority: "NORMAL",
      scheduledStart: days(12),
      scheduledEnd: days(26),
      location: "Wadi Amal field, Oman",
      description: "Post-frac flowback, 14 days, sand management critical.",
      assignments: {
        create: [{ userId: tech2.id, roleOnJob: "Well Test Operator", fromDate: days(12), toDate: days(26) }],
      },
      equipment: {
        create: [
          { equipmentId: sand01.id, fromDate: days(12), toDate: days(26) },
          { equipmentId: lab01.id, fromDate: days(12), toDate: days(26) },
        ],
      },
      phases: {
        create: [
          { name: "Rig Up", startDate: days(12), endDate: days(13), crewSize: 4, sortOrder: 1 },
          { name: "Flowback", startDate: days(14), endDate: days(25), crewSize: 4, sortOrder: 2 },
          { name: "Rig Down", startDate: days(26), endDate: days(26), crewSize: 4, sortOrder: 3 },
        ],
      },
    },
  });

  // --- Israel campaign: Givot & Zion (planner-derived) -----------------------
  // Absolute dates mirror the 2026 manpower planner: phases drive the dispatch
  // Gantt and the personnel demand forecast; availability windows drive supply.
  const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

  const givot = await prisma.customer.create({
    data: {
      code: "GIVOT",
      name: "Givot Oil & Gas",
      currency: "USD",
      country: "Israel",
      taxTreatment: "OUTSIDE_SCOPE",
      taxRatePct: 0,
      paymentTermsDays: 45,
      notes: "Israel onshore operator — UBD support and well testing, Meged field.",
      wells: {
        create: [
          { name: "Meged 6", field: "Meged", type: "ONSHORE", country: "Israel" },
          { name: "Meged 5", field: "Meged", type: "ONSHORE", country: "Israel" },
        ],
      },
    },
    include: { wells: true },
  });

  const zion = await prisma.customer.create({
    data: {
      code: "ZION",
      name: "Zion Oil & Gas",
      currency: "USD",
      country: "Israel",
      taxTreatment: "OUTSIDE_SCOPE",
      taxRatePct: 0,
      paymentTermsDays: 30,
      notes: "Israel onshore operator — frac support and well test scope.",
      wells: {
        create: [{ name: "Zion-1", field: "Jezreel Valley", type: "ONSHORE", country: "Israel" }],
      },
    },
    include: { wells: true },
  });

  const jobGivotUbd = await prisma.job.create({
    data: {
      number: `JOB-${YEAR}-0004`,
      customerId: givot.id,
      wellId: givot.wells[0].id,
      title: "UBD Support Campaign — Meged 6 & Meged 5",
      serviceType: "Surface Well Testing",
      status: "PLANNED",
      priority: "HIGH",
      scheduledStart: d("2026-07-28"),
      scheduledEnd: d("2026-10-26"),
      location: "Meged field, Israel",
      description:
        "Underbalanced drilling support: surface package, flow monitoring and data acquisition across Meged 6 then Meged 5.",
      phases: {
        create: [
          { name: "Rig Up", startDate: d("2026-07-28"), endDate: d("2026-08-01"), crewSize: 6, sortOrder: 1, notes: "Meged 6" },
          { name: "Drilling Support", startDate: d("2026-08-02"), endDate: d("2026-08-31"), crewSize: 6, sortOrder: 2, notes: "Meged 6 — UBD operations" },
          { name: "Rig Down", startDate: d("2026-09-01"), endDate: d("2026-09-03"), crewSize: 6, sortOrder: 3, notes: "Meged 6" },
          { name: "Move", startDate: d("2026-09-04"), endDate: d("2026-09-04"), crewSize: 6, sortOrder: 4, notes: "Pad move to Meged 5" },
          { name: "Rig Up", startDate: d("2026-09-05"), endDate: d("2026-09-09"), crewSize: 6, sortOrder: 5, notes: "Meged 5" },
          { name: "Drilling Support", startDate: d("2026-09-10"), endDate: d("2026-10-23"), crewSize: 6, sortOrder: 6, notes: "Meged 5 — UBD operations" },
          { name: "Rig Down", startDate: d("2026-10-24"), endDate: d("2026-10-26"), crewSize: 6, sortOrder: 7, notes: "Meged 5" },
        ],
      },
    },
  });

  const jobGivotWt = await prisma.job.create({
    data: {
      number: `JOB-${YEAR}-0005`,
      customerId: givot.id,
      wellId: givot.wells[0].id,
      title: "Surface Well Testing — Meged Campaign",
      serviceType: "Surface Well Testing",
      status: "PLANNED",
      priority: "NORMAL",
      scheduledStart: d("2026-09-01"),
      scheduledEnd: d("2026-11-06"),
      location: "Meged field, Israel",
      description: "Post-drilling surface well tests on Meged 6 and Meged 5.",
      phases: {
        create: [
          { name: "Well Test", startDate: d("2026-09-01"), endDate: d("2026-09-14"), crewSize: 2, sortOrder: 1, notes: "Meged 6" },
          { name: "Well Test", startDate: d("2026-10-24"), endDate: d("2026-11-06"), crewSize: 2, sortOrder: 2, notes: "Meged 5" },
        ],
      },
    },
  });

  const jobZion = await prisma.job.create({
    data: {
      number: `JOB-${YEAR}-0006`,
      customerId: zion.id,
      wellId: zion.wells[0].id,
      title: "Frac Support & Well Test — Zion-1",
      serviceType: "Stimulation",
      status: "PLANNED",
      priority: "NORMAL",
      scheduledStart: d("2026-09-15"),
      scheduledEnd: d("2026-10-08"),
      location: "Jezreel Valley, Israel",
      description: "Frac support spread and post-frac well test.",
      phases: {
        create: [
          { name: "Rig Up", startDate: d("2026-09-15"), endDate: d("2026-09-19"), crewSize: 6, sortOrder: 1 },
          { name: "Frac", startDate: d("2026-09-20"), endDate: d("2026-10-05"), crewSize: 6, sortOrder: 2 },
          { name: "Well Test", startDate: d("2026-10-06"), endDate: d("2026-10-08"), crewSize: 6, sortOrder: 3 },
        ],
      },
    },
  });

  // Field crew roster + availability windows (rotations) from the planner.
  const crewDefs: {
    name: string;
    email: string;
    title: string;
    role?: string;
    windows: [string, string][];
  }[] = [
    { name: "Liam Ball", email: "liam.ball@h2oil.co.uk", title: "Operations Co-Ordinator", role: "DISPATCHER", windows: [["2026-06-03", "2026-07-13"], ["2026-07-27", "2026-10-09"], ["2026-10-20", "2026-11-09"]] },
    { name: "Paul White", email: "paul.white@h2oil.co.uk", title: "Senior Supervisor", windows: [["2026-06-22", "2026-07-03"], ["2026-07-27", "2026-11-09"]] },
    { name: "Martin Grant", email: "martin.grant@h2oil.co.uk", title: "Senior Supervisor", windows: [] },
    { name: "Ovi Fericou", email: "ovi.fericou@h2oil.co.uk", title: "Senior Supervisor", windows: [["2026-08-31", "2026-11-09"]] },
    { name: "Ollie Beare", email: "ollie.beare@h2oil.co.uk", title: "Senior Supervisor", windows: [["2026-08-01", "2026-11-09"]] },
    { name: "John Lindsey", email: "john.lindsey@h2oil.co.uk", title: "Supervisor", windows: [["2026-09-14", "2026-10-09"]] },
    { name: "Michael White", email: "michael.white@h2oil.co.uk", title: "Senior Supervisor", windows: [] },
    { name: "Phil Ryan", email: "phil.ryan@h2oil.co.uk", title: "Supervisor", windows: [["2026-06-22", "2026-07-03"], ["2026-07-27", "2026-10-26"]] },
    { name: "Milo", email: "milo@h2oil.co.uk", title: "DAQ Operator", windows: [["2026-07-27", "2026-10-26"]] },
    { name: "Theo Tufa", email: "theo.tufa@h2oil.co.uk", title: "DAQ Operator", windows: [["2026-06-22", "2026-06-26"], ["2026-06-29", "2026-07-03"], ["2026-07-06", "2026-07-10"], ["2026-07-13", "2026-07-17"], ["2026-07-27", "2026-10-26"]] },
    { name: "Cristinel Subasu", email: "cristinel.subasu@h2oil.co.uk", title: "DAQ Operator", windows: [["2026-09-14", "2026-10-09"]] },
    { name: "Ryan Milne", email: "ryan.milne@h2oil.co.uk", title: "DAQ Operator", windows: [["2026-09-14", "2026-10-09"]] },
    { name: "Peter Both", email: "peter.both@h2oil.co.uk", title: "Senior Operator", windows: [["2026-09-14", "2026-10-09"]] },
    { name: "Alexandru Focsaneanu", email: "alexandru.focsaneanu@h2oil.co.uk", title: "Operator", windows: [["2026-09-01", "2026-10-09"]] },
    { name: "Mihai Rosu", email: "mihai.rosu@h2oil.co.uk", title: "Yard Technician", windows: [["2026-06-22", "2026-06-26"], ["2026-06-29", "2026-07-03"], ["2026-07-06", "2026-07-10"], ["2026-07-13", "2026-07-17"]] },
  ];

  const crew: Record<string, { id: string }> = {};
  for (const def of crewDefs) {
    crew[def.name] = await prisma.user.create({
      data: {
        name: def.name,
        email: def.email,
        role: def.role ?? "FIELD_TECH",
        jobTitle: def.title,
        passwordHash: password,
        availabilityWindows: {
          create: def.windows.map(([from, to]) => ({
            fromDate: d(from),
            toDate: d(to),
            note: "Rotation on",
          })),
        },
      },
    });
  }

  // Crew assignments mirroring the planner (Zion deliberately part-staffed and
  // the Meged 5 well test unassigned, so the forecast shows real shortfalls).
  await prisma.jobAssignment.createMany({
    data: [
      { jobId: jobGivotUbd.id, userId: crew["Liam Ball"].id, roleOnJob: "Co-Ordinator", fromDate: d("2026-07-28"), toDate: d("2026-10-09") },
      { jobId: jobGivotUbd.id, userId: crew["Paul White"].id, roleOnJob: "Senior Supervisor", fromDate: d("2026-07-28"), toDate: d("2026-10-26") },
      { jobId: jobGivotUbd.id, userId: crew["Phil Ryan"].id, roleOnJob: "Supervisor", fromDate: d("2026-07-28"), toDate: d("2026-10-26") },
      { jobId: jobGivotUbd.id, userId: crew["Milo"].id, roleOnJob: "DAQ Operator", fromDate: d("2026-07-28"), toDate: d("2026-10-26") },
      { jobId: jobGivotUbd.id, userId: crew["Theo Tufa"].id, roleOnJob: "DAQ Operator", fromDate: d("2026-07-28"), toDate: d("2026-10-26") },
      { jobId: jobGivotUbd.id, userId: crew["Ollie Beare"].id, roleOnJob: "Senior Supervisor", fromDate: d("2026-08-01"), toDate: d("2026-10-26") },
      { jobId: jobGivotUbd.id, userId: crew["Ovi Fericou"].id, roleOnJob: "Senior Supervisor", fromDate: d("2026-08-31"), toDate: d("2026-10-26") },
      { jobId: jobGivotWt.id, userId: crew["Alexandru Focsaneanu"].id, roleOnJob: "Operator", fromDate: d("2026-09-01"), toDate: d("2026-09-14") },
      { jobId: jobZion.id, userId: crew["John Lindsey"].id, roleOnJob: "Supervisor", fromDate: d("2026-09-15"), toDate: d("2026-10-08") },
      { jobId: jobZion.id, userId: crew["Cristinel Subasu"].id, roleOnJob: "DAQ Operator", fromDate: d("2026-09-15"), toDate: d("2026-10-08") },
      { jobId: jobZion.id, userId: crew["Ryan Milne"].id, roleOnJob: "DAQ Operator", fromDate: d("2026-09-15"), toDate: d("2026-10-08") },
      { jobId: jobZion.id, userId: crew["Peter Both"].id, roleOnJob: "Senior Operator", fromDate: d("2026-09-15"), toDate: d("2026-10-08") },
    ],
  });

  // --- Tickets ---------------------------------------------------------------
  const ticket1 = await prisma.ticket.create({
    data: {
      number: `FT-${YEAR}-0001`,
      jobId: jobNsp.id,
      ticketDate: days(-2),
      status: "APPROVED",
      workSummary:
        "Day 3: completed clean-up flow, opened well on 32/64\" choke for main flow period 1. Separator on line, rates stable. Sampling planned for day 5.",
      customerRepName: "Fiona MacLeod",
      signedByName: "F. MacLeod",
      signedAt: at(days(-2), 18, 30),
      createdById: tech1.id,
      approvedById: manager.id,
      approvedAt: days(-1),
      lines: {
        create: [
          { catalogItemId: catSurfacePkg.id, description: "Surface well test package — operating", quantity: 1, unit: "day", unitPrice: 6100, sortOrder: 1 },
          { catalogItemId: catSup.id, description: "Well test supervisor x2", quantity: 2, unit: "day", unitPrice: 1120, sortOrder: 2 },
          { catalogItemId: catOp.id, description: "Well test operator x4", quantity: 4, unit: "day", unitPrice: 760, sortOrder: 3 },
          { catalogItemId: catDataEng.id, description: "Data engineer", quantity: 1, unit: "day", unitPrice: 810, sortOrder: 4 },
          { catalogItemId: catDaq.id, description: "Data acquisition & daily reporting", quantity: 1, unit: "day", unitPrice: 720, sortOrder: 5 },
          { catalogItemId: catDraeger.id, description: "Draeger tubes H2S (10) + CO2 (10)", quantity: 20, unit: "each", unitPrice: 12, sortOrder: 6 },
        ],
      },
      testReadings: {
        create: [
          { recordedAt: at(days(-2), 6), chokeSize: 32, whp: 2850, wht: 92, sepPressure: 420, sepTemp: 78, oilRate: 3120, gasRate: 4.2, waterRate: 110, gor: 1345, bsw: 3.4, h2s: 0, co2: 1.8 },
          { recordedAt: at(days(-2), 10), chokeSize: 32, whp: 2810, wht: 95, sepPressure: 418, sepTemp: 81, oilRate: 3180, gasRate: 4.3, waterRate: 95, gor: 1352, bsw: 2.9, h2s: 0, co2: 1.8 },
          { recordedAt: at(days(-2), 14), chokeSize: 32, whp: 2795, wht: 96, sepPressure: 415, sepTemp: 82, oilRate: 3165, gasRate: 4.3, waterRate: 90, gor: 1358, bsw: 2.8, h2s: 0, co2: 1.9 },
          { recordedAt: at(days(-2), 18), chokeSize: 32, whp: 2790, wht: 96, sepPressure: 415, sepTemp: 82, oilRate: 3150, gasRate: 4.25, waterRate: 88, gor: 1349, bsw: 2.7, h2s: 0, co2: 1.9, notes: "Rates stabilized — end of MF1." },
        ],
      },
    },
  });

  await prisma.ticket.create({
    data: {
      number: `FT-${YEAR}-0002`,
      jobId: jobNsp.id,
      ticketDate: days(-1),
      status: "SUBMITTED",
      workSummary:
        "Day 4: choke change to 40/64\", main flow period 2. Increased sand monitoring — trace quantities on acoustic probe.",
      createdById: tech1.id,
      lines: {
        create: [
          { catalogItemId: catSurfacePkg.id, description: "Surface well test package — operating", quantity: 1, unit: "day", unitPrice: 6100, sortOrder: 1 },
          { catalogItemId: catSup.id, description: "Well test supervisor x2", quantity: 2, unit: "day", unitPrice: 1120, sortOrder: 2 },
          { catalogItemId: catOp.id, description: "Well test operator x4", quantity: 4, unit: "day", unitPrice: 760, sortOrder: 3 },
          { catalogItemId: catDaq.id, description: "Data acquisition & daily reporting", quantity: 1, unit: "day", unitPrice: 720, sortOrder: 4 },
        ],
      },
      testReadings: {
        create: [
          { recordedAt: at(days(-1), 8), chokeSize: 40, whp: 2640, wht: 99, sepPressure: 405, sepTemp: 85, oilRate: 3890, gasRate: 5.4, waterRate: 140, gor: 1388, bsw: 3.5, h2s: 0, co2: 1.9, sandRate: 0.4 },
          { recordedAt: at(days(-1), 12), chokeSize: 40, whp: 2605, wht: 101, sepPressure: 402, sepTemp: 86, oilRate: 3920, gasRate: 5.5, waterRate: 132, gor: 1403, bsw: 3.3, h2s: 0, co2: 2.0, sandRate: 0.3 },
        ],
      },
    },
  });

  const ticketCarp = await prisma.ticket.create({
    data: {
      number: `FT-${YEAR}-0003`,
      jobId: jobCarp.id,
      ticketDate: days(-32),
      status: "INVOICED",
      workSummary: "Final operating day — well shut in for build-up, gauges retrieved, demob commenced.",
      customerRepName: "Ioana Dragomir",
      signedByName: "I. Dragomir",
      signedAt: at(days(-32), 17),
      createdById: tech1.id,
      approvedById: manager.id,
      approvedAt: days(-31),
      lines: {
        create: [
          { catalogItemId: catSurfacePkg.id, description: "Surface well test package — 9 operating days", quantity: 9, unit: "day", unitPrice: 7300, sortOrder: 1 },
          { catalogItemId: catMob.id, description: "Mobilization / demobilization", quantity: 1, unit: "lot", unitPrice: 9500, sortOrder: 2 },
          { catalogItemId: catSup.id, description: "Well test supervisor — 9 days", quantity: 9, unit: "day", unitPrice: 1250, sortOrder: 3 },
          { catalogItemId: catOp.id, description: "Well test operators (2) — 9 days", quantity: 18, unit: "day", unitPrice: 850, sortOrder: 4 },
        ],
      },
    },
  });

  // --- Invoices ----------------------------------------------------------------
  const invoiceCarp = await prisma.invoice.create({
    data: {
      number: `INV-${YEAR}-0001`,
      customerId: carpathian.id,
      jobId: jobCarp.id,
      status: "PARTIALLY_PAID",
      issueDate: days(-28),
      dueDate: days(17),
      currency: "EUR",
      taxTreatment: "REVERSE_CHARGE",
      taxRatePct: 0,
      poNumber: "CARP-PO-2026-031",
      notes: "Reverse charge: VAT to be accounted for by the recipient (Art. 196, EU VAT Directive).",
      createdById: finance.id,
      lines: {
        create: [
          { ticketId: ticketCarp.id, description: "FT-" + YEAR + "-0003 — Surface well test package, 9 operating days", quantity: 9, unit: "day", unitPrice: 7300, sortOrder: 1 },
          { ticketId: ticketCarp.id, description: "FT-" + YEAR + "-0003 — Mobilization / demobilization", quantity: 1, unit: "lot", unitPrice: 9500, sortOrder: 2 },
          { ticketId: ticketCarp.id, description: "FT-" + YEAR + "-0003 — Well test supervisor, 9 days", quantity: 9, unit: "day", unitPrice: 1250, sortOrder: 3 },
          { ticketId: ticketCarp.id, description: "FT-" + YEAR + "-0003 — Well test operators (2), 9 days", quantity: 18, unit: "day", unitPrice: 850, sortOrder: 4 },
        ],
      },
    },
  });

  await prisma.payment.create({
    data: {
      invoiceId: invoiceCarp.id,
      paidAt: days(-7),
      amount: 50000,
      method: "BANK_TRANSFER",
      reference: "SEPA-20260601-4471",
    },
  });

  // --- Activity log ---------------------------------------------------------
  await prisma.activityLog.createMany({
    data: [
      { entityType: "Quote", entityId: quoteNsp.id, action: "APPROVED", detail: `Quote ${quoteNsp.number} approved and converted to ${jobNsp.number}`, userId: admin.id, createdAt: days(-28) },
      { entityType: "Job", entityId: jobNsp.id, action: "STATUS_CHANGED", detail: `${jobNsp.number} dispatched — crew and equipment mobilized`, userId: dispatcher.id, createdAt: days(-5) },
      { entityType: "Ticket", entityId: ticket1.id, action: "APPROVED", detail: `Field ticket FT-${YEAR}-0001 approved`, userId: manager.id, createdAt: days(-1) },
      { entityType: "Invoice", entityId: invoiceCarp.id, action: "CREATED", detail: `Invoice INV-${YEAR}-0001 issued to Carpathian Energy`, userId: finance.id, createdAt: days(-28) },
    ],
  });

  console.log("Seed complete.");
  console.log("Demo users (password: h2oil-demo):");
  console.log("  admin@h2oil.co.uk (Administrator)");
  console.log("  ops@h2oil.co.uk (Operations Manager)");
  console.log("  dispatch@h2oil.co.uk (Dispatcher)");
  console.log("  tech1@h2oil.co.uk / tech2@h2oil.co.uk (Field Technicians)");
  console.log("  finance@h2oil.co.uk (Finance)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
