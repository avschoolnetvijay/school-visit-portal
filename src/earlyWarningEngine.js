import { parseDateRobust, getMonthsInRange, parseTimeToHours } from './utils.js';
import {
    toYMD,
    evaluateSubmissionCompliance,
    isAutoVisitOutRecord,
} from './visit360AuditUtils.js';

export const DEFAULT_PENALTY_CONFIG = {
    visitShortageRate: 500,   // Confirmed: Rs 500 per 1 missed visit shortage
    smartIctMissRate: 0,      // Optional SLA rate per Smart+ICT missing visit day
    offlineDeviceRate: 0,     // Optional SLA rate per dead/offline PC
    vacantSchoolRate: 0,      // Optional SLA rate per vacant school (>15d)
    dropThresholdDays: 5,     // Confirmed: 5 active days silence threshold
};

const EDU_APPS = [
    'jguruji', 'smart board', 'office', 'browser', 'acrobat', 'pdf',
    'arduino', 'audacity', 'photoshop', 'msteam', 'zoom', 'bluefish editor',
    'adobe', 'note', 'notepad', 'vlc', 'eyeris',
];
const NON_EDU_APPS = ['youtube', 'whatsapp', 'chatgpt', 'games', 'bluestacks', 'filmora'];

const cleanUdise = (u) => {
    const s = String(u ?? '').trim();
    return s.endsWith('.0') ? s.slice(0, -2) : s;
};

const getValCI = (row, keyMatch) => {
    if (!row) return null;
    const lower = keyMatch.toLowerCase();
    const k = Object.keys(row).find((key) => key.toLowerCase().includes(lower));
    return k ? row[k] : null;
};

const normManpowerStatus = (raw) => {
    const u = String(raw || '').trim().toUpperCase();
    if (!u || u.includes('WORKING') || u.includes('ACTIVE')) return 'Active';
    if (u.includes('RESIGN') || u.includes('LEFT') || u.includes('VACANT') || u.includes('TERMINAT')) return 'Vacant';
    return 'Pending';
};

const classifyApp = (procName) => {
    const n = String(procName || '').trim().toLowerCase();
    if (!n) return 'system';
    if (n === 'uptime') return 'uptime';
    if (n.includes('jguruji')) return 'jguruji';
    if (EDU_APPS.some((a) => n === a || n.includes(a))) return 'educational';
    if (NON_EDU_APPS.some((a) => n === a || n.includes(a))) return 'nonEducational';
    return 'system';
};

export function computeEarlyWarningOperations({
    schools = [],
    visits = [],
    jhpmsLab = [],
    edustat = [],
    edustatMaster = [],
    edustatApp = [],
    manpower = [],
    visit360 = [],
    startDate = '',
    endDate = '',
    selZones = [],
    selProjects = [],
    selDistricts = [],
    selBlocks = [],
    selCCs = [],
    selSchools = [],
    workingDays = '',
    ccNameMapping = {},
    penaltyConfig = DEFAULT_PENALTY_CONFIG,
}) {
    const cfg = { ...DEFAULT_PENALTY_CONFIG, ...(penaltyConfig || {}) };
    const dropDaysWindow = Math.max(1, Number(cfg.dropThresholdDays) || 5);

    const resolveCC = (rawName) => {
        const s = String(rawName || '').trim();
        if (!s) return 'Unassigned';
        return ccNameMapping[s] || s;
    };

    // 1. Scope schools matching active global filters
    let fSchools = schools || [];
    if (selZones?.length) fSchools = fSchools.filter((s) => selZones.includes(s.zone));
    if (selProjects?.length) fSchools = fSchools.filter((s) => selProjects.includes(s.project_name));
    if (selDistricts?.length) fSchools = fSchools.filter((s) => selDistricts.includes(s.district));
    if (selBlocks?.length) fSchools = fSchools.filter((s) => selBlocks.includes(s.block));
    if (selCCs?.length) {
        fSchools = fSchools.filter((s) => {
            const raw = String(s.visitor_name || '').trim();
            const res = resolveCC(raw);
            return selCCs.includes(res) || selCCs.includes(raw);
        });
    }
    if (selSchools?.length) {
        fSchools = fSchools.filter((s) => selSchools.includes(s.school_name || s.school));
    }

    const schoolByUdise = {};
    const allowedUdises = new Set();
    fSchools.forEach((s) => {
        const u = cleanUdise(s.udise_code || s.udise);
        if (u) {
            allowedUdises.add(u);
            schoolByUdise[u] = s;
        }
    });

    const startD = parseDateRobust(startDate);
    const endD = parseDateRobust(endDate);
    const rangeDays = startD && endD ? Math.max(1, Math.round((endD - startD) / 86400000) + 1) : 30;
    const months = getMonthsInRange(startD || new Date(), endD || new Date());
    const validWdays = Number(workingDays) >= 1 ? Number(workingDays) : rangeDays;
    const baselineDate = endD || new Date();

    const inRange = (dStr) => {
        if (!dStr) return false;
        if (startDate && dStr < startDate) return false;
        if (endDate && dStr > endDate) return false;
        return true;
    };

    // Elapsed pace estimation inside period
    const todayYMD = toYMD(new Date());
    const effectiveNowYMD = endDate && todayYMD > endDate ? endDate : (todayYMD < startDate ? startDate : todayYMD);
    const effNowD = parseDateRobust(effectiveNowYMD) || baselineDate;
    const elapsedDays = startD ? Math.max(1, Math.min(rangeDays, Math.round((effNowD - startD) / 86400000) + 1)) : rangeDays;
    const periodProgressRatio = Math.min(1, elapsedDays / Math.max(1, rangeDays));

    // 2. Index Manpower per UDISE (prefer Active/Working if multiple rows)
    const mpByUdise = {};
    (manpower || []).forEach((m) => {
        const u = cleanUdise(m.udise || m.udise_code || getValCI(m, 'udise'));
        if (!u || !allowedUdises.has(u)) return;
        const rawSt = String(m.status || m.working_status || getValCI(m, 'status') || '').trim();
        const norm = normManpowerStatus(rawSt);
        const rec = {
            norm,
            rawStatus: rawSt || norm,
            instName: String(m.instructorName || m.instructor_name || m.instructor || getValCI(m, 'instructor') || '').trim(),
            joiningDate: m.joiningDate || m.joining_date || getValCI(m, 'joining') || '',
            statusDate: m.statusDate || m.status_date || m.resignationDate || m.resignation_date || '',
        };
        if (!mpByUdise[u] || norm === 'Active') {
            mpByUdise[u] = rec;
        }
    });

    // 3. Index Visits (ICT vs Smart, Smart+ICT compliance, all-time last visit, submitdate compliance)
    const ictDatesByUdise = {};
    const smartDatesByUdise = {};
    const allTimeLastVisitByUdise = {};
    const visitDayFacilities = {}; // udise__date -> { hasIct, hasSmart, cc, visits: [] }
    const activeVisitsList = [];

    (visits || []).forEach((v) => {
        const u = cleanUdise(v.udise_code || v.udise);
        if (!u || !allowedUdises.has(u)) return;
        const dStr = toYMD(parseDateRobust(v.visit_date));
        if (!dStr) return;

        if (!allTimeLastVisitByUdise[u] || dStr > allTimeLastVisitByUdise[u]) {
            allTimeLastVisitByUdise[u] = dStr;
        }
        if (!inRange(dStr)) return;

        const tLow = String(v.visit_type || '').toLowerCase();
        const isIct = tLow.includes('ict');
        const isSmart = tLow.includes('smart');
        const cc = resolveCC(v.visitor_name || v.cc_name || schoolByUdise[u]?.visitor_name);

        if (isIct) {
            if (!ictDatesByUdise[u]) ictDatesByUdise[u] = new Set();
            ictDatesByUdise[u].add(dStr);
        }
        if (isSmart) {
            if (!smartDatesByUdise[u]) smartDatesByUdise[u] = new Set();
            smartDatesByUdise[u].add(dStr);
        }

        const vdKey = `${u}__${dStr}`;
        if (!visitDayFacilities[vdKey]) {
            visitDayFacilities[vdKey] = { udise: u, date: dStr, cc, hasIct: false, hasSmart: false, rows: [] };
        }
        if (isIct) visitDayFacilities[vdKey].hasIct = true;
        if (isSmart) visitDayFacilities[vdKey].hasSmart = true;
        visitDayFacilities[vdKey].rows.push(v);

        activeVisitsList.push({ ...v, _udise: u, _dateStr: dStr, _cc: cc });
    });

    // 4. Index Visit 360 logs (Match, Auto-Out, Day < 4 hrs, Submit Time Audit)
    const v360ByCcDateUdise = {}; // cc__date__udise -> record
    const v360ByUdiseDate = {};   // udise__date -> record
    const v360DayShifts = {};     // cc__date -> dayShift
    const v360SchoolHrsByCcDate = {}; // cc__date -> total school duration
    const autoOutByUdise = {};    // udise -> count
    const cc360Stats = {};        // cc -> { autoOutVisits, lowFieldDays: Set, over1KmCount, matchedSubmitGaps, totalSubmitChecked }

    (visit360 || []).forEach((r) => {
        const dStr = toYMD(parseDateRobust(r.visit_date));
        if (!inRange(dStr)) return;
        const cc = resolveCC(r.staff_name);
        const typeLow = String(r.visit_type || '').toLowerCase();
        const dur = parseFloat(r.duration) || 0;

        if (!cc360Stats[cc]) {
            cc360Stats[cc] = {
                autoOutVisits: 0,
                lowFieldDays: new Set(),
                lateSubmitVisits: 0,
                graceSubmitVisits: 0,
                onSiteSubmitVisits: 0,
                beforeInSubmitVisits: 0,
            };
        }

        if (typeLow.includes('day')) {
            v360DayShifts[`${cc}__${dStr}`] = dur;
        } else if (typeLow.includes('school')) {
            const u = cleanUdise(r.udise_code || r.udise);
            if (u) {
                v360ByCcDateUdise[`${cc}__${dStr}__${u}`] = r;
                v360ByUdiseDate[`${u}__${dStr}`] = r;
            }
            const k = `${cc}__${dStr}`;
            v360SchoolHrsByCcDate[k] = (v360SchoolHrsByCcDate[k] || 0) + dur;

            if (isAutoVisitOutRecord(r)) {
                cc360Stats[cc].autoOutVisits++;
                if (u && allowedUdises.has(u)) {
                    autoOutByUdise[u] = (autoOutByUdise[u] || 0) + 1;
                }
            }
        }
    });

    Object.keys(v360DayShifts).forEach((ccDateKey) => {
        const [cc, dStr] = ccDateKey.split('__');
        const schoolHrs = v360SchoolHrsByCcDate[ccDateKey] || 0;
        if (schoolHrs < 4.0 && cc360Stats[cc]) {
            cc360Stats[cc].lowFieldDays.add(dStr);
        }
    });

    // Evaluate submitdate compliance across all filtered school-visit days
    const lateSubmitByUdise = {}; // udise -> count
    const smartIctMissByUdise = {}; // udise -> count
    Object.values(visitDayFacilities).forEach((vd) => {
        if (!vd.hasIct || !vd.hasSmart) {
            smartIctMissByUdise[vd.udise] = (smartIctMissByUdise[vd.udise] || 0) + 1;
        }
        const s360 = v360ByCcDateUdise[`${vd.cc}__${vd.date}__${vd.udise}`] || v360ByUdiseDate[`${vd.udise}__${vd.date}`] || null;
        const evalRes = evaluateSubmissionCompliance({
            portalVisits: vd.rows,
            s360Record: s360,
            visitDateStr: vd.date,
        });
        if (!cc360Stats[vd.cc]) {
            cc360Stats[vd.cc] = {
                autoOutVisits: 0, lowFieldDays: new Set(), lateSubmitVisits: 0,
                graceSubmitVisits: 0, onSiteSubmitVisits: 0, beforeInSubmitVisits: 0,
            };
        }
        if (evalRes.status === 'BEFORE_IN') {
            cc360Stats[vd.cc].beforeInSubmitVisits++;
            cc360Stats[vd.cc].lateSubmitVisits++;
            lateSubmitByUdise[vd.udise] = (lateSubmitByUdise[vd.udise] || 0) + 1;
        } else if (evalRes.isGap) {
            cc360Stats[vd.cc].lateSubmitVisits++;
            lateSubmitByUdise[vd.udise] = (lateSubmitByUdise[vd.udise] || 0) + 1;
        } else if (evalRes.isGrace) {
            cc360Stats[vd.cc].graceSubmitVisits++;
        } else if (evalRes.isCompliant) {
            cc360Stats[vd.cc].onSiteSubmitVisits++;
        }
    });

    // 5. Index JHPMS Lab Data (per UDISE + active dates for 5-Day Drop detection)
    const jhpmsClusterDatesSet = new Set();
    const jhpmsByUdise = {}; // udise -> { theory, practical, smart, total, dates: Set }
    const jhpmsDatesByUdise = {}; // udise -> Set(YYYY-MM-DD)

    (jhpmsLab || []).forEach((j) => {
        const u = cleanUdise(j.udise || j.udise_code || getValCI(j, 'udise'));
        if (!u || !allowedUdises.has(u)) return;
        const dStr = toYMD(parseDateRobust(j.date || getValCI(j, 'date')));
        if (!inRange(dStr)) return;

        jhpmsClusterDatesSet.add(dStr);
        if (!jhpmsDatesByUdise[u]) jhpmsDatesByUdise[u] = new Set();
        jhpmsDatesByUdise[u].add(dStr);

        if (!jhpmsByUdise[u]) jhpmsByUdise[u] = { theory: 0, practical: 0, smart: 0, total: 0, lastDate: '' };
        const rec = jhpmsByUdise[u];
        if (!rec.lastDate || dStr > rec.lastDate) rec.lastDate = dStr;

        const labType = String(j.labType || j.lab_type || getValCI(j, 'lab') || '').toUpperCase();
        const subject = String(j.subject || getValCI(j, 'sub') || '').toUpperCase();
        const tp = String(j.theoryPractical || j.theory_practical || getValCI(j, 'theory') || '').toUpperCase();

        if (subject.split(/[^A-Z0-9]+/).includes('MIS')) return;
        if (labType.includes('ICT') && subject.includes('COMPUTER')) {
            if (tp.includes('PRACTICAL')) rec.practical++;
            else rec.theory++;
            rec.total++;
        } else if (labType.includes('SMART')) {
            rec.smart++;
            rec.total++;
        }
    });

    const sortedJhpmsDates = Array.from(jhpmsClusterDatesSet).sort();
    const lastNJhpmsDates = new Set(sortedJhpmsDates.slice(-dropDaysWindow));

    // 6. Index EduStat Daily Logs (per UDISE & per Serial + trailing 5 active days check)
    const eduClusterDatesSet = new Set();
    const eduHoursByUdise = {};
    const eduDatesByUdise = {};
    const eduBySerial = {}; // serial -> { totalHours, lastDate, activeDates: Set }

    (edustat || []).forEach((e) => {
        const u = cleanUdise(e.udise || e.udise_code || getValCI(e, 'udise'));
        if (!u || !allowedUdises.has(u)) return;
        const dStr = toYMD(parseDateRobust(e.date || getValCI(e, 'date')));
        if (!inRange(dStr)) return;

        const hrs = typeof e.hours === 'number' ? e.hours : parseTimeToHours(e.hours || e.usage_hours || 0);
        const safeHrs = Number(hrs) || 0;
        const serial = String(e.serial || '').trim();

        if (safeHrs > 0) {
            eduClusterDatesSet.add(dStr);
            if (!eduDatesByUdise[u]) eduDatesByUdise[u] = new Set();
            eduDatesByUdise[u].add(dStr);
        }
        eduHoursByUdise[u] = (eduHoursByUdise[u] || 0) + safeHrs;

        if (serial) {
            if (!eduBySerial[serial]) eduBySerial[serial] = { totalHours: 0, lastDate: '', activeDates: new Set() };
            eduBySerial[serial].totalHours += safeHrs;
            if (safeHrs > 0) {
                eduBySerial[serial].activeDates.add(dStr);
                if (!eduBySerial[serial].lastDate || dStr > eduBySerial[serial].lastDate) {
                    eduBySerial[serial].lastDate = dStr;
                }
            }
        }
    });

    const sortedEduDates = Array.from(eduClusterDatesSet).sort();
    const lastNEduDates = new Set(sortedEduDates.slice(-dropDaysWindow));

    // 7. Index EduStat App Usage (jGuruji, Educational vs Non-Educational misuse, Uptime) per UDISE & Serial
    const appByUdise = {};  // udise -> { uptime, jguruji, educational, nonEducational, topNonEdu }
    const appBySerial = {}; // serial -> { uptime, jguruji, educational, nonEducational }

    (edustatApp || []).forEach((a) => {
        const u = cleanUdise(a.udise || a.udise_code || getValCI(a, 'udise'));
        if (!u || !allowedUdises.has(u)) return;
        const dStr = toYMD(parseDateRobust(a.date || getValCI(a, 'date')));
        if (dStr && !inRange(dStr)) return;

        const hrs = parseTimeToHours(a.hours || a.duration || 0);
        if (hrs <= 0) return;
        const proc = String(a.processName || a.app_name || getValCI(a, 'process') || '').trim();
        const cat = classifyApp(proc);
        const serial = String(a.serial || '').trim();

        if (!appByUdise[u]) appByUdise[u] = { uptime: 0, jguruji: 0, educational: 0, nonEducational: 0, nonEduNames: new Set() };
        if (cat === 'uptime') appByUdise[u].uptime += hrs;
        else if (cat === 'jguruji') {
            appByUdise[u].jguruji += hrs;
            appByUdise[u].educational += hrs;
        } else if (cat === 'educational') {
            appByUdise[u].educational += hrs;
        } else if (cat === 'nonEducational') {
            appByUdise[u].nonEducational += hrs;
            if (proc) appByUdise[u].nonEduNames.add(proc);
        }

        if (serial) {
            if (!appBySerial[serial]) appBySerial[serial] = { uptime: 0, jguruji: 0, educational: 0, nonEducational: 0 };
            if (cat === 'uptime') appBySerial[serial].uptime += hrs;
            else if (cat === 'jguruji') {
                appBySerial[serial].jguruji += hrs;
                appBySerial[serial].educational += hrs;
            } else if (cat === 'educational') appBySerial[serial].educational += hrs;
            else if (cat === 'nonEducational') appBySerial[serial].nonEducational += hrs;
        }
    });

    // 8. Build Device-Serial Early Warning Register (`edustat_master` joined with `edustat` & `edustat_app`)
    const deviceSummaryByUdise = {}; // udise -> { total, installed, active, dead, drop5d, pendingInstall, nonEduHeavy }
    const deviceRows = [];

    (edustatMaster || []).forEach((m) => {
        const u = cleanUdise(m.udise || m.udise_code || getValCI(m, 'udise'));
        if (!u || !allowedUdises.has(u)) return;
        const sch = schoolByUdise[u];
        const serial = String(m.serial || '').trim();
        const isInstalled = String(m.installed || '').trim().toUpperCase() === 'YES';
        const dType = String(m.deviceType || m.device_type || getValCI(m, 'type') || 'PC').trim();
        const eduRec = (serial && eduBySerial[serial]) || { totalHours: 0, lastDate: '', activeDates: new Set() };
        const appRec = (serial && appBySerial[serial]) || { uptime: 0, jguruji: 0, educational: 0, nonEducational: 0 };

        if (!deviceSummaryByUdise[u]) {
            deviceSummaryByUdise[u] = { total: 0, installed: 0, synced: 0, dead: 0, drop5d: 0, pendingInstall: 0 };
        }
        const ds = deviceSummaryByUdise[u];
        ds.total++;
        if (!isInstalled) ds.pendingInstall++;
        else ds.installed++;

        let hadActivityInLast5 = false;
        if (lastNEduDates.size > 0 && eduRec.activeDates.size > 0) {
            for (const dt of lastNEduDates) {
                if (eduRec.activeDates.has(dt)) {
                    hadActivityInLast5 = true;
                    break;
                }
            }
        }

        let devStatus = 'Healthy';
        let severity = 'low';
        if (!isInstalled) {
            devStatus = 'Not Installed';
            severity = 'high';
        } else if (eduRec.totalHours === 0) {
            ds.dead++;
            devStatus = 'Dead / 0 Hrs Sync';
            severity = 'critical';
        } else {
            ds.synced++;
            if (sortedEduDates.length >= dropDaysWindow && !hadActivityInLast5) {
                ds.drop5d++;
                devStatus = `5-Day Sync Drop (Stopped > ${dropDaysWindow}d)`;
                severity = 'high';
            } else if (appRec.nonEducational > appRec.educational && appRec.nonEducational >= 1) {
                devStatus = 'Non-Edu Misuse Heavy';
                severity = 'medium';
            } else if ((eduRec.totalHours / Math.max(1, validWdays)) < 0.5) {
                devStatus = 'Low Daily Run (<0.5h/d)';
                severity = 'medium';
            }
        }

        if (devStatus !== 'Healthy') {
            deviceRows.push({
                udise: u,
                schoolName: sch?.school_name || u,
                project: sch?.project_name || '-',
                district: sch?.district || '-',
                block: sch?.block || '-',
                cc: resolveCC(sch?.visitor_name),
                serial: serial || 'N/A',
                deviceType: dType,
                installed: isInstalled ? 'YES' : 'NO',
                totalHours: Number(eduRec.totalHours.toFixed(1)),
                lastSyncDate: eduRec.lastDate || 'Never',
                jgurujiHours: Number(appRec.jguruji.toFixed(1)),
                nonEduHours: Number(appRec.nonEducational.toFixed(1)),
                status: devStatus,
                severity,
            });
        }
    });

    // 9. Build Unified School Triage Rows + Rollup Aggregates
    const schoolTriageRows = [];
    const contentGapRows = [];
    const ccAgg = {};
    const projectPenaltyMap = {};
    const districtPenaltyMap = {};

    let totalTargetVisits = 0;
    let totalAchievedVisits = 0;
    let totalShortageVisits = 0;
    let totalVisitPenalty = 0;
    let totalOptionalSlaPenalty = 0;

    let zeroVisitCount = 0;
    let drop5dEduSchoolsCount = 0;
    let drop5dJhpmsSchoolsCount = 0;
    let contentDarkSchoolsCount = 0;
    let zeroJgurujiSchoolsCount = 0;
    let nonEduMisuseSchoolsCount = 0;
    let theoryOnlySchoolsCount = 0;
    let zeroSmartSchoolsCount = 0;
    let lockedLabCount = 0;
    let vacantLongCount = 0;

    fSchools.forEach((s) => {
        const u = cleanUdise(s.udise_code || s.udise);
        const cc = resolveCC(s.visitor_name);
        const proj = String(s.project_name || 'Unassigned').trim() || 'Unassigned';
        const dist = String(s.district || 'Unknown').trim() || 'Unknown';
        const blk = String(s.block || '-').trim() || '-';

        const monthlyTgt = Math.max(1, Number(s.monthly_target) || 1);
        const targetVisits = monthlyTgt * months;
        const achievedVisits = ictDatesByUdise[u]?.size || 0;
        const smartVisits = smartDatesByUdise[u]?.size || 0;
        const shortageVisits = Math.max(0, targetVisits - achievedVisits);
        const lastVisit = allTimeLastVisitByUdise[u] || '';

        const mp = mpByUdise[u] || { norm: 'Vacant', rawStatus: 'Vacant', instName: '' };
        const jhp = jhpmsByUdise[u] || { theory: 0, practical: 0, smart: 0, total: 0, lastDate: '' };
        const eduHrs = Number((eduHoursByUdise[u] || 0).toFixed(1));
        const dev = deviceSummaryByUdise[u] || { total: 0, installed: 0, synced: 0, dead: 0, drop5d: 0, pendingInstall: 0 };
        const app = appByUdise[u] || { uptime: 0, jguruji: 0, educational: 0, nonEducational: 0, nonEduNames: new Set() };

        // JHPMS updated without EduStat days for this school
        const jDates = jhpmsDatesByUdise[u] || new Set();
        const eDates = eduDatesByUdise[u] || new Set();
        let jhpmsNoEduDays = 0;
        jDates.forEach((dStr) => {
            if (!eDates.has(dStr)) jhpmsNoEduDays++;
        });

        // 5-Day Early Drop Detection
        let hasEduInLast5 = false;
        if (lastNEduDates.size > 0 && eDates.size > 0) {
            for (const dStr of lastNEduDates) {
                if (eDates.has(dStr)) { hasEduInLast5 = true; break; }
            }
        }
        const isEduDrop5d = sortedEduDates.length >= dropDaysWindow && eduHrs > 0 && !hasEduInLast5;

        let hasJhpmsInLast5 = false;
        if (lastNJhpmsDates.size > 0 && jDates.size > 0) {
            for (const dStr of lastNJhpmsDates) {
                if (jDates.has(dStr)) { hasJhpmsInLast5 = true; break; }
            }
        }
        const isJhpmsDrop5d = sortedJhpmsDates.length >= dropDaysWindow && jhp.total > 0 && !hasJhpmsInLast5;

        if (isEduDrop5d) drop5dEduSchoolsCount++;
        if (isJhpmsDrop5d) drop5dJhpmsSchoolsCount++;

        // Content & Pedagogy Gap Checks
        const hasAppData = app.uptime > 0 || app.educational > 0 || app.nonEducational > 0;
        const isContentDark = app.uptime >= 2 && app.educational === 0;
        const isZeroJguruji = (hasAppData || eduHrs > 2) && app.jguruji === 0;
        const isNonEduHeavy = app.nonEducational >= 2 && app.nonEducational > app.educational;
        const isTheoryOnly = jhp.theory >= 3 && jhp.practical === 0;
        const isZeroSmart = validWdays >= 5 && jhp.smart === 0;

        if (isContentDark) contentDarkSchoolsCount++;
        if (isZeroJguruji) zeroJgurujiSchoolsCount++;
        if (isNonEduHeavy) nonEduMisuseSchoolsCount++;
        if (isTheoryOnly) theoryOnlySchoolsCount++;
        if (isZeroSmart) zeroSmartSchoolsCount++;

        if (isContentDark || isZeroJguruji || isNonEduHeavy || isTheoryOnly || isZeroSmart || jhpmsNoEduDays >= 3) {
            const cTags = [];
            if (isContentDark) cTags.push('PC On / 0 Edu Content');
            if (isZeroJguruji && !isContentDark) cTags.push('0 jGuruji Usage');
            if (isNonEduHeavy) cTags.push(`Non-Edu Heavy (${Array.from(app.nonEduNames).slice(0, 2).join(', ') || 'Other'})`);
            if (isTheoryOnly) cTags.push('Only Theory (0 Practical)');
            if (isZeroSmart) cTags.push('0 Smart Class');
            if (jhpmsNoEduDays >= 3) cTags.push(`${jhpmsNoEduDays}d JHPMS-Yes / EduStat-No`);
            contentGapRows.push({
                udise: u,
                schoolName: s.school_name || u,
                district: dist,
                cc,
                uptimeHrs: Number(app.uptime.toFixed(1)),
                jgurujiHrs: Number(app.jguruji.toFixed(1)),
                eduAppHrs: Number(app.educational.toFixed(1)),
                nonEduHrs: Number(app.nonEducational.toFixed(1)),
                theory: jhp.theory,
                practical: jhp.practical,
                smart: jhp.smart,
                jhpmsNoEduDays,
                contentTags: cTags,
            });
        }

        // Vacancy days check
        let vacantDays = null;
        if (mp.norm === 'Vacant' && mp.statusDate) {
            const sd = parseDateRobust(mp.statusDate);
            if (sd) vacantDays = Math.max(0, Math.floor((baselineDate - sd) / 86400000));
        }
        const isVacantAlert = mp.norm === 'Vacant' && (vacantDays === null ? jhp.total === 0 : vacantDays >= 15);
        const isLockedLab = mp.norm === 'Active' && eduHrs === 0 && jhp.total === 0 && validWdays >= 3;
        if (isVacantAlert) vacantLongCount++;
        if (isLockedLab) lockedLabCount++;
        if (achievedVisits === 0) zeroVisitCount++;

        // Penalty Calculation
        const visitPenalty = shortageVisits * (Number(cfg.visitShortageRate) || 0);
        const smartIctMisses = smartIctMissByUdise[u] || 0;
        const optPenalty =
            smartIctMisses * (Number(cfg.smartIctMissRate) || 0) +
            (dev.dead + dev.pendingInstall) * (Number(cfg.offlineDeviceRate) || 0) +
            (isVacantAlert ? 1 : 0) * (Number(cfg.vacantSchoolRate) || 0);

        totalTargetVisits += targetVisits;
        totalAchievedVisits += achievedVisits;
        totalShortageVisits += shortageVisits;
        totalVisitPenalty += visitPenalty;
        totalOptionalSlaPenalty += optPenalty;

        // Build Consolidated Risk Score & Tags
        const gapTags = [];
        let riskScore = 0;

        if (achievedVisits === 0) {
            gapTags.push({ label: `0 Visit (-${shortageVisits})`, tone: 'rose', cat: 'visit' });
            riskScore += 28;
        } else if (shortageVisits > 0) {
            gapTags.push({ label: `Short -${shortageVisits} Visits`, tone: 'amber', cat: 'visit' });
            riskScore += 15 + Math.min(15, shortageVisits * 5);
        }
        if (isLockedLab) {
            gapTags.push({ label: 'Locked Lab (0 Cls / 0h)', tone: 'rose', cat: 'school' });
            riskScore += 25;
        }
        if (isVacantAlert) {
            gapTags.push({ label: vacantDays !== null ? `Vacant ${vacantDays}d` : 'Instructor Vacant', tone: 'rose', cat: 'manpower' });
            riskScore += 20;
        }
        if (isEduDrop5d) {
            gapTags.push({ label: `5d EduStat Drop`, tone: 'orange', cat: 'device' });
            riskScore += 16;
        }
        if (isJhpmsDrop5d) {
            gapTags.push({ label: `5d JHPMS Drop`, tone: 'orange', cat: 'school' });
            riskScore += 14;
        }
        if (dev.dead > 0 || dev.pendingInstall > 0) {
            gapTags.push({ label: `PC Gap (${dev.dead} Dead, ${dev.pendingInstall} Uninst)`, tone: 'purple', cat: 'device' });
            riskScore += 12;
        }
        if (isContentDark || isZeroJguruji) {
            gapTags.push({ label: isContentDark ? 'Content Dark (0 Edu)' : '0 jGuruji', tone: 'pink', cat: 'content' });
            riskScore += isContentDark ? 14 : 8;
        }
        if (isNonEduHeavy) {
            gapTags.push({ label: 'Non-Edu Misuse', tone: 'rose', cat: 'content' });
            riskScore += 12;
        }
        if (isTheoryOnly) {
            gapTags.push({ label: '0 Practical Classes', tone: 'amber', cat: 'content' });
            riskScore += 8;
        }
        if (lateSubmitByUdise[u] > 0) {
            gapTags.push({ label: `Late Submit (${lateSubmitByUdise[u]}x)`, tone: 'rose', cat: 'cc' });
            riskScore += 10;
        }
        if (autoOutByUdise[u] > 0) {
            gapTags.push({ label: `Auto Visit-Out (${autoOutByUdise[u]}x)`, tone: 'orange', cat: 'cc' });
            riskScore += 8;
        }
        if (jhpmsNoEduDays >= 3) {
            gapTags.push({ label: `JHPMS Yes/Edu No (${jhpmsNoEduDays}d)`, tone: 'indigo', cat: 'device' });
            riskScore += 6;
        }

        const clampedRisk = Math.min(100, riskScore);
        const priority = clampedRisk >= 50 ? 'P1 - Critical' : clampedRisk >= 25 ? 'P2 - High' : clampedRisk > 0 ? 'P3 - Watch' : 'Healthy';

        // Primary Action Owner Assignment
        let owner = 'On Track';
        let recommendedAction = 'Maintain weekly monitoring & daily lab sync';
        if (isVacantAlert) {
            owner = 'HR Team';
            recommendedAction = 'Deploy replacement ICT Instructor urgently & check unauthorized usage';
        } else if (isLockedLab || dev.dead >= Math.max(2, Math.ceil(dev.installed * 0.5)) || dev.pendingInstall > 0) {
            owner = 'Tech Support';
            recommendedAction = isLockedLab
                ? 'Inspect lab power/internet lock immediately with HM & CC'
                : `Restore ${dev.dead} offline PCs & install ${dev.pendingInstall} pending units`;
        } else if (shortageVisits > 0 || (lateSubmitByUdise[u] || 0) > 0 || (autoOutByUdise[u] || 0) > 0) {
            owner = 'CC / DEF';
            recommendedAction = shortageVisits > 0
                ? `Schedule ${shortageVisits} visit(s) urgently to avoid ₹${visitPenalty.toLocaleString('en-IN')} shortage penalty`
                : 'Enforce on-site report submit before 4 PM & manual Visit-Out punch';
        } else if (isEduDrop5d || isJhpmsDrop5d) {
            owner = 'CC / DEF';
            recommendedAction = `Verify why school stopped logging in last ${dropDaysWindow} active days`;
        } else if (isContentDark || isZeroJguruji || isNonEduHeavy || isTheoryOnly) {
            owner = 'Instructor Coaching';
            recommendedAction = isTheoryOnly
                ? 'Enforce daily hands-on Practical lab sessions & jGuruji usage'
                : 'Audit EduStat apps: block non-edu misuse & enforce jGuruji content delivery';
        }

        schoolTriageRows.push({
            udise: u,
            schoolName: s.school_name || u,
            project: proj,
            district: dist,
            block: blk,
            cc,
            instructor: mp.instName || (mp.norm === 'Vacant' ? 'Vacant' : '-'),
            instructorStatus: mp.rawStatus,
            targetVisits,
            achievedVisits,
            smartVisits,
            shortageVisits,
            visitPenalty,
            optPenalty,
            totalPenalty: visitPenalty + optPenalty,
            lastVisit: lastVisit || 'Never',
            eduHrs,
            jhpmsTotal: jhp.total,
            theory: jhp.theory,
            practical: jhp.practical,
            smartCls: jhp.smart,
            devTotal: dev.total,
            devInstalled: dev.installed,
            devSynced: dev.synced,
            devDead: dev.dead,
            devDrop5d: dev.drop5d,
            jgurujiHrs: Number(app.jguruji.toFixed(1)),
            nonEduHrs: Number(app.nonEducational.toFixed(1)),
            gapTags,
            riskScore: clampedRisk,
            priority,
            owner,
            recommendedAction,
            flags: {
                hasPenalty: visitPenalty > 0,
                isZeroVisit: achievedVisits === 0,
                isDrop5d: isEduDrop5d || isJhpmsDrop5d,
                isDeviceGap: dev.dead > 0 || dev.pendingInstall > 0 || dev.drop5d > 0,
                isContentGap: isContentDark || isZeroJguruji || isNonEduHeavy || isTheoryOnly || isZeroSmart,
                isManpowerGap: isVacantAlert,
                isComplianceGap: (lateSubmitByUdise[u] || 0) > 0 || (autoOutByUdise[u] || 0) > 0 || smartIctMisses > 0,
            },
        });

        // CC Rollup
        if (!ccAgg[cc]) {
            ccAgg[cc] = {
                cc, districts: new Set(), projects: new Set(),
                totalSchools: 0, visitedSchools: 0, zeroVisitSchools: 0,
                targetVisits: 0, achievedVisits: 0, shortageVisits: 0, visitPenalty: 0,
                drop5dSchools: 0, lockedLabs: 0, vacantSchools: 0,
                contentGapSchools: 0, deadDevices: 0, pendingDevices: 0,
            };
        }
        const c = ccAgg[cc];
        c.districts.add(dist);
        c.projects.add(proj);
        c.totalSchools++;
        if (achievedVisits > 0) c.visitedSchools++;
        else c.zeroVisitSchools++;
        c.targetVisits += targetVisits;
        c.achievedVisits += achievedVisits;
        c.shortageVisits += shortageVisits;
        c.visitPenalty += visitPenalty;
        if (isEduDrop5d || isJhpmsDrop5d) c.drop5dSchools++;
        if (isLockedLab) c.lockedLabs++;
        if (isVacantAlert) c.vacantSchools++;
        if (isContentDark || isNonEduHeavy || isTheoryOnly) c.contentGapSchools++;
        c.deadDevices += dev.dead;
        c.pendingDevices += dev.pendingInstall;

        // Project & District Penalty Rollups
        if (!projectPenaltyMap[proj]) projectPenaltyMap[proj] = { name: proj, schools: 0, shortageSchools: 0, target: 0, achieved: 0, shortage: 0, penalty: 0 };
        projectPenaltyMap[proj].schools++;
        if (shortageVisits > 0) projectPenaltyMap[proj].shortageSchools++;
        projectPenaltyMap[proj].target += targetVisits;
        projectPenaltyMap[proj].achieved += achievedVisits;
        projectPenaltyMap[proj].shortage += shortageVisits;
        projectPenaltyMap[proj].penalty += visitPenalty;

        if (!districtPenaltyMap[dist]) districtPenaltyMap[dist] = { name: dist, schools: 0, shortageSchools: 0, target: 0, achieved: 0, shortage: 0, penalty: 0 };
        districtPenaltyMap[dist].schools++;
        if (shortageVisits > 0) districtPenaltyMap[dist].shortageSchools++;
        districtPenaltyMap[dist].target += targetVisits;
        districtPenaltyMap[dist].achieved += achievedVisits;
        districtPenaltyMap[dist].shortage += shortageVisits;
        districtPenaltyMap[dist].penalty += visitPenalty;
    });

    schoolTriageRows.sort((a, b) => b.riskScore - a.riskScore || b.visitPenalty - a.visitPenalty);

    const ccScorecardRows = Object.values(ccAgg).map((c) => {
        const vStats = cc360Stats[c.cc] || { autoOutVisits: 0, lowFieldDays: new Set(), lateSubmitVisits: 0, graceSubmitVisits: 0, onSiteSubmitVisits: 0 };
        const achvPct = c.targetVisits > 0 ? Math.round((c.achievedVisits / c.targetVisits) * 100) : 0;
        const expectedPacePct = Math.round(periodProgressRatio * 100);
        const isPaceBehind = c.targetVisits > 0 && achvPct + 15 < expectedPacePct;
        const ccRiskPoints =
            Math.min(40, c.shortageVisits * 3) +
            Math.min(20, c.zeroVisitSchools * 2) +
            c.drop5dSchools * 2 +
            vStats.lateSubmitVisits * 3 +
            vStats.autoOutVisits * 2;
        return {
            cc: c.cc,
            districts: Array.from(c.districts).sort().join(', '),
            projects: Array.from(c.projects).sort().join(', '),
            totalSchools: c.totalSchools,
            visitedSchools: c.visitedSchools,
            zeroVisitSchools: c.zeroVisitSchools,
            targetVisits: c.targetVisits,
            achievedVisits: c.achievedVisits,
            shortageVisits: c.shortageVisits,
            visitPenalty: c.visitPenalty,
            achvPct,
            isPaceBehind,
            drop5dSchools: c.drop5dSchools,
            lockedLabs: c.lockedLabs,
            vacantSchools: c.vacantSchools,
            contentGapSchools: c.contentGapSchools,
            offlineDevices: c.deadDevices + c.pendingDevices,
            lateSubmitVisits: vStats.lateSubmitVisits,
            autoOutVisits: vStats.autoOutVisits,
            lowFieldDaysCount: vStats.lowFieldDays.size,
            ccRiskPoints,
        };
    }).sort((a, b) => b.visitPenalty - a.visitPenalty || b.ccRiskPoints - a.ccRiskPoints);

    const projectPenaltyRows = Object.values(projectPenaltyMap).sort((a, b) => b.penalty - a.penalty);
    const districtPenaltyRows = Object.values(districtPenaltyMap).sort((a, b) => b.penalty - a.penalty);

    return {
        meta: {
            totalSchools: fSchools.length,
            rangeDays,
            validWdays,
            months,
            periodProgressPct: Math.round(periodProgressRatio * 100),
            dropThresholdDays: dropDaysWindow,
            eduTrailDates: Array.from(lastNEduDates).sort(),
            jhpmsTrailDates: Array.from(lastNJhpmsDates).sort(),
        },
        kpis: {
            totalTargetVisits,
            totalAchievedVisits,
            totalShortageVisits,
            totalVisitPenalty,
            totalOptionalSlaPenalty,
            penaltySchoolsCount: schoolTriageRows.filter((r) => r.shortageVisits > 0).length,
            p1CriticalCount: schoolTriageRows.filter((r) => r.priority === 'P1 - Critical').length,
            p2HighCount: schoolTriageRows.filter((r) => r.priority === 'P2 - High').length,
            zeroVisitCount,
            drop5dEduSchoolsCount,
            drop5dJhpmsSchoolsCount,
            lockedLabCount,
            vacantLongCount,
            deviceProblemCount: deviceRows.length,
            deviceDeadCount: deviceRows.filter((d) => d.status === 'Dead / 0 Hrs Sync').length,
            deviceDrop5dCount: deviceRows.filter((d) => d.status.startsWith('5-Day Sync Drop')).length,
            deviceUninstalledCount: deviceRows.filter((d) => d.status === 'Not Installed').length,
            contentDarkSchoolsCount,
            zeroJgurujiSchoolsCount,
            nonEduMisuseSchoolsCount,
            theoryOnlySchoolsCount,
            zeroSmartSchoolsCount,
            totalLateSubmitVisits: ccScorecardRows.reduce((s, r) => s + r.lateSubmitVisits, 0),
            totalAutoOutVisits: ccScorecardRows.reduce((s, r) => s + r.autoOutVisits, 0),
        },
        schoolTriageRows,
        ccScorecardRows,
        deviceRows,
        contentGapRows,
        projectPenaltyRows,
        districtPenaltyRows,
    };
}
