// The `import-job` Edge Function, running in the browser.
//
// The real function owns the job state machine and writes the review rows; the
// browser only claims a chunk, runs the extractor and submits the result. This
// demo keeps that exact protocol so the wizard, the pump and the review screen
// work unchanged, but the state lives in `localStorage` instead of Postgres.

import { planRow } from '@import-core/commit-plan.js';
import { LIMITS } from '@import-core/limits.js';
import { runPipeline } from '@import-core/pipeline.js';
import { prepareSources, shiftSourceIds } from '@import-core/chunker.js';
import { buildEnumSnapshot, buildSearchText, DEMO_USER } from './seed.js';
import { getState, newId, persistState, table } from './store.js';

const LEASE_SECONDS = 180;
const MAX_ATTEMPTS = 5;

export class DemoJobError extends Error {
    constructor(code, messageKey, status = 400) {
        super(messageKey ?? `importAgent.error.${code}`);
        this.name = 'DemoJobError';
        this.code = code;
        this.messageKey = messageKey ?? `importAgent.error.${code}`;
        this.status = status;
    }
}

function nowIso() {
    return new Date().toISOString();
}

function todayIso() {
    return nowIso().slice(0, 10);
}

function jobById(jobId) {
    return table('import_jobs').find((job) => job.id === jobId) ?? null;
}

function chunksOf(jobId) {
    return table('import_chunks').filter((chunk) => chunk.job_id === jobId);
}

function requireJob(jobId) {
    const job = jobById(jobId);
    if (!job) throw new DemoJobError('NOT_FOUND', 'importAgent.error.LOAD_FAILED', 404);
    return job;
}

/** The progress payload all the pump actions return. */
function progressOf(jobId) {
    const chunks = chunksOf(jobId);
    const progress = {
        total: 0, done: 0, failed: 0, queued: 0, running: 0,
        split: 0, truncated: 0, rate_limited: 0, next_label: null,
    };
    const now = Date.now();
    for (const chunk of chunks) {
        progress.total += 1;
        if (chunk.status === 'done' || chunk.status === 'split') progress.done += 1;
        else if (chunk.status === 'failed') progress.failed += 1;
        else if (chunk.status === 'running') progress.running += 1;
        else progress.queued += 1;
        const expired = chunk.status === 'running' && chunk.lease_until && Date.parse(chunk.lease_until) < now;
        if (progress.next_label === null && (chunk.status === 'queued' || expired)) {
            progress.next_label = `c${chunk.idx}`;
        }
        if (chunk.status === 'split') progress.split += 1;
        if (chunk.truncated) progress.truncated += 1;
    }
    return progress;
}

function statusPayload(job) {
    const progress = progressOf(job.id);
    const banners = [];
    if (job.cancelled_at) banners.push({ code: 'JOB_CANCELLED' });
    if (progress.failed > 0) banners.push({ code: 'CHUNKS_FAILED', params: { count: progress.failed } });
    return {
        ok: true,
        status: job.status,
        done: progress.done,
        total: progress.total,
        failed: progress.failed,
        truncated: progress.truncated,
        next_label: progress.next_label,
        tokens: { in: job.tokens_in ?? 0, out: job.tokens_out ?? 0, cap: job.token_cap ?? null },
        pace_ms: 0,
        banners,
    };
}

function settleToReview(job) {
    const progress = progressOf(job.id);
    if (progress.queued === 0 && progress.running === 0 && job.status === 'extracting' && !job.cancelled_at) {
        job.status = 'review';
        job.updated_at = nowIso();
    }
    return job.status;
}

function invalidate(chunkId) {
    const state = getState();
    state.import_rows = state.import_rows.filter((row) => row.chunk_id !== chunkId);
    state.import_rejects = state.import_rejects.filter((row) => row.chunk_id !== chunkId);
}

function rejectRow(job, chunkId, reason, raw, src) {
    table('import_rejects').push({
        id: newId(),
        job_id: job.id,
        chunk_id: chunkId,
        reason,
        raw,
        src,
        created_at: nowIso(),
    });
}

function linesOfText(text) {
    const normalized = String(text ?? '').replace(/\r\n?/g, '\n');
    const raw = normalized.split('\n');
    if (raw.length > 0 && raw[raw.length - 1] === '') raw.pop();
    return raw.map((line, index) => ({ id: `L${String(index + 1).padStart(3, '0')}`, text: line }));
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function createJob(body) {
    const state = getState();
    const now = nowIso();
    const profile = body.local_profile ?? {};
    const job = {
        id: newId(),
        created_by: DEMO_USER.id,
        status: 'uploaded',
        section: body.section ?? null,
        config: {
            prompt_ids: {},
            defaults: body.defaults ?? {},
            enum_snapshot: buildEnumSnapshot(state.app_options ?? []),
            inference_mode: 'local',
            provider: null,
            model_chain: [],
            local_models: {
                profile,
                config: body.local_config ?? {},
                model: profile?.mode ? { mode: profile.mode, name: profile.name } : {},
            },
        },
        hints: String(body.hints ?? ''),
        counts: { read: 0, ready: 0, attention: 0, removed: 0 },
        tokens_in: 0,
        tokens_out: 0,
        token_cap: 0,
        expires_at: new Date(Date.now() + LIMITS.STAGING_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString(),
        cancelled_at: null,
        commit_key: null,
        commit_result: null,
        created_at: now,
        updated_at: now,
    };
    table('import_jobs').push(job);
    persistState();
    return { ok: true, job_id: job.id, upload_urls: [] };
}

function addSource(body) {
    const job = requireJob(body.job_id);
    if (job.status !== 'uploaded') throw new DemoJobError('JOB_STATE', null, 409);
    const now = nowIso();
    const sources = table('import_sources').filter((source) => source.job_id === job.id);
    const sourceIdx = sources.reduce((max, source) => Math.max(max, source.idx ?? 0), 0) + 1;
    const existingChunks = chunksOf(job.id).length;

    let chunks = Array.isArray(body.chunks) ? body.chunks : null;
    if (!chunks && typeof body.text === 'string') {
        const prepared = prepareSources([{
            kind: 'text',
            layout: 'text',
            name: String(body.name ?? 'Typed text'),
            header: null,
            lines: linesOfText(body.text),
        }], LIMITS);
        chunks = shiftSourceIds(prepared.chunks, sourceIdx);
    }
    if (!chunks || chunks.length === 0) throw new DemoJobError('NO_CHUNKS');

    const source = {
        id: newId(),
        job_id: job.id,
        idx: sourceIdx,
        kind: body.kind ?? 'text',
        name: String(body.name ?? '').slice(0, 200),
        mime: body.mime ?? null,
        bytes: body.bytes ?? null,
        sha256: body.sha256 ?? null,
        storage_path: null,
        meta: {},
        warnings: Array.isArray(body.warnings) ? body.warnings : [],
        created_at: now,
    };
    table('import_sources').push(source);

    chunks.forEach((payload, offset) => {
        table('import_chunks').push({
            id: newId(),
            job_id: job.id,
            source_id: source.id,
            idx: existingChunks + offset + 1,
            kind: payload?.kind ?? body.kind ?? 'text',
            payload,
            status: 'queued',
            attempts: 0,
            error_code: null,
            lease_until: null,
            truncated: false,
            tokens_in: 0,
            tokens_out: 0,
            created_at: now,
            updated_at: now,
        });
    });
    job.updated_at = now;
    persistState();
    return { ok: true, source_id: source.id, chunks: chunks.length };
}

function startJob(body) {
    const job = requireJob(body.job_id);
    if (job.status !== 'uploaded') throw new DemoJobError('JOB_STATE', null, 409);
    if (chunksOf(job.id).length === 0) throw new DemoJobError('NO_CHUNKS');
    job.status = 'extracting';
    job.updated_at = nowIso();
    persistState();
    return { ok: true, status: 'extracting', chunks_total: chunksOf(job.id).length, token_cap: 0 };
}

function localClaim(body) {
    const job = requireJob(body.job_id);
    if (job.status !== 'extracting') {
        if (['review', 'done', 'failed'].includes(job.status)) return { ok: true, done: true, status: job.status };
        return { ok: true, done: true, status: job.status };
    }
    if (job.cancelled_at) return { ok: true, done: true, status: 'cancelled' };

    const now = Date.now();
    const chunks = chunksOf(job.id);
    const claimable = chunks
        .filter((chunk) => chunk.status === 'queued'
            || (chunk.status === 'running' && chunk.lease_until && Date.parse(chunk.lease_until) < now))
        .sort((left, right) => left.idx - right.idx);

    if (claimable.length === 0) {
        if (chunks.some((chunk) => chunk.status === 'running')) {
            return { ok: true, done: false, chunk: null, chunks: [], progress: progressOf(job.id), retry_after_ms: 2000 };
        }
        settleToReview(job);
        persistState();
        return { ok: true, done: true, status: job.status, progress: progressOf(job.id) };
    }

    const chunk = claimable[0];
    chunk.status = 'running';
    chunk.attempts = (chunk.attempts ?? 0) + 1;
    chunk.lease_until = new Date(now + LEASE_SECONDS * 1000).toISOString();
    job.updated_at = nowIso();
    persistState();
    const visible = {
        id: chunk.id,
        idx: chunk.idx,
        payload: chunk.payload,
        source_id: chunk.source_id,
        lease_until: chunk.lease_until,
    };
    return {
        ok: true,
        done: false,
        chunk: visible,
        chunks: [visible],
        progress: progressOf(job.id),
        lease_seconds: LEASE_SECONDS,
        lease_expires_at: chunk.lease_until,
    };
}

function localSubmit(body) {
    const job = requireJob(body.job_id);
    if (job.status !== 'extracting' || job.cancelled_at) throw new DemoJobError('JOB_STATE', null, 409);
    const chunk = chunksOf(job.id).find((entry) => entry.id === body.chunk_id);
    if (!chunk) throw new DemoJobError('NOT_FOUND', null, 404);
    if (chunk.status !== 'running') throw new DemoJobError('CHUNK_NOT_CLAIMED', null, 409);

    const result = body.result;
    if (!result || typeof result !== 'object' || !Array.isArray(result.documents)) {
        throw new DemoJobError('BAD_REQUEST');
    }

    if (result.status === 'failed') {
        chunk.status = 'failed';
        chunk.error_code = result.errorCode ?? 'PROVIDER_ERROR';
        chunk.lease_until = null;
        job.updated_at = nowIso();
        settleToReview(job);
        persistState();
        return { ok: true, status: job.status, progress: progressOf(job.id) };
    }

    const pipelineKind = body.pipeline_kind === 'sheet' || body.pipeline_kind === 'image'
        ? body.pipeline_kind
        : 'text';
    const payload = chunk.payload ?? {};
    const lines = Array.isArray(payload.lines) ? payload.lines : [];
    const lineRecords = lines.map((line) => ({
        id: line.id,
        text: line.text,
        canonical: line.canonical,
    }));
    const records = result.documents.map((doc) => ({ ...doc.record, _chunkIndex: doc.index }));

    const pipeline = runPipeline({
        records,
        sourceId: payload.source_id ?? 'S1',
        kind: pipelineKind === 'sheet' ? 'sheet' : pipelineKind === 'image' ? 'image' : 'text',
        lines: lineRecords,
        chunkLineIds: lineRecords.map((line) => line.id),
        dataLineIds: pipelineKind === 'sheet' ? lineRecords.map((line) => line.id) : null,
        snapshot: job.config?.enum_snapshot ?? {},
        today: todayIso(),
        defaults: job.config?.defaults ?? {},
        requireSection: false,
        ground: pipelineKind !== 'image',
    });

    invalidate(chunk.id);

    const extractedByIndex = new Map(records.map((record) => [
        record._chunkIndex,
        Object.fromEntries(Object.entries(record).filter(([key]) => key !== '_chunkIndex')),
    ]));
    const now = nowIso();
    pipeline.rows.forEach((row, offset) => {
        table('import_rows').push({
            id: newId(),
            job_id: job.id,
            chunk_id: chunk.id,
            seq: offset + 1,
            src: row.src ?? [],
            extracted: extractedByIndex.get(row.chunkIndex) ?? null,
            cells: row.cells,
            issues: row.issues,
            status: row.status,
            dup: row.dup ?? null,
            removed: false,
            acknowledged: [],
            collapsed: Boolean(row.collapsed),
            version: 1,
            created_at: now,
            updated_at: now,
        });
    });

    pipeline.rejected.forEach((row) => {
        rejectRow(job, chunk.id, row.reason ?? 'REJECTED', row.raw ?? null, lineRecords);
    });
    (result.rejected ?? []).forEach((entry) => {
        rejectRow(job, chunk.id, 'PARSE_FAILED', `${entry.error}\n\n${entry.raw}`, lineRecords);
    });
    pipeline.rows.forEach((row, offset) => {
        (row.unmapped ?? []).forEach((text) => {
            rejectRow(job, chunk.id, 'UNMAPPED', text, { seq: offset + 1 });
        });
    });

    chunk.status = 'done';
    chunk.lease_until = null;
    chunk.truncated = Boolean(result.truncated);
    chunk.tokens_in = result.usage?.in ?? 0;
    chunk.tokens_out = result.usage?.out ?? 0;
    chunk.error_code = null;
    job.tokens_in = (job.tokens_in ?? 0) + (result.usage?.in ?? 0);
    job.tokens_out = (job.tokens_out ?? 0) + (result.usage?.out ?? 0);
    job.updated_at = now;
    settleToReview(job);
    persistState();
    return { ok: true, status: job.status, progress: progressOf(job.id) };
}

function localFail(body) {
    const job = requireJob(body.job_id);
    if (job.status !== 'extracting' || job.cancelled_at) throw new DemoJobError('JOB_STATE', null, 409);
    const chunk = chunksOf(job.id).find((entry) => entry.id === body.chunk_id);
    if (!chunk) throw new DemoJobError('NOT_FOUND', null, 404);
    const code = String(body.error_code ?? body.code ?? 'LOCAL_ERROR').slice(0, 64);
    const canRetry = (chunk.attempts ?? 1) < MAX_ATTEMPTS;
    chunk.status = canRetry ? 'queued' : 'failed';
    chunk.error_code = code;
    chunk.lease_until = null;
    job.updated_at = nowIso();
    settleToReview(job);
    persistState();
    return {
        ok: true,
        progress: progressOf(job.id),
        requeued: canRetry,
        retryable: true,
        chunk_status: chunk.status,
    };
}

function localRequeue(body) {
    const job = requireJob(body.job_id);
    const chunk = chunksOf(job.id).find((entry) => entry.id === body.chunk_id);
    if (!chunk) throw new DemoJobError('NOT_FOUND', null, 404);
    const requeued = chunk.status === 'running' || chunk.status === 'queued';
    if (requeued) {
        chunk.status = 'queued';
        chunk.lease_until = null;
        persistState();
    }
    return { ok: true, requeued, chunk_status: chunk.status, progress: progressOf(job.id) };
}

function localHeartbeat(body) {
    const job = requireJob(body.job_id);
    const chunk = chunksOf(job.id).find((entry) => entry.id === body.chunk_id);
    if (!chunk || chunk.status !== 'running') throw new DemoJobError('CHUNK_NOT_CLAIMED', null, 409);
    chunk.lease_until = new Date(Date.now() + LEASE_SECONDS * 1000).toISOString();
    persistState();
    return { ok: true, lease_expires_at: chunk.lease_until };
}

function localRelease(body) {
    const job = requireJob(body.job_id);
    const chunk = chunksOf(job.id).find((entry) => entry.id === body.chunk_id);
    if (!chunk) throw new DemoJobError('NOT_FOUND', null, 404);
    if (chunk.status !== 'running') return { ok: true, released: false };
    chunk.status = 'queued';
    chunk.lease_until = null;
    chunk.attempts = Math.max(0, (chunk.attempts ?? 1) - 1);
    persistState();
    return { ok: true, released: true };
}

function retryChunk(body) {
    const job = requireJob(body.job_id);
    const chunk = chunksOf(job.id).find((entry) => entry.id === body.chunk_id);
    if (!chunk) throw new DemoJobError('NOT_FOUND', null, 404);
    if (chunk.status !== 'failed') throw new DemoJobError('CHUNK_STATE', null, 409);
    invalidate(chunk.id);
    chunk.status = 'queued';
    chunk.attempts = 0;
    chunk.error_code = null;
    chunk.lease_until = null;
    if (job.status === 'review' || job.status === 'failed') job.status = 'extracting';
    job.updated_at = nowIso();
    persistState();
    return { ok: true, status: 'extracting' };
}

function cancelJob(body) {
    const job = requireJob(body.job_id);
    if (job.status === 'done' || job.status === 'cancelled') return { ok: true, status: job.status };
    job.status = 'cancelled';
    job.cancelled_at = nowIso();
    job.updated_at = nowIso();
    persistState();
    return { ok: true, status: 'cancelled' };
}

function addRow(body) {
    const job = requireJob(body.job_id);
    if (job.status !== 'review') throw new DemoJobError('JOB_STATE', null, 409);
    const rows = table('import_rows').filter((row) => row.job_id === job.id);
    const seq = rows.reduce((max, row) => Math.max(max, row.seq ?? 0), 0) + 1;
    const pipeline = runPipeline({
        records: [{}],
        sourceId: 'MANUAL',
        kind: 'text',
        lines: [],
        snapshot: job.config?.enum_snapshot ?? {},
        today: todayIso(),
        defaults: job.config?.defaults ?? {},
        requireSection: false,
        ground: false,
    });
    const row = pipeline.rows[0];
    const now = nowIso();
    const inserted = {
        id: newId(),
        job_id: job.id,
        chunk_id: null,
        seq,
        src: [],
        extracted: null,
        cells: row.cells,
        issues: row.issues,
        status: row.status,
        dup: null,
        removed: false,
        acknowledged: [],
        collapsed: false,
        version: 1,
        created_at: now,
        updated_at: now,
    };
    table('import_rows').push(inserted);
    persistState();
    return { ok: true, row: inserted };
}

function commitJob(body) {
    const job = requireJob(body.job_id);
    if (job.status !== 'review') throw new DemoJobError('JOB_STATE', null, 409);
    const commitKey = String(body.commit_key ?? '');
    if (job.commit_key && job.commit_key === commitKey && job.commit_result) {
        return { ok: true, job_id: job.id, ...job.commit_result, idempotent: true };
    }

    const state = getState();
    const patients = state.patients;
    const rows = table('import_rows')
        .filter((row) => row.job_id === job.id)
        .sort((left, right) => (left.seq ?? 0) - (right.seq ?? 0));
    if (rows.length === 0) throw new DemoJobError('NO_CHUNKS');

    const now = nowIso();
    let created = 0;
    let filled = 0;
    let skipped = 0;

    for (const row of rows) {
        const entry = planRow(row);
        if (entry.action === 'skip') {
            skipped += 1;
            continue;
        }
        if (entry.action === 'fill') {
            const target = patients.find((patient) => patient.national_id === entry.target_national_id);
            if (!target) {
                skipped += 1;
                continue;
            }
            for (const [column, value] of Object.entries(entry.fill ?? {})) {
                const current = target[column];
                const empty = current === null || current === undefined || current === ''
                    || (Array.isArray(current) && current.length === 0);
                if (empty) target[column] = value;
            }
            target.updated_at = now;
            target.search_text = buildSearchText(target);
            filled += 1;
            continue;
        }

        const nationalId = entry.values?.national_id ?? '';
        if (nationalId && patients.some((patient) => patient.national_id === nationalId)) {
            skipped += 1;
            continue;
        }
        const values = entry.values ?? {};
        const patient = {
            ...values,
            id: newId(),
            record_type: 'patient',
            is_completed: false,
            user_id: job.created_by,
            registered_by_name: DEMO_USER.name,
            import_batch_id: job.id,
            notes: Array.isArray(values.notes) ? values.notes : [],
            attachments: [],
            created_at: now,
            updated_at: now,
        };
        patient.search_text = buildSearchText(patient);
        patients.push(patient);
        created += 1;
    }

    const result = { created, filled, skipped };
    job.status = 'committed';
    job.commit_key = commitKey;
    job.commit_result = result;
    job.updated_at = now;
    persistState();
    return { ok: true, job_id: job.id, ...result, idempotent: false };
}

// ---------------------------------------------------------------------------
// Dispatch
// ---------------------------------------------------------------------------

export async function invokeImportJob(body = {}) {
    switch (body.action) {
        case 'create': return createJob(body);
        case 'add_source': return addSource(body);
        case 'start': return startJob(body);
        case 'status': return statusPayload(requireJob(body.job_id));
        case 'local_claim': return localClaim(body);
        case 'local_submit': return localSubmit(body);
        case 'local_fail': return localFail(body);
        case 'local_requeue': return localRequeue(body);
        case 'local_heartbeat': return localHeartbeat(body);
        case 'local_release': return localRelease(body);
        case 'retry_chunk': return retryChunk(body);
        case 'cancel': return cancelJob(body);
        case 'add_row': return addRow(body);
        case 'commit': return commitJob(body);
        case 'enabled': return { ok: true, enabled: true, engine: 'local', local_enabled: true };
        default: throw new DemoJobError('BAD_REQUEST');
    }
}