import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { OpenLocationCode } from 'open-location-code';
import {
    parseDateRobust,
    formatDate,
    getMonthsInRange,
    exportToExcel,
    exportMultiSheetToExcel
} from '../utils';
import { schoolnetLogoBase64 } from './logoBase64';

// ─── Utility Helpers ──────────────────────────────────────────────────────────
const cleanUdise = (val) => {
    const s = String(val ?? '').trim();
    return s.endsWith('.0') ? s.slice(0, -2) : s;
};

const toYYYYMMDD = (dateInput) => {
    if (!dateInput) return null;
    const d = parseDateRobust(dateInput);
    if (!d || isNaN(d.getTime())) return null;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

const shiftMonthsYYYYMMDD = (baseDate, deltaMonths, setFirstDay = false) => {
    const d = new Date(baseDate.getTime());
    d.setMonth(d.getMonth() + deltaMonths);
    if (setFirstDay) d.setDate(1);
    return toYYYYMMDD(d);
};

const getValCI = (row, keyMatch) => {
    if (!row) return null;
    const lower = keyMatch.toLowerCase();
    const key = Object.keys(row).find(k => k.toLowerCase().includes(lower));
    return key ? row[key] : null;
};

const normalizeManpower = (raw) => {
    const u = String(raw || '').trim().toUpperCase();
    if (!u || u.includes('WORKING') || u.includes('ACTIVE')) return 'Active';
    return 'Vacant';
};

const parseTimeToMins = (tStr) => {
    if (!tStr) return null;
    const num = Number(tStr);
    if (!isNaN(num) && num > 0 && num < 1) return num * 24 * 60;
    const m = String(tStr).trim().toUpperCase().match(/(\d+):(\d+)(?::(\d+))?\s*(AM|PM)?/);
    if (!m) return null;
    let h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    const sec = m[3] ? parseInt(m[3], 10) : 0;
    if (m[4] === 'PM' && h < 12) h += 12;
    if (m[4] === 'AM' && h === 12) h = 0;
    return h * 60 + min + sec / 60;
};

const olc = new OpenLocationCode();
const OLC_REGEX = /([2-9C-VX-Zc-vx-z]{2,8}\+[2-9C-VX-Zc-vx-z]{2,})/i;

const getGpsDistMeters = (inAddr, outAddr, udise, fallbackMap) => {
    const mIn = inAddr ? String(inAddr).match(OLC_REGEX) : null;
    const mOut = outAddr ? String(outAddr).match(OLC_REGEX) : null;
    let cIn = mIn ? mIn[1].toUpperCase() : null;
    let cOut = mOut ? mOut[1].toUpperCase() : null;
    const fb = fallbackMap[cleanUdise(udise)] || null;
    if (!cIn && cOut) cIn = fb || cOut;
    else if (cIn && !cOut) cOut = fb || cIn;
    else if (!cIn && !cOut) return null;
    try {
        const fIn = cIn.indexOf('+') < 8 ? olc.recoverNearest(cIn, 24.25, 86.80) : cIn;
        const fOut = cOut.indexOf('+') < 8 ? olc.recoverNearest(cOut, 24.25, 86.80) : cOut;
        const dIn = olc.decode(fIn);
        const dOut = olc.decode(fOut);
        const R = 6371000;
        const dLat = (dOut.latitudeCenter - dIn.latitudeCenter) * Math.PI / 180;
        const dLon = (dOut.longitudeCenter - dIn.longitudeCenter) * Math.PI / 180;
        const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(dIn.latitudeCenter * Math.PI / 180) * Math.cos(dOut.latitudeCenter * Math.PI / 180) *
            Math.sin(dLon / 2) ** 2;
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    } catch {
        return null;
    }
};

const getGradeMeta = (score) => {
    if (score >= 90) return { grade: 'A+', tag: 'Role Model', color: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800' };
    if (score >= 75) return { grade: 'A', tag: 'Strong Performer', color: 'bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800' };
    if (score >= 55) return { grade: 'B', tag: 'Needs Improvement', color: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800' };
    return { grade: 'C', tag: 'Action / PIP', color: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800' };
};

const buildDynamicSubBuckets = (fromStr, toStr) => {
    const start = parseDateRobust(fromStr);
    const end = parseDateRobust(toStr);
    if (!start || !end || start > end) return [];

    const totalDays = Math.max(1, Math.round((end - start) / 86400000) + 1);
    const buckets = [];

    // Use calendar months when range >= 35 days, otherwise 7-day weekly slices
    if (totalDays >= 35) {
        let cursor = new Date(start.getFullYear(), start.getMonth(), 1);
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        while (cursor <= end) {
            const yr = cursor.getFullYear();
            const mo = cursor.getMonth();
            const mStart = new Date(yr, mo, 1);
            const mEnd = new Date(yr, mo + 1, 0);
            const effStart = mStart < start ? start : mStart;
            const effEnd = mEnd > end ? end : mEnd;
            buckets.push({
                key: `${yr}-${String(mo + 1).padStart(2, '0')}`,
                label: `${monthNames[mo]} '${String(yr).slice(-2)}`,
                start: toYYYYMMDD(effStart),
                end: toYYYYMMDD(effEnd),
                days: Math.max(1, Math.round((effEnd - effStart) / 86400000) + 1)
            });
            cursor = new Date(yr, mo + 1, 1);
        }
    } else {
        let cur = new Date(start.getTime());
        let wkIdx = 1;
        while (cur <= end) {
            const wEnd = new Date(cur.getTime() + 6 * 86400000);
            const effEnd = wEnd > end ? end : wEnd;
            buckets.push({
                key: `W${wkIdx}`,
                label: `Wk ${wkIdx} (${formatDate(cur).slice(0, 5)})`,
                start: toYYYYMMDD(cur),
                end: toYYYYMMDD(effEnd),
                days: Math.max(1, Math.round((effEnd - cur) / 86400000) + 1)
            });
            cur = new Date(effEnd.getTime() + 86400000);
            wkIdx++;
        }
    }
    return buckets;
};

// ─── Main Component ───────────────────────────────────────────────────────────
export default function CcQualityAppraisal({
    schools = [],
    visits = [],
    jhpmsLab = [],
    edustat = [],
    edustatMaster = [],
    manpower = [],
    visit360 = [],
    startDate: globalStartDate,
    endDate: globalEndDate,
    selZones = [],
    selProjects = [],
    selDistricts = [],
    selBlocks = [],
    selCCs = [],
    selSchools = [],
    ccNameMapping = {},
    onNavigateToSchool,
    onDrillDown,
    onRegisterExport
}) {
    // Dedicated manual From & To Date controls (defaults to 90-day window ending at today or globalEndDate)
    const [fromDate, setFromDate] = useState(() => {
        const anchor = parseDateRobust(globalEndDate) || new Date();
        return shiftMonthsYYYYMMDD(anchor, -3, true);
    });
    const [toDate, setToDate] = useState(() => {
        return toYYYYMMDD(parseDateRobust(globalEndDate) || new Date());
    });

    const [activeView, setActiveView] = useState('matrix'); // matrix | dossier
    const [selectedCC, setSelectedCC] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [gradeFilter, setGradeFilter] = useState('all'); // all | A+ | A | B | C
    const [sortBy, setSortBy] = useState('appraisal_desc'); // appraisal_desc | appraisal_asc | quality_desc | coverage_asc | blind_desc
    const [exportingPPTX, setExportingPPTX] = useState(false);

    const resolveCC = useCallback((name) => {
        const raw = String(name || '').trim();
        return raw ? (ccNameMapping[raw] || raw) : 'Unassigned';
    }, [ccNameMapping]);

    // Quick Date Range Presets (Manual From/To updates instantly)
    const applyPreset = (preset) => {
        const today = new Date();
        if (preset === 'sync_global' && globalStartDate && globalEndDate) {
            setFromDate(globalStartDate);
            setToDate(globalEndDate);
        } else if (preset === 'last_3_complete') {
            const firstCurr = new Date(today.getFullYear(), today.getMonth(), 1);
            const endPrev = new Date(firstCurr.getTime() - 86400000);
            const start3 = new Date(endPrev.getFullYear(), endPrev.getMonth() - 2, 1);
            setFromDate(toYYYYMMDD(start3));
            setToDate(toYYYYMMDD(endPrev));
        } else if (preset === 'last_90') {
            setFromDate(toYYYYMMDD(new Date(today.getTime() - 89 * 86400000)));
            setToDate(toYYYYMMDD(today));
        } else if (preset === 'last_60') {
            setFromDate(toYYYYMMDD(new Date(today.getTime() - 59 * 86400000)));
            setToDate(toYYYYMMDD(today));
        } else if (preset === 'last_30') {
            setFromDate(toYYYYMMDD(new Date(today.getTime() - 29 * 86400000)));
            setToDate(toYYYYMMDD(today));
        }
    };

    const dateValid = Boolean(fromDate && toDate && fromDate <= toDate);

    // ─── STEP 1: Scope & Dynamic Sub-Buckets ──────────────────────────────────
    const scope = useMemo(() => {
        let fSchools = schools || [];
        if (selZones?.length) fSchools = fSchools.filter(s => selZones.includes(s.zone));
        if (selProjects?.length) fSchools = fSchools.filter(s => selProjects.includes(s.project_name));
        if (selDistricts?.length) fSchools = fSchools.filter(s => selDistricts.includes(s.district));
        if (selBlocks?.length) fSchools = fSchools.filter(s => selBlocks.includes(s.block));
        if (selCCs?.length) {
            fSchools = fSchools.filter(s => {
                const raw = String(s.visitor_name || '').trim();
                const res = ccNameMapping[raw] || raw;
                return selCCs.includes(res) || selCCs.includes(raw);
            });
        }
        if (selSchools?.length) fSchools = fSchools.filter(s => selSchools.includes(s.school_name || s.school));

        const allowedUdises = new Set();
        const schoolByUdise = {};
        fSchools.forEach(s => {
            const u = cleanUdise(s.udise_code || s.udise);
            if (u) {
                allowedUdises.add(u);
                schoolByUdise[u] = s;
            }
        });

        const fullCCSchools = {};
        const fullSchoolMap = {};
        (schools || []).forEach(s => {
            const u = cleanUdise(s.udise_code || s.udise);
            const cc = resolveCC(s.visitor_name);
            if (u) {
                fullSchoolMap[u] = s;
                if (!fullCCSchools[cc]) fullCCSchools[cc] = new Set();
                fullCCSchools[cc].add(u);
            }
        });

        const buckets = dateValid ? buildDynamicSubBuckets(fromDate, toDate) : [];
        const startD = parseDateRobust(fromDate);
        const endD = parseDateRobust(toDate);
        const rangeDays = startD && endD ? Math.max(1, Math.round((endD - startD) / 86400000) + 1) : 30;
        const months = getMonthsInRange(startD || new Date(), endD || new Date());

        return {
            fSchools,
            allowedUdises,
            schoolByUdise,
            fullCCSchools,
            fullSchoolMap,
            buckets,
            rangeDays,
            months,
            baselineDate: endD || new Date()
        };
    }, [schools, selZones, selProjects, selDistricts, selBlocks, selCCs, selSchools, ccNameMapping, resolveCC, fromDate, toDate, dateValid]);

    // ─── STEP 2: Single-Pass Indexing for Selected From–To Range ─────────────
    const appraisalData = useMemo(() => {
        if (!dateValid) return { rows: [], summary: null };
        const { fSchools, allowedUdises, schoolByUdise, fullCCSchools, fullSchoolMap, buckets, rangeDays, months, baselineDate } = scope;

        // 2a. Pre-index JHPMS & EduStat by UDISE for 10-day Pre/Post Impact + Period Totals
        const jhpmsByUdise = {};
        const jhpmsDatesByUdise = {};
        (jhpmsLab || []).forEach(j => {
            const u = cleanUdise(j.udise || j.udise_code || getValCI(j, 'udise'));
            if (!u || !allowedUdises.has(u)) return;
            const dStr = toYYYYMMDD(j.date || getValCI(j, 'date'));
            if (!dStr) return;
            const labType = String(j.labType || j.lab_type || getValCI(j, 'lab') || '').toUpperCase();
            const subject = String(j.subject || getValCI(j, 'sub') || '').toUpperCase();
            const isMis = subject.split(/[^A-Z0-9]+/).includes('MIS');
            const isIct = !isMis && labType.includes('ICT') && subject.includes('COMPUTER');
            const isSmart = !isMis && labType.includes('SMART');

            if (!jhpmsByUdise[u]) jhpmsByUdise[u] = [];
            jhpmsByUdise[u].push({ dateStr: dStr, ts: parseDateRobust(dStr).getTime(), isMis, isIct, isSmart });
            if (dStr >= fromDate && dStr <= toDate && (isIct || isSmart)) {
                if (!jhpmsDatesByUdise[u]) jhpmsDatesByUdise[u] = new Set();
                jhpmsDatesByUdise[u].add(dStr);
            }
        });

        const edustatByUdise = {};
        const serialActiveHours = {};
        (edustat || []).forEach(e => {
            const u = cleanUdise(e.udise || e.udise_code || getValCI(e, 'udise'));
            if (!u || !allowedUdises.has(u)) return;
            const dStr = toYYYYMMDD(e.date || getValCI(e, 'date'));
            if (!dStr) return;
            const hrs = Number(e.hours) || 0;
            const ser = String(e.serial || '').trim();
            if (!edustatByUdise[u]) edustatByUdise[u] = [];
            edustatByUdise[u].push({ dateStr: dStr, ts: parseDateRobust(dStr).getTime(), hrs });
            if (dStr >= fromDate && dStr <= toDate && ser) {
                serialActiveHours[ser] = (serialActiveHours[ser] || 0) + hrs;
            }
        });

        const masterByUdise = {};
        (edustatMaster || []).forEach(m => {
            const u = cleanUdise(m.udise || m.udise_code);
            if (!u || !allowedUdises.has(u)) return;
            if (!masterByUdise[u]) masterByUdise[u] = [];
            masterByUdise[u].push(m);
        });

        const manpowerByUdise = {};
        (manpower || []).forEach(m => {
            const u = cleanUdise(m.udise || m.udise_code || getValCI(m, 'udise'));
            if (!u || !allowedUdises.has(u)) return;
            const norm = normalizeManpower(m.status || m.working_status || getValCI(m, 'status'));
            const instName = String(m.instructorName || m.instructor_name || m.instructor || getValCI(m, 'instructor') || '').trim();
            const statusDate = toYYYYMMDD(m.statusDate || m.joiningDate || getValCI(m, 'date'));
            if (!manpowerByUdise[u] || norm === 'Active') {
                manpowerByUdise[u] = { norm, instName, statusDate };
            }
        });

        // 2b. Visit 360 indexing inside [fromDate .. toDate]
        const udisePlusFallback = {};
        const v360SchoolKeys = new Set();
        const v360ByCC = {};
        let has360InPeriod = false;

        (visit360 || []).forEach(r => {
            const u = cleanUdise(r.udise_code);
            if (u && !udisePlusFallback[u]) {
                const mIn = r.in_address ? String(r.in_address).match(OLC_REGEX) : null;
                const mOut = r.out_address ? String(r.out_address).match(OLC_REGEX) : null;
                if (mIn) udisePlusFallback[u] = mIn[1];
                else if (mOut) udisePlusFallback[u] = mOut[1];
            }
            const dStr = toYYYYMMDD(r.visit_date);
            if (!dStr || dStr < fromDate || dStr > toDate) return;
            has360InPeriod = true;

            const cc = resolveCC(r.staff_name);
            if (!v360ByCC[cc]) v360ByCC[cc] = { shiftDays: 0, shiftHours: 0, schoolVisits: 0, stayMinsSum: 0, stayCount: 0, quickBounces: 0, gpsAlerts: 0 };
            const vType = String(r.visit_type || '').toLowerCase();

            if (vType.includes('day')) {
                v360ByCC[cc].shiftDays++;
                v360ByCC[cc].shiftHours += Number(r.duration) || 0;
            } else if (vType.includes('school')) {
                v360ByCC[cc].schoolVisits++;
                if (u) v360SchoolKeys.add(`${cc}__${dStr}__${u}`);
                let mins = (Number(r.duration) || 0) * 60;
                if (mins === 0 && r.in_time && r.out_time) {
                    const iM = parseTimeToMins(r.in_time);
                    const oM = parseTimeToMins(r.out_time);
                    if (iM !== null && oM !== null && oM >= iM) mins = oM - iM;
                }
                if (mins > 0) {
                    v360ByCC[cc].stayMinsSum += mins;
                    v360ByCC[cc].stayCount++;
                    if (mins < 15) v360ByCC[cc].quickBounces++;
                }
                const dist = getGpsDistMeters(r.in_address, r.out_address, u, udisePlusFallback);
                if (dist !== null && dist >= 5000) v360ByCC[cc].gpsAlerts++;
            }
        });

        // 2c. Visits indexing (All-time last visit + Active range + Compliance + By CC)
        const allTimeLastVisit = {};
        const schoolIctVisitDates = {};
        const ccVisitsList = [];
        const ccComplianceMap = {};

        (visits || []).forEach(v => {
            const u = cleanUdise(v.udise_code || v.udise);
            if (!u) return;
            const dStr = toYYYYMMDD(v.visit_date);
            if (!dStr) return;

            if (allowedUdises.has(u) && (!allTimeLastVisit[u] || dStr > allTimeLastVisit[u])) {
                allTimeLastVisit[u] = dStr;
            }
            if (dStr < fromDate || dStr > toDate) return;

            const rawType = String(v.visit_type || '').toLowerCase();
            const isIct = rawType.includes('ict');
            const isSmart = rawType.includes('smart');
            const cc = resolveCC(v.visitor_name || v.cc_name || v.def_name || schoolByUdise[u]?.visitor_name);

            if (allowedUdises.has(u) && isIct) {
                if (!schoolIctVisitDates[u]) schoolIctVisitDates[u] = new Set();
                schoolIctVisitDates[u].add(dStr);
            }

            if (allowedUdises.has(u) || (selCCs?.length && selCCs.some(c => resolveCC(c) === cc))) {
                ccVisitsList.push({ ...v, _udise: u, _dateStr: dStr, _ts: parseDateRobust(dStr).getTime(), _cc: cc, _isIct: isIct, _isSmart: isSmart });
                if (!ccComplianceMap[cc]) ccComplianceMap[cc] = {};
                const ck = `${dStr}__${u}`;
                if (!ccComplianceMap[cc][ck]) ccComplianceMap[cc][ck] = { hasSmart: false, hasICT: false, udise: u, date: dStr };
                if (isSmart) ccComplianceMap[cc][ck].hasSmart = true;
                if (isIct) ccComplianceMap[cc][ck].hasICT = true;
            }
        });

        // 2d. Group Assigned Schools per CC
        const ccMap = {};
        fSchools.forEach(s => {
            const u = cleanUdise(s.udise_code || s.udise);
            const cc = resolveCC(s.visitor_name);
            if (!ccMap[cc]) {
                ccMap[cc] = { cc, districts: new Set(), projects: new Set(), schools: [], udiseSet: new Set() };
            }
            ccMap[cc].schools.push(s);
            if (u) ccMap[cc].udiseSet.add(u);
            if (s.district) ccMap[cc].districts.add(s.district);
            if (s.project_name) ccMap[cc].projects.add(s.project_name);
        });

        // 2e. Build Deep Metrics, Quality, Achievements, Gaps, and Improvement Plan per CC
        const ccRows = Object.values(ccMap).map(group => {
            const { cc, schools: assignedSchools, udiseSet } = group;
            const nSch = Math.max(1, assignedSchools.length);
            const myVisits = ccVisitsList.filter(v => v._cc === cc);
            const masterOwnerSet = fullCCSchools[cc] || udiseSet;

            // Monthly/Period sub-buckets tracking
            const bucketStats = buckets.map(b => ({
                key: b.key,
                label: b.label,
                start: b.start,
                end: b.end,
                days: b.days,
                uniqueVisitsSet: new Set(),
                visitedSchoolsSet: new Set(),
                ictClasses: 0,
                smartClasses: 0,
                misClasses: 0,
                eduHours: 0,
                visitsCount: 0,
                coveragePct: 0,
                targetPct: 0
            }));

            let periodTotalIct = 0, periodTotalSmart = 0, periodTotalMis = 0, periodTotalEdu = 0;
            let workingStaff = 0, vacant30Count = 0;
            let devInstalled = 0, devNotInstalled = 0, devSynced = 0, lockedLabs = 0;
            const visitedAssignedSet = new Set();
            const schoolHealthScores = [];

            assignedSchools.forEach(s => {
                const u = cleanUdise(s.udise_code || s.udise);
                if (schoolIctVisitDates[u]?.size > 0) visitedAssignedSet.add(u);

                const mp = manpowerByUdise[u] || { norm: 'Vacant', instName: '—', statusDate: null };
                if (mp.norm === 'Active') workingStaff++;
                else {
                    const sd = mp.statusDate ? parseDateRobust(mp.statusDate) : null;
                    if (sd && ((baselineDate - sd) / 86400000) > 30) vacant30Count++;
                }

                const devs = masterByUdise[u] || [];
                devs.forEach(d => {
                    if (String(d.installed || '').toUpperCase() === 'YES') {
                        devInstalled++;
                        if ((serialActiveHours[String(d.serial || '').trim()] || 0) > 0) devSynced++;
                    } else {
                        devNotInstalled++;
                    }
                });

                let schIct = 0, schSmart = 0, schEdu = 0;
                (jhpmsByUdise[u] || []).forEach(j => {
                    if (j.dateStr < fromDate || j.dateStr > toDate) return;
                    if (j.isMis) periodTotalMis++;
                    else if (j.isIct) { periodTotalIct++; schIct++; }
                    else if (j.isSmart) { periodTotalSmart++; schSmart++; }

                    const bIdx = bucketStats.findIndex(b => j.dateStr >= b.start && j.dateStr <= b.end);
                    if (bIdx >= 0) {
                        if (j.isMis) bucketStats[bIdx].misClasses++;
                        else if (j.isIct) bucketStats[bIdx].ictClasses++;
                        else if (j.isSmart) bucketStats[bIdx].smartClasses++;
                    }
                });

                (edustatByUdise[u] || []).forEach(e => {
                    if (e.dateStr < fromDate || e.dateStr > toDate) return;
                    periodTotalEdu += e.hrs;
                    schEdu += e.hrs;
                    const bIdx = bucketStats.findIndex(b => e.dateStr >= b.start && e.dateStr <= b.end);
                    if (bIdx >= 0) bucketStats[bIdx].eduHours += e.hrs;
                });

                if (mp.norm === 'Active' && schEdu === 0) lockedLabs++;

                // Approx school health score for "Star Schools Created" count
                const schVis = schoolIctVisitDates[u]?.size || 0;
                const schTarget = (s.monthly_target || 1) * months;
                const approxHealth = Math.min(100,
                    (mp.norm === 'Active' ? 25 : 0) +
                    Math.min(25, (schVis / Math.max(1, schTarget)) * 25) +
                    Math.min(25, ((schIct + schSmart) / Math.max(1, rangeDays * 0.8)) * 25) +
                    Math.min(25, (schEdu / Math.max(1, rangeDays * 0.6)) * 25)
                );
                schoolHealthScores.push(approxHealth);
            });

            // Visit spread, Assigned vs External, Repeat Skew, Impact Evaluation (10d Pre vs Post)
            const assignedVisitDatesBySchool = {};
            const assignedUniqueKeys = new Set();
            const otherUniqueKeys = new Set();
            const evaluatedVisits = [];
            const seenVisitImpactKey = new Set();

            myVisits.forEach(v => {
                const u = v._udise;
                const key = `${u}__${v._dateStr}`;

                // Bucket assignment
                const bIdx = bucketStats.findIndex(b => v._dateStr >= b.start && v._dateStr <= b.end);
                if (bIdx >= 0 && masterOwnerSet.has(u)) {
                    bucketStats[bIdx].uniqueVisitsSet.add(key);
                    bucketStats[bIdx].visitedSchoolsSet.add(u);
                }

                if (masterOwnerSet.has(u)) {
                    assignedUniqueKeys.add(key);
                    if (!assignedVisitDatesBySchool[u]) assignedVisitDatesBySchool[u] = new Set();
                    assignedVisitDatesBySchool[u].add(v._dateStr);
                } else {
                    otherUniqueKeys.add(key);
                }

                // Deduplicate impact per (udise, date)
                if (!seenVisitImpactKey.has(key) && masterOwnerSet.has(u)) {
                    seenVisitImpactKey.add(key);
                    const preStart = v._ts - 11 * 86400000;
                    const preEnd = v._ts - 86400000;
                    const postStart = v._ts + 86400000;
                    const postEnd = v._ts + 11 * 86400000;

                    const sEdu = edustatByUdise[u] || [];
                    const preE = sEdu.filter(e => e.ts >= preStart && e.ts <= preEnd);
                    const postE = sEdu.filter(e => e.ts >= postStart && e.ts <= postEnd);
                    const preAvgHrs = preE.reduce((a, b) => a + b.hrs, 0) / 10;
                    const postAvgHrs = postE.reduce((a, b) => a + b.hrs, 0) / 10;
                    const preSyncDays = new Set(preE.map(e => e.dateStr)).size;
                    const postSyncDays = new Set(postE.map(e => e.dateStr)).size;

                    const sJhp = jhpmsByUdise[u] || [];
                    const preCls = sJhp.filter(j => !j.isMis && (j.isIct || j.isSmart) && j.ts >= preStart && j.ts <= preEnd).length / 10;
                    const postCls = sJhp.filter(j => !j.isMis && (j.isIct || j.isSmart) && j.ts >= postStart && j.ts <= postEnd).length / 10;

                    const deltaHrs = postAvgHrs - preAvgHrs;
                    const deltaSync = postSyncDays - preSyncDays;
                    const deltaCls = postCls - preCls;

                    let impactLabel = 'No Impact';
                    if (deltaHrs > 1.0 || deltaCls > 0.5 || deltaSync > 2) impactLabel = 'High Impact';
                    else if (deltaHrs > 0.1 || deltaCls > 0.1 || deltaSync > 0) impactLabel = 'Low Impact';

                    evaluatedVisits.push({
                        date: v._dateStr,
                        udise: u,
                        schoolName: fullSchoolMap[u]?.school_name || u,
                        visitType: v.visit_type || '-',
                        preAvgHrs: Number(preAvgHrs.toFixed(1)),
                        postAvgHrs: Number(postAvgHrs.toFixed(1)),
                        deltaHrs: Number(deltaHrs.toFixed(1)),
                        deltaSync,
                        preCls: Number(preCls.toFixed(1)),
                        postCls: Number(postCls.toFixed(1)),
                        deltaCls: Number(deltaCls.toFixed(1)),
                        impactLabel,
                        isGpsVerified: v360SchoolKeys.has(`${cc}__${v._dateStr}__${u}`)
                    });
                }
            });

            // Finalize sub-bucket percentages
            const monthlyTargetSum = assignedSchools.reduce((acc, s) => acc + (s.monthly_target || 1), 0);
            let consistentPeriods = 0;
            bucketStats.forEach(b => {
                b.visitsCount = b.uniqueVisitsSet.size;
                b.coveragePct = assignedSchools.length > 0 ? Math.round((b.visitedSchoolsSet.size / assignedSchools.length) * 100) : 0;
                const expBucketTarget = monthlyTargetSum * (b.days / 30);
                b.targetPct = expBucketTarget > 0 ? Math.round((b.visitsCount / expBucketTarget) * 100) : 0;
                if (b.targetPct >= 70) consistentPeriods++;
            });

            const totalAssignedVisits = assignedUniqueKeys.size;
            const totalOtherVisits = otherUniqueKeys.size;
            const totalPeriodVisits = totalAssignedVisits + totalOtherVisits;
            const target3MoVisits = assignedSchools.reduce((acc, s) => acc + (s.monthly_target || 1) * months, 0);
            const targetAchievementPct = target3MoVisits > 0 ? Math.min(150, Math.round((totalAssignedVisits / target3MoVisits) * 100)) : 0;

            const blindSpotSchools = assignedSchools
                .filter(s => !visitedAssignedSet.has(cleanUdise(s.udise_code || s.udise)))
                .map(s => {
                    const u = cleanUdise(s.udise_code || s.udise);
                    const lastV = allTimeLastVisit[u] || null;
                    const daysSince = lastV ? Math.max(0, Math.floor((baselineDate - parseDateRobust(lastV)) / 86400000)) : 999;
                    const edu = (edustatByUdise[u] || []).filter(e => e.dateStr >= fromDate && e.dateStr <= toDate).reduce((a, b) => a + b.hrs, 0);
                    return {
                        udise: u,
                        schoolName: s.school_name || u,
                        block: s.block || '-',
                        district: s.district || '-',
                        lastVisit: lastV ? formatDate(lastV) : 'Never',
                        daysSince,
                        eduHours: Number(edu.toFixed(1)),
                        staff: manpowerByUdise[u]?.norm || 'Vacant'
                    };
                })
                .sort((a, b) => b.daysSince - a.daysSince);

            const coveragePct = assignedSchools.length > 0 ? Math.round((visitedAssignedSet.size / assignedSchools.length) * 100) : 0;

            // Compliance Rate %
            const compList = Object.values(ccComplianceMap[cc] || {});
            const bothLoggedCount = compList.filter(c => c.hasSmart && c.hasICT).length;
            const compliancePct = compList.length > 0 ? Math.round((bothLoggedCount / compList.length) * 100) : 0;
            const complianceGapCount = compList.length - bothLoggedCount;

            // Repeat Skew & Anti-Skew Score
            const schVisArr = assignedSchools.map(s => ({
                name: s.school_name,
                cnt: assignedVisitDatesBySchool[cleanUdise(s.udise_code || s.udise)]?.size || 0
            })).sort((a, b) => b.cnt - a.cnt);
            const repeatSchoolsCount = schVisArr.filter(x => x.cnt >= 3 && blindSpotSchools.length > 0).length;
            const topK = Math.max(1, Math.ceil(assignedSchools.length * 0.2));
            const topVisSum = schVisArr.slice(0, topK).reduce((a, b) => a + b.cnt, 0);
            const skewPct = totalAssignedVisits > 0 ? Math.round((topVisSum / totalAssignedVisits) * 100) : 0;

            // Impact Quality metrics
            const highImpactCount = evaluatedVisits.filter(e => e.impactLabel === 'High Impact').length;
            const lowImpactCount = evaluatedVisits.filter(e => e.impactLabel === 'Low Impact').length;
            const noImpactCount = evaluatedVisits.filter(e => e.impactLabel === 'No Impact').length;
            const syncRecoveryCount = evaluatedVisits.filter(e => e.deltaSync > 0 || e.deltaHrs > 0.5).length;
            const classBoostCount = evaluatedVisits.filter(e => e.deltaCls > 0.1).length;
            const impactRatePct = evaluatedVisits.length > 0
                ? Math.round(((highImpactCount + lowImpactCount * 0.5) / evaluatedVisits.length) * 100)
                : 0;

            // Visit 360 Authenticity
            const v360Stats = v360ByCC[cc] || { shiftDays: 0, shiftHours: 0, schoolVisits: 0, stayMinsSum: 0, stayCount: 0, quickBounces: 0, gpsAlerts: 0 };
            const gpsVerifiedCount = evaluatedVisits.filter(e => e.isGpsVerified).length;
            const gpsVerifiedPct = evaluatedVisits.length > 0 && has360InPeriod ? Math.round((gpsVerifiedCount / evaluatedVisits.length) * 100) : null;
            const avgStayMins = v360Stats.stayCount > 0 ? Math.round(v360Stats.stayMinsSum / v360Stats.stayCount) : null;
            const avgShiftHrs = v360Stats.shiftDays > 0 ? Number((v360Stats.shiftHours / v360Stats.shiftDays).toFixed(1)) : null;

            // Academic Growth (First bucket vs Latest bucket)
            let academicGrowthPct = 0;
            let trajectoryLabel = 'Stable →';
            if (bucketStats.length >= 2) {
                const firstB = bucketStats[0];
                const lastB = bucketStats[bucketStats.length - 1];
                const firstOut = (firstB.ictClasses + firstB.smartClasses) / firstB.days;
                const lastOut = (lastB.ictClasses + lastB.smartClasses) / lastB.days;
                if (firstOut > 0) academicGrowthPct = Math.round(((lastOut - firstOut) / firstOut) * 100);
                else if (lastOut > 0) academicGrowthPct = 100;

                if (lastB.coveragePct - firstB.coveragePct >= 10 || academicGrowthPct >= 10) trajectoryLabel = 'Improving ↑';
                else if (lastB.coveragePct - firstB.coveragePct <= -10 || academicGrowthPct <= -15) trajectoryLabel = 'Declining ↓';
            }

            // Cluster Hygiene & Ratios
            const misDenom = periodTotalIct + periodTotalSmart + periodTotalMis;
            const misPct = misDenom > 0 ? Math.round((periodTotalMis / misDenom) * 100) : 0;
            const externalLeakPct = totalPeriodVisits > 0 ? Math.round((totalOtherVisits / totalPeriodVisits) * 100) : 0;
            const starSchoolsCount = schoolHealthScores.filter(x => x >= 75).length;
            const deviceSyncRate = devInstalled > 0 ? Math.round((devSynced / devInstalled) * 100) : 0;

            // ─── Unified 100-Point Appraisal Index ──────────────────────────
            // 1. Target & Coverage Consistency (30 marks)
            const consistencyRatio = bucketStats.length > 0 ? consistentPeriods / bucketStats.length : 0;
            const targetCovScore = Math.min(30,
                (coveragePct / 100) * 14 +
                (Math.min(100, targetAchievementPct) / 100) * 10 +
                consistencyRatio * 6
            );

            // 2. Visit Quality & Integrity (30 marks) — Auto-rebalances if no 360 logs in custom range
            const antiSkewRate = blindSpotSchools.length === 0 ? 1 : Math.max(0, 1 - Math.max(0, skewPct - 35) / 65);
            let visitQualityScore = 0;
            if (has360InPeriod && v360Stats.schoolVisits > 0) {
                const stayFactor = avgStayMins !== null ? Math.min(1, avgStayMins / 45) : 0.5;
                const gpsFactor = (gpsVerifiedPct ?? 0) / 100;
                visitQualityScore = Math.min(30,
                    (compliancePct / 100) * 10 +
                    antiSkewRate * 8 +
                    gpsFactor * 7 +
                    stayFactor * 5
                );
            } else {
                visitQualityScore = Math.min(30,
                    (compliancePct / 100) * 16 +
                    antiSkewRate * 14
                );
            }
            const visitQualityPct = Math.round((visitQualityScore / 30) * 100);

            // 3. Real On-Ground Impact (25 marks)
            const avgClassesPerSchPerDay = (periodTotalIct + periodTotalSmart) / Math.max(1, nSch * rangeDays);
            const impactScore = Math.min(25,
                (impactRatePct / 100) * 15 +
                Math.min(1, avgClassesPerSchPerDay / 1.5) * 10
            );

            // 4. Cluster Hygiene (15 marks)
            const staffRate = workingStaff / nSch;
            const unlockedRate = 1 - (lockedLabs / nSch);
            const installRate = (devInstalled + devNotInstalled) > 0 ? devInstalled / (devInstalled + devNotInstalled) : 1;
            const hygieneScore = Math.min(15,
                staffRate * 5 +
                unlockedRate * 5 +
                installRate * 3 +
                (misPct <= 25 ? 2 : 0)
            );

            const appraisalScore = Math.round(targetCovScore + visitQualityScore + impactScore + hygieneScore);
            const gradeMeta = getGradeMeta(appraisalScore);

            // ─── Auto-Generated Achievements, Gaps, and Improvement Plan ───
            const achievements = [];
            if (coveragePct >= 85) achievements.push(`Strong geographic reach: covered ${coveragePct}% (${visitedAssignedSet.size}/${assignedSchools.length}) of assigned schools.`);
            if (targetAchievementPct >= 85) achievements.push(`Achieved ${targetAchievementPct}% of period visit target (${totalAssignedVisits}/${target3MoVisits} assigned visits).`);
            if (bucketStats.length >= 2 && consistentPeriods === bucketStats.length) achievements.push(`Consistent Performer: met >=70% target in all ${consistentPeriods}/${bucketStats.length} sub-periods.`);
            if (syncRecoveryCount > 0) achievements.push(`Hardware Recovery: ${syncRecoveryCount} visit(s) directly triggered EduStat device sync/usage improvement.`);
            if (classBoostCount > 0) achievements.push(`Academic Lift: ${classBoostCount} visit(s) boosted daily ICT/Smart class delivery within 10 days.`);
            if (academicGrowthPct >= 10) achievements.push(`Cluster growth of +${academicGrowthPct}% in daily classroom delivery from ${bucketStats[0].label} to ${bucketStats[bucketStats.length - 1].label}.`);
            if (starSchoolsCount > 0) achievements.push(`${starSchoolsCount} assigned school(s) operating at >=75% overall health score.`);
            if (achievements.length === 0) achievements.push('Baseline operations tracked — focus on building consistency in upcoming cycle.');

            const gaps = [];
            if (blindSpotSchools.length > 0) gaps.push(`${blindSpotSchools.length} Blind-Spot School(s) received ZERO visits across the entire selected range.`);
            if (evaluatedVisits.length > 0 && noImpactCount > evaluatedVisits.length * 0.5) gaps.push(`${noImpactCount}/${evaluatedVisits.length} visits (${Math.round((noImpactCount / evaluatedVisits.length) * 100)}%) showed "No Impact" in 10-day post-visit EduStat/Class activity.`);
            if (complianceGapCount > 0) gaps.push(`${complianceGapCount} visit(s) missed mandatory Smart + ICT dual verification (${compliancePct}% compliance).`);
            if (repeatSchoolsCount > 0 || (skewPct >= 50 && blindSpotSchools.length > 0)) gaps.push(`Comfort-zone skew: Top 20% schools took ${skewPct}% of visits (${repeatSchoolsCount} school(s) visited 3+ times) while siblings stayed unvisited.`);
            if (lockedLabs > 0) gaps.push(`${lockedLabs} school(s) have active instructor but 0 EduStat hours (Locked Labs).`);
            if (devNotInstalled > 0) gaps.push(`${devNotInstalled} registered EduStat device(s) remain NOT INSTALLED.`);
            if (vacant30Count > 0) gaps.push(`${vacant30Count} school(s) facing prolonged 30+ day instructor vacancy.`);
            if (has360InPeriod && (v360Stats.quickBounces > 0 || v360Stats.gpsAlerts > 0)) gaps.push(`Visit 360 integrity flags: ${v360Stats.quickBounces} touch-and-go (<15m) visits & ${v360Stats.gpsAlerts} GPS >5km anomalies.`);
            if (misPct > 25) gaps.push(`High administrative overhead: MIS entries account for ${misPct}% of classroom logs.`);
            if (externalLeakPct >= 25 && blindSpotSchools.length > 0) gaps.push(`${externalLeakPct}% (${totalOtherVisits}) visits logged outside assigned cluster while own schools are pending.`);
            if (gaps.length === 0) gaps.push('No major systemic gaps detected in this date range.');

            const improvements = [];
            if (blindSpotSchools.length > 0) improvements.push(`Clear Blind-Spots First: Prioritize the ${Math.min(5, blindSpotSchools.length)} longest-neglected schools (${blindSpotSchools.slice(0, 3).map(b => b.schoolName).join(', ')}).`);
            if (impactRatePct < 55 && evaluatedVisits.length > 0) improvements.push(`Strengthen Post-Visit Follow-Up: Enforce Pre-Visit Briefing + 7-day phone follow-up so visits convert into actual class & EduStat growth.`);
            if (compliancePct < 80 && compList.length > 0) improvements.push(`Enforce Dual Lab Audit: Verify BOTH ICT Lab and Smart Class during every visit to raise compliance from ${compliancePct}% to 95%+.`);
            if (lockedLabs > 0 || devNotInstalled > 0) improvements.push(`Clear Hardware Backlog: Resolve ${lockedLabs} locked lab(s) and install ${devNotInstalled} pending device(s) on priority.`);
            if (has360InPeriod && ((avgStayMins !== null && avgStayMins < 30) || (gpsVerifiedPct !== null && gpsVerifiedPct < 80))) improvements.push(`Improve Visit 360 Discipline: Maintain >=45 min on-campus duration and ensure 100% Visit 360 check-in/out alignment.`);
            if (skewPct >= 50 && blindSpotSchools.length > 0) improvements.push(`Stop Over-Concentration: Cap repeat visits to high-performing schools and redistribute travel evenly across all blocks.`);
            if (improvements.length === 0) improvements.push('Maintain current quality cadence and mentor peer CCs on best practices.');

            return {
                cc,
                districts: Array.from(group.districts).join(', ') || '-',
                projects: Array.from(group.projects).join(', ') || '-',
                totalSchools: assignedSchools.length,
                visitedSchools: visitedAssignedSet.size,
                blindSpotCount: blindSpotSchools.length,
                blindSpotSchools,
                coveragePct,
                totalAssignedVisits,
                totalOtherVisits,
                totalPeriodVisits,
                target3MoVisits,
                targetAchievementPct,
                consistentPeriods,
                totalPeriods: bucketStats.length,
                bucketStats,
                compliancePct,
                complianceGapCount,
                skewPct,
                repeatSchoolsCount,
                impactRatePct,
                highImpactCount,
                lowImpactCount,
                noImpactCount,
                syncRecoveryCount,
                classBoostCount,
                evaluatedVisits,
                gpsVerifiedPct,
                avgStayMins,
                avgShiftHrs,
                v360QuickBounces: v360Stats.quickBounces,
                v360GpsAlerts: v360Stats.gpsAlerts,
                academicGrowthPct,
                trajectoryLabel,
                workingStaff,
                vacant30Count,
                lockedLabs,
                devInstalled,
                devNotInstalled,
                deviceSyncRate,
                periodTotalIct,
                periodTotalSmart,
                periodTotalEdu: Number(periodTotalEdu.toFixed(1)),
                misPct,
                externalLeakPct,
                starSchoolsCount,
                targetCovScore: Math.round(targetCovScore),
                visitQualityScore: Math.round(visitQualityScore),
                visitQualityPct,
                impactScore: Math.round(impactScore),
                hygieneScore: Math.round(hygieneScore),
                appraisalScore,
                grade: gradeMeta.grade,
                gradeTag: gradeMeta.tag,
                gradeColor: gradeMeta.color,
                achievements,
                gaps,
                improvements
            };
        });

        // Compute Rank by Appraisal Score descending
        const byScore = [...ccRows].sort((a, b) => b.appraisalScore - a.appraisalScore);
        byScore.forEach((r, idx) => { r.rank = idx + 1; });

        const avgAppraisal = ccRows.length ? Math.round(ccRows.reduce((a, b) => a + b.appraisalScore, 0) / ccRows.length) : 0;
        const avgQuality = ccRows.length ? Math.round(ccRows.reduce((a, b) => a + b.visitQualityPct, 0) / ccRows.length) : 0;
        const totalBlindSpots = ccRows.reduce((a, b) => a + b.blindSpotCount, 0);
        const totalRecoveries = ccRows.reduce((a, b) => a + b.syncRecoveryCount, 0);

        return {
            rows: byScore,
            buckets,
            has360InPeriod,
            summary: {
                totalCCs: ccRows.length,
                totalSchools: fSchools.length,
                avgAppraisal,
                avgQuality,
                totalBlindSpots,
                totalRecoveries,
                gradeCounts: {
                    'A+': ccRows.filter(r => r.grade === 'A+').length,
                    'A': ccRows.filter(r => r.grade === 'A').length,
                    'B': ccRows.filter(r => r.grade === 'B').length,
                    'C': ccRows.filter(r => r.grade === 'C').length
                }
            }
        };
    }, [dateValid, scope, jhpmsLab, edustat, edustatMaster, manpower, visit360, visits, fromDate, toDate, selCCs, resolveCC]);

    // Ensure selectedCC stays valid for Dossier view
    useEffect(() => {
        if (appraisalData.rows.length > 0) {
            const exists = appraisalData.rows.some(r => r.cc === selectedCC);
            if (!exists) setSelectedCC(appraisalData.rows[0].cc);
        } else {
            setSelectedCC('');
        }
    }, [appraisalData.rows, selectedCC]);

    const filteredRows = useMemo(() => {
        let list = appraisalData.rows;
        if (gradeFilter !== 'all') list = list.filter(r => r.grade === gradeFilter);
        if (searchQuery.trim()) {
            const q = searchQuery.trim().toLowerCase();
            list = list.filter(r =>
                r.cc.toLowerCase().includes(q) ||
                r.districts.toLowerCase().includes(q) ||
                r.projects.toLowerCase().includes(q) ||
                r.gaps.some(g => g.toLowerCase().includes(q)) ||
                r.improvements.some(imp => imp.toLowerCase().includes(q))
            );
        }
        const sorted = [...list];
        if (sortBy === 'appraisal_asc') sorted.sort((a, b) => a.appraisalScore - b.appraisalScore);
        else if (sortBy === 'quality_desc') sorted.sort((a, b) => b.visitQualityPct - a.visitQualityPct);
        else if (sortBy === 'coverage_asc') sorted.sort((a, b) => a.coveragePct - b.coveragePct);
        else if (sortBy === 'blind_desc') sorted.sort((a, b) => b.blindSpotCount - a.blindSpotCount);
        return sorted;
    }, [appraisalData.rows, gradeFilter, searchQuery, sortBy]);

    const activeDossier = useMemo(() => {
        return appraisalData.rows.find(r => r.cc === selectedCC) || null;
    }, [appraisalData.rows, selectedCC]);

    // ─── Export 1: Multi-Sheet Excel Appraisal Workbook ───────────────────────
    const handleExportMasterExcel = useCallback(() => {
        if (!appraisalData.rows.length) return;
        const sheets = [
            {
                name: '1_CC_Appraisal_Scorecard',
                data: appraisalData.rows.map(r => ({
                    Rank: r.rank,
                    'CC / DEF Name': r.cc,
                    'District(s)': r.districts,
                    Schools: r.totalSchools,
                    'Visited Schools': r.visitedSchools,
                    'Blind-Spot (0 Visits)': r.blindSpotCount,
                    'Coverage %': `${r.coveragePct}%`,
                    'Assigned Visits': r.totalAssignedVisits,
                    'Target Visits': r.target3MoVisits,
                    'Target Achv %': `${r.targetAchievementPct}%`,
                    'Consistency': `${r.consistentPeriods}/${r.totalPeriods}`,
                    'Visit Quality %': `${r.visitQualityPct}%`,
                    'Dual Compliance %': `${r.compliancePct}%`,
                    'Impact Rate %': `${r.impactRatePct}%`,
                    'Sync Recoveries': r.syncRecoveryCount,
                    'Avg Stay (min)': r.avgStayMins ?? 'N/A',
                    'GPS Verified %': r.gpsVerifiedPct !== null ? `${r.gpsVerifiedPct}%` : 'N/A',
                    'Skew %': `${r.skewPct}%`,
                    'Locked Labs': r.lockedLabs,
                    'Appraisal Score (/100)': r.appraisalScore,
                    Grade: `${r.grade} (${r.gradeTag})`,
                    Trajectory: r.trajectoryLabel,
                    'Top Achievement': r.achievements[0],
                    'Primary Gap': r.gaps[0],
                    'Top Improvement Area': r.improvements[0]
                }))
            },
            {
                name: '2_Period_Trend_Breakdown',
                data: appraisalData.rows.flatMap(r =>
                    r.bucketStats.map(b => ({
                        'CC / DEF Name': r.cc,
                        District: r.districts,
                        Period: b.label,
                        'Unique Visits': b.visitsCount,
                        'Target Achv %': `${b.targetPct}%`,
                        'Coverage %': `${b.coveragePct}%`,
                        'ICT Classes': b.ictClasses,
                        'Smart Classes': b.smartClasses,
                        'EduStat Hours': Number(b.eduHours.toFixed(1))
                    }))
                )
            },
            {
                name: '3_BlindSpot_Unvisited',
                data: appraisalData.rows.flatMap(r =>
                    r.blindSpotSchools.map(b => ({
                        'CC / DEF Name': r.cc,
                        UDISE: b.udise,
                        'School Name': b.schoolName,
                        District: b.district,
                        Block: b.block,
                        'Last Visit': b.lastVisit,
                        'Days Since Visit': b.daysSince === 999 ? 'Never' : b.daysSince,
                        'EduStat Hours': b.eduHours,
                        Staff: b.staff
                    }))
                )
            },
            {
                name: '4_Visit_Impact_Quality',
                data: appraisalData.rows.flatMap(r =>
                    r.evaluatedVisits.map(ev => ({
                        'CC / DEF Name': r.cc,
                        'Visit Date': formatDate(ev.date),
                        UDISE: ev.udise,
                        'School Name': ev.schoolName,
                        'Visit Type': ev.visitType,
                        'GPS Verified (360)': ev.isGpsVerified ? 'Yes' : (appraisalData.has360InPeriod ? 'No' : 'N/A'),
                        'Pre EduStat (h/d)': ev.preAvgHrs,
                        'Post EduStat (h/d)': ev.postAvgHrs,
                        'Delta Hrs': ev.deltaHrs,
                        'Sync Days Gain': ev.deltaSync,
                        'Class Delta (/d)': ev.deltaCls,
                        'Outcome': ev.impactLabel
                    }))
                )
            },
            {
                name: '5_Improvement_Action_Plan',
                data: appraisalData.rows.map(r => ({
                    Rank: r.rank,
                    'CC / DEF Name': r.cc,
                    District: r.districts,
                    Grade: `${r.grade} (${r.appraisalScore}/100)`,
                    'All Achievements': r.achievements.join(' | '),
                    'All Gaps': r.gaps.join(' | '),
                    'Recommended Improvement Plan': r.improvements.join(' | ')
                }))
            }
        ].filter(s => s.data && s.data.length > 0);

        exportMultiSheetToExcel(sheets, `CC_Quality_Appraisal_${fromDate}_to_${toDate}`);
    }, [appraisalData, fromDate, toDate]);

    useEffect(() => {
        if (onRegisterExport) {
            onRegisterExport(() => handleExportMasterExcel);
            return () => onRegisterExport(null);
        }
    }, [onRegisterExport, handleExportMasterExcel]);

    // ─── Export 2: Executive PPTX Deck for Project Head ───────────────────────
    const handleExportPPTX = async () => {
        if (!appraisalData.rows.length) return;
        setExportingPPTX(true);
        try {
            const pptxModule = await import('pptxgenjs');
            const PptxGenJS = pptxModule.default;
            const pptx = new PptxGenJS();
            pptx.layout = 'LAYOUT_16x9';

            const tealDark = '0F766E';
            const slateBg = 'F8FAFC';

            // Slide 1: Cover
            const s1 = pptx.addSlide();
            s1.background = { fill: tealDark };
            s1.addImage({ data: schoolnetLogoBase64, x: 8.4, y: 0.25, w: 1.2, h: 0.36 });
            s1.addText('PROJECT HEAD EXECUTIVE BRIEFING', { x: 0.6, y: 0.9, w: 8.5, h: 0.3, fontSize: 10, bold: true, color: '99F6E4', tracking: 2 });
            s1.addText('CC / DEF Visit Quality & Appraisal Report', { x: 0.6, y: 1.45, w: 8.8, h: 0.9, fontSize: 28, bold: true, color: 'FFFFFF' });
            s1.addText(`Evaluation Period: ${formatDate(fromDate)} to ${formatDate(toDate)} (${scope.rangeDays} Days)`, { x: 0.6, y: 2.35, w: 8.5, h: 0.4, fontSize: 14, color: 'CCFBF1' });
            s1.addText(`CCs Evaluated: ${appraisalData.summary.totalCCs}   |   Schools: ${appraisalData.summary.totalSchools}   |   Avg Score: ${appraisalData.summary.avgAppraisal}/100   |   Avg Quality: ${appraisalData.summary.avgQuality}%`, {
                x: 0.6, y: 3.1, w: 8.8, h: 0.45, fontSize: 11, bold: true, color: 'FFFFFF'
            });

            // Slide 2: Team Summary Table (Top 12 rows per slide cleanly)
            const chunks = [];
            for (let i = 0; i < appraisalData.rows.length; i += 10) {
                chunks.push(appraisalData.rows.slice(i, i + 10));
            }
            chunks.forEach((chunk, ci) => {
                const sl = pptx.addSlide();
                sl.background = { fill: slateBg };
                sl.addShape(pptx.shapes.RECTANGLE, { x: 0, y: 0, w: 10, h: 0.8, fill: { color: tealDark } });
                sl.addText(`CC / DEF Appraisal Matrix (Page ${ci + 1}/${chunks.length})`, { x: 0.4, y: 0.18, w: 8, h: 0.45, fontSize: 16, bold: true, color: 'FFFFFF' });
                const tblRows = [
                    ['Rank', 'CC / DEF', 'Schools', 'Cov%', 'Achv%', 'Qual%', 'Impact%', 'Blind-Spots', 'Score', 'Grade'].map(h => ({
                        text: h, options: { bold: true, fill: tealDark, color: 'FFFFFF', fontSize: 8.5, align: 'center' }
                    })),
                    ...chunk.map(r => [
                        { text: `#${r.rank}`, options: { fontSize: 8.5, align: 'center', bold: true } },
                        { text: r.cc, options: { fontSize: 8.5, bold: true } },
                        { text: `${r.totalSchools}`, options: { fontSize: 8.5, align: 'center' } },
                        { text: `${r.coveragePct}%`, options: { fontSize: 8.5, align: 'center' } },
                        { text: `${r.targetAchievementPct}%`, options: { fontSize: 8.5, align: 'center' } },
                        { text: `${r.visitQualityPct}%`, options: { fontSize: 8.5, align: 'center' } },
                        { text: `${r.impactRatePct}%`, options: { fontSize: 8.5, align: 'center' } },
                        { text: `${r.blindSpotCount}`, options: { fontSize: 8.5, align: 'center', color: r.blindSpotCount > 0 ? 'B91C1C' : '047857', bold: true } },
                        { text: `${r.appraisalScore}`, options: { fontSize: 8.5, align: 'center', bold: true } },
                        { text: r.grade, options: { fontSize: 8.5, align: 'center', bold: true } }
                    ])
                ];
                sl.addTable(tblRows, { x: 0.35, y: 1.0, w: 9.3, rowH: 0.38, border: { pt: 0.5, color: 'CBD5E1' } });
            });

            // Slide(s): Individual CC Dossier Highlights (up to top 15 + bottom CCs or all filtered CCs capped nicely at 25)
            appraisalData.rows.slice(0, 25).forEach(r => {
                const sl = pptx.addSlide();
                sl.background = { fill: slateBg };
                sl.addShape(pptx.shapes.RECTANGLE, { x: 0, y: 0, w: 10, h: 0.85, fill: { color: tealDark } });
                sl.addText(`#${r.rank} ${r.cc} (${r.districts}) — Grade ${r.grade} (${r.appraisalScore}/100)`, {
                    x: 0.4, y: 0.15, w: 9.2, h: 0.35, fontSize: 15, bold: true, color: 'FFFFFF'
                });
                sl.addText(`Cov: ${r.coveragePct}%  |  Target Achv: ${r.targetAchievementPct}%  |  Visit Quality: ${r.visitQualityPct}%  |  Impact Rate: ${r.impactRatePct}%  |  Trajectory: ${r.trajectoryLabel}`, {
                    x: 0.4, y: 0.52, w: 9.2, h: 0.25, fontSize: 9, color: 'CCFBF1'
                });

                // 3 boxes: Achievements, Gaps, Improvement Plan
                const addCard = (x, y, w, h, title, items, accent) => {
                    sl.addShape(pptx.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: 'FFFFFF' }, line: { color: 'E2E8F0', width: 1 } });
                    sl.addText(title, { x: x + 0.15, y: y + 0.1, w: w - 0.3, h: 0.25, fontSize: 9.5, bold: true, color: accent });
                    sl.addText(items.slice(0, 4).map(t => ({ text: `• ${t}`, options: { fontSize: 8.5, color: '334155', breakLine: true, paraSpaceAfter: 4 } })), {
                        x: x + 0.15, y: y + 0.4, w: w - 0.3, h: h - 0.5, valign: 'top'
                    });
                };

                addCard(0.35, 1.05, 4.5, 2.0, 'KEY ACHIEVEMENTS', r.achievements, '047857');
                addCard(5.1, 1.05, 4.5, 2.0, 'CRITICAL GAPS & MISSES', r.gaps, 'B91C1C');
                addCard(0.35, 3.25, 9.25, 1.95, 'IMPROVEMENT PLAN & NEXT 30-DAY FOCUS', r.improvements, '0F766E');
            });

            await pptx.writeFile({ fileName: `CC_Quality_Appraisal_${fromDate}_to_${toDate}.pptx` });
        } catch (err) {
            console.error('PPTX Export Error:', err);
            alert('Error generating PowerPoint deck: ' + err.message);
        } finally {
            setExportingPPTX(false);
        }
    };

    return (
        <div className="space-y-5 pb-10 animate-fade-in">
            {/* ── Header + Manual From/To Date Range Controls ────────────────── */}
            <div className="bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 text-white rounded-2xl p-5 shadow-lg border border-white/10">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <div className="text-[10px] font-black uppercase tracking-widest text-teal-300 mb-1">
                            Executive Appraisal · Visit Quality · Achievements · Gaps · Improvement Plan
                        </div>
                        <h1 className="text-xl font-black tracking-tight flex items-center gap-2">
                            🎯 CC / DEF Visit Quality & Appraisal Report
                        </h1>
                        <p className="text-xs text-slate-300 mt-1">
                            Custom From/To Period: <b className="text-white">{formatDate(fromDate)}</b> to <b className="text-white">{formatDate(toDate)}</b> ({scope.rangeDays} Days, {appraisalData.buckets.length} Dynamic Periods)
                            {!appraisalData.has360InPeriod && (
                                <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/30 text-[10px] font-bold">
                                    No Visit 360 Logs in Range — Quality Scored via Compliance & Spread
                                </span>
                            )}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            onClick={handleExportMasterExcel}
                            className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-600 text-white shadow transition"
                        >
                            📊 Export Multi-Sheet Excel
                        </button>
                        <button
                            onClick={handleExportPPTX}
                            disabled={exportingPPTX}
                            className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-white shadow transition"
                        >
                            {exportingPPTX ? '⏳ Building Deck...' : '📽 Export Project Head PPTX'}
                        </button>
                    </div>
                </div>

                {/* Manual From Date & To Date Picker Bar + Presets */}
                <div className="mt-4 pt-3.5 border-t border-white/10 flex flex-wrap items-end gap-3">
                    <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-teal-200 mb-1">From Date (Manual)</label>
                        <input
                            type="date"
                            value={fromDate}
                            onChange={e => setFromDate(e.target.value)}
                            className="px-3 py-1.5 rounded-xl bg-white text-slate-900 text-xs font-extrabold border border-teal-300 focus:outline-none focus:ring-2 focus:ring-teal-400"
                        />
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-teal-200 mb-1">To Date (Manual)</label>
                        <input
                            type="date"
                            value={toDate}
                            onChange={e => setToDate(e.target.value)}
                            className="px-3 py-1.5 rounded-xl bg-white text-slate-900 text-xs font-extrabold border border-teal-300 focus:outline-none focus:ring-2 focus:ring-teal-400"
                        />
                    </div>

                    <div className="flex flex-wrap gap-1.5 items-center pb-0.5">
                        <span className="text-[10px] text-slate-400 font-bold uppercase mr-1">Quick Presets:</span>
                        {[
                            { id: 'last_3_complete', label: 'Last 3 Complete Months' },
                            { id: 'last_90', label: 'Last 90 Days' },
                            { id: 'last_60', label: 'Last 60 Days' },
                            { id: 'last_30', label: 'Last 30 Days' },
                            { id: 'sync_global', label: 'Use Top Filter Dates' }
                        ].map(p => (
                            <button
                                key={p.id}
                                onClick={() => applyPreset(p.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-bold text-slate-100 transition"
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                </div>

                {!dateValid && (
                    <div className="mt-2 text-xs font-bold text-rose-300 bg-rose-950/50 border border-rose-500/40 px-3 py-2 rounded-lg">
                        ⚠ Please enter a valid From Date and To Date (From Date must be on or before To Date).
                    </div>
                )}
            </div>

            {/* ── Summary KPI Strip ──────────────────────────────────────────── */}
            {dateValid && appraisalData.summary && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-200 dark:border-slate-800 border-t-4 border-t-teal-600">
                        <div className="text-[10px] font-black uppercase text-slate-400">CCs Evaluated</div>
                        <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{appraisalData.summary.totalCCs}</div>
                        <div className="text-[10px] text-slate-500 font-semibold">{appraisalData.summary.totalSchools} Assigned Schools</div>
                    </div>
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-200 dark:border-slate-800 border-t-4 border-t-indigo-600">
                        <div className="text-[10px] font-black uppercase text-slate-400">Avg Appraisal Score</div>
                        <div className="text-2xl font-black text-indigo-700 dark:text-indigo-400 mt-1">{appraisalData.summary.avgAppraisal}/100</div>
                        <div className="text-[10px] text-slate-500 font-semibold">30% Achv · 30% Qual · 25% Imp · 15% Hyg</div>
                    </div>
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-200 dark:border-slate-800 border-t-4 border-t-cyan-600">
                        <div className="text-[10px] font-black uppercase text-slate-400">Avg Visit Quality</div>
                        <div className="text-2xl font-black text-cyan-700 dark:text-cyan-400 mt-1">{appraisalData.summary.avgQuality}%</div>
                        <div className="text-[10px] text-slate-500 font-semibold">Compliance + Anti-Skew + 360</div>
                    </div>
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-200 dark:border-slate-800 border-t-4 border-t-emerald-600">
                        <div className="text-[10px] font-black uppercase text-slate-400">Visit Recoveries</div>
                        <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1">{appraisalData.summary.totalRecoveries}</div>
                        <div className="text-[10px] text-slate-500 font-semibold">Visits boosting post-visit sync</div>
                    </div>
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-200 dark:border-slate-800 border-t-4 border-t-rose-600">
                        <div className="text-[10px] font-black uppercase text-slate-400">Blind-Spot Schools</div>
                        <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">{appraisalData.summary.totalBlindSpots}</div>
                        <div className="text-[10px] text-slate-500 font-semibold">0 Visits in entire selected range</div>
                    </div>
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-200 dark:border-slate-800 border-t-4 border-t-amber-500">
                        <div className="text-[10px] font-black uppercase text-slate-400">Grade Distribution</div>
                        <div className="flex items-center gap-1.5 mt-2 flex-wrap text-[11px] font-black">
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">A+: {appraisalData.summary.gradeCounts['A+']}</span>
                            <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800">A: {appraisalData.summary.gradeCounts['A']}</span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">B: {appraisalData.summary.gradeCounts['B']}</span>
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">C: {appraisalData.summary.gradeCounts['C']}</span>
                        </div>
                    </div>
                </div>
            )}

            {/* ── View Switcher + Filter/Sort Controls ───────────────────────── */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl gap-1">
                    <button
                        onClick={() => setActiveView('matrix')}
                        className={`px-4 py-1.5 rounded-lg text-xs font-extrabold transition ${activeView === 'matrix' ? 'bg-teal-600 text-white shadow' : 'text-slate-600 dark:text-slate-300 hover:bg-white/60'}`}
                    >
                        📋 All-CC Executive Matrix ({filteredRows.length})
                    </button>
                    <button
                        onClick={() => setActiveView('dossier')}
                        className={`px-4 py-1.5 rounded-lg text-xs font-extrabold transition ${activeView === 'dossier' ? 'bg-teal-600 text-white shadow' : 'text-slate-600 dark:text-slate-300 hover:bg-white/60'}`}
                    >
                        👤 Individual CC Dossier {activeDossier ? `(${activeDossier.cc})` : ''}
                    </button>
                </div>

                {activeView === 'matrix' ? (
                    <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder="Search CC, District, Gap, Improvement..."
                            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold min-w-[210px] focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                        <select
                            value={gradeFilter}
                            onChange={e => setGradeFilter(e.target.value)}
                            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                        >
                            <option value="all">All Grades</option>
                            <option value="A+">Grade A+ (90+)</option>
                            <option value="A">Grade A (75–89)</option>
                            <option value="B">Grade B (55–74)</option>
                            <option value="C">Grade C (&lt;55 PIP)</option>
                        </select>
                        <select
                            value={sortBy}
                            onChange={e => setSortBy(e.target.value)}
                            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                        >
                            <option value="appraisal_desc">Sort: Best Appraisal First</option>
                            <option value="appraisal_asc">Sort: Lowest Appraisal (PIP) First</option>
                            <option value="quality_desc">Sort: Highest Visit Quality %</option>
                            <option value="coverage_asc">Sort: Lowest Coverage %</option>
                            <option value="blind_desc">Sort: Most Blind-Spot Schools</option>
                        </select>
                    </div>
                ) : (
                    <div className="flex items-center gap-2">
                        <label className="text-xs font-bold text-slate-500">Select CC / DEF:</label>
                        <select
                            value={selectedCC}
                            onChange={e => setSelectedCC(e.target.value)}
                            className="px-3 py-1.5 rounded-xl border border-teal-300 dark:border-slate-700 bg-teal-50/50 dark:bg-slate-800 text-xs font-extrabold text-teal-900 dark:text-white"
                        >
                            {appraisalData.rows.map(r => (
                                <option key={r.cc} value={r.cc}>#{r.rank} {r.cc} — {r.grade} ({r.appraisalScore}/100)</option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            {/* ── VIEW 1: ALL-CC EXECUTIVE MATRIX ────────────────────────────── */}
            {dateValid && activeView === 'matrix' && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <div className="overflow-x-auto max-h-[600px]">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-[10px] uppercase tracking-wider font-extrabold text-slate-600 dark:text-slate-300">
                                <tr>
                                    <th className="py-2.5 px-3">Rank</th>
                                    <th className="py-2.5 px-3">CC / DEF Name</th>
                                    <th className="py-2.5 px-3">District</th>
                                    <th className="py-2.5 px-3 text-center">Schools</th>
                                    <th className="py-2.5 px-3 text-center">Cov% (Blind)</th>
                                    <th className="py-2.5 px-3 text-center">Target Achv</th>
                                    {appraisalData.buckets.map(b => (
                                        <th key={b.key} className="py-2.5 px-2 text-center bg-teal-50/60 dark:bg-teal-950/30 whitespace-nowrap">
                                            {b.label}
                                        </th>
                                    ))}
                                    <th className="py-2.5 px-3 text-center">Visit Quality</th>
                                    <th className="py-2.5 px-3 text-center">Impact / Stay</th>
                                    <th className="py-2.5 px-3 text-center">Appraisal</th>
                                    <th className="py-2.5 px-3">Primary Gap & Top Improvement</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                                {filteredRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={11 + appraisalData.buckets.length} className="py-10 text-center text-slate-400 font-semibold">
                                            No CC/DEF records match the selected date range and filters.
                                        </td>
                                    </tr>
                                ) : filteredRows.map(r => (
                                    <tr
                                        key={r.cc}
                                        onClick={() => { setSelectedCC(r.cc); setActiveView('dossier'); }}
                                        className="hover:bg-teal-50/40 dark:hover:bg-slate-800/50 cursor-pointer transition"
                                        title="Click to open full Executive Dossier"
                                    >
                                        <td className="py-2.5 px-3 font-black text-slate-700 dark:text-slate-300">#{r.rank}</td>
                                        <td className="py-2.5 px-3 font-extrabold text-teal-800 dark:text-teal-300 whitespace-nowrap">
                                            {r.cc} →
                                            <div className="text-[10px] font-semibold text-slate-400">{r.trajectoryLabel}</div>
                                        </td>
                                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 max-w-[110px] truncate">{r.districts}</td>
                                        <td className="py-2.5 px-3 text-center font-bold">{r.totalSchools}</td>
                                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                            <span className={`font-black ${r.coveragePct < 50 ? 'text-rose-600' : r.coveragePct < 80 ? 'text-amber-600' : 'text-emerald-600'}`}>
                                                {r.coveragePct}%
                                            </span>
                                            {r.blindSpotCount > 0 && (
                                                <span className="ml-1 text-[10px] font-black text-rose-600">({r.blindSpotCount} zero)</span>
                                            )}
                                        </td>
                                        <td className="py-2.5 px-3 text-center font-bold whitespace-nowrap">
                                            {r.totalAssignedVisits}/{r.target3MoVisits}
                                            <span className="block text-[10px] text-slate-400">{r.targetAchievementPct}% · {r.consistentPeriods}/{r.totalPeriods}p</span>
                                        </td>
                                        {r.bucketStats.map(b => (
                                            <td key={b.key} className="py-2.5 px-2 text-center bg-slate-50/40 dark:bg-slate-900/40 whitespace-nowrap">
                                                <div className="font-extrabold text-slate-800 dark:text-slate-200">{b.visitsCount}v</div>
                                                <div className={`text-[9.5px] font-bold ${b.coveragePct < 40 ? 'text-rose-500' : 'text-teal-600'}`}>{b.coveragePct}% cov</div>
                                            </td>
                                        ))}
                                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                            <div className={`font-black ${r.visitQualityPct < 50 ? 'text-rose-600' : 'text-teal-700 dark:text-teal-400'}`}>{r.visitQualityPct}%</div>
                                            <div className="text-[10px] text-slate-400">Comp: {r.compliancePct}% · Skew: {r.skewPct}%</div>
                                        </td>
                                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                            <div className="font-bold text-indigo-700 dark:text-indigo-400">{r.impactRatePct}% Impact</div>
                                            <div className="text-[10px] text-slate-400">
                                                {r.avgStayMins !== null ? `${r.avgStayMins}m stay` : `${r.syncRecoveryCount} recoveries`}
                                            </div>
                                        </td>
                                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-black border ${r.gradeColor}`}>
                                                {r.grade} · {r.appraisalScore}
                                            </span>
                                        </td>
                                        <td className="py-2.5 px-3 min-w-[260px] max-w-[340px]">
                                            <div className="text-[10.5px] font-semibold text-rose-700 dark:text-rose-400 truncate" title={r.gaps[0]}>
                                                ⚠ {r.gaps[0]}
                                            </div>
                                            <div className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-400 truncate mt-0.5" title={r.improvements[0]}>
                                                🎯 {r.improvements[0]}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ── VIEW 2: INDIVIDUAL CC EXECUTIVE DOSSIER ────────────────────── */}
            {dateValid && activeView === 'dossier' && activeDossier && (
                <div className="space-y-4">
                    {/* CC Executive Header Card */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <div className="flex items-center gap-2">
                                <span className={`px-2.5 py-0.5 rounded-full text-xs font-black border ${activeDossier.gradeColor}`}>
                                    Grade {activeDossier.grade} · {activeDossier.gradeTag}
                                </span>
                                <span className="text-xs font-bold text-slate-500">Rank #{activeDossier.rank} of {appraisalData.rows.length}</span>
                                <span className="text-xs font-bold text-teal-700 dark:text-teal-400">{activeDossier.trajectoryLabel}</span>
                            </div>
                            <h2 className="text-xl font-black text-slate-900 dark:text-white mt-1.5">{activeDossier.cc}</h2>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Districts: <b>{activeDossier.districts}</b> &nbsp;·&nbsp; Schools: <b>{activeDossier.totalSchools}</b> &nbsp;·&nbsp; Working Staff: <b>{activeDossier.workingStaff}/{activeDossier.totalSchools}</b>
                            </p>
                        </div>

                        <div className="flex flex-wrap gap-3">
                            {[
                                { label: 'Target & Cov', val: `${activeDossier.targetCovScore}/30` },
                                { label: 'Visit Quality', val: `${activeDossier.visitQualityScore}/30` },
                                { label: 'School Impact', val: `${activeDossier.impactScore}/25` },
                                { label: 'Hygiene', val: `${activeDossier.hygieneScore}/15` },
                                { label: 'TOTAL SCORE', val: `${activeDossier.appraisalScore}/100`, highlight: true }
                            ].map(b => (
                                <div key={b.label} className={`px-3.5 py-2 rounded-xl border text-center ${b.highlight ? 'bg-teal-700 text-white border-teal-600' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}>
                                    <div className={`text-[9.5px] font-black uppercase ${b.highlight ? 'text-teal-100' : 'text-slate-400'}`}>{b.label}</div>
                                    <div className="text-lg font-black mt-0.5">{b.val}</div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* 4-Quadrant Report: Visit Quality | Achievements | Gaps | Improvement Plan */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* Quadrant 1: Visit Quality Breakdown */}
                        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800">
                            <h3 className="text-xs font-black uppercase tracking-wider text-cyan-700 dark:text-cyan-400 mb-3 border-b border-slate-100 dark:border-slate-800 pb-2">
                                🔍 Visit Quality & Field Integrity Audit ({activeDossier.visitQualityPct}%)
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                                    <div className="text-[10px] text-slate-400 font-bold uppercase">Dual Compliance</div>
                                    <div className="text-base font-black text-slate-900 dark:text-white mt-0.5">{activeDossier.compliancePct}%</div>
                                    <div className="text-[10px] text-slate-500">{activeDossier.complianceGapCount} missed Smart/ICT</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                                    <div className="text-[10px] text-slate-400 font-bold uppercase">Post-Visit Impact</div>
                                    <div className="text-base font-black text-indigo-600 dark:text-indigo-400 mt-0.5">{activeDossier.impactRatePct}%</div>
                                    <div className="text-[10px] text-slate-500">{activeDossier.highImpactCount} High · {activeDossier.lowImpactCount} Low · {activeDossier.noImpactCount} None</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                                    <div className="text-[10px] text-slate-400 font-bold uppercase">Top-20% Skew</div>
                                    <div className={`text-base font-black mt-0.5 ${activeDossier.skewPct >= 50 ? 'text-rose-600' : 'text-emerald-600'}`}>{activeDossier.skewPct}%</div>
                                    <div className="text-[10px] text-slate-500">{activeDossier.repeatSchoolsCount} school(s) 3+ visits</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                                    <div className="text-[10px] text-slate-400 font-bold uppercase">Avg School Stay</div>
                                    <div className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                                        {activeDossier.avgStayMins !== null ? `${activeDossier.avgStayMins} mins` : 'N/A'}
                                    </div>
                                    <div className="text-[10px] text-slate-500">{activeDossier.v360QuickBounces} quick (&lt;15m)</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                                    <div className="text-[10px] text-slate-400 font-bold uppercase">360 GPS Verified</div>
                                    <div className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                                        {activeDossier.gpsVerifiedPct !== null ? `${activeDossier.gpsVerifiedPct}%` : 'No 360 Data'}
                                    </div>
                                    <div className="text-[10px] text-slate-500">{activeDossier.v360GpsAlerts} &gt;5km alerts</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                                    <div className="text-[10px] text-slate-400 font-bold uppercase">Avg 360 Shift</div>
                                    <div className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                                        {activeDossier.avgShiftHrs !== null ? `${activeDossier.avgShiftHrs}h/d` : 'N/A'}
                                    </div>
                                    <div className="text-[10px] text-slate-500">{activeDossier.externalLeakPct}% ext. visits</div>
                                </div>
                            </div>
                        </div>

                        {/* Quadrant 2: Achievements */}
                        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800">
                            <h3 className="text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-3 border-b border-slate-100 dark:border-slate-800 pb-2">
                                🏆 Key Achievements in Selected Period
                            </h3>
                            <ul className="space-y-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                                {activeDossier.achievements.map((a, i) => (
                                    <li key={i} className="flex items-start gap-2 bg-emerald-50/50 dark:bg-emerald-950/15 p-2 rounded-lg border border-emerald-100 dark:border-emerald-900/30">
                                        <span className="text-emerald-600 font-black">✓</span>
                                        <span>{a}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        {/* Quadrant 3: Gaps */}
                        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800">
                            <h3 className="text-xs font-black uppercase tracking-wider text-rose-700 dark:text-rose-400 mb-3 border-b border-slate-100 dark:border-slate-800 pb-2">
                                ⚠ Identified Gaps & Red Flags
                            </h3>
                            <ul className="space-y-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                                {activeDossier.gaps.map((g, i) => (
                                    <li key={i} className="flex items-start gap-2 bg-rose-50/50 dark:bg-rose-950/15 p-2 rounded-lg border border-rose-100 dark:border-rose-900/30">
                                        <span className="text-rose-600 font-black">!</span>
                                        <span>{g}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        {/* Quadrant 4: Improvement Plan */}
                        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800">
                            <h3 className="text-xs font-black uppercase tracking-wider text-teal-700 dark:text-teal-400 mb-3 border-b border-slate-100 dark:border-slate-800 pb-2">
                                🎯 Recommended Improvement Areas & Next 30-Day Plan
                            </h3>
                            <ul className="space-y-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                                {activeDossier.improvements.map((imp, i) => (
                                    <li key={i} className="flex items-start gap-2 bg-teal-50/50 dark:bg-teal-950/15 p-2 rounded-lg border border-teal-100 dark:border-teal-900/30">
                                        <span className="text-teal-600 font-black">{i + 1}.</span>
                                        <span>{imp}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>

                    {/* Period-by-Period Progression Table */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800">
                        <h3 className="text-xs font-black uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3">
                            📈 Period-by-Period Trajectory ({activeDossier.bucketStats.map(b => b.label).join(' → ')})
                        </h3>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead className="bg-slate-100 dark:bg-slate-800 text-[10px] uppercase font-extrabold text-slate-600 dark:text-slate-300">
                                    <tr>
                                        <th className="py-2 px-3">Period</th>
                                        <th className="py-2 px-3 text-center">Date Span</th>
                                        <th className="py-2 px-3 text-center">Unique Visits</th>
                                        <th className="py-2 px-3 text-center">Target Achv %</th>
                                        <th className="py-2 px-3 text-center">School Coverage %</th>
                                        <th className="py-2 px-3 text-center">ICT Classes</th>
                                        <th className="py-2 px-3 text-center">Smart Classes</th>
                                        <th className="py-2 px-3 text-center">EduStat Hours</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {activeDossier.bucketStats.map(b => (
                                        <tr key={b.key}>
                                            <td className="py-2 px-3 font-extrabold text-slate-800 dark:text-slate-200">{b.label}</td>
                                            <td className="py-2 px-3 text-center text-slate-500">{formatDate(b.start)} – {formatDate(b.end)}</td>
                                            <td className="py-2 px-3 text-center font-bold">{b.visitsCount}</td>
                                            <td className="py-2 px-3 text-center font-bold">{b.targetPct}%</td>
                                            <td className="py-2 px-3 text-center font-black text-teal-700 dark:text-teal-400">{b.coveragePct}%</td>
                                            <td className="py-2 px-3 text-center font-bold">{b.ictClasses}</td>
                                            <td className="py-2 px-3 text-center font-bold">{b.smartClasses}</td>
                                            <td className="py-2 px-3 text-center font-bold">{Number(b.eduHours.toFixed(1))}h</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Blind-Spot Schools & Evaluated Visits Tables */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800">
                            <div className="flex justify-between items-center mb-3">
                                <h3 className="text-xs font-black uppercase tracking-wider text-rose-700 dark:text-rose-400">
                                    🚫 Blind-Spot Schools (0 Visits in Range: {activeDossier.blindSpotCount})
                                </h3>
                                {activeDossier.blindSpotSchools.length > 0 && (
                                    <button
                                        onClick={() => exportToExcel(activeDossier.blindSpotSchools, `${activeDossier.cc}_BlindSpot_Schools`)}
                                        className="text-[10px] font-extrabold px-2 py-1 rounded bg-teal-600 text-white hover:bg-teal-700"
                                    >
                                        ⬇ Export
                                    </button>
                                )}
                            </div>
                            <div className="max-h-72 overflow-y-auto space-y-1.5">
                                {activeDossier.blindSpotSchools.length === 0 ? (
                                    <p className="text-xs font-bold text-emerald-600 py-4 text-center">✓ All assigned schools visited in this period!</p>
                                ) : activeDossier.blindSpotSchools.map(b => (
                                    <div
                                        key={b.udise}
                                        onClick={() => onNavigateToSchool && onNavigateToSchool(b.udise)}
                                        className="flex justify-between items-center p-2.5 rounded-xl bg-rose-50/40 dark:bg-rose-950/10 border border-rose-100 dark:border-rose-900/30 cursor-pointer hover:border-teal-500 transition"
                                    >
                                        <div className="min-w-0">
                                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{b.schoolName}</div>
                                            <div className="text-[10px] text-slate-500 font-mono">{b.udise} · {b.block} · Edu: {b.eduHours}h · Staff: {b.staff}</div>
                                        </div>
                                        <span className="text-xs font-black text-rose-600 shrink-0 ml-2">
                                            {b.daysSince === 999 ? 'Never' : `${b.daysSince}d`}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800">
                            <div className="flex justify-between items-center mb-3">
                                <h3 className="text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                                    ⚡ Visit-by-Visit Quality & 10-Day Impact Log ({activeDossier.evaluatedVisits.length})
                                </h3>
                                {onDrillDown && activeDossier.evaluatedVisits.length > 0 && (
                                    <button
                                        onClick={() => onDrillDown(`Evaluated Visits - ${activeDossier.cc}`, activeDossier.evaluatedVisits)}
                                        className="text-[10px] font-bold text-teal-600 hover:underline"
                                    >
                                        Full Table 🔍
                                    </button>
                                )}
                            </div>
                            <div className="max-h-72 overflow-y-auto space-y-1.5">
                                {activeDossier.evaluatedVisits.length === 0 ? (
                                    <p className="text-xs text-slate-400 italic py-4 text-center">No assigned school visits logged by this CC in range.</p>
                                ) : activeDossier.evaluatedVisits.map((ev, i) => (
                                    <div
                                        key={i}
                                        onClick={() => onNavigateToSchool && onNavigateToSchool(ev.udise)}
                                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 cursor-pointer hover:border-teal-500 transition flex justify-between items-center gap-2"
                                    >
                                        <div className="min-w-0">
                                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{ev.schoolName}</div>
                                            <div className="text-[10px] text-slate-500">
                                                {formatDate(ev.date)} · Edu: {ev.preAvgHrs}→{ev.postAvgHrs}h ({ev.deltaHrs >= 0 ? `+${ev.deltaHrs}` : ev.deltaHrs}h) · Cls Delta: {ev.deltaCls >= 0 ? `+${ev.deltaCls}` : ev.deltaCls}/d
                                            </div>
                                        </div>
                                        <span className={`px-2 py-0.5 rounded text-[9.5px] font-black shrink-0 ${
                                            ev.impactLabel === 'High Impact' ? 'bg-emerald-100 text-emerald-700' :
                                                ev.impactLabel === 'Low Impact' ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700'
                                        }`}>
                                            {ev.impactLabel}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
