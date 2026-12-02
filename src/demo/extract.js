// The demo extractor.
//
// The real branch runs LFM3-VL-2B in a wllama worker. The demo has no model
// files, so this module reads the chunk's own lines with a small deterministic
// parser and returns the same verdict shape `runChunk` does. The rest of the
// import path — the review pipeline, the rules engine, the commit plan — is the
// real code, so the screen still behaves exactly like the app.

import { GOVERNORATES } from '@import-core/enums.js';

const ARABIC_DIGITS = /[٠-٩]/g;
const ARABIC_TO_WESTERN = {
    '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
    '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

export const demoEngine = {
    ready: true,
    loaded: true,
    async load() {
        return this.info();
    },
    info() {
        return {
            loaded: true,
            build: 'demo',
            model: 'Demo extractor',
            mode: 'demo',
            threads: 1,
            multithread: false,
            vision: true,
            context: 4096,
            contextTrain: null,
            metadata: null,
        };
    },
    async chat() {
        return {
            text: '{}',
            finishReason: 'stop',
            usage: { in: 0, out: 0 },
            timings: null,
        };
    },
    async unload() {},
};

function westernDigits(value) {
    return String(value ?? '').replace(ARABIC_DIGITS, (digit) => ARABIC_TO_WESTERN[digit] ?? digit);
}

function findGovernorate(text) {
    const haystack = text.toLowerCase();
    for (const entry of GOVERNORATES) {
        if (!entry?.value) continue;
        if (haystack.includes(String(entry.value).toLowerCase())) return entry.value;
        if (entry.ar && text.includes(entry.ar)) return entry.value;
    }
    return '';
}

function parseLine(line) {
    // `prepareSources` stores a pooled line as "S1:L001 | the text"; the
    // parser works on the text, not on the citation prefix.
    const text = westernDigits(line.text ?? '').replace(/^S\d+:[^|\s]+\s*\|\s*/, '');
    const nameMatch = /^\s*([\p{L}][\p{L}\s.'’\-]*?)(?=\s+\d|\s*$)/u.exec(text);
    const name = nameMatch ? nameMatch[1].replace(/\s+/g, ' ').trim() : '';

    const nationalId = /\b(\d{14})\b/.exec(text)?.[1]
        ?? /\b(\d{10,13})\b/.exec(text)?.[1]
        ?? '';
    // A 14-digit national id contains 11-digit runs that look like a mobile.
    // Take the id out first so the phone is read from its own field.
    const withoutId = nationalId ? text.replace(nationalId, ' ') : text;
    const mobile = /(?:\+?20[\s-]?)?0?1\d{9}/.exec(withoutId)?.[0] ?? '';
    const date = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/.exec(text)?.[0] ?? '';
    const governorate = findGovernorate(text);

    const withoutKnown = text
        .replace(nationalId, ' ')
        .replace(mobile, ' ')
        .replace(date, ' ')
        .replace(name, ' ');
    const prices = [...withoutKnown.matchAll(/(?:^|\s)(\d{2,5})(?=\s|$)/g)].map((match) => match[1]);
    const price = prices.length > 0 ? prices[prices.length - 1] : '';

    if (!name && !nationalId && !mobile && !date) return null;

    return {
        _src: line.id,
        name,
        national_id: nationalId,
        mobile,
        governorate,
        visit_date: date,
        price,
        notes: [],
        unmapped: [],
        _uncertain: [],
    };
}

function imageRecord() {
    return {
        _src: '',
        name: 'Scanned patient',
        national_id: '',
        mobile: '',
        governorate: '',
        notes: ['Read from a scanned note (demo)'],
        unmapped: [],
        _uncertain: ['notes: the demo extractor does not read images'],
    };
}

export async function extractChunk({ chunk, onLog } = {}) {
    const payload = chunk ?? {};
    const lines = Array.isArray(payload.lines) ? payload.lines : [];
    const isImage = payload.kind === 'image';

    onLog?.({ level: 'info', message: `demo extractor: ${isImage ? '1 image' : `${lines.length} line(s)`}` });

    const documents = [];
    const rejected = [];

    if (isImage) {
        documents.push({ index: 1, raw: '', record: imageRecord() });
    } else {
        lines.forEach((line) => {
            const record = parseLine(line);
            if (!record) {
                rejected.push({
                    index: documents.length + rejected.length + 1,
                    raw: line.text ?? '',
                    error: 'NO_RECORD',
                    lines,
                });
                return;
            }
            documents.push({
                index: documents.length + 1,
                raw: JSON.stringify(record),
                record,
            });
        });
    }

    onLog?.({
        level: 'info',
        message: `demo extractor: ${documents.length} record(s), ${rejected.length} rejected`,
    });

    return {
        status: 'ok',
        documents,
        rejected,
        truncated: false,
        repairs: false,
        usage: { in: 0, out: 0 },
        model: 'Demo extractor',
        cost: 0,
        promptId: null,
    };
}