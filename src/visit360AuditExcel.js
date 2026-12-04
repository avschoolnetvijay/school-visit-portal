import ExcelJS from 'exceljs';

const PALETTE = {
    DARK_SLATE: 'FF1E293B',
    TEAL_DARK: 'FF0F766E',
    TEAL_SOFT: 'FFCCFBF1',
    SLATE_LIGHT: 'FFF8FAFC',
    INDIGO_HDR: 'FF312E81',
    AMBER_HDR: 'FF92400E',
    PURPLE_HDR: 'FF581C87',
    BLUE_HDR: 'FF1E40AF',
    GREEN_BG: 'FFDCFCE7',
    GREEN_FG: 'FF166534',
    TEAL_BG: 'FFCCFBF1',
    TEAL_FG: 'FF115E59',
    AMBER_BG: 'FFFEF3C7',
    AMBER_FG: 'FF92400E',
    RED_BG: 'FFFEE2E2',
    RED_FG: 'FF991B1B',
    WHITE: 'FFFFFFFF',
    BORDER: 'FFCBD5E1',
};

const BORDER_CELL = {
    top: { style: 'thin', color: { argb: PALETTE.BORDER } },
    left: { style: 'thin', color: { argb: PALETTE.BORDER } },
    bottom: { style: 'thin', color: { argb: PALETTE.BORDER } },
    right: { style: 'thin', color: { argb: PALETTE.BORDER } },
};

const fillSolid = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

const gradeColors = (grade) => {
    if (grade === 'Excellent') return { bg: PALETTE.GREEN_BG, fg: PALETTE.GREEN_FG };
    if (grade === 'Good') return { bg: PALETTE.TEAL_BG, fg: PALETTE.TEAL_FG };
    if (grade === 'Average') return { bg: PALETTE.AMBER_BG, fg: PALETTE.AMBER_FG };
    return { bg: PALETTE.RED_BG, fg: PALETTE.RED_FG };
};

const formatFilterSummary = (selectedFilters = {}, startDate = '', endDate = '') => {
    const parts = [`Period: ${startDate || 'All'} to ${endDate || 'All'}`];
    if (selectedFilters.zones?.length) parts.push(`Zone: ${selectedFilters.zones.join(', ')}`);
    if (selectedFilters.projects?.length) parts.push(`Project: ${selectedFilters.projects.join(', ')}`);
    if (selectedFilters.districts?.length) parts.push(`District: ${selectedFilters.districts.join(', ')}`);
    if (selectedFilters.blocks?.length) parts.push(`Block: ${selectedFilters.blocks.join(', ')}`);
    if (selectedFilters.ccs?.length) parts.push(`CC: ${selectedFilters.ccs.join(', ')}`);
    return parts.join('  |  ');
};

export async function buildVisit360AuditWorkbook({
    reportData,
    startDate = '',
    endDate = '',
    selectedFilters = {},
}) {
    if (!reportData || !reportData.rows || reportData.rows.length === 0) return null;

    const { rows, allExceptions, peerHeader, teamTotals } = reportData;
    const wb = new ExcelJS.Workbook();
    wb.creator = 'School Visit Portal - Visit 360 Audit Engine';
    wb.created = new Date();

    // ─── SHEET 1: CC_DEF_Audit_Summary ────────────────────────────────────────
    const ws = wb.addWorksheet('CC_DEF_Audit_Summary', {
        views: [{ state: 'frozen', xSplit: 2, ySplit: 4 }],
    });

    const cols = [
        { header: 'Rank', width: 7, align: 'center', hdrFill: PALETTE.DARK_SLATE },
        { header: 'CC / DEF Name', width: 24, align: 'left', hdrFill: PALETTE.DARK_SLATE },
        { header: 'Zone', width: 14, align: 'left', hdrFill: PALETTE.DARK_SLATE },
        { header: 'District', width: 16, align: 'left', hdrFill: PALETTE.DARK_SLATE },
        { header: 'Project', width: 18, align: 'left', hdrFill: PALETTE.DARK_SLATE },
        { header: 'Assigned Schools', width: 13, align: 'center', hdrFill: PALETTE.DARK_SLATE },
        { header: 'Schools Visited', width: 13, align: 'center', hdrFill: PALETTE.DARK_SLATE },
        { header: 'Coverage %', width: 12, align: 'center', hdrFill: PALETTE.DARK_SLATE },
        { header: 'JHPMS Visits', width: 12, align: 'center', hdrFill: PALETTE.DARK_SLATE },

        { header: 'Tracked Shift Days', width: 14, align: 'center', hdrFill: PALETTE.TEAL_DARK },
        { header: 'Total Shift Hrs', width: 13, align: 'center', hdrFill: PALETTE.TEAL_DARK },
        { header: 'Avg Shift Hrs', width: 12, align: 'center', hdrFill: PALETTE.TEAL_DARK },
        { header: '360 Visit Days (Non-Day)', width: 16, align: 'center', hdrFill: PALETTE.TEAL_DARK },
        { header: 'Max Peer CC Days', width: 14, align: 'center', hdrFill: PALETTE.TEAL_DARK },
        { header: 'Gap vs Max (Days)', width: 14, align: 'center', hdrFill: PALETTE.TEAL_DARK },
        { header: '% of Max CC', width: 12, align: 'center', hdrFill: PALETTE.TEAL_DARK },
        { header: 'School Visit Days', width: 14, align: 'center', hdrFill: PALETTE.TEAL_DARK },
        { header: 'Other-Only Days', width: 14, align: 'center', hdrFill: PALETTE.TEAL_DARK },
        { header: 'Shift-Only Days', width: 13, align: 'center', hdrFill: PALETTE.TEAL_DARK },
        { header: 'Avg School Time (Min)', width: 15, align: 'center', hdrFill: PALETTE.TEAL_DARK },

        { header: 'Matched Visits', width: 13, align: 'center', hdrFill: PALETTE.INDIGO_HDR },
        { header: '360 Missing Visits', width: 14, align: 'center', hdrFill: PALETTE.INDIGO_HDR },
        { header: 'Report Pending (360 Only)', width: 16, align: 'center', hdrFill: PALETTE.INDIGO_HDR },
        { header: 'JHPMS Days w/o 360', width: 15, align: 'center', hdrFill: PALETTE.INDIGO_HDR },
        { header: 'Full Day 0-Punch in 360', width: 16, align: 'center', hdrFill: PALETTE.INDIGO_HDR },
        { header: 'JHPMS Yes / EduStat No (Days)', width: 17, align: 'center', hdrFill: PALETTE.INDIGO_HDR },

        { header: '<4h School Time Days', width: 15, align: 'center', hdrFill: PALETTE.AMBER_HDR },
        { header: '<4h Working Days (Sch+Other)', width: 17, align: 'center', hdrFill: PALETTE.AMBER_HDR },
        { header: '1st School In >9:30 Days', width: 16, align: 'center', hdrFill: PALETTE.AMBER_HDR },
        { header: '1st In On-Time <=9:30 %', width: 16, align: 'center', hdrFill: PALETTE.AMBER_HDR },
        { header: 'No Visit >1 PM Days', width: 15, align: 'center', hdrFill: PALETTE.AMBER_HDR },

        { header: 'Auto Visit-Out', width: 13, align: 'center', hdrFill: PALETTE.PURPLE_HDR },
        { header: 'GPS >1 KM (Visits)', width: 14, align: 'center', hdrFill: PALETTE.PURPLE_HDR },
        { header: 'GPS >1 KM (Days)', width: 13, align: 'center', hdrFill: PALETTE.PURPLE_HDR },
        { header: 'Late Submit Visits', width: 14, align: 'center', hdrFill: PALETTE.PURPLE_HDR },
        { header: 'Submit Timely %', width: 14, align: 'center', hdrFill: PALETTE.PURPLE_HDR },

        { header: 'P1 Presence (/25)', width: 13, align: 'center', hdrFill: PALETTE.BLUE_HDR },
        { header: 'P2 Sync & Submit (/25)', width: 15, align: 'center', hdrFill: PALETTE.BLUE_HDR },
        { header: 'P3 Effort & Time (/25)', width: 15, align: 'center', hdrFill: PALETTE.BLUE_HDR },
        { header: 'P4 GPS & Out (/15)', width: 14, align: 'center', hdrFill: PALETTE.BLUE_HDR },
        { header: 'P5 Cov & EduStat (/10)', width: 15, align: 'center', hdrFill: PALETTE.BLUE_HDR },
        { header: 'Output Score (30%)', width: 14, align: 'center', hdrFill: PALETTE.BLUE_HDR },
        { header: '360 Audit Score (70%)', width: 15, align: 'center', hdrFill: PALETTE.BLUE_HDR },
        { header: 'Final Combined Score', width: 15, align: 'center', hdrFill: PALETTE.DARK_SLATE },
        { header: 'Grade', width: 13, align: 'center', hdrFill: PALETTE.DARK_SLATE },
        { header: 'Top Red Flags / Action Remarks', width: 38, align: 'left', hdrFill: PALETTE.DARK_SLATE },
    ];

    const lastColIdx = cols.length;
    ws.mergeCells(1, 1, 1, lastColIdx);
    const titleCell = ws.getCell(1, 1);
    titleCell.value = 'VISIT 360 & CROSS-PORTAL COMPLIANCE AUDIT SUMMARY (CC / DEF COMPARE REPORT)';
    titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: PALETTE.WHITE } };
    titleCell.fill = fillSolid(PALETTE.DARK_SLATE);
    titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws.getRow(1).height = 28;

    ws.mergeCells(2, 1, 2, lastColIdx);
    const subCell = ws.getCell(2, 1);
    const maxBanner = peerHeader?.maxPeerDays > 0
        ? `Peer Benchmark Max CC: ${peerHeader.maxPeerCCName} (${peerHeader.maxPeerDays} Visit Days)`
        : 'Peer Benchmark: N/A';
    const gradeSummary = `CCs: ${teamTotals.ccCount}  |  Excellent: ${teamTotals.gradeCounts.Excellent}  |  Good: ${teamTotals.gradeCounts.Good}  |  Average: ${teamTotals.gradeCounts.Average}  |  Critical: ${teamTotals.gradeCounts.Critical}`;
    subCell.value = `${formatFilterSummary(selectedFilters, startDate, endDate)}   ||   ${maxBanner}   ||   ${gradeSummary}`;
    subCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: PALETTE.TEAL_FG } };
    subCell.fill = fillSolid(PALETTE.TEAL_SOFT);
    subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws.getRow(2).height = 22;
    ws.getRow(3).height = 8;

    ws.getRow(4).height = 32;
    cols.forEach((col, i) => {
        const colNum = i + 1;
        ws.getColumn(colNum).width = col.width;
        const c = ws.getCell(4, colNum);
        c.value = col.header;
        c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: PALETTE.WHITE } };
        c.fill = fillSolid(col.hdrFill);
        c.border = BORDER_CELL;
        c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    });

    const DATA_START = 5;
    rows.forEach((r, idx) => {
        const rowNum = DATA_START + idx;
        ws.getRow(rowNum).height = 21;
        const s = r.summary;
        const pb = r.peerBenchmark;
        const sb = r.scoreBreakdown;
        const gColors = gradeColors(r.grade);
        const bgZebra = idx % 2 === 0 ? PALETTE.WHITE : PALETTE.SLATE_LIGHT;

        const values = [
            r.rank,
            r.ccName,
            r.zone,
            r.district,
            r.project,
            r.assignedCount,
            r.visitedAssignedCount,
            r.coveragePct / 100,
            r.totalVisits,

            s.activeDaysCount || 0,
            Number(s.totalShiftHours) || 0,
            Number(s.avgShift) || 0,
            s.ccVisitDays360 || 0,
            pb?.maxPeerDays || 0,
            pb?.gapVsMax ? -pb.gapVsMax : 0,
            pb?.achvPct !== null && pb?.achvPct !== undefined ? pb.achvPct / 100 : 0,
            s.schoolVisitDays360 || 0,
            s.otherOnlyVisitDays360 || 0,
            s.dayShiftOnlyDays360 || 0,
            s.avgSchoolTime || 0,

            s.totalMatchedVisits || 0,
            s.totalPortalOnlyVisits || 0,
            s.total360OnlyVisits || 0,
            s.portalOnlyDaysCount || 0,
            s.portalVisitZero360DaysCount || 0,
            s.jhpmsNoEdustatDaysCount || 0,

            s.below4HrDaysCount || 0,
            s.below4HrWorkingDaysCount || 0,
            s.lateFirstInDaysCount || 0,
            s.firstInOnTimePct !== null && s.firstInOnTimePct !== undefined ? s.firstInOnTimePct / 100 : 0,
            s.noVisitAfter1PmDaysCount || 0,

            s.autoOutVisitsCount || 0,
            s.over1KmVisitsCount || 0,
            s.over1KmDaysCount || 0,
            s.submitAudit?.lateGapVisitsCount || 0,
            s.submitAudit?.compliantRatePct !== null && s.submitAudit?.compliantRatePct !== undefined
                ? s.submitAudit.compliantRatePct / 100
                : 0,

            sb.presenceMarks,
            sb.integrityMarks,
            sb.timeEffortMarks,
            sb.authenticityMarks,
            sb.coverageSyncMarks,
            r.outputScore,
            r.auditScore,
            r.finalScore,
            r.grade,
            r.redFlagsText,
        ];

        const pctCols = new Set([8, 16, 30, 36]);
        const gradeCols = new Set([lastColIdx - 2, lastColIdx - 1]); // Final Score + Grade

        values.forEach((val, cIdx) => {
            const colNum = cIdx + 1;
            const cell = ws.getCell(rowNum, colNum);
            cell.value = val;
            cell.border = BORDER_CELL;
            cell.alignment = { vertical: 'middle', horizontal: cols[cIdx].align, wrapText: colNum === lastColIdx };

            if (gradeCols.has(colNum)) {
                cell.fill = fillSolid(gColors.bg);
                cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: gColors.fg } };
            } else {
                cell.fill = fillSolid(bgZebra);
                cell.font = {
                    name: 'Calibri',
                    size: 10,
                    bold: colNum === 1 || colNum === 2 || colNum === lastColIdx - 3,
                    color: { argb: 'FF0F172A' },
                };
            }

            if (pctCols.has(colNum)) {
                cell.numFmt = '0%';
            } else if (colNum === 11 || colNum === 12 || (colNum >= 37 && colNum <= 41)) {
                cell.numFmt = '0.0';
            }
        });
    });

    // Team Total / Average Row
    const totalRowNum = DATA_START + rows.length;
    ws.getRow(totalRowNum).height = 24;
    const totalValues = [
        '',
        `TEAM TOTAL / AVG (${teamTotals.ccCount} CCs)`,
        '',
        '',
        '',
        teamTotals.assignedCount,
        teamTotals.visitedAssignedCount,
        teamTotals.avgCoveragePct / 100,
        teamTotals.totalVisits,

        teamTotals.activeDaysCount,
        teamTotals.totalShiftHours,
        teamTotals.activeDaysCount > 0 ? Math.round((teamTotals.totalShiftHours / teamTotals.activeDaysCount) * 10) / 10 : 0,
        teamTotals.ccVisitDays360,
        peerHeader?.maxPeerDays || 0,
        '',
        '',
        teamTotals.schoolVisitDays360,
        teamTotals.otherOnlyVisitDays360,
        teamTotals.dayShiftOnlyDays360,
        '',

        teamTotals.totalMatchedVisits,
        teamTotals.totalPortalOnlyVisits,
        teamTotals.total360OnlyVisits,
        teamTotals.portalOnlyDaysCount,
        teamTotals.portalVisitZero360DaysCount,
        teamTotals.jhpmsNoEdustatDaysCount,

        teamTotals.below4HrDaysCount,
        teamTotals.below4HrWorkingDaysCount,
        teamTotals.lateFirstInDaysCount,
        teamTotals.totalSchoolDays360 > 0
            ? Math.max(0, teamTotals.totalSchoolDays360 - teamTotals.lateFirstInDaysCount) / teamTotals.totalSchoolDays360
            : 0,
        teamTotals.noVisitAfter1PmDaysCount,

        teamTotals.autoOutVisitsCount,
        teamTotals.over1KmVisitsCount,
        teamTotals.over1KmDaysCount,
        teamTotals.lateGapVisitsCount,
        '',

        '',
        '',
        '',
        '',
        '',
        teamTotals.avgOutputScore,
        teamTotals.avgAuditScore,
        teamTotals.avgFinalScore,
        'TEAM AVG',
        `Excellent: ${teamTotals.gradeCounts.Excellent}, Good: ${teamTotals.gradeCounts.Good}, Avg: ${teamTotals.gradeCounts.Average}, Critical: ${teamTotals.gradeCounts.Critical}`,
    ];

    totalValues.forEach((val, cIdx) => {
        const colNum = cIdx + 1;
        const c = ws.getCell(totalRowNum, colNum);
        c.value = val;
        c.fill = fillSolid(PALETTE.TEAL_SOFT);
        c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: PALETTE.DARK_SLATE } };
        c.border = BORDER_CELL;
        c.alignment = { vertical: 'middle', horizontal: cols[cIdx].align };
        if (colNum === 8 || colNum === 30) c.numFmt = '0%';
        if (colNum === 11 || colNum === 12) c.numFmt = '0.0';
    });

    const lastColLetter = ws.getColumn(lastColIdx).letter;
    ws.autoFilter = `A4:${lastColLetter}${DATA_START + rows.length - 1}`;
    ws.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

    // ─── SHEET 2: All_CC_Exceptions_Log ───────────────────────────────────────
    const wsEx = wb.addWorksheet('All_CC_Exceptions_Log', {
        views: [{ state: 'frozen', ySplit: 4 }],
    });
    const exCols = [
        { header: 'Sl No', width: 8, align: 'center' },
        { header: 'Date', width: 13, align: 'center' },
        { header: 'Day', width: 8, align: 'center' },
        { header: 'CC / DEF Name', width: 22, align: 'left' },
        { header: 'Zone', width: 13, align: 'left' },
        { header: 'District', width: 15, align: 'left' },
        { header: 'School / Place', width: 32, align: 'left' },
        { header: 'UDISE', width: 14, align: 'center' },
        { header: 'Exception Category', width: 26, align: 'left' },
        { header: 'Shift Hrs', width: 10, align: 'center' },
        { header: 'Work Hrs', width: 10, align: 'center' },
        { header: 'JHPMS Visits', width: 12, align: 'center' },
        { header: '360 Records', width: 12, align: 'center' },
        { header: 'Audit Details', width: 42, align: 'left' },
    ];

    wsEx.mergeCells(1, 1, 1, exCols.length);
    const exTitle = wsEx.getCell(1, 1);
    exTitle.value = 'ALL CC / DEF CONSOLIDATED AUDIT EXCEPTIONS LOG';
    exTitle.font = { name: 'Calibri', size: 13, bold: true, color: { argb: PALETTE.WHITE } };
    exTitle.fill = fillSolid(PALETTE.DARK_SLATE);
    exTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    wsEx.getRow(1).height = 26;

    wsEx.mergeCells(2, 1, 2, exCols.length);
    const exSub = wsEx.getCell(2, 1);
    exSub.value = `Total Exception Entries: ${allExceptions.length}  |  ${formatFilterSummary(selectedFilters, startDate, endDate)}`;
    exSub.font = { name: 'Calibri', size: 10, bold: true, color: { argb: PALETTE.TEAL_FG } };
    exSub.fill = fillSolid(PALETTE.TEAL_SOFT);
    exSub.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    wsEx.getRow(2).height = 20;
    wsEx.getRow(3).height = 8;

    wsEx.getRow(4).height = 26;
    exCols.forEach((col, i) => {
        const colNum = i + 1;
        wsEx.getColumn(colNum).width = col.width;
        const c = wsEx.getCell(4, colNum);
        c.value = col.header;
        c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: PALETTE.WHITE } };
        c.fill = fillSolid(PALETTE.INDIGO_HDR);
        c.border = BORDER_CELL;
        c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    });

    allExceptions.forEach((ex, idx) => {
        const rNum = 5 + idx;
        wsEx.getRow(rNum).height = 20;
        const rowArr = [
            idx + 1,
            ex.date || '-',
            ex.day || '-',
            ex.ccName || '-',
            ex.zone || '-',
            ex.district || '-',
            ex.school || '-',
            ex.udise || '-',
            ex.type || '-',
            ex.shiftHrs || '-',
            ex.fieldHrs || '-',
            ex.jhpmsVisits ?? 0,
            ex.records360 ?? 0,
            ex.details || '-',
        ];
        rowArr.forEach((val, cIdx) => {
            const colNum = cIdx + 1;
            const c = wsEx.getCell(rNum, colNum);
            c.value = val;
            c.border = BORDER_CELL;
            c.fill = fillSolid(idx % 2 === 0 ? PALETTE.WHITE : PALETTE.SLATE_LIGHT);
            c.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
            c.alignment = { vertical: 'middle', horizontal: exCols[cIdx].align, wrapText: colNum === 14 };
        });
    });

    if (allExceptions.length > 0) {
        const exLastLetter = wsEx.getColumn(exCols.length).letter;
        wsEx.autoFilter = `A4:${exLastLetter}${4 + allExceptions.length}`;
    }

    // ─── SHEET 3: Scoring_Methodology ─────────────────────────────────────────
    const wsMeta = wb.addWorksheet('Scoring_Methodology');
    wsMeta.getColumn(1).width = 28;
    wsMeta.getColumn(2).width = 14;
    wsMeta.getColumn(3).width = 58;
    wsMeta.getColumn(4).width = 44;

    wsMeta.mergeCells(1, 1, 1, 4);
    const mTitle = wsMeta.getCell(1, 1);
    mTitle.value = 'VISIT 360 AUDIT & FINAL COMBINED SCORING METHODOLOGY (100-POINT MODEL)';
    mTitle.font = { name: 'Calibri', size: 13, bold: true, color: { argb: PALETTE.WHITE } };
    mTitle.fill = fillSolid(PALETTE.DARK_SLATE);
    mTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    wsMeta.getRow(1).height = 28;

    const metaHeaders = ['Pillar / Component', 'Max Marks', 'Exact Formula / Rule', 'Purpose'];
    wsMeta.getRow(3).height = 24;
    metaHeaders.forEach((h, i) => {
        const c = wsMeta.getCell(3, i + 1);
        c.value = h;
        c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: PALETTE.WHITE } };
        c.fill = fillSolid(PALETTE.TEAL_DARK);
        c.border = BORDER_CELL;
        c.alignment = { vertical: 'middle', horizontal: i === 1 ? 'center' : 'left' };
    });

    const methodRows = [
        ['1. Field Presence vs Peer Max CC', '25', '(360 Non-Day Visit Days / Max Peer CC Visit Days) x 25', 'Rewards real school/office visit days; excludes shift-only days'],
        ['2A. JHPMS -> 360 Visit Sync', '15', '15 x (Matched / (Matched + 360 Missing)) - 2 per Full-Day 0-Punch in 360', 'Catches JHPMS reports entered without corresponding Visit 360 punch'],
        ['2B. Report Submit Time Compliance', '10', '(Timely % x 10) - 1 per (>4 PM w/o 360) report', 'Ensures on-site / grace submission within +1h of Visit Out & <=4 PM'],
        ['3A. Full-Day Work >= 4 Hrs (Sch+Other)', '10', '((Visit Days - <4h Working Days) / Visit Days) x 10', 'Counts School + Other/Office working hours fairly'],
        ['3B. 1st School Arrival <= 9:30 AM', '8', '(1st School On-Time <= 9:30 AM %) x 8', 'Measures morning school arrival punctuality'],
        ['3C. Afternoon Continuity (> 1:00 PM)', '7', '((Active Days - No Visit > 1 PM Days) / Active Days) x 7', 'Detects early stops with no school/office update after 1:00 PM'],
        ['4A. GPS Cleanliness (<= 1 KM)', '10', '((360 School Visits - Over 1KM Visits) / 360 School Visits) x 10', 'Flags entry vs exit GPS coordinate mismatches > 1,000 meters'],
        ['4B. Manual Visit-Out Discipline', '5', '((360 School Visits - Auto Visit-Out) / 360 School Visits) x 5', 'Flags visits closed automatically without manual Visit-Out'],
        ['5A. School Coverage %', '5', '(Visited Assigned Schools / Total Assigned Schools) x 5', 'Rewards covering full assigned school portfolio in period'],
        ['5B. JHPMS-EduStat Sync Health', '5', '((JHPMS School-Days - EduStat Missing School-Days) / JHPMS School-Days) x 5', 'Verifies follow-up on Smart Class / Lab EduStat sync'],
        ['Visit 360 Audit Score (Total)', '100', 'Sum of Pillars 1 to 5 (rounded 0-100)', 'Core compliance, presence & authenticity score'],
        ['Output Composite Score (Existing)', '100', '40% Coverage + 35% Visits vs Max + 15% JHPMS Classes + 10% EduStat Hrs', 'Existing CC/DEF quantitative output score'],
        ['FINAL COMBINED SCORE', '100', '(Visit 360 Audit Score x 70%) + (Output Composite Score x 30%)', 'Balanced final ranking score used for Grade classification'],
        ['Grade Bands', 'Scale', '85-100: Excellent | 70-84: Good | 50-69: Average | <50: Critical', 'Action priority classification'],
    ];

    methodRows.forEach((mr, idx) => {
        const rNum = 4 + idx;
        wsMeta.getRow(rNum).height = 22;
        const isBoldRow = mr[0].includes('Total') || mr[0].includes('FINAL');
        mr.forEach((val, cIdx) => {
            const c = wsMeta.getCell(rNum, cIdx + 1);
            c.value = val;
            c.border = BORDER_CELL;
            c.fill = fillSolid(isBoldRow ? PALETTE.TEAL_SOFT : (idx % 2 === 0 ? PALETTE.WHITE : PALETTE.SLATE_LIGHT));
            c.font = { name: 'Calibri', size: 10, bold: isBoldRow || cIdx === 0, color: { argb: 'FF0F172A' } };
            c.alignment = { vertical: 'middle', horizontal: cIdx === 1 ? 'center' : 'left', wrapText: true };
        });
    });

    const scopeLabel = (
        selectedFilters.ccs?.length === 1 ? selectedFilters.ccs[0]
            : selectedFilters.districts?.length === 1 ? selectedFilters.districts[0]
                : selectedFilters.projects?.length === 1 ? selectedFilters.projects[0]
                    : selectedFilters.zones?.length === 1 ? selectedFilters.zones[0]
                        : 'All_Filtered'
    ).replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');

    const fileName = `Visit360_Audit_Compare_Summary_${scopeLabel}_${startDate || 'All'}_to_${endDate || 'All'}.xlsx`;
    return { workbook: wb, fileName };
}

export async function exportVisit360AuditSummaryExcel(params) {
    const res = await buildVisit360AuditWorkbook(params);
    if (!res) return;
    const { workbook, fileName } = res;
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
