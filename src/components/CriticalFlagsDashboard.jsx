import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { OpenLocationCode } from 'open-location-code';
import {
    parseDateRobust,
    formatDate,
    getMonthsInRange,
    calculateStatus,
    calculateEngagement,
    exportToExcel,
    exportMultiSheetToExcel
} from '../utils';

// ─── Shared Helpers (Zero mutation of external utils) ─────────────────────────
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

const getValCI = (row, keyMatch) => {
    if (!row) return null;
    const lower = keyMatch.toLowerCase();
    const key = Object.keys(row).find(k => k.toLowerCase().includes(lower));
    return key ? row[key] : null;
};

const normalizeManpower = (rawStatus) => {
    const u = String(rawStatus || '').trim().toUpperCase();
    if (!u || u.includes('WORKING') || u.includes('ACTIVE')) return 'Active';
    if (u.includes('VACANT') || u.includes('RESIGN') || u.includes('TERMINAT') || u.includes('INACTIVE') || u.includes('LEFT')) return 'Vacant';
    if (u.includes('PENDING') || u.includes('ONBOARD') || u.includes('HOLD')) return 'Pending';
    return 'Vacant';
};

const APP_CATEGORIES = {
    educational: [
        'jguruji', 'smart board', 'office', 'browser', 'acrobat', 'pdf',
        'arduino', 'audacity', 'photoshop', 'msteam', 'zoom', 'bluefish editor',
        'adobe', 'note', 'notepad', 'vlc', 'eyeris'
    ],
    nonEducational: [
        'youtube', 'whatsapp', 'chatgpt', 'games', 'bluestacks', 'filmora'
    ]
};

const classifyApp = (procName) => {
    const name = String(procName || '').trim().toLowerCase();
    if (!name || name === 'uptime') return 'system';
    if (APP_CATEGORIES.educational.some(a => name === a || name.includes(a))) return 'educational';
    if (APP_CATEGORIES.nonEducational.some(a => name === a || name.includes(a))) return 'nonEducational';
    return 'system';
};

const parseTimeToMinutes = (timeStr) => {
    if (!timeStr) return null;
    const num = Number(timeStr);
    if (!isNaN(num) && num > 0 && num < 1) return num * 24 * 60;
    const match = String(timeStr).trim().toUpperCase().match(/(\d+):(\d+)(?::(\d+))?\s*(AM|PM)?/);
    if (!match) return null;
    let h = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    const s = match[3] ? parseInt(match[3], 10) : 0;
    const ampm = match[4];
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    return h * 60 + m + (s / 60);
};

const olcInstance = new OpenLocationCode();
const OLC_REGEX = /([2-9C-VX-Zc-vx-z]{2,8}\+[2-9C-VX-Zc-vx-z]{2,})/i;

const calcGpsDistanceMeters = (inAddr, outAddr, udise, udiseToPlusCodeMap, schoolObj) => {
    if (!inAddr && !outAddr) return null;
    const matchIn = inAddr ? String(inAddr).match(OLC_REGEX) : null;
    const matchOut = outAddr ? String(outAddr).match(OLC_REGEX) : null;
    let codeIn = matchIn ? matchIn[1].toUpperCase() : null;
    let codeOut = matchOut ? matchOut[1].toUpperCase() : null;
    let isApprox = false;

    const cleanU = cleanUdise(udise);
    const fallbackCode = (cleanU && udiseToPlusCodeMap[cleanU])
        || (schoolObj && (schoolObj.plus_code || schoolObj.pluscode) ? String(schoolObj.plus_code || schoolObj.pluscode).trim().toUpperCase() : null);

    if (!codeIn && codeOut) {
        codeIn = fallbackCode || codeOut;
        isApprox = true;
    } else if (codeIn && !codeOut) {
        codeOut = fallbackCode || codeIn;
        isApprox = true;
    } else if (!codeIn && !codeOut) {
        return null;
    }

    try {
        const refLat = 24.25;
        const refLng = 86.80;
        const fullIn = codeIn.indexOf('+') < 8 ? olcInstance.recoverNearest(codeIn, refLat, refLng) : codeIn;
        const fullOut = codeOut.indexOf('+') < 8 ? olcInstance.recoverNearest(codeOut, refLat, refLng) : codeOut;
        const decIn = olcInstance.decode(fullIn);
        const decOut = olcInstance.decode(fullOut);

        const R = 6371000;
        const dLat = (decOut.latitudeCenter - decIn.latitudeCenter) * Math.PI / 180;
        const dLon = (decOut.longitudeCenter - decIn.longitudeCenter) * Math.PI / 180;
        const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(decIn.latitudeCenter * Math.PI / 180) * Math.cos(decOut.latitudeCenter * Math.PI / 180) *
            Math.sin(dLon / 2) ** 2;
        return {
            distance: R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))),
            isApprox
        };
    } catch {
        return null;
    }
};

const getSeverityBadgeStyle = (severity) => {
    if (severity === 'critical') return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    if (severity === 'warning') return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
};

const getSeverityBorderStyle = (severity) => {
    if (severity === 'critical') return 'border-l-4 border-l-rose-600 dark:border-l-rose-500';
    if (severity === 'warning') return 'border-l-4 border-l-amber-500 dark:border-l-amber-400';
    return 'border-l-4 border-l-emerald-500 dark:border-l-emerald-400';
};

// ─── Collapsible Flag Panel Component ─────────────────────────────────────────
const FlagPanel = ({
    id,
    title,
    subtitle,
    severity = 'warning',
    rows = [],
    columns = [],
    exportName,
    defaultExpanded = false,
    searchQuery = '',
    onNavigateToSchool,
    emptyMessage = 'No flagged records in active filter scope.'
}) => {
    const [expanded, setExpanded] = useState(defaultExpanded);
    const [showLimit, setShowLimit] = useState(50);

    const filteredRows = useMemo(() => {
        if (!searchQuery.trim()) return rows;
        const q = searchQuery.trim().toLowerCase();
        return rows.filter(r =>
            Object.values(r).some(v => v !== null && v !== undefined && String(v).toLowerCase().includes(q))
        );
    }, [rows, searchQuery]);

    const visibleRows = useMemo(() => filteredRows.slice(0, showLimit), [filteredRows, showLimit]);
    const severityIcon = severity === 'critical' ? '🔴' : severity === 'warning' ? '🟡' : '🟢';

    return (
        <div
            id={id}
            className={`bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden transition-all ${getSeverityBorderStyle(severity)}`}
        >
            <div
                onClick={() => setExpanded(prev => !prev)}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/40 select-none"
            >
                <div className="flex items-center gap-3 min-w-0">
                    <span className="text-base shrink-0">{severityIcon}</span>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">{title}</h3>
                            <span className={`text-[11px] font-black px-2 py-0.5 rounded-full border ${getSeverityBadgeStyle(severity)}`}>
                                {filteredRows.length} {filteredRows.length === 1 ? 'Item' : 'Items'}
                            </span>
                        </div>
                        {subtitle && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">{subtitle}</p>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0" onClick={e => e.stopPropagation()}>
                    {filteredRows.length > 0 && (
                        <button
                            onClick={() => {
                                const exportRows = filteredRows.map((r, i) => {
                                    const obj = { 'Sl No': i + 1 };
                                    columns.forEach(c => { obj[c.label] = r[c.key] ?? '-'; });
                                    return obj;
                                });
                                exportToExcel(exportRows, exportName || 'Critical_Flag_Export');
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-sm transition flex items-center gap-1"
                        >
                            ⬇ Export Excel
                        </button>
                    )}
                    <button
                        onClick={() => setExpanded(prev => !prev)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                    >
                        {expanded ? 'Hide ▲' : 'Show ▼'}
                    </button>
                </div>
            </div>

            {expanded && (
                <div className="border-t border-slate-100 dark:border-slate-800">
                    {filteredRows.length === 0 ? (
                        <div className="py-6 px-4 text-center text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/10">
                            ✓ {emptyMessage}
                        </div>
                    ) : (
                        <>
                            <div className="overflow-x-auto max-h-[420px]">
                                <table className="w-full text-left border-collapse text-xs">
                                    <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-[10px] uppercase tracking-wider font-extrabold text-slate-600 dark:text-slate-300">
                                        <tr>
                                            <th className="py-2.5 px-3 w-12 text-center">#</th>
                                            {columns.map(col => (
                                                <th key={col.key} className={`py-2.5 px-3 whitespace-nowrap ${col.align === 'center' ? 'text-center' : col.align === 'right' ? 'text-right' : 'text-left'}`}>
                                                    {col.label}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                                        {visibleRows.map((row, idx) => (
                                            <tr
                                                key={idx}
                                                onClick={() => row._udise && onNavigateToSchool && onNavigateToSchool(row._udise)}
                                                className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition ${row._udise && onNavigateToSchool ? 'cursor-pointer' : ''}`}
                                                title={row._udise ? 'Click to open School Profile' : undefined}
                                            >
                                                <td className="py-2 px-3 text-center font-bold text-slate-400">{idx + 1}</td>
                                                {columns.map(col => (
                                                    <td
                                                        key={col.key}
                                                        className={`py-2 px-3 ${col.align === 'center' ? 'text-center' : col.align === 'right' ? 'text-right' : 'text-left'} ${col.bold ? 'font-bold text-slate-800 dark:text-slate-100' : 'text-slate-700 dark:text-slate-300'}`}
                                                    >
                                                        {col.render ? col.render(row[col.key], row) : (row[col.key] ?? '-')}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            {filteredRows.length > showLimit && (
                                <div className="p-2.5 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-100 dark:border-slate-800 flex justify-center gap-3">
                                    <button
                                        onClick={() => setShowLimit(s => s + 100)}
                                        className="px-3 py-1 rounded-lg bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 transition"
                                    >
                                        Load 100 More ({filteredRows.length - showLimit} remaining)
                                    </button>
                                    <button
                                        onClick={() => setShowLimit(filteredRows.length)}
                                        className="px-3 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-300 transition"
                                    >
                                        Show All ({filteredRows.length})
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    );
};

// ─── Main Critical Flags & Monitoring Dashboard Component ─────────────────────
export default function CriticalFlagsDashboard({
    schools = [],
    visits = [],
    jhpmsLab = [],
    edustat = [],
    edustatMaster = [],
    edustatApp = [],
    manpower = [],
    visit360 = [],
    startDate,
    endDate,
    selZones = [],
    selProjects = [],
    selDistricts = [],
    selBlocks = [],
    selCCs = [],
    selSchools = [],
    workingDays = 0,
    ccNameMapping = {},
    onNavigateToSchool,
    onDrillDown,
    onRegisterExport
}) {
    const [searchQuery, setSearchQuery] = useState('');
    const [severityFilter, setSeverityFilter] = useState('all'); // all | critical | warning | positive
    const [shortRangeAutoScale, setShortRangeAutoScale] = useState(true);
    const [expandedCC, setExpandedCC] = useState(null);
    const [ccSortBy, setCcSortBy] = useState('flags'); // flags | score | coverage | rank

    const resolveCC = useCallback((name) => {
        const raw = String(name || '').trim();
        if (!raw) return 'Unassigned';
        return ccNameMapping[raw] || raw;
    }, [ccNameMapping]);

    // ─── STEP 1: Filter Scope & Date Bounds (Mirrors App.jsx Filter Pipeline) ─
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
        if (selSchools?.length) {
            fSchools = fSchools.filter(s => selSchools.includes(s.school_name || s.school));
        }

        const allowedUdises = new Set();
        const schoolByUdise = {};
        const allowedCCSet = new Set();
        fSchools.forEach(s => {
            const u = cleanUdise(s.udise_code || s.udise);
            if (u) {
                allowedUdises.add(u);
                schoolByUdise[u] = s;
            }
            if (s.visitor_name) allowedCCSet.add(resolveCC(s.visitor_name));
        });
        if (selCCs?.length) selCCs.forEach(c => allowedCCSet.add(resolveCC(c)));

        const fullSchoolByUdise = {};
        const fullCCSchools = {};
        (schools || []).forEach(s => {
            const u = cleanUdise(s.udise_code || s.udise);
            if (u) fullSchoolByUdise[u] = s;
            const cc = resolveCC(s.visitor_name);
            if (!fullCCSchools[cc]) fullCCSchools[cc] = new Set();
            if (u) fullCCSchools[cc].add(u);
        });

        const startD = parseDateRobust(startDate);
        const endD = parseDateRobust(endDate);
        const rangeDays = startD && endD ? Math.max(1, Math.round((endD - startD) / 86400000) + 1) : 30;
        const months = getMonthsInRange(startD || new Date(), endD || new Date());
        const validWdays = Number(workingDays) >= 1 ? Number(workingDays) : rangeDays;
        const baselineDate = endD || new Date();

        let prevStartStr = null;
        let prevEndStr = null;
        if (startD && endD) {
            const prevEndD = new Date(startD.getTime() - 86400000);
            const prevStartD = new Date(prevEndD.getTime() - (rangeDays - 1) * 86400000);
            prevStartStr = toYYYYMMDD(prevStartD);
            prevEndStr = toYYYYMMDD(prevEndD);
        }

        const scaleRatio = (shortRangeAutoScale && validWdays < 15) ? Math.max(0.2, validWdays / 20) : 1;

        return {
            fSchools,
            allowedUdises,
            schoolByUdise,
            fullSchoolByUdise,
            fullCCSchools,
            allowedCCSet,
            months,
            rangeDays,
            validWdays,
            baselineDate,
            prevStartStr,
            prevEndStr,
            scaleRatio
        };
    }, [schools, selZones, selProjects, selDistricts, selBlocks, selCCs, selSchools, startDate, endDate, workingDays, ccNameMapping, resolveCC, shortRangeAutoScale]);

    // ─── STEP 2: Single-Pass Pre-Indexing (O(N) once per filter commit) ──────
    const indexed = useMemo(() => {
        const { allowedUdises, schoolByUdise, prevStartStr, prevEndStr, baselineDate } = scope;

        // 2a. Visits indexing (active period, prev period, all-time last visit, compliance, repeat)
        const activeVisitsByUdise = {};
        const activeIctDatesByUdise = {};
        const prevIctDatesByUdise = {};
        const allTimeLastVisitByUdise = {};
        const complianceMap = {};
        const portalKeysSet = new Set();
        const activeVisitsList = [];
        const duplicateSameDayMap = {};

        (visits || []).forEach(v => {
            const u = cleanUdise(v.udise_code || v.udise);
            if (!u) return;
            const dateStr = toYYYYMMDD(v.visit_date);
            if (!dateStr) return;

            const type = String(v.visit_type || '').toLowerCase();
            const isIct = type.includes('ict');
            const isSmart = type.includes('smart');
            const cc = resolveCC(v.visitor_name || v.cc_name || v.def_name || schoolByUdise[u]?.visitor_name);

            if (allowedUdises.has(u)) {
                if (!allTimeLastVisitByUdise[u] || dateStr > allTimeLastVisitByUdise[u]) {
                    allTimeLastVisitByUdise[u] = dateStr;
                }
            }

            if (prevStartStr && prevEndStr && dateStr >= prevStartStr && dateStr <= prevEndStr && allowedUdises.has(u) && isIct) {
                if (!prevIctDatesByUdise[u]) prevIctDatesByUdise[u] = new Set();
                prevIctDatesByUdise[u].add(dateStr);
            }

            if (startDate && endDate && (dateStr < startDate || dateStr > endDate)) return;

            const belongsToScope = allowedUdises.has(u) || (selCCs?.length ? scope.allowedCCSet.has(cc) : false);
            if (belongsToScope) {
                activeVisitsList.push({ ...v, _udise: u, _dateStr: dateStr, _cc: cc, _isIct: isIct, _isSmart: isSmart });
            }

            if (!allowedUdises.has(u)) return;

            if (!activeVisitsByUdise[u]) activeVisitsByUdise[u] = [];
            activeVisitsByUdise[u].push({ ...v, _dateStr: dateStr, _cc: cc });

            if (isIct) {
                if (!activeIctDatesByUdise[u]) activeIctDatesByUdise[u] = new Set();
                activeIctDatesByUdise[u].add(dateStr);
            }

            const compKey = `${u}_${dateStr}`;
            if (!complianceMap[compKey]) {
                complianceMap[compKey] = {
                    udise: u,
                    date: dateStr,
                    school_name: v.school_name || schoolByUdise[u]?.school_name || 'Unknown',
                    district: v.district || schoolByUdise[u]?.district || '-',
                    cc,
                    hasSmart: false,
                    hasICT: false
                };
            }
            if (isSmart) complianceMap[compKey].hasSmart = true;
            if (isIct) complianceMap[compKey].hasICT = true;

            portalKeysSet.add(`${cc}__${dateStr}__${u}`);

            const dupKey = `${cc}__${dateStr}__${u}`;
            if (!duplicateSameDayMap[dupKey]) {
                duplicateSameDayMap[dupKey] = { cc, date: dateStr, udise: u, rows: [], ictCount: 0, smartCount: 0 };
            }
            duplicateSameDayMap[dupKey].rows.push(v);
            if (isIct) duplicateSameDayMap[dupKey].ictCount++;
            if (isSmart) duplicateSameDayMap[dupKey].smartCount++;
        });

        // 2b. JHPMS Lab indexing (current + previous period)
        const jhpmsByUdise = {};
        const prevJhpmsByUdise = {};
        (jhpmsLab || []).forEach(j => {
            const u = cleanUdise(j.udise || j.udise_code || getValCI(j, 'udise'));
            if (!u || !allowedUdises.has(u)) return;
            const dateStr = toYYYYMMDD(j.date || getValCI(j, 'date'));
            const labType = String(j.labType || j.lab_type || getValCI(j, 'lab') || '').toUpperCase();
            const subject = String(j.subject || getValCI(j, 'sub') || '').toUpperCase();
            const isMis = subject.split(/[^A-Z0-9]+/).includes('MIS');
            const isIct = !isMis && labType.includes('ICT') && subject.includes('COMPUTER');
            const isSmart = !isMis && labType.includes('SMART');

            if (prevStartStr && prevEndStr && dateStr && dateStr >= prevStartStr && dateStr <= prevEndStr) {
                if (!prevJhpmsByUdise[u]) prevJhpmsByUdise[u] = { total: 0, ict: 0, smart: 0, mis: 0 };
                if (isMis) prevJhpmsByUdise[u].mis++;
                else if (isIct) { prevJhpmsByUdise[u].ict++; prevJhpmsByUdise[u].total++; }
                else if (isSmart) { prevJhpmsByUdise[u].smart++; prevJhpmsByUdise[u].total++; }
            }

            if (startDate && endDate && dateStr && (dateStr < startDate || dateStr > endDate)) return;
            if (!jhpmsByUdise[u]) jhpmsByUdise[u] = { total: 0, ict: 0, smart: 0, mis: 0, dates: new Set() };
            if (dateStr) jhpmsByUdise[u].dates.add(dateStr);
            if (isMis) jhpmsByUdise[u].mis++;
            else if (isIct) { jhpmsByUdise[u].ict++; jhpmsByUdise[u].total++; }
            else if (isSmart) { jhpmsByUdise[u].smart++; jhpmsByUdise[u].total++; }
        });

        // 2c. EduStat & Device Master indexing (current + prev + serials + latest date)
        const edustatByUdise = {};
        const prevEdustatByUdise = {};
        const serialCurrHours = {};
        const serialPrevHours = {};
        const edustatLastDateByUdise = {};

        (edustat || []).forEach(e => {
            const u = cleanUdise(e.udise || e.udise_code || getValCI(e, 'udise'));
            if (!u || !allowedUdises.has(u)) return;
            const dateStr = toYYYYMMDD(e.date || getValCI(e, 'date'));
            const serial = String(e.serial || '').trim();
            const hours = Number(e.hours) || 0;

            if (dateStr && (!edustatLastDateByUdise[u] || dateStr > edustatLastDateByUdise[u])) {
                edustatLastDateByUdise[u] = dateStr;
            }

            if (prevStartStr && prevEndStr && dateStr && dateStr >= prevStartStr && dateStr <= prevEndStr) {
                prevEdustatByUdise[u] = (prevEdustatByUdise[u] || 0) + hours;
                if (serial) serialPrevHours[serial] = (serialPrevHours[serial] || 0) + hours;
            }

            if (startDate && endDate && dateStr && (dateStr < startDate || dateStr > endDate)) return;
            edustatByUdise[u] = (edustatByUdise[u] || 0) + hours;
            if (serial) serialCurrHours[serial] = (serialCurrHours[serial] || 0) + hours;
        });

        const masterByUdise = {};
        (edustatMaster || []).forEach(m => {
            const u = cleanUdise(m.udise || m.udise_code);
            if (!u || !allowedUdises.has(u)) return;
            if (!masterByUdise[u]) masterByUdise[u] = [];
            masterByUdise[u].push(m);
        });

        // 2d. EduStat App indexing
        const appStatsByUdise = {};
        (edustatApp || []).forEach(r => {
            const u = cleanUdise(r.udise || r.udise_code);
            if (!u || !allowedUdises.has(u)) return;
            const dateStr = toYYYYMMDD(r.date);
            if (startDate && endDate && dateStr && (dateStr < startDate || dateStr > endDate)) return;
            const h = parseFloat(r.hours) || 0;
            if (h <= 0) return;

            if (!appStatsByUdise[u]) {
                appStatsByUdise[u] = { uptime: 0, activeApp: 0, edu: 0, nonEdu: 0, jguruji: 0 };
            }
            const proc = String(r.processName || '').trim();
            const pLow = proc.toLowerCase();
            if (pLow === 'uptime') {
                appStatsByUdise[u].uptime += h;
            } else {
                appStatsByUdise[u].activeApp += h;
                if (pLow === 'jguruji') appStatsByUdise[u].jguruji += h;
                const cat = classifyApp(proc);
                if (cat === 'educational') appStatsByUdise[u].edu += h;
                else if (cat === 'nonEducational') appStatsByUdise[u].nonEdu += h;
            }
        });

        // 2e. Manpower canonical lookup per UDISE (prefer Active record if present)
        const manpowerByUdise = {};
        (manpower || []).forEach(m => {
            const u = cleanUdise(m.udise || m.udise_code || getValCI(m, 'udise'));
            if (!u || !allowedUdises.has(u)) return;
            const norm = normalizeManpower(m.status || m.working_status || getValCI(m, 'status'));
            const instName = String(m.instructorName || m.instructor_name || m.instructor || getValCI(m, 'instructor') || '').trim();
            const statusDate = toYYYYMMDD(m.statusDate || m.joiningDate || getValCI(m, 'date'));
            const rawStatus = String(m.status || m.working_status || (norm === 'Active' ? 'WORKING' : 'VACANT')).trim();
            const entry = { norm, instName, statusDate, rawStatus, raw: m };
            if (!manpowerByUdise[u] || norm === 'Active') {
                manpowerByUdise[u] = entry;
            }
        });

        // 2f. Visit 360 indexing & fallback PlusCode map
        const udiseToPlusCodeMap = {};
        const v360DatesWithData = new Set();
        const v360SchoolRows = [];
        const v360DayRows = [];
        const v360SchoolKeys = new Set();

        (visit360 || []).forEach(row => {
            const u = cleanUdise(row.udise_code);
            if (u && !udiseToPlusCodeMap[u]) {
                const mIn = row.in_address ? String(row.in_address).match(OLC_REGEX) : null;
                const mOut = row.out_address ? String(row.out_address).match(OLC_REGEX) : null;
                if (mIn) udiseToPlusCodeMap[u] = mIn[1];
                else if (mOut) udiseToPlusCodeMap[u] = mOut[1];
            }

            const dateStr = toYYYYMMDD(row.visit_date);
            if (!dateStr) return;
            if (startDate && endDate && (dateStr < startDate || dateStr > endDate)) return;

            v360DatesWithData.add(dateStr);
            const cc = resolveCC(row.staff_name);
            const vType = String(row.visit_type || '').toLowerCase();
            const isSchoolVisit = vType.includes('school');
            const isDayShift = vType.includes('day');

            if (isSchoolVisit) {
                const inScope = (u && allowedUdises.has(u)) || scope.allowedCCSet.has(cc);
                if (inScope) {
                    v360SchoolRows.push({ ...row, _udise: u, _dateStr: dateStr, _cc: cc });
                    if (u) v360SchoolKeys.add(`${cc}__${dateStr}__${u}`);
                }
            } else if (isDayShift) {
                if (scope.allowedCCSet.has(cc)) {
                    v360DayRows.push({ ...row, _dateStr: dateStr, _cc: cc });
                }
            }
        });

        // Compute normalized school-level composite scores (for Panel 11, 12, 18)
        const maxJhpms = Math.max(1, ...Object.values(jhpmsByUdise).map(x => x.total));
        const maxEdu = Math.max(1, ...Object.values(edustatByUdise));
        const maxPrevJhpms = Math.max(1, ...Object.values(prevJhpmsByUdise).map(x => x.total));
        const maxPrevEdu = Math.max(1, ...Object.values(prevEdustatByUdise));

        const enrichedSchools = scope.fSchools.map(s => {
            const u = cleanUdise(s.udise_code || s.udise);
            const cc = resolveCC(s.visitor_name);
            const uniqueVisits = activeIctDatesByUdise[u]?.size || 0;
            const prevUniqueVisits = prevIctDatesByUdise[u]?.size || 0;
            const targetVisits = (s.monthly_target || 1) * scope.months;
            const lastVisit = allTimeLastVisitByUdise[u] || null;
            const lastVisitObj = lastVisit ? parseDateRobust(lastVisit) : null;
            const daysSinceVisit = lastVisitObj ? Math.max(0, Math.floor((baselineDate - lastVisitObj) / 86400000)) : 999;

            const jInfo = jhpmsByUdise[u] || { total: 0, ict: 0, smart: 0, mis: 0 };
            const prevJInfo = prevJhpmsByUdise[u] || { total: 0, ict: 0, smart: 0, mis: 0 };
            const eduHours = edustatByUdise[u] || 0;
            const prevEduHours = prevEdustatByUdise[u] || 0;
            const mp = manpowerByUdise[u] || { norm: 'Vacant', instName: '—', statusDate: null, rawStatus: 'VACANT' };

            const devList = masterByUdise[u] || [];
            const installedDevs = devList.filter(d => String(d.installed || '').toUpperCase() === 'YES');
            const notInstalledDevs = devList.filter(d => String(d.installed || '').toUpperCase() === 'NO');
            const syncedDevs = installedDevs.filter(d => (serialCurrHours[String(d.serial || '').trim()] || 0) > 0);

            const jhpmsScore = Math.min(100, (jInfo.total / maxJhpms) * 100);
            const eduScore = Math.min(100, (eduHours / maxEdu) * 100);
            const visitScore = targetVisits > 0 ? Math.min(100, (uniqueVisits / targetVisits) * 100) : 0;
            const mpScore = mp.norm === 'Active' ? 100 : mp.norm === 'Pending' ? 40 : 0;
            const compositeScore = (jhpmsScore * 0.30) + (eduScore * 0.25) + (visitScore * 0.25) + (mpScore * 0.20);

            const prevComposite =
                (Math.min(100, (prevJInfo.total / maxPrevJhpms) * 100) * 0.30) +
                (Math.min(100, (prevEduHours / maxPrevEdu) * 100) * 0.25) +
                ((targetVisits > 0 ? Math.min(100, (prevUniqueVisits / targetVisits) * 100) : 0) * 0.25) +
                (mpScore * 0.20);

            let rootCause = 'Normal';
            let recommendation = 'Continue routine monitoring';
            if (jInfo.total === 0 && eduHours === 0 && uniqueVisits === 0) {
                rootCause = 'Zero Activity / Onboarding Gap';
                recommendation = 'Verify lab activation, staff joining & schedule first visit';
            } else if (mp.norm === 'Vacant' && jInfo.total === 0 && eduHours === 0) {
                rootCause = 'Manpower Vacant';
                recommendation = 'Deploy ICT Instructor immediately';
            } else if (jInfo.total > 0 && eduHours === 0 && installedDevs.length > 0) {
                rootCause = 'Power / Device Sync Failure';
                recommendation = 'Inspect EduStat hardware, internet & power backup';
            } else if (installedDevs.length > 0 && syncedDevs.length === 0) {
                rootCause = 'Devices Not Syncing';
                recommendation = 'Re-connect EduStat PCs & verify client service';
            } else if (uniqueVisits >= 2 && compositeScore < 30) {
                rootCause = 'Visitor Ineffectiveness';
                recommendation = 'Audit CC visit quality & enforce post-visit action plan';
            } else if (uniqueVisits === 0) {
                rootCause = 'Not Visited';
                recommendation = 'Assign CC visit on priority';
            }

            return {
                ...s,
                _udise: u,
                _cc: cc,
                uniqueVisits,
                prevUniqueVisits,
                targetVisits,
                visitStatus: calculateStatus(uniqueVisits, targetVisits),
                engagement: calculateEngagement(uniqueVisits, targetVisits, daysSinceVisit),
                lastVisit,
                daysSinceVisit,
                jhpmsClasses: jInfo.total,
                ictClasses: jInfo.ict,
                smartClasses: jInfo.smart,
                misClasses: jInfo.mis,
                prevJhpmsClasses: prevJInfo.total,
                eduHours,
                prevEduHours,
                mp,
                devTotal: devList.length,
                devInstalled: installedDevs.length,
                devNotInstalled: notInstalledDevs.length,
                devSynced: syncedDevs.length,
                notInstalledDevs,
                lastSyncDate: edustatLastDateByUdise[u] || null,
                compositeScore: Math.round(compositeScore),
                prevComposite: Math.round(prevComposite),
                rootCause,
                recommendation
            };
        });

        return {
            enrichedSchools,
            activeVisitsByUdise,
            activeVisitsList,
            complianceMap,
            portalKeysSet,
            duplicateSameDayMap,
            masterByUdise,
            serialCurrHours,
            serialPrevHours,
            appStatsByUdise,
            udiseToPlusCodeMap,
            v360DatesWithData,
            v360SchoolRows,
            v360DayRows,
            v360SchoolKeys
        };
    }, [scope, visits, jhpmsLab, edustat, edustatMaster, edustatApp, manpower, visit360, startDate, endDate, selCCs, resolveCC]);

    // ─── STEP 3: Compute All 19 Flag Panels ───────────────────────────────────
    const flags = useMemo(() => {
        const {
            enrichedSchools,
            activeVisitsList,
            complianceMap,
            portalKeysSet,
            duplicateSameDayMap,
            masterByUdise,
            serialCurrHours,
            serialPrevHours,
            appStatsByUdise,
            udiseToPlusCodeMap,
            v360DatesWithData,
            v360SchoolRows,
            v360DayRows,
            v360SchoolKeys
        } = indexed;
        const { baselineDate, validWdays, scaleRatio, schoolByUdise, fullSchoolByUdise, fullCCSchools } = scope;

        // 1. Panel 1: Zero Visits
        const zeroVisits = enrichedSchools
            .filter(s => s.uniqueVisits === 0)
            .map(s => ({
                _udise: s._udise,
                udise: s._udise,
                schoolName: s.school_name,
                district: s.district,
                block: s.block,
                project: s.project_name,
                cc: s._cc,
                target: s.targetVisits,
                lastVisit: s.lastVisit ? formatDate(s.lastVisit) : 'Never',
                daysSince: s.daysSinceVisit === 999 ? 'Never' : `${s.daysSinceVisit}d`,
                instructorStatus: s.mp.rawStatus
            }))
            .sort((a, b) => (b.daysSince === 'Never' ? 9999 : parseInt(b.daysSince, 10)) - (a.daysSince === 'Never' ? 9999 : parseInt(a.daysSince, 10)));

        // 2. Panel 2: Low Visit (< 50% Target, > 0)
        const lowVisits = enrichedSchools
            .filter(s => s.uniqueVisits > 0 && s.visitStatus.val === 1)
            .map(s => ({
                _udise: s._udise,
                udise: s._udise,
                schoolName: s.school_name,
                district: s.district,
                block: s.block,
                cc: s._cc,
                target: s.targetVisits,
                achieved: s.uniqueVisits,
                gap: Math.max(0, s.targetVisits - s.uniqueVisits),
                pct: `${Math.round((s.uniqueVisits / Math.max(1, s.targetVisits)) * 100)}%`,
                lastVisit: s.lastVisit ? formatDate(s.lastVisit) : '-'
            }))
            .sort((a, b) => b.gap - a.gap);

        // 3. Panel 3: Prolonged Vacancy (> 30 Days or 0 Classes)
        const vacantProlonged = enrichedSchools
            .filter(s => {
                if (s.mp.norm !== 'Vacant') return false;
                if (s.mp.statusDate) {
                    const sd = parseDateRobust(s.mp.statusDate);
                    if (sd) return ((baselineDate - sd) / 86400000) > 30;
                }
                return s.jhpmsClasses === 0;
            })
            .map(s => {
                const sd = s.mp.statusDate ? parseDateRobust(s.mp.statusDate) : null;
                const vacDays = sd ? Math.max(0, Math.floor((baselineDate - sd) / 86400000)) : null;
                return {
                    _udise: s._udise,
                    udise: s._udise,
                    schoolName: s.school_name,
                    district: s.district,
                    block: s.block,
                    cc: s._cc,
                    lastInstructor: s.mp.instName || '—',
                    status: s.mp.rawStatus,
                    vacantDays: vacDays !== null ? `${vacDays}d` : '30+ / 0 Cls',
                    jhpms: s.jhpmsClasses,
                    eduHours: Number(s.eduHours.toFixed(1))
                };
            });

        // 4. Panel 4: Locked Lab Hardware (Active Instructor, 0 EduStat Hours)
        const lockedLabs = enrichedSchools
            .filter(s => s.mp.norm === 'Active' && s.eduHours === 0)
            .map(s => ({
                _udise: s._udise,
                udise: s._udise,
                schoolName: s.school_name,
                district: s.district,
                block: s.block,
                cc: s._cc,
                instructor: s.mp.instName,
                devicesInstalled: s.devInstalled,
                eduHours: 0,
                jhpms: s.jhpmsClasses,
                lastVisit: s.lastVisit ? formatDate(s.lastVisit) : 'Never'
            }))
            .sort((a, b) => b.devicesInstalled - a.devicesInstalled);

        // 5. Panel 5: EduStat Not Installed + Device Sync Slumps
        const notInstalledAndSlumps = [];
        enrichedSchools.forEach(s => {
            s.notInstalledDevs.forEach(d => {
                notInstalledAndSlumps.push({
                    _udise: s._udise,
                    udise: s._udise,
                    schoolName: s.school_name,
                    district: s.district,
                    cc: s._cc,
                    serial: d.serial || 'N/A',
                    device: d.device || 'EduStat Device',
                    issueType: 'NOT INSTALLED',
                    prevHours: 0,
                    currHours: 0
                });
            });
            const installedList = (masterByUdise[s._udise] || []).filter(d => String(d.installed || '').toUpperCase() === 'YES');
            installedList.forEach(d => {
                const ser = String(d.serial || '').trim();
                const prevH = serialPrevHours[ser] || 0;
                const currH = serialCurrHours[ser] || 0;
                if (prevH > 0 && currH === 0) {
                    notInstalledAndSlumps.push({
                        _udise: s._udise,
                        udise: s._udise,
                        schoolName: s.school_name,
                        district: s.district,
                        cc: s._cc,
                        serial: ser || 'N/A',
                        device: d.device || 'EduStat Device',
                        issueType: 'SYNC SLUMP (OFFLINE)',
                        prevHours: Number(prevH.toFixed(1)),
                        currHours: 0
                    });
                }
            });
        });

        // 6. Panel 6: Tech-Sync Discrepancy (Scaled gracefully for short date ranges)
        const minHoursThresh = Math.round(15 * scaleRatio);
        const minClsThresh = Math.round(15 * scaleRatio);
        const techSync = enrichedSchools
            .filter(s => s.mp.norm === 'Active' && ((s.eduHours > minHoursThresh && s.jhpmsClasses === 0) || (s.jhpmsClasses > minClsThresh && s.eduHours === 0)))
            .map(s => ({
                _udise: s._udise,
                udise: s._udise,
                schoolName: s.school_name,
                district: s.district,
                cc: s._cc,
                instructor: s.mp.instName,
                eduHours: Number(s.eduHours.toFixed(1)),
                ictClasses: s.ictClasses,
                smartClasses: s.smartClasses,
                totalJhpms: s.jhpmsClasses,
                discrepancy: s.eduHours > 0 ? 'Device Running, 0 Class Logs' : 'Classes Logged, 0 Device Hrs'
            }))
            .sort((a, b) => Math.abs(b.eduHours - b.totalJhpms) - Math.abs(a.eduHours - a.totalJhpms));

        // 7. Panel 7: Vacancy Leakage (Active Instructor, 0 JHPMS, No Visit 15+ Days)
        const vacancyLeakage = enrichedSchools
            .filter(s => s.mp.norm === 'Active' && s.jhpmsClasses === 0 && s.daysSinceVisit >= 15)
            .map(s => ({
                _udise: s._udise,
                udise: s._udise,
                schoolName: s.school_name,
                district: s.district,
                cc: s._cc,
                instructor: s.mp.instName,
                daysNoVisit: s.daysSinceVisit === 999 ? 'Never Visited' : `${s.daysSinceVisit}d`,
                jhpms: 0,
                eduHours: Number(s.eduHours.toFixed(1)),
                status: s.mp.rawStatus
            }))
            .sort((a, b) => (b.daysNoVisit === 'Never Visited' ? 9999 : parseInt(b.daysNoVisit, 10)) - (a.daysNoVisit === 'Never Visited' ? 9999 : parseInt(a.daysNoVisit, 10)));

        // 8. Panel 8: Compliance Gaps (Missing Smart or ICT on visit day)
        const complianceGaps = Object.values(complianceMap)
            .filter(item => !(item.hasSmart && item.hasICT))
            .map(item => ({
                _udise: item.udise,
                date: formatDate(item.date),
                udise: item.udise,
                schoolName: item.school_name,
                district: item.district,
                cc: item.cc,
                recorded: item.hasSmart ? 'Smart Only' : item.hasICT ? 'ICT Only' : 'Other / None',
                gapType: item.hasSmart ? 'Missed ICT Lab' : item.hasICT ? 'Missed Smart Class' : 'Missed Both Facilities',
                _rawDate: item.date
            }))
            .sort((a, b) => b._rawDate.localeCompare(a._rawDate));

        // 10. Panel 10: Low EduStat App Usage
        const minEduAppThresh = 1.0 * scaleRatio;
        const lowAppUsage = [];
        Object.entries(appStatsByUdise).forEach(([u, st]) => {
            const sch = schoolByUdise[u];
            if (!sch) return;
            const totalMeasured = st.edu + st.nonEdu;
            const nonEduPct = totalMeasured > 0 ? (st.nonEdu / totalMeasured) * 100 : 0;
            const eduPct = totalMeasured > 0 ? (st.edu / totalMeasured) * 100 : 0;
            if ((st.uptime > 2 && st.edu < minEduAppThresh) || (nonEduPct > 50 && st.nonEdu > 1)) {
                lowAppUsage.push({
                    _udise: u,
                    udise: u,
                    schoolName: sch.school_name || u,
                    district: sch.district || '-',
                    cc: resolveCC(sch.visitor_name),
                    uptimeHours: Number(st.uptime.toFixed(1)),
                    eduHours: Number(st.edu.toFixed(1)),
                    nonEduHours: Number(st.nonEdu.toFixed(1)),
                    jgurujiHours: Number(st.jguruji.toFixed(1)),
                    eduShare: `${Math.round(eduPct)}%`,
                    reason: nonEduPct > 50 ? `High Non-Edu (${Math.round(nonEduPct)}%)` : 'Near-Zero Edu App Usage'
                });
            }
        });
        lowAppUsage.sort((a, b) => b.nonEduHours - a.nonEduHours);

        // 11. Panel 11: Schools Needing Urgent Help (Composite Score < 30%)
        const urgentSchools = enrichedSchools
            .filter(s => s.compositeScore < 30)
            .map(s => ({
                _udise: s._udise,
                udise: s._udise,
                schoolName: s.school_name,
                district: s.district,
                block: s.block,
                cc: s._cc,
                score: `${s.compositeScore}%`,
                _scoreNum: s.compositeScore,
                bottleneck: s.rootCause,
                recommendation: s.recommendation,
                lastVisit: s.lastVisit ? formatDate(s.lastVisit) : 'Never'
            }))
            .sort((a, b) => a._scoreNum - b._scoreNum);

        // 12. Panel 12: Self-Sustaining Model Schools
        const starClsThresh = Math.round(30 * scaleRatio);
        const starEduThresh = Math.round(20 * scaleRatio);
        const selfSustaining = enrichedSchools
            .filter(s => (s.uniqueVisits === 0 || s.daysSinceVisit >= 60) && s.jhpmsClasses > starClsThresh && s.eduHours > starEduThresh)
            .map(s => ({
                _udise: s._udise,
                udise: s._udise,
                schoolName: s.school_name,
                district: s.district,
                cc: s._cc,
                visits: s.uniqueVisits,
                jhpms: s.jhpmsClasses,
                eduHours: Number(s.eduHours.toFixed(1)),
                lastVisit: s.lastVisit ? formatDate(s.lastVisit) : 'Never'
            }))
            .sort((a, b) => b.jhpms - a.jhpms);

        // 14. Additional #14: Working Instructor But Zero JHPMS Classes
        const workingZeroJhpms = enrichedSchools
            .filter(s => s.mp.norm === 'Active' && s.jhpmsClasses === 0 && validWdays >= 3)
            .map(s => ({
                _udise: s._udise,
                udise: s._udise,
                schoolName: s.school_name,
                district: s.district,
                cc: s._cc,
                instructor: s.mp.instName,
                jhpms: 0,
                eduHours: Number(s.eduHours.toFixed(1)),
                visits: s.uniqueVisits,
                lastVisit: s.lastVisit ? formatDate(s.lastVisit) : 'Never'
            }))
            .sort((a, b) => b.eduHours - a.eduHours);

        // 15. Additional #15: Device Usage in Vacant Schools (> 30 hrs scaled)
        const vacUsageThresh = Math.round(30 * scaleRatio);
        const vacantHighUsage = enrichedSchools
            .filter(s => s.mp.norm === 'Vacant' && s.eduHours > vacUsageThresh)
            .map(s => ({
                _udise: s._udise,
                udise: s._udise,
                schoolName: s.school_name,
                district: s.district,
                cc: s._cc,
                lastInstructor: s.mp.instName,
                status: s.mp.rawStatus,
                eduHours: Number(s.eduHours.toFixed(1)),
                jhpms: s.jhpmsClasses
            }))
            .sort((a, b) => b.eduHours - a.eduHours);

        // 16. Additional #16: High Visit But Low Class Output
        const highVisitLowOutput = enrichedSchools
            .filter(s => s.uniqueVisits >= 2 && (s.jhpmsClasses / Math.max(1, validWdays)) < 1.0)
            .map(s => ({
                _udise: s._udise,
                udise: s._udise,
                schoolName: s.school_name,
                district: s.district,
                cc: s._cc,
                visits: s.uniqueVisits,
                jhpms: s.jhpmsClasses,
                clsPerDay: (s.jhpmsClasses / Math.max(1, validWdays)).toFixed(2),
                eduHours: Number(s.eduHours.toFixed(1)),
                instructor: s.mp.instName
            }))
            .sort((a, b) => b.visits - a.visits);

        // 17. Additional #17: District & Block Hotspot Summary
        const districtAgg = {};
        enrichedSchools.forEach(s => {
            const key = `${s.district || 'Unknown'}__${s.block || 'Unknown'}`;
            if (!districtAgg[key]) {
                districtAgg[key] = {
                    district: s.district || 'Unknown',
                    block: s.block || 'Unknown',
                    totalSchools: 0,
                    zeroVisit: 0,
                    vacant: 0,
                    lockedLabs: 0,
                    criticalScore: 0,
                    totalClasses: 0
                };
            }
            const d = districtAgg[key];
            d.totalSchools++;
            if (s.uniqueVisits === 0) d.zeroVisit++;
            if (s.mp.norm === 'Vacant') d.vacant++;
            if (s.mp.norm === 'Active' && s.eduHours === 0) d.lockedLabs++;
            if (s.compositeScore < 30) d.criticalScore++;
            d.totalClasses += s.jhpmsClasses;
        });
        const districtHotspots = Object.values(districtAgg)
            .map(d => {
                const unvisitedPct = Math.round((d.zeroVisit / Math.max(1, d.totalSchools)) * 100);
                return {
                    ...d,
                    unvisitedPct: `${unvisitedPct}%`,
                    _unvisitedPct: unvisitedPct,
                    avgClsPerSchPerDay: (d.totalClasses / Math.max(1, d.totalSchools * validWdays)).toFixed(2)
                };
            })
            .filter(d => d.zeroVisit > 0 || d.criticalScore > 0 || d.vacant > 0)
            .sort((a, b) => (b._unvisitedPct - a._unvisitedPct) || (b.zeroVisit - a.zeroVisit));

        // 18. Additional #18: Period-over-Period Performance Decliners
        const decliners = enrichedSchools
            .filter(s => (s.prevComposite - s.compositeScore) >= 20 || (s.prevJhpmsClasses >= 10 && s.jhpmsClasses <= s.prevJhpmsClasses * 0.5))
            .map(s => ({
                _udise: s._udise,
                udise: s._udise,
                schoolName: s.school_name,
                district: s.district,
                cc: s._cc,
                prevScore: `${s.prevComposite}%`,
                currScore: `${s.compositeScore}%`,
                scoreDrop: `${s.compositeScore - s.prevComposite}%`,
                jhpmsPrevCurr: `${s.prevJhpmsClasses} → ${s.jhpmsClasses}`,
                eduPrevCurr: `${s.prevEduHours.toFixed(1)}h → ${s.eduHours.toFixed(1)}h`,
                _dropNum: s.prevComposite - s.compositeScore
            }))
            .sort((a, b) => b._dropNum - a._dropNum);

        // ─── VISIT 360 AUDIT FLAGS (V360-1..4) ───────────────────────────────
        const v360Flags = [];
        // V360-1: Portal visits missing Visit 360 GPS record (only on dates where 360 exists in upload)
        if (v360DatesWithData.size > 0) {
            const seenPortal = new Set();
            activeVisitsList.forEach(v => {
                if (!v360DatesWithData.has(v._dateStr)) return;
                const key = `${v._cc}__${v._dateStr}__${v._udise}`;
                if (seenPortal.has(key)) return;
                seenPortal.add(key);
                if (!v360SchoolKeys.has(key)) {
                    const sch = fullSchoolByUdise[v._udise];
                    v360Flags.push({
                        _udise: v._udise,
                        date: formatDate(v._dateStr),
                        _rawDate: v._dateStr,
                        cc: v._cc,
                        udise: v._udise,
                        schoolName: sch?.school_name || v.school_name || v._udise,
                        flagType: '🔴 Ghost / GPS Tracking Missing',
                        detail: `Portal Visit (${v.visit_type || 'Visit'}) logged, zero Visit 360 GPS punch`,
                        durationOrDist: v.visit_time || 'No 360 Log',
                        severity: 'critical'
                    });
                }
            });
        }

        // V360-2 & V360-3 & V360-4 (School rows: GPS distance, Quick-Bounce <15m, Missing Out, 360-Only)
        const v360DayShiftMap = {};
        v360DayRows.forEach(d => {
            const k = `${d._cc}__${d._dateStr}`;
            v360DayShiftMap[k] = d;
            if (d.duration > 0 && d.duration < 4.0) {
                v360Flags.push({
                    date: formatDate(d._dateStr),
                    _rawDate: d._dateStr,
                    cc: d._cc,
                    udise: '—',
                    schoolName: 'Field Shift Audit',
                    flagType: '🟡 Short Shift (<4 Hrs)',
                    detail: `Day shift ${d.in_time || '?'} – ${d.out_time || '?'} (${Number(d.duration).toFixed(1)}h)`,
                    durationOrDist: `${Number(d.duration).toFixed(1)} hrs`,
                    severity: 'warning'
                });
            }
        });

        const ccDaySchool360Count = {};
        v360SchoolRows.forEach(row => {
            const sch = fullSchoolByUdise[row._udise];
            const schoolName = sch?.school_name || row.place_name || row._udise || 'Unknown School';
            const kDay = `${row._cc}__${row._dateStr}`;
            ccDaySchool360Count[kDay] = (ccDaySchool360Count[kDay] || 0) + 1;

            // GPS Distance check
            const distObj = calcGpsDistanceMeters(row.in_address, row.out_address, row._udise, udiseToPlusCodeMap, sch);
            if (distObj && distObj.distance > 500) {
                const isOver5Km = distObj.distance >= 5000;
                const distLabel = distObj.distance >= 1000 ? `${(distObj.distance / 1000).toFixed(2)} km` : `${Math.round(distObj.distance)} m`;
                v360Flags.push({
                    _udise: row._udise,
                    date: formatDate(row._dateStr),
                    _rawDate: row._dateStr,
                    cc: row._cc,
                    udise: row._udise || '-',
                    schoolName,
                    flagType: isOver5Km ? '🔴 GPS Distance Anomaly (>5km)' : '🟡 GPS Drift (500m–5km)',
                    detail: `Entry: ${(row.in_address || 'N/A').slice(0, 45)} | Exit: ${(row.out_address || 'N/A').slice(0, 45)}`,
                    durationOrDist: `${distObj.isApprox ? '≈' : ''}${distLabel}`,
                    severity: isOver5Km ? 'critical' : 'warning'
                });
            }

            // Duration check (<15 mins or missing out-punch)
            let durMins = (Number(row.duration) || 0) * 60;
            if (durMins === 0 && row.in_time && row.out_time) {
                const inM = parseTimeToMinutes(row.in_time);
                const outM = parseTimeToMinutes(row.out_time);
                if (inM !== null && outM !== null && outM >= inM) durMins = outM - inM;
            }
            if (row.in_time && !row.out_time) {
                v360Flags.push({
                    _udise: row._udise,
                    date: formatDate(row._dateStr),
                    _rawDate: row._dateStr,
                    cc: row._cc,
                    udise: row._udise || '-',
                    schoolName,
                    flagType: '🟡 Incomplete Punch-Out',
                    detail: `Checked in at ${row.in_time}, Out-Time missing`,
                    durationOrDist: 'No Out-Time',
                    severity: 'warning'
                });
            } else if (durMins > 0 && durMins < 15) {
                v360Flags.push({
                    _udise: row._udise,
                    date: formatDate(row._dateStr),
                    _rawDate: row._dateStr,
                    cc: row._cc,
                    udise: row._udise || '-',
                    schoolName,
                    flagType: '🔴 Touch-and-Go (<15 mins)',
                    detail: `In: ${row.in_time || '-'} / Out: ${row.out_time || '-'}`,
                    durationOrDist: `${Math.round(durMins)} mins`,
                    severity: 'critical'
                });
            }

            // 360-only (Report missing on portal)
            if (row._udise && !portalKeysSet.has(`${row._cc}__${row._dateStr}__${row._udise}`)) {
                v360Flags.push({
                    _udise: row._udise,
                    date: formatDate(row._dateStr),
                    _rawDate: row._dateStr,
                    cc: row._cc,
                    udise: row._udise,
                    schoolName,
                    flagType: '🟡 Portal Report Missing (360 Only)',
                    detail: `GPS visited (${Number(row.duration || 0).toFixed(1)}h), no portal Visit Report filed`,
                    durationOrDist: `${Number(row.duration || 0).toFixed(1)} hrs`,
                    severity: 'warning'
                });
            }
        });

        // Shift log missing when school visits exist in 360
        Object.keys(ccDaySchool360Count).forEach(kDay => {
            if (!v360DayShiftMap[kDay]) {
                const [cc, dateStr] = kDay.split('__');
                v360Flags.push({
                    date: formatDate(dateStr),
                    _rawDate: dateStr,
                    cc,
                    udise: '—',
                    schoolName: `${ccDaySchool360Count[kDay]} school(s) visited`,
                    flagType: '🟡 Shift Day In/Out Missing',
                    detail: 'School visit GPS captured but Day In/Out shift punch missing',
                    durationOrDist: 'No Shift Punch',
                    severity: 'warning'
                });
            }
        });
        v360Flags.sort((a, b) => (b.severity === 'critical' ? 1 : 0) - (a.severity === 'critical' ? 1 : 0) || b._rawDate.localeCompare(a._rawDate));

        // ─── ALL-CC MONITORING MATRIX + REPEATED VISIT 5-TIER ENGINE ────────
        const repeatVisitFlags = [];
        const ccStatsMap = {};

        enrichedSchools.forEach(s => {
            if (!ccStatsMap[s._cc]) {
                ccStatsMap[s._cc] = {
                    cc: s._cc,
                    districts: new Set(),
                    projects: new Set(),
                    schools: [],
                    udiseSet: new Set(),
                    visitedCount: 0,
                    unvisitedSchools: [],
                    totalIctVisits: 0,
                    totalSmartVisits: 0,
                    uniqueAssignedVisits: 0,
                    otherVisits: 0,
                    otherSchoolNames: new Set(),
                    manpowerWorking: 0,
                    manpowerVacant: 0,
                    vacantOver30: 0,
                    jhpmsTotal: 0,
                    jhpmsIct: 0,
                    jhpmsSmart: 0,
                    jhpmsMis: 0,
                    eduHours: 0,
                    cpuInst: 0, cpuUsed: 0, cpuHrs: 0,
                    miniInst: 0, miniUsed: 0, miniHrs: 0,
                    panelInst: 0, panelUsed: 0, panelHrs: 0,
                    pendingInstalls: 0,
                    syncDrops: 0,
                    lastVisitDate: null,
                    v360Mismatches: 0,
                    v360GpsAlerts: 0,
                    v360ShiftDays: 0,
                    v360ShiftHours: 0
                };
            }
            const c = ccStatsMap[s._cc];
            c.schools.push(s);
            c.udiseSet.add(s._udise);
            if (s.district) c.districts.add(s.district);
            if (s.project_name) c.projects.add(s.project_name);

            if (s.uniqueVisits > 0) c.visitedCount++;
            else c.unvisitedSchools.push(s);

            if (s.mp.norm === 'Active') c.manpowerWorking++;
            else {
                c.manpowerVacant++;
                const sd = s.mp.statusDate ? parseDateRobust(s.mp.statusDate) : null;
                if ((sd && ((baselineDate - sd) / 86400000) > 30) || s.jhpmsClasses === 0) c.vacantOver30++;
            }

            c.jhpmsTotal += s.jhpmsClasses;
            c.jhpmsIct += s.ictClasses;
            c.jhpmsSmart += s.smartClasses;
            c.jhpmsMis += s.misClasses;
            c.eduHours += s.eduHours;
            c.pendingInstalls += s.devNotInstalled;

            const devs = masterByUdise[s._udise] || [];
            devs.forEach(d => {
                if (String(d.installed || '').toUpperCase() !== 'YES') return;
                const dtype = String(d.device || '').toUpperCase();
                const ser = String(d.serial || '').trim();
                const hrs = serialCurrHours[ser] || 0;
                const active = hrs > 0;
                if (dtype === 'CPU') { c.cpuInst++; if (active) c.cpuUsed++; c.cpuHrs += hrs; }
                else if (dtype === 'MINI PC' || dtype === 'THIN CLIENT') { c.miniInst++; if (active) c.miniUsed++; c.miniHrs += hrs; }
                else if (dtype === 'INTERACTIVE FLAT PANEL') { c.panelInst++; if (active) c.panelUsed++; c.panelHrs += hrs; }
            });

            if (s.lastSyncDate) {
                const lsd = parseDateRobust(s.lastSyncDate);
                if (lsd && Math.floor((baselineDate - lsd) / 86400000) >= 3) c.syncDrops++;
            } else if (s.devInstalled > 0) {
                c.syncDrops++;
            }

            if (s.lastVisit && (!c.lastVisitDate || s.lastVisit > c.lastVisitDate)) {
                c.lastVisitDate = s.lastVisit;
            }
        });

        // Visit aggregation per CC (Assigned vs Other)
        const ccVisitDatesBySchool = {};
        const seenAssignedVisitKey = new Set();
        const seenOtherVisitKey = new Set();
        activeVisitsList.forEach(v => {
            const c = ccStatsMap[v._cc];
            if (!c) return;
            if (v._isIct) c.totalIctVisits++;
            if (v._isSmart) c.totalSmartVisits++;
            const masterOwnerSet = fullCCSchools[v._cc] || c.udiseSet;
            const visitKey = `${v._cc}__${v._udise}__${v._dateStr}`;

            if (!ccVisitDatesBySchool[v._cc]) ccVisitDatesBySchool[v._cc] = {};
            if (!ccVisitDatesBySchool[v._cc][v._udise]) ccVisitDatesBySchool[v._cc][v._udise] = new Set();
            ccVisitDatesBySchool[v._cc][v._udise].add(v._dateStr);

            if (masterOwnerSet.has(v._udise)) {
                if (!seenAssignedVisitKey.has(visitKey)) {
                    seenAssignedVisitKey.add(visitKey);
                    c.uniqueAssignedVisits++;
                }
            } else {
                if (!seenOtherVisitKey.has(visitKey)) {
                    seenOtherVisitKey.add(visitKey);
                    c.otherVisits++;
                    c.otherSchoolNames.add(fullSchoolByUdise[v._udise]?.school_name || v._udise);
                }
            }
        });

        // Attach Visit 360 stats per CC
        v360DayRows.forEach(d => {
            const c = ccStatsMap[d._cc];
            if (c) {
                c.v360ShiftDays++;
                c.v360ShiftHours += Number(d.duration) || 0;
            }
        });
        v360Flags.forEach(f => {
            const c = ccStatsMap[f.cc];
            if (c) {
                if (f.flagType.includes('GPS')) c.v360GpsAlerts++;
                else c.v360Mismatches++;
            }
        });

        // FieldTeamPerformance Two-Pass Max Tracking
        let maxAvgCpu = 0, maxAvgMini = 0, maxAvgPanel = 0;
        let maxAcademic = 0, maxSmart = 0, maxMonitoring = 0, maxAvailability = 0;

        const ccPass1 = Object.values(ccStatsMap).map(c => {
            const nSch = Math.max(1, c.schools.length);
            const avgCpu = c.cpuInst > 0 ? c.cpuHrs / validWdays / c.cpuInst : 0;
            const avgMini = c.miniInst > 0 ? c.miniHrs / validWdays / c.miniInst : 0;
            const avgPanel = c.panelInst > 0 ? c.panelHrs / validWdays / c.panelInst : 0;
            const academic = c.jhpmsIct / nSch;
            const smart = c.jhpmsSmart / nSch;
            const monitoring = (c.totalIctVisits + c.totalSmartVisits) / nSch;
            const availability = c.manpowerWorking / nSch;

            maxAvgCpu = Math.max(maxAvgCpu, avgCpu);
            maxAvgMini = Math.max(maxAvgMini, avgMini);
            maxAvgPanel = Math.max(maxAvgPanel, avgPanel);
            maxAcademic = Math.max(maxAcademic, academic);
            maxSmart = Math.max(maxSmart, smart);
            maxMonitoring = Math.max(maxMonitoring, monitoring);
            maxAvailability = Math.max(maxAvailability, availability);

            return { ...c, avgCpu, avgMini, avgPanel, academic, smart, monitoring, availability };
        });

        const repeatCutoff = (shortRangeAutoScale && validWdays < 15) ? 2 : 3;

        const ccMonitoringRows = ccPass1.map(c => {
            const nSch = Math.max(1, c.schools.length);
            // FieldTeamPerformance 6-component score (0-100)
            const utilRates = [
                c.cpuInst > 0 ? c.cpuUsed / c.cpuInst : null,
                c.miniInst > 0 ? c.miniUsed / c.miniInst : null,
                c.panelInst > 0 ? c.panelUsed / c.panelInst : null
            ].filter(v => v !== null);
            const infraScore = (utilRates.length ? utilRates.reduce((a, b) => a + b, 0) / utilRates.length : 0) * 25;

            const usageRates = [
                c.cpuInst > 0 ? (maxAvgCpu > 0 ? c.avgCpu / maxAvgCpu : 0) : null,
                c.miniInst > 0 ? (maxAvgMini > 0 ? c.avgMini / maxAvgMini : 0) : null,
                c.panelInst > 0 ? (maxAvgPanel > 0 ? c.avgPanel / maxAvgPanel : 0) : null
            ].filter(v => v !== null);
            const usageScore = (usageRates.length ? usageRates.reduce((a, b) => a + b, 0) / usageRates.length : 0) * 20;

            const academicScore = maxAcademic > 0 ? (c.academic / maxAcademic) * 20 : 0;
            const smartScore = maxSmart > 0 ? (c.smart / maxSmart) * 10 : 0;
            const monitoringScore = maxMonitoring > 0 ? (c.monitoring / maxMonitoring) * 15 : 0;
            const availabilityScore = maxAvailability > 0 ? (c.availability / maxAvailability) * 10 : 0;
            const teamScore = Math.round((infraScore + usageScore + academicScore + smartScore + monitoringScore + availabilityScore) * 10) / 10;

            const coveragePct = c.schools.length > 0 ? Math.round((c.visitedCount / c.schools.length) * 100) : 0;
            const totalUniqueVisits = c.uniqueAssignedVisits + c.otherVisits;
            const lastVisitDays = c.lastVisitDate ? Math.max(0, Math.floor((baselineDate - parseDateRobust(c.lastVisitDate)) / 86400000)) : 999;

            // CcDefAnalysis profile composite score (40/35/15/10)
            const expectedVisits = Math.max(1, c.schools.length * scope.months);
            const profileScore = Math.round(
                Math.min(40, coveragePct * 0.4) +
                Math.min(35, (totalUniqueVisits / expectedVisits) * 35) +
                Math.min(15, (c.jhpmsTotal / Math.max(1, nSch * 20 * scaleRatio)) * 15) +
                Math.min(10, (c.eduHours / Math.max(1, nSch * 15 * scaleRatio)) * 10)
            );

            // Repeat Visit & Skew calculation for this CC
            const schVisitCounts = c.schools.map(s => ({
                school: s,
                cnt: ccVisitDatesBySchool[c.cc]?.[s._udise]?.size || 0,
                dates: Array.from(ccVisitDatesBySchool[c.cc]?.[s._udise] || []).sort()
            })).sort((a, b) => b.cnt - a.cnt);

            const repeatSchList = schVisitCounts.filter(x => x.cnt >= repeatCutoff && c.unvisitedSchools.length > 0);
            const topK = Math.max(1, Math.ceil(c.schools.length * 0.2));
            const topVisitsSum = schVisitCounts.slice(0, topK).reduce((acc, x) => acc + x.cnt, 0);
            const totalAssignedVisSum = schVisitCounts.reduce((acc, x) => acc + x.cnt, 0);
            const skewPct = totalAssignedVisSum > 0 ? Math.round((topVisitsSum / totalAssignedVisSum) * 100) : 0;

            const misDenominator = c.jhpmsTotal + c.misClasses;
            const misPct = misDenominator > 0 ? Math.round((c.misClasses / misDenominator) * 100) : 0;
            const otherVisitsPct = totalUniqueVisits > 0 ? Math.round((c.otherVisits / totalUniqueVisits) * 100) : 0;

            // Tier 1 Repeat Visit Flags
            repeatSchList.forEach(item => {
                repeatVisitFlags.push({
                    _udise: item.school._udise,
                    tier: coveragePct < 60 ? '🔴 Tier 1: Unbalanced Repeat' : '🟡 Tier 1: Repeat Visits',
                    cc: c.cc,
                    udise: item.school._udise,
                    schoolName: item.school.school_name,
                    district: item.school.district,
                    block: item.school.block,
                    visitCount: item.cnt,
                    details: `Dates: ${item.dates.map(d => formatDate(d)).join(', ')} (${c.unvisitedSchools.length} assigned schools at 0 visits)`
                });
            });

            // Tier 3 Skew Flag
            if (totalAssignedVisSum >= 4 && skewPct >= 50 && c.unvisitedSchools.length > 0) {
                repeatVisitFlags.push({
                    tier: '🟡 Tier 3: Allocation Skew',
                    cc: c.cc,
                    udise: '—',
                    schoolName: `Top ${topK} school(s) hold ${skewPct}% of visits`,
                    district: Array.from(c.districts).join(', '),
                    block: 'Cluster-Wide',
                    visitCount: totalAssignedVisSum,
                    details: `Revisit focus: ${schVisitCounts.slice(0, topK).map(x => `${x.school.school_name} (${x.cnt})`).join('; ')} | Unvisited: ${c.unvisitedSchools.length}`
                });
            }

            // Tier 4 Other-School Leakage
            if (c.otherVisits > 0 && (otherVisitsPct >= 25 || c.unvisitedSchools.length > 0)) {
                repeatVisitFlags.push({
                    tier: '🟡 Tier 4: External School Leakage',
                    cc: c.cc,
                    udise: '—',
                    schoolName: `${c.otherVisits} visit(s) outside assigned list`,
                    district: Array.from(c.districts).join(', '),
                    block: 'Cross-Boundary',
                    visitCount: c.otherVisits,
                    details: `${otherVisitsPct}% of CC visits went to unassigned schools (${Array.from(c.otherSchoolNames).slice(0, 3).join(', ')}) while ${c.unvisitedSchools.length} own schools remain unvisited`
                });
            }

            // Build CC Active Flag Pills
            const activeFlags = [];
            if (coveragePct < 50) activeFlags.push({ label: 'LOW COV', sev: 'critical' });
            if (lastVisitDays > 14 && c.schools.length > 0) activeFlags.push({ label: `IDLE ${lastVisitDays === 999 ? '∞' : lastVisitDays}d`, sev: 'critical' });
            if (c.v360Mismatches > 0 || c.v360GpsAlerts > 0) activeFlags.push({ label: `V360(${c.v360Mismatches + c.v360GpsAlerts})`, sev: 'critical' });
            if (c.syncDrops >= 3) activeFlags.push({ label: `SYNC DROP(${c.syncDrops})`, sev: 'critical' });
            if (repeatSchList.length > 0) activeFlags.push({ label: `REPEAT(${repeatSchList.length})`, sev: 'warning' });
            if (misPct > 25) activeFlags.push({ label: `MIS ${misPct}%`, sev: 'warning' });
            if (c.pendingInstalls > 0) activeFlags.push({ label: `UNINST(${c.pendingInstalls})`, sev: 'warning' });
            if (teamScore < 30) activeFlags.push({ label: 'LOW TEAM SCORE', sev: 'critical' });

            const criticalFlagCount = activeFlags.filter(f => f.sev === 'critical').length;

            // Build Priority Schools & Alerts for Expandable Drawer
            const priorityNext = [...c.unvisitedSchools]
                .sort((a, b) => (a.eduHours - b.eduHours) || (b.daysSinceVisit - a.daysSinceVisit))
                .slice(0, 5);

            return {
                cc: c.cc,
                districts: Array.from(c.districts).join(', ') || '-',
                projects: Array.from(c.projects).join(', ') || '-',
                totalSchools: c.schools.length,
                visitedCount: c.visitedCount,
                unvisitedCount: c.unvisitedSchools.length,
                coveragePct,
                totalUniqueVisits,
                assignedVisits: c.uniqueAssignedVisits,
                otherVisits: c.otherVisits,
                lastVisitDays,
                repeatCount: repeatSchList.length,
                skewPct,
                manpowerStr: `${c.manpowerWorking}/${c.schools.length}`,
                vacantOver30: c.vacantOver30,
                syncDrops: c.syncDrops,
                pendingInstalls: c.pendingInstalls,
                jhpmsTotal: c.jhpmsTotal,
                misPct,
                eduHours: Number(c.eduHours.toFixed(1)),
                v360ShiftDays: c.v360ShiftDays,
                v360AvgShift: c.v360ShiftDays > 0 ? (c.v360ShiftHours / c.v360ShiftDays).toFixed(1) : '0.0',
                v360Alerts: c.v360Mismatches + c.v360GpsAlerts,
                profileScore,
                teamScore,
                infraScore: Math.round(infraScore),
                academicScore: Math.round(academicScore),
                monitoringScore: Math.round(monitoringScore),
                availabilityScore: Math.round(availabilityScore),
                activeFlags,
                flagCount: activeFlags.length,
                criticalFlagCount,
                priorityNext,
                unvisitedSchools: c.unvisitedSchools
            };
        });

        // Rank CCs by TeamScore desc so Rank reflects team standing
        const rankedByScore = [...ccMonitoringRows].sort((a, b) => b.teamScore - a.teamScore);
        const rankMap = {};
        rankedByScore.forEach((r, i) => { rankMap[r.cc] = i + 1; });
        ccMonitoringRows.forEach(r => { r.rank = rankMap[r.cc]; });

        // Sort worst-first by default for War Room actionability
        ccMonitoringRows.sort((a, b) => (b.criticalFlagCount - a.criticalFlagCount) || (b.flagCount - a.flagCount) || (a.teamScore - b.teamScore));

        // Tier 2: Same-Day Duplicate Portal Entries
        Object.values(duplicateSameDayMap).forEach(entry => {
            if (entry.ictCount > 1 || entry.smartCount > 1 || entry.rows.length > 2) {
                const sch = fullSchoolByUdise[entry.udise];
                repeatVisitFlags.push({
                    _udise: entry.udise,
                    tier: '🟡 Tier 2: Same-Day Duplicate',
                    cc: entry.cc,
                    udise: entry.udise,
                    schoolName: sch?.school_name || entry.udise,
                    district: sch?.district || '-',
                    block: sch?.block || '-',
                    visitCount: entry.rows.length,
                    details: `${formatDate(entry.date)}: ${entry.rows.length} portal entries (${entry.ictCount} ICT, ${entry.smartCount} Smart)`
                });
            }
        });

        // Tier 5: Target Over-Run (>=200%) inside a Block that has Zero-Visit Schools
        const blockZeroCount = {};
        zeroVisits.forEach(z => {
            const bk = `${z.district}__${z.block}`;
            blockZeroCount[bk] = (blockZeroCount[bk] || 0) + 1;
        });
        enrichedSchools.forEach(s => {
            const bk = `${s.district}__${s.block}`;
            if (s.targetVisits > 0 && s.uniqueVisits >= s.targetVisits * 2 && (blockZeroCount[bk] || 0) > 0) {
                repeatVisitFlags.push({
                    _udise: s._udise,
                    tier: '🟡 Tier 5: Target Over-Run in Deficit Block',
                    cc: s._cc,
                    udise: s._udise,
                    schoolName: s.school_name,
                    district: s.district,
                    block: s.block,
                    visitCount: s.uniqueVisits,
                    details: `${s.uniqueVisits}/${s.targetVisits} visits (${Math.round((s.uniqueVisits / s.targetVisits) * 100)}%) while ${blockZeroCount[bk]} school(s) in block ${s.block} remain at 0 visits`
                });
            }
        });

        // 9. Panel 9: Low CC/DEF Performance Score (< 30)
        const lowCCPerf = ccMonitoringRows
            .filter(c => c.teamScore < 30)
            .map(c => ({
                cc: c.cc,
                districts: c.districts,
                totalSchools: c.totalSchools,
                manpower: c.manpowerStr,
                teamScore: c.teamScore,
                profileScore: `${c.profileScore}%`,
                coverage: `${c.coveragePct}%`,
                infraScore: `${c.infraScore}/25`,
                academicScore: `${c.academicScore}/20`,
                monitoringScore: `${c.monitoringScore}/15`,
                availabilityScore: `${c.availabilityScore}/10`
            }))
            .sort((a, b) => a.teamScore - b.teamScore);

        return {
            zeroVisits,
            lowVisits,
            vacantProlonged,
            lockedLabs,
            notInstalledAndSlumps,
            techSync,
            vacancyLeakage,
            complianceGaps,
            lowCCPerf,
            lowAppUsage,
            urgentSchools,
            selfSustaining,
            workingZeroJhpms,
            vacantHighUsage,
            highVisitLowOutput,
            districtHotspots,
            decliners,
            v360Flags,
            repeatVisitFlags,
            repeatCutoff,
            ccMonitoringRows
        };
    }, [indexed, scope]);

    // ─── Search & Sort for CC Monitoring Section ──────────────────────────────
    const filteredCCRows = useMemo(() => {
        let list = flags.ccMonitoringRows;
        if (searchQuery.trim()) {
            const q = searchQuery.trim().toLowerCase();
            list = list.filter(c =>
                c.cc.toLowerCase().includes(q) ||
                c.districts.toLowerCase().includes(q) ||
                c.projects.toLowerCase().includes(q) ||
                c.activeFlags.some(f => f.label.toLowerCase().includes(q))
            );
        }
        const sorted = [...list];
        if (ccSortBy === 'score') sorted.sort((a, b) => a.teamScore - b.teamScore);
        else if (ccSortBy === 'coverage') sorted.sort((a, b) => a.coveragePct - b.coveragePct);
        else if (ccSortBy === 'rank') sorted.sort((a, b) => a.rank - b.rank);
        return sorted;
    }, [flags.ccMonitoringRows, searchQuery, ccSortBy]);

    // ─── Master Workbook Export Handler (Multi-Sheet) ────────────────────────
    const handleExportMasterWorkbook = useCallback(() => {
        const sheets = [
            { name: 'CC_Monitoring', data: flags.ccMonitoringRows.map(c => ({ Rank: c.rank, CC_Name: c.cc, Districts: c.districts, Assigned_Schools: c.totalSchools, Visited: c.visitedCount, Unvisited: c.unvisitedCount, Coverage_Pct: `${c.coveragePct}%`, Total_Visits: c.totalUniqueVisits, Repeat_Schools: c.repeatCount, Skew_Pct: `${c.skewPct}%`, Manpower: c.manpowerStr, Sync_Drops: c.syncDrops, Pending_Installs: c.pendingInstalls, V360_Alerts: c.v360Alerts, Team_Score: c.teamScore, Flags: c.activeFlags.map(f => f.label).join(', ') || 'None' })) },
            { name: '01_Zero_Visits', data: flags.zeroVisits },
            { name: '02_Low_Visits', data: flags.lowVisits },
            { name: '03_Vacant_30d', data: flags.vacantProlonged },
            { name: '04_Locked_Labs', data: flags.lockedLabs },
            { name: '05_Hardware_Sync', data: flags.notInstalledAndSlumps },
            { name: '06_Tech_Sync_Gap', data: flags.techSync },
            { name: '07_Vacancy_Leakage', data: flags.vacancyLeakage },
            { name: '08_Compliance_Gaps', data: flags.complianceGaps },
            { name: '09_Low_CC_Score', data: flags.lowCCPerf },
            { name: '10_Low_EduApp', data: flags.lowAppUsage },
            { name: '11_Urgent_Schools', data: flags.urgentSchools },
            { name: '13_Visit360_Audit', data: flags.v360Flags },
            { name: '14_Work_No_JHPMS', data: flags.workingZeroJhpms },
            { name: '15_Vac_High_Use', data: flags.vacantHighUsage },
            { name: '16_Low_Visit_Yield', data: flags.highVisitLowOutput },
            { name: '17_Block_Hotspots', data: flags.districtHotspots },
            { name: '18_Decliners', data: flags.decliners },
            { name: '19_Repeat_Visits', data: flags.repeatVisitFlags },
            { name: '12_Star_Schools', data: flags.selfSustaining }
        ].filter(s => s.data && s.data.length > 0);

        if (sheets.length === 0) {
            alert('No flagged records available in active filter scope to export.');
            return;
        }
        exportMultiSheetToExcel(sheets, `Critical_Flags_WarRoom_${startDate || 'All'}_to_${endDate || 'All'}`);
    }, [flags, startDate, endDate]);

    useEffect(() => {
        if (onRegisterExport) {
            onRegisterExport(() => handleExportMasterWorkbook);
            return () => onRegisterExport(null);
        }
    }, [onRegisterExport, handleExportMasterWorkbook]);

    const scrollToSection = (elId) => {
        const el = document.getElementById(elId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const showSev = (sev) => severityFilter === 'all' || severityFilter === sev;

    const totalCriticalItems =
        flags.zeroVisits.length +
        flags.vacantProlonged.length +
        flags.lockedLabs.length +
        flags.vacancyLeakage.length +
        flags.v360Flags.filter(f => f.severity === 'critical').length;

    const totalWarningItems =
        flags.lowVisits.length +
        flags.notInstalledAndSlumps.length +
        flags.techSync.length +
        flags.complianceGaps.length +
        flags.lowCCPerf.length +
        flags.lowAppUsage.length +
        flags.urgentSchools.length +
        flags.workingZeroJhpms.length +
        flags.vacantHighUsage.length +
        flags.highVisitLowOutput.length +
        flags.decliners.length +
        flags.repeatVisitFlags.length;

    return (
        <div className="space-y-5 pb-10 animate-fade-in">
            {/* ── Top War-Room Command Header ────────────────────────────────── */}
            <div className="bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 text-white rounded-2xl p-5 shadow-lg border border-white/10">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-rose-400 mb-1">
                            <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                            Daily Monitoring War Room · Non-Destructive Audit View
                        </div>
                        <h1 className="text-xl font-black tracking-tight flex items-center gap-2">
                            🚨 Critical Flags & Team Command Center
                        </h1>
                        <p className="text-xs text-slate-300 mt-1 font-medium">
                            Scope: <b className="text-white">{scope.fSchools.length}</b> Schools &nbsp;·&nbsp;
                            <b className="text-white">{flags.ccMonitoringRows.length}</b> CCs/DEFs &nbsp;·&nbsp;
                            <b className="text-white">{scope.validWdays}</b> Working Days &nbsp;·&nbsp;
                            <span>{formatDate(startDate)} – {formatDate(endDate)}</span>
                            {scope.validWdays < 15 && shortRangeAutoScale && (
                                <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[10px] font-bold">
                                    Short-Range Auto-Scaled
                                </span>
                            )}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {scope.validWdays < 15 && (
                            <button
                                onClick={() => setShortRangeAutoScale(v => !v)}
                                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                                    shortRangeAutoScale
                                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                                        : 'bg-white/10 border-white/20 text-slate-300'
                                }`}
                                title="Toggle short-range threshold scaling when Working Days < 15"
                            >
                                {shortRangeAutoScale ? '⚡ Scaled Thresholds: ON' : '📏 Fixed Thresholds'}
                            </button>
                        )}
                        <button
                            onClick={handleExportMasterWorkbook}
                            className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-600 text-white shadow-md transition flex items-center gap-1.5"
                        >
                            📊 Export Master War-Room Workbook
                        </button>
                    </div>
                </div>

                {/* Search & Severity Pills */}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                    <div className="relative flex-1 min-w-[240px]">
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder="Search across all panels by School Name, UDISE, CC/DEF, District, Block, Serial..."
                            className="w-full pl-9 pr-8 py-2 rounded-xl bg-white/10 border border-white/15 text-white placeholder-slate-400 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-400"
                        />
                        <span className="absolute left-3 top-2 text-slate-400 text-xs">🔍</span>
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                className="absolute right-2.5 top-1.5 text-slate-300 hover:text-white text-xs font-bold"
                            >
                                ✕
                            </button>
                        )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[11px] font-extrabold">
                        {[
                            { id: 'all', label: `All (${totalCriticalItems + totalWarningItems + flags.selfSustaining.length})` },
                            { id: 'critical', label: `🔴 Critical (${totalCriticalItems})` },
                            { id: 'warning', label: `🟡 Watch (${totalWarningItems})` },
                            { id: 'positive', label: `🟢 Benchmarks (${flags.selfSustaining.length})` }
                        ].map(pill => (
                            <button
                                key={pill.id}
                                onClick={() => setSeverityFilter(pill.id)}
                                className={`px-3 py-1.5 rounded-xl border transition ${
                                    severityFilter === pill.id
                                        ? 'bg-teal-500 text-white border-teal-400 shadow'
                                        : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/15'
                                }`}
                            >
                                {pill.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* ── 5-Card Executive Severity Ribbon (Click to Jump) ────────────── */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[
                    { label: 'Zero Visits', val: flags.zeroVisits.length, sub: '0 ICT visits in period', target: 'panel-zero-visits', color: 'border-rose-500 text-rose-600 dark:text-rose-400' },
                    { label: 'Vacant / Leakage', val: flags.vacantProlonged.length + flags.vacancyLeakage.length, sub: `${flags.vacantProlonged.length} vacant · ${flags.vacancyLeakage.length} active-0 cls`, target: 'panel-vacant-30', color: 'border-rose-500 text-rose-600 dark:text-rose-400' },
                    { label: 'Locked Labs', val: flags.lockedLabs.length, sub: 'Active staff, 0h EduStat', target: 'panel-locked-labs', color: 'border-rose-500 text-rose-600 dark:text-rose-400' },
                    { label: 'Repeat / Skew Alerts', val: flags.repeatVisitFlags.length, sub: `≥${flags.repeatCutoff} visits / skew / ext`, target: 'panel-repeat-visits', color: 'border-amber-500 text-amber-600 dark:text-amber-400' },
                    { label: 'Visit 360 Alerts', val: flags.v360Flags.length, sub: indexed.v360DatesWithData.size ? 'GPS / Ghost / <15m stay' : 'No 360 logs in period', target: 'panel-visit360', color: 'border-indigo-500 text-indigo-600 dark:text-indigo-400' }
                ].map(card => (
                    <div
                        key={card.label}
                        onClick={() => scrollToSection(card.target)}
                        className={`bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-200/80 dark:border-slate-800 border-t-4 ${card.color} cursor-pointer hover:shadow-md hover:-translate-y-0.5 transition`}
                    >
                        <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">{card.label}</div>
                        <div className={`text-2xl font-black mt-1 ${card.color.split(' ').slice(1).join(' ')}`}>{card.val}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">{card.sub}</div>
                    </div>
                ))}
            </div>

            {/* ── SECTION A: ALL-CC / DEF MONITORING COMMAND CENTER ──────────── */}
            <div id="section-cc-monitoring" className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                <div className="px-5 py-3.5 bg-gradient-to-r from-teal-700 to-teal-800 text-white flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                            👥 Section A: All-CC / DEF Monitoring Command Center ({filteredCCRows.length} CCs)
                        </h2>
                        <p className="text-[11px] text-teal-100 mt-0.5">
                            Unified team monitor combining Coverage, Field Visits, Repeat Skew, Visit 360 Audit, Manpower, EduStat Sync Drops & 6-Pillar Team Score. Click any CC row to inspect unvisited priority schools & alerts.
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <select
                            value={ccSortBy}
                            onChange={e => setCcSortBy(e.target.value)}
                            className="bg-white/15 border border-white/25 text-white text-xs font-bold rounded-lg px-2.5 py-1.5 focus:outline-none"
                        >
                            <option value="flags" className="text-slate-900">Sort: Most Flags First</option>
                            <option value="score" className="text-slate-900">Sort: Lowest Team Score</option>
                            <option value="coverage" className="text-slate-900">Sort: Lowest Coverage %</option>
                            <option value="rank" className="text-slate-900">Sort: Rank #1..N</option>
                        </select>
                        <button
                            onClick={() => exportToExcel(filteredCCRows.map(c => ({
                                Rank: c.rank,
                                'CC / DEF Name': c.cc,
                                'District(s)': c.districts,
                                'Assigned Schools': c.totalSchools,
                                'Visited Schools': c.visitedCount,
                                'Unvisited Schools': c.unvisitedCount,
                                'Coverage %': `${c.coveragePct}%`,
                                'Total Visits': c.totalUniqueVisits,
                                'Assigned / Other Visits': `${c.assignedVisits} / ${c.otherVisits}`,
                                'Last Visit Days Ago': c.lastVisitDays === 999 ? 'Never' : c.lastVisitDays,
                                'Repeat Schools': c.repeatCount,
                                'Top-20% Skew %': `${c.skewPct}%`,
                                'Working / Total Staff': c.manpowerStr,
                                'Sync Drops (3d+)': c.syncDrops,
                                'Pending Installs': c.pendingInstalls,
                                'JHPMS Classes': c.jhpmsTotal,
                                'MIS %': `${c.misPct}%`,
                                'EduStat Hours': c.eduHours,
                                '360 Shift Days': c.v360ShiftDays,
                                '360 Alerts': c.v360Alerts,
                                'Team Score (/100)': c.teamScore,
                                'Active Flags': c.activeFlags.map(f => f.label).join(', ') || 'None'
                            })), 'All_CC_Monitoring_Matrix')}
                            className="px-3 py-1.5 rounded-lg bg-white text-teal-800 text-xs font-extrabold hover:bg-teal-50 transition shadow-sm"
                        >
                            ⬇ Export CC Matrix
                        </button>
                    </div>
                </div>

                <div className="overflow-x-auto max-h-[520px]">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-[10px] uppercase tracking-wider font-extrabold text-slate-600 dark:text-slate-300">
                            <tr>
                                <th className="py-2.5 px-3">Rank</th>
                                <th className="py-2.5 px-3">CC / DEF Name</th>
                                <th className="py-2.5 px-3">District(s)</th>
                                <th className="py-2.5 px-3 text-center">Schools</th>
                                <th className="py-2.5 px-3 text-center">Coverage</th>
                                <th className="py-2.5 px-3 text-center">Visits (Assg/Oth)</th>
                                <th className="py-2.5 px-3 text-center">Idle Days</th>
                                <th className="py-2.5 px-3 text-center">Repeat / Skew</th>
                                <th className="py-2.5 px-3 text-center">Staff</th>
                                <th className="py-2.5 px-3 text-center">Sync Drops / Uninst</th>
                                <th className="py-2.5 px-3 text-center">JHPMS (MIS%)</th>
                                <th className="py-2.5 px-3 text-center">EduStat</th>
                                <th className="py-2.5 px-3 text-center">V360 (Shifts / Alerts)</th>
                                <th className="py-2.5 px-3 text-center">Team Score</th>
                                <th className="py-2.5 px-3">Active Flag Badges</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                            {filteredCCRows.length === 0 ? (
                                <tr>
                                    <td colSpan={15} className="py-8 text-center text-slate-400 font-semibold">
                                        No CC/DEF data matches current filter criteria.
                                    </td>
                                </tr>
                            ) : filteredCCRows.map(c => {
                                const isOpen = expandedCC === c.cc;
                                return (
                                    <React.Fragment key={c.cc}>
                                        <tr
                                            onClick={() => setExpandedCC(isOpen ? null : c.cc)}
                                            className={`cursor-pointer transition hover:bg-teal-50/40 dark:hover:bg-slate-800/60 ${c.criticalFlagCount >= 2 ? 'bg-rose-50/30 dark:bg-rose-950/10' : ''}`}
                                        >
                                            <td className="py-2.5 px-3 font-black text-slate-600 dark:text-slate-300">#{c.rank}</td>
                                            <td className="py-2.5 px-3 font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                                                {isOpen ? '▾ ' : '▸ '}{c.cc}
                                            </td>
                                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 max-w-[140px] truncate" title={c.districts}>{c.districts}</td>
                                            <td className="py-2.5 px-3 text-center font-bold">{c.totalSchools}</td>
                                            <td className="py-2.5 px-3 text-center">
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${c.coveragePct < 50 ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : c.coveragePct < 75 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                                    {c.visitedCount}/{c.totalSchools} ({c.coveragePct}%)
                                                </span>
                                            </td>
                                            <td className="py-2.5 px-3 text-center font-bold">
                                                {c.assignedVisits} <span className="text-slate-400">/</span> <span className={c.otherVisits > 0 ? 'text-amber-600 font-black' : 'text-slate-400'}>{c.otherVisits}</span>
                                            </td>
                                            <td className={`py-2.5 px-3 text-center font-extrabold ${c.lastVisitDays > 14 ? 'text-rose-600' : 'text-slate-700 dark:text-slate-300'}`}>
                                                {c.lastVisitDays === 999 ? 'Never' : `${c.lastVisitDays}d`}
                                            </td>
                                            <td className="py-2.5 px-3 text-center font-bold">
                                                <span className={c.repeatCount > 0 ? 'text-amber-600 font-black' : ''}>{c.repeatCount} sch</span>
                                                <span className="text-slate-400 mx-1">·</span>
                                                <span className={c.skewPct >= 50 ? 'text-rose-600 font-black' : ''}>{c.skewPct}%</span>
                                            </td>
                                            <td className="py-2.5 px-3 text-center font-bold">
                                                {c.manpowerStr}
                                                {c.vacantOver30 > 0 && <span className="ml-1 text-[10px] text-rose-600 font-black">({c.vacantOver30}v)</span>}
                                            </td>
                                            <td className="py-2.5 px-3 text-center font-bold">
                                                <span className={c.syncDrops > 0 ? 'text-rose-600 font-black' : ''}>{c.syncDrops}</span>
                                                <span className="text-slate-400 mx-1">/</span>
                                                <span className={c.pendingInstalls > 0 ? 'text-amber-600 font-black' : ''}>{c.pendingInstalls}</span>
                                            </td>
                                            <td className="py-2.5 px-3 text-center font-bold">
                                                {c.jhpmsTotal} <span className={`text-[10px] ${c.misPct > 25 ? 'text-amber-600 font-black' : 'text-slate-400'}`}>({c.misPct}%)</span>
                                            </td>
                                            <td className="py-2.5 px-3 text-center font-bold">{c.eduHours}h</td>
                                            <td className="py-2.5 px-3 text-center font-bold">
                                                <span>{c.v360ShiftDays}d</span>
                                                <span className="text-slate-400 mx-1">/</span>
                                                <span className={c.v360Alerts > 0 ? 'text-rose-600 font-black' : 'text-emerald-600'}>{c.v360Alerts}</span>
                                            </td>
                                            <td className="py-2.5 px-3 text-center font-black">
                                                <span className={`px-2 py-0.5 rounded-md ${c.teamScore < 30 ? 'bg-rose-100 text-rose-700' : c.teamScore < 60 ? 'bg-amber-100 text-amber-700' : 'bg-teal-100 text-teal-800'}`}>
                                                    {c.teamScore}/100
                                                </span>
                                            </td>
                                            <td className="py-2.5 px-3">
                                                <div className="flex flex-wrap gap-1">
                                                    {c.activeFlags.length === 0 ? (
                                                        <span className="text-[10px] font-bold text-emerald-600">✓ Clean</span>
                                                    ) : c.activeFlags.map((fl, idx) => (
                                                        <span key={idx} className={`text-[9px] font-black px-1.5 py-0.5 rounded border ${getSeverityBadgeStyle(fl.sev)}`}>
                                                            {fl.label}
                                                        </span>
                                                    ))}
                                                </div>
                                            </td>
                                        </tr>

                                        {/* Inline Expandable CC Action Drawer */}
                                        {isOpen && (
                                            <tr className="bg-slate-50/90 dark:bg-slate-950/60">
                                                <td colSpan={15} className="p-4 border-b border-slate-200 dark:border-slate-800">
                                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                                        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                                                            <div className="text-[10px] font-black uppercase text-teal-700 dark:text-teal-400 mb-2">
                                                                📊 Score Breakdown — {c.cc}
                                                            </div>
                                                            <div className="space-y-1 text-[11px] font-semibold">
                                                                <div className="flex justify-between"><span>Profile Composite (40/35/15/10):</span><b>{c.profileScore}%</b></div>
                                                                <div className="flex justify-between"><span>Team Infra (25m) / Academic (20m):</span><b>{c.infraScore}/25 · {c.academicScore}/20</b></div>
                                                                <div className="flex justify-between"><span>Monitoring (15m) / Availability (10m):</span><b>{c.monitoringScore}/15 · {c.availabilityScore}/10</b></div>
                                                                <div className="flex justify-between"><span>Visit 360 Avg Shift Duration:</span><b>{c.v360AvgShift} hrs/day</b></div>
                                                            </div>
                                                        </div>

                                                        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 md:col-span-2">
                                                            <div className="flex justify-between items-center mb-2">
                                                                <span className="text-[10px] font-black uppercase text-rose-700 dark:text-rose-400">
                                                                    📍 Priority Unvisited Schools for {c.cc} ({c.unvisitedCount} unvisited)
                                                                </span>
                                                                {onDrillDown && c.unvisitedSchools.length > 0 && (
                                                                    <button
                                                                        onClick={() => onDrillDown(`Unvisited Schools - ${c.cc}`, c.unvisitedSchools.map((us, i) => ({
                                                                            'Sl No': i + 1,
                                                                            UDISE: us._udise,
                                                                            'School Name': us.school_name,
                                                                            District: us.district,
                                                                            Block: us.block,
                                                                            'Last Visit': us.lastVisit ? formatDate(us.lastVisit) : 'Never',
                                                                            'EduStat Hrs': us.eduHours.toFixed(1),
                                                                            'JHPMS Classes': us.jhpmsClasses,
                                                                            Staff: us.mp.rawStatus
                                                                        })))}
                                                                        className="text-[10px] font-bold text-teal-600 hover:underline"
                                                                    >
                                                                        View All Unvisited ({c.unvisitedCount}) 🔍
                                                                    </button>
                                                                )}
                                                            </div>
                                                            {c.priorityNext.length === 0 ? (
                                                                <p className="text-xs text-emerald-600 font-bold">✓ 100% of assigned schools visited in this period.</p>
                                                            ) : (
                                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                                    {c.priorityNext.map((ps, idx) => (
                                                                        <div
                                                                            key={idx}
                                                                            onClick={() => onNavigateToSchool && onNavigateToSchool(ps._udise)}
                                                                            className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer hover:border-teal-500 transition flex justify-between items-center gap-2"
                                                                        >
                                                                            <div className="min-w-0">
                                                                                <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">{ps.school_name}</div>
                                                                                <div className="text-[9px] text-slate-500 font-mono">{ps._udise} · {ps.block}</div>
                                                                            </div>
                                                                            <span className="text-[10px] font-black text-rose-600 shrink-0">
                                                                                {ps.lastVisit ? `${ps.daysSinceVisit}d` : 'Never'}
                                                                            </span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* ── SECTION B: CRITICAL & INFRASTRUCTURE/ACADEMIC FLAGS ──────── */}
            {(showSev('critical') || showSev('warning')) && (
                <div className="space-y-3">
                    <h2 className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 px-1">
                        Section B · Immediate Action, Staffing, Hardware & Academic Flags (Panels 1–11 & 14–18)
                    </h2>

                    {showSev('critical') && (
                        <>
                            <FlagPanel
                                id="panel-zero-visits"
                                title="Panel 1 · Zero Visits (Not Visited in Period)"
                                subtitle="Schools with 0 ICT visits recorded inside active date range (all-time Last Known Visit shown for context)"
                                severity="critical"
                                rows={flags.zeroVisits}
                                defaultExpanded={true}
                                searchQuery={searchQuery}
                                onNavigateToSchool={onNavigateToSchool}
                                exportName="Panel_01_Zero_Visits"
                                columns={[
                                    { key: 'udise', label: 'UDISE', bold: true },
                                    { key: 'schoolName', label: 'School Name', bold: true },
                                    { key: 'district', label: 'District' },
                                    { key: 'block', label: 'Block' },
                                    { key: 'project', label: 'Project' },
                                    { key: 'cc', label: 'Assigned CC/DEF' },
                                    { key: 'target', label: 'Target', align: 'center' },
                                    { key: 'lastVisit', label: 'Last Known Visit', align: 'center' },
                                    { key: 'daysSince', label: 'Days Since Visit', align: 'center', bold: true },
                                    { key: 'instructorStatus', label: 'Instructor', align: 'center' }
                                ]}
                            />

                            <FlagPanel
                                id="panel-vacant-30"
                                title="Panel 3 · Prolonged Manpower Vacancy (30+ Days / 0 Classes)"
                                subtitle="Schools marked VACANT / RESIGN / TERMINATE over 30 days or logging 0 JHPMS classes"
                                severity="critical"
                                rows={flags.vacantProlonged}
                                defaultExpanded={true}
                                searchQuery={searchQuery}
                                onNavigateToSchool={onNavigateToSchool}
                                exportName="Panel_03_Prolonged_Vacancy"
                                columns={[
                                    { key: 'udise', label: 'UDISE', bold: true },
                                    { key: 'schoolName', label: 'School Name', bold: true },
                                    { key: 'district', label: 'District' },
                                    { key: 'block', label: 'Block' },
                                    { key: 'cc', label: 'CC/DEF' },
                                    { key: 'lastInstructor', label: 'Last Instructor' },
                                    { key: 'status', label: 'Status', align: 'center' },
                                    { key: 'vacantDays', label: 'Vacancy Age', align: 'center', bold: true },
                                    { key: 'jhpms', label: 'JHPMS Classes', align: 'center' },
                                    { key: 'eduHours', label: 'EduStat Hrs', align: 'center' }
                                ]}
                            />

                            <FlagPanel
                                id="panel-locked-labs"
                                title="Panel 4 · Locked Lab Hardware (Active Instructor, 0 EduStat Hours)"
                                subtitle="Instructor is WORKING/ACTIVE but cumulative EduStat run time in period is 0 hours"
                                severity="critical"
                                rows={flags.lockedLabs}
                                defaultExpanded={true}
                                searchQuery={searchQuery}
                                onNavigateToSchool={onNavigateToSchool}
                                exportName="Panel_04_Locked_Labs"
                                columns={[
                                    { key: 'udise', label: 'UDISE', bold: true },
                                    { key: 'schoolName', label: 'School Name', bold: true },
                                    { key: 'district', label: 'District' },
                                    { key: 'block', label: 'Block' },
                                    { key: 'cc', label: 'CC/DEF' },
                                    { key: 'instructor', label: 'Instructor' },
                                    { key: 'devicesInstalled', label: 'Installed PCs', align: 'center' },
                                    { key: 'eduHours', label: 'EduStat Hrs', align: 'center', bold: true },
                                    { key: 'jhpms', label: 'JHPMS Classes', align: 'center' },
                                    { key: 'lastVisit', label: 'Last Visit', align: 'center' }
                                ]}
                            />

                            <FlagPanel
                                id="panel-vacancy-leakage"
                                title="Panel 7 · High-Cost Vacancy Leakage (Active Staff, 0 Classes, 15+ Days No Visit)"
                                subtitle="Payroll active instructor with zero JHPMS classroom output and no CC monitoring visit for 15+ days"
                                severity="critical"
                                rows={flags.vacancyLeakage}
                                defaultExpanded={false}
                                searchQuery={searchQuery}
                                onNavigateToSchool={onNavigateToSchool}
                                exportName="Panel_07_Vacancy_Leakage"
                                columns={[
                                    { key: 'udise', label: 'UDISE', bold: true },
                                    { key: 'schoolName', label: 'School Name', bold: true },
                                    { key: 'district', label: 'District' },
                                    { key: 'cc', label: 'CC/DEF' },
                                    { key: 'instructor', label: 'Instructor' },
                                    { key: 'daysNoVisit', label: 'Days No Visit', align: 'center', bold: true },
                                    { key: 'jhpms', label: 'JHPMS Classes', align: 'center' },
                                    { key: 'eduHours', label: 'EduStat Hrs', align: 'center' },
                                    { key: 'status', label: 'Status', align: 'center' }
                                ]}
                            />

                            <FlagPanel
                                id="panel-hotspots"
                                title="Panel 17 · District & Block Hotspots (Ranked by Unvisited Ratio)"
                                subtitle="Geographic clusters with concentrated unvisited schools, vacancies, locked labs, and low daily output"
                                severity="critical"
                                rows={flags.districtHotspots}
                                defaultExpanded={false}
                                searchQuery={searchQuery}
                                exportName="Panel_17_District_Block_Hotspots"
                                columns={[
                                    { key: 'district', label: 'District', bold: true },
                                    { key: 'block', label: 'Block', bold: true },
                                    { key: 'totalSchools', label: 'Total Schools', align: 'center' },
                                    { key: 'zeroVisit', label: 'Zero Visit', align: 'center', bold: true },
                                    { key: 'unvisitedPct', label: 'Unvisited %', align: 'center', bold: true },
                                    { key: 'vacant', label: 'Vacant Labs', align: 'center' },
                                    { key: 'lockedLabs', label: 'Locked Labs', align: 'center' },
                                    { key: 'criticalScore', label: 'Critical (<30%)', align: 'center' },
                                    { key: 'avgClsPerSchPerDay', label: 'Avg Cls/Sch/Day', align: 'center' }
                                ]}
                            />
                        </>
                    )}

                    {showSev('warning') && (
                        <>
                            <FlagPanel
                                id="panel-low-visits"
                                title="Panel 2 · Low Visit Schools (< 50% of Period Target)"
                                subtitle="Visited at least once but trailing behind monthly visit targets"
                                severity="warning"
                                rows={flags.lowVisits}
                                searchQuery={searchQuery}
                                onNavigateToSchool={onNavigateToSchool}
                                exportName="Panel_02_Low_Visits"
                                columns={[
                                    { key: 'udise', label: 'UDISE', bold: true },
                                    { key: 'schoolName', label: 'School Name', bold: true },
                                    { key: 'district', label: 'District' },
                                    { key: 'block', label: 'Block' },
                                    { key: 'cc', label: 'CC/DEF' },
                                    { key: 'target', label: 'Target', align: 'center' },
                                    { key: 'achieved', label: 'Achieved', align: 'center' },
                                    { key: 'gap', label: 'Gap', align: 'center', bold: true },
                                    { key: 'pct', label: 'Completion %', align: 'center' },
                                    { key: 'lastVisit', label: 'Last Visit', align: 'center' }
                                ]}
                            />

                            <FlagPanel
                                id="panel-hardware-sync"
                                title="Panel 5 · EduStat Not Installed & Device Sync Slumps"
                                subtitle="Hardware marked NOT INSTALLED in Master list plus installed serials that synced in previous period but dropped to 0h"
                                severity="warning"
                                rows={flags.notInstalledAndSlumps}
                                searchQuery={searchQuery}
                                onNavigateToSchool={onNavigateToSchool}
                                exportName="Panel_05_Hardware_And_Sync_Slumps"
                                columns={[
                                    { key: 'udise', label: 'UDISE', bold: true },
                                    { key: 'schoolName', label: 'School Name', bold: true },
                                    { key: 'district', label: 'District' },
                                    { key: 'cc', label: 'CC/DEF' },
                                    { key: 'device', label: 'Device Type' },
                                    { key: 'serial', label: 'Serial No.', bold: true },
                                    { key: 'issueType', label: 'Issue Status', align: 'center', bold: true },
                                    { key: 'prevHours', label: 'Prev Hrs', align: 'center' },
                                    { key: 'currHours', label: 'Curr Hrs', align: 'center' }
                                ]}
                            />

                            <FlagPanel
                                id="panel-tech-sync"
                                title="Panel 6 · Tech-Sync Discrepancy (EduStat vs JHPMS Mismatch)"
                                subtitle="Active schools where device hours are high with 0 JHPMS logs, or classes are logged with 0 EduStat device hours"
                                severity="warning"
                                rows={flags.techSync}
                                searchQuery={searchQuery}
                                onNavigateToSchool={onNavigateToSchool}
                                exportName="Panel_06_Tech_Sync_Discrepancy"
                                columns={[
                                    { key: 'udise', label: 'UDISE', bold: true },
                                    { key: 'schoolName', label: 'School Name', bold: true },
                                    { key: 'district', label: 'District' },
                                    { key: 'cc', label: 'CC/DEF' },
                                    { key: 'instructor', label: 'Instructor' },
                                    { key: 'eduHours', label: 'EduStat Hrs', align: 'center', bold: true },
                                    { key: 'ictClasses', label: 'ICT Cls', align: 'center' },
                                    { key: 'smartClasses', label: 'Smart Cls', align: 'center' },
                                    { key: 'totalJhpms', label: 'Total JHPMS', align: 'center', bold: true },
                                    { key: 'discrepancy', label: 'Discrepancy Type', bold: true }
                                ]}
                            />

                            <FlagPanel
                                id="panel-compliance"
                                title="Panel 8 · Visit Compliance Gaps (Missed Smart or ICT on Visit Day)"
                                subtitle="Visit days failing mandatory dual Smart Class + ICT Lab verification"
                                severity="warning"
                                rows={flags.complianceGaps}
                                searchQuery={searchQuery}
                                onNavigateToSchool={onNavigateToSchool}
                                exportName="Panel_08_Compliance_Gaps"
                                columns={[
                                    { key: 'date', label: 'Visit Date', bold: true },
                                    { key: 'udise', label: 'UDISE' },
                                    { key: 'schoolName', label: 'School Name', bold: true },
                                    { key: 'district', label: 'District' },
                                    { key: 'cc', label: 'CC/DEF Visitor' },
                                    { key: 'recorded', label: 'Recorded Activity', align: 'center' },
                                    { key: 'gapType', label: 'Compliance Gap', align: 'center', bold: true }
                                ]}
                            />

                            <FlagPanel
                                id="panel-low-cc"
                                title="Panel 9 · Low CC / DEF Performance Score (< 30 / 100)"
                                subtitle="Bottom-tier officers based on Field Team 6-pillar weighted score inside active filter scope"
                                severity="warning"
                                rows={flags.lowCCPerf}
                                searchQuery={searchQuery}
                                exportName="Panel_09_Low_CC_Performance"
                                columns={[
                                    { key: 'cc', label: 'CC / DEF Name', bold: true },
                                    { key: 'districts', label: 'District(s)' },
                                    { key: 'totalSchools', label: 'Schools', align: 'center' },
                                    { key: 'manpower', label: 'Working Staff', align: 'center' },
                                    { key: 'teamScore', label: 'Team Score', align: 'center', bold: true },
                                    { key: 'coverage', label: 'Coverage %', align: 'center' },
                                    { key: 'infraScore', label: 'Infra', align: 'center' },
                                    { key: 'academicScore', label: 'Academic', align: 'center' },
                                    { key: 'monitoringScore', label: 'Monitoring', align: 'center' },
                                    { key: 'availabilityScore', label: 'Availability', align: 'center' }
                                ]}
                            />

                            <FlagPanel
                                id="panel-low-app"
                                title="Panel 10 · Low Educational App Usage / High Non-Edu Usage"
                                subtitle="Devices with uptime > 2h but minimal Educational app usage, or > 50% usage on Non-Educational apps (YouTube/Games/WhatsApp)"
                                severity="warning"
                                rows={flags.lowAppUsage}
                                searchQuery={searchQuery}
                                onNavigateToSchool={onNavigateToSchool}
                                exportName="Panel_10_Low_EduStat_App_Usage"
                                columns={[
                                    { key: 'udise', label: 'UDISE', bold: true },
                                    { key: 'schoolName', label: 'School Name', bold: true },
                                    { key: 'district', label: 'District' },
                                    { key: 'cc', label: 'CC/DEF' },
                                    { key: 'uptimeHours', label: 'Uptime Hrs', align: 'center' },
                                    { key: 'eduHours', label: 'Edu Hrs', align: 'center' },
                                    { key: 'nonEduHours', label: 'Non-Edu Hrs', align: 'center', bold: true },
                                    { key: 'jgurujiHours', label: 'Jguruji Hrs', align: 'center' },
                                    { key: 'eduShare', label: 'Edu %', align: 'center' },
                                    { key: 'reason', label: 'Alert Reason', bold: true }
                                ]}
                            />

                            <FlagPanel
                                id="panel-urgent-schools"
                                title="Panel 11 · Schools Needing Urgent Help (Composite Score < 30%)"
                                subtitle="Bottom composite performers with automated Root Cause diagnosis and recovery recommendation"
                                severity="warning"
                                rows={flags.urgentSchools}
                                searchQuery={searchQuery}
                                onNavigateToSchool={onNavigateToSchool}
                                exportName="Panel_11_Urgent_Help_Schools"
                                columns={[
                                    { key: 'udise', label: 'UDISE', bold: true },
                                    { key: 'schoolName', label: 'School Name', bold: true },
                                    { key: 'district', label: 'District' },
                                    { key: 'block', label: 'Block' },
                                    { key: 'cc', label: 'CC/DEF' },
                                    { key: 'score', label: 'Composite %', align: 'center', bold: true },
                                    { key: 'bottleneck', label: 'Primary Bottleneck', bold: true },
                                    { key: 'recommendation', label: 'Action Needed' },
                                    { key: 'lastVisit', label: 'Last Visit', align: 'center' }
                                ]}
                            />

                            <FlagPanel
                                id="panel-work-zero-jhpms"
                                title="Panel 14 · Instructor Working But Zero JHPMS Class Logs"
                                subtitle="Instructor marked ACTIVE/WORKING across 3+ working days with 0 JHPMS logs filed"
                                severity="warning"
                                rows={flags.workingZeroJhpms}
                                searchQuery={searchQuery}
                                onNavigateToSchool={onNavigateToSchool}
                                exportName="Panel_14_Working_Zero_JHPMS"
                                columns={[
                                    { key: 'udise', label: 'UDISE', bold: true },
                                    { key: 'schoolName', label: 'School Name', bold: true },
                                    { key: 'district', label: 'District' },
                                    { key: 'cc', label: 'CC/DEF' },
                                    { key: 'instructor', label: 'Instructor' },
                                    { key: 'jhpms', label: 'JHPMS Classes', align: 'center', bold: true },
                                    { key: 'eduHours', label: 'EduStat Hrs', align: 'center' },
                                    { key: 'visits', label: 'Visits', align: 'center' },
                                    { key: 'lastVisit', label: 'Last Visit', align: 'center' }
                                ]}
                            />

                            <FlagPanel
                                id="panel-vacant-usage"
                                title="Panel 15 · Device Active in Vacant School (Audit / Stale Roster)"
                                subtitle="Manpower status is VACANT yet EduStat shows substantial device hours"
                                severity="warning"
                                rows={flags.vacantHighUsage}
                                searchQuery={searchQuery}
                                onNavigateToSchool={onNavigateToSchool}
                                exportName="Panel_15_Device_Used_In_Vacancy"
                                columns={[
                                    { key: 'udise', label: 'UDISE', bold: true },
                                    { key: 'schoolName', label: 'School Name', bold: true },
                                    { key: 'district', label: 'District' },
                                    { key: 'cc', label: 'CC/DEF' },
                                    { key: 'lastInstructor', label: 'Last Instructor' },
                                    { key: 'status', label: 'Roster Status', align: 'center' },
                                    { key: 'eduHours', label: 'EduStat Hrs', align: 'center', bold: true },
                                    { key: 'jhpms', label: 'JHPMS Classes', align: 'center' }
                                ]}
                            />

                            <FlagPanel
                                id="panel-high-visit-low-out"
                                title="Panel 16 · High Visits (2+) But Low Classroom Output (< 1 Cls/Day)"
                                subtitle="Frequent CC monitoring visits not yet translating into daily classroom delivery"
                                severity="warning"
                                rows={flags.highVisitLowOutput}
                                searchQuery={searchQuery}
                                onNavigateToSchool={onNavigateToSchool}
                                exportName="Panel_16_High_Visit_Low_Output"
                                columns={[
                                    { key: 'udise', label: 'UDISE', bold: true },
                                    { key: 'schoolName', label: 'School Name', bold: true },
                                    { key: 'district', label: 'District' },
                                    { key: 'cc', label: 'CC/DEF' },
                                    { key: 'visits', label: 'Visits', align: 'center', bold: true },
                                    { key: 'jhpms', label: 'JHPMS Classes', align: 'center' },
                                    { key: 'clsPerDay', label: 'Cls / Day', align: 'center', bold: true },
                                    { key: 'eduHours', label: 'EduStat Hrs', align: 'center' },
                                    { key: 'instructor', label: 'Instructor' }
                                ]}
                            />

                            <FlagPanel
                                id="panel-decliners"
                                title="Panel 18 · Period-over-Period Performance Decliners"
                                subtitle={`Schools whose composite score dropped ≥20% or classes dropped ≥50% vs prior period (${scope.prevStartStr ? `${formatDate(scope.prevStartStr)} – ${formatDate(scope.prevEndStr)}` : 'Prior Window'})`}
                                severity="warning"
                                rows={flags.decliners}
                                searchQuery={searchQuery}
                                onNavigateToSchool={onNavigateToSchool}
                                exportName="Panel_18_Period_Decliners"
                                columns={[
                                    { key: 'udise', label: 'UDISE', bold: true },
                                    { key: 'schoolName', label: 'School Name', bold: true },
                                    { key: 'district', label: 'District' },
                                    { key: 'cc', label: 'CC/DEF' },
                                    { key: 'prevScore', label: 'Prev Score', align: 'center' },
                                    { key: 'currScore', label: 'Curr Score', align: 'center' },
                                    { key: 'scoreDrop', label: 'Score Delta', align: 'center', bold: true },
                                    { key: 'jhpmsPrevCurr', label: 'JHPMS (Prev→Curr)', align: 'center' },
                                    { key: 'eduPrevCurr', label: 'EduStat (Prev→Curr)', align: 'center' }
                                ]}
                            />
                        </>
                    )}
                </div>
            )}

            {/* ── SECTION C: VISIT 360 AUDIT & REPEATED SCHOOL VISIT ENGINE ───── */}
            {(showSev('critical') || showSev('warning')) && (
                <div className="space-y-3">
                    <h2 className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 px-1">
                        Section C · Field Integrity, Visit 360 GPS Audit & Repeated School Visit Monitoring
                    </h2>

                    <FlagPanel
                        id="panel-visit360"
                        title="Panel 13 · Visit 360 Cross-Verification, GPS & Stay Audit"
                        subtitle={
                            indexed.v360DatesWithData.size > 0
                                ? 'Detects Portal Visits missing 360 GPS logs (Ghost Visits), Google Plus Code distance >500m/>5km, Touch-and-Go (<15m stay), Missing Out-Punch, and Short Shifts'
                                : 'No Visit 360 logs found inside active date range. Upload Visit 360 logs in Setup or widen Date Range to activate.'
                        }
                        severity="critical"
                        rows={flags.v360Flags}
                        defaultExpanded={true}
                        searchQuery={searchQuery}
                        onNavigateToSchool={onNavigateToSchool}
                        exportName="Panel_13_Visit360_Audit_Flags"
                        emptyMessage={indexed.v360DatesWithData.size > 0 ? 'All Visit 360 logs & Portal Reports reconciled cleanly!' : 'No Visit 360 tracking records present in active date range.'}
                        columns={[
                            { key: 'date', label: 'Date', bold: true },
                            { key: 'flagType', label: 'Audit Flag', bold: true },
                            { key: 'cc', label: 'CC / DEF', bold: true },
                            { key: 'udise', label: 'UDISE' },
                            { key: 'schoolName', label: 'School / Context', bold: true },
                            { key: 'durationOrDist', label: 'Dist / Duration', align: 'center', bold: true },
                            { key: 'detail', label: 'GPS / Verification Detail' }
                        ]}
                    />

                    <FlagPanel
                        id="panel-repeat-visits"
                        title={`Panel 19 · Repeated School Visit & Allocation Skew Monitor (Cutoff: ≥${flags.repeatCutoff} Dates)`}
                        subtitle="5-Tier detector: (1) Unbalanced repeats while siblings unvisited, (2) Same-day duplicate portal logs, (3) Top-20% comfort-zone skew, (4) External school leakage, (5) 200%+ target over-run in deficit block"
                        severity="warning"
                        rows={flags.repeatVisitFlags}
                        defaultExpanded={true}
                        searchQuery={searchQuery}
                        onNavigateToSchool={onNavigateToSchool}
                        exportName="Panel_19_Repeated_Visits_And_Skew"
                        columns={[
                            { key: 'tier', label: 'Repeat / Skew Tier', bold: true },
                            { key: 'cc', label: 'CC / DEF Name', bold: true },
                            { key: 'udise', label: 'UDISE' },
                            { key: 'schoolName', label: 'School / Cluster Pattern', bold: true },
                            { key: 'district', label: 'District' },
                            { key: 'block', label: 'Block' },
                            { key: 'visitCount', label: 'Visits', align: 'center', bold: true },
                            { key: 'details', label: 'Diagnostic Breakdown' }
                        ]}
                    />
                </div>
            )}

            {/* ── SECTION D: POSITIVE BENCHMARKS ─────────────────────────────── */}
            {showSev('positive') && (
                <div className="space-y-3">
                    <h2 className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 px-1">
                        Section D · Positive Exceptions & Self-Sustaining Benchmark Schools
                    </h2>

                    <FlagPanel
                        id="panel-self-sustaining"
                        title="Panel 12 · Self-Sustaining Star Schools (Benchmark Models)"
                        subtitle="Thriving high-output labs requiring minimal field visits — replicate best practices across peer clusters"
                        severity="positive"
                        rows={flags.selfSustaining}
                        defaultExpanded={false}
                        searchQuery={searchQuery}
                        onNavigateToSchool={onNavigateToSchool}
                        exportName="Panel_12_Self_Sustaining_Model_Schools"
                        columns={[
                            { key: 'udise', label: 'UDISE', bold: true },
                            { key: 'schoolName', label: 'School Name', bold: true },
                            { key: 'district', label: 'District' },
                            { key: 'cc', label: 'CC/DEF' },
                            { key: 'visits', label: 'Visits', align: 'center' },
                            { key: 'jhpms', label: 'JHPMS Classes', align: 'center', bold: true },
                            { key: 'eduHours', label: 'EduStat Hrs', align: 'center', bold: true },
                            { key: 'lastVisit', label: 'Last Visit', align: 'center' }
                        ]}
                    />
                </div>
            )}
        </div>
    );
}
