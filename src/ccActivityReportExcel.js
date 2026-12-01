import ExcelJS from 'exceljs';
import { parseDateRobust, formatDate, parseTimeToHours } from './utils.js';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const cleanUdise = (u) => {
    const s = String(u ?? '').trim();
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

const toExcelDate = (dateInput) => {
    if (!dateInput) return null;
    const d = parseDateRobust(dateInput);
    if (!d || isNaN(d.getTime())) return null;
    // Use UTC midnight so Excel renders the exact calendar day without timezone drift
    return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
};

const formatShortDateLabel = (yyyyMmDd) => {
    if (!yyyyMmDd) return '';
    const parts = String(yyyyMmDd).split('-');
    if (parts.length !== 3) return yyyyMmDd;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mIdx = parseInt(parts[1], 10) - 1;
    return `${parts[2]}-${months[mIdx] || parts[1]}`;
};

const getValCI = (row, keyMatch) => {
    if (!row) return null;
    const lower = keyMatch.toLowerCase();
    const key = Object.keys(row).find((k) => k.toLowerCase().includes(lower));
    return key ? row[key] : null;
};

const normalizeInstructorStatus = (raw) => {
    const u = String(raw || '').trim().toUpperCase();
    if (!u || u === 'WORKING' || u.includes('ACTIVE')) return 'Working';
    if (u.includes('RESIGN')) return 'Resigned';
    if (u.includes('LEAVE')) return 'On Leave';
    return 'Vacant';
};

const computePreviousDateWindow = (startDate, endDate) => {
    if (!startDate || !endDate) return null;
    const s = parseDateRobust(startDate);
    const e = parseDateRobust(endDate);
    if (!s || !e || isNaN(s.getTime()) || isNaN(e.getTime())) return null;
    const sUtc = Date.UTC(s.getFullYear(), s.getMonth(), s.getDate());
    const eUtc = Date.UTC(e.getFullYear(), e.getMonth(), e.getDate());
    const spanDays = Math.max(1, Math.round((eUtc - sUtc) / 86400000) + 1);
    const prevEndUtc = sUtc - 86400000;
    const prevStartUtc = prevEndUtc - (spanDays - 1) * 86400000;
    const fmt = (ms) => {
        const d = new Date(ms);
        const y = d.getUTCFullYear();
        const m = String(d.getUTCMonth() + 1).padStart(2, '0');
        const day = String(d.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    };
    return { prevStart: fmt(prevStartUtc), prevEnd: fmt(prevEndUtc), spanDays };
};

// ─── Corporate Palette & Reusable Styles ──────────────────────────────────────
const PALETTE = {
    TEAL_DARK: 'FF0F766E',
    TEAL_SOFT: 'FFCCFBF1',
    SLATE_DARK: 'FF1E293B',
    SLATE_MED: 'FF334155',
    SLATE_LIGHT: 'FFF1F5F9',
    INDIGO_DARK: 'FF3730A3',
    CYAN_DARK: 'FF0369A1',
    AMBER_DARK: 'FFB45309',
    PURPLE_DARK: 'FF6D28D9',
    YELLOW_INPUT: 'FFFEF9C3',
    BLUE_AUTO: 'FFEFF6FF',
    TOTAL_GRAY: 'FFE2E8F0',
    GRAY_BORDER: 'FF94A3B8',
    WHITE: 'FFFFFFFF',
    TEXT_DARK: 'FF0F172A',
    TEXT_BLUE: 'FF1E3A8A',
    TEXT_SLATE: 'FF1E293B',
};

const fillSolid = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

const thinSide = { style: 'thin', color: { argb: PALETTE.GRAY_BORDER } };
const medTealSide = { style: 'medium', color: { argb: PALETTE.TEAL_DARK } };
const BORDER_CELL = { top: thinSide, bottom: thinSide, left: thinSide, right: thinSide };
const BORDER_TOTAL = { top: medTealSide, bottom: medTealSide, left: thinSide, right: thinSide };

const FONTS = {
    title: { name: 'Calibri', size: 13, bold: true, color: { argb: PALETTE.WHITE } },
    sub: { name: 'Calibri', size: 9.5, italic: true, color: { argb: PALETTE.TEXT_SLATE } },
    grp: { name: 'Calibri', size: 10, bold: true, color: { argb: PALETTE.WHITE } },
    hdr: { name: 'Calibri', size: 10, bold: true, color: { argb: PALETTE.WHITE } },
    lbl: { name: 'Calibri', size: 10, bold: true, color: { argb: PALETTE.TEXT_SLATE } },
    val: { name: 'Calibri', size: 10, bold: false, color: { argb: PALETTE.TEXT_DARK } },
    auto: { name: 'Calibri', size: 10, bold: true, color: { argb: PALETTE.TEXT_BLUE } },
    total: { name: 'Calibri', size: 10.5, bold: true, color: { argb: PALETTE.TEXT_SLATE } },
};

const ALIGNS = {
    center: { horizontal: 'center', vertical: 'center', wrapText: true },
    left: { horizontal: 'left', vertical: 'center', wrapText: true },
    leftTop: { horizontal: 'left', vertical: 'top', wrapText: true },
};

const PROT_LOCKED = { locked: true };
const PROT_UNLOCKED = { locked: false };

const styleBox = (ws, r1, c1, r2, c2, opts) => {
    for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++) {
            const cell = ws.getCell(r, c);
            if (opts.font) cell.font = opts.font;
            if (opts.fill) cell.fill = opts.fill;
            if (opts.border) cell.border = opts.border;
            if (opts.alignment) cell.alignment = opts.alignment;
            if (opts.numFmt) cell.numFmt = opts.numFmt;
            if (opts.protection) cell.protection = opts.protection;
        }
    }
};

// Aggregate live portal data for a given school subset & date range
const aggregatePeriodMetrics = ({
    schoolsList,
    jhpmsLab,
    edustat,
    edustatMaster,
    manpower,
    visits,
    pStart,
    pEnd,
    ccNameMapping,
}) => {
    const validUdises = new Set(schoolsList.map((s) => cleanUdise(s.udise_code || s.udise)).filter(Boolean));
    const inRange = (dStr) => {
        if (!dStr) return false;
        if (pStart && dStr < pStart) return false;
        if (pEnd && dStr > pEnd) return false;
        return true;
    };

    const manpowerByUdise = {};
    (manpower || []).forEach((m) => {
        const u = cleanUdise(m.udise || m.udise_code || getValCI(m, 'udise'));
        if (!u) return;
        const rawStatus = String(m.status || m.working_status || getValCI(m, 'status') || '').trim();
        const normStatus = normalizeInstructorStatus(rawStatus);
        const name = String(m.instructorName || m.instructor_name || m.instructor || getValCI(m, 'instructor') || '').trim();
        const joinDate = toExcelDate(m.joiningDate || m.joining_date || getValCI(m, 'joining'));
        const rec = { name, joinDate, status: normStatus };
        if (!manpowerByUdise[u] || normStatus === 'Working') {
            manpowerByUdise[u] = rec;
        }
    });

    const jhpmsByUdise = {};
    const periodWorkingDates = new Set();
    (jhpmsLab || []).forEach((row) => {
        const u = cleanUdise(row.udise || row.udise_code || getValCI(row, 'udise'));
        if (!u || !validUdises.has(u)) return;
        const dStr = toYYYYMMDD(row.date || getValCI(row, 'date'));
        if (!inRange(dStr)) return;

        if (dStr) periodWorkingDates.add(dStr);
        if (!jhpmsByUdise[u]) {
            jhpmsByUdise[u] = { loggedDates: new Set(), theory: 0, practical: 0, smart: 0, ictTeacher: '' };
        }
        const g = jhpmsByUdise[u];
        if (dStr) g.loggedDates.add(dStr);

        const labType = String(row.labType || row.lab_type || getValCI(row, 'lab') || '').toUpperCase();
        const subject = String(row.subject || getValCI(row, 'sub') || '').toUpperCase();
        const tp = String(
            row.theoryPractical || row.theory_practical || getValCI(row, 'theorypractical') || getValCI(row, 'theory/practical') || ''
        ).toUpperCase();

        if (subject.split(/[^A-Z0-9]+/).includes('MIS')) {
            // exclude MIS log entries from class counts
        } else if (labType.includes('ICT') && subject.includes('COMPUTER')) {
            if (tp.includes('PRACTICAL')) g.practical += 1;
            else g.theory += 1;
            if (!g.ictTeacher) {
                const tName = String(row.subjectTeacher || row.subject_teacher || getValCI(row, 'teacher') || '').trim();
                if (tName) g.ictTeacher = tName;
            }
        } else if (labType.includes('SMART')) {
            g.smart += 1;
        }
    });

    const eduHoursByUdise = {};
    const activeSerials = new Set();
    (edustat || []).forEach((e) => {
        const u = cleanUdise(e.udise || e.udise_code || getValCI(e, 'udise'));
        if (!u || !validUdises.has(u)) return;
        const dStr = toYYYYMMDD(e.date || getValCI(e, 'date'));
        if (!inRange(dStr)) return;
        const hrs = typeof e.hours === 'number' ? e.hours : parseTimeToHours(e.hours || e.usage_hours || 0);
        const safeHrs = Number(hrs) || 0;
        eduHoursByUdise[u] = (eduHoursByUdise[u] || 0) + safeHrs;
        const serial = String(e.serial || '').trim();
        if (serial && safeHrs > 0) activeSerials.add(serial);
    });

    const devicesByUdise = {};
    (edustatMaster || []).forEach((m) => {
        const u = cleanUdise(m.udise || m.udise_code || getValCI(m, 'udise'));
        if (!u) return;
        if (!devicesByUdise[u]) devicesByUdise[u] = { total: 0, installed: 0, synced: 0 };
        devicesByUdise[u].total += 1;
        const isInst = String(m.installed || '').toUpperCase().trim() === 'YES';
        const serial = String(m.serial || '').trim();
        if (isInst) {
            devicesByUdise[u].installed += 1;
            if (serial && activeSerials.has(serial)) {
                devicesByUdise[u].synced += 1;
            }
        }
    });

    const visitsByUdise = {};
    (visits || []).forEach((v) => {
        const u = cleanUdise(v.udise_code || v.udise);
        if (!u || !validUdises.has(u)) return;
        const dStr = toYYYYMMDD(v.visit_date);
        if (!inRange(dStr)) return;
        if (!visitsByUdise[u]) {
            visitsByUdise[u] = { allDates: new Set(), ictDates: new Set(), smartDates: new Set() };
        }
        visitsByUdise[u].allDates.add(dStr);
        const vType = String(v.visit_type || '').toLowerCase();
        if (vType.includes('smart')) visitsByUdise[u].smartDates.add(dStr);
        if (vType.includes('ict') || !vType.includes('smart')) visitsByUdise[u].ictDates.add(dStr);
    });

    let visitedSchools = 0;
    let totalMonthlyTarget = 0;
    let totalVisitCount = 0;
    let totalIctCls = 0;
    let totalSmartCls = 0;
    let totalEduHrs = 0;
    let totalInstDev = 0;
    let totalSyncDev = 0;

    schoolsList.forEach((s) => {
        const u = cleanUdise(s.udise_code || s.udise);
        const jhp = jhpmsByUdise[u] || { theory: 0, practical: 0, smart: 0 };
        const dev = devicesByUdise[u] || { total: 0, installed: 0, synced: 0 };
        const vis = visitsByUdise[u];
        const vCount = vis ? vis.allDates.size : 0;

        if (vCount > 0) visitedSchools += 1;
        totalMonthlyTarget += Number(s.monthly_target || 1);
        totalVisitCount += vCount;
        totalIctCls += jhp.theory + jhp.practical;
        totalSmartCls += jhp.smart;
        totalEduHrs += eduHoursByUdise[u] || 0;
        totalInstDev += dev.installed;
        totalSyncDev += dev.synced;
    });

    const nSchools = schoolsList.length;
    const prevSpanDays = (() => {
        const sD = parseDateRobust(pStart);
        const eD = parseDateRobust(pEnd);
        if (!sD || !eD) return 1;
        return Math.max(1, Math.round((eD - sD) / 86400000) + 1);
    })();
    const isPrevWeekly = prevSpanDays <= 10;
    const prevPeriodTarget = isPrevWeekly ? Math.round(totalMonthlyTarget / 4) : totalMonthlyTarget;
    const prevWorkDays = periodWorkingDates.size || (isPrevWeekly ? Math.min(6, prevSpanDays) : 22);

    const kpis = {
        coveragePct: nSchools > 0 ? visitedSchools / nSchools : 0,
        targetAchvPct: prevPeriodTarget > 0 ? totalVisitCount / prevPeriodTarget : 0,
        avgIctPerSchoolDay: nSchools > 0 && prevWorkDays > 0 ? totalIctCls / (nSchools * prevWorkDays) : 0,
        avgSmartPerSchoolDay: nSchools > 0 && prevWorkDays > 0 ? totalSmartCls / (nSchools * prevWorkDays) : 0,
        eduStatHours: Number(totalEduHrs.toFixed(1)),
        syncRatePct: totalInstDev > 0 ? totalSyncDev / totalInstDev : 0,
    };

    return {
        manpowerByUdise,
        jhpmsByUdise,
        eduHoursByUdise,
        devicesByUdise,
        visitsByUdise,
        periodWorkingDatesCount: periodWorkingDates.size,
        kpis,
        ccNameMapping,
    };
};

// ─── Core Workbook Builder (usable in both Browser & Node tests) ─────────────
export async function buildCcActivityWorkbook({
    filteredSchools = [],
    allSchools = [],
    jhpmsLab = [],
    edustat = [],
    edustatMaster = [],
    manpower = [],
    visits = [],
    startDate = '',
    endDate = '',
    workingDays = '',
    ccNameMapping = {},
    selectedFilters = {},
}) {
    const activeSchoolsRaw = filteredSchools.length > 0 ? filteredSchools : allSchools;
    if (!activeSchoolsRaw.length) {
        alert('No schools available in the active filter selection.');
        return;
    }

    const resolveCC = (s) => {
        const raw = String(s.visitor_name || '').trim();
        return raw ? (ccNameMapping[raw] || raw) : 'Unassigned';
    };

    const sortedActiveSchools = [...activeSchoolsRaw].sort((a, b) =>
        String(a.project_name || '').localeCompare(String(b.project_name || '')) ||
        String(a.district || '').localeCompare(String(b.district || '')) ||
        resolveCC(a).localeCompare(resolveCC(b)) ||
        String(a.school_name || '').localeCompare(String(b.school_name || ''))
    );

    const masterSchoolsSource = (allSchools && allSchools.length > 0 ? allSchools : activeSchoolsRaw);
    const sortedMasterSchools = [...masterSchoolsSource].sort((a, b) =>
        String(a.project_name || '').localeCompare(String(b.project_name || '')) ||
        String(a.district || '').localeCompare(String(b.district || '')) ||
        resolveCC(a).localeCompare(resolveCC(b)) ||
        String(a.school_name || '').localeCompare(String(b.school_name || ''))
    );

    // Compute current period metrics
    const curAgg = aggregatePeriodMetrics({
        schoolsList: sortedActiveSchools,
        jhpmsLab,
        edustat,
        edustatMaster,
        manpower,
        visits,
        pStart: startDate,
        pEnd: endDate,
        ccNameMapping,
    });

    // Compute previous equal-length period KPIs automatically for Section 2B
    const prevWin = computePreviousDateWindow(startDate, endDate);
    let prevKpis = null;
    if (prevWin) {
        const prevAgg = aggregatePeriodMetrics({
            schoolsList: sortedActiveSchools,
            jhpmsLab,
            edustat,
            edustatMaster,
            manpower,
            visits,
            pStart: prevWin.prevStart,
            pEnd: prevWin.prevEnd,
            ccNameMapping,
        });
        // Check if previous window actually has any portal data (classes, hours, or visits)
        if (
            prevAgg.kpis.coveragePct > 0 ||
            prevAgg.kpis.eduStatHours > 0 ||
            prevAgg.kpis.avgIctPerSchoolDay > 0
        ) {
            prevKpis = prevAgg.kpis;
        }
    }

    // Determine report header metadata from active filters & schools
    const sDateObj = toExcelDate(startDate);
    const eDateObj = toExcelDate(endDate);
    const spanDays = sDateObj && eDateObj
        ? Math.max(1, Math.round((eDateObj.getTime() - sDateObj.getTime()) / 86400000) + 1)
        : 30;
    const autoReportType = spanDays <= 10 ? 'Weekly' : 'Monthly';
    const effectiveWorkDays = Number(workingDays) > 0
        ? Number(workingDays)
        : (curAgg.periodWorkingDatesCount || (autoReportType === 'Weekly' ? Math.min(6, spanDays) : 22));

    const uniqVals = (arr) => Array.from(new Set(arr.filter(Boolean)));
    const projVals = selectedFilters.projects?.length ? selectedFilters.projects : uniqVals(sortedActiveSchools.map((s) => String(s.project_name || '').trim()));
    const zoneVals = selectedFilters.zones?.length ? selectedFilters.zones : uniqVals(sortedActiveSchools.map((s) => String(s.zone || '').trim()));
    const distVals = selectedFilters.districts?.length ? selectedFilters.districts : uniqVals(sortedActiveSchools.map((s) => String(s.district || '').trim()));
    const ccVals = selectedFilters.ccs?.length ? selectedFilters.ccs : uniqVals(sortedActiveSchools.map(resolveCC));

    const hdrProject = projVals.length === 1 ? projVals[0] : (projVals.length > 1 ? `Multiple (${projVals.length})` : '');
    const hdrZoneDist = `${zoneVals.length === 1 ? zoneVals[0] : (zoneVals.length > 1 ? `${zoneVals.length} Zones` : 'All Zones')} / ${distVals.length === 1 ? distVals[0] : (distVals.length > 1 ? `${distVals.length} Districts` : 'All Districts')}`;
    const hdrCC = ccVals.length === 1 ? ccVals[0] : (ccVals.length > 1 ? `All / ${ccVals.length} CCs` : '');

    // Build Workbook
    const wb = new ExcelJS.Workbook();
    wb.creator = 'School Visit Portal';
    wb.created = new Date();

    const wsExec = wb.addWorksheet('Executive_Summary', { views: [{ showGridLines: true }] });
    const wsSch = wb.addWorksheet('School_Wise_Details', { views: [{ showGridLines: true, state: 'frozen', xSplit: 6, ySplit: 5 }] });
    const wsGaps = wb.addWorksheet('Gaps_&_Action_Tracker', { views: [{ showGridLines: true, state: 'frozen', ySplit: 4 }] });
    const wsMaster = wb.addWorksheet('All_Schools_Master', { views: [{ showGridLines: true, state: 'frozen', ySplit: 4 }] });

    // =========================================================================
    // SHEET 2: School_Wise_Details (Cols A..AD = 30 columns)
    // =========================================================================
    const DATA_START_ROW = 6;
    const TOTAL_SCHOOL_ROWS = Math.max(100, sortedActiveSchools.length);
    const DATA_END_ROW = DATA_START_ROW + TOTAL_SCHOOL_ROWS - 1;
    const TOTAL_ROW = DATA_END_ROW + 1;

    wsSch.mergeCells('A1:AD1');
    wsSch.getCell('A1').value = 'SCHOOL-WISE CC/DEF VISIT, JHPMS CLASS & EDUSTAT OUTPUT DETAILS';
    styleBox(wsSch, 1, 1, 1, 30, { font: FONTS.title, fill: fillSolid(PALETTE.TEAL_DARK), alignment: ALIGNS.center, protection: PROT_LOCKED });
    wsSch.getRow(1).height = 28;

    wsSch.mergeCells('A2:AD2');
    wsSch.getCell('A2').value =
        'INSTRUCTIONS:  Pre-filled from Live Portal  |  White/Yellow Cells = Editable (Add/Update Visits or Notes)  |  Blue Cells & Total Row = PROTECTED Auto-Formulas';
    styleBox(wsSch, 2, 1, 2, 30, { font: FONTS.sub, fill: fillSolid(PALETTE.TEAL_SOFT), alignment: ALIGNS.left, protection: PROT_LOCKED });
    wsSch.getRow(2).height = 20;
    wsSch.getRow(3).height = 8;

    const schGroups = [
        [1, 11, 'STATIC SCHOOL & INSTRUCTOR MASTER (Pre-filled from Portal / All_Schools_Master)', PALETTE.SLATE_MED],
        [12, 17, 'CC / DEF SUPERVISION VISITS', PALETTE.INDIGO_DARK],
        [18, 23, 'JHPMS CLASS DELIVERY (ICT + SMART)', PALETTE.TEAL_DARK],
        [24, 28, 'EDUSTAT HOURS & DEVICE SYNC', PALETTE.CYAN_DARK],
        [29, 30, 'FIELD ISSUE & ACTION REMARK', PALETTE.AMBER_DARK],
    ];
    wsSch.getRow(4).height = 22;
    schGroups.forEach(([c1, c2, label, colorArgb]) => {
        wsSch.mergeCells(4, c1, 4, c2);
        wsSch.getCell(4, c1).value = label;
        styleBox(wsSch, 4, c1, 4, c2, { font: FONTS.grp, fill: fillSolid(colorArgb), border: BORDER_CELL, alignment: ALIGNS.center, protection: PROT_LOCKED });
    });

    const schHeaders = [
        ['Sl No', 7],
        ['Project Name', 14],
        ['Zone', 14],
        ['District', 14],
        ['Block', 16],
        ['School Name', 34],
        ['UDISE Code', 15],
        ['CC / DEF Name', 22],
        ['Instructor Name', 22],
        ['Instructor Status', 15],
        ['Joining Date', 14],
        ['Monthly Target', 13],
        ['Total Visit', 12],
        ['ICT Visits', 11],
        ['Smart Visits', 12],
        ['Total Smart+ICT Visit', 16],
        ['All Visit Dates', 20],
        ['JHPMS Logged Days', 13],
        ['Theory Class (ICT)', 13],
        ['Practical Class (ICT)', 14],
        ['Total ICT Class', 13],
        ['Smart Class', 12],
        ['Total Classes (ICT+Smart)', 15],
        ['EduStat Hours', 14],
        ['Total Devices', 12],
        ['Installed Devices', 13],
        ['Synced Devices', 13],
        ['Not Synced Devices', 14],
        ['Primary Issue Tag', 19],
        ['Final Remarks / Instructor Action', 34],
    ];

    wsSch.getRow(5).height = 32;
    schHeaders.forEach(([title, width], idx) => {
        const colIdx = idx + 1;
        wsSch.getColumn(colIdx).width = width;
        const c = wsSch.getCell(5, colIdx);
        c.value = title;
        c.font = FONTS.hdr;
        c.fill = fillSolid(PALETTE.SLATE_DARK);
        c.border = BORDER_CELL;
        c.alignment = ALIGNS.center;
        c.protection = PROT_LOCKED;
    });

    const AUTO_COLS = new Set([16, 21, 23, 28]); // P, U, W, AB
    const CENTER_COLS = new Set([1, 3, 7, 10, 11, 12, 13, 14, 15, 16, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28]);
    const gapCandidates = [];

    for (let i = 0; i < TOTAL_SCHOOL_ROWS; i++) {
        const r = DATA_START_ROW + i;
        wsSch.getRow(r).height = 21;
        const s = i < sortedActiveSchools.length ? sortedActiveSchools[i] : null;

        let vals = null;
        if (s) {
            const u = cleanUdise(s.udise_code || s.udise);
            const ccName = resolveCC(s);
            const mp = curAgg.manpowerByUdise[u] || { name: '', status: 'Vacant', joinDate: null };
            const jhp = curAgg.jhpmsByUdise[u] || { loggedDates: new Set(), theory: 0, practical: 0, smart: 0, ictTeacher: '' };
            const dev = curAgg.devicesByUdise[u] || { total: 0, installed: 0, synced: 0 };
            const eduHr = Number((curAgg.eduHoursByUdise[u] || 0).toFixed(1));
            const vis = curAgg.visitsByUdise[u] || { allDates: new Set(), ictDates: new Set(), smartDates: new Set() };

            const fallbackDates = Array.isArray(s.visitDates) ? s.visitDates : [];
            const hasRawVisits = vis.allDates.size > 0;
            const visitTotal = hasRawVisits ? vis.allDates.size : fallbackDates.length;
            const ictVis = hasRawVisits ? vis.ictDates.size : fallbackDates.length;
            const smartVis = hasRawVisits ? vis.smartDates.size : (Number(s.smartRecords) || 0);
            const dateLabels = (vis.allDates.size > 0 ? Array.from(vis.allDates) : fallbackDates)
                .sort()
                .map(formatShortDateLabel)
                .join(', ');

            const instName = mp.name || jhp.ictTeacher || (mp.status === 'Vacant' ? 'Vacant' : '');
            const instStatus = mp.name || !jhp.ictTeacher ? mp.status : 'Working';
            const totalIctCls = jhp.theory + jhp.practical;
            const notSynced = Math.max(0, dev.installed - dev.synced);

            let issueTag = 'On Track';
            const remarkParts = [];
            if (instStatus === 'Vacant' || instStatus === 'Resigned') {
                issueTag = 'Instructor Vacant';
                remarkParts.push(`Instructor ${instStatus} — escalate to HR/PM`);
                gapCandidates.push({
                    proj: s.project_name || '', dist: s.district || '', block: s.block || '',
                    school: s.school_name || '', udise: u,
                    cat: 'Manpower Vacancy',
                    desc: `ICT Instructor position ${instStatus}; classes affected`,
                    esc: 'HR Team', status: 'Escalated',
                });
            } else if (totalIctCls === 0 && eduHr === 0) {
                issueTag = 'Lab Locked';
                remarkParts.push('Critical: 0 ICT classes & 0 EduStat hrs');
                gapCandidates.push({
                    proj: s.project_name || '', dist: s.district || '', block: s.block || '',
                    school: s.school_name || '', udise: u,
                    cat: 'Hardware Fault',
                    desc: 'Zero ICT classes and 0 EduStat hours logged despite active instructor',
                    esc: 'Project Manager', status: 'Open',
                });
            } else {
                if (jhp.theory > 0 && jhp.practical === 0) {
                    issueTag = 'Low Practical';
                    remarkParts.push('Only Theory logged (0 Practical)');
                    gapCandidates.push({
                        proj: s.project_name || '', dist: s.district || '', block: s.block || '',
                        school: s.school_name || '', udise: u,
                        cat: 'Low Practical/Smart',
                        desc: `Logged ${jhp.theory} Theory classes but 0 Practical classes in period`,
                        esc: 'Self (CC Action)', status: 'In Progress',
                    });
                }
                if (notSynced > 0) {
                    if (issueTag === 'On Track') issueTag = 'Sync Offline';
                    remarkParts.push(`${notSynced}/${dev.installed} PCs not syncing`);
                    gapCandidates.push({
                        proj: s.project_name || '', dist: s.district || '', block: s.block || '',
                        school: s.school_name || '', udise: u,
                        cat: 'EduStat Sync',
                        desc: `${notSynced} of ${dev.installed} installed devices not syncing EduStat logs`,
                        esc: 'Tech Team', status: 'Open',
                    });
                }
                if (jhp.smart === 0) {
                    if (issueTag === 'On Track') issueTag = 'Low Smart Class';
                    remarkParts.push('0 Smart classes');
                }
                if (visitTotal === 0) {
                    if (issueTag === 'On Track') issueTag = 'Zero Visit';
                    remarkParts.push('Pending CC visit');
                }
            }
            const remarkStr = remarkParts.length > 0 ? remarkParts.join(' | ') : 'Healthy: Regular classes & EduStat sync on track';

            vals = [
                i + 1,
                String(s.project_name || '').trim(),
                String(s.zone || '').trim(),
                String(s.district || '').trim(),
                String(s.block || '').trim(),
                String(s.school_name || '').trim(),
                u,
                ccName,
                instName,
                instStatus,
                mp.joinDate,
                Number(s.monthly_target || 1),
                visitTotal,
                ictVis,
                smartVis,
                null, // P formula
                dateLabels || '-',
                jhp.loggedDates.size,
                jhp.theory,
                jhp.practical,
                null, // U formula
                jhp.smart,
                null, // W formula
                eduHr,
                dev.total,
                dev.installed,
                dev.synced,
                null, // AB formula
                issueTag,
                remarkStr,
            ];
        }

        for (let colIdx = 1; colIdx <= 30; colIdx++) {
            const cell = wsSch.getCell(r, colIdx);
            cell.border = BORDER_CELL;

            if (colIdx === 16) cell.value = { formula: `IF(F${r}="","",N${r}+O${r})` };
            else if (colIdx === 21) cell.value = { formula: `IF(F${r}="","",S${r}+T${r})` };
            else if (colIdx === 23) cell.value = { formula: `IF(F${r}="","",U${r}+V${r})` };
            else if (colIdx === 28) cell.value = { formula: `IF(F${r}="","",MAX(0,Z${r}-AA${r}))` };
            else if (vals) cell.value = vals[colIdx - 1];
            else if (colIdx === 1) cell.value = i + 1;

            if (AUTO_COLS.has(colIdx)) {
                cell.fill = fillSolid(PALETTE.BLUE_AUTO);
                cell.font = FONTS.auto;
                cell.protection = PROT_LOCKED;
            } else if (colIdx === 1) {
                cell.fill = fillSolid(PALETTE.SLATE_LIGHT);
                cell.font = FONTS.lbl;
                cell.protection = PROT_UNLOCKED;
            } else {
                cell.fill = fillSolid(colIdx >= 12 ? PALETTE.YELLOW_INPUT : PALETTE.WHITE);
                cell.font = FONTS.val;
                cell.protection = PROT_UNLOCKED;
            }

            cell.alignment = CENTER_COLS.has(colIdx) ? ALIGNS.center : ALIGNS.left;
            if (colIdx === 11) cell.numFmt = 'dd-mmm-yyyy';
            else if (colIdx === 24) cell.numFmt = '0.0';

            if (colIdx === 10) {
                cell.dataValidation = {
                    type: 'list',
                    allowBlank: true,
                    formulae: ['"Working,Vacant,Resigned,On Leave"'],
                };
            } else if (colIdx === 29) {
                cell.dataValidation = {
                    type: 'list',
                    allowBlank: true,
                    formulae: ['"On Track,Lab Locked,Zero Visit,Low Practical,Sync Offline,Power Issue,No Internet,Instructor Vacant,HM Issue,Low Smart Class"'],
                };
            }
        }
    }

    // Grand Total Row (Locked)
    wsSch.getRow(TOTAL_ROW).height = 25;
    const sumCols = new Set([12, 13, 14, 15, 16, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28]);
    for (let colIdx = 1; colIdx <= 30; colIdx++) {
        const c = wsSch.getCell(TOTAL_ROW, colIdx);
        c.fill = fillSolid(PALETTE.TOTAL_GRAY);
        c.font = FONTS.total;
        c.border = BORDER_TOTAL;
        c.protection = PROT_LOCKED;
        c.alignment = colIdx === 6 ? ALIGNS.left : ALIGNS.center;
        if (colIdx === 6) c.value = 'GRAND TOTAL / CLUSTER SUMMARY';
        else if (colIdx === 7) c.value = { formula: `COUNTA(F${DATA_START_ROW}:F${DATA_END_ROW})&" Schools"` };
        else if (sumCols.has(colIdx)) {
            const colLtr = wsSch.getColumn(colIdx).letter;
            c.value = { formula: `SUM(${colLtr}${DATA_START_ROW}:${colLtr}${DATA_END_ROW})` };
            if (colIdx === 24) c.numFmt = '0.0';
        }
    }

    wsSch.autoFilter = `A5:AD${DATA_END_ROW}`;
    wsSch.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    await wsSch.protect('', {
        selectLockedCells: true,
        selectUnlockedCells: true,
        formatColumns: true,
        formatRows: true,
        sort: true,
        autoFilter: true,
    });

    // =========================================================================
    // SHEET 3: Gaps_&_Action_Tracker
    // =========================================================================
    wsGaps.mergeCells('A1:M1');
    wsGaps.getCell('A1').value = 'CRITICAL GAPS, ROOT CAUSES & ESCALATION ACTION TRACKER';
    styleBox(wsGaps, 1, 1, 1, 13, { font: FONTS.title, fill: fillSolid(PALETTE.AMBER_DARK), alignment: ALIGNS.center, protection: PROT_LOCKED });
    wsGaps.getRow(1).height = 28;

    wsGaps.mergeCells('A2:M2');
    wsGaps.getCell('A2').value = 'INSTRUCTIONS: Top flagged schools pre-loaded from portal. Update Action Taken & Current Status, or add manual rows using Dropdowns.';
    styleBox(wsGaps, 2, 1, 2, 13, { font: FONTS.sub, fill: fillSolid(PALETTE.TEAL_SOFT), alignment: ALIGNS.left, protection: PROT_LOCKED });
    wsGaps.getRow(2).height = 20;
    wsGaps.getRow(3).height = 8;

    const gapHeaders = [
        ['Sl No', 7], ['Project Name', 14], ['District', 14], ['Block', 15],
        ['School Name / Cluster Scope', 30], ['UDISE Code', 15], ['Gap Category', 22],
        ['Exact Issue Description', 34], ['Pending Since (Days)', 14],
        ['Action Already Taken by CC', 30], ['Escalation Needed From?', 24],
        ['Target Close Date', 15], ['Current Status', 15],
    ];
    wsGaps.getRow(4).height = 28;
    gapHeaders.forEach(([title, width], idx) => {
        const colIdx = idx + 1;
        wsGaps.getColumn(colIdx).width = width;
        const c = wsGaps.getCell(4, colIdx);
        c.value = title;
        c.font = FONTS.hdr;
        c.fill = fillSolid(PALETTE.SLATE_DARK);
        c.border = BORDER_CELL;
        c.alignment = ALIGNS.center;
        c.protection = PROT_LOCKED;
    });

    const GAP_START = 5;
    const prefilledGaps = gapCandidates.slice(0, 30);
    const GAP_TOTAL_ROWS = Math.max(50, prefilledGaps.length + 20);
    const GAP_END = GAP_START + GAP_TOTAL_ROWS - 1;
    const GAP_CENTER = new Set([1, 6, 9, 12, 13]);

    for (let i = 0; i < GAP_TOTAL_ROWS; i++) {
        const r = GAP_START + i;
        wsGaps.getRow(r).height = 24;
        const g = i < prefilledGaps.length ? prefilledGaps[i] : null;
        for (let colIdx = 1; colIdx <= 13; colIdx++) {
            const c = wsGaps.getCell(r, colIdx);
            c.border = BORDER_CELL;
            c.protection = PROT_UNLOCKED;
            c.fill = fillSolid(colIdx === 1 ? PALETTE.SLATE_LIGHT : PALETTE.YELLOW_INPUT);
            c.font = colIdx === 1 ? FONTS.lbl : FONTS.val;
            c.alignment = GAP_CENTER.has(colIdx) ? ALIGNS.center : ALIGNS.left;
            if (colIdx === 12) c.numFmt = 'dd-mmm-yyyy';

            if (colIdx === 1) c.value = i + 1;
            else if (g) {
                if (colIdx === 2) c.value = g.proj;
                else if (colIdx === 3) c.value = g.dist;
                else if (colIdx === 4) c.value = g.block;
                else if (colIdx === 5) c.value = g.school;
                else if (colIdx === 6) c.value = g.udise;
                else if (colIdx === 7) c.value = g.cat;
                else if (colIdx === 8) c.value = g.desc;
                else if (colIdx === 11) c.value = g.esc;
                else if (colIdx === 13) c.value = g.status;
            }

            if (colIdx === 7) {
                c.dataValidation = {
                    type: 'list',
                    allowBlank: true,
                    formulae: ['"Hardware Fault,EduStat Sync,Power/UPS/Battery,Internet Issue,Manpower Vacancy,Instructor Skill,HM/Admin Cooperation,Low Practical/Smart,Other"'],
                };
            } else if (colIdx === 11) {
                c.dataValidation = {
                    type: 'list',
                    allowBlank: true,
                    formulae: ['"Self (CC Action),Tech Team,HR Team,Project Manager,Govt Official (BEEO/DEEO)"'],
                };
            } else if (colIdx === 13) {
                c.dataValidation = {
                    type: 'list',
                    allowBlank: true,
                    formulae: ['"Open,In Progress,Escalated,Resolved"'],
                };
            }
        }
    }

    wsGaps.autoFilter = `A4:M${GAP_END}`;
    wsGaps.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    await wsGaps.protect('', {
        selectLockedCells: true,
        selectUnlockedCells: true,
        formatColumns: true,
        formatRows: true,
        sort: true,
        autoFilter: true,
    });

    // =========================================================================
    // SHEET 1: Executive_Summary (With Dynamic Period Target, Avg Daily & Section 2B Trend)
    // =========================================================================
    [12, 26, 18, 22, 18, 22, 18, 22].forEach((w, idx) => {
        wsExec.getColumn(idx + 1).width = w;
    });

    wsExec.mergeCells('A1:H1');
    wsExec.getCell('A1').value = 'CC / DEF WEEKLY & MONTHLY FIELD ACTIVITY + OUTPUT REPORT';
    styleBox(wsExec, 1, 1, 1, 8, { font: FONTS.title, fill: fillSolid(PALETTE.TEAL_DARK), alignment: ALIGNS.center, protection: PROT_LOCKED });
    wsExec.getRow(1).height = 30;

    wsExec.mergeCells('A2:H2');
    wsExec.getCell('A2').value = 'Same Format for Weekly & Monthly  |  Fill ONLY Light Yellow Cells (incl. No. of Working Days & Prev Period)  |  Blue Cells are PROTECTED';
    styleBox(wsExec, 2, 1, 2, 8, { font: FONTS.sub, fill: fillSolid(PALETTE.TEAL_SOFT), alignment: ALIGNS.center, protection: PROT_LOCKED });
    wsExec.getRow(2).height = 20;
    wsExec.getRow(3).height = 8;

    wsExec.mergeCells('A4:H4');
    wsExec.getCell('A4').value = 'SECTION 1: REPORTING PERIOD & OFFICER PROFILE';
    styleBox(wsExec, 4, 1, 4, 8, { font: FONTS.grp, fill: fillSolid(PALETTE.SLATE_MED), alignment: ALIGNS.left, protection: PROT_LOCKED });
    wsExec.getRow(4).height = 22;

    const headerRows = [
        [5, [
            ['Report Type', autoReportType],
            ['From Date', sDateObj || ''],
            ['To Date', eDateObj || ''],
            ['Calendar Days', { formula: 'IF(AND(ISNUMBER(D5),ISNUMBER(F5)),F5-D5+1,"")' }],
        ]],
        [6, [
            ['Project Name', hdrProject],
            ['Zone / District', hdrZoneDist],
            ['CC / DEF Name', hdrCC],
            ['Submitted To (PM)', 'Vijay Kumar Ray'],
        ]],
    ];

    headerRows.forEach(([r, pairs]) => {
        wsExec.getRow(r).height = 22;
        pairs.forEach(([lbl, val], idx) => {
            const cLbl = wsExec.getCell(r, idx * 2 + 1);
            const cVal = wsExec.getCell(r, idx * 2 + 2);
            cLbl.value = lbl;
            cLbl.font = FONTS.lbl;
            cLbl.fill = fillSolid(PALETTE.SLATE_LIGHT);
            cLbl.border = BORDER_CELL;
            cLbl.alignment = ALIGNS.left;
            cLbl.protection = PROT_LOCKED;

            const isAutoDays = r === 5 && idx === 3;
            cVal.value = val;
            cVal.font = isAutoDays ? FONTS.auto : FONTS.val;
            cVal.fill = fillSolid(isAutoDays ? PALETTE.BLUE_AUTO : PALETTE.YELLOW_INPUT);
            cVal.border = BORDER_CELL;
            cVal.alignment = ALIGNS.center;
            cVal.protection = isAutoDays ? PROT_LOCKED : PROT_UNLOCKED;
            if (r === 5 && (idx === 1 || idx === 2)) cVal.numFmt = 'dd-mmm-yyyy';
        });
    });

    wsExec.getCell('B5').dataValidation = { type: 'list', allowBlank: true, formulae: ['"Weekly,Monthly"'] };
    wsExec.getRow(7).height = 8;

    // Section 2
    wsExec.mergeCells('A8:H8');
    wsExec.getCell('A8').value = 'SECTION 2: PHYSICAL VISITS, CLASS DELIVERY & HARDWARE SUMMARY (PROTECTED AUTO-CALC + MANUAL WORKING DAYS)';
    styleBox(wsExec, 8, 1, 8, 8, { font: FONTS.grp, fill: fillSolid(PALETTE.INDIGO_DARK), alignment: ALIGNS.left, protection: PROT_LOCKED });
    wsExec.getRow(8).height = 22;

    const kpiRows = [
        [9, [
            ['Total Schools', { formula: `COUNTA('School_Wise_Details'!F${DATA_START_ROW}:F${DATA_END_ROW})` }, null, false],
            ['Working Instructors', { formula: `COUNTIF('School_Wise_Details'!J${DATA_START_ROW}:J${DATA_END_ROW},"Working")` }, null, false],
            ['Vacant Positions', { formula: `COUNTIF('School_Wise_Details'!J${DATA_START_ROW}:J${DATA_END_ROW},"Vacant")+COUNTIF('School_Wise_Details'!J${DATA_START_ROW}:J${DATA_END_ROW},"Resigned")` }, null, false],
            ['Open/Esc Gaps', { formula: `COUNTIF('Gaps_&_Action_Tracker'!M${GAP_START}:M${GAP_END},"Open")+COUNTIF('Gaps_&_Action_Tracker'!M${GAP_START}:M${GAP_END},"In Progress")+COUNTIF('Gaps_&_Action_Tracker'!M${GAP_START}:M${GAP_END},"Escalated")` }, null, false],
        ]],
        [10, [
            ['Monthly Target Visits', { formula: `'School_Wise_Details'!L${TOTAL_ROW}` }, null, false],
            ['Period Target Visits', { formula: `IF(B5="Weekly",ROUND('School_Wise_Details'!L${TOTAL_ROW}/4,0),IF(AND(ISNUMBER(H5),H5>=40),ROUND('School_Wise_Details'!L${TOTAL_ROW}*ROUND(H5/30,0),0),'School_Wise_Details'!L${TOTAL_ROW}))` }, null, false],
            ['Total Visit (Done)', { formula: `'School_Wise_Details'!M${TOTAL_ROW}` }, null, false],
            ['Visit Target Achv %', { formula: 'IFERROR(F10/D10,0)' }, '0.0%', false],
        ]],
        [11, [
            ['ICT Visits', { formula: `'School_Wise_Details'!N${TOTAL_ROW}` }, null, false],
            ['Smart Visits', { formula: `'School_Wise_Details'!O${TOTAL_ROW}` }, null, false],
            ['Total Smart+ICT Visit', { formula: `'School_Wise_Details'!P${TOTAL_ROW}` }, null, false],
            ['Schools Visited / Unvisited', { formula: `COUNTIF('School_Wise_Details'!M${DATA_START_ROW}:M${DATA_END_ROW},">0")&" / "&MAX(0,B9-COUNTIF('School_Wise_Details'!M${DATA_START_ROW}:M${DATA_END_ROW},">0"))` }, null, false],
        ]],
        [12, [
            ['School Coverage %', { formula: `IFERROR(COUNTIF('School_Wise_Details'!M${DATA_START_ROW}:M${DATA_END_ROW},">0")/B9,0)` }, '0.0%', false],
            ['ICT Theory Classes', { formula: `'School_Wise_Details'!S${TOTAL_ROW}` }, null, false],
            ['ICT Practical Classes', { formula: `'School_Wise_Details'!T${TOTAL_ROW}` }, null, false],
            ['Total ICT Classes', { formula: `'School_Wise_Details'!U${TOTAL_ROW}` }, null, false],
        ]],
        [13, [
            ['Smart Classes', { formula: `'School_Wise_Details'!V${TOTAL_ROW}` }, null, false],
            ['Total Classes (ICT+Smart)', { formula: `'School_Wise_Details'!W${TOTAL_ROW}` }, null, false],
            ['EduStat Run Hours', { formula: `'School_Wise_Details'!X${TOTAL_ROW}` }, '0.0', false],
            ['Installed / Synced PCs', { formula: `'School_Wise_Details'!Z${TOTAL_ROW}&" / "&'School_Wise_Details'!AA${TOTAL_ROW}` }, null, false],
        ]],
        [14, [
            ['Total Devices', { formula: `'School_Wise_Details'!Y${TOTAL_ROW}` }, null, false],
            ['Not Synced PCs', { formula: `'School_Wise_Details'!AB${TOTAL_ROW}` }, null, false],
            ['Device Sync Rate %', { formula: `IFERROR('School_Wise_Details'!AA${TOTAL_ROW}/'School_Wise_Details'!Z${TOTAL_ROW},0)` }, '0.0%', false],
            ['No. of Working Days', effectiveWorkDays, null, true], // H14 Manual Unlocked!
        ]],
        [15, [
            ['Avg Daily ICT Class (Total/Days)', { formula: 'IFERROR(H12/H14,0)' }, '0.00', false],
            ['Avg Daily Smart Class (Total/Days)', { formula: 'IFERROR(B13/H14,0)' }, '0.00', false],
            ['Avg ICT / School / Day', { formula: 'IFERROR(H12/(B9*H14),0)' }, '0.00', false],
            ['Avg Smart / School / Day', { formula: 'IFERROR(B13/(B9*H14),0)' }, '0.00', false],
        ]],
    ];

    kpiRows.forEach(([r, items]) => {
        wsExec.getRow(r).height = 24;
        items.forEach(([lbl, valOrFormula, numFmt, isManual], idx) => {
            const cLbl = wsExec.getCell(r, idx * 2 + 1);
            const cVal = wsExec.getCell(r, idx * 2 + 2);
            cLbl.value = lbl;
            cLbl.font = FONTS.lbl;
            cLbl.fill = fillSolid(PALETTE.SLATE_LIGHT);
            cLbl.border = BORDER_CELL;
            cLbl.alignment = ALIGNS.left;
            cLbl.protection = PROT_LOCKED;

            cVal.value = valOrFormula;
            cVal.font = isManual ? FONTS.val : FONTS.auto;
            cVal.fill = fillSolid(isManual ? PALETTE.YELLOW_INPUT : PALETTE.BLUE_AUTO);
            cVal.border = BORDER_CELL;
            cVal.alignment = ALIGNS.center;
            cVal.protection = isManual ? PROT_UNLOCKED : PROT_LOCKED;
            if (numFmt) cVal.numFmt = numFmt;
        });
    });

    wsExec.getRow(16).height = 8;

    // Section 2B: Period-over-Period Comparison (Improvement vs Decline Tracker)
    wsExec.mergeCells('A17:H17');
    wsExec.getCell('A17').value = 'SECTION 2B: PERIOD-OVER-PERIOD COMPARISON (PREVIOUS PERIOD AUTO-PULLED / EDITABLE IN YELLOW → AUTO IMPROVEMENT / DECLINE)';
    styleBox(wsExec, 17, 1, 17, 8, { font: FONTS.grp, fill: fillSolid(PALETTE.PURPLE_DARK), alignment: ALIGNS.left, protection: PROT_LOCKED });
    wsExec.getRow(17).height = 22;

    wsExec.getRow(18).height = 24;
    wsExec.getCell('A18').value = 'Sl';
    wsExec.mergeCells('B18:C18');
    wsExec.getCell('B18').value = 'Key Performance Metric';
    wsExec.getCell('D18').value = 'Previous Period (Manual)';
    wsExec.getCell('E18').value = 'Current Period (Auto)';
    wsExec.getCell('F18').value = 'Change (+/-) (Auto)';
    wsExec.mergeCells('G18:H18');
    wsExec.getCell('G18').value = 'Trend Status (Auto ↑ / ↓)';
    styleBox(wsExec, 18, 1, 18, 8, { font: FONTS.hdr, fill: fillSolid(PALETTE.SLATE_DARK), border: BORDER_CELL, alignment: ALIGNS.center, protection: PROT_LOCKED });

    const trendMetrics = [
        [19, 1, 'School Coverage %', prevKpis ? prevKpis.coveragePct : null, 'B12', '0.0%', '+0.0%;-0.0%;0.0%'],
        [20, 2, 'Visit Target Achv %', prevKpis ? prevKpis.targetAchvPct : null, 'H10', '0.0%', '+0.0%;-0.0%;0.0%'],
        [21, 3, 'Avg ICT / School / Day', prevKpis ? Number(prevKpis.avgIctPerSchoolDay.toFixed(2)) : null, 'F15', '0.00', '+0.00;-0.00;0.00'],
        [22, 4, 'Avg Smart / School / Day', prevKpis ? Number(prevKpis.avgSmartPerSchoolDay.toFixed(2)) : null, 'H15', '0.00', '+0.00;-0.00;0.00'],
        [23, 5, 'EduStat Total Hours', prevKpis ? prevKpis.eduStatHours : null, 'F13', '0.0', '+0.0;-0.0;0.0'],
        [24, 6, 'Device Sync Rate %', prevKpis ? prevKpis.syncRatePct : null, 'F14', '0.0%', '+0.0%;-0.0%;0.0%'],
    ];

    trendMetrics.forEach(([r, sl, label, prevVal, curRef, fmtVal, fmtChg]) => {
        wsExec.getRow(r).height = 22;
        wsExec.mergeCells(r, 2, r, 3);
        wsExec.mergeCells(r, 7, r, 8);

        wsExec.getCell(r, 1).value = sl;
        wsExec.getCell(r, 2).value = label;
        wsExec.getCell(r, 4).value = prevVal;
        wsExec.getCell(r, 5).value = { formula: curRef };
        wsExec.getCell(r, 6).value = { formula: `IF(D${r}="","",E${r}-D${r})` };
        wsExec.getCell(r, 7).value = { formula: `IF(D${r}="","",IF(E${r}>D${r},"↑ IMPROVED",IF(E${r}<D${r},"↓ DECLINED","→ NO CHANGE")))` };

        styleBox(wsExec, r, 1, r, 3, { font: FONTS.lbl, fill: fillSolid(PALETTE.WHITE), border: BORDER_CELL, alignment: ALIGNS.left, protection: PROT_LOCKED });
        wsExec.getCell(r, 1).alignment = ALIGNS.center;
        styleBox(wsExec, r, 4, r, 4, { font: FONTS.val, fill: fillSolid(PALETTE.YELLOW_INPUT), border: BORDER_CELL, alignment: ALIGNS.center, numFmt: fmtVal, protection: PROT_UNLOCKED });
        styleBox(wsExec, r, 5, r, 5, { font: FONTS.auto, fill: fillSolid(PALETTE.BLUE_AUTO), border: BORDER_CELL, alignment: ALIGNS.center, numFmt: fmtVal, protection: PROT_LOCKED });
        styleBox(wsExec, r, 6, r, 6, { font: FONTS.auto, fill: fillSolid(PALETTE.BLUE_AUTO), border: BORDER_CELL, alignment: ALIGNS.center, numFmt: fmtChg, protection: PROT_LOCKED });
        styleBox(wsExec, r, 7, r, 8, { font: FONTS.auto, fill: fillSolid(PALETTE.BLUE_AUTO), border: BORDER_CELL, alignment: ALIGNS.center, protection: PROT_LOCKED });
    });

    wsExec.addConditionalFormatting({
        ref: 'G19:H24',
        rules: [
            {
                type: 'expression',
                priority: 1,
                formulae: ['$G19="↑ IMPROVED"'],
                style: {
                    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' }, bgColor: { argb: 'FFDCFCE7' } },
                    font: { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF166534' } },
                },
            },
            {
                type: 'expression',
                priority: 2,
                formulae: ['$G19="↓ DECLINED"'],
                style: {
                    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' }, bgColor: { argb: 'FFFEE2E2' } },
                    font: { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } },
                },
            },
        ],
    });
    wsExec.addConditionalFormatting({
        ref: 'F19:F24',
        rules: [
            {
                type: 'cellIs',
                operator: 'greaterThan',
                priority: 3,
                formulae: ['0'],
                style: { font: { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF166534' } } },
            },
            {
                type: 'cellIs',
                operator: 'lessThan',
                priority: 4,
                formulae: ['0'],
                style: { font: { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } } },
            },
        ],
    });

    wsExec.getRow(25).height = 8;

    // Section 3: Field Activities (Manual Yellow Input Rows 28..33, Total Row 34)
    wsExec.mergeCells('A26:H26');
    wsExec.getCell('A26').value = 'SECTION 3: VC, MONITORING CALLS, MEETINGS & OTHER FIELD ACTIVITIES (MANUAL INPUT)';
    styleBox(wsExec, 26, 1, 26, 8, { font: FONTS.grp, fill: fillSolid(PALETTE.TEAL_DARK), alignment: ALIGNS.left, protection: PROT_LOCKED });
    wsExec.getRow(26).height = 22;

    wsExec.getRow(27).height = 24;
    wsExec.getCell('A27').value = 'Sl';
    wsExec.mergeCells('B27:C27');
    wsExec.getCell('B27').value = 'Activity Type';
    wsExec.getCell('D27').value = 'Total Count';
    wsExec.getCell('E27').value = 'Staff / Schools Covered';
    wsExec.mergeCells('F27:H27');
    wsExec.getCell('F27').value = 'Key Agenda & Ground Outcome';
    styleBox(wsExec, 27, 1, 27, 8, { font: FONTS.hdr, fill: fillSolid(PALETTE.SLATE_DARK), border: BORDER_CELL, alignment: ALIGNS.center, protection: PROT_LOCKED });

    const activityLabels = [
        'VC / Group Online Meetings with ICT Instructors',
        '1-on-1 Coaching Calls (Low Class / Offline Sync)',
        'School HM / Principal Meetings (On-site / Phone)',
        'Govt Official Meetings (BEEO / DEEO / BPO / DIET)',
        'On-Site Hardware / Tech Issue Resolved',
        'Other Field Activity (Exam / Training / PTM / Inspection)',
    ];

    activityLabels.forEach((actLabel, idx) => {
        const r = 28 + idx;
        wsExec.getRow(r).height = 24;
        wsExec.mergeCells(r, 2, r, 3);
        wsExec.mergeCells(r, 6, r, 8);
        wsExec.getCell(r, 1).value = idx + 1;
        wsExec.getCell(r, 2).value = actLabel;

        styleBox(wsExec, r, 1, r, 3, { font: FONTS.lbl, fill: fillSolid(PALETTE.WHITE), border: BORDER_CELL, alignment: ALIGNS.left, protection: PROT_LOCKED });
        wsExec.getCell(r, 1).alignment = ALIGNS.center;
        styleBox(wsExec, r, 4, r, 8, { font: FONTS.val, fill: fillSolid(PALETTE.YELLOW_INPUT), border: BORDER_CELL, alignment: ALIGNS.center, protection: PROT_UNLOCKED });
        wsExec.getCell(r, 6).alignment = ALIGNS.left;
    });

    wsExec.getRow(34).height = 22;
    wsExec.mergeCells('B34:C34');
    wsExec.mergeCells('F34:H34');
    wsExec.getCell('A34').value = '';
    wsExec.getCell('B34').value = 'TOTAL MONITORING & SUPPORT ACTIVITIES';
    wsExec.getCell('D34').value = { formula: 'SUM(D28:D33)' };
    wsExec.getCell('E34').value = { formula: 'SUM(E28:E33)' };
    wsExec.getCell('F34').value = 'Protected auto-summed monitoring total';
    styleBox(wsExec, 34, 1, 34, 8, { font: FONTS.total, fill: fillSolid(PALETTE.TOTAL_GRAY), border: BORDER_TOTAL, alignment: ALIGNS.center, protection: PROT_LOCKED });
    wsExec.getCell('B34').alignment = ALIGNS.left;
    wsExec.getCell('F34').alignment = ALIGNS.left;

    wsExec.getRow(35).height = 8;

    // Section 4: Narrative Insights
    wsExec.mergeCells('A36:H36');
    wsExec.getCell('A36').value = 'SECTION 4: MONITORING OUTPUT, KEY ACHIEVEMENTS, GAPS & NEXT ACTION PLAN (SHAREABLE WITH SENIOR MANAGER)';
    styleBox(wsExec, 36, 1, 36, 8, { font: FONTS.grp, fill: fillSolid(PALETTE.CYAN_DARK), alignment: ALIGNS.left, protection: PROT_LOCKED });
    wsExec.getRow(36).height = 22;

    const narrativeRows = [
        [37, 'Monitoring & Visit Output\n(What Changed on Ground)'],
        [38, 'Top 3 Achievements\n(Period Highlights)'],
        [39, 'Key Gaps & Support Needed\n(Root Causes)'],
        [40, 'Next Week / Month Plan\n(Targets & Priorities)'],
    ];
    narrativeRows.forEach(([r, lbl]) => {
        wsExec.getRow(r).height = 48;
        wsExec.mergeCells(r, 1, r, 2);
        wsExec.mergeCells(r, 3, r, 8);
        wsExec.getCell(r, 1).value = lbl;
        wsExec.getCell(r, 3).value = '';
        styleBox(wsExec, r, 1, r, 2, { font: FONTS.lbl, fill: fillSolid(PALETTE.SLATE_LIGHT), border: BORDER_CELL, alignment: ALIGNS.left, protection: PROT_LOCKED });
        styleBox(wsExec, r, 3, r, 8, { font: FONTS.val, fill: fillSolid(PALETTE.YELLOW_INPUT), border: BORDER_CELL, alignment: ALIGNS.leftTop, protection: PROT_UNLOCKED });
    });

    wsExec.getRow(41).height = 8;

    // Sign-off footer Row 42
    wsExec.getRow(42).height = 24;
    wsExec.getCell('A42').value = 'Prepared By:';
    wsExec.getCell('B42').value = ccVals.length === 1 ? `${ccVals[0]} (CC)` : '';
    wsExec.getCell('C42').value = 'Submission Date:';
    wsExec.getCell('D42').value = toExcelDate(new Date());
    wsExec.getCell('E42').value = 'Reviewed By:';
    wsExec.mergeCells('F42:H42');
    wsExec.getCell('F42').value = 'Vijay Kumar Ray (PM) / Senior Manager';

    [1, 3, 5].forEach((colIdx) => {
        const c = wsExec.getCell(42, colIdx);
        c.font = FONTS.lbl;
        c.fill = fillSolid(PALETTE.SLATE_LIGHT);
        c.border = BORDER_CELL;
        c.alignment = ALIGNS.left;
        c.protection = PROT_LOCKED;
    });
    [2, 4, 6, 7, 8].forEach((colIdx) => {
        const c = wsExec.getCell(42, colIdx);
        c.font = FONTS.val;
        c.fill = fillSolid(PALETTE.YELLOW_INPUT);
        c.border = BORDER_CELL;
        c.alignment = colIdx === 2 || colIdx === 4 ? ALIGNS.center : ALIGNS.left;
        c.protection = PROT_UNLOCKED;
    });
    wsExec.getCell('D42').numFmt = 'dd-mmm-yyyy';

    wsExec.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 1 };
    await wsExec.protect('', {
        selectLockedCells: true,
        selectUnlockedCells: true,
        formatColumns: true,
        formatRows: true,
    });

    // =========================================================================
    // SHEET 4: All_Schools_Master (ALL SCHOOLS + Total/Installed Devices, UNPROTECTED)
    // =========================================================================
    // Build full device map across ALL schools (not just filtered)
    const fullDevicesByUdise = {};
    (edustatMaster || []).forEach((m) => {
        const u = cleanUdise(m.udise || m.udise_code || getValCI(m, 'udise'));
        if (!u) return;
        if (!fullDevicesByUdise[u]) fullDevicesByUdise[u] = { total: 0, installed: 0 };
        fullDevicesByUdise[u].total += 1;
        if (String(m.installed || '').toUpperCase().trim() === 'YES') {
            fullDevicesByUdise[u].installed += 1;
        }
    });

    wsMaster.mergeCells('A1:N1');
    wsMaster.getCell('A1').value = `ALL SCHOOLS MASTER DATABASE (${sortedMasterSchools.length} SCHOOLS — INDEPENDENT SHEET, ZERO FORMULA LINK)`;
    styleBox(wsMaster, 1, 1, 1, 14, { font: FONTS.title, fill: fillSolid(PALETTE.PURPLE_DARK), alignment: ALIGNS.center });
    wsMaster.getRow(1).height = 28;

    wsMaster.mergeCells('A2:N2');
    wsMaster.getCell('A2').value =
        "HOW TO USE: 1) Filter 'CC / DEF Name' (Col H)   2) Copy Cols A-L to 'School_Wise_Details' & Cols M-N (Devices) to Cols Y-Z   3) Edit anytime (Unprotected) — ZERO effect on formulas!";
    styleBox(wsMaster, 2, 1, 2, 14, { font: FONTS.sub, fill: fillSolid(PALETTE.TEAL_SOFT), alignment: ALIGNS.left });
    wsMaster.getRow(2).height = 22;
    wsMaster.getRow(3).height = 8;

    const masterHeaders = [
        ...schHeaders.slice(0, 12),
        ['Total Devices (As On Date)', 16],
        ['Installed Devices (As On Date)', 18],
    ];
    wsMaster.getRow(4).height = 30;
    masterHeaders.forEach(([title, width], idx) => {
        const colIdx = idx + 1;
        wsMaster.getColumn(colIdx).width = width;
        const c = wsMaster.getCell(4, colIdx);
        c.value = title;
        c.font = FONTS.hdr;
        c.fill = fillSolid(PALETTE.SLATE_DARK);
        c.border = BORDER_CELL;
        c.alignment = ALIGNS.center;
    });

    const MASTER_START = 5;
    const MASTER_CENTER = new Set([1, 3, 7, 10, 11, 12, 13, 14]);
    sortedMasterSchools.forEach((s, idx) => {
        const r = MASTER_START + idx;
        wsMaster.getRow(r).height = 19;
        const u = cleanUdise(s.udise_code || s.udise);
        const mp = curAgg.manpowerByUdise[u] || { name: '', status: 'Vacant', joinDate: null };
        const dev = fullDevicesByUdise[u] || { total: 0, installed: 0 };
        const rowArr = [
            idx + 1,
            String(s.project_name || '').trim(),
            String(s.zone || '').trim(),
            String(s.district || '').trim(),
            String(s.block || '').trim(),
            String(s.school_name || '').trim(),
            u,
            resolveCC(s),
            mp.name || (mp.status === 'Vacant' ? 'Vacant' : ''),
            mp.status,
            mp.joinDate,
            Number(s.monthly_target || 1),
            dev.total,
            dev.installed,
        ];
        rowArr.forEach((val, cIdx) => {
            const colIdx = cIdx + 1;
            const c = wsMaster.getCell(r, colIdx);
            c.value = val;
            c.border = BORDER_CELL;
            c.fill = fillSolid(idx % 2 === 0 ? PALETTE.WHITE : PALETTE.SLATE_LIGHT);
            c.font = FONTS.val;
            c.alignment = MASTER_CENTER.has(colIdx) ? ALIGNS.center : ALIGNS.left;
            if (colIdx === 11 && val) c.numFmt = 'dd-mmm-yyyy';
        });
    });

    const MASTER_END = MASTER_START + sortedMasterSchools.length - 1;
    wsMaster.autoFilter = `A4:N${MASTER_END}`;
    wsMaster.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

    const ccSlug = (ccVals.length === 1 ? ccVals[0] : (projVals.length === 1 ? projVals[0] : 'Cluster'))
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    const fileName = `CC_DEF_${autoReportType}_Report_${ccSlug}_${startDate || 'All'}_to_${endDate || 'All'}.xlsx`;
    return { workbook: wb, fileName };
}

// ─── Main Browser Export Function ─────────────────────────────────────────────
export async function exportCcActivityReportExcel(params) {
    const result = await buildCcActivityWorkbook(params);
    if (!result) return;
    const { workbook, fileName } = result;
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
