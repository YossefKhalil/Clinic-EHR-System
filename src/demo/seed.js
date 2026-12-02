// Seeded demo data.
//
// The demo branch runs the whole application in the browser: no Supabase
// project, no login, no network. Everything the app reads starts here, is
// persisted to `localStorage` by `store.js`, and can be reset from the user
// menu.
//
// The import job is built with the same rules engine the real app uses
// (`@import-core`), so the review screen shows the same cells, issues and
// statuses an extracted job would.

import { runPipeline } from '@import-core/pipeline.js';

export const DEMO_STATE_VERSION = 2;

export const DEMO_USER_ID = '00000000-0000-4000-8000-0000000000a1';

export const DEMO_USER = Object.freeze({
    id: DEMO_USER_ID,
    name: 'Yossef Khalil',
    email: 'yossef@clinic.local',
    is_super_admin: true,
    read_sections: ['agamy', 'dekhila'],
    write_sections: ['agamy', 'dekhila'],
    created_at: '2026-01-04T08:00:00.000Z',
});

// The seed is dated so the demo looks the same every time it is opened.
export const SEED_NOW = '2026-12-02T09:00:00.000Z';

const DAY = 24 * 60 * 60 * 1000;

function daysAgo(days) {
    return new Date(Date.parse(SEED_NOW) - days * DAY).toISOString();
}

export const DEMO_OPTIONS = Object.freeze([
    { kind: 'section', key: 'agamy', label_en: 'Agamy', label_ar: 'العجمي', sort_order: 1 },
    { kind: 'section', key: 'dekhila', label_en: 'Dekhila', label_ar: 'الدخيلة', sort_order: 2 },
    { kind: 'follower', key: 'nour', label_en: 'Nour', label_ar: 'نور', sort_order: 1 },
    { kind: 'follower', key: 'sara', label_en: 'Sara', label_ar: 'سارة', sort_order: 2 },
    { kind: 'follower', key: 'hala', label_en: 'Hala', label_ar: 'هالة', sort_order: 3 },
    { kind: 'follower', key: 'mohamed', label_en: 'Mohamed', label_ar: 'محمد', sort_order: 4 },
    { kind: 'source', key: 'cash', label_en: 'Cash', label_ar: 'نقدي', sort_order: 1 },
    { kind: 'source', key: 'insurance', label_en: 'Insurance', label_ar: 'تأمين', sort_order: 2 },
    { kind: 'source', key: 'charity', label_en: 'Charity', label_ar: 'خيري', sort_order: 3 },
]);

export const DEMO_USERS = Object.freeze([
    DEMO_USER,
    {
        id: '00000000-0000-4000-8000-0000000000b2',
        name: 'Hala Zaki',
        email: 'hala@clinic.local',
        is_super_admin: false,
        read_sections: ['agamy'],
        write_sections: [],
        created_at: '2026-02-11T09:30:00.000Z',
    },
    {
        id: '00000000-0000-4000-8000-0000000000c3',
        name: 'Mohamed Nabil',
        email: 'mohamed@clinic.local',
        is_super_admin: false,
        read_sections: ['dekhila'],
        write_sections: ['dekhila'],
        created_at: '2026-03-02T11:15:00.000Z',
    },
    {
        id: '00000000-0000-4000-8000-0000000000d4',
        name: 'Sara Abdelaziz',
        email: 'sara@clinic.local',
        is_super_admin: false,
        read_sections: ['agamy', 'dekhila'],
        write_sections: [],
        created_at: '2026-04-19T07:45:00.000Z',
    },
]);

/** The searchable blob the database maintains with a trigger. */
export function buildSearchText(row = {}) {
    const notes = Array.isArray(row.notes) ? row.notes : [];
    return [
        row.name,
        row.national_id,
        row.mobile,
        row.date_of_birth,
        row.marital_status,
        row.governorate,
        row.address,
        row.problem,
        row.solution,
        row.follower,
        row.section,
        row.source_of_money,
        ...notes,
    ]
        .filter((value) => value !== null && value !== undefined && String(value).trim() !== '')
        .join(' ')
        .toLowerCase();
}

/** The enum snapshot the rules engine snaps against, frozen from the options. */
export function buildEnumSnapshot(options = DEMO_OPTIONS) {
    const snapshot = { follower: [], section: [], sourceOfMoney: [] };
    for (const option of options) {
        if (!option.active && option.active !== undefined) continue;
        const bucket = option.kind === 'source' ? 'sourceOfMoney' : option.kind;
        if (!snapshot[bucket]) continue;
        snapshot[bucket].push({
            key: option.key,
            label_en: option.label_en,
            label_ar: option.label_ar,
        });
    }
    return snapshot;
}

function optionRows() {
    return DEMO_OPTIONS.map((option, index) => ({
        id: `10000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
        ...option,
        active: true,
        created_at: daysAgo(300 - index),
    }));
}

// ---------------------------------------------------------------------------
// Patients
// ---------------------------------------------------------------------------

const PATIENT_SEED = [
    {
        name: 'Fatma Ibrahim Ali', national_id: '28811220501187', mobile: '01123456789',
        date_of_birth: '1988-11-05', age: 38, marital_status: 'married', children_count: 2,
        governorate: 'Alexandria', address: '9 El-Horreya Street, Camp Caesar',
        problem: 'Recurring headache and dizziness for two weeks.',
        solution: 'Tension headache. Magnesium supplement, follow-up in two weeks.',
        visit_date: '2026-10-02', price: 150, follower: 'nour', section: 'agamy',
        source_of_money: 'cash', is_completed: true, notes: ['Allergic to penicillin'],
    },
    {
        name: 'Mona Mahmoud Saleh', national_id: '29104011204567', mobile: '01098765432',
        date_of_birth: '1991-04-01', age: 35, marital_status: 'single', children_count: 0,
        governorate: 'Alexandria', address: '22 Sea Road, Agamy',
        problem: 'Routine check-up.', solution: 'No treatment needed.',
        visit_date: '2026-10-12', price: 200, follower: 'sara', section: 'agamy',
        source_of_money: 'insurance', is_completed: true, notes: [],
    },
    {
        name: 'أحمد سمير حسن', national_id: '29511150102345', mobile: '01234567890',
        date_of_birth: '1995-11-15', age: 31, marital_status: 'married', children_count: 3,
        governorate: 'Cairo', address: '14 El-Galaa Street, Heliopolis',
        problem: 'Follow-up after treatment.', solution: 'Continue the current plan.',
        visit_date: '2026-10-05', price: 175, follower: 'hala', section: 'dekhila',
        source_of_money: 'cash', is_completed: false, notes: ['Needs a refill in December'],
    },
    {
        name: 'Youssef Karim', national_id: '3010123456789', mobile: '01055566677',
        date_of_birth: '2001-01-23', age: 25, marital_status: 'single', children_count: 0,
        governorate: 'Giza', address: '3 Nile Corniche, Dokki',
        problem: 'Headache.', solution: 'Observation and rest.',
        visit_date: '2026-09-28', price: 120, follower: 'mohamed', section: 'dekhila',
        source_of_money: 'charity', is_completed: false, notes: [],
    },
    {
        name: 'Salma Hassan Mostafa', national_id: '29308051203987', mobile: '01122334455',
        date_of_birth: '1993-08-05', age: 33, marital_status: 'married', children_count: 1,
        governorate: 'Alexandria', address: '8 El-Shatby Street, El-Shatby',
        problem: 'Lower back pain after lifting.', solution: 'Physiotherapy twice a week.',
        visit_date: '2026-10-15', price: 300, follower: 'nour', section: 'agamy',
        source_of_money: 'cash', is_completed: true, notes: ['No X-ray needed yet'],
    },
    {
        name: 'Karim Adel Fouad', national_id: '29002251108745', mobile: '01099887766',
        date_of_birth: '1990-02-25', age: 36, marital_status: 'married', children_count: 2,
        governorate: 'Cairo', address: '51 Abbas El-Akkad Street, Nasr City',
        problem: 'Annual check-up.', solution: 'Nothing to report.',
        visit_date: '2026-10-20', price: 250, follower: 'sara', section: 'dekhila',
        source_of_money: 'insurance', is_completed: true, notes: [],
    },
    {
        name: 'Nour El-Din', national_id: '28512230101234', mobile: '01144556677',
        date_of_birth: '1985-12-23', age: 40, marital_status: 'married', children_count: 4,
        governorate: 'Cairo', address: '2 Tahrir Square, Downtown',
        problem: 'Persistent cough for three weeks.', solution: 'Chest X-ray and follow-up.',
        visit_date: '2026-10-17', price: 400, follower: 'hala', section: 'agamy',
        source_of_money: 'cash', is_completed: false, notes: ['Smoker, advised to stop'],
    },
    {
        name: 'ياسمين فتحي', national_id: '30001150102345', mobile: '01098765432',
        date_of_birth: '2000-01-15', age: 26, marital_status: 'single', children_count: 0,
        governorate: 'Giza', address: 'Tanta',
        problem: 'Skin rash on both arms.', solution: 'Topical cream for one week.',
        visit_date: '2026-10-18', price: 180, follower: 'mohamed', section: 'dekhila',
        source_of_money: 'charity', is_completed: true, notes: [],
    },
    {
        name: 'Heba Salah Eldin', national_id: '29405051203456', mobile: '0112 street 9',
        date_of_birth: '1994-05-05', age: 32, marital_status: 'single', children_count: 0,
        governorate: 'Alexandria', address: '5 El-Mandara Street, Sidi Gaber',
        problem: 'Migraine with aura.', solution: 'Pain relief and trigger diary.',
        visit_date: '2026-10-22', price: 90, follower: 'sara', section: 'agamy',
        source_of_money: 'cash', is_completed: false, notes: ['Photosensitivity'],
    },
    {
        name: 'Mahmoud Ashraf', national_id: '29807140102356', mobile: '01277788899',
        date_of_birth: '1998-07-14', age: 28, marital_status: 'married', children_count: 1,
        governorate: 'Alexandria', address: '17 El-Anfoushy Street, Anfoushy',
        problem: 'Knee pain when climbing stairs.', solution: 'Strengthening exercises.',
        visit_date: '2026-11-01', price: 210, follower: 'nour', section: 'agamy',
        source_of_money: 'insurance', is_completed: true, notes: [],
    },
    {
        name: 'Dina Magdy', national_id: '29603201204567', mobile: '01012349876',
        date_of_birth: '1996-03-20', age: 30, marital_status: 'married', children_count: 0,
        governorate: 'Cairo', address: '6 Makram Ebeid Street, Nasr City',
        problem: 'Anemia follow-up.', solution: 'Iron supplement for three months.',
        visit_date: '2026-11-03', price: 160, follower: 'hala', section: 'dekhila',
        source_of_money: 'cash', is_completed: false, notes: ['Repeat CBC in January'],
    },
    {
        name: 'Omar Sherif', national_id: '29209181203456', mobile: '01155667788',
        date_of_birth: '1992-09-18', age: 34, marital_status: 'single', children_count: 0,
        governorate: 'Alexandria', address: '31 El-Horeya Road, Stanley',
        problem: 'Ear infection.', solution: 'Antibiotic drops for five days.',
        visit_date: '2026-11-05', price: 140, follower: 'sara', section: 'agamy',
        source_of_money: 'cash', is_completed: true, notes: [],
    },
    {
        name: 'منى حسن', national_id: '28904251206789', mobile: '01233445566',
        date_of_birth: '1989-04-25', age: 37, marital_status: 'married', children_count: 3,
        governorate: 'Alexandria', address: '12 El-Dekheila Road, Dekheila',
        problem: 'Diabetes follow-up.', solution: 'Adjust insulin dose.',
        visit_date: '2026-11-07', price: 350, follower: 'mohamed', section: 'dekhila',
        source_of_money: 'insurance', is_completed: true, notes: ['HbA1c 7.8'],
    },
    {
        name: 'Tarek Nabil', national_id: '28701010102345', mobile: '01066554433',
        date_of_birth: '1987-01-01', age: 39, marital_status: 'married', children_count: 2,
        governorate: 'Cairo', address: '9 El-Nasr Street, Nasr City',
        problem: 'High blood pressure.', solution: 'Reduce salt and monitor daily.',
        visit_date: '2026-11-09', price: 190, follower: 'hala', section: 'dekhila',
        source_of_money: 'cash', is_completed: false, notes: [],
    },
    {
        name: 'Aya Mohamed', national_id: '29906151207890', mobile: '01199887766',
        date_of_birth: '1999-06-15', age: 27, marital_status: 'single', children_count: 0,
        governorate: 'Alexandria', address: '4 El-Bitash Street, El-Bitash',
        problem: 'Acne treatment review.', solution: 'Continue the topical routine.',
        visit_date: '2026-11-11', price: 130, follower: 'nour', section: 'agamy',
        source_of_money: 'cash', is_completed: true, notes: [],
    },
    {
        name: 'Hassan Ali', national_id: '28002201204567', mobile: '01044332211',
        date_of_birth: '1980-02-20', age: 46, marital_status: 'married', children_count: 5,
        governorate: 'Giza', address: '20 El-Haram Street, Giza',
        problem: 'Chronic back pain.', solution: 'Pain clinic referral.',
        visit_date: '2026-11-13', price: 220, follower: 'mohamed', section: 'dekhila',
        source_of_money: 'charity', is_completed: false, notes: ['Lifting restriction'],
    },
    {
        name: 'Nada Fawzy', national_id: '29708201203456', mobile: '01288990011',
        date_of_birth: '1997-08-20', age: 29, marital_status: 'married', children_count: 1,
        governorate: 'Alexandria', address: '15 El-Saraya Street, Agamy',
        problem: 'Thyroid follow-up.', solution: 'Repeat thyroid panel in six weeks.',
        visit_date: '2026-11-15', price: 170, follower: 'sara', section: 'agamy',
        source_of_money: 'insurance', is_completed: true, notes: [],
    },
    {
        name: 'كريم عادل', national_id: '29403301205678', mobile: '01177665544',
        date_of_birth: '1994-03-30', age: 32, marital_status: 'single', children_count: 0,
        governorate: 'Cairo', address: '7 El-Maadi Street, Maadi',
        problem: 'Sports injury to the ankle.', solution: 'Rest, ice and a brace.',
        visit_date: '2026-11-17', price: 200, follower: 'hala', section: 'dekhila',
        source_of_money: 'cash', is_completed: false, notes: [],
    },
    {
        name: 'Salwa Ibrahim', national_id: '28610051206789', mobile: '01211223344',
        date_of_birth: '1986-10-05', age: 40, marital_status: 'married', children_count: 3,
        governorate: 'Alexandria', address: '11 El-Agamy Street, Agamy',
        problem: 'Vitamin D deficiency.', solution: 'Supplement for eight weeks.',
        visit_date: '2026-11-19', price: 140, follower: 'nour', section: 'agamy',
        source_of_money: 'cash', is_completed: true, notes: [],
    },
    {
        name: 'Amr Khaled', national_id: '29112150107890', mobile: '01033445566',
        date_of_birth: '1991-12-15', age: 35, marital_status: 'married', children_count: 0,
        governorate: 'Cairo', address: '3 El-Shorouk Street, Shorouk',
        problem: 'Insomnia.', solution: 'Sleep hygiene and review in a month.',
        visit_date: '2026-11-21', price: 160, follower: 'mohamed', section: 'dekhila',
        source_of_money: 'insurance', is_completed: false, notes: [],
    },
    {
        name: 'Rana Samir', national_id: '30102051208901', mobile: '01166554433',
        date_of_birth: '2001-02-05', age: 25, marital_status: 'single', children_count: 0,
        governorate: 'Alexandria', address: '18 El-Montazah Street, Montazah',
        problem: 'Allergic rhinitis.', solution: 'Antihistamine as needed.',
        visit_date: '2026-11-23', price: 120, follower: 'sara', section: 'agamy',
        source_of_money: 'cash', is_completed: true, notes: [],
    },
    {
        name: 'Sherif Adel', national_id: '28305121203456', mobile: '01088776655',
        date_of_birth: '1983-05-12', age: 43, marital_status: 'married', children_count: 4,
        governorate: 'Cairo', address: '27 El-Hegaz Street, Heliopolis',
        problem: 'Reflux symptoms.', solution: 'Diet changes and a PPI for two weeks.',
        visit_date: '2026-11-25', price: 230, follower: 'hala', section: 'dekhila',
        source_of_money: 'cash', is_completed: false, notes: [],
    },
    {
        name: 'Laila Mostafa', national_id: '29507151204567', mobile: '01244332211',
        date_of_birth: '1995-07-15', age: 31, marital_status: 'married', children_count: 2,
        governorate: 'Alexandria', address: '2 El-Nozha Street, Nozha',
        problem: 'Postnatal check-up.', solution: 'Everything is healing well.',
        visit_date: '2026-11-27', price: 180, follower: 'nour', section: 'agamy',
        source_of_money: 'insurance', is_completed: true, notes: [],
    },
];

function buildPatients() {
    return PATIENT_SEED.map((raw, index) => {
        const created = daysAgo(70 - index * 2);
        const patient = {
            id: `20000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
            name: raw.name,
            national_id: raw.national_id,
            record_type: 'patient',
            mobile: raw.mobile,
            date_of_birth: raw.date_of_birth,
            age: raw.age,
            marital_status: raw.marital_status,
            children_count: raw.children_count,
            governorate: raw.governorate,
            address: raw.address,
            problem: raw.problem,
            solution: raw.solution,
            visit_date: raw.visit_date,
            is_completed: raw.is_completed,
            price: raw.price,
            follower: raw.follower,
            section: raw.section,
            source_of_money: raw.source_of_money,
            user_id: DEMO_USER_ID,
            registered_by_name: DEMO_USER.name,
            import_batch_id: null,
            notes: [...raw.notes],
            attachments: [],
            created_at: created,
            updated_at: created,
        };
        patient.search_text = buildSearchText(patient);
        return patient;
    });
}

// ---------------------------------------------------------------------------
// A reviewable import job
// ---------------------------------------------------------------------------

const IMPORT_JOB_ID = '11111111-1111-4111-8111-111111111111';
const IMPORT_SOURCE_ID = '22222222-2222-4222-8222-222222222222';
const IMPORT_CHUNK_ID = '33333333-3333-4333-8333-333333333333';

// The import is a batch of patients that are *not* already in the registry:
// the review must offer them as new rows, not as duplicates of the seeded
// directory.
function importLines() {
    return [
        ['S1:L001', 'Fatma Ibrahim Ali 28811220509901 01123456789 Alexandria married 02/10/2026 150 agamy nour cash'],
        ['S1:L002', 'Mona Mahmoud Saleh 29104011209902 01098765432 Alexandria single 12/10/2026 200 agamy sara insurance'],
        ['S1:L003', 'Ahmed Samir Hassan 29511150109903 01234567890 Cairo married 05/10/2026 175 dekhila hala cash'],
        ['S1:L004', 'Youssef Karim 3010123456789 01055566677 Giza single 28/09/2026 120 dekhila mohamed charity'],
        ['S1:L005', 'Salma Hassan Mostafa 29308051209905 01122334455 Alexandria married 15/10/2026 300 agamy nour cash'],
        ['S1:L006', 'Karim Adel Fouad 28811220509901 01099887766 Cairo married 20/10/2026 250 dekhila sara insurance'],
        ['S1:L007', 'Nour El-Din 28512230109907 01144556677 Cairo married 17/10/2026 400 agamy hala cash'],
        ['S1:L008', 'Yasmin Fathy 30001150109908 01098765432 Giza single 18/10/2026 180 dekhila mohamed charity'],
        ['S1:L009', 'Heba Salah Eldin 29405051209909 0112 street 9 Alexandria single 22/10/2026 90 agamy sara cash'],
        ['S1:L010', 'street 9, camp Caesar'],
    ].map(([id, text]) => ({ id, text }));
}

function importRecords() {
    const base = {
        date_of_birth: '', age: '', children_count: '', address: '',
        problem: '', solution: '', notes: [], unmapped: [], _uncertain: [],
    };
    return [
        {
            ...base, _src: 'S1:L001', name: 'Fatma Ibrahim Ali', national_id: '28811220509901',
            mobile: '01123456789', governorate: 'Alexandria', marital_status: 'married',
            visit_date: '02/10/2026', price: '150', section: 'agamy', follower: 'nour',
            source_of_money: 'cash',
        },
        {
            ...base, _src: 'S1:L002', name: 'Mona Mahmoud Saleh', national_id: '29104011209902',
            mobile: '01098765432', governorate: 'Alexandria', marital_status: 'single',
            visit_date: '12/10/2026', price: '200', section: 'agamy', follower: 'sara',
            source_of_money: 'insurance',
        },
        {
            ...base, _src: 'S1:L003', name: 'Ahmed Samir Hassan', national_id: '29511150109903',
            mobile: '01234567890', governorate: 'Cairo', marital_status: 'married',
            visit_date: '05/10/2026', price: '175', section: 'dekhila', follower: 'hala',
            source_of_money: 'cash',
        },
        {
            ...base, _src: 'S1:L004', name: 'Youssef Karim', national_id: '3010123456789',
            mobile: '01055566677', governorate: 'Giza', marital_status: 'single',
            visit_date: '28/09/2026', price: '120', section: 'dekhila', follower: 'mohamed',
            source_of_money: 'charity',
        },
        {
            ...base, _src: 'S1:L005', name: 'Salma Hassan Mostafa', national_id: '29308051209905',
            mobile: '01122334455', governorate: 'Alexandria', marital_status: 'married',
            visit_date: '15/10/2026', price: '300', section: 'agamy', follower: 'nour',
            source_of_money: 'cash',
        },
        {
            ...base, _src: 'S1:L006', name: 'Karim Adel Fouad', national_id: '28811220509901',
            mobile: '01099887766', governorate: 'Cairo', marital_status: 'married',
            visit_date: '20/10/2026', price: '250', section: 'dekhila', follower: 'sara',
            source_of_money: 'insurance',
        },
        {
            ...base, _src: 'S1:L007', name: 'Nour El-Din', national_id: '28512230109907',
            mobile: '01144556677', governorate: 'Cairo', marital_status: 'married',
            visit_date: '17/10/2026', price: '400', section: 'agamy', follower: 'hala',
            source_of_money: 'cash', _uncertain: ['notes: the source was unclear'],
        },
        {
            ...base, _src: 'S1:L008', name: 'Yasmin Fathy', national_id: '30001150109908',
            mobile: '01098765432', governorate: 'Giza', marital_status: 'single',
            visit_date: '18/10/2026', price: '180', section: 'dekhila', follower: 'mohamed',
            source_of_money: 'charity',
        },
        {
            ...base, _src: 'S1:L009', name: 'Heba Salah Eldin', national_id: '29405051209909',
            mobile: '0112 street 9', governorate: 'Alexandria', marital_status: 'single',
            visit_date: '22/10/2026', price: '90', section: 'agamy', follower: 'sara',
            source_of_money: 'cash',
        },
    ].map((record, index) => ({ ...record, _chunkIndex: index + 1 }));
}

function buildImportSeed(today) {
    const lines = importLines();
    const records = importRecords();
    const snapshot = buildEnumSnapshot();
    const pipeline = runPipeline({
        records,
        sourceId: 'S1',
        kind: 'text',
        lines,
        chunkLineIds: lines.map((line) => line.id),
        snapshot,
        today,
        defaults: {},
        requireSection: false,
        ground: true,
    });

    const byIndex = new Map(records.map((record) => [record._chunkIndex, record]));
    const createdAt = daysAgo(3);
    const rows = pipeline.rows.map((row, offset) => {
        const record = byIndex.get(row.chunkIndex) ?? null;
        const extracted = record
            ? Object.fromEntries(Object.entries(record).filter(([key]) => key !== '_chunkIndex'))
            : null;
        return {
            id: `44444444-4444-4444-8444-${String(offset + 1).padStart(12, '0')}`,
            job_id: IMPORT_JOB_ID,
            chunk_id: IMPORT_CHUNK_ID,
            seq: offset + 1,
            src: row.src ?? [],
            extracted,
            cells: row.cells,
            issues: row.issues,
            status: row.status,
            dup: row.dup ?? null,
            removed: false,
            acknowledged: [],
            collapsed: Boolean(row.collapsed),
            version: 1,
            created_at: createdAt,
            updated_at: createdAt,
        };
    });

    const rejects = [
        ...pipeline.rejected.map((row, offset) => ({
            id: `55555555-5555-4555-8555-${String(offset + 1).padStart(12, '0')}`,
            job_id: IMPORT_JOB_ID,
            chunk_id: IMPORT_CHUNK_ID,
            reason: row.reason ?? 'REJECTED',
            raw: row.raw ?? null,
            src: lines,
            created_at: createdAt,
        })),
        ...pipeline.rows.flatMap((row, offset) => (row.unmapped ?? []).map((text) => ({
            id: `55555555-5555-4555-8555-${String(offset + 101).padStart(12, '0')}`,
            job_id: IMPORT_JOB_ID,
            chunk_id: IMPORT_CHUNK_ID,
            reason: 'UNMAPPED',
            raw: text,
            src: { seq: offset + 1 },
            created_at: createdAt,
        }))),
    ];

    // The stray line the model could not map. It stays in the tray so the
    // reviewer can move it into a cell.
    rejects.push({
        id: '55555555-5555-4555-8555-000000000099',
        job_id: IMPORT_JOB_ID,
        chunk_id: IMPORT_CHUNK_ID,
        reason: 'UNMAPPED',
        raw: 'street 9, camp Caesar',
        src: { seq: 1 },
        created_at: createdAt,
    });

    const ready = rows.filter((row) => row.status === 'ready').length;
    const attention = rows.filter((row) => row.status !== 'ready').length;

    return {
        jobs: [{
            id: IMPORT_JOB_ID,
            created_by: DEMO_USER_ID,
            status: 'review',
            section: null,
            config: {
                prompt_ids: {},
                defaults: {},
                enum_snapshot: snapshot,
                inference_mode: 'local',
                provider: null,
                model_chain: [],
                local_models: {
                    profile: { mode: 'single', name: 'LFM3-VL-2B QAD-Q4_0' },
                    config: {},
                    model: { mode: 'single', name: 'LFM3-VL-2B QAD-Q4_0' },
                },
            },
            hints: '',
            counts: { read: lines.length, ready, attention, removed: 0 },
            tokens_in: 0,
            tokens_out: 0,
            token_cap: 0,
            expires_at: '2027-01-01T00:00:00.000Z',
            cancelled_at: null,
            commit_key: null,
            created_at: createdAt,
            updated_at: createdAt,
        }],
        sources: [{
            id: IMPORT_SOURCE_ID,
            job_id: IMPORT_JOB_ID,
            idx: 1,
            kind: 'text',
            name: 'october-intake.pdf',
            mime: 'application/pdf',
            bytes: 48213,
            sha256: 'demo',
            storage_path: null,
            meta: {},
            warnings: [],
            created_at: createdAt,
        }],
        chunks: [{
            id: IMPORT_CHUNK_ID,
            job_id: IMPORT_JOB_ID,
            source_id: IMPORT_SOURCE_ID,
            idx: 1,
            kind: 'text',
            status: 'done',
            payload: { source_id: 'S1', kind: 'text', lines },
            attempts: 1,
            error_code: null,
            lease_until: null,
            truncated: false,
            tokens_in: 0,
            tokens_out: 0,
            created_at: createdAt,
            updated_at: createdAt,
        }],
        rows,
        rejects,
    };
}

/** The complete first-run state. */
export function buildSeedState() {
    const importSeed = buildImportSeed(SEED_NOW.slice(0, 10));
    return {
        version: DEMO_STATE_VERSION,
        seededAt: SEED_NOW,
        patients: buildPatients(),
        users: DEMO_USERS.map((user) => ({ ...user })),
        app_options: optionRows(),
        import_jobs: importSeed.jobs,
        import_sources: importSeed.sources,
        import_chunks: importSeed.chunks,
        import_rows: importSeed.rows,
        import_rejects: importSeed.rejects,
    };
}