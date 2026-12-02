// The few SQL aggregates the app asks for, computed from the seeded rows.
//
// The real deployment runs these as Postgres functions so section RLS still
// applies. The demo has one Super Admin and no RLS, so the same shapes are
// built in JavaScript.

import { getState } from './store.js';

function emptyStats() {
    return { total: 0, completed: 0, pending: 0, sections: {}, sources: {} };
}

function buildStats(patients) {
    const stats = emptyStats();
    for (const patient of patients) {
        stats.total += 1;
        if (patient.is_completed) stats.completed += 1;
        else stats.pending += 1;
        if (patient.section) stats.sections[patient.section] = (stats.sections[patient.section] || 0) + 1;
        if (patient.source_of_money) {
            stats.sources[patient.source_of_money] = (stats.sources[patient.source_of_money] || 0) + 1;
        }
    }
    return stats;
}

function buildPrice(patients) {
    const sectionTotals = {};
    const sourceTotals = {};
    let grandTotal = 0;
    for (const patient of patients) {
        const price = Number.parseFloat(patient.price) || 0;
        grandTotal += price;
        if (patient.section) {
            const entry = sectionTotals[patient.section] ?? { total: 0, count: 0 };
            entry.total += price;
            entry.count += 1;
            sectionTotals[patient.section] = entry;
        }
        if (patient.source_of_money) {
            const entry = sourceTotals[patient.source_of_money] ?? { total: 0, count: 0 };
            entry.total += price;
            entry.count += 1;
            sourceTotals[patient.source_of_money] = entry;
        }
    }
    return { sectionTotals, sourceTotals, grandTotal, totalPatients: patients.length };
}

function recentPatients(patients, limit) {
    return [...patients]
        .sort((left, right) => String(right.created_at ?? '').localeCompare(String(left.created_at ?? '')))
        .slice(0, Math.max(0, Number(limit) || 0))
        .map((patient) => ({
            id: patient.id,
            name: patient.name,
            problem: patient.problem,
            is_completed: patient.is_completed,
            visit_date: patient.visit_date,
            section: patient.section,
            registered_by_name: patient.registered_by_name,
            user_name: patient.registered_by_name || 'Unknown',
        }));
}

export function runRpc(name, params = {}) {
    const state = getState();
    const patients = state.patients ?? [];

    switch (name) {
        case 'dashboard_overview': {
            return {
                stats: buildStats(patients),
                price: buildPrice(patients),
                recent: recentPatients(patients, params.p_recent_limit ?? 5),
            };
        }
        case 'dashboard_stats':
            return buildStats(patients);
        case 'price_stats':
            return buildPrice(patients);
        case 'existing_national_ids': {
            const wanted = new Set((params.ids ?? []).map((id) => String(id)));
            return [...new Set(patients
                .map((patient) => String(patient.national_id ?? ''))
                .filter((nationalId) => nationalId && wanted.has(nationalId)))];
        }
        default:
            throw new Error(`The demo has no RPC named "${name}".`);
    }
}