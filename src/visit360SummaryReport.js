import { parseDateRobust } from './utils.js';
import {
    computeVisit360FullAudit,
    computeVisit360PeerBenchmark,
    buildUdiseToPlusCodeMap,
    calculateAddressDistanceMeters,
    toYMD,
} from './visit360AuditUtils.js';

const cleanUdise = (u) => {
    const s = String(u ?? '').trim();
    return s.endsWith('.0') ? s.slice(0, -2) : s;
};

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

const round1 = (val) => Math.round((Number(val) || 0) * 10) / 10;

export const getGradeBand = (score) => {
    const s = Number(score) || 0;
    if (s >= 85) return 'Excellent';
    if (s >= 70) return 'Good';
    if (s >= 50) return 'Average';
    return 'Critical';
};

/**
 * Compute transparent 5-pillar Visit 360 Audit Score (0-100), Combined Final Score
 * (70% Audit + 30% Output), grade band, and automatic red flags for a single CC/DEF.
 */
export const scoreCcAuditSummary = ({
    summary,
    peerBenchmark,
    coveragePct = 0,
    outputScore = 0,
    assignedCount = 0,
    jhpmsActiveSchoolDays = 0,
}) => {
    const ccVisitDays360 = summary.ccVisitDays360 || 0;
    const maxPeerDays = peerBenchmark?.maxPeerDays || 0;
    const schoolVisits360 = summary.schoolVisitsCount360 || 0;

    // 1. Field Presence vs Max CC (25 Marks)
    const presenceMarks = maxPeerDays > 0
        ? clamp((ccVisitDays360 / maxPeerDays) * 25, 0, 25)
        : 0;

    // 2. Cross-Portal Integrity & Sync (25 Marks: 15 JHPMS->360 Sync + 10 Submit Timeliness)
    const totalJhpmsChecked = (summary.totalMatchedVisits || 0) + (summary.totalPortalOnlyVisits || 0);
    const baseSync = totalJhpmsChecked > 0
        ? ((summary.totalMatchedVisits || 0) / totalJhpmsChecked) * 15
        : (ccVisitDays360 > 0 ? 15 : 0);
    const fullDayZeroPenalty = (summary.portalVisitZero360DaysCount || 0) * 2;
    const syncMarks = clamp(baseSync - fullDayZeroPenalty, 0, 15);

    const timelyRate = summary.submitAudit?.compliantRatePct;
    const lateWithout360 = summary.submitAudit?.lateWithout360Count || 0;
    const baseSubmit = timelyRate !== null && timelyRate !== undefined
        ? (timelyRate / 100) * 10
        : 0;
    const submitMarks = clamp(baseSubmit - lateWithout360 * 1, 0, 10);
    const integrityMarks = syncMarks + submitMarks;

    // 3. Time & Full-Day Effort Discipline (25 Marks: 10 >=4h Work + 8 <=9:30 In + 7 >1PM)
    const workingDurMarks = ccVisitDays360 > 0
        ? clamp(((ccVisitDays360 - (summary.below4HrWorkingDaysCount || 0)) / ccVisitDays360) * 10, 0, 10)
        : 0;
    const punctualityMarks = summary.firstInOnTimePct !== null && summary.firstInOnTimePct !== undefined
        ? clamp((summary.firstInOnTimePct / 100) * 8, 0, 8)
        : 0;
    const activeDenom = summary.activeDaysCount || ccVisitDays360;
    const continuityMarks = activeDenom > 0
        ? clamp(((activeDenom - (summary.noVisitAfter1PmDaysCount || 0)) / activeDenom) * 7, 0, 7)
        : 0;
    const timeEffortMarks = workingDurMarks + punctualityMarks + continuityMarks;

    // 4. GPS & Check-Out Authenticity (15 Marks: 10 GPS <=1km + 5 Manual Out)
    const gpsMarks = schoolVisits360 > 0
        ? clamp(((schoolVisits360 - (summary.over1KmVisitsCount || 0)) / schoolVisits360) * 10, 0, 10)
        : 0;
    const manualOutMarks = schoolVisits360 > 0
        ? clamp(((schoolVisits360 - (summary.autoOutVisitsCount || 0)) / schoolVisits360) * 5, 0, 5)
        : 0;
    const authenticityMarks = gpsMarks + manualOutMarks;

    // 5. Coverage & EduStat Sync Health (10 Marks: 5 Coverage + 5 EduStat Sync)
    const coverageMarks = clamp((coveragePct / 100) * 5, 0, 5);
    let eduSyncMarks = 0;
    if (jhpmsActiveSchoolDays > 0) {
        eduSyncMarks = clamp(
            ((jhpmsActiveSchoolDays - (summary.jhpmsNoEdustatSchoolDaysCount || 0)) / jhpmsActiveSchoolDays) * 5,
            0,
            5
        );
    } else if (assignedCount > 0) {
        eduSyncMarks = clamp(
            ((assignedCount - (summary.jhpmsNoEdustatSchoolsCount || 0)) / assignedCount) * 5,
            0,
            5
        );
    }
    const coverageSyncMarks = coverageMarks + eduSyncMarks;

    const auditScore = Math.round(clamp(
        presenceMarks + integrityMarks + timeEffortMarks + authenticityMarks + coverageSyncMarks,
        0,
        100
    ));
    const finalScore = Math.round(clamp(auditScore * 0.7 + (Number(outputScore) || 0) * 0.3, 0, 100));
    const grade = getGradeBand(finalScore);

    // Build concise red-flag action summary
    const redFlags = [];
    if ((peerBenchmark?.gapVsMax || 0) >= 10) {
        redFlags.push(`-${peerBenchmark.gapVsMax}d vs Max CC`);
    }
    if ((summary.portalVisitZero360DaysCount || 0) > 0) {
        redFlags.push(`${summary.portalVisitZero360DaysCount}d 0-Punch in 360`);
    }
    if ((summary.totalPortalOnlyVisits || 0) > 0) {
        redFlags.push(`${summary.totalPortalOnlyVisits} JHPMS w/o 360`);
    }
    if ((summary.totalSchoolDays360 || 0) > 0 && (summary.firstInOnTimePct ?? 100) < 50 && (summary.lateFirstInDaysCount || 0) > 0) {
        redFlags.push(`${summary.lateFirstInDaysCount}/${summary.totalSchoolDays360}d Late >9:30`);
    }
    if ((summary.over1KmDaysCount || 0) >= 5) {
        redFlags.push(`${summary.over1KmDaysCount}d GPS >1KM`);
    }
    if ((summary.below4HrWorkingDaysCount || 0) >= 5) {
        redFlags.push(`${summary.below4HrWorkingDaysCount}d <4h Work`);
    }
    if ((summary.noVisitAfter1PmDaysCount || 0) >= 5) {
        redFlags.push(`${summary.noVisitAfter1PmDaysCount}d No Visit >1PM`);
    }
    if ((summary.submitAudit?.lateGapVisitsCount || 0) >= 5) {
        redFlags.push(`${summary.submitAudit.lateGapVisitsCount} Late Submits`);
    }
    if ((summary.autoOutVisitsCount || 0) > 0) {
        redFlags.push(`${summary.autoOutVisitsCount} Auto-Out`);
    }
    if ((summary.jhpmsNoEdustatDaysCount || 0) >= 10) {
        redFlags.push(`${summary.jhpmsNoEdustatDaysCount}d EduStat Gap`);
    }

    return {
        auditScore,
        finalScore,
        grade,
        breakdown: {
            presenceMarks: round1(presenceMarks),
            syncMarks: round1(syncMarks),
            submitMarks: round1(submitMarks),
            integrityMarks: round1(integrityMarks),
            workingDurMarks: round1(workingDurMarks),
            punctualityMarks: round1(punctualityMarks),
            continuityMarks: round1(continuityMarks),
            timeEffortMarks: round1(timeEffortMarks),
            gpsMarks: round1(gpsMarks),
            manualOutMarks: round1(manualOutMarks),
            authenticityMarks: round1(authenticityMarks),
            coverageMarks: round1(coverageMarks),
            eduSyncMarks: round1(eduSyncMarks),
            coverageSyncMarks: round1(coverageSyncMarks),
        },
        redFlags: redFlags.slice(0, 4),
        redFlagsText: redFlags.length > 0 ? redFlags.slice(0, 4).join(' | ') : 'Compliant',
    };
};

/**
 * Build consolidated Visit 360 + Cross-Portal Audit Summary rows across all active
 * filtered CCs/DEFs for the Reports section compare table & Excel workbook.
 */
export const buildVisit360SummaryReport = ({
    filteredSchools = [],
    allSchools = [],
    visits = [],
    visit360 = [],
    jhpmsLab = [],
    edustat = [],
    startDate = '',
    endDate = '',
    ccNameMapping = {},
}) => {
    const resolveCC = (name) => {
        const raw = String(name || '').trim();
        if (!raw) return '';
        return String(ccNameMapping[raw] || raw).trim();
    };

    const inDateWindow = (rawDate) => {
        const d = parseDateRobust(rawDate);
        if (!d || isNaN(d.getTime())) return '';
        const ymd = toYMD(d);
        if (startDate && ymd < startDate) return '';
        if (endDate && ymd > endDate) return '';
        return ymd;
    };

    // 1. Lookup maps built once across the dataset
    const schoolsPool = allSchools.length > 0 ? allSchools : filteredSchools;
    const schoolsMap = {};
    schoolsPool.forEach((s) => {
        const rawU = String(s.udise_code || s.udise || '').trim();
        const cu = cleanUdise(rawU);
        if (rawU) schoolsMap[rawU] = s;
        if (cu) schoolsMap[cu] = s;
    });

    const jhpmsByUdiseMap = {};
    (jhpmsLab || []).forEach((row) => {
        const rawU = String(row.udise || row.udise_code || '').trim();
        const cu = cleanUdise(rawU);
        if (!cu) return;
        if (!jhpmsByUdiseMap[cu]) jhpmsByUdiseMap[cu] = [];
        jhpmsByUdiseMap[cu].push(row);
        if (rawU && rawU !== cu) {
            jhpmsByUdiseMap[rawU] = jhpmsByUdiseMap[cu];
        }
    });

    const edustatByUdiseMap = {};
    (edustat || []).forEach((row) => {
        const rawU = String(row.udise || row.udise_code || '').trim();
        const cu = cleanUdise(rawU);
        if (!cu) return;
        if (!edustatByUdiseMap[cu]) edustatByUdiseMap[cu] = [];
        edustatByUdiseMap[cu].push(row);
        if (rawU && rawU !== cu) {
            edustatByUdiseMap[rawU] = edustatByUdiseMap[cu];
        }
    });

    const udiseToPlusCodeMap = buildUdiseToPlusCodeMap(visit360);

    // 2. Discover active CCs from filteredSchools (respecting Zone/Project/District/Block/CC filters)
    const ccGroups = {};
    (filteredSchools || []).forEach((s) => {
        const rawName = String(s.visitor_name || '').trim();
        if (!rawName || rawName.toLowerCase() === 'unassigned') return;
        const resolvedName = resolveCC(rawName);
        if (!resolvedName) return;
        const key = resolvedName.toLowerCase();

        if (!ccGroups[key]) {
            ccGroups[key] = {
                key,
                ccName: resolvedName,
                rawNames: new Set(),
                assignedSchools: [],
                assignedSchoolUdises: new Set(),
                zones: new Set(),
                districts: new Set(),
                projects: new Set(),
                blocks: new Set(),
                portalVisitsByDate: {},
                records360ByDate: {},
                uniqueVisitSet: new Set(),
                visitedAssignedUdises: new Set(),
            };
        }
        const g = ccGroups[key];
        g.rawNames.add(rawName.toLowerCase());
        g.assignedSchools.push(s);
        const cu = cleanUdise(s.udise_code || s.udise);
        if (cu) g.assignedSchoolUdises.add(cu);
        if (s.zone) g.zones.add(String(s.zone).trim());
        if (s.district) g.districts.add(String(s.district).trim());
        if (s.project_name) g.projects.add(String(s.project_name).trim());
        if (s.block) g.blocks.add(String(s.block).trim());
    });

    // 3. Bucket filtered-period Portal visits & Visit 360 records per CC
    (visits || []).forEach((v) => {
        const rawName = String(v.visitor_name || v.cc_name || v.def_name || '').trim();
        if (!rawName) return;
        const resolved = resolveCC(rawName);
        const key = (resolved || rawName).toLowerCase();
        const g = ccGroups[key];
        if (!g) return;

        const ymd = inDateWindow(v.visit_date);
        if (!ymd) return;

        if (!g.portalVisitsByDate[ymd]) g.portalVisitsByDate[ymd] = [];
        g.portalVisitsByDate[ymd].push(v);

        const cu = cleanUdise(v.udise_code || v.udise);
        if (cu) {
            g.uniqueVisitSet.add(`${cu}_${ymd}`);
            if (g.assignedSchoolUdises.has(cu)) {
                g.visitedAssignedUdises.add(cu);
            }
        }
    });

    (visit360 || []).forEach((row) => {
        const rawName = String(row.staff_name || row.name || '').trim();
        if (!rawName) return;
        const resolved = resolveCC(rawName);
        const key = (resolved || rawName).toLowerCase();
        const g = ccGroups[key];
        if (!g) return;

        const ymd = inDateWindow(row.visit_date);
        if (!ymd) return;

        const normalizedRow = row.visit_date === ymd ? row : { ...row, visit_date: ymd };
        if (!g.records360ByDate[ymd]) g.records360ByDate[ymd] = [];
        g.records360ByDate[ymd].push(normalizedRow);
    });

    // 4. First pass: compute raw output metrics & Visit 360 audits per CC
    const prelimEntries = Object.values(ccGroups).map((g) => {
        const assignedCount = g.assignedSchoolUdises.size;
        const visitedAssignedCount = g.visitedAssignedUdises.size;
        const coveragePct = assignedCount > 0 ? Math.min(100, (visitedAssignedCount / assignedCount) * 100) : 0;
        const totalVisits = g.uniqueVisitSet.size;

        let totalJhpmsClasses = 0;
        const jhpmsSchoolDateSet = new Set();
        let totalEduHours = 0;

        g.assignedSchoolUdises.forEach((cu) => {
            (jhpmsByUdiseMap[cu] || []).forEach((j) => {
                const ymd = inDateWindow(j.date);
                if (!ymd) return;
                totalJhpmsClasses++;
                jhpmsSchoolDateSet.add(`${cu}_${ymd}`);
            });
            (edustatByUdiseMap[cu] || []).forEach((e) => {
                const ymd = inDateWindow(e.date);
                if (!ymd) return;
                totalEduHours += Number(e.hours) || 0;
            });
        });

        const audit = computeVisit360FullAudit({
            cc360RecordsByDate: g.records360ByDate,
            portalVisitsByDate: g.portalVisitsByDate,
            assignedSchoolUdises: g.assignedSchoolUdises,
            jhpmsByUdiseMap,
            edustatByUdiseMap,
            startDate,
            endDate,
            udiseToPlusCodeMap,
            schoolsMap,
            calculateAddressDistanceMeters,
        });

        const peerBenchmark = computeVisit360PeerBenchmark({
            visit360,
            startDate,
            endDate,
            selectedCC: g.ccName,
            ccNameMapping,
        });

        return {
            group: g,
            assignedCount,
            visitedAssignedCount,
            coveragePct,
            totalVisits,
            totalJhpmsClasses,
            jhpmsActiveSchoolDays: jhpmsSchoolDateSet.size,
            totalEduHours,
            audit,
            peerBenchmark,
        };
    });

    // Cohort denominators matching CcDefAnalysis output score weighting
    const maxVisitsCohort = Math.max(...prelimEntries.map((e) => e.totalVisits), 1);
    const maxJhpmsCohort = Math.max(...prelimEntries.map((e) => e.assignedCount * 15), 1);
    const maxEduCohort = Math.max(...prelimEntries.map((e) => e.assignedCount * 30), 1);
    const scoreNorm = (val, max) => (max > 0 ? Math.min(100, (val / max) * 100) : 0);

    // 5. Second pass: calculate Output Composite Score + Audit Score + Combined Final Score
    const rows = prelimEntries.map((e) => {
        const g = e.group;
        const outputScore = Math.round(
            (e.coveragePct * 0.4) +
            (scoreNorm(e.totalVisits, maxVisitsCohort) * 0.35) +
            (scoreNorm(e.totalJhpmsClasses, maxJhpmsCohort) * 0.15) +
            (scoreNorm(e.totalEduHours, maxEduCohort) * 0.1)
        );

        const scoring = scoreCcAuditSummary({
            summary: e.audit.summary,
            peerBenchmark: e.peerBenchmark,
            coveragePct: e.coveragePct,
            outputScore,
            assignedCount: e.assignedCount,
            jhpmsActiveSchoolDays: e.jhpmsActiveSchoolDays,
        });

        const zoneStr = Array.from(g.zones).sort().join(', ') || '-';
        const districtStr = Array.from(g.districts).sort().join(', ') || '-';
        const projectStr = Array.from(g.projects).sort().join(', ') || '-';

        return {
            ccName: g.ccName,
            zone: zoneStr,
            district: districtStr,
            project: projectStr,
            assignedCount: e.assignedCount,
            visitedAssignedCount: e.visitedAssignedCount,
            coveragePct: Math.round(e.coveragePct),
            totalVisits: e.totalVisits,
            totalJhpmsClasses: e.totalJhpmsClasses,
            totalEduHours: round1(e.totalEduHours),
            jhpmsActiveSchoolDays: e.jhpmsActiveSchoolDays,
            outputScore,
            auditScore: scoring.auditScore,
            finalScore: scoring.finalScore,
            grade: scoring.grade,
            scoreBreakdown: scoring.breakdown,
            redFlags: scoring.redFlags,
            redFlagsText: scoring.redFlagsText,
            summary: e.audit.summary,
            peerBenchmark: e.peerBenchmark,
            exceptionRows: e.audit.exceptionRows,
        };
    });

    // Sort highest Final Score first (tie-break by Audit Score -> 360 Visit Days -> Name)
    rows.sort((a, b) =>
        b.finalScore - a.finalScore ||
        b.auditScore - a.auditScore ||
        (b.summary.ccVisitDays360 || 0) - (a.summary.ccVisitDays360 || 0) ||
        a.ccName.localeCompare(b.ccName)
    );

    // Assign rank and flatten combined exception rows across all CCs
    const allExceptions = [];
    rows.forEach((row, idx) => {
        row.rank = idx + 1;
        (row.exceptionRows || []).forEach((ex) => {
            allExceptions.push({
                ccName: row.ccName,
                zone: row.zone,
                district: row.district,
                project: row.project,
                ...ex,
            });
        });
    });

    allExceptions.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || a.ccName.localeCompare(b.ccName));

    // Global Peer Benchmark header info
    const peerHeader = rows.length > 0
        ? rows[0].peerBenchmark
        : computeVisit360PeerBenchmark({ visit360, startDate, endDate, ccNameMapping });

    // Team Totals & Averages
    const n = rows.length;
    const sumField = (fn) => rows.reduce((acc, r) => acc + (Number(fn(r)) || 0), 0);
    const teamTotals = {
        ccCount: n,
        assignedCount: sumField((r) => r.assignedCount),
        visitedAssignedCount: sumField((r) => r.visitedAssignedCount),
        avgCoveragePct: n > 0 ? Math.round(sumField((r) => r.coveragePct) / n) : 0,
        totalVisits: sumField((r) => r.totalVisits),
        activeDaysCount: sumField((r) => r.summary.activeDaysCount),
        totalShiftHours: round1(sumField((r) => r.summary.totalShiftHours)),
        ccVisitDays360: sumField((r) => r.summary.ccVisitDays360),
        schoolVisitDays360: sumField((r) => r.summary.schoolVisitDays360),
        otherOnlyVisitDays360: sumField((r) => r.summary.otherOnlyVisitDays360),
        dayShiftOnlyDays360: sumField((r) => r.summary.dayShiftOnlyDays360),
        totalMatchedVisits: sumField((r) => r.summary.totalMatchedVisits),
        totalPortalOnlyVisits: sumField((r) => r.summary.totalPortalOnlyVisits),
        total360OnlyVisits: sumField((r) => r.summary.total360OnlyVisits),
        portalOnlyDaysCount: sumField((r) => r.summary.portalOnlyDaysCount),
        portalVisitZero360DaysCount: sumField((r) => r.summary.portalVisitZero360DaysCount),
        below4HrDaysCount: sumField((r) => r.summary.below4HrDaysCount),
        below4HrWorkingDaysCount: sumField((r) => r.summary.below4HrWorkingDaysCount),
        lateFirstInDaysCount: sumField((r) => r.summary.lateFirstInDaysCount),
        totalSchoolDays360: sumField((r) => r.summary.totalSchoolDays360),
        noVisitAfter1PmDaysCount: sumField((r) => r.summary.noVisitAfter1PmDaysCount),
        autoOutVisitsCount: sumField((r) => r.summary.autoOutVisitsCount),
        over1KmDaysCount: sumField((r) => r.summary.over1KmDaysCount),
        over1KmVisitsCount: sumField((r) => r.summary.over1KmVisitsCount),
        lateGapVisitsCount: sumField((r) => r.summary.submitAudit?.lateGapVisitsCount),
        lateWithout360Count: sumField((r) => r.summary.submitAudit?.lateWithout360Count),
        jhpmsNoEdustatDaysCount: sumField((r) => r.summary.jhpmsNoEdustatDaysCount),
        jhpmsNoEdustatSchoolDaysCount: sumField((r) => r.summary.jhpmsNoEdustatSchoolDaysCount),
        avgOutputScore: n > 0 ? Math.round(sumField((r) => r.outputScore) / n) : 0,
        avgAuditScore: n > 0 ? Math.round(sumField((r) => r.auditScore) / n) : 0,
        avgFinalScore: n > 0 ? Math.round(sumField((r) => r.finalScore) / n) : 0,
        gradeCounts: {
            Excellent: rows.filter((r) => r.grade === 'Excellent').length,
            Good: rows.filter((r) => r.grade === 'Good').length,
            Average: rows.filter((r) => r.grade === 'Average').length,
            Critical: rows.filter((r) => r.grade === 'Critical').length,
        },
    };

    return {
        rows,
        allExceptions,
        peerHeader,
        teamTotals,
    };
};
