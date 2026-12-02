import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { exportMultiSheetToExcel, exportToExcel } from '../utils';
import {
    DEFAULT_PENALTY_CONFIG,
    computeEarlyWarningOperations,
} from '../earlyWarningEngine';

const STORAGE_KEY = 'snet_ew_penalty_config';

const loadSavedPenaltyConfig = () => {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return DEFAULT_PENALTY_CONFIG;
        return { ...DEFAULT_PENALTY_CONFIG, ...JSON.parse(raw) };
    } catch {
        return DEFAULT_PENALTY_CONFIG;
    }
};

const formatINR = (num) => `₹${Number(num || 0).toLocaleString('en-IN')}`;

const TONE_MAP = {
    rose: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
    amber: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    orange: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800',
    purple: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
    pink: 'bg-pink-100 text-pink-800 border-pink-200 dark:bg-pink-950/40 dark:text-pink-300 dark:border-pink-800',
    indigo: 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800',
};

export default function EarlyWarningDashboard({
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
    darkMode = false,
    onNavigateToSchool,
    onRegisterExport,
}) {
    const [penaltyConfig, setPenaltyConfig] = useState(loadSavedPenaltyConfig);
    const [showConfigDrawer, setShowConfigDrawer] = useState(false);

    const [activeSubTab, setActiveSubTab] = useState('triage'); // triage | penalty | cc | devices | content
    const [triageFilter, setTriageFilter] = useState('all'); // all | p1 | penalty | drop5d | device | content | manpower | compliance
    const [ownerFilter, setOwnerFilter] = useState('All');
    const [deviceFilter, setDeviceFilter] = useState('all');
    const [contentFilter, setContentFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [rowsLimit, setRowsLimit] = useState(50);

    const updateConfigField = (field, rawVal) => {
        const val = Math.max(0, Number(rawVal) || 0);
        setPenaltyConfig((prev) => {
            const next = { ...prev, [field]: val };
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
            } catch {
                // ignore storage quota
            }
            return next;
        });
    };

    const resetDefaultConfig = () => {
        setPenaltyConfig(DEFAULT_PENALTY_CONFIG);
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_PENALTY_CONFIG));
        } catch {
            // ignore
        }
    };

    const ewData = useMemo(() => {
        return computeEarlyWarningOperations({
            schools,
            visits,
            jhpmsLab,
            edustat,
            edustatMaster,
            edustatApp,
            manpower,
            visit360,
            startDate,
            endDate,
            selZones,
            selProjects,
            selDistricts,
            selBlocks,
            selCCs,
            selSchools,
            workingDays,
            ccNameMapping,
            penaltyConfig,
        });
    }, [
        schools, visits, jhpmsLab, edustat, edustatMaster, edustatApp,
        manpower, visit360, startDate, endDate, selZones, selProjects,
        selDistricts, selBlocks, selCCs, selSchools, workingDays,
        ccNameMapping, penaltyConfig,
    ]);

    const { meta, kpis, schoolTriageRows, ccScorecardRows, deviceRows, contentGapRows, projectPenaltyRows, districtPenaltyRows } = ewData;

    const handleExportActionPack = useCallback(() => {
        const sheets = [
            {
                name: 'Priority_School_Triage',
                data: schoolTriageRows
                    .filter((r) => r.riskScore > 0)
                    .map((r, idx) => ({
                        Sl: idx + 1,
                        Priority: r.priority,
                        Risk_Score: r.riskScore,
                        School_Name: r.schoolName,
                        UDISE: r.udise,
                        Project: r.project,
                        District: r.district,
                        Block: r.block,
                        CC_DEF: r.cc,
                        Target_Visits: r.targetVisits,
                        Achieved_Visits: r.achievedVisits,
                        Shortage_Visits: r.shortageVisits,
                        Low_Visit_Penalty_INR: r.visitPenalty,
                        Total_Penalty_INR: r.totalPenalty,
                        Action_Owner: r.owner,
                        Active_Gaps: r.gapTags.map((t) => t.label).join(' | '),
                        Recommended_Action: r.recommendedAction,
                    })),
            },
            {
                name: 'CC_DEF_Penalty_Scorecard',
                data: ccScorecardRows.map((c, idx) => ({
                    Sl: idx + 1,
                    CC_DEF: c.cc,
                    Projects: c.projects,
                    Districts: c.districts,
                    Assigned_Schools: c.totalSchools,
                    Zero_Visit_Schools: c.zeroVisitSchools,
                    Target_Visits: c.targetVisits,
                    Achieved_Visits: c.achievedVisits,
                    Shortage_Visits: c.shortageVisits,
                    Low_Visit_Penalty_INR: c.visitPenalty,
                    Achv_Pct: `${c.achvPct}%`,
                    Pace_Alert: c.isPaceBehind ? 'BEHIND PACE' : 'On Pace',
                    Drop_5Day_Schools: c.drop5dSchools,
                    Locked_Labs: c.lockedLabs,
                    Vacant_Schools: c.vacantSchools,
                    Late_Submit_Visits: c.lateSubmitVisits,
                    Auto_Visit_Out: c.autoOutVisits,
                    Low_Field_Days_Below4h: c.lowFieldDaysCount,
                })),
            },
            {
                name: 'Project_District_Penalty',
                data: [
                    ...projectPenaltyRows.map((p) => ({ Scope_Type: 'PROJECT', Name: p.name, Schools: p.schools, Shortage_Schools: p.shortageSchools, Target_Visits: p.target, Achieved_Visits: p.achieved, Shortage_Visits: p.shortage, Penalty_INR: p.penalty })),
                    ...districtPenaltyRows.map((d) => ({ Scope_Type: 'DISTRICT', Name: d.name, Schools: d.schools, Shortage_Schools: d.shortageSchools, Target_Visits: d.target, Achieved_Visits: d.achieved, Shortage_Visits: d.shortage, Penalty_INR: d.penalty })),
                ],
            },
            {
                name: 'Device_Serial_Gaps',
                data: deviceRows.map((d, idx) => ({
                    Sl: idx + 1,
                    Serial_No: d.serial,
                    Device_Type: d.deviceType,
                    Installed: d.installed,
                    Status: d.status,
                    School_Name: d.schoolName,
                    UDISE: d.udise,
                    District: d.district,
                    CC_DEF: d.cc,
                    Total_EduStat_Hrs: d.totalHours,
                    Last_Sync_Date: d.lastSyncDate,
                    jGuruji_Hrs: d.jgurujiHours,
                    Non_Edu_Hrs: d.nonEduHours,
                })),
            },
            {
                name: 'Content_Pedagogy_Gaps',
                data: contentGapRows.map((c, idx) => ({
                    Sl: idx + 1,
                    School_Name: c.schoolName,
                    UDISE: c.udise,
                    District: c.district,
                    CC_DEF: c.cc,
                    Content_Gaps: c.contentTags.join(' | '),
                    PC_Uptime_Hrs: c.uptimeHrs,
                    jGuruji_Hrs: c.jgurujiHrs,
                    Edu_Apps_Hrs: c.eduAppHrs,
                    Non_Edu_Hrs: c.nonEduHrs,
                    ICT_Theory: c.theory,
                    ICT_Practical: c.practical,
                    Smart_Class: c.smart,
                    JHPMS_Yes_EduStat_No_Days: c.jhpmsNoEduDays,
                })),
            },
        ].filter((s) => s.data && s.data.length > 0);

        if (!sheets.length) {
            alert('No early-warning gap records found in the active filter scope.');
            return;
        }
        exportMultiSheetToExcel(sheets, `Early_Warning_Action_Pack_${startDate || 'All'}_to_${endDate || 'All'}`);
    }, [schoolTriageRows, ccScorecardRows, projectPenaltyRows, districtPenaltyRows, deviceRows, contentGapRows, startDate, endDate]);

    useEffect(() => {
        if (onRegisterExport) {
            onRegisterExport(() => handleExportActionPack);
            return () => onRegisterExport(null);
        }
    }, [onRegisterExport, handleExportActionPack]);

    const q = searchQuery.trim().toLowerCase();

    const filteredTriage = useMemo(() => {
        let list = schoolTriageRows.filter((r) => r.riskScore > 0 || triageFilter === 'all');
        if (triageFilter === 'p1') list = list.filter((r) => r.priority === 'P1 - Critical');
        else if (triageFilter === 'penalty') list = list.filter((r) => r.flags.hasPenalty);
        else if (triageFilter === 'zero') list = list.filter((r) => r.flags.isZeroVisit);
        else if (triageFilter === 'drop5d') list = list.filter((r) => r.flags.isDrop5d);
        else if (triageFilter === 'device') list = list.filter((r) => r.flags.isDeviceGap);
        else if (triageFilter === 'content') list = list.filter((r) => r.flags.isContentGap);
        else if (triageFilter === 'manpower') list = list.filter((r) => r.flags.isManpowerGap);
        else if (triageFilter === 'compliance') list = list.filter((r) => r.flags.isComplianceGap);

        if (ownerFilter !== 'All') list = list.filter((r) => r.owner === ownerFilter);
        if (q) {
            list = list.filter((r) =>
                r.schoolName.toLowerCase().includes(q) ||
                r.udise.toLowerCase().includes(q) ||
                r.district.toLowerCase().includes(q) ||
                r.block.toLowerCase().includes(q) ||
                r.cc.toLowerCase().includes(q)
            );
        }
        return list;
    }, [schoolTriageRows, triageFilter, ownerFilter, q]);

    const filteredDevices = useMemo(() => {
        let list = deviceRows;
        if (deviceFilter === 'dead') list = list.filter((d) => d.status === 'Dead / 0 Hrs Sync');
        else if (deviceFilter === 'drop5d') list = list.filter((d) => d.status.startsWith('5-Day Sync Drop'));
        else if (deviceFilter === 'uninstalled') list = list.filter((d) => d.status === 'Not Installed');
        else if (deviceFilter === 'nonedu') list = list.filter((d) => d.status === 'Non-Edu Misuse Heavy');
        else if (deviceFilter === 'lowrun') list = list.filter((d) => d.status.startsWith('Low Daily Run'));
        if (q) {
            list = list.filter((d) =>
                d.serial.toLowerCase().includes(q) ||
                d.schoolName.toLowerCase().includes(q) ||
                d.udise.toLowerCase().includes(q) ||
                d.district.toLowerCase().includes(q) ||
                d.cc.toLowerCase().includes(q)
            );
        }
        return list;
    }, [deviceRows, deviceFilter, q]);

    const filteredContent = useMemo(() => {
        let list = contentGapRows;
        if (contentFilter === 'dark') list = list.filter((c) => c.contentTags.some((t) => t.includes('0 Edu Content')));
        else if (contentFilter === 'jguruji') list = list.filter((c) => c.contentTags.some((t) => t.includes('0 jGuruji')));
        else if (contentFilter === 'nonedu') list = list.filter((c) => c.contentTags.some((t) => t.includes('Non-Edu')));
        else if (contentFilter === 'theory') list = list.filter((c) => c.contentTags.some((t) => t.includes('0 Practical')));
        else if (contentFilter === 'smart') list = list.filter((c) => c.contentTags.some((t) => t.includes('0 Smart Class')));
        else if (contentFilter === 'jhpms_edu') list = list.filter((c) => c.jhpmsNoEduDays >= 3);
        if (q) {
            list = list.filter((c) =>
                c.schoolName.toLowerCase().includes(q) ||
                c.udise.toLowerCase().includes(q) ||
                c.district.toLowerCase().includes(q) ||
                c.cc.toLowerCase().includes(q)
            );
        }
        return list;
    }, [contentGapRows, contentFilter, q]);

    const filteredCCs = useMemo(() => {
        if (!q) return ccScorecardRows;
        return ccScorecardRows.filter((c) =>
            c.cc.toLowerCase().includes(q) ||
            c.districts.toLowerCase().includes(q) ||
            c.projects.toLowerCase().includes(q)
        );
    }, [ccScorecardRows, q]);

    const visibleTriage = rowsLimit === -1 ? filteredTriage : filteredTriage.slice(0, rowsLimit);
    const visibleDevices = rowsLimit === -1 ? filteredDevices : filteredDevices.slice(0, rowsLimit);
    const visibleContent = rowsLimit === -1 ? filteredContent : filteredContent.slice(0, rowsLimit);

    return (
        <div className={`space-y-4 ${darkMode ? 'text-slate-100' : 'text-slate-800'}`}>
            {/* 1. Command Center Hero Banner */}
            <div className="bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 text-white rounded-2xl p-5 shadow-lg border border-teal-800/40">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                Early-Warning Radar
                            </span>
                            <span className="text-[11px] text-teal-200/80 font-semibold">
                                Scope: {meta.totalSchools} Schools · {meta.months} Month Target ({meta.periodProgressPct}% Period Elapsed) · {meta.dropThresholdDays}-Day Silence Cutoff
                            </span>
                        </div>
                        <h2 className="text-xl font-black tracking-tight mt-1">
                            Operations Action &amp; Penalty Command Center
                        </h2>
                        <p className="text-xs text-slate-300 mt-0.5">
                            Direct answers: Kaha gap hai · Aaj kis school / CC / device / content par kaam karna hai · Low-visit penalty exposure (₹{penaltyConfig.visitShortageRate}/visit shortage)
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            onClick={() => setShowConfigDrawer((v) => !v)}
                            className="px-3 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/15 transition flex items-center gap-1.5"
                        >
                            <span>⚙️ Penalty Rules ({formatINR(penaltyConfig.visitShortageRate)}/visit · {penaltyConfig.dropThresholdDays}d)</span>
                        </button>
                        <button
                            onClick={handleExportActionPack}
                            className="px-4 py-2 rounded-xl text-xs font-black bg-teal-500 hover:bg-teal-400 text-slate-950 shadow-md transition"
                        >
                            📥 Export 5-Sheet Action Pack
                        </button>
                    </div>
                </div>

                {/* Configurable SLA / Penalty Settings Drawer */}
                {showConfigDrawer && (
                    <div className="mt-4 pt-4 border-t border-white/15 grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs">
                        <div>
                            <label className="block text-[10px] text-teal-200 font-bold uppercase mb-1">Low-Visit Shortage (₹/visit)</label>
                            <input
                                type="number"
                                min="0"
                                value={penaltyConfig.visitShortageRate}
                                onChange={(e) => updateConfigField('visitShortageRate', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-white font-bold"
                            />
                        </div>
                        <div>
                            <label className="block text-[10px] text-teal-200 font-bold uppercase mb-1">Drop Alert Threshold (Days)</label>
                            <input
                                type="number"
                                min="1"
                                max="30"
                                value={penaltyConfig.dropThresholdDays}
                                onChange={(e) => updateConfigField('dropThresholdDays', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-white font-bold"
                            />
                        </div>
                        <div>
                            <label className="block text-[10px] text-slate-300 font-bold uppercase mb-1">Smart+ICT Miss (₹/day opt)</label>
                            <input
                                type="number"
                                min="0"
                                value={penaltyConfig.smartIctMissRate}
                                onChange={(e) => updateConfigField('smartIctMissRate', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-white font-bold"
                            />
                        </div>
                        <div>
                            <label className="block text-[10px] text-slate-300 font-bold uppercase mb-1">Dead/Offline PC (₹/PC opt)</label>
                            <input
                                type="number"
                                min="0"
                                value={penaltyConfig.offlineDeviceRate}
                                onChange={(e) => updateConfigField('offlineDeviceRate', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-white font-bold"
                            />
                        </div>
                        <div>
                            <label className="block text-[10px] text-slate-300 font-bold uppercase mb-1">Vacant School (₹ opt)</label>
                            <input
                                type="number"
                                min="0"
                                value={penaltyConfig.vacantSchoolRate}
                                onChange={(e) => updateConfigField('vacantSchoolRate', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-white font-bold"
                            />
                        </div>
                        <div className="flex items-end">
                            <button
                                onClick={resetDefaultConfig}
                                className="w-full py-1.5 px-3 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-bold"
                            >
                                Reset (₹500 / 5d)
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* 2. Top 6 Executive Risk & Penalty Cards ("Kaha Gap Hai?") */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                <button
                    onClick={() => { setActiveSubTab('penalty'); setTriageFilter('penalty'); }}
                    className="text-left bg-white dark:bg-slate-900 border-2 border-rose-200 dark:border-rose-900/60 hover:border-rose-400 p-3.5 rounded-2xl shadow-sm transition"
                >
                    <div className="text-[10px] uppercase font-extrabold text-rose-600 dark:text-rose-400">Low-Visit Penalty</div>
                    <div className="text-xl font-black text-rose-700 dark:text-rose-300 mt-1">{formatINR(kpis.totalVisitPenalty)}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                        <strong>{kpis.totalShortageVisits}</strong> visits short · {kpis.penaltySchoolsCount} schools
                    </div>
                </button>

                <button
                    onClick={() => { setActiveSubTab('triage'); setTriageFilter('drop5d'); }}
                    className="text-left bg-white dark:bg-slate-900 border border-orange-200 dark:border-orange-900/50 hover:border-orange-400 p-3.5 rounded-2xl shadow-sm transition"
                >
                    <div className="text-[10px] uppercase font-extrabold text-orange-600 dark:text-orange-400">{meta.dropThresholdDays}-Day Sudden Drop</div>
                    <div className="text-xl font-black text-orange-700 dark:text-orange-300 mt-1">{kpis.drop5dEduSchoolsCount} EduStat · {kpis.drop5dJhpmsSchoolsCount} JHPMS</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Stopped logging in last {meta.dropThresholdDays} active days</div>
                </button>

                <button
                    onClick={() => { setActiveSubTab('triage'); setTriageFilter('p1'); }}
                    className="text-left bg-white dark:bg-slate-900 border border-rose-200 dark:border-slate-800 hover:border-rose-400 p-3.5 rounded-2xl shadow-sm transition"
                >
                    <div className="text-[10px] uppercase font-extrabold text-slate-500">Priority School Gaps</div>
                    <div className="text-xl font-black text-slate-800 dark:text-white mt-1">{kpis.p1CriticalCount} P1 <span className="text-sm font-bold text-amber-600">/ {kpis.p2HighCount} P2</span></div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                        Zero Visit: <strong className="text-rose-600">{kpis.zeroVisitCount}</strong> · Locked: <strong>{kpis.lockedLabCount}</strong>
                    </div>
                </button>

                <button
                    onClick={() => setActiveSubTab('cc')}
                    className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-400 p-3.5 rounded-2xl shadow-sm transition"
                >
                    <div className="text-[10px] uppercase font-extrabold text-teal-700 dark:text-teal-400">CC / DEF Field Gaps</div>
                    <div className="text-xl font-black text-slate-800 dark:text-white mt-1">{kpis.totalLateSubmitVisits} Late · {kpis.totalAutoOutVisits} AutoOut</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Post-4PM submits &amp; In-only punches</div>
                </button>

                <button
                    onClick={() => setActiveSubTab('devices')}
                    className="text-left bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-900/50 hover:border-purple-400 p-3.5 rounded-2xl shadow-sm transition"
                >
                    <div className="text-[10px] uppercase font-extrabold text-purple-700 dark:text-purple-400">Device Serial Gaps</div>
                    <div className="text-xl font-black text-purple-700 dark:text-purple-300 mt-1">{kpis.deviceProblemCount} PCs</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                        Dead: <strong>{kpis.deviceDeadCount}</strong> · 5d Drop: <strong>{kpis.deviceDrop5dCount}</strong> · Uninst: <strong>{kpis.deviceUninstalledCount}</strong>
                    </div>
                </button>

                <button
                    onClick={() => setActiveSubTab('content')}
                    className="text-left bg-white dark:bg-slate-900 border border-pink-200 dark:border-pink-900/50 hover:border-pink-400 p-3.5 rounded-2xl shadow-sm transition"
                >
                    <div className="text-[10px] uppercase font-extrabold text-pink-700 dark:text-pink-400">Content &amp; Class Gaps</div>
                    <div className="text-xl font-black text-pink-700 dark:text-pink-300 mt-1">{contentGapRows.length} Schools</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                        0 Edu: <strong>{kpis.contentDarkSchoolsCount}</strong> · 0 jGuruji: <strong>{kpis.zeroJgurujiSchoolsCount}</strong> · 0 Prac: <strong>{kpis.theoryOnlySchoolsCount}</strong>
                    </div>
                </button>
            </div>

            {/* 3. Main Workspace Switcher + Global Search */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                    {[
                        { id: 'triage', label: `🎯 Priority School Triage (${filteredTriage.length})` },
                        { id: 'penalty', label: `💰 Low-Visit Penalty (${formatINR(kpis.totalVisitPenalty)})` },
                        { id: 'cc', label: `👥 CC / DEF Gaps (${ccScorecardRows.length})` },
                        { id: 'devices', label: `💻 Device Serials (${deviceRows.length})` },
                        { id: 'content', label: `📚 Content & Pedagogy (${contentGapRows.length})` },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveSubTab(tab.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                                activeSubTab === tab.id
                                    ? 'bg-teal-600 text-white shadow-sm'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search school, UDISE, serial, CC, district..."
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <select
                        value={rowsLimit}
                        onChange={(e) => setRowsLimit(Number(e.target.value))}
                        className="px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                    >
                        <option value={50}>50 rows</option>
                        <option value={100}>100 rows</option>
                        <option value={250}>250 rows</option>
                        <option value={-1}>All rows</option>
                    </select>
                </div>
            </div>

            {/* 4A. TAB 1: Unified Priority School Triage Queue */}
            {activeSubTab === 'triage' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                            {[
                                ['all', 'All Action Needed'],
                                ['p1', '🔴 P1 Critical'],
                                ['penalty', '💰 Penalty Shortage'],
                                ['zero', 'Zero Visit'],
                                ['drop5d', `⚡ ${meta.dropThresholdDays}d Drop`],
                                ['device', '💻 Device Gap'],
                                ['content', '📚 Content Gap'],
                                ['manpower', '👤 Vacant HR'],
                                ['compliance', '⏱ Late / AutoOut'],
                            ].map(([id, lbl]) => (
                                <button
                                    key={id}
                                    onClick={() => setTriageFilter(id)}
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                                        triageFilter === id
                                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-600 dark:border-teal-600'
                                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                    }`}
                                >
                                    {lbl}
                                </button>
                            ))}
                        </div>

                        <div className="flex items-center gap-1.5 text-[11px]">
                            <span className="font-bold text-slate-500">Owner:</span>
                            {['All', 'CC / DEF', 'Tech Support', 'HR Team', 'Instructor Coaching'].map((ow) => (
                                <button
                                    key={ow}
                                    onClick={() => setOwnerFilter(ow)}
                                    className={`px-2 py-0.5 rounded-md font-bold border ${
                                        ownerFilter === ow
                                            ? 'bg-teal-600 text-white border-teal-600'
                                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                    }`}
                                >
                                    {ow}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead className="bg-slate-100 dark:bg-slate-800 text-[10px] uppercase text-slate-600 dark:text-slate-300">
                                <tr>
                                    <th className="py-2.5 px-3">Risk</th>
                                    <th className="py-2.5 px-3">School &amp; UDISE</th>
                                    <th className="py-2.5 px-3">CC / DEF</th>
                                    <th className="py-2.5 px-3 text-center">Visit (Achv/Tgt)</th>
                                    <th className="py-2.5 px-3 text-right">Penalty (₹)</th>
                                    <th className="py-2.5 px-3">All Active Gaps</th>
                                    <th className="py-2.5 px-3">Owner &amp; Immediate Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {visibleTriage.length === 0 ? (
                                    <tr><td colSpan={7} className="p-8 text-center text-slate-400">No schools matching this filter.</td></tr>
                                ) : (
                                    visibleTriage.map((r) => (
                                        <tr
                                            key={r.udise}
                                            onClick={() => onNavigateToSchool && onNavigateToSchool(r.udise)}
                                            className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition"
                                        >
                                            <td className="py-2.5 px-3 whitespace-nowrap">
                                                <div className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-black border ${
                                                    r.priority === 'P1 - Critical'
                                                        ? 'bg-rose-100 text-rose-800 border-rose-300'
                                                        : r.priority === 'P2 - High'
                                                        ? 'bg-amber-100 text-amber-800 border-amber-300'
                                                        : 'bg-slate-100 text-slate-700 border-slate-200'
                                                }`}>
                                                    {r.riskScore} · {r.priority.split(' ')[0]}
                                                </div>
                                            </td>
                                            <td className="py-2.5 px-3">
                                                <div className="font-extrabold text-slate-800 dark:text-slate-100">{r.schoolName}</div>
                                                <div className="text-[10px] text-slate-500 font-mono">{r.udise} · {r.district} / {r.block}</div>
                                            </td>
                                            <td className="py-2.5 px-3 font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">{r.cc}</td>
                                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                                <span className={`font-black ${r.shortageVisits > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                                    {r.achievedVisits} / {r.targetVisits}
                                                </span>
                                                {r.shortageVisits > 0 && <div className="text-[10px] text-rose-500 font-bold">-{r.shortageVisits} short</div>}
                                            </td>
                                            <td className="py-2.5 px-3 text-right font-black whitespace-nowrap text-rose-700 dark:text-rose-400">
                                                {r.totalPenalty > 0 ? formatINR(r.totalPenalty) : '—'}
                                            </td>
                                            <td className="py-2.5 px-3">
                                                <div className="flex flex-wrap gap-1 max-w-xs">
                                                    {r.gapTags.map((t, ti) => (
                                                        <span key={ti} className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${TONE_MAP[t.tone] || TONE_MAP.amber}`}>
                                                            {t.label}
                                                        </span>
                                                    ))}
                                                </div>
                                            </td>
                                            <td className="py-2.5 px-3 max-w-xs">
                                                <span className="inline-block px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-[10px] font-black mb-1">
                                                    {r.owner}
                                                </span>
                                                <div className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">{r.recommendedAction}</div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* 4B. TAB 2: Low-Visit Penalty Breakdown */}
            {activeSubTab === 'penalty' && (
                <div className="space-y-4">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                            <div className="px-4 py-3 bg-rose-50 dark:bg-rose-950/30 border-b border-rose-200/70 flex justify-between items-center">
                                <span className="text-xs font-black uppercase text-rose-800 dark:text-rose-300">Project-Wise Visit Penalty ({formatINR(penaltyConfig.visitShortageRate)}/visit)</span>
                                <span className="text-xs font-black text-rose-700">{formatINR(kpis.totalVisitPenalty)}</span>
                            </div>
                            <table className="w-full text-xs text-left">
                                <thead className="bg-slate-50 dark:bg-slate-800 text-[10px] uppercase text-slate-500">
                                    <tr><th className="p-2.5">Project</th><th className="p-2.5 text-center">Schools (Short)</th><th className="p-2.5 text-center">Tgt / Achv</th><th className="p-2.5 text-center">Shortage</th><th className="p-2.5 text-right">Penalty</th></tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {projectPenaltyRows.map((p) => (
                                        <tr key={p.name}>
                                            <td className="p-2.5 font-bold">{p.name}</td>
                                            <td className="p-2.5 text-center">{p.schools} (<span className="text-rose-600 font-bold">{p.shortageSchools}</span>)</td>
                                            <td className="p-2.5 text-center">{p.target} / {p.achieved}</td>
                                            <td className="p-2.5 text-center font-black text-rose-600">{p.shortage}</td>
                                            <td className="p-2.5 text-right font-black text-rose-700">{formatINR(p.penalty)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center">
                                <span className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">District-Wise Visit Penalty Breakdown</span>
                            </div>
                            <div className="max-h-72 overflow-y-auto">
                                <table className="w-full text-xs text-left">
                                    <thead className="bg-slate-50 dark:bg-slate-800 text-[10px] uppercase text-slate-500 sticky top-0">
                                        <tr><th className="p-2.5">District</th><th className="p-2.5 text-center">Schools (Short)</th><th className="p-2.5 text-center">Tgt / Achv</th><th className="p-2.5 text-center">Shortage</th><th className="p-2.5 text-right">Penalty</th></tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {districtPenaltyRows.map((d) => (
                                            <tr key={d.name}>
                                                <td className="p-2.5 font-bold">{d.name}</td>
                                                <td className="p-2.5 text-center">{d.schools} (<span className="text-rose-600 font-bold">{d.shortageSchools}</span>)</td>
                                                <td className="p-2.5 text-center">{d.target} / {d.achieved}</td>
                                                <td className="p-2.5 text-center font-black text-rose-600">{d.shortage}</td>
                                                <td className="p-2.5 text-right font-black text-rose-700">{formatINR(d.penalty)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    {/* CC-Wise Penalty Summary */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                            <span className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">CC / DEF Wise Low-Visit Penalty &amp; Pace Tracker</span>
                            <button
                                onClick={() => exportToExcel(filteredCCs.map((c) => ({ CC_DEF: c.cc, Schools: c.totalSchools, Zero_Visit: c.zeroVisitSchools, Target: c.targetVisits, Achieved: c.achievedVisits, Shortage: c.shortageVisits, Penalty_INR: c.visitPenalty, Achv_Pct: `${c.achvPct}%` })), 'CC_Visit_Penalty_Report')}
                                className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-bold"
                            >
                                Export Penalty Excel
                            </button>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-slate-100 dark:bg-slate-800 text-[10px] uppercase text-slate-600 dark:text-slate-300">
                                    <tr>
                                        <th className="p-2.5">CC / DEF Name</th>
                                        <th className="p-2.5">Districts</th>
                                        <th className="p-2.5 text-center">Assigned (0-Visit)</th>
                                        <th className="p-2.5 text-center">Target</th>
                                        <th className="p-2.5 text-center">Achieved</th>
                                        <th className="p-2.5 text-center">Shortage</th>
                                        <th className="p-2.5 text-right">Penalty (₹)</th>
                                        <th className="p-2.5 text-center">Pace vs {meta.periodProgressPct}%</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {filteredCCs.map((c) => (
                                        <tr key={c.cc} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                            <td className="p-2.5 font-extrabold">{c.cc}</td>
                                            <td className="p-2.5 text-slate-500">{c.districts}</td>
                                            <td className="p-2.5 text-center">{c.totalSchools} (<span className="text-rose-600 font-bold">{c.zeroVisitSchools}</span>)</td>
                                            <td className="p-2.5 text-center font-bold">{c.targetVisits}</td>
                                            <td className="p-2.5 text-center font-bold text-teal-700">{c.achievedVisits}</td>
                                            <td className="p-2.5 text-center font-black text-rose-600">{c.shortageVisits}</td>
                                            <td className="p-2.5 text-right font-black text-rose-700">{formatINR(c.visitPenalty)}</td>
                                            <td className="p-2.5 text-center">
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${c.isPaceBehind ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                                    {c.achvPct}% {c.isPaceBehind ? '⚠ Behind' : '✓ On Pace'}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* 4C. TAB 3: CC / DEF Full Operations Scorecard */}
            {activeSubTab === 'cc' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                            <thead className="bg-slate-100 dark:bg-slate-800 text-[10px] uppercase text-slate-600 dark:text-slate-300">
                                <tr>
                                    <th className="p-2.5">CC / DEF</th>
                                    <th className="p-2.5 text-center">Schools (0-Vis)</th>
                                    <th className="p-2.5 text-center">Shortage (₹ Penalty)</th>
                                    <th className="p-2.5 text-center">{meta.dropThresholdDays}d Drop Schools</th>
                                    <th className="p-2.5 text-center">Locked Labs</th>
                                    <th className="p-2.5 text-center">Offline/Uninst PCs</th>
                                    <th className="p-2.5 text-center">Content Gaps</th>
                                    <th className="p-2.5 text-center">Late Submit (&gt;4PM/Out+1h)</th>
                                    <th className="p-2.5 text-center">Auto Visit-Out</th>
                                    <th className="p-2.5 text-center">&lt;4h Field Days</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {filteredCCs.map((c) => (
                                    <tr key={c.cc} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                        <td className="p-2.5">
                                            <div className="font-extrabold">{c.cc}</div>
                                            <div className="text-[10px] text-slate-500">{c.districts}</div>
                                        </td>
                                        <td className="p-2.5 text-center">{c.totalSchools} (<span className="text-rose-600 font-bold">{c.zeroVisitSchools}</span>)</td>
                                        <td className="p-2.5 text-center">
                                            <span className="font-black text-rose-600">{c.shortageVisits}</span>
                                            <span className="text-[10px] text-slate-500 block">{formatINR(c.visitPenalty)}</span>
                                        </td>
                                        <td className="p-2.5 text-center font-bold text-orange-600">{c.drop5dSchools}</td>
                                        <td className="p-2.5 text-center font-bold text-rose-600">{c.lockedLabs}</td>
                                        <td className="p-2.5 text-center font-bold text-purple-700">{c.offlineDevices}</td>
                                        <td className="p-2.5 text-center font-bold text-pink-700">{c.contentGapSchools}</td>
                                        <td className="p-2.5 text-center font-black text-rose-700">{c.lateSubmitVisits}</td>
                                        <td className="p-2.5 text-center font-bold text-orange-700">{c.autoOutVisits}</td>
                                        <td className="p-2.5 text-center font-bold text-amber-700">{c.lowFieldDaysCount}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* 4D. TAB 4: Device Serial Early-Warning Register */}
            {activeSubTab === 'devices' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
                        {[
                            ['all', 'All Device Gaps'],
                            ['dead', `Dead / 0 Hrs (${kpis.deviceDeadCount})`],
                            ['drop5d', `${meta.dropThresholdDays}-Day Sync Drop (${kpis.deviceDrop5dCount})`],
                            ['uninstalled', `Not Installed (${kpis.deviceUninstalledCount})`],
                            ['nonedu', 'Non-Edu Misuse Heavy'],
                            ['lowrun', 'Low Run (<0.5h/d)'],
                        ].map(([id, lbl]) => (
                            <button
                                key={id}
                                onClick={() => setDeviceFilter(id)}
                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${deviceFilter === id ? 'bg-purple-700 text-white border-purple-700' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}
                            >
                                {lbl}
                            </button>
                        ))}
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                            <thead className="bg-slate-100 dark:bg-slate-800 text-[10px] uppercase text-slate-600 dark:text-slate-300">
                                <tr>
                                    <th className="p-2.5">Serial No</th>
                                    <th className="p-2.5">Type / Installed</th>
                                    <th className="p-2.5">School &amp; UDISE</th>
                                    <th className="p-2.5">CC / DEF</th>
                                    <th className="p-2.5 text-center">EduStat Hrs</th>
                                    <th className="p-2.5 text-center">Last Sync</th>
                                    <th className="p-2.5 text-center">jGuruji / Non-Edu</th>
                                    <th className="p-2.5">Gap Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {visibleDevices.length === 0 ? (
                                    <tr><td colSpan={8} className="p-8 text-center text-slate-400">No problem devices found.</td></tr>
                                ) : (
                                    visibleDevices.map((d, idx) => (
                                        <tr key={`${d.serial}_${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                            <td className="p-2.5 font-mono font-extrabold text-slate-800 dark:text-slate-100">{d.serial}</td>
                                            <td className="p-2.5">{d.deviceType} · <strong>{d.installed}</strong></td>
                                            <td className="p-2.5">
                                                <div className="font-bold">{d.schoolName}</div>
                                                <div className="text-[10px] text-slate-500 font-mono">{d.udise} · {d.district}</div>
                                            </td>
                                            <td className="p-2.5 font-semibold">{d.cc}</td>
                                            <td className="p-2.5 text-center font-bold">{d.totalHours}h</td>
                                            <td className="p-2.5 text-center text-slate-500">{d.lastSyncDate}</td>
                                            <td className="p-2.5 text-center">{d.jgurujiHours}h / <span className="text-rose-600 font-bold">{d.nonEduHours}h</span></td>
                                            <td className="p-2.5">
                                                <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                                                    d.severity === 'critical' ? 'bg-rose-100 text-rose-800 border-rose-300' :
                                                    d.severity === 'high' ? 'bg-orange-100 text-orange-800 border-orange-300' :
                                                    'bg-amber-100 text-amber-800 border-amber-300'
                                                }`}>
                                                    {d.status}
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* 4E. TAB 5: Content & Pedagogy Gaps */}
            {activeSubTab === 'content' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
                        {[
                            ['all', 'All Content Gaps'],
                            ['dark', `PC On / 0 Edu Content (${kpis.contentDarkSchoolsCount})`],
                            ['jguruji', `0 jGuruji (${kpis.zeroJgurujiSchoolsCount})`],
                            ['nonedu', `Non-Edu Heavy (${kpis.nonEduMisuseSchoolsCount})`],
                            ['theory', `Only Theory / 0 Practical (${kpis.theoryOnlySchoolsCount})`],
                            ['smart', `0 Smart Class (${kpis.zeroSmartSchoolsCount})`],
                            ['jhpms_edu', 'JHPMS Yes / EduStat No (3+ Days)'],
                        ].map(([id, lbl]) => (
                            <button
                                key={id}
                                onClick={() => setContentFilter(id)}
                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${contentFilter === id ? 'bg-pink-700 text-white border-pink-700' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}
                            >
                                {lbl}
                            </button>
                        ))}
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                            <thead className="bg-slate-100 dark:bg-slate-800 text-[10px] uppercase text-slate-600 dark:text-slate-300">
                                <tr>
                                    <th className="p-2.5">School &amp; UDISE</th>
                                    <th className="p-2.5">CC / DEF</th>
                                    <th className="p-2.5 text-center">Uptime / Edu App</th>
                                    <th className="p-2.5 text-center">jGuruji / Non-Edu</th>
                                    <th className="p-2.5 text-center">Th / Pr / Smart</th>
                                    <th className="p-2.5 text-center">JHPMS-Yes / Edu-No</th>
                                    <th className="p-2.5">Identified Content &amp; Pedagogy Gaps</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {visibleContent.length === 0 ? (
                                    <tr><td colSpan={7} className="p-8 text-center text-slate-400">No content or pedagogy gaps found.</td></tr>
                                ) : (
                                    visibleContent.map((c) => (
                                        <tr key={c.udise} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                            <td className="p-2.5">
                                                <div className="font-bold">{c.schoolName}</div>
                                                <div className="text-[10px] text-slate-500 font-mono">{c.udise} · {c.district}</div>
                                            </td>
                                            <td className="p-2.5 font-semibold">{c.cc}</td>
                                            <td className="p-2.5 text-center">{c.uptimeHrs}h / <strong className="text-teal-700">{c.eduAppHrs}h</strong></td>
                                            <td className="p-2.5 text-center">{c.jgurujiHrs}h / <strong className="text-rose-600">{c.nonEduHrs}h</strong></td>
                                            <td className="p-2.5 text-center font-bold">{c.theory} / <span className={c.practical === 0 ? 'text-rose-600' : ''}>{c.practical}</span> / {c.smart}</td>
                                            <td className="p-2.5 text-center font-bold text-indigo-700">{c.jhpmsNoEduDays}d</td>
                                            <td className="p-2.5">
                                                <div className="flex flex-wrap gap-1">
                                                    {c.contentTags.map((tag, ti) => (
                                                        <span key={ti} className="px-2 py-0.5 rounded bg-pink-50 dark:bg-pink-950/40 text-pink-800 dark:text-pink-300 border border-pink-200 dark:border-pink-800 text-[10px] font-bold">
                                                            {tag}
                                                        </span>
                                                    ))}
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
