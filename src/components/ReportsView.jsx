import React, { useMemo, useState } from 'react';
import { Icons } from './Icons';
import { exportToExcel, exportMultiSheetToExcel, parseDateRobust, formatDate } from '../utils';
import { exportCcActivityReportExcel } from '../ccActivityReportExcel';
import { buildVisit360SummaryReport } from '../visit360SummaryReport';
import { exportVisit360AuditSummaryExcel } from '../visit360AuditExcel';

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

const getValCI = (row, keyMatch) => {
    if (!row) return null;
    const lower = keyMatch.toLowerCase();
    const key = Object.keys(row).find(k => k.toLowerCase().includes(lower));
    return key ? row[key] : null;
};

const ReportsView = ({
    data,
    allSchools = [],
    jhpmsLab = [],
    edustat = [],
    edustatMaster = [],
    manpower = [],
    visits = [],
    visit360 = [],
    startDate,
    endDate,
    workingDays,
    ccNameMapping = {},
    selectedFilters = {}
}) => {
    const [isGeneratingCcReport, setIsGeneratingCcReport] = useState(false);
    const [isGeneratingAuditExcel, setIsGeneratingAuditExcel] = useState(false);
    const [auditGradeFilter, setAuditGradeFilter] = useState('All');
    const [auditSearch, setAuditSearch] = useState('');
    const [auditSort, setAuditSort] = useState({ key: 'finalScore', dir: 'desc' });
    const [expandedAuditCC, setExpandedAuditCC] = useState(null);
    const teamReport = useMemo(() => {
        return data.schools.map(s => {
            const isCompleted = s.uniqueVisits >= s.targetVisits;
            return {
                Visitor_Name: s.visitor_name || 'Unassigned',
                District: s.district,
                Block: s.block,
                School_Name: s.school_name,
                UDISE_Code: s.udise_code,
                Total_Target: s.targetVisits,
                Visits_Achieved: s.uniqueVisits,
                Pending_Gap: Math.max(0, s.targetVisits - s.uniqueVisits),
                Completion_Status: isCompleted ? 'Completed' : 'Pending',
                Visit_Dates: s.formattedDates || '-'
            };
        }).sort((a, b) => {
            if (a.Visitor_Name === b.Visitor_Name) {
                return a.Completion_Status === b.Completion_Status ? 0 : a.Completion_Status === 'Pending' ? -1 : 1;
            }
            return a.Visitor_Name.localeCompare(b.Visitor_Name);
        });
    }, [data]);

    // Build School-Wise Class & Instructor Details Report respecting active date range & filtered schools
    const buildSchoolClassDetailsReport = () => {
        const schoolsList = data?.schools || [];
        if (schoolsList.length === 0) return [];

        const validUdises = new Set(schoolsList.map(s => cleanUdise(s.udise_code || s.udise)).filter(Boolean));
        const inDateRange = (dStr) => {
            if (!dStr) return false;
            if (startDate && dStr < startDate) return false;
            if (endDate && dStr > endDate) return false;
            return true;
        };

        // 1. Manpower lookup per UDISE (prefer Active/Working record if multiple exist)
        const manpowerByUdise = {};
        (manpower || []).forEach(m => {
            const u = cleanUdise(m.udise || m.udise_code || getValCI(m, 'udise'));
            if (!u || !validUdises.has(u)) return;
            const rawStatus = String(m.status || m.working_status || getValCI(m, 'status') || '').trim();
            const upperStatus = rawStatus.toUpperCase();
            const isActive = upperStatus === '' || upperStatus.includes('WORKING') || upperStatus.includes('ACTIVE');
            const name = String(m.instructorName || m.instructor_name || m.instructor || getValCI(m, 'instructor') || '').trim();
            const joinDate = m.joiningDate || m.joining_date || getValCI(m, 'joining') || '';
            const rec = { name, joinDate, status: rawStatus || (isActive ? 'WORKING' : 'VACANT'), isActive };
            if (!manpowerByUdise[u] || isActive) {
                manpowerByUdise[u] = rec;
            }
        });

        // 2. JHPMS Lab aggregation (Logged Days, Theory, Practical, Smart, fallback ICT Instructor name)
        const jhpmsByUdise = {};
        (jhpmsLab || []).forEach(row => {
            const u = cleanUdise(row.udise || row.udise_code || getValCI(row, 'udise'));
            if (!u || !validUdises.has(u)) return;
            const dStr = toYYYYMMDD(row.date || getValCI(row, 'date'));
            if (!inDateRange(dStr)) return;

            if (!jhpmsByUdise[u]) {
                jhpmsByUdise[u] = { loggedDates: new Set(), theory: 0, practical: 0, smart: 0, mis: 0, ictTeacher: '' };
            }
            const g = jhpmsByUdise[u];
            if (dStr) g.loggedDates.add(dStr);

            const labType = String(row.labType || row.lab_type || getValCI(row, 'lab') || '').toUpperCase();
            const subject = String(row.subject || getValCI(row, 'sub') || '').toUpperCase();
            const tp = String(
                row.theoryPractical ||
                row.theory_practical ||
                getValCI(row, 'theorypractical') ||
                getValCI(row, 'theory/practical') ||
                ''
            ).toUpperCase();

            if (subject.split(/[^A-Z0-9]+/).includes('MIS')) {
                g.mis++;
            } else if (labType.includes('ICT') && subject.includes('COMPUTER')) {
                if (tp.includes('PRACTICAL')) g.practical++;
                else g.theory++;
                if (!g.ictTeacher) {
                    const tName = String(row.subjectTeacher || row.subject_teacher || getValCI(row, 'teacher') || '').trim();
                    if (tName) g.ictTeacher = tName;
                }
            } else if (labType.includes('SMART')) {
                g.smart++;
            }
        });

        // 3. EduStat Hours & Active Serials in Period
        const edustatHoursByUdise = {};
        const activeSerials = new Set();
        (edustat || []).forEach(e => {
            const u = cleanUdise(e.udise || e.udise_code || getValCI(e, 'udise'));
            if (!u || !validUdises.has(u)) return;
            const dStr = toYYYYMMDD(e.date || getValCI(e, 'date'));
            if (!inDateRange(dStr)) return;
            const hrs = Number(e.hours) || 0;
            edustatHoursByUdise[u] = (edustatHoursByUdise[u] || 0) + hrs;
            const serial = String(e.serial || '').trim();
            if (serial && hrs > 0) activeSerials.add(serial);
        });

        // 4. EduStat Master Device Inventory & Sync Status
        const devicesByUdise = {};
        (edustatMaster || []).forEach(m => {
            const u = cleanUdise(m.udise || m.udise_code || getValCI(m, 'udise'));
            if (!u || !validUdises.has(u)) return;
            if (!devicesByUdise[u]) devicesByUdise[u] = { total: 0, installed: 0, synced: 0, notSynced: 0 };
            devicesByUdise[u].total++;
            const isInst = String(m.installed || '').toUpperCase().trim() === 'YES';
            const serial = String(m.serial || '').trim();
            if (isInst) {
                devicesByUdise[u].installed++;
                if (serial && activeSerials.has(serial)) devicesByUdise[u].synced++;
                else devicesByUdise[u].notSynced++;
            }
        });

        // 5. All CC/DEF Visits in Period per School
        const visitsByUdise = {};
        (visits || []).forEach(v => {
            const u = cleanUdise(v.udise_code || v.udise);
            if (!u || !validUdises.has(u)) return;
            const dStr = toYYYYMMDD(v.visit_date);
            if (!inDateRange(dStr)) return;
            if (!visitsByUdise[u]) visitsByUdise[u] = new Set();
            visitsByUdise[u].add(dStr);
        });

        return schoolsList.map((s, idx) => {
            const u = cleanUdise(s.udise_code || s.udise);
            const rawCC = String(s.visitor_name || '').trim();
            const ccName = rawCC ? (ccNameMapping[rawCC] || rawCC) : 'Unassigned';
            const mp = manpowerByUdise[u] || null;
            const jhp = jhpmsByUdise[u] || { loggedDates: new Set(), theory: 0, practical: 0, smart: 0, mis: 0, ictTeacher: '' };
            const dev = devicesByUdise[u] || { total: 0, installed: 0, synced: 0, notSynced: 0 };
            const eduHr = Number((edustatHoursByUdise[u] || 0).toFixed(2));

            const instructorName = mp?.name || jhp.ictTeacher || 'Vacant / Not Assigned';
            const instructorStatus = mp?.status || (jhp.ictTeacher ? 'Active (Log)' : 'VACANT');
            const joiningDate = mp?.joinDate ? formatDate(mp.joinDate) : '-';
            const loggedDays = jhp.loggedDates.size;
            const theoryClass = jhp.theory;
            const practicalClass = jhp.practical;
            const totalIctClass = theoryClass + practicalClass;
            const smartClass = jhp.smart;
            const grandTotalClasses = totalIctClass + smartClass;

            const visitSet = visitsByUdise[u] || (Array.isArray(s.visitDates) ? new Set(s.visitDates) : new Set());
            const sortedVisitDates = Array.from(visitSet).sort();
            const visitCount = sortedVisitDates.length;
            const formattedVisitDates = sortedVisitDates.length > 0
                ? sortedVisitDates.map(d => formatDate(d)).join(', ')
                : 'No Visits';

            // Diagnostic Remarks & Instructor Action Recommendation
            const remarkParts = [];
            const actionParts = [];
            const isVacant = mp ? !mp.isActive : !jhp.ictTeacher;

            if (isVacant) {
                remarkParts.push(`Instructor Position Vacant (${instructorStatus})`);
                actionParts.push('Escalate to HR/PM to recruit & deploy ICT Instructor immediately');
            } else {
                if (totalIctClass === 0 && eduHr === 0) {
                    remarkParts.push('Critical: Zero ICT classes & 0 EduStat usage despite active instructor');
                    actionParts.push('Unlock ICT Lab immediately, start daily Computer classes (Theory + Practical) & ensure JHPMS login');
                } else {
                    if (totalIctClass === 0) {
                        remarkParts.push('No ICT Computer classes logged in JHPMS');
                        actionParts.push('Log daily ICT Computer classes (minimum 2-3 periods/day) in JHPMS portal');
                    } else if (practicalClass === 0 && theoryClass > 0) {
                        remarkParts.push('Only Theory logged (0 Practical classes)');
                        actionParts.push('Conduct hands-on Practical sessions alongside Theory classes');
                    } else if (theoryClass === 0 && practicalClass > 0) {
                        remarkParts.push('Only Practical logged (0 Theory classes)');
                        actionParts.push('Balance curriculum with regular Theory sessions alongside Practicals');
                    }
                    if (eduHr === 0) {
                        remarkParts.push('EduStat usage is 0 hrs (offline/not synced)');
                        actionParts.push('Check PC power, internet & EduStat background sync service');
                    }
                }
                if (smartClass === 0) {
                    remarkParts.push('0 Smart Classes recorded');
                    actionParts.push('Coordinate with Subject Teachers to conduct & log daily Smart Class sessions');
                }
            }

            if (dev.notSynced > 0) {
                remarkParts.push(`${dev.notSynced} of ${dev.installed} installed device(s) not syncing`);
                actionParts.push(`Inspect & restore EduStat sync on ${dev.notSynced} offline device(s)`);
            }
            if (dev.total > dev.installed) {
                remarkParts.push(`${dev.total - dev.installed} device(s) pending installation`);
                actionParts.push(`Complete setup of ${dev.total - dev.installed} pending hardware unit(s)`);
            }
            if (visitCount === 0) {
                remarkParts.push('No CC/DEF monitoring visit in period');
                actionParts.push('Schedule priority CC/DEF supervision visit for audit & verification');
            }

            const finalRemarks = remarkParts.length > 0
                ? remarkParts.join(' | ')
                : 'Healthy: Regular ICT (Theory + Practical), Smart Class & EduStat sync on track';
            const actionRecommendation = actionParts.length > 0
                ? actionParts.join(' | ')
                : 'Continue daily Theory + Practical classes, maintain Smart Class support & 100% EduStat device uptime';

            return {
                'Sl No': idx + 1,
                'School Name': s.school_name || '-',
                'Block': s.block || '-',
                'Zone': s.zone || '-',
                'Project Name': s.project_name || '-',
                'District': s.district || '-',
                'UDISE Code': u,
                'CC/DEF Name': ccName,
                'Instructor Name': instructorName,
                'Instructor Status': instructorStatus,
                'Joining Date of Instructor': joiningDate,
                'JHPMS Logged Days': loggedDays,
                'Theory Class': theoryClass,
                'Practical Class': practicalClass,
                'Total ICT Class': totalIctClass,
                'Smart Class': smartClass,
                'Total Classes (ICT+Smart)': grandTotalClasses,
                'EduStat Hours': eduHr,
                'Total Device': dev.total,
                'Installed Device': dev.installed,
                'Device Sync': dev.synced,
                'Device Not Sync': dev.notSynced,
                'No. of CC/DEF Visit': visitCount,
                'All Visit Dates': formattedVisitDates,
                'Final Remarks': finalRemarks,
                'Action Recommendation for Instructor': actionRecommendation
            };
        });
    };

    const handleDownloadTeamTargetReport = () => {
        if (!teamReport.length) {
            alert('No school target data available in the active filter selection.');
            return;
        }

        const schoolsList = data?.schools || [];
        // Dynamic maximum pending/target buckets across the active filtered schools
        const maxBucket = Math.max(
            0,
            ...schoolsList.map(s => {
                const t = Number(s.targetVisits) || 0;
                const u = Number(s.uniqueVisits) || 0;
                return Math.max(t, Math.max(0, t - u));
            })
        );

        const buildPendingSummarySheet = (groupKeyFn, labelColName) => {
            const groups = {};
            schoolsList.forEach(s => {
                const { key, extra } = groupKeyFn(s);
                if (!groups[key]) {
                    groups[key] = {
                        label: key,
                        extra,
                        totalSchools: 0,
                        totalTarget: 0,
                        totalAchieved: 0,
                        totalPendingVisits: 0,
                        buckets: Array(maxBucket + 1).fill(0)
                    };
                }
                const g = groups[key];
                const t = Number(s.targetVisits) || 0;
                const u = Number(s.uniqueVisits) || 0;
                const pendingGap = Math.max(0, t - u);

                g.totalSchools += 1;
                g.totalTarget += t;
                g.totalAchieved += u;
                g.totalPendingVisits += pendingGap;
                if (pendingGap <= maxBucket) {
                    g.buckets[pendingGap] += 1;
                }
                if (extra && g.extra instanceof Set && s.district) {
                    g.extra.add(s.district);
                }
            });

            const sortedGroups = Object.values(groups).sort((a, b) =>
                b.totalPendingVisits - a.totalPendingVisits || a.label.localeCompare(b.label)
            );

            const colTotals = {
                totalSchools: 0,
                totalTarget: 0,
                totalAchieved: 0,
                totalPendingVisits: 0,
                buckets: Array(maxBucket + 1).fill(0)
            };

            const rows = sortedGroups.map((g, idx) => {
                colTotals.totalSchools += g.totalSchools;
                colTotals.totalTarget += g.totalTarget;
                colTotals.totalAchieved += g.totalAchieved;
                colTotals.totalPendingVisits += g.totalPendingVisits;

                const row = {
                    'Sl No': idx + 1,
                    [labelColName]: g.label
                };
                if (g.extra instanceof Set) {
                    row['District(s)'] = Array.from(g.extra).sort().join(', ') || '-';
                }
                row['Total Schools'] = g.totalSchools;
                row['Total Target Visits'] = g.totalTarget;
                row['Visits Achieved'] = g.totalAchieved;
                row['Total Pending Visits'] = g.totalPendingVisits;

                for (let k = 0; k <= maxBucket; k++) {
                    colTotals.buckets[k] += g.buckets[k];
                    row[`${k} Pending`] = g.buckets[k];
                }
                return row;
            });

            // Grand Total row (Column-wise Totals)
            const totalRow = {
                'Sl No': '',
                [labelColName]: 'GRAND TOTAL'
            };
            if (sortedGroups.some(g => g.extra instanceof Set)) {
                totalRow['District(s)'] = '';
            }
            totalRow['Total Schools'] = colTotals.totalSchools;
            totalRow['Total Target Visits'] = colTotals.totalTarget;
            totalRow['Visits Achieved'] = colTotals.totalAchieved;
            totalRow['Total Pending Visits'] = colTotals.totalPendingVisits;
            for (let k = 0; k <= maxBucket; k++) {
                totalRow[`${k} Pending`] = colTotals.buckets[k];
            }
            rows.push(totalRow);

            return rows;
        };

        const ccPendingSummary = buildPendingSummarySheet((s) => {
            const rawCC = String(s.visitor_name || '').trim();
            const ccName = rawCC ? (ccNameMapping[rawCC] || rawCC) : 'Unassigned';
            return { key: ccName, extra: new Set() };
        }, 'CC / DEF Name');

        const projectPendingSummary = buildPendingSummarySheet((s) => {
            const projName = String(s.project_name || '').trim() || 'Unassigned';
            return { key: projName, extra: null };
        }, 'Project Name');

        exportMultiSheetToExcel(
            [
                { name: 'Team_Target_Raw_Data', data: teamReport },
                { name: 'CC_DEF_Wise_Pending_Summary', data: ccPendingSummary },
                { name: 'Project_Wise_Pending_Summary', data: projectPendingSummary }
            ],
            'Team_Target_Raw_Data'
        );
    };

    const handleDownloadSchoolClassReport = () => {
        const rows = buildSchoolClassDetailsReport();
        if (!rows.length) {
            alert('No schools available in the active filter selection.');
            return;
        }
        exportToExcel(rows, `School_Wise_Class_Instructor_Details_${startDate || 'All'}_to_${endDate || 'All'}`);
    };

    const handleDownloadCcActivityReport = async () => {
        if (isGeneratingCcReport) return;
        setIsGeneratingCcReport(true);
        try {
            await exportCcActivityReportExcel({
                filteredSchools: data?.schools || [],
                allSchools: allSchools.length > 0 ? allSchools : (data?.schools || []),
                jhpmsLab,
                edustat,
                edustatMaster,
                manpower,
                visits,
                startDate,
                endDate,
                workingDays,
                ccNameMapping,
                selectedFilters,
            });
        } catch (err) {
            console.error('Error generating CC/DEF Activity Report:', err);
            alert('Failed to generate CC/DEF Activity Report: ' + (err?.message || 'Unknown error'));
        } finally {
            setIsGeneratingCcReport(false);
        }
    };

    const visit360SummaryReport = useMemo(() => {
        return buildVisit360SummaryReport({
            filteredSchools: data?.schools || [],
            allSchools: allSchools.length > 0 ? allSchools : (data?.schools || []),
            visits,
            visit360,
            jhpmsLab,
            edustat,
            startDate,
            endDate,
            ccNameMapping,
        });
    }, [data, allSchools, visits, visit360, jhpmsLab, edustat, startDate, endDate, ccNameMapping]);

    const getSortVal = (r, key) => {
        switch (key) {
            case 'rank': return r.rank;
            case 'ccName': return r.ccName;
            case 'coveragePct': return r.coveragePct;
            case 'ccVisitDays360': return r.summary.ccVisitDays360 || 0;
            case 'portalOnlyDaysCount': return r.summary.portalOnlyDaysCount || 0;
            case 'below4HrWorkingDaysCount': return r.summary.below4HrWorkingDaysCount || 0;
            case 'firstInOnTimePct': return r.summary.firstInOnTimePct ?? -1;
            case 'noVisitAfter1PmDaysCount': return r.summary.noVisitAfter1PmDaysCount || 0;
            case 'over1KmVisitsCount': return r.summary.over1KmVisitsCount || 0;
            case 'compliantRatePct': return r.summary.submitAudit?.compliantRatePct ?? -1;
            case 'jhpmsNoEdustatDaysCount': return r.summary.jhpmsNoEdustatDaysCount || 0;
            case 'outputScore': return r.outputScore;
            case 'auditScore': return r.auditScore;
            case 'finalScore':
            default:
                return r.finalScore;
        }
    };

    const toggleAuditSort = (key) => {
        setAuditSort((prev) =>
            prev.key === key
                ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
                : { key, dir: key === 'ccName' || key === 'rank' ? 'asc' : 'desc' }
        );
    };

    const filteredSortedAuditRows = useMemo(() => {
        const list = (visit360SummaryReport.rows || []).filter((r) => {
            if (auditGradeFilter !== 'All' && r.grade !== auditGradeFilter) return false;
            if (auditSearch.trim()) {
                const q = auditSearch.trim().toLowerCase();
                const hay = `${r.ccName} ${r.district} ${r.zone} ${r.project} ${r.redFlagsText}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
        return [...list].sort((a, b) => {
            const va = getSortVal(a, auditSort.key);
            const vb = getSortVal(b, auditSort.key);
            const cmp = typeof va === 'string'
                ? va.localeCompare(String(vb))
                : (Number(va) || 0) - (Number(vb) || 0);
            return auditSort.dir === 'asc' ? cmp : -cmp;
        });
    }, [visit360SummaryReport.rows, auditGradeFilter, auditSearch, auditSort]);

    const handleDownloadVisit360AuditSummary = async () => {
        if (isGeneratingAuditExcel) return;
        if (!visit360SummaryReport.rows.length) {
            alert('No CC/DEF rows found in the active filter selection.');
            return;
        }
        setIsGeneratingAuditExcel(true);
        try {
            await exportVisit360AuditSummaryExcel({
                reportData: visit360SummaryReport,
                startDate,
                endDate,
                selectedFilters,
            });
        } catch (err) {
            console.error('Error exporting Visit 360 Audit Summary:', err);
            alert('Failed to export Visit 360 Audit Summary: ' + (err?.message || 'Unknown error'));
        } finally {
            setIsGeneratingAuditExcel(false);
        }
    };

    const gradeBadgeClass = (grade) => {
        if (grade === 'Excellent') return 'bg-green-100 text-green-800 border-green-300 dark:bg-green-900/30 dark:text-green-300 dark:border-green-700';
        if (grade === 'Good') return 'bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-900/30 dark:text-teal-300 dark:border-teal-700';
        if (grade === 'Average') return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-700';
        return 'bg-red-100 text-red-800 border-red-300 dark:bg-red-900/30 dark:text-red-300 dark:border-red-700';
    };

    const sortArrow = (key) => {
        if (auditSort.key !== key) return '';
        return auditSort.dir === 'asc' ? ' ▲' : ' ▼';
    };

    const { teamTotals, peerHeader } = visit360SummaryReport;

    return (
        <div className="p-4 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                    { t: "Visitor Performance Report", d: "Detailed metrics for all field staff.", f: "Visitor_Report", src: data.schools },
                    { t: "School Coverage Report", d: "Status of all assigned schools.", f: "Coverage_Report", src: data.schools },
                    { t: "Raw Visit Data Dump", d: "Cleaned list of all individual visit records.", f: "Raw_Visits", src: data.visits }
                ].map((item, i) => (
                    <div key={i} className="portal-card h-auto p-4 hover:shadow-md transition">
                        <div className="flex items-center gap-3 mb-3">
                            <div className="p-2 bg-teal-50 rounded text-teal-600"><Icons.Reports className="w-6 h-6" /></div>
                            <div className="text-left">
                                <h3 className="font-bold text-gray-700 dark:text-gray-200 text-sm">{item.t}</h3>
                                <p className="text-xs text-gray-500 dark:text-gray-400">{item.d}</p>
                            </div>
                        </div>
                        <button onClick={() => exportToExcel(item.src, item.f)} className="w-full bg-teal-600 text-white text-xs font-bold py-2 rounded hover:bg-teal-700 transition">
                            DOWNLOAD EXCEL
                        </button>
                    </div>
                ))}

                <div className="portal-card h-auto p-4 hover:shadow-md transition">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="p-2 bg-purple-50 rounded text-purple-600"><Icons.Users className="w-6 h-6" /></div>
                        <div className="text-left">
                            <h3 className="font-bold text-gray-700 dark:text-gray-200 text-sm">Team Wise Target Report</h3>
                            <p className="text-xs text-gray-500 dark:text-gray-400">Detailed target vs achievement list per visitor & school.</p>
                        </div>
                    </div>
                    <button onClick={handleDownloadTeamTargetReport} className="w-full bg-purple-600 text-white text-xs font-bold py-2 rounded hover:bg-purple-700 transition">
                        DOWNLOAD EXCEL
                    </button>
                </div>

                <div className="portal-card h-auto p-4 hover:shadow-md transition">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="p-2 bg-indigo-50 rounded text-indigo-600"><Icons.School className="w-6 h-6" /></div>
                        <div className="text-left">
                            <h3 className="font-bold text-gray-700 dark:text-gray-200 text-sm">School Wise Class & Instructor Report</h3>
                            <p className="text-xs text-gray-500 dark:text-gray-400">Theory/Practical, Smart, EduStat, Device Sync, Visits & Action Plan per school.</p>
                        </div>
                    </div>
                    <button onClick={handleDownloadSchoolClassReport} className="w-full bg-indigo-600 text-white text-xs font-bold py-2 rounded hover:bg-indigo-700 transition">
                        DOWNLOAD EXCEL
                    </button>
                </div>

                <div className="portal-card h-auto p-4 hover:shadow-md transition border-amber-200/70">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="p-2 bg-amber-50 rounded text-amber-700"><Icons.Plan className="w-6 h-6" /></div>
                        <div className="text-left">
                            <h3 className="font-bold text-gray-700 dark:text-gray-200 text-sm">CC/DEF Weekly & Monthly Activity Report</h3>
                            <p className="text-xs text-gray-500 dark:text-gray-400">Protected 4-sheet format: Executive Summary + Trend (↑/↓), Pre-filled School Details, Gaps Tracker & Master List.</p>
                        </div>
                    </div>
                    <button
                        onClick={handleDownloadCcActivityReport}
                        disabled={isGeneratingCcReport}
                        className="w-full bg-amber-600 text-white text-xs font-bold py-2 rounded hover:bg-amber-700 disabled:opacity-60 transition"
                    >
                        {isGeneratingCcReport ? 'GENERATING EXCEL...' : 'DOWNLOAD EXCEL'}
                    </button>
                </div>

                <div className="portal-card h-auto p-4 hover:shadow-md transition border-emerald-300/80 md:col-span-2 lg:col-span-3 bg-gradient-to-r from-emerald-50/60 to-teal-50/40 dark:from-emerald-950/20 dark:to-teal-950/10">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 bg-emerald-100 dark:bg-emerald-900/40 rounded-lg text-emerald-700 dark:text-emerald-300">
                                <Icons.Reports className="w-6 h-6" />
                            </div>
                            <div className="text-left">
                                <h3 className="font-extrabold text-gray-800 dark:text-gray-100 text-sm">
                                    Visit 360 & Cross-Portal Compliance Audit Compare Summary (All CCs/DEFs)
                                </h3>
                                <p className="text-xs text-gray-600 dark:text-gray-400">
                                    3-Sheet Styled Excel matching active filters & period: All CCs side-by-side Matrix (with 100-Pt Audit Score + Final Combined Score), Full Exceptions Log & Scoring Formula Guide.
                                </p>
                            </div>
                        </div>
                        <button
                            onClick={handleDownloadVisit360AuditSummary}
                            disabled={isGeneratingAuditExcel}
                            className="shrink-0 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold px-5 py-2.5 rounded-lg shadow-sm transition"
                        >
                            {isGeneratingAuditExcel ? 'GENERATING EXCEL...' : 'DOWNLOAD 360 AUDIT EXCEL'}
                        </button>
                    </div>
                </div>
            </div>

            {/* ── On-Screen Visit 360 & Compliance Compare Matrix ── */}
            <div className="portal-card p-4 overflow-hidden">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-gray-200 dark:border-slate-800">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-black text-gray-800 dark:text-white uppercase tracking-wide">
                                CC / DEF Visit 360 & Compliance Audit Compare Matrix
                            </h3>
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">
                                {startDate || 'All'} to {endDate || 'All'}
                            </span>
                            {peerHeader?.maxPeerDays > 0 && (
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300">
                                    Max CC: {peerHeader.maxPeerCCName} ({peerHeader.maxPeerDays}d)
                                </span>
                            )}
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                            Final Score = <strong>70% Visit 360 Audit Score</strong> (25 Presence · 25 Sync & Submit · 25 Effort & Time · 15 GPS & Out · 10 Cov & EduStat) + <strong>30% Output Score</strong>. Click any row for pillar breakdown.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {['All', 'Excellent', 'Good', 'Average', 'Critical'].map((g) => {
                            const count = g === 'All' ? teamTotals.ccCount : (teamTotals.gradeCounts?.[g] || 0);
                            const active = auditGradeFilter === g;
                            return (
                                <button
                                    key={g}
                                    onClick={() => setAuditGradeFilter(g)}
                                    className={`text-[11px] font-bold px-2.5 py-1 rounded-full border transition ${
                                        active
                                            ? 'bg-slate-800 text-white border-slate-800 dark:bg-teal-600 dark:border-teal-500'
                                            : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50 dark:bg-slate-900 dark:text-gray-300 dark:border-slate-700'
                                    }`}
                                >
                                    {g} ({count})
                                </button>
                            );
                        })}
                        <input
                            type="text"
                            value={auditSearch}
                            onChange={(e) => setAuditSearch(e.target.value)}
                            placeholder="Search CC / District / Flag..."
                            className="text-xs px-2.5 py-1 rounded-lg border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-800 dark:text-gray-100 w-44 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                    </div>
                </div>

                {(!visit360 || visit360.length === 0) && (
                    <div className="mt-3 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                        Visit 360 logs abhi uploaded/loaded nahi hain — currently JHPMS, EduStat & Coverage data dikh raha hai. Visit 360 sheet upload karte hi sabhi 360 columns & Audit Scores auto-populate ho jayenge.
                    </div>
                )}

                <div className="mt-3 overflow-x-auto max-h-[540px] border border-gray-200 dark:border-slate-800 rounded-lg">
                    <table className="min-w-full text-[11px] border-collapse">
                        <thead className="sticky top-0 z-20 bg-slate-800 text-white">
                            <tr>
                                <th onClick={() => toggleAuditSort('rank')} className="px-2 py-2 text-center font-bold cursor-pointer whitespace-nowrap sticky left-0 z-30 bg-slate-800 border-r border-slate-700">
                                    #{sortArrow('rank')}
                                </th>
                                <th onClick={() => toggleAuditSort('ccName')} className="px-2.5 py-2 text-left font-bold cursor-pointer whitespace-nowrap sticky left-8 z-30 bg-slate-800 border-r border-slate-700 min-w-[165px]">
                                    CC / DEF Name{sortArrow('ccName')}
                                </th>
                                <th onClick={() => toggleAuditSort('coveragePct')} className="px-2 py-2 text-center font-bold cursor-pointer whitespace-nowrap">
                                    Sch / Cov%{sortArrow('coveragePct')}
                                </th>
                                <th onClick={() => toggleAuditSort('ccVisitDays360')} className="px-2 py-2 text-center font-bold cursor-pointer whitespace-nowrap bg-teal-900/70">
                                    360 Days vs Max{sortArrow('ccVisitDays360')}
                                </th>
                                <th className="px-2 py-2 text-center font-bold whitespace-nowrap bg-teal-900/70">
                                    Sch + Other / Shift-only
                                </th>
                                <th onClick={() => toggleAuditSort('portalOnlyDaysCount')} className="px-2 py-2 text-center font-bold cursor-pointer whitespace-nowrap bg-indigo-900/70">
                                    JHPMS Yes / 360 No{sortArrow('portalOnlyDaysCount')}
                                </th>
                                <th onClick={() => toggleAuditSort('below4HrWorkingDaysCount')} className="px-2 py-2 text-center font-bold cursor-pointer whitespace-nowrap bg-amber-900/70">
                                    &lt;4h Work (Sch+Oth){sortArrow('below4HrWorkingDaysCount')}
                                </th>
                                <th onClick={() => toggleAuditSort('firstInOnTimePct')} className="px-2 py-2 text-center font-bold cursor-pointer whitespace-nowrap bg-amber-900/70">
                                    1st In &le;9:30%{sortArrow('firstInOnTimePct')}
                                </th>
                                <th onClick={() => toggleAuditSort('noVisitAfter1PmDaysCount')} className="px-2 py-2 text-center font-bold cursor-pointer whitespace-nowrap bg-amber-900/70">
                                    No Visit &gt;1PM{sortArrow('noVisitAfter1PmDaysCount')}
                                </th>
                                <th onClick={() => toggleAuditSort('over1KmVisitsCount')} className="px-2 py-2 text-center font-bold cursor-pointer whitespace-nowrap bg-purple-900/70">
                                    GPS &gt;1KM / Auto-Out{sortArrow('over1KmVisitsCount')}
                                </th>
                                <th onClick={() => toggleAuditSort('compliantRatePct')} className="px-2 py-2 text-center font-bold cursor-pointer whitespace-nowrap bg-purple-900/70">
                                    Submit Timely%{sortArrow('compliantRatePct')}
                                </th>
                                <th onClick={() => toggleAuditSort('jhpmsNoEdustatDaysCount')} className="px-2 py-2 text-center font-bold cursor-pointer whitespace-nowrap bg-indigo-900/70">
                                    EduStat Gap{sortArrow('jhpmsNoEdustatDaysCount')}
                                </th>
                                <th onClick={() => toggleAuditSort('outputScore')} className="px-2 py-2 text-center font-bold cursor-pointer whitespace-nowrap bg-blue-900/70">
                                    Output (30%){sortArrow('outputScore')}
                                </th>
                                <th onClick={() => toggleAuditSort('auditScore')} className="px-2 py-2 text-center font-bold cursor-pointer whitespace-nowrap bg-blue-900/70">
                                    Audit (70%){sortArrow('auditScore')}
                                </th>
                                <th onClick={() => toggleAuditSort('finalScore')} className="px-2.5 py-2 text-center font-bold cursor-pointer whitespace-nowrap bg-emerald-900/80">
                                    Final Score{sortArrow('finalScore')}
                                </th>
                                <th className="px-2.5 py-2 text-left font-bold whitespace-nowrap min-w-[190px]">
                                    Top Red Flags / Remarks
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200 dark:divide-slate-800">
                            {filteredSortedAuditRows.length === 0 ? (
                                <tr>
                                    <td colSpan={16} className="px-4 py-8 text-center text-gray-500 dark:text-gray-400">
                                        No CC / DEF records match the current filter criteria.
                                    </td>
                                </tr>
                            ) : (
                                filteredSortedAuditRows.map((r) => {
                                    const s = r.summary;
                                    const pb = r.peerBenchmark;
                                    const sb = r.scoreBreakdown;
                                    const isExpanded = expandedAuditCC === r.ccName;
                                    const schOnly4h = s.below4HrDaysCount || 0;
                                    const work4h = s.below4HrWorkingDaysCount || 0;
                                    const timelyPct = s.submitAudit?.compliantRatePct;
                                    return (
                                        <React.Fragment key={r.ccName}>
                                            <tr
                                                onClick={() => setExpandedAuditCC(isExpanded ? null : r.ccName)}
                                                className={`cursor-pointer transition hover:bg-teal-50/60 dark:hover:bg-slate-800/70 ${
                                                    isExpanded ? 'bg-teal-50/70 dark:bg-slate-800/80' : 'bg-white dark:bg-slate-900'
                                                }`}
                                            >
                                                <td className="px-2 py-2 text-center font-bold text-gray-600 dark:text-gray-300 sticky left-0 z-10 bg-inherit border-r border-gray-200 dark:border-slate-800">
                                                    {r.rank}
                                                </td>
                                                <td className="px-2.5 py-2 text-left sticky left-8 z-10 bg-inherit border-r border-gray-200 dark:border-slate-800">
                                                    <div className="font-bold text-gray-800 dark:text-gray-100 leading-tight">{r.ccName}</div>
                                                    <div className="text-[10px] text-gray-400 truncate max-w-[160px]">{r.district} · {r.zone}</div>
                                                </td>
                                                <td className="px-2 py-2 text-center whitespace-nowrap">
                                                    <span className="font-bold text-gray-800 dark:text-gray-200">{r.visitedAssignedCount}/{r.assignedCount}</span>
                                                    <span className="text-[10px] text-gray-500 ml-1">({r.coveragePct}%)</span>
                                                </td>
                                                <td className="px-2 py-2 text-center whitespace-nowrap">
                                                    <span className="font-extrabold text-emerald-700 dark:text-emerald-400">{s.ccVisitDays360 || 0}</span>
                                                    <span className="text-gray-400">/{pb?.maxPeerDays || 0}d</span>
                                                    {pb?.achvPct !== null && pb?.achvPct !== undefined && (
                                                        <span className="ml-1 text-[10px] font-bold text-gray-500">({pb.achvPct}%)</span>
                                                    )}
                                                </td>
                                                <td className="px-2 py-2 text-center whitespace-nowrap text-gray-600 dark:text-gray-300">
                                                    <span>{s.schoolVisitDays360 || 0} Sch</span> + <span>{s.otherOnlyVisitDays360 || 0} Oth</span>
                                                    <div className="text-[10px] text-gray-400">Shift-only: {s.dayShiftOnlyDays360 || 0}d · Avg {s.avgShift}h</div>
                                                </td>
                                                <td className="px-2 py-2 text-center whitespace-nowrap">
                                                    <span className={`font-bold ${(s.portalOnlyDaysCount || 0) > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                                                        {s.portalOnlyDaysCount || 0}d ({s.totalPortalOnlyVisits || 0}v)
                                                    </span>
                                                    {(s.portalVisitZero360DaysCount || 0) > 0 && (
                                                        <div className="text-[10px] font-bold text-red-700 dark:text-red-400">0-Punch: {s.portalVisitZero360DaysCount}d</div>
                                                    )}
                                                </td>
                                                <td className="px-2 py-2 text-center whitespace-nowrap">
                                                    <span className={`font-bold ${work4h >= 5 ? 'text-amber-700 dark:text-amber-400' : 'text-gray-700 dark:text-gray-200'}`}>
                                                        {work4h}d
                                                    </span>
                                                    <div className="text-[10px] text-gray-400">Sch&lt;4h: {schOnly4h}d</div>
                                                </td>
                                                <td className="px-2 py-2 text-center whitespace-nowrap">
                                                    {s.totalSchoolDays360 > 0 ? (
                                                        <>
                                                            <span className={`font-bold ${(s.firstInOnTimePct ?? 0) >= 70 ? 'text-emerald-700 dark:text-emerald-400' : (s.firstInOnTimePct ?? 0) >= 40 ? 'text-amber-600' : 'text-red-600'}`}>
                                                                {s.firstInOnTimePct}%
                                                            </span>
                                                            <div className="text-[10px] text-gray-400">Late: {s.lateFirstInDaysCount}/{s.totalSchoolDays360}d</div>
                                                        </>
                                                    ) : (
                                                        <span className="text-gray-400">-</span>
                                                    )}
                                                </td>
                                                <td className="px-2 py-2 text-center whitespace-nowrap">
                                                    <span className={`font-bold ${(s.noVisitAfter1PmDaysCount || 0) >= 5 ? 'text-purple-700 dark:text-purple-400' : 'text-gray-700 dark:text-gray-300'}`}>
                                                        {s.noVisitAfter1PmDaysCount || 0}/{s.activeDaysCount || 0}d
                                                    </span>
                                                </td>
                                                <td className="px-2 py-2 text-center whitespace-nowrap">
                                                    <span className={`font-bold ${(s.over1KmVisitsCount || 0) > 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-700 dark:text-gray-300'}`}>
                                                        {s.over1KmVisitsCount || 0}v ({s.over1KmDaysCount || 0}d)
                                                    </span>
                                                    <div className="text-[10px] text-orange-600 dark:text-orange-400">Auto-Out: {s.autoOutVisitsCount || 0}v</div>
                                                </td>
                                                <td className="px-2 py-2 text-center whitespace-nowrap">
                                                    {timelyPct !== null && timelyPct !== undefined ? (
                                                        <>
                                                            <span className={`font-bold ${timelyPct >= 80 ? 'text-emerald-700 dark:text-emerald-400' : timelyPct >= 50 ? 'text-amber-600' : 'text-red-600'}`}>
                                                                {timelyPct}%
                                                            </span>
                                                            <div className="text-[10px] text-gray-400">Late: {s.submitAudit?.lateGapVisitsCount || 0}v</div>
                                                        </>
                                                    ) : (
                                                        <span className="text-gray-400">-</span>
                                                    )}
                                                </td>
                                                <td className="px-2 py-2 text-center whitespace-nowrap text-indigo-700 dark:text-indigo-300 font-semibold">
                                                    {s.jhpmsNoEdustatDaysCount || 0}d
                                                    <div className="text-[10px] text-gray-400">{s.jhpmsNoEdustatSchoolDaysCount || 0} sch-d</div>
                                                </td>
                                                <td className="px-2 py-2 text-center font-bold text-gray-700 dark:text-gray-200">{r.outputScore}</td>
                                                <td className="px-2 py-2 text-center font-bold text-blue-700 dark:text-blue-400">{r.auditScore}</td>
                                                <td className="px-2 py-2 text-center whitespace-nowrap">
                                                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-extrabold ${gradeBadgeClass(r.grade)}`}>
                                                        {r.finalScore} · {r.grade}
                                                    </span>
                                                </td>
                                                <td className="px-2.5 py-2 text-left text-[10px] font-medium text-gray-600 dark:text-gray-300">
                                                    {r.redFlagsText}
                                                </td>
                                            </tr>
                                            {isExpanded && (
                                                <tr className="bg-slate-50 dark:bg-slate-800/50">
                                                    <td colSpan={16} className="px-4 py-2.5 border-b border-gray-200 dark:border-slate-700">
                                                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span className="font-bold text-gray-700 dark:text-gray-200">5-Pillar Audit Breakdown:</span>
                                                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 font-semibold">
                                                                    P1 Presence: {sb.presenceMarks}/25
                                                                </span>
                                                                <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300 font-semibold">
                                                                    P2 Sync &amp; Submit: {sb.integrityMarks}/25 (Sync {sb.syncMarks}/15 + Submit {sb.submitMarks}/10)
                                                                </span>
                                                                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 font-semibold">
                                                                    P3 Effort &amp; Time: {sb.timeEffortMarks}/25 (Work {sb.workingDurMarks}/10 + 9:30 {sb.punctualityMarks}/8 + &gt;1PM {sb.continuityMarks}/7)
                                                                </span>
                                                                <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300 font-semibold">
                                                                    P4 GPS &amp; Out: {sb.authenticityMarks}/15 (GPS {sb.gpsMarks}/10 + Out {sb.manualOutMarks}/5)
                                                                </span>
                                                                <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 font-semibold">
                                                                    P5 Cov &amp; EduStat: {sb.coverageSyncMarks}/10 (Cov {sb.coverageMarks}/5 + Edu {sb.eduSyncMarks}/5)
                                                                </span>
                                                            </div>
                                                            <div className="text-[10px] text-gray-500 dark:text-gray-400">
                                                                Matched: <strong>{s.totalMatchedVisits}</strong> · Report Pending (360 Only): <strong>{s.total360OnlyVisits}</strong> · JHPMS Visits: <strong>{r.totalVisits}</strong> · Total Shift: <strong>{s.totalShiftHours}h</strong>
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })
                            )}
                        </tbody>
                        {filteredSortedAuditRows.length > 0 && (
                            <tfoot className="bg-teal-50/90 dark:bg-slate-800 font-extrabold text-gray-800 dark:text-gray-100 border-t-2 border-teal-400 dark:border-teal-700">
                                <tr>
                                    <td className="px-2 py-2 text-center sticky left-0 bg-inherit">-</td>
                                    <td className="px-2.5 py-2 text-left sticky left-8 bg-inherit">TEAM TOTAL / AVG ({teamTotals.ccCount})</td>
                                    <td className="px-2 py-2 text-center">{teamTotals.visitedAssignedCount}/{teamTotals.assignedCount} ({teamTotals.avgCoveragePct}%)</td>
                                    <td className="px-2 py-2 text-center">{teamTotals.ccVisitDays360}d</td>
                                    <td className="px-2 py-2 text-center">{teamTotals.schoolVisitDays360} Sch + {teamTotals.otherOnlyVisitDays360} Oth</td>
                                    <td className="px-2 py-2 text-center">{teamTotals.portalOnlyDaysCount}d ({teamTotals.totalPortalOnlyVisits}v)</td>
                                    <td className="px-2 py-2 text-center">{teamTotals.below4HrWorkingDaysCount}d</td>
                                    <td className="px-2 py-2 text-center">
                                        {teamTotals.totalSchoolDays360 > 0
                                            ? `${Math.round(((teamTotals.totalSchoolDays360 - teamTotals.lateFirstInDaysCount) / teamTotals.totalSchoolDays360) * 100)}%`
                                            : '-'}
                                    </td>
                                    <td className="px-2 py-2 text-center">{teamTotals.noVisitAfter1PmDaysCount}d</td>
                                    <td className="px-2 py-2 text-center">{teamTotals.over1KmVisitsCount}v / {teamTotals.autoOutVisitsCount}v</td>
                                    <td className="px-2 py-2 text-center">Late: {teamTotals.lateGapVisitsCount}v</td>
                                    <td className="px-2 py-2 text-center">{teamTotals.jhpmsNoEdustatDaysCount}d</td>
                                    <td className="px-2 py-2 text-center">{teamTotals.avgOutputScore}</td>
                                    <td className="px-2 py-2 text-center">{teamTotals.avgAuditScore}</td>
                                    <td className="px-2 py-2 text-center">{teamTotals.avgFinalScore}</td>
                                    <td className="px-2.5 py-2 text-left text-[10px]">
                                        Exc: {teamTotals.gradeCounts.Excellent} | Good: {teamTotals.gradeCounts.Good} | Avg: {teamTotals.gradeCounts.Average} | Crit: {teamTotals.gradeCounts.Critical}
                                    </td>
                                </tr>
                            </tfoot>
                        )}
                    </table>
                </div>
            </div>
        </div>
    );
};

export default ReportsView;
