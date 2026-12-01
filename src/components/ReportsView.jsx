import React, { useMemo, useState } from 'react';
import { Icons } from './Icons';
import { exportToExcel, exportMultiSheetToExcel, parseDateRobust, formatDate } from '../utils';
import { exportCcActivityReportExcel } from '../ccActivityReportExcel';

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
    startDate,
    endDate,
    workingDays,
    ccNameMapping = {},
    selectedFilters = {}
}) => {
    const [isGeneratingCcReport, setIsGeneratingCcReport] = useState(false);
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

    return (
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
                { t: "Visitor Performance Report", d: "Detailed metrics for all field staff.", f: "Visitor_Report", src: data.schools },
                { t: "School Coverage Report", d: "Status of all assigned schools.", f: "Coverage_Report", src: data.schools },
                { t: "Raw Visit Data Dump", d: "Cleaned list of all individual visit records.", f: "Raw_Visits", src: data.visits }
            ].map((item, i) => (
                <div key={i} className="portal-card h-auto p-4 hover:shadow-md transition">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="p-2 bg-teal-50 rounded text-teal-600"><Icons.Reports className="w-6 h-6" /></div>
                        <div className="text-left">
                            <h3 className="font-bold text-gray-700 text-sm">{item.t}</h3>
                            <p className="text-xs text-gray-500">{item.d}</p>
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
                        <h3 className="font-bold text-gray-700 text-sm">Team Wise Target Report</h3>
                        <p className="text-xs text-gray-500">Detailed target vs achievement list per visitor & school.</p>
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
                        <h3 className="font-bold text-gray-700 text-sm">School Wise Class & Instructor Report</h3>
                        <p className="text-xs text-gray-500">Theory/Practical, Smart, EduStat, Device Sync, Visits & Action Plan per school.</p>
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
                        <h3 className="font-bold text-gray-700 text-sm">CC/DEF Weekly & Monthly Activity Report</h3>
                        <p className="text-xs text-gray-500">Protected 4-sheet format: Executive Summary + Trend (↑/↓), Pre-filled School Details, Gaps Tracker & Master List.</p>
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
        </div>
    );
};

export default ReportsView;
