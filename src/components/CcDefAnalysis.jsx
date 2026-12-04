import React, { useState, useMemo } from 'react';
import { formatDate, exportToExcel, parseDateRobust } from '../utils';
import ReactApexChart from 'react-apexcharts';
import { OpenLocationCode } from 'open-location-code';
import { computeVisit360FullAudit, computeVisit360PeerBenchmark } from '../visit360AuditUtils';

// ─── Inline SVG Icons ──────────────────────────────────────────────────────────
const UserGroupIcon = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
);
const SchoolIcon = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" />
    </svg>
);
const CalendarIcon = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
    </svg>
);
const TrophyIcon = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="8 21 12 17 16 21" /><line x1="12" y1="17" x2="12" y2="11" />
        <path d="M17 3H7l2.5 8M17 3l-2.5 8" /><path d="M4 3h3M17 3h3" />
        <path d="M4 3c0 4 2 7 5 9M20 3c0 4-2 7-5 9" />
    </svg>
);
const AlertIcon = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
);
const CheckIcon = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
    </svg>
);
const SearchIcon = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
);
const ChevronRight = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="9 18 15 12 9 6" />
    </svg>
);
const BarChartIcon = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" />
        <line x1="2" y1="20" x2="22" y2="20" />
    </svg>
);
const TargetIcon = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" />
    </svg>
);
const TrendUpIcon = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" /><polyline points="17 6 23 6 23 12" />
    </svg>
);
const ClockIcon = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
    </svg>
);

const DeviceIcon = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
        <line x1="8" y1="21" x2="16" y2="21" />
        <line x1="12" y1="17" x2="12" y2="21" />
    </svg>
);

const SyncIcon = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
    </svg>
);

const SparklesIcon = ({ className }) => (
    <svg className={className || 'w-4 h-4'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m11.314 11.314l.707-.707" />
        <circle cx="12" cy="12" r="4" />
    </svg>
);

// ─── Utility ───────────────────────────────────────────────────────────────────
const parseDateLocal = (d) => {
    return parseDateRobust(d);
};

const toLocalYYYYMMDD = (d) => {
    if (!d) return '';
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const getDaysSince = (dateStr) => {
    if (!dateStr) return null;
    const d = parseDateLocal(dateStr);
    if (!d) return null;
    return Math.floor((Date.now() - d.getTime()) / 86400000);
};

const getRatingBadge = (pct) => {
    if (pct >= 90) return { label: 'Excellent', color: 'bg-green-100 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-400 dark:border-green-800' };
    if (pct >= 70) return { label: 'Good', color: 'bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-900/20 dark:text-teal-400 dark:border-teal-800' };
    if (pct >= 50) return { label: 'Average', color: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800' };
    if (pct >= 25) return { label: 'Attention Needed', color: 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-900/20 dark:text-orange-400 dark:border-orange-800' };
    return { label: 'Critical', color: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-800' };
};

const keyCache = {};
const getVal = (row, keyMatch) => {
    if (!row) return null;
    if (keyCache[keyMatch] !== undefined) {
        const cachedKey = keyCache[keyMatch];
        return cachedKey ? row[cachedKey] : null;
    }
    const key = Object.keys(row).find(k => k.toLowerCase().includes(keyMatch.toLowerCase()));
    keyCache[keyMatch] = key || null;
    return key ? row[key] : null;
};

// ─── KPI Card ─────────────────────────────────────────────────────────────────
const KpiCard = ({ icon: Icon, iconColor, value, label, sub, highlight, onClick }) => (
    <div 
        onClick={onClick}
        className={`relative bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-md border ${
            highlight ? 'border-teal-400 dark:border-teal-700' : 'border-slate-150 dark:border-slate-800'
        } flex flex-col gap-1 overflow-hidden transition-all duration-300 ${
            onClick ? 'cursor-pointer hover:shadow-lg hover:border-teal-500 dark:hover:border-teal-500 transform hover:-translate-y-0.5' : ''
        }`}
    >
        <div className={`flex items-center justify-center w-8 h-8 rounded-xl ${iconColor} mb-1`}>
            <Icon className="w-4 h-4" />
        </div>
        <div className="text-2xl font-black text-gray-900 dark:text-white leading-tight flex items-baseline justify-between">
            <span>{value}</span>
            {onClick && <span className="text-[9px] font-bold text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-900/20 px-1.5 py-0.5 rounded">🔍 Details</span>}
        </div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 leading-tight">{label}</div>
        {sub && <div className="text-[10px] font-medium text-gray-400 dark:text-slate-500">{sub}</div>}
    </div>
);

// Helper to calculate geodesic distance between two addresses by parsing their Google Plus Codes
const calculateAddressDistanceMeters = (inAddress, outAddress, udiseCode = null, udiseToPlusCodeMap = null, schoolObj = null) => {
    if (!inAddress && !outAddress) return null;
    
    // Regular expression to extract Plus Code (matches 2 to 8 characters before '+' and 2 or more characters after '+')
    const olcRegex = /([2-9C-VX-Zc-vx-z]{2,8}\+[2-9C-VX-Zc-vx-z]{2,})/i;
    
    let matchIn = inAddress ? inAddress.match(olcRegex) : null;
    let matchOut = outAddress ? outAddress.match(olcRegex) : null;
    
    let codeIn = matchIn ? matchIn[1].toUpperCase() : null;
    let codeOut = matchOut ? matchOut[1].toUpperCase() : null;
    
    let isApprox = false;
    let fallbackInfo = '';
    
    // Find fallback school Plus Code from UDISE map or schoolObj
    let schoolPlusCode = null;
    const cleanUdise = udiseCode ? String(udiseCode).trim() : '';
    if (cleanUdise) {
        if (udiseToPlusCodeMap && udiseToPlusCodeMap[cleanUdise]) {
            schoolPlusCode = udiseToPlusCodeMap[cleanUdise].toUpperCase();
        } else if (schoolObj && (schoolObj.plus_code || schoolObj.pluscode)) {
            schoolPlusCode = String(schoolObj.plus_code || schoolObj.pluscode).trim().toUpperCase();
        }
    }
    
    // Fallback: If one location is missing Plus Code, try to use school location or other side
    if (!codeIn && codeOut) {
        codeIn = schoolPlusCode || codeOut;
        isApprox = true;
        fallbackInfo = schoolPlusCode ? 'Entry GPS missing; resolved to school location fallback.' : 'Entry GPS missing; assumed same as exit location.';
    } else if (codeIn && !codeOut) {
        codeOut = schoolPlusCode || codeIn;
        isApprox = true;
        fallbackInfo = schoolPlusCode ? 'Exit GPS missing; resolved to school location fallback.' : 'Exit GPS missing; assumed same as entry location.';
    } else if (!codeIn && !codeOut) {
        // Both are plain text / missing Plus Code. Let's see if we can resolve school Plus Code
        if (schoolPlusCode) {
            codeIn = schoolPlusCode;
            codeOut = schoolPlusCode;
            isApprox = true;
            fallbackInfo = 'Both GPS logs missing Plus Code; resolved to school location fallback.';
        } else {
            // No Plus Code at all, and no school Plus Code. Let's return null.
            return null;
        }
    }
    
    try {
        const olc = new OpenLocationCode();
        // Central coordinates of Jharkhand region (Deoghar/Jamtara/Dumka area) as reference point
        const refLat = 24.25;
        const refLng = 86.80;
        
        // Recover full global code if it is a short code (short codes have '+' at index 4 or 6, length < 8 before '+')
        const fullIn = codeIn.indexOf('+') < 8 ? olc.recoverNearest(codeIn, refLat, refLng) : codeIn;
        const fullOut = codeOut.indexOf('+') < 8 ? olc.recoverNearest(codeOut, refLat, refLng) : codeOut;
        
        const decIn = olc.decode(fullIn);
        const decOut = olc.decode(fullOut);
        
        const lat1 = decIn.latitudeCenter;
        const lon1 = decIn.longitudeCenter;
        const lat2 = decOut.latitudeCenter;
        const lon2 = decOut.longitudeCenter;
        
        // Haversine formula
        const R = 6371000; // Radius of the Earth in meters
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                  Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                  Math.sin(dLon/2) * Math.sin(dLon/2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
        
        const distance = R * c;
        
        // Build descriptive tooltip
        let tooltip = '';
        if (isApprox) {
            tooltip = `${fallbackInfo} (Calculated Dist: ${(distance / 1000).toFixed(2)} km)`;
        } else {
            tooltip = `In/Out GPS distance calculated exactly from Plus Codes: ${(distance / 1000).toFixed(2)} km`;
        }
        
        return {
            distance,
            isApprox,
            tooltip
        };
    } catch (e) {
        console.error('Error decoding GPS Plus Codes:', e);
        return null;
    }
};

// ─── Main Component ────────────────────────────────────────────────────────────
export default function CcDefAnalysis({ schools = [], visits = [], jhpmsLab = [], edustat = [], startDate, endDate, ccNameMapping = {}, darkMode = false, onNavigateToSchool, manpower = [], edustatMaster = [], onDrillDown, visit360 = [], visitsChecklist = {}, onSaveChecklist }) {
    const [selectedCC, setSelectedCC] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [isMatrixExpanded, setIsMatrixExpanded] = useState(false);
    const [selectedAnalysisTab, setSelectedAnalysisTab] = useState('performance');
    const [selectedPreBriefUdise, setSelectedPreBriefUdise] = useState(null);
    const [expandedInsights, setExpandedInsights] = useState({});
    const [auditFilter, setAuditFilter] = useState('all');
    const [auditViewMode, setAuditViewMode] = useState('timeline');
    const [collapsedAuditDays, setCollapsedAuditDays] = useState({});
    const [expandedEduGapDays, setExpandedEduGapDays] = useState({});
    const toggleInsight = (id) => {
        setExpandedInsights(prev => ({ ...prev, [id]: !prev[id] }));
    };

    const handleExportDeviceSlumps = (slumps) => {
        if (!slumps || slumps.length === 0) return;
        const exportData = slumps.map((s, idx) => ({
            'Sl No': idx + 1,
            'UDISE Code': s.udise,
            'School Name': s.school_name,
            'Device Serial': s.serial,
            'Device Type': s.device_type,
            'CC Assigned': s.visitor_name,
            'Previous Period Hours': Number(s.prevHours.toFixed(1)),
            'Current Period Hours': Number(s.currHours.toFixed(1)),
            'Status': 'OFFLINE'
        }));
        exportToExcel(exportData, `Device_Sync_Slump_Alerts`);
    };

    // Build schools map once for O(1) lookups
    const schoolsMap = useMemo(() => {
        const map = {};
        schools.forEach(s => {
            const ud = String(s.udise_code || s.udise || '').trim();
            if (ud) {
                map[ud] = s;
                let clean = ud;
                if (clean.endsWith('.0')) clean = clean.substring(0, clean.length - 2);
                map[clean] = s;
            }
        });
        return map;
    }, [schools]);

    // Build JHPMS map by UDISE once
    const jhpmsByUdiseMap = useMemo(() => {
        const map = {};
        jhpmsLab.forEach(j => {
            const ud = String(j.udise || '').trim();
            if (ud) {
                if (!map[ud]) map[ud] = [];
                map[ud].push(j);
            }
        });
        return map;
    }, [jhpmsLab]);

    // Build EduStat map by UDISE once
    const edustatByUdiseMap = useMemo(() => {
        const map = {};
        edustat.forEach(e => {
            const ud = String(e.udise || '').trim();
            if (ud) {
                if (!map[ud]) map[ud] = [];
                map[ud].push(e);
            }
        });
        return map;
    }, [edustat]);

    // Build Manpower map by UDISE once
    const manpowerByUdiseMap = useMemo(() => {
        const map = {};
        manpower.forEach(m => {
            const ud = String(m.udise || '').trim();
            if (ud) {
                if (!map[ud]) map[ud] = [];
                map[ud].push(m);
            }
        });
        return map;
    }, [manpower]);


    // Map each UDISE to its first captured Plus Code for offline fallback
    const udiseToPlusCodeMap = useMemo(() => {
        const map = {};
        const olcRegex = /([2-9C-VX-Zc-vx-z]{2,8}\+[2-9C-VX-Zc-vx-z]{2,})/i;
        visit360.forEach(row => {
            const u = String(row.udise_code || '').trim();
            if (!u) return;
            if (!map[u]) {
                const inAddr = row.in_address || '';
                const outAddr = row.out_address || '';
                const inMatch = inAddr.match(olcRegex);
                const outMatch = outAddr.match(olcRegex);
                if (inMatch) map[u] = inMatch[1];
                else if (outMatch) map[u] = outMatch[1];
            }
        });
        return map;
    }, [visit360]);

    // ── Build unique CC list ──────────────────────────────────────────────────
    const ccList = useMemo(() => {
        const names = new Set();
        schools.forEach(s => { if (s.visitor_name && s.visitor_name.trim()) names.add(s.visitor_name.trim()); });
        visits.forEach(v => {
            const name = v.visitor_name || v.cc_name || v.def_name || '';
            if (name.trim()) names.add(name.trim());
        });
        return Array.from(names).sort();
    }, [schools, visits]);

    // Compute visit impact and outcomes for selected CC
    const visitOutcomes = useMemo(() => {
        if (!selectedCC) return [];
        
        // Filter visits for selected CC
        const ccVisits = visits.filter(v => {
            const name = v.visitor_name || v.cc_name || v.def_name || '';
            return name.trim().toLowerCase() === selectedCC.trim().toLowerCase();
        });

        return ccVisits.map(v => {
            const udise = String(v.udise_code || '').trim();
            const schoolObj = schoolsMap[udise];
            const vDate = parseDateLocal(v.visit_date);
            if (!vDate || isNaN(vDate.getTime())) return null;

            // Window: 10 days before and 10 days after (excluding visit date)
            const preStart = new Date(vDate.getTime() - 11 * 86400000);
            const preEnd = new Date(vDate.getTime() - 1 * 86400000);
            const postStart = new Date(vDate.getTime() + 1 * 86400000);
            const postEnd = new Date(vDate.getTime() + 11 * 86400000);

            // Helper to check if a date is within range
            const inRange = (dStr, start, end) => {
                const d = parseDateLocal(dStr);
                return d && d >= start && d <= end;
            };

            // 1. Edustat (Usage Hours & Sync Days)
            const schoolEdustat = edustatByUdiseMap[udise] || [];
            const preEdustat = schoolEdustat.filter(e => inRange(e.date, preStart, preEnd));
            const postEdustat = schoolEdustat.filter(e => inRange(e.date, postStart, postEnd));

            const preAvgHours = preEdustat.length > 0 ? preEdustat.reduce((sum, e) => sum + Number(e.hours || 0), 0) / 10 : 0;
            const postAvgHours = postEdustat.length > 0 ? postEdustat.reduce((sum, e) => sum + Number(e.hours || 0), 0) / 10 : 0;

            const preSyncDays = new Set(preEdustat.map(e => e.date)).size;
            const postSyncDays = new Set(postEdustat.map(e => e.date)).size;

            // 2. JHPMS (ICT & Smart Classes)
            const schoolJhpms = jhpmsByUdiseMap[udise] || [];
            const preJhpms = schoolJhpms.filter(j => inRange(j.date, preStart, preEnd));
            const postJhpms = schoolJhpms.filter(j => inRange(j.date, postStart, postEnd));

            const preIctClasses = preJhpms.filter(j => String(j.labType).toLowerCase().includes('ict')).length;
            const postIctClasses = postJhpms.filter(j => String(j.labType).toLowerCase().includes('ict')).length;
            const preAvgIct = preIctClasses / 10;
            const postAvgIct = postIctClasses / 10;

            const preSmartClasses = preJhpms.filter(j => String(j.labType).toLowerCase().includes('smart')).length;
            const postSmartClasses = postJhpms.filter(j => String(j.labType).toLowerCase().includes('smart')).length;
            const preAvgSmart = preSmartClasses / 10;
            const postAvgSmart = postSmartClasses / 10;

            // Edustat Master (inventory)
            const inventory = edustatMaster.filter(em => String(em.udise).trim() === udise);
            const totalDevices = inventory.length;
            const installedDevices = inventory.filter(em => String(em.installed).toLowerCase().includes('yes') || String(em.status).toLowerCase().includes('install')).length;

            const deltaHours = postAvgHours - preAvgHours;
            const deltaSync = postSyncDays - preSyncDays;
            const deltaIct = postAvgIct - preAvgIct;
            const deltaSmart = postAvgSmart - preAvgSmart;

            let impact = 'No Impact';
            let color = 'text-red-650 bg-red-50 dark:bg-red-950/20 border-red-200/50';
            if (deltaHours > 1.0 || deltaIct > 0.5 || deltaSync > 2) {
                impact = 'High Impact';
                color = 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/20 border-emerald-250';
            } else if (deltaHours > 0.1 || deltaIct > 0.1 || deltaSync > 0) {
                impact = 'Low Impact';
                color = 'text-amber-700 bg-amber-50 dark:bg-amber-950/20 border-amber-250';
            }

            return {
                visitDate: v.visit_date,
                visitType: v.visit_type,
                udise,
                schoolName: schoolObj?.school_name || 'Unknown School',
                preAvgHours,
                postAvgHours,
                preSyncDays,
                postSyncDays,
                preAvgIct,
                postAvgIct,
                preAvgSmart,
                postAvgSmart,
                totalDevices,
                installedDevices,
                deltaHours,
                deltaSync,
                deltaIct,
                deltaSmart,
                impact,
                color
            };
        }).filter(Boolean).sort((a, b) => new Date(b.visitDate) - new Date(a.visitDate));
    }, [selectedCC, visits, schoolsMap, edustatByUdiseMap, jhpmsByUdiseMap, edustatMaster]);

    // Compute leaderboard data for all CCs based on visit impact scores
    const leaderBoardData = useMemo(() => {
        const ccScores = {};

        schools.forEach(s => {
            const cc = String(s.visitor_name || '').trim();
            if (cc) {
                if (!ccScores[cc]) {
                    ccScores[cc] = { ccName: cc, syncGain: 0, classGain: 0, installCount: 0, visitCount: 0, totalImpact: 0 };
                }
            }
        });

        // Filter visits to selected date range to prevent extreme lag
        const start = startDate ? new Date(startDate) : null;
        const end = endDate ? new Date(endDate) : null;

        const periodVisits = visits.filter(v => {
            const d = parseDateLocal(v.visit_date);
            if (!d) return false;
            if (start && d < start) return false;
            if (end && d > end) return false;
            return true;
        });

        periodVisits.forEach(v => {
            const cc = String(v.visitor_name || '').trim();
            if (!cc || !ccScores[cc]) return;

            const udise = String(v.udise_code || '').trim();
            const vDate = parseDateLocal(v.visit_date);
            if (!vDate || isNaN(vDate.getTime())) return;

            ccScores[cc].visitCount++;

            const preStart = new Date(vDate.getTime() - 11 * 86400000);
            const preEnd = new Date(vDate.getTime() - 1 * 86400000);
            const postStart = new Date(vDate.getTime() + 1 * 86400000);
            const postEnd = new Date(vDate.getTime() + 11 * 86400000);

            const inRange = (dStr, startRange, endRange) => {
                const d = parseDateLocal(dStr);
                return d && d >= startRange && d <= endRange;
            };

            const schoolEdustat = edustatByUdiseMap[udise] || [];
            const preEdustat = schoolEdustat.filter(e => inRange(e.date, preStart, preEnd));
            const postEdustat = schoolEdustat.filter(e => inRange(e.date, postStart, postEnd));
            const preAvgHours = preEdustat.length > 0 ? preEdustat.reduce((sum, e) => sum + Number(e.hours || 0), 0) / 10 : 0;
            const postAvgHours = postEdustat.length > 0 ? postEdustat.reduce((sum, e) => sum + Number(e.hours || 0), 0) / 10 : 0;
            const deltaHours = postAvgHours - preAvgHours;

            const schoolJhpms = jhpmsByUdiseMap[udise] || [];
            const preJhpms = schoolJhpms.filter(j => inRange(j.date, preStart, preEnd));
            const postJhpms = schoolJhpms.filter(j => inRange(j.date, postStart, postEnd));
            const preClasses = preJhpms.length;
            const postClasses = postJhpms.length;
            const deltaClasses = (postClasses - preClasses) / 10;

            ccScores[cc].syncGain += Math.max(0, deltaHours);
            ccScores[cc].classGain += Math.max(0, deltaClasses);
        });

        return Object.values(ccScores).map(item => {
            const visitWeight = Math.min(20, item.visitCount * 2.5);
            const syncWeight = Math.min(40, (item.syncGain / (item.visitCount || 1)) * 15);
            const classWeight = Math.min(40, (item.classGain / (item.visitCount || 1)) * 20);
            const totalImpact = Math.round(visitWeight + syncWeight + classWeight);

            return {
                ...item,
                totalImpact: Math.min(100, totalImpact)
            };
        }).sort((a, b) => b.totalImpact - a.totalImpact);
    }, [schools, visits, edustatByUdiseMap, jhpmsByUdiseMap, startDate, endDate]);

    // Compute live warning alerts for the selected coordinator's schools
    const activeAlerts = useMemo(() => {
        if (!selectedCC) return [];
        
        const ccSchools = schools.filter(s => String(s.visitor_name || '').trim().toLowerCase() === selectedCC.trim().toLowerCase());
        const alertsList = [];

        ccSchools.forEach(sch => {
            const udise = String(sch.udise_code || '').trim();
            
            const schoolEdustat = edustatByUdiseMap[udise] || [];
            const sortedEdustat = [...schoolEdustat].sort((a, b) => new Date(b.date) - new Date(a.date));
            if (sortedEdustat.length > 0) {
                const lastDate = parseDateLocal(sortedEdustat[0].date);
                if (lastDate) {
                    const daysOffline = Math.floor((Date.now() - lastDate.getTime()) / 86400000);
                    if (daysOffline >= 3) {
                        alertsList.push({
                            type: 'danger',
                            title: 'Sync Drop Warning',
                            message: `School ${sch.school_name} (UDISE: ${udise}) has stopped syncing data since ${formatDate(sortedEdustat[0].date)} (${daysOffline} days offline).`
                        });
                    }
                }
            } else {
                alertsList.push({
                    type: 'danger',
                    title: 'No Data Synced',
                    message: `School ${sch.school_name} (UDISE: ${udise}) has never synced any Edustat logs. Installation checklist required.`
                });
            }

            const schoolJhpms = jhpmsByUdiseMap[udise] || [];
            const last7DaysJhpms = schoolJhpms.filter(j => {
                const jd = parseDateLocal(j.date);
                return jd && (Date.now() - jd.getTime()) <= 7 * 86400000;
            });
            const avgClasses = last7DaysJhpms.length / 7;
            if (avgClasses < 1.5 && schoolJhpms.length > 0) {
                alertsList.push({
                    type: 'warning',
                    title: 'Low Activity Alert',
                    message: `School ${sch.school_name} has a low daily class count average of ${avgClasses.toFixed(1)} classes/day over the last 7 days (Target is 3).`
                });
            }

            const inventory = edustatMaster.filter(em => String(em.udise).trim() === udise);
            const total = inventory.length;
            const installed = inventory.filter(em => String(em.installed).toLowerCase().includes('yes') || String(em.status).toLowerCase().includes('install')).length;
            if (total > installed) {
                alertsList.push({
                    type: 'warning',
                    title: 'Pending Installation',
                    message: `School ${sch.school_name} has ${total - installed} pending Edustat devices. Coordinator must install during next visit.`
                });
            }
        });

        return alertsList;
    }, [selectedCC, schools, edustatByUdiseMap, jhpmsByUdiseMap, edustatMaster]);

    const suggestions = useMemo(() => {
        if (!searchTerm || searchTerm.length < 1) return [];
        return ccList.filter(c => c.toLowerCase().includes(searchTerm.toLowerCase())).slice(0, 15);
    }, [ccList, searchTerm]);

    // ── Date bounds ──────────────────────────────────────────────────────────
    const startD = useMemo(() => parseDateLocal(startDate), [startDate]);
    const endD = useMemo(() => parseDateLocal(endDate), [endDate]);

    const inRange = (dateStr) => {
        const d = parseDateLocal(dateStr);
        if (!d) return false;
        if (startD && d < startD) return false;
        if (endD && d > endD) return false;
        return true;
    };



    // ── Profile computation ──────────────────────────────────────────────────
    const profile = useMemo(() => {
        if (!selectedCC) return null;

        // Assigned schools (mapped by visitor_name in school master)
        const assignedSchools = schools.filter(s => (s.visitor_name || '').trim() === selectedCC.trim());
        const assignedSchoolUdises = new Set(assignedSchools.map(s => String(s.udise_code || s.udise || '').trim()));

        // Date range days
        const rangeDays = startD && endD ? Math.max(1, Math.ceil((endD - startD) / 86400000) + 1) : 30;

        // Shift range back by rangeDays to find previous period range
        let prevStartD = null;
        let prevEndD = null;
        if (startD && endD) {
            prevEndD = new Date(startD);
            prevEndD.setDate(prevEndD.getDate() - 1);
            prevEndD.setHours(23, 59, 59, 999);

            prevStartD = new Date(prevEndD);
            prevStartD.setDate(prevStartD.getDate() - rangeDays + 1);
            prevStartD.setHours(0, 0, 0, 0);
        }

        const inPrevRange = (dateStr) => {
            const d = parseDateLocal(dateStr);
            if (!d || !prevStartD || !prevEndD) return false;
            if (d < prevStartD || d > prevEndD) return false;
            return true;
        };

        // All visits by this CC in date range
        const ccVisits = visits.filter(v => {
            const vName = (v.visitor_name || v.cc_name || v.def_name || '').trim();
            return vName === selectedCC.trim() && inRange(v.visit_date);
        });

        // Previous visits by this CC
        const prevCcVisits = visits.filter(v => {
            const vName = (v.visitor_name || v.cc_name || v.def_name || '').trim();
            return vName === selectedCC.trim() && inPrevRange(v.visit_date);
        });

        // Sort visits by date desc
        const sortedVisits = [...ccVisits].sort((a, b) => {
            const da = parseDateLocal(a.visit_date);
            const db = parseDateLocal(b.visit_date);
            return (db?.getTime() || 0) - (da?.getTime() || 0);
        });

        // School-level visit summary
        const visitsBySchool = {};
        ccVisits.forEach(v => {
            const ud = String(v.udise_code || v.udise || '').trim();
            if (!ud) return;
            if (!visitsBySchool[ud]) {
                visitsBySchool[ud] = { 
                    visits: [], 
                    lastDate: null,
                    uniqueDates: new Set()
                };
            }
            visitsBySchool[ud].visits.push(v);
            const d = parseDateLocal(v.visit_date);
            if (d) {
                visitsBySchool[ud].uniqueDates.add(toLocalYYYYMMDD(d));
            }
            if (d && (!visitsBySchool[ud].lastDate || d > parseDateLocal(visitsBySchool[ud].lastDate))) {
                visitsBySchool[ud].lastDate = v.visit_date;
            }
        });

        // Split unique day visit counts between assigned and other schools
        const assignedUniqueVisitSet = new Set();
        const otherUniqueVisitSet = new Set();
        
        ccVisits.forEach(v => {
            const ud = String(v.udise_code || v.udise || '').trim();
            const d = parseDateLocal(v.visit_date);
            if (ud && d) {
                const dateStr = toLocalYYYYMMDD(d);
                if (assignedSchoolUdises.has(ud)) {
                    assignedUniqueVisitSet.add(`${ud}_${dateStr}`);
                } else {
                    otherUniqueVisitSet.add(`${ud}_${dateStr}`);
                }
            }
        });

        const assignedVisitsCount = assignedUniqueVisitSet.size;
        const otherVisitsCount = otherUniqueVisitSet.size;
        const totalVisits = assignedVisitsCount + otherVisitsCount;

        // Split unique day visit counts for previous period
        const prevAssignedUniqueVisitSet = new Set();
        const prevOtherUniqueVisitSet = new Set();

        prevCcVisits.forEach(v => {
            const ud = String(v.udise_code || v.udise || '').trim();
            const d = parseDateLocal(v.visit_date);
            if (ud && d) {
                const dateStr = toLocalYYYYMMDD(d);
                if (assignedSchoolUdises.has(ud)) {
                    prevAssignedUniqueVisitSet.add(`${ud}_${dateStr}`);
                } else {
                    prevOtherUniqueVisitSet.add(`${ud}_${dateStr}`);
                }
            }
        });

        const prevAssignedVisitsCount = prevAssignedUniqueVisitSet.size;
        const prevOtherVisitsCount = prevOtherUniqueVisitSet.size;
        const prevTotalVisits = prevAssignedVisitsCount + prevOtherVisitsCount;

        // Assigned school coverage
        const visitedAssigned = assignedSchools.filter(s => visitsBySchool[String(s.udise_code || s.udise || '').trim()]);
        const coveragePct = assignedSchools.length > 0 ? Math.round((visitedAssigned.length / assignedSchools.length) * 100) : 0;

        // Unvisited assigned schools (overdue)
        const unvisited = assignedSchools.filter(s => !visitsBySchool[String(s.udise_code || s.udise || '').trim()]);

        // Repeat visits alert: schools visited 3+ times while others unvisited
        const repeatVisits = assignedSchools.filter(s => {
            const ud = String(s.udise_code || s.udise || '').trim();
            return visitsBySchool[ud] && visitsBySchool[ud].uniqueDates.size >= 3 && unvisited.length > 0;
        });

        // JHPMS data for CC's schools
        const ccUdises = new Set(assignedSchools.map(s => String(s.udise_code || s.udise || '').trim()));
        const ccJhpms = [];
        ccUdises.forEach(ud => {
            const list = jhpmsByUdiseMap[ud];
            if (list) {
                list.forEach(j => {
                    if (inRange(j.date)) {
                        ccJhpms.push(j);
                    }
                });
            }
        });
        const ccEdustat = [];
        ccUdises.forEach(ud => {
            const list = edustatByUdiseMap[ud];
            if (list) {
                list.forEach(e => {
                    if (inRange(e.date)) {
                        ccEdustat.push(e);
                    }
                });
            }
        });


        // JHPMS classes categorization
        let ictCount = 0;
        let theoryCount = 0;
        let practicalCount = 0;
        let smartCount = 0;
        let misCount = 0;

        ccJhpms.forEach(l => {
            const labType = String(l.labType || getVal(l, 'lab') || '').toUpperCase();
            const subject = String(l.subject || getVal(l, 'sub') || '').toUpperCase();
            const theoryPractical = String(l.theoryPractical || getVal(l, 'theoryPractical') || getVal(l, 'theory/practical') || getVal(l, 'theorypractical') || '').toUpperCase();

            if (subject.split(/[^A-Z0-9]+/).includes('MIS')) {
                misCount++;
            } else if (labType.includes('ICT') && subject.includes('COMPUTER')) {
                ictCount++;
                if (theoryPractical.includes('PRACTICAL')) {
                    practicalCount++;
                } else {
                    theoryCount++;
                }
            } else if (labType.includes('SMART')) {
                smartCount++;
            }
        });
        const totalJhpmsClasses = ictCount + smartCount;
        const totalEduHours = ccEdustat.reduce((s, e) => s + (parseFloat(e.hours) || 0), 0);

        // Previous Period Calculations
        const prevVisitsBySchool = {};
        prevCcVisits.forEach(v => {
            const ud = String(v.udise_code || v.udise || '').trim();
            if (!ud) return;
            if (!prevVisitsBySchool[ud]) {
                prevVisitsBySchool[ud] = { 
                    visits: [], 
                    lastDate: null,
                    uniqueDates: new Set()
                };
            }
            prevVisitsBySchool[ud].visits.push(v);
            const d = parseDateLocal(v.visit_date);
            if (d) {
                prevVisitsBySchool[ud].uniqueDates.add(toLocalYYYYMMDD(d));
            }
            if (d && (!prevVisitsBySchool[ud].lastDate || d > parseDateLocal(prevVisitsBySchool[ud].lastDate))) {
                prevVisitsBySchool[ud].lastDate = v.visit_date;
            }
        });
        const prevVisitedAssignedCount = assignedSchools.filter(s => prevVisitsBySchool[String(s.udise_code || s.udise || '').trim()]).length;
        const prevCoveragePct = assignedSchools.length > 0 ? Math.round((prevVisitedAssignedCount / assignedSchools.length) * 100) : 0;

        const prevCcJhpms = [];
        ccUdises.forEach(ud => {
            const list = jhpmsByUdiseMap[ud];
            if (list) {
                list.forEach(j => {
                    if (inPrevRange(j.date)) {
                        prevCcJhpms.push(j);
                    }
                });
            }
        });
        const prevCcEdustat = [];
        ccUdises.forEach(ud => {
            const list = edustatByUdiseMap[ud];
            if (list) {
                list.forEach(e => {
                    if (inPrevRange(e.date)) {
                        prevCcEdustat.push(e);
                    }
                });
            }
        });


        let prevIctCount = 0;
        let prevTheoryCount = 0;
        let prevPracticalCount = 0;
        let prevSmartCount = 0;
        let prevMisCount = 0;

        prevCcJhpms.forEach(l => {
            const labType = String(l.labType || getVal(l, 'lab') || '').toUpperCase();
            const subject = String(l.subject || getVal(l, 'sub') || '').toUpperCase();
            const theoryPractical = String(l.theoryPractical || getVal(l, 'theoryPractical') || getVal(l, 'theory/practical') || getVal(l, 'theorypractical') || '').toUpperCase();

            if (subject.split(/[^A-Z0-9]+/).includes('MIS')) {
                prevMisCount++;
            } else if (labType.includes('ICT') && subject.includes('COMPUTER')) {
                prevIctCount++;
                if (theoryPractical.includes('PRACTICAL')) {
                    prevPracticalCount++;
                } else {
                    prevTheoryCount++;
                }
            } else if (labType.includes('SMART')) {
                prevSmartCount++;
            }
        });
        const prevTotalJhpmsClasses = prevIctCount + prevSmartCount;
        const prevTotalEduHours = prevCcEdustat.reduce((s, e) => s + (parseFloat(e.hours) || 0), 0);

        // School-by-school JHPMS and EduStat counts (both periods)
        const jhpmsBySchool = {};
        ccJhpms.forEach(j => {
            const ud = String(j.udise || '').trim();
            if (!ud) return;
            jhpmsBySchool[ud] = (jhpmsBySchool[ud] || 0) + 1;
        });

        const prevJhpmsBySchool = {};
        prevCcJhpms.forEach(j => {
            const ud = String(j.udise || '').trim();
            if (!ud) return;
            prevJhpmsBySchool[ud] = (prevJhpmsBySchool[ud] || 0) + 1;
        });

        const edustatBySchool = {};
        ccEdustat.forEach(e => {
            const ud = String(e.udise || '').trim();
            if (!ud) return;
            edustatBySchool[ud] = (edustatBySchool[ud] || 0) + (parseFloat(e.hours) || 0);
        });

        const prevEdustatBySchool = {};
        prevCcEdustat.forEach(e => {
            const ud = String(e.udise || '').trim();
            if (!ud) return;
            prevEdustatBySchool[ud] = (prevEdustatBySchool[ud] || 0) + (parseFloat(e.hours) || 0);
        });

        // Visit frequency metrics
        const uniqueSchoolsVisited = Object.keys(visitsBySchool).length;
        const avgVisitsPerSchool = assignedSchools.length > 0 ? (assignedVisitsCount / assignedSchools.length).toFixed(1) : '0';

        // Count ICT and Smart visits separately
        let totalIctVisits = 0;
        let totalSmartVisits = 0;
        ccVisits.forEach(v => {
            const typeLower = String(v.visit_type || '').toLowerCase();
            if (typeLower.includes('ict')) totalIctVisits++;
            if (typeLower.includes('smart')) totalSmartVisits++;
        });

        // Manpower & CC Required/Working/Vacant Details
        let manpowerWorking = 0;
        assignedSchools.forEach(s => {
            const ud = String(s.udise_code || s.udise || '').trim();
            const schoolManpower = manpowerByUdiseMap[ud] || [];
            const working = schoolManpower.some(m => String(m.status).toUpperCase().trim() === 'WORKING');
            if (working) manpowerWorking++;
        });

        const manpowerRequired = assignedSchools.length;
        const manpowerVacant = Math.max(0, manpowerRequired - manpowerWorking);

        // EduStat Devices Install & Sync Details
        const ccSchoolDevices = edustatMaster.filter(d => {
            const ud = String(d.udise || d.udise_code || '').trim();
            return ccUdises.has(ud);
        });
        let devicesTotal = ccSchoolDevices.length;
        let devicesInstalled = 0;
        let devicesNotInstalled = 0;
        ccSchoolDevices.forEach(d => {
            const inst = String(d.installed || '').toUpperCase().trim();
            if (inst === 'YES') {
                devicesInstalled++;
            } else {
                devicesNotInstalled++;
            }
        });

        const serialHoursMap = {};
        ccEdustat.forEach(e => {
            const serial = String(e.serial || '').trim();
            const hours = parseFloat(e.hours) || 0;
            if (serial) {
                serialHoursMap[serial] = (serialHoursMap[serial] || 0) + hours;
            }
        });

        let devicesSynced = 0;
        let devicesNotSynced = 0;
        const installedDevicesList = ccSchoolDevices.filter(d => String(d.installed || '').toUpperCase().trim() === 'YES');
        installedDevicesList.forEach(d => {
            const serial = String(d.serial || '').trim();
            const hours = serialHoursMap[serial] || 0;
            if (hours > 0) {
                devicesSynced++;
            } else {
                devicesNotSynced++;
            }
        });

        // Date range days
        const avgVisitsPerWeek = ((totalVisits / rangeDays) * 7).toFixed(1);

        // Ranking among all CCs in same project - based on unique days visit count
        const allProjectCCs = [...new Set(schools.filter(s => {
            const proj = assignedSchools[0]?.project_name;
            return proj ? s.project_name === proj : true;
        }).map(s => (s.visitor_name || '').trim()).filter(Boolean))];

        // Build mapping of CC -> Set of UDISE codes for schools
        const ccToSchoolUdises = {};
        schools.forEach(s => {
            const cc = (s.visitor_name || '').trim();
            if (!cc) return;
            if (!ccToSchoolUdises[cc]) ccToSchoolUdises[cc] = new Set();
            ccToSchoolUdises[cc].add(String(s.udise_code || s.udise || '').trim());
        });

        // Build mapping of CC -> Set of school-date signatures (to count unique day visits)
        const ccToUniqueVisits = {};
        // Build mapping of CC -> Set of visited school UDISEs (to calculate coverage pct)
        const ccToVisitedSchoolUdises = {};

        visits.forEach(v => {
            const cc = (v.visitor_name || v.cc_name || '').trim();
            if (!cc) return;
            if (!inRange(v.visit_date)) return;

            const ud = String(v.udise_code || v.udise || '').trim();
            const d = parseDateLocal(v.visit_date);
            if (ud && d) {
                const dateStr = toLocalYYYYMMDD(d);
                if (!ccToUniqueVisits[cc]) ccToUniqueVisits[cc] = new Set();
                ccToUniqueVisits[cc].add(`${ud}_${dateStr}`);

                if (!ccToVisitedSchoolUdises[cc]) ccToVisitedSchoolUdises[cc] = new Set();
                ccToVisitedSchoolUdises[cc].add(ud);
            }
        });

        const ccRankData = allProjectCCs.map(cc => {
            const uniqueVisitsSet = ccToUniqueVisits[cc] || new Set();
            const ccV = uniqueVisitsSet.size;

            const ccSchoolUdises = ccToSchoolUdises[cc] || new Set();
            const ccSchoolsCount = ccSchoolUdises.size;

            // Coverage percentage (visited assigned schools / total assigned schools)
            const visitedUdisesSet = ccToVisitedSchoolUdises[cc] || new Set();
            let visitedAssignedCount = 0;
            ccSchoolUdises.forEach(ud => {
                if (visitedUdisesSet.has(ud)) visitedAssignedCount++;
            });

            const pct = ccSchoolsCount > 0 ? (visitedAssignedCount / ccSchoolsCount) * 100 : 0;
            return { cc, visits: ccV, assigned: ccSchoolsCount, pct: Math.min(100, pct) };
        }).sort((a, b) => b.pct - a.pct || b.visits - a.visits);

        const rankIndex = ccRankData.findIndex(r => r.cc === selectedCC);
        const rank = rankIndex + 1;
        const totalCCs = ccRankData.length;

        // Project avg visits
        const projectAvgVisits = ccRankData.length > 0 ? (ccRankData.reduce((s, r) => s + r.visits, 0) / ccRankData.length).toFixed(1) : 0;
        const projectAvgCoverage = ccRankData.length > 0 ? (ccRankData.reduce((s, r) => s + r.pct, 0) / ccRankData.length).toFixed(1) : 0;

        // Weekly trend - unique school-dates per week comparison (Current vs Previous period aligned)
        const getWeekIndex = (date, baseDate) => {
            if (!date || !baseDate) return 0;
            const diffTime = Math.abs(date.getTime() - baseDate.getTime());
            const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
            return Math.floor(diffDays / 7);
        };

        const currWeekVisits = {};
        const seenCurrSchoolDates = new Set();
        ccVisits.forEach(v => {
            const ud = String(v.udise_code || v.udise || '').trim();
            const d = parseDateLocal(v.visit_date);
            if (!d || !ud) return;
            const dateStr = toLocalYYYYMMDD(d);
            const signature = `${ud}_${dateStr}`;
            if (seenCurrSchoolDates.has(signature)) return;
            seenCurrSchoolDates.add(signature);

            const wIdx = getWeekIndex(d, startD);
            currWeekVisits[wIdx] = (currWeekVisits[wIdx] || 0) + 1;
        });

        const prevWeekVisits = {};
        const seenPrevSchoolDates = new Set();
        prevCcVisits.forEach(v => {
            const ud = String(v.udise_code || v.udise || '').trim();
            const d = parseDateLocal(v.visit_date);
            if (!d || !ud) return;
            const dateStr = toLocalYYYYMMDD(d);
            const signature = `${ud}_${dateStr}`;
            if (seenPrevSchoolDates.has(signature)) return;
            seenPrevSchoolDates.add(signature);

            const wIdx = getWeekIndex(d, prevStartD);
            prevWeekVisits[wIdx] = (prevWeekVisits[wIdx] || 0) + 1;
        });

        // Determine max weeks to render
        const maxWeeks = Math.max(
            Object.keys(currWeekVisits).length > 0 ? Math.max(...Object.keys(currWeekVisits).map(Number)) + 1 : 0,
            Object.keys(prevWeekVisits).length > 0 ? Math.max(...Object.keys(prevWeekVisits).map(Number)) + 1 : 0,
            4 // Minimum 4 weeks for nice chart rendering
        );

        const trendLabels = Array.from({ length: maxWeeks }, (_, i) => `Wk ${i + 1}`);
        const currTrendSeries = Array.from({ length: maxWeeks }, (_, i) => currWeekVisits[i] || 0);
        const prevTrendSeries = Array.from({ length: maxWeeks }, (_, i) => prevWeekVisits[i] || 0);

        // Top 3 priority schools (unvisited + overdue by most days based on last visit elsewhere)
        const prioritySchools = unvisited.slice(0, 5);

        // CC's last visit date
        const lastVisit = sortedVisits[0];
        const lastVisitDays = lastVisit ? getDaysSince(lastVisit.visit_date) : null;

        // Performance score (composite: coverage 40%, visit count 30%, jhpms 20%, edustat 10%)
        const scoreNorm = (val, max) => max > 0 ? Math.min(100, (val / max) * 100) : 0;
        const maxVisits = Math.max(...ccRankData.map(r => r.visits), 1);
        const compositeScore = Math.round(
            (coveragePct * 0.4) +
            (scoreNorm(totalVisits, maxVisits) * 0.35) +
            (scoreNorm(totalJhpmsClasses, Math.max(...(ccRankData.map(r => r.assigned * 15)), 1)) * 0.15) +
            (scoreNorm(totalEduHours, Math.max(...(ccRankData.map(r => r.assigned * 30)), 1)) * 0.1)
        );

        // Previous Period Performance score
        const maxVisitsPrev = Math.max(...ccRankData.map(r => r.visits), 1);
        const prevCompositeScore = Math.round(
            (prevCoveragePct * 0.4) +
            (scoreNorm(prevTotalVisits, maxVisitsPrev) * 0.35) +
            (scoreNorm(prevTotalJhpmsClasses, Math.max(...(ccRankData.map(r => r.assigned * 15)), 1)) * 0.15) +
            (scoreNorm(prevTotalEduHours, Math.max(...(ccRankData.map(r => r.assigned * 30)), 1)) * 0.1)
        );

        // ── Heuristics Engine / AI Insights (At least 10 custom metrics) ───────
        
        // 1. Visit Coverage Velocity
        const visitDelta = totalVisits - prevTotalVisits;
        let insight1Text = '';
        let insight1Type = 'info';
        if (visitDelta > 0) {
            const pct = prevTotalVisits > 0 ? ((visitDelta / prevTotalVisits) * 100).toFixed(1) : '100';
            insight1Text = `Field activity accelerated: CC conducted ${totalVisits} visits this period vs ${prevTotalVisits} last period (an increase of ${visitDelta} visits, +${pct}%).`;
            insight1Type = 'success';
        } else if (visitDelta < 0) {
            const pct = prevTotalVisits > 0 ? ((Math.abs(visitDelta) / prevTotalVisits) * 100).toFixed(1) : '100';
            insight1Text = `Field activity decelerated: CC conducted ${totalVisits} visits this period vs ${prevTotalVisits} last period (a drop of ${Math.abs(visitDelta)} visits, -${pct}%).`;
            insight1Type = 'warning';
        } else {
            insight1Text = `Field activity stayed completely stable at ${totalVisits} visits compared to the previous period.`;
            insight1Type = 'info';
        }

        // 2. Resource Allocation Skew (neglected vs over-visited)
        const overVisitedSchools = assignedSchools.filter(s => {
            const ud = String(s.udise_code || s.udise || '').trim();
            return visitsBySchool[ud] && visitsBySchool[ud].uniqueDates.size >= 3;
        });
        let insight2Text = '';
        let insight2Type = 'info';
        if (overVisitedSchools.length > 0 && unvisited.length > 0) {
            const schoolNamesWithVisits = overVisitedSchools.map(s => {
                const ud = String(s.udise_code || s.udise || '').trim();
                const visitCount = visitsBySchool[ud]?.uniqueDates.size || 0;
                return `${s.school_name} (${visitCount} visits)`;
            }).join(', ');
            insight2Text = `Resource skew detected: CC conducted multiple visits to ${schoolNamesWithVisits} while ${unvisited.length} assigned schools remain completely unvisited. Consider rebalancing weekly plans.`;
            insight2Type = 'warning';
        } else {
            insight2Text = `Visit distribution is balanced: No significant over-visiting of schools while leaving others neglected.`;
            insight2Type = 'success';
        }

        // 3. Drastic Decline in Class Delivery (JHPMS)
        const classDrops = [];
        assignedSchools.forEach(s => {
            const ud = String(s.udise_code || s.udise || '').trim();
            const currClasses = ccJhpms.filter(j => String(j.udise).trim() === ud).length;
            const prevClasses = (jhpmsByUdiseMap[ud] || []).filter(j => inPrevRange(j.date)).length;
            if (prevClasses >= 5 && currClasses < prevClasses && (currClasses / prevClasses) <= 0.6) {
                classDrops.push({ name: s.school_name, curr: currClasses, prev: prevClasses });
            }
        });
        let insight3Text = '';
        let insight3Type = 'info';
        if (classDrops.length > 0) {
            const listStr = classDrops.map(d => `${d.name} (fell to ${d.curr} from ${d.prev})`).join(', ');
            insight3Text = `Drastic class delivery drop: JHPMS classes at ${listStr} declined by over 40% compared to the previous period.`;
            insight3Type = 'error';
        } else {
            insight3Text = `Classroom instruction stability: No assigned schools registered a drastic drop (>40%) in JHPMS classes.`;
            insight3Type = 'success';
        }

        // 4. Outstanding Progress in Class Delivery
        const classRises = [];
        assignedSchools.forEach(s => {
            const ud = String(s.udise_code || s.udise || '').trim();
            const currClasses = ccJhpms.filter(j => String(j.udise).trim() === ud).length;
            const prevClasses = (jhpmsByUdiseMap[ud] || []).filter(j => inPrevRange(j.date)).length;
            if (currClasses >= 5 && currClasses > prevClasses && (prevClasses === 0 || (currClasses / prevClasses) >= 1.4)) {
                classRises.push({ name: s.school_name, curr: currClasses, prev: prevClasses });
            }
        });

        let insight4Text = '';
        let insight4Type = 'info';
        if (classRises.length > 0) {
            const listStr = classRises.map(r => `${r.name} (rose to ${r.curr} from ${r.prev})`).join(', ');
            insight4Text = `Outstanding class delivery growth: JHPMS classes at ${listStr} surged by over 40% compared to the previous period.`;
            insight4Type = 'success';
        } else {
            insight4Text = `Steady instruction delivery: Class counts are stable without any rapid increases or spikes.`;
            insight4Type = 'info';
        }

        // 5. Cross-Project Scope Involvement
        const otherProjectUniqueVisits = new Set();
        const otherProjectVisits = ccVisits.filter(v => {
            const ud = String(v.udise_code || v.udise || '').trim();
            const matchedSchool = schoolsMap[ud];
            if (!matchedSchool) return false;
            const primaryProj = assignedSchools[0]?.project_name;
            const isOtherProj = primaryProj && matchedSchool.project_name && matchedSchool.project_name.toLowerCase() !== primaryProj.toLowerCase();
            if (isOtherProj) {
                const d = parseDateLocal(v.visit_date);
                if (d) {
                    const dateStr = toLocalYYYYMMDD(d);
                    otherProjectUniqueVisits.add(`${ud}_${dateStr}`);
                }
            }
            return isOtherProj;
        });
        const otherProjectVisitsCount = otherProjectUniqueVisits.size;
        let insight5Text = '';
        let insight5Type = 'info';
        if (otherProjectVisitsCount > 0) {
            const projects = Array.from(new Set(otherProjectVisits.map(v => {
                const ud = String(v.udise_code || v.udise || '').trim();
                return schoolsMap[ud]?.project_name || 'Other';
            })));
            insight5Text = `Cross-project collaboration: CC performed ${otherProjectVisitsCount} visits to schools in external projects (${projects.join(', ')}), demonstrating support beyond primary assigned zone.`;
            insight5Type = 'info';
        } else {
            insight5Text = `Focused project alignment: 100% of CC visits were confined within their assigned primary project boundaries.`;
            insight5Type = 'success';
        }

        // 6. Digital Device Sync Slump
        const deviceSlumps = [];
        installedDevicesList.forEach(d => {
            const serial = String(d.serial || '').trim();
            const currHours = serialHoursMap[serial] || 0;
            const prevHours = prevCcEdustat.filter(e => String(e.serial).trim() === serial).reduce((acc, curr) => acc + (parseFloat(curr.hours) || 0), 0);
            if (prevHours > 10 && currHours === 0) {
                const sch = schoolsMap[String(d.udise).trim()];
                deviceSlumps.push({
                    school_name: sch ? sch.school_name : (d.school_name || 'School ' + d.udise),
                    udise: String(d.udise).trim(),
                    serial: serial,
                    prevHours: prevHours,
                    currHours: currHours,
                    device_type: d.device || 'N/A',
                    visitor_name: sch ? sch.visitor_name : 'N/A'
                });
            }
        });
        let insight6Text = '';
        let insight6Type = 'info';
        if (deviceSlumps.length > 0) {
            insight6Text = `Device sync alerts: EduStat devices at ${deviceSlumps.map(s => s.school_name).join(', ')} went completely offline (0 hours logged) after active syncing in the previous period.`;
            insight6Type = 'error';
        } else {
            insight6Text = `Stable device syncing: No previously active digital devices dropped to zero activity in this period.`;
            insight6Type = 'success';
        }

        // 7. Manpower Vacancy Correlation
        let vacantClassCount = 0;
        let workingClassCount = 0;
        let vacantSyncHours = 0;
        let workingSyncHours = 0;
        let vacantCount = 0;
        let workingCount = 0;

        assignedSchools.forEach(s => {
            const ud = String(s.udise_code || s.udise || '').trim();
            const schoolManpower = manpower.filter(m => String(m.udise).trim() === ud);
            const working = schoolManpower.some(m => String(m.status).toUpperCase().trim() === 'WORKING');
            const classes = ccJhpms.filter(j => String(j.udise).trim() === ud).length;
            const sync = ccEdustat.filter(e => String(e.udise).trim() === ud).reduce((acc, curr) => acc + (parseFloat(curr.hours) || 0), 0);
            if (working) {
                workingClassCount += classes;
                workingSyncHours += sync;
                workingCount++;
            } else {
                vacantClassCount += classes;
                vacantSyncHours += sync;
                vacantCount++;
            }
        });

        const avgWorkingClass = workingCount > 0 ? (workingClassCount / workingCount) : 0;
        const avgVacantClass = vacantCount > 0 ? (vacantClassCount / vacantCount) : 0;

        let insight7Text = '';
        let insight7Type = 'info';
        if (vacantCount > 0 && avgWorkingClass > avgVacantClass * 1.5) {
            insight7Text = `Manpower vacancy impact: Schools with working instructors averaged ${avgWorkingClass.toFixed(1)} classes, compared to only ${avgVacantClass.toFixed(1)} classes in vacant schools (an impact gap of ${Math.round((avgWorkingClass - avgVacantClass) / (avgWorkingClass || 1) * 100)}%).`;
            insight7Type = 'warning';
        } else {
            insight7Text = `Manpower status is not limiting performance: Vacant schools are maintaining classroom instruction levels close to working ones.`;
            insight7Type = 'success';
        }

        // 8. Field Activity Inactivity Gap
        let maxGapDays = 0;
        let maxGapStart = null;
        let maxGapEnd = null;
        if (sortedVisits.length > 1) {
            const chronVisits = [...sortedVisits].sort((a, b) => {
                const da = parseDateLocal(a.visit_date);
                const db = parseDateLocal(b.visit_date);
                return (da?.getTime() || 0) - (db?.getTime() || 0);
            });
            for (let i = 0; i < chronVisits.length - 1; i++) {
                const d1 = parseDateLocal(chronVisits[i].visit_date);
                const d2 = parseDateLocal(chronVisits[i+1].visit_date);
                if (d1 && d2) {
                    const gap = Math.floor((d2.getTime() - d1.getTime()) / (86400000)) - 1;
                    if (gap > maxGapDays) {
                        maxGapDays = gap;
                        maxGapStart = chronVisits[i].visit_date;
                        maxGapEnd = chronVisits[i+1].visit_date;
                    }
                }
            }
        }

        let gapStartStr = '';
        let gapEndStr = '';
        let gapPeriodText = '';
        if (maxGapDays > 0 && maxGapStart && maxGapEnd) {
            const dStart = parseDateLocal(maxGapStart);
            if (dStart) {
                dStart.setDate(dStart.getDate() + 1);
                gapStartStr = toLocalYYYYMMDD(dStart);
            }

            const dEnd = parseDateLocal(maxGapEnd);
            if (dEnd) {
                dEnd.setDate(dEnd.getDate() - 1);
                gapEndStr = toLocalYYYYMMDD(dEnd);
            }

            if (maxGapDays === 1) {
                gapPeriodText = ` (on ${formatDate(gapStartStr)})`;
            } else {
                gapPeriodText = ` (from ${formatDate(gapStartStr)} to ${formatDate(gapEndStr)})`;
            }
        }

        let insight8Text = '';
        let insight8Type = 'info';
        if (maxGapDays >= 7) {
            insight8Text = `Field inactivity gap: CC had a consecutive block of ${maxGapDays} days without logging any school visits${gapPeriodText}. Ensure visit schedules are consistent.`;
            insight8Type = 'warning';
        } else {
            insight8Text = `Consistent field coverage: Maximum consecutive gap between school visits was only ${maxGapDays} days${gapPeriodText}, showing high frequency.`;
            insight8Type = 'success';
        }

        // 9. External vs. Internal Effort Bias
        const otherVisitsPct = totalVisits > 0 ? Math.round((otherVisitsCount / totalVisits) * 100) : 0;
        let insight9Text = '';
        let insight9Type = 'info';
        if (otherVisitsPct >= 30) {
            insight9Text = `High external effort bias: ${otherVisitsPct}% of CC visits (${otherVisitsCount} visits) were to unassigned schools. Focus on completing assigned coverage first.`;
            insight9Type = 'warning';
        } else {
            insight9Text = `Targeted focus: CC dedicated ${100 - otherVisitsPct}% of their visits to assigned schools.`;
            insight9Type = 'success';
        }

        // 10. Administrative/MIS Duty Overhead Warning
        const misPct = totalJhpmsClasses > 0 ? Math.round((misCount / (totalJhpmsClasses + misCount)) * 100) : 0;
        let insight10Text = '';
        let insight10Type = 'info';
        if (misPct >= 30) {
            insight10Text = `Admin Overhead Alert: MIS entries make up ${misPct}% of CC's classroom records, indicating a heavy administrative workload at the cost of computer lab delivery.`;
            insight10Type = 'warning';
        } else {
            insight10Text = `Balanced admin ratio: MIS entries make up only ${misPct}% of school logs. ICT Instructor is primarily used for classroom teaching.`;
            insight10Type = 'success';
        }

        const aiInsights = [
            {
                id: 1,
                title: 'Visit Coverage Velocity',
                type: insight1Type,
                summary: visitDelta > 0 
                    ? `Field activity accelerated: CC conducted ${totalVisits} visits this period vs ${prevTotalVisits} last period (an increase of ${visitDelta} visits, +${prevTotalVisits > 0 ? Math.round((visitDelta / prevTotalVisits) * 100) : 100}%).`
                    : visitDelta < 0
                    ? `Field activity decelerated: CC conducted ${totalVisits} visits this period vs ${prevTotalVisits} last period (a drop of ${Math.abs(visitDelta)} visits, -${prevTotalVisits > 0 ? Math.round((Math.abs(visitDelta) / prevTotalVisits) * 100) : 100}%).`
                    : `Consistent field activity: CC conducted exactly ${totalVisits} visits in both periods.`,
                details: [
                    `Current period: ${totalVisits} visits`,
                    `Previous period: ${prevTotalVisits} visits`,
                    `Net difference: ${visitDelta > 0 ? '+' : ''}${visitDelta} visits`
                ]
            },
            {
                id: 2,
                title: 'Resource Allocation Skew',
                type: insight2Type,
                summary: overVisitedSchools.length > 0 && unvisited.length > 0
                    ? `Resource skew detected: CC visited ${overVisitedSchools.length} schools multiple times (3+) while ${unvisited.length} assigned schools remain unvisited.`
                    : `Visit distribution is balanced: No significant over-visiting of schools while leaving others neglected.`,
                details: [
                    ...(overVisitedSchools.length > 0 ? ['Overvisited Schools (3+ visits):'] : []),
                    ...overVisitedSchools.map(s => {
                        const ud = String(s.udise_code || s.udise || '').trim();
                        const visitCount = visitsBySchool[ud]?.uniqueDates.size || 0;
                        return `• ${s.school_name} (${visitCount} visits)`;
                    }),
                    ...(unvisited.length > 0 ? ['Neglected/Unvisited Assigned Schools:'] : []),
                    ...unvisited.map(s => `• ${s.school_name} (0 visits in period)`)
                ]
            },
            {
                id: 3,
                title: 'JHPMS Classroom Delivery Drop',
                type: insight3Type,
                summary: classDrops.length > 0
                    ? `Drastic class delivery drop: JHPMS classes at ${classDrops.length} assigned schools declined by over 40% compared to the previous period.`
                    : `Classroom instruction stability: No assigned schools registered a drastic drop (>40%) in JHPMS classes.`,
                details: classDrops.map(d => `• ${d.name}: JHPMS classes fell to ${d.curr} (was ${d.prev} in previous period)`)
            },
            {
                id: 4,
                title: 'JHPMS Classroom Delivery Growth',
                type: insight4Type,
                summary: classRises.length > 0
                    ? `Outstanding class delivery growth: JHPMS classes at ${classRises.length} schools surged by over 40% compared to the previous period.`
                    : `Steady instruction delivery: Class counts are stable without any rapid increases or spikes.`,
                details: classRises.map(r => `• ${r.name}: JHPMS classes rose to ${r.curr} (was ${r.prev} in previous period)`)
            },
            {
                id: 5,
                title: 'Cross-Project Activity',
                type: insight5Type,
                summary: otherProjectVisitsCount > 0
                    ? `Cross-project collaboration: CC performed ${otherProjectVisitsCount} visits to schools in external projects.`
                    : `Focused project alignment: 100% of CC visits were confined within their assigned primary project boundaries.`,
                details: otherProjectVisitsCount > 0 ? [
                    'External Project School Visits:',
                    ...Array.from(new Set(otherProjectVisits.map(v => {
                        const ud = String(v.udise_code || v.udise || '').trim();
                        const sch = schoolsMap[ud];
                        return `• ${sch ? sch.school_name : ud} (${sch?.project_name || 'External'} project)`;
                    })))
                ] : []
            },
            {
                id: 6,
                title: 'Device Sync Status',
                type: insight6Type,
                summary: deviceSlumps.length > 0
                    ? `Device sync alerts: EduStat devices at ${deviceSlumps.length} schools went completely offline (0 hours logged) after active syncing in the previous period.`
                    : `Stable device syncing: No previously active digital devices dropped to zero activity in this period.`,
                details: deviceSlumps.map(s => `• ${s.school_name}: Device went offline (0 hours logged this period vs ${s.prevHours.toFixed(1)} hours in previous period)`),
                rawDetails: deviceSlumps
            },
            {
                id: 7,
                title: 'Manpower Vacancy Correlation',
                type: insight7Type,
                summary: vacantCount > 0 && avgWorkingClass > avgVacantClass * 1.5
                    ? `Manpower vacancy impact: Schools with working instructors averaged ${avgWorkingClass.toFixed(1)} classes, compared to only ${avgVacantClass.toFixed(1)} classes in vacant schools.`
                    : `Manpower status is not limiting performance: Vacant schools are maintaining classroom instruction levels close to working ones.`,
                details: [
                    `• Working Schools Count: ${workingCount}`,
                    `• Vacant Schools Count: ${vacantCount}`,
                    `• Working Schools Class Average: ${avgWorkingClass.toFixed(1)} classes`,
                    `• Vacant Schools Class Average: ${avgVacantClass.toFixed(1)} classes`,
                    `• Working Schools EduStat Hours Average: ${workingCount > 0 ? (workingSyncHours / workingCount).toFixed(1) : 0} hours`,
                    `• Vacant Schools EduStat Hours Average: ${vacantCount > 0 ? (vacantSyncHours / vacantCount).toFixed(1) : 0} hours`
                ]
            },
            {
                id: 8,
                title: 'Field Activity Inactivity Gap',
                type: insight8Type,
                summary: maxGapDays >= 7
                    ? `Field inactivity gap: CC had a consecutive block of ${maxGapDays} days without logging any school visits${gapPeriodText}.`
                    : `Consistent field coverage: Maximum consecutive gap between school visits was only ${maxGapDays} days${gapPeriodText}.`,
                details: maxGapDays > 0 && gapStartStr && gapEndStr ? [
                    `• Maximum inactivity gap: ${maxGapDays} consecutive days`,
                    `• Gap Period: ${maxGapDays === 1 ? `On ${formatDate(gapStartStr)}` : `From ${formatDate(gapStartStr)} to ${formatDate(gapEndStr)}`}`
                ] : [
                    `• Maximum inactivity gap: ${maxGapDays} consecutive days`
                ]
            },
            {
                id: 9,
                title: 'External vs. Internal Effort',
                type: insight9Type,
                summary: otherVisitsPct >= 30
                    ? `High external effort bias: ${otherVisitsPct}% of CC visits (${otherVisitsCount} visits) were to unassigned schools.`
                    : `Targeted focus: CC dedicated ${100 - otherVisitsPct}% of their visits to assigned schools.`,
                details: [
                    `• Total visits logged: ${totalVisits}`,
                    `• Assigned schools visits: ${assignedVisitsCount} visits (${100 - otherVisitsPct}%)`,
                    `• Unassigned/Other schools visits: ${otherVisitsCount} visits (${otherVisitsPct}%)`
                ]
            },
            {
                id: 10,
                title: 'Admin / MIS Duty Ratio',
                type: insight10Type,
                summary: misPct >= 30
                    ? `Admin Overhead Alert: MIS entries make up ${misPct}% of CC's classroom records.`
                    : `Balanced admin ratio: MIS entries make up only ${misPct}% of school logs.`,
                details: [
                    `• MIS / Non-teaching entries: ${misCount} (${misPct}% of total)`,
                    `• Regular classroom teaching: ${totalJhpmsClasses} classes (${100 - misPct}%)`
                ]
            }
        ];

        return {
            assignedSchools, ccVisits: sortedVisits, visitsBySchool,
            prevVisitsBySchool, jhpmsBySchool, prevJhpmsBySchool,
            edustatBySchool, prevEdustatBySchool,
            visitedAssigned, unvisited, repeatVisits,
            coveragePct, totalVisits, uniqueSchoolsVisited, avgVisitsPerSchool,
            avgVisitsPerWeek, totalJhpmsClasses, totalEduHours,
            rank, totalCCs, projectAvgVisits, projectAvgCoverage,
            trendSeries: currTrendSeries,
            currTrendSeries,
            prevTrendSeries,
            trendLabels, prioritySchools, lastVisit,
            lastVisitDays, compositeScore, ccRankData: ccRankData.slice(0, 10),
            totalIctVisits, totalSmartVisits,
            
            // Previous Period variables
            prevTotalVisits,
            prevCoveragePct,
            prevVisitedAssignedCount,
            prevTotalJhpmsClasses,
            prevTotalEduHours,
            prevCompositeScore,
            aiInsights,
            
            // New KPI values
            assignedSchoolUdises,
            assignedVisitsCount,
            otherVisitsCount,
            manpowerRequired,
            manpowerWorking,
            manpowerVacant,
            theoryCount,
            practicalCount,
            smartCount,
            misCount,
            devicesTotal,
            devicesInstalled,
            devicesNotInstalled,
            devicesSynced,
            devicesNotSynced,
            ccSchoolDevices,
            ccEdustat
        };
    }, [selectedCC, schools, visits, jhpmsLab, edustat, startD, endD, manpower, edustatMaster, jhpmsByUdiseMap, edustatByUdiseMap, manpowerByUdiseMap]);

    // Helper to normalize CC names for comparison
    const cleanName = (n) => String(n || '').trim().toLowerCase();

    // Group Visit 360 records by date
    const cc360RecordsByDate = useMemo(() => {
        const map = {};
        if (!selectedCC || !visit360 || visit360.length === 0) return map;
        
        const filtered = visit360.filter(row => {
            const matchName = cleanName(row.staff_name) === cleanName(selectedCC);
            const matchDate = row.visit_date && row.visit_date >= startDate && row.visit_date <= endDate;
            return matchName && matchDate;
        });

        filtered.forEach(row => {
            const d = row.visit_date;
            if (!map[d]) map[d] = [];
            map[d].push(row);
        });
        return map;
    }, [visit360, selectedCC, startDate, endDate]);

    // Group portal visits by date
    const portalVisitsByDate = useMemo(() => {
        const map = {};
        if (!profile || !profile.ccVisits) return map;
        profile.ccVisits.forEach(v => {
            const d = String(v.visit_date || '').split('T')[0];
            if (d) {
                if (!map[d]) map[d] = [];
                map[d].push(v);
            }
        });
        return map;
    }, [profile]);

    // Sorted activity dates
    const sortedActivityDates = useMemo(() => {
        const dates = new Set([
            ...Object.keys(cc360RecordsByDate),
            ...Object.keys(portalVisitsByDate)
        ]);
        return Array.from(dates).sort().reverse();
    }, [cc360RecordsByDate, portalVisitsByDate]);

    // Full Visit 360 + Portal Submit + JHPMS/EduStat Audit Statistics & Paired Day Breakdowns
    const visit360Audit = useMemo(() => {
        return computeVisit360FullAudit({
            cc360RecordsByDate,
            portalVisitsByDate,
            assignedSchoolUdises: profile?.assignedSchoolUdises || new Set(),
            jhpmsByUdiseMap,
            edustatByUdiseMap,
            startDate,
            endDate,
            udiseToPlusCodeMap,
            schoolsMap,
            calculateAddressDistanceMeters,
        });
    }, [
        cc360RecordsByDate,
        portalVisitsByDate,
        profile,
        jhpmsByUdiseMap,
        edustatByUdiseMap,
        startDate,
        endDate,
        udiseToPlusCodeMap,
        schoolsMap,
    ]);

    const trackingStats = visit360Audit.summary;

    const peerBenchmark = useMemo(() => {
        return computeVisit360PeerBenchmark({
            visit360,
            startDate,
            endDate,
            selectedCC,
            ccNameMapping,
        });
    }, [visit360, startDate, endDate, selectedCC, ccNameMapping]);

    const filteredAuditDays = useMemo(() => {
        const list = visit360Audit.dayAudits || [];
        if (auditFilter === 'all') return list;
        if (auditFilter === 'mismatch') return list.filter(d => d.flags.hasMismatch);
        if (auditFilter === 'jhpms_visit_no_360') return list.filter(d => d.flags.hasJhpmsVisitNo360);
        if (auditFilter === 'late_submit') return list.filter(d => d.flags.hasLateSubmit);
        if (auditFilter === 'over_1km') return list.filter(d => d.flags.hasOver1Km);
        if (auditFilter === 'auto_out') return list.filter(d => d.flags.hasAutoOut);
        if (auditFilter === 'below_4hr') return list.filter(d => d.flags.isBelow4HrDay);
        if (auditFilter === 'below_4hr_working') return list.filter(d => d.flags.isBelow4HrWorkingDay);
        if (auditFilter === 'late_first_in') return list.filter(d => d.flags.isLateFirstIn);
        if (auditFilter === 'no_visit_after_1pm') return list.filter(d => d.flags.isNoVisitAfter1Pm);
        if (auditFilter === 'other_visits') return list.filter(d => d.flags.hasOtherVisits);
        if (auditFilter === 'jhpms_no_edu') return list.filter(d => d.flags.hasJhpmsEduGap);
        return list;
    }, [visit360Audit, auditFilter]);

    const handleExportVisit360Audit = () => {
        const rows = visit360Audit.exceptionRows.map((r, idx) => ({
            'Sl No': idx + 1,
            'Date': formatDate(r.date),
            'CC / DEF': selectedCC,
            'School Name': r.schoolName,
            'UDISE': r.udise,
            'Audit Finding': r.category,
            'Details': r.detail,
        }));
        if (!rows.length) {
            alert('No audit exceptions found for the selected CC & date range.');
            return;
        }
        exportToExcel(rows, `Visit360_Compliance_Audit_${selectedCC.replace(/[^a-zA-Z0-9]+/g, '_')}`);
    };

    // Simple helper to format HH:MM:SS to HH:MM AM/PM
    const formatTimeAMPM = (timeStr) => {
        if (!timeStr) return '-';
        const parts = timeStr.split(':');
        if (parts.length < 2) return timeStr;
        let hrs = parseInt(parts[0], 10);
        const mins = String(parts[1]).padStart(2, '0');
        const ampm = hrs >= 12 ? 'PM' : 'AM';
        hrs = hrs % 12;
        hrs = hrs ? hrs : 12;
        return `${String(hrs).padStart(2, '0')}:${mins} ${ampm}`;
    };

    // ── Chart Options ────────────────────────────────────────────────────────
    const trendChartOptions = useMemo(() => ({
        chart: { type: 'area', toolbar: { show: false }, background: 'transparent', sparkline: { enabled: false } },
        stroke: { curve: 'smooth', width: 2.5 },
        fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.02, stops: [0, 90, 100] } },
        colors: ['#0d9488', '#64748b'],
        xaxis: { categories: profile?.trendLabels || [], labels: { style: { colors: darkMode ? '#94a3b8' : '#6b7280', fontSize: '10px' } }, axisBorder: { show: false }, axisTicks: { show: false } },
        yaxis: { labels: { style: { colors: darkMode ? '#94a3b8' : '#6b7280', fontSize: '10px' } }, tickAmount: 4 },
        grid: { borderColor: darkMode ? '#1e293b' : '#f1f5f9', strokeDashArray: 3 },
        tooltip: { theme: darkMode ? 'dark' : 'light', y: { formatter: v => `${v} visits` } },
        dataLabels: { enabled: false },
        legend: { show: true, position: 'top', horizontalAlign: 'right', labels: { colors: darkMode ? '#94a3b8' : '#64748b' } }
    }), [profile, darkMode]);

    // ── Rank bar chart ────────────────────────────────────────────────────────
    const rankChartOptions = useMemo(() => ({
        chart: { type: 'bar', toolbar: { show: false }, background: 'transparent' },
        plotOptions: { bar: { horizontal: true, barHeight: '65%', borderRadius: 4 } },
        colors: profile?.ccRankData?.map(r => r.cc === selectedCC ? '#0d9488' : (darkMode ? '#334155' : '#e2e8f0')) || ['#0d9488'],
        xaxis: { 
            categories: profile?.ccRankData?.map(r => r.cc) || [],
            labels: { style: { colors: darkMode ? '#94a3b8' : '#6b7280', fontSize: '10px' } } 
        },
        yaxis: { labels: { style: { colors: darkMode ? '#94a3b8' : '#6b7280', fontSize: '10px', fontWeight: 600 }, maxWidth: 140 } },
        grid: { borderColor: darkMode ? '#1e293b' : '#f1f5f9', xaxis: { lines: { show: true } }, yaxis: { lines: { show: false } } },
        dataLabels: { enabled: true, style: { fontSize: '10px', fontWeight: 700, colors: [darkMode ? '#f1f5f9' : '#1e293b'] }, formatter: v => `${v}` },
        tooltip: { theme: darkMode ? 'dark' : 'light', y: { formatter: v => `${v} visits` } },
    }), [profile, darkMode, selectedCC]);

    // ─── Drill down handlers ──────────────────────────────────────────────────
    const getCombinedVisitType = (logs) => {
        const types = logs.map(l => String(l.visit_type || '').toUpperCase());
        const hasIct = types.some(t => t.includes('ICT'));
        const hasSmart = types.some(t => t.includes('SMART'));
        if (hasIct && hasSmart) return "ICT+Smart";
        if (hasIct) return "ICT";
        if (hasSmart) return "Smart";
        const uniqueTypes = Array.from(new Set(logs.map(l => String(l.visit_type || '').trim()).filter(Boolean)));
        return uniqueTypes.join(' + ') || 'N/A';
    };

    const handleTotalVisitsDrillDown = () => {
        if (!profile || !profile.ccVisits || !onDrillDown) return;
        
        // Group by (udise, date)
        const grouped = {};
        profile.ccVisits.forEach(v => {
            const udise = String(v.udise_code || v.udise || '').trim();
            const d = parseDateLocal(v.visit_date);
            if (!udise || !d) return;
            const dateStr = toLocalYYYYMMDD(d);
            const key = `${udise}_${dateStr}`;
            if (!grouped[key]) {
                grouped[key] = {
                    udise,
                    date: v.visit_date,
                    dateObj: d,
                    logs: []
                };
            }
            grouped[key].logs.push(v);
        });

        const sortedGroups = Object.values(grouped).sort((a, b) => b.dateObj - a.dateObj);

        const drillData = sortedGroups.map((g, idx) => {
            const school = schoolsMap[g.udise];
            const isAssigned = profile.assignedSchoolUdises.has(g.udise);
            const combinedType = getCombinedVisitType(g.logs);
            const remarksList = g.logs.map(l => String(l.remarks || '').trim()).filter(Boolean);
            const combinedRemarks = remarksList.join(' | ') || '—';
            
            return {
                "Sl No": idx + 1,
                "School Name": school?.school_name || "Unknown School",
                "UDISE": g.udise,
                "District": school?.district_name || "N/A",
                "Project Name": school?.project_name || "N/A",
                "Assigned CC/DEF": school?.visitor_name || "N/A",
                "Date": formatDate(g.date),
                "Visit Type": combinedType,
                "Assignment": isAssigned ? "Assigned School" : "Other School",
                "Remarks": combinedRemarks
            };
        });
        onDrillDown(`All CC Visits - ${selectedCC}`, drillData);
    };

    const handleOtherVisitsDrillDown = () => {
        if (!profile || !profile.ccVisits || !onDrillDown) return;
        const otherVisits = profile.ccVisits.filter(v => !profile.assignedSchoolUdises.has(String(v.udise_code || v.udise || '').trim()));
        
        // Group by (udise, date)
        const grouped = {};
        otherVisits.forEach(v => {
            const udise = String(v.udise_code || v.udise || '').trim();
            const d = parseDateLocal(v.visit_date);
            if (!udise || !d) return;
            const dateStr = toLocalYYYYMMDD(d);
            const key = `${udise}_${dateStr}`;
            if (!grouped[key]) {
                grouped[key] = {
                    udise,
                    date: v.visit_date,
                    dateObj: d,
                    logs: []
                };
            }
            grouped[key].logs.push(v);
        });

        const sortedGroups = Object.values(grouped).sort((a, b) => b.dateObj - a.dateObj);

        const drillData = sortedGroups.map((g, idx) => {
            const school = schoolsMap[g.udise];
            const combinedType = getCombinedVisitType(g.logs);
            const remarksList = g.logs.map(l => String(l.remarks || '').trim()).filter(Boolean);
            const combinedRemarks = remarksList.join(' | ') || '—';
            
            return {
                "Sl No": idx + 1,
                "School Name": school?.school_name || "Unknown School",
                "UDISE": g.udise,
                "District": school?.district_name || "N/A",
                "Project Name": school?.project_name || "N/A",
                "Assigned CC/DEF": school?.visitor_name || "N/A",
                "Date": formatDate(g.date),
                "Visit Type": combinedType,
                "Remarks": combinedRemarks
            };
        });
        onDrillDown(`Other School Visits - ${selectedCC}`, drillData);
    };

    const handleDevicesDrillDown = () => {
        if (!profile || !profile.ccSchoolDevices || !onDrillDown) return;
        
        const serialHoursMap = {};
        profile.ccEdustat.forEach(e => {
            const serial = String(e.serial || '').trim();
            const hours = parseFloat(e.hours) || 0;
            if (serial) {
                serialHoursMap[serial] = (serialHoursMap[serial] || 0) + hours;
            }
        });

        const drillData = profile.ccSchoolDevices.map((d, idx) => {
            const ud = String(d.udise || d.udise_code || '').trim();
            const school = schoolsMap[ud];
            const serial = String(d.serial || '').trim();
            const inst = String(d.installed || '').toUpperCase().trim() === 'YES';
            const hours = serialHoursMap[serial] || 0;
            
            let syncStatus = "Not Synced (0 Hours)";
            if (!inst) {
                syncStatus = "Device Not Installed";
            } else if (hours > 0) {
                syncStatus = `Synced (${hours.toFixed(1)} Hours)`;
            }

            return {
                "Sl No": idx + 1,
                "School Name": school?.school_name || "Unknown School",
                "UDISE": ud,
                "District": school?.district_name || "N/A",
                "Project Name": school?.project_name || "N/A",
                "Assigned CC/DEF": school?.visitor_name || "N/A",
                "Device": d.device || "EduStat Device",
                "Serial Number": serial || "N/A",
                "Installation Status": inst ? "Installed" : "Not Installed",
                "Sync Status": syncStatus
            };
        });
        onDrillDown(`EduStat Devices Audit - ${selectedCC}`, drillData);
    };

    const handleSyncedDevicesDrillDown = () => {
        if (!profile || !profile.ccSchoolDevices || !onDrillDown) return;
        
        const serialHoursMap = {};
        profile.ccEdustat.forEach(e => {
            const serial = String(e.serial || '').trim();
            const hours = parseFloat(e.hours) || 0;
            if (serial) {
                serialHoursMap[serial] = (serialHoursMap[serial] || 0) + hours;
            }
        });

        const syncedDevices = profile.ccSchoolDevices.filter(d => {
            const inst = String(d.installed || '').toUpperCase().trim() === 'YES';
            const serial = String(d.serial || '').trim();
            const hours = serialHoursMap[serial] || 0;
            return inst && hours > 0;
        });

        const drillData = syncedDevices.map((d, idx) => {
            const ud = String(d.udise || d.udise_code || '').trim();
            const school = schoolsMap[ud];
            const serial = String(d.serial || '').trim();
            const hours = serialHoursMap[serial] || 0;

            return {
                "Sl No": idx + 1,
                "School Name": school?.school_name || "Unknown School",
                "UDISE": ud,
                "District": school?.district_name || "N/A",
                "Project Name": school?.project_name || "N/A",
                "Assigned CC/DEF": school?.visitor_name || "N/A",
                "Device": d.device || "EduStat Device",
                "Serial Number": serial || "N/A",
                "Sync Hours": `${hours.toFixed(1)} Hours`
            };
        });
        onDrillDown(`Synced Devices - ${selectedCC}`, drillData);
    };

    const handleNotSyncedDevicesDrillDown = () => {
        if (!profile || !profile.ccSchoolDevices || !onDrillDown) return;
        
        const serialHoursMap = {};
        profile.ccEdustat.forEach(e => {
            const serial = String(e.serial || '').trim();
            const hours = parseFloat(e.hours) || 0;
            if (serial) {
                serialHoursMap[serial] = (serialHoursMap[serial] || 0) + hours;
            }
        });

        const unsyncedDevices = profile.ccSchoolDevices.filter(d => {
            const inst = String(d.installed || '').toUpperCase().trim() === 'YES';
            const serial = String(d.serial || '').trim();
            const hours = serialHoursMap[serial] || 0;
            return inst && hours === 0;
        });

        const drillData = unsyncedDevices.map((d, idx) => {
            const ud = String(d.udise || d.udise_code || '').trim();
            const school = schoolsMap[ud];
            const serial = String(d.serial || '').trim();

            return {
                "Sl No": idx + 1,
                "School Name": school?.school_name || "Unknown School",
                "UDISE": ud,
                "District": school?.district_name || "N/A",
                "Project Name": school?.project_name || "N/A",
                "Assigned CC/DEF": school?.visitor_name || "N/A",
                "Device": d.device || "EduStat Device",
                "Serial Number": serial || "N/A",
                "Sync Status": "Not Synced (0 Hours)"
            };
        });
        onDrillDown(`Not Synced Devices - ${selectedCC}`, drillData);
    };

    const handleManpowerReqDrillDown = () => {
        if (!profile || !profile.assignedSchools || !onDrillDown) return;
        const drillData = profile.assignedSchools.map((s, idx) => {
            const ud = String(s.udise_code || s.udise || '').trim();
            const schoolManpower = manpower.filter(m => String(m.udise).trim() === ud);
            const workingStaff = schoolManpower.find(m => String(m.status).toUpperCase().trim() === 'WORKING');
            const statusStr = workingStaff ? "Working" : "Vacant";
            const nameStr = workingStaff?.instructorName || workingStaff?.instructor_name || "—";
            
            return {
                "Sl No": idx + 1,
                "School Name": s.school_name || "Unknown School",
                "UDISE": ud,
                "District": s.district_name || "N/A",
                "Project Name": s.project_name || "N/A",
                "Assigned CC/DEF": s.visitor_name || "N/A",
                "Manpower Status": statusStr,
                "Instructor Name": nameStr
            };
        });
        onDrillDown(`ICT Manpower Required - ${selectedCC}`, drillData);
    };

    const handleManpowerWorkDrillDown = () => {
        if (!profile || !profile.assignedSchools || !onDrillDown) return;
        
        const workingSchools = [];
        profile.assignedSchools.forEach(s => {
            const ud = String(s.udise_code || s.udise || '').trim();
            const schoolManpower = manpower.filter(m => String(m.udise).trim() === ud);
            const workingStaff = schoolManpower.find(m => String(m.status).toUpperCase().trim() === 'WORKING');
            if (workingStaff) {
                workingSchools.push({ school: s, workingStaff });
            }
        });

        const drillData = workingSchools.map((item, idx) => {
            const s = item.school;
            const ud = String(s.udise_code || s.udise || '').trim();
            return {
                "Sl No": idx + 1,
                "School Name": s.school_name || "Unknown School",
                "UDISE": ud,
                "District": s.district_name || "N/A",
                "Project Name": s.project_name || "N/A",
                "Assigned CC/DEF": s.visitor_name || "N/A",
                "Manpower Status": "Working",
                "Instructor Name": item.workingStaff?.instructorName || item.workingStaff?.instructor_name || "—"
            };
        });
        onDrillDown(`ICT Manpower Working - ${selectedCC}`, drillData);
    };

    const handleManpowerVacDrillDown = () => {
        if (!profile || !profile.assignedSchools || !onDrillDown) return;
        
        const vacantSchools = [];
        profile.assignedSchools.forEach(s => {
            const ud = String(s.udise_code || s.udise || '').trim();
            const schoolManpower = manpower.filter(m => String(m.udise).trim() === ud);
            const workingStaff = schoolManpower.find(m => String(m.status).toUpperCase().trim() === 'WORKING');
            if (!workingStaff) {
                const sortedRecords = [...schoolManpower].sort((a, b) => {
                    const da = a.statusDate ? new Date(a.statusDate) : (a.joiningDate ? new Date(a.joiningDate) : null);
                    const db = b.statusDate ? new Date(b.statusDate) : (b.joiningDate ? new Date(b.joiningDate) : null);
                    return (db?.getTime() || 0) - (da?.getTime() || 0);
                });
                const prevRecord = sortedRecords.find(r => (r.instructorName || r.instructor_name) && String(r.instructorName || r.instructor_name).trim() !== '' && String(r.instructorName || r.instructor_name).trim() !== '—');
                
                vacantSchools.push({
                    school: s,
                    lastInstructor: prevRecord?.instructorName || prevRecord?.instructor_name || "—",
                    lastWorkingDate: prevRecord?.statusDate || prevRecord?.joiningDate || "—"
                });
            }
        });

        const drillData = vacantSchools.map((item, idx) => {
            const s = item.school;
            const ud = String(s.udise_code || s.udise || '').trim();
            const formattedDate = item.lastWorkingDate !== "—" ? formatDate(item.lastWorkingDate) : "—";
            return {
                "Sl No": idx + 1,
                "School Name": s.school_name || "Unknown School",
                "UDISE": ud,
                "District": s.district_name || "N/A",
                "Project Name": s.project_name || "N/A",
                "Assigned CC/DEF": s.visitor_name || "N/A",
                "Manpower Status": "Vacant",
                "Last Working Instructor": item.lastInstructor,
                "Last Working Date": formattedDate
            };
        });
        onDrillDown(`ICT Manpower Vacant - ${selectedCC}`, drillData);
    };

    const handleUnvisitedDrillDown = () => {
        if (!profile || !profile.unvisited || !onDrillDown) return;
        const drillData = profile.unvisited.map((s, idx) => {
            return {
                "Sl No": idx + 1,
                "School Name": s.school_name || "Unknown School",
                "UDISE": String(s.udise_code || s.udise || '').trim(),
                "District": s.district_name || "N/A",
                "Project Name": s.project_name || "N/A",
                "Assigned CC/DEF": s.visitor_name || "N/A",
                "Status": "Unvisited in this period"
            };
        });
        onDrillDown(`Unvisited Schools - ${selectedCC}`, drillData);
    };

    const handleRepeatVisitsDrillDown = () => {
        if (!profile || !profile.repeatVisits || !onDrillDown) return;
        const drillData = profile.repeatVisits.map((s, idx) => {
            const ud = String(s.udise_code || s.udise || '').trim();
            const visitCount = profile.visitsBySchool[ud]?.uniqueDates?.size || 0;
            return {
                "Sl No": idx + 1,
                "School Name": s.school_name || "Unknown School",
                "UDISE": ud,
                "District": s.district_name || "N/A",
                "Project Name": s.project_name || "N/A",
                "Assigned CC/DEF": s.visitor_name || "N/A",
                "Unique Visit Dates Count": visitCount
            };
        });
        onDrillDown(`Repeat Visits Alert - ${selectedCC}`, drillData);
    };

    const renderGrowthPill = (curr, prev, isPercentage = false, absDelta = null) => {
        if (prev === undefined || prev === null) return null;
        
        let delta = curr - prev;
        let absText = '';
        if (absDelta !== null) {
            absText = ` (${absDelta > 0 ? '+' : ''}${absDelta})`;
        } else if (!isPercentage) {
            absText = ` (${delta > 0 ? '+' : ''}${delta})`;
        }

        if (delta === 0) {
            return (
                <span className="inline-flex items-center text-[10px] font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded-full ml-2 border border-slate-200 dark:border-slate-700">
                    0%{absText}
                </span>
            );
        }
        
        let pct = 0;
        if (prev > 0) {
            pct = Math.round((delta / prev) * 100);
        } else {
            pct = 100;
        }

        const isPositive = delta > 0;
        const colorClass = isPositive 
            ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/30" 
            : "bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800/30";
        
        return (
            <span className={`inline-flex items-center text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ml-2 border ${colorClass}`}>
                {isPositive ? '↑' : '↓'} {isPercentage ? `${delta > 0 ? '+' : ''}${delta.toFixed(0)}%` : `${isPositive ? '+' : ''}${pct}%`}{absText}
            </span>
        );
    };

    // ─── Render ───────────────────────────────────────────────────────────────
    return (
        <div className="space-y-5 p-1">
            {/* ── Header ─────────────────────────────────────────────── */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-black text-gray-900 dark:text-white tracking-tight flex items-center gap-2">
                        <UserGroupIcon className="w-5 h-5 text-teal-600" />
                        CC / DEF Deep Analysis
                    </h1>
                    <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5 font-medium">
                        Select a Cluster Coordinator or District Educational Facilitator to view their complete performance profile.
                    </p>
                </div>
            </div>

            {/* ── CC Selector ────────────────────────────────────────── */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-md border border-slate-150 dark:border-slate-800">
                <div className="relative max-w-xl" onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}>
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <SearchIcon className="w-4 h-4 text-gray-400" />
                    </div>
                    <input
                        type="text"
                        className="block w-full pl-9 pr-4 py-3 rounded-xl border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-white placeholder-gray-400 text-sm font-medium shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-500 transition"
                        placeholder="Search CC / DEF name…"
                        value={searchTerm}
                        onFocus={() => setShowSuggestions(true)}
                        onChange={e => { setSearchTerm(e.target.value); setSelectedCC(''); setShowSuggestions(true); }}
                    />
                    {showSuggestions && suggestions.length > 0 && (
                        <ul className="absolute z-50 mt-1.5 w-full bg-white dark:bg-slate-800 shadow-xl max-h-56 rounded-xl py-1 text-sm border border-gray-100 dark:border-slate-700 overflow-auto">
                            {suggestions.map((s, i) => (
                                <li key={i}
                                    className="cursor-pointer px-4 py-2.5 hover:bg-teal-50 dark:hover:bg-slate-700 text-gray-800 dark:text-gray-200 font-semibold border-b border-gray-50 dark:border-slate-700/50 last:border-0"
                                    onMouseDown={() => { setSelectedCC(s); setSearchTerm(s); setShowSuggestions(false); }}>
                                    <span className="flex items-center gap-2"><UserGroupIcon className="w-3.5 h-3.5 text-teal-500" />{s}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                {selectedCC && (
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                        <span className="px-2.5 py-1 bg-teal-50 dark:bg-teal-900/20 text-teal-800 dark:text-teal-300 rounded-full font-bold border border-teal-100 dark:border-teal-800">
                            {selectedCC}
                        </span>
                        <span className="px-2.5 py-1 bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-slate-400 rounded-full font-medium border border-gray-100 dark:border-slate-700">
                            {formatDate(startDate)} – {formatDate(endDate)}
                        </span>
                    </div>
                )}
            </div>

            {/* ── Main Dashboard (only when CC selected) ─────────────── */}
            {!selectedCC && (
                <div className="flex flex-col items-center justify-center py-20 text-center text-gray-400 dark:text-slate-500">
                    <UserGroupIcon className="w-14 h-14 mb-4 opacity-30" />
                    <p className="text-base font-semibold">Search and select a CC / DEF to load their profile</p>
                    <p className="text-xs mt-1">All performance data and insights will appear here.</p>
                </div>
            )}

            {selectedCC && profile && (
                <>
                    {/* ── Performance Header Banner ─────────────────── */}
                    <div className="bg-gradient-to-r from-teal-800 to-teal-600 dark:from-teal-900 dark:to-teal-700 rounded-2xl p-5 shadow-lg text-white flex flex-wrap gap-4 items-center justify-between">
                        <div>
                            <div className="text-[11px] uppercase tracking-widest font-bold opacity-70 mb-1">CC / DEF Profile</div>
                            <h2 className="text-lg font-black leading-tight">{selectedCC}</h2>
                            <div className="text-xs opacity-75 mt-1">
                                {profile.assignedSchools.length} Schools Assigned &nbsp;·&nbsp;
                                {profile.totalVisits} Visits in Period &nbsp;·&nbsp;
                                {formatDate(startDate)} – {formatDate(endDate)}
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="text-center">
                                <div className="text-3xl font-black">{profile.compositeScore}%</div>
                                <div className="text-[10px] uppercase tracking-wider opacity-70">Composite Score</div>
                            </div>
                            <div className="text-center">
                                <div className="text-3xl font-black">#{profile.rank}</div>
                                <div className="text-[10px] uppercase tracking-wider opacity-70">of {profile.totalCCs} CCs</div>
                            </div>
                            <div className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold border ${getRatingBadge(profile.coveragePct).color}`}>
                                {getRatingBadge(profile.coveragePct).label}
                            </div>
                        </div>
                    </div>

                    {/* ── Tab Toggle ───────────────────────────────── */}
                    <div className="flex bg-slate-100 dark:bg-slate-800/60 p-1 rounded-xl border border-slate-200/50 dark:border-slate-800/40 w-fit gap-1 mb-4 select-none">
                        <button
                            onClick={() => setSelectedAnalysisTab('performance')}
                            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
                                selectedAnalysisTab === 'performance'
                                    ? 'bg-teal-600 text-white shadow-sm font-black'
                                    : 'text-gray-500 hover:text-gray-700 dark:hover:text-slate-200'
                            }`}
                        >
                            <TrophyIcon className="w-3.5 h-3.5" /> Performance Summary
                        </button>
                        <button
                            onClick={() => setSelectedAnalysisTab('visit360')}
                            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
                                selectedAnalysisTab === 'visit360'
                                    ? 'bg-teal-600 text-white shadow-sm font-black'
                                    : 'text-gray-500 hover:text-gray-700 dark:hover:text-slate-200'
                            }`}
                        >
                            <ClockIcon className="w-3.5 h-3.5" /> Visit 360 & Timeline Audit
                        </button>
                        <button
                            onClick={() => setSelectedAnalysisTab('outcomes')}
                            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
                                selectedAnalysisTab === 'outcomes'
                                    ? 'bg-teal-600 text-white shadow-sm font-black'
                                    : 'text-gray-500 hover:text-gray-700 dark:hover:text-slate-200'
                            }`}
                        >
                            <SparklesIcon className="w-3.5 h-3.5" /> Visit Outcomes & Impact
                        </button>
                    </div>

                    {selectedAnalysisTab === 'performance' && (
                        <>
                            {/* ── Visits & Coverage KPI Grid ─────────────────── */}
                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                        <KpiCard icon={CalendarIcon} iconColor="bg-teal-50 dark:bg-teal-900/20 text-teal-600"
                            value={<span className="flex items-center">{profile.totalVisits} {renderGrowthPill(profile.totalVisits, profile.prevTotalVisits)}</span>} label="Total Visits" 
                            sub={
                                <div className="flex gap-1 flex-wrap text-[11px] font-bold mt-1">
                                    <span className="text-teal-600 dark:text-teal-400">Assigned: {profile.assignedVisitsCount}</span>
                                    <span className="text-slate-300 dark:text-slate-700 font-normal">·</span>
                                    <span className="text-rose-600 dark:text-rose-400">Other: {profile.otherVisitsCount}</span>
                                </div>
                            } 
                            onClick={handleTotalVisitsDrillDown} 
                        />
                        <KpiCard icon={SchoolIcon} iconColor="bg-rose-50 dark:bg-rose-900/20 text-rose-600"
                            value={profile.otherVisitsCount} label="Other School Visits" 
                            sub={<span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 mt-1 block">Outside assigned list</span>} 
                            onClick={handleOtherVisitsDrillDown} 
                        />
                        <KpiCard icon={SchoolIcon} iconColor="bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600"
                            value={<span className="flex items-center">{profile.visitedAssigned.length}/{profile.assignedSchools.length} {renderGrowthPill(profile.coveragePct, profile.prevCoveragePct, true, profile.visitedAssigned.length - profile.prevVisitedAssignedCount)}</span>} label="Coverage" 
                            sub={<span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 mt-1 block">{profile.coveragePct}% Assigned Schools</span>} 
                        />
                        <KpiCard icon={TrendUpIcon} iconColor="bg-blue-50 dark:bg-blue-900/20 text-blue-600"
                            value={profile.avgVisitsPerWeek} label="Avg Visits/Week" 
                            sub={<span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 mt-1 block">Across period</span>} 
                        />
                        <KpiCard icon={TargetIcon} iconColor="bg-amber-50 dark:bg-amber-900/20 text-amber-600"
                            value={profile.avgVisitsPerSchool} label="Avg Visits/School" 
                            sub={<span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 mt-1 block">Assigned schools</span>} 
                        />
                    </div>

                    {/* ── Manpower, JHPMS & EduStat Device Audit Grid ───────── */}
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 mt-3">
                        <KpiCard icon={UserGroupIcon} iconColor="bg-teal-50 dark:bg-teal-900/20 text-teal-600"
                            value={`${profile.manpowerWorking}/${profile.manpowerRequired}`} label="ICT Manpower" 
                            sub={
                                <div className="flex gap-1 flex-wrap text-[11px] font-extrabold mt-1">
                                    <span onClick={(e) => { e.stopPropagation(); handleManpowerReqDrillDown(); }} className="text-teal-600 dark:text-teal-400 hover:underline cursor-pointer bg-teal-50 dark:bg-teal-950/20 px-1 py-0.5 rounded flex items-center gap-0.5">Req: {profile.manpowerRequired} 🔍</span>
                                    <span className="text-slate-300 dark:text-slate-700 font-normal self-center">·</span>
                                    <span onClick={(e) => { e.stopPropagation(); handleManpowerWorkDrillDown(); }} className="text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer bg-emerald-50 dark:bg-emerald-950/20 px-1 py-0.5 rounded flex items-center gap-0.5">Work: {profile.manpowerWorking} 🔍</span>
                                    <span className="text-slate-300 dark:text-slate-700 font-normal self-center">·</span>
                                    <span onClick={(e) => { e.stopPropagation(); handleManpowerVacDrillDown(); }} className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer bg-rose-50 dark:bg-rose-950/20 px-1 py-0.5 rounded flex items-center gap-0.5">Vac: {profile.manpowerVacant} 🔍</span>
                                </div>
                            } 
                        />
                        <KpiCard icon={BarChartIcon} iconColor="bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600"
                            value={<span className="flex items-center">{profile.totalJhpmsClasses} {renderGrowthPill(profile.totalJhpmsClasses, profile.prevTotalJhpmsClasses)}</span>} label="JHPMS Classes" 
                            sub={
                                <div className="flex gap-1 flex-wrap text-[11.5px] font-extrabold mt-1">
                                    <span className="text-blue-600 dark:text-blue-400">Th: {profile.theoryCount}</span>
                                    <span className="text-slate-300 dark:text-slate-700 font-normal">·</span>
                                    <span className="text-indigo-600 dark:text-indigo-400">Pr: {profile.practicalCount}</span>
                                    <span className="text-slate-300 dark:text-slate-700 font-normal">·</span>
                                    <span className="text-emerald-600 dark:text-emerald-400">Sm: {profile.smartCount}</span>
                                    <span className="text-slate-300 dark:text-slate-700 font-normal">·</span>
                                    <span className="text-amber-600 dark:text-amber-400">MIS: {profile.misCount}</span>
                                </div>
                            } 
                        />
                        <KpiCard icon={ClockIcon} iconColor="bg-rose-50 dark:bg-rose-900/20 text-rose-600"
                            value={<span className="flex items-center">{profile.totalEduHours > 0 ? profile.totalEduHours.toFixed(1) : '0'} {renderGrowthPill(profile.totalEduHours, profile.prevTotalEduHours, false, Number((profile.totalEduHours - profile.prevTotalEduHours).toFixed(1)))}</span>} label="EduStat Hours" 
                            sub={<span className="text-[11.5px] font-bold text-rose-600 dark:text-rose-400 mt-1 block">In assigned schools</span>} 
                        />
                        <KpiCard icon={DeviceIcon} iconColor="bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600"
                            value={`${profile.devicesInstalled}/${profile.devicesTotal}`} label="Installed Devices" 
                            sub={
                                <div className="flex gap-1 flex-wrap text-[11.5px] font-extrabold mt-1">
                                    <span className="text-slate-600 dark:text-slate-300">Tot: {profile.devicesTotal}</span>
                                    <span className="text-slate-300 dark:text-slate-700 font-normal">·</span>
                                    <span className="text-indigo-600 dark:text-indigo-400">Inst: {profile.devicesInstalled}</span>
                                    <span className="text-slate-300 dark:text-slate-700 font-normal">·</span>
                                    <span className="text-rose-600 dark:text-rose-400">Not: {profile.devicesNotInstalled}</span>
                                </div>
                            } 
                            onClick={handleDevicesDrillDown} 
                        />
                        <KpiCard icon={SyncIcon} iconColor="bg-rose-50 dark:bg-rose-900/20 text-rose-600"
                            value={`${profile.devicesSynced}/${profile.devicesInstalled}`} label="Synced Devices" 
                            sub={
                                <div className="flex gap-1 flex-wrap text-[11.5px] font-extrabold mt-1">
                                    <span onClick={(e) => { e.stopPropagation(); handleSyncedDevicesDrillDown(); }} className="text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer bg-emerald-50 dark:bg-emerald-950/20 px-1 py-0.5 rounded flex items-center gap-0.5">Sync: {profile.devicesSynced} 🔍</span>
                                    <span className="text-slate-300 dark:text-slate-700 font-normal self-center">·</span>
                                    <span onClick={(e) => { e.stopPropagation(); handleNotSyncedDevicesDrillDown(); }} className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer bg-rose-50 dark:bg-rose-950/20 px-1 py-0.5 rounded flex items-center gap-0.5">Not: {profile.devicesNotSynced} 🔍</span>
                                </div>
                            } 
                        />
                    </div>

                    {/* ── Row 2: Coverage + Trend Chart ─────────────── */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

                        {/* Coverage Progress */}
                        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-5 shadow-md">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-4 border-b border-gray-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                                <TargetIcon className="w-3.5 h-3.5" /> School Coverage Status
                            </h3>

                            {/* Radial-style coverage */}
                            <div className="flex items-center justify-center mb-4">
                                <div className="relative w-28 h-28">
                                    <svg viewBox="0 0 36 36" className="w-28 h-28 -rotate-90">
                                        <circle cx="18" cy="18" r="15.5" fill="none" stroke={darkMode ? '#1e293b' : '#f1f5f9'} strokeWidth="3" />
                                        <circle cx="18" cy="18" r="15.5" fill="none" stroke="#0d9488" strokeWidth="3"
                                            strokeDasharray={`${profile.coveragePct * 0.974} 100`}
                                            strokeLinecap="round" />
                                    </svg>
                                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                                        <span className="text-2xl font-black text-gray-900 dark:text-white">{profile.coveragePct}%</span>
                                        <span className="text-[9px] font-bold text-gray-500 uppercase">Coverage</span>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-2 text-xs">
                                <div className="flex justify-between items-center">
                                    <span className="text-gray-500 dark:text-slate-400 font-medium">Assigned Schools</span>
                                    <span className="font-black text-gray-900 dark:text-white">{profile.assignedSchools.length}</span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-gray-500 dark:text-slate-400 font-medium">Visited (≥1 visit)</span>
                                    <span className="font-black text-green-700 dark:text-green-400">{profile.visitedAssigned.length}</span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-gray-500 dark:text-slate-400 font-medium">Not Visited</span>
                                    <span className="font-black text-red-600 dark:text-red-400">{profile.unvisited.length}</span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-gray-500 dark:text-slate-400 font-medium">Last Visit</span>
                                    <span className="font-black text-gray-800 dark:text-gray-200">
                                        {profile.lastVisit ? `${formatDate(profile.lastVisit.visit_date)} (${profile.lastVisitDays}d ago)` : 'N/A'}
                                    </span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-gray-500 dark:text-slate-400 font-medium">Unique Schools Visited</span>
                                    <span className="font-black text-teal-700 dark:text-teal-400">{profile.uniqueSchoolsVisited}</span>
                                </div>
                                <div className="flex justify-between items-center border-t border-slate-100 dark:border-slate-800/80 pt-2 mt-1">
                                    <span className="text-gray-500 dark:text-slate-400 font-medium">Total ICT Visits</span>
                                    <span className="font-extrabold text-blue-600 dark:text-blue-400">{profile.totalIctVisits}</span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-gray-500 dark:text-slate-400 font-medium">Total Smart Class Visits</span>
                                    <span className="font-extrabold text-teal-600 dark:text-teal-400">{profile.totalSmartVisits}</span>
                                </div>
                            </div>
                        </div>

                        {/* Weekly Visit Trend Chart */}
                        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-5 shadow-md">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3 border-b border-gray-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                                <TrendUpIcon className="w-3.5 h-3.5" /> Weekly Visit Trend
                            </h3>
                            {profile.currTrendSeries && profile.currTrendSeries.length > 0 ? (
                                <ReactApexChart
                                    options={trendChartOptions}
                                    series={[
                                        { name: 'Current Period', data: profile.currTrendSeries },
                                        { name: 'Previous Period', data: profile.prevTrendSeries }
                                    ]}
                                    type="area"
                                    height={200}
                                />
                            ) : (
                                <div className="flex items-center justify-center h-[200px] text-gray-400 dark:text-slate-500 text-sm font-medium">
                                    No visit data available in selected period
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ── Row 3: Assigned Schools Table + Timeline ──── */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

                        {/* Assigned Schools Coverage Table */}
                        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-5 shadow-md">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3 border-b border-gray-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                                <SchoolIcon className="w-3.5 h-3.5" /> Assigned Schools Status
                            </h3>
                            <div className="overflow-y-auto max-h-72 space-y-1.5">
                                {profile.assignedSchools.length === 0 && (
                                    <p className="text-xs text-gray-400 dark:text-slate-500 py-4 text-center">No schools mapped to this CC.</p>
                                )}
                                {profile.assignedSchools.map((s, i) => {
                                    const udise = String(s.udise_code || s.udise || '').trim();
                                    const vData = profile.visitsBySchool[udise];
                                    const visited = !!vData;
                                    const lastDt = vData?.lastDate ? formatDate(vData.lastDate) : '—';
                                    const cnt = vData?.visits?.length || 0;
                                    return (
                                        <div key={i}
                                            onClick={() => onNavigateToSchool && onNavigateToSchool(udise)}
                                            className={`flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800 border-l-4 ${visited ? 'border-l-green-500' : 'border-l-red-400'} bg-gray-50/40 dark:bg-slate-800/30`}>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-[11px] font-black text-gray-800 dark:text-gray-200 truncate">{s.school_name}</p>
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    <span className="text-[9px] text-gray-400 dark:text-slate-500 font-bold">{udise}</span>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setSelectedPreBriefUdise(udise);
                                                        }}
                                                        className="px-1.5 py-0.5 text-[8px] font-black uppercase bg-teal-50 hover:bg-teal-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-teal-700 dark:text-teal-400 rounded border border-teal-200/50 dark:border-teal-800/50"
                                                    >
                                                        📋 Pre-Visit Brief
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 ml-2">
                                                {visited ? (
                                                    <span className="text-[10px] font-bold text-green-700 dark:text-green-400">{lastDt}</span>
                                                ) : (
                                                    <span className="text-[10px] font-bold text-red-500 dark:text-red-400">Not Visited</span>
                                                )}
                                                <span className={`w-5 h-5 rounded-full text-[9px] font-black flex items-center justify-center ${visited ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400'}`}>
                                                    {vData?.uniqueDates?.size || 0}
                                                </span>
                                                <ChevronRight className="w-3 h-3 text-gray-400" />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Recent Visit Timeline */}
                        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-5 shadow-md">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3 border-b border-gray-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                                <ClockIcon className="w-3.5 h-3.5" /> Recent Visit Timeline
                            </h3>
                            <div className="overflow-y-auto max-h-72 relative">
                                {profile.ccVisits.length === 0 && (
                                    <p className="text-xs text-gray-400 dark:text-slate-500 py-4 text-center">No visits recorded in selected period.</p>
                                )}
                                <div className="space-y-0">
                                    {profile.ccVisits.slice(0, 25).map((v, i) => {
                                        const school = schoolsMap[String(v.udise_code || v.udise || '').trim()];
                                        const daysSince = getDaysSince(v.visit_date);
                                        return (
                                            <div key={i} className="flex gap-3 items-start pb-3 relative">
                                                <div className="flex flex-col items-center">
                                                    <div className="w-7 h-7 rounded-full bg-teal-50 dark:bg-teal-900/20 border-2 border-teal-200 dark:border-teal-800 flex items-center justify-center flex-shrink-0">
                                                        <CalendarIcon className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                                                    </div>
                                                    {i < profile.ccVisits.slice(0, 25).length - 1 && (
                                                        <div className="w-0.5 bg-gray-100 dark:bg-slate-800 flex-1 mt-0.5" style={{ minHeight: '20px' }} />
                                                    )}
                                                </div>
                                                <div className="flex-1 min-w-0 pb-1">
                                                    <p className="text-[11px] font-black text-gray-800 dark:text-gray-200 leading-tight truncate">{school?.school_name || (v.udise_code || v.udise || 'Unknown School')}</p>
                                                    <p className="text-[9px] text-teal-700 dark:text-teal-500 font-bold mt-0.5">{formatDate(v.visit_date)} <span className="text-gray-400 dark:text-slate-600 font-medium">· {daysSince !== null ? `${daysSince}d ago` : ''}</span></p>
                                                    {v.remarks && <p className="text-[9px] text-gray-400 dark:text-slate-500 italic mt-0.5 truncate">{v.remarks}</p>}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Collapsible Matrix: School-Level Performance & Growth Audit */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl shadow-md overflow-hidden">
                        <button
                            onClick={() => setIsMatrixExpanded(!isMatrixExpanded)}
                            className="w-full flex items-center justify-between p-5 text-left focus:outline-none transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        >
                            <div className="flex items-center gap-2">
                                <SchoolIcon className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                                <div>
                                    <h3 className="text-sm font-bold text-gray-800 dark:text-gray-100">
                                        School-Level Performance & Growth Audit
                                    </h3>
                                    <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                                        Comparative matrix showing visits, class logs, and learning hours growth vs. previous period
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-teal-500/10 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400">
                                    {profile.assignedSchools.length} Mapped Schools
                                </span>
                                <ChevronRight className={`w-5 h-5 text-gray-400 transition-transform duration-200 ${isMatrixExpanded ? 'rotate-90' : ''}`} />
                            </div>
                        </button>

                        {isMatrixExpanded && (
                            <div className="border-t border-slate-100 dark:border-slate-800 p-5 overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-slate-200 dark:border-slate-700 text-[10px] font-black text-gray-500 dark:text-slate-400 uppercase tracking-wider">
                                            <th className="py-2.5 px-3">School Name (UDISE)</th>
                                            <th className="py-2.5 px-3 text-center">Visits (Curr / Prev)</th>
                                            <th className="py-2.5 px-3 text-center">Visit Growth</th>
                                            <th className="py-2.5 px-3 text-center">JHPMS Classes (Curr / Prev)</th>
                                            <th className="py-2.5 px-3 text-center">JHPMS Growth</th>
                                            <th className="py-2.5 px-3 text-center">EduStat Hours (Curr / Prev)</th>
                                            <th className="py-2.5 px-3 text-center">EduStat Growth</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                                        {profile.assignedSchools.map((s, idx) => {
                                            const udise = String(s.udise_code || s.udise || '').trim();
                                            
                                            // Visits
                                            const currVisits = profile.visitsBySchool[udise]?.uniqueDates?.size || 0;
                                            const prevVisits = profile.prevVisitsBySchool[udise]?.uniqueDates?.size || 0;
                                            const visitsDiff = currVisits - prevVisits;
                                            
                                            // JHPMS
                                            const currJhpms = profile.jhpmsBySchool[udise] || 0;
                                            const prevJhpms = profile.prevJhpmsBySchool[udise] || 0;
                                            const jhpmsDiff = currJhpms - prevJhpms;
                                            
                                            // EduStat
                                            const currEdu = parseFloat((profile.edustatBySchool[udise] || 0).toFixed(1));
                                            const prevEdu = parseFloat((profile.prevEdustatBySchool[udise] || 0).toFixed(1));
                                            const eduDiff = parseFloat((currEdu - prevEdu).toFixed(1));

                                            const renderGrowth = (diff) => {
                                                if (diff > 0) {
                                                    return <span className="text-[10px] font-extrabold text-green-600 dark:text-green-400 flex items-center justify-center gap-0.5">▲ +{diff}</span>;
                                                } else if (diff < 0) {
                                                    return <span className="text-[10px] font-extrabold text-red-500 dark:text-red-400 flex items-center justify-center gap-0.5">▼ {diff}</span>;
                                                }
                                                return <span className="text-[10px] font-bold text-gray-400">—</span>;
                                            };

                                            return (
                                                <tr 
                                                    key={idx}
                                                    onClick={() => onNavigateToSchool && onNavigateToSchool(udise)}
                                                    className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition cursor-pointer text-xs animate-fadeIn"
                                                >
                                                    <td className="py-3 px-3 min-w-[200px]">
                                                        <p className="font-extrabold text-gray-800 dark:text-gray-200">{s.school_name}</p>
                                                        <p className="text-[10px] text-gray-400 dark:text-slate-500 font-medium">{udise}</p>
                                                    </td>
                                                    <td className="py-3 px-3 text-center font-bold text-gray-700 dark:text-slate-300">
                                                        {currVisits} <span className="text-gray-300 dark:text-slate-700 font-normal mx-1">/</span> {prevVisits}
                                                    </td>
                                                    <td className="py-3 px-3 text-center">
                                                        {renderGrowth(visitsDiff)}
                                                    </td>
                                                    <td className="py-3 px-3 text-center font-bold text-gray-700 dark:text-slate-300">
                                                        {currJhpms} <span className="text-gray-300 dark:text-slate-700 font-normal mx-1">/</span> {prevJhpms}
                                                    </td>
                                                    <td className="py-3 px-3 text-center">
                                                        {renderGrowth(jhpmsDiff)}
                                                    </td>
                                                    <td className="py-3 px-3 text-center font-bold text-gray-700 dark:text-slate-300">
                                                        {currEdu}h <span className="text-gray-300 dark:text-slate-700 font-normal mx-1">/</span> {prevEdu}h
                                                    </td>
                                                    <td className="py-3 px-3 text-center">
                                                        {renderGrowth(eduDiff)}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    {/* ── Row 4: Benchmarks vs Project CCs ─────────── */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

                        {/* Ranking Bar Chart */}
                        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-5 shadow-md">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3 border-b border-gray-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                                <TrophyIcon className="w-3.5 h-3.5" /> CC Ranking (by Visits)
                            </h3>
                            {profile.ccRankData.length > 1 ? (
                                <ReactApexChart
                                    options={rankChartOptions}
                                    series={[{ name: 'Visits', data: profile.ccRankData.map(r => r.visits) }]}
                                    type="bar"
                                    height={Math.max(200, profile.ccRankData.length * 28)}
                                />
                            ) : (
                                <p className="text-xs text-gray-400 py-4 text-center">Not enough CCs for comparison.</p>
                            )}
                        </div>

                        {/* Benchmark Comparisons */}
                        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-5 shadow-md">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-4 border-b border-gray-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                                <BarChartIcon className="w-3.5 h-3.5" /> CC vs Project Benchmark
                            </h3>
                            <div className="space-y-5">
                                {/* Visits comparison */}
                                <div>
                                    <div className="flex justify-between items-baseline mb-1.5">
                                        <span className="text-[11px] font-bold text-gray-600 dark:text-gray-400">Total Visits</span>
                                        <div className="flex gap-2 text-[10px] font-bold">
                                            <span className="text-teal-700 dark:text-teal-400">{selectedCC}: <b>{profile.totalVisits}</b></span>
                                            <span className="text-gray-400">|</span>
                                            <span className="text-gray-500">Avg: <b>{profile.projectAvgVisits}</b></span>
                                        </div>
                                    </div>
                                    <div className="flex gap-2 items-center">
                                        <div className="flex-1 h-2.5 bg-gray-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                            <div className="h-full bg-teal-500 rounded-full" style={{ width: `${Math.min(100, (profile.totalVisits / Math.max(1, parseFloat(profile.projectAvgVisits) * 2)) * 100)}%` }} />
                                        </div>
                                        <div className="flex-1 h-2.5 bg-gray-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                            <div className="h-full bg-gray-300 dark:bg-slate-600 rounded-full" style={{ width: '50%' }} />
                                        </div>
                                    </div>
                                </div>

                                {/* Coverage comparison */}
                                <div>
                                    <div className="flex justify-between items-baseline mb-1.5">
                                        <span className="text-[11px] font-bold text-gray-600 dark:text-gray-400">Coverage %</span>
                                        <div className="flex gap-2 text-[10px] font-bold">
                                            <span className="text-teal-700 dark:text-teal-400">{selectedCC}: <b>{profile.coveragePct}%</b></span>
                                            <span className="text-gray-400">|</span>
                                            <span className="text-gray-500">Avg: <b>{profile.projectAvgCoverage}%</b></span>
                                        </div>
                                    </div>
                                    <div className="flex gap-2 items-center">
                                        <div className="flex-1 h-2.5 bg-gray-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                            <div className={`h-full rounded-full ${profile.coveragePct >= parseFloat(profile.projectAvgCoverage) ? 'bg-green-500' : 'bg-orange-500'}`} style={{ width: `${profile.coveragePct}%` }} />
                                        </div>
                                        <div className="flex-1 h-2.5 bg-gray-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                            <div className="h-full bg-gray-300 dark:bg-slate-600 rounded-full" style={{ width: `${parseFloat(profile.projectAvgCoverage)}%` }} />
                                        </div>
                                    </div>
                                </div>

                                {/* Composite Score comparison */}
                                <div>
                                    <div className="flex justify-between items-baseline mb-1.5">
                                        <span className="text-[11px] font-bold text-gray-600 dark:text-gray-400">Composite Score</span>
                                        <span className="text-[10px] font-black text-teal-700 dark:text-teal-400">{profile.compositeScore}/100</span>
                                    </div>
                                    <div className="h-3 bg-gray-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                        <div className={`h-full rounded-full transition-all ${profile.compositeScore >= 75 ? 'bg-green-500' : profile.compositeScore >= 50 ? 'bg-teal-500' : profile.compositeScore >= 30 ? 'bg-orange-500' : 'bg-red-500'}`}
                                            style={{ width: `${profile.compositeScore}%` }} />
                                    </div>
                                </div>

                                {/* Rank position */}
                                <div className="mt-3 flex items-center gap-3 bg-teal-50 dark:bg-teal-900/10 rounded-xl px-3 py-2 border border-teal-100/60 dark:border-teal-900/30">
                                    <TrophyIcon className="w-5 h-5 text-teal-600 dark:text-teal-400 flex-shrink-0" />
                                    <div>
                                        <p className="text-sm font-black text-teal-900 dark:text-teal-300">Rank #{profile.rank} out of {profile.totalCCs} CCs</p>
                                        <p className="text-[10px] text-teal-600 dark:text-teal-500 font-medium">within the same project area</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ── Row 5: Insights & Action Panel ───────────── */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-5 shadow-md">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-4 border-b border-gray-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                            <AlertIcon className="w-3.5 h-3.5" /> Automated Insights & Action Recommendations
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                            {/* Alerts */}
                            <div className="space-y-2">
                                <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-2">⚠ Alerts</p>

                                {profile.unvisited.length === 0 && (
                                    <div className="flex items-start gap-2 p-2.5 rounded-xl bg-green-50 dark:bg-green-900/10 border border-green-100 dark:border-green-900/20">
                                        <CheckIcon className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                                        <p className="text-[11px] font-bold text-green-700 dark:text-green-400">All assigned schools have been visited. Excellent coverage!</p>
                                    </div>
                                )}

                                {profile.unvisited.length > 0 && (
                                    <div 
                                        onClick={handleUnvisitedDrillDown}
                                        className="flex items-start gap-2 p-2.5 rounded-xl bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/20 cursor-pointer hover:border-red-300 dark:hover:border-red-800 transition active:scale-[0.99] select-none">
                                        <AlertIcon className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" />
                                        <div>
                                            <p className="text-[11px] font-bold text-red-700 dark:text-red-400">{profile.unvisited.length} schools not visited in this period. 🔍</p>
                                            <p className="text-[10px] text-red-500 dark:text-red-500 mt-0.5">{profile.unvisited.slice(0, 3).map(s => s.school_name).join(', ')}{profile.unvisited.length > 3 ? ` +${profile.unvisited.length - 3} more` : ''}</p>
                                        </div>
                                    </div>
                                )}

                                {profile.repeatVisits.length > 0 && (
                                    <div 
                                        onClick={handleRepeatVisitsDrillDown}
                                        className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-900/20 cursor-pointer hover:border-amber-300 dark:hover:border-amber-800 transition active:scale-[0.99] select-none">
                                        <AlertIcon className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
                                        <div>
                                            <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400">Repeat Visit Alert: {profile.repeatVisits.length} school(s) visited 3+ times 🔍</p>
                                            <p className="text-[10px] text-amber-500 mt-0.5">Consider re-allocating time to unvisited schools.</p>
                                        </div>
                                    </div>
                                )}

                                {profile.lastVisitDays !== null && profile.lastVisitDays > 14 && (
                                    <div className="flex items-start gap-2 p-2.5 rounded-xl bg-orange-50 dark:bg-orange-900/10 border border-orange-100 dark:border-orange-900/20">
                                        <ClockIcon className="w-4 h-4 text-orange-500 mt-0.5 flex-shrink-0" />
                                        <p className="text-[11px] font-bold text-orange-700 dark:text-orange-400">Last visit was {profile.lastVisitDays} days ago. No recent field activity recorded.</p>
                                    </div>
                                )}

                                {profile.coveragePct < 50 && (
                                    <div className="flex items-start gap-2 p-2.5 rounded-xl bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/20">
                                        <AlertIcon className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" />
                                        <p className="text-[11px] font-bold text-red-700 dark:text-red-400">Coverage below 50% — Critical. Immediate intervention required.</p>
                                    </div>
                                )}

                                {profile.rank === 1 && (
                                    <div className="flex items-start gap-2 p-2.5 rounded-xl bg-teal-50 dark:bg-teal-900/10 border border-teal-100 dark:border-teal-900/20">
                                        <TrophyIcon className="w-4 h-4 text-teal-600 mt-0.5 flex-shrink-0" />
                                        <p className="text-[11px] font-bold text-teal-700 dark:text-teal-400">Top-ranked CC in the project! Outstanding performance.</p>
                                    </div>
                                )}
                            </div>

                            {/* Priority Recommendations */}
                            <div>
                                <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-2">📍 Priority Schools to Visit Next</p>
                                {profile.prioritySchools.length === 0 ? (
                                    <div className="flex items-center gap-2 p-2.5 rounded-xl bg-green-50 dark:bg-green-900/10 border border-green-100 dark:border-green-900/20">
                                        <CheckIcon className="w-4 h-4 text-green-600 flex-shrink-0" />
                                        <p className="text-[11px] font-bold text-green-700 dark:text-green-400">All schools are covered. Keep up the great work!</p>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {profile.prioritySchools.slice(0, 5).map((s, i) => (
                                            <div key={i}
                                                onClick={() => onNavigateToSchool && onNavigateToSchool(String(s.udise_code || s.udise || '').trim())}
                                                className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 cursor-pointer hover:border-teal-300 dark:hover:border-teal-700 transition group">
                                                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black flex-shrink-0 ${i === 0 ? 'bg-red-500 text-white' : i === 1 ? 'bg-orange-500 text-white' : 'bg-amber-400 text-white'}`}>
                                                    {i + 1}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-[11px] font-black text-gray-800 dark:text-gray-200 truncate">{s.school_name}</p>
                                                    <p className="text-[9px] text-gray-400 dark:text-slate-500">{s.block}, {s.district}</p>
                                                </div>
                                                <ChevronRight className="w-3.5 h-3.5 text-gray-300 group-hover:text-teal-500 transition" />
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Suggestion Box */}
                                <div className="mt-3 p-3 rounded-xl bg-blue-50/60 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/20 text-[11px] text-blue-800 dark:text-blue-300 font-medium">
                                    💡 <b>Suggestion:</b> Aim for at least {Math.max(1, Math.ceil(profile.assignedSchools.length / 4))} visits/week to achieve 100% coverage within the quarter.
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ── Row 6: 10 Dynamic AI Insights Engine ───────────── */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-5 shadow-md mt-6">
                        <div className="flex items-center justify-between mb-4 border-b border-gray-100 dark:border-slate-800 pb-2">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 flex items-center gap-1.5">
                                <SparklesIcon className="w-3.5 h-3.5" /> Automated AI Insights & Heuristics (10 Metrics)
                            </h3>
                            <span className="text-[10px] bg-teal-500/10 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400 font-bold px-2 py-0.5 rounded-full">
                                Real-Time Audit
                            </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {profile.aiInsights && profile.aiInsights.map((insight) => {
                                // determine color/styling classes based on type
                                let bgClass = "bg-slate-50 dark:bg-slate-800/30 border-slate-100 dark:border-slate-800";
                                let textClass = "text-slate-800 dark:text-slate-200";
                                let titleClass = "text-slate-900 dark:text-slate-100";
                                let iconColor = "text-slate-500";
                                let Icon = AlertIcon;
                                
                                if (insight.type === 'success') {
                                    bgClass = "bg-emerald-50/40 dark:bg-emerald-950/10 border-emerald-100/60 dark:border-emerald-900/20";
                                    textClass = "text-emerald-800 dark:text-emerald-300";
                                    titleClass = "text-emerald-900 dark:text-emerald-200";
                                    iconColor = "text-emerald-600 dark:text-emerald-400";
                                    Icon = CheckIcon;
                                } else if (insight.type === 'error') {
                                    bgClass = "bg-rose-50/40 dark:bg-rose-950/10 border-rose-100/60 dark:border-rose-900/20";
                                    textClass = "text-rose-800 dark:text-rose-300";
                                    titleClass = "text-rose-900 dark:text-rose-200";
                                    iconColor = "text-rose-600 dark:text-rose-400";
                                    Icon = AlertIcon;
                                } else if (insight.type === 'warning') {
                                    bgClass = "bg-amber-50/40 dark:bg-amber-950/10 border-amber-100/60 dark:border-amber-900/20";
                                    textClass = "text-amber-800 dark:text-amber-300";
                                    titleClass = "text-amber-900 dark:text-amber-200";
                                    iconColor = "text-amber-600 dark:text-amber-400";
                                    Icon = AlertIcon;
                                } else if (insight.type === 'info') {
                                    bgClass = "bg-sky-50/40 dark:bg-sky-950/10 border-sky-100/60 dark:border-sky-900/20";
                                    textClass = "text-sky-800 dark:text-sky-300";
                                    titleClass = "text-sky-900 dark:text-sky-200";
                                    iconColor = "text-sky-600 dark:text-sky-400";
                                    Icon = AlertIcon;
                                }
                                const isExpanded = !!expandedInsights[insight.id];
                                const hasDetails = insight.details && insight.details.length > 0;
                                return (
                                    <div key={insight.id} className={`flex flex-col gap-2 p-3.5 rounded-xl border ${bgClass} transition duration-150`}>
                                        <div className="flex items-start gap-3">
                                            <div className={`p-1.5 rounded-lg bg-white dark:bg-slate-900 shadow-sm ${iconColor} flex-shrink-0`}>
                                                <Icon className="w-4 h-4" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between gap-2">
                                                    <h4 className={`text-xs font-black ${titleClass}`}>
                                                        {insight.title}
                                                    </h4>
                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                        {insight.id === 6 && insight.rawDetails && insight.rawDetails.length > 0 && (
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handleExportDeviceSlumps(insight.rawDetails);
                                                                }}
                                                                className="text-[9px] font-extrabold uppercase px-2 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-950/20 dark:text-teal-400 dark:border-teal-900 hover:bg-teal-100 transition flex items-center gap-1"
                                                            >
                                                                <svg className="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                                                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                                                    <polyline points="7 10 12 15 17 10" />
                                                                    <line x1="12" y1="15" x2="12" y2="3" />
                                                                </svg>
                                                                Export
                                                            </button>
                                                        )}
                                                        {hasDetails && (
                                                            <button 
                                                                onClick={() => toggleInsight(insight.id)}
                                                                className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded transition ${
                                                                    isExpanded 
                                                                        ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-350' 
                                                                        : 'bg-[#2d8b7e] text-white hover:bg-[#226c62]'
                                                                }`}
                                                            >
                                                                {isExpanded ? 'Hide Details ▲' : 'Show Details ▼'}
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                                <p className={`text-[11px] font-medium leading-relaxed mt-1 ${textClass}`}>
                                                    {insight.summary}
                                                </p>
                                            </div>
                                        </div>
                                        {hasDetails && isExpanded && (
                                            <div className="pl-11 pr-2 pb-1">
                                                <ul className="space-y-1 text-[10.5px] font-semibold list-none border-l-2 border-dashed border-teal-200/50 pl-3 mt-1.5">
                                                    {insight.details.map((detail, idx) => (
                                                        <li key={idx} className={`${textClass} opacity-90`}>
                                                            {detail}
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                        </>
                    )}

                    {selectedAnalysisTab === 'visit360' && (() => {
                        const sAudit = trackingStats.submitAudit || {};
                        const filterTabs = [
                            { id: 'all', label: 'All Days', count: visit360Audit.dayAudits.length },
                            { id: 'jhpms_visit_no_360', label: 'JHPMS Visit / 360 Missing', count: visit360Audit.dayAudits.filter(d => d.flags.hasJhpmsVisitNo360).length },
                            { id: 'mismatch', label: 'Sync Mismatches', count: visit360Audit.dayAudits.filter(d => d.flags.hasMismatch).length },
                            { id: 'late_submit', label: 'Late / After-4PM Submit', count: visit360Audit.dayAudits.filter(d => d.flags.hasLateSubmit).length },
                            { id: 'auto_out', label: 'Auto Visit-Out', count: visit360Audit.dayAudits.filter(d => d.flags.hasAutoOut).length },
                            { id: 'over_1km', label: 'In/Out > 1 KM', count: visit360Audit.dayAudits.filter(d => d.flags.hasOver1Km).length },
                            { id: 'below_4hr', label: '< 4 Hrs Schools', count: visit360Audit.dayAudits.filter(d => d.flags.isBelow4HrDay).length },
                            { id: 'below_4hr_working', label: '< 4 Hrs Working (Sch+Other)', count: visit360Audit.dayAudits.filter(d => d.flags.isBelow4HrWorkingDay).length },
                            { id: 'late_first_in', label: '1st In > 9:30 AM', count: visit360Audit.dayAudits.filter(d => d.flags.isLateFirstIn).length },
                            { id: 'no_visit_after_1pm', label: 'No Visit > 1:00 PM', count: visit360Audit.dayAudits.filter(d => d.flags.isNoVisitAfter1Pm).length },
                            { id: 'other_visits', label: 'Other / Office Visits', count: visit360Audit.dayAudits.filter(d => d.flags.hasOtherVisits).length },
                            { id: 'jhpms_no_edu', label: 'JHPMS Yes / EduStat No', count: visit360Audit.dayAudits.filter(d => d.flags.hasJhpmsEduGap).length },
                        ];

                        const renderDistPill = (distObj) => {
                            if (!distObj) return null;
                            const distVal = distObj.distance;
                            const prefixSymbol = distObj.isApprox ? '≈' : '';
                            const label = distVal < 1000 ? `${prefixSymbol}${distVal.toFixed(0)}m` : `${prefixSymbol}${(distVal / 1000).toFixed(1)} km`;
                            let colorClass = 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/40';
                            if (distVal > 1000) {
                                colorClass = 'bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-300 dark:border-rose-800';
                            } else if (distVal > 500) {
                                colorClass = 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-900/40';
                            } else if (distVal >= 100) {
                                colorClass = 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/40';
                            }
                            return (
                                <span className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${colorClass}`} title={distObj.tooltip}>
                                    📍 In/Out Dist: {label}
                                </span>
                            );
                        };

                        const renderSubmitPill = (submitEval) => {
                            if (!submitEval || submitEval.status === 'NO_SUBMIT_TIME') {
                                return (
                                    <span className="px-2 py-0.5 rounded-md border text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700">
                                        No submitdate
                                    </span>
                                );
                            }
                            let cls = 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800';
                            if (submitEval.isGap) {
                                cls = 'bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-300 dark:border-rose-800';
                            } else if (submitEval.isGrace) {
                                cls = 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800';
                            } else if (submitEval.status === 'SAME_DAY_OK_NO_360') {
                                cls = 'bg-cyan-50 dark:bg-cyan-950/30 text-cyan-700 dark:text-cyan-400 border-cyan-200 dark:border-cyan-800';
                            }
                            return (
                                <div className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex flex-wrap items-center gap-1.5 ${cls}`}>
                                    <span>⏱ {submitEval.label}:</span>
                                    <span className="font-semibold opacity-90">{submitEval.shortText}</span>
                                </div>
                            );
                        };

                        const renderTrackingCardBody = (s360, distObj, isAutoOut, isOver1Km) => (
                            <div className="space-y-2.5">
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                                    <span className="bg-teal-50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-400 px-2 py-0.5 rounded-md border border-teal-200/70 dark:border-teal-900/40">
                                        In: {formatTimeAMPM(s360.in_time)}
                                    </span>
                                    <span className="bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 px-2 py-0.5 rounded-md border border-rose-200/70 dark:border-rose-900/40">
                                        Out: {formatTimeAMPM(s360.out_time)}
                                    </span>
                                    <span className="bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-400 px-2 py-0.5 rounded-md border border-indigo-200/70 dark:border-indigo-900/40">
                                        Duration: {Number(s360.duration || 0).toFixed(1)} Hrs
                                    </span>
                                    {renderDistPill(distObj)}
                                    {isAutoOut && (
                                        <span className="px-2 py-0.5 rounded-md border text-[11px] font-extrabold bg-orange-100 dark:bg-orange-950/40 text-orange-800 dark:text-orange-300 border-orange-300 dark:border-orange-800">
                                            🚪 In Only — Auto Visit-Out
                                        </span>
                                    )}
                                    {isOver1Km && (
                                        <span className="px-2 py-0.5 rounded-md border text-[11px] font-extrabold bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-300 dark:border-rose-800">
                                            &gt; 1 KM Gap
                                        </span>
                                    )}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 space-y-1 bg-slate-50 dark:bg-slate-950/40 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800/60">
                                    <div><strong className="text-slate-700 dark:text-slate-300">GPS Entry:</strong> {s360.in_address || 'Address not captured'}</div>
                                    {s360.out_address && (
                                        <div><strong className="text-slate-700 dark:text-slate-300">GPS Exit:</strong> {s360.out_address}</div>
                                    )}
                                    {s360.remarks && (
                                        <div className={`pt-1 border-t border-slate-200/60 dark:border-slate-800/60 ${isAutoOut ? 'text-orange-700 dark:text-orange-300 font-semibold' : 'italic'}`}>
                                            <strong>Remarks:</strong> {s360.remarks}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );

                        return (
                        <div className="space-y-4 animate-fade-in">
                            {/* Executive Audit Summary Dashboard (Before Details) */}
                            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                                    <div>
                                        <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-2">
                                            <ClockIcon className="w-4 h-4 text-teal-600" />
                                            Visit 360 &amp; Compliance Audit Summary
                                        </h3>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                            School vs 360 Sync, Field Duration (&lt;4h), In/Out GPS (&gt;1km), Auto Visit-Out, JHPMS vs EduStat &amp; Submit Time (≤ Out+1h &amp; ≤ 4 PM)
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
                                            <button
                                                onClick={() => setAuditViewMode('timeline')}
                                                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${auditViewMode === 'timeline' ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
                                            >
                                                Day Timeline
                                            </button>
                                            <button
                                                onClick={() => setAuditViewMode('table')}
                                                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${auditViewMode === 'table' ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
                                            >
                                                Exceptions Table ({visit360Audit.exceptionRows.length})
                                            </button>
                                        </div>
                                        <button
                                            onClick={handleExportVisit360Audit}
                                            className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold shadow-sm transition"
                                        >
                                            Export Audit Excel
                                        </button>
                                    </div>
                                </div>

                                {/* Row 1: Attendance, 360 Visit Days vs Max CC, JHPMS Visit vs 360 & Match Split */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                    <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 p-3.5 rounded-xl">
                                        <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Tracked Shift &amp; Avg</div>
                                        <div className="text-xl font-black text-teal-700 dark:text-teal-400 mt-1">{trackingStats.activeDaysCount} Days <span className="text-sm font-bold text-slate-500">· {trackingStats.totalShiftHours}h</span></div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">Avg Shift: <strong>{trackingStats.avgShift}h/day</strong> · Avg School: <strong>{trackingStats.avgSchoolTime}m</strong></div>
                                    </div>

                                    {(() => {
                                        const myVisitDays = trackingStats.ccVisitDays360 || 0;
                                        const benchMax = Math.max(peerBenchmark.maxPeerDays || 0, myVisitDays);
                                        const benchPct = benchMax > 0 ? Math.round((myVisitDays / benchMax) * 100) : null;
                                        const benchGap = Math.max(0, benchMax - myVisitDays);
                                        return (
                                            <div className="bg-teal-50/45 dark:bg-teal-950/20 border border-teal-200/80 dark:border-teal-800/50 p-3.5 rounded-xl">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-[10px] uppercase font-bold text-teal-800 dark:text-teal-300 tracking-wider">360 Visit Days vs Max CC</span>
                                                    {benchPct !== null && (
                                                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${benchPct >= 90 ? 'bg-emerald-100 text-emerald-700' : benchPct >= 70 ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700'}`}>
                                                            {benchPct}%
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-xl font-black text-teal-700 dark:text-teal-300 mt-1">
                                                    {myVisitDays} <span className="text-sm font-bold text-slate-500">/ {benchMax} Days</span>
                                                    {benchGap > 0 && <span className="text-xs font-extrabold text-rose-600 ml-1.5">(-{benchGap}d)</span>}
                                                </div>
                                                <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug" title={`Benchmark CC: ${peerBenchmark.maxPeerCCName} (${benchMax} days)`}>
                                                    <span className="block truncate">Max: <strong>{peerBenchmark.maxPeerCCName}</strong> ({benchMax}d{peerBenchmark.tiedCount > 0 ? ` +${peerBenchmark.tiedCount}` : ''})</span>
                                                    <span><strong>{trackingStats.schoolVisitDays360 || 0} Sch</strong> + <strong>{trackingStats.otherOnlyVisitDays360 || 0} Other-only</strong> · Shift-only: <strong>{trackingStats.dayShiftOnlyDays360 || 0}d</strong></span>
                                                </div>
                                            </div>
                                        );
                                    })()}

                                    <button
                                        onClick={() => setAuditFilter(auditFilter === 'jhpms_visit_no_360' ? 'all' : 'jhpms_visit_no_360')}
                                        className={`text-left p-3.5 rounded-xl border transition ${auditFilter === 'jhpms_visit_no_360' ? 'ring-2 ring-rose-500 bg-rose-50 dark:bg-rose-950/30 border-rose-400' : 'bg-rose-50/40 dark:bg-rose-950/15 border-rose-200/80 dark:border-rose-900/40 hover:border-rose-400'}`}
                                    >
                                        <div className="text-[10px] uppercase font-bold text-rose-800 dark:text-rose-400 tracking-wider">JHPMS Visit Updated, 360 Missing</div>
                                        <div className={`text-xl font-black mt-1 ${(trackingStats.totalPortalOnlyVisits || 0) > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-600'}`}>
                                            {trackingStats.portalOnlyDaysCount || 0} Days <span className="text-sm font-bold text-slate-600 dark:text-slate-400">({trackingStats.totalPortalOnlyVisits || 0} Visits)</span>
                                        </div>
                                        <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                                            Full Day 0-Punch in 360: <strong className="text-rose-700">{trackingStats.portalVisitZero360DaysCount || 0} Days</strong>
                                        </div>
                                    </button>

                                    <button
                                        onClick={() => setAuditFilter(auditFilter === 'mismatch' ? 'all' : 'mismatch')}
                                        className={`text-left p-3.5 rounded-xl border transition ${auditFilter === 'mismatch' ? 'ring-2 ring-rose-500 bg-rose-50/70 dark:bg-rose-950/30 border-rose-300' : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/60 hover:border-rose-300'}`}
                                    >
                                        <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">School vs 360 Match Status</div>
                                        <div className="text-xl font-black text-slate-800 dark:text-white mt-1">
                                            <span className="text-emerald-600 dark:text-emerald-400">{trackingStats.totalMatchedVisits} Matched</span>
                                            <span className="text-sm font-extrabold text-rose-600 dark:text-rose-400 ml-2">/ {trackingStats.discrepancyCount} Unmatched</span>
                                        </div>
                                        <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                                            360 Missing: <strong className="text-rose-600">{trackingStats.totalPortalOnlyVisits}</strong> · Report Pending: <strong className="text-amber-600">{trackingStats.total360OnlyVisits}</strong>
                                        </div>
                                    </button>
                                </div>

                                {/* Row 2: Field Timing Discipline (<4h School, <4h Working, >9:30 AM, No Visit >1 PM) */}
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                                    <button
                                        onClick={() => setAuditFilter(auditFilter === 'below_4hr' ? 'all' : 'below_4hr')}
                                        className={`text-left p-3.5 rounded-xl border transition ${auditFilter === 'below_4hr' ? 'ring-2 ring-amber-500 bg-amber-50/70 dark:bg-amber-950/30 border-amber-300' : 'bg-amber-50/40 dark:bg-amber-950/15 border-amber-200/80 dark:border-amber-900/40 hover:border-amber-400'}`}
                                    >
                                        <div className="text-[10px] uppercase font-bold text-amber-800 dark:text-amber-400 tracking-wider">Single Day School Time &lt; 4 Hrs</div>
                                        <div className="text-xl font-black text-amber-700 dark:text-amber-300 mt-1">
                                            {trackingStats.below4HrDaysCount} Days
                                        </div>
                                        <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                                            {trackingStats.below4HrDates.length > 0
                                                ? `e.g. ${trackingStats.below4HrDates.slice(0, 2).map(d => `${formatDate(d.date)} (${d.schoolHours}h)`).join(', ')}`
                                                : 'All tracked days ≥ 4.0 hrs in schools'}
                                        </div>
                                    </button>

                                    <button
                                        onClick={() => setAuditFilter(auditFilter === 'below_4hr_working' ? 'all' : 'below_4hr_working')}
                                        className={`text-left p-3.5 rounded-xl border transition ${auditFilter === 'below_4hr_working' ? 'ring-2 ring-cyan-500 bg-cyan-50/70 dark:bg-cyan-950/30 border-cyan-300' : 'bg-cyan-50/40 dark:bg-cyan-950/15 border-cyan-200/80 dark:border-cyan-900/40 hover:border-cyan-400'}`}
                                    >
                                        <div className="text-[10px] uppercase font-bold text-cyan-800 dark:text-cyan-400 tracking-wider">Working Time &lt; 4 Hrs (Sch + Other/Office)</div>
                                        <div className="text-xl font-black text-cyan-700 dark:text-cyan-300 mt-1">
                                            {trackingStats.below4HrWorkingDaysCount || 0} Days
                                        </div>
                                        <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                                            {trackingStats.below4HrWorkingDates?.length > 0
                                                ? `e.g. ${trackingStats.below4HrWorkingDates.slice(0, 2).map(d => `${formatDate(d.date)} (${d.workingHours}h)`).join(', ')}`
                                                : 'School + Other/Office ≥ 4.0 hrs all days'}
                                        </div>
                                    </button>

                                    <button
                                        onClick={() => setAuditFilter(auditFilter === 'late_first_in' ? 'all' : 'late_first_in')}
                                        className={`text-left p-3.5 rounded-xl border transition ${auditFilter === 'late_first_in' ? 'ring-2 ring-orange-500 bg-orange-50 dark:bg-orange-950/30 border-orange-400' : 'bg-orange-50/40 dark:bg-orange-950/15 border-orange-200/80 dark:border-orange-900/40 hover:border-orange-400'}`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[10px] uppercase font-bold text-orange-800 dark:text-orange-400 tracking-wider">1st School In &gt; 9:30 AM</span>
                                            {trackingStats.firstInOnTimePct !== null && (
                                                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${trackingStats.firstInOnTimePct >= 80 ? 'bg-emerald-100 text-emerald-700' : 'bg-orange-100 text-orange-800'}`}>
                                                    {trackingStats.firstInOnTimePct}% ≤ 9:30
                                                </span>
                                            )}
                                        </div>
                                        <div className={`text-xl font-black mt-1 ${(trackingStats.lateFirstInDaysCount || 0) > 0 ? 'text-orange-700 dark:text-orange-300' : 'text-emerald-600'}`}>
                                            {trackingStats.lateFirstInDaysCount || 0} <span className="text-sm font-bold text-slate-500">/ {trackingStats.totalSchoolDays360 || 0} Sch Days</span>
                                        </div>
                                        <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                                            {(trackingStats.otherOnlyVisitDays360 || 0) > 0 && (
                                                <span className="block text-[10px] text-slate-500">+{trackingStats.otherOnlyVisitDays360} Other-only day(s) (no school visit)</span>
                                            )}
                                            {trackingStats.lateFirstInDates?.length > 0
                                                ? `e.g. ${trackingStats.lateFirstInDates.slice(0, 2).map(d => `${formatDate(d.date)} (${d.timeLabel})`).join(', ')}`
                                                : `On-Time ≤9:30 AM: ${trackingStats.onTimeFirstInDaysCount || 0} days`}
                                        </div>
                                    </button>

                                    <button
                                        onClick={() => setAuditFilter(auditFilter === 'no_visit_after_1pm' ? 'all' : 'no_visit_after_1pm')}
                                        className={`text-left p-3.5 rounded-xl border transition ${auditFilter === 'no_visit_after_1pm' ? 'ring-2 ring-purple-500 bg-purple-50 dark:bg-purple-950/30 border-purple-400' : 'bg-purple-50/40 dark:bg-purple-950/15 border-purple-200/80 dark:border-purple-900/40 hover:border-purple-400'}`}
                                    >
                                        <div className="text-[10px] uppercase font-bold text-purple-800 dark:text-purple-400 tracking-wider">No Visit After 1:00 PM (Early Stop)</div>
                                        <div className={`text-xl font-black mt-1 ${(trackingStats.noVisitAfter1PmDaysCount || 0) > 0 ? 'text-purple-700 dark:text-purple-300' : 'text-emerald-600'}`}>
                                            {trackingStats.noVisitAfter1PmDaysCount || 0} <span className="text-sm font-bold text-slate-500">/ {trackingStats.totalTracked360Days || 0} Days</span>
                                        </div>
                                        <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                                            {trackingStats.noVisitAfter1PmDates?.length > 0
                                                ? `e.g. ${trackingStats.noVisitAfter1PmDates.slice(0, 2).map(d => `${formatDate(d.date)} (${d.lastTimeLabel})`).join(', ')}`
                                                : 'Active school/location updates after 1:00 PM on all days'}
                                        </div>
                                    </button>
                                </div>

                                {/* Row 3: GPS Anomalies, Submit Compliance & JHPMS Class vs EduStat */}
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                                    <button
                                        onClick={() => setAuditFilter(auditFilter === 'auto_out' ? 'all' : 'auto_out')}
                                        className={`text-left p-3.5 rounded-xl border transition ${auditFilter === 'auto_out' ? 'ring-2 ring-orange-500 bg-orange-50/70 dark:bg-orange-950/30 border-orange-300' : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/60 hover:border-orange-300'}`}
                                    >
                                        <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Auto Visit-Out (In Only, No Out)</div>
                                        <div className={`text-xl font-black mt-1 ${trackingStats.autoOutVisitsCount > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-emerald-600'}`}>
                                            {trackingStats.autoOutVisitsCount} Visits
                                        </div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">
                                            Across <strong>{trackingStats.autoOutSchoolsCount} Schools</strong> · <strong>{trackingStats.autoOutDaysCount} Days</strong>
                                        </div>
                                    </button>

                                    <button
                                        onClick={() => setAuditFilter(auditFilter === 'over_1km' ? 'all' : 'over_1km')}
                                        className={`text-left p-3.5 rounded-xl border transition ${auditFilter === 'over_1km' ? 'ring-2 ring-rose-500 bg-rose-50/70 dark:bg-rose-950/30 border-rose-300' : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/60 hover:border-rose-300'}`}
                                    >
                                        <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">In/Out GPS Dist &gt; 1 KM</div>
                                        <div className={`text-xl font-black mt-1 ${trackingStats.over1KmVisitsCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'}`}>
                                            {trackingStats.over1KmDaysCount} Days <span className="text-sm font-bold text-slate-500">({trackingStats.over1KmVisitsCount} Visits)</span>
                                        </div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">Entry vs Exit GPS gap &gt; 1,000m</div>
                                    </button>

                                    <button
                                        onClick={() => setAuditFilter(auditFilter === 'late_submit' ? 'all' : 'late_submit')}
                                        className={`text-left p-3.5 rounded-xl border transition ${auditFilter === 'late_submit' ? 'ring-2 ring-rose-500 bg-rose-50 dark:bg-rose-950/30 border-rose-400' : 'bg-rose-50/40 dark:bg-rose-950/15 border-rose-200/80 dark:border-rose-900/40 hover:border-rose-400'}`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[10px] uppercase font-bold text-rose-800 dark:text-rose-400 tracking-wider">Submit Time vs Out Compliance</span>
                                            {sAudit.compliantRatePct !== null && (
                                                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${sAudit.compliantRatePct >= 80 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                                                    {sAudit.compliantRatePct}% Timely
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-xl font-black text-rose-700 dark:text-rose-400 mt-1">
                                            {sAudit.lateGapVisitsCount || 0} Late Visits <span className="text-sm font-bold text-slate-600 dark:text-slate-400">({sAudit.lateGapDaysCount || 0} Days)</span>
                                        </div>
                                        <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                                            On-Site: <strong className="text-emerald-700">{sAudit.onSiteCount || 0}</strong> · Grace (≤+1h): <strong className="text-amber-700">{sAudit.graceCount || 0}</strong> · &gt;4PM w/o 360: <strong className="text-rose-700">{sAudit.lateWithout360Count || 0}</strong>
                                        </div>
                                    </button>

                                    <button
                                        onClick={() => setAuditFilter(auditFilter === 'jhpms_no_edu' ? 'all' : 'jhpms_no_edu')}
                                        className={`text-left p-3.5 rounded-xl border transition ${auditFilter === 'jhpms_no_edu' ? 'ring-2 ring-indigo-500 bg-indigo-50 dark:bg-indigo-950/30 border-indigo-400' : 'bg-indigo-50/40 dark:bg-indigo-950/15 border-indigo-200/80 dark:border-indigo-900/40 hover:border-indigo-400'}`}
                                    >
                                        <div className="text-[10px] uppercase font-bold text-indigo-800 dark:text-indigo-400 tracking-wider">JHPMS Class Updated, EduStat Missing</div>
                                        <div className="text-xl font-black text-indigo-700 dark:text-indigo-300 mt-1">
                                            {trackingStats.jhpmsNoEdustatDaysCount} Days <span className="text-sm font-bold text-slate-500">({trackingStats.jhpmsNoEdustatSchoolDaysCount} School-Days)</span>
                                        </div>
                                        <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                                            Across <strong>{trackingStats.jhpmsNoEdustatSchoolsCount}</strong> assigned schools in active date range
                                        </div>
                                    </button>
                                </div>

                                {/* Quick Filter Pills */}
                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                    {filterTabs.map(ft => (
                                        <button
                                            key={ft.id}
                                            onClick={() => setAuditFilter(ft.id)}
                                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition flex items-center gap-1.5 ${
                                                auditFilter === ft.id
                                                    ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                                                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                                            }`}
                                        >
                                            <span>{ft.label}</span>
                                            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${auditFilter === ft.id ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'}`}>
                                                {ft.count}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Exception Summary Table View OR Paired Day Timeline View */}
                            {auditViewMode === 'table' ? (
                                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                                    <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                                        <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                                            Audit Exceptions Register ({visit360Audit.exceptionRows.length})
                                        </span>
                                    </div>
                                    {visit360Audit.exceptionRows.length === 0 ? (
                                        <div className="p-8 text-center text-xs text-slate-400">No mismatches, late submissions, auto-outs, or &gt;1 KM alerts detected.</div>
                                    ) : (
                                        <div className="overflow-x-auto max-h-[520px]">
                                            <table className="w-full text-left border-collapse text-xs">
                                                <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0 text-[10px] uppercase text-slate-600 dark:text-slate-300">
                                                    <tr>
                                                        <th className="py-2.5 px-3">Date</th>
                                                        <th className="py-2.5 px-3">School Name</th>
                                                        <th className="py-2.5 px-3">UDISE</th>
                                                        <th className="py-2.5 px-3">Exception Type</th>
                                                        <th className="py-2.5 px-3">Audit Detail</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                    {visit360Audit.exceptionRows.map((row, i) => (
                                                        <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                                            <td className="py-2 px-3 font-bold whitespace-nowrap text-slate-700 dark:text-slate-300">{formatDate(row.date)}</td>
                                                            <td className="py-2 px-3 font-bold text-slate-800 dark:text-slate-200">{row.schoolName}</td>
                                                            <td className="py-2 px-3 font-mono text-[11px] text-slate-500">{row.udise || '-'}</td>
                                                            <td className="py-2 px-3 whitespace-nowrap">
                                                                <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900">
                                                                    {row.category}
                                                                </span>
                                                            </td>
                                                            <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{row.detail}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {filteredAuditDays.length === 0 ? (
                                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-gray-400 dark:text-slate-500">
                                            <ClockIcon className="w-10 h-10 mx-auto mb-2 opacity-35" />
                                            <p className="text-sm font-bold">No days match the selected filter in this date range.</p>
                                        </div>
                                    ) : (
                                        filteredAuditDays.map((day) => {
                                            const isCollapsed = Boolean(collapsedAuditDays[day.date]);
                                            const isEduExpanded = Boolean(expandedEduGapDays[day.date]);
                                            return (
                                                <div key={day.date} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition">
                                                    {/* Unified Compact Day Header */}
                                                    <div
                                                        onClick={() => setCollapsedAuditDays(p => ({ ...p, [day.date]: !p[day.date] }))}
                                                        className="cursor-pointer bg-slate-50 dark:bg-slate-800/60 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-3 border-l-[5px] border-l-teal-600"
                                                    >
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <CalendarIcon className="w-4 h-4 text-teal-600" />
                                                            <span className="text-sm font-black text-slate-800 dark:text-white">{formatDate(day.date)}</span>
                                                            <span className="text-[10px] bg-indigo-100/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full font-bold uppercase">
                                                                {new Date(day.date).toLocaleDateString('en-IN', { weekday: 'short' })}
                                                            </span>
                                                            {day.matchedRows.length > 0 && (
                                                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                                                                    {day.matchedRows.length} Matched ✅
                                                                </span>
                                                            )}
                                                            {day.flags.hasMismatch && (
                                                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400">
                                                                    {day.portalOnlyRows.length + day.trackingOnlyRows.length} Mismatch
                                                                </span>
                                                            )}
                                                            {day.flags.hasLateSubmit && (
                                                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200">
                                                                    ⏱ Late Submit
                                                                </span>
                                                            )}
                                                            {day.flags.hasAutoOut && (
                                                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 border border-orange-200">
                                                                    🚪 Auto Visit-Out
                                                                </span>
                                                            )}
                                                            {day.flags.isBelow4HrDay && (
                                                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                                                                    ⌛ &lt;4h in Schools ({day.totalSchoolHours360.toFixed(1)}h)
                                                                </span>
                                                            )}
                                                            {day.firstSchoolInLabel && (
                                                                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                                                                    day.flags.isLateFirstIn
                                                                        ? 'bg-orange-100 text-orange-800 border-orange-300'
                                                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                                }`}>
                                                                    🕘 1st In: {day.firstSchoolInLabel} {day.flags.isLateFirstIn ? '(>9:30)' : '✓'}
                                                                </span>
                                                            )}
                                                            {day.flags.isNoVisitAfter1Pm && (
                                                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-300">
                                                                    🕐 No Visit &gt;1 PM ({day.lastLocationTimeLabel || '0 Visits'})
                                                                </span>
                                                            )}
                                                            {day.otherLocationRows?.length > 0 && (
                                                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-300">
                                                                    🏢 {day.otherLocationRows.length} Other/Office ({day.totalOtherHours360.toFixed(1)}h)
                                                                </span>
                                                            )}
                                                            {day.flags.isBelow4HrWorkingDay && day.totalOtherHours360 > 0 && (
                                                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800 border border-cyan-300">
                                                                    💼 Working &lt;4h ({day.totalWorkingHours360.toFixed(1)}h)
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                                                            {day.dayInOut ? (
                                                                <span className="bg-white dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                                                                    Shift: <strong className="text-teal-700 dark:text-teal-400">{formatTimeAMPM(day.dayInOut.in_time)} – {formatTimeAMPM(day.dayInOut.out_time)}</strong> ({Number(day.dayInOut.duration || 0).toFixed(1)}h) · Schools: <strong>{day.totalSchoolHours360.toFixed(1)}h</strong>
                                                                    {day.totalOtherHours360 > 0 && <> · Work (Sch+Oth): <strong className="text-cyan-700 dark:text-cyan-400">{day.totalWorkingHours360.toFixed(1)}h</strong></>}
                                                                </span>
                                                            ) : (
                                                                <span className="text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1 rounded-lg border border-amber-200/70">
                                                                    ⚠️ Shift Log Missing
                                                                </span>
                                                            )}
                                                            <span className="text-[11px] text-slate-400 px-1">{isCollapsed ? '▼' : '▲'}</span>
                                                        </div>
                                                    </div>

                                                    {!isCollapsed && (
                                                        <div className="p-4 space-y-3 bg-white dark:bg-slate-900">
                                                            {/* 1. Paired Matched Rows (360 GPS directly opposite Portal Submit) */}
                                                            {day.matchedRows.map((m, idx) => (
                                                                <div key={idx} className="rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/15 dark:bg-slate-950/20 overflow-hidden">
                                                                    <div className="px-3.5 py-2 bg-emerald-50/60 dark:bg-emerald-950/25 border-b border-emerald-100 dark:border-emerald-900/30 flex flex-wrap items-center justify-between gap-2">
                                                                        <div>
                                                                            <span className="text-xs font-black text-slate-800 dark:text-slate-100">{m.tracking.place_name || m.portal.school_name || 'Unknown School'}</span>
                                                                            <span className="text-[10px] font-mono text-slate-500 ml-2 font-bold">UDISE: {m.tracking.udise_code || m.portal.udise_code}</span>
                                                                        </div>
                                                                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                                                                            Matched &amp; GPS Verified ✅
                                                                        </span>
                                                                    </div>
                                                                    <div className="p-3.5 grid grid-cols-1 lg:grid-cols-2 gap-4 lg:divide-x lg:divide-slate-200 lg:dark:divide-slate-800">
                                                                        <div>
                                                                            <div className="text-[10px] font-extrabold uppercase text-teal-700 dark:text-teal-400 mb-1.5">Visit 360 App GPS Log</div>
                                                                            {renderTrackingCardBody(m.tracking, m.distObj, m.isAutoOut, m.isOver1Km)}
                                                                        </div>
                                                                        <div className="lg:pl-4 space-y-2">
                                                                            <div className="text-[10px] font-extrabold uppercase text-indigo-700 dark:text-indigo-400 mb-1.5">Portal Visit Report &amp; Submit Audit</div>
                                                                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                                                                                {m.portal.visit_type && (
                                                                                    <span className="bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-400 px-2 py-0.5 rounded-md border border-indigo-200/70">
                                                                                        Type: {m.portal.visit_type}
                                                                                    </span>
                                                                                )}
                                                                                {m.submitEval.submitLabel && (
                                                                                    <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                                                                                        Submit Time: {m.submitEval.submitLabel}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            {renderSubmitPill(m.submitEval)}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            ))}

                                                            {/* 2. Unmatched Exceptions (Only rendered if present) */}
                                                            {(day.portalOnlyRows.length > 0 || day.trackingOnlyRows.length > 0) && (
                                                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                                                                    {day.portalOnlyRows.map((pItem, idx) => (
                                                                        <div key={`p-${idx}`} className="p-3.5 rounded-xl border-2 border-rose-200 dark:border-rose-900/50 bg-rose-50/20 dark:bg-rose-950/10 space-y-2">
                                                                            <div className="flex items-start justify-between gap-2">
                                                                                <div>
                                                                                    <div className="text-xs font-black text-slate-800 dark:text-slate-100">{pItem.portal.school_name || pItem.portal.school || 'Unknown School'}</div>
                                                                                    <div className="text-[10px] font-mono text-slate-500 font-bold">UDISE: {pItem.portal.udise_code}</div>
                                                                                </div>
                                                                                <span className="text-[9.5px] font-black uppercase px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">
                                                                                    Portal Only · 360 Missing ⚠️
                                                                                </span>
                                                                            </div>
                                                                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                                                                                {pItem.portal.visit_type && (
                                                                                    <span className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded border border-indigo-200/70">Type: {pItem.portal.visit_type}</span>
                                                                                )}
                                                                                {pItem.submitEval.submitLabel && (
                                                                                    <span className="bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded border border-slate-200">Submit: {pItem.submitEval.submitLabel}</span>
                                                                                )}
                                                                            </div>
                                                                            {renderSubmitPill(pItem.submitEval)}
                                                                        </div>
                                                                    ))}

                                                                    {day.trackingOnlyRows.map((tItem, idx) => (
                                                                        <div key={`t-${idx}`} className="p-3.5 rounded-xl border-2 border-amber-200 dark:border-amber-900/50 bg-amber-50/20 dark:bg-amber-950/10 space-y-2">
                                                                            <div className="flex items-start justify-between gap-2">
                                                                                <div>
                                                                                    <div className="text-xs font-black text-slate-800 dark:text-slate-100">{tItem.tracking.place_name || 'Unknown School'}</div>
                                                                                    <div className="text-[10px] font-mono text-slate-500 font-bold">UDISE: {tItem.tracking.udise_code || 'N/A'}</div>
                                                                                </div>
                                                                                <span className="text-[9.5px] font-black uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                                                                                    360 Only · Report Pending ⚠️
                                                                                </span>
                                                                            </div>
                                                                            {renderTrackingCardBody(tItem.tracking, tItem.distObj, tItem.isAutoOut, tItem.isOver1Km)}
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}

                                                            {/* 2B. Other / Office Visits (DEO, BEEO, Non-School Locations) */}
                                                            {day.otherLocationRows?.length > 0 && (
                                                                <div className="rounded-xl border border-sky-200 dark:border-sky-900/50 bg-sky-50/30 dark:bg-sky-950/15 p-3 space-y-2">
                                                                    <div className="text-[10.5px] font-black uppercase tracking-wider text-sky-800 dark:text-sky-300 flex items-center justify-between">
                                                                        <span>🏢 Other / Office Visits ({day.otherLocationRows.length}) — DEO / BEEO / Field</span>
                                                                        <span>Total: {day.totalOtherHours360.toFixed(1)} Hrs</span>
                                                                    </div>
                                                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                                                                        {day.otherLocationRows.map((oItem, idx) => (
                                                                            <div key={`oth-${idx}`} className="p-3 rounded-xl border border-sky-200 dark:border-sky-800/50 bg-white dark:bg-slate-900 space-y-2 shadow-sm">
                                                                                <div className="flex items-start justify-between gap-2">
                                                                                    <div>
                                                                                        <div className="text-xs font-black text-slate-800 dark:text-slate-100">{oItem.tracking.place_name || 'Other Location / Office'}</div>
                                                                                        {oItem.tracking.udise_code && <div className="text-[10px] font-mono text-slate-500 font-bold">Ref/Code: {oItem.tracking.udise_code}</div>}
                                                                                    </div>
                                                                                    <span className="text-[9.5px] font-black uppercase px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                                                                                        {oItem.tracking.visit_type || 'Other / Office'}
                                                                                    </span>
                                                                                </div>
                                                                                {renderTrackingCardBody(oItem.tracking, oItem.distObj, oItem.isAutoOut, oItem.isOver1Km)}
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                            )}

                                                            {/* 3. Day JHPMS vs EduStat Sync Footer */}
                                                            {(day.jhpmsUpdatedCount > 0 || day.edustatUpdatedCount > 0) && (
                                                                <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800 text-[11px] flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
                                                                    <div className="flex flex-wrap items-center gap-3 font-semibold">
                                                                        <span>Cluster Sync on {formatDate(day.date)}:</span>
                                                                        <span className="text-teal-700 dark:text-teal-400">JHPMS Updated: <strong>{day.jhpmsUpdatedCount}</strong> schools</span>
                                                                        <span className="text-indigo-700 dark:text-indigo-400">EduStat Synced: <strong>{day.edustatUpdatedCount}</strong> schools</span>
                                                                        {day.jhpmsOnlyNoEdustatList.length > 0 && (
                                                                            <button
                                                                                onClick={() => setExpandedEduGapDays(p => ({ ...p, [day.date]: !p[day.date] }))}
                                                                                className="text-rose-700 dark:text-rose-400 font-extrabold underline hover:no-underline"
                                                                            >
                                                                                JHPMS Yes / EduStat No: {day.jhpmsOnlyNoEdustatList.length} schools {isEduExpanded ? '▲' : '▼'}
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                    {isEduExpanded && day.jhpmsOnlyNoEdustatList.length > 0 && (
                                                                        <div className="w-full bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/40 rounded-lg p-2 text-[10.5px] flex flex-wrap gap-1.5">
                                                                            {day.jhpmsOnlyNoEdustatList.map((sc, sIdx) => (
                                                                                <span key={sIdx} className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-slate-700 dark:text-slate-300 font-semibold">
                                                                                    {sc.schoolName} ({sc.udise})
                                                                                </span>
                                                                            ))}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            )}
                        </div>
                        );
                    })()}

                    {selectedAnalysisTab === 'outcomes' && (
                        <div className="space-y-6">
                            {/* 1. Alerts Banner */}
                            {activeAlerts.length > 0 && (
                                <div className="space-y-2">
                                    <h3 className="text-xs font-black uppercase tracking-wider text-red-800 dark:text-red-405 flex items-center gap-1.5">
                                        <AlertIcon className="w-4 h-4 text-rose-500 animate-pulse" /> Urgent Alerts & Action Items ({activeAlerts.length})
                                    </h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        {activeAlerts.slice(0, 4).map((alert, idx) => (
                                            <div key={idx} className={`p-3.5 rounded-xl border flex items-start gap-2.5 shadow-sm text-xs leading-relaxed font-bold ${
                                                alert.type === 'danger' 
                                                    ? 'bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 border-red-200/50' 
                                                    : 'bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 border-amber-200/50'
                                            }`}>
                                                <span className="text-base">{alert.type === 'danger' ? '🔴' : '⚠️'}</span>
                                                <div>
                                                    <div className="font-extrabold uppercase tracking-wide text-[10px] mb-0.5">{alert.title}</div>
                                                    <div>{alert.message}</div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* 2. Leaderboard & Summary Stats */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                {/* Leaderboard Card */}
                                <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-5 shadow-md">
                                    <h3 className="text-xs font-black uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3 border-b border-gray-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                                        <TrophyIcon className="w-4 h-4" /> CC / DEF Performance Leaderboard
                                    </h3>
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-[11px] font-bold text-slate-700 dark:text-slate-350">
                                            <thead>
                                                <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] text-gray-500 uppercase tracking-wider text-left">
                                                    <th className="py-2 px-1">Rank</th>
                                                    <th className="py-2">CC Name</th>
                                                    <th className="py-2 text-center">Visits</th>
                                                    <th className="py-2 text-center">Sync Gain (Hrs)</th>
                                                    <th className="py-2 text-center">Class Growth</th>
                                                    <th className="py-2 text-right">Impact Score</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {leaderBoardData.slice(0, 10).map((cc, idx) => {
                                                    const isCurrent = cc.ccName.trim().toLowerCase() === selectedCC.trim().toLowerCase();
                                                    return (
                                                        <tr key={idx} className={`border-b border-slate-100/50 dark:border-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                                                            isCurrent ? 'bg-teal-50/40 dark:bg-teal-950/20 text-teal-700 dark:text-teal-400 font-extrabold' : ''
                                                        }`}>
                                                            <td className="py-2.5 px-1 font-black">
                                                                {idx === 0 ? '🥇 1' : idx === 1 ? '🥈 2' : idx === 2 ? '🥉 3' : `#${idx + 1}`}
                                                            </td>
                                                            <td className="py-2.5">{cc.ccName}</td>
                                                            <td className="py-2.5 text-center font-mono">{cc.visitCount}</td>
                                                            <td className="py-2.5 text-center text-emerald-600 font-mono">+{cc.syncGain.toFixed(1)}h</td>
                                                            <td className="py-2.5 text-center text-teal-600 font-mono">+{cc.classGain.toFixed(1)}/d</td>
                                                            <td className="py-2.5 text-right font-black text-xs text-indigo-700 dark:text-indigo-405">{cc.totalImpact}/100</td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {/* Impact Metrics Card */}
                                <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-5 shadow-md flex flex-col justify-between">
                                    <div>
                                        <h3 className="text-xs font-black uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3 border-b border-gray-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                                            <TrendUpIcon className="w-4 h-4" /> CC Visit Impact Summary
                                        </h3>
                                        <div className="space-y-4">
                                            <div>
                                                <div className="flex justify-between text-xs mb-1">
                                                    <span className="font-extrabold text-slate-650 dark:text-slate-300">Sync Recovery Success</span>
                                                    <span className="font-black text-emerald-600">
                                                        {Math.round((visitOutcomes.filter(o => o.deltaSync > 0).length / (visitOutcomes.length || 1)) * 100)}%
                                                    </span>
                                                </div>
                                                <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                                                    <div 
                                                        className="bg-emerald-500 h-full rounded-full" 
                                                        style={{ width: `${Math.round((visitOutcomes.filter(o => o.deltaSync > 0).length / (visitOutcomes.length || 1)) * 100)}%` }}
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <div className="flex justify-between text-xs mb-1">
                                                    <span className="font-extrabold text-slate-650 dark:text-slate-300">Class Count Boost</span>
                                                    <span className="font-black text-teal-600">
                                                        {Math.round((visitOutcomes.filter(o => o.deltaIct > 0 || o.deltaSmart > 0).length / (visitOutcomes.length || 1)) * 100)}%
                                                    </span>
                                                </div>
                                                <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                                                    <div 
                                                        className="bg-teal-500 h-full rounded-full" 
                                                        style={{ width: `${Math.round((visitOutcomes.filter(o => o.deltaIct > 0 || o.deltaSmart > 0).length / (visitOutcomes.length || 1)) * 100)}%` }}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 text-[10.5px] leading-relaxed text-gray-500 dark:text-slate-400 font-bold">
                                        💡 <strong>Data Analyst Insight:</strong> Schools visited by {selectedCC} show a positive impact in computer activity and logs. Focus on schools showing "No Impact" to maximize visit quality.
                                    </div>
                                </div>
                            </div>

                            {/* 3. Pre-vs-Post Impact Table */}
                            <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-5 shadow-md">
                                <h3 className="text-xs font-black uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-4 border-b border-gray-100 dark:border-slate-800 pb-2 flex items-center gap-1.5">
                                    <BarChartIcon className="w-4 h-4" /> School-Wise Visit Impact Analysis (Pre-Visit vs. Post-Visit)
                                </h3>
                                {visitOutcomes.length === 0 ? (
                                    <p className="text-xs text-gray-400 dark:text-slate-500 py-8 text-center italic border border-dashed border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/30">
                                        No visit outcomes computed for this Coordinator in the selected period.
                                    </p>
                                ) : (
                                    <div className="space-y-4">
                                        {visitOutcomes.map((item, idx) => {
                                            const hasPending = item.totalDevices > item.installedDevices;
                                            return (
                                                <div key={idx} className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/30 dark:bg-slate-900/40 relative shadow-sm hover:shadow transition">
                                                    {/* Row Header */}
                                                    <div className="flex justify-between items-start gap-4 flex-wrap pb-3 border-b border-slate-100 dark:border-slate-800/65 mb-3">
                                                        <div>
                                                            <span className="text-[10px] font-extrabold uppercase tracking-wide bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-400 px-2 py-0.5 rounded mr-2">
                                                                {formatDate(item.visitDate)}
                                                            </span>
                                                            <strong className="text-xs text-slate-800 dark:text-slate-200">{item.schoolName}</strong>
                                                            <span className="text-[10px] text-gray-400 font-bold ml-2 font-mono">UDISE: {item.udise}</span>
                                                        </div>
                                                        <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded border ${item.color}`}>
                                                            {item.impact === 'High Impact' ? '🟢 High Impact' : item.impact === 'Low Impact' ? '🟡 Low Impact' : '🔴 Action Required'}
                                                        </span>
                                                    </div>

                                                    {/* Pre vs Post Comparison Grid */}
                                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                                        <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800/60">
                                                            <div className="text-[9px] text-gray-400 uppercase tracking-wide font-extrabold mb-1">Daily Active Hours</div>
                                                            <div className="font-extrabold flex justify-between">
                                                                <span className="text-gray-450 dark:text-slate-500 font-bold">Pre: {item.preAvgHours.toFixed(1)}h</span>
                                                                <span className="text-slate-800 dark:text-slate-200">Post: {item.postAvgHours.toFixed(1)}h</span>
                                                            </div>
                                                            <div className={`text-[10px] font-black mt-1 font-mono ${item.deltaHours >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                                                                {item.deltaHours >= 0 ? `+${item.deltaHours.toFixed(1)}h Growth` : `${item.deltaHours.toFixed(1)}h Slump`}
                                                            </div>
                                                        </div>

                                                        <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800/60">
                                                            <div className="text-[9px] text-gray-400 uppercase tracking-wide font-extrabold mb-1">Weekly Sync Days</div>
                                                            <div className="font-extrabold flex justify-between">
                                                                <span className="text-gray-450 dark:text-slate-500 font-bold">Pre: {item.preSyncDays}d</span>
                                                                <span className="text-slate-800 dark:text-slate-200">Post: {item.postSyncDays}d</span>
                                                            </div>
                                                            <div className={`text-[10px] font-black mt-1 font-mono ${item.deltaSync >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                                                                +{item.deltaSync} days recovery
                                                            </div>
                                                        </div>

                                                        <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800/65">
                                                            <div className="text-[9px] text-gray-400 uppercase tracking-wide font-extrabold mb-1">Daily ICT Classes</div>
                                                            <div className="font-extrabold flex justify-between">
                                                                <span className="text-gray-450 dark:text-slate-500 font-bold">Pre: {item.preAvgIct.toFixed(1)}</span>
                                                                <span className="text-slate-800 dark:text-slate-200">Post: {item.postAvgIct.toFixed(1)}</span>
                                                            </div>
                                                            <div className={`text-[10px] font-black mt-1 font-mono ${item.deltaIct >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                                                                +{item.deltaIct.toFixed(1)} classes/day
                                                            </div>
                                                        </div>

                                                        <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800/65">
                                                            <div className="text-[9px] text-gray-400 uppercase tracking-wide font-extrabold mb-1">Daily Smart Classes</div>
                                                            <div className="font-extrabold flex justify-between">
                                                                <span className="text-gray-450 dark:text-slate-500 font-bold">Pre: {item.preAvgSmart.toFixed(1)}</span>
                                                                <span className="text-slate-800 dark:text-slate-200">Post: {item.postAvgSmart.toFixed(1)}</span>
                                                            </div>
                                                            <div className={`text-[10px] font-black mt-1 font-mono ${item.deltaSmart >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                                                                +{item.deltaSmart.toFixed(1)} classes/day
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Auto Action Plan Checklist */}
                                                    <div className="mt-3 bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-150 dark:border-slate-800">
                                                        <div className="text-[9.5px] font-extrabold text-slate-700 dark:text-slate-350 uppercase tracking-wider mb-2">📋 AI-Generated Action Checklist for next visit:</div>
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10.5px] font-semibold text-slate-650 dark:text-slate-400">
                                                            {item.postAvgHours < 2 ? (
                                                                <div className="flex items-center gap-1.5 text-rose-500">
                                                                    ❌ <span>Troubleshoot daily sync (Current: {item.postAvgHours.toFixed(1)}h/day)</span>
                                                                </div>
                                                            ) : (
                                                                <div className="flex items-center gap-1.5 text-emerald-600">
                                                                    ✓ <span>Sync status healthy ({item.postAvgHours.toFixed(1)}h/day)</span>
                                                                </div>
                                                            )}

                                                            {hasPending ? (
                                                                <div className="flex items-center gap-1.5 text-amber-600">
                                                                    ⚠️ <span>Install {item.totalDevices - item.installedDevices} pending Edustat master devices</span>
                                                                </div>
                                                            ) : (
                                                                <div className="flex items-center gap-1.5 text-emerald-600">
                                                                    ✓ <span>All registered hardware installed ({item.installedDevices} PCs)</span>
                                                                </div>
                                                            )}

                                                            {item.postAvgIct < 2.5 ? (
                                                                <div className="flex items-center gap-1.5 text-rose-500">
                                                                    ❌ <span>Push ICT Instructor daily class count (Target: 3/day)</span>
                                                                </div>
                                                            ) : (
                                                                <div className="flex items-center gap-1.5 text-emerald-600">
                                                                    ✓ <span>Daily ICT classes on track ({item.postAvgIct.toFixed(1)}/day)</span>
                                                                </div>
                                                            )}

                                                            {item.postAvgSmart < 1.5 ? (
                                                                <div className="flex items-center gap-1.5 text-amber-600">
                                                                    ⚠️ <span>Motivate subject teachers to utilize Smart TV ({item.postAvgSmart.toFixed(1)}/day)</span>
                                                                </div>
                                                            ) : (
                                                                <div className="flex items-center gap-1.5 text-emerald-600">
                                                                    ✓ <span>Smart class utilization healthy ({item.postAvgSmart.toFixed(1)}/day)</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* Pre-Visit Briefing & Checklist Modal */}
            {selectedPreBriefUdise && (() => {
                const school = schoolsMap[selectedPreBriefUdise];
                if (!school) return null;

                const schoolEdustat = edustatByUdiseMap[selectedPreBriefUdise] || [];
                const sortedEdustat = [...schoolEdustat].sort((a, b) => new Date(b.date) - new Date(a.date));
                const lastSyncDate = sortedEdustat.length > 0 ? formatDate(sortedEdustat[0].date) : 'Never Synced';

                const inventory = edustatMaster.filter(em => String(em.udise).trim() === selectedPreBriefUdise);
                const total = inventory.length;
                const installed = inventory.filter(em => String(em.installed).toLowerCase().includes('yes') || String(em.status).toLowerCase().includes('install')).length;

                const schoolJhpms = jhpmsByUdiseMap[selectedPreBriefUdise] || [];
                const last7DaysJhpms = schoolJhpms.filter(j => {
                    const jd = parseDateLocal(j.date);
                    return jd && (Date.now() - jd.getTime()) <= 7 * 86400000;
                });
                const avgClasses = last7DaysJhpms.length / 7;

                // Calculate devices syncing in last 3 days
                const threeDaysAgo = new Date(Date.now() - 3 * 86400000);
                const recentSyncs = schoolEdustat.filter(e => {
                    const ed = parseDateLocal(e.date);
                    return ed && ed >= threeDaysAgo;
                });
                const uniqueSyncedSerials = new Set(recentSyncs.map(e => e.serial)).size;

                // Find serial numbers of devices that did not sync recently
                const syncedSerials = new Set(recentSyncs.map(e => e.serial));
                const offlineDevices = inventory.filter(d => !syncedSerials.has(d.serial)).map(d => d.serial).slice(0, 3);
                const offlineSerialsStr = offlineDevices.length > 0 ? offlineDevices.join(', ') : 'None';

                // Look up instructor name
                const schoolManpower = manpowerByUdiseMap[selectedPreBriefUdise] || [];
                const instructorName = schoolManpower[0]?.instructorName || schoolManpower[0]?.name || school?.visitor_name || 'श्री विजय कुमार';

                // Calculate last 7 days averages for ICT and Smart
                const last7DaysIct = last7DaysJhpms.filter(j => String(j.labType).toLowerCase().includes('ict'));
                const avgIct = last7DaysIct.length / 7;

                const last7DaysSmart = last7DaysJhpms.filter(j => String(j.labType).toLowerCase().includes('smart'));
                const avgSmart = last7DaysSmart.length / 7;

                const schoolChecklist = (visitsChecklist && visitsChecklist[selectedPreBriefUdise]) || {};
                const syncChecked = !!schoolChecklist.syncChecked;
                const installChecked = !!schoolChecklist.installChecked;
                const ictChecked = !!schoolChecklist.ictChecked;
                const smartChecked = !!schoolChecklist.smartChecked;
                const attendanceChecked = !!schoolChecklist.attendanceChecked;

                const handleCheckboxChange = (field, checkedValue) => {
                    if (onSaveChecklist) {
                        const updated = {
                            ...schoolChecklist,
                            [field]: checkedValue,
                            lastUpdated: new Date().toISOString()
                        };
                        onSaveChecklist(selectedPreBriefUdise, updated);
                    }
                };

                return (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
                        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-lg w-full overflow-hidden transform transition-all scale-100">
                            <div className="bg-gradient-to-r from-teal-850 to-teal-650 dark:from-teal-900 dark:to-teal-700 p-5 text-white flex justify-between items-center">
                                <div>
                                    <div className="text-[10px] uppercase tracking-widest font-black opacity-70">📋 Digital Visit Briefing</div>
                                    <h3 className="text-sm font-black leading-tight mt-0.5">{school.school_name}</h3>
                                    <div className="text-[10px] font-mono opacity-80 font-bold">UDISE: {selectedPreBriefUdise}</div>
                                </div>
                                <button 
                                    onClick={() => setSelectedPreBriefUdise(null)}
                                    className="text-white hover:text-gray-200 font-extrabold text-sm bg-black/15 hover:bg-black/25 w-7 h-7 rounded-full flex items-center justify-center transition"
                                >
                                    ✕
                                </button>
                            </div>

                            <div className="bg-slate-50 dark:bg-slate-950/40 p-4 border-b border-slate-150 dark:border-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-350 space-y-1">
                                <div className="text-teal-700 dark:text-teal-400">🏫 स्कूल का नाम: {school.school_name}</div>
                                <div className="flex gap-4">
                                    <span>UDISE: {selectedPreBriefUdise}</span>
                                    <span className="text-indigo-700 dark:text-indigo-400">👤 इंस्ट्रक्टर: {instructorName}</span>
                                </div>
                            </div>

                            <div className="p-5 space-y-5 overflow-y-auto max-h-[60vh]">
                                <p className="text-xs font-black uppercase text-teal-850 dark:text-teal-400 tracking-wide border-b border-slate-100 dark:border-slate-800 pb-1.5">
                                    📋 डेटाबेस के अनुसार वर्तमान स्थिति और कार्य सूची:
                                </p>

                                <div className="space-y-4 text-xs font-semibold text-slate-700 dark:text-slate-350">
                                    {/* 1. Device Sync Status */}
                                    <div className="p-3 rounded-xl border border-slate-150 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 shadow-sm space-y-2">
                                        <div className="flex justify-between items-start gap-3">
                                            <h4 className="font-black text-slate-800 dark:text-slate-200">1. 🖥️ डिवाइस सिंक स्थिति (Device Sync Status):</h4>
                                            <input 
                                                type="checkbox" 
                                                checked={syncChecked}
                                                onChange={(e) => handleCheckboxChange('syncChecked', e.target.checked)}
                                                className="rounded border-gray-300 text-teal-650 focus:ring-teal-500 w-4 h-4 mt-0.5" 
                                            />
                                        </div>
                                        <ul className="list-disc pl-5 text-[11px] text-slate-650 dark:text-slate-400 space-y-1">
                                            <li>पंजीकृत डिवाइस: <strong>{total}</strong></li>
                                            <li>पिछले 3 दिनों में सिंक हुए: <strong>{uniqueSyncedSerials}</strong></li>
                                            {total - uniqueSyncedSerials > 0 && (
                                                <li className="text-rose-600 dark:text-rose-400 font-bold bg-rose-500/5 p-1.5 rounded border border-rose-500/10">
                                                    ⚠️ कार्य (Action): पेंडिंग {total - uniqueSyncedSerials} डिवाइस (सीरियल: {offlineSerialsStr}) जो सिंक नहीं हो रहे हैं, उनके इंटरनेट और केबल कनेक्शन की जाँच करें और सिंक चालू कराएं।
                                                </li>
                                            )}
                                        </ul>
                                    </div>

                                    {/* 2. Pending Edustat Installation */}
                                    <div className="p-3 rounded-xl border border-slate-150 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 shadow-sm space-y-2">
                                        <div className="flex justify-between items-start gap-3">
                                            <h4 className="font-black text-slate-800 dark:text-slate-200">2. ⚙️ पेंडिंग एडुस्टैट इंस्टॉलेशन (Pending Edustat):</h4>
                                            <input 
                                                type="checkbox" 
                                                checked={installChecked}
                                                onChange={(e) => handleCheckboxChange('installChecked', e.target.checked)}
                                                className="rounded border-gray-300 text-teal-650 focus:ring-teal-500 w-4 h-4 mt-0.5" 
                                            />
                                        </div>
                                        <ul className="list-disc pl-5 text-[11px] text-slate-650 dark:text-slate-400 space-y-1">
                                            <li>स्थिति: <strong>{total - installed}</strong> कंप्यूटर अभी भी बिना इंस्टॉलेशन के स्टोर में रखे हैं।</li>
                                            {total - installed > 0 && (
                                                <li className="text-amber-700 dark:text-amber-400 font-bold bg-amber-500/5 p-1.5 rounded border border-amber-500/10">
                                                    ⚠️ कार्य (Action): इन {total - installed} डिवाइसेस को तुरंत इंस्टॉल कराएं और उनका सीरियल नंबर मैप करें।
                                                </li>
                                            )}
                                        </ul>
                                    </div>

                                    {/* 3. Daily ICT Classes */}
                                    <div className="p-3 rounded-xl border border-slate-150 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 shadow-sm space-y-2">
                                        <div className="flex justify-between items-start gap-3">
                                            <h4 className="font-black text-slate-800 dark:text-slate-200">3. 🏫 दैनिक क्लास संख्या (Daily ICT Classes):</h4>
                                            <input 
                                                type="checkbox" 
                                                checked={ictChecked}
                                                onChange={(e) => handleCheckboxChange('ictChecked', e.target.checked)}
                                                className="rounded border-gray-300 text-teal-650 focus:ring-teal-500 w-4 h-4 mt-0.5" 
                                            />
                                        </div>
                                        <ul className="list-disc pl-5 text-[11px] text-slate-650 dark:text-slate-400 space-y-1">
                                            <li>स्थिति: पिछले 7 दिनों का औसत = <strong>{avgIct.toFixed(1)}</strong> क्लास/दिन (लक्ष्य: 3 क्लास/दिन)</li>
                                            {avgIct < 3 && (
                                                <li className="text-rose-600 dark:text-rose-400 font-bold bg-rose-500/5 p-1.5 rounded border border-rose-500/10">
                                                    ⚠️ कार्य (Action): इंस्ट्रक्टर के साथ बैठें, समय सारणी (Time Table) की समीक्षा करें और सुनिश्चित करें कि प्रतिदिन कम से कम 3 क्लासेस हों।
                                                </li>
                                            )}
                                        </ul>
                                    </div>

                                    {/* 4. Daily Smart Classes */}
                                    <div className="p-3 rounded-xl border border-slate-150 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 shadow-sm space-y-2">
                                        <div className="flex justify-between items-start gap-3">
                                            <h4 className="font-black text-slate-800 dark:text-slate-200">4. 📊 स्मार्ट क्लास दैनिक गतिविधि (Daily Smart Classes):</h4>
                                            <input 
                                                type="checkbox" 
                                                checked={smartChecked}
                                                onChange={(e) => handleCheckboxChange('smartChecked', e.target.checked)}
                                                className="rounded border-gray-300 text-teal-650 focus:ring-teal-500 w-4 h-4 mt-0.5" 
                                            />
                                        </div>
                                        <ul className="list-disc pl-5 text-[11px] text-slate-650 dark:text-slate-400 space-y-1">
                                            <li>स्थिति: पिछले 7 दिनों का औसत = <strong>{avgSmart.toFixed(1)}</strong> क्लास/दिन (लक्ष्य: 2 क्लास/दिन)</li>
                                            {avgSmart < 2 && (
                                                <li className="text-amber-700 dark:text-amber-400 font-bold bg-amber-500/5 p-1.5 rounded border border-amber-500/10">
                                                    ⚠️ कार्य (Action): स्मार्ट टीवी/प्रोजेक्टर की जांच करें और शिक्षकों को स्मार्ट क्लास लेने के लिए प्रेरित करें।
                                                </li>
                                            )}
                                        </ul>
                                    </div>

                                    {/* 5. Instructor Performance */}
                                    <div className="p-3 rounded-xl border border-slate-150 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 shadow-sm space-y-2">
                                        <div className="flex justify-between items-start gap-3">
                                            <h4 className="font-black text-slate-800 dark:text-slate-200">5. 👤 इंस्ट्रक्टर उपस्थिति एवं कार्य प्रदर्शन (Instructor Status):</h4>
                                            <input 
                                                type="checkbox" 
                                                checked={attendanceChecked}
                                                onChange={(e) => handleCheckboxChange('attendanceChecked', e.target.checked)}
                                                className="rounded border-gray-300 text-teal-650 focus:ring-teal-500 w-4 h-4 mt-0.5" 
                                            />
                                        </div>
                                        <ul className="list-disc pl-5 text-[11px] text-slate-650 dark:text-slate-400 space-y-1">
                                            <li>स्थिति: इंस्ट्रक्टर <strong>{instructorName !== 'Not Assigned' ? 'सक्रिय' : 'नॉट असाइंड'}</strong> हैं।</li>
                                            <li className="text-teal-600 dark:text-teal-400 font-bold">
                                                ✓ कार्य (Action): रजिस्टर और कंप्यूटर लॉग से इंस्ट्रक्टर की दैनिक उपस्थिति और कार्य प्रदर्शन सत्यापित करें।
                                            </li>
                                        </ul>
                                    </div>
                                </div>
                            </div>

                            <div className="bg-slate-50 dark:bg-slate-950/60 p-4 border-t border-slate-150 dark:border-slate-800 flex justify-end gap-2.5">
                                <button 
                                    onClick={() => setSelectedPreBriefUdise(null)}
                                    className="px-4 py-2 text-xs font-extrabold uppercase rounded-xl border border-slate-200 dark:border-slate-800 text-slate-650 dark:text-slate-400 bg-white dark:bg-slate-900 transition hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                    Cancel
                                </button>
                                <button 
                                    onClick={() => {
                                        const text = `School: ${school.school_name}\nUDISE: ${selectedPreBriefUdise}\nLast Sync: ${lastSyncDate}\nHardware Status: ${installed}/${total} Installed\nClass Avg: ${avgClasses.toFixed(1)}/day\n\nVisit Targets:\n1. Troubleshoot Offline Devices\n2. Clear ${total - installed} Pending Installations\n3. Push daily class counts to target of 3/day`;
                                        navigator.clipboard.writeText(text);
                                        alert('Pre-Visit Agenda copied to clipboard!');
                                    }}
                                    className="px-4 py-2 text-xs font-black uppercase rounded-xl bg-teal-600 hover:bg-teal-700 text-white shadow transition"
                                >
                                    📋 Copy Agenda
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}
        </div>
    );
}
